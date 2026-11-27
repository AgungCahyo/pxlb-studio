# IMPLEMENTATION_ROADMAP.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026 · **Status:** GATE 0 APPROVED WITH NOTES · M0 COMPLETE · M1.1 COMPLETE · M1.2 APPROVED WITH NOTES · M1.3.1 APPROVED WITH NOTES · M1.3.2 APPROVED WITH NOTES · M1.3.3 APPROVED WITH NOTES · M1.3.4 REVISED, AWAITING OWNER REVIEW · M2.0 IMPLEMENTED, AWAITING OWNER REVIEW.  
**Implementation sync:** M1.3.4 is revised in `@pxlb/engine`; M1.4–M1.5 have not started. Owner re-prioritized M2.0 as first usable editor; the older M2 engine-parity milestone below remains unstarted. DEC-01–DEC-15 are unchanged.

## 0. Gate 0 — CLOSED (APPROVED WITH NOTES, 27 November 2026)

1. Blueprint disetujui owner sebagai desain, bukan izin coding otomatis: `DECISION_REVIEW.md`, `EXISTING_STUDIO_AUDIT.md`, `SYSTEM_ARCHITECTURE.md`, `EDITOR_DOMAIN_MODEL.md`, `DRAWING_ENGINE_SPEC.md`, `TOOL_SYSTEM_SPEC.md`, `INPUT_SYSTEM_SPEC.md`, `HISTORY_SYSTEM_SPEC.md`, dan `IMPLEMENTATION_ROADMAP.md`.
2. **DEC-01–DEC-15 APPROVED WITH NOTES.** Catatan owner mengikat dan tercatat di `DECISION_REVIEW.md` + `DECISION_LOG.md`.
3. Constraint storage final: Google Drive = persistent project storage; IndexedDB = local working storage; editor tetap bisa offline; Supabase = auth PXLB/metadata/publikasi/komunitas. Turunan teknisnya ditetapkan pada DEC-03 dan DEC-08.
4. `[repo]` tetap operasional dan unchanged sampai M10. Tidak ada commit, source code, implementasi fitur, atau perubahan `[repo]` sebelum instruksi M1 eksplisit.
5. **M0 selesai** sebagai decision log + baseline: `DECISION_LOG.md`, `DECISION_REVIEW.md`, `M0_BASELINE.md`. Tidak ada workspace, package, CI, atau dependency install.
6. Baseline statis dan 23 kandidat fixture V1–V4 tercatat read-only di `M0_BASELINE.md`. Eksekusi benchmark runtime dan ekstraksi payload menyusul di M1.
7. Jika golden fixture kelak gagal, milestone berhenti—fitur baru tidak boleh menutupi regresi.

---

## 1. Penyesuaian urutan vs rencana sebelumnya

| Rencana sebelumnya | Rekomendasi baru | Alasan |
|---|---|---|
| `PRODUCT_SPEC.md` M0 discovery | M0 Decision log + baseline **tanpa workspace setup** | Audit selesai; DEC-01–DEC-15 kini ditutup APPROVED WITH NOTES, jangan membangun di atas keputusan yang belum final |
| M1 Repository foundation | M1 Workspace setup + storage contracts + document model | Gap paling berisiko adalah model frame/cel + kompatibilitas V1–V4 dan boundary storage, bukan sekadar folder monorepo |
| M2 Canvas foundation | M2 Engine parity | Engine existing sudah matang; ini porting + boundary, bukan greenfield canvas |
| M3 Core tools | M3 Tool system + command registry | Input arbitrator dan UI bergantung pada command bus; menambah registry lebih awal mencegah duplikasi shortcut/menu |
| M4 Document & layers | M4 History + IndexedDB working storage + sync stub | Layer sudah ada; yang dibutuhkan transaksi, autosave, recovery, dan antrean Drive dengan adapter stub |
| M5 Professional workspace | M5 Input + responsive workspace | Gesture dan keymap harus masuk sebelum panel final, agar panel tidak dibangun di atas handler lama |
| M6 Animation | M6 Animation model + timeline | Tetap urutan, tetapi model cel sudah diuji di M1/M4; timeline baru UI layer |
| M7 Advanced pixel art | M7 Advanced tools + render passes | Reference/onion/symmetry butuh pipeline pass dari M2/M6; jangan retrofit |
| Supabase-only persistence | M8 Google Drive project file + V1–V4 compatibility | Owner menetapkan Drive sebagai persistent storage; Supabase tetap auth/metadata/publish |
| M7 Format compatibility | M8 Project formats & I/O | Payload multi-frame baru perlu diuji setelah M6; risiko kuota 512 KiB nyata |
| M8 PXLB integration | M10 Integration & rollout | Sisipkan M9 hardening/browser QA; integrasi tanpa gate ini berisiko merusak editor produksi |
| `STUDIO-ENGINE-AUDIT.md` M1–M9 | Dianggap baseline sudah dikerjakan | Jangan mengulang brush/history/export engine; porting + uji regresi saja |

**Critical path:** `M0 → M1 → M2 → M3 → M4 → M5 → M6 → M7 → M8 → M9 → M10`.  
M7 dan M8 boleh riset paralel setelah M6, tetapi tidak boleh di-merge sebelum M6 lulus golden fixture.

---

## 2. Milestone

### M0 — Decision log & baseline (SELESAI — tanpa workspace setup)

- **Apa yang diperiksa:** hasil audit, DEC-01–DEC-15, konstanta/format existing, test suite, dokumen stale, target browser/perangkat.
- **Apa yang ditemukan:** fondasi kuat; DEC belum disetujui; uji UI banyak source-grep; angka performa di docs sudah usang; constraint Drive belum didukung desain lama.
- **Apa yang sudah tersedia:** 109 file test, kandidat fixture V1–V4, konstanta dan batas jelas, `DECISION_REVIEW.md`.
- **Apa yang perlu diperbaiki:** decision log aktif berstatus final, klasifikasi doc current vs historical, baseline angka read-only.
- **Apa yang perlu dibangun:** **tidak ada workspace/package/CI/kode**. Hanya artifact dokumen: decision log, baseline record, inventory fixture + checksum, rencana browser harness.
- **Risiko teknis:** baseline salah membuat target tidak relevan; keputusan tertutup terlambat; M0 tergelincir menjadi setup.
- **Keputusan yang dibutuhkan:** seluruh DEC-01–DEC-15 sebelum M0 dinyatakan selesai.
- **Langkah berikutnya:** owner menandatangani keputusan, baseline dikunci, lalu M1 baru boleh membuat workspace.
- **Acceptance criteria:**
  - [ ] Decision log berisi status akhir semua DEC-01–DEC-15.
  - [ ] Minimal 20 fixture V1–V4 diinventarisasi dan diberi checksum; belum perlu konversi.
  - [ ] Benchmark stroke/fill/composite/history terekam dari kode existing tanpa mengubahnya.
  - [ ] Browser matrix & harness (DEC-13) dipilih.
  - [ ] Tidak ada folder workspace/package/CI baru dibuat pada M0.
- **Testing:** jalankan test existing secara read-only, kumpulkan baseline, verifikasi checksum fixture.
- **Exit gate:** tercapai — owner approval + baseline record; detail di `M0_BASELINE.md`.

### M1 — Workspace foundation & document model

- **Apa yang diperiksa:** `tsconfig`/`vitest`/`package.json`, `PixelSourceV1–V4`, invariant layer/group/palette, kontrak `PixelBoardHandle`.
- **Apa yang ditemukan:** tidak ada monorepo; model existing satu frame; parser toleran; boundary engine/UI bocor.
- **Apa yang sudah tersedia:** skema V1–V4, ID layer, writer versi terendah, konstanta kanvas.
- **Apa yang perlu diperbaiki:** dependency arah, import terlarang, schema strict yang hanya mengenal V1–V4.
- **Apa yang perlu dibangun:** paket `document`, `LegacySourceAdapter`, kontrak `storage` (`ProjectStorageAdapter`, `WorkingStorageAdapter`, `ProjectSyncService`) dengan adapter memory/stub, `HostAdapter` interface, `apps/studio-web` shell minimal. **Tidak ada OAuth/Drive nyata di M1.**
- **Risiko teknis:** migrasi V1–V4 salah memetakan Paper vs empty; ID tidak stabil; overengineering paket.
- **Keputusan yang dibutuhkan:** DEC-01, DEC-02, DEC-03, DEC-04, DEC-05, DEC-06, DEC-08 (khusus boundary kontrak storage).
- **Langkah berikutnya:** port pure helpers, bukan UI.
- **Current sub-milestone status:**

| Sub-milestone | Status | Notes |
|---|---|---|
| M1.1 | COMPLETE | npm workspace, strict TypeScript, Vitest, boundary guard, foundation tests. |
| M1.2 | APPROVED WITH NOTES | `@pxlb/document`: document model, invariants, palette, IDs, opaque `PixelBuffer`, linked cel + COW. |
| M1.3.1 | APPROVED WITH NOTES | `@pxlb/engine`: core allocation, byte read/write, clear, fill, copy, clone, commit, equality, validation. |
| M1.3.2 | APPROVED WITH NOTES | Indexed8 palette-index operations, RGBA8 channel operations, palette-link validation, explicit transparency policy, ownership tests. |
| M1.3.3 | APPROVED WITH NOTES | Region geometry, strict/clipped read/write/copy/clear, overlap-safe copy, detached data, initial benchmark. |
| M1.3.4 | REVISED — AWAITING REVIEW | Explicit Indexed8↔RGBA8 conversion, deterministic lossy quantization, policy-aware output transparency contract, base/upper-layer tests, corrected valid benchmark inputs. |
| M1.4 | NOT STARTED | V1–V4 reader/writer, `.pxlb`, fixtures, checksums, `MigrationReceipt`. |
| M1.5 | NOT STARTED | Storage contracts, memory/stub adapters, benchmark. |

- **M1.3.3 acceptance status:** region operations work for Indexed8 and RGBA8; strict bounds checks and explicit clipping are mandatory; overlapping copies use a region snapshot; read results are detached; clear values are validated; snapshots, linked cels, and working buffers remain isolated; all unit tests, typecheck, boundary guard, and the initial benchmark pass; documentation is synced.
- **M1.3.4 acceptance status:** both conversion directions work; RGBA8→Indexed8 requires an explicit output `IndexedTransparencyPolicy` and returns it in `Indexed8ConversionResult`; `empty-index-0` preserves transparency, while `paper-index-0` rejects transparent/partial-alpha input instead of silently making it opaque; quantization is deterministic, capped at 256 palette entries, and documented as lossy; results and sources are detached and isolated; invalid inputs are rejected; Indexed8 benchmarks never exceed 256 palette entries and RGBA8 overflow uses more than 256 unique colors; all tests, typecheck, boundary guard, and the conversion benchmark pass; documentation is synced.
- **M1.3 acceptance items still pending:** M1.4/M1.5 items below.
- **Acceptance criteria:**
  - [ ] Standalone app boots, memuat fixture V4, menampilkan kanvas kosong/placeholder tanpa Supabase env.
  - [ ] 20 fixture V1–V4 → model kanonik → writer legacy byte-identical untuk fitur didukung.
  - [ ] Static guard: 0 import React/Next/Supabase/Google SDK/OAuth token/`@/lib/site` di `document` dan paket core.
   - [ ] Kontrak storage lolos uji dengan adapter memory; core tidak berubah saat adapter diganti.
  - [ ] Schema menolak ID duplikat, cel orphan, cycle link, tag out-of-range dengan pesan jelas.
- **Testing:** unit migrasi, property invariant, typecheck, smoke boot.
- **Exit gate:** model & adapter disetujui sebelum engine porting.

### M2.0 — First usable editor (IMPLEMENTED — AWAITING OWNER REVIEW)

- **Owner instruction:** M0 and M1.1–M1.3.4 are completed/reviewed; M2.0 is the first usable editor. This re-prioritizes the older M2 engine-parity item below; no old M2 acceptance criterion is silently claimed.
- **Apa yang dibangun:** `apps/studio-web/` React + strict TypeScript + Vite app: document creation, brush/eraser/eyedropper/hand, color picker, layers + visibility, app-local 32-step snapshot undo/redo, wheel/pinch zoom, pointer/touch pan, and PNG export.
- **Arsitektur:** UI-only app adapters consume `@pxlb/document` and `@pxlb/engine`. No core package was changed; no empty `history`, `tools`, `input`, `formats`, or `storage` package was created. Active layer and base/upper policy live in view state, not in the document.
- **Konflik spesifikasi yang dicatat:** old M2 = engine parity; `Engine.apply`/renderer/compositor absent; no active-layer field; no base/upper field; input modifier precedence, two-finger pan, opacity units, and `PIXEL_TILE_SIZE` conflicts. Resolutions are recorded in `M2_0_EDITOR.md`.
- **Risiko tertunda:** M1.4 formats/fixtures and M1.5 storage contracts remain unstarted; no persistence/recovery, no `.pxlb`, no V1–V4 migration, no history engine, no tool/input packages, single frame, Indexed8 editing only, `normal` blend only, palette append-only.
- **Acceptance status:** dark workspace boots; real mouse and touch interactions draw/erase/sample; layers and undo/redo mutate real documents; PNG download contains only the composite; 12 Playwright Chrome tests pass; 9 app unit tests pass; typecheck, boundary guard, unit suite, and production build pass.
- **Testing:** `npm run check`, `npm run test:e2e`, `npm run build:web`, `npm run bench`, `npm ls --depth=0`. Screenshot evidence is written by the boot test to `apps/studio-web/test-results/`.
- **Exit gate:** stops here for owner review. No cloud sync, animation, advanced tools, later milestone, or commit is included.

### M2 — Engine parity

- **Status:** NOT STARTED — superseded in execution order by owner-authorized M2.0 above. The text below remains the original design gate.
- **Apa yang diperiksa:** `lib/pixel.ts`, `pixel-brush.ts`, `pixel-dirty.ts`, `pixel-blend.ts`, `pixel-groups.ts`, `pixel-export-engine.ts`.
- **Apa yang ditemukan:** algoritma sudah benar dan teruji; render instructions belum dipisah dari canvas; full-frame invalidation masih ada.
- **Apa yang sudah tersedia:** stroke, fill, selection mask, brush deterministik, dirty rect, compositor, transform, text model.
- **Apa yang perlu diperbaiki:** coupling ke app config, mixed preview/commit, dirty accounting untuk overlay.
- **Apa yang perlu dibangun:** `Engine.apply`, `RenderInstructions`, `Canvas2DRenderer` adapter, golden fixture engine.
- **Risiko teknis:** byte output berubah saat porting; dirty rect != bounding box diff; renderer adapter mismatch.
- **Keputusan yang dibutuhkan:** DEC-02, DEC-10, DEC-11.
- **Langkah berikutnya:** M3 tool registry memakai `Operation` dari engine ini.
- **Acceptance criteria:**
  - [ ] Stroke, fill tolerance 0/64/255, alpha lock, symmetry xy byte-identical dengan baseline.
  - [ ] Semua overlay pass terbukti tidak mengubah dokumen (hash sebelum/sesudah).
  - [ ] `EngineResult.dirty` == bounding box diff untuk 50 skenario acak.
  - [ ] Tidak ada DOM/React import di `engine`.
- **Testing:** unit + property-based, benchmark M0 sebagai gate regresi.
- **Exit gate:** parity lulus; fitur baru belum ditambah.

### M3 — Tool system & command registry

- **Apa yang diperiksa:** tool union, `StudioInspector`, shortcut, context menu, tool state di `PlaygroundForm`.
- **Apa yang ditemukan:** 18 tool existing; menu pasif; shortcut hard-coded; pengaturan tidak tersimpan.
- **Apa yang sudah tersedia:** pencil/eraser, shape, fill, wand family, text, transform dasar.
- **Apa yang perlu diperbaiki:** sampling source, XOR, command binding, settings persistence.
- **Apa yang perlu dibangun:** `ToolRegistry`, 20 `ToolId`, `ToolSession`, `ToolSettingsV1`, `CommandBus`.
- **Risiko teknis:** regresi brush/floating selection; preview menulis dokumen; tool random tidak replayable.
- **Keputusan yang dibutuhkan:** DEC-10, DEC-11, DEC-15.
- **Langkah berikutnya:** M4 history memakai label command dari registry ini.
- **Acceptance criteria:**
  - [ ] 20 `ToolSession` lolos state machine enter/move/up/cancel/dispose tanpa DOM.
  - [ ] Rail, shortcut, dan touch sheet memanggil `tool.set` identik.
  - [ ] Cancel preview = 0 history entry + hash dokumen identik.
  - [ ] Settings v1 round-trip; field invalid → default + notice.
- **Testing:** unit state machine, command identity, replay seeded brush.
- **Exit gate:** tool parity sebelum input arbitrator.

### M4 — History, working storage & sync stub

- **Apa yang diperiksa:** `lib/pixel-history.ts`, draft lokal 400 ms, explicit save, generation guard, RLS, status save.
- **Apa yang ditemukan:** history structural sharing solid; batch belum transaksional; tidak ada storage abstraction, revision token, antrean sync, atau conflict handling.
- **Apa yang sudah tersedia:** 32 langkah/48 MiB, redo clear, local draft recovery, RLS owner-path.
- **Apa yang perlu diperbaiki:** label command, multi-cel batch, recovery journal, autosave/sync yang tidak menambah history, optimistic concurrency.
- **Apa yang perlu dibangun:** `Transaction`, command journal, tile-diff opsional, `WorkingStorageAdapter` (IndexedDB), `ProjectSyncService` + stub `ProjectStorageAdapter`, recovery journal. **OAuth/Drive nyata masih ditunda ke M8.**
- **Risiko teknis:** eviction, link cel restore, palette remap, autosave menambah entry palsu, konflik ditimpa, token/OAuth ditarik terlalu awal ke core.
- **Keputusan yang dibutuhkan:** DEC-05, DEC-06, DEC-08.
- **Langkah berikutnya:** M5 memakai command history untuk tombol/gesture; M8 mengganti stub dengan adapter Drive.
- **Acceptance criteria:**
  - [ ] Stroke drag 20 event = 1 entry; cancel = 0; multi-cel edit = 1 entry.
  - [ ] Budget 32/48 MiB teruji; present tidak pernah ter-evict.
  - [ ] Autosave + flush sukses = 0 history entry baru; undo tetap konsisten.
  - [ ] Offline: stroke → autosave IndexedDB → reconnect → flush ke stub Drive tanpa duplikat entry.
  - [ ] `expectedRevision` mismatch memunculkan prompt `keepLocal`/`useRemote`/`branch`/`recover`; tidak ada overwrite diam-diam.
  - [ ] Crash/reload pulih; generation guard mencegah hapus draft lebih baru.
  - [ ] Undo memulihkan palette/selection/floating/link state.
- **Testing:** unit history, simulasi crash/reload/offline/conflict, golden undo/redo, command bus test.
- **Exit gate:** transaksi + recovery stabil sebelum frame/cel masuk.

### M5 — Input & responsive workspace

- **Apa yang diperiksa:** pointer handler, `globals.css` studio tokens, rail/inspector/mobile dock, keymap existing.
- **Apa yang ditemukan:** pointer dasar kuat; tanpa arbitrator; target mobile 36px/28px; status save tersembunyi.
- **Apa yang sudah tersedia:** pointer capture, pressure, pinch/wheel, space-pan, Alt-sample, i18n, dark chrome identity.
- **Apa yang perlu diperbaiki:** konflik gesture, shortcut hard-coded, 44px critical targets, discoverability.
- **Apa yang perlu dibangun:** `input/`, arbitrator, keymap v1, gesture matrix AKTIF, studio-ui shell parity.
- **Risiko teknis:** browser/OS gesture, palm rejection, IME, aksesibilitas fallback.
- **Keputusan yang dibutuhkan:** DEC-09, DEC-12, DEC-13, DEC-15.
- **Langkah berikutnya:** M6 timeline memakai arbitrator yang sudah ada.
- **Acceptance criteria:**
  - [ ] 8 gesture AKTIF menghasilkan `InputIntent` benar pada uji sintetis.
  - [ ] Browser harness: stroke tidak scroll halaman; long-press tidak memotong stroke; pinch tidak browser-zoom.
  - [ ] Shortcut/menu/tombol touch identik; guard typing/dialog/IME lolos.
  - [ ] DOM measurement: ≥44px untuk aksi kritis di semua breakpoint; status save terlihat di mobile.
- **Testing:** unit event + Playwright/setara (DEC-13) untuk canvas interaction, mouse/touch, gesture conflicts, undo/redo, persistence, offline recovery, Drive sync via adapter test, dan responsive behavior; snapshot UI + DOM measurement. Source-grep bukan gate.
- **Exit gate:** input stabil sebelum timeline & advanced tools.

### M6 — Animation model & timeline

- **Apa yang diperiksa:** model M1, render pass M2, export "layer as frame", payload 512 KiB.
- **Apa yang ditemukan:** tidak ada frame/cel; GIF sheet menyalahartikan layer sebagai frame; history belum siap untuk multi-frame.
- **Apa yang sudah tersedia:** cel-capable document schema (M1), history transaksional (M4), render pass (M2).
- **Apa yang perlu diperbaiki:** payload budget, active frame context, copy-on-write.
- **Apa yang perlu dibangun:** `animation/`, frame list, cel per frame/layer, duration, tag, onion skin, timeline UI.
- **Risiko teknis:** history/payload membengkak; linked cel cycle; playback mutasi piksel.
- **Keputusan yang dibutuhkan:** DEC-04, DEC-05, DEC-02.
- **Langkah berikutnya:** M7 render pass lanjutan memakai onion skin sebagai overlay.
- **Acceptance criteria:**
  - [ ] 2 frame × 3 layer = 6 cel; tambah frame tidak menyalin piksel tanpa permintaan.
  - [ ] Edit linked cel tidak mengubah cel lain sampai unlink; undo memulihkan link.
  - [ ] Playback/tag/onion skin tidak mengubah dokumen (hash identik).
  - [ ] Timeline di desktop/tablet/mobile lolos uji command + browser.
- **Testing:** unit cel/link, roundtrip project, browser timeline, budget test.
- **Exit gate:** animasi authoring lulus sebelum advanced tools.

### M7 — Advanced tools & render passes

- **Apa yang diperiksa:** brush existing, gradient linear, symmetry off/x/y/xy, referensi P2-10/P2-11, palet append-only.
- **Apa yang ditemukan:** advanced brush belum ada; reference board tidak ada; palette remap bertentangan dengan kontrak lama.
- **Apa yang sudah tersedia:** dither Bayer, custom tip, pattern fill, overlay pass, palette library.
- **Apa yang perlu diperbaiki:** determinisme spray, remap + undo + warning, symmetry tepi kanvas.
- **Apa yang perlu dibangun:** pixelPerfect/stabilizer/spray seeded, radial/dithered gradient, reference board, multi-axis symmetry, palette reorder.
- **Risiko teknis:** random brush tidak replayable; overlay menjadi mutasi; remap mengubah gambar silent.
- **Keputusan yang dibutuhkan:** DEC-06, DEC-07, DEC-11, DEC-02.
- **Langkah berikutnya:** M8 format project menyimpan fitur baru ini dengan aman.
- **Acceptance criteria:**
  - [ ] Brush seeded identik pada replay; tanpa seed mode random ditolak.
  - [ ] PixelPerfect identik di semua zoom/DPR; overlay reference/onion/symmetry hash dokumen identik.
  - [ ] Palette reorder/remove = 1 transaksi; undo memulihkan tampilan; warning muncul bila perlu.
  - [ ] Symmetry uji tepi kanvas & dimensi ganjil lolos.
- **Testing:** unit determinisme, property mask, browser visual fixture.
- **Exit gate:** advanced features tidak merusak parity M2.

### M8 — Project formats, Google Drive file & V1–V4 compatibility

- **Apa yang diperiksa:** `PixelSourceV1–V4`, `pixel-import.ts`, export engine, GIF/ZIP, kuota 512 KiB, kontrak revisi Drive.
- **Apa yang ditemukan:** project portabel tidak ada; GIF = layer sebagai frame; Supabase masih menyimpan project bytes; tidak ada file Drive milik pengguna; import GIF/Aseprite tidak ada.
- **Apa yang sudah tersedia:** PNG/JPEG/WebP/GIF/sheet/ZIP, quantizer, encoder GIF/ZIP, kontrak storage + sync stub dari M1/M4.
- **Apa yang perlu diperbaiki:** validated subset, worker untuk GIF/sheet/import, payload multi-frame, migrasi tanpa menimpa sumber lama, expectedRevision flush.
- **Apa yang perlu dibangun:** `.pxlb` kandidat (manifest + binary), `MigrationReceipt`, downgrade writer V1–V4, `GoogleDriveProjectStorageAdapter` di `integrations/`, import GIF subset, export validation. Supabase tetap metadata/publish, bukan project byte store.
- **Risiko teknis:** format terlalu besar; klaim kompatibilitas berlebihan; decode 4096² ~64 MB; scope/token OAuth salah; konflik Drive ditimpa; file lama terhapus saat migrasi.
- **Keputusan yang dibutuhkan:** DEC-03, DEC-08, DEC-02.
- **Langkah berikutnya:** M9 hardening menguji format, offline, dan konflik di browser nyata.
- **Acceptance criteria:**
  - [ ] Project 2 frame × 8 layer roundtrip `.pxlb` byte-identical.
  - [ ] 20 fixture V1–V4 terbaca dari Drive/IndexedDB/ekspor legacy Supabase → kanonik → tersimpan sebagai file Drive baru tanpa menghapus sumber.
  - [ ] `MigrationReceipt` berisi checksum sumber, versi adapter, target `projectVersion`, dan warning; migrasi gagal tidak mengubah sumber.
  - [ ] Writer menolak downgrade ke V4 bila ada frame>1/link/mask/effect/tilemap/rgba8; error jelas.
  - [ ] Flush ke Drive memakai `expectedRevision`; mismatch memunculkan prompt konflik dan tidak overwrite diam-diam.
  - [ ] Project bytes berada di Drive pengguna; Supabase hanya metadata/publish/cover turunan.
  - [ ] GIF/sheet/GIF-import menghasilkan frame sesuai model M6, bukan layer.
  - [ ] Worker + fallback main thread lolos untuk GIF/sheet/import; decode dibatasi.
  - [ ] Daftar "tested subset" PNG/GIF/Aseprite disetujui; tidak ada klaim Aseprite tanpa uji.
- **Testing:** roundtrip, fixture compat matrix, worker/fallback test, payload budget, Drive stub + fault injection konflik.
- **Exit gate:** format & storage stabil sebelum integrasi host.

### M9 — Performance, browser QA & hardening

- **Apa yang diperiksa:** full-frame invalidation, serialisasi draft 400 ms, publish non-atomik, source-grep test, docs stale.
- **Apa yang ditemukan:** bottleneck nyata; uji UI rapuh; docs bertentangan; PWA tidak offline.
- **Apa yang sudah tersedia:** dirty rect, history budget, benchmark M0, browser harness M5.
- **Apa yang perlu diperbaiki:** optimasi dirty, worker, journal, optimistic concurrency, test perilaku.
- **Apa yang perlu dibangun:** instrumentasi memori/CPU, browser matrix gate, idempotent publish, decision log final.
- **Risiko teknis:** optimasi mengubah byte output; browser matrix tidak tersedia; publish partial failure.
- **Keputusan yang dibutuhkan:** DEC-12, DEC-13, DEC-14.
- **Langkah berikutnya:** M10 integration dengan rollback drill.
- **Acceptance criteria:**
  - [ ] Benchmark tidak regresi >10% dari baseline M0 untuk stroke/fill/composite.
  - [ ] 512²/8 layer/multi-frame stress test lolos budget memory.
  - [ ] Critical UI test source-grep diganti uji perilaku browser.
  - [ ] Publish idempotent: retry tidak menghasilkan source/cover tidak sinkron.
  - [ ] Decision log final tidak mengandung doc historical sebagai acuan implementasi.
- **Testing:** benchmark gate, browser matrix, stress, fault-injection publish.
- **Exit gate:** hardening lulus sebelum menyentuh `[repo]`.

### M10 — PXLB integration & rollout

- **Apa yang diperiksa:** server actions, RLS, upload `source.json`/`cover.png`, route `/[lang]/create/[id]`, feature flag opsi.
- **Apa yang ditemukan:** host coupling terkonsentrasi; engine murni; rollback belum ada; project bytes masih di Supabase Storage.
- **Apa yang sudah tersedia:** RLS owner-path, validasi server, explicit save, i18n, PWA, storage/sync dari M4/M8.
- **Apa yang perlu diperbaiki:** concurrency metadata, publish consistency, migrasi V1–V4 ke project baru, pemisahan project bytes dari Supabase.
- **Apa yang perlu dibangun:** `PXLBHostAdapter` server-side untuk auth/metadata/publish, route/feature switch, migrasi dry-run, staging rollout, rollback drill. Project bytes tetap di Drive pengguna.
- **Risiko teknis:** kredensial/OAuth bocor ke browser; source/cover mismatch; regresi produksi; Supabase kembali menjadi project store.
- **Keputusan yang dibutuhkan:** DEC-01, DEC-03, DEC-08, DEC-14.
- **Langkah berikutnya:** owner go-live; editor lama tetap bisa dipulihkan.
- **Acceptance criteria:**
  - [ ] Staging: buka/edit/save/publish karya existing tanpa kehilangan data V1–V4; project bytes tersimpan di Drive pengguna, Supabase hanya metadata/publish.
  - [ ] RLS & auth test lolos; tidak ada service-role di bundle browser.
  - [ ] Feature flag bisa mematikan Studio Next dan kembali ke `PixelBoard` lama.
  - [ ] Rollback drill terdokumentasi & berhasil.
  - [ ] Owner sign-off pada acceptance staging.
- **Testing:** staging E2E, security/RLS test, migration dry-run, rollback drill.
- **Exit gate:** go-live hanya setelah owner approval.

## 3. Stop rules

- Gate 0 belum disetujui → tidak ada workspace/package/CI/kode/commit baru.
- Status DEC-01–DEC-15 bukan final/dibuka ulang tanpa keputusan owner → M0/M1 dihentikan.
- M0 membuat workspace/package/CI → hentikan; M0 hanya decision log + baseline.
- Core mengimpor Google SDK, token OAuth, Supabase, React, atau Next → hentikan; boundary dilanggar.
- Autosave/sync menambah history entry atau konflik ditimpa tanpa konfirmasi → hentikan.
- Browser harness belum ada → M5 ke atas tidak boleh dimulai.
- M4 belum membuktikan offline + recovery → jangan lanjut ke M6/M8.
- Payload project baru melewati kuota host tanpa keputusan DEC-03/DEC-08 → M8 tidak boleh di-merge.
- M8 tidak menaruh project bytes di Drive pengguna atau Supabase kembali menjadi project store → hentikan.
- Regresi performa >10% dari baseline M0 → M9 tidak lulus.
- M10 tanpa rollback drill yang berhasil → tidak ada go-live.

## 4. Definition of done tiap milestone

1. Acceptance criteria checklist lengkap.
2. Bukti testing (unit + properti + browser bila relevan) tercatat.
3. Decision gate terkait ditandai closed atau berubah dengan catatan alasan.
4. Tidak ada perubahan di `[repo]` sebelum M10.
5. Blueprint diperbarui bila keputusan berubah; jangan diam-diam menyimpang.

## 5. Langkah berikutnya

Gate 0 is **CLOSED — APPROVED WITH NOTES**. M0, M1.1, M1.2, M1.3.1, M1.3.2, and M1.3.3 are complete. M1.3.4 is revised in `packages/engine` and stops here for owner review.

Do not start M1.4, add dependencies, create commits, or modify `The Commons` before M1.3.4 is approved.
