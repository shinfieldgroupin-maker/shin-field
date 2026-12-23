# Security Specification — SHINFIELD Street Light Meter Management

## 1. Data Invariants

1. Every write requires an authenticated user with `request.auth.token.email_verified == true`.
2. Admin privileges are granted only to verified email `shinfieldgroup.in@gmail.com` or documents existing in `/Admin_Users/{request.auth.uid}`.
3. Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. `Meter_Records` cannot be created with shadow fields; `createdByUid` must equal `request.auth.uid`; `createdAt` and `updatedAt` must equal `request.time`.
5. `IVRS_Locks/{ivrsKey}` prevents duplicate IVRS numbers across the system (`allow create` rejects existing keys; `allow update` is denied; `allow delete` is admin-only).
6. Completed `Meter_Records` (`status == 'completed'`) and checked-out `Attendance_Logs` (`status == 'checked_out'`) are locked against non-admin updates.
7. Deleting `Meter_Records`, `Meter_Photos`, `Employees`, `Zones`, `Wards`, `IVRS_Locks`, and `Attendance_Logs` requires Admin privileges.
8. PII (`mobile`, `email`) in `Employees` is readable only by Admins or the owning linked employee (`authUid == request.auth.uid`).
9. Every `allow list` query enforces `isAdmin() || resource.data.createdByUid == request.auth.uid` (or `authUid == request.auth.uid` for `Employees`).
10. `Meter_Photos` payload size is strictly capped at 450,000 characters and restricted to allowed MIME types (`image/jpeg`, `image/png`, `image/webp`).

## 2. The "Dirty Dozen" Attack Payloads

1. **Unverified Admin Email Spoof**: `{ email: "shinfieldgroup.in@gmail.com", email_verified: false }` trying to read `/Admin_Users`. -> Expected: `PERMISSION_DENIED`.
2. **Self-Assigned Admin Role**: Normal employee calling `setDoc('/Admin_Users/' + uid, { role: 'super_admin' })`. -> Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Creating `Meter_Records` with extra field `isAdminApproved: true`. -> Expected: `PERMISSION_DENIED`.
4. **Identity Spoofing**: Employee creating `Meter_Records` with `createdByUid: 'other-user-uid'`. -> Expected: `PERMISSION_DENIED`.
5. **Backdated Timestamp**: Creating `Meter_Records` with client timestamp `createdAt: '2020-01-01T00:00:00Z'`. -> Expected: `PERMISSION_DENIED`.
6. **Duplicate IVRS Lock Overwrite**: Overwriting an existing `/IVRS_Locks/N2901006252`. -> Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: Creating `/Meter_Records/` with a 200-char ID containing spaces/slashes. -> Expected: `PERMISSION_DENIED`.
8. **Value Poisoning**: Updating `Meter_Records.newKwhReading` to a string `"bad"` or negative number `-5`. -> Expected: `PERMISSION_DENIED`.
9. **Terminal State Tampering**: Non-admin modifying a `Meter_Records` document where `status == 'completed'`. -> Expected: `PERMISSION_DENIED`.
10. **Unauthorized Delete**: Non-admin calling `deleteDoc('/Meter_Records/SHF-1')`. -> Expected: `PERMISSION_DENIED`.
11. **PII Blanket Read**: Non-admin listing `/Employees` without filtering by own `authUid`. -> Expected: `PERMISSION_DENIED`.
12. **Oversized Photo Upload**: Uploading `Meter_Photos` with `imageDataUrl` > 450,000 chars. -> Expected: `PERMISSION_DENIED`.
