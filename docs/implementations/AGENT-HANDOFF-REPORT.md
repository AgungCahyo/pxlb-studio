# PXLB Studio — Agent Handoff Report

**Report Date:** 2026-11-30  
**Latest verified feature:** `FIO-FMT-005`  
**Latest session:** Unified color picker (no feature ID; `FIO-EXP-009` was not started)  
**Audit Scope:** Read-only repository verification prior to resuming feature implementation.  
**Rule Applied:** Documented claims are explicitly separated from independently verified facts observed in source code, configuration, and command runs.

---

## A. Previous Work

### Documented Claims
1. **Foundation (`M0`–`M2.0-R1`)**: Core packages `@pxlb/document` and `@pxlb/engine` implement the immutable `ProjectDocument`, `PixelBuffer` (with `Indexed8` and `RGBA8`), `WorkingPixelBuffer` region operations, `Indexed8 ↔ RGBA8` conversion, linked-cel copy-on-write unlinking, and boundary enforcement (`README.md`, `SYSTEM_ARCHITECTURE.md`, `M2_0_EDITOR.md`).
2. **Post-M2 Feature Expansion & Parity Sprint**: `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` lists **314** Pixquare-parity features, currently reconciled to **275 `IMPLEMENTED`**, **26 `VERIFIED`**, **13 `PENDING`**, **0 `IN_PROGRESS`**, **0 `BLOCKED`**. Latest verified feature is `FIO-FMT-005`.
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

### 1. Twenty Formally `VERIFIED` Features (Confirmed End-to-End)
1. **`GAL-TLM-002` — Per-Artwork Stats Tracker (`Time spent`, `Strokes`, `Undos`, `Redos`)**
   - **Code**: `packages/document/src/{types.ts,document.ts,validation.ts}` (`ArtworkStats`, `DEFAULT_ARTWORK_STATS`, `normalizeArtworkStats`, `STATS_VALUE` validation), `apps/studio-web/src/editor/stats.ts` (`incrementStrokeStats`, `incrementUndoStats`, `incrementRedoStats`, `addElapsedStatsSeconds`, `withDocumentStats`, `formatTimeSpent`), `pxFormat.ts` (16-byte binary `Stats` block roundtrip), `persistence.ts` (`SavedProjectEntry.stats`), `useEditorHistory.ts` (1s active timer isolated from undo history + cumulative undo/redo stat preservation), `useStrokeEngine.ts`/`useOverlaySessions.ts`/`usePointerAndGestureController.ts` (`countAsStroke`), `useStorageAndFileSync.ts`/`useExportImportController.ts` (`artworkStatsRef` snapshot attachment & `flushAutoSaveProject`), `SettingsModal.tsx` (`Settings -> General -> Stats`), `App.tsx`, `styles.css`.
   - **Verification**: Unit tests in `packages/document/src/validation.test.ts` and `apps/studio-web/src/editor/stats.test.ts` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:2546` (`GAL-TLM-002`) all passed; documentation exists at `docs/features/gallery/GAL-TLM-002-per-artwork-stats.md`.
2. **`GAL-FIL-003` — Gallery Folder Creation & Drag-and-Drop Move to Folder**
   - **Code**: `apps/studio-web/src/editor/persistence.ts` (`GalleryFolder`, `folderId` on `SavedProjectEntry`, pure folder CRUD, cycle-safe `moveGalleryFolderInList`, `moveProjectToFolderInList`, safe `deleteGalleryFolderInList`, `resolveGalleryBreadcrumbs`, `localStorage` persistence), `storage.ts` (IndexedDB `STORE_META` `'gallery-folders'` persistence/migration, `createGalleryFolderStorage`, `renameGalleryFolderStorage`, `deleteGalleryFolderStorage`, `moveProjectToFolderStorage`, `moveGalleryFolderStorage`, `folderId` preservation across save/duplicate/rename/restore), `useStorageAndFileSync.ts`, `GalleryOverlay.tsx` (`+ Folder` creation form, breadcrumb/up navigation, `.gallery-folder-card` tiles, window-tracked pointer drag-and-drop + drag badge + drop highlights), `SecondaryToolsModalStack.tsx`, `App.tsx`, `styles.css`.
   - **Verification**: Unit tests in `apps/studio-web/src/editor/galleryFolders.test.ts:51` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:2430` (`GAL-FIL-003`) all passed; documentation exists at `docs/features/gallery/GAL-FIL-003-gallery-folders.md`.
2. **`CLR-ORG-002` — Palette Color Placement: Packed vs Anywhere Custom Board**
   - **Code**: `packages/document/src/{types.ts,palette.ts,validation.ts}` (`PaletteArrangement`, `columns`, `layoutSlots`, `addPaletteColor`/`setPaletteColor` slot sync, `PALETTE_ARRANGEMENT`/`PALETTE_COLUMNS`/`PALETTE_LAYOUT_SLOT` validation), `apps/studio-web/src/editor/palettePlacement.ts` (`syncPaletteLayoutSlots`, `togglePalettePlacementBox`, `movePalettePlacementSlot`, `buildAnywhereBoardCells`), `model.ts` (`applyPalettePlacementToDocument`, `remapDocumentIndexedCelsForPaletteOrder`), `pxFormat.ts` (`PaletteOrganization` + `PXPL` extension roundtrip), `usePaletteController.ts` (`handleApplyPalettePlacement`), `FloatingPanels.tsx` (`Color Placement` modal, static column stepper, `Reorder`/`Swap` drag-and-drop, `"×"` gaps, `2D Grid`), `App.tsx`, `styles.css`.
   - **Verification**: Unit tests in `packages/document/src/validation.test.ts:141` and `apps/studio-web/src/editor/pixquareTools.test.ts:1139` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:2337` (`CLR-ORG-002`) all passed; documentation exists at `docs/features/palette/CLR-ORG-002-palette-color-placement.md`.
2. **`ANI-FRM-008` — 0-based vs 1-based Frame & Tile Indices Toggle**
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
12. **`TIL-TLS-003` — Multi-tile Selection & Placement Strategy (Random vs In-order)**
    - **Code**: `tileset.ts` (`resolveSelectedTilesForPlacement`, `selectTileForPlacement`, `floodFillTileGridWithPlacement` with `placedCells`, `stepTileGridCells`, `applyTilemapCellAssignments`), `TilesetPanel.tsx` (`Multi (N)` selection toggle, `Shift`/`Ctrl`/`Meta`-click multi-pick, sequence badges `1, 2, ...`, auto `'single' → 'order'` promotion), `SecondaryToolsModalStack.tsx` (`onSelectTiles` `'pixel' → 'tile-brush'` sync, `selectedTileIds` sync on add/duplicate/clean/dedupe), `usePointerAndGestureController.ts` (`syncPlacementStepCounter`, `resolveLayerTilesForPlacement` closed-panel fallback, Bresenham drag stepping, `cel.tilemapContent` sync), `useToolAndWorkspaceState.ts`.
    - **Verification**: Unit test in `apps/studio-web/src/editor/pixquareTools.test.ts:445` (`TIL-TLS-003`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1832` (`TIL-TLS-003`) both passed; documentation exists at `docs/features/tileset/TIL-TLS-003-multi-tile-selection-and-placement.md`.
13. **`TIL-ORG-001` — Tileset Naming, Packed vs Anywhere Layout & Tiles per Row**
   - **Code**: `packages/document/src/{types.ts,document.ts,validation.ts}` (`TilesetArrangement`, `layoutSlots`, `TILESET_NAME`/`TILESET_COLUMNS`/`TILESET_ARRANGEMENT`/`TILESET_LAYOUT_SLOT` validation), `apps/studio-web/src/editor/tileset.ts` (`buildTilesetGridCells`, `resolveTilesetOrganization`, `updateTilesetOrganizationInDocument`, `insertTilesetGapInDocument`, `removeTilesetGapInDocument`, `syncTilesetLayoutSlots`, gap-aware `exportTilesetPngBlob`), `pxFormat.ts` (`.px` binary encode/decode for `arrangement` & `layoutSlots`), `TilesetPanel.tsx` (inline rename, `Packed`/`Anywhere`, `+ Gap`, removable gap slots, `Cols 1..16`), `SecondaryToolsModalStack.tsx`, `styles.css`.
   - **Verification**: Unit tests in `packages/document/src/validation.test.ts:102` and `apps/studio-web/src/editor/pixquareTools.test.ts:577` + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1911` (`TIL-ORG-001`) all passed; documentation exists at `docs/features/tileset/TIL-ORG-001-tileset-naming-layout-and-columns.md`.
14. **`TIL-ORG-002` — Drag-and-drop Tile Reorder (Move vs Swap modes)**
   - **Code**: `apps/studio-web/src/editor/tileset.ts` (`TileReorderMode`, `reorderTilesBySlotsInDocument` supporting single & multi-pick Move, Swap across `Packed` & `Anywhere` gap slots, and `TilemapContent.tileIndices` remapping), `TilesetPanel.tsx` (Reorder `Move`/`Swap` toggles, window-tracked pointer drag-and-drop with 6px threshold, native image drag suppression, Move/Swap drop indicators), `SecondaryToolsModalStack.tsx` (materialization + multi-pick canonical ID sync + undo history), `styles.css`.
   - **Verification**: Unit test in `apps/studio-web/src/editor/pixquareTools.test.ts:649` (`TIL-ORG-002`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:1996` (`TIL-ORG-002`) both passed; documentation exists at `docs/features/tileset/TIL-ORG-002-drag-and-drop-tile-reorder.md`.
15. **`TIL-IMP-002` — Export Tileset (`.pxts` native, PNG tilesheet, or Individual PNGs)**
   - **Code**: `apps/studio-web/src/editor/formats.ts` (`encodeRgbaPngBytes`, Store-mode `encodeZipArchive`/`decodeZipArchive`, exported `crc32`/`encodeTaggedJsonBytes`/`decodeTaggedJsonBytes`), `apps/studio-web/src/editor/tileset.ts` (`TilesetExportOptions`, `encodeTilesetPxtsBytes`, `decodeTilesetPxtsBytes`, `exportTilesetPxtsBlob`, `computeTilesetSheetDimensions`, `composeTilesetSheetRgba`, `exportTilesetPngBlob`, `buildIndividualTilePngEntries`, `exportTilesetIndividualPngsZipBlob`), `TilesetPanel.tsx` (portal Export modal with File type `.pxts`/`.png`, Individual PNGs toggle, Size multiplier `1..16`, Border/Inner padding `0..64`, live preview summary), `SecondaryToolsModalStack.tsx`, `styles.css`.
   - **Verification**: Unit test in `apps/studio-web/src/editor/pixquareTools.test.ts:710` (`TIL-IMP-002`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:2091` (`TIL-IMP-002`) both passed; documentation exists at `docs/features/tileset/TIL-IMP-002-export-tileset.md`.
16. **`TIL-IMP-003` — Import Tileset (`.pxts`, PNG tilesheet, or Individual PNGs)**
    - **Code**: `apps/studio-web/src/editor/formats.ts` (`decodePngRgbaBytes` pure-TS 8-bit non-interlaced PNG Color Types `0/2/3/4/6`), `apps/studio-web/src/editor/tileset.ts` (`TilesetSheetSliceOptions`, `SlicedTilesetCell`, `sliceTilesetRgbaGrid`, `importTilesetFromRgba` with offset/padding/dedupe/replace/size-adoption, `IndividualTileImageInput`, `importIndividualTileRgbasToDocument`, `importTilesetFromZipBytes`, `importTilesetFromPxtsBytes` preserving metadata & `Anywhere` gaps), `TilesetPanel.tsx` (`TilesetImportRequest`, direct `.pxts` import + conflict prompt, portal `tileset-import-modal` PNG sheet slicer with live grid preview & steppers, `.zip`/multi-PNG batch thumbnail preview), `SecondaryToolsModalStack.tsx`, `styles.css`.
    - **Verification**: Unit test in `apps/studio-web/src/editor/pixquareTools.test.ts:821` (`TIL-IMP-003`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:2160` (`TIL-IMP-003`) both passed; documentation exists at `docs/features/tileset/TIL-IMP-003-import-tileset.md`.
17. **`TIL-IMP-001` — Merge Compatible Tilesets (same tile size)**
    - **Code**: `apps/studio-web/src/editor/tileset.ts` (`TilesetMergeCandidate`, `MergeTilesetsOptions`, `listMergeableTilesetCandidates`, `mergeTilesetsInDocument`, `mergeTilesetFromPxtsBytes`, `decodePxtsTilesToCandidates`, and `updateTilemapGridDimensions` unmaterialized auto-detect fix), `TilesetPanel.tsx` (`TilesetMergeRequest`, `tileset-merge-btn`, portal `tileset-merge-modal` with strict size compatibility enforcement & `.pxts` merge), `SecondaryToolsModalStack.tsx`, `styles.css`.
    - **Verification**: Unit test in `apps/studio-web/src/editor/pixquareTools.test.ts:990` (`TIL-IMP-001`) + Playwright E2E test in `apps/studio-web/e2e/editor.spec.ts:2269` (`TIL-IMP-001`) both passed; documentation exists at `docs/features/tileset/TIL-IMP-001-merge-compatible-tilesets.md`.

### 2. Core Baseline Verified by Passing Unit + E2E Suites
- **Document & Engine Foundation**: `PixelBuffer` immutability, IDs, document validation, linked-cel copy-on-write, `Indexed8` / `RGBA8` semantics, region read/write/copy/clear/clipping, `Indexed8 ↔ RGBA8` conversion (`packages/document`, `packages/engine`).
- **Canvas Editing & Live Preview**: Brush, Eraser, Line, Shape (Rect/Ellipse/Polygon), Solid/Gradient Bucket Fill, Eyedropper, Move (with off-canvas pixel preservation), Touch/Mouse live stroke preview before release, Undo/Redo history (`editor.spec.ts` tests 1–23, 28).
- **Layers & Groups**: Visibility, add/delete/reorder, New Empty Group, Multi-select Group, Merge Group, Ungroup (`editor.spec.ts` tests 4, 29).
- **File Interchange Codecs (Unit Verified)**: Native `.px` (`pxFormat.ts`), Indexed PNG, GIF89a, `.pxbr`, `.pxpc`, `.aseprite`, `.psd`, sprite-sheet packing & metadata JSON (`export.test.ts`, `model.test.ts`).

---

## C. Partially Completed Work

Inspection of actual UI/controller code vs `FEATURE-IMPLEMENTATION-TRACKER.md` shows one remaining feature marked `PENDING` that is **partially implemented**:

1. **`DEC-08` Cloud Sync / Storage Adapter Boundary (`GAL-STR-001` marked `PENDING`)**
   - **Implemented in code**: IndexedDB working storage (`storage.ts`) + browser local file sync (`handleSyncProjectFile` in `useStorageAndFileSync.ts`).
   - **Missing**: Google Drive OAuth/`ProjectStorageAdapter`, conflict-resolution UI (`keepLocal`/`useRemote`/`branch`), and standalone `packages/storage` / `packages/integrations`.

---

## D. Testing Status

All commands below were executed directly after completing `GAL-TLM-002`:

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck / Lint** | `npm run typecheck` (`lint_applet`) | **PASS** | `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json` exited `0` cleanly. |
| **Boundary Guard** | `npm run guard:boundaries` | **PASS** | Scanned **2 core packages** (`document`, `engine`), **32 source files**, `0` violations. |
| **Unit Tests** | `npm test` (`vitest run`) | **PASS** | **32 test files, 270 tests passed** (note: 6 test files under `@pxlb/document/src/` or symlinked `packages/engine/node_modules/@pxlb/document/src/`). |
| **Combined Check** | `npm run check` | **PASS** | Passed typecheck + boundary guard + 32 Vitest test files (270 tests). |
| **Production Build** | `npm run build` (`compile_applet`) | **PASS** | `vite build` succeeded cleanly. |
| **E2E (`npm run test:e2e`)** | `npm run test:e2e` | **53 PASS / 0 FAIL** | Historical result from the `GAL-TLM-002` session (53 tests). |

### Latest verification (`INP-ACC-002`, 2026-11-30)

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | **PASS** | `tsc` exited 0. |
| **Boundary Guard** | `npm run guard:boundaries` | **PASS** | 2 core packages, 32 source files, 0 violations. |
| **Unit Tests** | `npm test` | **PASS** | 27 files, 233 tests passed. This environment does not double-count the `@pxlb/document` symlink the way the earlier 32-file / 270-test run did. |
| **Feature E2E** | Playwright `-g INP-ACC-002` | **PASS** | 1 passed. |
| **Panel regression** | `e2e/panel-interactions.spec.ts` | **PASS** | 3 passed. |
| **Full E2E** | `npm run test:e2e` | **53 PASS / 1 FAIL, then isolated retry PASS** | First full run: 53 passed, `GAL-FIL-003` timed out because `recovery-modal` intercepted `back` after reload. Isolated rerun of `GAL-FIL-003` passed in 7.1s. `INP-ACC-002` passed inside the full run. |

### Latest verification (`INP-ACC-003`, 2026-11-30)

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | **PASS** | `tsc` exited 0. |
| **Unit Tests** | `npm test` | **PASS** | 27 files, 234 tests passed. |
| **Feature E2E** | Playwright `-g INP-ACC-00` | **PASS** | `INP-ACC-002` and `INP-ACC-003` passed. |
| **Panel regression** | `e2e/panel-interactions.spec.ts` | **PASS** | 3 passed. |

### Latest verification (`GAL-STR-003`, 2026-11-30)

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | **PASS** | `tsc` exited 0. |
| **Unit Tests** | `npm test` | **PASS** | 28 files, 235 tests passed. |
| **Feature E2E** | Playwright `-g GAL-STR-003` | **PASS** | 1 passed. |

### Latest verification (`FIO-FMT-003`, 2026-11-30)

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | **PASS** | `tsc` exited 0 on the final canvas-limit change. |
| **Unit Tests** | `npm test` | **PASS** | 29 files, 236 tests passed. |
| **Feature E2E** | Playwright `-g FIO-FMT-003` | **PASS** | 1 passed in 2.8s. |

### Latest verification (`FIO-FMT-004`, 2026-11-30)

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | **PASS** | `tsc` exited 0. |
| **Unit Tests** | `npm test` | **PASS** | 29 files, 237 tests passed. |
| **Feature E2E** | Playwright `-g FIO-FMT-004` | **PASS** | 1 passed. |

### Latest verification (`FIO-FMT-005`, 2026-11-30)

| Check | Command | Outcome | Observed Result |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | **PASS** | `tsc` exited 0. |
| **Unit Tests** | `npm test` | **PASS** | 30 files, 238 tests passed. |
| **Feature E2E** | Playwright `-g FIO-FMT-005` | **PASS** | 1 passed in 4.9s. |

---

## E. Documentation Status

### Features With Complete Dedicated Feature Docs (`docs/features/...`)
**26 of 314** features now have feature docs matching the tracker's completion standard:
1. `docs/features/animation/frames/ANI-FRM-008-zero-based-frame-and-tile-indices.md`
2. `docs/features/drawing/brush-engine/DRW-BRS-003-spray-with-opacity.md`
3. `docs/features/drawing/line-curve/DRW-LIN-003-polyline-hold-quick-shape.md`
4. `docs/features/drawing/shapes/DRW-SHP-003-polygon-corner-radius.md`
5. `docs/features/drawing/shapes/DRW-SHP-007-live-move-and-rotate.md`
6. `docs/features/gallery/GAL-FIL-003-gallery-folders.md`
7. `docs/features/gallery/GAL-TLM-002-per-artwork-stats.md`
8. `docs/features/input/quick-actions/INP-QAK-013-custom-keyboard-shortcuts.md`
9. `docs/features/input/quick-actions/INP-QAK-014-default-keyboard-shortcut-list.md`
10. `docs/features/layers/masking/LYR-MSK-003-cropping-mask.md`
11. `docs/features/palette/CLR-ORG-002-palette-color-placement.md`
12. `docs/features/tileset/TIL-IMP-001-merge-compatible-tilesets.md`
13. `docs/features/tileset/TIL-IMP-002-export-tileset.md`
14. `docs/features/tileset/TIL-IMP-003-import-tileset.md`
15. `docs/features/tileset/TIL-ORG-001-tileset-naming-layout-and-columns.md`
16. `docs/features/tileset/TIL-ORG-002-drag-and-drop-tile-reorder.md`
17. `docs/features/tileset/TIL-TLS-003-multi-tile-selection-and-placement.md`
18. `docs/features/ui/layout/UIW-LAY-009-layer-panel-dock-position.md`
19. `docs/features/ui/layout/UIW-LAY-010-layer-only-panel-mode.md`
20. `docs/features/ui/layout/UIW-LAY-011-expanded-width-timeline-mode.md`
21. `docs/features/input/accessibility/INP-ACC-002-handy-joystick-slots.md`
22. `docs/features/input/accessibility/INP-ACC-003-handy-joystick-reset-after.md`
23. `docs/features/gallery/GAL-STR-003-auto-backup.md`
24. `docs/features/file-format/FIO-FMT-003-max-canvas-dimension.md`
25. `docs/features/file-format/FIO-FMT-004-cel-memory-guard.md`
26. `docs/features/file-format/FIO-FMT-005-pxtl-timelapse.md`

### Features Missing Individual Feature Docs
- **275 features marked `IMPLEMENTED`** in `FEATURE-IMPLEMENTATION-TRACKER.md` still show `Pending (docs/features/...)`.
- **13 remaining `PENDING` features** in the tracker have no feature docs.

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
- **Gallery, Telemetry & Formats**: `GAL-STR-001` (Drive/iCloud sync), `GAL-TLM-003` (`.pxtl` recording), `FIO-EXP-008/009` (timelapse video, APNG/MOV), `FIO-ECO-001/002`. `FIO-FMT-005` can read and write a `.pxtl` stream, including a one-frame snapshot. Automatic recording and video export are still separate. `FIO-FMT-003` and `FIO-FMT-004` are verified. Chromium often caps `navigator.deviceMemory` at 8, so both limits follow that reported value. `GAL-STR-003` auto-backup is verified; its iCloud destination still stores versions on device because the browser has no iCloud Drive.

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
- **Latest Test Artifact**: `apps/studio-web/test-results/.last-run.json` (`passed` after `npm run test:e2e` `53/53`).
- **Recent Feature Files Modified / Added (`GAL-TLM-002`, `GAL-FIL-003`, `CLR-ORG-002`, `TIL-IMP-001`, `TIL-IMP-003`, `TIL-IMP-002`, `TIL-ORG-002`, `TIL-ORG-001`, `TIL-TLS-003`, `ANI-FRM-008`, `INP-QAK-014`, `UIW-LAY-011`, `INP-QAK-013`, `DRW-LIN-003`, `UIW-LAY-010`, `UIW-LAY-009`)**:
  - `packages/document/src/{types.ts,document.ts,validation.ts,validation.test.ts}` (`ArtworkStats`, `DEFAULT_ARTWORK_STATS`, `normalizeArtworkStats`, `STATS_VALUE` validation)
  - `apps/studio-web/src/editor/{stats.ts,stats.test.ts,pxFormat.ts,persistence.ts}` (`incrementStrokeStats`/`incrementUndoStats`/`incrementRedoStats`/`addElapsedStatsSeconds`/`withDocumentStats`/`formatTimeSpent`, `.px` binary `Stats` block roundtrip, `SavedProjectEntry.stats`)
  - `apps/studio-web/src/editor/state/useEditorHistory.ts`, `apps/studio-web/src/editor/interaction/{useStrokeEngine.ts,useOverlaySessions.ts,usePointerAndGestureController.ts}`, `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`, `apps/studio-web/src/editor/controllers/useExportImportController.ts`, `apps/studio-web/src/editor/components/SettingsModal.tsx`, `apps/studio-web/src/App.tsx`, `apps/studio-web/src/styles.css`, `apps/studio-web/e2e/editor.spec.ts`, `docs/features/gallery/GAL-TLM-002-per-artwork-stats.md` (`GAL-TLM-002` Per-artwork Stats tracker)
  - `apps/studio-web/src/editor/persistence.ts`, `apps/studio-web/src/editor/storage.ts`, `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`, `apps/studio-web/src/editor/components/GalleryOverlay.tsx`, `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx`, `apps/studio-web/src/App.tsx`, `apps/studio-web/src/styles.css`, `apps/studio-web/src/editor/galleryFolders.test.ts`, `docs/features/gallery/GAL-FIL-003-gallery-folders.md` (`GAL-FIL-003` Gallery folders & drag-to-folder persistence and UI)
  - `packages/document/src/{types.ts,palette.ts,validation.ts,validation.test.ts}` (`PaletteArrangement`, `columns`, `layoutSlots`, `addPaletteColor`/`setPaletteColor` slot sync, validation)
  - `apps/studio-web/src/editor/palettePlacement.ts` (`syncPaletteLayoutSlots`, `togglePalettePlacementBox`, `movePalettePlacementSlot`, `buildAnywhereBoardCells`, `resolvePaletteArrangement`)
  - `apps/studio-web/src/editor/model.ts` (`applyPalettePlacementToDocument`, `remapDocumentIndexedCelsForPaletteOrder`, `replaceDocumentPalette`/`reorderPaletteWithRemap` layout preservation)
  - `apps/studio-web/src/editor/controllers/usePaletteController.ts`, `apps/studio-web/src/App.tsx`, `apps/studio-web/src/editor/components/FloatingPanels.tsx`, `apps/studio-web/src/styles.css` (`handleApplyPalettePlacement`, `Color Placement` modal, static columns, `"×"` gaps, `Reorder`/`Swap` drag-and-drop)
  - `apps/studio-web/src/editor/formats.ts` (`decodePngRgbaBytes`, `encodeRgbaPngBytes`, Store-mode `encodeZipArchive`/`decodeZipArchive`, exported `crc32`/`encodeTaggedJsonBytes`/`decodeTaggedJsonBytes`)
  - `apps/studio-web/src/editor/tileset.ts` (`TilesetMergeCandidate`, `MergeTilesetsOptions`, `listMergeableTilesetCandidates`, `mergeTilesetsInDocument`, `mergeTilesetFromPxtsBytes`, `updateTilemapGridDimensions` unmaterialized auto-detect fix, `TilesetSheetSliceOptions`, `SlicedTilesetCell`, `sliceTilesetRgbaGrid`, `importTilesetFromRgba`, `IndividualTileImageInput`, `importIndividualTileRgbasToDocument`, `importTilesetFromZipBytes`, `importTilesetFromPxtsBytes`, `TilesetExportOptions`, `encodeTilesetPxtsBytes`, `decodeTilesetPxtsBytes`, `exportTilesetPxtsBlob`, `computeTilesetSheetDimensions`, `composeTilesetSheetRgba`, `exportTilesetPngBlob`, `buildIndividualTilePngEntries`, `exportTilesetIndividualPngsZipBlob`, `reorderTilesBySlotsInDocument`, `buildTilesetGridCells`, `resolveTilesetOrganization`, `updateTilesetOrganizationInDocument`, `insertTilesetGapInDocument`, `removeTilesetGapInDocument`, `syncTilesetLayoutSlots`)
  - `packages/document/src/{types.ts,document.ts,validation.ts,validation.test.ts}` (`TilesetArrangement`, `layoutSlots`, validation rules)
  - `apps/studio-web/src/editor/pxFormat.ts` (`.px` binary roundtrip for `PaletteOrganization`/`PXPL` & tileset `arrangement`/`layoutSlots`)
  - `apps/studio-web/src/editor/components/TilesetPanel.tsx` (`TIL-IMP-001` Merge tilesets button & modal UI, `TIL-IMP-003` Import Tileset `.pxts`/sheet slicer/ZIP/multi-PNG modal UI, `TIL-IMP-002` Export Tileset modal UI, `TIL-ORG-002` Move/Swap drag-and-drop reorder UI & window pointer tracking, `TIL-ORG-001` rename/Cols/`Packed`/`Anywhere`/`+ Gap`, `TIL-TLS-003` multi-select)
  - `apps/studio-web/src/editor/components/workspace/SecondaryToolsModalStack.tsx` & `apps/studio-web/src/styles.css`
  - `apps/studio-web/src/editor/pixquareTools.test.ts` (`CLR-ORG-002`, `TIL-IMP-001`, `TIL-IMP-003`, `TIL-IMP-002`, `TIL-ORG-002`, `TIL-ORG-001`, `TIL-TLS-003` unit tests)
  - `apps/studio-web/e2e/editor.spec.ts` (`GAL-TLM-002`, `GAL-FIL-003`, `CLR-ORG-002`, `TIL-IMP-001`, `TIL-IMP-003`, `TIL-IMP-002`, `TIL-ORG-002`, `TIL-ORG-001`, `TIL-TLS-003` E2E tests)
  - `docs/features/palette/CLR-ORG-002-palette-color-placement.md`
  - `docs/features/tileset/TIL-IMP-001-merge-compatible-tilesets.md`
  - `docs/features/tileset/TIL-IMP-003-import-tileset.md`
  - `docs/features/tileset/TIL-IMP-002-export-tileset.md`
  - `docs/features/tileset/TIL-ORG-002-drag-and-drop-tile-reorder.md`
  - `docs/features/tileset/TIL-ORG-001-tileset-naming-layout-and-columns.md`
  - `docs/features/tileset/TIL-TLS-003-multi-tile-selection-and-placement.md`
  - `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`
  - `docs/implementations/AGENT-HANDOFF-REPORT.md`

---

## H. Recommended Next Task

### Latest Verified Milestone
- `FIO-FMT-005` (`.pxtl` timelapse stream) is `VERIFIED`. This session: `npm run typecheck` pass, `npm test` **30 files / 238 tests** pass, Playwright `FIO-FMT-005` pass. Full `npm run test:e2e` was not re-run.

### Next Logical Feature Implementation Tasks
1. **Compact workspace (this session, done):** Phone and tablet chrome was reduced before `FIO-EXP-009`. See section I and `docs/implementations/COMPACT-WORKSPACE.md`.
2. **`FIO-EXP-009` — Animated container export (`P1`, `PENDING`)**: Dependencies `FIO-EXP-001` and `ANI-TAG-001` are implemented. GIF, APNG, and MOV export is the next pending export feature with resolved dependencies. `GAL-TLM-003` still waits on `FIO-EXP-008`, and those two depend on each other.
3. **`FIO-ECO-001` — URL deep link for a new file (`P1`, `PENDING`)**: Dependencies `FIO-IMP-001` and `CLR-IMP-001` are implemented.

---

## I. Compact & Responsive Workspace (2026-11-30)

This session did not implement `FIO-EXP-009`. The feature tracker was not changed because this optimization has no tracker ID.

### Problems identified in the existing CSS

- At `max-width: 820px`, `.top-hud` wrapped the toolbox onto a second row (`height: auto`, `order: 2`), so the tool strip sat above the canvas.
- At `max-width: 620px`, gesture, palette, and timeline stayed open and stacked. The dock was lifted `46px` for corner toggles, while `.viewport` padding-bottom was a fixed `156px`. The stacked dock (`max-height: min(46vh, 280px)` plus that lift) was taller than the reserved padding, so the dock competed with the canvas.
- Phone rail `max-height: calc(100% - 388px)` assumed that tall dock even when the panels were shorter.
- `@media (max-height: 540px)` also matched narrow landscape phones and raised `--dock-base-height` back to `118px`. It is now limited to `min-width: 621px`, matching the earlier `740px` fix.
- Preview starts open in `useToolAndWorkspaceState` and floats over the canvas. On a fresh load at `max-width: 620px` it now starts closed. Resizing a wide window down does not auto-close it. At `<=620px` the preview window is capped at `112px` / `28vh`.

### Changes

- `apps/studio-web/src/styles.css`: single-row scrolling HUD at `<=820px`; phone dock heights use `clamp` and `--dock-effective-height` for canvas padding and rails; corner toggles sit in the `40px` status row at `<=620px`; settings, new-document, more-tools, and the color picker are `position: fixed` inside the viewport; landscape phones (`<=700×420`) place gesture, palette, and timeline on one dock row.
- `apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts`: preview starts closed when the first viewport is `max-width: 620px`.
- `apps/studio-web/e2e/compact-workspace.spec.ts`: geometry across the requested viewports, plus paint, tool, layer, frame, palette, settings, color picker, and preview checks at `390×844`.
- Desktop rules above `820px` were left in place. `1280×720` still uses the existing short-height dock.

### Viewports measured

Playwright (`channel: chrome`, headless) loaded the editor and read bounding boxes. Overflow was `0` at every size. The canvas center hit `editor-canvas`. Canvas bottom stayed above the dock (`gap` is dock top minus canvas bottom).

| Viewport | Canvas | Dock height | HUD height | Gap above dock |
|---|---|---|---|---|
| 320×568 | 192×192 | 220 | 40 | 33 |
| 568×320 | 112×112 | 108 | 36 | 6 |
| 375×667 | 256×256 | 225 | 40 | 48 |
| 667×375 | 160×160 | 108 | 36 | 18 |
| 390×844 | 272×272 | 244 | 40 | 119 |
| 844×390 | 144×144 | 118 | 42 | 27 |
| 430×932 | 304×304 | 244 | 40 | 147 |
| 932×430 | 192×192 | 118 | 42 | 23 |
| 768×1024 | 384×384 | 128 | 44 | 218 |
| 1024×768 | 384×384 | 170 | 40 | 69 |
| 1280×720 | 384×384 | 146 | 40 | 59 |
| 1440×900 | 384×384 | 170 | 40 | 135 |

On portrait phones the fitted canvas is the full square that fits between the single tool row and the dock. These numbers are for the default open gesture, palette, and timeline panels. There is no paired before-screenshot from this session; the overlap risk is from the previous fixed `156px` padding versus the stacked dock.

### Interactions tested

At `390×844` (Playwright `compact-workspace.spec.ts`): brush/eraser selection, one red pixel at `(4,4)`, add layer, collapse/expand layers, add frame, collapse/expand palette and pick swatch 2, settings dialog inside the viewport, color picker inside the viewport, preview toggle inside the viewport. Preview was hidden on first load at that width.

Layout regressions that also passed: shell placement, collapsible modules, dock resize at `1280×720` and `768×1024`, overflow at `1280×720` / `768×1024` / `375×667`, `UIW-LAY-009`, `UIW-LAY-010`, `UIW-LAY-011`, and `e2e/panel-interactions.spec.ts` (3 tests).

### Test results

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm test` | 30 files, 238 tests passed |
| `npm run build` | Pass (existing chunk-size warning, JS ~1,009 kB) |
| Compact + layout Playwright listed above | 9 passed |
| Full `npm run test:e2e` | Not re-run |

### Remaining responsive issues

- `568×320` and `667×375` keep a short canvas (`112` and `160` CSS pixels) because the status row, tool row, and dock share a short edge. They do not overlap.
- Phone palette and gesture bodies are one short scrolling region (`clamp(88px, 14vh, 112px)`). Gesture swipe distance was not separately exercised.
- A physical touch device was not used. Playwright supplied mouse clicks and layout boxes.
- Wide-to-narrow resize leaves preview open until the user closes it.

### Follow-up: palette header and timeline buttons (same day)

Dragging the palette narrower, or shrinking the window through the `1080px` and `820px` dock rules, did not change the header or toolbar. Those rules replaced `--palette-width` / `--gesture-width` with fixed tracks (`156–192px`, `136–168px`, timeline `minmax(250px, 1fr)`), and `.dock-head` / `.timeline-toolbar` kept a content minimum, so buttons were clipped or drawn past the panel.

The dock tracks now shrink with `minmax(0, …)` and still follow the resize variables. The palette header scrolls its action buttons inside the panel and hides the "Palette" label under a `200px` container. The timeline toolbar is constrained to the panel width; a bottom timeline scrolls its buttons, and a side timeline wraps them. `compact-workspace.spec.ts` checks that the header and toolbar stay inside their panels at the same viewports, and that a palette-handle drag at `1280×720` narrows the panel without letting the header spill.

## J. Numeric input drafts (2026-11-30)

Fields that clamped in `onChange` (`Math.max` / `Math.min`, or `Number(value) || fallback`) replaced a first digit such as `1` before the user could finish `16`. Canvas create and resize now keep the typed text until Create, Apply, Enter, or blur. Other constrained fields use `NumericInput`, which commits only a value that already passes `evaluateNumericDraft`. Invalid drafts stay out of the document. Details and exceptions are in `docs/implementations/NUMERIC-INPUT.md`.

## K. Stroke stabilizer rail control (2026-11-30)

The brush stabilizer was a native range in the 36px context rail (`0–100`, step `5`, default `0` from `useSyncedState`). The smoothing factor stays clamped at 95. The rail now shows an `St` trigger with the current value. The slider and percent readout open in a fixed popover that stays inside the viewport, including a 320px-wide window. Switching away from the brush and back keeps the value. Section L covers the later follow-path and theme fixes.

## L. Stabilizer performance and theme (2026-11-30)

The popover was portaled to `document.body`, outside `.studio.theme-*`, so it kept the `:root` dark tokens in every theme. It is now portaled into `.studio`. `.theme-pixquare-classic` sets `color-scheme: light`, which the native range inherits. Popover text uses `var(--text)`. No stabilizer-specific palette was added.

The smoothing factor is unchanged: `alpha = 1 - min(95, value) / 100`. A one-step call at 50 from `(0,0)` to `(10,10)` is still `(5,5)`. What changed is the state between steps. `stabilizePoint` rounded every step and discarded the fraction, so a gap of 8px at value 100 stayed at the origin for 40 repeated calls (`round(8 * 0.05) = 0`). The stroke now keeps a fractional cursor and rounds only the pixel it stamps. While the pointer is held and idle for 32ms, the same step runs once per animation frame until the cursor is within 0.5px. Releasing the pointer cancels that follow, so a quick stroke still commits at the filtered position.

Measured on one 200-sample path (cursor advances 1px per sample) in `stabilizerFollow.test.ts`:

| Value | Pixels stamped | Samples with no new pixel | Brush x after 200 samples | Math time | Steps to close a separate 40px gap |
| --- | --- | --- | --- | --- | --- |
| 0 | 200 | 0 | 200 | 0.054ms | 1 |
| 25 | 200 | 0 | 200 | 0.042ms | 4 |
| 50 | 199 | 1 | 199 | 0.069ms | 7 |
| 75 | 197 | 3 | 197 | 0.054ms | 16 |
| 100 | 181 | 19 | 181 | 0.041ms | 86 |

The 19px trail at value 100, and the 86 follow steps for a 40px gap, are the filter. At one step per frame that gap is on the order of 1.4s. The arithmetic for 200 samples stayed under 0.07ms at every level. Stamping those 19 unchanged pixels on a 32×32 buffer with an 8px square brush took 2.113ms. That figure is the stamp loop only. The stamp and `renderPreview` are both skipped when the rounded pixel does not change. That is the measured overhead removed. It is not a claim that high stabilizer values draw as quickly as 0. The trail remains.

`stabilizer-rail.spec.ts` checked Pixquare Classic, Dark Citrus, and Pixquare Dark: popover background, text, border, and slider accent match the active theme tokens, and the range `color-scheme` is light only for Classic. A stabilizer-100 drag from pixel `(4,12)` to `(20,12)` reached pixel `(18,12)` while the button stayed down for 1.2s.

Commands run: `npm test` (32 files, 247 tests), `npm run typecheck`, `npm run build`, and `playwright test apps/studio-web/e2e/stabilizer-rail.spec.ts` (4 passed). The full Playwright suite was not re-run. Follow-up stops on pointer release. The 95 clamp was not lowered. The stamp timing is a 32×32 buffer, not a full compositor preview of a large canvas. `color-scheme: light` on Classic also applies to other native controls in that theme.

## M. Reference image rendering (2026-11-30)

Floating reference images keep the original file as a blob URL. Nothing in that path resamples, compresses, or builds a preview bitmap. The blur was the browser's default `image-rendering: auto` while CSS scaled the `<img>` into the panel and floating board. An 8×8 PNG was displayed in a 232×165 CSS px box (`object-fit: contain` fits the square to 165px, about 20 CSS px per source pixel). On a 390×844 viewport at device pixel ratio 2, the same 8px source was 282 CSS px wide and the screenshot was 564 device px. Color sampling already reads `naturalWidth` / `naturalHeight`, so it was not the blur.

Sharp is now the default (`image-rendering: pixelated`). Smooth uses `image-rendering: auto` (the browser's bilinear scaling). There is no separate bicubic filter in the app. The control is per image and does not change the artwork canvas, which stayed `pixelated`.

Screenshot checks in `reference-rendering.spec.ts`: the center of a red source pixel stayed above 240 red and below 16 on the other channels in Sharp mode, including after the floating board was resized from the default width to 262 CSS px and on the high-DPI phone screenshot. Smooth mode mixed red and green on 13 pixels around that seam. An 80×20 gradient had 79 sampled colors in Sharp and 114 in Smooth. A transparent quadrant showed the panel background rather than an opaque fill. `npm run typecheck` passed. The full unit suite and the full Playwright suite were not re-run for this change.

Reference layers are a different path. `decodeImageFileToReferenceFrames` still nearest-neighbor fits the file into the document canvas and stores that bitmap. That was not changed, so existing projects stay compatible and the main canvas composite is untouched. Details are in `docs/implementations/REFERENCE-RENDERING.md`.

## N. Spray density rail control (2026-11-30)

The spray density range (`10–100`, step `1`, default `65`) sat in the 36px context rail for both the brush and the eraser. It now uses the same themed popover as the stabilizer: an `Sp` trigger shows the current value, and the slider opens beside the rail. The density value and the spray stamp are unchanged. Switching to the spray eraser keeps the value. `stabilizer-rail.spec.ts` covers the popover, Home/End/Arrow, Escape, and the eraser handoff. The two `DRW-BRS-003` tests open the popover before setting 75 and 85.

## O. One HUD color picker (2026-11-30)

The top HUD swatch was a native `input type="color"`, so a click opened the browser color dialog. The chevron beside it opened the studio HSV/HSL/RGB picker. Both set the same active color. The chevron is gone. The swatch is the only control and opens the studio picker. The native input remains in the DOM only so tests can still set a hex value; it no longer receives clicks. Dragging the swatch onto the canvas still starts a bucket fill.

## P. Unified color picker (2026-11-30)

The studio picker already had HSV, HSL, a hue wheel, RGB sliders, a HEX field, optional alpha, recent colors, and palette snap. Those calculations were left as they are. The panel now portals into `.studio`, so it uses the active theme, stays a fixed popover on desktop, and becomes a bottom sheet under 620px instead of a scaled copy of the desktop panel. Escape closes it. A tap on the swatch opens it; movement past 8px is a drag. Mouse drag still uses the existing canvas drop to bucket-fill. A touch drag past that threshold calls the same fill and does not open the picker.

Visible `input type="color"` controls were replaced with `StudioColorField`, which opens the same picker: ramp target, symmetry guide color, replace from/to, outline color, outline ignore color, text color, harmony base, FX outline, FX overlay, and both onion tints. Palette swatches stay direct color selection. The hidden HUD input remains for tests. `color-picker.spec.ts` passed: HEX `#112233` synced to the active color, Escape closed and reopening kept it, a swatch click left pixel `(4,4)` paper, a drag onto pixel `(8,8)` bucket-filled `rgb(17,34,51)`, and at 390×844 the Classic theme sheet used `--panel` (`#c6cbd2`) and sat on the bottom edge. `npm run typecheck` and `npm run build` passed. The full unit suite and full Playwright suite were not re-run.

## Q. Community and Studio Next integration (2026-11-30)

Community stays the Next.js app and the profile source of truth. Studio Next stays the Vite app. They are not merged into one repository. Auth is a 60-second AES-GCM code from `GET /api/studio/handoff` to `POST /api/studio/session`, not a shared cookie and not the service-role key. Logout returns through `/api/studio/logout`. Publish sends a PNG cover into the existing `creations` row and `pixel-creations` bucket. The IndexedDB project is not uploaded. The legacy `/create` playground is still in Community.

Architecture and the exact remaining deploy steps are in `docs/architecture/PXLB-COMMUNITY-STUDIO-INTEGRATION.md`.

Commands run after this change: Community `npm run typecheck` and `npm test` (110 files, 878 tests, including launch gates). Studio `npm run typecheck`, `npm test` (33 files, 249 tests), and one Playwright test that the HUD shows Sign in and a Community link while the 32×32 canvas stays unchanged. Live Google OAuth, live token refresh, and a real Supabase insert were not run. Feature `FIO-FMT-005` remains the latest verified tracker feature. `FIO-EXP-009` was not started.

## R. Integration security hardening (2026-11-30)

The handoff no longer puts the sealed session in the query string. Community stores the AES-GCM payload and sends Studio a UUID in the URL fragment. Studio strips that fragment before redeeming it. Production refuses to issue a ticket unless `studio_handoffs` accepts the insert. Development keeps a process-local ticket when the table is missing. Logout bumps `studio_session_epoch` when that function exists, and Studio drops a stored session when the epoch no longer matches. Publish uploads a non-public pending cover first and deletes a creation it just inserted if a later step fails.

The migration is `the commons/supabase/migrations/20261130120000_studio_handoff.sql`. It was not applied. Details and the command results are in `docs/architecture/PXLB-COMMUNITY-STUDIO-INTEGRATION.md`.

After this pass: Community typecheck passed. The full Community test run failed two tests; `lib/studio/handoff.test.ts` and `lib/pixel-layers-v3.test.ts` then passed together (22). The handoff file passed again after the UUID nonce check (5). Community `npm run typecheck` and `npm run build` passed again after `POST /api/studio/epoch` (85 routes). Studio typecheck and `npm run build` passed after the epoch recheck. The final Studio `npm test` was 34 files / 253 tests, and the community-bridge Playwright test passed in 2.1s. No live Supabase or Google OAuth session was exercised.

## S. Production domains (2026-11-30)

Community production origin is `https://pxlb.fun`. Studio Next production origin is `https://studio.pxlb.fun`. Those values are in `.env.production` for each app. Production code drops localhost from the Studio allowlist and from auth redirect origins. Local defaults stay on ports 3001 and 3000. Studio `vercel.json` builds the monorepo and publishes `apps/studio-web/dist`. DNS was not modified, and `studio.pxlb.fun` was not checked as a live host.
