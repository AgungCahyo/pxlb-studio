# SYSTEM_ARCHITECTURE.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026 · **Status:** APPROVED WITH NOTES — Gate 0 closed; bukan otorisasi implementasi.  
**Implementation sync:** M1.1 complete; M1.2, M1.3.1, M1.3.2, and M1.3.3 approved with notes; M1.3.4 revised and awaiting owner review. No DEC has been changed.  
**Input:** `EXISTING_STUDIO_AUDIT.md`, `[ws]/docs/PRODUCT_SPEC.md` §9–11, observasi Phase 0–2.

## Ringkasan format audit

- **Apa yang diperiksa:** stack/routing, boundary engine–UI–host, test setup, dan peta paket yang diusulkan `PRODUCT_SPEC.md`.
- **Apa yang ditemukan:** engine sebagian murni, UI monolit, host coupling terkonsentrasi, tidak ada package boundary.
- **Apa yang sudah tersedia:** modul engine tanpa React, `PixelBoardHandle`, export engine DOM-agnostik, i18n/PWA.
- **Apa yang perlu diperbaiki:** arah dependency, import `@/lib/site`, hook di core, uji source-grep.
- **Apa yang perlu dibangun:** monorepo strangler, `storage` adapter + sync engine, `HostAdapter`, render instructions, command flow.
- **Risiko teknis:** duplikasi engine lama/baru, token/OAuth bocor, konflik Drive ditimpa, terlalu banyak paket.
- **Keputusan yang dibutuhkan:** DEC-01, DEC-02, DEC-03, DEC-08, DEC-13, DEC-14.
- **Langkah berikutnya:** Gate 0 closed; M0 selesai sebagai decision log + baseline. Tunggu instruksi owner sebelum M1 membuat struktur + guard.

## 1. Prinsip arsitektur

1. **Strangler, bukan big-bang rewrite.** Engine existing sudah benar untuk dokumen statis. Studio Next dibangun sebagai paket baru yang meng-porting/modularkan logika existing, bukan menimpa editor yang sedang berjalan.
2. **Core bebas framework.** Paket `document`, `engine`, `tools`, `input`, `animation`, `formats` tidak mengimpor React, Next, Supabase, DOM, atau `window`.
3. **UI adalah adapter, bukan owner logika.** `studio-ui` hanya mengonsumsi controller/command; tidak ada aturan brush, seleksi, history, atau format yang ditulis di komponen.
4. **Host adalah capability, bukan dependency.** Standalone memakai `LocalHostAdapter`; PXLB memakai adapter server-validated. Core tidak tahu keduanya.
5. **View ≠ document.** Camera, zoom, pan, rotasi tampilan, grid, onion skin, dan panel workspace bukan bagian dari piksel dokumen.
6. **Deterministik.** Operasi piksel, brush dengan randomness, dan transform harus bisa direproduksi dari input + seed + versi algoritma.
7. **Satu arah dependency.** Tidak ada import balik dari core ke UI/host; tidak ada cycle.
8. **Identitas visual dipertahankan.** Token `[data-chrome="playground"]` (dark studio) dan `PixelIcon` existing adalah identity; jangan diganti dengan UI generik.

## 2. Peta paket

```text
apps/
  studio-web/            # composition root standalone; React shell + routing + theme tokens

packages/
  document/              # schema, ID, layer/frame/cel, palette, migrasi, invariant
  engine/                # pixel buffer ops, compositor, renderer core, dirty regions, selection ops
  history/               # transactions, command journal, tile-diff/patch, budget  (lihat catatan)
  tools/                 # tool registry, typed settings, state machine per tool, brush/fill/transform ops
  input/                 # pointer/keyboard/gesture arbitration, command bus binding
  animation/             # frame/cel playback, tags, onion skin overlay descriptors
  formats/               # adapter: legacy V1-V4, .pxlb, PNG/GIF/Aseprite subset, palette files
  storage/               # adapter contracts, ProjectSyncService, revisi, konflik, recovery (tanpa Google SDK)
  studio-ui/             # React workspace: rail, inspector, timeline, panels, sheets, dialogs
  integrations/          # Google Drive adapter, IndexedDB adapter, HostAdapter PXLB (OAuth/API hanya di sini)
```

> **Aturan package justification (DEC-01, approved):** paket dibuat hanya bila ada tanggung jawab dan alasan pemisahan yang jelas. `history/` dipisah dari `engine/` agar budget memori dan transaksi dapat diuji tanpa UI; `input/` dipisah dari `tools/` karena arbitrasi event bukan state tool. `storage/` dipisah karena kontrak sinkronisasi harus diuji dengan stub tanpa Google SDK. Jika kemudian terbukti redundan, paket boleh digabung dengan catatan keputusan—tetapi **jangan menambah package hanya demi abstraksi**. Core/UI/integrations tetap menjadi tiga boundary utama.

**Implementation status:** `packages/document` (`@pxlb/document`) holds the immutable document contract. `packages/engine` (`@pxlb/engine`) was added for M1.3.1 and holds pure pixel operations with a separate mutable working-buffer type. Other packages remain planned boundaries, not empty directories.

### Dependency graph (allowed)

```text
document  ←  engine  ←  tools  ←  input
     ↑          ↑          ↑         ↑
     └────── formats ──────┴─────────┘   (formats hanya bergantung ke document/engine/types)
                    ↓
              animation  (document + engine types)
                    ↓
              studio-ui  (semua di atas lewat controller API + kontrak storage)
                    ↓
              apps/studio-web  (studio-ui + integrations + storage)
                    ↓
       integrations (Drive OAuth/API, IndexedDB, HostAdapter PXLB)
                    ↕
              storage (kontrak + sync engine; tidak mengimpor integrations)
```

`document/engine/tools/input/history/animation` **dilarang** mengimpor `storage`, `integrations`, Google SDK, Supabase, atau React. `storage` hanya bergantung pada tipe `document`/`formats`. `integrations` mengimplementasikan kontrak `storage` dan `HostAdapter`.

**Dilarang:** `document/engine/tools/input/animation` mengimpor `@/lib/...` dari app existing, React, `next/*`, Supabase, atau `window`/`document`. Jika suatu algoritma butuh canvas encoding, ia masuk `formats` lewat interface `RasterEncoder` yang disuntikkan (pola yang sudah dipakai `pixel-export-engine.ts`).

## 3. Kontrak antar lapis

| Lapisan | Input | Output | Tidak boleh |
|---|---|---|---|
| `document` | command + schema | immutable/structured document state | menyimpan buffer DOM/ImageData |
| `engine` | document snapshot + op | baru state + `DirtyRegion[]` | memanggil React setState |
| `history` | before/after + transaction label | undo/redo frame + stat memori | mengubah dokumen secara diam-diam |
| `tools` | pointer sample + settings | op/command + preview descriptor | menulis piksel langsung ke canvas |
| `input` | PointerEvent-like + key event | `InputIntent` / command | memutuskan algoritma gambar |
| `animation` | frames/cels + clock | active frame + overlay descriptor | mutasi piksel saat playback |
| `formats` | document + options | project file / image blob | mengakses Storage/DB langsung |
| `studio-ui` | controller state + commands | render DOM + gesture region | mengimplementasikan logika engine |
| `integrations` | DTO domain | hasil host (save/publish) | mengimpor core secara langsung |

### Command flow (standar)

```text
InputIntent
  → CommandRegistry.resolve(context: {tool, region, pointerType, selection})
  → Tool.stateMachine.transition(sample)
  → Engine.apply(operation) → {nextDocument, dirtyRegions}
  → History.commit(transaction)
  → Renderer.render(passes, dirtyRegions)
  → UIStore.patch(derived UI state)
  → ProjectSyncService.markDirty(projectId)
  → WorkingStorageAdapter.write() [IndexedDB]
  → antrean sinkronisasi ke ProjectStorageAdapter [Google Drive]
  → PXLBHostAdapter.updateMetadata() [Supabase, bila relevan]
```

Perintah yang sama harus bisa dipanggil dari shortcut, menu, context sheet, dan tombol touch. Tidak boleh ada duplikasi logika di presentation.

## 4. Strategi migrasi dari `[repo]`

### Fase A — Fondasi (M0–M1)
- **M0 hanya decision log + baseline.** Tidak membuat workspace/package/CI.
- **M1 baru membuat** workspace monorepo di `[ws]`. Belum ada perubahan di `[repo]`.
- Porting modul murni: `lib/pixel*.ts` (geometry, fill, selection, RLE, compositor), `pixel-history`, `pixel-brush`, `pixel-groups`, `pixel-blend`, `pixel-export-engine`, `pixel-gif`, `pixel-zip`, `pixel-import`, `pixel-text/model`. Porting = salin + sesuaikan boundary + uji, **bukan** edit files di `[repo]`.
- Adapter `LegacySourceAdapter` membaca V1–V4 → model kanonik baru. Writer dapat menulis V4 untuk kompatibilitas bila fitur baru tidak dipakai.
- Kontrak `storage/` didefinisikan di M1; implementasi Google Drive/IndexedDB menyusul di M4/M8. Tidak ada OAuth real di M1.

### Fase B — Parity (M2–M6)
- Ekstrak controller input/tool dari `PixelBoard.tsx` ke `input/` + `tools/`, dengan `PixelBoardHandle` sebagai kontrak uji.
- Pindahkan chrome bertahap dari `PlaygroundForm.tsx` ke `studio-ui` hanya setelah controller stabil.
- Uji golden fixture: stroke, fill, selection, undo, export byte-identity terhadap output existing.

### Fase C — Kemampuan baru (M7–M9)
- Model frame/cel, timeline, project file `.pxlb`, import/export baru.
- Tidak menimpa format V1–V4; adapter dua arah + fixture migrasi.

### Fase D — Integrasi (M10)
- `apps/studio-web` berdiri sendiri; `IndexedDbWorkingStorageAdapter` + `GoogleDriveProjectStorageAdapter` aktif.
- Pasang `PXLBHostAdapter` di `[repo]` di balik feature flag/route switch. Supabase tetap auth/metadata/publish; project bytes tetap di Drive pengguna.
- Rollback selalu tersedia.

## 5. Storage, sync & host (kontrak)

Tiga tanggung jawab sengaja dipisah. `ProjectEnvelope` adalah hasil serialisasi `formats` (`.pxlb` native atau legacy V1–V4), **bukan** React state. Envelope wajib membawa tiga sumbu versi yang terpisah: `projectVersion` (format project), `pixelVersion` (representasi piksel), dan `engineVersion` (algoritma deterministik).

```ts
interface ProjectStorageAdapter {
  readonly kind: "google-drive" | "local-file" | "memory";
  readonly capabilities: { revisions: boolean; watch: boolean; autosave: boolean };
  readProject(ref: ProjectRef): Promise<StoredProject | null>;
  writeProject(
    ref: ProjectRef,
    envelope: ProjectEnvelope,
    options: { expectedRevision?: RevisionToken; createIfMissing?: boolean }
  ): Promise<WriteResult>;
  listProjects(query?: ProjectQuery): Promise<ProjectRef[]>;
  deleteProject(ref: ProjectRef): Promise<void>;
}

interface WorkingStorageAdapter {
  readWorking(projectId: Id): Promise<WorkingCopy | null>;
  writeWorking(projectId: Id, copy: WorkingCopy): Promise<void>;
  appendJournal(event: RecoveryEvent): Promise<void>;
  readJournal(projectId: Id): Promise<RecoveryEvent[]>;
  clearWorking(projectId: Id): Promise<void>;
}

interface ProjectSyncService {
  markDirty(projectId: Id): void;
  flush(projectId: Id): Promise<SyncResult>;
  status(projectId: Id): SyncStatus;
  resolveConflict(
    projectId: Id,
    choice: "keepLocal" | "useRemote" | "branch" | "recover"
  ): Promise<SyncResult>;
  recover(projectId: Id): Promise<WorkingCopy | null>;
}

interface HostAdapter {
  readonly mode: "local" | "pxlb";
  session(): Promise<HostUser | null>;
  updateMetadata(projectRef: ProjectRef, meta: ProjectMeta): Promise<void>;
  publish(projectRef: ProjectRef, meta: PublishMeta): Promise<PublishResult>;
  reportError(error: HostError): void;
}
```

Perilaku wajib:

- **Google Drive = persistent project storage utama.** File project native `.pxlb` disimpan di Drive milik pengguna. `ProjectRef`/`RevisionToken` adalah metadata workspace, bukan bagian dari piksel dokumen. Drive **bukan** syarat editor bisa dibuka atau digunakan.
- **IndexedDB = working storage + cache + recovery journal.** Autosave terjadi lokal terlebih dahulu, baru antrean sinkronisasi ke Drive. Editor dapat membuka, menggambar, autosave, dan undo tanpa Drive; saat Drive kembali, `ProjectSyncService` menyalurkan antrean.
- **Konflik tidak pernah ditimpa diam-diam.** `expectedRevision` tidak cocok → sync dijeda dan UI menawarkan aksi eksplisit: `keepLocal`, `useRemote` (dengan backup lokal terlebih dahulu), `branch` (simpan salinan lokal sebagai file Drive baru), atau `recover` (pulihkan dari journal).
- **OAuth & Google Drive API hanya di `integrations/`.** Arah scope: `drive.file`; strategi aman, token lifecycle, penyimpanan token, dan reauthorization divalidasi sebelum implementasi adapter nyata di M8. Token tidak masuk `document/engine/tools/input/history`, file project, history, atau Supabase.
- **Supabase bukan project byte store utama.** Supabase tetap auth PXLB, metadata, publish, cover/source turunan, dan komunitas. RLS serta validasi ukuran tetap di server.
- **Dirancang sejak M1/M4, bukan ditambahkan setelah editor selesai.** M1 menetapkan kontrak `storage` dengan adapter memory/stub; M4 mengimplementasikan working storage + `ProjectSyncService`; M8 mengganti stub dengan `GoogleDriveProjectStorageAdapter` nyata.
- Engine tidak pernah memanggil adapter; `apps/studio-web` dan `studio-ui` yang menyuntikkan. Semua adapter lolos kontrak uji yang sama dengan stub Drive.

## 6. State ownership

| State | Owner | Persisted? | Undo? |
|---|---|---|---|
| Dokumen (layers/cels/frames/palette/selection) | `document` | Ya (project file) | Ya |
| `projectVersion`/`pixelVersion`/`engineVersion` | `document` + `formats` | Ya (header project) | Tidak |
| History | `history` | Tidak | n/a |
| Camera/zoom/pan/rotasi view | `studio-ui` view store | Preferensi workspace | Tidak |
| Tool settings (size/opacity/tolerance) | `tools` settings store | Ya (workspace preset) | Tidak |
| Tool transient state (shape draft, floating selection) | `tools` controller | Tidak | Sebagian (lihat spec history) |
| Playback clock/active frame | `animation` | Active frame ya, clock tidak | Tidak |
| Panel layout/handedness/theme | `studio-ui` | Ya (workspace preset) | Tidak |
| Save status / dirty flag | app composition root | Tidak | Tidak |
| Project bytes | `storage/ProjectStorageAdapter` (Google Drive) | Ya (Drive pengguna) | Tidak |
| Working copy, cache, recovery journal | `storage/WorkingStorageAdapter` (IndexedDB) | Ya (lokal) | Tidak |
| Sync queue, revisi, konflik | `storage/ProjectSyncService` | Ya (lokal) | Tidak |
| Metadata & publish PXLB | `integrations/PXLBHostAdapter` (Supabase) | Ya | Tidak |
| OAuth token / Drive file ID | `integrations` adapter saja | Sesuai DEC-08 | Tidak |

## 7. Rendering boundary

- `engine` mengekspos `renderDocument(document, view, passes, dirtyRegions) → RenderInstructions`, bukan `CanvasRenderingContext2D`.
- `studio-ui`/app menyediakan adapter `Canvas2DRenderer` yang mengeksekusi instruksi. Ini membuat renderer bisa diganti (OffscreenCanvas/worker) tanpa menyentuh engine.
- `RenderPass` wajib: `document`, `onionSkin`, `reference`, `selection`, `guides`, `textOverlay`, `toolPreview`, `cursor`. Pass non-dokumen tidak boleh menulis ke buffer piksel.

## 8. Acceptance criteria arsitektur

- [ ] `npm run typecheck` lolos di workspace baru tanpa dependency React/Next di paket core (`grep` import terlarang = 0).
- [ ] Test headless: buat dokumen 32×32 → stroke → undo → redo → serialize → parse → byte-identical, tanpa DOM.
- [ ] Setiap package memiliki alasan pemisahan tertulis; tidak ada package kosong/abstraksi tanpa tanggung jawab (DEC-01).
- [ ] `Canvas2DRenderer` bisa diganti dengan stub dan test instruksi render lolos.
- [ ] Storage adapter (Drive stub, IndexedDB, memory) lolos kontrak yang sama; core tidak berubah saat adapter diganti.
- [ ] `ProjectEnvelope` membawa `projectVersion`, `pixelVersion`, dan `engineVersion` yang terpisah (DEC-03).
- [ ] Editor tetap bisa membuka, menggambar, autosave, dan undo dengan Drive tidak tersedia; antrean sync terkumpul di IndexedDB.
- [ ] Simulasi `expectedRevision` mismatch menghasilkan prompt konflik dengan `keepLocal`/`useRemote`/`branch`/`recover`; tidak ada overwrite diam-diam.
- [ ] Strategi `drive.file`, token lifecycle, dan reauthorization terdokumentasi sebelum adapter Drive nyata dibuat.
- [ ] Golden fixture dari `[repo]`: 20 dokumen V1–V4 ter-load dari Drive/IndexedDB/ekspor legacy Supabase dan ter-export ulang identik; sumber asli tidak ditimpa.
- [ ] Tidak ada import dari `[repo]/app/**`, `[repo]/components/**`, `@/lib/site`, `supabase`, Google SDK, atau token OAuth di dalam paket core.
- [ ] Bundle standalone bisa build dan berjalan tanpa `NEXT_PUBLIC_SUPABASE_*` dan tanpa kredensial Google.

## 9. Risiko & keputusan

**Risiko:** ekstraksi terlalu agresif → regresi; duplikasi engine lama/baru → drift; adapter menyimpan token di tempat salah; konflik Drive ditimpa; terlalu banyak paket → overengineering.

**Keputusan terkait:** DEC-01 (boundary + justification), DEC-02 (PixelBuffer), DEC-03 (format + tiga sumbu versi), DEC-08 (Drive/sync/recovery), DEC-13 (test harness), DEC-14 (integrasi/rollback). Detail final ada di `DECISION_LOG.md` dan `DECISION_REVIEW.md`.

**Langkah berikutnya historis:** Gate 0 closed; **M0 selesai sebagai decision log + baseline**.

## 10. M1.2 implementation sync (informational)

- `@pxlb/document` was the first registered core package. The boundary guard discovers core packages from `packages/*/package.json` and scans their `.ts` sources.
- Workspace dependencies are still limited to `@types/node`, `typescript`, and `vitest`. No React, Next, Supabase, Google SDK, or new dependency was added.
- The guard rejects cross-layer imports and browser globals (`window`, `document`, `ImageData`, `HTMLCanvasElement`, `OffscreenCanvas`, `CanvasRenderingContext2D`, `localStorage`, `sessionStorage`, `navigator`). Comments and strings are stripped before detection.
- The contract flow in §3 remains the architecture target. Currently, `document` owns `ProjectDocument`, `engine` owns pure pixel operations, `history` is not implemented, and `storage`/`integrations` remain contracts in documentation.
- Public API, invariants, linked cels, copy-on-write, and remaining limits are documented in `EDITOR_DOMAIN_MODEL.md` §9. Engine handoff is in `DRAWING_ENGINE_SPEC.md` §1; history handoff is in `HISTORY_SYSTEM_SPEC.md` §1/§6.

## 11. M1.3.1 implementation sync (informational)

- `@pxlb/engine` is now a registered core package. It depends only on `@pxlb/document` and adds no external dependency.
- Core pixel operations are implemented in `packages/engine/src/immutable-buffer.ts`, `working-buffer.ts`, and `shared.ts`.
- Immutable buffers remain owned by `@pxlb/document`. `WorkingPixelBuffer` is a separate mutable workspace with a private `Uint8Array`/`Uint8ClampedArray`; its typed array is never returned to callers.
- `commit()` copies working bytes into a detached immutable `PixelBuffer`, preserving the M1.2 immutable snapshot and linked-cel copy-on-write contract.
- Byte writes happen in place on a working buffer, so a single-pixel edit does not copy the full snapshot per pixel. The copy happens when a working session is committed.
- Region operations and the initial benchmark are implemented in §13; conversion and its benchmark are implemented in §14.

**M1.3.1 status:** approved with notes.

## 12. M1.3.2 implementation sync (informational)

- Indexed8 and RGBA8 pixel semantics are implemented in `packages/engine/src/indexed8.ts`, `rgba8.ts`, and `transparency.ts`. No external dependency was added.
- Indexed8 operations validate the palette link (`paletteId`, indexed flag, 256-color capacity), pixel index, and palette index before reading or writing. Palette colors are looked up without shifting or rewriting indexes.
- RGBA8 operations read and write the four channel bytes exactly; alpha `0`, `255`, and `1..254` are preserved without normalization, premultiplication, or blending.
- Indexed8 transparency uses an engine-level `IndexedTransparencyPolicy`: `empty-index-0` by default, or `paper-index-0` for base-layer Paper semantics. No document-model field was added.
- Ownership tests cover committed snapshot isolation, working-buffer isolation, linked-cel protection after `setCelBuffer`/`unlinkCel`, and absence of an exposed typed array.
- Region operations, Indexed8↔RGBA8 conversion, quantization, tools, UI, and history remain out of scope for M1.3.2; conversion is added in M1.3.4 (§14).

**M1.3.2 status:** approved with notes.

## 13. M1.3.3 implementation sync (informational)

- Region geometry lives in `packages/engine/src/region.ts`: integer top-left coordinates, half-open rectangles, empty-region handling, `clipRegion`, `intersectRegions`, and `containsRegion`.
- Region operations live in `packages/engine/src/region-operations.ts`. Read, write, copy, and clear APIs all require an explicit `RegionClipMode` of `reject` or `clip`; there is no implicit default.
- Immutable snapshots are read through `PixelBytes.byteAt`; only `WorkingPixelBuffer` is written. Copy operations snapshot the source region into detached data before writing, which makes overlapping copies safe without copying the full buffer.
- Indexed8 clear requires a palette plus a valid palette index; RGBA8 clear requires four valid channel bytes. Neither path changes the palette or normalizes alpha.
- `npm run bench` runs `region-operations.perf.test.ts`, an initial benchmark covering region read/write/copy, overlapping copy, large-region access, and allocation size.
- UI, selection/transform tools, history, conversion, and quantization are out of scope for M1.3.3; conversion is added in M1.3.4 (§14).

**M1.3.3 status:** approved with notes.

## 14. M1.3.4 implementation sync (informational)

- Conversion lives in `packages/engine/src/conversion.ts`. It accepts only immutable `PixelBuffer` inputs and returns detached results; no mutable internal storage is exposed.
- `convertIndexed8ToRgba8` validates dimensions, byte length, palette link, palette colors, indexes, and an explicitly supplied `IndexedTransparencyPolicy`. Palette RGB is preserved; alpha is `0` only for index `0` under `empty-index-0`.
- `convertRgba8ToIndexed8` now requires an explicit output `IndexedTransparencyPolicy` and returns it in `Indexed8ConversionResult`. Under `empty-index-0`, index `0` is transparent and alpha `0` maps to it; partial alpha follows the quantization policy. Under `paper-index-0`, index `0` is opaque Paper and transparent/partial-alpha input is rejected rather than silently made opaque. Overflow beyond the opaque capacity maps to the nearest accepted color. DEC-06's 256-color palette capacity is unchanged.
- `conversion.perf.test.ts` is run by `npm run bench:conversion` (and by `npm run bench`). It uses one warm-up plus repeated timed iterations for 64x64, 256x256, and 512x512 buffers, few/full-palette Indexed8 colors, 300 unique RGBA8 colors, transparency cases, and result-memory figures. Benchmark inputs are asserted valid: Indexed8 never exceeds 256 palette entries, and RGBA8 overflow uses more than 256 unique colors.
- On the local Node 26 run, Indexed8→RGBA8 averaged ~0.31–0.56 ms (64x64), ~4.30–4.63 ms (256x256), and ~15.81–16.82 ms (512x512); RGBA8→Indexed8 averaged ~0.17–0.72 ms, ~0.99–1.30 ms, and ~4.14–4.52 ms for the same sizes. Palette parsing is precomputed once per entry; this was a targeted change after the initial benchmark showed repeated hex parsing as a bottleneck, not speculative optimization.
- UI, tools, compositor, renderer, dirty regions, history, storage, and document-model changes remain out of scope.

**Current status:** M1.3.4 is revised and awaiting owner review. M1.4 has not started.

## 15. M2.0 implementation sync (informational)

- `apps/studio-web` is now a real React + strict TypeScript + Vite composition root. It owns only browser adapters: input handling, a full-snapshot 32-step history, composite display, and PNG encoding.
- Core packages remain pure. The boundary guard still rejects React, Next.js, cloud SDKs, and browser globals in `document` and `engine`; the app imports their public APIs only.
- The §3 target flow is unchanged: no `history`, `tools`, `input`, `formats`, `storage`, or `integrations` package was created to satisfy M2.0. Their absence is recorded as deferred risk, not silently replaced by a core package.
- Active layer, view transform, and base/upper policy are view state. The first root layer is the base by convention; `paper-index-0` and `empty-index-0` are passed explicitly to engine conversion at the display boundary.
- No document-model change, `Engine.apply`, renderer-instruction format, selection mask, persistence, cloud sync, timeline, or commit is part of M2.0. Details, conflicts, and verification are in `M2_0_EDITOR.md`.

**Current status:** M2.0 is implemented and awaiting owner review. M1.4 and M1.5 remain not started.
