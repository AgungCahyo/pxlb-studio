# DECISION_LOG.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026  
**Status:** **FINAL — GATE 0 CLOSED, APPROVED WITH NOTES**  
**Approved by:** Owner PXLB  
**Authority:** Keputusan resmi. Catatan owner bersifat mengikat dan mengubah rekomendasi audit menjadi keputusan final.  
**Boundary:** Mengizinkan M0 sebagai decision log + baseline. **Tidak** mengizinkan workspace setup, dependency install, source code, implementasi fitur, commit, atau perubahan di `[repo]` sebelum instruksi M1 eksplisit.

## 1. Ringkasan status

- DEC-01…DEC-15: **APPROVED WITH NOTES**.
- DEC-08 ditandai sebagai **keputusan produk utama**.
- Constraint owner: Google Drive = persistent project storage; IndexedDB = local working storage; editor tetap bisa dipakai tanpa Drive; Supabase = auth PXLB, metadata, publikasi, komunitas.
- Decision review lengkap: `DECISION_REVIEW.md`.
- Catatan implementasi (informasional, bukan keputusan baru): M1.1 selesai; M1.2, M1.3.1, M1.3.2, dan M1.3.3 disetujui dengan catatan; M1.3.4 direvisi di `@pxlb/engine` dan menunggu review owner. DEC-01–DEC-15 tetap tidak diubah.

## 2. Register keputusan resmi

### DEC-01 — Package boundary — APPROVED WITH NOTES
- Monorepo bertahap dengan pemisahan **core, UI, dan integrations**.
- Jangan membuat terlalu banyak package hanya demi abstraksi.
- Setiap package wajib memiliki tanggung jawab dan alasan pemisahan yang jelas.

### DEC-02 — PixelBuffer — APPROVED WITH NOTES
- `Indexed8` menjadi representasi default; `RGBA8` tersedia sebagai alternatif.
- Konversi harus eksplisit, dapat diuji, dan tidak boleh diam-diam mengubah representasi piksel pengguna.

### DEC-03 — Project format — APPROVED WITH NOTES
- `.pxlb` menjadi format project native.
- Pertahankan adapter pembaca V1–V4.
- Jangan pernah melakukan downgrade otomatis bila fitur dokumen baru tidak dapat direpresentasikan oleh V4.
- Jika downgrade menyebabkan kehilangan informasi: tampilkan peringatan dan minta tindakan eksplisit pengguna.
- File sumber asli tidak boleh ditimpa selama migrasi.
- Pisahkan versi format project, versi representasi piksel, dan versi engine.

### DEC-04 — Frame/cel model — APPROVED WITH NOTES
- Model frame → layer → cel menjadi bagian dari document model sejak M1.
- UI animation timeline baru dibuat di M6.
- Model tidak boleh mengorbankan kesederhanaan workflow dokumen statis.

### DEC-05 — Linked cel — APPROVED WITH NOTES
- Shared reference dengan copy-on-write.
- Perubahan pada linked cel harus konsisten, dapat diprediksi, dan bisa dibatalkan melalui history.

### DEC-06 — Palette — APPROVED WITH NOTES
- Pertahankan batas 256 warna agar kompatibel dengan sistem existing.

### DEC-07 — Color history — APPROVED WITH NOTES
- Workspace global menjadi default.
- Opsi per-dokumen dapat ditambahkan kemudian.

### DEC-08 — Google Drive storage — APPROVED WITH NOTES — PRODUK UTAMA
- Google Drive milik pengguna menjadi persistent project storage.
- IndexedDB menjadi local working storage.
- Editor tetap dapat digunakan tanpa Google Drive.
- Supabase menangani autentikasi PXLB, metadata, publikasi, dan komunitas.
- Gunakan `ProjectStorageAdapter` dan `WorkingStorageAdapter`.
- Drawing engine tidak boleh mengetahui detail Google OAuth atau Google Drive API.
- Autosave lokal terlebih dahulu, lalu sinkronisasi ke Drive.
- Conflict tidak boleh diselesaikan dengan menimpa salah satu versi secara diam-diam.
- Sediakan opsi `keep local`, `use remote`, dan `branch/recover`.
- Token OAuth tidak boleh masuk file project, history, atau drawing engine.
- Evaluasi strategi OAuth aman, scope `drive.file`, token lifecycle, dan reauthorization.
- Drive adalah penyimpanan permanen project, bukan syarat editor bisa dibuka atau digunakan.
- Arsitektur ini dirancang sejak M1/M4, bukan ditambahkan setelah editor selesai.

### DEC-09 — Gesture matrix — APPROVED WITH NOTES
- Mulai dari subset gesture yang direkomendasikan.
- Jangan memaksakan terlalu banyak gesture pada versi pertama.

### DEC-10 — Sampling source — APPROVED WITH NOTES
- Active layer menjadi default dengan pilihan sumber sampling lainnya.

### DEC-11 — Transform resolution — APPROVED WITH NOTES
- Target transform harus eksplisit dan dapat dipahami pengguna sebelum operasi diterapkan.

### DEC-12 — Touch target — APPROVED WITH NOTES
- 44 CSS px untuk kontrol kritis.
- Jangan sampai kebutuhan responsif membuat workspace kehilangan kepadatan dan efisiensi.

### DEC-13 — Browser testing — APPROVED WITH NOTES
- Unit testing untuk engine; browser testing nyata untuk interaksi UI.
- Prioritaskan Playwright atau solusi sejenis untuk: canvas interaction, mouse dan touch, gesture conflicts, undo/redo, persistence, offline recovery, Google Drive sync via adapter test, dan responsive behavior.
- Source-grep bukan acceptance gate.

### DEC-14 — Integration & rollback — APPROVED WITH NOTES
- Feature flag, staging, dan rollback drill sebelum integrasi produksi.

### DEC-15 — FG/BG color — APPROVED WITH NOTES
- Single active color tetap default.
- Secondary color menjadi opsi workspace.

## 3. Sumbu versi resmi (DEC-03)

| Sumbu | Field | Arti |
|---|---|---|
| Format project | `projectVersion` | Versi struktur `.pxlb`/manifest/payload. |
| Representasi piksel | `pixelVersion` | Versi representasi `indexed8`/`rgba8` dan aturan konversinya. |
| Engine | `engineVersion` | Versi algoritma deterministik operasi piksel/transform/brush. |

Ketiganya wajib dicatat berdampingan di `ProjectDocument` dan `MigrationReceipt`. `PixelSourceVersion` V1–V4 legacy tetap dibaca sebagai data asing, bukan ditimpa oleh `V5`.

## 4. Boundary storage resmi (DEC-08)

```text
Google Drive (project bytes permanen, milik pengguna)
        ↑ sinkronisasi via ProjectSyncService + expectedRevision
IndexedDB (working copy, cache, autosave, antrean, recovery journal)
        ↑ autosave lokal
Editor/core (document + engine + tools + input + history)
```

- `integrations/` memegang OAuth, token, `drive.file` scope, token lifecycle, reauthorization, dan Google Drive API.
- `storage/` memegang kontrak adapter + sync engine; tidak mengimpor Google SDK.
- Core tidak mengetahui OAuth/Drive dan tidak menyimpan token.
- Konflik: `keepLocal`, `useRemote` (dengan backup lokal), `branch`, atau `recover` dari journal. Tidak ada overwrite diam-diam.

## 5. Peta dokumen terdampak

| Dokumen | Sinkronisasi approval |
|---|---|
| `DECISION_REVIEW.md` | Status final + seluruh catatan owner sebagai keputusan resmi. |
| `SYSTEM_ARCHITECTURE.md` | Aturan package justification, versi terpisah, `drive.file`/token lifecycle, opsi `recover`, arsitektur sejak M1/M4. |
| `EDITOR_DOMAIN_MODEL.md` | `pixelVersion`/`engineVersion`, no auto-downgrade, warning + eksplisit user action, source tidak ditimpa, workflow statis sederhana. |
| `HISTORY_SYSTEM_SPEC.md` | `recover` sebagai opsi konflik, autosave bukan history, linked cel predictable/cancelable. |
| `IMPLEMENTATION_ROADMAP.md` | Gate 0 closed, M0 complete, Playwright matrix, stop rules, tunggu instruksi M1. |
| `EXISTING_STUDIO_AUDIT.md` | Status DEC final, langkah berikutnya disesuaikan. |
| `DRAWING_ENGINE_SPEC.md`, `TOOL_SYSTEM_SPEC.md`, `INPUT_SYSTEM_SPEC.md` | Status disetujui; tidak ada perubahan aturan teknis. |

## 6. Gate & langkah berikutnya

1. Gate 0: **CLOSED — APPROVED WITH NOTES**.
2. M0: **decision log + baseline saja**, selesai di `M0_BASELINE.md`.
3. Setelah M0: **berhenti**. Tunggu instruksi eksplisit owner sebelum M1.
4. Larangan masih berlaku sampai instruksi M1: workspace setup, dependency install, source code, implementasi fitur, commit, perubahan `[repo]`.

## 7. Catatan sinkronisasi implementasi (informasional)

Bagian ini hanya mencatat status implementasi. **Tidak ada DEC yang dibuka ulang, diubah, atau ditambah.**

- M1.2 mengimplementasikan DEC-02, DEC-03 (tiga sumbu versi), DEC-04, DEC-05, dan DEC-06 di `@pxlb/document`.
- DEC-08 tetap menjadi kontrak arsitektur/storage; tidak ada OAuth, Google Drive, IndexedDB, atau Supabase yang diimplementasikan pada M1.2.
- DEC-13 dipatuhi lewat unit test untuk model dan boundary guard; browser testing nyata tetap menjadi gate milestone UI.
- Detail API publik, invariant, `PixelBuffer`, linked cel, copy-on-write, ID, dan batasan ada di `EDITOR_DOMAIN_MODEL.md` §9.
- Handoff teknis ada di `SYSTEM_ARCHITECTURE.md` §10, `DRAWING_ENGINE_SPEC.md` §1/§4.4, `HISTORY_SYSTEM_SPEC.md` §1/§6, dan `IMPLEMENTATION_ROADMAP.md` status M1.
- Current status: M1.2, M1.3.1, M1.3.2, and M1.3.3 are approved with notes; M1.3.4 is revised and awaiting owner review; M1.4 has not started; no commit has been created; `The Commons` is unchanged.
