# PXLB Development Preview Feedback — Firestore Security Spec (Phase 0)

## 1. Data Invariants

1. **Account-Free Feedback Submission (`create` only)**:
   - Visitors can submit feedback to `/feedback/{feedbackId}` without creating an account.
   - Unauthenticated and non-admin callers **MUST NOT** `get`, `list`, `update`, or `delete` any `/feedback/{feedbackId}` or `/feedback/{feedbackId}/attachments/{attachmentId}` document (strict PII and screenshot isolation for optional contact emails/handles and user images).
2. **Closed Key Schema & Type Safety**:
   - Every `/feedback/{feedbackId}` create must pass `isValidFeedback(incoming(), feedbackId)` enforcing exact required keys (`hasAll` + `hasOnly`), string `.size()` bounds, integer ranges, valid enum values (`category`, `status == 'new'`), matching path ID (`incoming().feedbackId == feedbackId`), and strict `environment` map keys (`hasAll` + `hasOnly`).
   - `createdAt == request.time` and `updatedAt == request.time` are enforced server-side on create; client-spoofed timestamps are rejected.
3. **Immutable Audit Trail & Action-Based Admin Updates**:
   - Only `isAdmin()` (verified bootstrapped developer email `busurtini507@gmail.com` with `email_verified == true` OR existing `/admins/{uid}` record) can read, triage (`status` + `updatedAt`), or delete feedback documents.
   - `createdAt` and `feedbackId` remain immutable on update.
4. **Atomic Subcollection Attachments (No Orphan Writes / No Post-Hoc Injection)**:
   - Creating `/feedback/{feedbackId}/attachments/{attachmentId}` requires:
     - `!exists(/databases/$(database)/documents/feedback/$(feedbackId))` (cannot append attachments to existing reports), AND
     - `existsAfter(/databases/$(database)/documents/feedback/$(feedbackId))` with `getAfter(...).data.attachmentCount >= 1` and `getAfter(...).data.createdAt == request.time` (atomic batch requirement), AND
     - `isValidFeedbackAttachment(incoming(), feedbackId, attachmentId)` enforcing allowed MIME types, `byteSize <= 400000`, `dataUrl.size() <= 420000`, and regex-guarded IDs.
5. **Privilege Escalation Prevention**:
   - `/admins/{userId}` cannot be created, updated, or deleted by non-admin clients (`if false` for standard users; bootstrapped admin only). Custom token claims are never trusted directly.

---

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)

1. **Ghost / Shadow Field Injection**: Creating `/feedback/{id}` with an extra undocumented field `"isVerified": true` or `"adminNote": "bypass"` fails `keys().hasOnly(...)`.
2. **State Shortcutting on Create**: Creating `/feedback/{id}` with `"status": "resolved"` instead of `"status": "new"` fails initial status lock.
3. **Invalid Category Enum**: Creating `/feedback/{id}` with `"category": "spam-promo"` fails category allowlist.
4. **Timestamp Spoofing**: Creating `/feedback/{id}` with a client-fabricated `createdAt` (`2020-01-01T00:00:00Z`) instead of `request.time` fails temporal integrity check.
5. **Document ID Poisoning / Path Mismatch**: Creating `/feedback/bad$id!!` or setting `data.feedbackId != pathId` fails `isValidId()` and equality guard.
6. **Denial-of-Wallet Oversized String**: Sending a `description` > 4000 chars or `title` > 140 chars fails mandatory `.size()` enforcement.
7. **Nested Map Poisoning (`environment`)**: Sending an unexpected key (`"ipAddress": "1.2.3.4"`) or > 160 char value inside `environment` fails `isValidEnvironmentMap(...)`.
8. **Unauthenticated PII Read (`get`)**: Calling `getDoc('/feedback/{id}')` anonymously or as a signed-in non-admin user fails PII isolation.
9. **Unauthenticated Collection Scraping (`list`)**: Calling `getDocs('/feedback')` anonymously or as a non-admin user fails list deny rule.
10. **Verified Email Spoofing for Admin Read/Update**: Signing in with `busurtini507@gmail.com` where `email_verified == false` fails `isAdmin()` check.
11. **Orphan Attachment Injection**: Creating `/feedback/{id}/attachments/{attId}` outside a batch (without creating parent `/feedback/{id}` with `attachmentCount >= 1`) fails `existsAfter` / `getAfter` atomicity gate.
12. **Post-Hoc Attachment / Forbidden MIME**: Creating an executable (`application/x-msdownload`) attachment or > 420KB `dataUrl`, or attaching a new file to an already-submitted feedback doc fails `!exists(...)` and `mimeType`/size validation.
