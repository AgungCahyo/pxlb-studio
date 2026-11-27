# WORKSPACE_TEARDOWN.md
**Proyek:** PXLB Studio Next · **Fase:** 1 — Workspace & UI/UX Teardown · **Subjek:** Pixquare
**Tanggal riset:** 27 November 2026 · **Dokumen pendamping:** UI_COMPONENT_INVENTORY.md, INTERACTION_MAP.md
**Bukti visual lokal:** `expectation-interface.webp`, `expextation-interface.md`, `symetrytool.webp`, `Reference-images.webp`
**Status:** Selesai. Anatomi workspace iPad tertutup bukti gambar lokal; Gallery, video, dan ukuran kontrol tetap terbuka (lihat bagian 1)

Kode status: `VERIFIED` · `OBSERVED` · `INFERRED` · `UNKNOWN` · `PXLB PROPOSAL`. Kode sumber `D16`–`D37` adalah halaman dokumentasi baru yang dibaca di fase ini (daftar di SOURCE_REGISTER.md bagian 2b). `D01`–`D15` dan `S01`–`S03` dari Fase 0. ID temuan: `P1-nn`.

---

## 1. Batas bukti Fase 1 (baca dulu)

1. Temuan teks berasal dari dokumentasi resmi (T1) dan changelog App Store (T2).
2. Gambar di URL dokumentasi dan video YouTube yang disematkan tetap belum dibuka.
3. Tiga still lokal sekarang menjadi bukti `OBSERVED` untuk anatomi workspace saja: `docs/expectation-interface.webp` plus catatan `docs/expextation-interface.md`, `docs/symetrytool.webp`, dan `docs/Reference-images.webp`. Kode sumber lokal: `L1`, `L2`, `L3`.
4. Yang still itu kunci: kelas warna permanen / ciut / sembunyi, posisi modul pada layout tangan kanan, bentuk menu kontekstual sebagai kolom tepi, serta isi panel symmetry dan reference yang terbuka. Ukuran sentuh, jarak, bobot warna tema, animasi, dan orientasi tetap `UNKNOWN`.
5. Halaman Tools (per tool) dan sebagian Palette belum dibaca; itu bagian Fase 2 dan 5.

## 2. Peta layar dan alur utama

```
Gallery ──(+)──> Dialog "New artwork" ─────────────┐
   │   └─(+)──> Import (file / sheet / clipboard)  ├──> Workspace (kanvas)
   │   └─(buka file)───────────────────────────────┘        │
   ├─ gear → Theme customization                            ├─ Settings (tab)
   ├─ Recently Deleted / Folder / Backup / Info               │     └─ Theme settings
   └─ file menu (9 aksi) → Export / Share                     ├─ Tileset window (hanya bila layer tilemap dipilih)
                                                              ├─ Color picker (penuh / kompak-melayang)
                                                              └─ Export (via Settings atau tombol di kanvas)
```
`INFERRED` sebagai diagram, disusun dari D14, D24–D29, D17, D19, D10. Elemen "Settings (tab)" lihat bagian 9 untuk ketidakkonsistenan.

## 3. Home screen = Gallery

**Purpose.** Layar pertama saat aplikasi dibuka; berisi file milik pengguna `VERIFIED [D14]`.

**User workflow.** Pengguna melihat file → membuka atau membuat baru lewat tombol **+** → bekerja. File dikelola seperti sistem file biasa.

**UI structure & controls `VERIFIED [D24, D25, D26, D14]`:**
- Struktur folder (buat folder), tata letak 3 jenis: Icon, Large icon, List.
- Pengurutan: nama, tanggal modifikasi, ukuran; naik/turun.
- Menu file dibuka dengan **long-press atau swipe kanan** pada file; gestur yang sama dipakai untuk memilih banyak file.
- 9 aksi: Rename, Copy, Duplicate, Cut, Delete, Export, Share (.px, mis. AirDrop/email), Buka lokasi di aplikasi Files, Info.
- Copy/Cut memunculkan tombol **Paste** di pojok kanan bawah; pengguna menavigasi ke folder tujuan lalu paste.
- Long-press + drag memindahkan file ke folder.
- Drag-and-drop gambar dari aplikasi lain ke Gallery mengimpor gambar sebagai karya baru `[D05]`.
- Lokasi penyimpanan dapat di iCloud agar sinkron antarperangkat `[D14]`; pengelolaan massal diarahkan ke aplikasi Files iOS ("jangan menciptakan ulang roda").
- **Auto back-up:** interval waktu, jumlah versi yang disimpan, lokasi (perangkat atau iCloud). Restore lewat menu file → tombol "i" → Restore `[D25]`.
- **Recently Deleted:** file terhapus disimpan **3 hari** sebelum dihapus permanen `[D25]`.
- **Clear timelapse recording:** menghapus data timelapse (hilang progres rekaman) untuk menghemat ruang `[D25]`.
- Ikon gear di Gallery membuka **Theme customization** `[D29]`.
- Bagian "Showcase artworks" dan "Dailies" muncul di changelog (2.73.1, 2.68.1) tanpa dokumentasi tata letak → keberadaan `VERIFIED`, posisi di layar `UNKNOWN`.

**State changes.** Menu kontekstual file bergantung pada pilihan; tombol Paste muncul hanya setelah Copy/Cut `[D24]`. Mode pilih-banyak: `INFERRED` dari kalimat "gestur yang sama".

**Edge cases.** Berkas yang diimpor sebagai format asli (.aseprite/.psd) **menonaktifkan auto-save, timelapse, dan auto-backup** `[D27]` (lihat bagian 4).

**Open questions.** Tata letak Gallery (header, posisi +, gear), empty state saat belum ada file, tampilan loading thumbnail, perilaku saat iCloud bermasalah: `UNKNOWN`.

**PXLB PROPOSAL.** Untuk platform komunitas, Gallery lokal Pixquare tidak punya padanan sosial; PXLB perlu memutuskan relasi "proyek milik pribadi" vs "karya terpublikasi". Auto-backup dengan jumlah versi yang dapat diatur dan folder "Recently Deleted" dengan masa tunggu singkat adalah pola yang layak dipertimbangkan, bukan disalin mentah.

## 4. Pembuatan proyek

**Alur `VERIFIED [D27]`:** tombol **+** → **Artwork**. Dialog baru memuat lima elemen: nama file, dimensi kanvas, preset (terakhir dipakai dan tersimpan), color mode (RGBA/Indexed `[D09]`), dan palet awal.

**Impor `VERIFIED [D27]`:** .px, .aseprite/.ase, .psd, gambar (png, jpg, dst.), GIF; opsi "Clipboard". Untuk .aseprite dan .psd pengguna memilih **mengonversi ke .px atau menyimpan format asli**. Format asli → tanpa auto-save/timelapse/auto-backup.

**Import sheet `VERIFIED [D27]`:** sprite sheet diimpor menjadi animasi .px; parameter pembagi grid diatur di layar khusus; tiap sel menjadi frame dengan durasi bawaan 100 ms. Layar pengaturan (isi parameter) ada tetapi detail field: `UNKNOWN`.

**Lainnya:** "New artwork from clipboard" (changelog 2.70.0), deep link untuk template file baru `[D02]` → keberadaan `VERIFIED`, mekanisme `UNKNOWN`.

**Konsekuensi struktural `INFERRED`:** keputusan color mode dan palet dibuat **di awal**, sebelum menggambar, meski di Settings → General color mode dapat dikonversi `[D17]`. Ini kemungkinan karena Indexed mengubah model data kanvas (`[D09]`).

**PXLB PROPOSAL.** Pertimbangkan apakah keputusan color mode harus diminta di awal (seperti Pixquare) atau ditunda; keputusan ini terkait arsitektur data di Fase 5 dan tidak boleh diputuskan di sini.

## 5. Anatomi workspace

### 5.1 Sepuluh area utama `VERIFIED [D04]` · posisi `OBSERVED [L1]`
Toolbox · Settings · slider ukuran/opasitas (+undo/redo, +quick eyedropper) · Symmetry · Reference images · Gesture pad · Color palette · Timeline/layer panel · Preview · Contextual menu. Rincian per komponen ada di UI_COMPONENT_INVENTORY.md.

Pada still tangan kanan `L1`, kanvas tetap di tengah. Modul permanen menempel tepi: toolbox strip horizontal di kanan atas (diakhiri kotak warna), cluster Settings di kiri atas, slider ukuran/opasitas sebagai rel vertikal di kiri dengan eyedropper di antara dua slider dan undo/redo di bawahnya. Dock bawah, kiri ke kanan: gesture pad, palet, timeline/layer. Symmetry dan reference saat tertutup hanya tombol kecil di sudut bawah; saat terbuka menjadi jendela melayang (`L2`, `L3`). Menu kontekstual adalah kolom ikon di tepi kanan.

### 5.2 Elemen tambahan yang ditemukan di halaman lain
| Elemen | Bukti |
|---|---|
| Kotak warna di pojok kanan atas (dapat diseret ke kanvas = bucket fill; dapat berubah menjadi color picker kompak melayang) | `VERIFIED [D05, D37]` |
| Bar info bawah; menampilkan skala zoom, dapat diketuk untuk opsi zoom cepat; susunannya terbalik saat left-hand mode | `VERIFIED [D05]`, changelog 2.67.1 `[S03]` |
| Toast notification di atas layar | `VERIFIED [D17]` |
| Label tombol menu kontekstual dengan durasi tampil yang dapat diatur | `VERIFIED [D17]` |
| Tombol preview: tap = membuka preview; **tahan** = zoom 100% sementara | `VERIFIED [D05]` |
| Tombol export opsional di kanvas | `VERIFIED [D17]` |
| Panel layer-only (ala Procreate) di sisi layar | `VERIFIED [D17]` |
| Panel properti layer yang dapat disematkan (pin) | changelog 2.70.0 `[S03]` |
| Panel "Learn" | changelog 2.67.1 `[S03]` → keberadaan `VERIFIED`, isi `UNKNOWN` |
| Tombol mode berjendela di kiri atas (Mac) | disebut di changelog 2.66.1 `[S03]`; detail `UNKNOWN` |
| Mode split-screen dengan dua kanvas | tersirat dari perbaikan bug di changelog 2.73.1 `[S03]` → `INFERRED`, perlu dikonfirmasi |
| Mode "Dino companion" | changelog 2.66.1, 2.70.0 → `VERIFIED`, fungsi `UNKNOWN` |

### 5.3 Hierarki visibilitas `VERIFIED [D04]` · anggota tiap kelas `OBSERVED [L1]`
Catatan pada `L1` menetapkan tiga kelas, dan warna anotasi pada still yang sama menempatkan anggotanya:

| Kelas | Warna anotasi | Area |
|---|---|---|
| Permanen | biru | 1 Toolbox, 2 Settings, 3 slider ukuran dan opasitas |
| Dapat diciutkan | putih | 6 Gesture pad, 7 palet, 8 timeline/layer, 9 preview |
| Dapat disembunyikan bila tidak dipakai | hijau | 4 Symmetry, 5 reference images, 10 menu kontekstual |

Teks pengaturan tetap mengizinkan menyembunyikan sebagian kontrol di dalam modul permanen: slider opasitas dan tombol undo/redo (`[D17, D19]`). Preview juga dapat dimatikan sepenuhnya (changelog 2.68.0). Itu pengaturan tambahan, bukan kelas warna pada still ini.

Prinsip ini konsisten dengan pernyataan desain `[D03]`. Layout yang teramati adalah satu tangkapan iPad tangan kanan; dock kiri/kanan dan left-hand mode tetap berasal dari teks `[D17, D21]`.

## 6. Perilaku panel: ukuran, posisi, visibilitas

| Perilaku | Evidensi | Status |
|---|---|---|
| Banyak elemen dapat dipindah dan diubah ukuran; ikon drag dan ikon resize menandainya | D04 | VERIFIED |
| Resize lewat segitiga di sudut panel (timeline, palet, gesture pad, dll.) | D05 | VERIFIED |
| Panel layer/timeline dapat di-dock di **bawah, kiri, atau kanan** | D17 | VERIFIED |
| Opsi lebar penuh timeline: hanya saat dock di bawah | D17 | VERIFIED |
| Panel bawah (timeline, palet) dapat mengingat posisi scroll setelah diciutkan, dengan biaya performa; disarankan dibiarkan sistem yang memutuskan | D17 | VERIFIED |
| Preview: dapat di-zoom/pan, diubah ukuran, dipindah; tap menavigasi kanvas; opsi sinkron pusat; dapat memutar animasi independen | D04 | VERIFIED |
| Panel reference images: jendela melayang, aktif/impor, tombol minimize, drag untuk memindah | D23 | VERIFIED |
| Joystick: sampai 6 aksi, long-press lalu drag untuk memindah, opsi "Reset after" | D22 | VERIFIED |
| Gesture pad: aksi tiap gesture dapat dikustomisasi; dapat disembunyikan. Pada still tangan kanan ia duduk di dock bawah, kiri palet | D04, L1 | VERIFIED + OBSERVED |
| Slider ukuran/opasitas pada still tangan kanan adalah rel vertikal di tepi kiri, bukan modul di bawah kanvas. Frasa "bottom slider" di teks tetap dicatat sebagai sebutan sumber | D05, L1 | OBSERVED |
| Menu kontekstual pada still adalah kolom ikon di tepi kanan, kelas hijau (sembunyi bila tidak dipakai) | L1, D04 | OBSERVED |
| Left-hand mode membalik layout; menu kontekstual pindah ke tepi lain; bar info ikut terbalik | D04, D21, S03 | VERIFIED |
| No-UI mode: tap empat jari | D05 | VERIFIED |
| Reset layout: satu tombol mengembalikan semua posisi dan ukuran | D18 | VERIFIED |
| Ukuran panel dapat diubah lewat bar kecil di sudut kanan atas panel timeline | D07 | VERIFIED |
| Aturan tumpang tindih/prioritas saat banyak panel dibuka bersamaan, batas minimum ukuran panel, snapping panel | tidak ditemukan | UNKNOWN |

## 7. Menu kontekstual (pola desain inti)

**Purpose.** Menampilkan hanya aksi yang relevan dengan keadaan kanvas saat itu, lalu hilang `VERIFIED [D04]`.

**Pemicu yang terdokumentasi `VERIFIED`:**
- Layer: ketuk layer terpilih sekali lagi, atau otomatis saat lebih dari satu layer dipilih `[D32]`.
- Frame: ketuk nomor frame terpilih sekali lagi, atau otomatis saat dua frame atau lebih dipilih `[D33]`.
- Merge muncul otomatis bila ≥2 layer dipilih; muncul bahkan untuk satu layer bila layer itu punya mask `[D31]`.
- Menu kontekstual clipboard (Copy/Cut) muncul di bawah bersama menu layer `[D31]`.
- Tag frame muncul di menu setelah rentang frame dipilih `[D33]`.
- Tilemap baru: "New tilemap layer" di menu kontekstual `[D10]`.

**Isi menu layer `VERIFIED [D32, D31]`:** Properties (rename, opacity, warna label, blend mode), Alpha lock, Blend mode, Masking, Layer fx, Merge.
**Isi menu frame `VERIFIED [D33]`:** Duration (dan FPS), Tag.

**Lokasi:** tepi kiri atau kanan layar sesuai left-hand mode `[D04]`. Pada still tangan kanan `L1` wujudnya adalah **kolom ikon vertikal di tepi kanan**, kelas hijau. Label tombol tampil sementara sesuai durasi yang diatur `[D17]`.

**Open questions.** Aturan prioritas bila konteks ganda (mis. seleksi aktif + layer terpilih), label tiap ikon pada kolom itu, dan animasi muncul/hilang: `UNKNOWN`.

**PXLB PROPOSAL.** Pola "kontekstual yang muncul berdasar state" layak jadi prinsip, tetapi pemicu "ketuk lagi pada item terpilih" bergantung pada sentuh. Untuk desktop perlu padanan (klik kanan, bar properti kontekstual) yang diputuskan di Fase 9.

## 8. Panel timeline/layer (struktur UI)

Rincian perilaku layer/frame/cel masuk Fase 4. Di Fase 1 hanya struktur UI.

**Baris header `VERIFIED [D32, D33]`:** tombol Select (multi-seleksi, berdampingan dengan tombol lock), kotak centang pilih-semua, ikon mata (visibilitas semua), ikon kunci (lock semua), tombol navigasi frame (ke awal, sebelumnya, play, tombol seret untuk scrub, berikutnya, ke akhir), tombol tambah/duplikat/hapus frame, tombol onion skin, tombol layer baru/duplikat/hapus.

**Baris layer `VERIFIED`:** ikon mata dan kunci per layer, ikon kunci alpha di sebelah nama, warna label layer (hanya memengaruhi baris di panel), preview layer pada panel layer-only.

**Interaksi pada panel `VERIFIED`:**
- Pilih tunggal (default) atau multi-seleksi via tombol Select; keluar via Done.
- Susun ulang: pilih lalu **long-press dan seret**; indikator posisi tujuan tampil. Layer non-berurutan yang dipilih akan ditumpuk berdekatan dengan urutan relatif terjaga `[D32]`.
- Copy/Cut: **long-press dan seret** nama layer/nomor frame; dua kotak muncul (copy, cut); jatuhkan ke salah satu `[D32, D33]`.
- Rentang frame: pada mode multi-seleksi, drag-and-drop memilih rentang (changelog 2.65–2.72 `[S03]`).
- Auto-scroll ke layer terpilih (changelog 2.58.1).
- Quick layer selection: ketuk konten di kanvas untuk memilih layernya (opsi, `[D19]`).

**Open questions.** Tinggi baris, ikon, scrolling horizontal timeline panjang, perilaku pada layar kecil: `UNKNOWN`.

## 9. Settings

**Struktur menurut halaman overview `[D16]`:** General · Canvas · Drawing · Animation.
**Ketidakkonsistenan `VERIFIED` ada, penyebab UNKNOWN:** halaman Left-hand mode, Joystick, Reference images, dan Symmetry merujuk ke **Settings > Features** `[D21, D22, D23, D35]`, dan halaman Keyboard shortcuts merujuk ke **Settings/Keyboard** `[D34]`. Kedua tab ini tidak ada di overview. Kemungkinan dokumentasi tertinggal dari UI (`INFERRED`); jumlah dan nama tab sebenarnya: `UNKNOWN` tanpa bukti visual. Satu entri dokumentasi (General) juga menyebut tombol Export ada di tab itu `[D17]`.

**Isi per tab (ringkas, detail di UI_COMPONENT_INVENTORY.md):**
- **General (15 item) `[D17]`:** auto-save, konversi color mode, toast, durasi label menu, posisi panel layer (bottom/left/right), panel layer-only, lebar penuh, tombol undo/redo, gestur undo/redo, slider opasitas, indeks mulai 0, tombol export di kanvas, bahasa, statistik, tautan panduan, export, panel bawah berstatus.
- **Canvas `[D18]`:** pixel grid + ambang, canvas grid (disimpan per file), border, tiled mode, clip reference layers, guide line (disimpan per file) + tampil di preview, rotasi kanvas (+ snap 90°), snap zoom ke kelipatan 100%, layer flash, quick pinch, ambang preview gambar, kursor, resize kanvas, flip kanvas, ukuran piksel/rasio, reset layout.
- **Drawing `[D19]`:** hanya gambar dengan pencil (+ quick layer selection, swipe navigation, pan satu jari, quick shape via tap), mode kursor + mouse pad, quick color picker (jari/pencil/waktu aktivasi/jarak toleransi), quick shape via tahan, slider opasitas, kembali ke tool sebelumnya setelah eyedropper, paste di koordinat asli, slider quick tool, snap ke guide/grid, geser tiga jari, History (tombol/gestur undo-redo, laju rapid, item opsional, clear).
- **Animation `[D20]`:** looping navigasi frame, navigasi manual mengabaikan tag, 8 parameter onion skin.

**Catatan perancangan `INFERRED`:** Settings Pixquare adalah tempat **perilaku input** dikustomisasi sangat dalam (ambang waktu, jarak, tindakan per gestur). Ini sejalan dengan tujuan "UI melayani seniman", tetapi membuat jumlah opsi besar. Apakah pengguna baru terbantu: `UNKNOWN`. Panel "Learn" (changelog 2.67.1) dan petunjuk untuk pengguna baru (changelog 2.59.2) menunjukkan developer menganggap kurva belajar perlu dibantu → `INFERRED`.

**PXLB PROPOSAL.** Pisahkan "pengaturan yang mengubah perilaku input" dari "pengaturan tampilan/proyek" sejak awal, dan beri nilai bawaan yang aman per perangkat. Pixquare menyimpan sebagian opsi **per file** (canvas grid, guide line) dan sebagian **global**; PXLB perlu memutuskan cakupan setiap opsi secara eksplisit karena ini memengaruhi format proyek (Fase 8).

## 10. Kustomisasi workspace dan tema

- Tema bawaan bergaya **retro-piksel**; UI sepenuhnya dapat dikustomisasi `VERIFIED [D28]`.
- Enam tema pra-bangun disebut: Default, Dark, Dark Citrus, Elegance, Lavender Blossom, Minimal Modern (pada saat penulisan dokumen) `[D28]`.
- Tiga lapisan tema `[D29]`: **Colors** (preset atau kustom, diedit lewat panel), **Images** (set ikon; yang tidak disediakan tema memakai milik Default), **Font** (.ttf).
- Tema kustom ditaruh di folder lewat aplikasi Files; spesifikasi struktur tema berada di repositori publik `github.com/pixquare/themes` `[D29]`; kontribusi tema dibuka `[D28]`.
- Tema dapat diunduh dari dalam aplikasi, dari dua pintu masuk: Gallery → gear → Theme customization, dan kanvas → gear → Theme `[D29]`.
- Teks pemasaran menyebut tema "dapat dibagikan" dan jumlahnya "tak terbatas" `[S01]` → klaim.

**PXLB PROPOSAL.** Pemisahan warna/ikon/font sebagai tiga lapisan tema independen, dengan fallback ke tema bawaan, adalah pola kuat untuk identitas PXLB sekaligus kemungkinan kontribusi komunitas. Perlu diuji apakah fleksibilitas setinggi itu relevan di web.

## 11. Preview, Reference, Color panel (ringkas)

- **Preview `[D04, D05, S03 changelog]`:** lihat bagian 6. Kelas putih pada `L1` (dapat diciutkan) dan dapat dimatikan sepenuhnya (changelog 2.68.0). Pratinjau piksel yang belum diterapkan saat hover pencil mengikuti ambang ukuran di Settings → Canvas `[D18]`.
- **Reference:** dua mekanisme berbeda yang jangan dicampur `[D23, D08]`: *reference layer* (di dalam tumpukan layer, dapat di-clip ke kanvas, bisa di-rasterize) dan *reference images* (jendela melayang, tidak terkait kanvas, color pick dengan long-press+drag). `L3` menunjukkan beberapa jendela foto sekaligus, strip gambar impor, serta tombol Edit dan Add. `L1` menandai modul ini hijau: sembunyi bila tidak dipakai, dengan tombol kecil di sudut bawah saat tertutup.
- **Symmetry `OBSERVED [L2]`:** panel terbuka di kiri bawah berisi beberapa grup. Tiap grup punya saklar, koordinat dan sudut, kotak warna, jumlah garis, dan mode Mirror atau Rotate. Kenop geser ada di kanvas. Bawah panel: Reset, Remove, Add. Satu grup Rotate pada still memakai 12 garis. Kelas hijau pada `L1`. Halaman Interface yang hanya menyebut sumbu vertikal/horizontal tetap kalah oleh halaman Symmetry dan still ini (lihat P1-09).
- **Palet `[D36]`:** muat palet bawaan/tersimpan, simpan, tombol More, edit (ketuk warna terpilih sekali lagi), tambah warna aktif. Urut ulang dengan long-press+drag; di Indexed, urut ulang menawarkan **remap indeks kanvas** agar warna tetap sama.
- **Color picker `[D37]`:** 4 tipe (HSV, HSL, Wheel, RGB), 2 keadaan (penuh, kompak). Kompak bersifat *sticky* (tidak menutup sendiri) dan dapat digeser di atas kanvas. Opsi: Bigger, Palette match, panel atau slider, slider alpha. Riwayat warna tampil di picker utama.
- **Konflik angka `VERIFIED` (kedua sisi):** batas palet Indexed disebut **254** di `[D09]` dan **255** di `[D36]`. Penyebab tidak diketahui (kemungkinan satu indeks dicadangkan untuk transparan). `UNKNOWN`.

## 12. Empty, loading, dan error state

Dokumentasi hampir tidak membahas ini. Yang terkumpul:

| State | Bukti | Status |
|---|---|---|
| Toast notification sebagai kanal pesan utama, dapat dimatikan | D17 | VERIFIED |
| Dialog konfirmasi saat menghapus layer | D32 | VERIFIED |
| Tombol tambah frame/layer menjadi abu-abu saat batas memori tercapai | D12 | VERIFIED |
| Operasi tileset hanya aktif saat layer tilemap dipilih | D10 | VERIFIED |
| Tombol Paste hanya muncul setelah Copy/Cut di Gallery | D24 | VERIFIED |
| Tombol multi-seleksi frame disembunyikan bila hanya ada 1 frame | D33 | VERIFIED |
| Kegagalan ekspor, kegagalan impor (ada "Cancel option for palette import" di changelog 2.67.3), kegagalan simpan, file korup, iCloud offline, loading tileset besar | tidak ada deskripsi | UNKNOWN |
| Empty state Gallery, kanvas kosong, palet kosong, riwayat warna kosong | tidak ada | UNKNOWN |

**Catatan `INFERRED`:** pola umum Pixquare untuk kondisi tidak valid adalah **menonaktifkan atau menyembunyikan kontrol** (greyed out/disembunyikan) alih-alih menampilkan pesan galat. Dasar: tiga bukti di atas; belum cukup untuk digeneralisasi.

## 13. Perbedaan perangkat (bahan awal untuk Fase 9)

| Hal | Bukti | Status |
|---|---|---|
| Opsi menyesuaikan ukuran tool lewat slider diaktifkan juga di iPhone | changelog 2.70.1 | VERIFIED |
| Lisensi terpisah iPhone-only ($7,99) vs semua perangkat | S02 | VERIFIED |
| Mac: mode berjendela; beberapa fitur kurang dioptimalkan | D01, S03 | VERIFIED |
| Keyboard shortcut tersedia dan dapat dikustomisasi penuh (Settings/Keyboard) | D34 | VERIFIED |
| Daftar gestur layout iPhone vs iPad (posisi panel, jumlah panel sekaligus) | tidak ada | UNKNOWN |
| Ukuran target sentuh, safe area, perilaku keyboard layar | tidak ada | UNKNOWN |

## 14. Temuan utama Fase 1 (ringkas ber-ID)

| ID | Temuan | Status |
|---|---|---|
| P1-01 | Pixquare mengorganisasi workspace dengan tiga tingkat visibilitas (permanen, dapat diciutkan, dapat disembunyikan) dan menu kontekstual berbasis state. Anggota tiap tingkat pada layout iPad tangan kanan teramati di `L1` | VERIFIED + OBSERVED |
| P1-02 | Hampir semua panel dapat dipindah/diubah ukuran; ada tombol reset layout | VERIFIED |
| P1-03 | Layer/timeline dapat di-dock di 3 sisi, dengan varian layer-only ala Procreate | VERIFIED |
| P1-04 | Menu kontekstual dipicu oleh "ketuk item terpilih lagi" atau multi-seleksi, dan merupakan pintu masuk ke properti layer/frame | VERIFIED |
| P1-05 | Perilaku input (gestur, ambang waktu/jarak) dikustomisasi mendalam di Settings → Drawing | VERIFIED |
| P1-06 | Sistem tema tiga lapis (warna, gambar, font) dengan fallback ke Default | VERIFIED |
| P1-07 | Pembuatan proyek meminta dimensi, color mode, dan palet di awal; format asing (.aseprite/.psd) dapat dibuka tanpa dikonversi, dengan hilangnya auto-save/timelapse/backup | VERIFIED |
| P1-08 | Gallery menyediakan backup otomatis berversi dan folder "Recently Deleted" 3 hari | VERIFIED |
| P1-09 | Dokumentasi tidak sinkron dengan UI di beberapa tempat (tab Settings, batas palet 254/255, sumbu symmetry) | VERIFIED (ketidakkonsistenan) |
| P1-10 | Empty/error/loading state dan perilaku antarperangkat tetap terbuka. Kelas visibilitas workspace dan posisi modul pada satu still iPad sudah `OBSERVED` (bagian 5.1 dan 5.3) | UNKNOWN (sisa) |
| P1-11 | Pola default untuk kondisi tidak valid: menonaktifkan/menyembunyikan kontrol, bukan menampilkan pesan | INFERRED (bukti tipis) |

**Ketidakkonsistenan dokumentasi (bukti untuk P1-09):**
- Halaman Interface menyebut Symmetry hanya pada sumbu vertikal/horizontal `[D04]`, sedangkan halaman Symmetry menjelaskan sumbu dengan rotasi, mode mirror atau rotate, dan jumlah garis/fragmen `[D35]`. Halaman Symmetry kemungkinan lebih baru (`INFERRED`).
- Panduan Settings menyebut tombol export dan tab yang tidak muncul di overview.

## 15. Koreksi terhadap PRODUCT_OVERVIEW.md (Fase 0)

Fase 1 menutup sebagian `UNKNOWN` di Fase 0. Perubahan tercatat di PRODUCT_OVERVIEW.md bagian 11:
- **Layer mask: sekarang VERIFIED.** Ada dua jenis: *cropping mask* (hanya kanal alpha yang dipakai) dan *clipping mask* `[D30]`.
- **Layer effects: sekarang VERIFIED.** "Layer fx" mendukung 4 efek: Color Overlay, Outline, Anti-aliasing, Pattern overlay; dapat di-rasterize `[D31]`.
- **Blend mode: 16 mode terdaftar** `[D30]`.
- **Recently Deleted: masa tunggu 3 hari** `[D25]`; auto-backup berversi `[D25]`: ini sebagian menutup UNKNOWN #6 (recovery) di Fase 0.
- Symmetry: lebih kaya daripada yang dinyatakan halaman Interface `[D35]`.

## 16. Pertanyaan terbuka Fase 1

1. Tata letak Gallery (butuh gambar/rekaman). Anatomi workspace iPad tangan kanan sudah `OBSERVED` di bagian 5.
2. Tab Settings yang sebenarnya (apakah ada Features dan Keyboard).
3. Anggota kelas permanen, ciut, dan sembunyi pada layout iPad tangan kanan: tertutup `L1`, bagian 5.3. Variasi dock kiri/kanan dan left-hand mode tetap dari teks.
4. Perilaku panel saat layar kecil (iPhone) dan saat banyak panel terbuka.
5. Empty/error/loading state.
6. Isi panel Learn, perilaku split-screen, dan mode berjendela di Mac.
7. Mengapa batas palet 254 vs 255.
8. Isi video yang disematkan di dokumentasi (selection, contextual menu, rearrangement, visibility, symmetry, color drop).

Jalur penutupan: rekaman layar dari Anda, atau akses saya ke gambar/video resmi bila Anda dapat menyediakannya (tangkapan layar atau unggah). Lihat RESEARCH_METHOD.md bagian 7.
