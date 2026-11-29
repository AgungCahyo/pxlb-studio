# PXLB Studio — Agent Handoff Report

**Report Date:** 2026-11-29  
**Audit Scope:** Read-only repository verification prior to resuming feature implementation.  
**Rule Applied:** Documented claims are explicitly separated from independently verified facts observed in source code, configuration, and command runs.

---

## A. Previous Work

### Documented Claims
1. **Foundation (`M0`–`M2.0-R1`)**: Core packages `@pxlb/document` and `@pxlb/engine` implement the immutable `ProjectDocument`, `PixelBuffer` (with `Indexed8` and `RGBA8`), `WorkingPixelBuffer` region operations, `Indexed8 ↔ RGBA8` conversion, linked-cel copy-on-write unlinking, and boundary enforcement (`README.md`, `SYSTEM_ARCHITECTURE.md`, `M2_0_EDITOR.md`).
2. **Post-M2 Feature Expansion & Parity Sprint**: `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` lists **314** Pixquare-parity features, now reconciled to **275 `IMPLEMENTED`**, **4 `VERIFIED`**, **35 `PENDING`**, **0 `IN_PROGRESS`**, **0 `BLOCKED`**.
3. **`App.tsx` Modular Refactoring**: `docs/architecture/APP-TSX-REFACTORING-PLAN.md` proposed a 6-wave extraction of the 9,459-line `App.tsx` monolith into typed config, utils, state hooks, controllers, interaction hooks, and workspace components.
4. **Panel Interaction Bugfix**: `docs/bugfix/PANEL-INTERACTION-BUGFIX-REPORT.md` documents fixes for draggable panel close buttons, independent bottom-dock panel expansion, and expanded-panel pointer hit-testing (`FloatingPanels.tsx`, `ColorPickerModal.tsx`, `HandyJoystick.tsx`, `TimelinePanel.tsx`, `styles.css`, `e2e/panel-interactions.spec.ts`).

### Independently Verified Facts
- **Core Packages (`packages/document`, `packages/engine`)**: Verified intact and framework-free. `packages/document` contains immutable document operations, validation, palette, IDs, and linked-cel copy-on-write tests. `packages/engine` contains immutable/working buffers, `indexed8`, `rgba8`, region operations, and `Indexed8 ↔ RGBA8` conversion + benchmarks. Planned packages (`tools`, `input`, `history`, `formats`, `animation`, `storage`, `studio-ui`, `integrations`) were **not** created; that logic lives in `apps/studio-web/src/editor/`.
- **6-Wave Refactoring Completed**: Verified in `apps/studio-web/src/`. `App.tsx` is now **1,581 lines** and delegates to:
  - `editor/config/workspaceDefaults.ts`
  - `editor/state/` (`useEditorHistory.ts`, `useSyncedState.ts`, `useToolAndWorkspaceState.ts`)
  - `editor/controllers/` (`useExportImportController.ts`, `useLayerController.ts`, `usePaletteController.ts`, `useReferenceBoardController.ts`, `useSelectionClipboard.ts`, `useSymmetryController.ts`, `useTimelineController.ts`)
  - `editor/hooks/` (`useKeyboardShortcuts.ts`, `usePlaybackEngine.ts`, `useStorageAndFileSync.ts`, `useViewportZoomPan.ts`)
  - `editor/interaction/` (`useOverlaySessions.ts`, `usePointerAndGestureController.ts`, `useStrokeEngine.ts`)
  - `editor/components/workspace/` (`CanvasViewportOverlays.tsx`, `ContextActionRail.tsx`, `LeftSliderRail.tsx`, `SecondaryToolsModalStack.tsx`, `StatusBarAndPopovers.tsx`, `TopHudBar.tsx`, `WorkspaceModals.tsx`)
  - `wave1.test.ts`, `wave3.test.ts`, `wave4.test.ts`, `wave5.test.ts`, `wave6.test.ts` exist and pass.
- **Post-Audit Remediations Already Landed**: All major P0/Audit defects previously listed in `docs/audit/CRITICAL-GAPS.md` were patched in code after that audit was written:
  - Line tool interactive Bezier curve control points (`LineCurveSession`, `c1`/`c2` handles in `CanvasViewportOverlays.tsx`, `useOverlaySessions.ts`, `useStrokeEngine.ts`).
  - Color Picker `WHEEL` mode (`ColorPickerModal.tsx`: 360° conic Hue ring + inscribed SV square + `wheelPointToHueSv`).
  - `toggleLayerAlphaLock` base-layer guard (`useLayerController.ts`).
  - `LayerPropertiesModal` name draft sync on layer switch (`LayerDialogs.tsx`).
  - Tileset deduplication and empty-tile cleanup wiring (`SecondaryToolsModalStack.tsx` -> `dedupeTilesetInDocument`, `cleanEmptyTilesInDocument`).
  - Tilemap `syncMatchingTiles` propagation (`useStrokeEngine.ts` -> `syncMatchingTilemapCells`).
  - Guide & custom/isometric/perspective grid snapping (`snapPointToActiveGuides` in `model.ts`, `useStrokeEngine.ts`).
  - `PreviewWindow` `syncCenter` viewport reticle & independent pan (`FloatingPanels.tsx`, `App.tsx`).
  - IndexedDB local working storage (`storage.ts`: `pxlb-studio-db` with `projects`, `trash`, `recovery`, `meta` stores and `localStorage` migration).
  - `RGBA8` editing color mode option exposed in New Document, HUD, Settings, Color Picker alpha, and Stroke Engine.

---

## B. Verified Implementations

### 1. Four Formally `VERIFIED` Features (Confirmed End-to-End)
1. **`DRW-BRS-003` — Spray with Opacity Brush Mode**
   - **Code**: `apps/studio-web/src/editor/model.ts` (`spray-opacity` stamp mode), `useStrokeEngine.ts`, `LeftSliderRail.tsx` / context options.
   - **Verification**: Unit test in `apps/studio-web/src/editor/model.test.ts` (`DRW-BRS-003`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:898` (`DRW-BRS-003`) both passed; documentation exists at `docs/features/drawing/brush-engine/DRW-BRS-003-spray-with-opacity.md`.
2. **`DRW-SHP-003` — Polygon Corner Radius Rounding**
   - **Code**: `apps/studio-web/src/editor/model.ts` (`roundedRectPoints`, `regularPolygonPoints`), `ContextActionRail.tsx` (hidden on ellipse, active on rect/polygon).
   - **Verification**: Unit test in `apps/studio-web/src/editor/model.test.ts` (`DRW-SHP-003`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:952` (`DRW-SHP-003`) both passed; documentation exists at `docs/features/drawing/shapes/DRW-SHP-003-polygon-corner-radius.md`.
3. **`DRW-SHP-007` — Live Move & Rotate While Dragging Shapes**
   - **Code**: `useToolAndWorkspaceState.ts` (`shapeModifier`), `LeftSliderRail.tsx` (`shape-live-modifiers`, `shape-live-move`, `shape-live-rotate`), `useKeyboardShortcuts.ts` (`Space` move / `Alt` rotate), `useStrokeEngine.ts` (live translation, center-relative rotation, `shapeRotated`), `pixquareTools.ts` (`rotatedRectPoints`, `rotatedEllipsePoints`, `regularPolygonPoints`, `rasterizeShapePoints`).
   - **Verification**: Unit test in `apps/studio-web/src/editor/model.test.ts:1436` (`DRW-SHP-007`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:980` (`DRW-SHP-007`) both passed; documentation exists at `docs/features/drawing/shapes/DRW-SHP-007-live-move-and-rotate.md`.
4. **`LYR-MSK-003` — Cropping Mask**
   - **Code**: `packages/document/src/types.ts` (`croppingMask?: boolean`), `apps/studio-web/src/editor/model.ts` (compositor alpha-only clip), `useLayerController.ts`, `TimelinePanel.tsx` (`CROP` badge), `pxFormat.ts`.
   - **Verification**: Unit test in `apps/studio-web/src/editor/model.test.ts` (`LYR-MSK-003`, including `.px` roundtrip) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:855` (`LYR-MSK-003`) both passed; documentation exists at `docs/features/layers/masking/LYR-MSK-003-cropping-mask.md`.

### 2. Core Baseline Verified by Passing Unit + E2E Suites
- **Document & Engine Foundation**: `PixelBuffer` immutability, IDs, document validation, linked-cel copy-on-write, `Indexed8` / `RGBA8` semantics, region read/write/copy/clear/clipping, `Indexed8 ↔ RGBA8` conversion (`packages/document`, `packages/engine`).
- **Canvas Editing & Live Preview**: Brush, Eraser, Line, Shape (Rect/Ellipse/Polygon), Solid/Gradient Bucket Fill, Eyedropper, Move (with off-canvas pixel preservation), Touch/Mouse live stroke preview before release, Undo/Redo history (`editor.spec.ts` tests 1–23, 28).
- **Layers & Groups**: Visibility, add/delete/reorder, New Empty Group, Multi-select Group, Merge Group, Ungroup (`editor.spec.ts` tests 4, 29).
- **File Interchange Codecs (Unit Verified)**: Native `.px` (`pxFormat.ts`), Indexed PNG, GIF89a, `.pxbr`, `.pxpc`, `.aseprite`, `.psd`, sprite-sheet packing & metadata JSON (`export.test.ts`, `model.test.ts`).

---

## C. Partially Completed Work

Inspection of actual UI/controller code vs `FEATURE-IMPLEMENTATION-TRACKER.md` reveals several features marked either `PENDING` or `IMPLEMENTED` that are **partially implemented**:

1. **`TIL-TLS-003` — Multi-tile selection & Placement strategy (Marked `PENDING` in tracker)**
   - **Implemented in code**: `TilesetPanel.tsx:13-22,198-252`, `useToolAndWorkspaceState.ts:220-221`, `usePointerAndGestureController.ts:797-805,1317-1325`, `SecondaryToolsModalStack.tsx:943-961` (`selectedTileIds`, `tilePlacementMode` Random/Order).
   - **Missing / Unverified**: Dedicated unit/E2E verification and feature documentation.
2. **`TIL-ORG-002` — Tile Reorder (Marked `PENDING` in tracker)**
   - **Implemented in code**: Delta button reordering (`onReorderTile`) in `TilesetPanel.tsx:229-250` and `SecondaryToolsModalStack.tsx:963-979` via `reorderTileInTileset`.
   - **Missing**: Drag-and-drop tile reordering with explicit Move vs Swap modes, tests, and docs.
3. **`TIL-IMP-003` — Import Tileset (Marked `PENDING` in tracker)**
   - **Implemented in code**: PNG tilesheet import (`importTilesetFromRgba`) in `TilesetPanel.tsx:382-404` and `SecondaryToolsModalStack.tsx:1058-1075`.
   - **Missing**: `.pxts` binary tileset codec/import and multi-file individual PNG import.
4. **`CLR-ORG-002` — Palette 2D Grid / Anywhere Layout (Marked `PENDING` in tracker)**
   - **Implemented in code**: `grid2dMode`, `gridSlots`, `gridColumns`, `palette-2d-grid-toggle`, and `palette-add-gap` in `FloatingPanels.tsx:743-1025` + `persistence.ts:402-434` (`loadPaletteGridState` / `savePaletteGridState`).
   - **Missing / Partial**: `syncSlotsWithColors` has a branch stub (`firstEmpty >= 0 ... result.push(c)` instead of filling the empty gap), drag-placement into arbitrary sparse slots is incomplete, and no dedicated verification/docs exist.
5. **`INP-ACC-002` / `INP-ACC-003` — Handy Joystick (Marked `PENDING` in tracker)**
   - **Implemented in code**: Floating draggable radial/D-pad joystick component exists in `HandyJoystick.tsx` (148 lines) with 6 fixed quick actions + 4-way nudge.
   - **Missing**: User customization of the 6 quick-action slots (`INP-ACC-002`) and `'Reset after'` toggle (`INP-ACC-003`).
6. **`DEC-08` Cloud Sync / Storage Adapter Boundary (`GAL-STR-001` marked `PENDING`)**
   - **Implemented in code**: IndexedDB working storage (`storage.ts`) + browser local file sync (`handleSyncProjectFile` in `useStorageAndFileSync.ts`).
   - **Missing**: Google Drive OAuth/`ProjectStorageAdapter`, conflict-resolution UI (`keepLocal`/`useRemote`/`branch`), and standalone `packages/storage` / `packages/integrations`.

---

## D. Testing Status

All commands below were executed directly after Stabilization Phase fixes:

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | **PASS** | `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json` exited `0` cleanly. |
| **Boundary Guard** | `npm run guard:boundaries` | **PASS** | Scanned **2 core packages** (`document`, `engine`), **32 source files**, `0` violations. |
| **Unit Tests** | `npm test` (`vitest run`) | **PASS** | **30 test files, 233 tests passed** (note: 5 test files under `packages/engine/node_modules/@pxlb/document/src/` run twice via workspace symlink, leaving **25 distinct test files**). |
| **Combined Check** | `npm run check` | **PASS** | Passed typecheck + boundary guard + 30 Vitest test files (233 tests). |
| **Production Build** | `npm run build` | **PASS** | `vite build` succeeded cleanly in `532ms` (`dist/assets/index-BGCqixnq.js` `1,187.27 kB`, `index-z9O6GoII.css` `60.74 kB`). |
| **E2E (`npm run test:e2e`)** | `npm run test:e2e` | **36 PASS / 0 FAIL** | All **36** Playwright tests passed (`1.3m`) directly via the official `npm run test:e2e` command against `http://127.0.0.1:3000` using container headless Chromium, including `editor.spec.ts:702` (`2.2s`), `editor.spec.ts:980` (`2.5s`), and `panel-interactions.spec.ts:149` (`5.7s`). |

---

## E. Documentation Status

### Features With Complete Dedicated Feature Docs (`docs/features/...`)
**4 of 314** features now have feature docs matching the tracker's completion standard:
1. `docs/features/drawing/brush-engine/DRW-BRS-003-spray-with-opacity.md`
2. `docs/features/drawing/shapes/DRW-SHP-003-polygon-corner-radius.md`
3. `docs/features/drawing/shapes/DRW-SHP-007-live-move-and-rotate.md`
4. `docs/features/layers/masking/LYR-MSK-003-cropping-mask.md`

### Features Missing Individual Feature Docs
- **275 features marked `IMPLEMENTED`** in `FEATURE-IMPLEMENTATION-TRACKER.md` still show `Pending (docs/features/...)`.
- **35 remaining `PENDING` features** in the tracker (many genuinely unimplemented, plus partial `TIL-*`/`CLR-ORG-002` items) have no feature docs.

### Architectural / Audit Document Drift Warning
- **Stale Root & Audit Docs**: `M2_0_EDITOR.md`, `SYSTEM_ARCHITECTURE.md`, `IMPLEMENTATION_ROADMAP.md`, `docs/audit/CRITICAL-GAPS.md`, `docs/audit/FEATURE-PARITY-MATRIX.md`, `docs/audit/MASTER-AUDIT.md`, `docs/audit/RECOMMENDED-ROADMAP.md`, and `docs/architecture/APP-TSX-REFACTORING-PLAN.md` all lag behind the current codebase and still report issues/gaps that were later fixed or refactored.
- **Directory Naming Note**: Existing tracker lives in `/docs/implementation/` (singular), while this report was placed at `/docs/implementations/AGENT-HANDOFF-REPORT.md` (plural) as explicitly requested.
- **`README.md` Encoding**: `/README.md` failed `view_file` binary detection (reported as `text/plain` with non-ASCII/CR characters); readable via shell (`head`).

---

## F. Known Issues

### 1. Stabilization Phase Resolved Issues (Fixed & Verified `36/36`)
1. **Mobile `375×667` Layout Overlap (`editor.spec.ts:702`) — FIXED**: `@media (max-height: 740px)` in `apps/studio-web/src/styles.css` previously matched mobile `375×667` after `@media (max-width: 620px)`, inflating `.px-vslider` height and resetting `.slider-rail` `max-height` for a 1-row dock instead of the 2-row mobile dock. Scoped the short-height media query to `@media (max-height: 740px) and (min-width: 621px)` and updated `@media (max-width: 620px)` rail bounds (`top: 96px`, `max-height: calc(100% - 388px)`, `.px-vslider { margin: 0 }`).
2. **`panel-interactions.spec.ts:149` Timeout — FIXED**: Auto-save (`saveProjectToStudioStorage` at `900ms`) in `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts` did not call `clearRecoverySnapshot()` after writing cleanly to IndexedDB, causing the dirty snapshot from the `350ms` recovery timer to trigger a false **Crash Recovery** modal (`data-testid="recovery-modal"`) on reload at line 203, intercepting `dock-height-handle`. Auto-save now clears the recovery snapshot on `res.writeResult.ok`.
3. **`apps/studio-web/playwright.config.ts` Environment Mismatch — FIXED**: Updated `baseURL` to `process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000'` (matching `vite.config.ts` strict port `3000`) and added `resolveBrowserLaunchConfig()` to use `PLAYWRIGHT_EXECUTABLE_PATH` or the container's `/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell` when present, falling back to `channel: 'chrome'`.

### 2. Genuinely Unimplemented `PENDING` Features (Confirmed Absent in Code)
- **Workspace UI**: `UIW-LAY-009` (dock Left/Right), `UIW-LAY-010` (Layer-only mode), `UIW-LAY-011` (Expanded width timeline), `UIW-THM-003..007` (custom/community themes & fonts), `UIW-LOC-001/002` (language switcher, user guide).
- **Input & Drawing**: `INP-QAK-013/014` (customizable shortcuts UI + cheat sheet), `INP-ACC-002/003` (Handy Joystick slot config & Reset-after), `DRW-LIN-003` (poly-line chaining via Hold Quick Shape).
- **Animation / Tilesets**: `ANI-FRM-008` (0-based vs 1-based index toggle), `TIL-ORG-001` (Tileset naming/layout/tiles-per-row), `TIL-IMP-001` (Merge tilesets), `TIL-IMP-002` (`.pxts`/tilesheet/individual PNG export).
- **Gallery, Telemetry & Formats**: `GAL-FIL-003` (folders), `GAL-STR-001` (Drive/iCloud sync), `GAL-STR-003` (versioned auto-backup/restore), `GAL-TLM-002/003` (artwork stats & `.pxtl` timelapse recording), `FIO-FMT-003..005` (RAM-tier limits, `.pxtl` format), `FIO-EXP-008/009` (timelapse video, APNG/MOV), `FIO-ECO-001/002`.

### 3. Technical Debt & Build Warnings
- **Large Monolithic Editor Files Remaining**: `apps/studio-web/src/editor/model.ts` (6,603 lines), `pixquareTools.ts` (2,488 lines), `TimelinePanel.tsx` (2,076 lines), `LayerDialogs.tsx` (1,889 lines), `pxFormat.ts` (1,973 lines), `formats.ts` (1,863 lines), and `usePointerAndGestureController.ts` (1,804 lines).
- **Validation Performance (`packages/document/src/validation.ts`)**: Document validation still re-scans every `indexed8` buffer byte on mutation (as noted in `DOCUMENTATION-GAPS.md`), creating O(pixels) overhead per edit on large canvases/frame counts.
- **Duplicate Vitest Discovery**: `packages/engine/node_modules/@pxlb/document` symlink causes Vitest to execute `@pxlb/document` test files twice (`30` reported files vs `25` unique files).
- **Production Bundle Size**: Single Vite chunk is ~1,187 kB without code-splitting.

---

## G. Current Repository State

- **Version Control (`.git`)**: **Not a Git repository.** `.git` does not exist in `/app/applet` (`git status` / `git branch` / `git log` exit with code `128`: `fatal: not a git repository`). No commit history, branch metadata, or diff against prior commits exists in this snapshot.
- **Running Processes**: Background Vite dev server (`vite --host 0.0.0.0 --port 3000`, PID `131`) is live and serving `http://127.0.0.1:3000`.
- **Workspace Packages & Dependencies**:
  - Root `@pxlb/studio-next` (`package.json`): `workspaces: ["packages/*", "apps/*"]`; `devDependencies`: `@playwright/test ^1.65.1`, `@types/node ^26.6.11`, `typescript ^7.0.2`, `vitest ^5.1.2`.
  - `@pxlb/document` (`packages/document/package.json`): zero external dependencies.
  - `@pxlb/engine` (`packages/engine/package.json`): depends only on `@pxlb/document`.
  - `@pxlb/studio-web` (`apps/studio-web/package.json`): `react ^19.3.1`, `react-dom ^19.3.1`, `@pxlb/document`, `@pxlb/engine`; devDeps `@vitejs/plugin-react ^6.3.0`, `vite ^8.4.0`.
- **Latest Test Artifact**: `apps/studio-web/test-results/.last-run.json` (`passed` after `npm run test:e2e` `36/36`).
- **Stabilization Phase Files Modified / Added**:
  - `apps/studio-web/src/styles.css`
  - `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`
  - `apps/studio-web/playwright.config.ts`
  - `docs/features/drawing/shapes/DRW-SHP-007-live-move-and-rotate.md`
  - `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`
  - `docs/bugfix/PANEL-INTERACTION-BUGFIX-REPORT.md`
  - `docs/implementations/AGENT-HANDOFF-REPORT.md`

---

## H. Recommended Next Task

### Stabilization Complete
- `DRW-SHP-007` reconciliation, mobile `375×667` layout fix, `panel-interactions.spec.ts:149` recovery cleanup fix, and `playwright.config.ts` environment reconciliation are complete with `npm run check`, `npm run build`, and `npm run test:e2e` (`36/36`) all passing.

### Next Logical Feature Implementation Task
**`UIW-LAY-009` — Layer Panel Dock Position Selection (`P1`, depends only on `UIW-LAY-002`, currently `PENDING`)**
- **Why next**:
  1. It is a **clean, genuinely unimplemented `P1` feature** with zero blocked dependencies (`UIW-LAY-002` is already implemented).
  2. It directly unblocks two downstream features in the tracker: **`UIW-LAY-010` (Layer-only panel mode, `P1`)** and **`UIW-LAY-011` (Expanded width timeline mode, `P2`)**.
  3. The mobile/tablet dock geometry and `36/36` Playwright suite are now green, providing a reliable regression baseline.
- **Alternative P1 Feature (if engine-focused rather than workspace-focused)**: **`DRW-LIN-003` — Poly-line chaining via Hold Quick Shape** (`P1`, depends on `DRW-LIN-001` and `INP-QAK-011`, both already implemented).
