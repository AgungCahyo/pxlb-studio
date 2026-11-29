# EXISTING_STUDIO_AUDIT.md — PXLB Studio Next

**Tanggal:** 27 November 2026  
**Mode:** AUDIT SAJA — tidak ada kode, dependency, database, atau konfigurasi yang diubah.  
**Repo yang diaudit:** `C:\Users\cahyo\OneDrive\Desktop\Cuy\the commons` (sebutan: `[repo]`, commit `24d6a61`, `prod22`)  
**Workspace dokumen ini:** `C:\Users\cahyo\OneDrive\Desktop\Cuy\studio-engine-pxlb` (sebutan: `[ws]`, saat ini hanya `docs/` + dokumen hasil audit ini)  
**Referensi observasi:** Phase 0–2 di `[ws]/docs/` (`PRODUCT_SPEC.md`, `FEATURE_INVENTORY.md`, `OBSERVATION_MATRIX.md`, `WORKSPACE_TEARDOWN.md`, `UI_COMPONENT_INVENTORY.md`, `INTERACTION_MAP.md`, `PHASE_2_DEEP_OBSERVATION.md`)  
**Gate 0:** CLOSED — **APPROVED WITH NOTES** pada 27 November 2026. Catatan owner mengikat; lihat `DECISION_REVIEW.md` dan `DECISION_LOG.md`.

## Label bukti

| Label | Arti |
|---|---|
| `CODE` | Dibaca langsung dari source `[repo]` saat audit. |
| `TEST` | Dinyatakan dan/atau terlihat pada file uji; **tidak dijalankan** saat audit untuk menjaga repo tetap read-only. |
| `DOC` | Klaim dokumen existing; belum tentu sesuai kode. |
| `REF` | Capability dari observasi Pixquare Phase 0–2; **bukan** bukti bahwa PXLB memilikinya. |
| `ASSUMPTION` / `DESIGN DECISION` | Asumsi atau keputusan desain PXLB, bukan perilaku Pixquare yang terverifikasi. |

> **Penting:** Audit ini tidak menyalin klaim docs lama sebagai fakta. Dokumen repo yang paling akurat adalah `[repo]/docs/STUDIO-ENGINE-AUDIT.md` dan `[repo]/docs/studio/01_SYSTEM_AUDIT.md`, tetapi keduanya juga mengandung angka/klaim yang sudah tertinggal dari kode. Kode adalah source of truth.

> **Penamaan:** `DEC-01…DEC-15` adalah ID **keputusan owner** di dokumen hasil audit ini. Ini berbeda dengan kode `D01…D37` yang dipakai dokumen observasi sebagai **ID sumber/bukti**. Jangan mencampur keduanya.

---

## 1. Apa yang diperiksa

1. **Struktur & stack:** `package.json`, `tsconfig.json`, `vitest.config.ts`, `next.config.ts`, `app/`, `components/`, `features/`, `lib/`, `supabase/`, `tests/`.
2. **Rendering & drawing:** `components/canvas/PixelBoard.tsx` (≈4.6k baris), `lib/pixel.ts` (≈3.3k baris), `lib/pixel-brush.ts`, `pixel-dirty.ts`, `pixel-pattern.ts`, `pixel-transform.ts`, `components/creations/StudioMinimap.tsx`.
3. **Tool & input:** tool union dan props di `PixelBoard.tsx`, `StudioInspector.tsx`, keyboard/pointer handler, `components/canvas/text-tool.ts`, `TextEditOverlay.tsx`.
4. **Layer/selection/color/history:** `lib/pixel-groups.ts`, `pixel-blend.ts`, `pixel-merge.ts`, `pixel-history.ts`, `pixel-palette-library.ts`, `pixel-color-memory.ts`, `components/creations/LayerPanel.tsx`, `LayerStyleControls.tsx`, `DocumentPaletteDialog.tsx`, `ColorPicker.tsx`.
5. **Persistence & I/O:** `lib/creation-metadata-local.ts`, `features/creations/actions.ts`, `lib/validations/creation.ts`, 27 migrasi Supabase, `lib/pixel-import.ts`, `pixel-export-engine.ts`, `pixel-gif.ts`, `pixel-zip.ts`, `pixel-export.worker.ts`, `ExportDialog.tsx`.
6. **Workspace & responsif:** `PlaygroundForm.tsx` (≈2.7k baris), `app/globals.css` token `[data-chrome="playground"]`, route `/[lang]/create/[id]`, `lib/i18n.ts`, PWA/service worker, file-file uji UI.
7. **Dokumen existing:** `docs/STUDIO-ENGINE-AUDIT.md`, `docs/studio/*`, `docs/audit/*`, `docs/master-plan/*`, dan dokumen arsip yang ditandai historical.
8. **Cakupan uji:** inventaris 109 file `*.test.ts` (≈849 kasus `it(` statis); ~350 di antaranya editor-adjacent. Banyak uji UI adalah *source-grep* (membaca file dan mencocokkan regex).

`git status --short` pada `[repo]` sebelum dan sesudah audit: **kosong**.

---

## 2. Apa yang ditemukan

### 2.1 Fondasi arsitektur

- **[CODE]** Aplikasi Next 16 + React 19 + TypeScript 5 + Tailwind 4, Supabase SSR, Zod, Vitest; tidak ada package manager workspace/monorepo dan tidak ada script build library: `[repo]/package.json:5-35`.
- **[CODE]** Editor pixel **bukan** route `/studio`; pixel editor adalah `/[lang]/create/[id]` → `PlaygroundForm` + `PixelBoard`. `StudioForm` adalah editor legacy non-pixel; `StudioNewForm` hanya alias. Lihat `[repo]/docs/studio/01_SYSTEM_AUDIT.md:28-38`.
- **[CODE]** Tidak ada Redux/Zustand. State terbagi: `PlaygroundForm` (chrome/tool/color/dialog/persist), refs di `PixelBoard` (buffer, layer, camera, stroke, selection, history), module singleton `sessionClipboard`, localStorage/IndexedDB, Supabase.
- **[CODE]** Antarmuka `PixelBoardHandle` sudah luas (~60 method) dan menjadi kontrak imperatif antara UI dan engine: `PixelBoard.tsx:297-427`. Ini aset penting: jangan dipecah dengan mengubah kontraknya secara membabi-buta.
- **[CODE]** Sebagian engine sudah murni (`pixel-blend.ts`, `pixel-groups.ts`, `pixel-history.ts`, `pixel-export-engine.ts`), tetapi `lib/pixel.ts` mengimpor konstanta dari `@/lib/site` (`lib/pixel.ts:21`) dan `pixel-color-memory.ts` mengimpor hook React. Boundary engine/UI belum bersih.

### 2.2 Model dokumen & konstanta terverifikasi

| Konstanta | Nilai | Bukti |
|---|---|---|
| Sisi kanvas | 8–1024 | `[repo]/lib/pixel.ts:25-27` |
| Luas kanvas | ≤ 262.144 piksel (512²) | `lib/pixel.ts:32` |
| Palet | maks. 256, indeks 0 = Paper `#FFFDF7` | `lib/pixel.ts:36,218` |
| Layer raster | maks. 8; layer teks maks. 16 | `lib/pixel.ts:206`, `rasterLayerCount` `:2555-2567` |
| Payload source/cover | 512 KiB | `lib/site.ts:83-84` |
| Source version | V1 RLE flatten, V2 layer, V3 opacity/blend/lockAlpha/text, V4 group | `lib/pixel.ts:194-205,2458-2528` |
| Export edge | ≤ 2560 px | `lib/pixel.ts:34` |

Model adalah **true indexed**: setiap layer menyimpan `Uint8Array` indeks palet; RGBA hanya untuk editing buffer dan komposit (`lib/pixel.ts:2399-2414,2981-3054`). Tidak ada per-pixel alpha, tidak ada frame/cel, tidak ada tipe layer reference/tilemap.

### 2.3 Rendering, tool, input

- **[CODE]** Buffer canvas 1:1 + view canvas dengan integer device scale (`snapCssScaleToDevicePixels`), `imageSmoothingEnabled=false`, image rendering `pixelated`; rAF scheduling; dirty-rect compositing; pan/zoom hanya redraw view tanpa recomposite. Lihat `PixelBoard.tsx:897-962,1051-1107`, `lib/pixel-dirty.ts:1-74`.
- **[CODE]** Full-frame invalidation masih terjadi untuk undo, perubahan palet, dan struktur layer (`PixelBoard.tsx:932-937`).
- **[CODE]** 18 tool typed: pencil, circle, eraser, pan, eyedropper, fill, polygon, line, rect, ellipse, bezier, text, gradient, 5 tool seleksi (`lib/pixel.ts:85-104`). Eyedropper mengambil dari komposit (`PixelBoard.tsx:3479-3485`), sedangkan wand/fill masih membaca buffer layer aktif (`PixelBoard.tsx:805-819,3937-3963`).
- **[CODE]** Brush engine sudah memiliki opacity, flow, hardness, spacing, pressure (pen-only, floor 15%), custom tip ≤64×64, dither Bayer deterministik (`lib/pixel-brush.ts:13-43,129-164`). Belum ada pixel-perfect, stabilizer, watercolor, contour, spray/jumble, pressure curve, tilt/azimuth, hover preview, stylus squeeze.
- **[CODE]** Input: pointer capture, coalesced events, wheel zoom, pinch, space-pan, Alt-sample, shortcut hard-coded (`PixelBoard.tsx:3033-3042,3125-3356,3717-4104,4444-4495`). Belum ada gesture arbitrator berdasarkan `pointerType → tool → region`; tidak ada two-finger pan eksplisit, quick-pinch, rotate view, double-tap finish, two/three-finger undo/redo, long-press eyedropper, color-drop, three-finger slide.
- **[CODE]** Transform: move/resize/rotate seleksi dengan handle, dialog scale/rotate/flip/offset + nearest/bilinear/bicubic, preview/commit/cancel (`lib/pixel-transform.ts:16-95`, `TransformDialog.tsx:144-320`). Belum ada skew, perspective, Rotsprite, snapping ke konten layer, target multi-frame.
- **[CODE]** Text adalah objek editable dengan overlay `<textarea>` native, 5×7 bitmap font, rasterize (`text-tool.ts:86-140,355-388`, `TextEditOverlay.tsx:6-14,87-121`). Belum ada import font.
- **[CODE]** Minimap 128×128 ada dan memakai `getViewSnapshot()`/`drawPreview()`/`centerOnCell()`, tetapi tersembunyi di bawah breakpoint `md` (`StudioMinimap.tsx:35-119`).

### 2.4 Layer, seleksi, warna, history

- **[CODE]** Layer runtime: `id`, `name`, `visible`, `locked`, `indices`, `opacity?`, `blend?`, `lockAlpha?`, `group?`, `text?` (`lib/pixel.ts:2530-2549`). Operasi tambah/hapus/duplicate/merge/reorder/rename/visibility/lock/style dan group satu level lengkap (`LayerPanel.tsx:38-60,281-436`, `lib/pixel-groups.ts:4-15`).
- **[CODE]** 14 blend mode di `lib/pixel-blend.ts:13-30` (normal, multiply, screen, overlay, darken, lighten, add, difference, color-dodge, color-burn, hard-light, soft-light, exclusion, subtract). REF menyebut 16 mode termasuk hue/saturation/color/luminosity — **tidak sama**, dan perlu keputusan color-space sebelum ditambah.
- **[CODE]** Alpha lock nyata berbasis transisi indeks 0 → painted (`lib/pixel.ts:2352-2376`, `PixelBoard.tsx:767-802`). Cropping mask, clipping mask, layer effects (color overlay/outline/pattern overlay) **tidak ada**.
- **[CODE]** Selection = rect + mask 1-bit opsional (`lib/pixel.ts:107-110`). Tipe: box/ellipse, contiguous, color, lasso, polygon. Mode: `replace | union | subtract | intersect` (`lib/pixel.ts:1094-1144`) — **XOR belum ada**.
- **[CODE]** Palet true-indexed; add/ensure/replace/remove, library/custom, hex validation (`DocumentPaletteDialog.tsx:130-162`, `pixel-palette-library.ts:35-37`). Kontrak eksplisit **append-only, tidak pernah remap** (`pixel-palette-library.ts:1-5,148-169`; dikunci tes `tests/pixel-palette-library.test.ts:57-67`). Remove color meremap ke Paper (`PixelBoard.tsx:2936-2967`).
- **[CODE]** Picker saat ini satu dialog unified + native input + hex + recent 12/favorites 24; bukan 4 presentasi (HSV/HSL/wheel/RGB) dan color history bersifat workspace-global (`ColorPicker.tsx:262-275,363-411`, `pixel-color-memory.ts:6-9,73-105`).
- **[CODE]** History = snapshot immutable dengan structural sharing; frame memuat layers, active, palette, selection, floating clipboard, groups; 32 langkah + soft cap 48 MiB (`lib/pixel-history.ts:5-14,29-38,49-57,197-239`). Belum ada command registry/transaction boundary untuk operasi batch; batch saat ini mengandalkan coalescing key + 900 ms (`PixelBoard.tsx:1847-1854`).

### 2.5 Persistence, import/export, host

- **[CODE]** Save ke server bersifat **eksplisit**; autosave 400 ms hanya untuk draft lokal (localStorage <120 KB + IndexedDB `commons-pixel-drafts`): `PlaygroundForm.tsx:112-113,313-328,486-487`; `creation-metadata-local.ts:12-25,135-194`.
- **[CODE]** Draft lokal dihapus hanya jika generasi edit tidak berubah saat save sukses (`PlaygroundForm.tsx:381,446-457`); ada guard `beforeunload` (`:489-548,628-675`).
- **[CODE]** Server menyimpan `source.json` + `cover.png` di bucket privat dengan RLS owner-path; cover publik hanya saat published. Tidak ada tabel version history, journal recovery, atau transaksi atomik storage+DB (`supabase/migrations/20261116100000_pixel_creations.sql:11-77`, `features/creations/actions.ts:110-190,383-435`).
- **[CODE]** Import hanya PNG/JPEG/WebP dengan resize nearest, median-cut, dither none/Floyd–Steinberg/ordered, 2–255 warna, dan remap indeks saat gabung palet (`lib/pixel-import.ts:20-26,61-78,307-362,507-605`). Tidak ada import GIF/Aseprite/PSD/project.
- **[CODE]** Export engine murni: PNG/JPEG/WebP/GIF/sprite-sheet/ZIP per-layer, background paper/transparent/custom, scale integer ≤2560 (`lib/pixel-export-engine.ts:15-18,91-97,244-268,422-457`). Encoder GIF LZW 256 warna dan ZIP store-only buatan sendiri (`pixel-gif.ts:28-30,99-165`, `pixel-zip.ts:1-27`). Worker hanya untuk rescale PNG download; dialog export/GIF/import masih main thread (`pixel-export-client.ts:28-85`, `ExportDialog.tsx:136-150`).
- **[CODE] / `DESIGN DECISION`** “Animasi” pada export berarti **layer sebagai frame**, bukan timeline; jangan dianggap milestone animasi selesai. Font, reference board, tilemap belum ada di model.
- **[CODE]** Host coupling terkonsentrasi di server action & form (`features/creations/actions.ts:327-435`, `PlaygroundForm.tsx:38-43`). Engine tidak import Supabase/auth. Ini membuat `HostAdapter` layak dibangun.

### 2.5a Evaluasi constraint Google Drive (keputusan owner)

- **[OWNER DECISION]** Google Drive adalah persistent project storage utama; IndexedDB adalah local working storage/cache; editor tetap dapat dipakai tanpa koneksi Drive; Supabase tetap menangani auth PXLB, metadata, publikasi, dan komunitas.
- **[CODE]** Desain existing **belum** memenuhi constraint ini: tidak ada `ProjectStorageAdapter`, tidak ada revision token/antrean sync/conflict handling, project bytes masih `source.json` + `cover.png` di Supabase Storage, dan OAuth Google tidak ada di mana pun. Yang ada hanya draft localStorage/IndexedDB 400 ms dan explicit save.
- **[DESIGN DECISION]** `HostAdapter` saja tidak cukup. Diperlukan tiga lapis: `ProjectStorageAdapter` (Google Drive), `WorkingStorageAdapter` (IndexedDB), dan `ProjectSyncService` (autosave, antrean, revisi, konflik, recovery). Supabase-HOST adapter tetap untuk metadata/publish.
- **[KEEP]** Parser V1–V4, `PixelBoardHandle`, RLS, dan semantik explicit-save tidak dibuang; mereka menjadi input/legacy path dari lapis storage baru.
- **[DESIGN DECISION]** OAuth/Google Drive API hanya boleh berada di adapter/integration; tidak ada import Google SDK, token, atau `fetch` Drive di `document/engine/tools/input/history`.

### 2.6 Workspace, responsif, performa, dokumen

- **[CODE]** Studio = overlay `fixed inset-0`; rail kiri `md:flex`, inspector kanan `hidden md:flex` lebar 17.5rem, mobile toolbar bawah dengan tab options/color/layers (`PlaygroundForm.tsx:1435-1439,1603-1611,1784-1915`, `StudioInspector.tsx:198`).
- **[CODE]** Token studio: target sentuh desktop 44px, mobile 36px / 32px; tombol layer 28×28px; status save disembunyikan <768px (`app/globals.css:103-180`, `LayerPanel.tsx:100-101`, `PlaygroundForm.tsx:1502-1517`).
- **[CODE]** Dark chrome Studio adalah **keputusan owner** 2026-11-25, bukan drift visual (`docs/audit/STUDIO_INTERACTION_SPEC.md:22`). Jangan “diperbaiki” menjadi Paper-first. Identitas PXLB Paper-first berlaku di luar scope studio; di dalam studio tetap gunakan token studio yang sudah ada.
- **[CODE]** i18n id/en via route `[lang]`; PWA installable; service worker sengaja tidak menyimpan halaman editor/auth — jangan menjanjikan offline editing penuh (`app/manifest.ts:8-43`, `public/sw.js:2,91`).
- **[CODE]/`DOC`** Bottleneck: full-frame invalidation, serialisasi seluruh layer tiap 400 ms, export/GIF main thread, decode import sampai 4096² (~64 MB RGBA) sebelum quantize. Bench lama (bukan hasil audit ini): composite 3 layer 512² ≈6–25 ms tergantung blend, soft brush ≈4× legacy, history 48 MiB cap.
- **`DOC`** Dr dokumen: `PIXEL-EDITOR-TECHNICAL-ARCHITECTURE.md` dan `PIXEL-EDITOR-IMPLEMENTATION-ROADMAP.md` sudah ditandai historical tapi masih menyebut palet 64/V1-only/no-layer; `studio/01_SYSTEM_AUDIT.md:297` bilang “No minimap” sementara `:131` dan kode bilang minimap ada; `docs/studio/PXLB_STUDIO_EXECUTION.md:17-22` bilang M4 layer NOT STARTED; hitungan tes di docs berkisar 599–842 tergantung dokumen. Jangan pakai dokumen arsip sebagai acuan implementasi.
- **`REF`** Observasi Phase 1 secara eksplisit tidak dapat memastikan hierarki visual, empty/error/loading state, dan perilaku lintas perangkat Pixquare. Semua detail UI di blueprint berikut adalah `DESIGN DECISION` PXLB, bukan klaim Pixquare.

---

## 3. Apa yang sudah tersedia

| Subsystem | Status | Bukti ringkas |
|---|---|---|
| Model indexed + format V1–V4 + parser toleran | **KEEP** | `lib/pixel.ts:194-218,2458-2528,3057-3218` |
| Renderer pixel-accurate, DPR integer, dirty rect, minimap | **KEEP / IMPROVE** | `PixelBoard.tsx:897-962,1051-1107`, `StudioMinimap.tsx:35-119` |
| 18 tool, brush options, selection mask, transform, text | **KEEP / IMPROVE** | `lib/pixel.ts:85-109`, `pixel-brush.ts:13-43`, `pixel-transform.ts:16-95` |
| Layer op, 14 blend, alpha lock, group satu level | **KEEP / IMPROVE** | `pixel-groups.ts:4-15`, `pixel-blend.ts:13-30`, `LayerPanel.tsx:281-436` |
| Undo/redo structural sharing 32/48 MiB | **KEEP** | `lib/pixel-history.ts:5-57,197-239` |
| Export PNG/JPEG/WebP/GIF/sheet/ZIP + GIF/ZIP encoder | **KEEP / IMPROVE (worker)** | `pixel-export-engine.ts`, `pixel-gif.ts`, `pixel-zip.ts` |
| Import PNG/JPEG/WebP + quantizer | **KEEP / IMPROVE (sampling & limits)** | `pixel-import.ts:61-78,307-605` |
| Explicit save + local draft recovery + RLS | **KEEP / IMPROVE (journal & conflict)** | `PlaygroundForm.tsx:313-328,446-457`; migrasi Supabase |
| i18n, PWA, token identitas studio, shortcut dasar | **KEEP / IMPROVE (discoverability)** | `lib/i18n.ts`, `app/globals.css:103-180` |
| Uji engine murni | **KEEP / IMPROVE (kurangi source-grep)** | 109 file test; `pixel-brush.test.ts`, `pixel-history.test.ts`, dll. |

**Kesimpulan penting:** PXLB Studio existing **bukan MVP kosong**. Sebagian besar workflow menggambar statis P0/P1 sudah ada dan teruji di level unit. Yang belum ada bukan “pencil”, melainkan **arsitektur paket, model frame/cel, sistem input/gesture, command registry, format project portabel, dan verifikasi browser**.

---

## 4. Gap referensi (Phase 0–2) vs existing

Status: `SUDAH` = ada & layak dipakai; `SEBAGIAN` = ada tapi perlu diperbaiki; `TIDAK ADA` = perlu dibangun; `TUNDA` = tidak masuk fase awal; `UNKNOWN` = referensi pun belum terverifikasi.

| Area / ID | Referensi | Existing | Status | Catatan |
|---|---|---|---|---|
| DOC-01/02/04 | Dokumen eksplisit + ID stabil + schema versi | V1–V4, ID layer ada | SEBAGIAN | Perlu ID dokumen/frame/cel & `projectVersion` baru |
| DOC-05 | Autosave/recovery + status | Draft lokal 400 ms + explicit save | SEBAGIAN | Status save disembunyikan di mobile; tidak ada journal server |
| STO-01..04 | Drive primary, IndexedDB cache, offline, sync/conflict | Supabase Storage + localStorage/IndexedDB draft | TIDAK ADA | Constraint owner belum didukung; perlu storage adapter + sync service |
| REN-01/03/04/05 | Pixel-accurate, checkerboard, view vs pixel transform, overlay | Sudah, tapi pass overlay masih bercampur | SEBAGIAN | Perlu pipeline pass untuk onion skin/reference/guide |
| REN-06 | Minimap | Ada, hidden di mobile | SEBAGIAN | Bukan gap engine, gap tampilan responsif |
| REN-07 | Rotasi kanvas sebagai view operation | Tidak ada | TIDAK ADA | Jangan campur dengan `rotate90Cw` dokumen |
| TLS-01/02/03 | Pencil/eraser/brush size/opacity/line/shape/fill | Lengkap | SUDAH | Pertahankan determinisme |
| TLS-04 | Eyedropper + sampling modes | Eyedropper komposit; wand/fill layer aktif | SEBAGIAN | Perlu `samplingSource` eksplisit |
| TLS-06/07 | Non-contiguous, tolerance, pixel-perfect | Global replace + tolerance ada; pixel-perfect tidak | SEBAGIAN | `DESIGN DECISION` algoritma pixel-perfect |
| TLS-08/09 | Spray/dither/custom brush | Dither + custom tip; spray tidak | SEBAGIAN | Randomness harus seeded bila masuk history |
| TLS-11 | Text + font import | Text bitmap + rasterize | SEBAGIAN | Font import P2 |
| LAY-01/02/05 | Layer + visibility/lock/alpha lock | Lengkap | SUDAH | — |
| LAY-03/04/09 | Group, blend, cel vs layer opacity | Group 1 level, 14 blend, cel belum | SEBAGIAN | Cel opacity tidak ada karena tidak ada cel |
| LAY-06/07 | Reference layer, clipping/cropping mask | Tidak ada | TIDAK ADA | Jangan disamakan dengan alpha lock |
| COL-01/02 | FG/BG + palette | Palet + warna aktif; bukan model FG/BG eksplisit | SEBAGIAN | Keputusan desain UI |
| COL-03/04 | Color history + 4 picker presentations | Recent/favorites global, 1 picker dialog | SEBAGIAN | Scoping history perlu diputuskan |
| COL-05 | Palette import/export + remap | Import palet ada; remap umum tidak | SEBAGIAN | Remap harus satu transaksi undo |
| COL-07/08 | Indexed mode + indexed PNG | Indexed sudah; indexed PNG belum terverifikasi | SEBAGIAN | Jangan klaim sebelum diuji |
| SEL-01/06 | Rect + preview/commit | Ada | SUDAH | — |
| SEL-02 | 5 tipe (box/ellipse/lasso/polygon/wand) | 5 tipe fungsional (wand = contiguous/color) | SUDAH/SEBAGIAN | Penamaan wand perlu disepakati |
| SEL-03/04 | Transform + copy/cut/paste | Ada (nearest/bilinear/bicubic), clip session | SEBAGIAN | Skew/perspective & OS clipboard tidak ada |
| SEL-05 | XOR mode | Tidak ada | TIDAK ADA | Tambah ke `SelectionCombineMode` + uji |
| ANI-01..09 | Frame, cel, timeline, duration, tag, onion skin, playback | Tidak ada; GIF = layer sebagai frame | TIDAK ADA | Gap struktural terbesar |
| UX-01/04/05 | Responsive workspace, collapse, resize | Desktop rail+inspector, mobile dock; panel tetap | SEBAGIAN | Dock/resize belum ada |
| UX-02 | Shortcut registry | Shortcut hard-coded di board | SEBAGIAN | Perlu command registry + keymap |
| UX-07/08 | Gesture arbitration + stylus | Pointer capture + pressure; tanpa arbitrator | SEBAGIAN | Konflik browser/OS nyata |
| IO-01/02 | PNG + native project | PNG ada; project portabel tidak | SEBAGIAN | `.pxlb` kandidat, bukan keputusan final |
| IO-03/04/05 | GIF import, sprite-sheet export, Aseprite import | GIF export ada, sheet dari layer; GIF/Aseprite import tidak | SEBAGIAN/SEBAGIAN/TIDAK ADA | Nyatakan tested subset |
| IO-06/07 | Aseprite export, MOV | Tidak ada | TUNDA | Codec browser constraint |
| P2-10 | Reference board terpisah dari layer | Tidak ada | TIDAK ADA | `DESIGN DECISION` workspace object |
| P2-11 | Symmetry multi-axis transform-aware | `off/x/y/xy` pada brush | SEBAGIAN | Perlu axis groups + uji tepi kanvas |
| P2-12 | Tilemap + tileset data model | Tidak ada | TIDAK ADA | `DESIGN DECISION` tipe layer baru |

---

## 5. Apa yang perlu diperbaiki & Apa yang perlu dibangun — klasifikasi KEEP / IMPROVE / REBUILD / ADD / DEFER

### KEEP — pertahankan, jangan diganti tanpa alasan

1. Indexed pixel storage + RLE V1–V4 + parser toleran dan writer versi terendah (`lib/pixel.ts`).
2. Konstanta & batas existing (512² area, 256 palet, 8 layer raster) sampai ada keputusan produk mengubahnya.
3. Dirty-rect compositing, integer device scale, coordinate mapping, dan view transform — ini sudah benar dan diuji.
4. Brush coverage engine deterministik (opacity/flow/hardness/spacing/pressure/custom tip).
5. Scanline flood fill + tolerance + pattern + selection clip.
6. Selection mask dan history structural sharing 32/48 MiB.
7. Layer style (opacity, 14 blend, alpha lock) dan group satu level dengan compositing terisolasi.
8. Export engine murni + encoder GIF/ZIP + quantizer import.
9. Explicit-save semantik + draft recovery dengan generation guard, RLS storage, i18n, PWA, token identitas `[data-chrome="playground"]` (dark chrome disengaja).
10. Kontrak `PixelBoardHandle` sebagai boundary sementara sampai paket baru siap.

### IMPROVE — perbaiki tanpa mengganti fondasi

1. Ekstraksi bertahap `PixelBoard`/`PlaygroundForm` menjadi controller+paket; **jangan** drive-by refactor.
2. Command registry bersama untuk menu, shortcut, touch sheet; transaction boundary untuk batch.
3. Sampling source eksplisit untuk fill/wand (`selected | chosen | visible composite`); eyedropper sudah komposit.
4. `SelectionCombineMode` + XOR; uji mask intersect/XOR.
5. Palette sort/reorder dengan index remap + undo + peringatan; kontrak append-only lama dipertahankan sebagai mode kompatibel.
6. Worker untuk GIF/sheet/import; kurangi serialisasi draft full-layer; batasi decode import.
7. Target sentuh mobile 44px, tampilkan status save di mobile, handle transform besar.
8. Ganti uji source-grep dengan uji perilaku DOM/browser untuk interaksi kritis.
9. Bersihkan/karantina docs stale; buat satu decision log aktif.
10. Optimistic concurrency (`updated_at`) dan journal/publish consistency.
11. Memisahkan project bytes dari Supabase Storage: Supabase menyimpan metadata/turunan publish, bukan source of truth project baru.

### REBUILD — bangun ulang bentuknya, bukan algoritmanya

1. **Model dokumen frame→layer→cel** (sebelum UI timeline). Ini bukan V5 yang menimpa V1–V4, melainkan model kanonik baru + adapter legacy.
2. **Pipeline render ber-pass**: document → onion skin → reference → selection → guides → text UI → cursor/preview, dengan dirty region per pass.
3. **Input state machine per tool + gesture arbitrator**, dipisah dari komponen React.
4. **Boundary paket**: `document/engine/tools/input/animation/formats/storage/studio-ui/integrations`; engine bebas React/Next/Supabase/Google SDK.
5. **Format project native** `.pxlb` (manifest + binary payload) menggantikan JSON RLE tunggal untuk project Next — DEC-03 disetujui dengan catatan; adapter V1–V4 tetap dipertahankan.

### ADD — belum ada, perlu dibangun

1. `HostAdapter` (session, metadata, publish, error) + storage adapter: `ProjectStorageAdapter` (Google Drive), `WorkingStorageAdapter` (IndexedDB), dan `ProjectSyncService`.
2. Standalone `apps/studio-web` yang berjalan tanpa auth/cloud.
3. Gestur v1 dengan fallback tombol/slider; keymap registry & in-app shortcut help.
4. Brush pixel-perfect, stabilizer, spray dengan seed deterministik; pressure curve bila didukung API.
5. Radial/multi-stop/dithered gradient; second color; angle constraints.
6. Reference board (workspace object), symmetry multi-axis, tilemap/tileset typed layer.
7. Recovery journal/version history + “recently deleted” bila disetujui.
8. Import GIF subset & project native; export validation (dimensi, jumlah frame).
9. Benchmark fixture + profil memori/CPU + browser test harness.

### DEFER — tunda dengan alasan

1. Real-time collaboration & Common Space (di luar product boundary).
2. Nested group, cropping/clipping mask, layer effects — butuh keputusan alpha/compositing & UX.
3. RGBA/true-color mode atau perubahan 256↔254 palet — menyentuh kontrak, parser, DB, dan tes.
4. Aseprite import/export, MOV, timelapse, animated WebP, 3-layer theme.
5. Gesture pad/joystick, rapid undo/redo, four-finger no-UI, three-finger slide, squeeze/hover stylus.
6. Color adjustment/liquify, font import, tilemap lanjutan di fase awal.
7. Native desktop packaging, offline publish, dan real-time sync antarperangkat. Editing offline ke IndexedDB **tidak** ditunda.

---

## 6. Risiko teknis

| # | Risiko | Dampak | Mitigasi awal |
|---|---|---|---|
| R1 | Ekstraksi `PixelBoard` merusak perilaku brush/selection/floating clipboard | Regresi pada editor yang sudah bekerja | Ekstrak lewat `PixelBoardHandle`, uji golden fixture sebelum memindahkan kode |
| R2 | Uji UI mayoritas source-grep memberi false confidence | Refactor “lolos” tapi browser rusak | Tambah uji perilaku (DOM/browser) untuk gesture, focus, save/recovery |
| R3 | Model frame/cel membengkakkan `HistoryFrame` & payload 512 KiB | Undo memory & publish gagal | Pemisahan history patch/tile-diff, budget uji, payload adapter baru |
| R4 | Perubahan palet (256↔254) atau RGBA tanpa keputusan | Inkonsistensi parser/DB/tes/artwork lama | Deklarasi `DESIGN DECISION`, migrasi berversi, fixture V1–V4 |
| R5 | Gesture bentrok dengan browser scroll/zoom/OS gesture & drawing | Kanvas tidak bisa dipakai di touch | Arbitrasi eksplisit + `touch-action` + fallback tombol; uji perangkat |
| R6 | Docs stale membuat agent mengerjakan ulang fitur yang sudah ada | Buang-buang waktu & regresi | Decision log aktif + label historical; kode sebagai source of truth |
| R7 | Publish = save + status change tanpa transaksi storage/DB | Source/cover tidak sinkron | Idempotent publish + verifikasi + retry |
| R8 | Keymap hard-coded (`y` vs `Ctrl+Y`) & menu pasif | Context action tidak konsisten | Command registry satu arah |
| R9 | Onion skin/reference/symmetry menjadi mutasi piksel | Dokumen rusak | Renderer overlay read-only + uji byte identity |
| R10 | Host adapter bocor Supabase/service-role ke browser | Masalah keamanan | Adapter di server; browser hanya menerima DTO |

---

## 7. Keputusan Gate 0 final (APPROVED WITH NOTES)

| ID | Keputusan | Rekomendasi audit | Status |
|---|---|---|---|
| DEC-01 | Struktur target: monorepo baru di `[ws]` vs fork `[repo]` | Monorepo baru bertahap (strangler), `[repo]` tetap berjalan; tidak ada perubahan sampai blueprint disetujui | **APPROVED WITH NOTES** |
| DEC-02 | Representasi piksel kanonik | `Indexed8` sebagai default kompatibel; `PixelBuffer` union dengan opsi `Rgba8` untuk dokumen baru — hanya jika disetujui | **APPROVED WITH NOTES** |
| DEC-03 | Format project Next | `projectVersion` baru + adapter V1–V4; kandidat ZIP manifest+binary sebagai file project di Google Drive; Supabase menyimpan metadata/turunan publish | **APPROVED WITH NOTES** |
| DEC-04 | Frame/cel masuk fase awal? | Ya, model frame/cel sebelum UI timeline; UI timeline di M6 menurut rekomendasi roadmap | **APPROVED WITH NOTES** |
| DEC-05 | Linked cel | Shared reference + copy-on-write saat edit; duplicate-frame default configurable (default: independent) | **APPROVED WITH NOTES** |
| DEC-06 | Palet 256 vs 254 | Pertahankan 256 untuk kompatibilitas; 254 dicatat sebagai ketidakkonsistenan referensi, bukan keharusan | **APPROVED WITH NOTES** |
| DEC-07 | Color history scope | Workspace global tetap; tambah opsi per-dokumen di M7 | **APPROVED WITH NOTES** |
| DEC-08 | Autosave, Drive sync & recovery | IndexedDB working/cache + autosave; Google Drive persistent primary; antrean sync + revision + conflict handling; Supabase tetap auth/metadata/publish; OAuth terisolasi di adapter | **APPROVED WITH NOTES** |
| DEC-09 | Gesture v1 | Aktif: pan dua jari, pinch zoom, wheel, space-pan, long-press eyedropper, color-drop; tunda undo/redo gesture & mode empat jari | **APPROVED WITH NOTES** |
| DEC-10 | Fill/wand sampling default | Active layer (kompatibel), dengan opsi chosen layer & visible composite | **APPROVED WITH NOTES** |
| DEC-11 | Transform target | Selection → layer content → frames; tentukan satu urutan resolusi target | **APPROVED WITH NOTES** |
| DEC-12 | Target sentuh | 44 CSS px untuk aksi kritis di semua breakpoint; kompromi 36px hanya untuk kontrol non-kritis | **APPROVED WITH NOTES** |
| DEC-13 | Strategi uji browser | Tambah harness DOM/browser (Playwright atau equivalent) sebagai gate sebelum integrasi | **APPROVED WITH NOTES** |
| DEC-14 | Integrasi & rollback | Feature flag/route switch di `[repo]`; rollback sampai acceptance tercapai | **APPROVED WITH NOTES** |
| DEC-15 | Model warna FG/BG vs single active color | Pertahankan single active color + palet sebagai default PXLB; secondary color hanya bila diaktifkan sebagai opsi workspace, bukan mengubah model dokumen | **APPROVED WITH NOTES** |

---

## 8. Langkah berikutnya

1. **Gate 0 CLOSED:** blueprint disetujui `APPROVED WITH NOTES`; detail di `DECISION_REVIEW.md`, `DECISION_LOG.md`, `SYSTEM_ARCHITECTURE.md`, `EDITOR_DOMAIN_MODEL.md`, `DRAWING_ENGINE_SPEC.md`, `TOOL_SYSTEM_SPEC.md`, `INPUT_SYSTEM_SPEC.md`, `HISTORY_SYSTEM_SPEC.md`, dan `IMPLEMENTATION_ROADMAP.md`.
2. **DEC-01–DEC-15 final.** M0 selesai sebagai decision log + baseline; lihat `M0_BASELINE.md`.
3. Tidak membuat workspace/package/CI, tidak menginstal dependency, tidak menulis source code, tidak commit, dan tidak mengubah `[repo]`.
4. Baseline statis & 23 kandidat fixture V1–V4 tercatat; eksekusi benchmark runtime dan ekstraksi payload menyusul di M1 setelah instruksi eksplisit.
5. Pertahankan `[repo]` tetap operasional; integrasi baru lewat adapter + feature flag pada M10.
6. **Berhenti setelah M0.** Tunggu instruksi owner sebelum memulai M1.

---

**Status audit:** SELESAI. Tidak ada file di `[repo]` yang diubah. Seluruh detail yang belum diverifikasi di browser ditandai `CODE`/`TEST`/`DOC`/`UNKNOWN`, bukan diklaim sebagai perilaku terverifikasi.
