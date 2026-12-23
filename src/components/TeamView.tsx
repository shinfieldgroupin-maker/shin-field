import React, { useMemo, useState } from 'react';
import { Clock, MapPin, Pencil, Plus, Trash2, UserCheck, X } from 'lucide-react';
import {
  ENGINEER_AVATAR_PATH,
  formatDateDisplay,
  getTodayIso,
  type AttendanceLog,
  type Employee,
  type Language,
  type MeterRecord,
  type ZoneItem,
} from '../types';
import { getTranslator } from '../i18n';
import { captureOneTimeGps } from '../utils/media';

interface TeamViewProps {
  lang: Language;
  isAdmin: boolean;
  employees: Employee[];
  records: MeterRecord[];
  zones: ZoneItem[];
  attendanceLogs: AttendanceLog[];
  currentEmployeeId: string;
  currentEmployeeName: string;
  currentUid: string;
  onSaveEmployee: (emp: Omit<Employee, 'createdAt' | 'updatedAt'>, isNew: boolean) => Promise<void>;
  onDeleteEmployee: (employeeId: string) => Promise<void>;
  onCheckIn: (log: Omit<AttendanceLog, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onCheckOut: (logId: string, notes: string) => Promise<void>;
  onViewEmployeeRecord: (rec: MeterRecord) => void;
}

export const TeamView: React.FC<TeamViewProps> = ({
  lang,
  isAdmin,
  employees,
  records,
  zones,
  attendanceLogs,
  currentEmployeeId,
  currentEmployeeName,
  currentUid,
  onSaveEmployee,
  onDeleteEmployee,
  onCheckIn,
  onCheckOut,
  onViewEmployeeRecord,
}) => {
  const t = getTranslator(lang);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [historyEmp, setHistoryEmp] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [empId, setEmpId] = useState('');
  const [empName, setEmpName] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empZone, setEmpZone] = useState(zones[0]?.name || 'Morar');
  const [empWard, setEmpWard] = useState('');
  const [empStatus, setEmpStatus] = useState<'active' | 'inactive'>('active');
  const [empAuthUid, setEmpAuthUid] = useState('');

  const [attBusy, setAttBusy] = useState(false);

  const recordCountByEmp = useMemo(() => {
    const map = new Map<string, number>();
    records.forEach((r) => map.set(r.employeeId, (map.get(r.employeeId) || 0) + 1));
    return map;
  }, [records]);

  const activeShiftToday = useMemo(
    () =>
      attendanceLogs.find(
        (l) => l.createdByUid === currentUid && l.date === getTodayIso() && l.status === 'checked_in'
      ),
    [attendanceLogs, currentUid]
  );

  const openAdd = () => {
    setEditing(null);
    setEmpId(`EMP-${Math.floor(100 + Math.random() * 900)}`);
    setEmpName('');
    setEmpMobile('');
    setEmpEmail('');
    setEmpZone(zones[0]?.name || 'Morar');
    setEmpWard('');
    setEmpStatus('active');
    setEmpAuthUid('');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setEmpId(emp.employeeId);
    setEmpName(emp.name);
    setEmpMobile(emp.mobile);
    setEmpEmail(emp.email || '');
    setEmpZone(emp.zone);
    setEmpWard(emp.assignedWard ? String(emp.assignedWard) : '');
    setEmpStatus(emp.status);
    setEmpAuthUid(emp.authUid || '');
    setError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!empId.trim() || empName.trim().length < 2 || empMobile.trim().length < 10) {
      setError(t('requiredField'));
      return;
    }
    setSaving(true);
    try {
      await onSaveEmployee(
        {
          employeeId: empId.trim().toUpperCase().replace(/\s+/g, '-'),
          name: empName.trim(),
          mobile: empMobile.trim(),
          email: empEmail.trim(),
          zone: empZone,
          assignedWard: empWard ? Number(empWard) : null,
          status: empStatus,
          authUid: empAuthUid.trim(),
          createdByUid: editing?.createdByUid || currentUid,
        },
        !editing
      );
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save employee.');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkCheckIn = async () => {
    setAttBusy(true);
    try {
      let lat: number | null = null;
      let lng: number | null = null;
      try {
        const gps = await captureOneTimeGps();
        lat = gps.lat;
        lng = gps.lng;
      } catch {
        // Proceed without GPS if unavailable
      }
      const now = new Date();
      await onCheckIn({
        logId: `ATT-${Date.now().toString(36).toUpperCase()}`,
        employeeId: currentEmployeeId,
        employeeName: currentEmployeeName,
        date: getTodayIso(),
        checkInTime: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        gpsLat: lat,
        gpsLng: lng,
        notes: 'Shift started',
        status: 'checked_in',
        createdByUid: currentUid,
      });
    } finally {
      setAttBusy(false);
    }
  };

  const handleMarkCheckOut = async () => {
    if (!activeShiftToday) return;
    setAttBusy(true);
    try {
      await onCheckOut(activeShiftToday.logId, 'Shift completed');
    } finally {
      setAttBusy(false);
    }
  };

  const historyRecords = useMemo(() => {
    if (!historyEmp) return [];
    return records.filter((r) => r.employeeId === historyEmp.employeeId);
  }, [historyEmp, records]);

  const inputCls =
    'w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#CEDDCF] text-sm text-[#142317] focus:outline-none focus:border-[#2E7D32] focus:ring-2 focus:ring-[#A5D6A7]/50';

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142317]">{t('teamTitle')}</h1>
          <p className="text-sm text-[#506354]">
            {lang === 'en'
              ? 'Manage field employees, entry history, and one-time shift check-ins.'
              : 'कर्मचारी, एंट्री हिस्ट्री और शिफ्ट उपस्थिति प्रबंधन।'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {activeShiftToday ? (
            <button
              type="button"
              disabled={attBusy}
              onClick={() => void handleMarkCheckOut()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-semibold hover:bg-amber-100 cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              {t('checkOut')}
            </button>
          ) : (
            <button
              type="button"
              disabled={attBusy}
              onClick={() => void handleMarkCheckIn()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-semibold hover:bg-[#D7EED8] cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              {t('checkIn')}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold hover:bg-[#236326] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t('addEmployee')}
            </button>
          )}
        </div>
      </div>

      {/* Employee Directory */}
      <div className="bg-white border border-[#DCE7DC] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EBF2EB] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#142317]">
            {isAdmin ? (lang === 'en' ? 'Field Employees' : 'फील्ड कर्मचारी') : t('myProfile')}
          </h2>
          <span className="text-xs text-[#506354] tabular-nums">{employees.length}</span>
        </div>

        {employees.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#506354]">{t('noEmployees')}</div>
        ) : (
          <div className="divide-y divide-[#EBF2EB]">
            {employees.map((emp) => (
              <div
                key={emp.employeeId}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={ENGINEER_AVATAR_PATH}
                    alt={emp.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-[#DCE7DC] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#142317] truncate">{emp.name}</span>
                      <span className="text-xs font-mono text-[#2E7D32]">{emp.employeeId}</span>
                    </div>
                    <div className="text-xs text-[#506354] mt-0.5 truncate">
                      <span className="font-mono">{emp.mobile}</span>
                      <span className="mx-1.5">·</span>
                      <span>{emp.zone}</span>
                      {emp.assignedWard ? (
                        <>
                          <span className="mx-1.5">·</span>
                          <span>Ward {emp.assignedWard}</span>
                        </>
                      ) : null}
                      <span className="mx-1.5">·</span>
                      <span>{emp.status === 'active' ? t('active') : t('inactive')}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setHistoryEmp(emp)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F5F9F5] hover:bg-[#E8F5E9] text-xs font-semibold text-[#2E7D32] cursor-pointer tabular-nums"
                  >
                    {recordCountByEmp.get(emp.employeeId) || 0} {t('entriesCount')} · {t('viewHistory')}
                  </button>
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(emp)}
                        className="p-2 rounded-lg text-[#2E7D32] hover:bg-[#E8F5E9] cursor-pointer"
                        aria-label={t('editEmployee')}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteEmployee(emp.employeeId)}
                        className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label={t('delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Attendance Logs */}
      <div className="bg-white border border-[#DCE7DC] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EBF2EB]">
          <h2 className="text-base font-semibold text-[#142317]">{t('attendanceTitle')}</h2>
        </div>
        {attendanceLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#506354]">
            {lang === 'en' ? 'No attendance logs recorded yet.' : 'अभी कोई उपस्थिति दर्ज नहीं है।'}
          </div>
        ) : (
          <div className="divide-y divide-[#EBF2EB]">
            {attendanceLogs.slice(0, 20).map((log) => (
              <div key={log.logId} className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-[#142317] truncate">
                    {log.employeeName} <span className="font-mono text-xs text-[#506354]">({log.employeeId})</span>
                  </div>
                  <div className="text-xs text-[#506354] mt-0.5 flex flex-wrap items-center gap-x-2">
                    <span className="font-mono tabular-nums">{formatDateDisplay(log.date)}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">In {log.checkInTime}</span>
                    {log.checkOutTime && (
                      <>
                        <span>·</span>
                        <span className="font-mono tabular-nums">Out {log.checkOutTime}</span>
                      </>
                    )}
                    {log.gpsLat != null && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-[#2E7D32] font-mono">
                          <MapPin className="w-3 h-3" /> {log.gpsLat.toFixed(4)}, {log.gpsLng?.toFixed(4)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    log.status === 'checked_in' ? 'text-[#2E7D32]' : 'text-[#506354]'
                  }`}
                >
                  {log.status === 'checked_in' ? t('checkedIn') : t('checkedOut')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Employee Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#DCE7DC] shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#142317]">
                {editing ? t('editEmployee') : t('addEmployee')}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="p-2 text-[#506354] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <div className="p-3 rounded-xl bg-red-50 text-xs text-red-700">{error}</div>}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#506354] mb-1">{t('employeeId')} *</label>
                <input
                  value={empId}
                  onChange={(e) => setEmpId(e.target.value.toUpperCase())}
                  readOnly={!!editing}
                  required
                  className={`${inputCls} font-mono uppercase ${editing ? 'bg-[#F5F9F5]' : ''}`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#506354] mb-1">{t('employeeName')} *</label>
                <input value={empName} onChange={(e) => setEmpName(e.target.value)} required className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#506354] mb-1">{t('mobileNumber')} *</label>
                <input
                  value={empMobile}
                  onChange={(e) => setEmpMobile(e.target.value)}
                  required
                  inputMode="tel"
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#506354] mb-1">{t('emailOptional')}</label>
                <input value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} type="email" className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#506354] mb-1">{t('zone')} *</label>
                  <select value={empZone} onChange={(e) => setEmpZone(e.target.value)} className={inputCls}>
                    {zones.map((z) => (
                      <option key={z.zoneId} value={z.name}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#506354] mb-1">{t('assignedWard')}</label>
                  <input
                    value={empWard}
                    onChange={(e) => setEmpWard(e.target.value)}
                    type="number"
                    min={1}
                    max={500}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#506354] mb-1">{t('status')}</label>
                  <select
                    value={empStatus}
                    onChange={(e) => setEmpStatus(e.target.value as 'active' | 'inactive')}
                    className={inputCls}
                  >
                    <option value="active">{t('active')}</option>
                    <option value="inactive">{t('inactive')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#506354] mb-1">Auth UID (Optional)</label>
                  <input value={empAuthUid} onChange={(e) => setEmpAuthUid(e.target.value)} className={`${inputCls} font-mono text-xs`} />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="min-h-[42px] px-4 rounded-xl border border-[#DCE7DC] text-sm font-medium text-[#506354] cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold hover:bg-[#236326] disabled:opacity-60 cursor-pointer"
              >
                {saving ? t('saving') : t('saveEmployee')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Employee Entry History Modal */}
      {historyEmp && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setHistoryEmp(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full max-h-[80vh] overflow-y-auto border border-[#DCE7DC] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white px-5 py-4 border-b border-[#EBF2EB] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#142317]">{historyEmp.name}</h3>
                <p className="text-xs text-[#506354] font-mono">
                  {historyEmp.employeeId} · {historyRecords.length} {t('entriesCount')}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryEmp(null)} className="p-2 text-[#506354] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-[#EBF2EB]">
              {historyRecords.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#506354]">{t('noRecordsYet')}</div>
              ) : (
                historyRecords.map((rec) => (
                  <button
                    key={rec.recordId}
                    type="button"
                    onClick={() => {
                      setHistoryEmp(null);
                      onViewEmployeeRecord(rec);
                    }}
                    className="w-full px-5 py-3.5 text-left hover:bg-[#F5F9F5] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <div className="font-mono text-sm font-semibold text-[#142317]">{rec.ivrsNumber}</div>
                      <div className="text-xs text-[#506354]">
                        {formatDateDisplay(rec.date)} · Ward {rec.wardNumber} · {rec.location}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-medium text-[#2E7D32]">{rec.newKwhReading} kWh</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
