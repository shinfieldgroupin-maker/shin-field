import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Database, Download, Plus, RefreshCw, Upload } from 'lucide-react';
import { formatDateDisplay, getTodayIso, type Language, type MeterRecord } from '../types';
import { getTranslator } from '../i18n';

interface DashboardViewProps {
  lang: Language;
  records: MeterRecord[];
  isAdmin: boolean;
  offlineCount: number;
  isOnline: boolean;
  loading: boolean;
  seeding: boolean;
  onAddNew: () => void;
  onOpenRecords: () => void;
  onSelectRecord: (record: MeterRecord) => void;
  onSeedSample: () => Promise<void>;
  onDownloadBackup: () => void;
  onSyncOffline: () => Promise<void>;
  onOpenImport: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  records,
  isAdmin,
  offlineCount,
  isOnline,
  loading,
  seeding,
  onAddNew,
  onOpenRecords,
  onSelectRecord,
  onSeedSample,
  onDownloadBackup,
  onSyncOffline,
  onOpenImport,
}) => {
  const t = getTranslator(lang);
  const today = getTodayIso();

  const stats = useMemo(() => {
    const total = records.length;
    const todayEntries = records.filter((r) => r.date === today).length;
    const newInstalled = records.filter((r) => r.recordType === 'new_installation').length;
    const oldReplaced = records.filter((r) => r.recordType === 'replacement').length;
    const pending = records.filter((r) => r.status === 'pending').length;
    const completed = records.filter((r) => r.status === 'completed').length;

    const wardMap = new Map<string, number>();
    const zoneMap = new Map<string, number>();
    records.forEach((r) => {
      const wardKey = `W-${r.wardNumber}`;
      wardMap.set(wardKey, (wardMap.get(wardKey) || 0) + 1);
      zoneMap.set(r.zone, (zoneMap.get(r.zone) || 0) + 1);
    });

    const wardData = Array.from(wardMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const zoneData = Array.from(zoneMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return { total, todayEntries, newInstalled, oldReplaced, pending, completed, wardData, zoneData };
  }, [records, today]);

  const kpiCards = [
    { label: t('totalEntries'), value: stats.total, highlight: true },
    { label: t('todayEntries'), value: stats.todayEntries },
    { label: t('newInstalled'), value: stats.newInstalled },
    { label: t('oldReplaced'), value: stats.oldReplaced },
    { label: t('completedRecords'), value: stats.completed },
    { label: t('pendingRecords'), value: stats.pending },
  ];

  return (
    <div className="space-y-6 animate-enter">
      {/* Compact Header Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142317]">{t('welcomeBack')}</h1>
          <p className="mt-0.5 text-sm text-[#506354]">
            {lang === 'en'
              ? `${stats.total} records · ${stats.zoneData.length} active zones`
              : `${stats.total} रिकॉर्ड · ${stats.zoneData.length} सक्रिय ज़ोन`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {offlineCount > 0 && isOnline && (
            <button
              type="button"
              onClick={() => void onSyncOffline()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium hover:bg-amber-100 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              {t('syncNow')} ({offlineCount})
            </button>
          )}
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-semibold hover:bg-[#D7EED8] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            {t('importExcel')}
          </button>
          <button
            type="button"
            onClick={onDownloadBackup}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#DCE7DC] text-[#142317] text-sm font-medium hover:bg-[#E8F5E9] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#2E7D32]" />
            {t('autoBackup')}
          </button>
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2E7D32] hover:bg-[#236326] text-white text-sm font-semibold transition-colors shadow-xs cursor-pointer whitespace-nowrap active:scale-[0.99]"
          >
            <Plus className="w-4 h-4" />
            {t('quickAddEntry')}
          </button>
        </div>
      </div>

      {/* 6 Core KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {kpiCards.map((item) => (
          <div
            key={item.label}
            className={`rounded-2xl p-4 border transition-colors ${
              item.highlight
                ? 'bg-[#E8F5E9] border-[#A5D6A7]'
                : 'bg-white border-[#DCE7DC]'
            }`}
          >
            <div className="text-xs font-medium text-[#506354] truncate">{item.label}</div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#142317]">
              {loading ? '—' : item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Empty State with One-Click Sample Seed */}
      {!loading && records.length === 0 && (
        <div className="bg-white border border-[#DCE7DC] rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#E8F5E9] text-[#2E7D32] flex items-center justify-center mx-auto">
            <Database className="w-6 h-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-[#142317]">{t('noRecordsYet')}</h2>
          <p className="mt-1.5 text-sm text-[#506354] max-w-md mx-auto">{t('noRecordsDesc')}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold hover:bg-[#236326] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t('quickAddEntry')}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void onSeedSample()}
                disabled={seeding}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-semibold hover:bg-[#D7EED8] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {seeding ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                {t('loadSampleData')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Charts: Ward-wise & Zone-wise */}
      {records.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#DCE7DC] rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#142317]">{t('wardWise')}</h2>
              <span className="text-xs text-[#506354] tabular-nums">{stats.wardData.length} wards</span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.wardData} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EBF2EB" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#506354', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#506354', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#F1F8F2' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #DCE7DC',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#2E7D32" radius={[8, 8, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#DCE7DC] rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#142317]">{t('zoneWise')}</h2>
              <span className="text-xs text-[#506354] tabular-nums">{stats.zoneData.length} zones</span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.zoneData} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EBF2EB" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#506354', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#506354', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#F1F8F2' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #DCE7DC',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#66BB6A" radius={[8, 8, 0, 0]} maxBarSize={46} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Recent Meter Records List */}
      {records.length > 0 && (
        <div className="bg-white border border-[#DCE7DC] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-[#EBF2EB]">
            <h2 className="text-base font-semibold text-[#142317]">{t('recentEntries')}</h2>
            <button
              type="button"
              onClick={onOpenRecords}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#2E7D32] hover:text-[#236326] cursor-pointer"
            >
              {t('viewAll')}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-[#EBF2EB]">
            {records.slice(0, 6).map((rec) => (
              <button
                key={rec.recordId}
                type="button"
                onClick={() => onSelectRecord(rec)}
                className="w-full px-5 py-3.5 text-left hover:bg-[#F5F9F5] transition-colors flex items-center justify-between gap-4 cursor-pointer min-h-[58px]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#142317] truncate">
                    <span className="font-mono tabular-nums">{rec.ivrsNumber}</span>
                    <span className="text-[#9AB19E]" aria-hidden="true">·</span>
                    <span className="truncate font-medium">{rec.location}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#506354] truncate">
                    <span>{formatDateDisplay(rec.date)}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Ward {rec.wardNumber}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{rec.zone}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{rec.newMeterNumber}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono tabular-nums font-medium text-[#142317]">
                    {rec.newKwhReading} kWh
                  </div>
                  <div
                    className={`mt-0.5 text-xs font-medium ${
                      rec.status === 'completed' ? 'text-[#2E7D32]' : 'text-amber-700'
                    }`}
                  >
                    {rec.status === 'completed' ? t('completed') : t('pending')}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
