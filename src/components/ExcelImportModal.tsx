import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatDateDisplay,
  normalizeIvrs,
  type Language,
  type MeterRecord,
  type ZoneItem,
} from '../types';
import { getTranslator } from '../i18n';
import {
  buildParsedRowsFromSheet,
  downloadExcelTemplate,
  readPastedSpreadsheetText,
  readSpreadsheetFile,
  type ColumnMapping,
  type ImportFieldKey,
  type RawSheetData,
} from '../utils/imports';
import { bulkImportMeterRecords } from '../services/firestoreService';

interface ExcelImportModalProps {
  lang: Language;
  existingRecords: MeterRecord[];
  zones: ZoneItem[];
  employeeId: string;
  employeeName: string;
  uid: string;
  onClose: () => void;
  onImported: (count: number) => Promise<void>;
}

const REQUIRED_MAPPINGS: Array<{ key: ImportFieldKey; label: string }> = [
  { key: 'ivrsNumber', label: 'IVRS Number *' },
  { key: 'newMeterNumber', label: 'New Meter No *' },
  { key: 'location', label: 'Location *' },
  { key: 'wardNumber', label: 'Ward No *' },
  { key: 'zone', label: 'Zone' },
  { key: 'date', label: 'Date' },
  { key: 'oldMeterNumber', label: 'Old Meter No' },
  { key: 'phase', label: 'Phase' },
  { key: 'oldKwhReading', label: 'Old KWH' },
  { key: 'newKwhReading', label: 'New KWH' },
];

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  lang,
  existingRecords,
  zones,
  employeeId,
  employeeName,
  uid,
  onClose,
  onImported,
}) => {
  const t = getTranslator(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentFileRef = useRef<File | null>(null);

  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [pasteText, setPasteText] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [rawData, setRawData] = useState<RawSheetData | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [fileName, setFileName] = useState<string>('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
    batchIndex: number;
    batchCount: number;
  }>({ done: 0, total: 0, batchIndex: 0, batchCount: 0 });
  const [error, setError] = useState<string | null>(null);
  const [failedReasons, setFailedReasons] = useState<string[]>([]);
  const [resultSummary, setResultSummary] = useState<{ saved: number; skipped: number } | null>(null);

  const [includeInvalid, setIncludeInvalid] = useState(false);

  const existingIvrsSet = useMemo(
    () => new Set(existingRecords.map((r) => normalizeIvrs(r.ivrsNumber))),
    [existingRecords]
  );

  const rows = useMemo(() => {
    if (!rawData) return [];
    return buildParsedRowsFromSheet(rawData, mapping, {
      existingIvrsSet,
      defaultZone: zones[0]?.name || 'Morar',
      employeeId,
      employeeName,
      uid,
      includeInvalid,
    });
  }, [rawData, mapping, existingIvrsSet, zones, employeeId, employeeName, uid, includeInvalid]);

  const stats = useMemo(() => {
    const valid = rows.filter((r) => r.valid).length;
    const duplicates = rows.filter((r) => r.isDuplicate).length;
    const invalid = rows.filter((r) => !r.valid && !r.isDuplicate).length;
    const autoFixed = rows.filter((r) => r.valid && Boolean(r.error)).length;
    return { total: rows.length, valid, duplicates, invalid, autoFixed };
  }, [rows]);

  const processFile = async (file: File, preferredSheet?: string) => {
    setError(null);
    setResultSummary(null);
    setFailedReasons([]);
    setParsing(true);
    setFileName(file.name);
    currentFileRef.current = file;
    try {
      const parsedSheet = await readSpreadsheetFile(file, preferredSheet);
      setRawData(parsedSheet);
      setMapping(parsedSheet.mapping);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not open file. Please use .xlsx, .xls, or .csv format.'
      );
      setRawData(null);
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handleParsePaste = () => {
    setError(null);
    setResultSummary(null);
    setFailedReasons([]);
    try {
      const parsedSheet = readPastedSpreadsheetText(pasteText);
      setFileName('Pasted Excel Data');
      setRawData(parsedSheet);
      setMapping(parsedSheet.mapping);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read pasted rows.');
    }
  };

  const handleStartImport = async () => {
    const validRows = rows.filter((r) => r.valid);
    if (validRows.length === 0) return;

    setImporting(true);
    setError(null);
    setFailedReasons([]);
    const totalBatches = Math.ceil(validRows.length / 200);
    setProgress({ done: 0, total: validRows.length, batchIndex: 0, batchCount: totalBatches });

    const preSkipped = rows.length - validRows.length;
    const result = await bulkImportMeterRecords(
      validRows.map((r) => r.record),
      (p) => {
        setProgress({
          done: p.done,
          total: p.total,
          batchIndex: p.batchIndex,
          batchCount: p.batchCount,
        });
      }
    );

    setImporting(false);
    setFailedReasons(result.errors);
    setResultSummary({ saved: result.saved, skipped: preSkipped + result.failed });
    if (result.saved > 0) {
      await onImported(result.saved);
    }
  };

  const missingRequiredMapping = !mapping.ivrsNumber || !mapping.newMeterNumber || !mapping.location || !mapping.wardNumber;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !importing && onClose()}
    >
      <div
        className="bg-white w-full sm:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#DCE7DC] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#EBF2EB] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E8F5E9] text-[#2E7D32] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#142317] truncate">
                {t('importExcelTitle')}
              </h2>
              <p className="text-xs text-[#506354] truncate">{t('importExcelSubtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#F5F9F5] text-[#506354] cursor-pointer disabled:opacity-40"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden real file input (triggered reliably via ref button click) */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,*/*"
          onChange={handleFileChange}
          className="sr-only"
          tabIndex={-1}
        />

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Mode Switch + Template */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex p-1 rounded-xl bg-[#EBF2EB] gap-1">
              <button
                type="button"
                onClick={() => setMode('file')}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'file' ? 'bg-white text-[#2E7D32] shadow-xs' : 'text-[#506354]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                {lang === 'en' ? 'Upload File' : 'फ़ाइल चुनें'}
              </button>
              <button
                type="button"
                onClick={() => setMode('paste')}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'paste' ? 'bg-white text-[#2E7D32] shadow-xs' : 'text-[#506354]'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                {lang === 'en' ? 'Paste Rows' : 'कॉपी-पेस्ट'}
              </button>
            </div>

            <button
              type="button"
              onClick={downloadExcelTemplate}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#F5F9F5] border border-[#DCE7DC] hover:bg-[#E8F5E9] text-xs font-semibold text-[#2E7D32] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t('downloadTemplate')}
            </button>
          </div>

          {/* Upload File Zone */}
          {mode === 'file' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                dragActive
                  ? 'border-[#2E7D32] bg-[#E8F5E9]'
                  : 'border-[#A5D6A7] bg-[#F5F9F5]'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={importing || parsing}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#2E7D32] hover:bg-[#236326] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {parsing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  {fileName || t('chooseExcelFile')}
                </button>
                <span className="text-xs text-[#506354]">
                  {lang === 'en'
                    ? 'Supports .xlsx, .xls, .csv (drag & drop or tap)'
                    : '.xlsx, .xls, .csv फ़ाइल चुनें या यहाँ ड्रॉप करें'}
                </span>
              </div>
            </div>
          )}

          {/* Paste From Excel Mode */}
          {mode === 'paste' && (
            <div className="space-y-2.5">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={4}
                placeholder={
                  lang === 'en'
                    ? 'Copy cells from Excel / Google Sheets (with header row) and paste here...'
                    : 'Excel / Google Sheets से हेडर सहित रो कॉपी करके यहाँ पेस्ट करें...'
                }
                className="w-full p-3 rounded-xl bg-[#F5F9F5] border border-[#CEDDCF] text-xs font-mono focus:bg-white focus:outline-none focus:border-[#2E7D32]"
              />
              <button
                type="button"
                onClick={handleParsePaste}
                className="min-h-[42px] px-4 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold hover:bg-[#236326] cursor-pointer"
              >
                {lang === 'en' ? 'Read Pasted Data' : 'पेस्ट किया डेटा देखें'}
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Sheet Selector & Smart Column Mapper */}
          {rawData && !resultSummary && (
            <div className="rounded-xl border border-[#DCE7DC] bg-[#FAFDF9] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#142317]">
                  {lang === 'en' ? 'Column Mapping' : 'कॉलम मिलान'}{' '}
                  <span className="font-normal text-[#506354]">
                    (Header row #{rawData.headerRowNumber} · {rawData.rows.length} rows)
                  </span>
                </div>
                {rawData.sheetNames.length > 1 && currentFileRef.current && (
                  <select
                    value={rawData.selectedSheet}
                    onChange={(e) => {
                      if (currentFileRef.current) void processFile(currentFileRef.current, e.target.value);
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#CEDDCF] text-xs font-medium"
                  >
                    {rawData.sheetNames.map((sn) => (
                      <option key={sn} value={sn}>
                        Sheet: {sn}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {REQUIRED_MAPPINGS.map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-medium text-[#506354] mb-1 truncate">
                      {field.label}
                    </label>
                    <select
                      value={mapping[field.key] || ''}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: e.target.value || undefined,
                        }))
                      }
                      className={`w-full min-h-[34px] px-2 rounded-lg bg-white border text-xs ${
                        field.label.includes('*') && !mapping[field.key]
                          ? 'border-amber-400 text-amber-800'
                          : 'border-[#CEDDCF] text-[#142317]'
                      }`}
                    >
                      <option value="">—</option>
                      {rawData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {missingRequiredMapping && (
                <div className="text-xs text-amber-800 font-medium">
                  {lang === 'en'
                    ? 'Please map the required (*) columns above so rows can be imported.'
                    : 'कृपया ऊपर * वाले ज़रूरी कॉलम चुनें।'}
                </div>
              )}
            </div>
          )}

          {/* Result Summary */}
          {resultSummary && (
            <div className="space-y-2.5">
              <div
                className={`p-4 rounded-xl border flex items-center gap-3 ${
                  resultSummary.saved > 0
                    ? 'bg-[#E8F5E9] border-[#A5D6A7]'
                    : 'bg-amber-50 border-amber-200'
                }`}
              >
                {resultSummary.saved > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-[#2E7D32] shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-700 shrink-0" />
                )}
                <div className="text-sm text-[#142317]">
                  <strong>{resultSummary.saved}</strong>{' '}
                  {lang === 'en' ? 'records imported successfully!' : 'रिकॉर्ड सफलतापूर्वक जुड़ गए!'}
                  {resultSummary.skipped > 0 && (
                    <span className="text-[#506354] ml-2">
                      ({resultSummary.skipped} {lang === 'en' ? 'skipped' : 'स्किप किए गए'})
                    </span>
                  )}
                </div>
              </div>
              {failedReasons.length > 0 && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-1">
                  {failedReasons.map((msg, i) => (
                    <div key={i}>{msg}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Preview Table */}
          {rows.length > 0 && !resultSummary && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#506354]">
                  <span>
                    {lang === 'en' ? 'Total rows' : 'कुल पंक्तियाँ'}:{' '}
                    <strong className="font-mono text-[#142317]">{stats.total}</strong>
                  </span>
                  <span className="text-[#2E7D32]">
                    {lang === 'en' ? 'Ready to upload' : 'अपलोड के लिए तैयार'}:{' '}
                    <strong className="font-mono">{stats.valid}</strong>
                  </span>
                  {stats.autoFixed > 0 && (
                    <span className="text-amber-700">
                      {lang === 'en' ? 'Marked Pending' : 'पेंडिंग के रूप में'}:{' '}
                      <strong className="font-mono">{stats.autoFixed}</strong>
                    </span>
                  )}
                  {!includeInvalid && stats.duplicates > 0 && (
                    <span className="text-amber-700">
                      {lang === 'en' ? 'Duplicate IVRS' : 'डुप्लीकेट IVRS'}:{' '}
                      <strong className="font-mono">{stats.duplicates}</strong>
                    </span>
                  )}
                  {!includeInvalid && stats.invalid > 0 && (
                    <span className="text-red-700">
                      {lang === 'en' ? 'Invalid' : 'त्रुटि'}:{' '}
                      <strong className="font-mono">{stats.invalid}</strong>
                    </span>
                  )}
                </div>

                {(stats.duplicates > 0 || stats.invalid > 0 || includeInvalid) && (
                  <label className="inline-flex items-center gap-2 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#E8F5E9] border border-[#A5D6A7] text-xs font-semibold text-[#142317] cursor-pointer shrink-0 select-none">
                    <input
                      type="checkbox"
                      checked={includeInvalid}
                      onChange={(e) => setIncludeInvalid(e.target.checked)}
                      className="w-4 h-4 accent-[#2E7D32] cursor-pointer"
                    />
                    <span>
                      {lang === 'en'
                        ? 'Include invalid & duplicate rows'
                        : 'अधूरी / डुप्लीकेट एंट्री भी जोड़ें'}
                    </span>
                  </label>
                )}
              </div>

              <div className="border border-[#DCE7DC] rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-56">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F5F9F5] border-b border-[#DCE7DC] text-[#314635] sticky top-0">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">IVRS</th>
                        <th className="px-3 py-2">New Meter</th>
                        <th className="px-3 py-2">Ward</th>
                        <th className="px-3 py-2">Zone</th>
                        <th className="px-3 py-2">Location</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF2EB]">
                      {rows.slice(0, 60).map((item) => (
                        <tr
                          key={`${item.rowIndex}-${item.record.recordId}`}
                          className={
                            item.valid
                              ? 'bg-white'
                              : item.isDuplicate
                              ? 'bg-amber-50/70'
                              : 'bg-red-50/70'
                          }
                        >
                          <td className="px-3 py-2 font-mono tabular-nums text-[#506354]">
                            {item.rowIndex}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {formatDateDisplay(item.record.date)}
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold whitespace-nowrap">
                            {item.record.ivrsNumber || '—'}
                          </td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">
                            {item.record.newMeterNumber || '—'}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums">
                            {item.record.wardNumber}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{item.record.zone}</td>
                          <td className="px-3 py-2 max-w-[140px] truncate">
                            {item.record.location || '—'}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap font-medium">
                            {item.valid && !item.error ? (
                              <span className="text-[#2E7D32]">OK</span>
                            ) : item.valid && item.error ? (
                              <span className="text-amber-800">Pending ({item.error})</span>
                            ) : (
                              <span className={item.isDuplicate ? 'text-amber-800' : 'text-red-700'}>
                                {item.error}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {rows.length > 60 && (
                <p className="text-xs text-[#506354]">
                  {lang === 'en'
                    ? `Preview shows first 60 rows. All ${stats.valid} valid rows will be uploaded in fast batches.`
                    : `प्रीव्यू में पहली 60 पंक्तियाँ दिख रही हैं। सभी ${stats.valid} सही पंक्तियाँ एक साथ तेज़ बैच में अपलोड होंगी।`}
                </p>
              )}
            </>
          )}

          {/* Import Progress */}
          {importing && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[#2E7D32]">
                <span>
                  {t('importingRows')} (Batch {progress.batchIndex}/{progress.batchCount})
                </span>
                <span className="font-mono tabular-nums">
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#E8F5E9] overflow-hidden">
                <div
                  className="h-full bg-[#2E7D32] transition-all duration-150"
                  style={{
                    width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[#EBF2EB] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE7DC] text-sm font-medium text-[#506354] hover:bg-[#F5F9F5] cursor-pointer disabled:opacity-40"
          >
            {resultSummary ? (lang === 'en' ? 'Done' : 'हो गया') : t('cancel')}
          </button>
          {!resultSummary && stats.valid > 0 && (
            <button
              type="button"
              disabled={importing}
              onClick={() => void handleStartImport()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#2E7D32] hover:bg-[#236326] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {importing && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('importNow')} ({stats.valid})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
