# Audit Remediation Handoff Prompt — PXLB Studio

Salin seluruh blok di bawah garis pemisah ini dan kirimkan langsung kepada agent berikutnya:

---

```markdown
# Handoff Task — Audit Remediation & Hardening PXLB Studio (`/app/applet`)

Kamu melanjutkan perbaikan **PXLB Studio** (`apps/studio-web`, `packages/document`, `packages/engine`, `packages/volumetric`) berdasarkan hasil audit menyeluruh yang sudah disimpan di **`docs/audit/COMPREHENSIVE-STUDIO-AUDIT.md`**.

Jangan mengubah arsitektur inti yang sudah stabil (seperti `createStrokeCompositor`, alur clipboard/floating paste, engine tilemap/autotiling, dan Google Drive sync), serta jangan memperkenalkan implementasi mock atau mengorbankan workflow pixel art 2D.

## 1. Baseline & Verifikasi Awal
- Vitest (`npm test`): 93/93 file, 601/601 test lulus.
- TypeScript (`tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`) & `npm run build` lulus.
- **2 E2E test yang tercatat GAGAL saat audit (`--trace=off` sekuensial):**
  1. `apps/studio-web/e2e/adaptive-workspace-panels.spec.ts:114` — dialog `"Crash Recovery"` (`Recover Unsaved Artwork?`) muncul tak terduga saat `page.reload()` setelah perpindahan mode 2D ↔ 3D dan memblokir UI.
  2. `apps/studio-web/e2e/volumetric-workflow.spec.ts:312` — timeout 30 detik pada viewport mobile `390×844` saat perpindahan tab face volumetric (`vol-face-tab-right`).

## 2. Daftar Tugas Terprioritas (Kerjakan Berurutan per Fase)

### Fase 1 — P0: Data Safety, Format Fidelity & E2E Stability
1. **Konfirmasi Destruktif Link Cel (`apps/studio-web/src/editor/controllers/useLayerController.ts:710-735`):**
   - `handleToggleLinkActiveCel` saat ini mengirim `confirmReplace: true` secara diam-diam. Ubah agar memeriksa apakah cel target memiliki konten piksel non-kosong; jika ya, tampilkan konfirmasi non-destruktif (`StudioModal` / dialog in-app, bukan `window.confirm`) sebelum menimpa cel.
2. **Hapus Silent Downscale 128px pada Image Drop (`apps/studio-web/src/editor/imageDrop.ts:141-144`):**
   - `createDocumentFromImageFile` memaksa gambar `>128px` turun ke `maxDim = 128`. Gunakan dimensi asli gambar selama masih berada di dalam batas RAM perangkat (`maxDim` dari `model.ts`) atau tawarkan pilihan ukuran agar pixel art/spritesheet tidak rusak.
3. **Preservasi `doc.grid` & `perspectiveGuides` di `.px` Binary (`apps/studio-web/src/editor/pxFormat.ts:1218-1381, 1897`):**
   - `encodePxBinary` belum menyimpan Unified `doc.grid` (`GridConfig` + `perspectiveGuides`) dan `decodePxBinary` membuang 16 byte `CanvasGrid`. Simpan konfigurasi grid lengkap ke dalam ekstensi `PXEX` (atau chunk ekstensi aman yang backward-compatible) dan pulihkan saat decode. Tambahkan unit test round-trip di `pxFormat`.
4. **Perbaiki 2 E2E Failures:**
   - Telusuri mengapa perpindahan mode 2D ↔ 3D memicu kemunculan modal `"Crash Recovery"` saat reload pada `adaptive-workspace-panels.spec.ts:114` dan perbaiki mekanisme sinkronisasi/clear draft agar reload tetap bersih.
   - Telusuri & perbaiki penyebab macet/timeout saat klik `vol-face-tab-right` pada mobile `390×844` di `volumetric-workflow.spec.ts:312`.

### Fase 2 — P1: Accessibility, Rendering, Mobile Hit Targets & Drawing/Drag Performance
1. **Modal Focus Trap & Escape Isolation:**
   - Tambahkan focus trap (`Tab` / `Shift+Tab` berputar di dalam dialog) pada `apps/studio-web/src/editor/components/StudioModal.tsx:45-107` (saat ini `Shift+Tab` bocor ke belakang modal).
   - Perbarui listener `Escape` di `apps/studio-web/src/editor/components/FloatingToolPanel.tsx:168-174` agar memeriksa `event.defaultPrevented` serta keberadaan `.studio-modal-backdrop` / `[role="dialog"]` aktif selain `.color-picker-modal`, sehingga menutup modal tidak ikut menutup panel floating di bawahnya.
2. **Grid & Guides pada `Tiled Mode` (`apps/studio-web/src/editor/render.ts:473-487`):**
   - Hapus/ubah *early return* saat `options.tiledMode === true` agar Pixel Grid, Unified Grid, Guide Lines, dan Perspective Guides tetap ter-render pada viewport.
3. **Mobile Touch Targets `>= 44×44px` (`apps/studio-web/src/styles/02-layout/mobile-shell.css:943-1021`):**
   - Naikkan ukuran seluruh kontrol interaktif di bottom sheet mobile **Layers** (23 kontrol `<44px`) dan **Frames** (20 kontrol `<44px`), termasuk `layer-autolink-*` (`20×20px`), input durasi frame (`38×22px`), `cel-cell` (`36×30px`), dan tombol toolbar (`36×36px`) agar memenuhi minimal `44×44px` tanpa horizontal overflow.
4. **Optimasi `pointermove` Drag & Viewport Pan/Zoom:**
   - Terapkan `requestAnimationFrame` coalescing untuk drag seleksi/move dan marquee di `apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts:2015-2088` agar mutasi mask, state React `setSelection`, dan compositing tidak berjalan sinkron berlebih per pointer event.
   - Pisahkan transform pan/zoom/rotation di `useEditorCanvasRenderer` (`apps/studio-web/src/editor/state/useEditorHistory.ts:482-540`) agar tidak memicu komputasi ulang `applyDocumentEffectStack` saat kanvas tidak berubah isi pikselnya.
5. **Freehand Snapping Opsional & Editable Guides (`useStrokeEngine.ts`, `CanvasToolsDialogs.tsx`):**
   - Dukung snapping ke grid/guide pada freehand tools ketika pengguna mengaktifkan snap brush/guide.
   - Ubah koordinat Guide di `CanvasToolsDialogs.tsx` dari `<span>` read-only menjadi kontrol yang bisa diedit langsung, ditambah preset cepat (Center, Rule of Thirds) dan Clear All.

### Fase 3 — P2: Interop, Caching, Worker & UX Polish (Setelah P0 & P1 Hijau)
1. Perbaiki interop `.psd` (`lsct` group divider), `.aseprite` (tilemap layers & animasi cel), dan Indexed PNG (`tRNS` alpha table) di `apps/studio-web/src/editor/formats.ts`.
2. Tambah layer composite cache di `model.ts` (menjaga imutabilitas history `MAX_HISTORY_STEPS = 32`) dan pindahkan encoding GIF/APNG/ZIP ke Web Worker.
3. Lazy-load metadata gallery di `storage.ts`, hapus opsi backup decoy `iCloud` di `SettingsModal.tsx:3120-3123`, perbaiki batas 24 warna palet + indikator `indexed8` di `ColorPickerModal.tsx:829-838`, dan dukung dynamic import per bahasa di `locale.ts` untuk memangkas precache PWA (~6,7 MB).

## 3. Aturan Kerja & Verification Gates Wajib
- **Dilarang paralel menjalankan Playwright** — selalu jalankan `npx playwright test ... --config apps/studio-web/playwright.config.ts --trace=off` secara sekuensial agar `test-results/` tidak race.
- **Jangan mulai dev server dengan `npm run dev` atau `vite`** (platform sudah menjalankan server di port 3000; gunakan `restart_dev_server` jika perlu).
- **Wajib lolos sebelum menyelesaikan tugas:**
  1. `npm test` (Vitest)
  2. `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`
  3. `npm run build`
  4. Seluruh suite Playwright terkait perubahan + **konfirmasi hijau** pada `adaptive-workspace-panels.spec.ts` dan `volumetric-workflow.spec.ts`.
```
