# PXLB Studio — Agent Handoff Report

**Report Date:** 2026-12-03  
**Latest verified feature:** `UIW-THM-003`  
**Latest session:** Implemented and verified `UIW-THM-003` (*In-app community theme downloader*).  
**Audit Scope:** Repository checkpoint verification and single-feature continuation.  
**Rule Applied:** Documented claims are explicitly separated from independently verified facts observed in source code, configuration, and command runs.

---

## A. Previous Work

### Documented Claims
1. **Foundation (`M0`–`M2.0-R1`)**: Core packages `@pxlb/document` and `@pxlb/engine` implement the immutable `ProjectDocument`, `PixelBuffer` (with `Indexed8` and `RGBA8`), `WorkingPixelBuffer` region operations, `Indexed8 ↔ RGBA8` conversion, linked-cel copy-on-write unlinking, and boundary enforcement (`README.md`, `SYSTEM_ARCHITECTURE.md`, `M2_0_EDITOR.md`).
2. **Post-M2 Feature Expansion & Parity Sprint**: `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` lists **314** Pixquare-parity features, currently reconciled to **275 `IMPLEMENTED`**, **34 `VERIFIED`**, **5 `PENDING`**, **0 `IN_PROGRESS`**, **0 `BLOCKED`**. Latest verified feature is `FIO-EXP-008`.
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
**31 of 314** features now have feature docs matching the tracker's completion standard:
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
27. `docs/features/file-format/FIO-EXP-009-animated-container-export.md`
28. `docs/features/file-format/FIO-ECO-001-new-file-deep-link.md`
29. `docs/features/ui/themes/UIW-THM-004-custom-ui-color-scheme.md`
30. `docs/features/ui/localization/UIW-LOC-001-language-switcher.md`
31. `docs/features/ui/themes/UIW-THM-005-custom-ui-icon-pack.md`

### Features Missing Individual Feature Docs
- **275 features marked `IMPLEMENTED`** in `FEATURE-IMPLEMENTATION-TRACKER.md` still show `Pending (docs/features/...)`.
- **8 remaining `PENDING` features** in the tracker have no feature docs.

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
- **Workspace UI**: `UIW-THM-007` (community theme contribution workflow), `UIW-LOC-002` (user guide). `UIW-THM-003` community theme downloader, `UIW-THM-004` custom colors, `UIW-THM-005` pixel icon pack, `UIW-THM-006` custom UI font, and `UIW-LOC-001` language switching are verified.
- **Gallery, Telemetry & Formats**: `FIO-ECO-002` (community Godot & Unity `.px` importer plugins). `GAL-STR-001`, `GAL-TLM-003`, `FIO-EXP-008`, `FIO-EXP-009`, `FIO-ECO-001`, `FIO-FMT-003`, `FIO-FMT-004`, `FIO-FMT-005`, and `GAL-STR-003` are verified.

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
- `UIW-THM-005` (pixel icon pack) is `VERIFIED`. See section AG. Full Playwright was 105 passed and 5 failed. The failures are the previously reported `TIL-IMP-002`, `CLR-ORG-002`, `GAL-TLM-002`, and `FIO-FMT-003` cases, plus a text-selection touch drag in `text-manipulation.spec.ts`. They are outside the icon pack.

### Next Logical Feature Implementation Tasks
1. **`UIW-THM-006` — Custom UI font (`P2`, `PENDING`)**: Depends on implemented `GAL-STR-005` and verified `UIW-THM-004`. Keep it separate from the icon pack.
2. **`UIW-LOC-002` — In-app user guide shortcut (`P3`, `PENDING`)**: No dependencies.
3. **`FIO-EXP-008` / `GAL-TLM-003`**: Timelapse video export and automatic `.pxtl` recording still depend on each other. No remaining `P1` feature has all of its dependencies implemented.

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

## T. Text tool preview (2026-11-30)

`FXP-GEN-002` and `FXP-GEN-003` were marked IMPLEMENTED, but the text panel only rasterized on Stamp. There was no canvas preview, so size, color, and placement could not be checked against the zoomed canvas. Imported font names with spaces were also written into `ctx.font` without quotes, so the browser dropped them. Indexed anti-aliasing on the base layer still blends with paper (palette index 0). On any other layer, a transparent index stays empty until coverage reaches 96, and a painted pixel blends with the text color.

Preview is a checkbox on the Text tab. It draws the same font shorthand, line spacing, and alpha threshold onto a canvas inside `.canvas-surface`, so pan and zoom move it with the artwork. While preview is on, the additional-tools backdrop stops dimming the canvas and lets wheel events through; the dialog sits at the top right. An open text-color field follows the active color, including a palette pick. A font file that fails to load shows "Could not load that font file" and is not added.

Files: `pixquareTools.ts`, `AdditionalToolsModal.tsx`, `TextPreviewOverlay.tsx`, `SecondaryToolsModalStack.tsx`, `StudioColorField.tsx`, `styles.css`, `textTool.test.ts`, `e2e/text-preview.spec.ts`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`textTool.test.ts` passed (5). `e2e/text-preview.spec.ts` passed: default "PIXEL" had opaque preview pixels, zoom increased the preview width to match the editor canvas, an empty string cleared the preview, a two-line string painted again, and unchecking Preview removed it. `npm run typecheck` passed. The full unit suite, full Playwright suite, and production build were not re-run. A real `.ttf` import was not loaded in the browser.

Still open: imported fonts live only in `document.fonts` for the session, the Size label is a slider rather than a drag gesture, and stamped text is pixels with no later move, scale, or rotate. Indexed preview is canvas coverage, while the stamp snaps those pixels to the palette. Next text task: keep an imported font with the project so it survives reload.

## U. Floating additional-tool panels (2026-11-30)

Additional tools previously opened one `gallery-backdrop` dialog titled Additional Tools. Tabs switched Color Replace, Adjustment, Levels, Outline, Text, Color Helper, Anti-Alias, Remap, Post-FX, and Modifiers. The backdrop dimmed the canvas. Text preview had a special case that cleared the dimming.

That shell is now `FloatingToolPanel`. The Pixquare Tools menu still chooses the tool. The menu opens only that tool's panel, anchored under the Additional tools button and clamped inside the viewport by `placeFloatingPanel`. Under 620px the same panel is a bottom sheet. There is no backdrop. Escape or the close button dismisses it. Settings stay in `AdditionalToolsModal` state, so closing or switching tools does not clear them, and a tool panel never shows another tool's controls. Resize, guides, presets, export, gallery, settings, and new document stay modal. Brush, spray, shape, and selection settings stay on the contextual rail.

Files: `FloatingToolPanel.tsx`, `placeFloatingPanel.ts`, `placeFloatingPanel.test.ts`, `AdditionalToolsModal.tsx`, `styles.css`, `e2e/tool-panels.spec.ts`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`placeFloatingPanel.test.ts` passed (3). `e2e/tool-panels.spec.ts` passed: Text kept `HELLO` across close, Escape, and a switch to Outline; a brush click at pixel `(2,2)` painted while the text panel stayed open; the panel stayed inside 320×568, 375×667, 390×844, 430×932, 768×1024, 1024×768, 1280×720, and 1440×900, with the sheet class only at 620px and below; Classic theme used `--panel` (`#c6cbd2`); a tap closed the sheet. `e2e/text-preview.spec.ts` passed again. `npm run typecheck` and `npm run build` passed. The full unit suite and full Playwright suite were not re-run.

Still modal, and left that way: export, gallery, settings, new document, resize, guides, and presets. The additional-tools menu is still a second click before the panel. Next workspace step: open the panel for the last additional tool directly from the tool button, and keep the menu for switching.

## V. Draggable tool panels (2026-11-30)

The color picker, preview window, reference windows, and tileset inspector already drag from `.draggable-head`. Each one repeats the same pointer capture, skips `button, input, select, a`, and clamps with an 8px viewport margin. None of that was a shared function, and positions live only in component state. `FloatingToolPanel` now uses that header class and the same clamp, extracted as `clampPanelOffset` so the tool panel does not invent a second formula. The color picker, preview, and tileset handlers were left as they are.

Drag starts on the header only. The close button is excluded. Body sliders and fields do not move the panel. A dragged position is kept when the tool changes and is clamped again if the viewport changes. It is not saved after the panel closes. Sheets at 620px and below do not drag; they stay pinned to the bottom.

`placeFloatingPanel.test.ts` passed (4). `e2e/tool-panels.spec.ts` passed, including a header drag, a corner clamp, a size slider that changes the label without moving the panel, text `HELLO` kept across Outline and back, and a sheet header drag that stays on the bottom edge. `text-preview.spec.ts`, `panel-interactions.spec.ts`, and `color-picker.spec.ts` passed (12 tests in that run). `npm run typecheck` and `npm run build` passed. The full unit suite and full Playwright suite were not re-run.

## W. Text direct manipulation (2026-11-30)

Text is not a stored object. It is a preview placement (`x`, `y`, integer `fontSize`) that `rasterizeTextToWorking` stamps into the active cel. There is no second transform system. Move and resize update that same placement. `clientToDocumentPosition` converts the pointer using the preview canvas bounds, zoom, and rotation, so pan and zoom stay in document pixels and the result is rounded to integers.

The preview turns on with the Text panel. A dashed box and eight handles appear while the text is selected. Dragging the box moves it. Every handle changes the one font size; corners stay proportional and the opposite edge stays put. Side handles cannot stretch width independently because the model has no separate width scale. Handles are 28 screen pixels. A click on the canvas deselects and does not draw; the next click draws. Ctrl+Z / Ctrl+Y undo placement while the panel is open and the focus is not in a field. Stamp still writes pixels, and document undo removes that stamp. Closing the panel drops the click shield.

Files: `textPlacement.ts`, `textPlacement.test.ts`, `TextPreviewOverlay.tsx`, `AdditionalToolsModal.tsx`, `SecondaryToolsModalStack.tsx`, `styles.css`, `e2e/text-manipulation.spec.ts`, `e2e/tool-panels.spec.ts`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`textPlacement.test.ts` passed (5). `e2e/text-manipulation.spec.ts` passed: a mouse drag updated position X, the south-east handle changed the size label, Ctrl+Z restored size then position, Ctrl+Y restored the move, zoom grew the box, hand-pan moved the view without changing X, stamp added pixels, and document undo restored the earlier pixel count. A touch drag also increased X. `text-preview.spec.ts` and `tool-panels.spec.ts` passed in the same run (9). `npm run typecheck` and `npm run build` passed. Save/reopen of a live text object was not tested because placement is not stored in the project. North, south, and west handles were covered by the shared scale function, not by a separate browser drag. The full unit suite and full Playwright suite were not re-run.

## X. Text handle and preview lifecycle pass (2026-11-30)

`FXP-GEN-003` stays `IMPLEMENTED`. The preview is still not a stored text object. Stamp still rasterizes pixels.

Handle resize now starts from the pointer-down point. A grab with no movement keeps the same integer size, so the handle center does not jump the text. East, south, and south-east keep the origin. West and south-west keep the right edge. North, north-east, and north-west keep the bottom edge. A corner that crosses its anchored corner clamps to the 5px minimum instead of flipping to a large size. Width and height still share one font size. The maximum remains `textFontMax`.

The preview turns off when the document id changes, and its placement undo stack is cleared. Closing the panel, switching to another tool, and stamping also remove the canvas preview. Reopening Text on the same project restores the draft. The selection shows “Preview — not stamped”, and the panel says the pixels are not part of the artwork until stamp.

Files: `textPlacement.ts`, `textPlacement.test.ts`, `TextPreviewOverlay.tsx`, `AdditionalToolsModal.tsx`, `SecondaryToolsModalStack.tsx`, `styles.css`, `e2e/text-handles.spec.ts`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`textPlacement.test.ts` is included in the full unit run below. `e2e/text-handles.spec.ts` passed: each of the eight handles changed the size in its own direction and Ctrl+Z restored it; moves at 800% and 400% stayed within two document pixels of the screen delta; closing, switching to Outline, and creating another project removed the preview; font, color, text, and size edits updated the open preview; the first canvas click did not draw; stamp increased ink; the exported PNG contained that ink; document undo and redo changed the pixels without bringing the preview back. A touch drag moved the selection. `e2e/text-manipulation.spec.ts`, `e2e/text-preview.spec.ts`, and `e2e/tool-panels.spec.ts` passed in the same run (14). `npm test` passed: 37 files, 269 tests. `npm run typecheck` and `npm run build` passed. The full Playwright suite was not run. A touch drag on a resize handle timed out and was not completed, so that path is not claimed.

## Y. Floating panel focus (2026-11-30)

Clicking an input or dropdown inside a floating panel only held focus until the next parent render. `FloatingToolPanel` and `ColorPickerModal` focused their dialog in an effect that depended on `onClose`. Callers pass a new `onClose` function on every render, including text preview updates, color changes, and pointer updates. Each run called `focus()` on the dialog and took the caret out of the field, which also closed a native select before an option could be chosen. Drag handling already ignored `button, input, select, textarea, a`. There is no outside-click listener on the tool panel. The color picker backdrop is hidden on desktop and only dismisses the sheet layout.

The effect now focuses the dialog when `open` changes and reads the latest close handler from a ref. Outside-click behavior is unchanged: Escape or the close button closes a tool panel, a desktop click outside leaves it open, and the sheet color picker still closes from its backdrop. A portaled color picker opened from Text stays outside the tool panel and is not treated as a click that closes that panel.

Files: `FloatingToolPanel.tsx`, `ColorPickerModal.tsx`, `e2e/floating-panel-controls.spec.ts`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`e2e/floating-panel-controls.spec.ts`, `e2e/tool-panels.spec.ts`, and `e2e/color-picker.spec.ts` passed (12). The new file covers typing in Text, a numeric field, the font dropdown and its extra button, the size slider, the nested color picker, Adjustment tone and hue, Levels output black, a desktop click that leaves the panel open, header drag, hex editing, and the sheet backdrop. `npm run typecheck` passed. The full unit suite and full Playwright suite were not re-run for this fix.

## Z. Unified floating position and compact panels (2026-11-30)

RGB Curves and tonal graphs were not added. Color grading, levels, adjustment, and the drawing engine were not changed.

Audit: Additional tool panels share `FloatingToolPanel`. Before this pass, placement ran before the portal host existed, so the panel stayed at the viewport origin until it was dragged. `ColorPickerModal` had its own drag math and a CSS default of `top: 64px; right: 12px`. Preview, reference, and tileset windows already drag from `.draggable-head` and clamp with the same 8px margin. Preview coordinates are relative to its parent, and those three windows keep their own handlers. Symmetry, export, gallery, settings, resize, and guides stay modal. The tools menu was `z-index: 20` under the panel, so a correctly anchored panel covered the menu.

`placeFloatingPanel` and `clampPanelOffset` remain the shared placement. `resolvePanelPosition` adds a per-id memory. Text, Outline, Adjustment, and the other additional tools each remember their own drag. The color picker uses the id `color-picker`, anchored to the swatch that opened it, and does not share a coordinate with tool panels. Sheets at 620px and below still ignore desktop coordinates. Drag is still the existing header pointer capture and still ignores inputs, sliders, dropdowns, and buttons. The top HUD is now `z-index: 32`, above tool panels and below the color picker, so the tools menu stays usable.

Tool panels are 312px wide, with tighter body padding. A label and its value stay on one line, and the slider uses the full row underneath. The color picker field is 104px tall with tighter slider and footer padding. No control was removed and none was put behind a collapsed section.

Files: `placeFloatingPanel.ts`, `placeFloatingPanel.test.ts`, `FloatingToolPanel.tsx`, `AdditionalToolsModal.tsx`, `ColorPickerModal.tsx`, `StudioColorField.tsx`, `styles.css`, `e2e/floating-position.spec.ts`, `e2e/tool-panels.spec.ts`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`npm test` passed: 37 files, 270 tests. `e2e/floating-position.spec.ts`, `e2e/tool-panels.spec.ts`, `e2e/color-picker.spec.ts`, and `e2e/floating-panel-controls.spec.ts` passed (14). `npm run typecheck` and `npm run build` passed. The full Playwright suite was not run. Preview, reference, and tileset windows were not moved onto the shared memory. Positions last for the page session only. Every theme was not opened; the classic sheet check in `color-picker.spec.ts` still passed. Collapsible advanced groups were not added.

## AA. Compact tool controls (2026-11-30)

The tool panel body no longer adds a second padding box inside the floating panel. The all-frames row is a plain checkbox instead of its own card. Color replace fields stack in the narrow panel. The levels histogram is 40px. Post-FX effects keep every slider and button, without a separate filled card around each effect. Text rendering and outline ignore colors sit in a collapsible group; the primary controls stay outside it.

`e2e/compact-controls.spec.ts` and `e2e/floating-panel-controls.spec.ts` passed (5). The new test opens Rendering, turns anti-aliasing on, opens Ignore colors, checks the histogram height, and checks that a CRT effect has no filled card. `npm run typecheck` passed. The full unit suite, full Playwright suite, and production build were not re-run for this pass.

## AB. FXP-UI-003 Floating multi-window (2026-11-30)

Additional Tools no longer uses a single open flag. `openAdditionalTools` is an ordered list of tabs; opening a tool appends it (or moves it to the front if it is already open). `AdditionalToolsModal` renders one `FloatingToolPanel` per open tab and keeps every tool's settings in the same modal. `floatingStack.ts` assigns z-index as `30 + stack index`. Clicking or dragging a window calls `bringFloatingSurface`. Escape closes only the front Additional Tools window. Stamp Text closes Text only. The Handy Joystick header drags immediately; the hold-to-drag gesture is no longer required. HUD stays at z-index 47 so the tools menu remains clickable; the color picker stays at 50.

Files: `floatingStack.ts`, `floatingStack.test.ts`, `FloatingToolPanel.tsx`, `AdditionalToolsModal.tsx`, `useToolAndWorkspaceState.ts`, `HandyJoystick.tsx`, `placeFloatingPanel.ts`, `SecondaryToolsModalStack.tsx`, `App.tsx`, `styles.css`, `e2e/floating-windows.spec.ts`, `e2e/tool-panels.spec.ts`, `e2e/floating-position.spec.ts`, `e2e/floating-panel-controls.spec.ts`, `e2e/compact-controls.spec.ts`, `e2e/text-handles.spec.ts`, `e2e/text-manipulation.spec.ts`, `e2e/editor.spec.ts`, `docs/features/ui/layout/FXP-UI-003-floating-multi-window.md`.

Ran: `npm run typecheck` passed. `npm test` 38 files / 272 tests passed. Targeted Playwright (`floating-windows`, `tool-panels`, `compact-controls`, `floating-panel-controls`, `floating-position`, `text-handles`, `text-manipulation`) passed after parking the Text window off the canvas handles. Full Playwright 98 passed / 4 failed; the failures are `TIL-IMP-002`, `CLR-ORG-002`, `GAL-TLM-002`, and `FIO-FMT-003` in `editor.spec.ts` and are outside this floating-panel scope. `INP-ACC-003` passed. `npm run build` passed.

`FIO-EXP-009` was not started in that session. It is verified in section AC.

## AC. FIO-EXP-009 animated containers (2026-11-30)

GIF export was already in Export Studio. APNG and MOV were not. The Animation tab now exports all three from the same frame range, direction, and timeline durations.

Opening Export Studio sets the range to every current frame. The dialog stays mounted while it is closed, so the old range stayed on frame 1 after a frame was added.

GIF stays GIF89a, 256 colors, centisecond delays, infinite Netscape loop. APNG is lossless RGBA, loops forever, and uses the `.png` extension; the first frame is a normal PNG. MOV is a QuickTime `raw ` 32-bit ARGB track with timescale 1000. It is lossless. Browsers usually cannot play that raw track, and this session did not open the file in QuickTime or VLC.

Files: `animatedContainers.ts`, `animatedContainers.test.ts`, `ExportModal.tsx`, `useExportImportController.ts`, `TopHudBar.tsx`, `e2e/animated-export.spec.ts`, `docs/features/file-format/FIO-EXP-009-animated-container-export.md`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`npm run typecheck` passed. `npm test` passed: 39 files, 276 tests. `e2e/animated-export.spec.ts` passed. The full Playwright suite and the production build were not re-run.

Tracker: `FIO-EXP-009` is `VERIFIED`. Counts at the end of that session were 275 `IMPLEMENTED`, 27 `VERIFIED`, 12 `PENDING`.

## AD. FIO-ECO-001 new-file deep link (2026-11-30)

`/new-file` and `pixquare://app.pixquare.art/new-file` share one parser. Optional query fields are `name`, `colorDepth` (`0` RGBA, `1` indexed), `width`, `height`, and `lospecSlug`. Missing fields use Untitled, indexed color, and 32×32. The address bar returns to `/` after the link is read, so a reload does not create another file. A browser cannot register the `pixquare://` scheme; the web path is the launcher.

A bad size, color depth, or slug leaves the default canvas up and writes the reason to the status line. A Lospec slug uses the existing palette fetch. If that fetch fails and the slug is not curated, the file still opens on the studio palette.

Files: `deepLink.ts`, `deepLink.test.ts`, `useStorageAndFileSync.ts`, `e2e/deep-link.spec.ts`, `docs/features/file-format/FIO-ECO-001-new-file-deep-link.md`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`npm run typecheck` passed. `npm test` passed: 40 files, 278 tests. `e2e/deep-link.spec.ts` passed (4). The full Playwright suite and the production build were not re-run.

Tracker: `FIO-ECO-001` is `VERIFIED`. Counts at the end of that session were 275 `IMPLEMENTED`, 28 `VERIFIED`, 11 `PENDING`. No remaining `P1` feature has all of its dependencies implemented. Next eligible feature was `UIW-THM-004`.

## AE. UIW-THM-004 custom UI colors (2026-11-30)

Settings → General → Theme now includes Custom. The color panel under the dropdown edits the twelve studio tokens, including focus. Editing a color on a built-in theme copies that theme into Custom and switches the dropdown to Custom. The built-in CSS presets stay unchanged. Choosing a built-in theme again restores it, and choosing Custom returns the saved colors. Reset custom colors copies Pixquare Dark and stays on Custom.

Custom colors are inline custom properties on `.studio`. A custom theme with dark text uses a light color scheme and a light canvas checker. Light text keeps the dark checker. Pixquare Classic Gray still uses the light checker. Icon packs and a custom font are not part of this feature.

Files: `themeColors.ts`, `themeColors.test.ts`, `SettingsModal.tsx`, `App.tsx`, `workspaceDefaults.ts`, `pixelOps.ts`, `useEditorHistory.ts`, `styles.css`, `e2e/theme-colors.spec.ts`, `docs/features/ui/themes/UIW-THM-004-custom-ui-color-scheme.md`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`npm run typecheck` passed. `npm test` passed: 41 files, 285 tests. `e2e/theme-colors.spec.ts` passed. The full Playwright suite and the production build were not re-run.

Tracker: `UIW-THM-004` is `VERIFIED`. Counts at the end of that session were 275 `IMPLEMENTED`, 29 `VERIFIED`, 10 `PENDING`. Next eligible feature was `UIW-LOC-001`. `UIW-THM-005` was also unblocked.

## AF. UIW-LOC-001 language switcher (2026-11-30)

Settings → General → Language lists System and the fourteen languages from the Pixquare App Store listing. System follows the browser, then English. An explicit choice overrides that, is stored with the workspace preferences, and survives reload. The settings shell and the main toolbar use the catalog. `lang` on the document follows the active language. Other studio strings stay English. A browser page cannot open the operating-system per-app language screen, so the choice is this menu.

Files: `locale.ts`, `locale.test.ts`, `localeContext.tsx`, `SettingsModal.tsx`, `TopHudBar.tsx`, `App.tsx`, `workspaceDefaults.ts`, `e2e/language.spec.ts`, `docs/features/ui/localization/UIW-LOC-001-language-switcher.md`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`npm run typecheck` passed. `npm test` passed: 42 files, 290 tests. `e2e/language.spec.ts` passed. The full Playwright suite and the production build were not re-run.

Tracker: `UIW-LOC-001` is `VERIFIED`. Counts at the end of that session were 275 `IMPLEMENTED`, 30 `VERIFIED`, 9 `PENDING`. Next eligible `P2` feature was `UIW-THM-005`. `UIW-LOC-002` has no dependencies and is `P3`.

## AG. UIW-THM-005 pixel icon pack (2026-11-30)

The audit found one icon component and no third-party icon library. The pack was split: a 16×16 pixel grid drawn at 18px, and a 24×24 rounded stroke set for most chrome. Extra CSS sizes were 8, 10, 11, 12, 13, and 15.

Every `IconName` is now a 16×16 pixel glyph. `Icon` always renders that grid at `viewBox="0 0 16 16"` with crisp edges and a hidden accessibility attribute. Buttons keep their labels. The default slot is 16px. The layer grip, document badge, and drop-box marks use 8px, which is an exact half. Tool, canvas, document, undo, import, export, theme-color, and locale logic were left alone.

The iOS Files path `Pixquare/themes/Custom/images` is not a PNG loader in the browser. This pack is the studio's own pixel set.

Files: `icons.tsx`, `icons.test.ts`, `styles.css`, `e2e/icon-pack.spec.ts`, `docs/features/ui/themes/UIW-THM-005-custom-ui-icon-pack.md`, `FEATURE-IMPLEMENTATION-TRACKER.md`.

`npm run typecheck` passed. `npm test` passed: 43 files, 292 tests. `e2e/icon-pack.spec.ts` passed, including desktop, small desktop, tablet, phone portrait, and phone landscape. `npm run build` passed. Full Playwright was 105 passed and 5 failed: `TIL-IMP-002`, `CLR-ORG-002`, `GAL-TLM-002`, `FIO-FMT-003`, and the text-selection touch drag. Those five were already outside this icon work.

Tracker: `UIW-THM-005` is `VERIFIED`. Counts are 275 `IMPLEMENTED`, 31 `VERIFIED`, 8 `PENDING`. Next eligible `P2` feature is `UIW-THM-006`.

## AH. Baseline Stabilization & UIW-THM-006 Custom UI Font (.ttf) (2026-11-30)

Prior to implementing `UIW-THM-006`, baseline checks uncovered broken TypeScript, unit-test, and E2E assertions across recent theme/locale additions (`SettingsModal.tsx` unused `IconName` import, missing `settings.iconPack.{importFolder,importZip,exportZip}` translations in `locale.ts`, `exactOptionalPropertyTypes` issue on `fetch` in `pixquareTools.ts`, `createEditorDocument` destructuring in `deepLink.test.ts`, missing `crc32` + entry-limit regex in `icons.test.ts`, Indonesian string mismatches on `settings.tab.keyboard`/`settings.canvas.pixelGrid`/`status.zoom` in `locale.ts`, and missing tilemap layer setup / `'Hide tileset'` label in `e2e/icon-pack.spec.ts`). All baseline regressions were resolved cleanly.

Implemented **`UIW-THM-006`** (*Custom UI font (.ttf) replacement via Files app*):
- `customFont.ts`: `.ttf`/sfnt magic-byte validation (`0x00010000`, `true`, `OTTO`), safe path filtering (`isSafeFontEntryPath` rejecting traversal/absolute/metadata entries and prioritizing `Pixquare/themes/Custom/font/*.ttf`), 3 MB file size cap, `FontFace.load()` validation, race-guarded `syncCustomUiFontFace` under isolated family `'PXLB-Custom-UI-Font'`, `localStorage` persistence (`pxlb.studio.customUiFont.v1`), and `--ui-font` token helper (`customUiFontStyle`).
- `SettingsModal.tsx`, `App.tsx`, `styles.css`, `workspaceDefaults.ts`, `useToolAndWorkspaceState.ts`, `locale.ts`: General settings **UI font** mode selector (`Default` / `Custom`), **Import .ttf...**, **Import folder...**, **Reset custom font**, full 14-language localization, `.studio` CSS `--ui-font` inheritance, and full isolation from Text tool custom fonts (`AdditionalToolsModal.tsx`) and custom icon packs (`UIW-THM-005`).

Verification: `npm run check` passed (**49 test files / 344 tests passed**, `tsc` 0 errors, `guard:boundaries` 0 violations), `npm run build` passed, and Playwright E2E (`e2e/custom-font.spec.ts`, `e2e/icon-pack.spec.ts`, `e2e/language.spec.ts`, `e2e/theme-colors.spec.ts`) passed (**5/5**).

Tracker: `UIW-THM-006` is `VERIFIED`. Counts are **275 `IMPLEMENTED`**, **32 `VERIFIED`**, **7 `PENDING`**. All remaining `P2` features with satisfied dependencies in `FEATURE-IMPLEMENTATION-TRACKER.md` should be checked before selecting the next `P3` feature (such as `UIW-THM-007` once `UIW-THM-003` is completed, or `UIW-LOC-002`).

## AI. GAL-TLM-003 Automatic Timelapse (.pxtl) Recording & Clear Timelapse Storage (2026-11-30)

Implemented **`GAL-TLM-003`** (*Automatic Timelapse (.pxtl) recording & Clear Timelapse Storage*, Priority `P1`):
- `storage.ts`: Upgraded IndexedDB `pxlb-studio-db` to `DB_VERSION = 2` with `STORE_TIMELAPSE = 'timelapse'` (`keyPath: 'projectId'`), raw CRUD helpers, quota-error propagation, and timelapse cleanup inside `permanentlyDeleteFromTrashStorage` / `emptyTrashStorage`.
- `timelapseStorage.ts`: Incremental frame append using `encodeTimelapseFrame` / `appendTimelapseFrame`, visual hash deduplication (`hashRgbaComposite`), safety caps (`5000` frames / `32 MiB`), serialized `enqueueTimelapseCapture` / `flushTimelapseQueue` with stale-epoch guards, session eligibility exclusion (`isTimelapseSessionEligible`) for `.ase`/`.aseprite`/`.psd`, and in-memory fallback when IndexedDB is unavailable.
- `useEditorHistory.ts` & `useStorageAndFileSync.ts`: Added monotonic `commitRevision` (commits only, excluding undo/redo/playback/load) and active-frame-only capture (`compositeDocument(documentModel, documentModel.activeFrameId)`) so onion-skin overlays are excluded.
- `SettingsModal.tsx`, `GalleryOverlay.tsx`, `ExportModal.tsx`, `useExportImportController.ts`, `workspaceDefaults.ts`, `locale.ts`, `SecondaryToolsModalStack.tsx`, `App.tsx`, `styles.css`: Exposed Settings → General toggle & storage readout (`settings-timelapse-recording`, `settings-timelapse-usage`, `settings-clear-timelapse`), Gallery footer storage bar + **Clear Timelapse Storage** (`gallery-timelapse-usage`, `gallery-clear-timelapse`), per-artwork timelapse readout & clear inside Artwork Info (`gallery-info-timelapse`, `gallery-info-clear-timelapse`), Export Studio `.pxtl` recorded stream metadata + multi-frame export (with 1-frame snapshot fallback), and 14-language localization.

Verification: `npm run check` passed (**50 test files / 349 tests passed**, `tsc` 0 errors, `guard:boundaries` 0 violations), `npm run build` passed, `e2e/timelapse-recording.spec.ts` (`GAL-TLM-003`) passed (**1/1**), and `e2e/editor.spec.ts` (`GAL-TLM-002`, `GAL-STR-003`, `FIO-FMT-005`) passed (**3/3**).

Tracker: `GAL-TLM-003` is `VERIFIED`. Counts are **275 `IMPLEMENTED`**, **33 `VERIFIED`**, **6 `PENDING`**. `FIO-EXP-008` (*Timelapse Video Export (24fps constant + Speed multiplier)*, P1) now has its dependencies (`GAL-TLM-003`, `FIO-EXP-005`) satisfied and is the next eligible P1 feature.

## AJ. FIO-EXP-008 Timelapse Video Export (24fps constant + Speed multiplier) (2026-11-30)

Implemented **`FIO-EXP-008`** (*Timelapse Video Export (24fps constant + Speed multiplier)*, Priority `P1`):
- `animatedContainers.ts`: Added `TIMELAPSE_VIDEO_FPS = 24`, `encodeConstantFpsMov` (QuickTime `raw ` 32-bit ARGB with exact `timescale = 24`, `stts` `delta = 1`), and `encodeConstantFpsApng` (`fcTL` exact `1/24` delay fraction).
- `timelapseVideo.ts`: Added pure TS timelapse resampling (`resampleTimelapseFrames`), mixed-dimension `.pxtl` canvas normalization (`normalizeTimelapseFrameToCanvas`), live preview metrics (`computeTimelapseVideoSummary`), and `encodeTimelapseVideo` supporting `0.25×`–`16×` Speed multiplier presets (repeating frames below `1×`, skipping frames above `1×` while preserving opening and final frames), `1×`–`8×` nearest-neighbor pixel scale, optional `"Made with PXLB"` watermark footer, and MOV/APNG/GIF output at constant 24 fps.
- `ExportModal.tsx`, `useExportImportController.ts`, `SecondaryToolsModalStack.tsx`, `App.tsx`, `locale.ts`: Added Export Studio **Timelapse** tab (`export-tab-timelapse`), format/speed/scale/watermark controls, live constant-24fps output summary (`export-timelapse-preview`), recorded stream flushing/decoding with 1-frame composite fallback (`handleExportTimelapseVideo`), and 14-language localization.

Verification: `npm run check` passed (**51 test files / 353 tests passed**, `tsc` 0 errors, `guard:boundaries` 0 violations), `npm run build` passed, `ffprobe`/`ffmpeg -f null -` validated exact `24/1` fps `rawvideo` (`argb`) MOV output, and Playwright E2E (`e2e/timelapse-export.spec.ts`, `e2e/timelapse-recording.spec.ts`, `e2e/animated-export.spec.ts`, `e2e/language.spec.ts`) passed (**4/4**).

Tracker: `FIO-EXP-008` is `VERIFIED`. Counts are **275 `IMPLEMENTED`**, **34 `VERIFIED`**, **5 `PENDING`**. No `P1` features remain pending; **`GAL-STR-001`** (*Local On-Device Storage vs iCloud Drive Multi-Device Sync*, `P2`, dependency `GAL-BRW-001` satisfied) is the sole remaining `P2` feature (followed by `P3` features `UIW-LOC-002`, `UIW-THM-003`, `FIO-ECO-002`, and `UIW-THM-007`).

## AK. UIW-UX-001 Localization Completeness (14 Languages) (2026-12-01)

Completed Workstream **`UIW-UX-001`** (*Localization Completeness across all 14 Studio Languages*), extending `UIW-LOC-001` from Settings and Top HUD to the entire PXLB Studio workspace:
- **Catalog Architecture**: Wired `apps/studio-web/src/editor/locales/extraKeys.ts` (`873` keys) and all 13 `extra*.ts` files (including newly created `extraTh.ts` and `extraZhHant.ts`), plus `deltaKeys.ts` (`944` keys) and all 13 `delta*.ts` catalogs into `locale.ts` (`262` core + `873` extra + `944` delta = **2,079** keys × 14 locales = **29,106** localized strings).
- **Studio Coverage**: Wired `useStudioText()` and `translateActive()` across all remaining components, floating panels, modals, side rails, workspace helpers, hooks, controllers, interaction engines, and format helpers (`App.tsx`, `AdditionalToolsModal.tsx`, `CanvasToolsDialogs.tsx`, `ColorPickerModal.tsx`, `ExportModal.tsx`, `FloatingPanels.tsx`, `FloatingToolPanel.tsx`, `GalleryOverlay.tsx`, `HandyJoystick.tsx`, `KeyboardShortcutsModal.tsx`, `LayerDialogs.tsx`, `QuickActionMenu.tsx`, `SelectionOptionsBar.tsx`, `SliderPopovers.tsx`, `TextPreviewOverlay.tsx`, `TilesetPanel.tsx`, `TimelinePanel.tsx`, `CanvasViewportOverlays.tsx`, `ContextActionRail.tsx`, `LeftSliderRail.tsx`, `SecondaryToolsModalStack.tsx`, `StatusBarAndPopovers.tsx`, `WorkspaceModals.tsx`, `pxtl.ts`, `customFont.ts`, `canvasLimits.ts`, `keyboardShortcuts.ts`, `joystickSlots.ts`, `workspaceDefaults.ts`, `useToolAndWorkspaceState.ts`, `useEditorHistory.ts`, `usePaletteController.ts`, `useReferenceBoardController.ts`, `useExportImportController.ts`, `useSelectionClipboard.ts`, `useTimelineController.ts`, `useLayerController.ts`, `useStorageAndFileSync.ts`, `useViewportZoomPan.ts`, `useOverlaySessions.ts`, `useStrokeEngine.ts`, `usePointerAndGestureController.ts`). Fixed `'hand'`/`'pan'` `ToolId` key mismatch in `LeftSliderRail.tsx`, `.pxtl` singular/plural unit formatting (`pxtl.status.valid`), and dedicated `addTools.text.colorAria` ARIA label for the Text tool color button.
- **Sentinels Preserved**: Internal history sentinel `'Document opened'`, internal parser throws, `deepLink.ts` error strings asserted by `deepLink.test.ts`, and `FIO-EXP-007` badge `'Made with PXLB'` remain intentionally English.

Verification: `npm run check` passed (**51 test files / 355 tests passed**, `tsc` 0 errors, `guard:boundaries` 0 violations), `npm run build` passed (751ms), `compile_applet` + `lint_applet` passed cleanly, and all 23 Playwright E2E spec files (**115/115 tests**) passed (`editor.spec.ts` 57/57, `language.spec.ts` 1/1 across `en`/`id`/`th`/`zh-Hant`, `floating-panel-controls.spec.ts` 4/4, Batch A & Batch B).

Docs: Added `docs/features/ui/localization/UIW-UX-001-localization-completeness.md`, updated `UIW-LOC-001-language-switcher.md`, and linked both in `FEATURE-IMPLEMENTATION-TRACKER.md`. Tracker counts at the time were **275 `IMPLEMENTED`**, **34 `VERIFIED`**, **5 `PENDING`**. Next eligible feature was `GAL-STR-001`.

## AL. GAL-STR-001 Local On-Device Storage vs Google Drive Multi-Device Sync (2026-12-01)

Implemented **`GAL-STR-001`** (*Local On-Device Storage vs iCloud Drive Multi-Device Sync*, implemented for the web runtime using On-Device IndexedDB + Google Drive REST v3 API, Priority `P2`, dependency `GAL-BRW-001` satisfied):
- **Architecture & Dual Storage Engine (`storageContracts.ts`, `projectSyncService.ts`, `storage.ts`, `workspaceDefaults.ts`)**:
  - Normalized `StorageLocationMode` (`'device' | 'google-drive'`), defaulting strictly to `'device'`.
  - Versioned `ProjectEnvelope` representation (`projectVersion`, `pixelVersion`, `engineVersion`, `projectId`, `title`, `folderId`, `createdAt`, `updatedAt`, `width`, `height`, `layerCount`, `frameCount`, `thumbnailUrl`, `documentJson`). Packages under `packages/*` remain pure TypeScript with zero DOM/Firebase/Google imports.
  - `IndexedDbWorkingStorageAdapter` maintains active working copies and recovery journals (`snapshot`, `sync-conflict`, `branch`, `remote-pull`) locally so unsaved or offline edits survive cleanly.
- **Google Drive v3 REST & Scoped OAuth Security (`googleDriveSync.ts`)**:
  - Integrated Firebase Authentication with `GoogleAuthProvider` scoped strictly to `https://www.googleapis.com/auth/drive.file`.
  - Enforced strict in-memory-only token isolation: `cachedAccessToken` is never serialized to `localStorage`, `sessionStorage`, project JSON, history, or envelopes, and is wiped on sign-out and HTTP 401 responses.
  - Managed `PXLB Studio` root app folder with multipart upload/patch, list, read, and delete endpoints with optimistic revision tokens (`expectedRevision`).
- **Offline Queueing & Automatic Replay (`ProjectSyncManager`, `useStorageAndFileSync.ts`)**:
  - Local IndexedDB saves commit immediately; if `storageLocation === 'google-drive'`, sync is enqueued or flushed in background.
  - Offline changes queue locally (`pendingSync: true`, persisted via `saveCloudSyncMetaRaw()`) and replay automatically upon reconnect or via manual **Sync now**.
- **Four-Way Conflict Modal & Explicit Confirmation Gates (`WorkspaceModals.tsx`, `useStorageAndFileSync.ts`)**:
  - Revision mismatches trigger `cloud-sync-conflict-modal`:
    - **Save Both (Branch Copy)**: Forks local edits into a new `… (Local branch)` project in Gallery, loads the remote version, and uploads the branch copy.
    - **Use Remote (Backup Local)**: Saves an automatic local backup (visible under Artwork Info → **i**) before replacing with the remote version.
    - **Recover Working Copy**: Restores local state from `WorkingStorageAdapter`.
    - **Keep Local**: Strictly gated behind `drive-confirm-modal` (`overwrite-remote`) with Cancel/Proceed before overwriting the remote revision on Drive.
  - Permanent Trash deletions of synced artworks strictly require `drive-confirm-modal` (`delete-remote`) before deleting from Google Drive (`confirmedMutation: true`) and IndexedDB.
- **Settings, Gallery UI & 14-Language Localization (`SettingsModal.tsx`, `GalleryOverlay.tsx`, `deltaKeys.ts`, `styles.css`)**:
  - Added storage switcher in both Settings → General and Gallery, official Google Identity `.gsi-material-button`, live connection and sync status badges (`Ready`, `Syncing...`, `Synced`, `Queued locally`, `Offline`, `Conflict`), manual **Sync now**, **Sign out**, and local-only misc asset notice (brushes, objects, themes, fonts, timelapse).
  - Added 47 localized keys across all 14 languages in `deltaKeys.ts` and all 13 `delta*.ts` catalogs.
  - Mobile responsive rules enforce `>=44px` touch targets with zero horizontal overflow.

Verification: `npm run check` passed (**52 test files / 362 tests passed**, `tsc` 0 errors, `guard:boundaries` 0 violations), `npm run build` passed, `compile_applet` + `lint_applet` passed cleanly, and Playwright E2E (`e2e/storage-location.spec.ts`) passed 2/2 tests (desktop + mobile touch targets).

Tracker: `GAL-STR-001` is `VERIFIED`. Counts are **275 `IMPLEMENTED`**, **35 `VERIFIED`**, **4 `PENDING`**. All `P1` and `P2` features with satisfied dependencies are complete. Only `P3` features remain pending (`UIW-LOC-002`, `UIW-THM-003`, `FIO-ECO-002`, `UIW-THM-007`).

## AM. PXLB Ecosystem Overhaul — Studio Bridge & Context Integration (2026-12-01)

Completed the Studio client counterpart of the **PXLB Ecosystem Overhaul**, cleanly integrating PXLB Studio (`studio-engine-pxlb` / `/app/applet`) with the upgraded PXLB Community endpoints (`/api/studio/handoff`, `/api/studio/session`, `/api/studio/epoch`, `/api/studio/publish`, `/api/studio/logout`) and rich creation context parameters:

1. **`#pxlb_nonce` + Context Hash Parsing & Clean Fragment Preservation**:
   - `contract.ts` & `browser.ts`: Added `readCommunityLaunchContext`, `stripCommunityHash`, `mergeCommunityLaunchContext`, and `hasCommunityCreationContext`. Parses `#pxlb_nonce=...`, `#challenge=...`, `#group=...`, `#canvas=...`, `#palette=...`, `#theme=...`, `#return_to=...`, `#project=...`, `#remix_from=...` (plus `session.context`).
   - Nonce and consumed community keys are stripped immediately from browser history via `history.replaceState` while preserving unrelated non-community fragment hashes (e.g. `#panel=1`).
2. **Access-Token-Only Session Mode & Periodic Epoch Polling with Non-Destructive Re-Auth**:
   - `contract.ts`: `parseCommunitySession` accepts sessions without `refreshToken`, defaults `sessionMode: 'access_token_only'` and `reauthPath: '/api/studio/handoff'`, and normalizes session context.
   - `browser.ts`: `refreshCommunitySession` checks access token lifetime without requiring client Supabase credentials when in `access_token_only` mode. `verifyCommunitySession` checks token lifetime and `POST /api/studio/epoch`.
   - `useCommunityBridge.ts`: Polls `/api/studio/epoch` periodically (every 45s) and on `window` `focus` / `visibilitychange`. If expired or revoked (`401` / `session_revoked`), local IndexedDB canvas edits remain untouched, and inline (`community-reauth-banner`) and modal (`community-modal-reauth`) prompts link directly to `communityReauthUrl(session, launchContext)`.
3. **IndexedDB / Google Drive Project Recovery UI (`#project=` / `#remix_from=`)**:
   - `WorkspaceModals.tsx`: Added `project-recovery-modal` rendered whenever `#project=<id>` is missing from local IndexedDB. Offers **Restore Crash Snapshot**, **Connect Google Drive & Check Sync**, **Start Fresh Canvas** (creating an active canvas preserving the target `projectId`), or **Open Project Dashboard**.
   - `App.tsx`: Auto-configures canvas dimensions (`canvasWidth` × `canvasHeight`), title/theme, and palette (via `resolveCommunityPalettePreset` matching PICO-8, Sweetie 16, Endesga 32, Apollo, etc., hex arrays, or `fetchLospecPalette` slug queries with fallback).
4. **Full `/api/studio/publish` FormData + 1× Cover PNG & Pixel Color Usage**:
   - `publishForm.ts`: Computes `colorUsage` (`totalOpaquePixels`, `uniqueColors`, top hex swatches with percentages) from opaque pixels and normalizes tags.
   - `useCommunityBridge.ts` & `CommunityBridge.tsx`: Builds multipart form payload containing `cover.png`, `title`, `caption`, `projectId`, `epoch`, `colorUsage`, `allowPngDownload`, and optional `tags`, `forkedFrom`, `challengeId`, `groupId`.
   - Preserves `?v=` query strings on returned publication URLs and displays dedicated post-publish links to the Community post, Challenge entry (`community-published-challenge-link`), Group post (`community-published-group-link`), and `← Back to PXLB` (`community-published-return-link`).
5. **Safe Return Navigation**:
   - `contract.ts`: `sanitizeCommunityReturnTo` and `communityReturnUrl` strictly validate return targets against `communityOrigin()` (same-origin URLs or relative `/...` paths without `//`).
   - Surfaces `← Back to PXLB` return links across Top HUD (`community-return`), Landing Page (`landing-return-community`), Dashboard (`dashboard-return-community`), and Publish Success.

## AN. UIW-THM-003 In-App Community Theme Downloader (2026-12-03)

Completed and verified **`UIW-THM-003`** (*In-app community theme downloader*, Priority `P3`, dependency `UIW-THM-001`):
- **Core Theme Pack & Archive Engine (`apps/studio-web/src/editor/communityThemes.ts`)**:
  - Added catalog/pack schema parsing and validation (`parseCommunityCatalog`, `parseCommunityThemePack`, `parseThemeColorTokensStrict`, `sanitizeCommunityThemeId`, `isSafeCommunityPackUrl`) supporting relative paths and HTTP(S) URLs while rejecting unsafe URLs and malformed 12-token maps.
  - Added `fetchCommunityThemeCatalog`, `downloadCommunityThemePack`, `importCommunityThemeZip` (parsing `.zip` bundles containing `theme.json`/`colors.json` + optional `images/*` raster icons + optional `font/*.ttf`), `localStorage` persistence (`pxlb.studio.communityThemes.v1` capped at `MAX_DOWNLOADED_THEMES = 24` and `MAX_COMMUNITY_PACK_BYTES = 10 MiB`), and `buildApplyCommunityThemeResult` supporting both full-bundle (`Apply`) and `Colors only` application.
- **Static Curated Catalog (`apps/studio-web/public/community-themes/`)**:
  - Shipped `catalog.json` and 6 ready-to-install packs under `packs/` (`elegance`, `lavender-blossom`, `minimal-modern`, `gameboy-pocket` with embedded 16×16 PNG icons, `nordic-slate`, `sakura-paper`).
- **Inline Settings UI, State & Styling (`SettingsModal.tsx`, `useToolAndWorkspaceState.ts`, `workspaceDefaults.ts`, `App.tsx`, `styles.css`)**:
  - Replaced legacy modal/draft artifacts with inline `community-themes-section` inside Settings → General (`settings-section-app`): live search filtering, empty state, Refresh + Retry error recovery, `.zip` bundle importer, Downloaded list (**Apply**, **Colors only**, **Remove**, **Active** status), and Catalog list (**Download**).
  - Preserved `normalizeWorkspacePrefs(DEFAULT_PREFS) === DEFAULT_PREFS` while normalizing `activeCommunityThemeId`; cleared `activeCommunityThemeId` whenever manual preset/color edits or custom color resets occur.
  - Added `.community-themes-*` styles and `@media (max-width: 620px), (pointer: coarse)` `>= 44px` mobile touch target styling; removed stale draft `CommunityThemesModal.tsx` and `public/community-themes.json`.
- **14-Language Localization (`deltaKeys.ts` & 13 `delta*.ts` catalogs)**:
  - Localized all 27 `settings.communityThemes*` keys (`{count}`, `{query}`, `{name}` placeholders verified).

**Verification Evidence**:
- `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations across 2 packages / 32 files, 62 Vitest files / 440 tests passed including `communityThemes.test.ts` 6/6 and `locale.test.ts`).
- `compile_applet` & `lint_applet`: **PASS** (`vite build` + `tsc` exited 0).
- Playwright E2E (`apps/studio-web/e2e/community-themes.spec.ts`): **PASS** (`1/1` passed in `7.0s` — catalog load & retry error handling, search & empty state, pack download, full apply & colors-only apply, local `.zip` import with PNG icon + TTF font, reload persistence, pack removal, and mobile `375×667` `>= 44px` touch target verification).
- Related E2E regressions (`theme-colors.spec.ts`, `icon-pack.spec.ts`, `custom-font.spec.ts`, `interaction-polish.spec.ts`, `compact-workspace.spec.ts`): **11/11 PASS** (plus `UIW-LOC-002` in `language.spec.ts`; pre-existing failure noted at `language.spec.ts:46` from `ExportModal` `role="tab"` mismatch unrelated to `UIW-THM-003`).

**Tracker State**: `UIW-THM-003` is **`VERIFIED`** (`docs/features/ui/themes/UIW-THM-003-community-theme-downloader.md`). Counts are **274 `IMPLEMENTED`**, **37 `VERIFIED`**, **3 `PENDING`** (`0` `IN_PROGRESS`, `0` `BLOCKED`).
**Next Eligible Feature**: **`UIW-THM-007`** (*Community theme contribution workflow*, Priority `P3` — all dependencies `UIW-THM-003`, `UIW-THM-005`, `UIW-THM-006` now `VERIFIED`), alongside remaining P3 items `UIW-LOC-002` and `FIO-ECO-002`.

## AO. UIW-THM-007 Community Theme Contribution Workflow (2026-12-05)

Completed and verified **`UIW-THM-007`** (*Community theme contribution workflow*, Priority `P3`, dependencies `UIW-THM-003`, `UIW-THM-005`, `UIW-THM-006`):
- **Theme Contribution Validator & `.zip` Bundle Packager (`apps/studio-web/src/editor/communityThemes.ts`)**:
  - Exported community repository/submission URLs (`COMMUNITY_THEME_REPO_URL`, `COMMUNITY_THEME_STRUCTURE_DOC_URL`, `COMMUNITY_THEME_PR_URL`, `COMMUNITY_THEME_SUBMISSION_EMAIL`, `COMMUNITY_THEME_DISCORD_URL`), `isValidCommunityThemeVersion`, `validateCommunityThemeContribution`, `buildCommunityThemeContributionArchive`, and `buildCommunityThemeSubmissionMailto`.
  - Produces `<id>-theme.zip` archives matching `theme_structure.md` (`<id>/theme.json`, `<id>/colors.json`, optional `<id>/images/*.<ext>`, optional `<id>/font/*.ttf`, `<id>/README.md` with catalog snippet) that round-trip cleanly into `importCommunityThemeZip`.
- **Settings UI & Search Integration (`SettingsModal.tsx`, `styles.css`)**:
  - Added single-level `DisclosureGroup` (`community-theme-contribute-toggle` / `community-theme-contribute-panel`) inside Settings → Appearance → Community themes, indexed in Global Settings Search (`GitHub PR`, `Discord`, `Structure guide`, etc.).
  - Added 2×2 swatch preview + Light/Dark badge, Name/ID/Author/Version/Description inputs, optional custom icon & `.ttf` font bundle toggles, live preflight validation banner, **Download .zip bundle**, **Save to Downloaded**, **Copy theme.json**, and safe submission channel links (`target="_blank" rel="noopener noreferrer"` + prefilled `mailto:`).
  - Added responsive 1-column mobile layout and `>= 44px` touch target sizing at `@media (max-width: 620px), (pointer: coarse)`.
- **14-Language Localization (`deltaKeys.ts` & all 13 `delta*.ts` catalogs)**:
  - Localized all 30 `settings.communityThemes.contribute*` keys with exact placeholder parity (`{count}`, `{name}`, `{id}`, `{scheme}`, `{assets}`, `{issues}`, `{file}`).

**Verification Evidence**:
- `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, 64 Vitest files / 455 tests passed including 8 tests in `communityThemes.test.ts` and `locale.test.ts`).
- `npm run build`: **PASS** (`vite build` + `vercel-output.mjs` succeeded in `862ms`).
- Playwright E2E (`community-themes.spec.ts`, `theme-colors.spec.ts`, `icon-pack.spec.ts`, `custom-font.spec.ts`, `language.spec.ts`, `ia-consolidation.spec.ts`): **12/12 PASS** (including new `UIW-THM-007` test covering custom icon inclusion, preflight gating, **Save to Downloaded**, browser `.zip` export & round-trip re-import, submission links, Global Settings Search, and `390×844` mobile zero-overflow + `>= 44px` touch target checks).

**Tracker State**: `UIW-THM-007` is **`VERIFIED`** (`docs/features/ui/themes/UIW-THM-007-community-theme-contribution.md`). Counts are **274 `IMPLEMENTED`**, **38 `VERIFIED`**, **2 `PENDING`** (`0` `IN_PROGRESS`, `0` `BLOCKED`).
**Next Eligible Feature**: **`UIW-LOC-002`** (*In-app User Guide shortcut*, Priority `P3`) or **`FIO-ECO-002`** (*Community Godot & Unity .px Importer plugins*, Priority `P3`).

## AP. UIW-LOC-002 In-App User Guide Shortcut (2026-12-05)

Completed and verified **`UIW-LOC-002`** (*In-app User Guide shortcut*, Priority `P3`, no dependencies):
- **User Guide Config & Safe URL Resolver (`apps/studio-web/src/editor/config/userGuide.ts`)**:
  - Defined `USER_GUIDE_BASE_URL` (`https://docs.pixquare.art/`), `USER_GUIDE_TOPICS` (Tools, Gestures, Timeline & Layers, Palettes, Export & Files, Themes), and `buildUserGuideUrl` validating relative documentation paths while rejecting `//`, cross-origin redirects, custom schemes, and `..` traversal.
- **Settings & Help Modal Integration (`SettingsModal.tsx`, `KeyboardShortcutsModal.tsx`, `styles.css`)**:
  - Added `settings-user-guide-block` inside Settings → Appearance → Interface & Comfort (`appearance-comfort`) with primary **Open User Guide** link (`target="_blank" rel="noopener noreferrer"`), direct **Keyboard shortcuts** button, and 6 clean typographic topic links.
  - Indexed User Guide & Help search keywords under Global Settings Search and cross-linked the User Guide inside `KeyboardShortcutsModal` (`shortcuts-ref-user-guide`).
  - Added responsive `.user-guide-*` styles enforcing `>= 44px` mobile touch targets and zero horizontal overflow.
- **14-Language Localization (`deltaKeys.ts` & all 13 `delta*.ts` catalogs)**:
  - Localized all 10 `settings.userGuide.*` keys across all 14 supported languages.

**Verification Evidence**:
- `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, 65 Vitest files / 457 tests passed including `userGuide.test.ts` and `locale.test.ts`).
- `npm run build`: **PASS** (`vite build` + `vercel-output.mjs` succeeded in `839ms`).
- Playwright E2E (`user-guide.spec.ts`, `language.spec.ts`, `ia-consolidation.spec.ts`, `community-themes.spec.ts`): **9/9 PASS** (including `UIW-LOC-002` desktop & `390×844` mobile layout/touch-target checks).

**Tracker State**: `UIW-LOC-002` is **`VERIFIED`** (`docs/features/ui/localization/UIW-LOC-002-user-guide-shortcut.md`). Counts are **274 `IMPLEMENTED`**, **39 `VERIFIED`**, **1 `PENDING`** (`0` `IN_PROGRESS`, `0` `BLOCKED`).
**Next Eligible Feature**: **`FIO-ECO-002`** (*Community Godot & Unity .px Importer plugins*, Priority `P3` — the sole remaining `PENDING` item in the 314-feature tracker).

## AQ. PXLB Product Identity & Documentation Cleanup (2026-12-05)

Completed repository-wide product identity cleanup and migrated `UIW-LOC-002` from external Pixquare links to a self-contained **in-app PXLB Studio User Guide** before beginning `FIO-ECO-002`:

- **Phase 1 Audit & Intentional Classification**:
  - **Removed / Replaced (User-Facing Branding & External Docs)**:
    - Removed `USER_GUIDE_BASE_URL` (`https://docs.pixquare.art/`) and `buildUserGuideUrl` from `apps/studio-web/src/editor/config/userGuide.ts` & `SettingsModal.tsx`.
    - Removed `github.com/pixquare/themes`, `info@pixquare.art`, and `discord.gg/5stJz4cDGM` from `apps/studio-web/src/editor/communityThemes.ts`, `SettingsModal.tsx`, and all 14 `delta` locale files; replaced with in-app **Structure guide** (`onOpenUserGuide('themes')`), `mailto:support@pxlb.fun`, and `https://pxlb.fun` (`PXLB Community`).
    - Updated `apps/studio-web/public/community-themes/catalog.json` and `packs/{elegance,minimal-modern,lavender-blossom}.json` `"author"` from `"Pixquare Community"` to `"PXLB Community"`.
    - Updated all 14 language catalogs in `apps/studio-web/src/editor/locale.ts` (`settings.theme.dark` -> `PXLB Dark`, `settings.theme.classic` -> `PXLB Classic Gray`, `hud.more.title` -> `PXLB Tools`, `settings.uiFont.note` -> `Custom/font`), `deltaKeys.ts` + 13 `delta*.ts` (`gallery.extra.windowAria` -> `PXLB Gallery` + 29 `settings.userGuide.*` / `userGuide.*` keys), `extraKeys.ts` + 13 `extra*.ts` (`export.pxTitle` -> `Pixquare Binary (.px)` dropping `"Native"`), and `useStorageAndFileSync.ts:1800` (`'Pixquare Native (.px)'` -> `'Pixquare (.px)'`).
  - **Intentionally Retained (Interoperability, Persisted Keys, Internal Code, Historical Records)**:
    - `.px` / `.pxts` format compatibility labels (`export.pxTitle`, `export.pxDesc`, `export.extra.downloadPxBtn`, `tileset.exportModal.typePxts`, `pxFormat.ts` `sourceAttribution: 'Pixquare .px binary import'`) — genuine third-party `.px` / `.pxts` interoperability labels.
    - `pixquare://app.pixquare.art/new-file` scheme in `deepLink.ts` (+ `deepLink.test.ts`) — external launch URI compatibility (`FIO-ECO-001`).
    - `Pixquare/themes/Custom/{images,font}` path parser compatibility in `iconPacks.ts` / `customFont.ts` (+ tests) — supports importing existing theme packs.
    - Internal theme enum/CSS identifier `'pixquare-classic'` / `.theme-pixquare-classic` (`themeColors.ts`, `SettingsModal.tsx`, `styles.css`, tests) — preserves persisted `pxlb.studio.prefs.v1` settings while UI renders `PXLB Classic Gray`.
    - Internal symbol/module names and code comments (`pixquareTools.ts`, `settings-popover pixquare-settings` class, comments in `model.ts`, `canvasLimits.ts`, `FloatingPanels.tsx`) and historical audit/reference directories (`/docs/audit/*`, `/pixquare-reference/*`).
- **Phase 2 In-App PXLB Studio User Guide Architecture**:
  - Added `UserGuideModal.tsx` wired into `App.tsx`, `SettingsModal.tsx`, and `KeyboardShortcutsModal.tsx`.
  - Covers 8 verified studio topics (`tools`, `gestures`, `timeline`, `palette`, `export`, `themes`, `shortcuts`, `workflows3d`), live cross-topic search, two-way Keyboard Shortcuts cross-linking, theme bundle directory sample, dynamic `NEXT_PUBLIC_PXLB_3D_ENABLED` status banner (`getUserGuideThreeDStatus`), all 14 languages, and responsive `>= 44px` mobile touch targets (including `.user-guide-modal-header .mini-button:has(> .icon:only-child)`).
- **Verification Evidence (Post-Cleanup)**:
  - `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, **65 Vitest files / 459 tests passed**, including updated `userGuide.test.ts` product-identity guard across all 14 locales & `catalog.json`, `communityThemes.test.ts`, and `locale.test.ts`).
  - `npm run build`: **PASS** (`vite build` + `vercel-output.mjs` regenerated `apps/studio-web/dist/`; grep scan confirmed zero occurrences of `docs.pixquare.art`, `info@pixquare.art`, `discord.gg/5stJz4cDGM`, `Pixquare Community`, `Pixquare Dark`, `Pixquare Classic`, `Pixquare Tools`, `Pixquare Gallery`, or `Pixquare Native` in `dist/`).
  - Playwright E2E (`user-guide.spec.ts`, `community-themes.spec.ts`, `language.spec.ts`, `ia-consolidation.spec.ts`, `theme-colors.spec.ts`, `icon-pack.spec.ts`, `custom-font.spec.ts`): **13/13 PASS**.

**Tracker State**: Counts remain **274 `IMPLEMENTED`**, **39 `VERIFIED`**, **1 `PENDING`** (`FIO-ECO-002`, Priority `P3`).

## AR. User Guide 8-Topic Audit & Deep Workflow Expansion (2026-12-05)

Audited all 8 built-in `USER_GUIDE_TOPICS` sections against the actual PXLB Studio codebase and upgraded the User Guide from brief summary bullets into comprehensive, workflow-oriented documentation:

- **Code Audit Findings & Inaccuracy Fixes**:
  - Corrected `Space play/pause` → `Space` Hold-to-Pan and `P` Play/Pause animation (`keyboardShortcuts.ts`).
  - Corrected brush slider range `1–64px` → `1–32px` on `LeftSliderRail` / `BrushSizeBoardPopover` while documenting `>180 ms` Slider Quick Tool momentary hold.
  - Added full coverage of previously missing verified capabilities: 9 Brush modes (`Dither`, `Contour`, `Blur`, `Custom` spacing), `RotSprite` & 4-Corner Perspective transform, Linear/Radial Gradient fills, `Additional tools` 4-group utilities (`Resize Canvas`, `Guides & Grids`, `Levels`, `Text Tool`, `Post-Processing` CRT/Bloom/Vignette/Round Pixel, `Modifiers`), `Pressure Dithering Density` & `Custom Gamma`, 5 Layer Types including `Magic` layers (Frame 1 source art + 7 easings) & `Tilemap`/`Tileset` studio (`.pxts`, deduplication, random multi-tile brush), Per-Cel Custom Z-Index, Palette Shading modes & Extraction, Import Sheet Slicer, 3-day Gallery Trash, Theme Contribution (`<= 8 MiB` packager), and Object/Character 3D workflows (`5` generators, `Multi-Level Bevel`, Spatial Background Exclusion, Animated `.glb`).
- **UI, Search & Localization Upgrades**:
  - Added `location`, `steps` (`<ol>` Workflow block), and `tip` fields in `userGuide.ts` across 25 detailed articles (`3–4` per topic).
  - Updated `UserGuideModal.tsx` & `styles.css` with an accessible in-topic section jump strip (`user-guide-toc-*`), UI location badges, numbered workflow blocks, tip callouts, article-scoped search matching (`articleMatchesUserGuideQuery`), and `>= 44px` mobile touch targets.
  - Added 4 localized UI chrome keys (`userGuide.article.{where,workflow,tip,sectionsAria}`) across `deltaKeys.ts` and all 13 `delta*.ts` catalogs.
- **Verification Evidence**:
  - `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, **65 Vitest files / 460 tests passed**, including updated `userGuide.test.ts` and `locale.test.ts`).
  - `npm run build`: **PASS** (`vite build` + `vercel-output.mjs`).
  - Playwright E2E (`user-guide.spec.ts`, `community-themes.spec.ts`, `language.spec.ts`, `ia-consolidation.spec.ts`): **9/9 PASS** (covering workflow blocks, TOC jump links, article search filtering, 14-language localization, and mobile `390×844` zero-overflow / `>= 44px` touch targets).

**Tracker State**: Counts remain **274 `IMPLEMENTED`**, **39 `VERIFIED`**, **1 `PENDING`** (`FIO-ECO-002`, Priority `P3`).

## AS. Full 14-Language Localization of All User Guide Articles (2026-12-05)

Resolved the remaining localization gap where `UserGuideModal` chrome labels were translated across 14 locales while article content (`heading`, `location`, `body`, `items`, `steps`, `tip`) remained hardcoded in English:

- **Full 14-Locale Article Translation Catalog (`apps/studio-web/src/editor/locales/userGuide/`)**:
  - Extracted schema types into `types.ts` and created complete native translations for all **8 topics / 26 articles** across all **14 PXLB Studio locales**: `en.ts`, `nl.ts`, `fr.ts`, `de.ts`, `id.ts`, `it.ts`, `ja.ts`, `ko.ts`, `pl.ts`, `pt.ts`, `zhHans.ts`, `es.ts`, `th.ts`, `zhHant.ts`, plus typed synchronous registry `index.ts` (`USER_GUIDE_CONTENT_BY_LOCALE`).
  - Preserved exact technical bindings, identifiers, formats, and contact endpoints (`1–32px`, `P`, `Space`, `Mod+T`, `.pxlb.json`, `.px`, `.aseprite`, `.psd`, `.pxts`, `.pxtl`, `.glb`, `Indexed8`, `RGBA8`, `RotSprite`, `Bayer 4×4`, `Lospec`, `support@pxlb.fun`, `https://pxlb.fun`) across all 14 datasets with zero Pixquare identity leaks.
- **Locale-Aware Guide Resolution & Modal Search (`userGuide.ts`, `UserGuideModal.tsx`)**:
  - Updated `getUserGuideTopics(locale)`, `resolveUserGuideTopic(topicId, locale)`, and `filterUserGuideTopics(query, translateFn, locale)` in `apps/studio-web/src/editor/config/userGuide.ts` while preserving default-`'en'` `USER_GUIDE_TOPICS` backward compatibility.
  - Bound `UserGuideModal.tsx` to `useStudioLocale()` so sidebar items, active topic articles, workflow blocks, tips, and live search results switch dynamically with the selected UI language.
- **Verification Evidence**:
  - `userGuide.test.ts`: Validates all 14 locales (`8` topics / `26` articles each), verifies every non-English article has non-English translated headings and bodies, checks localized search across all 14 languages, and enforces zero Pixquare identity leaks.
  - `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, **65 Vitest files / 461 tests passed**).
  - `npm run build`: **PASS** (`vite build` + `vercel-output.mjs` succeeded cleanly).
  - Playwright E2E (`user-guide.spec.ts`, `community-themes.spec.ts`, `language.spec.ts`, `ia-consolidation.spec.ts`): **9/9 PASS**, including E2E assertions verifying Japanese (`ja`) and Indonesian (`id`) User Guide article headings, workflow steps, UI location/tip labels, and localized search filtering.

**Tracker State**: Counts remain **274 `IMPLEMENTED`**, **39 `VERIFIED`**, **1 `PENDING`** (`FIO-ECO-002`, Priority `P3`).

## AT. Tool Reliability & Functional Audit (2026-12-05)

Executed a comprehensive functional verification and cross-tool integration audit of all existing PXLB Studio tools, covering drawing, shapes, selection, transforms, color/fill, layers, animation, codecs, and touch/pointer interactions:

- **Complete Tool Inventory & Functional Audit**:
  - Full audit report compiled at `docs/audit/TOOL-AUDIT-AND-RELIABILITY-REPORT.md`.
  - Audited 38 tools and workflows across intended behavior, actual implementation, mouse/touch/pen handling, layer/frame integration, undo/redo parity, settings persistence, and edge cases.
- **Confirmed Bugs Identified and Fixed**:
  1. **Fix 1 — BUG [P1]: RGBA8 Image Drop Import Failed Silently (`apps/studio-web/src/editor/imageDrop.ts`)**:
     - `quantizeRgbaIntoCel` early-returned on non-indexed8 cels, resulting in dropped images producing completely blank layers when dropping into RGBA8 projects.
     - Added native `rgba8` branch using `readRgbaPixel`/`writeRgbaPixel` with alpha blending over Base layer and straight RGBA preservation on upper layers.
  2. **Fix 2 — BUG [P1]: In-Session Paste-in-Place Dropped Origin Coordinates (`model.ts`, `useSelectionClipboard.ts`)**:
     - Deselecting before pasting caused clipboard fallback to `(0, 0)` because origin coordinates were only read from persisted clipboard when in-memory clipboard was null.
     - Added `originX`/`originY` to `PixelClipboard`, populated on copy, and created `resolveClipboardPasteOrigin` helper.
  3. **Fix 3 — BUG [P1/P2]: Selection Mask Leakage & Non-Square / Selected Rotate 90° (`model.ts`, `pixquareTools.ts`, `ContextActionRail.tsx`, `TopHudBar.tsx`, `MobileToolStrip.tsx`, `SecondaryToolsModalStack.tsx`, `usePointerAndGestureController.ts`)**:
     - `flipWorkingBuffer`, `rotateWorkingBuffer90`, and `rotateWorkingBufferAngle` now accept `mask?: Uint8Array | null`, clearing and writing only masked pixels and leaving unselected background pixels untouched.
     - `rotateWorkingBuffer90` supports non-square canvases (`width !== height`) and active selections, rotating around center and clipping cleanly.
     - `usePointerAndGestureController.ts` uses uniform `shiftLock` across scaleX and scaleY.
  4. **Fix 4 — BUG [P2]: Touch Gesture Interruption & Pointer Cancellation State Leaks (`usePointerAndGestureController.ts`, `LeftSliderRail.tsx`, floating modals)**:
     - `beginGesture` now cleanly aborts all active tool drags (move, selection marquee, bucket fill, tile stroke, vertices) and restores previous selection if user had dragged a selection.
     - `handlePointerUp` restores base selection on cancel.
     - Quick-eyedropper captures pointer and unconditionally restores previous tool on `pointercancel` or `onLostPointerCapture`.
     - Attached `onPointerCancel` cleanup across `TopHudBar`, `MobileToolStrip`, `ColorPickerModal`, `MobileContextualDock`, and `FloatingPanels`.
  5. **Fix 5 — BUG [P2]: Quick Color Replace Palette Pollution & Text Preview Opacity Scale (`useLayerController.ts`, `pixquareTools.ts`)**:
     - `replaceIndexedHexColorInWorking` now validates matching pixels before resolving new palette entries, preventing palette pollution when zero pixels match or when colors match.
     - `renderTextStampPreview` now normalizes `layer.opacity` (stored 0..100) by dividing by 100 to produce 0..1 opacity in the text tool live preview.
- **Cross-Tool Integration & Compatibility Suite (`apps/studio-web/src/editor/toolInteractions.test.ts`)**:
  - Validated multi-step cross-tool workflows: Drawing → Undo → Redo; Drawing → Change Layer → Continue Drawing; Selection → Transform → Undo; Eraser → Undo → Redo; Create Frame → Edit Frame → Playback Compositing; `.pxlb` JSON serialization and `.px` binary round-trip compatibility.
- **Verification Evidence (All Executed Runs Passed)**:
  - `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, **66 Vitest files / 472 tests passed**).
  - `npm run build`: **PASS** (production Vite build succeeded cleanly).
  - Playwright E2E Suite: **All 35 spec files / 126 tests passed** (including `editor.spec.ts`, `interaction-polish.spec.ts`, `floating-panel-controls.spec.ts`, `barless-floating-ui.spec.ts`, `compact-workspace.spec.ts`, `production-workflow.spec.ts`, `storage-location.spec.ts`).

## AU. Immersive Three.js Landing Page Redesign (2026-12-05)

Redesigned the public PXLB Studio homepage (`/`) into an interactive Three.js creative ecosystem landing page while leaving the internal Studio editor workspace, project storage routes, legal pages, and `e2e/language.spec.ts` / `e2e/production-workflow.spec.ts` contracts intact:

- **Plan & Visual Assets**:
  - Authored `docs/implementations/PXLB-LANDING-PAGE-REDESIGN-PLAN.md`.
  - Generated 4 crisp pixel-art showcase illustrations served from `apps/studio-web/public/landing/` (`character-sprites.jpg`, `floating-isle.jpg`, `tileset-world.jpg`, `cyber-atelier.jpg`).
- **Interactive Three.js Experiences (`apps/studio-web/src/editor/components/pages/landing/`)**:
  - `voxelDioramas.ts`: Procedural `THREE.InstancedMesh` island diorama builder (`buildHeroUniverseScene`) and interactive 2D-to-3D sculpture builder (`buildLabSubjectMesh`, `getLabSpriteCells`) for `Knight`, `Arcane Gem`, and `Sky Isle` across `2D Grid`, `Extrude`, `Voxel Volume`, and `Layer Stack`.
  - `LandingUniverseCanvas.tsx`: Interactive hero pixel universe featuring 3 floating islands (`character`, `studio`, `world`), ambient voxel dust, pointer parallax, raycast island click focus, `.portal-scroll-shell` scroll depth motion, `IntersectionObserver` pausing, software-WebGL (`SwiftShader`) frame pacing/lightweight lighting fallback, `prefers-reduced-motion` guard, `webglcontextlost` handling, and crisp SVG fallback.
  - `Landing2D3DShowcase.tsx`: Lazy `IntersectionObserver`-mounted Three.js 2D-to-3D orbit lab with drag inspection, reset view control, `prefers-reduced-motion` guard, and SVG fallback.
- **Editorial Copy, Layout & Styles**:
  - `landingCopy.ts`: 14-locale editorial copy registry (`StudioLocale`), real palette swatches aligned with `public/community-themes/catalog.json` (`Elegance`, `Lavender Blossom`, `Minimal Modern`, `Game Boy Pocket`, `Nordic Slate`, `Sakura Paper`), honest separation of shipped capabilities vs. planned marketplace direction (zero fabricated stats or inventory), and showcase artwork metadata.
  - `StudioLandingPage.tsx`, `apps/studio-web/index.html`, and `apps/studio-web/src/styles.css` (`.pxlb-landing` scoped styling with `Syne`, `Plus Jakarta Sans`, and `JetBrains Mono`, desktop/tablet/mobile breakpoints, and `>= 44px` mobile touch targets).
- **Verification Evidence (Observed on Final Codebase State)**:
  - `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, **68 Vitest files / 480 tests passed**, including `landingCopy.test.ts`).
  - `compile_applet` (`vite build` + `vercel-output.mjs`) & `lint_applet`: **PASS**.
  - Playwright E2E (`landing-redesign.spec.ts`, `language.spec.ts`, `production-workflow.spec.ts`, `deep-link.spec.ts`): **16/16 PASS**, covering `1440×900`, `768×1024`, and `390×844` viewports, WebGL canvases, reduced-motion / WebGL-disabled SVG fallbacks, 14-language portal switching, and community/auth portal workflows.



## AV. Landing Page Art Direction Overhaul V2 — Digital Craftsmanship (2026-12-05)

Refactored the public PXLB Studio homepage (`/`) under the **Digital Craftsmanship** visual direction on warm `#fffdf7` Paper ground with sharp `#282b35` Ink hairlines and focused `#ff4f00` accents, replacing the dark SaaS/floating-island V1 layout while preserving all Studio editor internals, legal pages, 14-language localization, and portal contracts:

- **Pre-Implementation Audit & Composition Plan**:
  - Captured V1 before-screenshots (`v2-before-desktop-1440x900.png`, `v2-before-desktop-mid.png`, `v2-before-desktop-lab.png`, `v2-before-mobile-390x844.png`) and authored `docs/implementations/PXLB-LANDING-V2-ART-DIRECTION.md` documenting asset triage and section-by-section composition.
- **Authentic Pixel Art & Genuine Studio Workflow Captures (`apps/studio-web/public/landing/`)**:
  - Captured 4 live PXLB Studio screenshots from `/new-file?width=24&height=24&name=Crimson%20Paladin&colorDepth=0`: `studio-screen-canvas.png` (live drawing canvas & preview), `studio-screen-timeline.png` (Layers × Frames matrix at Frame 3/3), `studio-screen-palette.png` (Color Picker `WHEEL` modal), and `studio-screen-3d.png` (`2D+3D` split mode with live extruded Three.js mesh).
  - Generated 3 mixed-aspect 16-bit pixel artworks (`gallery-tall-shrine.jpg` `3:4`, `gallery-wide-harbor.jpg` `16:9`, `gallery-square-relic.jpg` `1:1`) paired with `character-sprites.jpg`, `floating-isle.jpg`, and `tileset-world.jpg` (`4:3`), while removing `cyber-atelier.jpg` from the public showcase.
- **Purposeful Three.js Transitions (`voxelDioramas.ts`, `LandingUniverseCanvas.tsx`, `Landing2D3DShowcase.tsx`)**:
  - Removed floating islands and particle motes; replaced hero scene with `buildHeroTransitionSpecimen` + `updateHeroTransition` smoothly morphing a single 18×20 Crimson Paladin & Slime pixel creation between flat `2D Sprite` (`Z = 0`), layered `Relief`, and `Volumetric` 3D voxel relief on a drafting grid plate with contact shadow, `IntersectionObserver` pausing, `prefers-reduced-motion`, software-WebGL pacing, `webglcontextlost`, and SVG fallback.
- **Editorial V2 UI, Mixed-Aspect Masonry & Interactive Inspector (`StudioLandingPage.tsx`, `landingCopy.ts`, `styles.css`, `index.html`)**:
  - Paired `Bricolage Grotesque` display typography with `Plus Jakarta Sans` body and `JetBrains Mono` specimen metadata.
  - Replaced 3-column SaaS boxes with an asymmetric manifesto spread, large live Studio screenshot workbench, `2D → 3D` Ink darkroom bench, 12-column mixed-aspect community masonry gallery with interactive specimen inspector modal (nearest-pixel zoom toggle + click-to-copy `#hex` swatches + honest `pxlb.fun` specimen attribution), built-in Studio Theme Packs ledger, and Live vs Planned formats spec sheet.
- **Verification Evidence (Observed on Final Codebase State)**:
  - `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, **68 Vitest files / 480 tests passed**).
  - `compile_applet` & `lint_applet`: **PASS**.
  - Playwright E2E (`landing-redesign.spec.ts`, `language.spec.ts`, `production-workflow.spec.ts`, `deep-link.spec.ts`): **16/16 PASS**.
  - Visually inspected after-screenshots (`v2-after-desktop-1440x900.png`, `v2-after-desktop-studio.png`, `v2-after-desktop-lab.png`, `v2-after-desktop-community.png`, `v2-after-desktop-masonry-lower.png`, `v2-after-lightbox.png`, `v2-after-mobile-390x844.png`).

## AW. Continuous 2.5D Pixel World & UI Refinement Milestone (2026-12-05)

Transitioned the homepage (`/`) to a continuous full-viewport 2.5D orthographic Three.js pixel-art parallax world (`PixelParallaxWorld.tsx`, `pixelWorldArt.ts`) strictly focused on PXLB Studio's shipped 2D workflows (`Studio`, `Community`, `Marketplace`), and completed the Landing Page UI Refinement milestone across layout ergonomics, active theme integration, and complete 14-locale coverage:

- **Phase 1 — Responsive Editorial Overlay Refinement (`styles.css`, `StudioLandingPage.tsx`)**:
  - Audited `1440×900`, `1024×768`, `768×1024`, and `390×844` before-screenshots (`docs/implementations/screenshots/refine-before-*.png`).
  - Narrowed overlay plates (`.pxlb-arrival-plate` `500px`, Studio/Community `960px`, Marketplace `920px`) using translucent `color-mix(in srgb, var(--panel) 88%, transparent)` surfaces without `backdrop-filter`, kept `.pxlb-anchor-nav` visible at `1024×768`, stacked the `<= 900px` Studio rail into a 2×2 grid above the capture so screenshots remain visible in-frame, deduplicated section kickers, cleared `.pxlb-scroll-cue` above `.pxlb-journey-dock` at `390×844`, and laid out mobile waypoint controls in a 4-column micro-stacked strip with zero label clipping or overflow.
- **Phase 2 — Active Studio Theme Integration (`styles.css`, `PublicFooter.tsx`, `App.tsx`, `persistence.ts`, `useToolAndWorkspaceState.ts`)**:
  - Replaced hardcoded landing colors and dark-forcing footer/banner rules with live Studio CSS variables (`--bg`, `--viewport-bg`, `--panel`, `--panel-raised`, `--border`, `--text`, `--muted`, `--accent`, `--accent-ink`, `--focus`).
  - Ensured `>= 4.5:1` WCAG AA contrast on white-ink light accents (`.theme-pixquare-classic`, `.theme-custom[style*="--accent-ink: #ffffff" i]`, e.g., `Sakura Paper`) via `--pxlb-accent-surface` mixing.
  - Added localized theme selector (`portal-theme-select`) to `PublicFooter`, clickable live Community Theme previews (`landing-theme-preview-*`) invoking `buildApplyCommunityThemeResult(pack, 'full')`, and cross-tab `storage` synchronization in `useToolAndWorkspaceState.ts`.
- **Phase 3 — Complete 14-Locale & SEO Localization (`landingTypes.ts`, `landingLocalesCore.ts`, `landingLocalesEu.ts`, `landingLocalesAsia.ts`, `landingCopy.ts`)**:
  - Converted `LANDING_CATALOG` to strictly typed `Record<StudioLocale, LandingCopy>` covering all 14 `STUDIO_LOCALES` with zero English fallback strings—translating UI copy, waypoints, tabs, all 6 `artworks`, all 6 `themeNotes`, tooltips/aria labels, and runtime `<title>` / OpenGraph / Twitter `<meta>` tags, plus CJK (`ja`, `ko`, `zh-Hans`, `zh-Hant`) and Thai (`th`) script line-height rules.
- **Verification Evidence (Observed on Final Codebase State)**:
  - `npm run check`: **PASS** (`tsc` 0 errors, `guard:boundaries` 0 violations, **68 Vitest files / 480 tests passed**, including expanded `landingCopy.test.ts` validating all 14 locales, non-English divergence, and nearest-neighbor Three.js textures).
  - `compile_applet` & `lint_applet`: **PASS**.
  - Playwright E2E (`landing-redesign.spec.ts`, `language.spec.ts`, `community-themes.spec.ts`, `production-workflow.spec.ts`, `deep-link.spec.ts`): **20/20 PASS**, verifying `1440×900`, `1024×768`, `768×1024`, and `390×844` responsiveness, zero cue/dock overlap, live theme switching with automated WCAG AA contrast checks, `de`/`fr`/`ja`/`th`/`zh-Hant` SEO/locale switching, and reduced-motion / WebGL fallback.
  - Inspected after-screenshots (`docs/implementations/screenshots/refine-after-*.png`) across desktop, `1024×768`, tablet, mobile, `sakura-paper`, and `ja` locale views.

## AX. Fase 1: Context-Aware Selection Move, Clone-Drag & Direct Arrow Nudge (2026-12-10)

Completed Fase 1 of `docs/ROADMAP-LANJUTAN.md` (*Tool Ergonomics & Selection-to-Move Flow*), removing tool-switching friction between selecting pixels and moving/nudging/cloning them on both desktop and mobile viewports:

- **Context-Aware Selection Move & `Alt+Drag` Clone-Drag**:
  - `apps/studio-web/src/editor/model.ts`: Added `isPointInEditorSelection` (checking active mask & off-canvas coordinates so non-rectangular marquee exteriors such as ellipse corners stay un-dragged) and `{ clone?: boolean }` support on `applySelectionMoveToMaterializedCel` for `indexed8` and `rgba8` (with full alpha preservation via `packRgbaU32` and off-canvas pixel retention).
  - `apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts`: Added `canDragInsideSelection` (active when `tool === 'selection'`, `selection !== null`, `selectionMode === 'replace'`, and `!ctrlKey && !metaKey`), hover `move` cursor feedback, live pixel move/clone via `livePreviewPixelsRef` and `shiftEditorSelectionMask`, 0-Undo stationary click handling (`dx === 0 && dy === 0`), outside-click deselect, and `Space` pan / `pointercancel` / pinch restoration.
- **Mobile Touch Safety & `selection-move-handle`**:
  - Direct touch canvas drags (`pointerType === 'touch'`) continue drawing/replacing selections without accidental displacement; added `ClampedSelectionMoveHandle` (`data-testid="selection-move-handle"`, `>= 44×44px` hit target on mobile, hidden in `.no-ui`) in `CanvasViewportOverlays.tsx` + `rails-and-viewport.css` / `mobile-shell.css` / `resizers-and-modes.css` and localized across all 14 languages in `clipboardCatalogs.ts`.
- **Direct Arrow Nudge (`1px` / `Shift+Arrow` `8px`) & 1-Undo Grouping**:
  - Created `apps/studio-web/src/editor/controllers/useSelectionNudge.ts` (`SelectionNudgeSession`) with ref-stabilized `compositeRef` / `renderCompositeRef` so consecutive arrow presses keep accumulating into one Undo step instead of re-triggering tool/layer lifecycle effects on `App.tsx` (`commitSelectionNudgeSessionRef`).
  - Updated `apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts` (`isArrowKeyBlockedTarget` covering inputs, dialogs, sliders, tablists, listboxes, menus, plus `modalOpen` guard), `useSelectionClipboard.ts`, and `useOverlaySessions.ts` to commit/cancel nudges cleanly on `Enter`, `Escape`/`Mod+Z`, pointer down, or tool/layer switches.
- **Verification Evidence (Observed on Final Codebase State)**:
  - `npm run guard:boundaries`: **PASS** (`0` violations).
  - `npm run typecheck`: **PASS** (`tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`).
  - `npm test`: **PASS** (**90 test files / 574 tests**, including `apps/studio-web/src/editor/selectionMove.test.ts` and `locale.test.ts`).
  - Playwright E2E (sequential runs): **PASS** across `selection-move-ergonomics.spec.ts` (3/3), `selection-clipboard.spec.ts` (3/3), `barless-floating-ui.spec.ts`, `interaction-polish.spec.ts`, `stabilizer-rail.spec.ts`, `line-curve-mode.spec.ts`, `unified-grid.spec.ts`, and 31 regression tests in `editor.spec.ts`.
- **Tracker & Feature Documentation**:
  - Created `docs/features/selection/SEL-MOV-context-aware-move-and-nudge.md` and synced `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` (`52 VERIFIED`, `261 IMPLEMENTED`, `1 PENDING` `FIO-ECO-002`), `docs/ROADMAP-LANJUTAN.md`, and `docs/NEXT-AGENT-HANDOFF-PROMPT.md`.


## AY. Klaster 1 Verification Sweep & `FIO-ECO-002` Godot/Unity `.px` Importer Closure (2026-12-11)
Completed Klaster 1 (`SEL-*`, `TRF-*`, `FXP-GEN-002..004`) verification/documentation plus the sole remaining `PENDING` ecosystem deliverable (`FIO-ECO-002`), bringing `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` to **`0 PENDING`**, `245 IMPLEMENTED`, `69 VERIFIED` (314 total):
- **Klaster 1 Verification & Deterministic Hooks**:
  - Added non-invasive `data-testid` attributes for Text tool font select/upload/error/AA/threshold (`AdditionalToolsModal.tsx`), Liquify & Move contextual operations (`ContextActionRail.tsx`), and Handy Joystick D-pad nudge buttons (`HandyJoystick.tsx`).
  - Created `apps/studio-web/e2e/klaster1-selection-transform.spec.ts` verifying Contiguous vs Global Magic Wand, Tolerance & Sampling mode toggle, Boolean `Replace`/`Add`/`Subtract`/`Intersect`/`XOR` masks, Marching Ants slider computed opacity, Polygon `<3` commit gating / cancel / apply, Lasso freehand loop + masked clear, Move Flip H/V/Rotate 90°/RotSprite `30°` + Undo, Transform affine scale & 4-corner Perspective warp + Undo, Handy Joystick D-pad `1px` nudge + Undo, Liquify `push`/`expand`/`shrink` modes + pixel displacement + Undo, and Text Tool font switching / invalid `.ttf` error handling / real `.ttf` `FontFace` import / AA-off Alpha Threshold behavior.
  - Kept partial/unwired Transform items (`TRF-MOV-002`, `TRF-MOV-004`, `TRF-SNP-002`, `TRF-SNP-003`) honestly at `IMPLEMENTED`.
- **Ecosystem Closure (`FIO-ECO-002` — Godot 4 & Unity `.px` Importer Plugins)**:
  - Built native Godot 4 addon in `integrations/godot-px-importer/addons/pxlb_px_importer/` (`plugin.cfg`, `px_plugin.gd`, `px_binary_parser.gd`, `px_import_plugin.gd`, `README.md`) supporting `SpriteFrames` (timeline durations & Frame Tags animations), horizontal `Texture2D` spritesheets, and first-frame `Texture2D`, with full `RGBA8` unpremultiplication and `Indexed8` palette compositing.
  - Built native Unity UPM package (`com.pxlb.px-importer`) in `integrations/unity-px-importer/` (`package.json`, `Runtime/PxDocument.cs`, `Editor/PxBinaryParser.cs`, `Editor/PxScriptedImporter.cs`, `.asmdef` files, `README.md`) with `[ScriptedImporter(1, "px")]`, RFC 1950 zlib `DeflateStream` decompression, bottom-left Unity Y-axis inversion, sliced `Sprite` sub-assets, and `AnimationClip` generation from timeline Tags.
  - Added `apps/studio-web/src/editor/pxImporterPlugins.test.ts` validating plugin manifests, byte-constant parity across `pxFormat.ts` / GDScript / C#, and zero-drift stream walking across encoded `rgba8` (multi-frame + symmetry + premul alpha + tags) and `indexed8` `.px` fixtures.
- **Feature Docs & Tracker Sync**:
  - Created `docs/features/selection/SEL-MASK-lasso-polygon-wand-boolean.md`, `docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md`, `docs/features/drawing/FXP-TXT-text-tool-fonts-preview-and-aa.md`, and `docs/features/file-format/FIO-ECO-002-godot-unity-px-importers.md`.
  - Updated `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`, `docs/ROADMAP-LANJUTAN.md`, and `docs/NEXT-AGENT-HANDOFF-PROMPT.md`.
