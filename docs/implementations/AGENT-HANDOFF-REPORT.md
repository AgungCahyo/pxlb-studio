# PXLB Studio — Agent Handoff Report

**Report Date:** 2026-11-29  
**Audit Scope:** Read-only repository verification prior to resuming feature implementation.  
**Rule Applied:** Documented claims are explicitly separated from independently verified facts observed in source code, configuration, and command runs.

---

## A. Previous Work

### Documented Claims
1. **Foundation (`M0`–`M2.0-R1`)**: Core packages `@pxlb/document` and `@pxlb/engine` implement the immutable `ProjectDocument`, `PixelBuffer` (with `Indexed8` and `RGBA8`), `WorkingPixelBuffer` region operations, `Indexed8 ↔ RGBA8` conversion, linked-cel copy-on-write unlinking, and boundary enforcement (`README.md`, `SYSTEM_ARCHITECTURE.md`, `M2_0_EDITOR.md`).
2. **Post-M2 Feature Expansion & Parity Sprint**: `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` lists **314** Pixquare-parity features, currently reconciled to **275 `IMPLEMENTED`**, **11 `VERIFIED`**, **28 `PENDING`**, **0 `IN_PROGRESS`**, **0 `BLOCKED`**.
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

### 1. Eleven Formally `VERIFIED` Features (Confirmed End-to-End)
1. **`ANI-FRM-008` — 0-based vs 1-based Frame & Tile Indices Toggle**
   - **Code**: `apps/studio-web/src/editor/config/workspaceDefaults.ts` (`normalizeIndicesStartAtZero`, `formatDisplayIndex`, `DEFAULT_PREFS.indicesStartAtZero`), `SettingsModal.tsx` (`indicesStartAtZero`, `settings-indices-start-at-zero`), `TimelinePanel.tsx` (`timeline-frame-counter`, frame tabs, tag pill tooltips), `LayerDialogs.tsx` (`FrameContextMenuPopover`, `FrameTagPopover` From/To offset conversion), `TilesetPanel.tsx` (`#0/#1` badges & tooltips), `SecondaryToolsModalStack.tsx` (`computeActiveTilesetTiles` fallback config), `model.ts` (`addLayerAboveActive` default `8×8` `tilemapConfig`), `App.tsx`.
   - **Verification**: Unit tests in `apps/studio-web/src/editor/wave1.test.ts:331` (`ANI-FRM-008`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1763` (`ANI-FRM-008`) both passed; documentation exists at `docs/features/animation/frames/ANI-FRM-008-zero-based-frame-and-tile-indices.md`.
2. **`DRW-BRS-003` — Spray with Opacity Brush Mode**
   - **Code**: `apps/studio-web/src/editor/model.ts` (`spray-opacity` stamp mode), `useStrokeEngine.ts`, `LeftSliderRail.tsx` / context options.
   - **Verification**: Unit test in `apps/studio-web/src/editor/model.test.ts` (`DRW-BRS-003`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:898` (`DRW-BRS-003`) both passed; documentation exists at `docs/features/drawing/brush-engine/DRW-BRS-003-spray-with-opacity.md`.
3. **`DRW-LIN-003` — Poly-line Chaining via Hold Quick Shape**
   - **Code**: `model.ts` (`polylinePoints`), `SettingsModal.tsx` (`quickShapeHoldLine`, `settings-quick-shape-line`), `workspaceDefaults.ts` (`LinePolylineSession`, `normalizeQuickShapeHoldLine`), `useToolAndWorkspaceState.ts`, `useOverlaySessions.ts` (`redrawLinePolylineSession`, `appendLinePolylineVertex`, `undoLinePolylineVertex`, `commitLinePolylineSession`, `cancelLinePolylineSession`), `useStrokeEngine.ts` (`promoteLineStrokeToPolyline`), `usePointerAndGestureController.ts` (`450ms` stationary hold promotion, hover preview, drag-adjust, same-coord/double-tap commit), `useKeyboardShortcuts.ts`, `useStorageAndFileSync.ts`, `CanvasViewportOverlays.tsx`, `styles.css`, `App.tsx`.
   - **Verification**: Unit tests in `apps/studio-web/src/editor/wave1.test.ts:238` and `apps/studio-web/src/editor/model.test.ts:1654` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1353` (`DRW-LIN-003`) all passed; documentation exists at `docs/features/drawing/line-curve/DRW-LIN-003-polyline-hold-quick-shape.md`.
4. **`DRW-SHP-003` — Polygon Corner Radius Rounding**
   - **Code**: `apps/studio-web/src/editor/model.ts` (`roundedRectPoints`, `regularPolygonPoints`), `ContextActionRail.tsx` (hidden on ellipse, active on rect/polygon).
   - **Verification**: Unit test in `apps/studio-web/src/editor/model.test.ts` (`DRW-SHP-003`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1013` (`DRW-SHP-003`) both passed; documentation exists at `docs/features/drawing/shapes/DRW-SHP-003-polygon-corner-radius.md`.
5. **`DRW-SHP-007` — Live Move & Rotate While Dragging Shapes**
   - **Code**: `useToolAndWorkspaceState.ts` (`shapeModifier`), `LeftSliderRail.tsx` (`shape-live-modifiers`, `shape-live-move`, `shape-live-rotate`), `useKeyboardShortcuts.ts` (`Space` move / `Alt` rotate), `useStrokeEngine.ts` (live translation, center-relative rotation, `shapeRotated`), `pixquareTools.ts` (`rotatedRectPoints`, `rotatedEllipsePoints`, `regularPolygonPoints`, `rasterizeShapePoints`).
   - **Verification**: Unit test in `apps/studio-web/src/editor/model.test.ts:1580` (`DRW-SHP-007`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1041` (`DRW-SHP-007`) both passed; documentation exists at `docs/features/drawing/shapes/DRW-SHP-007-live-move-and-rotate.md`.
6. **`INP-QAK-013` — Customizable Hardware Keyboard Shortcuts**
   - **Code**: `keyboardShortcuts.ts` (`SHORTCUT_DESCRIPTORS`, `DEFAULT_KEYBOARD_SHORTCUTS`, `normalizeShortcutBinding`, `shortcutFromKeyboardEvent`, `formatShortcutForDisplay`, `resolveKeyboardShortcuts`, `extractShortcutOverrides`, `normalizeKeyboardShortcutsPref`, `assignShortcutBinding`), `SettingsModal.tsx` (`Keyboard` tab `settings-tab-keyboard`, search, capture-phase key listener, conflict clearing, clear/reset controls), `workspaceDefaults.ts` (`normalizeWorkspacePrefs` integration), `useKeyboardShortcuts.ts` (`matchCustomShortcutAction`, `shortcutCaptureActive`, `onTogglePlayback`, legacy `V`/`Mod+Shift+Z` fallback guard), `App.tsx`, `styles.css`.
   - **Verification**: Unit tests in `apps/studio-web/src/editor/wave4.test.ts:109` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1441` (`INP-QAK-013`) passed; documentation exists at `docs/features/input/quick-actions/INP-QAK-013-custom-keyboard-shortcuts.md`.
7. **`INP-QAK-014` — Default Keyboard Shortcut Key-Binding List**
   - **Code**: `keyboardShortcuts.ts` (`layers` category & 6 out-of-the-box layer shortcuts `Shift+N`/`Shift+D`/`Shift+M`/`Shift+V`/`Alt+↑`/`Alt+↓`, `SHORTCUT_CATEGORY_ORDER`, `STRUCTURAL_SHORTCUTS`, arrow display formatting), `KeyboardShortcutsModal.tsx` (`?` reference overlay comparing active vs factory-default bindings + structural keys), `SettingsModal.tsx` (`Defaults (?)` trigger, per-row `Default:` hint & 1-click `↺` restore, `requestedTab`), `TopHudBar.tsx` (dynamic shortcut tooltips), `useKeyboardShortcuts.ts`, `App.tsx` (`stepEditorLayer`), `styles.css`.
   - **Verification**: Unit tests in `apps/studio-web/src/editor/wave4.test.ts:210` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1679` (`INP-QAK-014`) passed; documentation exists at `docs/features/input/quick-actions/INP-QAK-014-default-keyboard-shortcut-list.md`.
8. **`LYR-MSK-003` — Cropping Mask**
   - **Code**: `packages/document/src/types.ts` (`croppingMask?: boolean`), `apps/studio-web/src/editor/model.ts` (compositor alpha-only clip), `useLayerController.ts`, `TimelinePanel.tsx` (`CROP` badge), `pxFormat.ts`.
   - **Verification**: Unit test in `apps/studio-web/src/editor/model.test.ts` (`LYR-MSK-003`, including `.px` roundtrip) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:855` (`LYR-MSK-003`) both passed; documentation exists at `docs/features/layers/masking/LYR-MSK-003-cropping-mask.md`.
9. **`UIW-LAY-009` — Layer Panel Dock Position Selection**
   - **Code**: `SettingsModal.tsx` (`LayerPanelDockPosition`, `settings-layer-panel-position`), `workspaceDefaults.ts` (`normalizeLayerPanelPosition`, `normalizeWorkspacePrefs`), `useToolAndWorkspaceState.ts` (`sideDockWidth`), `TimelinePanel.tsx` (`dock-width-handle`), `App.tsx`, `styles.css` (`--layers-left-offset`, `--layers-right-offset`, responsive tablet/mobile/left-handed rules).
   - **Verification**: Unit test in `apps/studio-web/src/editor/wave1.test.ts:159` (`UIW-LAY-009`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1093` (`UIW-LAY-009`) both passed; documentation exists at `docs/features/ui/layout/UIW-LAY-009-layer-panel-dock-position.md`.
10. **`UIW-LAY-010` — Layer-Only Panel Mode**
    - **Code**: `model.ts` (`renderLayerThumbnailRgba`), `SettingsModal.tsx` (`layerOnlyPanel`, `settings-layer-only-panel`), `workspaceDefaults.ts` (`normalizeLayerOnlyPanel`, `resolveEffectiveLayerDockPosition`), `TimelinePanel.tsx` (`LayerThumbnail`, `layerOnly` frame/cel chrome suppression & blend/opacity/α/FX metadata), `App.tsx`, `styles.css`.
    - **Verification**: Unit tests in `apps/studio-web/src/editor/wave1.test.ts:180` and `apps/studio-web/src/editor/model.test.ts:1618` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1227` (`UIW-LAY-010`) all passed; documentation exists at `docs/features/ui/layout/UIW-LAY-010-layer-only-panel-mode.md`.
11. **`UIW-LAY-011` — Expanded Width Timeline Mode**
    - **Code**: `SettingsModal.tsx` (`expandedWidthTimeline`, `settings-expanded-width-timeline` gated on Bottom dock), `workspaceDefaults.ts` (`normalizeExpandedWidthTimeline`, `resolveExpandedWidthTimeline`, `normalizeWorkspacePrefs`), `TimelinePanel.tsx` (`expandedWidth` / `data-expanded-width`), `App.tsx` (`.timeline-expanded-width` & layout reset), `styles.css` (full-width `.bottom-dock`, stacked compact row 1 for Gesture/Palette, frame-prioritized `.timeline-matrix`, dynamic `--dock-effective-height`, responsive `<= 1080px`/`<= 820px`/`<= 620px`/`max-height` rules).
    - **Verification**: Unit tests in `apps/studio-web/src/editor/wave1.test.ts:258` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1531` (`UIW-LAY-011`) both passed; documentation exists at `docs/features/ui/layout/UIW-LAY-011-expanded-width-timeline-mode.md`.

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

All commands below were executed directly after completing `ANI-FRM-008`:

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck / Lint** | `npm run typecheck` (`lint_applet`) | **PASS** | `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json` exited `0` cleanly. |
| **Boundary Guard** | `npm run guard:boundaries` | **PASS** | Scanned **2 core packages** (`document`, `engine`), **32 source files**, `0` violations. |
| **Unit Tests** | `npm test` (`vitest run`) | **PASS** | **30 test files, 247 tests passed** (note: 5 test files under `packages/engine/node_modules/@pxlb/document/src/` run twice via workspace symlink, leaving **25 distinct test files**). |
| **Combined Check** | `npm run check` | **PASS** | Passed typecheck + boundary guard + 30 Vitest test files (247 tests). |
| **Production Build** | `npm run build` (`compile_applet`) | **PASS** | `vite build` succeeded cleanly in `617ms` (`dist/assets/index-7c-s7HYf.js` `1,227.99 kB`, `index-bsm0Nds4.css` `77.64 kB`). |
| **E2E (`npm run test:e2e`)** | `npm run test:e2e` | **44 PASS / 0 FAIL** | All **44** Playwright tests passed (`2.2m`) against `http://127.0.0.1:3000` using container headless Chromium, including `ANI-FRM-008` (`editor.spec.ts:1763`, `5.6s`), `INP-QAK-014` (`editor.spec.ts:1679`, `3.6s`), `UIW-LAY-011` (`editor.spec.ts:1531`, `6.8s`), `INP-QAK-013` (`editor.spec.ts:1441`, `5.3s`), and `DRW-LIN-003` (`editor.spec.ts:1353`, `6.1s`). |

---

## E. Documentation Status

### Features With Complete Dedicated Feature Docs (`docs/features/...`)
**11 of 314** features now have feature docs matching the tracker's completion standard:
1. `docs/features/animation/frames/ANI-FRM-008-zero-based-frame-and-tile-indices.md`
2. `docs/features/drawing/brush-engine/DRW-BRS-003-spray-with-opacity.md`
3. `docs/features/drawing/line-curve/DRW-LIN-003-polyline-hold-quick-shape.md`
4. `docs/features/drawing/shapes/DRW-SHP-003-polygon-corner-radius.md`
5. `docs/features/drawing/shapes/DRW-SHP-007-live-move-and-rotate.md`
6. `docs/features/input/quick-actions/INP-QAK-013-custom-keyboard-shortcuts.md`
7. `docs/features/input/quick-actions/INP-QAK-014-default-keyboard-shortcut-list.md`
8. `docs/features/layers/masking/LYR-MSK-003-cropping-mask.md`
9. `docs/features/ui/layout/UIW-LAY-009-layer-panel-dock-position.md`
10. `docs/features/ui/layout/UIW-LAY-010-layer-only-panel-mode.md`
11. `docs/features/ui/layout/UIW-LAY-011-expanded-width-timeline-mode.md`

### Features Missing Individual Feature Docs
- **275 features marked `IMPLEMENTED`** in `FEATURE-IMPLEMENTATION-TRACKER.md` still show `Pending (docs/features/...)`.
- **28 remaining `PENDING` features** in the tracker (many genuinely unimplemented, plus partial `TIL-*`/`CLR-ORG-002`/`INP-ACC-002..003` items) have no feature docs.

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
- **Workspace UI**: `UIW-THM-003..007` (custom/community themes & fonts), `UIW-LOC-001/002` (language switcher, user guide).
- **Input & Accessibility**: `INP-ACC-002/003` (Handy Joystick slot config & Reset-after).
- **Animation / Tilesets**: `TIL-ORG-001` (Tileset naming/layout/tiles-per-row), `TIL-IMP-001` (Merge tilesets), `TIL-IMP-002` (`.pxts`/tilesheet/individual PNG export).
- **Gallery, Telemetry & Formats**: `GAL-FIL-003` (folders), `GAL-STR-001` (Drive/iCloud sync), `GAL-STR-003` (versioned auto-backup/restore), `GAL-TLM-002/003` (artwork stats & `.pxtl` timelapse recording), `FIO-FMT-003..005` (RAM-tier limits, `.pxtl` format), `FIO-EXP-008/009` (timelapse video, APNG/MOV), `FIO-ECO-001/002`.

### 3. Technical Debt & Build Warnings
- **Large Monolithic Editor Files Remaining**: `apps/studio-web/src/editor/model.ts` (6,603 lines), `pixquareTools.ts` (2,488 lines), `TimelinePanel.tsx` (2,076 lines), `LayerDialogs.tsx` (1,889 lines), `pxFormat.ts` (1,973 lines), `formats.ts` (1,863 lines), and `usePointerAndGestureController.ts` (1,804 lines).
- **Validation Performance (`packages/document/src/validation.ts`)**: Document validation still re-scans every `indexed8` buffer byte on mutation (as noted in `DOCUMENTATION-GAPS.md`), creating O(pixels) overhead per edit on large canvases/frame counts.
- **Duplicate Vitest Discovery**: `packages/engine/node_modules/@pxlb/document` symlink causes Vitest to execute `@pxlb/document` test files twice (`30` reported files vs `25` unique files).
- **Production Bundle Size**: Single Vite chunk is ~1,227 kB without code-splitting.

---

## G. Current Repository State

- **Version Control (`.git`)**: **Not a Git repository.** `.git` does not exist in `/app/applet` (`git status` / `git branch` / `git log` exit with code `128`: `fatal: not a git repository`). No commit history, branch metadata, or diff against prior commits exists in this snapshot.
- **Running Processes**: Background Vite dev server (`vite --host 0.0.0.0 --port 3000`) is live and serving `http://127.0.0.1:3000`.
- **Workspace Packages & Dependencies**:
  - Root `@pxlb/studio-next` (`package.json`): `workspaces: ["packages/*", "apps/*"]`; `devDependencies`: `@playwright/test ^1.65.1`, `@types/node ^26.6.11`, `typescript ^7.0.2`, `vitest ^5.1.2`.
  - `@pxlb/document` (`packages/document/package.json`): zero external dependencies.
  - `@pxlb/engine` (`packages/engine/package.json`): depends only on `@pxlb/document`.
  - `@pxlb/studio-web` (`apps/studio-web/package.json`): `react ^19.3.1`, `react-dom ^19.3.1`, `@pxlb/document`, `@pxlb/engine`; devDeps `@vitejs/plugin-react ^6.3.0`, `vite ^8.4.0`.
- **Latest Test Artifact**: `apps/studio-web/test-results/.last-run.json` (`passed` after `npm run test:e2e` `44/44`).
- **Recent Feature Files Modified / Added (`UIW-LAY-009`, `UIW-LAY-010`, `DRW-LIN-003`, `INP-QAK-013`, `UIW-LAY-011`, `INP-QAK-014`, `ANI-FRM-008`)**:
  - `apps/studio-web/src/editor/config/keyboardShortcuts.ts` (`SHORTCUT_DESCRIPTORS` expanded to 30 with `layers` category, `SHORTCUT_CATEGORY_ORDER`, `STRUCTURAL_SHORTCUTS`, arrow key display formatting, parser/conflict resolution)
  - `apps/studio-web/src/editor/components/KeyboardShortcutsModal.tsx` (`?` Default Keyboard Shortcuts reference overlay with search, Active vs Default dual keycaps, structural canvas keys section, Customize & Reset controls)
  - `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx` (dynamic active shortcut tool tooltips)
  - `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx` (`indicesStartAtZero` prop for `TilesetPanel`, fallback `tilemapConfig` in `computeActiveTilesetTiles`)
  - `apps/studio-web/src/editor/model.ts` (`renderLayerThumbnailRgba`, `polylinePoints`, `addLayerAboveActive` default `8×8` `tilemapConfig` for `'tilemap'` layers)
  - `apps/studio-web/src/editor/components/SettingsModal.tsx` (`layerPanelPosition`, `layerOnlyPanel`, `expandedWidthTimeline`, `quickShapeHoldLine`, `indicesStartAtZero` / `settings-indices-start-at-zero`, `keyboard` tab with `Defaults (?)`, per-row `Default:` hint & `↺` restore, `requestedTab`)
  - `apps/studio-web/src/editor/config/workspaceDefaults.ts` (`LinePolylineSession`, `normalizeLayerPanelPosition`, `normalizeLayerOnlyPanel`, `normalizeExpandedWidthTimeline`, `normalizeQuickShapeHoldLine`, `normalizeIndicesStartAtZero`, `formatDisplayIndex`, `resolveEffectiveLayerDockPosition`, `resolveExpandedWidthTimeline`, `normalizeKeyboardShortcutsPref`, `normalizeWorkspacePrefs`)
  - `apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts` (`sideDockWidth`, `linePolylineSession`)
  - `apps/studio-web/src/editor/interaction/useOverlaySessions.ts` (`redrawLinePolylineSession`, `appendLinePolylineVertex`, `undoLinePolylineVertex`, `commitLinePolylineSession`, `cancelLinePolylineSession`)
  - `apps/studio-web/src/editor/interaction/useStrokeEngine.ts` (`promoteLineStrokeToPolyline`)
  - `apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts` (`QUICK_SHAPE_HOLD_MS`, polyline vertex chaining/hover/drag/commit)
  - `apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts` (`Enter` / `Escape` polyline handling, `matchCustomShortcutAction`, `shortcutCaptureActive`, `onTogglePlayback`, `layer-*` shortcuts, `?` shortcuts reference toggle)
  - `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts` (session reset on open/new)
  - `apps/studio-web/src/editor/components/TimelinePanel.tsx` (`dock-width-handle`, `LayerThumbnail`, `layerOnly` panel mode, `expandedWidth`, `indicesStartAtZero` / `timeline-frame-counter` / frame tabs / tag tooltips)
  - `apps/studio-web/src/editor/components/LayerDialogs.tsx` (`FrameContextMenuPopover` & `FrameTagPopover` `indicesStartAtZero` From/To offset conversion)
  - `apps/studio-web/src/editor/components/TilesetPanel.tsx` (`indicesStartAtZero` tile badge `#0/#1` & tooltip formatting)
  - `apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx` (`polyline-overlay`, `polyline-toolbar`)
  - `apps/studio-web/src/App.tsx` (layout dock, `timelineExpandedWidth`, `indicesStartAtZero` wiring, `linePolylineSession` auto-commit, `shortcutCaptureActive`, `shortcutsReferenceOpen`, `stepEditorLayer`, `<KeyboardShortcutsModal>`, `keyboardShortcuts` & `onTogglePlayback` wiring)
  - `apps/studio-web/src/styles.css` (`.layers-panel.layer-only`, `.workspace.timeline-expanded-width`, `.polyline-overlay-svg`, `.polyline-toolbar`, `.shortcuts-toolbar`/`.shortcut-keycap`/`.shortcuts-ref-*` + responsive overrides)
  - `apps/studio-web/src/editor/wave1.test.ts`
  - `apps/studio-web/src/editor/wave4.test.ts`
  - `apps/studio-web/src/editor/model.test.ts`
  - `apps/studio-web/e2e/editor.spec.ts`
  - `docs/features/animation/frames/ANI-FRM-008-zero-based-frame-and-tile-indices.md`
  - `docs/features/ui/layout/UIW-LAY-009-layer-panel-dock-position.md`
  - `docs/features/ui/layout/UIW-LAY-010-layer-only-panel-mode.md`
  - `docs/features/ui/layout/UIW-LAY-011-expanded-width-timeline-mode.md`
  - `docs/features/drawing/line-curve/DRW-LIN-003-polyline-hold-quick-shape.md`
  - `docs/features/input/quick-actions/INP-QAK-013-custom-keyboard-shortcuts.md`
  - `docs/features/input/quick-actions/INP-QAK-014-default-keyboard-shortcut-list.md`
  - `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`
  - `docs/implementations/AGENT-HANDOFF-REPORT.md`

---

## H. Recommended Next Task

### Latest Verified Milestone
- `ANI-FRM-008` (0-based vs 1-based Frame & Tile indices toggle), `INP-QAK-014` (Default keyboard shortcut key-binding list), `UIW-LAY-011` (Expanded width timeline mode), `INP-QAK-013` (Customizable hardware keyboard shortcuts), `DRW-LIN-003` (Poly-line chaining via Hold Quick Shape), `UIW-LAY-010` (Layer-only panel mode), and `UIW-LAY-009` (Layer panel dock position selection) are all `VERIFIED`, with `npm run check` (`30/30` files, `247/247` tests), `npm run build`, and `npm run test:e2e` (`44/44`) passing cleanly.

### Next Logical Feature Implementation Tasks
1. **`INP-ACC-002` / `INP-ACC-003` — Handy Joystick customizable 6 quick-action slots & 'Reset after' (`P2`, `PENDING`)**: Completes user slot selection (`INP-ACC-002`) and auto-collapse `'Reset after'` + persistent repositioning (`INP-ACC-003`) in `HandyJoystick.tsx`.
2. **`TIL-TLS-003` — Multi-tile selection & Placement strategy (`P2`, `PENDING`)** or **`TIL-ORG-001` — Tileset naming, layout & tiles-per-row (`P2`, `PENDING`)**: Completes verification/docs for partial multi-tile selection/placement or adds tileset layout organization controls in `TilesetPanel.tsx`.
