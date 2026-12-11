# Next Agent Handoff Prompt — PXLB Studio

Salin seluruh isi di bawah garis pemisah ini dan kirimkan langsung ke agent berikutnya:

---

```markdown
# Handoff Task — PXLB Studio (`/app/applet`)

Kamu melanjutkan pengembangan **PXLB Studio** (`apps/studio-web` + `packages/document` + `packages/engine`) dari state terbaru yang sudah terverifikasi hijau. Ikuti protokol kerja di `docs/handoff-promt.md` dan roadmap di `docs/ROADMAP-LANJUTAN.md`.

## 1. Kondisi Terakhir (Verified Baseline)
- **Baru Selesai & Diverifikasi:**
  - Klaster 1 (`SEL-*`, `TRF-*`, `FXP-GEN-002..004`): `docs/features/selection/SEL-MASK-lasso-polygon-wand-boolean.md`, `docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md`, `docs/features/drawing/FXP-TXT-text-tool-fonts-preview-and-aa.md`.
  - Fase 3 Ecosystem Closure (`FIO-ECO-002` — item `PENDING` terakhir): Godot 4 (`integrations/godot-px-importer/`) & Unity UPM (`integrations/unity-px-importer/`) `.px` Importer plugins + `docs/features/file-format/FIO-ECO-002-godot-unity-px-importers.md`.
- **Checks Terakhir Hijau:**
  - `npm test` → 91 test files, 577 Vitest unit tests pass (termasuk `pxImporterPlugins.test.ts`).
  - `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json` pass, `npm run guard:boundaries` pass, `npm run build` pass.
  - Playwright E2E terbaru pass (`klaster1-selection-transform.spec.ts`, `text-preview.spec.ts`, `text-manipulation.spec.ts`, `text-handles.spec.ts`, `selection-move-ergonomics.spec.ts`, `selection-clipboard.spec.ts`, `unified-grid.spec.ts`).
- **Tracker (`docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`):** `69 VERIFIED`, `245 IMPLEMENTED`, **`0 PENDING`**.

## 2. Fokus Tugas Sekarang — Fase 2: Lanjutan Verification & Documentation Sweep (`245 IMPLEMENTED → VERIFIED`)
1. **Klaster 2 — Drawing, Brush Engine, Shapes, Fill, Eye Dropper & Color (`DRW-*`, `CLR-*`):**
   - Verifikasi E2E & dokumentasikan fitur menggambar yang masih `IMPLEMENTED`: brush modes (round, dither patterns, spray, jumble, contour, watercolor), stabilizer & pressure sensitivity (`DRW-BRS-*`), shapes (filled/outline/polygon/polyline/curve, `DRW-SHP-*`), linear/radial gradient & sampling bucket fill (`DRW-BCK-*`), eye dropper loupe/palette match (`DRW-EYD-*`), serta color picker/palette drag-reorder & harmony (`CLR-*`).
2. **Klaster 3 — Layers, Blend Modes, FX, Masks, Timeline & Tilemap (`LYR-*`, `ANI-*`, `TIL-*`).**
3. **Klaster 4 — Gallery, Storage, Cloud Sync, PWA & Import/Export (`GAL-*`, `FIO-*`, `UIW-*`).**
4. **Opsional Transform Polish (4 item `TRF-*` yang masih `IMPLEMENTED`):**
   - `TRF-MOV-002` (multi-layer/group simultaneous transform UI), `TRF-MOV-004` (interactive skew handles), `TRF-SNP-002` (Move 90° snap toggle), `TRF-SNP-003` (bounds alignment snapping ke layer lain).

## 3. Batasan Arsitektur & Verification Gates
- Jaga boundary package: `packages/document` dan `packages/engine` tidak boleh mengimpor UI/browser/OAuth logic.
- Jangan pernah menandai `VERIFIED` sebelum ada test otomatis + E2E + dokumen `docs/features/...` yang benar-benar lulus pada state kode terakhir.
- **Catatan Penting Playwright & Perf Test:**
  - Jalankan `npx playwright test` secara **sekuensial** (jangan paralel dua proses Playwright agar folder `test-results/` tidak race `ENOENT`).
  - Jalankan `npm run check && npm run build` secara solo agar CPU contention tidak memicu timeout pada `meshing.perf.test.ts`.
```
