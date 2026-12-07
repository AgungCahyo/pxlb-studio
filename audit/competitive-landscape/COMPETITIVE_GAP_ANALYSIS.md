# Analisis Kesenjangan Kompetitif (Competitive Gap Analysis)

**Tanggal audit:** 7 Desember 2026  
**Status pemilik:** DISETUJUI, 7 Desember 2026. Urutan kesenjangan dan daftar yang tidak dibangun menjadi keputusan kerja. Persetujuan ini tidak mengizinkan implementasi.  
**Pertanyaan yang dijawab dokumen ini:** Kesenjangan mana yang layak ditutup, dalam urutan apa, dan fitur apa yang sebaiknya tetap tidak dibangun.

Klasifikasi untuk PXLB bersumber dari `PXLB_CAPABILITY_AUDIT.md`. Fakta mengenai kompetitor bersumber dari `MARKET_LANDSCAPE.md`. Fitur yang tidak dimiliki kompetitor bukan berarti otomatis menjadi kebutuhan PXLB.

## Temuan Utama

PXLB dapat menjadi lingkungan produksi pixel art terpadu hanya jika istilah "terpadu" benar-benar berarti satu proyek yang menghubungkan sprite, tile, map, dan volume 3D opsional agar tetap sinkron serta dapat diekspor dengan benar.

Repositori PXLB sebenarnya sudah memiliki sebagian besar komponen utamanya: editor klasik, dua implementasi Tileset, sistem efek, rekonstruksi enam sisi, klien Google Drive, dan klien publikasi komunitas.

Namun, nilai produksinya masih terpecah di dalam `ProjectDocument`.

Pasar bukanlah tempat kosong yang belum memiliki pemain. Aseprite unggul dalam interoperabilitas file. Pyxel Edit unggul dalam tile yang saling terhubung secara langsung. Resprite dan Pixelorama unggul dalam aturan terrain. PixelOver unggul dalam rig dan turnaround karakter. Pixel Composer unggul dalam node graph. Manabit unggul dalam vektor yang dapat diedit serta proyek berbasis cloud. Bitstitch unggul dalam pengeditan berbantuan AI yang dapat ditinjau.

Celah pasar yang masih terbuka bagi PXLB adalah menjadi editor berbasis browser yang menghubungkan berbagai pekerjaan yang selama ini dilakukan secara terpisah oleh aplikasi-aplikasi tersebut, dimulai dari sprite, Tileset, dan Map, kemudian baru berlanjut ke volume 3D.

Namun, PXLB belum cukup meyakinkan untuk mengisi posisi tersebut saat ini.

Janji produk yang lebih realistis adalah sesuatu yang lebih sederhana:

- Editor klasik yang dapat diandalkan.
- Hanya ada satu model Tile.
- Format ekspor yang secara jujur menjelaskan game engine mana yang benar-benar dapat membukanya.
- Fitur 3D yang benar-benar aktif dan dijelaskan dengan baik, atau dinonaktifkan dan tidak dipromosikan.

---

# Daftar Kesenjangan Berdasarkan Prioritas

Peringkat ditentukan berdasarkan nilai bagi pengguna indie yang saat ini harus berpindah-pindah antara aplikasi editor sprite dan aplikasi pembuat map, kemudian berdasarkan kemungkinan PXLB mengatasi masalah tersebut tanpa merusak editor klasik.

Penilaian kelayakan dan biaya merupakan pertimbangan analitis, bukan hasil pengukuran langsung.

## 1. Satu Pipeline Tile

### Kondisi PXLB Saat Ini

**PARTIAL — Sebagian Terimplementasi.**

Layer Tilemap klasik dan workspace Tilemap belum menggunakan sistem penempatan tile yang sama.

### Kompetitor

Aseprite, Pyxel Edit, Pixelorama, Resprite, dan Pro Motion masing-masing memiliki satu model tile.

### Nilai bagi Pengguna

**Tinggi.**

Dua tombol Tileset yang menghasilkan perilaku berbeda akan menghilangkan kepercayaan pengguna lebih cepat daripada tidak adanya sebuah brush.

### Potensi Diferensiasi

Sedang selama sistemnya masih terpisah.

Tinggi setelah keduanya disatukan, karena dokumen proyek yang sama sudah menyimpan data sprite.

### Kelayakan Implementasi

**Sedang.**

Kedua model sudah tersedia di `ProjectDocument`. Pekerjaan utamanya adalah migrasi dan keputusan UI, bukan membuat engine baru.

### Biaya

**Tinggi.**

Stroke engine, `.pxts`, workspace chunks, dan `.px` chunks semuanya berkaitan dengan sistem Tile.

### Risiko Regresi

**Tinggi**, terutama pada Tilemap layer klasik dan `useStrokeEngine.ts`.

### Ketergantungan

Tidak ada ketergantungan eksternal di luar repositori.

Namun, masalah ini menghambat implementasi autotile yang benar dan ekspor map ke game engine secara jujur.

### Dampak terhadap Editor 2D Klasik

Fitur baru harus tetap opsional.

Raster layer dan Tilemap layer yang sudah ada harus tetap dapat dibuka.

### Rekomendasi

Pilih model workspace (`TilemapProjectData` ditambah definisi tile yang merujuk pada sumber gambar) sebagai satu-satunya model aset Tile dalam proyek.

Jadikan Tilemap layer klasik sebagai tampilan dari model tersebut atau lakukan migrasi ke model baru.

Jangan mempertahankan kedua sistem sebagai fitur yang berdiri sendiri dan setara.

---

## 2. Ekspor yang Dapat Dibuka Game Engine dan Dijelaskan Secara Akurat

### Kondisi PXLB Saat Ini

**PARTIAL — Sebagian Terimplementasi.**

Sudah tersedia:

- PNG.
- GIF.
- APNG.
- Beberapa dialek JSON spritesheet.
- Custom Tile JSON.
- GLB.

Namun, label Godot dan Unity saat ini hanya menghasilkan JSON khusus, bukan resource native dari kedua engine tersebut.

Plugin `FIO-ECO-002` masih tertunda.

### Kompetitor

- Aseprite JSON menjadi standar de facto.
- Pixelorama dapat menghasilkan Godot `TileSet`.
- Resprite melaporkan dukungan format Tiled.

### Nilai bagi Pengguna

**Tinggi.**

Istilah "game-ready" merupakan salah satu hal yang membedakan studio produksi dengan sekadar aplikasi menggambar.

### Potensi Diferensiasi

Tinggi jika satu paket ekspor berisi:

- Spritesheet.
- Map.
- Palette.
- Informasi durasi frame.

Rendah jika PXLB hanya menghasilkan dialek format lain yang tidak kompatibel.

### Kelayakan Implementasi

Sedang untuk Tiled JSON dan Aseprite-compatible sheet JSON yang sudah tersedia.

Tinggi untuk pembuat file Godot `.tres` yang benar-benar valid.

Plugin game engine merupakan pekerjaan tambahan yang membutuhkan repositori kedua.

### Biaya

Sedang untuk ekspor Tiled Map dan perubahan nama yang jujur pada Godot/Unity sprite JSON saat ini.

Tinggi untuk importer yang berjalan langsung di dalam game engine.

### Risiko Regresi

Rendah jika exporter baru dibuat sebagai fungsi murni di dekat `export.test.ts`.

Sedang jika modal ekspor mulai menyembunyikan jalur ekspor PNG yang sudah berfungsi.

### Ketergantungan

Kesenjangan nomor 1 jika ekspor map harus menyertakan identitas Tileset.

### Dampak terhadap Editor 2D Klasik

Tidak ada, selama ekspor tetap menjadi representasi baca-saja dari dokumen proyek.

### Rekomendasi

Rilis Tiled JSON dan spritesheet dengan format Aseprite-compatible dari satu model Tile yang sama.

Ubah nama atau label ekspor Godot dan Unity saat ini agar tidak disalahartikan sebagai resource native.

Tunda plugin game engine sampai file hasil ekspor benar-benar dibuka dan diuji di Godot serta Unity oleh manusia.

---

## 3. Dukungan File Aseprite yang Mempertahankan Chunk yang Digunakan Seniman

### Kondisi PXLB Saat Ini

**PARTIAL — Sebagian Terimplementasi.**

Sudah mendukung:

- Palette.
- Layers.
- Cels.

Namun:

- Group layer diratakan.
- Belum ada dukungan slice chunk `0x2022`.
- Belum ada dukungan tileset chunk `0x2023`.

### Kompetitor

LibreSprite juga tidak mempertahankan groups, slices, dan tilemaps, serta secara terbuka menjelaskan keterbatasannya.

Bitstitch mengklaim mendukung slices.

PixelOver mengimpor layers, frames, dan tags ke dalam scene miliknya sendiri.

### Nilai bagi Pengguna

**Tinggi.**

File `.aseprite` merupakan salah satu format yang digunakan pengguna untuk membawa proyek mereka ke aplikasi lain.

### Potensi Diferensiasi

Rendah sebagai sebuah fitur baru, tetapi tinggi sebagai persyaratan kredibilitas.

Kegagalan mempertahankan data file akan membuat klaim PXLB lainnya terlihat seperti sekadar meniru daftar fitur kompetitor.

### Kelayakan Implementasi

Sedang.

Formatnya sudah terdokumentasi.

Namun, chunk Tilemap merupakan bagian yang lebih sulit dan bergantung pada penyelesaian kesenjangan nomor 1.

### Biaya

Sedang untuk slices dan group hierarchy.

Tinggi untuk Tilemap chunks.

### Risiko Regresi

Sedang.

Decoder yang menerima lebih banyak jenis chunk tidak boleh merusak file yang sebelumnya sudah dapat dibuka.

### Ketergantungan

Tilemap chunks bergantung pada kesenjangan nomor 1.

Slices dapat dikerjakan secara terpisah.

### Dampak terhadap Editor 2D Klasik

File yang diimpor akan menjadi dokumen biasa.

Perilaku menggambar tidak seharusnya berubah.

### Rekomendasi

Prioritaskan slices dan hierarki group terlebih dahulu.

Dukungan Tilemap chunks baru dikerjakan setelah tersedia satu model Tile internal.

Berikan peringatan jika ada chunk yang dilewati, jangan diam-diam menganggap proses impor berhasil sepenuhnya.

---

## 4. Sinkronisasi 2D dan Volume yang Eksplisit, Tanpa Mengubah Canvas Klasik

### Kondisi PXLB Saat Ini

**PARTIAL — Sebagian Terimplementasi.**

Ketika mode volumetrik diaktifkan:

- Frame saat ini disalin ke sisi depan.
- Ukuran dibatasi hingga 256.
- Sistem melakukan rekonstruksi.

`autoReconstructOn2DEdit` memiliki nilai default `false`.

Kontrol extrusion dan character-part masih berada di dalam panel 3D.

### Kompetitor

Tidak ada kompetitor lain yang merekonstruksi enam sisi ortografis menjadi voxel seperti pendekatan PXLB.

PixelOver, Pixel Composer, dan Pixelorama menyelesaikan masalah 3D yang berbeda.

### Nilai bagi Pengguna

Sedang sampai fitur ini benar-benar aktif bagi pengguna umum.

Tinggi bagi pengguna yang datang ke PXLB karena fitur tersebut.

### Potensi Diferensiasi

**Tinggi.**

Namun, keunggulan ini mudah rusak jika perubahan 2D secara diam-diam membangun ulang volume 3D.

### Kelayakan Implementasi

Sedang.

Status sinkronisasi sudah tersedia pada blok volumetrik:

- `2d-ahead`
- `3d-ahead`
- `diverged`

### Biaya

Sedang untuk menyediakan perintah eksplisit seperti:

- Update Front from 2D.
- Rebuild Volume.

Sangat tinggi untuk sinkronisasi dua arah secara langsung.

### Risiko Regresi

Tinggi jika operasi stroke klasik mulai menulis ke face buffers.

Rendah jika sinkronisasi tetap dilakukan melalui perintah eksplisit.

### Ketergantungan

Diperlukan keputusan produk:

- Mengaktifkan production flag.
- Atau berhenti mempromosikan 3D dalam versi produksi.

### Dampak terhadap Editor 2D Klasik

Tampilan `2d` harus tetap menjadi cel timeline.

Penggambaran pada face harus tetap menggunakan synthetic surface document.

### Rekomendasi

Gunakan perintah sinkronisasi yang eksplisit dan tampilkan status sinkronisasi dengan jelas.

Jangan mengaktifkan `autoReconstructOn2DEdit` secara default.

Tentukan apakah extrusion/character mode dan six-face volume merupakan satu workflow atau dua workflow yang berbeda.

Memiliki dua model 3D tanpa penjelasan yang jelas merupakan kesalahan yang sama seperti mempertahankan dua model Tile.

---

## 5. Kredibilitas Editor Klasik: Publikasikan Pixel, Muat Ulang, dan Pastikan Pengujian Berjalan

### Kondisi PXLB Saat Ini

Editor sudah **IMPLEMENTED**, tetapi tingkat kepercayaannya masih **PARTIAL**.

Masalah yang ditemukan:

- Proses publikasi komunitas dari editor klasik masih menerima hasil komposit onion skin.
- Tidak ditemukan workflow di `.github`.
- Playwright berada di luar `npm test`.
- `README.md` masih menjelaskan milestone yang sudah tidak sesuai dengan kondisi aplikasi saat ini.

### Kompetitor

Aseprite dan Pyxel Edit dinilai berdasarkan apakah file yang dibuka kembali sama dengan file yang sebelumnya disimpan.

### Nilai bagi Pengguna

**Tinggi.**

Semua workspace tingkat lanjut bergantung pada kepercayaan terhadap editor klasik.

### Potensi Diferensiasi

Tidak ada.

Ini merupakan persyaratan dasar untuk sebuah produk editor.

### Kelayakan Implementasi

Tinggi untuk memperbaiki publikasi onion skin dan CI.

Sedang untuk membuat fixture pengujian round-trip lengkap bagi `.px`.

### Biaya

Rendah untuk memperbaiki sumber pixel yang digunakan saat publikasi.

Sedang untuk CI dan fixtures.

### Risiko Regresi

Rendah jika perbaikannya hanya dengan menggunakan clean frame, yang sebenarnya sudah dihitung oleh `threeDComposite` untuk kebutuhan lain.

### Ketergantungan

Tidak ada.

### Dampak terhadap Editor 2D Klasik

Onion skin di dalam canvas harus tetap berfungsi.

Hanya pixel yang dikirim ke proses publikasi dan, dengan aturan yang sama, ekspor flattened yang harus diperbaiki.

### Rekomendasi

Jadikan ini sebagai Phase 1, sebelum menambahkan tools baru.

Perbaiki juga kalimat dalam panduan pengguna yang mengklaim bahwa autotile sudah tersedia.

Itu merupakan kesalahan kredibilitas yang bisa diperbaiki hanya dengan satu baris.

---

## 6. Non-Destructive Effect Stack yang Sesuai dengan Sistem Animasi

### Kondisi PXLB Saat Ini

**PARTIAL — Sebagian Terimplementasi.**

`DocumentEffect` sudah disimpan dan dikompositkan.

Namun:

- Belum memiliki keyframe.
- Field `fx*` pada layer menjadi mekanisme kedua.
- Onion skin masih dicampurkan ke buffer yang sama.

### Kompetitor

- Manabit menerapkan efek secara permanen ketika diminta dan mencakup semua frame pada sebuah layer.
- Pixelorama 1.2 mendukung keyframe untuk parameter efek.
- Pixel Composer menggunakan graph.
- Shader PixelOver tetap aktif secara live.

### Nilai bagi Pengguna

Sedang.

Tinggi bagi pengguna yang sudah memakai glow stack, tetapi kemudian mendapatkan frame ekspor yang tercampur dengan elemen yang tidak diinginkan.

### Potensi Diferensiasi

Sedang jika efek dapat diaktifkan atau dinonaktifkan berdasarkan tag dan dikeluarkan dari ekspor secara bersih.

Rendah jika langkah berikutnya justru membangun node editor.

Pixel Composer sudah menjadi produk untuk kebutuhan tersebut.

### Kelayakan Implementasi

Sedang.

Record efek sudah memiliki scope dan parameter.

### Biaya

Sedang untuk memisahkan preview composite dari export composite serta menerapkan stack ke seluruh frame tanpa melakukan baking.

Tinggi untuk keyframe parameter efek.

### Risiko Regresi

Sedang.

Compositing di `model.ts` digunakan oleh proses publikasi.

### Ketergantungan

Kesenjangan nomor 5.

Jangan menganimasikan efek sebelum hasil ekspor frame statis dapat dipercaya.

### Dampak terhadap Editor 2D Klasik

Preview dapat tetap menampilkan efek yang kaya.

Ekspor harus menyediakan pilihan eksplisit seperti "Bake Effects".

### Rekomendasi

Kerjakan pada Phase 3, setelah definisi komposit yang digunakan untuk ekspor ditetapkan.

Jangan mulai membangun node graph.

---

## 7. Terrain Rules, Setelah Satu Model Tile Tersedia

### Kondisi PXLB Saat Ini

**MISSING — Belum Tersedia.**

`terrainMask` hanya berupa string opsional.

Panduan pengguna mengklaim bahwa tile autotile sudah tersedia, padahal implementasinya belum ada.

### Kompetitor

Resprite menyediakan aturan Corner, Edge, dan Mixed pada rectangle dan isometric map.

Pixelorama 1.2 menyediakan satu terrain dan mengekspor data bits menuju Godot.

Kedua vendor menjelaskan keterbatasannya masing-masing.

### Nilai bagi Pengguna

Tinggi untuk pengguna yang banyak membuat map.

Tidak memiliki nilai bagi pengguna yang hanya membuat portrait dan animasi.

### Potensi Diferensiasi

Rendah jika hanya menyalin pendekatan Resprite.

Sedang jika aturan tersebut berada dalam proyek yang sama dengan sprite dan dapat diekspor ke Tiled.

### Kelayakan Implementasi

Sedang setelah kesenjangan nomor 1 selesai dan sistem memiliki satu definition ID untuk setiap tile.

Rendah jika kedua sistem Tile yang terpisah harus mendukungnya.

### Biaya

Tinggi untuk membuat solver yang benar-benar bagus.

Solver yang buruk justru lebih mahal karena seniman akan terus berjuang melawan perilakunya.

### Risiko Regresi

Sedang, dan dapat dibatasi hanya pada workspace Tile jika brush klasik tidak disentuh.

### Ketergantungan

Kesenjangan nomor 1 dan 2.

### Dampak terhadap Editor 2D Klasik

Tidak ada jika terrain painting tetap menjadi tool khusus di workspace Tile.

### Rekomendasi

Ini merupakan peluang penting, tetapi bukan kesenjangan kritis.

Rilis fitur ini hanya ketika bits dapat melalui proses round-trip dengan benar pada ekspor Tiled atau Godot.

Sampai saat itu, hapus klaim autotile dari panduan pengguna.

---

## 8. Kontinuitas Proyek Lintas Perangkat, Bukan Hanya File PNG

### Kondisi PXLB Saat Ini

**PARTIAL — Sebagian Terimplementasi.**

- IndexedDB tersedia pada satu profil browser.
- Drive client sudah tersedia.
- Firebase production environment variables masih kosong.
- Publish hanya mengunggah gambar yang sudah diratakan.
- Belum ada service worker.

### Kompetitor

Manabit mendokumentasikan cloud projects dan kuota.

Aplikasi desktop menggunakan filesystem.

Novaboard mempromosikan penyimpanan lokal offline.

### Nilai bagi Pengguna

Sedang.

Tinggi untuk pengalaman penggunaan tablet yang sedang dikembangkan melalui responsive layout.

### Potensi Diferensiasi

Sedang dibandingkan Aseprite.

Rendah dibandingkan Manabit sampai kuota, perilaku konflik, dan cold start offline benar-benar berfungsi.

### Kelayakan Implementasi

Sedang.

Drive adapter dan JSON envelope sudah tersedia.

### Biaya

Sedang untuk memperjelas konfigurasi Firebase production dan menguji conflict copies.

Tinggi untuk menjanjikan kontinuitas proyek antara ponsel dan desktop.

### Risiko Regresi

Sedang.

Sinkronisasi yang buruk dapat menghancurkan satu-satunya salinan proyek pengguna.

### Ketergantungan

Kesenjangan nomor 5.

Jangan menyinkronkan dokumen jika format `.px` dan JSON di dalamnya tidak sesuai satu sama lain.

### Dampak terhadap Editor 2D Klasik

Menggambar secara lokal harus tetap berfungsi meskipun pengguna belum login.

### Rekomendasi

Kerjakan pada Phase 4.

Perbaiki konfigurasi production dan dokumentasikan kemungkinan kegagalannya sebelum menambahkan cloud kedua.

---

## 9. Editable Vector dan Bones

### Kondisi PXLB Saat Ini

**MISSING — Belum Tersedia.**

Shape tools saat ini melakukan rasterisasi.

Belum ada tipe armature.

### Kompetitor

- Manabit dan PixelOver menyediakan vector.
- PixelOver menyediakan bones dan IK.
- Pengembang Aseprite pernah berpendapat bahwa armature tidak seharusnya menjadi bagian dari frame editor.
- Pull request bone untuk Pixelorama pernah ditutup.

### Nilai bagi Pengguna

Sedang bagi sebagian pengguna animasi.

Rendah bagi pengguna Tile dan pixel illustration.

### Potensi Diferensiasi

Bisa menjadi negatif jika fitur ini membuat canvas klasik terasa seperti aplikasi rigging.

Six-face volume merupakan diferensiasi yang lebih kuat dibandingkan editor bones tambahan.

### Kelayakan Implementasi

Rendah tanpa document model kedua untuk paths dan weights.

### Biaya

Sangat tinggi.

### Risiko Regresi

Sangat tinggi jika pencil tidak lagi menjadi tool utama.

### Ketergantungan

Editor klasik harus stabil terlebih dahulu.

Selain itu, harus ada alasan kuat mengapa seniman tidak cukup menggunakan PixelOver untuk kebutuhan tersebut.

### Dampak terhadap Editor 2D Klasik

Dampaknya bisa sangat besar jika bentuk vektor menggantikan perilaku pixel drawing.

### Rekomendasi

Jadikan sebagai eksperimen jangka panjang.

Jangan masukkan ke jadwal pengembangan saat ini.

Jika vector guide suatu saat ditambahkan, pertahankan sebagai elemen non-printing dan lakukan rasterisasi hanya melalui perintah commit eksplisit.

Pendekatan ini serupa dengan pemisahan path dan pixel pada Manabit.

---

## 10. Marketplace dan Ekosistem Lengkap

### Kondisi PXLB Saat Ini

**MISSING — Belum Tersedia.**

Landing page menyebutkan:

- Kits.
- Shared palettes.
- One-click import.

Namun, semuanya masih berada dalam roadmap.

Themes serta publikasi PNG/GLB merupakan fitur komunitas yang sudah tersedia.

Server tidak berada di dalam repositori ini.

### Kompetitor

Tidak satu pun dari dua belas kompetitor memiliki toko aset secara langsung.

Pixel Composer memiliki Steam Workshop untuk node.

Penjualan aset seni dilakukan melalui itch.io dan platform sejenis.

### Nilai bagi Pengguna

Rendah sampai kreator benar-benar percaya bahwa editor dapat diandalkan untuk menangani file yang akan mereka jual.

### Potensi Diferensiasi

Tinggi hanya jika format proyek menjadi produk yang diperjualbelikan.

Toko yang hanya menjual PNG tidak membutuhkan editor ini.

### Kelayakan Implementasi

Belum diketahui.

Backend komunitas belum diaudit.

### Biaya

Sangat tinggi dan sebagian besar berada di luar repositori ini.

### Risiko Regresi

Tinggi jika proses publish mulai mengunggah JSON proyek yang sebelumnya dianggap pengguna sebagai data lokal.

### Ketergantungan

Kesenjangan nomor 5, 2, dan 8.

Aset yang layak dijual bukan sekadar gambar cover, melainkan proyek yang dapat dibuka kembali dan memiliki lisensi.

### Dampak terhadap Editor 2D Klasik

Publish harus tetap opsional.

### Rekomendasi

Biarkan Marketplace tetap berada di roadmap landing page.

Jangan membangun sistem listing, checkout, atau asset entitlements di repositori editor ini.

---

# Tiga Kelompok Prioritas

## A. Kesenjangan Produk Kritis

Hal-hal berikut menghambat PXLB untuk mengklaim dirinya sebagai lingkungan produksi yang terpadu:

1. Satu pipeline Tile.
2. Ekspor game engine yang benar-benar valid atau diberi nama secara jujur.
3. Dukungan chunk `.aseprite` yang sesuai dengan file yang digunakan pengguna, dimulai dari slices dan groups, lalu Tilemap setelah model Tile disatukan.
4. Hubungan 2D dan volume yang dapat diprediksi oleh seniman, serta keputusan mengenai production 3D flag.
5. Publikasi, pemuatan ulang, dan pengujian browser otomatis untuk editor klasik.

## B. Peluang Kompetitif yang Penting

Layak dikerjakan setelah daftar kesenjangan kritis selesai, karena kompetitor sudah memiliki solusi untuk kebutuhan spesifik tersebut dan keunggulan PXLB justru terletak pada integrasinya.

6. Effect stack yang dipisahkan dari onion skin dan proses baking yang tidak disengaja.
7. Terrain rules yang dapat diekspor bersama map.
8. Drive atau jalur sinkronisasi lain yang dapat memindahkan seluruh proyek, dengan perilaku penanganan konflik yang sudah diuji.

## C. Eksperimen Jangka Panjang

Jangan mengerjakan fitur-fitur ini hanya untuk mengisi daftar perbandingan kompetitor.

9. Bones, IK, dan editable vector shapes.
10. Transaksi Marketplace.
11. Node graph seperti Pixel Composer.
12. Aplikasi native iOS dan Android.

Responsive layout merupakan produk saat ini. Pixquare dan Resprite sudah menghabiskan waktu bertahun-tahun untuk mengembangkan pengalaman menggambar menggunakan stylus.

13. Pixel yang dibuat oleh asisten AI.

Bitstitch memiliki sistem review card yang merupakan produk berbeda. Tidak ada bagian dari repositori ini yang perlu menggambar secara otomatis menggunakan model AI.

---

# Hal yang Tidak Boleh Dianggap sebagai Keberhasilan PXLB

| Temuan                                           | Mengapa Belum Menjadi Keunggulan                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `terrainMask` sudah tersedia                     | Hanya berupa string tanpa solver.                                                               |
| Pilihan Godot dan Unity di menu spritesheet      | Hanya menghasilkan custom JSON dengan label tersebut.                                           |
| 314 baris tracker fitur                          | Checklist Pixquare yang sebagian besar belum terdokumentasi.                                    |
| Enam sisi ditambah extrusion dan character parts | Tiga konsep 3D ditampilkan secara bersamaan.                                                    |
| Community publish                                | Hanya menghasilkan cover image, dan jalur klasik masih dapat menyertakan onion skin.            |
| Capture dari 2D ke Tileset                       | Hanya berupa snapshot. Standar Pyxel Edit adalah hubungan yang terus terhubung secara langsung. |

---

# Asumsi

- Target pengguna adalah seniman indie game, bukan pengguna aplikasi kerajinan cetak. Fitur cross-stitch dari Novaboard dicatat, tetapi tidak dijadikan strategi.
- Tim kecil tidak dapat mengalahkan PixelOver dalam hal rigging dan Pixel Composer dalam hal node graph pada tahun yang sama ketika mereka sedang menyatukan sistem Tile. Ini merupakan penilaian mengenai fokus, bukan pengukuran jumlah anggota tim.
- Repositori menunjukkan satu SPA dan tidak memiliki CI, yang menjadi indikasi bahwa produk ini masih dikembangkan sebagai satu aplikasi, bukan sebuah platform besar.
- Server komunitas tetap berada di luar cakupan sampai repositorinya diaudit.
