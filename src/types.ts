import type { Timestamp } from 'firebase/firestore';

export type Language = 'en' | 'hi';
export type UserRole = 'admin' | 'employee';
export type PhaseType = '1 Phase' | '3 Phase';
export type ConnectionType = 'Street Light' | 'Other';
export type RecordStatus = 'pending' | 'completed';
export type RecordType = 'new_installation' | 'replacement';
export type ReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'ward'
  | 'zone'
  | 'employee'
  | 'replacement';

export interface MeterRecord {
  recordId: string;
  date: string; // YYYY-MM-DD
  ivrsNumber: string; // UPPERCASE alphanumeric
  oldMeterAvailable: boolean;
  oldMeterNumber: string; // 'No' or old meter serial
  phase: PhaseType;
  newMeterNumber: string;
  oldKwhReading: number;
  newKwhReading: number;
  location: string;
  wardNumber: number;
  zone: string;
  connectionType: ConnectionType;
  panel: boolean;
  circuit: boolean;
  remarks: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  gpsAccuracy?: number | null;
  gpsCapturedAt?: string | null;
  photoId: string;
  photoCount: number;
  status: RecordStatus;
  recordType: RecordType;
  employeeId: string;
  employeeName: string;
  createdByUid: string;
  submittedOffline: boolean;
  syncedAt?: string | null;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface MeterPhoto {
  photoId: string;
  recordId: string;
  ivrsNumber: string;
  imageDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  capturedAt: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  employeeId: string;
  createdByUid: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface Employee {
  employeeId: string;
  name: string;
  mobile: string;
  email?: string;
  zone: string;
  assignedWard?: number | null;
  status: 'active' | 'inactive';
  authUid?: string;
  createdByUid: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface ZoneItem {
  zoneId: string;
  name: string;
  nameHi?: string;
  code: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface WardItem {
  wardId: string;
  wardNumber: number;
  name: string;
  zoneName: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface AttendanceLog {
  logId: string;
  employeeId: string;
  employeeName: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string | null;
  gpsLat?: number | null;
  gpsLng?: number | null;
  notes: string;
  status: 'checked_in' | 'checked_out';
  createdByUid: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface OfflineQueueItem {
  queueId: string;
  record: Omit<MeterRecord, 'createdAt' | 'updatedAt'>;
  photoDataUrl?: string | null;
  photoMimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | null;
  photoSizeBytes?: number | null;
  queuedAt: string;
  syncError?: string | null;
}

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  recordId: 64,
  ivrsNumber: 40,
  meterNumber: 40,
  location: 200,
  zone: 80,
  remarks: 500,
  employeeId: 40,
  employeeName: 100,
  mobileMin: 10,
  mobileMax: 15,
  wardMin: 1,
  wardMax: 500,
  photoMaxChars: 450000,
};

export const REGEX = {
  id: /^[a-zA-Z0-9_-]+$/,
  ivrs: /^[A-Z0-9_-]+$/,
  meter: /^[A-Za-z0-9_-]+$/,
  date: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  mobile: /^[0-9+\-\s]+$/,
};

export const DEFAULT_ZONES: Array<{ zoneId: string; name: string; nameHi: string; code: string }> = [
  { zoneId: 'zone-morar', name: 'Morar', nameHi: 'मुरार', code: 'MRR' },
  { zoneId: 'zone-lashkar', name: 'Lashkar', nameHi: 'लश्कर', code: 'LSH' },
  { zoneId: 'zone-city-centre', name: 'City Centre', nameHi: 'सिटी सेंटर', code: 'CTC' },
  { zoneId: 'zone-thatipur', name: 'Thatipur', nameHi: 'थाटीपुर', code: 'THT' },
  { zoneId: 'zone-gwalior-central', name: 'Gwalior Central', nameHi: 'ग्वालियर सेंट्रल', code: 'GWC' },
  { zoneId: 'zone-maharajpura', name: 'Maharajpura', nameHi: 'महाराजपुरा', code: 'MHP' },
];

export const DEFAULT_WARDS: Array<{ wardId: string; wardNumber: number; name: string; zoneName: string }> = [
  { wardId: 'ward-25', wardNumber: 25, name: '7 No. Chauraha / Morar', zoneName: 'Morar' },
  { wardId: 'ward-26', wardNumber: 26, name: 'Sadar Bazar Morar', zoneName: 'Morar' },
  { wardId: 'ward-12', wardNumber: 12, name: 'Bada Bazaar', zoneName: 'Lashkar' },
  { wardId: 'ward-18', wardNumber: 18, name: 'Phool Bagh', zoneName: 'Gwalior Central' },
  { wardId: 'ward-29', wardNumber: 29, name: 'Govindpuri', zoneName: 'City Centre' },
  { wardId: 'ward-32', wardNumber: 32, name: 'Thatipur Crossing', zoneName: 'Thatipur' },
  { wardId: 'ward-41', wardNumber: 41, name: 'DD Nagar Sector A', zoneName: 'Maharajpura' },
  { wardId: 'ward-42', wardNumber: 42, name: 'Pinto Park', zoneName: 'Maharajpura' },
];

export const SAMPLE_PHOTO_PATH = '/src/assets/images/meter_sample_photo_1798012898427.jpg';
export const HERO_BANNER_PATH = '/src/assets/images/shinfield_hero_banner_1798012899060.jpg';
export const ENGINEER_AVATAR_PATH = '/src/assets/images/field_engineer_avatar_1798012898232.jpg';

export function normalizeIvrs(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizeMeterNo(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function generateRecordId(dateStr: string): string {
  const cleanDate = dateStr.replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `SHF-${cleanDate}-${ts}${rand}`;
}

export function formatDateDisplay(isoDate: string): string {
  if (!isoDate || !REGEX.date.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimestamp(value: Timestamp | string | null | undefined): string {
  if (!value) return '—';
  if (typeof value === 'string') {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return value;
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return '—';
}
