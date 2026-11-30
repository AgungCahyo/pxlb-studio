# GAL-STR-003 — Auto-Backup Versioned Snapshots and Artwork Info Restore

## A. Overview
- **Feature ID**: `GAL-STR-003`
- **Feature Name**: Auto-Backup versioned snapshots and Artwork Info restore
- **System / Subsystem**: Gallery, Storage & Persistence
- **Purpose**: Keeps a capped history of artwork versions and restores one from the gallery info panel.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/gallery/misc.md` ("Time interval", "Back-up count", "Storage", restore from the "i" button)
- **Dependency**: `GAL-FIL-002` (gallery save/open, already implemented)

## B. Functionality
- **Settings → General**: **Auto-backup versions** is off by default. When on, the artist sets the interval (1, 5, 15, 30, or 60 minutes), how many versions to keep (2, 3, 5, 10, or 20), and the storage destination (**On this device** or **iCloud**).
- **Capture**: After the interval, if the open artwork has edits, the current document is stored. An unchanged document does not add another version. Older versions beyond the count are dropped. Versions are newest first.
- **Restore**: Gallery → **i** on an artwork lists its versions. **Restore** on the open artwork loads that version onto the canvas. Restoring a different gallery artwork writes that version back into gallery storage.
- **iCloud**: The choice is saved. This browser has no iCloud Drive, so those versions still stay in on-device IndexedDB (or localStorage when IndexedDB is unavailable). The settings panel says so.

## C. User Workflow
1. Open **Settings → General** and turn on **Auto-backup versions**.
2. Choose the interval, version count, and storage.
3. Keep drawing. A version is stored each time the interval elapses and the artwork changed.
4. Open the gallery, press **i** on the artwork, and press **Restore** on a version.

## D. Technical Implementation
- `apps/studio-web/src/editor/backups.ts` — version list, due check, cap, and restore entry builder.
- `apps/studio-web/src/editor/storage.ts` — IndexedDB meta record `artwork-backups`, with a localStorage fallback.
- `apps/studio-web/src/editor/config/workspaceDefaults.ts` — `backupEnabled`, `backupIntervalMinutes`, `backupMaxCount`, `backupDestination`.
- `apps/studio-web/src/editor/components/SettingsModal.tsx` — the General controls.
- `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts` — interval capture, restore, and backup removal when an artwork is moved to trash.
- `apps/studio-web/src/editor/components/GalleryOverlay.tsx` — Artwork info dialog.
- `apps/studio-web/src/App.tsx` and `SecondaryToolsModalStack.tsx` — pass the backup list and restore handler through.

## E. Testing
- **Unit** (`apps/studio-web/src/editor/backups.test.ts`, `GAL-STR-003`): setting normalization, due timing, identical-document skip, two-version cap, restore, and removal.
- **Playwright** (`apps/studio-web/e2e/editor.spec.ts`, `GAL-STR-003`): one-minute interval with a fake clock, iCloud note, a two-version cap, and restore of the older version so the newest pixel is gone.

## F. Completion
- **Status**: `VERIFIED`
- **Known limitations**: iCloud is not a separate remote store in the browser. Backups for an artwork are removed when that artwork is moved to trash. The center of a backup is the serialized project, not a separate `.px` file on disk.
