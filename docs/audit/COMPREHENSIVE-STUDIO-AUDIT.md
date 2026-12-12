# Audit Komprehensif PXLB Studio

**Tanggal Audit:** 12 Desember 2026  
**Workspace:** `/app/applet` (`apps/studio-web`, `packages/document`, `packages/engine`, `packages/volumetric`)  
**Perspektif:** Product Designer, Senior Pixel Art Editor Engineer, UX Researcher, QA Engineer, Software Architect  
**Baseline Terukur:**
- **Vitest (`npm test`):** 93/93 file, 601/601 test lulus (22,10s).
- **TypeScript (`tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`):** Lulus (0 error).
- **Production Build (`npm run build`):** Lulus (1,15s); `dist/sw.js` precache = 45 entri (**6.893,40 KiB / ~6,7 MB**); `index.js` = **1.392,85 kB**, `locales-delta.js` = **1.383,41 kB**.
- **Playwright E2E (`--trace=off` sekuensial):**
  - Lulus: `unified-grid.spec.ts` (2/2), `color-picker.spec.ts` (2/2), `production-workflow.spec.ts` (7/7), `selection-move-ergonomics.spec.ts` (3/3), `tileset-tilemap.spec.ts` (9/9), `selection-clipboard.spec.ts` (3/3), `klaster1-selection-transform.spec.ts` (3/3), `floating-windows.spec.ts` (4/4), `animated-export.spec.ts` (1/1), `storage-location.spec.ts` (6/6), `adaptive-desktop-mobile-workspace.spec.ts` (4/4), `compact-workspace.spec.ts` (3/3), `user-guide.spec.ts` (1/1), `editor.spec.ts` (61 tes awal tercatat lulus sebelum batas RPC 6 menit).
  - **Gagal (2 tes):**
    1. `adaptive-workspace-panels.spec.ts:114` — timeout 90s; dialog `"Crash Recovery"` (`Recover Unsaved Artwork?`) muncul setelah `page.reload()` pasca-perpindahan profil 2D/3D dan memblokir interaksi lanjutan.
    2. `volumetric-workflow.spec.ts:312` — timeout 30s pada viewport mobile `390×844` saat berpindah face tab (`vol-face-tab-right`).
- **Live Chromium Probe:**
  - `console.error` = 0, `pageerror` = 0 pada alur kanvas 256×256.
  - Latensi `pointermove` sinkron pada kanvas 256×256: Brush `avg 0,41ms` / `max 1,9ms`; Selection Move `avg 0,20ms` / `max 0,30ms`.
  - `Shift+Tab` di `ExportModal` (`StudioModal`) langsung menembus modal ke elemen belakang (`[data-testid="status-zoom-btn"]`).
  - Mobile `390×844`: shell utama `overflowX = 0`, `smallButtonCount = 0`; namun di dalam bottom sheet **Layers** ada **23** kontrol `<44×44px` dan di tab **Frames** ada **20** kontrol `<44×44px`.

---

## 1. Kondisi Aktual Setiap Area

### 1. Drawing & Editing Tools
* **Implementasi:** `useStrokeEngine.ts` (2.142 baris), `pixquareTools.ts` (2.982 baris), `model.ts` (`createStrokeCompositor`). Mendukung `brush` (Square, Round, Dither, Spray, Spray Opacity, Jumble, Contour, Blur, Custom Stamp, Watercolor, Pixel Perfect, AA, Stabilizer 0–100%), `eraser`, `line` (Poly-line & Quick Shape), `rect`/`shape` (rounded rect, ellipse, polygon 3–10 sisi + live Move/Rotate), `fill` (flood fill 4/8-arah), `eyedropper`, `liquify`, `text`, serta `lighting`/`effects`.
* **Kondisi:** Stabil pada operasi standar, dengan preview inkremental dan rollback pembatalan yang rapi. Namun **snapping grid/guide** hanya dipakai pada tool geometris (`line`, `rect`, `light-beam`, `light-streak`) dan move/selection drag — **tidak aktif** pada freehand `brush`/`eraser`/`light-brush`/`light-trail`/`neon-pen` (`useStrokeEngine.ts:506-514, 1015-1054`).

### 2. Selection, Transform, Copy, Cut, Paste & Duplicate
* **Implementasi:** `useSelectionClipboard.ts` (1.024 baris), `SelectionOptionsBar.tsx`, `CanvasViewportOverlays.tsx`, dan `model.ts` (`applyClipboardToMaterializedCel`, `shiftEditorSelectionMask`). Mendukung Rect/Ellipse Marquee, Lasso, Polygon, Magic Wand, Boolean modes, Floating Paste Session (scale/rotate/perspective 4-corner warp/RotSprite), `Ctrl+A` → Arrow/Shift+Arrow Nudge 1-Undo, `Alt+Drag` clone, dan pelestarian piksel *off-canvas*.
* **Kondisi:** Alur utama sangat matang. Kelemahan berada di jalur `pointermove` saat drag marquee atau move seleksi yang mengeksekusi mutasi buffer, rekomputasi mask, `setSelection(...)` (React re-render), dan komposit secara sinkron di setiap event pointer tanpa *rAF coalescing* (`usePointerAndGestureController.ts:2015-2088`).

### 3. Layers, Frames, Cels & Animation
* **Implementasi:** `TimelinePanel.tsx` (2.518 baris), `useLayerController.ts` (996 baris), `LayerDialogs.tsx` (2.020 baris), dan `model.ts`. Mendukung raster, nested groups, clipping/cropping mask, reference layer, magic layer, frame tags, onion skin custom tint & loop wrap, cel `zIndexOverride`, dan link cel.
* **Kondisi:** Kaya fitur dan teruji E2E. Ditemukan risiko kehilangan data di `handleToggleLinkActiveCel` (`useLayerController.ts:710-735`) yang memanggil `linkCel(..., { sourceCelId: neighborCel.id, confirmReplace: true })` secara diam-diam tanpa konfirmasi pengguna (mis. di frame 0, cel frame 0 langsung ditimpa isi frame 1).

### 4. Canvas, Grid & Guides
* **Implementasi:** `apps/studio-web/src/editor/grid/` (`gridConfig.ts`, `gridGeometry.ts`, `gridRenderer.ts`, `gridSnapping.ts`, `perspectiveGuides.ts`, `UnifiedGridSettings.tsx`), `CanvasToolsDialogs.tsx`, dan `render.ts`. Mendukung tipe `square`, `isometric`, `triangular`, `hexagonal`, `dot`, `custom`, `diamond`, sub-grid, Guide Lines, dan 1/2/3-point/custom Perspective Guides beserta horizon/VP handles interaktif (`CanvasViewportOverlays.tsx:1313-1422`).
* **Kondisi:**
  1. `drawEditorCanvas` (`render.ts:473-487`) keluar lebih awal (`return`) ketika `options.tiledMode === true`, sehingga seluruh overlay Pixel Grid, Unified Grid, Guide Lines, Perspective Guides, dan Tile Grid hilang pada Tiled Mode.
  2. `encodePxBinary` (`pxFormat.ts:1218-1381`) hanya menulis dummy `CanvasGrid` `(16, 16)` dan tidak menulis `doc.grid` / `perspectiveGuides` ke `PXEX` atau ekstensi biner, sementara `decodePxBinary` (`pxFormat.ts:1897`) membuang 16 byte `CanvasGrid`.
  3. Masih ada koeksistensi snapshot legacy (`customGrid` / `isometricGrid`) di `App.tsx:842-883` dan `gridConfig.ts:105-166`.

### 5. Import, Asset Management & Spritesheets
* **Implementasi:** `imageDrop.ts`, `referenceImport.ts`, `GalleryOverlay.tsx` (1.476 baris), dan `TilesetSlicerDrawer.tsx`.
* **Kondisi:** `createDocumentFromImageFile` di `imageDrop.ts:141-144` secara diam-diam melakukan *downscale* gambar di atas `128px` ke `maxDim = 128`, merusak detail pixel art maupun spritesheet yang di-drag-drop untuk membuat dokumen baru.

### 6. Tileset & Tilemap
* **Implementasi:** `TilemapWorkspace.tsx` (2.514 baris), `TilesetWorkspace.tsx` (1.481 baris), `TilesetPanel.tsx` (1.254 baris), `tilemapEngine.ts` (1.820 baris), `packages/engine/src/tilemap/`. Mendukung multi-tileset, source atlas slicing, 3×3 autotiling multi-terrain, 9-slice, animated tiles, overlay stack, transpose/alternatives, serta y-sort & layer zIndex.
* **Kondisi:** Terstruktur sangat baik dan seluruh 9 skenario `tileset-tilemap.spec.ts` lulus. Masih terdapat jalur dual antara mode layer tilemap klasik (`TilesetPanel.tsx`, `App.tsx:441-451`) dengan `TilemapWorkspace` (dimigrasi lewat `migrateClassicTilemapLayers`), serta belum adanya fitur **impor peta Tiled (`.tmj` / `.tmx`)** meski ekspor Tiled JSON sudah ada (`projectExport.ts`).

### 7. Color, Palette & Color Management
* **Implementasi:** `ColorPickerModal.tsx` (873 baris), `PalettePanel`, dan fungsi konversi/quantize `model.ts`. Mendukung HSV, HSL, Wheel, RGB, Alpha (`rgba8`), `EyeDropper`, drag swatch untuk fill, dan mode palet `Packed` vs `Anywhere`.
* **Kondisi:** Pada `ColorPickerModal.tsx:829-838`, pratinjau palet inline membatasi daftar pada **24 warna pertama**, dan `paletteMatch` mati secara default tanpa peringatan visual saat dokumen bertipe `indexed8` (di mana warna bebas yang dipilih akan otomatis di-quantize ke indeks palet terdekat saat menggambar).

### 8. Workspace, Panels & Navigation
* **Implementasi:** `App.tsx` (4.640 baris), `TopHudBar.tsx`, `LeftSliderRail.tsx`, `ContextActionRail.tsx`, `FloatingPanels.tsx` (2.387 baris), `FloatingToolPanel.tsx`, `placeFloatingPanel.ts`, serta profil 2D & 3D terpisah (`workspaceDefaults.ts`).
* **Kondisi:** Desktop lebar dan kompak (`1024×768`) bebas overflow (`overflowX = 0`). Namun `adaptive-workspace-panels.spec.ts:114` gagal karena dialog `"Crash Recovery"` muncul setelah reload pasca-perpindahan profil 2D/3D, dan kontrol di `ContextActionRail.tsx:373, 525-540, 817, 912` masih memakai siklus satu arah tanpa tombol mundur atau input langsung.

### 9. Keyboard Shortcuts & Context Menus
* **Implementasi:** `useKeyboardShortcuts.ts` (614 baris), `keyboardShortcuts.ts`, `KeyboardShortcutsModal.tsx`, `QuickActionMenu.tsx`, serta custom rebinding di `SettingsModal.tsx`.
* **Kondisi:** Fitur shortcut & konflik binding sudah lengkap. Namun `FloatingToolPanel.tsx:168-174` hanya mengecek `.color-picker-modal` saat menekan `Escape` tanpa memeriksa `event.defaultPrevented` atau keberadaan `StudioModal` (`.studio-modal-backdrop`), sehingga penekanan `Escape` berisiko menutup panel floating bersama modal/dialog di atasnya.

### 10. Project Management, Saving & Recovery
* **Implementasi:** `storage.ts` (838 baris), `persistence.ts` (982 baris), `backups.ts` (186 baris), `projectSyncService.ts` (1.928 baris), `GalleryOverlay.tsx`.
* **Kondisi:** Sinkronisasi Google Drive solid secara fungsional (`storage-location.spec.ts` 6/6 lulus). Kekurangan terletak pada:
  1. `initStudioStorage()` (`storage.ts:236-260`) memuat seluruh `STORE_PROJECTS` dan `STORE_TRASH` beserta payload cel base64 ke RAM saat startup.
  2. Mirror `localStorage` berhenti memperbarui diam-diam saat JSON > `1_500_000` karakter (`storage.ts:642, 760`), dan `fileSyncMetaMap` hanya hidup di RAM.
  3. Opsi destinasi backup di `SettingsModal.tsx:3120-3123` (`locale.ts:144`) masih menampilkan opsi **`iCloud`** bersifat *decoy* di browser.

### 11. Preview & Export
* **Implementasi:** `ExportModal.tsx` (1.018 baris), `export.ts` (633 baris), `projectExport.ts` (824 baris), `animatedContainers.ts` (425 baris), `timelapseVideo.ts` (205 baris), dan `PreviewWindow`.
* **Kondisi:** Ekspor `.mov` (`animatedContainers.ts:387-424`) menghasilkan QuickTime ARGB *raw uncompressed* yang tidak dapat diputar langsung di browser modern, sementara MP4/WebM belum tersedia. Encoding GIF, APNG, dan ZIP berjalan sinkron di main thread (`export.ts`, `persistence.ts:62-79`).

### 12. Interoperability
* **Implementasi:** `formats.ts` (2.835 baris), `pxFormat.ts` (2.445 baris).
* **Kondisi:**
  - `.px` kehilangan `doc.grid` & `perspectiveGuides`.
  - `.aseprite` (`formats.ts:1849, 2126-2129`) melewatkan tilemap layer dari `doc.layers` dan meruntuhkan cel tilemap animasi ke frame 0.
  - `.psd` (`formats.ts:2633-2719`) tidak memparsing pembagi grup `lsct` (menghasilkan layer kosong `</Layer group>` 0×0), menolak PSD 16-bit & Indexed, serta ekspor PSD belum mendukung kompresi atau animasi standar.
  - Indexed PNG (`formats.ts:75-197`) memakai ambang alfa biner (`a < 128 ? 0`) tanpa chunk `tRNS`.

### 13. Mobile & Responsive Experience
* **Implementasi:** `MobileTopBar.tsx` (702 baris), `MobileToolStrip.tsx` (461 baris), `MobileContextualDock.tsx` (418 baris), `mobile-shell.css` (1.098 baris).
* **Kondisi:** Topbar & bottom dock utama memenuhi `>= 44×44px` (`overflowX = 0`), namun kontrol di dalam bottom sheet **Layers** (23 kontrol `<44×44px`) dan **Frames** (20 kontrol `<44×44px`, termasuk `layer-autolink-0` `20×20px` dan input durasi `38×22px`) melanggar ukuran sentuh mobile (`mobile-shell.css:943-1021`). Di sisi 3D mobile (`390×844`), `volumetric-workflow.spec.ts:312` gagal/timeout pada perpindahan face tab volumetric.

### 14. Performance & Memory Management
* **Implementasi:** `model.ts`, `useEditorHistory.ts`, `TimelinePanel.tsx`, `vite.config.ts`.
* **Kondisi:** Cepat pada kanvas kecil/sedang, namun rentan bottleneck pada proyek besar karena tidak ada composite cache layer/frame di `model.ts:1141-1600`, re-render penuh `drawEditorCanvas` + `applyDocumentEffectStack` saat pan/zoom/rotate (`useEditorHistory.ts:482-540`), hitung ulang thumbnail layer tiap edit di `TimelinePanel.tsx:254-278`, serta ukuran bundle & precache PWA yang besar (**6,7 MB precache**, **2,54 MB** file lokalisasi terpaket serentak).

### 15. Accessibility & Usability
* **Implementasi:** `primitives.css:32-38` (`:focus-visible`), ARIA label, `tablistKeyboard.ts`, `StudioModal.tsx`, `SettingsModal.tsx`.
* **Kondisi:** `SettingsModal` menjaga focus loop `Tab` dengan baik, tetapi `StudioModal.tsx:45-107` **tidak memiliki focus trap** (`Shift+Tab` pada `ExportModal` langsung keluar menembus modal ke elemen workspace di belakang).

---

## 2. Hal yang Sudah Matang dan Tidak Perlu Disentuh
1. **Mesin Stroke Inkremental (`createStrokeCompositor` di `model.ts:2079+` & `useStrokeEngine.ts`):** Pratinjau stroke dan pembatalan non-destruktif bekerja stabil dan cepat.
2. **Alur Selection Clipboard & Ergonomi Move (`useSelectionClipboard.ts`, `selection-clipboard.spec.ts`, `selection-move-ergonomics.spec.ts`):** Floating paste, pelestarian piksel *off-canvas*, `Ctrl+A` → Arrow/Shift+Arrow Nudge 1-Undo, dan `Alt+Drag` clone bekerja solid.
3. **Engine Tileset & 3×3 Autotiling (`tilemapEngine.ts`, `packages/engine/src/tilemap/`, `tileset-tilemap.spec.ts`):** Slicing ireguler, terrain solver, 9-slice, animasi tile, dan isolasi history 2D/Tilemap/3D berjalan stabil.
4. **Google Drive Sync & Token Isolation (`projectSyncService.ts`, `storage-location.spec.ts`):** Isolasi token memori, offline queue, dan resolusi konflik terverifikasi penuh.
5. **Isolated Pointer Status Subscription (`StatusPointerReadout` di `StatusBarAndPopovers.tsx:8-45`):** Menghindari re-render React saat menggeser kursor di kanvas.

---

## 3. Kekurangan yang Benar-Benar Ditemukan
1. **`doc.grid` & `perspectiveGuides` hilang pada ekspor/impor `.px`** (`pxFormat.ts:1218-1381, 1897`).
2. **Grid & Guides hilang total saat `Tiled Mode` aktif** (`render.ts:473-487`).
3. **Silent overwrite pada cel saat aktivasi Link Cel** (`useLayerController.ts:710-735`).
4. **Image drop otomatis mengecilkan gambar >128px ke 128px** (`imageDrop.ts:141-144`).
5. **`StudioModal` tidak memerangkap fokus `Tab`/`Shift+Tab`** (`StudioModal.tsx:45-107`, terbukti lewat live Chromium probe pada `ExportModal`).
6. **2 E2E test gagal:** `adaptive-workspace-panels.spec.ts:114` (Crash Recovery modal memblokir reload 2D/3D) dan `volumetric-workflow.spec.ts:312` (timeout perpindahan tab face di mobile `390×844`).
7. **43 kontrol touch target `<44×44px` di dalam bottom sheet mobile Layers & Frames** (`mobile-shell.css:943-1021`).

---

## 4. Masalah UX dan Workflow
1. **Freehand tools (`brush`/`eraser`/lighting pen) mengabaikan snapping** walau Snap aktif (`useStrokeEngine.ts:506-514, 1015-1054`).
2. **Tab Guides pada `CanvasToolsDialogs.tsx` bersifat read-only** (tanpa edit angka langsung, Center/Rule-of-Thirds preset, Clear All, atau drag dari ruler).
3. **Single-direction cycling di `ContextActionRail.tsx` (`373, 525-540, 817, 912`)** tanpa step mundur atau input langsung.
4. **Opsi backup `iCloud` bersifat *decoy* di browser** (`SettingsModal.tsx:3120-3123`, `locale.ts:144`).
5. **Color Picker memotong daftar palet di 24 swatch & tidak memberi indikator mode `indexed8`** (`ColorPickerModal.tsx:829-838`).

---

## 5. Fitur yang Belum Lengkap
1. **Impor tilemap layer & animasi cel `.aseprite`** (`formats.ts:1849, 2126-2129`).
2. **Parsing grup `lsct`, 16-bit, dan Indexed pada `.psd`** (`formats.ts:2633-2719`).
3. **Impor Tiled Map (`.tmj` / `.tmx`)** untuk melengkapi ekspor Tiled JSON (`projectExport.ts`).
4. **Chunk `tRNS` alpha pada ekspor Indexed PNG** (`formats.ts:75-197`).
5. **Ekspor video modern WebM / MP4** sebagai pengganti/pelengkap `.mov` uncompressed (`animatedContainers.ts:387-424`).

---

## 6. Masalah Teknis dan Performa
1. **Tanpa layer/frame composite cache & alokasi `Uint8ClampedArray`/`Uint8Array` berulang** di `model.ts:1141-1600`.
2. **Synchronous `pointermove` state/buffer update pada selection & marquee drag** tanpa *rAF coalescing* (`usePointerAndGestureController.ts:2015-2088`).
3. **Re-eksekusi penuh `drawEditorCanvas` & `applyDocumentEffectStack` saat pan/zoom/rotate** (`useEditorHistory.ts:482-540`).
4. **God modules berukuran masif:** `model.ts` (8.232), `App.tsx` (4.640), `locale.ts` (~4.538), `SettingsModal.tsx` (3.531), `pixquareTools.ts` (2.982), `tileset.ts` (2.880), `formats.ts` (2.835), `usePointerAndGestureController.ts` (2.567 baris).
5. **Eager storage loading & silent `localStorage` cutoff 1,5 MB** (`storage.ts:236-260, 642, 760`).
6. **PWA Precache 6,7 MB & bundle lokalisasi ~2,54 MB dimuat bersama** (`npm run build`).
7. **Encoding GIF/APNG/ZIP berjalan sinkron di main thread** (`export.ts`, `persistence.ts:62-79`).

---

## 7. Potensi Regresi dan Risiko
1. **Korupnya undo lintas konteks (`history.ts:21`)** jika caching buffer diperkenalkan tanpa menjaga imutabilitas snapshot cel.
2. **Desinkronisasi jalur legacy vs modern** (legacy `customGrid`/`isometricGrid` & layer `kind: 'tilemap'` vs `doc.grid` & `TilemapWorkspace`).
3. **False-positive Crash Recovery (`adaptive-workspace-panels.spec.ts:114`)** saat perpindahan mode 2D/3D memicu reload atau pemulihan tak diinginkan.
4. **Konflik global `Escape` (`FloatingToolPanel.tsx:168-174`)** menutup panel floating di bawah modal baru jika urutan listener tidak dijaga.

---

## 8. Rekomendasi Perbaikan Berdasarkan Prioritas

### P0: Critical
1. **Tambah konfirmasi non-destruktif sebelum menimpa cel di `handleToggleLinkActiveCel`** (`useLayerController.ts:710-735`).
2. **Hilangkan paksaan downscale 128px pada `createDocumentFromImageFile`** (`imageDrop.ts:141-144`); gunakan dimensi asli selama berada dalam batas RAM perangkat (`maxDim`).
3. **Simpan & pulihkan `doc.grid` dan `perspectiveGuides` dalam `.px` binary** (`pxFormat.ts:1218-1381, 1897`).
4. **Perbaiki 2 E2E test gagal:** bersihkan status dirty/crash-recovery saat sinkronisasi profil 2D/3D (`adaptive-workspace-panels.spec.ts:114`) dan selesaikan timeout switch face tab volumetric di mobile (`volumetric-workflow.spec.ts:312`).

### P1: High
1. **Tambahkan focus trap (`Tab`/`Shift+Tab`) di `StudioModal.tsx`** dan perbaiki listener `Escape` di `FloatingToolPanel.tsx` agar tunduk pada `event.defaultPrevented` serta modal aktif.
2. **Render Grid & Guides tetap aktif pada `Tiled Mode`** (`render.ts:473-487`).
3. **Perbesar seluruh kontrol bottom sheet mobile Layers & Frames menjadi minimal `44×44px`** (`mobile-shell.css:943-1021`).
4. **Tambahkan *rAF coalescing* pada pointer drag seleksi/marquee (`usePointerAndGestureController.ts`)** serta pisahkan transform pan/zoom/rotate dari kalkulasi ulang `applyDocumentEffectStack` (`useEditorHistory.ts`).
5. **Aktifkan snapping opsional pada freehand drawing (`useStrokeEngine.ts`)** dan ubah Tab Guides di `CanvasToolsDialogs.tsx` agar dapat diedit langsung (inline input, preset Center/Thirds, Clear All).

### P2: Medium
1. **Terapkan layer composite cache di `model.ts`** dan pindahkan GIF/APNG/ZIP encoding ke Web Worker.
2. **Perbaiki interop `.psd` (`lsct` group divider), `.aseprite` (tilemap layer/cel animasi), dan Indexed PNG (`tRNS`)** di `formats.ts`.
3. **Ubah `initStudioStorage()` menjadi lazy-load metadata** (`storage.ts`) dan lakukan dynamic import per bahasa di `locale.ts` untuk memangkas ukuran awal & precache PWA 6,7 MB.
4. **Perbaiki UX `ColorPickerModal.tsx`** (tampilkan seluruh swatch palet + indikator mode `indexed8`), hapus destinasi backup *decoy* `iCloud` (`SettingsModal.tsx`), perbaiki cycling 1-arah di `ContextActionRail.tsx`, dan tambah ekspor WebM/MP4.

### P3: Low
1. **Dekomposisi bertahap God Modules** (`model.ts`, `App.tsx`, `SettingsModal.tsx`, `pixquareTools.ts`).
2. **Retire cabang legacy grid & classic tilemap layer** setelah kompatibilitas migrasi terverifikasi penuh.
3. **Tambahkan Tiled Map Import (`.tmj` / `.tmx`)** untuk melengkapi ekspor Tiled JSON.
