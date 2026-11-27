# EDITOR_DOMAIN_MODEL.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026 · **Status:** APPROVED WITH NOTES — Gate 0 closed; bukan otorisasi implementasi.  
**Implementation sync:** M1.2 is approved with notes. M1.3.1–M1.3.4 add core pixel operations, color semantics, region operations, and conversion in `@pxlb/engine`; no DEC has been changed.  
**Sumber:** `EXISTING_STUDIO_AUDIT.md`, `[ws]/docs/PHASE_2_DEEP_OBSERVATION.md` §4–8, `PRODUCT_SPEC.md` §7.1/7.4/7.7/11.

> Semua keputusan di bawah adalah **DESIGN DECISION PXLB**, bukan klaim bahwa Pixquare bekerja demikian. Detail yang belum terverifikasi dari referensi (visual state, batas angka, urutan menu) tetap `UNKNOWN`.

## Ringkasan format audit

- **Apa yang diperiksa:** `PixelSourceV1–V4`, layer/group runtime, palette constraints, selection, dan cel/frame pada observasi Phase 2.
- **Apa yang ditemukan:** model existing indexed satu frame; tidak ada cel, tag, duration, link, mask, atau reference layer.
- **Apa yang sudah tersedia:** ID layer, RLE versi, alpha lock, grup satu level, parser toleran.
- **Apa yang perlu diperbaiki:** strict schema V1–V4, Paper vs empty mapping, palet append-only, mask vs alpha lock.
- **Apa yang perlu dibangun:** `ProjectDocument`, frame/cel/link graph, migrasi berversi, `projectVersion` baru.
- **Risiko teknis:** migrasi merusak karya lama, cel opacity pada indexed, payload multi-frame melewati kuota.
- **Keputusan yang dibutuhkan:** DEC-02–DEC-08.
- **Langkah berikutnya:** setujui entity & invariant, lalu M1 mengimplementasikan `document` + adapter legacy.

## 1. Tujuan model

- Satu model kanonik untuk editor standalone dan editor yang di-integrasikan ke PXLB.
- Dapat merepresentasikan dokumen existing V1–V4 **tanpa kehilangan data**.
- Dapat tumbuh ke frame/cel, reference, tilemap tanpa mengubah kontrak renderer.
- Dokumen statis tetap satu frame sebagai default; keberadaan model frame/cel sejak M1 tidak menambah langkah wajib bagi workflow dokumen statis (DEC-04).
- Memisahkan **data dokumen** dari **state workspace/view** dan **state host**.

## 2. Entitas inti

Implementasi M1.2 memakai bentuk berikut. Ini adalah field nyata di `packages/document/src/types.ts`; field blueprint yang belum dibuat dicantumkan sebagai batasan di §9.

```ts
type Id = string
type PixelColorMode = 'indexed8' | 'rgba8'
type LayerKind = 'raster' | 'group' | 'reference' | 'tilemap'
type CompositeMode = 'replace' | 'union' | 'subtract' | 'intersect' | 'xor'
type BlendMode = string

interface ProjectDocument {
  readonly id: Id
  readonly projectVersion: 1
  readonly pixelVersion: 1 | 2
  readonly engineVersion: string
  readonly legacySourceVersion: 1 | 2 | 3 | 4 | null
  readonly meta: ProjectMeta
  readonly canvas: CanvasSpec
  readonly colorMode: PixelColorMode
  readonly palette: Palette
  readonly rootLayerIds: readonly Id[]
  readonly layers: Readonly<Record<Id, LayerNode>>
  readonly frames: readonly Frame[]
  readonly activeFrameId: Id
  readonly cels: Readonly<Record<Id, Cel>>
  readonly selection: SelectionState | null
  readonly guides: readonly Guide[]
  readonly symmetry: SymmetryConfig
  readonly textObjects: Readonly<Record<Id, TextObject>>
}

interface CanvasSpec {
  readonly width: number              // 8..1024, integer
  readonly height: number             // 8..1024, integer
  readonly background: 'paper' | 'checker' | 'ink'
}

interface ProjectMeta {
  readonly title: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly authorHint: string | null
  readonly tags: readonly string[]
  readonly sourceAttribution: string | null
}

interface LayerNode {
  readonly id: Id
  readonly parentId: Id | null
  readonly kind: LayerKind
  readonly name: string
  readonly visible: boolean
  readonly locked: boolean
  readonly opacity: number            // 0..100
  readonly blend: BlendMode
  readonly children: readonly Id[]    // urutan = z-order untuk group
  readonly alphaLock: boolean         // hanya raster
}

interface Frame {
  readonly id: Id
  readonly name: string
  readonly durationMs: number
  readonly tags: readonly FrameTag[]  // {id,label,color,start,end}
}

interface Cel {
  readonly id: Id
  readonly layerId: Id
  readonly frameId: Id
  readonly buffer: PixelBuffer
  readonly opacity: number            // 0..100
  readonly zIndexOverride: number | null
  readonly linkedFrom: Id | null      // celId; cycle dilarang
}

interface Palette {
  readonly id: Id
  readonly colors: readonly string[]  // hex #rrggbb; maksimal 256
  readonly maxColors: 256
  readonly indexed: boolean
}

interface SelectionState {
  readonly rect: {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }
  readonly combineMode: CompositeMode
}

interface Guide {
  readonly id: Id
  readonly orientation: 'horizontal' | 'vertical'
  readonly position: number
}

interface SymmetryConfig {
  readonly x: boolean
  readonly y: boolean
  readonly axes: readonly number[]
}

interface TextObject {
  readonly id: Id
  readonly layerId: Id
  readonly frameId: Id
  readonly text: string
}
```

`layers` dan `cels` adalah record yang di-key oleh ID; urutan root dan sibling disimpan eksplisit di `rootLayerIds` dan `children`. Reorder tidak mengganti ID.

## 3. Hubungan & invariant

1. **Unik:** satu `Cel` per pasangan `(layerId, frameId)` untuk layer `raster`/`tilemap`. Group tidak punya cel, hanya turunan.
2. **ID stabil:** tidak ada reorder dengan mengganti ID; reorder mengubah array `children` / urutan `layers`.
3. **Link graph:** `linkedFrom` membentuk forest; edit pada linked cel memakai copy-on-write (DESIGN DECISION DEC-05). Tidak boleh ada cycle; unlink menghasilkan buffer baru.
4. **Palette bounds:** setiap indeks `indexed8` < `palette.colors.length`; indeks 0 bermakna Paper/transparent sesuai konteks layer (legacy: Paper di base, empty di layer atas).
5. **Opacity ganda:** `layer.opacity` dan `cel.opacity` berbeda dan dikomposisikan berurutan; keduanya tidak mengubah piksel sumber.
6. **Mask vs alpha lock:** `alphaLock` hanya membatasi perubahan *empty ↔ painted*; `mask.kind = crop|clip` adalah relasi antar layer dan tidak boleh ditulis ke layer source.
7. **Frame tags:** `0 <= start <= end < frames.length`; loop playback berhenti di akhir tag bila diaktifkan.
8. **Selection:** `rect` selalu clip ke canvas; mask opsional ukuran `rect`. Operasi XOR dan intersect harus tertutup (mask hasil tetap valid).
9. **Text:** `textObjects` adalah sumber edit; `raster` cel adalah turunan. Rasterize memutus relasi secara eksplisit dan masuk history.
10. **Reference board & workspace state bukan dokumen:** lihat §6.
11. **Immutability:** operasi engine menghasilkan state baru; buffer boleh di-share tapi tidak pernah dimutasi setelah masuk history.

## 4. Keputusan representasi piksel

```ts
interface PixelBytes {
  readonly length: number
  byteAt(index: number): number
  toUint8Array(): Uint8Array       // selalu defensive copy
}

type PixelBuffer =
  | { readonly kind: 'indexed8'; readonly width: number; readonly height: number; readonly data: PixelBytes; readonly paletteId: Id }
  | { readonly kind: 'rgba8'; readonly width: number; readonly height: number; readonly data: PixelBytes }
```

- **Implementasi M1.2:** byte internal disimpan sebagai `Uint8Array` (`indexed8`) atau `Uint8ClampedArray` (`rgba8`), tetapi tidak pernah diekspos langsung. `PixelBytes` dibekukan dan hanya menyediakan `byteAt()` serta `toUint8Array()` yang menyalin data.
- Constructor publik: `createEmptyPixelBuffer`, `createPixelBufferFromBytes`. Helper: `clonePixelBuffer`, `pixelBufferEquals`, `assertPixelDimensions`, `assertBufferMatchesCanvas`. `createPixelBufferFromBytes` menyalin input caller, bukan menyimpan reference typed array tersebut.
- **Default saat ini:** `indexed8`, karena kompatibilitas dengan V1–V4, 256 warna, dan kontrak komunitas PXLB.
- **Opsi:** `rgba8` untuk dokumen baru bila owner menyetujui (DEC-02). Ini membuka per-pixel alpha, feather, blend non-separable (hue/saturation/color/luminosity), cel opacity sejati, dan mask kualitas lebih baik.
- Engine operations didefinisikan atas `PixelBuffer` abstraction. Operasi yang tidak didukung suatu mode harus **ditolak dengan alasan**, bukan diam-diam didegradasi.
- Konversi `indexed8 → rgba8` destruktif arah satu arah; konversi balik memakai quantizer dengan pratinjau & undo. Konversi wajib eksplisit dan dapat diuji; **tidak ada silent conversion** dan representasi piksel pengguna tidak boleh berubah tanpa tindakan eksplisit.

## 5. Strategi versi, kompatibilitas V1–V4 & storage path

- Format native `.pxlb` memakai tiga sumbu versi yang terpisah: `projectVersion` (format file), `pixelVersion` (representasi piksel), dan `engineVersion` (algoritma deterministik). **Jangan** memakai `V5` yang menimpa `PixelSourceVersion` legacy existing.
- **Alur wajib baca → kanonik → migrasi → simpan:**
  1. `LegacySourceAdapter` membaca sumber V1–V4 dari file lokal, Google Drive pengguna, atau ekspor legacy Supabase. Parser existing tetap dipakai sebagai referensi; sumber asli tidak dimodifikasi dan tidak pernah ditimpa.
  2. Adapter menghasilkan `ProjectDocument` dengan `projectVersion`, `pixelVersion`, `engineVersion`, `legacySourceVersion` asal, dan `MigrationReceipt` berisi checksum SHA-256 sumber, versi adapter, ketiga versi target, serta catatan mapping/warning.
  3. `formats` menyerialisasi dokumen menjadi `ProjectEnvelope` native `.pxlb` (manifest + binary payload). `ProjectSyncService` menulis working copy ke IndexedDB lebih dulu, lalu mengirim envelope ke Google Drive dengan `expectedRevision`.
  4. **Downgrade tidak pernah otomatis.** `ProjectWriter.writeLegacy(document, targetVersion)` hanya dipanggil setelah UI menampilkan peringatan kehilangan informasi dan pengguna mengambil tindakan eksplisit. Writer V4 diizinkan bila tidak ada fitur baru; V1–V3 hanya bila representasinya cukup.
  5. Bila dokumen memakai frame>1, cel link, mask, `LayerEffect`, tilemap, rgba8, text object yang tidak terwakili, `customData` melebihi batas, atau selection mask/floating, writer **menolak dengan error terstruktur**. Peringatan + konfirmasi eksplisit wajib sebelum tindakan apa pun; fitur tidak boleh dibuang diam-diam.
  6. Migrasi adalah fungsi murni `migrate(from, to): Result<Document, MigrationError>`; bila gagal, `MigrationReceipt` tetap menyimpan alasan dan dokumen asli tidak berubah.
- `LegacySourceAdapter` memetakan:
  - V1 → 1 layer raster + 1 frame.
  - V2 → N layer raster + 1 frame.
  - V3 → + opacity/blend/lockAlpha + text object bila ada.
  - V4 → + group satu level (dipetakan ke `LayerNode` group dengan `children`).
- **Bukan bagian dari dokumen/piksel:** Google Drive file ID, revision token, OAuth token, antrean sync, autosave timestamp, dan metadata host. Semua itu milik `storage`/`integrations`, tidak masuk `ProjectDocument`, export payload, atau history snapshot.
- Header DB existing (`version,width,height,palette,encoding,source_path,stage_ground`) tetap dipetakan; jangan mengubahnya tanpa keputusan terpisah. Supabase tetap menyimpan metadata/publish, bukan source of truth byte project baru.

## 6. Yang **bukan** dokumen

| State | Owner | Alasan |
|---|---|---|
| Camera: zoom/pan/rotate view, fit | workspace view store | REN-04: view transform terpisah dari piksel |
| Grid, guides visibility, snap threshold | workspace prefs |guide disimpan per-document, *tampilannya* workspace |
| Reference images (floating board) | workspace | P2-10: workspace object, bukan layer; tidak ikut export |
| Panel layout, handedness, theme | workspace preset | UX preference |
| Shortcut keymap | input settings | per-user, bukan per-artwork |
| Color history | workspace + opsi per-document (DEC-07) | kebijakan perlu eksplisit |
| Playback clock & looping UI | animation controller | active frame tersimpan, jam tidak |
| Save status/dirty/sync status | app composition root + `ProjectSyncService` | turunan dari command history & status adapter |

## 7. Acceptance criteria model

- [ ] 20 fixture V1–V4 existing terbuka → model kanonik → ditulis ulang ke format legacy → **byte-identical** untuk fitur yang didukung.
- [ ] `ProjectEnvelope` dan `MigrationReceipt` memuat `projectVersion`, `pixelVersion`, dan `engineVersion` secara terpisah.
- [ ] Tidak ada downgrade otomatis; bila informasi hilang, peringatan muncul dan konfirmasi eksplisit pengguna diperlukan.
- [ ] File sumber asli tetap utuh dan dapat dibuka setelah proses migrasi.
- [ ] Dokumen statis default menjadi 1 frame tanpa langkah tambahan dari model frame/cel.
- [ ] Sumber V1–V4 terbaca dari Drive/IndexedDB/ekspor legacy Supabase tanpa menghapus atau menimpa file asli.
- [ ] Setiap migrasi menghasilkan `MigrationReceipt` berisi checksum sumber, versi adapter, dan warning; migrasi gagal tidak mengubah sumber.
- [ ] Downgrade menolak frame>1/link/mask/effect/tilemap/rgba8 dengan error terstruktur, bukan membuang fitur.
- [ ] File ID Drive, revision token, dan OAuth token tidak ditemukan di `ProjectDocument`, export payload, atau history snapshot.
- [ ] Dokumen 2 frame × 3 layer menghasilkan tepat 6 cel; menambah frame tidak menyalin piksel tanpa permintaan.
- [ ] Linked cel: edit cel A tidak mengubah cel B sampai di-unlink; undo mengembalikan link semula.
- [ ] `indexed8` dengan palet penuh menolak warna baru dengan error terstruktur, bukan exception.
- [ ] Selection XOR & intersect lolos uji properti mask.
- [ ] Reference image tidak muncul di export/save payload dokumen.
- [ ] Model tidak mengimpor React/DOM/Supabase/Google SDK/token OAuth (verifikasi statis).
- [ ] Schema validation menolak ID duplikat, cel orphan, tag range invalid, dan cycle link dengan pesan jelas.

## 8. Risiko & keputusan

**Risiko:** model terlalu luas sebelum parity; cel opacity tidak akurat pada indexed; migrasi salah memetakan Paper vs empty; downgrade membuang fitur; payload melewati kuota; konflik Drive ditimpa; token/OAuth bocor ke engine.

**Keputusan:** DEC-02 (mode piksel), DEC-03 (format project), DEC-04 (frame/cel), DEC-05 (linked cel), DEC-06 (256/254), DEC-07 (color history), DEC-08 (Drive/sync/recovery).

**Langkah berikutnya historis:** Gate 0 closed; M0 selesai sebagai decision log + baseline.

## 9. Implementasi M1.2 (informasional)

Status: `@pxlb/document` telah diimplementasikan dan menunggu review owner. Tidak ada DEC-01–DEC-15 yang diubah oleh implementasi ini.

### API publik

Semua export tersedia dari `packages/document/src/index.ts`.

| Kelompok | Fungsi |
|---|---|
| Dokumen | `createDocument` |
| Frame | `addFrame`, `duplicateFrame`, `removeFrame`, `setActiveFrame`, `findCel` |
| Layer | `addLayer`, `addLayerGroup`, `removeLayer`, `moveLayer`, `renameLayer`, `setLayerVisibility`, `setLayerLocked`, `setLayerOpacity`, `setLayerAlphaLock` |
| Cel/link | `linkCel`, `setCelBuffer`, `unlinkCel` |
| Palet | `addPaletteColorToDocument`, `setPaletteColorInDocument`, `createPalette`, `addPaletteColor`, `setPaletteColor`, `isValidPaletteColor`, `assertPaletteIndex` |
| Buffer | `createEmptyPixelBuffer`, `createPixelBufferFromBytes`, `clonePixelBuffer`, `pixelBufferEquals`, `assertPixelDimensions`, `assertBufferMatchesCanvas` |
| ID | `createIdFactory`, `createDeterministicIdFactory` |
| Validasi | `validateDocument`, `assertValidDocument`, `DocumentValidationError` |

Opsi penting: `duplicateFrame(doc, frameId)` menghasilkan buffer independen secara default; `{ link: true }` harus diminta eksplisit. `linkCel` mensyaratkan `confirmReplace: true` karena menimpa buffer lama pada cel target.

### Invariant yang ditegakkan

- ID unik untuk document, frame, layer, cel, tag, guide, dan text object; key record harus sama dengan `id`.
- Satu cel untuk setiap pasangan `(layerId, frameId)` pada layer `raster`/`tilemap`; group/reference tidak memiliki cel.
- Setiap layer root/child memiliki `parentId` yang konsisten; nested group dan cycle ditolak; `MAX_LAYER_GROUP_DEPTH = 1`.
- `activeFrameId` harus menunjuk ke frame yang ada; tag frame harus memakai `0 <= start <= end < frames.length`.
- Buffer harus cocok dengan `canvas` dan `colorMode`; seluruh indeks `indexed8` harus lebih kecil dari `palette.colors.length`.
- `opacity` layer/cel berada pada rentang `0..100`; selection rect berada di dalam canvas.
- Link chain tidak mengandung cycle dan hanya menghubungkan cel pada layer yang sama dengan frame berbeda.
- Setiap operasi mengembalikan dokumen baru, mengubah `meta.updatedAt`, lalu menjalankan `assertValidDocument`.

### Linked cel dan copy-on-write

- Linked cel menyimpan reference `PixelBuffer` yang sama dengan sumbernya dan menuliskan `linkedFrom = sourceCelId`.
- `setCelBuffer` meng-clone buffer baru, menulisnya ke cel target, dan menghapus `linkedFrom` target. Sumber serta linked cel lain tetap memegang buffer lama.
- `unlinkCel` meng-clone buffer bersama sebelum menghapus link, sehingga source tidak berubah.
- Byte tidak pernah dapat dimutasi lewat API publik: `PixelBytes` tidak memiliki `fill`/`set`/`sort`, objeknya dibekukan, dan `toUint8Array()` mengembalikan salinan.
- Unit test membuktikan sharing sebelum COW (`toBe`) dan isolasi sesudah COW, termasuk mutasi salinan typed array.

### Identitas

- `createIdFactory(scope?, seed?)` menghasilkan ID berbasis scope, timestamp, seed atau salt, dan counter global. `seed` eksplisit disarankan untuk factory migrasi/import agar asal ID dapat dikenali.
- `createDeterministicIdFactory(start?)` dipakai untuk unit test yang reproducible; ID deterministik memang sengaja tidak unik secara global.
- ID hasil serialisasi harus dipertahankan apa adanya. Duplicate dokumen bukan operasi M1.2; bila kelak dibuat, seluruh ID harus di-remap untuk menghindari tabrakan.
- Legacy adapter M1.4 bertugas memetakan ID lama ke `Id` kanonik dengan provenance. Tidak ada normalisasi otomatis yang mengubah ID asli.

### Batasan yang tersisa

- Belum ada reader/writer `.pxlb`, V1–V4 adapter, `MigrationReceipt`, atau checksum fixture (M1.4).
- `Engine.apply`, compositor, dirty regions, and renderer instructions are still not implemented. M1.3.1 only adds generic byte-level core operations in `@pxlb/engine`; color semantics and region operations remain M1.3.2/M1.3.3.
- Belum ada history engine, transaction, undo/redo, journal, working storage, atau sync service (M4/M1.5).
- Field blueprint yang belum direpresentasikan: `customData`, `LayerEffect`, `mask`, `selection.mask`, `selection.floating`, `activeLayerId`, dan `activeCelId`. Ini tertunda, bukan keputusan dihapus.
- `removePaletteColor` dan remap belum ada; penghapusan warna harus menunggu jalur remap eksplisit agar indeks tidak bergeser diam-diam.
- Guid/default ID memakai `Math.random()` sebagai salt bila `seed` tidak diberikan. Core sengaja tidak memanggil `crypto`/platform API; caller yang membutuhkan identitas kuat harus menyuntikkan seed atau ID dari storage.

**M1.2 status:** approved with notes.

## 10. M1.3.1 core pixel operations (informational)

`@pxlb/engine` now provides the first layer of pixel operations without changing the document contract from §2–§4.

### Public API

| Group | Exports |
|---|---|
| Immutable allocation | `createImmutablePixelBuffer`, `cloneImmutablePixelBuffer`, `immutableByteLength`, `immutableReadByte`, `immutableEquals` |
| Working allocation | `createWorkingPixelBuffer`, `createWorkingFromImmutable`, `cloneWorkingBuffer`, `commitWorkingBuffer` |
| Byte operations | `readByte`, `writeByte`, `clearWorkingBuffer`, `fillWorkingBuffer`, `copyWorkingBuffer`, `workingEquals` |
| Validation helpers | `expectedByteLength`, `assertByteIndex`, `assertByteValue`, `copyBytes` |

### Memory ownership

- Immutable `PixelBuffer` values remain owned by `@pxlb/document` and expose only opaque `PixelBytes`.
- `WorkingPixelBuffer` is the only mutable representation. Its typed array is private and is never returned.
- `createWorkingFromImmutable` copies bytes out of a snapshot; `commitWorkingBuffer` copies bytes back into a detached immutable value.
- `cloneWorkingBuffer` creates a detached working copy. `copyWorkingBuffer` writes into an existing working buffer after shape validation.
- A single `writeByte` mutates only the working buffer; it does not clone the full snapshot.

### Validation and scope

- Dimensions are validated through `assertPixelDimensions` (8..1024 per axis, area ≤ 262144).
- Byte indices must be integers in `0..byteLength - 1`; byte values must be integers in `0..255`.
- Indexed8 working buffers require a palette id; RGBA8 working buffers must not carry one.
- `copyWorkingBuffer` requires the same kind, dimensions, and palette id.
- Indexed8/RGBA8 pixel semantics are implemented in §12, region operations in §13, and conversion/quantization in §14.

**M1.3.1 status:** approved with notes.

## 11. Transparency policy audit and M1.3.2 recommendation (informational)

### Audit of the M1.2 contract

- `Palette.colors` stores only opaque `#rrggbb` strings. There is no alpha channel per palette entry.
- `Indexed8Buffer` stores one palette index per pixel and carries `paletteId`, but no transparent-index field.
- `EDITOR_DOMAIN_MODEL.md` §3 states that index `0` means Paper/transparent according to layer context: Paper on the base layer, empty on upper layers.
- `DRAWING_ENGINE_SPEC.md` §4.1 preserves the legacy eraser rule: base layer writes Paper; other layers write the empty index.
- No DEC-01–DEC-15 decision defines a new transparency mechanism, so this implementation must not add a palette alpha field or change the document model.

### Recommendation adopted for M1.3.2

Use an engine-level policy parameter, not a document-model field:

```ts
type IndexedTransparencyPolicy =
  | { readonly mode: 'empty-index-0' }
  | { readonly mode: 'paper-index-0' }
```

- Default: `empty-index-0`. Index `0` resolves to an empty/transparent pixel. This matches the legacy upper-layer rule.
- `paper-index-0` resolves index `0` to the palette color at index `0` with no transparency. Callers use this for base-layer Paper semantics.
- No other palette index is implicitly transparent. Removing or shifting palette indexes remains forbidden unless an explicit remap path is implemented.
- RGBA8 transparency is carried only by the alpha byte. Alpha `0` is fully transparent, `255` is fully opaque, and `1..254` are preserved exactly. No normalization, premultiplication, or blending is performed.

### Trade-off

- Keeping the policy outside `ProjectDocument` preserves the M1.2 contract and DEC-06’s 256-color limit.
- The caller must pass the correct policy for layer context; the engine does not infer base-layer semantics because that rule is not represented in M1.2.
- Future per-entry palette alpha would require a documented model change and owner decision. It is not introduced here.

### Scope boundary

M1.3.2 implements Indexed8 and RGBA8 pixel semantics only. Region operations, Indexed8↔RGBA8 conversion, quantization, drawing tools, UI, and history remain deferred.

## 12. M1.3.2 pixel semantics (informational)

### Public API

| Group | Exports |
|---|---|
| Indexed8 | `readPaletteIndex`, `immutableReadPaletteIndex`, `writePaletteIndex`, `lookupPaletteColor`, `resolveIndexedColor`, `resolveIndexedPixel`, `assertBufferPaletteLink`, `assertPixelBufferPaletteLink`, `assertWorkingPaletteLink` |
| RGBA8 | `readRgbaPixel`, `immutableReadRgbaPixel`, `writeRgbaPixel`, `assertRgbaColor`, `rgbaEquals`, `isTransparentRgba`, `isOpaqueRgba`, `TRANSPARENT_RGBA`, `OPAQUE_WHITE_RGBA` |
| Transparency | `IndexedTransparencyPolicy`, `DEFAULT_INDEXED_TRANSPARENCY_POLICY`, `isTransparentIndexedIndex`, `ResolvedIndexedColor` |
| Pixel helpers | `pixelCount`, `assertPixelIndex` |

### Implemented behavior

- `writePaletteIndex` requires a matching palette link, a valid pixel index, and a palette index in `0..palette.colors.length - 1`. Colors are read by index; no color is inserted, removed, or shifted.
- Capacity remains DEC-06-compatible: `palette.maxColors` must be `256` and `palette.colors.length` must be in `1..256`.
- `resolveIndexedColor` returns the palette color plus a `transparent` flag derived from the policy. It does not mutate the palette or buffer.
- `writeRgbaPixel` validates all four channels as integers in `0..255` and writes them in `r, g, b, a` byte order. `readRgbaPixel` and `immutableReadRgbaPixel` return the exact stored values.
- Alpha is preserved exactly: `0` transparent, `255` opaque, `1..254` partial. There is no normalization, premultiplication, blending, or channel reordering.
- Pixel indexes are validated against the canvas dimensions; RGBA byte offsets are derived from `pixelIndex * 4`.

### Memory ownership verification

- Committing a working buffer creates a detached immutable snapshot; later working writes do not change it.
- Reading a snapshot does not change the working buffer it came from.
- A linked cel keeps its shared reference until an explicit `setCelBuffer` or `unlinkCel`; pixel writes through a working buffer never mutate the shared source.
- `Object.values(working)` exposes no typed array, and working buffers have no public `bytes` property.
- Palette lookup and transparency resolution do not change `palette.colors`.

**M1.3.2 status:** approved with notes.

## 13. M1.3.3 region operations (informational)

### Coordinate convention

- `(0, 0)` is the top-left pixel; `x` increases right and `y` increases down.
- A region is the half-open rectangle `[x, x + width) x [y, y + height)` with non-negative integer coordinates and sizes.
- A region is empty when `width === 0` or `height === 0`; clipping an empty or fully outside region returns the canonical `EMPTY_REGION`.

### Clipping policy

| Mode | Behavior |
|---|---|
| `reject` | `assertRegionFits` runs before any byte access; out-of-bounds or malformed regions throw. |
| `clip` | `clipRegion` intersects the requested region with the buffer bounds; the effective region is returned. No partial silent rejection. |

`mode` is a required argument on every read/write/copy/clear API. For copy, source and target are clipped independently and mapped top-left aligned; the copied size is the minimum of the clipped widths and heights.

### Public API

| Group | Exports |
|---|---|
| Geometry | `Region`, `Point`, `CanvasBounds`, `RegionClipMode`, `EMPTY_REGION`, `createRegion`, `assertRegionShape`, `assertPointShape`, `isRegionEmpty`, `regionPixelCount`, `regionByteLength`, `assertRegionFits`, `clipRegion`, `intersectRegions`, `containsRegion` |
| Detached data | `Indexed8RegionData`, `Rgba8RegionData`, `RegionData`, `createIndexedRegionData`, `createRgba8RegionData`, `createEmptyRegionData`, `assertRegionDataShape`, `assertRegionDataCompatible` |
| Read/write | `RegionSource`, `readRegion`, `readRegionFromBuffer`, `readRegionFromWorking`, `writeRegion` |
| Copy | `copyRegionWithinWorking`, `copyRegionBetweenWorking`, `copyRegionFromBufferToWorking` |
| Clear | `clearIndexedRegion`, `clearRgbaRegion` |

### Ownership and transparency

- Read results are detached `Uint8Array`/`Uint8ClampedArray` copies owned by the caller; they never alias a working buffer.
- Copy snapshots only the source region before writing, so overlapping copies cannot corrupt data and a small edit does not copy the whole canvas.
- Immutable snapshots are read-only; linked cels remain protected until an explicit document-model `setCelBuffer`/`unlinkCel`.
- Indexed8 clear uses an explicit palette index validated against the linked palette; there is no implicit transparent index. RGBA8 clear writes exact channel bytes with no premultiplication or alpha normalization.
- The M1.3.2 `IndexedTransparencyPolicy` is unchanged.

### Benchmark and limits

`npm run bench` measures region read/write/copy, overlapping copy, large-region access, and detached allocation. On the local Node 26 run, a 64x64 RGBA region read was ~0.63 ms/op, write ~0.85 ms/op, copy ~1.36 ms/op, and overlapping copy ~1.40 ms/op; a 256x256 read was ~9.0 ms/op and write ~15.3 ms/op. A 256x256 detached RGBA allocation is 262144 bytes.

Region operations do not implement selection, transforms, drawing tools, history, or UI; conversion and quantization are added in M1.3.4 (§14).

**M1.3.3 status:** approved with notes.

## 14. Pixel conversion and quantization policy (M1.3.4)

### Indexed8 to RGBA8

- Requires an `indexed8` buffer, a palette whose `id` matches `buffer.paletteId`, and an explicitly supplied `IndexedTransparencyPolicy`.
- For every pixel, RGBA channels are the palette entry's `r, g, b` parsed from `#rrggbb`.
- Under `empty-index-0`, index `0` keeps the palette RGB but receives alpha `0`. No other index is implicitly transparent.
- Under `paper-index-0`, index `0` keeps the palette RGB and receives alpha `255`.
- All other indexes receive alpha `255`. Indexes are validated against the palette length before conversion.
- The source buffer and palette are never modified. The result is a detached `rgba8` buffer.

### RGBA8 to Indexed8 quantization

The conversion is **lossy** whenever partial alpha is discarded or more than 255 distinct RGB colors are present. It is not presented as lossless.

| Rule | Policy |
|---|---|
| Output transparency | `convertRgba8ToIndexed8` requires an explicit `IndexedTransparencyPolicy` in addition to the quantization policy. `Indexed8ConversionResult.transparencyPolicy` carries it. Callers must resolve/install with that policy and reject a mismatch with the target layer context (base = `paper-index-0`, upper = `empty-index-0`). |
| Unique colors | 24-bit RGB key `(r << 16) | (g << 8) | b`, scanned in row-major order. First appearance determines palette order. |
| Palette index `0` | Policy-controlled, never assumed transparent. Under `empty-index-0` it is reserved for transparency and is `#000000`. Under `paper-index-0` it is opaque Paper and is a `#000000` placeholder; no converted pixel uses it, so the caller may set index `0` to the actual Paper color without changing converted pixels. |
| Alpha `0` | Under `empty-index-0`, maps to index `0`. Under `paper-index-0`, rejected because the base-layer contract has no transparent index. |
| Alpha `1..254` | Under `empty-index-0`, controlled by `RgbaQuantizationPolicy.partialAlpha`: `treat-as-opaque` quantizes RGB and discards alpha; `map-to-transparent-index` maps to index `0`. Under `paper-index-0`, rejected. Both allowed paths are lossy. |
| Alpha `255` | Quantized by RGB key. |
| Capacity | DEC-06 is unchanged: maximum 256 palette entries. Index `0` is reserved in both policies, so at most 255 opaque RGB colors are appended. |
| Colors beyond capacity | A new RGB key that cannot be appended maps to the nearest already-accepted opaque palette color (indexes `1..255`) by minimum squared RGB Euclidean distance, tie-broken by lowest palette index. No palette entry is replaced. |
| Determinism | Row-major scan, first-appearance insertion, integer distance comparison, and fixed tie-break produce identical palette and indexes for identical input. |
| Result | A new detached `indexed8` buffer, a newly created `Palette`, and the explicit output `transparencyPolicy`; neither the source buffer nor any source palette is changed. |

`DEFAULT_RGBA_QUANTIZATION_POLICY` is only a convenience value for `partialAlpha`; it does not contain or imply an output transparency policy. Callers must choose the output policy from the target layer context.

### Scope boundary

M1.3.4 implements conversion only. Selection, transforms, drawing tools, compositor, renderer, dirty regions, history, storage, and document-model changes remain out of scope.

### Public API and ownership

| Group | Exports |
|---|---|
| Conversion | `convertIndexed8ToRgba8`, `convertRgba8ToIndexed8`, `Indexed8ConversionResult` |
| Policies | `RgbaQuantizationPolicy`, `PartialAlphaPolicy`, `DEFAULT_RGBA_QUANTIZATION_POLICY` |
| Color helpers | `RgbChannels`, `parsePaletteColor`, `toHexColor` |

- Both APIs accept a validated immutable `PixelBuffer`. Indexed8→RGBA8 also accepts a linked `Palette` and an explicitly supplied `IndexedTransparencyPolicy`.
- `convertRgba8ToIndexed8(buffer, paletteId, quantizationPolicy, transparencyPolicy)` requires both an explicit `RgbaQuantizationPolicy` and an explicit output `IndexedTransparencyPolicy`. There is no hidden conversion default.
- `convertIndexed8ToRgba8` returns a new detached `Rgba8Buffer`; `convertRgba8ToIndexed8` returns a new detached `Indexed8Buffer`, a newly created `Palette`, and `transparencyPolicy`.
- Mutating a conversion result cannot affect the source, and mutating the source after conversion cannot affect the result. No typed-array internal storage is exposed.
- Validation covers representation, dimensions, byte length, palette id/link/colors, pixel palette indexes, and both policy objects.

### Conversion benchmark

`npm run bench:conversion` (also included in `npm run bench`) runs `conversion.perf.test.ts`.

**Environment and method:** Windows, Node v26.3.0, Vitest 5.1.2. Each case performs one untimed warm-up followed by repeated timed iterations using `performance.now()`: 20 iterations at 64x64, 8 at 256x256, and 3 at 512x512. Reported figures are arithmetic averages of measured iterations. Cases cover 4 colors, the full 256-entry Indexed8 palette, 300 unique RGBA8 colors (>256), alpha `0`/`1..254`/`255`, and both partial-alpha policies. Benchmark inputs are asserted valid before timing: Indexed8 palettes never exceed 256 entries and every index is in range; the RGBA8 overflow case has more than 256 unique RGB colors. Buffer sizes are reported from `data.length`; heap-delta samples are informational only.

**Average time (ms/op, local run):**

| Case | 64x64 | 256x256 | 512x512 |
|---|---:|---:|---:|
| Indexed8→RGBA8, 4 colors | 0.309 | 4.634 | 16.822 |
| Indexed8→RGBA8, 256 colors | 0.555 | 4.304 | 15.808 |
| RGBA8→Indexed8, 4 colors | 0.166 | 0.988 | 4.142 |
| RGBA8→Indexed8, 300 unique colors (>256) | 0.717 | 1.303 | 4.524 |

Transparency cases: Indexed8→RGBA8 256x256 with `empty-index-0` averaged 4.077 ms/op; RGBA8→Indexed8 256x256 with `map-to-transparent-index` averaged 1.163 ms/op.

**Buffer sizes:** 64x64 uses 4096 bytes indexed / 16384 bytes RGBA; 256x256 uses 65536 / 262144 bytes; 512x512 uses 262144 / 1048576 bytes. A 512x512 conversion result kept the 262144-byte indexed buffer plus a 256-entry palette (300 distinct input colors were reduced by capacity-based nearest-color mapping).

**Limitations:** these are local microbenchmarks, not browser or end-to-end editor measurements. There is no forced GC, so sampled heap deltas are noisy; use the documented buffer sizes for capacity planning. Timing at 512x512 uses only 3 iterations to keep the suite short, and the 300-color RGBA8 case is deterministic synthetic data rather than real artwork. The initial run exposed repeated palette-hex parsing as a bottleneck, so palette channels are now parsed once per entry; no other speculative optimization was applied.

**M1.3.4 status:** revised and awaiting owner review.
