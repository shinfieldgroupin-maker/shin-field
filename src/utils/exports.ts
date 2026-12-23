import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { MeterRecord, ReportType } from '../types';
import { formatDateDisplay } from '../types';

export interface ReportRow {
  [key: string]: string | number;
}

export function buildReportRows(records: MeterRecord[], reportType: ReportType): {
  title: string;
  columns: string[];
  rows: ReportRow[];
} {
  if (reportType === 'ward') {
    const map = new Map<number, { ward: number; zone: string; total: number; newInst: number; replaced: number; completed: number; pending: number; newKwh: number }>();
    records.forEach((r) => {
      const entry = map.get(r.wardNumber) || {
        ward: r.wardNumber,
        zone: r.zone,
        total: 0,
        newInst: 0,
        replaced: 0,
        completed: 0,
        pending: 0,
        newKwh: 0,
      };
      entry.total += 1;
      if (r.recordType === 'replacement') entry.replaced += 1;
      else entry.newInst += 1;
      if (r.status === 'completed') entry.completed += 1;
      else entry.pending += 1;
      entry.newKwh = Number((entry.newKwh + r.newKwhReading).toFixed(2));
      map.set(r.wardNumber, entry);
    });
    const sorted = Array.from(map.values()).sort((a, b) => a.ward - b.ward);
    return {
      title: 'Ward-wise Meter Report',
      columns: ['Ward', 'Zone', 'Total', 'New Installed', 'Replaced', 'Completed', 'Pending', 'Total New KWH'],
      rows: sorted.map((w) => ({
        Ward: w.ward,
        Zone: w.zone,
        Total: w.total,
        'New Installed': w.newInst,
        Replaced: w.replaced,
        Completed: w.completed,
        Pending: w.pending,
        'Total New KWH': w.newKwh,
      })),
    };
  }

  if (reportType === 'zone') {
    const map = new Map<string, { zone: string; total: number; newInst: number; replaced: number; completed: number; pending: number; newKwh: number }>();
    records.forEach((r) => {
      const entry = map.get(r.zone) || {
        zone: r.zone,
        total: 0,
        newInst: 0,
        replaced: 0,
        completed: 0,
        pending: 0,
        newKwh: 0,
      };
      entry.total += 1;
      if (r.recordType === 'replacement') entry.replaced += 1;
      else entry.newInst += 1;
      if (r.status === 'completed') entry.completed += 1;
      else entry.pending += 1;
      entry.newKwh = Number((entry.newKwh + r.newKwhReading).toFixed(2));
      map.set(r.zone, entry);
    });
    return {
      title: 'Zone-wise Meter Report',
      columns: ['Zone', 'Total', 'New Installed', 'Replaced', 'Completed', 'Pending', 'Total New KWH'],
      rows: Array.from(map.values()).map((z) => ({
        Zone: z.zone,
        Total: z.total,
        'New Installed': z.newInst,
        Replaced: z.replaced,
        Completed: z.completed,
        Pending: z.pending,
        'Total New KWH': z.newKwh,
      })),
    };
  }

  if (reportType === 'employee') {
    const map = new Map<string, { employeeId: string; employeeName: string; total: number; completed: number; pending: number; replaced: number }>();
    records.forEach((r) => {
      const entry = map.get(r.employeeId) || {
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        total: 0,
        completed: 0,
        pending: 0,
        replaced: 0,
      };
      entry.total += 1;
      if (r.status === 'completed') entry.completed += 1;
      else entry.pending += 1;
      if (r.recordType === 'replacement') entry.replaced += 1;
      map.set(r.employeeId, entry);
    });
    return {
      title: 'Employee-wise Entry Report',
      columns: ['Employee ID', 'Employee Name', 'Total Entries', 'Replaced', 'Completed', 'Pending'],
      rows: Array.from(map.values()).map((e) => ({
        'Employee ID': e.employeeId,
        'Employee Name': e.employeeName,
        'Total Entries': e.total,
        Replaced: e.replaced,
        Completed: e.completed,
        Pending: e.pending,
      })),
    };
  }

  const labelMap: Record<string, string> = {
    daily: 'Daily Meter Report',
    weekly: 'Weekly Meter Report',
    monthly: 'Monthly Meter Report',
    replacement: 'Meter Replacement Report',
  };

  return {
    title: labelMap[reportType] || 'Meter Records Report',
    columns: [
      'Record ID',
      'Date',
      'IVRS',
      'Old Meter',
      'Phase',
      'New Meter',
      'Old KWH',
      'New KWH',
      'Location',
      'Ward',
      'Zone',
      'Connection',
      'Panel',
      'Circuit',
      'Status',
      'Employee',
      'GPS',
    ],
    rows: records.map((r) => ({
      'Record ID': r.recordId,
      Date: formatDateDisplay(r.date),
      IVRS: r.ivrsNumber,
      'Old Meter': r.oldMeterAvailable ? r.oldMeterNumber : 'No',
      Phase: r.phase,
      'New Meter': r.newMeterNumber,
      'Old KWH': r.oldKwhReading,
      'New KWH': r.newKwhReading,
      Location: r.location,
      Ward: r.wardNumber,
      Zone: r.zone,
      Connection: r.connectionType,
      Panel: r.panel ? 'Yes' : 'No',
      Circuit: r.circuit ? 'Yes' : 'No',
      Status: r.status === 'completed' ? 'Completed' : 'Pending',
      Employee: `${r.employeeName} (${r.employeeId})`,
      GPS: r.gpsLat != null && r.gpsLng != null ? `${r.gpsLat}, ${r.gpsLng}` : '—',
    })),
  };
}

export function exportToExcel(title: string, columns: string[], rows: ReportRow[]): void {
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: columns });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'SHINFIELD Report');
  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  XLSX.writeFile(workbook, `shinfield_${safeName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportToCsv(title: string, columns: string[], rows: ReportRow[]): void {
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: columns });
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  link.href = url;
  link.download = `shinfield_${safeName}_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportToPdf(title: string, columns: string[], rows: ReportRow[]): void {
  const doc = new jsPDF({ orientation: columns.length > 8 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  doc.setFillColor(46, 125, 50);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 54, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text('SHINFIELD Street Light Meter Management', 32, 26);
  doc.setFontSize(10);
  doc.text(`${title}  |  Generated: ${new Date().toLocaleDateString('en-IN')}  |  Rows: ${rows.length}`, 32, 42);

  autoTable(doc, {
    startY: 68,
    head: [columns],
    body: rows.map((row) => columns.map((col) => String(row[col] ?? ''))),
    styles: {
      fontSize: columns.length > 10 ? 7 : 8.5,
      cellPadding: 4,
      textColor: [20, 35, 23],
    },
    headStyles: {
      fillColor: [165, 214, 167],
      textColor: [20, 35, 23],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [245, 249, 245],
    },
    margin: { left: 24, right: 24 },
  });

  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`shinfield_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function downloadJsonBackup(data: Record<string, unknown>): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `shinfield_backup_${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
