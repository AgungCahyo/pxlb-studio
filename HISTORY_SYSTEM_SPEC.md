# HISTORY_SYSTEM_SPEC.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026 · **Status:** APPROVED WITH NOTES — Gate 0 closed; bukan otorisasi implementasi.  
**Implementation sync:** M1.2 menyediakan dokumen immutable + buffer sharing, tetapi belum ada history engine, transaction, undo/redo, atau journal.  
**Sumber:** `EXISTING_STUDIO_AUDIT.md` §2.4, `[repo]/lib/pixel-history.ts`, `[ws]/docs/PHASE_2_DEEP_OBSERVATION.md` §2/§8, `DRAWING_ENGINE_SPEC.md`, dan `TOOL_SYSTEM_SPEC.md`.

## Ringkasan format audit

- **Apa yang diperiksa:** `lib/pixel-history.ts`, pemanggilan capture/apply di `PixelBoard.tsx`, coalescing 900 ms, dan uji `pixel-history.test.ts`.
- **Apa yang ditemukan:** snapshot immutable + structural sharing sudah matang; belum ada command registry, transaction boundary, atau patch/tile-diff; frame/cel akan memperbesar snapshot.
- **Apa yang sudah tersedia:** 32 langkah, soft cap 48 MiB, layer/palette/selection/floating/groups ikut tersimpan, redo clear, buffer sharing, uji unit.
- **Apa yang perlu diperbaiki:** batch multi-cel/frame masih berisiko menjadi banyak undo step; history frame belum punya label command; memory budget belum diuji dengan model baru.
- **Apa yang perlu dibangun:** `Transaction`, command journal, tile-diff opsional, aturan scope undo/redo, history UI, clear-history command, working copy + recovery journal, dan `ProjectSyncService` dengan stub Drive.
- **Risiko teknis:** eviction; link cel/restoring salah; palet remap mengubah gambar; history membengkak; autosave/sync menambah entry palsu; konflik Drive ditimpa; token bocor ke snapshot.
- **Keputusan yang dibutuhkan:** DEC-02, DEC-04, DEC-05, DEC-06, DEC-08, DEC-11, DEC-13.
- **Langkah berikutnya:** setujui transaction + sync/recovery semantics. M4 mem-port history, menambah batch transaksi dan sync dengan adapter stub; M8 menyambungkan Google Drive adapter nyata.

---

## 1. Tujuan & prinsip

1. **Satu aksi pengguna = satu langkah undo.** Termasuk stroke, drag transform, paste, merge layer, duplicate frame, dan palette remap.
2. **Snapshot dulu, patch kemudian.** Existing structural sharing dipertahankan sebagai baseline; tile-diff ditambahkan hanya bila profil membuktikan perlunya.
3. **Document-only undo.** Camera, tool settings, panel layout, playback clock, dan reference board tidak ikut undo (DESIGN DECISION).
4. **Immutable by contract.** Buffer yang sudah masuk frame history tidak pernah dimutasi; engine wajib copy-on-write.
5. **Bisa dijelaskan.** Setiap entry punya `label` dari command registry, bukan "Unknown action".
6. **Budget nyata.** Default 32 langkah / 48 MiB unique buffers; dapat dikonfigurasi tapi tidak boleh melanggar batas host tanpa notice.
7. **Baseline M1.2 sudah tersedia.** Setiap operasi `@pxlb/document` menghasilkan dokumen baru, mempertahankan ID, dan memvalidasi invariant. Byte buffer tidak bisa dimutasi lewat API publik; ini memenuhi prasyarat structural sharing, bukan pengganti `HistoryState`.

## 2. Model

```ts
interface HistoryFrame {
  id: Id;
  label: string;                 // dari CommandDescriptor
  commandId: CommandId;
  timestamp: number;
  document: DocumentSnapshot;    // layers/frames/cels/palette/selection/active ids
  patches?: TilePatch[];         // opsional, lihat §5
  sizeBytes: number;
  coalesceKey?: string;
}

interface HistoryState {
  past: HistoryFrame[];
  present: DocumentSnapshot;
  future: HistoryFrame[];
  budget: { maxSteps: number; maxUniqueBytes: number };
  stats: { uniqueBytes: number; reusedBuffers: number; evictedSteps: number };
}

interface Transaction {
  id: Id;
  label: string;
  commandId: CommandId;
  operations: Operation[];       // flatten dari nested command
  coalesceKey?: string;
  origin: "pointer" | "keyboard" | "menu" | "touch" | "api";
}
```

`DocumentSnapshot` mencakup:
- format M1.2: `ProjectDocument` penuh — `layers`, `rootLayerIds`, `frames`, `cels`, palette, selection, guides, symmetry, text objects, `activeFrameId`, dan tiga sumbu versi;
- rencana M4: `activeLayerId` dan `activeCelId` bila memang diperlukan controller; keduanya belum ada di model M1.2;
- **tidak** mencakup camera, grid visibility, tool settings, reference images, save status, atau clock.

## 3. Transaction semantics

| Skenario | Entry history | Catatan |
|---|---|---|
| Stroke pencil/eraser | 1 | Semua segmen coalesced jadi satu transaksi pada pointerup |
| Drag shape/gradient/transform handle | 1 | Preview tidak masuk history; cancel = 0 entry |
| Cut/paste/floating selection commit | 1 | Cancel mengembalikan byte identity |
| Palette sort/reorder/remove | 1 | Termasuk remap indeks + notice bila tampilan berubah |
| Merge/delete layer dengan grup | 1 | Termasuk child layers & group metadata |
| Duplicate frame / multi-cel edit | 1 | Tidak boleh 1 entry per cel |
| Rasterize text | 1 | Menghapus relasi text object secara eksplisit |
| Eyedropper / sample color | 0 | Hanya mengubah workspace color |
| Zoom/pan/rotate view | 0 | View store, bukan dokumen |
| Tool/settings perubahan | 0 | Workspace preset |
| No-op (mis. fill warna sama) | 0 | `op.isNoOp` dicek sebelum push |

- Nested command di-flatten; `label` diambil dari command terluar.
- `coalesceKey` + window waktu boleh dipakai hanya untuk repeating command yang memang diharapkan (mis. brush size slider), **bukan** untuk menggabungkan dua stroke berbeda.
- `cancel()` menghapus tentative transaction sebelum commit; tidak ada "undo dari undo".

## 4. Undo/redo contract

```ts
undo(): UndoResult;   // { state, restored: DocumentSnapshot, label }
redo(): RedoResult;
canUndo(): boolean;
canRedo(): boolean;
clear(): void;        // butuh konfirmasi UI
```

- Push sebelum mutasi: `present` disimpan ke `past`, mutasi menghasilkan `present` baru, `future` dikosongkan.
- Undo memindahkan `present` ke `future` dan memulihkan entri `past` terakhir; redo sebaliknya.
- `activeLayerId`/`activeFrameId` ikut dipulihkan agar konteks tidak melompat.
- Palet dan selection mask dipulihkan persis, termasuk floating clipboard.
- Undo/redo tidak mengubah dokumen bila stack kosong; UI menampilkan disabled reason.

## 5. Penyimpanan & budget

### 5.1 Baseline (KEEP)
Structural sharing seperti existing: buffer layer yang tidak berubah di-share antar frame; palette array, selection mask, dan float buffer di-share bila identik. Ini cukup untuk sebagian besar dokumen 512².

### 5.2 Tambahan (ADD, setelah profil)
`TilePatch` 32×32 (selaras `PIXEL_TILE_SIZE`) untuk:
- stroke yang menyentuh sedikit tile pada canvas besar;
- perubahan cel tunggal dalam dokumen multi-frame.

```ts
interface TilePatch {
  celId: Id;
  tileX: number; tileY: number;
  before: Uint8Array | Uint8ClampedArray | null;
  after: Uint8Array | Uint8ClampedArray | null;
}
```

Patch tidak menggantikan snapshot secara membabi-buta: engine tetap menghasilkan `DocumentSnapshot` baru, patch hanya menghemat unique bytes. Jika patch gagal verifikasi (hash tile tidak cocok), history jatuh ke snapshot penuh dan mencatat notice.

### 5.3 Eviction & budget
- Default: `maxSteps = 32`, `maxUniqueBytes = 48 MiB` (KEEP).
- Saat cap terlampaui, hapus entri `past` tertua; `present` tidak pernah dihapus.
- Entri besar yang tidak bisa dimasukkan tanpa melewati cap ditolak dengan `HistoryWarning`; UI boleh menyarankan clear history.
- Statistik `uniqueBytes`, `reusedBuffers`, `evictedSteps` diekspos ke debug panel.

## 6. Cel linked & palette

- **Implementasi M1.2:** `duplicateFrame` default meng-clone buffer (`linkedFrom = null`); `{ link: true }` berbagi reference dan mencatat `linkedFrom`. `setCelBuffer` memutus link hanya pada cel target; `unlinkCel` meng-clone buffer bersama sebelum memutus link. `PixelBytes` mencegah mutasi byte dari luar, sehingga snapshot history tidak bisa rusak lewat typed array yang bocor.
- **Linked cel (DEC-05):** edit pada linked cel → copy-on-write. History M4 menyimpan `linkedFrom` sebelum/sesudah dan buffer version; undo akan memulihkan link, bukan hanya piksel. Belum diimplementasikan pada M1.2.
- **Duplicate frame:** default independent (DESIGN DECISION). Opsi "link cel" adalah transaksi terpisah dengan label jelas saat history tersedia.
- **Palette remap (DEC-06):** reorder/remove adalah satu transaksi. Jika warna yang tampak berubah, engine mengirim notice yang harus dikonfirmasi UI sebelum commit. M1.2 hanya menyediakan add/set warna; remove/remap belum ada.
- **Mode RGBA (DEC-02):** bila diaktifkan, budget 48 MiB perlu diukur ulang; jangan diasumsikan cukup.

## 7. UX history

- Tombol undo/redo, menu Edit, shortcut, dan gesture (bila diaktifkan) memanggil command yang sama.
- Label history ditampilkan di panel opsional: "Brush stroke", "Fill", "Move cel", "Duplicate frame".
- `clear()` destructive → konfirmasi; setelah clear, `canUndo()/canRedo()` false.
- Toast/notice tidak menggantikan status `disabledReason` pada tombol.
- Tidak ada "history item optional" dari referensi yang dijadikan ORM; ini DEFER.

## 8. Autosave, sinkronisasi & recovery

- **Boundary:** `history` hanya undo/redo. `ProjectSyncService` mengelola autosave, antrean, revisi, konflik, dan status; `WorkingStorageAdapter` menyimpan working copy + recovery journal di IndexedDB. Autosave/sync **tidak** menambah `HistoryFrame`.
- **Autosave:** perubahan dokumen ditulis ke working copy setelah debounce yang ditentukan app. Status `dirty | saving | saved-local | syncing | synced | offline | conflict` terlihat di UI, termasuk mobile.
- **Offline:** editor tetap membuka, menggambar, undo/redo, dan autosave tanpa Google Drive. Setiap perubahan dalam antrean menyimpan `baseRevision`; saat koneksi kembali, `flush()` mengirim ke Drive memakai `expectedRevision`.
- **Konflik:** bila revisi Drive berubah, sync dijeda. UI menawarkan aksi eksplisit `keepLocal`, `useRemote` (dengan backup lokal terlebih dahulu), `branch` (simpan salinan lokal sebagai file Drive baru), atau `recover` (pulihkan dari working journal). Tidak ada overwrite diam-diam. Resolusi konflik bukan history entry; edit lanjutan setelah resolusi adalah transaksi normal.
- **Recovery:** crash/reload memulihkan working copy + journal terakhir. Journal dipakai untuk recovery payload, bukan replay undo history. Generation guard mencegah penghapusan draft yang lebih baru.
- **History tidak ikut tersinkronisasi:** stack undo lokal by default; file Drive berisi document envelope + metadata migrasi, bukan `HistoryState`. OAuth token tidak pernah masuk snapshot/journal.
- **Adapter boundary:** kontrak diuji dengan stub Drive; engine/history tidak mengimpor Google SDK, token, atau `integrations/`.

## 9. Acceptance criteria

- [ ] 20 golden fixture: stroke → undo → redo → byte-identical dengan baseline existing untuk fitur kompatibel.
- [ ] Drag transform 20 event menghasilkan tepat 1 entry; cancel menghasilkan 0.
- [ ] Multi-cel frame edit menghasilkan 1 entry; undo memulihkan semua link state.
- [ ] Palette remap 256 warna selesai dalam 1 transaksi; undo memulihkan indeks & tampilan.
- [ ] No-op tidak menambah entry.
- [ ] Budget uji: 100 stroke besar tidak pernah melewati 48 MiB unique; eviction tertua; present selalu ada.
- [ ] Redo cleared saat command baru masuk setelah undo.
- [ ] Undo dari shortcut, tombol, dan menu identik (uji command bus + browser harness DEC-13).
- [ ] History tidak menyimpan camera/tool settings/reference/clock (inspeksi snapshot).
- [ ] Autosave & flush sukses menghasilkan 0 history entry baru; undo tetap menunjuk dokumen yang sama.
- [ ] Mode offline: stroke → autosave IndexedDB → reconnect → flush ke stub Drive tanpa duplikat entry history.
- [ ] Simulasi revisi bentrok memunculkan prompt; `keepLocal`/`useRemote`/`branch`/`recover` sesuai kontrak dan tidak ada overwrite diam-diam.
- [ ] `useRemote` menyimpan backup lokal sebelum mengganti working copy; crash/reload memulihkan working copy.
- [ ] Generation guard menolak penghapusan draft yang lebih baru.
- [ ] File ID/revision token/OAuth token tidak ada di `HistoryFrame`, snapshot, atau journal.
- [ ] Paket `history` bebas React/DOM/Supabase/Google SDK.

## 10. Risiko & keputusan

**Risiko:** tile-diff salah verifikasi → dokumen corrupt; eviction menghapus entri yang masih dibutuhkan; linked cel restore menimbulkan cycle; label command tidak sinkron; autosave/sync menambah history palsu; konflik ditimpa; token/OAuth bocor; history tumbuh saat frame/cel ditambah.

**Keputusan:** DEC-02 (mode piksel & budget), DEC-04 (frame/cel), DEC-05 (linked cel), DEC-06 (palet), DEC-08 (autosave/Drive/sync/recovery), DEC-11 (transform target), DEC-13 (browser test).

**Langkah berikutnya historis:** Gate 0 closed; **M0 selesai sebagai decision log + baseline**.

**Status saat ini:** M1.2 sudah menyiapkan prasyarat immutability dan buffer sharing, tetapi history transaksional, working adapter, dan sync service belum dibangun. M4/M8 tetap menunggu review dan tidak dimulai pada M1.2.
