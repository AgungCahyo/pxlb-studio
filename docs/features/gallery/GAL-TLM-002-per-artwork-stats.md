# GAL-TLM-002 — Per-Artwork Stats Tracker (Time spent, Strokes, Undos, Redos)

## A. Overview
- **Feature ID**: `GAL-TLM-002`
- **Feature Name**: Per-artwork Stats tracker (Time spent, Strokes, Undos, Redos)
- **System / Subsystem**: `Gallery & Project Storage` / `History, Stats & Telemetry` (`GAL-TLM`)
- **Purpose**: Automatically records active time spent, drawing/fill stroke count, undo operations, and redo operations per artwork, displaying live tabular counters in **Settings -> General -> Stats** and persisting them inside Gallery snapshots, JSON backups, and the native `.px` binary `Stats` block.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/settings/general.md` (*12. Stats*)
  - `pixquare-reference/pixquare-knowledge-base/documentation/pixquare-file/binary-specs.md` (*Stats* section)

## B. Functionality
- **Document Domain Model & Validation (`packages/document/src/{types.ts,document.ts,validation.ts}`)**:
  - Added `ArtworkStats` (`timeSpentSeconds`, `strokeCount`, `undoCount`, `redoCount`) and optional `readonly stats?: ArtworkStats` on `ProjectDocument`.
  - Added `DEFAULT_ARTWORK_STATS` and `normalizeArtworkStats()` with uint32 clamping, wired into `createDocument()` and `cloneShell()`.
  - Added `STATS_VALUE` validation in `validateDocument()` ensuring each field is a finite integer in `0..0xffffffff`.
- **Stats Helpers & Native Persistence (`apps/studio-web/src/editor/{stats.ts,pxFormat.ts,persistence.ts}`)**:
  - Created `stats.ts` with pure helpers `artworkStatsEqual`, `incrementStrokeStats`, `incrementUndoStats`, `incrementRedoStats`, `addElapsedStatsSeconds`, `withDocumentStats` (reference-preserving when stats already match), and `formatTimeSpent` (`Xs`, `Xm XXs`, `Xh XXm XXs`).
  - Updated `encodePxBinary` and `decodePxBinary` in `pxFormat.ts` to serialize/deserialize the 4 little-endian `UInt32` counters in the 16-byte binary `Stats` block.
  - Updated `SavedProjectEntry`, `deserializeDocument()`, and `buildSavedProjectEntry()` in `persistence.ts` to normalize and store `stats` alongside `documentJson`.
- **Live History-Isolated Tracking (`useEditorHistory.ts`, stroke call sites, `useStorageAndFileSync.ts`, `useExportImportController.ts`)**:
  - Tracked active artwork `artworkStats` + `artworkStatsRef` in `useEditorHistory.ts`, synced automatically when opening/creating/importing a document.
  - Added a 1-second active interval (`trackTimeActive: !galleryOpen && !newDocumentOpen`, skipped when `document.hidden`) that increments `timeSpentSeconds` without polluting the undo stack or forcing canvas recomposition on every tick.
  - Marked genuine stroke commits (`countAsStroke: true`) across `useStrokeEngine.ts`, `useOverlaySessions.ts`, and `usePointerAndGestureController.ts`.
  - Preserved cumulative `artworkStats` onto `present.document` across `commitDocument`, `handleUndo`, and `handleRedo` so undoing a stroke never rolls back `strokeCount` or `undoCount`/`redoCount`.
  - Attached live `artworkStatsRef` snapshots (`withDocumentStats`) across auto-save, recovery snapshots, manual Gallery save, `.px` export, synced file saves, `.pxlb.json` export, and Gallery exit auto-save flush (`flushAutoSaveProject`).
- **Settings UI (`SettingsModal.tsx`, `styles.css`, `App.tsx`)**:
  - Added **Artwork Stats** summary row (`formatTimeSpent` + stroke count hint) and **Stats** sub-panel trigger (`data-testid="settings-open-stats"`) inside **Settings -> General**.
  - Added **Artwork Stats** view (`data-testid="artwork-stats-panel"`) with `← General` navigation (`stats-back-btn`), artwork title, and flat `tabular-nums` counters for **Time spent** (`stats-time-spent`), **Stroke count** (`stats-stroke-count`), **Undos** (`stats-undo-count`), and **Redos** (`stats-redo-count`).

## C. User Workflow
1. Paint strokes, perform undos/redos, and work on an artwork in the studio canvas; counters and elapsed active time update automatically per artwork.
2. Open **Settings** (`⚙️`) -> **General** and click **Stats** (`settings-open-stats`) to inspect live **Time spent**, **Stroke count**, **Undos**, and **Redos** for the open artwork.
3. Click **← General** (`stats-back-btn`) to return to General settings.
4. Save to Gallery or export to `.px` / `.pxlb.json`; reopening the project from Gallery or importing the `.px` file restores the recorded artwork stats.

## D. Technical Implementation
- **Document Package**: `packages/document/src/types.ts`, `packages/document/src/document.ts`, `packages/document/src/validation.ts`
- **Stats & Serialization**: `apps/studio-web/src/editor/stats.ts`, `apps/studio-web/src/editor/pxFormat.ts`, `apps/studio-web/src/editor/persistence.ts`
- **State, Input & Storage Wiring**: `apps/studio-web/src/editor/state/useEditorHistory.ts`, `apps/studio-web/src/editor/interaction/useStrokeEngine.ts`, `apps/studio-web/src/editor/interaction/useOverlaySessions.ts`, `apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts`, `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`, `apps/studio-web/src/editor/controllers/useExportImportController.ts`
- **UI & Styling**: `apps/studio-web/src/editor/components/SettingsModal.tsx`, `apps/studio-web/src/App.tsx`, `apps/studio-web/src/styles.css`

## E. Testing
- **Document Validation Unit Test (`packages/document/src/validation.test.ts`)**:
  - `'validates per-artwork stats counters'` verifies negative/non-integer/out-of-range `stats` rejection and valid `ArtworkStats` acceptance.
- **Editor & Interchange Unit Tests (`apps/studio-web/src/editor/stats.test.ts`)**:
  - Tests `normalizeArtworkStats`, `incrementStrokeStats`, `incrementUndoStats`, `incrementRedoStats`, `addElapsedStatsSeconds`, `withDocumentStats` reference preservation, `formatTimeSpent`, native `.px` binary `encodePxBinary` + `decodePxBinary` roundtrip, and `serializeDocument`/`deserializeDocument`/`buildSavedProjectEntry` persistence.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:2546`)**:
  - `'GAL-TLM-002: tracks time spent, strokes, undos, redos in Settings -> General -> Stats and persists in Gallery and .px export'`: paints 2 strokes, opens Settings -> General -> Stats to confirm `Stroke count = 2`, live elapsed time increment (`>= 1s`), Undo + Redo (`Undos = 1`, `Redos = 1`, `Stroke count` still `2`), exports `.px`, saves to Gallery -> reloads -> reopens from Gallery to confirm persisted stats, resets to a fresh canvas, imports the `.px` binary, and confirms restored pixels + stats.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` clean, `guard:boundaries` clean across 2 core packages / 32 source files, Vitest **32 test files / 270 tests passed**).
  - `npm run test:e2e`: **PASSED** (`53 passed / 0 failed`).
  - `npm run build` (`compile_applet`) & `lint_applet`: **PASSED**.

## F. Completion
- **Status**: `VERIFIED`
