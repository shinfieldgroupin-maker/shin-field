import * as XLSX from 'xlsx';
import {
  FIELD_LIMITS,
  REGEX,
  generateRecordId,
  getTodayIso,
  type ConnectionType,
  type MeterRecord,
  type PhaseType,
  type RecordStatus,
} from '../types';

export type ImportFieldKey =
  | 'date'
  | 'ivrsNumber'
  | 'oldMeterAvailable'
  | 'oldMeterNumber'
  | 'phase'
  | 'newMeterNumber'
  | 'oldKwhReading'
  | 'newKwhReading'
  | 'location'
  | 'wardNumber'
  | 'zone'
  | 'connectionType'
  | 'panel'
  | 'circuit'
  | 'status'
  | 'remarks';

export type ColumnMapping = Partial<Record<ImportFieldKey, string>>;

export interface RawSheetData {
  sheetNames: string[];
  selectedSheet: string;
  headers: string[];
  rows: Record<string, unknown>[];
  mapping: ColumnMapping;
  headerRowNumber: number; // 1-based
}

export interface ParsedImportRow {
  rowIndex: number; // 1-based Excel row number
  valid: boolean;
  isDuplicate: boolean;
  error?: string;
  record: Omit<MeterRecord, 'createdAt' | 'updatedAt'>;
}

const FIELD_CANDIDATES: Record<ImportFieldKey, string[]> = {
  ivrsNumber: ['ivrsnumber', 'ivrsno', 'ivrsid', 'ivrs', 'consumerid', 'consumerno', 'serviceid', 'आईवीआरएस'],
  newMeterNumber: ['newmeternumber', 'newmeterno', 'newmeter', 'newmtrno', 'newmtr', 'meternumber', 'meterno', 'serialno', 'मीटरनंबर', 'नयामीटर'],
  oldMeterNumber: ['oldmeternumber', 'oldmeterno', 'oldmeter', 'oldmtrno', 'oldmtr', 'पुरानामीटर'],
  oldMeterAvailable: ['oldmeteravailable', 'oldavailable', 'oldpresent'],
  date: ['date', 'entrydate', 'surveydate', 'installdate', 'dated', 'तारीख', 'दिनांक'],
  phase: ['phase', 'meterphase', 'ph', 'फेज', 'फेज़'],
  oldKwhReading: ['oldkwhreading', 'oldkwh', 'oldreading', 'initialreading', 'oldunit'],
  newKwhReading: ['newkwhreading', 'newkwh', 'newreading', 'currentreading', 'kwhreading', 'kwh', 'reading', 'रीडिंग'],
  location: ['location', 'landmark', 'address', 'area', 'place', 'site', 'spot', 'polelocation', 'स्थान'],
  wardNumber: ['wardnumber', 'wardno', 'ward', 'wno', 'वार्ड'],
  zone: ['zonename', 'zone', 'feeder', 'circle', 'division', 'जोन', 'ज़ोन'],
  connectionType: ['connectiontype', 'connection', 'conntype', 'category', 'कनेक्शन'],
  panel: ['panelavailable', 'panelbox', 'panel', 'पैनल'],
  circuit: ['circuitavailable', 'circuit', 'ckt', 'सर्किट'],
  status: ['recordstatus', 'status', 'state', 'स्थिति'],
  remarks: ['remarks', 'remark', 'notes', 'note', 'comment', 'comments', 'टिप्पणी'],
};

function normHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .replace(/[\s_.\-/()#:]+/g, '');
}

function sanitizeIdToken(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[/.:#,\s]+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function detectHeaderRowIndex(aoa: unknown[][]): number {
  const maxScan = Math.min(aoa.length, 20);
  let bestIdx = 0;
  let bestScore = -1;

  const keywords = [
    'ivrs',
    'meter',
    'date',
    'ward',
    'zone',
    'location',
    'kwh',
    'phase',
    'panel',
    'circuit',
    'remark',
    'old',
    'new',
    'consumer',
    'address',
    'serial',
  ];

  for (let i = 0; i < maxScan; i += 1) {
    const row = aoa[i];
    if (!Array.isArray(row)) continue;
    const nonEmpty = row.map((c) => String(c ?? '').trim()).filter(Boolean);
    if (nonEmpty.length < 2) continue;

    let score = 0;
    for (const cell of nonEmpty) {
      const n = normHeader(cell);
      if (keywords.some((kw) => n.includes(kw))) {
        score += 3;
      } else if (cell.length > 0 && cell.length < 30 && !/^\d+(\.\d+)?$/.test(cell)) {
        score += 0.5;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function autoMapColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<string>();

  const pickBest = (field: ImportFieldKey, forbidPrefixes: string[] = []) => {
    const candidates = FIELD_CANDIDATES[field];
    // Exact pass
    for (const cand of candidates) {
      const found = headers.find((h) => {
        if (used.has(h)) return false;
        const n = normHeader(h);
        if (forbidPrefixes.some((p) => n.includes(p))) return false;
        return n === cand;
      });
      if (found) {
        mapping[field] = found;
        used.add(found);
        return;
      }
    }
    // Partial pass
    for (const cand of candidates) {
      if (cand.length < 3) continue;
      const found = headers.find((h) => {
        if (used.has(h)) return false;
        const n = normHeader(h);
        if (forbidPrefixes.some((p) => n.includes(p))) return false;
        return n.includes(cand);
      });
      if (found) {
        mapping[field] = found;
        used.add(found);
        return;
      }
    }
  };

  // Order matters so "old"/"new" columns match specifically before generic "meter"/"kwh"
  pickBest('ivrsNumber');
  pickBest('oldMeterAvailable');
  pickBest('oldMeterNumber');
  pickBest('newMeterNumber', ['old']);
  pickBest('oldKwhReading');
  pickBest('newKwhReading', ['old']);
  pickBest('date');
  pickBest('phase');
  pickBest('wardNumber');
  pickBest('zone');
  pickBest('location');
  pickBest('connectionType');
  pickBest('panel');
  pickBest('circuit');
  pickBest('status');
  pickBest('remarks');

  return mapping;
}

function sheetToRawData(workbook: XLSX.WorkBook, sheetName: string): RawSheetData {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error('Could not read the selected Excel sheet.');
  }
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: false });
  if (aoa.length === 0) {
    throw new Error('This sheet is empty.');
  }

  const headerIdx = detectHeaderRowIndex(aoa);
  const rawHeaders = (aoa[headerIdx] || []).map((c, colIdx) => {
    const label = String(c ?? '').trim();
    return label || `Column ${colIdx + 1}`;
  });

  // Deduplicate header names so keys never overwrite each other
  const seenCounts = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seenCounts.get(h) || 0;
    seenCounts.set(h, count + 1);
    return count === 0 ? h : `${h} (${count + 1})`;
  });

  const rows: Record<string, unknown>[] = [];
  for (let i = headerIdx + 1; i < aoa.length; i += 1) {
    const arr = aoa[i];
    if (!Array.isArray(arr)) continue;
    const hasAnyValue = arr.some((c) => String(c ?? '').trim() !== '');
    if (!hasAnyValue) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, colIdx) => {
      obj[h] = arr[colIdx] ?? '';
    });
    rows.push(obj);
  }

  return {
    sheetNames: workbook.SheetNames,
    selectedSheet: sheetName,
    headers,
    rows,
    mapping: autoMapColumns(headers),
    headerRowNumber: headerIdx + 1,
  };
}

export async function readSpreadsheetFile(file: File, preferredSheet?: string): Promise<RawSheetData> {
  const lowerName = file.name.toLowerCase();
  let workbook: XLSX.WorkBook;

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
    const text = await file.text();
    workbook = XLSX.read(text, { type: 'string', cellDates: false });
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(new Uint8Array(buffer), { type: 'array', cellDates: false });
  }

  if (!workbook.SheetNames.length) {
    throw new Error('No sheets found inside the file.');
  }
  const sheetName =
    preferredSheet && workbook.SheetNames.includes(preferredSheet)
      ? preferredSheet
      : workbook.SheetNames[0];

  return sheetToRawData(workbook, sheetName);
}

export function readPastedSpreadsheetText(text: string): RawSheetData {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Please paste rows from Excel or Google Sheets first.');
  }
  const workbook = XLSX.read(trimmed, { type: 'string', cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Could not parse pasted text.');
  }
  return sheetToRawData(workbook, sheetName);
}

function parseExcelDate(val: unknown): string {
  if (val === null || val === undefined || String(val).trim() === '') return getTodayIso();
  if (typeof val === 'number' && Number.isFinite(val)) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(val).trim();
  if (REGEX.date.test(str)) return str;

  const dmy = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmy) {
    const [, d, m, yRaw] = dmy;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const ymd = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymd) {
    const [, y, m, d] = ymd;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const dt = new Date(str);
  if (!Number.isNaN(dt.getTime())) {
    return dt.toISOString().slice(0, 10);
  }
  return getTodayIso();
}

function parseBool(val: unknown, defaultVal: boolean): boolean {
  if (val === null || val === undefined || String(val).trim() === '') return defaultVal;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toLowerCase();
  if (['yes', 'y', 'true', '1', 'ha', 'haan', 'हाँ', 'available', 'ok'].includes(s)) return true;
  if (['no', 'n', 'false', '0', 'nahi', 'नहीं', 'na', 'n/a', 'none', 'nil', '-'].includes(s)) return false;
  return defaultVal;
}

function parsePhase(val: unknown): PhaseType {
  const s = String(val ?? '').trim().toLowerCase();
  if (s.includes('1') || s.includes('single')) return '1 Phase';
  return '3 Phase';
}

function parseConnectionType(val: unknown): ConnectionType {
  const s = String(val ?? '').trim().toLowerCase();
  if (s.includes('other') || s.includes('अन्य')) return 'Other';
  return 'Street Light';
}

function parseStatus(val: unknown): RecordStatus {
  const s = String(val ?? '').trim().toLowerCase();
  if (s.includes('pend') || s.includes('पेंड')) return 'pending';
  return 'completed';
}

function parseNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const cleaned = String(val ?? '').replace(/[^0-9.\-]/g, '');
  if (!cleaned) return fallback;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

export function buildParsedRowsFromSheet(
  rawData: RawSheetData,
  mapping: ColumnMapping,
  context: {
    existingIvrsSet: Set<string>;
    defaultZone: string;
    employeeId: string;
    employeeName: string;
    uid: string;
    includeInvalid?: boolean;
  }
): ParsedImportRow[] {
  const seenInFile = new Set<string>();
  const results: ParsedImportRow[] = [];
  const includeInvalid = Boolean(context.includeInvalid);

  rawData.rows.forEach((row, idx) => {
    const rowIndex = rawData.headerRowNumber + idx + 1;
    const get = (key: ImportFieldKey) => {
      const col = mapping[key];
      return col ? row[col] : undefined;
    };

    const rawIvrs = get('ivrsNumber');
    const rawNewMeter = get('newMeterNumber');
    const rawLocation = get('location');

    if (
      String(rawIvrs ?? '').trim() === '' &&
      String(rawNewMeter ?? '').trim() === '' &&
      String(rawLocation ?? '').trim() === ''
    ) {
      return;
    }

    let ivrsNumber = sanitizeIdToken(rawIvrs).slice(0, FIELD_LIMITS.ivrsNumber);
    let newMeterNumber = sanitizeIdToken(rawNewMeter).slice(0, FIELD_LIMITS.meterNumber);

    const oldMeterRawStr = String(get('oldMeterNumber') ?? '').trim();
    const rawOldAvail = get('oldMeterAvailable');
    let oldMeterAvailable = false;
    if (rawOldAvail !== undefined && String(rawOldAvail).trim() !== '') {
      oldMeterAvailable = parseBool(rawOldAvail, false);
    } else if (oldMeterRawStr) {
      const lower = oldMeterRawStr.toLowerCase();
      oldMeterAvailable = !['no', 'n', 'na', 'n/a', 'none', 'nil', '-', '0', 'nahi', 'नहीं'].includes(lower);
    }
    const sanitizedOld = sanitizeIdToken(oldMeterRawStr).slice(0, FIELD_LIMITS.meterNumber);
    const oldMeterNumber = oldMeterAvailable ? sanitizedOld || 'OLD' : 'No';

    const date = parseExcelDate(get('date'));
    const phase = parsePhase(get('phase'));
    const oldKwhReading = Math.max(0, Math.min(9999999, parseNumber(get('oldKwhReading'), 0)));
    const newKwhReading = Math.max(0, Math.min(9999999, parseNumber(get('newKwhReading'), 0)));
    let location = String(rawLocation ?? '').trim().slice(0, FIELD_LIMITS.location);
    const wardParsed = Math.round(parseNumber(get('wardNumber'), 0));
    let wardNumber = wardParsed >= 1 && wardParsed <= 500 ? wardParsed : 0;
    const zone = String(get('zone') ?? '').trim().slice(0, FIELD_LIMITS.zone) || context.defaultZone || 'Morar';
    const connectionType = parseConnectionType(get('connectionType'));
    const panel = parseBool(get('panel'), true);
    const circuit = parseBool(get('circuit'), true);
    let status = parseStatus(get('status'));
    let remarks = String(get('remarks') ?? '').trim().slice(0, FIELD_LIMITS.remarks);

    const issues: string[] = [];
    let isDuplicate = false;

    if (!ivrsNumber || ivrsNumber.length < 3 || !REGEX.ivrs.test(ivrsNumber)) {
      issues.push('Invalid/missing IVRS');
    }
    if (!newMeterNumber || newMeterNumber.length < 3 || !REGEX.meter.test(newMeterNumber)) {
      issues.push('Invalid/missing New Meter');
    }
    if (location.length < 2) {
      issues.push('Missing Location');
    }
    if (wardNumber < 1 || wardNumber > 500) {
      issues.push('Invalid Ward (1–500)');
    }
    if (
      ivrsNumber &&
      ivrsNumber.length >= 3 &&
      REGEX.ivrs.test(ivrsNumber) &&
      (context.existingIvrsSet.has(ivrsNumber) || seenInFile.has(ivrsNumber))
    ) {
      isDuplicate = true;
      issues.push('Duplicate IVRS');
    }

    let error: string | undefined = issues.length > 0 ? issues[0] : undefined;

    if (includeInvalid && issues.length > 0) {
      const notes: string[] = [];
      if (!ivrsNumber || ivrsNumber.length < 3 || !REGEX.ivrs.test(ivrsNumber)) {
        const orig = String(rawIvrs ?? '').trim();
        if (orig) notes.push(`Orig IVRS: ${orig}`);
        ivrsNumber = `TEMP-R${rowIndex}-${idx + 1}`.slice(0, FIELD_LIMITS.ivrsNumber);
      }
      if (context.existingIvrsSet.has(ivrsNumber) || seenInFile.has(ivrsNumber)) {
        const orig = ivrsNumber;
        const suffix = `-DUP-${rowIndex}`;
        ivrsNumber = `${orig.slice(0, FIELD_LIMITS.ivrsNumber - suffix.length)}${suffix}`;
        if (context.existingIvrsSet.has(ivrsNumber) || seenInFile.has(ivrsNumber)) {
          ivrsNumber = `DUP-R${rowIndex}-${Date.now().toString(36).slice(-4).toUpperCase()}`.slice(
            0,
            FIELD_LIMITS.ivrsNumber
          );
        }
        notes.push(`Duplicate of ${orig}`);
      }
      if (!newMeterNumber || newMeterNumber.length < 3 || !REGEX.meter.test(newMeterNumber)) {
        const orig = String(rawNewMeter ?? '').trim();
        if (orig) notes.push(`Orig Meter: ${orig}`);
        newMeterNumber = 'PENDING-MTR';
      }
      if (location.length < 2) {
        location = 'Not Provided';
        notes.push('Location missing');
      }
      if (wardNumber < 1 || wardNumber > 500) {
        const orig = String(get('wardNumber') ?? '').trim();
        notes.push(orig ? `Orig Ward: ${orig}` : 'Ward missing');
        wardNumber = 1;
      }

      status = 'pending';
      const notePrefix = `[Needs Review: ${notes.join(', ')}]`;
      remarks = (remarks ? `${remarks} ${notePrefix}` : notePrefix).slice(0, FIELD_LIMITS.remarks);
      error = notes.join(' · ') || 'Auto-filled';
    }

    if (ivrsNumber) seenInFile.add(ivrsNumber);

    const recordId = `${generateRecordId(date)}-${idx + 1}`.slice(0, FIELD_LIMITS.recordId);

    results.push({
      rowIndex,
      valid: includeInvalid ? true : issues.length === 0,
      isDuplicate,
      error,
      record: {
        recordId,
        date,
        ivrsNumber,
        oldMeterAvailable,
        oldMeterNumber,
        phase,
        newMeterNumber,
        oldKwhReading,
        newKwhReading,
        location,
        wardNumber: wardNumber > 0 ? wardNumber : 1,
        zone,
        connectionType,
        panel,
        circuit,
        remarks,
        gpsLat: null,
        gpsLng: null,
        gpsAccuracy: null,
        gpsCapturedAt: null,
        photoId: '',
        photoCount: 0,
        status,
        recordType: oldMeterAvailable ? 'replacement' : 'new_installation',
        employeeId: context.employeeId,
        employeeName: context.employeeName,
        createdByUid: context.uid,
        submittedOffline: false,
        syncedAt: new Date().toISOString(),
      },
    });
  });

  return results;
}

export function downloadExcelTemplate(): void {
  const sampleRows = [
    {
      Date: '22-12-2026',
      'IVRS Number': 'N2901006252',
      'Old Meter No': 'No',
      Phase: '3',
      'New Meter No': 'AKS0212218',
      'Old KWH': 0,
      'New KWH': 6.7,
      Location: '7 No. Chauraha',
      Ward: 25,
      Zone: 'Morar',
      Connection: 'Street Light',
      Panel: 'Yes',
      Circuit: 'Yes',
      Status: 'Completed',
      Remarks: 'Sample entry',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  worksheet['!cols'] = [
    { wch: 13 },
    { wch: 16 },
    { wch: 14 },
    { wch: 8 },
    { wch: 15 },
    { wch: 10 },
    { wch: 10 },
    { wch: 24 },
    { wch: 8 },
    { wch: 15 },
    { wch: 14 },
    { wch: 8 },
    { wch: 8 },
    { wch: 12 },
    { wch: 22 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Meter_Import_Template');
  XLSX.writeFile(workbook, 'SHINFIELD_Meter_Import_Template.xlsx');
}
