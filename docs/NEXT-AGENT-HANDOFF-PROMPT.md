# Next Agent Handoff Prompt — PXLB Studio

Salin seluruh isi di bawah garis pemisah ini dan kirimkan langsung ke agent berikutnya:

---

```markdown
# Handoff Task — PXLB Studio (`/app/applet`)

Kamu melanjutkan pengembangan **PXLB Studio** (`apps/studio-web` + `packages/document` + `packages/engine`) dari state terbaru yang sudah terverifikasi hijau. Ikuti protokol kerja di `docs/handoff-promt.md` dan roadmap di `docs/ROADMAP-LANJUTAN.md`.

## 1. Kondisi Terakhir (Verified Baseline)
- **Baru Selesai & Diverifikasi:**
  - Unified Grid & Perspective Guides (`docs/features/canvas/grid/CNV-GRD-unified-grid-and-perspective.md`).
  - Lossless Pixel Clipboard v2 & `FloatingPasteSession` (`docs/features/selection/SEL-CLP-lossless-clipboard-and-floating-paste.md`).
- **Checks Terakhir Hijau:**
  - `npm test` → 89 test files, 570 Vitest unit tests pass.
  - `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json` pass.
  - `npm run guard:boundaries` pass.
  - Playwright E2E terbaru pass (`apps/studio-web/e2e/unified-grid.spec.ts`, `apps/studio-web/e2e/selection-clipboard.spec.ts`).
- **Tracker (`docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`):** `47 VERIFIED`, `266 IMPLEMENTED`, `1 PENDING` (`FIO-ECO-002`).

## 2. Fokus Tugas Sekarang — Fase 1: Proper Selection-to-Move & Tool Workflow UX
Saat ini di editor, setelah user menekan `Ctrl+A` (`Mod+A`) atau membuat seleksi dengan `Selection` tool:
- Drag di dalam area seleksi masih membuat seleksi baru (bukan memindahkan objek terseleksi).
- Tombol `Arrow` (`1px` / `Shift+Arrow` `8px`) hanya menggeser saat `FloatingPasteSession` aktif, belum saat seleksi biasa aktif.
- User masih harus pindah ke tool `Move` (`M`/`V`) atau `Transform` (`Mod+T`) dulu untuk menggeser objek yang diseleksi.

### Langkah Eksekusi Wajib
1. **Inspeksi kode terkait terlebih dahulu** sebelum mengedit:
   - `apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts`
   - `apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts`
   - `apps/studio-web/src/editor/interaction/useOverlaySessions.ts`
   - `apps/studio-web/src/editor/controllers/useSelectionClipboard.ts`
   - `apps/studio-web/src/editor/state/useEditorHistory.ts`
   - `apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx`
   - `apps/studio-web/src/editor/config/keyboardShortcuts.ts`

2. **Implementasikan flow Selection → Move/Nudge yang proper:**
   - **Drag-inside-selection to move (Desktop / Pointer):**
     - Saat `tool === 'selection'` (untuk `box`, `ellipse`, `lasso`, `wand`, maupun `polygon` yang sudah di-commit) dan `selectionMode === 'replace'` tanpa modifier boolean:
       - Ketika hover di dalam area `selection` aktif (`selection.mask` / bounds), ubah kursor kanvas menjadi `move`.
       - Ketika pointer down & drag dimulai di dalam `selection` aktif, langsung jalankan non-destructive selection move (jaga konsistensi `indexed8` & `rgba8`, transparansi/alpha, off-canvas pixel retention, serta `livePreviewPixelsRef` agar tidak flicker).
       - Klik singkat di luar seleksi tetap deselect; drag di luar seleksi membuat seleksi baru.
       - `Alt+Drag` di dalam seleksi melakukan clone-drag (duplikat lalu geser tanpa menghapus piksel sumber).
     - **Keamanan Touch / Mobile:** Pada perangkat touch (tanpa hover), pastikan drag tidak gampang bentrok dengan pembuatan ulang seleksi dan tetap nyaman lewat handle/action rail yang jelas.
   - **Direct Arrow Nudge pada seleksi aktif:**
     - Saat `selection !== null` (termasuk segera setelah `Mod+A` / `Ctrl+A`) dan fokus bukan di input/modal, tekan `ArrowLeft/Right/Up/Down` langsung menggeser objek terseleksi `1px` (`Shift+Arrow` = `8px`) tanpa harus ganti ke tool `Move`.
     - Pastikan commit & Undo/Redo rapi (tidak memecah history stack menjadi puluhan langkah per `1px` bila ditekan berurutan; commit bersih saat `Enter`, deselect, ganti tool, atau mulai tool baru, dan `Escape` membatalkan dengan bersih).
   - **Audit Konsistensi Antar-Tool:**
     - Pastikan `Move` (`M`/`V`), `Transform` (`Mod+T`), `FloatingPaste` (`Mod+V`/`Mod+J`), `Selection`, `Space` pan, `Escape`/`Enter`, dan pembatalan `pointercancel` / two-finger gesture tetap sinkron tanpa state tertinggal.

3. **Testing, Dokumentasi & Verification Gates:**
   - Tambah unit test Vitest (hit-test mask seleksi, clone-drag, arrow nudge, `indexed8` & `rgba8`, Undo/Redo).
   - Tambah/perbarui Playwright E2E test di `apps/studio-web/e2e/` untuk menguji:
     - `Ctrl+A` → `Arrow` / `Shift+Arrow` nudge + `Enter` / Undo.
     - Drag di dalam seleksi untuk move + klik di luar untuk deselect + `Alt+Drag` clone-drag.
     - Skenario viewport mobile/touch.
   - Jalankan dan pastikan **semua hijau**:
     - `npm run guard:boundaries`
     - `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`
     - `npm test`
     - Playwright E2E terkait (desktop + mobile).
   - Perbarui dokumentasi fitur terkait (`docs/features/selection/...`), `docs/ROADMAP-LANJUTAN.md`, serta `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md` dan `docs/implementations/AGENT-HANDOFF-REPORT.md` jika relevan.

## 3. Batasan Arsitektur & Kualitas
- Jaga boundary package: `packages/document` dan `packages/engine` tidak boleh mengimpor UI/browser/OAuth logic.
- Tidak boleh ada data mock, telemetry/status log internal di UI, atau pelemahan test.
- Setelah Fase 1 tuntas & terverifikasi, lanjutkan ke fase berikutnya di `docs/ROADMAP-LANJUTAN.md` (`IMPLEMENTED → VERIFIED` sweep lalu `FIO-ECO-002`).
```
