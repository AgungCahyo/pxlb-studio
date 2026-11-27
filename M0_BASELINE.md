# M0_BASELINE.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026  
**Status:** **M0 COMPLETE — decision log + baseline only**  
**Mode:** READ-ONLY. Tidak ada workspace setup, dependency install, source code, implementasi fitur, commit, atau perubahan di `[repo]`.  
**Gate:** `DECISION_LOG.md` — APPROVED WITH NOTES.

## 1. Apa yang diperiksa

- Status akhir DEC-01–DEC-15 dan catatan mengikat owner.
- Repo `[repo]` pada commit `24d6a61` (`prod22`) dalam keadaan clean.
- Inventori test file yang menjadi kandidat fixture V1–V4.
- Konstanta/baseline statis dari engine existing: history, palet, kanvas, draft, coalescing, export, dan writer version.
- Rencana browser matrix sesuai DEC-13.

## 2. Apa yang ditemukan

- Fondasi engine existing kuat dan teruji, tetapi tidak ada package boundary baru, storage abstraction, revision/sync/conflict/recovery, atau OAuth Google.
- Tidak ada file fixture mandiri berformat `.json`; kandidat fixture berupa test file yang secara inline membangun dan mem-parse `PixelSourceV1–V4`.
- Baseline angka sudah tersedia di kode existing untuk history, draft, coalescing, palet, dan batas kanvas/export.
- Browser testing nyata belum tersedia; DEC-13 menetapkan Playwright atau setara sebagai arah.

## 3. Apa yang sudah tersedia

- 109 test file terlacak di `[repo]`.
- Parser/writer `PixelSourceV1–V4` di `lib/pixel.ts`.
- History structural sharing di `lib/pixel-history.ts`.
- Draft lokal 400 ms + explicit save di `PlaygroundForm.tsx`.
- Koalescing undo 900 ms di `PixelBoard.tsx`.
- RLS owner-path dan validasi server di `features/creations/actions.ts`.
- Decision log final: `DECISION_LOG.md`.

## 4. Apa yang perlu diperbaiki

- Konstanta baseline perlu dipindah ke kontrak paket saat M1, bukan disalin sebagai angka baru.
- Fixture kandidat perlu diekstrak menjadi korpus fixture nyata setelah toolbox M1 tersedia.
- Browser harness perlu dibangun sebelum M5; source-grep bukan gate (DEC-13).
- Baseline performa runtime belum dieksekusi pada M0 karena batasan read-only; yang tercatat di sini adalah baseline statis/konstanta.

## 5. Apa yang perlu dibangun

**Tidak ada yang dibangun di M0.** Artefak yang dibuat hanya dokumen: decision log, review final, dan baseline ini.

## 6. Risiko teknis

- Baseline statis bukan pengganti benchmark runtime; target angka final harus diverifikasi di M1/M9.
- Checksum pada inventory adalah checksum file sumber fixture, bukan checksum payload V1–V4 yang diekstrak.
- Jika fixture extraction menunggu terlalu lama, regresi V1–V4 baru terdeteksi di M1/M8.
- Browser matrix tanpa harness nyata berisiko memberi false confidence.
- Token/Drive tidak boleh masuk core walau adapter baru dibuat di M1/M4.

## 7. Keputusan yang dibutuhkan

Semua sudah ditutup di `DECISION_LOG.md`: DEC-01…DEC-15 **APPROVED WITH NOTES**. Tidak ada keputusan terbuka yang menghalangi M0.

## 8. Langkah berikutnya

M0 selesai. **Berhenti.** Tunggu instruksi eksplisit owner sebelum M1. Workspace setup, dependency install, source code, implementasi fitur, commit, dan perubahan `[repo]` tetap dilarang.

---

## 9. Identitas baseline

| Item | Nilai |
|---|---|
| Repo diaudit | `C:\Users\cahyo\OneDrive\Desktop\Cuy\the commons` |
| Commit | `24d6a61` |
| Branch | `prod22` |
| Git status saat M0 | clean (tanpa output) |
| Test file terlacak | 109 |
| File fixture mandiri | 0 |
| Kandidat fixture inline | 23 file `pixel*.test.ts` |

### Checksum file kunci (SHA-256, 16 hex pertama)

| File | Checksum |
|---|---|
| `lib/pixel.ts` | `DBFBB32C3A79DAC7` |
| `lib/pixel-history.ts` | `7ECBC6C068508FEF` |
| `components/canvas/PixelBoard.tsx` | `F6FE13C3113669A4` |
| `features/creations/actions.ts` | `1BC9048F1E592F34` |
| `docs/STUDIO-ENGINE-AUDIT.md` | `2648A7235E1A0BA6` |

## 10. Inventory kandidat fixture V1–V4

Checksum berikut adalah SHA-256 16 hex pertama dari file test sumber. File-file ini membangun/menguji `PixelSourceV1–V4` secara inline dan menjadi kandidat ekstraksi fixture corpus di M1.

| # | File | Checksum |
|---|---|---|
| 1 | `lib/pixel.test.ts` | `B9CAE8F94A1C9E6E` |
| 2 | `lib/pixel-brush.test.ts` | `074BDECFFDD67BE9` |
| 3 | `lib/pixel-dirty.test.ts` | `421C1F91ACC6D4AA` |
| 4 | `lib/pixel-export-engine.test.ts` | `3DD8C293955B88CC` |
| 5 | `lib/pixel-gif-zip.test.ts` | `B3A6FC531223B609` |
| 6 | `lib/pixel-group-render.test.ts` | `B17CC533F0E5FF7A` |
| 7 | `lib/pixel-groups.test.ts` | `D89FEE17A3560BA1` |
| 8 | `lib/pixel-history.test.ts` | `991CE6BB1E1B5E89` |
| 9 | `lib/pixel-layers-v3.test.ts` | `0A1108ABFB2661AB` |
| 10 | `lib/pixel-merge.test.ts` | `2D97BC71033470CB` |
| 11 | `lib/pixel-pattern.test.ts` | `4216FEA31E4E1405` |
| 12 | `lib/pixel-polygon-select.test.ts` | `45B9C7D100A9007D` |
| 13 | `lib/pixel-regression.test.ts` | `9B12C30B07B298CA` |
| 14 | `lib/pixel-selection-object.test.ts` | `6C41A64A8C8BA3AA` |
| 15 | `lib/pixel-transform.test.ts` | `438686FFBDE0942E` |
| 16 | `tests/pixel-canvas-size.test.ts` | `977B08FBFFA6480A` |
| 17 | `tests/pixel-import.test.ts` | `5FC037FDD5D3029E` |
| 18 | `tests/pixel-palette-library.test.ts` | `F6FD2AC7A2735614` |
| 19 | `tests/pixel-png-scale.test.ts` | `F82A7E20030EE837` |
| 20 | `tests/pixel-render-export.test.ts` | `86B79D9EF934A1BB` |
| 21 | `tests/pixel-studio-redesign.test.ts` | `7CA871AC3B385146` |
| 22 | `tests/pixel-world.test.ts` | `0DC16088A7582D1C` |
| 23 | `tests/rls-pixel-storage.test.ts` | `FB1484CB79C1556E` |

## 11. Baseline konstanta statis

| Area | Baseline existing | Sumber |
|---|---|---|
| History steps | 32 | `lib/pixel-history.ts:56` |
| History bytes | 48 MiB | `lib/pixel-history.ts:57` |
| Coalescing undo | 900 ms | `components/canvas/PixelBoard.tsx:1850,2610,2711` |
| Draft lokal | 400 ms | `components/creations/PlaygroundForm.tsx:113` |
| Palet maksimum | 256 warna | `lib/pixel-gif.ts:28`, `pixel-export-engine.test.ts` |
| Versi sumber | V1–V4 | `lib/pixel.ts:2458–2528` |
| Writer | versi terendah yang masih merepresentasikan fitur | `docs/STUDIO-ENGINE-AUDIT.md:138` |
| Kanvas legacy | 8..1024, luas ≤ 262.144 | kontrak parser/validasi existing |
| Export scale | integer ≤ 2560 | `lib/pixel-png-scale.ts:11` |
| Tile history (rencana) | 32×32 | `PIXEL_TILE_SIZE` pada blueprint |

## 12. Browser matrix — keputusan DEC-13

Harness: **Playwright atau solusi sejenis**. Belum dipasang pada M0.

| Area uji | Status M0 |
|---|---|
| Canvas interaction | Direncanakan |
| Mouse dan touch | Direncanakan |
| Gesture conflicts | Direncanakan |
| Undo/redo | Direncanakan |
| Persistence | Direncanakan |
| Offline recovery | Direncanakan |
| Google Drive sync via adapter test | Direncanakan |
| Responsive behavior | Direncanakan |
| Source-grep sebagai gate | Dilarang |

## 13. Acceptance criteria M0

- [x] Decision log berisi status akhir DEC-01–DEC-15.
- [x] Seluruh catatan owner dicatat sebagai keputusan resmi di `DECISION_REVIEW.md` dan `DECISION_LOG.md`.
- [x] Minimal 20 kandidat fixture V1–V4 diinventarisasi dan diberi checksum (23 file).
- [x] Baseline statis stroke/fill/composite/history/konstanta direkam tanpa mengubah `[repo]`.
- [x] Browser matrix & harness (DEC-13) dipilih: Playwright atau setara.
- [x] Tidak ada folder workspace/package/CI baru dibuat pada M0.
- [x] Tidak ada dependency install, source code, implementasi fitur, commit, atau perubahan `[repo]`.

## 14. Hasil M0

**M0 selesai.** Output: `DECISION_LOG.md`, `DECISION_REVIEW.md`, `M0_BASELINE.md`, dan sinkronisasi blueprint terkait. Eksekusi benchmark runtime, ekstraksi fixture payload, dan pemasangan browser harness **tidak** dilakukan karena termasuk kerja M1 dan memerlukan instruksi eksplisit.
