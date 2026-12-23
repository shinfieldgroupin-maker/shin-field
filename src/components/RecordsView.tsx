import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatDateDisplay,
  formatTimestamp,
  type Language,
  type MeterPhoto,
  type MeterRecord,
  type ZoneItem,
} from '../types';
import { getTranslator } from '../i18n';
import { fetchMeterPhoto } from '../services/firestoreService';

interface RecordsViewProps {
  lang: Language;
  records: MeterRecord[];
  zones: ZoneItem[];
  isAdmin: boolean;
  initialSelected: MeterRecord | null;
  onClearInitialSelected: () => void;
  onEdit: (record: MeterRecord) => void;
  onDelete: (record: MeterRecord) => Promise<void>;
  onBulkDelete: (
    recordsToDelete: MeterRecord[],
    onProgress: (done: number, total: number) => void
  ) => Promise<void>;
  onAddNew: () => void;
  onOpenImport: () => void;
}

export const RecordsView: React.FC<RecordsViewProps> = ({
  lang,
  records,
  zones,
  isAdmin,
  initialSelected,
  onClearInitialSelected,
  onEdit,
  onDelete,
  onBulkDelete,
  onAddNew,
  onOpenImport,
}) => {
  const t = getTranslator(lang);
  const [search, setSearch] = useState('');
  const [filterZone, setFilterZone] = useState('');
  const [filterWard, setFilterWard] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;

  const [selected, setSelected] = useState<MeterRecord | null>(initialSelected);
  const [photo, setPhoto] = useState<MeterPhoto | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  useEffect(() => {
    if (initialSelected) {
      setSelected(initialSelected);
      onClearInitialSelected();
    }
  }, [initialSelected, onClearInitialSelected]);

  useEffect(() => {
    let active = true;
    if (!selected || !selected.photoId) {
      setPhoto(null);
      return;
    }
    setPhotoLoading(true);
    fetchMeterPhoto(selected.photoId)
      .then((res) => {
        if (active) setPhoto(res);
      })
      .catch(() => {
        if (active) setPhoto(null);
      })
      .finally(() => {
        if (active) setPhotoLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected]);

  const uniqueWards = useMemo(
    () => Array.from(new Set(records.map((r) => r.wardNumber))).sort((a, b) => a - b),
    [records]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    return records.filter((r) => {
      if (q) {
        const hit =
          r.ivrsNumber.toUpperCase().includes(q) ||
          r.oldMeterNumber.toUpperCase().includes(q) ||
          r.newMeterNumber.toUpperCase().includes(q) ||
          r.location.toUpperCase().includes(q) ||
          r.recordId.toUpperCase().includes(q);
        if (!hit) return false;
      }
      if (filterZone && r.zone !== filterZone) return false;
      if (filterWard && String(r.wardNumber) !== filterWard) return false;
      if (filterDate && r.date !== filterDate) return false;
      if (filterStatus && r.status !== filterStatus) return false;
      return true;
    });
  }, [records, search, filterZone, filterWard, filterDate, filterStatus]);

  const hasFilters = Boolean(search || filterZone || filterWard || filterDate || filterStatus);

  const clearFilters = () => {
    setSearch('');
    setFilterZone('');
    setFilterWard('');
    setFilterDate('');
    setFilterStatus('');
    setPage(1);
  };

  useEffect(() => {
    setPage(1);
  }, [search, filterZone, filterWard, filterDate, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const handleConfirmDelete = async (record: MeterRecord) => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(record);
      setConfirmDeleteId(null);
      setSelected(null);
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Delete failed.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = String(parsed.error);
      } catch {
        // plain error text
      }
      setDeleteError(msg);
    } finally {
      setDeleting(false);
    }
  };

  const inputCls =
    'min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#CEDDCF] text-sm text-[#142317] focus:outline-none focus:border-[#2E7D32] focus:ring-2 focus:ring-[#A5D6A7]/50';

  return (
    <div className="space-y-4 animate-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142317]">{t('navRecords')}</h1>
          <p className="text-sm text-[#506354] tabular-nums">
            {filtered.length} / {records.length} {lang === 'en' ? 'records shown' : 'रिकॉर्ड'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setShowBulkDeleteModal(true);
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              {hasFilters
                ? lang === 'en'
                  ? `Delete Filtered (${filtered.length})`
                  : `फ़िल्टर डेटा हटाएं (${filtered.length})`
                : lang === 'en'
                ? `Delete All (${filtered.length})`
                : `सारा डेटा हटाएं (${filtered.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E8F5E9] hover:bg-[#D7EED8] text-[#2E7D32] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            {t('importExcel')}
          </button>
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#2E7D32] hover:bg-[#236326] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t('quickAddEntry')}
          </button>
        </div>
      </div>

      {/* Search & Filters Bar */}
      <div className="bg-white border border-[#DCE7DC] rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B7E6F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-[#F5F9F5] border border-[#DCE7DC] text-sm text-[#142317] placeholder:text-[#6B7E6F] focus:bg-white focus:outline-none focus:border-[#2E7D32]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            aria-label={t('date')}
            className={`${inputCls} font-mono tabular-nums`}
          />
          <select value={filterZone} onChange={(e) => setFilterZone(e.target.value)} className={inputCls}>
            <option value="">{t('allZones')}</option>
            {zones.map((z) => (
              <option key={z.zoneId} value={z.name}>
                {z.name}
              </option>
            ))}
          </select>
          <select value={filterWard} onChange={(e) => setFilterWard(e.target.value)} className={inputCls}>
            <option value="">{t('allWards')}</option>
            {uniqueWards.map((w) => (
              <option key={w} value={String(w)}>
                Ward {w}
              </option>
            ))}
          </select>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={inputCls}>
            <option value="">{t('allStatuses')}</option>
            <option value="completed">{t('completed')}</option>
            <option value="pending">{t('pending')}</option>
          </select>
        </div>

        {hasFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-[#2E7D32] hover:underline cursor-pointer"
            >
              {t('clearFilters')}
            </button>
          </div>
        )}
      </div>

      {/* Records List / Table */}
      <div className="bg-white border border-[#DCE7DC] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#506354]">{t('noMatches')}</div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F5F9F5] border-b border-[#DCE7DC] text-xs font-semibold text-[#314635]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">IVRS</th>
                    <th className="px-4 py-3">Old / New Meter</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3 text-right">Ward</th>
                    <th className="px-4 py-3">Zone</th>
                    <th className="px-4 py-3 text-right">New KWH</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBF2EB]">
                  {paginatedRecords.map((rec) => (
                    <tr
                      key={rec.recordId}
                      onClick={() => setSelected(rec)}
                      className="hover:bg-[#F5F9F5] cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-mono tabular-nums text-xs whitespace-nowrap">
                        {formatDateDisplay(rec.date)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums font-semibold text-[#142317] whitespace-nowrap">
                        {rec.ivrsNumber}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-xs whitespace-nowrap text-[#506354]">
                        {rec.oldMeterAvailable ? rec.oldMeterNumber : 'No'} /{' '}
                        <span className="text-[#142317] font-medium">{rec.newMeterNumber}</span>
                      </td>
                      <td className="px-4 py-3 max-w-[200px] truncate">{rec.location}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{rec.wardNumber}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{rec.zone}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                        {rec.newKwhReading}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            rec.status === 'completed' ? 'text-[#2E7D32]' : 'text-amber-700'
                          }`}
                        >
                          {rec.status === 'completed' ? t('completed') : t('pending')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          {(isAdmin || rec.status !== 'completed') && (
                            <button
                              type="button"
                              onClick={() => onEdit(rec)}
                              className="p-2 rounded-lg text-[#2E7D32] hover:bg-[#E8F5E9] cursor-pointer"
                              aria-label={t('edit')}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rec.recordId)}
                              className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                              aria-label={t('delete')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-[#EBF2EB]">
              {paginatedRecords.map((rec) => (
                <button
                  key={rec.recordId}
                  type="button"
                  onClick={() => setSelected(rec)}
                  className="w-full p-4 text-left hover:bg-[#F5F9F5] transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono tabular-nums text-sm font-bold text-[#142317]">
                        {rec.ivrsNumber}
                      </div>
                      <div className="text-sm text-[#314635] truncate mt-0.5">{rec.location}</div>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        rec.status === 'completed' ? 'text-[#2E7D32]' : 'text-amber-700'
                      }`}
                    >
                      {rec.status === 'completed' ? t('completed') : t('pending')}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#506354]">
                    <span className="font-mono tabular-nums">{formatDateDisplay(rec.date)}</span>
                    <span>·</span>
                    <span>Ward {rec.wardNumber}</span>
                    <span>·</span>
                    <span>{rec.zone}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{rec.newMeterNumber}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums font-medium text-[#142317]">
                      {rec.newKwhReading} kWh
                    </span>
                    {rec.photoId && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-[#2E7D32]">
                          <Camera className="w-3 h-3" /> {t('photoAttached')}
                        </span>
                      </>
                    )}
                    {rec.gpsLat != null && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-[#2E7D32]">
                          <MapPin className="w-3 h-3" /> GPS
                        </span>
                      </>
                    )}
                  </div>
                </button>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[#EBF2EB] bg-[#FAFDF9] flex items-center justify-between gap-3 text-xs">
                <span className="text-[#506354] tabular-nums">
                  {lang === 'en'
                    ? `Page ${safePage} of ${totalPages} (${filtered.length} total)`
                    : `पेज ${safePage} / ${totalPages} (कुल ${filtered.length})`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[36px] px-3 rounded-lg bg-white border border-[#DCE7DC] font-medium text-[#142317] hover:bg-[#E8F5E9] disabled:opacity-40 cursor-pointer"
                  >
                    {lang === 'en' ? 'Prev' : 'पिछला'}
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[36px] px-3 rounded-lg bg-white border border-[#DCE7DC] font-medium text-[#142317] hover:bg-[#E8F5E9] disabled:opacity-40 cursor-pointer"
                  >
                    {lang === 'en' ? 'Next' : 'अगला'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Record Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#DCE7DC] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white px-5 py-4 border-b border-[#EBF2EB] flex items-center justify-between gap-4 z-10">
              <div className="min-w-0">
                <div className="font-mono tabular-nums text-xs text-[#506354]">{selected.recordId}</div>
                <h2 className="text-lg font-bold text-[#142317] font-mono truncate">{selected.ivrsNumber}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#F5F9F5] text-[#506354] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Photo Section */}
              {selected.photoId && (
                <div className="rounded-xl overflow-hidden bg-[#F5F9F5] border border-[#DCE7DC]">
                  {photoLoading ? (
                    <div className="h-44 flex items-center justify-center text-sm text-[#506354]">
                      Loading photo...
                    </div>
                  ) : photo ? (
                    <img
                      src={photo.imageDataUrl}
                      alt={`Meter ${selected.newMeterNumber}`}
                      className="w-full max-h-72 object-cover"
                    />
                  ) : (
                    <div className="h-28 flex items-center justify-center text-sm text-[#506354]">
                      {t('noPhoto')}
                    </div>
                  )}
                </div>
              )}

              {/* Detail Grid */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <DetailRow label={t('date')} value={formatDateDisplay(selected.date)} mono />
                <DetailRow
                  label={t('status')}
                  value={selected.status === 'completed' ? t('completed') : t('pending')}
                  accent={selected.status === 'completed'}
                />
                <DetailRow
                  label={t('oldMeterAvailable')}
                  value={selected.oldMeterAvailable ? t('yes') : t('no')}
                />
                <DetailRow label={t('oldMeterNumber')} value={selected.oldMeterNumber} mono />
                <DetailRow label={t('phase')} value={selected.phase} />
                <DetailRow label={t('newMeterNumber')} value={selected.newMeterNumber} mono />
                <DetailRow label={t('oldKwhReading')} value={`${selected.oldKwhReading} kWh`} mono />
                <DetailRow label={t('newKwhReading')} value={`${selected.newKwhReading} kWh`} mono />
                <div className="col-span-2">
                  <DetailRow label={t('location')} value={selected.location} />
                </div>
                <DetailRow label={t('wardNumber')} value={String(selected.wardNumber)} mono />
                <DetailRow label={t('zone')} value={selected.zone} />
                <DetailRow label={t('connectionType')} value={selected.connectionType} />
                <DetailRow
                  label={`${t('panel')} / ${t('circuit')}`}
                  value={`${selected.panel ? t('yes') : t('no')} / ${selected.circuit ? t('yes') : t('no')}`}
                />
                <DetailRow
                  label={t('submittedBy')}
                  value={`${selected.employeeName} (${selected.employeeId})`}
                />
                <DetailRow label={t('createdAt')} value={formatTimestamp(selected.createdAt)} mono />
                {selected.remarks && (
                  <div className="col-span-2">
                    <DetailRow label={t('remarks')} value={selected.remarks} />
                  </div>
                )}
              </div>

              {/* GPS Card */}
              {selected.gpsLat != null && selected.gpsLng != null && (
                <div className="p-3.5 rounded-xl bg-[#E8F5E9] border border-[#A5D6A7] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[#2E7D32]">{t('gpsLocation')}</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[#142317]">
                      {selected.gpsLat}, {selected.gpsLng}
                    </div>
                  </div>
                  <a
                    href={`https://maps.google.com/?q=${selected.gpsLat},${selected.gpsLng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-white text-[#2E7D32] text-xs font-semibold hover:bg-[#F5F9F5] shrink-0"
                  >
                    {t('openMap')}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EBF2EB]">
                {(isAdmin || selected.status !== 'completed') && (
                  <button
                    type="button"
                    onClick={() => {
                      const rec = selected;
                      setSelected(null);
                      onEdit(rec);
                    }}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-semibold hover:bg-[#D7EED8] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                    {t('edit')}
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selected.recordId)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    {t('delete')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-[#DCE7DC] shadow-xl">
            <h3 className="text-base font-semibold text-[#142317]">{t('delete')}</h3>
            <p className="mt-2 text-sm text-[#506354]">{t('confirmDelete')}</p>
            {deleteError && (
              <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 break-words">
                {deleteError}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDeleteId(null);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE7DC] text-sm font-medium text-[#506354] hover:bg-[#F5F9F5] cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  const rec = records.find((r) => r.recordId === confirmDeleteId);
                  if (rec) void handleConfirmDelete(rec);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? '...' : t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Bulk Delete Confirmation Modal (Admin Only) */}
      {showBulkDeleteModal && (
        <div className="fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#DCE7DC] shadow-xl space-y-4">
            <h3 className="text-base font-bold text-[#142317]">
              {hasFilters
                ? lang === 'en'
                  ? `Delete ${filtered.length} filtered records?`
                  : `${filtered.length} फ़िल्टर किए गए रिकॉर्ड हटाएं?`
                : lang === 'en'
                ? `Delete ALL ${filtered.length} records?`
                : `सभी ${filtered.length} रिकॉर्ड हटाएं?`}
            </h3>
            <p className="text-sm text-[#506354] leading-relaxed">
              {lang === 'en'
                ? 'This will permanently delete these meter records, IVRS locks, and attached photos from the cloud database. This cannot be undone.'
                : 'ये सभी मीटर रिकॉर्ड, IVRS लॉक और जुड़ी हुई फोटो क्लाउड डेटाबेस से स्थायी रूप से हट जाएंगे। इन्हें वापस नहीं लाया जा सकेगा।'}
            </p>

            {bulkDeleting && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-red-700">
                  <span>{lang === 'en' ? 'Deleting...' : 'डिलीट हो रहा है...'}</span>
                  <span className="font-mono tabular-nums">
                    {bulkProgress.done} / {bulkProgress.total}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-red-100 overflow-hidden">
                  <div
                    className="h-full bg-red-600 transition-all duration-150"
                    style={{
                      width: `${bulkProgress.total ? Math.round((bulkProgress.done / bulkProgress.total) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {deleteError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 break-words">
                {deleteError}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => {
                  setDeleteError(null);
                  setShowBulkDeleteModal(false);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE7DC] text-sm font-medium text-[#506354] hover:bg-[#F5F9F5] cursor-pointer disabled:opacity-40"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={async () => {
                  setBulkDeleting(true);
                  setDeleteError(null);
                  setBulkProgress({ done: 0, total: filtered.length });
                  try {
                    await onBulkDelete(filtered, (done, total) => {
                      setBulkProgress({ done, total });
                    });
                    setShowBulkDeleteModal(false);
                    setSelected(null);
                  } catch (err) {
                    let msg = err instanceof Error ? err.message : 'Delete failed.';
                    try {
                      const parsed = JSON.parse(msg);
                      if (parsed?.error) msg = String(parsed.error);
                    } catch {
                      // plain error text
                    }
                    setDeleteError(msg);
                  } finally {
                    setBulkDeleting(false);
                  }
                }}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {bulkDeleting
                  ? '...'
                  : lang === 'en'
                  ? `Yes, Delete (${filtered.length})`
                  : `हाँ, हटाएं (${filtered.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const DetailRow: React.FC<{ label: string; value: string; mono?: boolean; accent?: boolean }> = ({
  label,
  value,
  mono,
  accent,
}) => (
  <div className="py-1.5 border-b border-[#F1F6F1]">
    <div className="text-xs text-[#6B7E6F]">{label}</div>
    <div
      className={`mt-0.5 text-sm font-medium break-words ${mono ? 'font-mono tabular-nums' : ''} ${
        accent ? 'text-[#2E7D32]' : 'text-[#142317]'
      }`}
    >
      {value || '—'}
    </div>
  </div>
);
