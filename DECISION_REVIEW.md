# DECISION_REVIEW.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026  
**Status:** **APPROVED WITH NOTES** — Gate 0 disetujui owner. Catatan owner di bawah bersifat mengikat dan merupakan bagian dari keputusan resmi.  
**Boundary:** Approval ini mengizinkan M0 sebagai decision log + baseline. **Bukan** otorisasi workspace setup, dependency install, source code, implementasi fitur, commit, atau perubahan di `[repo]`.

> **Penamaan:** `DEC-01…DEC-15` adalah ID keputusan owner. Kode `D01…D37` di dokumen observasi adalah ID sumber/bukti dan tidak sama dengan ID di sini.

> **Constraint owner yang sudah ditetapkan:** Google Drive menjadi persistent project storage utama; IndexedDB menjadi local working storage/cache; editor tetap bisa dipakai tanpa koneksi Drive; Supabase tetap menangani autentikasi PXLB, metadata, publikasi, dan komunitas. Constraint ini bukan lagi pertanyaan terbuka; turunan teknisnya ditetapkan pada DEC-03 dan DEC-08.

**Kategori reversibilitas:**

| Kategori | Arti |
|---|---|
| **Mudah** | Bisa diubah lewat konfigurasi/policy tanpa migrasi data. |
| **Sedang** | Bisa diubah lewat adapter/UI tambahan, tetapi perlu migrasi perilaku atau pengujian ulang. |
| **Sulit** | Menyentuh model data, format file, atau security boundary; setelah ada file pengguna, perubahan memerlukan migrasi dan berisiko kehilangan makna lama. |

---

## DEC-01 — Struktur target & boundary paket

- **Masalah yang diselesaikan:** UI monolit dan engine bercampur dengan React/Next/Supabase sehingga sulit diuji, dipindah, atau dipakai standalone.
- **Pilihan yang tersedia:** (a) fork/replace langsung di `[repo]`; (b) big-bang rewrite; (c) monorepo baru bertahap / strangler; (d) tetap satu paket tanpa boundary.
- **Rekomendasi:** **(c)** monorepo baru di `[ws]`, `[repo]` tetap operasional dan tidak diubah sampai M10. Core bebas React/Next/Supabase.
- **Dampak teknis:** perlu adapter/`PixelBoardHandle` sebagai jembatan, dual code path sementara, static import guard, golden fixture.
- **Risiko jika salah:** rewrite big-bang merusak editor produksi; boundary terlalu banyak menyebabkan overengineering dan drift engine lama/baru.
- **Dapat diubah kemudian:** **Sedang** — paket bisa digabung lagi, tetapi setelah kode terpisah, penyatuan kembali mahal dan berisiko.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** gunakan arsitektur monorepo bertahap dengan pemisahan **core, UI, dan integrations**. Jangan membuat terlalu banyak package hanya demi abstraksi. Setiap package wajib memiliki tanggung jawab dan alasan pemisahan yang jelas.

## DEC-02 — Representasi piksel kanonik

- **Masalah yang diselesaikan:** kompatibilitas 256 warna/indexed existing vs kebutuhan fitur alpha/feather/mask di masa depan.
- **Pilihan yang tersedia:** (a) indexed8 saja; (b) rgba8 saja; (c) `PixelBuffer` union dengan indexed8 sebagai default.
- **Rekomendasi:** **(c)** `indexed8` default, `rgba8` opsional untuk dokumen baru, konversi eksplisit dan tidak silent.
- **Dampak teknis:** semua operasi engine didefinisikan atas abstraksi `PixelBuffer`; palette resolver & notice diperlukan untuk operasi yang menghasilkan warna baru.
- **Risiko jika salah:** memilih rgba8 awal memutus kompatibilitas V1–V4; tetap indexed8 tanpa abstraksi menghambat fitur lanjutan.
- **Dapat diubah kemudian:** **Sulit** — menyentuh format data dan makna piksel setelah dokumen pengguna ada.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** `Indexed8` menjadi representasi default dan `RGBA8` tersedia sebagai alternatif. Konversi harus **eksplisit, dapat diuji, dan tidak boleh diam-diam mengubah representasi piksel pengguna**.

## DEC-03 — Format project & kompatibilitas V1–V4

- **Masalah yang diselesaikan:** project new-format perlu disimpan di Drive, tetapi dokumen lama V1–V4 harus tetap terbaca dan tidak hilang.
- **Pilihan yang tersedia:** (a) tetap JSON RLE V4; (b) format project baru `projectVersion` + manifest/binary (kandidat `.pxlb`); (c) hanya DB Supabase tanpa file portabel; (d) V5 yang menimpa `PixelSourceVersion`.
- **Rekomendasi:** **(b)** `.pxlb` sebagai format project native + adapter V1–V4 + writer downgrade ke V4 bila fitur baru tidak dipakai. Drive menyimpan file project baru; Supabase menyimpan metadata dan turunan publish yang kompatibel. **Jangan** memakai V5 yang menimpa versi lama.
- **Dampak teknis:** modul `formats`, migrasi murni, checksum, fixture golden 20 dokumen, payload budget, aturan downgrade yang menolak fitur tak tersedia, dan pemisahan tiga sumbu versi.
- **Risiko jika salah:** downgrade diam-diam membuang frame/cel/effect; format baru terlalu besar atau tidak portabel; karya lama gagal dibuka.
- **Dapat diubah kemudian:** **Sulit** — setelah file pengguna tersimpan, perubahan format memerlukan migrasi dan jaminan roundtrip.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:**
  - `.pxlb` menjadi format project native.
  - Pertahankan adapter pembaca V1–V4.
  - **Jangan pernah melakukan downgrade otomatis** apabila fitur dokumen baru tidak dapat direpresentasikan oleh V4.
  - Jika downgrade menyebabkan kehilangan informasi, tampilkan peringatan dan minta **tindakan eksplisit pengguna**.
  - File sumber asli **tidak boleh ditimpa** selama proses migrasi.
  - Pisahkan versi format project dari versi representasi piksel dan versi engine.

## DEC-04 — Model frame/cel sejak awal atau nanti

- **Masalah yang diselesaikan:** animasi saat ini hanya "layer sebagai frame"; menambah timeline di atas model satu frame akan memaksa rewrite.
- **Pilihan yang tersedia:** (a) perkuat studio single-frame; (b) model frame→layer→cel kanonik di M1, timeline UI di M6; (c) tunda sampai setelah integrasi.
- **Rekomendasi:** **(b)** model kanonik lebih awal, UI timeline belakangan.
- **Dampak teknis:** ID cel, cel per frame/layer, active frame, tag, duration, dan history snapshot harus diperluas.
- **Risiko jika salah:** overengineering di awal; atau sebaliknya, retrofit model animasi setelah UI/ruang disk dibangun.
- **Dapat diubah kemudian:** **Sulit** — model dokumen adalah fondasi semua engine dan format.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** model frame → layer → cel wajib menjadi bagian dari document model sejak M1, meskipun UI animation timeline baru dibuat di M6. Pastikan model ini **tidak mengorbankan kesederhanaan workflow dokumen statis**.

## DEC-05 — Semantik linked cel

- **Masalah yang diselesaikan:** bagaimana perubahan pada cel yang di-link memengaruhi cel lain.
- **Pilihan yang tersedia:** (a) selalu copy mandiri; (b) shared reference + copy-on-write; (c) link manual eksplisit tanpa default.
- **Rekomendasi:** **(b)** shared reference + copy-on-write saat edit; duplicate frame default independent; unlink/buat salinan eksplisit.
- **Dampak teknis:** link graph tanpa cycle, COW di engine, history menyimpan link state sebelum/sesudah, uji propagasi.
- **Risiko jika salah:** edit tidak sengaja menyebar ke banyak frame; atau salinan default membuat dokumen membengkak.
- **Dapat diubah kemudian:** **Sulit** — mengubah semantik setelah pengguna punya dokumen ber-link mengubah makna karyanya.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** gunakan shared reference dengan copy-on-write. Pastikan perubahan pada linked cel memiliki perilaku **konsisten, dapat diprediksi, dan bisa dibatalkan melalui history**.

## DEC-06 — Batas palet 256 vs 254

- **Masalah yang diselesaikan:** referensi menyebut 254 warna indexing, tetapi kode/test/DB existing mengunci 256 termasuk Paper.
- **Pilihan yang tersedia:** (a) pertahankan 256; (b) migrasi ke 254; (c) dua mode.
- **Rekomendasi:** **(a)** pertahankan 256; 254 dicatat sebagai ketidakkonsistenan referensi, bukan keharusan produk.
- **Dampak teknis:** tidak ada perubahan parser/DB/tes untuk batas; tetap perlu jalur remap untuk sort/remove.
- **Risiko jika salah:** perubahan ke 254 merusak artwork, constraint UI, parser, dan validasi server sekaligus.
- **Dapat diubah kemudian:** **Sulit** — menyentuh representasi indeks dan korpus karya existing.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** pertahankan batas 256 warna agar kompatibel dengan sistem existing.

## DEC-07 — Scope color history

- **Masalah yang diselesaikan:** warna terakhir/favorit sebaiknya mengikuti pengguna atau dokumen.
- **Pilihan yang tersedia:** (a) workspace global; (b) per-dokumen; (c) keduanya dengan opsi.
- **Rekomendasi:** **(c)** default workspace global seperti sekarang, tambah opsi per-dokumen di M7.
- **Dampak teknis:** schema workspace preset, migration setting, tidak mengubah format piksel.
- **Risiko jika salah:** history hilang saat pindah dokumen, atau dokumen membengkak karena menyimpan preferensi UI.
- **Dapat diubah kemudian:** **Sedang** — opsi bisa ditambah, tetapi migrasi pengaturan perlu diuji.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** workspace global menjadi default. Opsi per-dokumen dapat ditambahkan kemudian.

## DEC-08 — Autosave, Google Drive sync, conflict & recovery

- **Masalah yang diselesaikan:** project harus tersimpan di Drive milik pengguna, editor tetap bisa offline, dan konflik atau crash tidak boleh menghilangkan karya.
- **Pilihan yang tersedia:** (a) explicit save saja seperti sekarang; (b) autosave ke Supabase Storage; (c) IndexedDB working/cache + autosave + Google Drive sebagai persistent primary + Supabase metadata/publish; (d) tanpa conflict handling.
- **Rekomendasi:** **(c)**. Autosave ke IndexedDB, antrean sinkronisasi ke Google Drive, revision token, conflict handling eksplisit, recovery journal. OAuth/Drive API hanya di adapter; engine tidak tahu keduanya. Supabase tetap auth/metadata/publikasi/komunitas, bukan project byte store utama.
- **Dampak teknis:** paket `storage` + `ProjectSyncService`, kontrak `ProjectStorageAdapter` dan `WorkingStorageAdapter`, mode offline, status sync, token boundary, adapter test dengan stub Drive, evaluasi `drive.file`/token lifecycle/reauthorization.
- **Risiko jika salah:** OAuth token bocor, konflik ditimpa diam-diam, kuota/scope Drive salah, atau dua sistem identitas (Supabase vs Google) membingungkan.
- **Dapat diubah kemudian:** **Sulit** untuk kepemilikan storage; **Sedang** untuk kebijakan interval autosave dan strategi conflict UI.
- **Status owner:** **APPROVED WITH NOTES — KEPUTUSAN PRODUK UTAMA**.
- **Catatan resmi owner:**
  - Google Drive milik pengguna menjadi persistent project storage.
  - IndexedDB menjadi local working storage.
  - Editor tetap dapat digunakan tanpa Google Drive.
  - Supabase menangani autentikasi PXLB, metadata, publikasi, dan komunitas.
  - Gunakan `ProjectStorageAdapter` dan `WorkingStorageAdapter`.
  - Drawing engine tidak boleh mengetahui detail Google OAuth atau Google Drive API.
  - Autosave dilakukan secara lokal terlebih dahulu, kemudian sinkronisasi ke Drive.
  - Conflict tidak boleh diselesaikan dengan menimpa salah satu versi secara diam-diam.
  - Sediakan opsi `keep local`, `use remote`, dan `branch/recover`.
  - Token OAuth tidak boleh dimasukkan ke file project, history, atau drawing engine.
  - Evaluasi strategi OAuth yang aman, scope `drive.file`, token lifecycle, dan reauthorization.
  - Drive adalah penyimpanan permanen project, **bukan syarat agar editor bisa dibuka atau digunakan**.
  - Pastikan arsitektur ini dirancang sejak M1/M4, bukan ditambahkan setelah editor selesai.

## DEC-09 — Gesture matrix v1

- **Masalah yang diselesaikan:** gestur bersaing dengan tool, scroll browser, dan gestur OS.
- **Pilihan yang tersedia:** (a) aktifkan semua gestur referensi; (b) subset dengan fallback tombol; (c) tanpa gesture.
- **Rekomendasi:** **(b)** aktif: one-finger draw, two-finger pan, pinch zoom, wheel zoom, space-pan, Alt-sample, long-press eyedropper, color-drop. Tunda undo/redo gesture, quick pinch, rotate view, three/four-finger modes.
- **Dampak teknis:** gesture arbitrator, `touch-action` hanya di kanvas, keymap registry, uji browser.
- **Risiko jika salah:** gesture terlalu banyak membuat menggambar tidak bisa diprediksi; terlalu sedikit terasa kurang modern.
- **Dapat diubah kemudian:** **Sedang** — gestur tambahan bisa diaktifkan lewat registry, tetapi perlu uji perangkat ulang.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** mulai dari gesture subset yang direkomendasikan. Jangan memaksakan terlalu banyak gesture pada versi pertama.

## DEC-10 — Sampling source default untuk fill/wand

- **Masalah yang diselesaikan:** hasil fill/wand berbeda bila sumber warna layer aktif, layer tertentu, atau komposit terlihat.
- **Pilihan yang tersedia:** active layer, chosen layer, visible composite.
- **Rekomendasi:** active layer sebagai default kompatibel, dengan opsi eksplisit chosen layer / visible composite.
- **Dampak teknis:** parameter `SamplingSource` di `Engine.apply`, UI inspector, dan fixture warna.
- **Risiko jika salah:** pengguna mengira mengambil warna yang terlihat, tetapi mengambil layer tersembunyi; atau sebaliknya.
- **Dapat diubah kemudian:** **Mudah** — default bisa diubah lewat workspace setting tanpa migrasi dokumen.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** active layer menjadi default dengan pilihan sumber sampling lainnya.

## DEC-11 — Transform target resolution

- **Masalah yang diselesaikan:** transform bisa ditujukan ke seleksi, isi cel/layer, atau beberapa frame.
- **Pilihan yang tersedia:** (a) selection-only; (b) selection → active cel → layer → frames; (c) layer/frame only.
- **Rekomendasi:** **(b)** urutan resolusi eksplisit dan ditampilkan di UI sebelum commit.
- **Dampak teknis:** target resolver di `Operation`, handle transform, palette resolver untuk interpolasi, uji identitas.
- **Risiko jika salah:** memindahkan piksel di luar target atau mengubah warna tanpa pemberitahuan.
- **Dapat diubah kemudian:** **Sedang** — resolver bisa diperluas, tetapi UX dan fixture perlu diperbarui.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** target transform harus eksplisit dan dapat dipahami pengguna sebelum operasi diterapkan.

## DEC-12 — Target sentuh

- **Masalah yang diselesaikan:** token studio saat ini 36px/28px di mobile, sementara aksi kritis butuh area aman.
- **Pilihan yang tersedia:** (a) biarkan 36px; (b) 44px untuk aksi kritis; (c) 44px untuk semua kontrol.
- **Rekomendasi:** **(b)** 44 CSS px untuk aksi kritis di semua breakpoint; 36px hanya untuk kontrol non-kritis yang berlabel jelas.
- **Dampak teknis:** token CSS, layout inspector/rail, DOM measurement test.
- **Risiko jika salah:** workspace mobile menjadi padat atau tombol kecil tetap sulit dipakai.
- **Dapat diubah kemudian:** **Mudah** — perubahan token/CSS.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** 44 CSS px untuk kontrol kritis. Jangan sampai kebutuhan responsif membuat workspace kehilangan kepadatan dan efisiensi.

## DEC-13 — Strategi uji browser

- **Masalah yang diselesaikan:** banyak uji UI hanya source-grep dan memberi false confidence.
- **Pilihan yang tersedia:** (a) source-grep saja; (b) jsdom; (c) harness browser nyata (Playwright atau setara); (d) kombinasi (b)+(c).
- **Rekomendasi:** **(d)** unit untuk engine + browser harness nyata untuk gesture, focus, save/recovery, dan DOM measurement; source-grep tidak dijadikan gate.
- **Dampak teknis:** dependency CI, test fixture, browser matrix, time budget.
- **Risiko jika salah:** refactor lolos test tetapi rusak di browser; atau harness terlalu flaky pada awal.
- **Dapat diubah kemudian:** **Sedang** — bisa ditambah, tetapi kalau baru sesaat sebelum integrasi, terlambat mencegah regresi M5.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** gunakan unit testing untuk engine dan browser testing nyata untuk interaksi UI. Prioritaskan Playwright atau solusi sejenis untuk menguji:
  - Canvas interaction.
  - Mouse dan touch.
  - Gesture conflicts.
  - Undo/redo.
  - Persistence.
  - Offline recovery.
  - Google Drive sync menggunakan adapter test.
  - Responsive behavior.
  - Jangan menjadikan source-grep sebagai acceptance gate.

## DEC-14 — Integrasi & rollback

- **Masalah yang diselesaikan:** Studio Next harus masuk ke PXLB tanpa mematikan editor produksi.
- **Pilihan yang tersedia:** (a) big-bang swap; (b) feature flag/route switch dengan rollback; (c) aplikasi paralel selamanya.
- **Rekomendasi:** **(b)** feature flag/route switch di `[repo]`, staging, rollback drill, editor lama tetap bisa dipulihkan.
- **Dampak teknis:** adapter host di server, dual code path sementara, migrasi V1–V4 dry-run.
- **Risiko jika salah:** rollback gagal; source/cover publish tidak sinkron; pengguna production terkena regresi.
- **Dapat diubah kemudian:** **Sedang** — strategi bisa diubah sebelum go-live, sulit setelah flag dihapus.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** gunakan feature flag, staging, dan rollback drill sebelum integrasi produksi.

## DEC-15 — Model warna FG/BG

- **Masalah yang diselesaikan:** referensi memperlihatkan primary/secondary color, existing hanya satu active color.
- **Pilihan yang tersedia:** (a) single active color; (b) FG/BG pair di dokumen; (c) secondary optional di workspace.
- **Rekomendasi:** **(c)** single active color tetap default, secondary color hanya opsi workspace untuk color-drop/gradient; tidak mengubah model dokumen.
- **Dampak teknis:** tool settings, color-drop command, UI picker; engine tetap menerima satu warna aktif per operasi.
- **Risiko jika salah:** pengguna mengharapkan FG/BG persisten per karya; atau model dokumen membengkak tanpa kebutuhan nyata.
- **Dapat diubah kemudian:** **Mudah** — bisa diaktifkan sebagai opsi workspace tanpa migrasi piksel.
- **Status owner:** **APPROVED WITH NOTES**.
- **Catatan resmi owner:** single active color tetap menjadi default. Secondary color menjadi opsi workspace.

---

## Ringkasan Gate 0

| ID | Keputusan | Rekomendasi + catatan mengikat | Reversibilitas | Status |
|---|---|---|---|---|
| DEC-01 | Struktur paket | Monorepo bertahap; core/UI/integrations; tanpa package berlebih | Sedang | **APPROVED WITH NOTES** |
| DEC-02 | Representasi piksel | Indexed8 default + RGBA8 alternatif; konversi eksplisit & teruji | Sulit | **APPROVED WITH NOTES** |
| DEC-03 | Format project | `.pxlb` native; adapter V1–V4; tanpa downgrade otomatis; versi format/piksel/engine dipisah | Sulit | **APPROVED WITH NOTES** |
| DEC-04 | Frame/cel | Model kanonik sejak M1; timeline M6; workflow statis tetap sederhana | Sulit | **APPROVED WITH NOTES** |
| DEC-05 | Linked cel | Shared + copy-on-write; konsisten, diprediksi, bisa dibatalkan | Sulit | **APPROVED WITH NOTES** |
| DEC-06 | Palet | Pertahankan 256 | Sulit | **APPROVED WITH NOTES** |
| DEC-07 | Color history | Global default; opsi per-dokumen kemudian | Sedang | **APPROVED WITH NOTES** |
| DEC-08 | Drive/sync/recovery | Drive primary; IndexedDB local; offline; adapter; `drive.file`; contract M1/M4 | Sulit/Sedang | **APPROVED WITH NOTES — PRODUK UTAMA** |
| DEC-09 | Gesture v1 | Subset + fallback tombol | Sedang | **APPROVED WITH NOTES** |
| DEC-10 | Sampling fill/wand | Active default + opsi | Mudah | **APPROVED WITH NOTES** |
| DEC-11 | Transform target | Resolusi eksplisit & dipahami sebelum commit | Sedang | **APPROVED WITH NOTES** |
| DEC-12 | Target sentuh | 44px kritis, tanpa mengorbankan kepadatan | Mudah | **APPROVED WITH NOTES** |
| DEC-13 | Uji browser | Unit engine + Playwright/setara; source-grep bukan gate | Sedang | **APPROVED WITH NOTES** |
| DEC-14 | Integrasi | Feature flag + staging + rollback drill | Sedang | **APPROVED WITH NOTES** |
| DEC-15 | FG/BG | Single default + secondary opsional workspace | Mudah | **APPROVED WITH NOTES** |

**Langkah berikutnya:** decision log final dan baseline M0 dibuat. Setelah M0 selesai, **berhenti dan menunggu instruksi eksplisit owner sebelum M1**. Tidak ada workspace setup, dependency install, source code, implementasi fitur, commit, atau perubahan di `[repo]`.
