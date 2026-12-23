import React, { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { getTodayIso, type Language, type MeterRecord, type ReportType } from '../types';
import { getTranslator } from '../i18n';
import { buildReportRows, exportToCsv, exportToExcel, exportToPdf } from '../utils/exports';

interface ReportsViewProps {
  lang: Language;
  records: MeterRecord[];
  onToast: (msg: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ lang, records, onToast }) => {
  const t = getTranslator(lang);
  const [reportType, setReportType] = useState<ReportType>('daily');
  const [selectedDate, setSelectedDate] = useState(getTodayIso());
  const [selectedMonth, setSelectedMonth] = useState(getTodayIso().slice(0, 7));

  const tabs: Array<{ id: ReportType; label: string }> = [
    { id: 'daily', label: t('reportDaily') },
    { id: 'weekly', label: t('reportWeekly') },
    { id: 'monthly', label: t('reportMonthly') },
    { id: 'ward', label: t('reportWard') },
    { id: 'zone', label: t('reportZone') },
    { id: 'employee', label: t('reportEmployee') },
    { id: 'replacement', label: t('reportReplacement') },
  ];

  const scopedRecords = useMemo(() => {
    if (reportType === 'daily') {
      return records.filter((r) => r.date === selectedDate);
    }
    if (reportType === 'weekly') {
      const end = new Date(selectedDate + 'T23:59:59');
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      const startStr = start.toISOString().slice(0, 10);
      return records.filter((r) => r.date >= startStr && r.date <= selectedDate);
    }
    if (reportType === 'monthly') {
      return records.filter((r) => r.date.startsWith(selectedMonth));
    }
    if (reportType === 'replacement') {
      return records.filter((r) => r.recordType === 'replacement');
    }
    return records;
  }, [records, reportType, selectedDate, selectedMonth]);

  const report = useMemo(() => buildReportRows(scopedRecords, reportType), [scopedRecords, reportType]);

  const totalNewKwh = useMemo(
    () => scopedRecords.reduce((sum, r) => sum + (Number(r.newKwhReading) || 0), 0).toFixed(2),
    [scopedRecords]
  );

  const handleExport = (kind: 'excel' | 'pdf' | 'csv') => {
    if (report.rows.length === 0) return;
    if (kind === 'excel') exportToExcel(report.title, report.columns, report.rows);
    else if (kind === 'pdf') exportToPdf(report.title, report.columns, report.rows);
    else exportToCsv(report.title, report.columns, report.rows);
    onToast(t('exportReady'));
  };

  return (
    <div className="space-y-5 animate-enter">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142317]">{t('reportsTitle')}</h1>
        <p className="mt-0.5 text-sm text-[#506354]">{t('reportsSubtitle')}</p>
      </div>

      {/* Report Type Segmented Bar */}
      <div className="bg-white border border-[#DCE7DC] rounded-2xl p-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportType(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                reportType === tab.id
                  ? 'bg-[#2E7D32] text-white'
                  : 'bg-[#F5F9F5] text-[#314635] hover:bg-[#E8F5E9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Date/Month Picker + Export Buttons */}
      <div className="bg-white border border-[#DCE7DC] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {(reportType === 'daily' || reportType === 'weekly') && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-[#506354]">{t('selectDate')}</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#F5F9F5] border border-[#CEDDCF] font-mono text-sm"
              />
            </div>
          )}
          {reportType === 'monthly' && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-[#506354]">{t('selectMonth')}</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#F5F9F5] border border-[#CEDDCF] font-mono text-sm"
              />
            </div>
          )}
          <div className="text-sm text-[#506354]">
            <span>{t('totalRows')}: </span>
            <strong className="font-mono tabular-nums text-[#142317]">{report.rows.length}</strong>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{t('totalKwhDelta')}: </span>
            <strong className="font-mono tabular-nums text-[#2E7D32]">{totalNewKwh}</strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={report.rows.length === 0}
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#2E7D32] text-white text-sm font-semibold hover:bg-[#236326] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {t('exportExcel')}
          </button>
          <button
            type="button"
            disabled={report.rows.length === 0}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#E8F5E9] text-[#2E7D32] text-sm font-semibold hover:bg-[#D7EED8] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            {t('exportPdf')}
          </button>
          <button
            type="button"
            disabled={report.rows.length === 0}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#DCE7DC] text-[#142317] text-sm font-medium hover:bg-[#F5F9F5] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-[#2E7D32]" />
            {t('exportCsv')}
          </button>
        </div>
      </div>

      {/* Preview Table */}
      <div className="bg-white border border-[#DCE7DC] rounded-2xl overflow-hidden">
        {report.rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#506354]">{t('noMatches')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#E8F5E9] border-b border-[#A5D6A7] text-xs font-semibold text-[#142317]">
                <tr>
                  {report.columns.map((col) => (
                    <th key={col} className="px-3.5 py-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBF2EB]">
                {report.rows.slice(0, 100).map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F5F9F5]">
                    {report.columns.map((col) => (
                      <td key={col} className="px-3.5 py-2.5 whitespace-nowrap font-mono text-xs tabular-nums text-[#314635]">
                        {String(row[col] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {report.rows.length > 100 && (
              <div className="px-4 py-2.5 text-xs text-[#506354] bg-[#FAFDF9] border-t border-[#EBF2EB]">
                {lang === 'en'
                  ? `Showing first 100 of ${report.rows.length} rows. Excel / PDF / CSV exports include all ${report.rows.length} rows.`
                  : `प्रीव्यू में पहली 100 पंक्तियाँ दिख रही हैं। Excel / PDF / CSV डाउनलोड में सभी ${report.rows.length} रिकॉर्ड मिलेंगे।`}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
