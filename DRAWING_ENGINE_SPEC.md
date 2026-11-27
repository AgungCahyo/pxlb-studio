# DRAWING_ENGINE_SPEC.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026 · **Status:** APPROVED WITH NOTES — Gate 0 closed; bukan otorisasi implementasi.  
**Implementation sync:** M1.3.1–M1.3.4 add byte operations, color semantics, region operations, and explicit conversion in `@pxlb/engine`. `Engine.apply`, compositor, renderer instructions, and tools are not implemented yet.  
**Sumber:** `EXISTING_STUDIO_AUDIT.md` §2.3, `[ws]/docs/PHASE_2_DEEP_OBSERVATION.md` §3, §6, `EDITOR_DOMAIN_MODEL.md`.

> Semua angka performa di dokumen ini adalah **target sementara PXLB**, bukan hasil benchmark final dan bukan klaim tentang Pixquare. Baseline harus diukur pada M0 sebelum angka dikunci.

## Ringkasan format audit

- **Apa yang diperiksa:** renderer, brush, fill, selection, transform, text, dan pipeline preview/commit di `PixelBoard.tsx` + `lib/pixel*.ts`.
- **Apa yang ditemukan:** algoritma inti sudah deterministik; tool logic bercampur dengan state machine UI; tidak ada render pass terpisah.
- **Apa yang sudah tersedia:** dirty rect, dither Bayer, pressure, scanline fill, selection mask, transform, text object.
- **Apa yang perlu diperbaiki:** sampling source, XOR, preview non-mutating, full-frame invalidation, determinisme random.
- **Apa yang perlu dibangun:** `Engine.apply`, `RenderInstructions`, pass pipeline, brush lanjutan, cancellable fill.
- **Risiko teknis:** byte drift saat porting, dirty accounting, palet penuh, overlay stale, preview/commit mismatch.
- **Keputusan yang dibutuhkan:** DEC-02, DEC-05, DEC-09–DEC-11.
- **Langkah berikutnya:** setujui operation contract, lalu M2 mem-port dengan golden fixture sebelum tool baru.

## 1. Definisi

Drawing engine adalah kumpulan fungsi murni yang mengubah `ProjectDocument` menjadi dokumen baru + `DirtyRegion[]`, tanpa DOM, React, atau canvas. Ia menerima operasi bertyped dari tool controller.

**Handoff M1.2:** `ProjectDocument`, `Cel`, `PixelBuffer`, dan operasi structure dasar sudah tersedia dari `@pxlb/document`. Operasi piksel pada spec ini belum dibangun. Engine M1.3 harus memakai `PixelBytes` yang read-only: baca via `byteAt()`/`toUint8Array()` (salinan), tulis lewat API `document` yang melakukan copy-on-write, dan jangan pernah menyimpan typed array milik caller di dalam snapshot.

```ts
type Op =
  | { type: "stroke"; points: PixelPoint[]; brush: BrushSettings; symmetry: SymmetryConfig }
  | { type: "fill"; origin: PixelPoint; options: FillOptions; sampling: SamplingSource }
  | { type: "shape"; kind: "line"|"rect"|"ellipse"|"polygon"|"bezier"; geom: ShapeGeom; style: StrokeStyle }
  | { type: "select"; shape: SelectionShape; mode: SelectionCombineMode }
  | { type: "transform"; target: TransformTarget; params: TransformParams; interpolation: Interpolation }
  | { type: "commitText" | "rasterizeText" | "erase" | "sampleColor" };

type EngineResult = {
  document: ProjectDocument;
  dirty: DirtyRegion[];
  notices: EngineNotice[];       // palette-full, skipped-locked, approximated-colour, dll.
};
```

## 2. Pipeline

```text
PointerSample[]
  → viewToPixel(sample, camera)        // pembulatan deterministik, DPR-aware
  → toolStateMachine.preview()         // overlay, belum mutasi dokumen
  → Op (saat commit)
  → guard: locked / alphaLock / textLayer / cel link / palette bounds
  → engine.apply(op)                   → {nextDocument, dirty, notices}
  → history.commit(transaction)
  → renderer.render(passes, dirty)
  → UI derived state patch
```

Aturan:
- **Preview tidak pernah menulis dokumen.** Shape draft, gradient drag, transform handle, floating selection, dan brush cursor adalah overlay.
- **Commit adalah satu transaksi history** (lihat `HISTORY_SYSTEM_SPEC.md`).
- `DirtyRegion` dinyatakan dalam koordinat dokumen; renderer yang mengubahnya ke koordinat view.
- Operasi yang ditolak mengembalikan `EngineNotice` yang bisa ditampilkan UI; engine tidak memunculkan alert/dialog.

## 3. View transform

- `viewToPixel` dan `pixelToView` memakai satu rumus yang sama dengan hit-testing (existing: `pointerToCell`, `viewDeviceTransform`, `snapCssScaleToDevicePixels`).
- Zoom/pan/rotasi view **tidak** mengubah piksel; rotasi dokumen (`rotate90Cw`) adalah operasi berbeda.
- Skala perangkat dibulatkan ke integer device pixel; origin dibulatkan agar piksel tetap tajam pada DPR 1/1.5/2/2.625.
- Anchor pinch zoom: titik tengah dua jari tetap berada di bawah jari setelah zoom (DESIGN DECISION).
- Fit: margin minimal 1 piksel CSS, zoom dibatasi step/project yang sudah ada.

## 4. Operasi inti

### 4.1 Stroke & brush

```ts
interface BrushSettings {
  size: number;              // 1..32 integer
  shape: "square" | "circle";
  opacity: number;           // 0..1
  flow: number;              // 0..1
  hardness: number;          // 0..1
  spacing: number;           // 0..1 dari size
  pressureEnabled: boolean;
  stabilizer?: { enabled: boolean; strength: number };
  pixelPerfect?: boolean;
  brushType?: "solid" | "spray" | "jumble" | "blur" | "contour";
  seed?: number;             // wajib bila brushType randomness
  tip?: Uint8ArrayLike;      // custom 1-bit, maks 64x64
}
```

- **KEEP** dari existing: dither Bayer 8×8 untuk coverage pada indexed, opacity sebagai ceiling, flow akumulasi per stroke, spacing lintas segmen, pressure pen-only floor 15%, custom tip.
- **ADD (DESIGN DECISION):** `pixelPerfect` memakai koridor Bresenham antar sample dan membuang stamp di luar koridor; harus menghasilkan output identik pada zoom 1× dan 32×.
- **ADD:** `stabilizer` menghasilkan titik ter-smooth dengan latency terukur; pengguna bisa mematikan. Tidak boleh mengubah determinisme undo/replay.
- **ADD:** spray/jumble/blur memakai `seed` yang masuk history; tanpa seed, tolak mode ini di dokumen yang mendukung replay.
- Symmetry diterapkan sebagai transform pada **titik/stamp**, bukan dengan menggambar ulang UI. Uji kasus tepi kanvas, dimensi ganjil, dan pusat non-integer.
- Eraser: pada base layer menghasilkan Paper; pada layer lain menulis indeks empty. `alphaLock` dan `locked` menolak erasan.

### 4.2 Fill

- Flood fill 4-connected, scanline, tolerance 0..255 (KEEP). Mode `contiguous | globalReplace` dipertahankan.
- `SamplingSource = "activeLayer" | {layerId} | "visibleComposite"` (ADD). Default `activeLayer` untuk kompatibilitas (DEC-10).
- Destination Selalu layer aktif/cel aktif, source sampling terpisah.
- Tolerance: untuk `indexed8` bandingkan indeks bila `tolerance=0`; bila >0 bandingkan channel RGBA hasil palet. Untuk `rgba8` bandingkan channel langsung. Definisi ini **DESIGN DECISION**, bukan perilaku Pixquare yang terverifikasi.
- Pattern fill 10 pola existing dipertahankan; pola di-anchor ke koordinat dokumen agar tidak bergeser saat zoom/pan.
- Gradient: linear existing (color→Paper, 8 stop) dipertahankan sebagai mode default; ADD multi-stop, second color, radial, dithering, angle snap. Semua preview non-destructive sampai commit.
- Fill besar harus bisa dibatalkan: engine menerima token pembatalan bertipe `AbortSignal`-like; worker opsional setelah profil.

### 4.3 Selection & transform

- Selection mask independent dari piksel (KEEP). Mode: replace/union/subtract/intersect/**xor** (ADD).
- Magic wand = `selectContiguous` + `selectColor` dengan tolerance & `SamplingSource`; hasil adalah mask, bukan efek destruktif.
- Floating selection: layer source temporarily berlubang, clipboard membawa mask+RGBA (KEEP). Commit/Cancel/Undo harus mengembalikan byte-identical.
- Transform target resolution (DESIGN DECISION DEC-11): `selection → active cel content → selected layer content → selected frames`. Target aktif ditampilkan di UI sebelum commit.
- Interpolasi: nearest memindahkan nilai/index tanpa warna baru; bilinear/bicubic menghasilkan warna dan perlu palette resolver + notice bila palette penuh.
- Skew/perspective/Rotsprite: **DEFER** sampai transform dasar & fixture stabil.

### 4.4 Teks & cel

- Text object adalah sumber edit; rasterization adalah op eksplisit. Paint tools menolak text layer sampai di-rasterize.
- Cel linked: edit pada linked cel memicu copy-on-write (DEC-05). Implementasi M1.2: linked cel berbagi reference `PixelBuffer`, `setCelBuffer` meng-clone buffer dan memutus `linkedFrom` hanya pada cel yang diedit, `unlinkCel` meng-clone buffer bersama sebelum memutus link. Engine tidak pernah mengubah semua linked cel secara implisit tanpa notice.
- `linkCel` hanya boleh dipanggil dengan `confirmReplace: true`, menolak link lintas layer/frame yang sama, dan menolak cycle. Operasi ini mengganti buffer cel target sehingga memerlukan konfirmasi eksplisit.

## 5. Render passes

| Pass | Source | Mutates document? | Dirty accounting |
|---|---|---|---|
| `document` | cel composite + layer/group opacity & blend | Tidak | Ya |
| `onionSkin` | frame ±N overlay | Tidak | Pass overlay; tidak ikut dirty piksel |
| `reference` | workspace reference board | Tidak | Independent |
| `selection` | selection mask (marching ants) | Tidak | Overlay |
| `guides` | grid/guide/symmetry lines | Tidak | Overlay |
| `textOverlay` | text object being edited | Tidak | Overlay |
| `toolPreview` | shape/gradient/transform draft | Tidak | Overlay |
| `cursor` | brush footprint/hover sample | Tidak | Overlay |

Renderer mengembalikan `RenderInstructions` (bukan menggambar langsung), sehingga adapter canvas/offscreen bisa diganti (lihat `SYSTEM_ARCHITECTURE.md` §7).

## 6. Performa (target sementara, ukur di M0)

| Operasi | Target awal | Catatan |
|---|---|---|
| Stroke 512×512, brush 8, plain | ≤ 8 ms/commit | existing dither ≈1.7 ms/stroke di bench lama |
| Full composite 3 layer 512² | ≤ 25 ms | plain existing ≈6–25 ms tergantung blend |
| Dirty rect 16×16 | ≤ 1 ms | existing ≈0.17 ms |
| Fill 512² empty | ≤ 20 ms | existing ≈13.6 ms |
| Undo/redo 512² 8 layer | ≤ 16 ms | perlu uji ulang dengan frame/cel |
| Draft autosave serialize | ≤ 50 ms | saat ini serialisasi full-layer tiap 400 ms |

Angka di atas bukan SLA produksi; dipakai untuk memilih optimasi. Jika terlalu mahal, turunkan scope fitur, bukan kualitas piksel.

## 7. Acceptance criteria engine

- [ ] Golden fixture: garis diagonal, brush size ganjil/genap, opacity 0, alpha lock, symmetry xy menghasilkan piksel byte-identical dengan baseline existing untuk mode kompatibel.
- [ ] `pixelPerfect` identik di semua zoom step & DPR.
- [ ] Fill toleransi 0/64/255, transparan, selection clip, dan tiga sampling source lolos uji.
- [ ] Semua overlay pass terbukti tidak mengubah dokumen (hash sebelum/sesudah render sama).
- [ ] Brush dengan `seed` menghasilkan output identik pada replay; tanpa seed mode random ditolak.
- [ ] Transform identity (scale 100%, rotate 0, offset 0) byte-identical untuk nearest/bilinear/bicubic.
- [ ] Cancel floating selection mengembalikan layer & clipboard semula.
- [ ] `EngineResult.dirty` mencakup semua piksel yang berubah (uji properti ACID: dirty rect == bounding box diff).
- [ ] Tidak ada DOM/React import di paket engine.

## 8. Risiko & keputusan

**Risiko:** dirty union menjadi full-canvas saat stroke besar/symmetry; overlay stale bila tidak ikut dirty accounting; determinisme brush random; transform menambah warna dan merusak palet; preview/commit mismatch.

**Keputusan:** DEC-02 (mode piksel), DEC-05 (linked cel), DEC-09 (gesture yang memicu op), DEC-10 (sampling default), DEC-11 (transform target).

**Langkah berikutnya historis:** M1 mengimplementasikan `Engine.apply` untuk stroke/fill/selection/undo dengan golden fixture sebelum menambah tool baru.

## 9. M1.3.1 implementation note (informational)

- `@pxlb/engine` is implemented as a pure core package. It depends only on `@pxlb/document`.
- The available operations are allocation, byte read/write, clear, fill, copy, clone, commit, and equality. These are generic byte operations, not stroke/fill/selection tools.
- `WorkingPixelBuffer` is the only mutable object. Its typed array is private. The immutable snapshot from `@pxlb/document` is never mutated.
- `commitWorkingBuffer()` creates a detached immutable buffer, so linked cel sharing and copy-on-write from M1.2 remain intact.
- Dimension and byte-range validation is mandatory. Shape mismatch is rejected for copy operations.
- Indexed8 and RGBA8 pixel semantics are implemented in §11, region operations in §12, and conversion in §13. Dirty regions and renderer instructions remain M2 work.

**M1.3.1 status:** approved with notes.

## 10. Transparency policy for M1.3.2 (informational)

- Indexed8 transparency is resolved through an engine-level `IndexedTransparencyPolicy`, not by changing `Palette` or `ProjectDocument`.
- `empty-index-0` is the default and treats palette index `0` as transparent. It matches the legacy upper-layer empty rule.
- `paper-index-0` treats index `0` as the opaque Paper color at palette index `0`. It matches the legacy base-layer rule.
- No other palette index is implicitly transparent.
- RGBA8 uses the alpha byte only: `0` transparent, `255` opaque, `1..254` preserved exactly. There is no premultiplication, normalization, or blending in M1.3.2.
- The policy is documented in `EDITOR_DOMAIN_MODEL.md` §11 before implementation. No DEC-01–DEC-15 decision is changed.

## 11. M1.3.2 implementation note (informational)

- Indexed8: `readPaletteIndex`, `immutableReadPaletteIndex`, `writePaletteIndex`, `lookupPaletteColor`, `resolveIndexedColor`, and `resolveIndexedPixel` are available. Palette-link, pixel-index, and palette-index validation is mandatory; 256-color capacity is preserved.
- RGBA8: `readRgbaPixel`, `immutableReadRgbaPixel`, and `writeRgbaPixel` use exact `r, g, b, a` byte order with channel validation. Alpha is never normalized or premultiplied.
- Transparency: index `0` is transparent under the default `empty-index-0` policy; `paper-index-0` resolves it as the opaque Paper color. Only alpha carries RGBA8 transparency.
- Working buffers remain the only mutable representation. The immutable snapshot, palette, and linked cel buffers are never mutated by these operations.
- Explicit tests confirm snapshot isolation, working-buffer isolation, linked-cel isolation through `setCelBuffer`/`unlinkCel`, and no typed-array leak.
- Region operations, conversion, quantization, tools, UI, and history remain deferred for M1.3.2; conversion is added in M1.3.4 (§13).

**M1.3.2 status:** approved with notes.

## 12. M1.3.3 region operations (informational)

- Coordinate convention: top-left origin, integer pixels, half-open `[x, x + width) x [y, y + height)` rectangles.
- `reject` and `clip` are explicit, mandatory modes. No operation silently mixes them; `clipRegion` produces the effective region and `assertRegionFits` guards strict operations.
- Read APIs accept immutable buffers or working buffers and return detached region data. Write APIs accept only working buffers and validate data shape, kind, and palette id.
- Copy APIs support same-buffer (including overlapping), working-to-working, and immutable-to-working transfers. The source region is snapshotted before writing, so overlap-safe copies cost one region-sized allocation, not a full-buffer copy.
- Indexed8 clear requires a valid linked-palette index; RGBA8 clear writes exact RGBA bytes. Alpha is never normalized and the palette is never changed.
- Dirty-region tracking, compositor integration, renderer instructions, and engine tools are still M2/M3 work. The initial benchmark lives in `region-operations.perf.test.ts` and is run with `npm run bench`.

**M1.3.3 status:** approved with notes.

## 13. Conversion policy for M1.3.4

- Indexed8→RGBA8 requires an explicit `IndexedTransparencyPolicy`; palette RGB is preserved and alpha is `0` only for index `0` under `empty-index-0`.
- RGBA8→Indexed8 is explicitly lossy and requires an output `IndexedTransparencyPolicy`. Under `empty-index-0`, alpha `0` maps to transparent index `0`, and partial alpha is either quantized as opaque or mapped to index `0` according to `RgbaQuantizationPolicy.partialAlpha`. Under `paper-index-0`, index `0` is opaque Paper and any alpha below `255` is rejected; transparency is never silently converted to opacity.
- `Indexed8ConversionResult` includes the output `transparencyPolicy`. Callers must resolve or install the buffer with that policy and reject a mismatch with the target layer context (base = `paper-index-0`, upper = `empty-index-0`).
- Unique colors are 24-bit RGB keys in row-major first-appearance order. Index `0` is policy-controlled: transparent under `empty-index-0`, Paper under `paper-index-0`; at most 255 opaque palette colors are appended in both cases.
- Additional distinct RGB colors beyond capacity map to the nearest existing opaque color using squared RGB distance with lowest-index tie-break. No palette entry is silently replaced.
- Both conversions return detached results and never modify the source buffer, source palette, or linked cel buffers.
- The full policy and trade-offs are in `EDITOR_DOMAIN_MODEL.md` §14. DEC-01–DEC-15 are unchanged.

### Implementation note and benchmark

- Implemented in `packages/engine/src/conversion.ts` with public exports from `packages/engine/src/index.ts`. Inputs are immutable buffers; outputs are detached `PixelBuffer`/`Palette` values.
- Validation covers representation, dimensions, byte length, palette id/link/colors, palette indexes, transparency policy, and quantization policy before conversion starts.
- `conversion.perf.test.ts` is run by `npm run bench:conversion` and included in `npm run bench`. It performs one warm-up plus 20/8/3 measured iterations at 64x64/256x256/512x512, covering 4 colors, the full 256-entry Indexed8 palette, 300 unique RGBA8 colors (>256), transparency, and result-memory size. Inputs are asserted valid before timing.
- Local Node 26 averages: Indexed8→RGBA8 0.309/4.634/16.822 ms (4 colors) and 0.555/4.304/15.808 ms (256 colors); RGBA8→Indexed8 0.166/0.988/4.142 ms (4 colors) and 0.717/1.303/4.524 ms (300 unique colors) for 64/256/512. Results are microbenchmarks without GC control and are not browser targets.

**M1.3.4 status:** revised and awaiting owner review.
