import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Image as ImageIcon, Loader2, MapPin, Trash2 } from 'lucide-react';
import {
  FIELD_LIMITS,
  REGEX,
  generateRecordId,
  getTodayIso,
  normalizeIvrs,
  normalizeMeterNo,
  type ConnectionType,
  type Language,
  type MeterRecord,
  type PhaseType,
  type RecordStatus,
  type WardItem,
  type ZoneItem,
} from '../types';
import { getTranslator } from '../i18n';
import { captureOneTimeGps, compressMeterPhoto, type CompressedPhoto } from '../utils/media';
import { checkIvrsExists } from '../services/firestoreService';

interface MeterEntryFormProps {
  lang: Language;
  zones: ZoneItem[];
  wards: WardItem[];
  existingRecords: MeterRecord[];
  editingRecord: MeterRecord | null;
  currentEmployeeId: string;
  currentEmployeeName: string;
  currentUid: string;
  isOnline: boolean;
  onSaveOnline: (
    record: Omit<MeterRecord, 'createdAt' | 'updatedAt'>,
    photo: CompressedPhoto | null,
    isEdit: boolean
  ) => Promise<void>;
  onSaveOffline: (
    record: Omit<MeterRecord, 'createdAt' | 'updatedAt'>,
    photo: CompressedPhoto | null
  ) => Promise<void>;
  onCancel: () => void;
}

export const MeterEntryForm: React.FC<MeterEntryFormProps> = ({
  lang,
  zones,
  wards,
  existingRecords,
  editingRecord,
  currentEmployeeId,
  currentEmployeeName,
  currentUid,
  isOnline,
  onSaveOnline,
  onSaveOffline,
  onCancel,
}) => {
  const t = getTranslator(lang);
  const isEdit = !!editingRecord;

  const [date, setDate] = useState(editingRecord?.date || getTodayIso());
  const [ivrsNumber, setIvrsNumber] = useState(editingRecord?.ivrsNumber || '');
  const [oldMeterAvailable, setOldMeterAvailable] = useState<boolean>(
    editingRecord ? editingRecord.oldMeterAvailable : false
  );
  const [oldMeterNumber, setOldMeterNumber] = useState(
    editingRecord ? editingRecord.oldMeterNumber : 'No'
  );
  const [phase, setPhase] = useState<PhaseType>(editingRecord?.phase || '3 Phase');
  const [newMeterNumber, setNewMeterNumber] = useState(editingRecord?.newMeterNumber || '');
  const [oldKwhReading, setOldKwhReading] = useState(
    editingRecord ? String(editingRecord.oldKwhReading) : '00'
  );
  const [newKwhReading, setNewKwhReading] = useState(
    editingRecord ? String(editingRecord.newKwhReading) : ''
  );
  const [location, setLocation] = useState(editingRecord?.location || '');
  const [wardNumber, setWardNumber] = useState(
    editingRecord ? String(editingRecord.wardNumber) : ''
  );
  const [zone, setZone] = useState(editingRecord?.zone || zones[0]?.name || 'Morar');
  const [connectionType, setConnectionType] = useState<ConnectionType>(
    editingRecord?.connectionType || 'Street Light'
  );
  const [panel, setPanel] = useState<boolean>(editingRecord ? editingRecord.panel : true);
  const [circuit, setCircuit] = useState<boolean>(editingRecord ? editingRecord.circuit : true);
  const [status, setStatus] = useState<RecordStatus>(editingRecord?.status || 'completed');
  const [remarks, setRemarks] = useState(editingRecord?.remarks || '');

  // One-time GPS state
  const [gpsLat, setGpsLat] = useState<number | null>(editingRecord?.gpsLat ?? null);
  const [gpsLng, setGpsLng] = useState<number | null>(editingRecord?.gpsLng ?? null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(editingRecord?.gpsAccuracy ?? null);
  const [gpsCapturedAt, setGpsCapturedAt] = useState<string | null>(editingRecord?.gpsCapturedAt ?? null);
  const [gpsLoading, setGpsLoading] = useState(false);

  // Photo state
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-fill Zone when typing a known Ward number
  useEffect(() => {
    const num = Number(wardNumber);
    if (!Number.isFinite(num) || num <= 0) return;
    const match = wards.find((w) => w.wardNumber === num);
    if (match && !isEdit) {
      setZone(match.zoneName);
    }
  }, [wardNumber, wards, isEdit]);

  const handleToggleOldMeter = (available: boolean) => {
    setOldMeterAvailable(available);
    if (!available) {
      setOldMeterNumber('No');
      setOldKwhReading('00');
    } else if (oldMeterNumber === 'No') {
      setOldMeterNumber('');
    }
  };

  const handleCaptureGps = async () => {
    setGpsLoading(true);
    setError(null);
    try {
      const res = await captureOneTimeGps();
      setGpsLat(res.lat);
      setGpsLng(res.lng);
      setGpsAccuracy(res.accuracy);
      setGpsCapturedAt(res.capturedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to capture GPS.');
    } finally {
      setGpsLoading(false);
    }
  };

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoLoading(true);
    setError(null);
    try {
      const compressed = await compressMeterPhoto(file);
      setPhoto(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo compression failed.');
    } finally {
      setPhotoLoading(false);
      e.target.value = '';
    }
  };

  const handleReset = () => {
    if (editingRecord) return;
    setDate(getTodayIso());
    setIvrsNumber('');
    setOldMeterAvailable(false);
    setOldMeterNumber('No');
    setPhase('3 Phase');
    setNewMeterNumber('');
    setOldKwhReading('00');
    setNewKwhReading('');
    setLocation('');
    setWardNumber('');
    setZone(zones[0]?.name || 'Morar');
    setConnectionType('Street Light');
    setPanel(true);
    setCircuit(true);
    setStatus('completed');
    setRemarks('');
    setGpsLat(null);
    setGpsLng(null);
    setGpsAccuracy(null);
    setGpsCapturedAt(null);
    setPhoto(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normIvrs = normalizeIvrs(ivrsNumber);
    const normNewMeter = normalizeMeterNo(newMeterNumber);
    const normOldMeter = oldMeterAvailable ? normalizeMeterNo(oldMeterNumber) : 'No';
    const wardNum = Number(wardNumber);
    const oldKwhNum = Number(oldKwhReading === '' ? 0 : oldKwhReading);
    const newKwhNum = Number(newKwhReading);

    if (!date || !REGEX.date.test(date)) {
      setError(t('requiredField'));
      return;
    }
    if (!normIvrs || normIvrs.length < 3 || normIvrs.length > FIELD_LIMITS.ivrsNumber || !REGEX.ivrs.test(normIvrs)) {
      setError(t('invalidIvrs'));
      return;
    }
    if (oldMeterAvailable && (normOldMeter.length < 3 || !REGEX.meter.test(normOldMeter))) {
      setError(t('invalidMeter'));
      return;
    }
    if (!normNewMeter || normNewMeter.length < 3 || normNewMeter.length > FIELD_LIMITS.meterNumber || !REGEX.meter.test(normNewMeter)) {
      setError(t('invalidMeter'));
      return;
    }
    if (Number.isNaN(oldKwhNum) || oldKwhNum < 0 || Number.isNaN(newKwhNum) || newKwhNum < 0) {
      setError(t('requiredField'));
      return;
    }
    if (location.trim().length < 2) {
      setError(t('requiredField'));
      return;
    }
    if (!Number.isFinite(wardNum) || wardNum < FIELD_LIMITS.wardMin || wardNum > FIELD_LIMITS.wardMax) {
      setError(lang === 'en' ? 'Enter a valid ward number (1–500).' : 'सही वार्ड नंबर दर्ज करें (1–500)।');
      return;
    }
    if (!zone.trim()) {
      setError(t('requiredField'));
      return;
    }

    setSubmitting(true);
    try {
      // Duplicate IVRS check on new entries
      if (!isEdit) {
        const localDup = existingRecords.some((r) => normalizeIvrs(r.ivrsNumber) === normIvrs);
        if (localDup) {
          setError(t('duplicateIvrs'));
          setSubmitting(false);
          return;
        }
        if (isOnline) {
          const remoteDup = await checkIvrsExists(normIvrs);
          if (remoteDup) {
            setError(t('duplicateIvrs'));
            setSubmitting(false);
            return;
          }
        }
      }

      // Attempt one-time GPS capture automatically on submit if not yet captured & online
      let finalLat = gpsLat;
      let finalLng = gpsLng;
      let finalAcc = gpsAccuracy;
      let finalCapturedAt = gpsCapturedAt;
      if (!isEdit && finalLat == null && navigator.geolocation) {
        try {
          const gps = await captureOneTimeGps();
          finalLat = gps.lat;
          finalLng = gps.lng;
          finalAcc = gps.accuracy;
          finalCapturedAt = gps.capturedAt;
        } catch {
          // Proceed gracefully even if user blocks GPS
        }
      }

      const recordId = editingRecord?.recordId || generateRecordId(date);
      const photoId = photo ? `PH-${recordId}` : editingRecord?.photoId || '';

      const payload: Omit<MeterRecord, 'createdAt' | 'updatedAt'> = {
        recordId,
        date,
        ivrsNumber: normIvrs,
        oldMeterAvailable,
        oldMeterNumber: normOldMeter.slice(0, FIELD_LIMITS.meterNumber),
        phase,
        newMeterNumber: normNewMeter.slice(0, FIELD_LIMITS.meterNumber),
        oldKwhReading: oldKwhNum,
        newKwhReading: newKwhNum,
        location: location.trim().slice(0, FIELD_LIMITS.location),
        wardNumber: wardNum,
        zone: zone.trim().slice(0, FIELD_LIMITS.zone),
        connectionType,
        panel,
        circuit,
        remarks: remarks.trim().slice(0, FIELD_LIMITS.remarks),
        gpsLat: finalLat,
        gpsLng: finalLng,
        gpsAccuracy: finalAcc,
        gpsCapturedAt: finalCapturedAt,
        photoId,
        photoCount: photo ? 1 : editingRecord?.photoCount || 0,
        status,
        recordType: oldMeterAvailable ? 'replacement' : 'new_installation',
        employeeId: editingRecord?.employeeId || currentEmployeeId,
        employeeName: editingRecord?.employeeName || currentEmployeeName,
        createdByUid: editingRecord?.createdByUid || currentUid,
        submittedOffline: !isOnline,
        syncedAt: isOnline ? new Date().toISOString() : null,
      };

      if (!isOnline && !isEdit) {
        await onSaveOffline(payload, photo);
      } else {
        await onSaveOnline(payload, photo, isEdit);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed.';
      if (msg === 'DUPLICATE_IVRS') setError(t('duplicateIvrs'));
      else setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const segmentedBtn = (active: boolean) =>
    `flex-1 min-h-[44px] px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-[#2E7D32] text-white shadow-xs'
        : 'bg-[#F5F9F5] text-[#314635] hover:bg-[#E8F5E9]'
    }`;

  const inputCls =
    'w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CEDDCF] text-[15px] text-[#142317] placeholder:text-[#869B8A] focus:outline-none focus:border-[#2E7D32] focus:ring-2 focus:ring-[#A5D6A7]/50 transition';

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl mx-auto space-y-5 animate-enter pb-8">
      <div className="bg-white border border-[#DCE7DC] rounded-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EBF2EB]">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#142317]">
              {isEdit ? t('formTitleEdit') : t('formTitleNew')}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#506354]">{t('formSubtitle')}</p>
          </div>
          {!isEdit && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-medium text-[#506354] hover:text-[#2E7D32] px-3 py-2 rounded-lg hover:bg-[#E8F5E9] cursor-pointer"
            >
              {t('reset')}
            </button>
          )}
        </div>

        {error && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
            {error}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* 1. Date */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              1. {t('date')} *
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              disabled={isEdit && false}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          {/* 2. IVRS Number */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              2. {t('ivrsNumber')} *
            </label>
            <input
              type="text"
              value={ivrsNumber}
              onChange={(e) => setIvrsNumber(e.target.value.toUpperCase())}
              placeholder={t('ivrsPlaceholder')}
              required
              readOnly={isEdit}
              maxLength={FIELD_LIMITS.ivrsNumber}
              className={`${inputCls} font-mono uppercase ${isEdit ? 'bg-[#F5F9F5] text-[#506354]' : ''}`}
            />
          </div>

          {/* 3. Old Meter Available */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              3. {t('oldMeterAvailable')} *
            </label>
            <div className="flex gap-2 p-1 bg-[#EBF2EB] rounded-xl">
              <button
                type="button"
                onClick={() => handleToggleOldMeter(false)}
                className={segmentedBtn(!oldMeterAvailable)}
              >
                {t('no')}
              </button>
              <button
                type="button"
                onClick={() => handleToggleOldMeter(true)}
                className={segmentedBtn(oldMeterAvailable)}
              >
                {t('yes')}
              </button>
            </div>
          </div>

          {/* 4. Old Meter Number */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              4. {t('oldMeterNumber')}
            </label>
            <input
              type="text"
              value={oldMeterNumber}
              onChange={(e) => setOldMeterNumber(e.target.value.toUpperCase())}
              placeholder={t('oldMeterPlaceholder')}
              disabled={!oldMeterAvailable}
              required={oldMeterAvailable}
              maxLength={FIELD_LIMITS.meterNumber}
              className={`${inputCls} font-mono uppercase ${!oldMeterAvailable ? 'bg-[#F5F9F5] text-[#6B7E6F]' : ''}`}
            />
          </div>

          {/* 5. Phase */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              5. {t('phase')} *
            </label>
            <div className="flex gap-2 p-1 bg-[#EBF2EB] rounded-xl">
              <button type="button" onClick={() => setPhase('1 Phase')} className={segmentedBtn(phase === '1 Phase')}>
                {t('phase1')}
              </button>
              <button type="button" onClick={() => setPhase('3 Phase')} className={segmentedBtn(phase === '3 Phase')}>
                {t('phase3')}
              </button>
            </div>
          </div>

          {/* 6. New Meter Number */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              6. {t('newMeterNumber')} *
            </label>
            <input
              type="text"
              value={newMeterNumber}
              onChange={(e) => setNewMeterNumber(e.target.value.toUpperCase())}
              placeholder={t('newMeterPlaceholder')}
              required
              maxLength={FIELD_LIMITS.meterNumber}
              className={`${inputCls} font-mono uppercase`}
            />
          </div>

          {/* 7. Old KWH Reading */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              7. {t('oldKwhReading')} *
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={oldKwhReading}
              onChange={(e) => setOldKwhReading(e.target.value)}
              required
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          {/* 8. New KWH Reading */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              8. {t('newKwhReading')} *
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={newKwhReading}
              onChange={(e) => setNewKwhReading(e.target.value)}
              placeholder="e.g. 6.7"
              required
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          {/* 9. Location */}
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              9. {t('location')} *
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t('locationPlaceholder')}
              required
              maxLength={FIELD_LIMITS.location}
              className={inputCls}
            />
          </div>

          {/* 10. Ward Number */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              10. {t('wardNumber')} *
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              value={wardNumber}
              onChange={(e) => setWardNumber(e.target.value)}
              placeholder="e.g. 25"
              required
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          {/* 11. Zone */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              11. {t('zone')} *
            </label>
            <select
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              required
              className={inputCls}
            >
              <option value="">{t('selectZone')}</option>
              {zones.map((z) => (
                <option key={z.zoneId} value={z.name}>
                  {lang === 'hi' && z.nameHi ? `${z.nameHi} (${z.name})` : z.name}
                </option>
              ))}
            </select>
          </div>

          {/* 12. Connection Type */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              12. {t('connectionType')} *
            </label>
            <div className="flex gap-2 p-1 bg-[#EBF2EB] rounded-xl">
              <button
                type="button"
                onClick={() => setConnectionType('Street Light')}
                className={segmentedBtn(connectionType === 'Street Light')}
              >
                {t('streetLight')}
              </button>
              <button
                type="button"
                onClick={() => setConnectionType('Other')}
                className={segmentedBtn(connectionType === 'Other')}
              >
                {t('other')}
              </button>
            </div>
          </div>

          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              {t('status')} *
            </label>
            <div className="flex gap-2 p-1 bg-[#EBF2EB] rounded-xl">
              <button
                type="button"
                onClick={() => setStatus('completed')}
                className={segmentedBtn(status === 'completed')}
              >
                {t('completed')}
              </button>
              <button
                type="button"
                onClick={() => setStatus('pending')}
                className={segmentedBtn(status === 'pending')}
              >
                {t('pending')}
              </button>
            </div>
          </div>

          {/* 13. Panel */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              13. {t('panel')} *
            </label>
            <div className="flex gap-2 p-1 bg-[#EBF2EB] rounded-xl">
              <button type="button" onClick={() => setPanel(true)} className={segmentedBtn(panel)}>
                {t('yes')}
              </button>
              <button type="button" onClick={() => setPanel(false)} className={segmentedBtn(!panel)}>
                {t('no')}
              </button>
            </div>
          </div>

          {/* 14. Circuit */}
          <div>
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              14. {t('circuit')} *
            </label>
            <div className="flex gap-2 p-1 bg-[#EBF2EB] rounded-xl">
              <button type="button" onClick={() => setCircuit(true)} className={segmentedBtn(circuit)}>
                {t('yes')}
              </button>
              <button type="button" onClick={() => setCircuit(false)} className={segmentedBtn(!circuit)}>
                {t('no')}
              </button>
            </div>
          </div>

          {/* 15. Remarks */}
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[#142317] mb-1.5">
              15. {t('remarks')}
            </label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              maxLength={FIELD_LIMITS.remarks}
              placeholder={t('remarksPlaceholder')}
              className={`${inputCls} resize-none`}
            />
          </div>

          {/* 16. GPS Location */}
          <div className="sm:col-span-2 pt-3 border-t border-[#EBF2EB]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[#142317]">16. {t('gpsLocation')}</div>
                <div className="text-xs text-[#506354] mt-0.5">
                  {gpsLat != null && gpsLng != null ? (
                    <span className="font-mono tabular-nums text-[#2E7D32] font-medium">
                      {gpsLat}, {gpsLng} {gpsAccuracy ? `(±${gpsAccuracy}m)` : ''}
                    </span>
                  ) : (
                    t('gpsHint')
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCaptureGps()}
                disabled={gpsLoading}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-medium hover:bg-[#D7EED8] transition-colors cursor-pointer shrink-0"
              >
                {gpsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : gpsLat != null ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <MapPin className="w-4 h-4" />
                )}
                {gpsLoading ? t('capturingGps') : gpsLat != null ? t('gpsCaptured') : t('captureGps')}
              </button>
            </div>
          </div>

          {/* 17. Meter Photo */}
          <div className="sm:col-span-2 pt-3 border-t border-[#EBF2EB]">
            <div className="text-sm font-medium text-[#142317] mb-2">17. {t('meterPhoto')}</div>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handlePhotoPick(e)}
                className="sr-only"
                tabIndex={-1}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoPick(e)}
                className="sr-only"
                tabIndex={-1}
              />

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-medium hover:bg-[#D7EED8] transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                {t('takePhoto')}
              </button>

              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#DCE7DC] text-[#142317] text-sm font-medium hover:bg-[#F5F9F5] transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-[#2E7D32]" />
                {t('uploadGallery')}
              </button>

              {photoLoading && <Loader2 className="w-5 h-5 animate-spin text-[#2E7D32]" />}
            </div>

            {photo && (
              <div className="mt-3 flex items-center gap-3 p-2.5 rounded-xl bg-[#F5F9F5] border border-[#DCE7DC]">
                <img
                  src={photo.dataUrl}
                  alt="Meter preview"
                  className="w-20 h-16 rounded-lg object-cover border border-[#DCE7DC]"
                />
                <div className="flex-1 min-w-0 text-xs text-[#506354]">
                  <div className="font-medium text-[#142317]">{lang === 'en' ? 'Ready to save' : 'सेव करने के लिए तैयार'}</div>
                  <div className="font-mono tabular-nums mt-0.5">{Math.round(photo.sizeBytes / 1024)} KB · JPEG</div>
                </div>
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  className="p-2.5 rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
                  aria-label={t('removePhoto')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sticky/Bottom Action Bar */}
        <div className="mt-6 pt-4 border-t border-[#EBF2EB] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white border border-[#DCE7DC] text-[#506354] text-sm font-medium hover:bg-[#F5F9F5] cursor-pointer"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#2E7D32] hover:bg-[#236326] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer active:scale-[0.99]"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting
              ? t('saving')
              : isEdit
              ? t('updateRecord')
              : !isOnline
              ? t('saveOffline')
              : t('submitRecord')}
          </button>
        </div>
      </div>
    </form>
  );
};
