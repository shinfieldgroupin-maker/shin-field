import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  ClipboardList,
  Download,
  Globe,
  Home,
  LogOut,
  Map as MapIcon,
  PlusCircle,
  RefreshCw,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import {
  DEFAULT_WARDS,
  DEFAULT_ZONES,
  type AttendanceLog,
  type Employee,
  type Language,
  type MeterRecord,
  type OfflineQueueItem,
  type WardItem,
  type ZoneItem,
} from './types';
import { getTranslator } from './i18n';
import {
  checkIsAdminUser,
  createAttendanceCheckIn,
  createMeterRecordAtomic,
  deleteEmployee,
  deleteMeterRecordAdmin,
  deleteMeterRecordsBulkAdmin,
  deleteWard,
  deleteZone,
  ensureBootstrappedAdminDoc,
  fetchAttendanceLogs,
  fetchEmployees,
  fetchMeterRecords,
  fetchWards,
  fetchZones,
  markAttendanceCheckOut,
  saveEmployee,
  saveWard,
  saveZone,
  seedSampleDataset,
  updateMeterRecord,
} from './services/firestoreService';
import {
  addToOfflineQueue,
  getOfflineQueue,
  removeFromOfflineQueue,
  saveLocalBackupSnapshot,
  useOnlineStatus,
} from './utils/offlineDb';
import { downloadJsonBackup } from './utils/exports';
import type { CompressedPhoto } from './utils/media';
import { usePWAInstall } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { MeterEntryForm } from './components/MeterEntryForm';
import { RecordsView } from './components/RecordsView';
import { ReportsView } from './components/ReportsView';
import { TeamView } from './components/TeamView';
import { ZonesView } from './components/ZonesView';
import { ExcelImportModal } from './components/ExcelImportModal';

type TabId = 'dashboard' | 'entry' | 'records' | 'reports' | 'team' | 'zones';

function AppInner() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      return localStorage.getItem('shinfield_lang') === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });
  const t = getTranslator(lang);
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>(() => {
    try {
      const tab = new URLSearchParams(window.location.search).get('tab');
      const allowed: TabId[] = ['dashboard', 'entry', 'records', 'reports', 'team', 'zones'];
      return allowed.includes(tab as TabId) ? (tab as TabId) : 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const [records, setRecords] = useState<MeterRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [zones, setZones] = useState<ZoneItem[]>(DEFAULT_ZONES);
  const [wards, setWards] = useState<WardItem[]>(DEFAULT_WARDS);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);

  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MeterRecord | null>(null);
  const [initialSelectedRecord, setInitialSelectedRecord] = useState<MeterRecord | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const toggleLang = () => {
    const next: Language = lang === 'en' ? 'hi' : 'en';
    setLang(next);
    try {
      localStorage.setItem('shinfield_lang', next);
    } catch {
      // ignore storage failure
    }
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const adminFlag = await checkIsAdminUser(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified
        );
        setIsAdmin(adminFlag);
        if (adminFlag && nextUser.email === 'shinfieldgroup.in@gmail.com') {
          await ensureBootstrappedAdminDoc(
            nextUser.uid,
            nextUser.email,
            nextUser.displayName || 'SHINFIELD Admin'
          );
        }
      } else {
        setIsAdmin(false);
        setRecords([]);
        setEmployees([]);
        setAttendanceLogs([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load offline queue once
  useEffect(() => {
    void getOfflineQueue().then(setOfflineQueue);
  }, []);

  const loadAllData = useCallback(
    async (activeUser: User, adminFlag: boolean) => {
      setDataLoading(true);
      try {
        const [recList, empList, zoneList, wardList, attList] = await Promise.all([
          fetchMeterRecords(adminFlag, activeUser.uid),
          fetchEmployees(adminFlag, activeUser.uid),
          fetchZones(),
          fetchWards(),
          fetchAttendanceLogs(adminFlag, activeUser.uid),
        ]);
        setRecords(recList);
        setEmployees(empList);
        setZones(zoneList.length > 0 ? zoneList : DEFAULT_ZONES);
        setWards(wardList.length > 0 ? wardList : DEFAULT_WARDS);
        setAttendanceLogs(attList);

        // Automatic local backup snapshot
        void saveLocalBackupSnapshot({
          exportedAt: new Date().toISOString(),
          records: recList,
          employees: empList,
          zones: zoneList,
          wards: wardList,
          attendanceLogs: attList,
        });
      } catch (err) {
        console.error('Data load error:', err);
      } finally {
        setDataLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (authReady && user && isOnline) {
      void loadAllData(user, isAdmin);
    }
  }, [authReady, user, isAdmin, isOnline, loadAllData]);

  // Auto-sync offline queue when internet returns
  const syncOfflineQueue = useCallback(async () => {
    if (!user || !isOnline || syncing) return;
    const queue = await getOfflineQueue();
    if (queue.length === 0) return;

    setSyncing(true);
    let syncedCount = 0;
    try {
      for (const item of queue) {
        try {
          await createMeterRecordAtomic(
            {
              ...item.record,
              submittedOffline: true,
              syncedAt: new Date().toISOString(),
            },
            item.photoDataUrl
              ? {
                  dataUrl: item.photoDataUrl,
                  mimeType: item.photoMimeType || 'image/jpeg',
                  sizeBytes: item.photoSizeBytes || item.photoDataUrl.length,
                }
              : null
          );
          await removeFromOfflineQueue(item.queueId);
          syncedCount += 1;
        } catch (err) {
          if (err instanceof Error && err.message === 'DUPLICATE_IVRS') {
            await removeFromOfflineQueue(item.queueId);
          }
        }
      }
      const remaining = await getOfflineQueue();
      setOfflineQueue(remaining);
      if (syncedCount > 0) {
        showToast(`${t('syncedSuccess')} (${syncedCount})`);
        await loadAllData(user, isAdmin);
      }
    } finally {
      setSyncing(false);
    }
  }, [user, isOnline, syncing, loadAllData, isAdmin, showToast, t]);

  useEffect(() => {
    if (isOnline && user && offlineQueue.length > 0) {
      void syncOfflineQueue();
    }
  }, [isOnline, user, offlineQueue.length, syncOfflineQueue]);

  const currentEmployee = useMemo(() => {
    if (!user) return null;
    return employees.find((e) => e.authUid === user.uid) || null;
  }, [employees, user]);

  const currentEmployeeId = currentEmployee?.employeeId || (isAdmin ? 'ADMIN-01' : `USR-${user?.uid.slice(0, 6).toUpperCase() || '001'}`);
  const currentEmployeeName =
    currentEmployee?.name || user?.displayName || user?.email?.split('@')[0] || 'Field Employee';

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      setAuthError(msg.replace('Firebase: ', ''));
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('dashboard');
  };

  const handleSaveOnline = async (
    record: Omit<MeterRecord, 'createdAt' | 'updatedAt'>,
    photo: CompressedPhoto | null,
    isEdit: boolean
  ) => {
    if (!user) return;
    if (isEdit) {
      await updateMeterRecord(
        record.recordId,
        record,
        isAdmin,
        photo
          ? {
              photoId: record.photoId || `PH-${record.recordId}`,
              ivrsNumber: record.ivrsNumber,
              employeeId: record.employeeId,
              createdByUid: record.createdByUid,
              dataUrl: photo.dataUrl,
              mimeType: photo.mimeType,
              sizeBytes: photo.sizeBytes,
              gpsLat: record.gpsLat,
              gpsLng: record.gpsLng,
            }
          : null
      );
      showToast(t('recordUpdated'));
    } else {
      await createMeterRecordAtomic(
        record,
        photo ? { dataUrl: photo.dataUrl, mimeType: photo.mimeType, sizeBytes: photo.sizeBytes } : null
      );
      showToast(t('recordSaved'));
    }
    setEditingRecord(null);
    await loadAllData(user, isAdmin);
    setActiveTab('records');
  };

  const handleSaveOffline = async (
    record: Omit<MeterRecord, 'createdAt' | 'updatedAt'>,
    photo: CompressedPhoto | null
  ) => {
    const item: OfflineQueueItem = {
      queueId: record.recordId,
      record,
      photoDataUrl: photo?.dataUrl || null,
      photoMimeType: photo?.mimeType || null,
      photoSizeBytes: photo?.sizeBytes || null,
      queuedAt: new Date().toISOString(),
    };
    await addToOfflineQueue(item);
    const updated = await getOfflineQueue();
    setOfflineQueue(updated);
    showToast(t('recordSavedOffline'));
    setActiveTab('dashboard');
  };

  const handleDeleteRecord = async (record: MeterRecord) => {
    if (!user || !isAdmin) return;
    // Remove from offline queue if present
    const isQueued = offlineQueue.some((q) => q.queueId === record.recordId);
    if (isQueued) {
      await removeFromOfflineQueue(record.recordId);
      setOfflineQueue(await getOfflineQueue());
    }
    try {
      await deleteMeterRecordAdmin(record);
    } catch (err) {
      if (!isQueued) throw err;
    }
    showToast(t('recordDeleted'));
    await loadAllData(user, isAdmin);
  };

  const handleBulkDeleteRecords = async (
    targetRecords: MeterRecord[],
    onProgress: (done: number, total: number) => void
  ) => {
    if (!user || !isAdmin || targetRecords.length === 0) return;
    const queuedIds = new Set(offlineQueue.map((q) => q.queueId));
    const localTargets = targetRecords.filter((r) => queuedIds.has(r.recordId));
    const cloudTargets = targetRecords.filter((r) => !queuedIds.has(r.recordId));

    if (localTargets.length > 0) {
      for (const r of localTargets) {
        await removeFromOfflineQueue(r.recordId);
      }
      setOfflineQueue(await getOfflineQueue());
    }

    const result =
      cloudTargets.length > 0
        ? await deleteMeterRecordsBulkAdmin(cloudTargets, onProgress)
        : { deleted: 0, failed: 0, errors: [] };

    const totalDeleted = localTargets.length + result.deleted;
    await loadAllData(user, isAdmin);

    if (result.failed > 0 && totalDeleted === 0) {
      throw new Error(result.errors[0] || 'Could not delete records.');
    }
    showToast(
      result.failed > 0
        ? lang === 'en'
          ? `${totalDeleted} deleted, ${result.failed} failed.`
          : `${totalDeleted} डिलीट हुए, ${result.failed} फेल हुए।`
        : lang === 'en'
        ? `${totalDeleted} records deleted.`
        : `${totalDeleted} रिकॉर्ड हटा दिए गए।`
    );
  };

  const handleSeedSample = async () => {
    if (!user || !isAdmin) return;
    setSeeding(true);
    try {
      await seedSampleDataset(user.uid, currentEmployeeName);
      showToast(t('sampleLoaded'));
      await loadAllData(user, isAdmin);
    } finally {
      setSeeding(false);
    }
  };

  const handleDownloadBackup = () => {
    downloadJsonBackup({
      app: 'SHINFIELD Street Light Meter Management',
      exportedAt: new Date().toISOString(),
      records,
      employees,
      zones,
      wards,
      attendanceLogs,
      offlineQueue,
    });
    showToast(t('exportReady'));
  };

  // Merge offline queued records into visible list seamlessly
  const combinedRecords = useMemo<MeterRecord[]>(() => {
    const queued = offlineQueue.map((q) => ({
      ...q.record,
      submittedOffline: true,
      createdAt: q.queuedAt,
      updatedAt: q.queuedAt,
    }));
    return [...queued, ...records];
  }, [offlineQueue, records]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F9F5] flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#2E7D32] font-medium text-sm">
          <div className="w-5 h-5 rounded-full border-2 border-[#A5D6A7] border-t-[#2E7D32] animate-spin" />
          Loading SHINFIELD...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        lang={lang}
        onToggleLang={toggleLang}
        onSignIn={handleSignIn}
        error={authError}
      />
    );
  }

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: t('navDashboard'), icon: Home },
    { id: 'entry', label: t('navEntry'), icon: PlusCircle },
    { id: 'records', label: t('navRecords'), icon: ClipboardList },
    { id: 'reports', label: t('navReports'), icon: BarChart3 },
    { id: 'team', label: t('navTeam'), icon: Users },
    { id: 'zones', label: t('navZones'), icon: MapIcon },
  ];

  const mobileNavItems = navItems.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#F5F9F5] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#DCE7DC] z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-[#EBF2EB]">
          <div className="w-8 h-8 rounded-xl bg-[#2E7D32] flex items-center justify-center text-white shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <span className="font-bold text-lg tracking-tight text-[#142317] whitespace-nowrap">
            {t('appName')}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'entry') setEditingRecord(null);
                  setActiveTab(item.id);
                }}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#E8F5E9] text-[#2E7D32] font-semibold'
                    : 'text-[#506354] hover:bg-[#F5F9F5] hover:text-[#142317]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#EBF2EB] space-y-2">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#D7EED8] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t('installApp')}
            </button>
          )}
          <button
            type="button"
            onClick={toggleLang}
            className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DCE7DC] text-[#314635] text-xs font-medium flex items-center justify-center gap-2 hover:bg-[#F5F9F5] cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#2E7D32]" />
            {t('language')}
          </button>

          <div className="px-3 py-2 rounded-xl bg-[#F5F9F5]">
            <div className="text-xs font-semibold text-[#142317] truncate">{currentEmployeeName}</div>
            <div className="text-[11px] text-[#506354] truncate">
              {isAdmin ? t('roleAdmin') : t('roleEmployee')} · {currentEmployeeId}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#506354] hover:text-red-700 hover:bg-red-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t('signOut')}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Top Header (56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/95 backdrop-blur-md border-b border-[#DCE7DC] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#2E7D32] flex items-center justify-center text-white shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <span className="font-bold text-base text-[#142317] truncate">{t('appName')}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('zones')}
            className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium cursor-pointer ${
              activeTab === 'zones' ? 'bg-[#E8F5E9] text-[#2E7D32]' : 'text-[#506354]'
            }`}
          >
            {t('navZones')}
          </button>
          <button
            type="button"
            onClick={toggleLang}
            className="min-h-[36px] px-2.5 rounded-lg bg-[#E8F5E9] text-[#2E7D32] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {t('language')}
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#506354] hover:bg-red-50 hover:text-red-600 cursor-pointer"
            aria-label={t('signOut')}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-10">
        {/* Offline Banner (only shown when actually offline or queued items exist) */}
        {(!isOnline || offlineQueue.length > 0) && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {!isOnline ? <WifiOff className="w-3.5 h-3.5 shrink-0" /> : <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} />}
              <span>
                {!isOnline ? t('offline') : t('online')}
                {offlineQueue.length > 0 ? ` · ${offlineQueue.length} ${t('pendingSync')}` : ''}
              </span>
            </div>
            {isOnline && offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={() => void syncOfflineQueue()}
                disabled={syncing}
                className="font-semibold underline cursor-pointer whitespace-nowrap"
              >
                {syncing ? t('syncing') : t('syncNow')}
              </button>
            )}
          </div>
        )}

        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          {activeTab === 'dashboard' && (
            <DashboardView
              lang={lang}
              records={combinedRecords}
              isAdmin={isAdmin}
              offlineCount={offlineQueue.length}
              isOnline={isOnline}
              loading={dataLoading}
              seeding={seeding}
              onAddNew={() => {
                setEditingRecord(null);
                setActiveTab('entry');
              }}
              onOpenRecords={() => setActiveTab('records')}
              onSelectRecord={(rec) => {
                setInitialSelectedRecord(rec);
                setActiveTab('records');
              }}
              onSeedSample={handleSeedSample}
              onDownloadBackup={handleDownloadBackup}
              onSyncOffline={syncOfflineQueue}
              onOpenImport={() => setShowImportModal(true)}
            />
          )}

          {activeTab === 'entry' && (
            <MeterEntryForm
              lang={lang}
              zones={zones}
              wards={wards}
              existingRecords={combinedRecords}
              editingRecord={editingRecord}
              currentEmployeeId={currentEmployeeId}
              currentEmployeeName={currentEmployeeName}
              currentUid={user.uid}
              isOnline={isOnline}
              onSaveOnline={handleSaveOnline}
              onSaveOffline={handleSaveOffline}
              onCancel={() => {
                setEditingRecord(null);
                setActiveTab('dashboard');
              }}
            />
          )}

          {activeTab === 'records' && (
            <RecordsView
              lang={lang}
              records={combinedRecords}
              zones={zones}
              isAdmin={isAdmin}
              initialSelected={initialSelectedRecord}
              onClearInitialSelected={() => setInitialSelectedRecord(null)}
              onEdit={(rec) => {
                setEditingRecord(rec);
                setActiveTab('entry');
              }}
              onDelete={handleDeleteRecord}
              onBulkDelete={handleBulkDeleteRecords}
              onAddNew={() => {
                setEditingRecord(null);
                setActiveTab('entry');
              }}
              onOpenImport={() => setShowImportModal(true)}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView lang={lang} records={combinedRecords} onToast={showToast} />
          )}

          {activeTab === 'team' && (
            <TeamView
              lang={lang}
              isAdmin={isAdmin}
              employees={employees}
              records={combinedRecords}
              zones={zones}
              attendanceLogs={attendanceLogs}
              currentEmployeeId={currentEmployeeId}
              currentEmployeeName={currentEmployeeName}
              currentUid={user.uid}
              onSaveEmployee={async (emp, isNew) => {
                await saveEmployee(emp, isNew);
                showToast(t('employeeSaved'));
                await loadAllData(user, isAdmin);
              }}
              onDeleteEmployee={async (empId) => {
                await deleteEmployee(empId);
                await loadAllData(user, isAdmin);
              }}
              onCheckIn={async (log) => {
                await createAttendanceCheckIn(log);
                await loadAllData(user, isAdmin);
              }}
              onCheckOut={async (logId, notes) => {
                await markAttendanceCheckOut(logId, notes);
                await loadAllData(user, isAdmin);
              }}
              onViewEmployeeRecord={(rec) => {
                setInitialSelectedRecord(rec);
                setActiveTab('records');
              }}
            />
          )}

          {activeTab === 'zones' && (
            <ZonesView
              lang={lang}
              isAdmin={isAdmin}
              zones={zones}
              wards={wards}
              onAddZone={async (z) => {
                await saveZone(z, true);
                await loadAllData(user, isAdmin);
              }}
              onDeleteZone={async (id) => {
                await deleteZone(id);
                await loadAllData(user, isAdmin);
              }}
              onAddWard={async (w) => {
                await saveWard(w, true);
                await loadAllData(user, isAdmin);
              }}
              onDeleteWard={async (id) => {
                await deleteWard(id);
                await loadAllData(user, isAdmin);
              }}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (64px) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DCE7DC] pb-safe">
        <div className="grid grid-cols-5 h-16 items-center">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'entry') setEditingRecord(null);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-[#2E7D32]' : 'text-[#6B7E6F]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium mt-0.5 truncate max-w-[68px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Excel / CSV Bulk Import Modal */}
      {showImportModal && (
        <ExcelImportModal
          lang={lang}
          existingRecords={combinedRecords}
          zones={zones}
          employeeId={currentEmployeeId}
          employeeName={currentEmployeeName}
          uid={user.uid}
          onClose={() => setShowImportModal(false)}
          onImported={async (count) => {
            showToast(
              lang === 'en'
                ? `${count} records imported from Excel!`
                : `Excel से ${count} रिकॉर्ड जुड़ गए!`
            );
            await loadAllData(user, isAdmin);
          }}
        />
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl bg-[#142317] text-white text-sm font-medium shadow-lg animate-enter whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
