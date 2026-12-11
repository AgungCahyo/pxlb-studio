# PXLB Studio — Roadmap Pengembangan Lanjutan

**Tanggal Pembaruan:** 2026-12-11  
**Basis State Terverifikasi:**
- **Test Suite:** 91 file Vitest / 577 unit test lulus (`npm test`), TypeScript `tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json` lulus, `npm run guard:boundaries` lulus.
- **Playwright E2E Terbaru:** `klaster1-selection-transform.spec.ts`, `text-preview.spec.ts`, `text-manipulation.spec.ts`, `text-handles.spec.ts`, `selection-move-ergonomics.spec.ts`, `selection-clipboard.spec.ts`, `unified-grid.spec.ts`, `barless-floating-ui.spec.ts`, `interaction-polish.spec.ts`, `stabilizer-rail.spec.ts`, `line-curve-mode.spec.ts`, dan suite `editor.spec.ts` terkait lulus.
- **Fitur Terbaru yang Baru Diselesaikan & Diverifikasi:**
  - Selection Masks & Opacity (`docs/features/selection/SEL-MASK-lasso-polygon-wand-boolean.md`)
  - Transform Scale/Perspective, RotSprite, Move Ops, Handy Joystick Nudge & Liquify (`docs/features/transform/TRF-CORE-scale-perspective-rotsprite-liquify.md`)
  - Text Tool Fonts, Zoom-Synced Live Preview & AA Threshold (`docs/features/drawing/FXP-TXT-text-tool-fonts-preview-and-aa.md`)
  - Community Godot 4 & Unity `.px` Importer Plugins (`docs/features/file-format/FIO-ECO-002-godot-unity-px-importers.md`, `integrations/godot-px-importer/`, `integrations/unity-px-importer/`)
- **Status Tracker (`docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`):**
  - `VERIFIED`: **69 / 314** (22.0%)
  - `IMPLEMENTED`: **245 / 314** (78.0%)
  - `PENDING`: **0 / 314** (0.0%)

---

## Fase 1 — Tool Ergonomics & Selection-to-Move Flow *(SELESAI & TERVERIFIKASI — 2026-12-10)*

Seluruh flow ergonomis seleksi ke pemindahan piksel (`SEL-TOL-001`, `SEL-TOL-002`, `SEL-TOL-006`, `SEL-MOD-002`, `TRF-MOV-001`) telah diimplementasikan dan terverifikasi di `docs/features/selection/SEL-MOV-context-aware-move-and-nudge.md`.

---

## Fase 2 — Verification & Documentation Sweep (`245 IMPLEMENTED → VERIFIED`) *(Sedang Berjalan)*

1. **Klaster 1 — Selection, Move, Transform, Liquify & Text (`SEL-*`, `TRF-*`, `FXP-GEN-002..004`)** *(SELESAI — 2026-12-11)*
   - Terverifikasi lewat `e2e/klaster1-selection-transform.spec.ts`, `e2e/text-preview.spec.ts`, `e2e/text-manipulation.spec.ts`, `e2e/text-handles.spec.ts`, `pixquareTools.test.ts`, `textTool.test.ts`, dan `model.test.ts`: **16 item** dipromosikan ke `VERIFIED`.
   - *Catatan jujur*: `TRF-MOV-002` (multi-layer/group simultaneous transform UI), `TRF-MOV-004` (kontrol skew interaktif di overlay), `TRF-SNP-002` (Move 90° snap), dan `TRF-SNP-003` (bounds snapping antar-layer) tetap tercatat `IMPLEMENTED` sampai wiring interaktif + E2E-nya dilengkapi.
2. **Klaster 2 — Drawing, Brush Engine, Shapes, Fill & Symmetry (`DRW-*`, `CLR-*`)** *(Prioritas Berikutnya)*
   - Verifikasi rendering piksel aktual pada canvas untuk brush modes, dithering, stabilizer, pressure curve, shapes, gradient/bucket sampling, eye dropper, color picker & harmony, serta multi-axis symmetry.
3. **Klaster 3 — Layers, Blend Modes, FX, Masks, Timeline & Tilemap (`LYR-*`, `ANI-*`, `TIL-*`)**
   - Uji E2E end-to-end layer groups, blend modes, layer FX, linked cels, onion skin, tag loop playback, dan tilemap/tileset sync.
4. **Klaster 4 — Gallery, Storage, Cloud Sync, PWA & Import/Export (`GAL-*`, `FIO-*`, `UIW-*`)**
   - Verifikasi IndexedDB persistence, quota handling, Google Drive sync/conflict flow, PWA offline cache, dan roundtrip `.px` / `.aseprite` / `.psd` / sprite sheet.

---

## Fase 3 — Ecosystem Closure (`PENDING → 0`) & Release Hardening

1. **Item `PENDING` Terakhir (`FIO-ECO-002`) — *SELESAI & TERVERIFIKASI (2026-12-11)***
   - Plugin Community **Godot 4** (`integrations/godot-px-importer/`) dan **Unity UPM** (`integrations/unity-px-importer/`) telah dibuat lengkap dan diverifikasi via `apps/studio-web/src/editor/pxImporterPlugins.test.ts` terhadap fixture `.px` nyata dari `encodePxBinary` (`0 PENDING` tersisa).
2. **Release Hardening Gate:**
   - Pastikan full `playwright` suite (desktop + mobile + PWA offline) dijalankan berurutan hingga seluruh `245 IMPLEMENTED` tersapu ke `VERIFIED`.
