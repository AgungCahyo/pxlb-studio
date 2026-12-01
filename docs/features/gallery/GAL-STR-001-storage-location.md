# GAL-STR-001 — Local On-Device Storage vs Google Drive Multi-Device Sync

## A. Overview
- **Feature ID**: `GAL-STR-001`
- **Feature Name**: Local On-Device Storage vs iCloud Drive Multi-Device Sync (implemented for the web runtime using On-Device IndexedDB + Google Drive REST v3 API)
- **System / Subsystem**: `Gallery & Project Storage` (`GAL-STR`)
- **Purpose**: Gives artists an explicit choice between **On My Device** (offline-first local IndexedDB/localStorage persistence, default) and **Google Drive** multi-device artwork synchronization via scoped `drive.file` access, with in-memory-only OAuth token handling, offline edit queueing + automatic reconnect replay, four-way conflict resolution, and explicit confirmation prompts before remote overwrites or remote deletions.
- **Dependencies**: `GAL-BRW-001` (Artwork Gallery entry screen & 3 Preview Modes).

## B. Functionality
- **Dual Storage Architecture (`apps/studio-web/src/editor/storage/storageContracts.ts`, `projectSyncService.ts`)**:
  - Normalized `StorageLocationMode` (`'device' | 'google-drive'`), defaulting strictly to `'device'` (`DEFAULT_PREFS.storageLocation` and `normalizeWorkspacePrefs()` in `workspaceDefaults.ts`).
  - Versioned `ProjectEnvelope` payloads (`projectVersion`, `pixelVersion`, `engineVersion`, `projectId`, `title`, `folderId`, `createdAt`, `updatedAt`, `width`, `height`, `layerCount`, `frameCount`, `thumbnailUrl`, `documentJson`) decoupled from rendering/document packages (`packages/document`, `packages/engine` remain pure TypeScript with zero browser/network/Firebase imports).
  - `IndexedDbWorkingStorageAdapter` persists active working snapshots and recovery journal events (`snapshot`, `sync-conflict`, `branch`, `remote-pull`) locally so unsaved or offline edits remain recoverable regardless of connectivity.
- **Google Drive Sync & Token Isolation (`apps/studio-web/src/editor/integrations/googleDriveSync.ts`)**:
  - Uses Firebase Authentication (`GoogleAuthProvider` + `signInWithPopup`) configured from `firebase-applet-config.json` and scoped strictly to `https://www.googleapis.com/auth/drive.file`.
  - **In-memory-only OAuth token**: `cachedAccessToken` is stored exclusively in module memory and cleared immediately on sign-out or HTTP `401` responses; tokens are never serialized to `localStorage`, `sessionStorage`, `ProjectDocument`, undo history, or `ProjectEnvelope`.
  - Stores synced `.pxlb.json` artwork envelopes inside a dedicated `PXLB Studio` Drive folder (`appProperties.pxlbRoot='true'`, `appProperties.pxlbProjectKind='artwork'`, `appProperties.pxlbProjectId`) using Drive v3 multipart create/patch, list, read, and delete requests with optimistic revision checks (`expectedRevision`).
- **Offline Queueing & Automatic Replay (`ProjectSyncManager`, `useStorageAndFileSync.ts`)**:
  - Saves, duplicates, renames, folder moves, and auto-saves always commit to local IndexedDB first (`useStorageAndFileSync.ts`), then enqueue/flush remote sync when `storageLocation === 'google-drive'`.
  - When offline or temporarily disconnected, mutations mark the project pending (`pendingSync: true`), persist sanitized metadata via `loadCloudSyncMetaRaw()` / `saveCloudSyncMetaRaw()` (`storage.ts`), show offline queued counts, and automatically replay via `flushPendingQueue()` when connectivity resumes or when clicking **Sync now**.
- **Conflict Resolution & Explicit Confirmation Gates (`WorkspaceModals.tsx`, `useStorageAndFileSync.ts`)**:
  - When a remote revision mismatch is detected on upload or pull, opens `cloud-sync-conflict-modal` offering four non-destructive options (`keepLocal`, `useRemote`, `branch`, `recover`) plus `Later`:
    - **Save Both (Branch Copy)** forks local changes into a new `… (Local branch)` artwork, pulls the remote version into the original project slot, and uploads the branch copy.
    - **Use Remote (Backup Local)** stores a local backup snapshot (`saveLocalConflictBackup`, visible in Artwork Info → **i**) before loading the remote artwork.
    - **Recover Working Copy** restores the local snapshot from `WorkingStorageAdapter` and marks the project dirty for subsequent sync.
    - **Keep Local** opens `drive-confirm-modal` (`overwrite-remote`) before replacing the newer remote revision on Drive.
  - Permanent Trash deletions (`single` and `emptyTrash`) of synced artworks open `drive-confirm-modal` (`delete-remote`) before deleting from both Google Drive (`confirmedMutation: true`) and local IndexedDB/Trash.
- **Settings, Gallery UI & Local-Only Misc Assets (`SettingsModal.tsx`, `GalleryOverlay.tsx`, `locale.ts`, `styles.css`)**:
  - **Storage location** switcher (`On My Device` / `Google Drive`) appears in both **Settings → General** (`settings-storage-device`, `settings-storage-drive`) and **Gallery** (`storage-location-device`, `storage-location-drive`).
  - Displays the official Google Identity `.gsi-material-button` sign-in control (`settings-google-signin`, `google-signin-gallery`), live connection/sync status (`Ready`, `Syncing...`, `Synced`, `Queued locally`, `Offline`, `Conflict`), manual **Sync now**, **Sign out**, per-card sync badges (`Synced`, `Pending sync`, `Conflict`), and an explicit notice clarifying that custom brushes, objects, themes, fonts, and timelapse recordings remain local on this device.
  - Localized across all 14 supported languages via 47 `storage.*`, `cloudConflict.*`, `driveConfirm.*`, and `msg.drive*` keys in `locales/deltaKeys.ts` and all 13 `locales/delta*.ts` catalogs.
  - Mobile responsive rules (`styles.css`) enforce `>=44px` touch targets and wrap cleanly with zero horizontal overflow at narrow viewports (`390×844`).

## C. User Workflow
1. By default, PXLB Studio operates in **On My Device** mode with all artworks stored locally in IndexedDB.
2. Open **Settings → General** or **Gallery**, switch **Storage location** to **Google Drive**, and click **Sign in with Google** (`.gsi-material-button`) to authorize scoped Drive access.
3. Draw and save normally: edits save locally first and sync to Google Drive (`Synced`), or queue (`Pending sync` / `Offline`) and replay automatically once back online.
4. If the same artwork changed on another device, resolve the prompt in **Remote change detected on Google Drive** (`Keep Local` with confirmation, `Use Remote` with automatic local backup, `Save Both (Branch Copy)`, or `Recover Working Copy`).
5. Permanently deleting a synced artwork from Trash prompts **Confirm Google Drive change** (`drive-confirm-modal`) before removing both the remote Drive file and the local Trash entry.

## D. Technical Implementation
- **Contracts & Normalization**: `apps/studio-web/src/editor/storage/storageContracts.ts`, `apps/studio-web/src/editor/config/workspaceDefaults.ts`
- **Sync Engine & Working Storage**: `apps/studio-web/src/editor/storage/projectSyncService.ts`, `apps/studio-web/src/editor/storage.ts`
- **Google Drive REST & Auth Integration**: `apps/studio-web/src/editor/integrations/googleDriveSync.ts`, `firebase-applet-config.json`
- **State Hook & Modals**: `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`, `apps/studio-web/src/editor/components/workspace/WorkspaceModals.tsx`, `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`
- **UI, Styling & 14-Language Catalogs**: `apps/studio-web/src/editor/components/SettingsModal.tsx`, `apps/studio-web/src/editor/components/GalleryOverlay.tsx`, `apps/studio-web/src/App.tsx`, `apps/studio-web/src/styles.css`, `apps/studio-web/src/editor/locales/deltaKeys.ts`, `apps/studio-web/src/editor/locales/delta*.ts`

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/projectSync.test.ts`, 7 tests; `apps/studio-web/src/editor/locale.test.ts`)**:
  - Verifies `'device'` workspace default & `normalizeStorageLocation`, `buildProjectEnvelope` / `isProjectEnvelope`, offline queueing + online `flushPendingQueue()` replay, remote-only `pullRemoteUpdates()` & conflict recovery journal events, all 4 conflict resolution strategies (`keepLocal` confirmation gate + overwrite, `useRemote` backup-before-apply, `branch` fork + remote upload, `recover` working copy), `confirmedMutation` guard on remote deletes, `IndexedDbWorkingStorageAdapter` journal fallback, `normalizeCloudSyncMetaMap`, and full 14-language translation/placeholder parity.
- **Playwright E2E (`apps/studio-web/e2e/storage-location.spec.ts`, 2 tests)**:
  - Desktop E2E: verifies local default, Settings + Gallery storage switchers, `.gsi-material-button` sign-in, absence of access tokens in `localStorage` / `sessionStorage`, artwork creation + Drive sync (`Synced`), offline queueing (`Offline` / `Pending sync`) & online replay (`Synced`), all 4 conflict resolutions (including Artwork Info backup verification and `drive-confirm-modal` cancel/proceed on `Keep Local`), and Trash permanent deletion confirmation (`drive-confirm-modal` cancel vs confirm).
  - Mobile E2E (`390×844`): verifies storage switcher and sync controls maintain `>=44px` touch height with zero horizontal overflow.

## F. Completion
- **Status**: `VERIFIED`
- **Known Limitations**: Because web browsers do not provide access to native Apple iCloud Drive APIs, multi-device cloud synchronization uses Google Drive (`https://www.googleapis.com/auth/drive.file`) via Firebase Auth instead of iCloud Drive. In accordance with strict memory-only OAuth token handling, access tokens are not persisted across hard page reloads and require re-authorizing the Google sign-in session if a new browser session opens.
