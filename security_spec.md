# inKD Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Sole Master Admin Authority (Google Sign-In Only)**: ONLY verified `illuld76@gmail.com` (`email_verified == true`) may sign in as Master Admin and list, create, update, rotate, pause/activate, or delete `/access_codes`, `/admins`, `/seat_quotas`, or list `/clinicians`. No access-code clinician can EVER read or write the Admin module or list `/access_codes`.
2. **Access-Code-Only Associate Clinicians (No Email / No Google)**: Associate clinicians authenticate via Firebase Anonymous Auth (`request.auth != null`) and verify a Master-Admin-issued access code (`get /access_codes/{codeId}` allowed only for exact valid `codeId` when `active == true`). They NEVER have write access to `/access_codes` and NEVER have `list` access to `/access_codes`.
3. **Permanent `seatId` & Safe Access Code Rotation**: Every access code carries a permanent `seatId` (defaulting to legacy `codeId` when absent). Clinicians creating or updating `/clinicians/{uid}` must match the active access code's exact `seatId` (`incoming().seatId == accessCodeSeatId(incoming().accessCodeId)`). Rotating a user's access code preserves `seatId` so 100% of existing cases remain intact without migrating case documents.
4. **No Self-Assigned Admin Privileges**: A clinician creating or updating `/clinicians/{uid}` must have `role == 'clinician'`, `status == 'active'`, `email == ''`, `uid == request.auth.uid`, and an active matching `/access_codes/{accessCodeId}`.
5. **Synchronous Global Revocation (Master Gate)**: If the Master Admin pauses (`active = false`), rotates, or deletes `/access_codes/{codeId}`—or sets `/clinicians/{uid}.status = 'revoked'`—every device using that access code immediately loses read/write access to `/cases`, `/cases/{caseId}/assets`, and `/cases/{caseId}/scenarios`.
6. **Monotonic Seat Quotas & Post-Approval Photo Immutability**:
   - Associate seats with `maxCases > 0` must atomically increment `/seat_quotas/{seatId}.casesCreatedCount` (`+1` only, never decremented) when creating a case, and cannot exceed `maxCases`.
   - Associate seats with `maxSessionsPerCase > 0` must atomically increment `/cases/{caseId}.sessionsCreatedCount` (`+1` only, never decremented) when creating a new scenario, and cannot exceed `maxSessionsPerCase`.
   - When `lockApprovedPhotos` is enabled (the default for all associate codes unless explicitly disabled by Master Admin), associate clinicians CANNOT delete `/cases`, `/cases/{caseId}/scenarios`, or `/cases/{caseId}/assets`, and CANNOT overwrite an already-approved `/cases/{caseId}/assets/{assetId}` document. Master Admin retains full override/delete/replace rights.
7. **Zero-Knowledge Stealth Admin Gate (`/portal_gate_hashes/{sha256}` & `/portal_config/admin_gate`)**: Stores only 64-character lowercase SHA-256 hex digests (no plaintext code, no PII). Supports symbol-preserving private codes (e.g. `Drived@21`). Matching the hash never grants admin access—it only reveals Step 2 Google Sign-In, which still enforces `email == 'illuld76@gmail.com' && email_verified == true`.
8. **Ephemeral QR Phone Capture Relay (`/capture_sessions/{tokenId}`)**: Uses 32+ character unguessable tokens, strictly denies `list`, expires within 15 minutes, allows a single `pending -> uploaded` photo write from a signed-in phone camera, and is immediately deleted by the chairside creator upon receipt.

## 2. The Dirty Dozen+ Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Case Read**: `get /cases/case_1` with `auth == null`.
2. **Unverified Email Spoof**: `list /access_codes` with `email == 'illuld76@gmail.com'` and `email_verified == false`.
3. **Access Code Enumeration**: `list /access_codes` as an access-code clinician (anonymous auth).
4. **Admin Module Tampering**: `create /access_codes/FAKE1` or `update /access_codes/CODE1` as an access-code clinician.
5. **Privilege Escalation on Signup**: `create /clinicians/u2` setting `role: 'admin'` or spoofing another doctor's `seatId`.
6. **Paused/Invalid Access Code Activation**: `create /clinicians/u2` referencing a paused (`active: false`) or nonexistent access code.
7. **Shadow Field Injection**: `create /cases/c1` including undeclared field `isApproved: true`.
8. **Cross-Doctor Case Read**: `get /cases/c_of_seat1` or `list /cases` without `ownerUid == clinicianOwnerScope()` as a clinician holding `SEAT2`.
9. **Quota Reset / Delete Bypass**: `delete /cases/c1`, `delete /cases/c1/scenarios/s1`, `delete /cases/c1/assets/profile_photo`, or `update /seat_quotas/seat1` decrementing `casesCreatedCount` as an associate clinician.
10. **Approved Photo Overwrite**: `update /cases/c1/assets/profile_photo` as an associate clinician when `lockApprovedPhotos != false`.
11. **Forged Client Timestamp**: `create /cases/c1` with `createdAt != request.time`.
12. **Oversized Asset Payload (DoW)**: `create /cases/c1/assets/occlusal_upper` with `dataUrl.size() > 650000`.
13. **Stealth Admin Gate Hijack**: `update /portal_config/admin_gate` or `list /portal_gate_hashes` as an access-code clinician.
14. **QR Relay Enumeration or Replay**: `list /capture_sessions`, or updating a `capture_sessions/{token}` whose `status == 'uploaded'` or `request.time >= expiresAt`.
