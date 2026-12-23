import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_WARDS,
  DEFAULT_ZONES,
  SAMPLE_PHOTO_PATH,
  normalizeIvrs,
  type AdminUser,
  type AttendanceLog,
  type Employee,
  type MeterPhoto,
  type MeterRecord,
  type WardItem,
  type ZoneItem,
} from '../types';
import { urlToCompressedPhoto } from '../utils/media';

// --- Admin Users ---
export async function checkIsAdminUser(uid: string, email: string | null | undefined, emailVerified: boolean): Promise<boolean> {
  if (!emailVerified) return false;
  if (email === 'shinfieldgroup.in@gmail.com') return true;
  try {
    const snap = await getDoc(doc(db, 'Admin_Users', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureBootstrappedAdminDoc(uid: string, email: string, displayName: string): Promise<void> {
  if (email !== 'shinfieldgroup.in@gmail.com') return;
  const ref = doc(db, 'Admin_Users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: AdminUser = {
        uid,
        email,
        displayName: displayName || 'SHINFIELD Admin',
        role: 'super_admin',
      };
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking if already created
  }
}

// --- Zones & Wards ---
export async function fetchZones(): Promise<ZoneItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'Zones'), limit(50)));
    return snap.docs.map((d) => d.data() as ZoneItem).sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'Zones');
  }
}

export async function fetchWards(): Promise<WardItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'Wards'), limit(200)));
    return snap.docs.map((d) => d.data() as WardItem).sort((a, b) => a.wardNumber - b.wardNumber);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'Wards');
  }
}

export async function saveZone(zone: { zoneId: string; name: string; nameHi?: string; code: string }, isNew: boolean): Promise<void> {
  const ref = doc(db, 'Zones', zone.zoneId);
  try {
    if (isNew) {
      await setDoc(ref, {
        zoneId: zone.zoneId,
        name: zone.name.trim(),
        nameHi: (zone.nameHi || '').trim(),
        code: zone.code.trim().toUpperCase(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: zone.name.trim(),
        nameHi: (zone.nameHi || '').trim(),
        code: zone.code.trim().toUpperCase(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `Zones/${zone.zoneId}`);
  }
}

export async function deleteZone(zoneId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'Zones', zoneId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `Zones/${zoneId}`);
  }
}

export async function saveWard(ward: { wardId: string; wardNumber: number; name: string; zoneName: string }, isNew: boolean): Promise<void> {
  const ref = doc(db, 'Wards', ward.wardId);
  try {
    if (isNew) {
      await setDoc(ref, {
        wardId: ward.wardId,
        wardNumber: ward.wardNumber,
        name: ward.name.trim(),
        zoneName: ward.zoneName.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        wardNumber: ward.wardNumber,
        name: ward.name.trim(),
        zoneName: ward.zoneName.trim(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `Wards/${ward.wardId}`);
  }
}

export async function deleteWard(wardId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'Wards', wardId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `Wards/${wardId}`);
  }
}

// --- Employees ---
export async function fetchEmployees(isAdmin: boolean, uid: string): Promise<Employee[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'Employees'), limit(100))
      : query(collection(db, 'Employees'), where('authUid', '==', uid), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Employee).sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'Employees');
  }
}

export async function saveEmployee(
  emp: Omit<Employee, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const ref = doc(db, 'Employees', emp.employeeId);
  try {
    if (isNew) {
      await setDoc(ref, {
        employeeId: emp.employeeId,
        name: emp.name.trim(),
        mobile: emp.mobile.trim(),
        email: (emp.email || '').trim(),
        zone: emp.zone.trim(),
        assignedWard: emp.assignedWard ?? null,
        status: emp.status,
        authUid: (emp.authUid || '').trim(),
        createdByUid: emp.createdByUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: emp.name.trim(),
        mobile: emp.mobile.trim(),
        email: (emp.email || '').trim(),
        zone: emp.zone.trim(),
        assignedWard: emp.assignedWard ?? null,
        status: emp.status,
        authUid: (emp.authUid || '').trim(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `Employees/${emp.employeeId}`);
  }
}

export async function deleteEmployee(employeeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'Employees', employeeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `Employees/${employeeId}`);
  }
}

// --- Meter Records & IVRS Uniqueness Lock ---
export async function checkIvrsExists(ivrsRaw: string): Promise<boolean> {
  const key = normalizeIvrs(ivrsRaw);
  if (!key) return false;
  try {
    const snap = await getDoc(doc(db, 'IVRS_Locks', key));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchMeterRecords(isAdmin: boolean, uid: string): Promise<MeterRecord[]> {
  try {
    const PAGE_SIZE = 500;
    const MAX_RECORDS = 10000;
    const collected: MeterRecord[] = [];
    let lastDoc: QueryDocumentSnapshot | null = null;

    while (collected.length < MAX_RECORDS) {
      const constraints: QueryConstraint[] = isAdmin
        ? [orderBy(documentId()), ...(lastDoc ? [startAfter(lastDoc)] : []), limit(PAGE_SIZE)]
        : [
            where('createdByUid', '==', uid),
            orderBy(documentId()),
            ...(lastDoc ? [startAfter(lastDoc)] : []),
            limit(PAGE_SIZE),
          ];
      const snap = await getDocs(query(collection(db, 'Meter_Records'), ...constraints));
      if (snap.empty) break;

      for (const d of snap.docs) {
        collected.push(d.data() as MeterRecord);
      }
      if (snap.docs.length < PAGE_SIZE) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }

    return collected.sort(
      (a, b) => (b.date || '').localeCompare(a.date || '') || b.recordId.localeCompare(a.recordId)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'Meter_Records');
  }
}

export interface BulkImportProgress {
  done: number;
  total: number;
  batchIndex: number;
  batchCount: number;
  saved: number;
  failed: number;
}

export interface BulkImportResult {
  saved: number;
  failed: number;
  errors: string[];
}

export async function bulkImportMeterRecords(
  records: Array<Omit<MeterRecord, 'createdAt' | 'updatedAt'>>,
  onProgress?: (p: BulkImportProgress) => void
): Promise<BulkImportResult> {
  // 200 records * 2 docs (Meter_Records + IVRS_Locks) = 400 writes (safely under Firestore 500 limit)
  const CHUNK_SIZE = 200;
  const total = records.length;
  const batchCount = Math.ceil(total / CHUNK_SIZE);
  let saved = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let b = 0; b < batchCount; b += 1) {
    const start = b * CHUNK_SIZE;
    const chunk = records.slice(start, start + CHUNK_SIZE);

    try {
      const batch = writeBatch(db);
      const syncTime = new Date().toISOString();

      for (const rec of chunk) {
        const ivrsKey = normalizeIvrs(rec.ivrsNumber);
        batch.set(doc(db, 'IVRS_Locks', ivrsKey), {
          ivrsKey,
          recordId: rec.recordId,
          createdByUid: rec.createdByUid,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'Meter_Records', rec.recordId), {
          ...rec,
          ivrsNumber: ivrsKey,
          photoId: '',
          photoCount: 0,
          gpsLat: rec.gpsLat ?? null,
          gpsLng: rec.gpsLng ?? null,
          gpsAccuracy: rec.gpsAccuracy ?? null,
          gpsCapturedAt: rec.gpsCapturedAt ?? null,
          syncedAt: syncTime,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      saved += chunk.length;
    } catch {
      // Fallback: isolate only the failing row(s) in this chunk so the other valid rows still save!
      const SUB_SIZE = 20;
      for (let s = 0; s < chunk.length; s += SUB_SIZE) {
        const sub = chunk.slice(s, s + SUB_SIZE);
        try {
          const subBatch = writeBatch(db);
          const syncTime = new Date().toISOString();
          for (const rec of sub) {
            const ivrsKey = normalizeIvrs(rec.ivrsNumber);
            subBatch.set(doc(db, 'IVRS_Locks', ivrsKey), {
              ivrsKey,
              recordId: rec.recordId,
              createdByUid: rec.createdByUid,
              createdAt: serverTimestamp(),
            });
            subBatch.set(doc(db, 'Meter_Records', rec.recordId), {
              ...rec,
              ivrsNumber: ivrsKey,
              photoId: '',
              photoCount: 0,
              gpsLat: rec.gpsLat ?? null,
              gpsLng: rec.gpsLng ?? null,
              gpsAccuracy: rec.gpsAccuracy ?? null,
              gpsCapturedAt: rec.gpsCapturedAt ?? null,
              syncedAt: syncTime,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await subBatch.commit();
          saved += sub.length;
        } catch {
          for (const rec of sub) {
            try {
              await createMeterRecordAtomic(rec, null);
              saved += 1;
            } catch (rowErr) {
              failed += 1;
              if (errors.length < 8) {
                let msg = rowErr instanceof Error ? rowErr.message : 'Write failed';
                if (msg === 'DUPLICATE_IVRS') {
                  msg = 'Duplicate IVRS already exists';
                } else {
                  try {
                    const parsed = JSON.parse(msg);
                    if (parsed?.error) msg = String(parsed.error);
                  } catch {
                    // keep plain text
                  }
                }
                errors.push(`${rec.ivrsNumber}: ${msg}`);
              }
            }
          }
        }
      }
    }

    onProgress?.({
      done: Math.min(start + chunk.length, total),
      total,
      batchIndex: b + 1,
      batchCount,
      saved,
      failed,
    });
  }

  return { saved, failed, errors };
}

export async function createMeterRecordAtomic(
  record: Omit<MeterRecord, 'createdAt' | 'updatedAt'>,
  photo?: { dataUrl: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; sizeBytes: number } | null
): Promise<void> {
  const ivrsKey = normalizeIvrs(record.ivrsNumber);
  const exists = await checkIvrsExists(ivrsKey);
  if (exists) {
    throw new Error('DUPLICATE_IVRS');
  }

  const batch = writeBatch(db);
  const recordRef = doc(db, 'Meter_Records', record.recordId);
  const lockRef = doc(db, 'IVRS_Locks', ivrsKey);
  const photoId = photo ? record.photoId || `PH-${record.recordId}` : '';

  batch.set(lockRef, {
    ivrsKey,
    recordId: record.recordId,
    createdByUid: record.createdByUid,
    createdAt: serverTimestamp(),
  });

  batch.set(recordRef, {
    ...record,
    ivrsNumber: ivrsKey,
    photoId,
    photoCount: photo ? 1 : 0,
    gpsLat: record.gpsLat ?? null,
    gpsLng: record.gpsLng ?? null,
    gpsAccuracy: record.gpsAccuracy ?? null,
    gpsCapturedAt: record.gpsCapturedAt ?? null,
    syncedAt: record.syncedAt ?? new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (photo && photoId) {
    const photoRef = doc(db, 'Meter_Photos', photoId);
    batch.set(photoRef, {
      photoId,
      recordId: record.recordId,
      ivrsNumber: ivrsKey,
      imageDataUrl: photo.dataUrl,
      mimeType: photo.mimeType,
      sizeBytes: photo.sizeBytes,
      capturedAt: record.gpsCapturedAt || new Date().toISOString(),
      gpsLat: record.gpsLat ?? null,
      gpsLng: record.gpsLng ?? null,
      employeeId: record.employeeId,
      createdByUid: record.createdByUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `Meter_Records/${record.recordId}`);
  }
}

export async function updateMeterRecord(
  recordId: string,
  updates: Partial<MeterRecord>,
  isAdmin: boolean,
  photo?: {
    photoId: string;
    ivrsNumber: string;
    employeeId: string;
    createdByUid: string;
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    sizeBytes: number;
    gpsLat?: number | null;
    gpsLng?: number | null;
  } | null
): Promise<void> {
  const ref = doc(db, 'Meter_Records', recordId);
  const allowedFields: Record<string, unknown> = {
    oldMeterAvailable: updates.oldMeterAvailable,
    oldMeterNumber: updates.oldMeterNumber,
    phase: updates.phase,
    newMeterNumber: updates.newMeterNumber,
    oldKwhReading: updates.oldKwhReading,
    newKwhReading: updates.newKwhReading,
    location: updates.location,
    wardNumber: updates.wardNumber,
    zone: updates.zone,
    connectionType: updates.connectionType,
    panel: updates.panel,
    circuit: updates.circuit,
    remarks: updates.remarks ?? '',
    status: updates.status,
    recordType: updates.recordType,
    updatedAt: serverTimestamp(),
  };

  if (isAdmin && updates.date) {
    allowedFields.date = updates.date;
  }

  if (photo) {
    allowedFields.photoId = photo.photoId;
    allowedFields.photoCount = 1;
  }

  // Strip undefined values
  Object.keys(allowedFields).forEach((k) => {
    if (allowedFields[k] === undefined) delete allowedFields[k];
  });

  try {
    if (photo) {
      const batch = writeBatch(db);
      batch.update(ref, allowedFields);
      batch.set(doc(db, 'Meter_Photos', photo.photoId), {
        photoId: photo.photoId,
        recordId,
        ivrsNumber: photo.ivrsNumber,
        imageDataUrl: photo.dataUrl,
        mimeType: photo.mimeType,
        sizeBytes: photo.sizeBytes,
        capturedAt: new Date().toISOString(),
        gpsLat: photo.gpsLat ?? null,
        gpsLng: photo.gpsLng ?? null,
        employeeId: photo.employeeId,
        createdByUid: photo.createdByUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(ref, allowedFields);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `Meter_Records/${recordId}`);
  }
}

export async function deleteMeterRecordAdmin(record: MeterRecord): Promise<void> {
  const idRegex = /^[a-zA-Z0-9_-]{1,128}$/;
  const ivrsKey = normalizeIvrs(record.ivrsNumber);
  const photoId = record.photoId || '';

  // Primary: delete main record first so it always disappears even if lock/photo doc has issues
  try {
    await deleteDoc(doc(db, 'Meter_Records', record.recordId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `Meter_Records/${record.recordId}`);
  }

  // Best-effort cleanup for companion lock & photo docs
  const cleanupTasks: Promise<unknown>[] = [];
  if (ivrsKey && idRegex.test(ivrsKey)) {
    cleanupTasks.push(deleteDoc(doc(db, 'IVRS_Locks', ivrsKey)).catch(() => undefined));
  }
  if (photoId && idRegex.test(photoId)) {
    cleanupTasks.push(deleteDoc(doc(db, 'Meter_Photos', photoId)).catch(() => undefined));
  }
  if (cleanupTasks.length > 0) {
    await Promise.allSettled(cleanupTasks);
  }
}

export interface BulkDeleteResult {
  deleted: number;
  failed: number;
  errors: string[];
}

export async function deleteMeterRecordsBulkAdmin(
  records: MeterRecord[],
  onProgress?: (done: number, total: number) => void
): Promise<BulkDeleteResult> {
  const idRegex = /^[a-zA-Z0-9_-]{1,128}$/;
  // Deduplicate by recordId to avoid duplicate ops in same batch
  const uniqueMap = new Map<string, MeterRecord>();
  for (const r of records) {
    if (r.recordId && !uniqueMap.has(r.recordId)) {
      uniqueMap.set(r.recordId, r);
    }
  }
  const uniqueRecords = Array.from(uniqueMap.values());
  const total = uniqueRecords.length;

  // Smaller batches (100 records * max 3 docs = 300 ops) for high reliability across connections
  const CHUNK_SIZE = 100;
  let deleted = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 0; i < total; i += CHUNK_SIZE) {
    const chunk = uniqueRecords.slice(i, i + CHUNK_SIZE);
    try {
      const batch = writeBatch(db);
      for (const rec of chunk) {
        if (idRegex.test(rec.recordId)) {
          batch.delete(doc(db, 'Meter_Records', rec.recordId));
        }
        const ivrsKey = normalizeIvrs(rec.ivrsNumber);
        if (ivrsKey && idRegex.test(ivrsKey)) {
          batch.delete(doc(db, 'IVRS_Locks', ivrsKey));
        }
        if (rec.photoId && idRegex.test(rec.photoId)) {
          batch.delete(doc(db, 'Meter_Photos', rec.photoId));
        }
      }
      await batch.commit();
      deleted += chunk.length;
    } catch {
      // Fallback: delete main docs in batch without companion locks/photos first, then per-doc
      for (const rec of chunk) {
        try {
          await deleteMeterRecordAdmin(rec);
          deleted += 1;
        } catch (rowErr) {
          failed += 1;
          if (errors.length < 5) {
            let msg = rowErr instanceof Error ? rowErr.message : 'Delete failed';
            try {
              const parsed = JSON.parse(msg);
              if (parsed?.error) msg = String(parsed.error);
            } catch {
              // plain error
            }
            errors.push(`${rec.ivrsNumber || rec.recordId}: ${msg}`);
          }
        }
      }
    }
    onProgress?.(Math.min(i + chunk.length, total), total);
  }

  return { deleted, failed, errors };
}

export async function fetchMeterPhoto(photoId: string): Promise<MeterPhoto | null> {
  if (!photoId) return null;
  try {
    const snap = await getDoc(doc(db, 'Meter_Photos', photoId));
    return snap.exists() ? (snap.data() as MeterPhoto) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `Meter_Photos/${photoId}`);
  }
}

// --- Attendance Logs ---
export async function fetchAttendanceLogs(isAdmin: boolean, uid: string): Promise<AttendanceLog[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'Attendance_Logs'), limit(100))
      : query(collection(db, 'Attendance_Logs'), where('createdByUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AttendanceLog)
      .sort((a, b) => b.date.localeCompare(a.date) || b.checkInTime.localeCompare(a.checkInTime));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'Attendance_Logs');
  }
}

export async function createAttendanceCheckIn(log: Omit<AttendanceLog, 'createdAt' | 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'Attendance_Logs', log.logId), {
      ...log,
      checkOutTime: null,
      gpsLat: log.gpsLat ?? null,
      gpsLng: log.gpsLng ?? null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `Attendance_Logs/${log.logId}`);
  }
}

export async function markAttendanceCheckOut(logId: string, notes: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'Attendance_Logs', logId), {
      checkOutTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      notes: notes.slice(0, 300),
      status: 'checked_out',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `Attendance_Logs/${logId}`);
  }
}

// --- Explicit One-Click Sample Data Seeding (<= 10 docs) ---
export async function seedSampleDataset(adminUid: string, adminName: string): Promise<void> {
  const samplePhoto = await urlToCompressedPhoto(SAMPLE_PHOTO_PATH);

  // Seed default Zones & Wards (idempotent)
  const metaBatch = writeBatch(db);
  for (const z of DEFAULT_ZONES) {
    metaBatch.set(doc(db, 'Zones', z.zoneId), {
      ...z,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const w of DEFAULT_WARDS) {
    metaBatch.set(doc(db, 'Wards', w.wardId), {
      ...w,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  metaBatch.set(doc(db, 'Employees', 'EMP-101'), {
    employeeId: 'EMP-101',
    name: 'Rajesh Sharma',
    mobile: '9826012345',
    email: 'rajesh.field@shinfield.in',
    zone: 'Morar',
    assignedWard: 25,
    status: 'active',
    authUid: '',
    createdByUid: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  metaBatch.set(doc(db, 'Employees', 'EMP-102'), {
    employeeId: 'EMP-102',
    name: 'Amit Verma',
    mobile: '9826098765',
    email: 'amit.field@shinfield.in',
    zone: 'City Centre',
    assignedWard: 29,
    status: 'active',
    authUid: '',
    createdByUid: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await metaBatch.commit();

  // Sample meter records including the EXACT user-requested sample record
  const samples: Array<Omit<MeterRecord, 'createdAt' | 'updatedAt'>> = [
    {
      recordId: 'SHF-20261222-SAMPLE1',
      date: '2026-12-22',
      ivrsNumber: 'N2901006252',
      oldMeterAvailable: false,
      oldMeterNumber: 'No',
      phase: '3 Phase',
      newMeterNumber: 'AKS0212218',
      oldKwhReading: 0,
      newKwhReading: 6.7,
      location: '7 No. Chauraha',
      wardNumber: 25,
      zone: 'Morar',
      connectionType: 'Street Light',
      panel: true,
      circuit: true,
      remarks: 'New 3-phase street light feeder panel commissioned.',
      gpsLat: 26.224812,
      gpsLng: 78.221644,
      gpsAccuracy: 8,
      gpsCapturedAt: '2026-12-22T10:15:00.000Z',
      photoId: samplePhoto ? 'PH-SHF-20261222-SAMPLE1' : '',
      photoCount: samplePhoto ? 1 : 0,
      status: 'completed',
      recordType: 'new_installation',
      employeeId: 'EMP-101',
      employeeName: adminName || 'Rajesh Sharma',
      createdByUid: adminUid,
      submittedOffline: false,
      syncedAt: new Date().toISOString(),
    },
    {
      recordId: 'SHF-20261222-SAMPLE2',
      date: '2026-12-22',
      ivrsNumber: 'N2901006289',
      oldMeterAvailable: true,
      oldMeterNumber: 'OLD442108',
      phase: '3 Phase',
      newMeterNumber: 'AKS0212245',
      oldKwhReading: 1245.5,
      newKwhReading: 12.2,
      location: 'Sadar Bazar Main Road',
      wardNumber: 26,
      zone: 'Morar',
      connectionType: 'Street Light',
      panel: true,
      circuit: true,
      remarks: 'Old burnt meter replaced and terminal sealed.',
      gpsLat: 26.22811,
      gpsLng: 78.21942,
      gpsAccuracy: 10,
      gpsCapturedAt: '2026-12-22T12:40:00.000Z',
      photoId: '',
      photoCount: 0,
      status: 'completed',
      recordType: 'replacement',
      employeeId: 'EMP-101',
      employeeName: 'Rajesh Sharma',
      createdByUid: adminUid,
      submittedOffline: false,
      syncedAt: new Date().toISOString(),
    },
    {
      recordId: 'SHF-20261223-SAMPLE3',
      date: '2026-12-23',
      ivrsNumber: 'N2901006310',
      oldMeterAvailable: true,
      oldMeterNumber: 'OLD339012',
      phase: '1 Phase',
      newMeterNumber: 'AKS0212301',
      oldKwhReading: 810.0,
      newKwhReading: 2.4,
      location: 'Govindpuri Square',
      wardNumber: 29,
      zone: 'City Centre',
      connectionType: 'Street Light',
      panel: true,
      circuit: false,
      remarks: 'Circuit MCB check pending evening testing.',
      gpsLat: 26.20892,
      gpsLng: 78.19815,
      gpsAccuracy: 12,
      gpsCapturedAt: '2026-12-23T09:10:00.000Z',
      photoId: '',
      photoCount: 0,
      status: 'pending',
      recordType: 'replacement',
      employeeId: 'EMP-102',
      employeeName: 'Amit Verma',
      createdByUid: adminUid,
      submittedOffline: false,
      syncedAt: new Date().toISOString(),
    },
    {
      recordId: 'SHF-20261221-SAMPLE4',
      date: '2026-12-21',
      ivrsNumber: 'N2901006198',
      oldMeterAvailable: false,
      oldMeterNumber: 'No',
      phase: '1 Phase',
      newMeterNumber: 'AKS0212190',
      oldKwhReading: 0,
      newKwhReading: 19.3,
      location: 'Phool Bagh Gate No. 2',
      wardNumber: 18,
      zone: 'Gwalior Central',
      connectionType: 'Street Light',
      panel: true,
      circuit: true,
      remarks: 'LED park street light feeder meter installed.',
      gpsLat: 26.21241,
      gpsLng: 78.1772,
      gpsAccuracy: 7,
      gpsCapturedAt: '2026-12-21T16:05:00.000Z',
      photoId: '',
      photoCount: 0,
      status: 'completed',
      recordType: 'new_installation',
      employeeId: 'EMP-102',
      employeeName: 'Amit Verma',
      createdByUid: adminUid,
      submittedOffline: false,
      syncedAt: new Date().toISOString(),
    },
  ];

  for (const s of samples) {
    const exists = await checkIvrsExists(s.ivrsNumber);
    if (!exists) {
      await createMeterRecordAtomic(
        s,
        s.photoId && samplePhoto ? samplePhoto : null
      );
    }
  }
}
