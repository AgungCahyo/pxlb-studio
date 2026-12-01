# GAL-TLM-003 — Automatic Timelapse (.pxtl) Recording & Clear Timelapse Storage

## A. Overview
- **Feature ID**: `GAL-TLM-003`
- **Feature Name**: Automatic Timelapse (.pxtl) recording & Clear Timelapse Storage
- **System / Subsystem**: `Gallery & Project Storage` / `History, Stats & Telemetry` (`GAL-TLM`)
- **Purpose**: Continuously captures visual document commits per artwork into an incremental, zlib-compressed `.pxtl` binary stream stored in IndexedDB, exposes storage inspection and clearing controls in Settings and Gallery, exports recorded streams from Export Studio, and removes orphaned recordings when artworks are permanently deleted.
- **Dependencies**: `FIO-FMT-005` (Native `.pxtl` Timelapse streaming binary format).

## B. Functionality
- **IndexedDB Store & Lifecycle Cleanup (`apps/studio-web/src/editor/storage.ts`)**:
  - Upgraded `pxlb-studio-db` (`DB_VERSION = 2`) with `STORE_TIMELAPSE = 'timelapse'` (`keyPath: 'projectId'`).
  - Added raw CRUD helpers (`readTimelapseIdbRecord`, `listTimelapseIdbRecords`, `writeTimelapseIdbRecord`, `deleteTimelapseIdbRecord`, `clearAllTimelapseIdbRecords`) with quota-error surfacing (`quotaExceeded`).
  - Integrated cleanup inside `permanentlyDeleteFromTrashStorage()` and `emptyTrashStorage()` so permanently deleted artworks free their `.pxtl` recordings automatically.
- **Incremental Recording Engine (`apps/studio-web/src/editor/timelapseStorage.ts`)**:
  - Encodes and appends RGBA composites via `encodeTimelapseFrame` / `appendTimelapseFrame` (`pxtl.ts`), maintaining `frameCount`, `width`, `height`, `byteLength`, `lastHash`, and `updatedAt`.
  - Deduplicates identical visual states (`hashRgbaComposite`) so metadata-only or visually unchanged commits do not inflate streams.
  - Enforces per-project safety caps (`MAX_TIMELAPSE_FRAMES_PER_PROJECT = 5000`, `MAX_TIMELAPSE_BYTES_PER_PROJECT = 32 MiB`) and handles storage quota failures gracefully.
  - Serializes per-project captures through `enqueueTimelapseCapture` / `flushTimelapseQueue` with global/per-project epoch guards so clears or deletions invalidate in-flight writes.
  - Provides an in-memory fallback map when IndexedDB is unavailable (Node/Vitest or restricted browser contexts).
- **Capture Policy & Session Eligibility (`useEditorHistory.ts`, `useStorageAndFileSync.ts`, `workspaceDefaults.ts`)**:
  - Tracks a monotonic `commitRevision` in `useEditorHistory.ts` that advances strictly on genuine edits (`commitDocument`), excluding undo, redo, playback, and initial load.
  - Composites strictly the active frame (`compositeDocument(documentModel, documentModel.activeFrameId)`) so onion-skin ghosts are never baked into timelapse frames.
  - Defaults `timelapseEnabled` to `true` (`DEFAULT_PREFS` + `normalizeWorkspacePrefs` in `workspaceDefaults.ts`).
  - Disables recording during un-converted external `.ase`/`.aseprite`/`.psd` sessions (`externalSourceFormatRef` / `isTimelapseSessionEligible`) until converted/saved as a native project.
- **Settings, Gallery & Export Studio UI (`SettingsModal.tsx`, `GalleryOverlay.tsx`, `ExportModal.tsx`, `useExportImportController.ts`, `locale.ts`, `styles.css`)**:
  - **Settings → General**: Adds **Record automatic timelapse (.pxtl)** toggle (`settings-timelapse-recording`), live storage readout (`settings-timelapse-usage`), and **Clear Timelapse Storage** button (`settings-clear-timelapse`).
  - **Gallery Overlay**: Adds a compact `.gallery-footer` (`gallery-timelapse-bar`) showing aggregate frame/byte usage (`gallery-timelapse-usage`) and **Clear Timelapse Storage** (`gallery-clear-timelapse`), plus per-artwork timelapse stats and **Clear** action (`gallery-info-timelapse`, `gallery-info-clear-timelapse`) inside Artwork Info (`gallery-backup-dialog`).
  - **Export Studio → Project .pxlb**: Displays stored frame count and size (`export-pxtl-meta`) under `export-pxtl-btn`; exports the recorded multi-frame `.pxtl` stream after flushing queued writes, or falls back to a 1-frame composite snapshot when no automatic frames are stored.
  - Localized across all 14 supported languages in `locale.ts`.

## C. User Workflow
1. Paint or edit normally on a native project; each visual commit automatically appends a frame to that artwork's `.pxtl` stream in IndexedDB.
2. Open **Settings → General** to toggle **Record automatic timelapse (.pxtl)** on or off, inspect total frames and byte usage, or click **Clear Timelapse Storage**.
3. Open **Export Studio → Project .pxlb** to see how many automatic frames are stored and click **Export .pxtl** to download the full multi-frame `.pxtl` stream (or a 1-frame snapshot if cleared/empty).
4. Open **Gallery** to monitor total timelapse usage in the footer, inspect/clear per-artwork timelapse data from the artwork **i** dialog, or clear all stored timelapse recordings without affecting saved artwork pixels.

## D. Technical Implementation
- **IndexedDB & Trash Cleanup**: `apps/studio-web/src/editor/storage.ts`
- **Timelapse Stream Store & Queue**: `apps/studio-web/src/editor/timelapseStorage.ts`
- **History & Sync Wiring**: `apps/studio-web/src/editor/state/useEditorHistory.ts`, `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`, `apps/studio-web/src/editor/config/workspaceDefaults.ts`
- **Export & Import**: `apps/studio-web/src/editor/controllers/useExportImportController.ts`, `apps/studio-web/src/editor/components/ExportModal.tsx`
- **UI, Localization & Styling**: `apps/studio-web/src/editor/components/SettingsModal.tsx`, `apps/studio-web/src/editor/components/GalleryOverlay.tsx`, `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`, `apps/studio-web/src/editor/locale.ts`, `apps/studio-web/src/App.tsx`, `apps/studio-web/src/styles.css`

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/timelapseStorage.test.ts`)**:
  - Verifies `normalizeTimelapseEnabled`, `DEFAULT_PREFS` reference identity preservation, `isTimelapseSessionEligible` exclusion for `.aseprite`/`.psd`, `formatTimelapseBytes`, duplicate-frame deduplication, frame/byte cap enforcement, serialized queue ordering, and per-project / global clear cleanup.
- **Playwright E2E (`apps/studio-web/e2e/timelapse-recording.spec.ts`)**:
  - Paints 3 separate strokes, verifies `Recorded stream: 3 frames` in Export Studio, downloads `.pxtl`, re-imports `.pxtl` to confirm `Timelapse file: 3 frames, 32×32`, disables and re-enables **Record automatic timelapse (.pxtl)** in Settings → General (`3F` → `4F`), saves to Gallery, reloads page to verify IndexedDB persistence, triggers **Clear Timelapse Storage** (`0 frames · 0 B`), reopens artwork to confirm pixel integrity, and verifies 1-frame snapshot fallback on subsequent `.pxtl` export.
- **Verification Results**:
  - `npm run check`: **PASSED** (`50` test files / `349` tests passed; `tsc` and `guard:boundaries` clean).
  - `npm run build`: **PASSED**.
  - Playwright `e2e/timelapse-recording.spec.ts` (`GAL-TLM-003`): **1 passed**.
  - Playwright `e2e/editor.spec.ts` (`GAL-TLM-002`, `GAL-STR-003`, `FIO-FMT-005`): **3 passed**.

## F. Completion
- **Status**: `VERIFIED`
- **Known Limitations**: Video container export (`FIO-EXP-008`, MP4/MOV/GIF/APNG playback export from a recorded `.pxtl` stream at 24fps with speed multiplier) is tracked separately under `FIO-EXP-008`.
