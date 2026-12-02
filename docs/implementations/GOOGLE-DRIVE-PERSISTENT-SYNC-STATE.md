# PXLB Studio — Persistent Google Drive Sync State & Smart Startup Reconciliation

## Overview
This document details the architectural implementation of **Persistent Google Drive Sync State & Smart Startup Reconciliation** in PXLB Studio (`/apps/studio-web`).

## Root Causes Addressed
1. **Unconditional Full Sync on Every Reload**: Previously, `lastAutoSyncSignatureRef` was an in-memory React ref wiped on page reload, triggering an unconditional full synchronization scan (`listProjects()` + full folder scans) and marking the app `"Syncing..."` on every browser refresh even when no changes occurred.
2. **Volatile In-Memory Sync Baselines**: Cloud sync metadata was previously held only in transient runtime states, losing track of confirmed remote revisions, content hashes, and modification times across reloads.
3. **Absence of Lightweight Remote Inspection**: The storage adapter lacked metadata-only inspection (`readProjectMeta`), forcing full `?alt=media` JSON blob downloads just to check if remote files had changed.

## Key Architectural Solutions

### 1. Durable Per-Project & Per-Account Persistence
- **`cloud-sync-meta-v1` in IndexedDB** (with `localStorage` fallback): Persists `projectId`, `remoteFileId`, `lastSyncedRevision`, `lastSyncedContentHash`, `lastSyncedRemoteChecksum`, `lastSyncedRemoteModifiedTime`, `localRevision`, `lastSyncedLocalRevision`, `lastSyncedAt`, `lastReconciledAt`, and `pendingSync`.
- **`cloud-sync-discovery-v1`**: Records initial per-account discovery (`{ uid, discoveredAt }`), ensuring that after initial account login/discovery, subsequent page reloads for the same `uid` do not re-scan all Drive files. Account switching or sign-out cleanly clears remote bindings and discovery markers.

### 2. Smart Startup Reconciliation (`reconcileStartup`)
- Avoids full Drive folder scans on reload.
- **Active Project Priority**: Reconciles the active project (`activeProjectId`) first, followed by known mapped/dirty entries.
- **Cases A–E Handling**:
  - **Case A (No Changes)**: 0 uploads, 0 downloads, 0 copies, 0 conflicts. Transitions `'checking'` -> `'synced'` instantly.
  - **Case B (Local Changes Pending)**: Preserves local artwork edits, uploads pending changes when authorized, advances baseline only upon `'written'` confirmation.
  - **Case C (Remote Changes Detected)**: Fetches remote project via lightweight metadata check, verifies content hash, and applies cleanly without overwriting local edits.
  - **Case D (Both Local & Remote Changed)**: Detects genuine concurrent divergence and surfaces conflict resolution options (`Keep Local`, `Use Remote`, `Save Both (Branch)`, `Recover Working Copy`).
  - **Case E (Offline / Auth Unavailable)**: Opens local IndexedDB project immediately with zero delay, retains pending changes/baselines, and reconciles automatically upon reconnect or token recovery.

### 3. Lightweight Metadata Inspection & UI State
- **`readProjectMeta(ref)`**: Implemented in `GoogleDriveProjectStorageAdapter` using `fields=id,name,modifiedTime,version,md5Checksum,headRevisionId,appProperties,trashed` without downloading payload media.
- **`SyncStatusKind` (`'checking'`)**: Added `'checking'` (`"Checking remote status..."`) to distinguish lightweight startup checks from actual upload/download transfers across UI components (`SettingsModal`, `GalleryOverlay`, `StudioDashboardPage`) and all 14 language localization catalogues.

## Testing & Verification
- Comprehensive unit tests in `projectSync.test.ts` and `googleDriveLifecycle.test.ts` verify exact call counts and cases A–E.
- Playwright E2E tests in `storage-location.spec.ts` assert multi-reload stability, offline queuing, conflict resolution paths, and token memory isolation.
