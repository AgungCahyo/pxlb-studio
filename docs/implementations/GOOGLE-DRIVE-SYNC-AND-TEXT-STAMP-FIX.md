# PXLB Studio — Google Drive Sync Reliability, Persistence & Text Stamp Rendering Consistency

## Summary
Resolved two functional correctness defects in **PXLB Studio** (`/apps/studio-web`), alongside Google Drive session persistence, multi-tab coordination, diagnostic controls, and 14-locale parity:

1. **Part A — Google Drive False Conflict Detection & Auth Persistence Lifecycle**: Eliminated false `"Remote change detected on Google Drive"` (`CloudSyncConflict`) prompts triggered during ordinary local drawing strokes, while preserving strict baseline and conflict enforcement for genuine concurrent remote edits and restoring valid Drive sessions across browser reloads.
2. **Part B — Text Stamp Preview & Rendering Consistency**: Unified live Text Stamp preview rendering and final cel rasterization onto a single deterministic pixel pipeline (`rasterizeTextCoverage` -> `applyTextCoverageToWorking` / `renderTextStampPreview`), aligned preview overlay geometry to `renderedZoom`, and handled asynchronous custom font readiness.

---

## Part A — Google Drive False Conflict Detection & Persistence Lifecycle

### 1. Root Causes Identified
1. **Unserialized In-Flight Uploads vs. Rapid Local Strokes**:
   - Rapid autosave commits could overlap or race between manual `syncDriveNowInternal`, per-project autosave flushes, and confirmed remote overwrite/delete operations.
   - Without an in-flight edit epoch (`editEpochByProject`), edits occurring *while* a flush was mid-flight could clear `pendingSync` prematurely or compare subsequent saves against stale revision baselines.
2. **Metadata-Only / Timestamp Revision Mismatches**:
   - `GoogleDriveProjectStorageAdapter` previously treated any difference in Drive's volatile revision string (`modifiedTime`/`version`) as a conflict without verifying whether remote `md5Checksum`, `headRevisionId`, or canonical document content had actually diverged.
3. **Background Re-Prompting on Dismissed Conflicts**:
   - Clicking **"Later"** closed `CloudSyncConflict` without tracking the dismissed remote revision, causing the very next autosave tick to re-open the conflict dialog repeatedly during normal drawing.
4. **In-Memory OAuth Token Wipe on Reload & Unclassified Diagnostics**:
   - Raw Google OAuth tokens are strictly kept in JS module memory (`cachedAccessToken`) and wiped on refresh. Restored Firebase users (`browserLocalPersistence`) lacked silent GIS reacquisition, diagnostic differentiation for blocked popups (`popupBlockedRefresh`) and unenabled Drive API (`apiDisabled`), and direct account-switching controls.

### 2. Implemented Synchronization & Auth Architecture
- **Total Drive Operation Serialization & Write Debouncing (`useStorageAndFileSync.ts`)**:
  - Local IndexedDB autosave (`900ms`) and crash-recovery snapshots (`350ms`) execute immediately and independently of remote Drive uploads.
  - Drive uploads coalesce rapid drawing strokes over a **`1400ms` per-project debounce** (`driveFlushTimersRef`) and execute through a strict FIFO operation lock (`enqueueDriveSyncOp`), serializing `flushEntryToDriveIfEnabled`, `syncDriveNowInternal`, and `handleConfirmDriveMutation` (`overwrite-remote` / `delete-remote`).
- **Single-Flight Project Flushing, Edit Epoch & Content-Hash Verification (`projectSyncService.ts`, `googleDriveSync.ts`)**:
  - `ProjectSyncManager` serializes concurrent `flush()` calls per project (`inFlightFlushByProject`) and awaits active pulls (`activePullPromise`).
  - `editEpochByProject` increments on every `markDirty()` mutation; `executeSerializedFlush()` compares `epochAtStart` on completion so any local stroke occurring mid-upload retains `pendingSync = true` for a clean follow-up sync instead of dropping or corrupting baseline state.
  - Baseline state (`lastSyncedRevision`, `lastSyncedContentHash`, `lastSyncedRemoteChecksum`, `remoteFileId`) is computed deterministically via `computeProjectContentHash()` and updated **only after** confirmed remote completion.
  - `GoogleDriveProjectStorageAdapter` requests `headRevisionId` and `md5Checksum` from Drive v3 metadata. If `expectedRemoteChecksum` matches remote `md5Checksum`, or downloaded remote bytes match either `localContentHash` (idempotent upload retry) or `lastSyncedContentHash` (Drive metadata-only revision bump), sync resolves without a false conflict; genuine remote byte divergence still raises `CloudSyncConflict` and appends a `sync-conflict` recovery journal entry.
- **Explicit Deferral Without Overwriting (`projectSyncService.ts`, `App.tsx`)**:
  - Choosing **"Later"** records `dismissedConflictRevisions` per `(projectId, remoteRevision)`. Background autosaves suppress repeat modals for that dismissed revision (`suppressIfDismissedRevision: true`), while manual **Sync now** (`includeDismissed: true`) surfaces the unresolved conflict cleanly.
- **Auth Persistence, Token Isolation & Diagnostics (`googleDriveSync.ts`, `SettingsModal.tsx`, `GalleryOverlay.tsx`, `StudioDashboardPage.tsx`)**:
  - Preserves raw OAuth access tokens strictly in module-scoped memory (`cachedAccessToken`)—never in `localStorage`, `sessionStorage`, IndexedDB, cookies, or `BroadcastChannel('pxlb-drive-auth-sync')` (only non-sensitive `{ uid, connectedAt }` session hint is stored under `pxlb.studio.driveSession.v1`).
  - Uses silent GIS token reacquisition when Firebase restores an active session, preserves user email on `auth-expired` / `permission-required`, clears cached remote bindings safely on account switch (`clearAccountRemoteBindings`), surfaces `popupBlockedRefresh` and `apiDisabled` diagnostics, and exposes `Switch account` (`settings-google-switch`, `google-switch-gallery`) plus Dashboard reconnect/retry actions (`dashboard-drive-reconnect`, `dashboard-drive-retry`) across all 14 locales (`deltaKeys.ts` + `delta*.ts`).

---

## Part B — Text Stamp Preview & Rendering Consistency

### 1. Root Causes Identified
1. **Viewport Scaling Mismatch (`renderedZoom` vs `zoom`)**:
   - `.text-preview-overlay` and `.text-selection` previously sized against raw `zoom` instead of `renderedZoom`, which diverges from CSS `zoom` inside `.canvas-surface` when DPR or canvas size clamps the backing canvas, shifting and mis-scaling the overlay at high zoom levels.
2. **Divergent Preview vs. Commit Rasterization**:
   - `TextPreviewOverlay.tsx` previously ran a standalone Canvas2D `fillText` preview (`paintTextPreview`) that bypassed:
     - `indexed8` palette quantization (`resolveOrNearestIndex`), non-AA coverage thresholds (`params.threshold`), and `indexedTextSample()` edge blending rules (`coverage < 96` on transparent cels, paper/destination blend on opaque cels).
     - `rgba8` base-layer matte compositing (`finalA = 255`) vs. transparent upper-layer straight RGBA emission.
     - Active selection clipping (`selectionMask`) and integer origin snapping (`Math.round(params.x)`, `Math.round(params.y)`).
     - Active layer opacity (`layer.opacity`) and async custom `@font-face` / `FontFace` readiness.

### 2. Unified Pixel-Exact Text Pipeline
- **Shared Core Rasterizer (`apps/studio-web/src/editor/pixquareTools.ts`)**:
  - Exported `rasterizeTextCoverage(params, width, height)` to render single/multi-line text coverage (`Uint8ClampedArray`) once using integer snapped origin (`Math.round(params.x)`, `Math.round(params.y)`).
  - Exported `applyTextCoverageToWorking(...)` as the single shared pixel loop used by both `rasterizeTextToWorking()` (commit path) and pure non-mutating `renderTextStampPreview(doc, activeLayerId, params, mask)` (preview path).
  - Supports `indexed8` palette snapping/blending, `rgba8` base matte vs. upper-layer alpha compositing (producing straight overlay RGBA that visually composites identically over the underlying `editor-canvas`), and `selectionMask` clipping without ever mutating `ProjectDocument`.
- **Aligned Overlay Host & Font Readiness (`TextPreviewOverlay.tsx`, `SecondaryToolsModalStack.tsx`)**:
  - Wired `renderedZoom`, `documentModel`, `activeLayerId`, and `selectionMask` into `<TextPreviewOverlay>`.
  - Replaced custom drawing with `renderTextStampPreview()` painted via `ctx.createImageData` / `ctx.putImageData`, applied `block.layerOpacity` when `< 1`, snapped `.text-selection` left/top to `Math.round(params.x)` / `Math.round(params.y)`, sized `.text-preview-overlay` & `.text-selection` using `renderedZoom`, compensated `.text-selection-handle` and `.text-preview-badge` sizing via `surfaceScale = zoom / renderedZoom`, and subscribed to `document.fonts.ready` + `loadingdone`.

---

## Verification

| Check / Suite | Scope | Result |
|---|---|---|
| `npm run check` (`tsc` + `guard:boundaries` + `vitest run`) | Root + `@pxlb/studio-web` typecheck, package boundaries, 57 Vitest suites (`projectSync.test.ts`, `textTool.test.ts`, `googleDriveLifecycle.test.ts`, `locale.test.ts`, etc.) | **57/57 files passed, 397/397 tests passed** |
| `npm run build` | Production Vite build + Vercel output verification (`vite build && node scripts/vercel-output.mjs`) | **Passed** |
| `npm run test:e2e -- e2e/storage-location.spec.ts e2e/text-preview.spec.ts e2e/text-handles.spec.ts e2e/text-manipulation.spec.ts` | Drive sync reload/token isolation/reconnect/rapid-drawing stress (`4`), Text preview pixel parity across `indexed8` (400% zoom) & `rgba8` AA on/off (`2`), Text handles (`5`), Text manipulation & touch (`2`) | **13/13 Playwright E2E specs passed** |
| `compile_applet` + `lint_applet` | Final applet compilation & ESLint/type safety validation | Co-executed after final edits |

### Verification Scope Notes
- **Simulated vs. Live Google Cloud Calls**: Automated unit tests (`projectSync.test.ts`, `googleDriveLifecycle.test.ts`) and Playwright E2E specs (`storage-location.spec.ts`) exercise `GoogleDriveProjectStorageAdapter`, `ProjectSyncManager`, `BroadcastChannel` sync, token expiry, `accessNotConfigured`, popup/conflict handling, and rapid local drawing via structured test adapters and browser harnesses (`__pxlbDriveAdapterOverride`, `__pxlbDriveAuthOverride`).
- **Requires Live Browser Verification**: Real interactive Google OAuth consent/popup flows, live GIS iframe silent reacquisition, and end-to-end Google Drive v3 API quota/network latency require manual verification against the deployed origin with authorized Firebase/Google Cloud Console OAuth credentials.
