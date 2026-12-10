# PXLB Studio — Roadmap Pengembangan Lanjutan

**Tanggal Pembaruan:** 2026-12-10  
**Basis State Terverifikasi:**
- **Test Suite:** 89 file Vitest / 570 unit test lulus (`npm test`), TypeScript `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json` lulus, `npm run guard:boundaries` lulus.
- **Playwright E2E Terbaru:** `apps/studio-web/e2e/unified-grid.spec.ts` & `apps/studio-web/e2e/selection-clipboard.spec.ts` lulus (5/5).
- **Fitur Terbaru yang Baru Diselesaikan & Diverifikasi:**
  - Unified Grid & Perspective Guides (`docs/features/canvas/grid/CNV-GRD-unified-grid-and-perspective.md`)
  - Lossless Pixel Clipboard v2 & FloatingPasteSession (`docs/features/selection/SEL-CLP-lossless-clipboard-and-floating-paste.md`)
- **Status Tracker (`docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`):**
  - `VERIFIED`: **47 / 314** (15.0%)
  - `IMPLEMENTED`: **266 / 314** (84.7%)
  - `PENDING`: **1 / 314** (`FIO-ECO-002` — Community Godot & Unity `.px` Importer plugins)

---

## Fase 1 — Tool Ergonomics & Selection-to-Move Flow *(Prioritas Utama)*

Menghilangkan *friction* alur kerja harian agar perilaku tool langsung *context-aware* setara standar pixel-art editor profesional (Aseprite / Pixquare / Photoshop), tanpa memaksa user bolak-balik mengganti tool.

### 1.1 Context-Aware Selection (`Drag-Inside-Selection to Move`)
- **Kondisi Saat Ini:** Saat `tool === 'selection'` aktif, *drag* di dalam area seleksi masih membuat seleksi baru dan klik singkat membatalkan seleksi.
- **Target UX (Desktop / Pointer):**
  - Saat ada seleksi aktif dalam mode `Replace` (tanpa modifier boolean `Add`/`Subtract`/`Intersect`/`XOR`), mengarahkan kursor ke dalam mask/bounds seleksi mengubah kursor menjadi `move`.
  - **Drag di dalam seleksi** langsung mengangkat & menggeser piksel terseleksi secara non-destruktif (area asal bersih, piksel luar kanvas tetap terjaga sebelum commit, mendukung `indexed8` & `rgba8`, serta sinkron dengan `livePreviewPixelsRef`).
  - **Klik singkat di luar seleksi** = deselect; **Drag di luar seleksi** = buat seleksi baru.
- **Keamanan Touch / Mobile:**
  - Di perangkat touch (tanpa hover cursor), pastikan gestur jari tidak mudah salah menggeser saat user ingin menggambar ulang seleksi—sediakan mekanisme handle/action rail yang jelas dan teruji di viewport mobile.

### 1.2 Direct Arrow Nudge pada Seleksi Aktif
- **Kondisi Saat Ini:** Tombol `Arrow` (`1px`, `Shift+Arrow` = `8px`) baru bekerja ketika `FloatingPasteSession` aktif, belum setelah `Ctrl+A` (`Mod+A`) atau pembuatan seleksi biasa.
- **Target UX:**
  - Saat `selection !== null` (termasuk setelah `Ctrl+A`) dan tidak ada input teks/modal yang fokus, menekan `ArrowLeft/Right/Up/Down` langsung menggeser piksel terseleksi `1px` (`Shift+Arrow` = `8px`) tanpa perlu berpindah ke tool `Move` (`M`/`V`).
  - Pergeseran beruntun dikelompokkan rapi dalam riwayat Undo (commit bersih saat `Enter`, deselect, ganti tool, atau mulai aksi baru; `Escape` membatalkan dengan bersih).

### 1.3 Quick Clone-Drag (`Alt+Drag`) & Konsistensi Antar-Tool
- `Alt+Drag` di dalam seleksi menduplikasi lalu menggeser objek secara non-destruktif (setara `Mod+J` + drag).
- Audit konsistensi `Enter` / `Escape` / `Space` pan / `pointercancel` / pinch gesture di seluruh sesi aktif (`Move`, `Transform`, `FloatingPaste`, `LineCurve`, `LinePolyline`, `Text`) agar tidak ada state tertinggal.

---

## Fase 2 — Verification & Documentation Sweep (`266 IMPLEMENTED → VERIFIED`)

Menutup selisih antara fitur yang sudah terimplementasi (`266`) dan yang sudah terverifikasi formal (`47`) di `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` beserta dokumentasi per-fitur di `docs/features/...`:

1. **Klaster 1 — Selection, Move, Transform & Text (`SEL-*`, `TRN-*`, `DRW-TXT-*`)**
   - Lengkapi Playwright E2E untuk seluruh kombinasi non-rectangular mask, transform/warp, text handle, serta dokumentasi fiturnya.
2. **Klaster 2 — Drawing, Brush Engine, Shapes, Fill & Symmetry (`DRW-*`, `CLR-*`)**
   - Verifikasi rendering piksel aktual pada canvas untuk brush modes, dithering, stabilizer, pressure curve, shapes, gradient/bucket sampling, dan multi-axis symmetry.
3. **Klaster 3 — Layers, Blend Modes, FX, Masks, Timeline & Tilemap (`LYR-*`, `ANI-*`, `TIL-*`)**
   - Uji E2E end-to-end layer groups, blend modes, layer FX, linked cels, onion skin, tag loop playback, dan tilemap/tileset sync.
4. **Klaster 4 — Storage, Cloud Sync, PWA & Import/Export (`GAL-*`, `FIO-*`, `UIW-*`)**
   - Verifikasi IndexedDB persistence, quota handling, Google Drive sync/conflict flow, PWA offline cache, dan roundtrip `.px` / `.pxlb` / `.aseprite` / `.psd` / sprite sheet.

---

## Fase 3 — Ecosystem Closure (`PENDING`) & Release Hardening

1. **Selesaikan Item `PENDING` Terakhir (`FIO-ECO-002`):**
   - Implementasi/validasi Community Godot & Unity `.px` Importer plugins beserta dokumentasi penggunaan dan test validasi format `.px`.
2. **Release Hardening Gate:**
   - Seluruh check wajib hijau: `npm run guard:boundaries`, `tsc`, `npm test`, dan full `playwright` suite (desktop + mobile + PWA offline).
   - Sinkronkan status akhir `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` (`314/314`) dan `docs/implementations/AGENT-HANDOFF-REPORT.md`.
