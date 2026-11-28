# Rencana Refactoring Arsitektur `apps/studio-web/src/App.tsx`

> **Status Dokumen:** Audit Arsitektur & Rencana Ekstraksi (Read-Only Planning Phase)  
> **Target Utama:** Mengubah `apps/studio-web/src/App.tsx` (9.459 baris / 355.905 byte) menjadi *thin entry point / orchestrator* tanpa mengubah perilaku editor, desain UI, maupun batas paket `@pxlb/document` dan `@pxlb/engine`.

---

## 1. Executive Summary

`apps/studio-web/src/App.tsx` telah berkembang menjadi file monolitik berukuran **9.459 baris** yang memusatkan hampir seluruh state runtime (~87 `useState`, ~54 `useRef`, ~67 `useEffect`), state machine pointer/touch/stylus, integrasi engine menggambar, operasi dokumen (layer, frame, cel, tag, palette, tileset), I/O file & storage, keyboard shortcuts, serta ~3.168 baris komposisi JSX langsung (`6290–9458`).

Di sisi lain, fondasi arsitektur sebenarnya sudah cukup matang:
- Core domain dan pixel engine telah terisolasi dengan baik di `packages/document` dan `packages/engine`, dijaga oleh boundary guard (`scripts/check-boundaries.mjs`).
- Sebagian besar komponen UI besar (`TimelinePanel`, `LayerDialogs`, `FloatingPanels`, `SettingsModal`, `ExportModal`, `ColorPickerModal`, `GalleryOverlay`, `TilesetPanel`, `AdditionalToolsModal`, `CanvasToolsDialogs`, dll.) dan utilitas domain (`model.ts`, `pixquareTools.ts`, `tileset.ts`, `export.ts`, `formats.ts`, `pxFormat.ts`, `render.ts`, `storage.ts`, `persistence.ts`, `history.ts`) sudah berada di `apps/studio-web/src/editor/`.
- **Tidak ada satu pun modul** di `editor/` yang mengimpor balik `App.tsx`, dan tidak ditemukan circular dependency di `editor/`.

Refactoring akan dilakukan secara bertahap dalam **6 Wave** yang diurutkan dari **coupling terendah & batas tanggung jawab paling jelas** (inline JSX subtrees + pure pixel/ops helpers + controller fitur terisolasi seperti playback, palette, symmetry, storage sync) menuju bagian berisiko tinggi (viewport zoom/pan, drawing stroke engine, dan unified pointer/gesture state machine).

---

## 2. Current Architecture

### Gambaran Struktur Workspace

| Layer | Lokasi | Peran Aktual | Batasan & Penjaga |
| :--- | :--- | :--- | :--- |
| **Core Document Model** | `packages/document/src/*` | Struktur dokumen immutable, layers, frames, cels, tags, guides, palette, tileset, validasi, linked cels | Dilarang mengimpor React, storage, atau browser globals (`scripts/check-boundaries.mjs`) |
| **Core Pixel Engine** | `packages/engine/src/*` | `WorkingPixelBuffer`, `ImmutablePixelBuffer`, `rgba8`/`indexed8` conversion, operasi region, transparency | Dilarang mengimpor React, storage, atau browser globals (`scripts/check-boundaries.mjs`) |
| **App Entry** | `apps/studio-web/src/main.tsx` (12L) | Mount React root (`<App />`) | — |
| **Orchestrator Monolit** | `apps/studio-web/src/App.tsx` (9.459L) | Seluruh state, refs, hooks, pointer/keyboard engine, command handlers, & top-level JSX | 72 `data-testid` terpasang langsung di JSX |
| **Editor Core/Utils** | `apps/studio-web/src/editor/*.ts` | Utilitas domain (`model.ts` 6.252L, `pixquareTools.ts` 2.269L, `tileset.ts` 1.110L, `formats.ts` 1.862L, `pxFormat.ts` 1.871L, `export.ts` 632L, `persistence.ts` 506L, `storage.ts` 403L, `render.ts` 271L, `imageDrop.ts` 163L, `referenceImport.ts` 93L, `history.ts` 66L) | Total `apps/studio-web/src` (dengan `icons.tsx` & tests): 38.226 baris |
| **Editor Components** | `apps/studio-web/src/editor/components/*.tsx` | 14 file komponen UI (modal, dock panel, floating panels, popover, bar) | Sebagian komponen sudah terpecah; beberapa masih oversized (`TimelinePanel`, `LayerDialogs`, `FloatingPanels`, `AdditionalToolsModal`) |

### Pola Arsitektur Saat Ini di `App.tsx`

1. **Single-Snapshot Immutable History:** State dokumen dibungkus dalam `EditorHistory` (`history.ts`) dan di-update via `commitDocument(nextSnapshot)` (`1217–1229`) dengan debounced auto-save ke `localStorage` recovery (`350ms`) dan IndexedDB (`900ms`) (`1232–1256`).
2. **State-Mirror Ref Pattern:** Karena handler pointer (`handlePointerDown`/`Move`/`Up`), `wheel`, `ResizeObserver`, dan keyboard global dipasang ke DOM atau membaca state mutakhir di tengah stroke/gesture tanpa re-attach listener, `App.tsx` memelihara ~38 ref cermin (`toolRef`, `zoomRef`, `panRef`, `historyRef`, `activeBrushSizeRef`, dll.) yang disinkronkan oleh puluhan `useEffect` (`873–923`).
3. **Imperative Session Refs + Direct Canvas/DOM Mutation:** Selama drag stroke, pan, pinch, dan move, `App.tsx` memutasi `WorkingPixelBuffer` di `strokeSessionRef` dan melakukan redraw langsung ke `<canvas>` (`drawEditorCanvas`) serta CSS `transform` di `surfaceRef` (`applySurfaceTransform`), lalu baru memanggil `commitDocument(...)` saat pointer release.

---

## 3. App.tsx Responsibility Inventory

Seluruh tanggung jawab di `apps/studio-web/src/App.tsx` (`1–9459`) terpetakan ke **14 kelompok tanggung jawab** berikut:

| # | Kelompok Tanggung Jawab | Rentang Baris | Fungsi & Variabel Penting | Dependensi Internal (`App.tsx`) | Dependensi Eksternal / Browser | Modul yang Sudah Digunakan |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Imports, Local Session Types, Pure Math Helpers & Static Config** | `1–524` | `StrokeSession`, `LineCurveSession`, `TransformSession`, `PanSession`, `GestureSession`, `fitZoom`, `distance`, `angleBetween`, `midpoint`, `TOOL_ICON_MAP`, `TOOL_LABELS`, `DEFAULT_PREFS` | — | React types | `@pxlb/document`, `@pxlb/engine`, 26 modul `./editor/*` |
| 2 | **State Management & State-Mirror Refs** | `526–940` | ~87 `useState` (`history`, tool/brush/dither/shading/selection/bucket/wand, viewport `zoom`/`pan`/`canvasRotation`, `prefs`, ~15 flags modal/panel, grids/guides, stabilizer/curve/polygon/liquify/rotAngle, presets/customBrushes/customObjects, tilemap state, `lineCurveSession`, `transformSession`, playback, symmetry, references, selection, 4 clipboards, `activeTagId`, `gestureConfig`), ~54 `useRef`, ~67 `useEffect` (sync refs, `localStorage` presets/prefs, reset polygon draft) | Hampir seluruh handler di bawahnya | `useState`, `useRef`, `useEffect`, `localStorage` | `createHistory`, `createEditorDocument`, `loadWorkspacePrefs`, `loadToolPresets`, `loadCustomBrushes`, `loadCustomObjects`, `loadPersistedClipboard` |
| 3 | **Viewport ResizeObserver, Derived Snapshot, Notifications & Tool/Color Switchers** | `959–1019` | `viewportSize` observer, `snapshot`, `documentModel`, `width`, `height`, stale `activeTagId` guard, `notify`, `selectColor`, `selectTool` | `toastTimerRef`, `polygonDraft`, `lineCurveSession`, `transformSession`, `selectionRef`, `activeTagId` | `ResizeObserver`, `window.setTimeout` | `isBaseLayer`, `commitPolygonSelection` / `cancelTransformSession` |
| 4 | **Canvas Compositing & Rendering** | `1021–1102` | `composite`, `previewComposite`, `getCanvasRenderOptions`, `renderCompositeToCanvas`, redraw `useEffect` | `documentModel`, `zoom`, `prefs`, grids/guides, `transformSession`, `lineCurveSession`, `strokePreviewRef` | `HTMLCanvasElement`, `CanvasRenderingContext2D` | `compositeWithOnionSkin`, `compositeDocument`, `applyPostProcessingPipeline`, `drawEditorCanvas` |
| 5 | **Animation Playback Engine** | `1104–1215` | Main timeline playback effect (`playing`, `activeTagId`, `forward`/`reverse`/`ping-pong`, `loopCount`, `animationSpeedMultiplier`), `PreviewWindow` playback effect (`previewPlaying`, `previewFrameIdx`) | `historyRef`, `commitDocument`, `setPlaying` | `window.setTimeout`, `window.clearTimeout` | `getAllFrameTags`, `setActiveFrame` |
| 6 | **History Commit, Undo/Redo & Debounced Persistence** | `941–958`, `1217–1266` | `initStudioStorage` mount effect, `commitDocument`, debounced `writeRecoverySnapshot` (350ms) & `saveProjectToStudioStorage` (900ms), `handleUndo`, `handleRedo` | `history`, `historyRef`, `polygonDraft`, `selection`, `prefs`, `strokePreviewRef` | `window.setTimeout` | `commitHistory`, `undoHistory`, `redoHistory`, `canUndo`, `canRedo`, `initStudioStorage`, `writeRecoverySnapshot`, `saveProjectToStudioStorage`, `clearRecoverySnapshot` |
| 7 | **Zoom, Pan & Viewport Transform** | `1268–1409` | `applySurfaceTransform`, `scheduleZoomPanSync`, `applyImmediateZoomPan`, `computeFitZoom`, initial fit `useEffect`, `zoomAt`, non-passive `wheel` listener | `viewportRef`, `surfaceRef`, `zoomRef`, `panRef`, `renderedZoomRef`, `canvasRotationRef`, `zoomSettleTimerRef` | `requestAnimationFrame`, DOM style `transform`, non-passive `wheel` event | `clampZoom`, `computeAnchoredZoomPan` |
| 8 | **Selection Clipboard, OS Clipboard & Polygon Selection** | `1411–1734` | `findActiveCel`, `writeRgbaToOsClipboard`, `pasteOsImageBlob`, `handleCopySelection`, `handleCutSelection`, `handleClearSelection`, `handlePasteSelection`, `handleSelectAllLayerContent`, `commitPolygonSelection`, `cancelPolygonSelection` | `documentModel`, `selection`, `pixelClipboard`, `polygonDraft`, `commitDocument`, `notify` | `navigator.clipboard`, `ClipboardItem`, `createImageBitmap`, offscreen `<canvas>` | `copySelectionFromWorking`, `clearSelectionInWorking`, `pasteClipboardIntoWorking`, `createSelectionMaskFromShape`, `buildEditorSelectionFromMask`, `combineEditorSelections`, `createLayerContentSelectionMask`, `materializeCelForCanvasEdit`, `syncLinkedCelBuffer` |
| 9 | **Global Keyboard Shortcuts & Window Paste** | `1736–1926` | Single `useEffect` (`paste`, `keydown`, `keyup`): `isTyping` guard, undo/redo, copy/cut/paste, `Ctrl+T` transform, `Enter`/`Escape` commit/cancel active sessions, `Tab` No-UI mode, `Space` pan, single-key tool & `[`/`]` brush size shortcuts | `selectionRef`, `lineCurveSessionRef`, `transformSessionRef`, `polygonDraftRef`, `spacePressedRef`, `selectTool`, `handleUndo`/`Redo`, `handleCopy`/`Cut`/`PasteSelection` | `window.addEventListener('keydown'|'keyup'|'paste')` | — |
| 10 | **Coordinate Mapping, Symmetry Paint, Bezier Curve & Transform Sessions** | `1928–2228` | `localPoint`, `canvasPoint`, `documentPoint`, `paintWithSymmetry`, `redrawLineCurveSession`, `commitLineCurveSession`, `cancelLineCurveSession`, `redrawTransformSession`, `updateTransformSession`, `enterTransformMode`, `commitTransformSession`, `cancelTransformSession` | `canvasRef`, `zoomRef`, `panRef`, `symmetryGroupsRef`, `lineCurveSessionRef`, `transformSessionRef`, `commitDocument` | `getBoundingClientRect` | `clientToDocumentPixel`, `applySymmetryPoint`, `paintPixelWithOpacity`, `stampBrush`, `cubicBezierPoints`, `applySelectionTransformToMaterializedCel` |
| 11 | **Drawing Engine & Bucket Fill Integration** | `2230–3134` | `beginStroke` (`2230–2576`), `snapPointWithGuides` (`2578–2588`), `continueStroke` (`2590–2908`), `finishStroke` (`2910–3039`), `performBucketFillAt` (`3041–3134`) | `strokeSessionRef`, `strokePreviewRef`, `toolRef`, `activeBrushSizeRef`, `pressureCurveRef`, `stabilizerRef`, `tileToolModeRef`, `lineCurveSessionRef`, `renderCompositeToCanvas`, `commitDocument` | `performance.now` / pointer pressure | `createStrokeCompositor`, `createStrokeOpacityBlendContext`, `stampBrush`, `stampCustomBrush`, `stampCustomObject`, `applyBlurStamp`, `applyLiquifyBrush`, `filterPixelPerfect`, `stabilizePoint`, `evaluatePressureCurve`, `applyAutoAntiAliasing`, `applyAdvancedBucketFill`, `snapPointToActiveGuides`, `syncMatchingTilemapCells`, `stampTileIntoWorking`, `eraseTileInWorking`, `floodFillTileGrid` |
| 12 | **Touch/Pen Gestures & Unified Pointer State Machine** | `3136–4438` | `clearTouchTimers`, `clearLongPressTimer`, `sampleQuickEyedropperAt`, `beginGesture`, `moveGesture`, `runPencilDoubleTap`, `handlePointerDown` (`3270–3803`), `handlePointerMove` (`3805–4186`), `handlePointerUp` (`4188–4438`) | `activePointersRef`, `gestureSessionRef`, `panSessionRef`, `moveSessionRef`, `marqueeSessionRef`, `symmetryDragRef`, `curveDragRef`, `transformDragRef`, `bucketDragRef`, `longPressTimerRef`, `tapHoldTimerRef`, `beginStroke`, `continueStroke`, `finishStroke`, `applyImmediateZoomPan` | Pointer Events (`mouse`/`pen`/`touch`), Pencil Pro squeeze (`button === 5`), `setPointerCapture` / `releasePointerCapture`, `window.setTimeout` | `findCrossLayerSnapDelta`, `moveDocumentCelsBy`, `applySelectionMoveToMaterializedCel`, `createMagicWandSelectionMask`, `sampleComposite`, `drawEditorCanvas` |
| 13 | **Project I/O, Layer/Frame/Cel/Palette Operations, Direct Pixel Ops, Export, Reference & Symmetry CRUD** | `4440–6234` | - Project/Recovery/FS Sync (`4440–4726`): `createFreshDocument`, `handleSaveProject`, `handleRestoreRecovery`, `handleExportPx`/`ImportPxBytes`, `handleExportAseprite`/`Psd`, `handleSyncProjectFile`, `handleResolveSyncConflict`<br>- Layer ops (`4728–5231`, ~35 handlers)<br>- Frame/Tag/Cel ops (`5233–5532`)<br>- Direct pixel ops (`5534–5701`): `applyCelOperation`, `handleApplyOutline` (loop `rgba8` inline), `handleColorReplace` (loop `rgba8` inline), `handleConvertColorMode`<br>- Export & Sprite Sheet import (`5703–5943`)<br>- Focus/fit, symmetry CRUD/segments, reference drop/import, `runGestureAction` (`5945–6091`)<br>- Palette ops (`6093–6234`) | `historyRef`, `commitDocument`, `notify`, `selection`, `layerClipboard`, `frameClipboard`, `celClipboard`, `references`, `symmetryGroups`, `syncHandleRef` | `showOpenFilePicker` / `showSaveFilePicker`, `<input type="file">`, `Blob`, `createImageBitmap`, `<canvas>`, `navigator.clipboard` | `pxFormat.ts`, `formats.ts`, `export.ts`, `storage.ts`, `persistence.ts`, `imageDrop.ts`, `referenceImport.ts`, `tileset.ts`, `pixquareTools.ts`, `model.ts`, `@pxlb/document`, `@pxlb/engine` |
| 14 | **Derived UI Data & Inline Workspace JSX Composition** | `6236–9458` | `activeLayer`, `selectedSymGroup`, `pointerLabel`, `histogramBins`, `tilesetTiles` (`6236–6288`); Top HUD + `NewDocumentPopover` (`6451–6507`) + `MoreToolsPopover` (`6509–6755`); Left `slider-rail` (`6825–6969`); Viewport + 6 inline SVG/HTML overlays (`7054–7527`); Contextual Action Rail (`7577–8306`); Corner toggles + hidden inputs (`8523–8625`); Bottom statusbar + `zoom-popover` + `storage-quota-banner` + `recovery-modal` + `sync-conflict-modal` (`9297–9455`); wiring 14 komponen eksternal | Seluruh state & handlers di atas | React DOM JSX, drag-and-drop file handlers, pointer capture | Semua 14 file komponen di `./editor/components/*` & `Icon` (`./editor/icons`) |

---

## 4. Existing Module Assessment

Audit seluruh file di `apps/studio-web/src/editor/`:

### A. Modul yang Sudah Terpisah dengan Baik
- `history.ts` (66L): Pure immutable undo/redo stack berbasis `EditorSnapshot`. Nol dependensi browser/React.
- `render.ts` (271L): Pure Canvas 2D adapter untuk `drawEditorCanvas`, grid (standard/isometric/custom), guides, perspective, dan overlay preview.
- `icons.tsx` (506L): Katalog SVG icon statis (`Icon`, `IconName`).
- `imageDrop.ts` (163L) & `referenceImport.ts` (93L): Focused browser image-decoding & drop/reference adapters.
- `storage.ts` (403L): IndexedDB project storage, trash, recovery snapshot, dan File System Access sync metadata.
- `persistence.ts` (506L): JSON serialization/deserialization dokumen + `localStorage` preferences/presets/custom brushes/clipboard.
- `export.ts` (632L): PNG/Indexed PNG/GIF/SpriteSheet/Palette encoding & download helpers.
- `pxFormat.ts` (1.871L) & `formats.ts` (1.862L): Binary codecs (`.px`, `.pxbr`, `.pxpc`, `.ase`/`.aseprite`, `.psd`, `.gpl`, `.pal`) terisolasi rapi; `formats.ts` hanya bergantung satu arah ke `zlibCompress`/`zlibDecompress` di `pxFormat.ts`.
- `tileset.ts` (1.110L): Pure tilemap/tileset domain logic + `exportTilesetPngBlob` via `encodePng`.
- Komponen UI terfokus: `SelectionOptionsBar.tsx` (256L), `QuickActionMenu.tsx` (207L), `SliderPopovers.tsx` (344L), `HandyJoystick.tsx` (144L), `TilesetPanel.tsx` (297L), `GalleryOverlay.tsx` (385L), `ColorPickerModal.tsx` (618L), `ExportModal.tsx` (588L), `SettingsModal.tsx` (722L).

### B. Modul yang Terlalu Besar atau Memiliki Tanggung Jawab Campuran
1. **`editor/model.ts` (6.252 baris) — God Utility Module:**
   - Mencampur belasan domain: UI tool types (`ToolId`, `BrushMode`, `DitherPattern`), preset palet, `encodeRgbaToBase64`/`decodeBase64ToRgba` (`btoa`/`atob`), magic-layer eval, layer FX, compositing, `StrokeCompositor`, flood fill, brush stamping, geometri pixel (`linePoints`, `rect*`, `ellipsePoints`, `polygonFillPoints`), symmetry math, selection masks & SVG path, clipboard, mutasi dokumen (layer/frame/cel), tilemap sync, konversi warna (`hexToRgb`/`hsv`/`hsl`), guide snapping, dan konversi color mode.
   - *Catatan:* Belum menjadi penghambat Wave awal refactoring `App.tsx`, tetapi disarankan dipecah secara bertahap setelah atau paralel dengan Wave akhir agar `model.ts` tidak menjadi tempat pembuangan baru.
2. **`editor/pixquareTools.ts` (2.269 baris) — Tanggung Jawab Campuran (Pure Math + Browser DOM/Network):**
   - Mayoritas berisi pure pixel/color/transform math, namun menyisipkan `fetchLospecPalette` (network `fetch` I/O pada baris ~983) dan `rasterizeTextToWorking` (`document.createElement('canvas')` pada baris ~1829).
3. **Komponen UI Oversized / Multi-Modul:**
   - `editor/components/TimelinePanel.tsx` (2.041L): Timeline grid, frame/cel/tag controls, animasi controls, dan layer tree integration.
   - `editor/components/LayerDialogs.tsx` (1.857L): Berisi banyak dialog layer (tidak diimpor langsung oleh `App.tsx`, melainkan oleh `TimelinePanel.tsx`).
   - `editor/components/FloatingPanels.tsx` (1.559L): Menggabungkan 5 panel independen dalam satu file (`PreviewWindow`, `ReferenceBoard`, `PalettePanel`, `GesturePadPanel`, `SymmetryPanel`).
   - `editor/components/AdditionalToolsModal.tsx` (1.143L): Menggabungkan 10 tab tools (`ColorAdj`, `Levels`, `Histogram`, `Outline`, `ReplaceColor`, `Text`, `PaletteOps`, `PostProcess`, `BatchOp`, `CustomBrush/Object`) dalam satu komponen besar.
   - `editor/components/CanvasToolsDialogs.tsx` (808L): Menggabungkan 3 komponen tidak sejenis (`CanvasResizeDialog`, `GuideLinesGridsDialog`, `ToolPresetsPopover`).

### C. Ketergantungan Balik & Circular Dependency
- **Reverse dependency ke `App.tsx`:** **Nol (0)**. Hanya `apps/studio-web/src/main.tsx` yang mengimpor `App.tsx`.
- **Circular dependency:** **Tidak ditemukan** dari inspeksi import di `apps/studio-web/src/editor/`. Grafik dependensi di `editor/` bersifat DAG:
  - `formats.ts` -> `pxFormat.ts`, `model.ts`
  - `tileset.ts` -> `export.ts`, `model.ts`
  - `storage.ts` -> `persistence.ts`
  - `referenceImport.ts` -> `model.ts`
  - `imageDrop.ts` -> `model.ts`, `export.ts`
  - `TimelinePanel.tsx` -> `LayerDialogs.tsx`, `model.ts`
  - `SettingsModal.tsx` -> `QuickActionMenu.tsx` (hanya `import type { SqueezeMode }`)

### D. Duplikasi Implementasi yang Teridentifikasi
1. **Base64 <-> Uint8Array helpers:** Duplikasi fungsi identik di `persistence.ts` (`32–49`), `tileset.ts` (`33–51`), dan `model.ts` (`814–831` sebagai `encodeRgbaToBase64`/`decodeBase64ToRgba`).
2. **Hex/Palette nearest-match & RGBA quantization:** `imageDrop.ts` (`21–41`, `parseHex`/`nearestPaletteIdx`) menduplikasi `hexToRgb` + `nearestPaletteIndexForRgb` di `model.ts` (`5691`, `3445`); loop kuantisasi RGBA di `imageDrop.ts:43–75` (`quantizeRgbaIntoCel`) terduplikasi di `App.tsx:5886–5911` (`handleImportSpriteSheet`).
3. **Inline pixel loops di `App.tsx`:** `handleApplyOutline` (`5567–5604`) dan `handleColorReplace` (`5640–5666`) menulis loop iterasi pixel `rgba8` secara manual alih-alih mendelegasikan ke helper di `model.ts`/`pixquareTools.ts`.
4. **Opsi `drawEditorCanvas` berulang:** Pembangunan objek `DrawCanvasOptions` muncul di `getCanvasRenderOptions` (`1037`), `useEffect` redraw (`1077–1087`), `beginGesture` (`3173–3178`), `handlePointerDown` (`3313–3318`, `3381–3386`), serta panggilan tanpa opsi lengkap di `handlePointerUp` (`4337`, `4428`).
5. **Sinkronisasi Tilemap berulang:** Pola `syncMatchingTilemapCells` diulang 4 kali di `beginStroke`, `continueStroke`, `finishStroke`, dan `performBucketFillAt`.
6. **File Sync Write & Metadata update:** Pola penulisan `syncHandleRef` + `setFileSyncMeta` terduplikasi di `handleSyncProjectFile` (`4665–4682`) dan `handleResolveSyncConflict` (`4709–4725`).

---

## 5. Dependency Map

```text
main.tsx
  └── App.tsx  (Thin Orchestrator Target)
        ├── editor/state/        (Context/Reducer/Store hooks — target baru)
        ├── editor/hooks/        (Playback, Persistence/Sync, Shortcuts, Viewport, Gestures — target baru)
        ├── editor/controllers/  (Layer, Timeline, Palette, Export/Import, Selection/Clipboard, Symmetry, References — target baru)
        ├── editor/interaction/  (StrokeEngine, PointerStateMachine, Transform/Curve sessions — target baru)
        ├── editor/components/   (Existing 14 files + extracted HUD/Rail/Overlays/StatusBar/Modals)
        ├── editor/*.ts          (model, pixquareTools, tileset, export, formats, pxFormat, render, persistence, storage, history, imageDrop, referenceImport)
        │     └── @pxlb/engine   (WorkingPixelBuffer, conversion, region-ops)  [PURE - NO REACT/DOM]
        │           └── @pxlb/document (ProjectDocument, immutable buffers, validation) [PURE - NO REACT/DOM]
        └── @pxlb/document & @pxlb/engine (akses langsung dari controller/interaction)
```

### Kategorisasi Bagian di `App.tsx` Berdasarkan Tingkat Keselamatan Ekstraksi

| Kategori | Bagian / Tanggung Jawab | Alasan & Kebutuhan Adapter |
| :--- | :--- | :--- |
| **1. Aman Diekstrak Langsung** | - Inline JSX stateless/semi-stateless: `NewDocumentPopover` (`6451–6507`), `MoreToolsPopover` (`6509–6755`), `SliderRail` (`6825–6969`), `ContextActionRail` (`7577–8306`), `StatusBar` + `ZoomPopover` + `RecoveryModal` + `SyncConflictModal` (`9297–9455`), `ViewportOverlays` (`7054–7527`)<br>- Pure pixel helper ops di `handleApplyOutline` & `handleColorReplace`<br>- Helper statis (`fitZoom`, `distance`, `angleBetween`, `midpoint`, `TOOL_ICON_MAP`, `TOOL_LABELS`, `DEFAULT_PREFS`)<br>- `PreviewWindow` & Main Animation Playback timers (`1104–1215`) | Hanya menerima props/callbacks standar dan tidak menyentuh pointer ref machine atau DOM transform langsung. |
| **2. Membutuhkan Adapter / Interface** | - **Project & Storage Sync** (`4440–4726`): butuh interface `{ getHistorySnapshot, applyLoadedDocument, setStatus, notify, setStorageError }`<br>- **Layer / Frame / Tag / Cel / Palette / Export Controllers** (`4728–6234`): butuh interface `EditorDocumentActions` (`getDocument()`, `commitDocument(doc, opts)`, `notify(msg)`, `selection`, clipboards)<br>- **Selection & OS Clipboard** (`1411–1734`): butuh bridge ke `selection` state + browser `navigator.clipboard`<br>- **Keyboard Shortcuts** (`1736–1926`): butuh `ShortcutCommandRegistry` yang membaca mirror refs (`isTyping`, session flags, callbacks). | Handler saling berbagi `commitDocument`, `historyRef`, `notify`, dan state clipboard. Interface adapter mencegah passing 30+ argumen ke setiap hook. |
| **3. Risiko Regresi Tinggi** | - **Unified Pointer State Machine & Gestures** (`3136–4438`): 1.300+ baris pencabangan `mouse`/`pen`/`touch`, Pencil Pro squeeze, 1/2/3/4-finger taps, pinch-zoom-rotate, long-press eyedropper, move+cross-layer snap, selection marquee, symmetry/curve/transform drags<br>- **Drawing Engine** (`2230–3134`): mutasi `strokeSessionRef` real-time, live preview canvas (`drawEditorCanvas`), pressure curve, stabilizer, pixel-perfect, tilemap live sync<br>- **Zoom/Pan RAF & `renderedZoom` settle pipeline** (`1268–1409`): kombinasi mutasi CSS DOM langsung + RAF + timer 80ms agar pixel tetap tajam saat pan/zoom cepat<br>- **Bezier Curve & Free/Perspective Transform Sessions** (`1928–2228`). | Bergantung ketat pada urutan sinkronisasi state-mirror refs dan timing imperative (`requestAnimationFrame`, pointer capture, timer touch). Perubahan kecil dapat merusak `e2e/editor.spec.ts` (live stroke visibility, two-finger pan, pinch zoom, move off-canvas pixel preservation). |
| **4. Sebaiknya Tetap di `App.tsx`** | - Root initialization & ownership `EditorHistory` (`history` + `historyRef`) serta `commitDocument` / `handleUndo` / `handleRedo` hub (atau di-delegate tipis dari root store hook yang diinstansiasi di `App.tsx`)<br>- Instansiasi & wiring antar-controller (`useEditorWorkspace`, `useCanvasViewport`, `useCanvasPointerController`, dsb.)<br>- Top-level layout JSX (`<div className="studio-shell">...</div>`) yang menyusun slot HUD, rails, viewport, dock panels, statusbar, dan portal modal<br>- Pemetaan root `data-testid` pada shell utama. | Menjadikan `App.tsx` tepat sebagai *composition root* & *orchestrator* (~250–450 baris), bukan tempat implementasi detail. |

---

## 6. Architectural Risks

1. **Stale Closures & State-Mirror Ref Desynchronization (Risiko Kritis):**
   `App.tsx` mengandalkan ~38 mirror refs (`zoomRef`, `panRef`, `toolRef`, `historyRef`, `activeBrushSizeRef`, dll.) yang di-update oleh `useEffect` pasca-render. Jika ekstraksi memisahkan state dan listener DOM/pointer ke hook berbeda tanpa mempertahankan pola sinkronisasi ref (atau synchronous ref update helper), handler pointer/keyboard akan membaca nilai lama (*stale*).
2. **Interleaved Imperative Canvas Redraw vs React Render Cycle:**
   Selama `beginStroke`/`continueStroke`/`moveGesture`/`handlePointerMove`, canvas digambar langsung (`drawEditorCanvas(ctx, previewComposite, opts)`). React `useEffect` redraw (`1077–1087`) hanya boleh merender ulang saat commit atau state visual non-stroke berubah, dan tidak boleh menimpa buffer live stroke (`strokePreviewRef`) atau merusak koordinat `renderedZoomRef`.
3. **Hilangnya atau Bergesernya `data-testid` Kontrak E2E:**
   Suite Playwright (`apps/studio-web/e2e/editor.spec.ts`, 29 tests) mengandalkan **72 `data-testid`** yang saat ini ada di `App.tsx` (plus 194 `data-testid` di komponen lain). Pemindahan JSX ke sub-komponen wajib mempertahankan seluruh `data-testid`, struktur ARIA, dan CSS class di `styles.css` tanpa modifikasi visual.
4. **Ketidakonsistenan Opsi `drawEditorCanvas` di Pointer Release:**
   Audit menemukan `handlePointerUp` (`4337`, `4428`) memanggil `drawEditorCanvas` tanpa opsi grid/guides/background yang lengkap dibanding `getCanvasRenderOptions()`. Saat mengekstrak canvas renderer controller, harus dipastikan `getCanvasRenderOptions()` dipakai seragam, namun diuji agar tidak memicu regresi visual tak terduga.
5. **Pelanggaran Batas Core Package (`@pxlb/document` / `@pxlb/engine`):**
   Memindahkan helper seperti `rasterizeTextToWorking` (DOM `<canvas>`) atau `base64` (`btoa`/`atob`) ke tempat yang salah atau mengimpor modul UI ke shared core akan menggagalkan `npm run guard:boundaries`. Semua hasil ekstraksi UI/controller harus tetap berada di bawah `apps/studio-web/src/editor/`.
6. **Coupling `StrokeSession` dengan Berbagai Tool Modes:**
   `beginStroke`/`continueStroke`/`finishStroke` menyentuh brush, eraser, shading, dither, blur, liquify, line, curve, rect, ellipse, regular polygon, dan tilemap tools dalam satu aliran fungsi. Memecahnya sekaligus sebelum state session terdefinisi rapi berisiko memutus `StrokeCompositor` dan `preservedOffCanvas`.

---

## 7. Proposed Folder Structure

Struktur target di `apps/studio-web/src/editor/` (tanpa mengubah `packages/document` dan `packages/engine`):

```text
apps/studio-web/src/
├── App.tsx                              # Thin orchestrator (~250–450 baris): wire state, hooks, & workspace layout
├── main.tsx
├── styles.css
└── editor/
    ├── config/
    │   └── workspaceDefaults.ts         # TOOL_ICON_MAP, TOOL_LABELS, DEFAULT_PREFS, session interfaces
    ├── utils/
    │   ├── geometry.ts                  # fitZoom, distance, angleBetween, midpoint, coordinate transforms
    │   ├── base64.ts                    # Shared uint8ToBase64 / base64ToUint8 (hapus duplikasi persistence/tileset/model)
    │   └── pixelOps.ts                  # Pure outline/color-replace helpers yang sebelumnya inline di App.tsx
    ├── state/
    │   ├── useEditorHistory.ts          # History state, commitDocument, handleUndo/Redo, debounced persistence trigger
    │   └── useToolAndWorkspaceState.ts  # Tool options, prefs, mirror-ref sync helpers, localStorage presets/brushes
    ├── hooks/
    │   ├── usePlaybackEngine.ts         # Main timeline playback + PreviewWindow playback timers
    │   ├── useViewportZoomPan.ts        # ResizeObserver, CSS surfaceTransform, RAF sync, renderedZoom settle, wheel zoomAt, fitView
    │   ├── useKeyboardShortcuts.ts      # Global keydown/keyup/paste listener + shortcut dispatch
    │   └── useStorageAndFileSync.ts     # initStudioStorage, recovery, gallery CRUD, File System Access sync & conflict
    ├── controllers/
    │   ├── useLayerController.ts        # ~35 layer handlers (CRUD, group/ungroup, merge, FX, convert tilemap)
    │   ├── useTimelineController.ts     # Frame, FrameTag, & Cel CRUD + clipboard
    │   ├── useSelectionClipboard.ts     # Selection mask ops, OS image clipboard, polygon selection
    │   ├── usePaletteController.ts      # Palette add/remove/sort/import/export
    │   ├── useExportImportController.ts # PNG/GIF/SpriteSheet/PX/ASE/PSD/JSON export & sprite sheet import
    │   ├── useSymmetryController.ts     # Symmetry groups CRUD & segments calculation
    │   └── useReferenceBoardController.ts # Reference drop/file import/layer drop/remove
    ├── interaction/
    │   ├── useStrokeEngine.ts           # beginStroke, continueStroke, finishStroke, performBucketFillAt, paintWithSymmetry
    │   ├── useOverlaySessions.ts        # LineCurveSession & TransformSession lifecycle + redraw helpers
    │   └── usePointerAndGestureController.ts # Unified handlePointerDown/Move/Up, touch/Pencil Pro gestures, move/marquee/eyedropper
    ├── components/
    │   ├── workspace/                   # JSX yang diekstrak dari App.tsx
    │   │   ├── TopHudBar.tsx            # Top bar, Undo/Redo, Play, NewDocumentPopover, MoreToolsPopover
    │   │   ├── LeftSliderRail.tsx       # Left vertical pixel sliders (size/opacity/brush board)
    │   │   ├── ContextActionRail.tsx    # Contextual bar (`7577–8306`) untuk tool aktif
    │   │   ├── CanvasViewportOverlays.tsx # Selection SVG, polygon SVG, bucket drag line, symmetry/curve/transform overlays
    │   │   ├── StatusBarAndPopovers.tsx # Bottom statusbar, ZoomPopover, StorageQuotaBanner
    │   │   └── WorkspaceModals.tsx      # RecoveryModal, SyncConflictModal, hidden file inputs
    │   ├── ... (14 komponen yang sudah ada: ColorPickerModal, ExportModal, GalleryOverlay, SettingsModal, TimelinePanel, LayerDialogs, TilesetPanel, FloatingPanels, AdditionalToolsModal, CanvasToolsDialogs, SelectionOptionsBar, QuickActionMenu, SliderPopovers, HandyJoystick)
    └── ... (existing domain modules: model.ts, pixquareTools.ts, tileset.ts, export.ts, formats.ts, pxFormat.ts, render.ts, persistence.ts, storage.ts, history.ts, imageDrop.ts, referenceImport.ts, icons.tsx)
```

*Catatan modularisasi lanjutan (opsional pasca-refactoring `App.tsx`):* Pemecahan internal `model.ts` (6.252L), `FloatingPanels.tsx` (1.559L), dan `AdditionalToolsModal.tsx` (1.143L) tidak dilakukan di awal agar fokus tetap menjaga keamanan migrasi `App.tsx`, tetapi disiapkan sebagai fase lanjutan opsional setelah `App.tsx` ramping.

---

## 8. Extraction Roadmap

Urutan wave disusun **strictly dari coupling terendah & batas paling bersih ke coupling tertinggi**:

### Wave 1 — Static Config, Pure Helpers, Isolated Hooks & Inline Pixel Ops (Risiko: Rendah)
Target: Mengeluarkan konstanta, pure math, loop pixel inline, dan dua feature hooks yang hampir otonom.
1. **`editor/config/workspaceDefaults.ts` & `editor/utils/geometry.ts`**
   - *Dipindahkan dari `App.tsx`:* Session interfaces (`351–444`), `fitZoom`, `distance`, `angleBetween`, `midpoint` (`446–480`), `TOOL_ICON_MAP`, `TOOL_LABELS`, `DEFAULT_PREFS` (`482–524`).
2. **`editor/utils/pixelOps.ts` (atau penempatan ke `editor/pixquareTools.ts`)**
   - *Dipindahkan dari `App.tsx`:* Inline `rgba8` loop di `handleApplyOutline` (`5567–5604`) dan `handleColorReplace` (`5640–5666`), serta konsolidasi helper `drawEditorCanvas` option builder (`getCanvasRenderOptions`).
3. **`editor/hooks/usePlaybackEngine.ts`**
   - *Dipindahkan dari `App.tsx`:* Main animation playback timer (`1104–1203`) dan `PreviewWindow` playback timer (`1206–1215`).
   - *Dependensi yang dipertahankan:* `playing`, `activeTagId`, `animationSpeedMultiplier`, `historyRef`, `commitDocument`, `previewPlaying`, `documentModel`.
4. **`editor/controllers/useSymmetryController.ts` & `editor/controllers/useReferenceBoardController.ts`**
   - *Dipindahkan dari `App.tsx`:* `updateSymmetryGroup`, `addSymmetryGroup`, `removeSymmetryGroup`, `symmetrySegments` (`5955–6015`) dan `addDroppedReferenceFiles`, `addReferenceFiles`, `handleDropImageAsLayer`, `handleDropImageAsArtwork`, `removeReference` (`6017–6076`).
- **Risiko Regresi:** Rendah. Tidak menyentuh pointer machine atau shortcut global.
- **Test yang Dijalankan:** `npm run check`, unit test baru untuk `geometry.ts` & `pixelOps.ts`.
- **Kriteria Keberhasilan:** Pengurangan ~450–550 baris dari `App.tsx`; perilaku animasi, simetri, reference drop, outline, dan color replace identik.

### Wave 2 — Inline Workspace JSX Subtrees (UI Presentation Extraction) (Risiko: Rendah–Sedang)
Target: Memecah ~3.168 baris JSX (`6290–9458`) dari `App.tsx` menjadi komponen presentational terstruktur tanpa mengubah logika bisnis.
1. **`editor/components/workspace/TopHudBar.tsx`**: Top HUD + `NewDocumentPopover` (`6451–6507`) + `MoreToolsPopover` (`6509–6755`).
2. **`editor/components/workspace/LeftSliderRail.tsx`**: Left vertical `slider-rail` (`6825–6969`).
3. **`editor/components/workspace/ContextActionRail.tsx`**: Contextual Action Rail (`7577–8306`, ~729 baris).
4. **`editor/components/workspace/StatusBarAndPopovers.tsx`**: Bottom statusbar + `zoom-popover` + `storage-quota-banner` (`9297–9400`).
5. **`editor/components/workspace/WorkspaceModals.tsx`**: `recovery-modal` + `sync-conflict-modal` + hidden file inputs (`8523–8625`, `9401–9455`).
6. **`editor/components/workspace/CanvasViewportOverlays.tsx`**: 6 overlay SVG/HTML di dalam viewport (`7054–7527`) — tetap menerima props koordinat/session dari `App.tsx` terlebih dahulu.
- **Risiko Regresi:** Rendah–Sedang. Risiko utama adalah pergeseran `data-testid`, handler event drag/drop, atau CSS class layout.
- **Test yang Dijalankan:** `npm run check` + **Playwright E2E penuh** (`npm run test:e2e`, khususnya layout edges, collapsible panels, responsive viewports, new document dialog, sliders).
- **Kriteria Keberhasilan:** Pengurangan ~2.400–2.600 baris JSX dari `App.tsx`; seluruh 29 E2E test dan semua `data-testid` tetap hijau.

### Wave 3 — Domain Document & I/O Controllers (Risiko: Sedang)
Target: Mengekstrak handler mutasi dokumen dan file/storage I/O di balik adapter interface `commitDocument` + `notify`.
1. **`editor/hooks/useStorageAndFileSync.ts`**
   - *Dipindahkan dari `App.tsx`:* `initStudioStorage` mount (`941–958`), debounced auto-save/recovery (`1232–1256`), project lifecycle & FS Access sync (`4440–4726`), sekaligus menyatukan duplikasi write+`setFileSyncMeta` di `handleSyncProjectFile` & `handleResolveSyncConflict`.
2. **`editor/controllers/usePaletteController.ts`**
   - *Dipindahkan dari `App.tsx`:* Seluruh handler palette (`6093–6234`).
3. **`editor/controllers/useExportImportController.ts`**
   - *Dipindahkan dari `App.tsx`:* `handleExport`, PNG/SpriteSheet/GIF/JSON export & `handleImportSpriteSheet` (`5703–5943`), mengeliminasi duplikasi kuantisasi RGBA dengan `imageDrop.ts`.
4. **`editor/controllers/useLayerController.ts`**
   - *Dipindahkan dari `App.tsx`:* ~35 layer handlers (`4728–5231`) + `applyCelOperation` (`5534–5560`) + `handleConvertColorMode` (`5675–5701`).
5. **`editor/controllers/useTimelineController.ts`**
   - *Dipindahkan dari `App.tsx`:* Frame, FrameTag, & Cel CRUD + clipboard (`5233–5532`).
- **Dependensi yang Dipertahankan:** Adapter `{ historyRef, snapshot, commitDocument, notify, selection, setSelection }` + modul `@pxlb/document`, `model.ts`, `storage.ts`, `formats.ts`, `pxFormat.ts`, `export.ts`.
- **Risiko Regresi:** Sedang. Perlu kehati-hatian pada sinkronisasi `activeTagId` saat delete frame/tag dan `syncLinkedCelBuffer` pada operasi cel.
- **Test yang Dijalankan:** `npm run check` + Playwright E2E (`layer visibility/add/reorder/delete`, `group operations`, `PNG export`) + unit test baru untuk controller helper/state transitions.
- **Kriteria Keberhasilan:** Pengurangan ~1.700 baris dari `App.tsx`; seluruh operasi dokumen, gallery, sync, dan export berfungsi identik.

### Wave 4 — Selection, Clipboard, Keyboard Shortcuts & Viewport Zoom/Pan (Risiko: Sedang–Tinggi)
Target: Memisahkan subsistem interaksi non-stroke yang memiliki ketergantungan DOM/window langsung.
1. **`editor/controllers/useSelectionClipboard.ts`**
   - *Dipindahkan dari `App.tsx`:* `findActiveCel`, `writeRgbaToOsClipboard`, `pasteOsImageBlob`, copy/cut/clear/paste/select-all, `commitPolygonSelection`, `cancelPolygonSelection` (`1411–1734`).
2. **`editor/hooks/useViewportZoomPan.ts`**
   - *Dipindahkan dari `App.tsx`:* `ResizeObserver` (`959–970`), `applySurfaceTransform`, `scheduleZoomPanSync`, `applyImmediateZoomPan`, `computeFitZoom`, initial fit `useEffect`, `zoomAt`, non-passive `wheel` listener (`1268–1409`), `focusPixel`, `fitView` (`5945–5954`).
   - *Dependensi yang Dipertahankan:* `viewportRef`, `surfaceRef`, `zoomRef`, `panRef`, `renderedZoomRef`, `canvasRotationRef`, `zoomSettleTimerRef`.
3. **`editor/hooks/useKeyboardShortcuts.ts`**
   - *Dipindahkan dari `App.tsx`:* Global `useEffect` (`paste`, `keydown`, `keyup` pada `1736–1926`) + `runGestureAction` (`6078–6091`).
- **Risiko Regresi:** Sedang–Tinggi. `zoomAt` + `renderedZoomRef` + non-passive `wheel` sangat sensitif terhadap koordinat cursor-anchored zoom; keyboard shortcuts bergantung pada `isTyping` guard & session precedence (`Enter`/`Escape`).
- **Test yang Dijalankan:** `npm run check` + Playwright E2E (`wheel zoom and hand pan`, `zooming anchors at cursor`, `keyboard shortcuts select tools and undo`).
- **Kriteria Keberhasilan:** Pengurangan ~650 baris dari `App.tsx`; zoom anchored & shortcut precedence lulus tanpa flicker atau stale state.

### Wave 5 — Drawing Stroke Engine & Overlay Sessions (Risiko: Tinggi)
Target: Mengekstrak inti pixel editing real-time dari `App.tsx`.
1. **`editor/interaction/useOverlaySessions.ts`**
   - *Dipindahkan dari `App.tsx`:* `localPoint`, `canvasPoint`, `documentPoint` (`1928–1969`), `LineCurveSession` (`2025–2088`), dan `TransformSession` (`2090–2228`).
2. **`editor/interaction/useStrokeEngine.ts`**
   - *Dipindahkan dari `App.tsx`:* `paintWithSymmetry` (`1971–2023`), `beginStroke` (`2230–2576`), `snapPointWithGuides` (`2578–2588`), `continueStroke` (`2590–2908`), `finishStroke` (`2910–3039`), `performBucketFillAt` (`3041–3134`), termasuk integrasi konsisten `renderCompositeToCanvas` & helper `syncTilemap`.
   - *Adapter yang dibutuhkan:* `StrokeEngineDeps` (akses ke `historyRef`, `strokeSessionRef`, `strokePreviewRef`, mirror refs tool/brush/stabilizer/symmetry, `renderCompositeToCanvas`, `commitDocument`).
- **Risiko Regresi:** Tinggi. Mengubah urutan mutasi `WorkingPixelBuffer` atau timing `strokePreviewRef` vs `commitDocument` dapat memecahkan live preview sebelum `pointerup`.
- **Test yang Dijalankan:** `npm run check` + unit test baru untuk pure stroke/shape/tilemap orchestration + Playwright E2E (`live stroke pixel visible before touchEnd/mouse.up`, `eraser visible during active stroke`, `cancelled stroke restores uncommitted pixels`, `line/rect tools`, `flood fill`, `left brush opacity slider`).
- **Kriteria Keberhasilan:** Pengurangan ~1.200 baris dari `App.tsx`; live stroke dan undo/redo 100% akurat di mouse dan touch.

### Wave 6 — Unified Pointer & Touch/Pen Gesture Controller + Cleanup State Shell (Risiko: Sangat Tinggi)
Target: Mengekstrak state machine pointer terakhir dan menyederhanakan state mirror refs di `App.tsx`.
1. **`editor/interaction/usePointerAndGestureController.ts`**
   - *Dipindahkan dari `App.tsx`:* `clearTouchTimers`, `clearLongPressTimer`, `sampleQuickEyedropperAt`, `beginGesture`, `moveGesture`, `runPencilDoubleTap` (`3136–3268`), `handlePointerDown` (`3270–3803`), `handlePointerMove` (`3805–4186`), `handlePointerUp` (`4188–4438`).
2. **`editor/state/useToolAndWorkspaceState.ts` & `editor/state/useEditorHistory.ts`**
   - *Dipindahkan dari `App.tsx`:* Konsolidasi ~87 `useState` dan ~38 mirror-ref sinkronisasi (`526–940`, `1217–1266`) menjadi 2–3 state hooks dengan helper `useSyncedStateRef` agar tidak butuh 40+ `useEffect` manual.
- **Risiko Regresi:** Sangat Tinggi. Penggabungan multi-pointer touch (1/2/3/4 jari), Pencil Pro squeeze, drag selection/move/symmetry/curve/transform sangat rawan edge-case pointer capture.
- **Test yang Dijalankan:** `npm run check` + **seluruh suite Playwright E2E** (desktop + touch/tablet/mobile projects).
- **Kriteria Keberhasilan:** `App.tsx` menyusut dari **9.459 baris** menjadi **~250–450 baris** orchestrator murni; 0 regresi fungsional.

---

## 9. Testing Strategy

### 1. Baseline & Guard Otomatis (Terverifikasi Saat Audit)
Hasil verifikasi baseline dengan `npm run check` saat audit berjalan:
- **Typecheck:** `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json` — **PASS**
- **Boundary Guard:** `node scripts/check-boundaries.mjs` (`2 core package(s), 32 source file(s) scanned`) — **PASS**
- **Unit & Foundation Tests:** `vitest run` (`24 test files, 194 tests passed` di environment Node) — **PASS**
  - Mencakup `packages/document/src/*.test.ts`, `packages/engine/src/*.test.ts` (termasuk perf benchmarks), `apps/studio-web/src/editor/{model,pixquareTools,export,history}.test.ts`, dan `tests/foundation.test.ts`.
- **Playwright E2E Suite:** `apps/studio-web/e2e/editor.spec.ts` berisi **29 skenario E2E** (desktop, touch, responsive viewports) yang memverifikasi integrasi canvas pixel + DOM + shortcut + storage. *(Status eksekusi `npm run test:e2e` pada sesi ini: **UNVERIFIED** — hanya diinspeksi statis, belum dijalankan langsung saat audit).*

### 2. Aturan Verifikasi Wajib per Wave
- **Sebelum & sesudah setiap Wave:** Wajib menjalankan `npm run check` (`typecheck` + `guard:boundaries` + `vitest run`).
- **Wave 2, 3, 4, 5, 6 (setiap perubahan JSX/interaksi/canvas):** Wajib menjalankan `npm run test:e2e` (`playwright.config.ts`) untuk menjamin 29 skenario E2E dan seluruh kontrak `data-testid` (72 di `App.tsx`, 194 di komponen lain) tetap pass.
- **Pencegahan Regresi Sebelum Ekstraksi Berisiko Tinggi (Wave 4–6):**
  - Tambahkan unit test murni di Vitest untuk fungsi non-DOM hasil ekstraksi (`geometry.ts`, `pixelOps.ts`, pure command/state reducer untuk selection/layer/timeline helpers, koordinat pointer/transform math) **sebelum** memindahkan logic dari `App.tsx`.
  - Pertahankan aturan `vitest.config.ts` (`environment: 'node'`): jangan menaruh dependency DOM (`window`, `document`) ke file utilitas yang diuji unit test Node.

---

## 10. Definition of Done

Refactoring arsitektur `App.tsx` dinyatakan selesai hanya jika seluruh kriteria berikut terpenuhi:

1. **Peran `App.tsx`:** `apps/studio-web/src/App.tsx` berfungsi murni sebagai *composition root / orchestrator* (~250–450 baris), hanya menyambungkan root history/workspace state, hooks/controllers/interaction modules, dan layout utama workspace.
2. **Tidak Ada Business Logic & Pixel Loop di `App.tsx`:** Seluruh handler mutasi dokumen, pixel engine loops, binary/storage I/O, playback timers, keyboard listener, zoom/pan math, dan pointer state machine sudah berada di modul terdedikasi di `apps/studio-web/src/editor/`.
3. **Zero Core Boundary Violation:** `packages/document` dan `packages/engine` tetap 100% independen dari React dan browser globals; `npm run guard:boundaries` lulus tanpa pengecualian.
4. **Zero Behavior / Visual Change:** Tidak ada perubahan desain UI, shortcut, format file, API persistence, maupun kehilangan `data-testid` yang dipakai E2E.
5. **No Circular Dependencies:** Grafik impor di `apps/studio-web/src/editor/` tetap berupa DAG bersih tanpa circular dependency dan tanpa modul di `editor/` yang mengimpor balik `App.tsx`.
6. **Full Verification Pass:** `npm run check` (typecheck + boundary guard + seluruh Vitest suite), `npm run build`, dan seluruh **29 test Playwright E2E** (`npm run test:e2e`) lulus tanpa kegagalan.
