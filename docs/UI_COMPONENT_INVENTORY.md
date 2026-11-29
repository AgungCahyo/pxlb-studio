# UI_COMPONENT_INVENTORY.md
**Proyek:** PXLB Studio Next · **Fase:** 1 · **Subjek:** Pixquare
**Tanggal riset:** 27 November 2026 · **Pendamping:** WORKSPACE_TEARDOWN.md, INTERACTION_MAP.md
**Bukti visual lokal:** `expectation-interface.webp` + `expextation-interface.md` (`L1`), `symetrytool.webp` (`L2`), `Reference-images.webp` (`L3`)

Inventaris komponen UI dari sumber teks, dilengkapi posisi yang terlihat pada still lokal. Kode: `V` = VERIFIED, `I` = INFERRED, `U` = UNKNOWN, `O` = OBSERVED pada still lokal. Kode sumber `D`/`S` mengacu ke SOURCE_REGISTER.md. `L1`–`L3` adalah berkas di `docs/`.

Kolom "Dapat dikelola" menandai kemampuan yang disebut dokumentasi: **M** pindah, **R** ubah ukuran, **C** ciut/kolaps, **H** sembunyikan/matikan.

---

## A. Layar dan kontainer

| # | Komponen | Fungsi | Posisi / pemicu | Dapat dikelola | Status | Sumber |
|---|---|---|---|---|---|---|
| A1 | Gallery | Layar awal; daftar file dan folder | Layar pertama saat aplikasi dibuka | – | V | D14 |
| A2 | Dialog New artwork | Nama, dimensi, preset, color mode, palet | Tombol + → Artwork | – | V | D27 |
| A3 | Layar Import file | Memilih sumber (Files/Photos/Clipboard) dan format | Tombol + | – | V | D27 |
| A4 | Layar Import sheet | Parameter pembagian sprite sheet | Setelah memilih gambar | – | V (ada); isi field U | D27 |
| A5 | Menu file Gallery | 9 aksi file | Long-press atau swipe kanan pada file | – | V | D24 |
| A6 | Tombol Paste Gallery | Menempel file hasil copy/cut | Pojok kanan bawah, muncul setelah Copy/Cut | – | V | D24 |
| A7 | Layar Info artwork + Restore | Info file; restore backup | Menu file → "i" | – | V | D25 |
| A8 | Folder Recently Deleted | Penampungan sementara 3 hari | Gallery | – | V | D25 |
| A9 | Workspace (kanvas) | Area menggambar | Setelah file dibuka | – | V | D04 |
| A10 | Panel Settings | Pengaturan | Tombol Settings di workspace | – | V | D04 |
| A11 | Layar Theme customization | Unduh/pilih tema; warna, gambar, font | Gallery → gear; kanvas → gear → Theme | – | V | D29 |
| A12 | Layar Export | Opsi ekspor, lalu Share screen | Settings, menu file, atau tombol di kanvas | – | V | D13, D17 |
| A13 | Layar Share (setelah ekspor) | Simpan ke Photos, email, posting | Otomatis setelah ekspor | – | V | D13 |
| A14 | Jendela Tileset | Alat dan opsi tile | Hanya saat layer tilemap dipilih | R | V | D10 |
| A15 | Panel Learn | Bantuan belajar | Tidak diketahui | ? | V (ada); U (isi) | S03 changelog |

## B. Area workspace (sepuluh area utama dari D04)

Kelas warna pada `L1`: **biru** = permanen, **putih** = dapat diciutkan, **hijau** = dapat disembunyikan bila tidak dipakai. Posisi di kolom berikut adalah layout tangan kanan pada still itu. Dock kiri/kanan dan left-hand mode tetap dari teks.

| # | Komponen | Isi | Posisi | M R C H | Status | Sumber |
|---|---|---|---|---|---|---|
| B1 | **Toolbox** | Move, Brush, Eraser, Line, Shape, Selection, Color Bucket, Eye Dropper, Additional Tools, Color Picker | Kanan atas, strip horizontal, diakhiri kotak warna. Kelas biru | M? R? | V + O; M/R U | D04, D06, L1 |
| B2 | **Settings entry** | Tombol masuk Settings, Back, Save (Save hanya perlu bila auto-save mati) | Kiri atas. Kelas biru | – | V + O | D04, L1 |
| B3 | **Slider ukuran dan opasitas** | Dua slider; tombol undo/redo; kotak kecil quick eyedropper; bookmark nilai; board ukuran saat geser samping | Rel vertikal di tepi kiri; eyedropper di antara slider; undo/redo di bawahnya. Kelas biru. Teks sumber menyebut "bottom slider" | H (opasitas dan undo/redo dapat dimatikan lewat Settings) | V + O | D04, D05, D17, D19, L1 |
| B4 | **Symmetry panel** | Kelola sumbu: posisi, rotasi, warna, jumlah garis, mode mirror/rotate, reset, tambah/hapus. `L2`: beberapa grup, kenop di kanvas, satu grup Rotate 12 garis | Tertutup: tombol kecil kiri bawah. Terbuka: panel kiri bawah. Kelas hijau | C H | V + O | D04, D35, L1, L2 |
| B5 | **Reference images** | Gambar aktif, gambar yang diimpor, edit (hapus), tambah (Files/Photos). `L3`: beberapa jendela, strip impor, Edit, Add | Tertutup: tombol kecil kanan bawah. Terbuka: jendela melayang. Kelas hijau | M C H | V + O | D23, L1, L3 |
| B6 | **Gesture pad** | Pengganti shortcut; aksi tiap gesture dapat diubah. Still menampilkan "Swipe me" | Dock bawah, kiri palet. Kelas putih | M R C H | V + O | D04, D05, L1 |
| B7 | **Palet warna** | Muat/simpan palet, tombol More, edit, tambah warna; reorder dengan long-press+drag | Dock bawah, antara gesture pad dan timeline. Kelas putih | R C | V + O | D36, D05, L1 |
| B8 | **Panel timeline/layer** | Layer dan frame dalam satu panel | Dock bawah pada still ini; teks juga mengizinkan kiri/kanan. Kelas putih | M R C | V + O | D17, D07, L1 |
| B9 | **Preview** | Pratinjau kecil; zoom/pan; tap = navigasi; sinkron pusat; Play independen | Jendela melayang. Kelas putih | M R C H | V + O (kelas); posisi terbuka U pada still ini | D04, S03 (2.68.0), L1 |
| B10 | **Menu kontekstual** | Aksi sesuai state | Kolom ikon vertikal di tepi kanan pada still tangan kanan; pindah ke tepi kiri saat left-hand mode. Kelas hijau | H | V + O | D04, L1 |

## C. Elemen workspace tambahan

| # | Komponen | Fungsi | Detail | Status | Sumber |
|---|---|---|---|---|---|
| C1 | Kotak warna aktif | Menampilkan warna; diseret ke kanvas = bucket fill; ketuk = buka color picker | Pojok kanan atas | V | D05, D37 |
| C2 | Bar info bawah | Skala zoom; ketuk = opsi zoom cepat | Susunan terbalik di left-hand mode | V | D05, S03 |
| C3 | Tombol Preview | Ketuk = buka preview; tahan = zoom 100% sementara | Dekat preview | V | D05 |
| C4 | Toast notification | Pesan status | Atas layar; dapat disembunyikan | V | D17 |
| C5 | Label tombol kontekstual | Nama tiap aksi, tampil sementara | Durasi dapat diatur | V | D17 |
| C6 | Tombol export di kanvas | Ekspor cepat | Opsional | V | D17 |
| C7 | Panel layer-only | Daftar layer besar ala Procreate tanpa frame | Sisi layar; opsional | V | D17 |
| C8 | Panel properti layer yang dapat di-pin | Properti layer | – | V (ada); detail U | S03 (2.70.0) |
| C9 | Joystick | Sampai 6 aksi; "Reset after" | Dapat dipindah (long-press+drag); dimatikan default | M H | V | D22 |
| C10 | Mouse pad + kursor (Cursor mode) | Menggambar dengan jari tanpa tertutup jari | Aktif lewat Settings → Drawing | H | V | D19 |
| C11 | Kursor titik pencil | Titik di bawah pencil (hover) | Aktif lewat Settings → Canvas | H | V | D18 |
| C12 | Marching ants / indikator seleksi | Garis seleksi; opasitas dapat diatur | – | V (ada); tampilan U | S03 (2.67.1) |
| C13 | Mode jendela (Mac) | Tombol di kiri atas | – | V (ada); detail U | S03 (2.66.1) |
| C14 | Mode split-screen dua kanvas | – | – | I | S03 (2.73.1) |
| C15 | Dino companion | Mode "fun" | – | V (ada); fungsi U | S03 |

## D. Komponen di dalam panel timeline/layer

| # | Komponen | Fungsi | Status | Sumber |
|---|---|---|---|---|
| D1 | Tombol Select / Done | Masuk/keluar multi-seleksi layer; ada juga untuk frame (disembunyikan bila 1 frame) | V | D32, D33 |
| D2 | Kotak centang pilih-semua | Pilih semua layer atau frame | V | D32, D33 |
| D3 | Ikon mata (baris atas) | Visibilitas semua layer | V | D32 |
| D4 | Ikon kunci (baris atas) | Kunci semua layer | V | D32 |
| D5 | Tombol navigasi frame | Awal, sebelumnya, Play, scrub (tombol yang digeser), berikutnya, akhir | V | D33 |
| D6 | Tombol frame | Hapus, tambah kosong, duplikat | V | D33 |
| D7 | Tombol onion skin | Toggle | V | D33 |
| D8 | Tombol layer | Baru, duplikat, hapus (dengan konfirmasi) | V | D31, D32 |
| D9 | Baris layer | Mata, kunci, nama, ikon alpha-lock, warna label | V | D32, D31 |
| D10 | Nomor frame | Seleksi frame; ketuk lagi = menu kontekstual | V | D33 |
| D11 | Tag frame | Koleksi frame berurutan, berwarna, bernama; loop hanya di dalam tag | V | D33 |
| D12 | Indikator linked cel jauh | Penanda cel yang terhubung | V (changelog) | S03 (2.67.1) |
| D13 | Kotak drop Copy/Cut | Dua kotak yang muncul saat layer/frame diseret | V | D32, D33 |
| D14 | Indikator posisi susun ulang | Penanda lokasi tujuan saat drag | V | D32 |
| D15 | Bar resize panel | Segitiga/bar di sudut | V | D05, D07 |
| D16 | Panel properti layer | Rename (ikon edit), slider opasitas, warna label, blend mode | V | D32 |
| D17 | Papan properti tag | Muncul saat tag terpilih diketuk lagi | V | D33 |

## E. Color picker utama (D37) dan palet (D36)

| # | Komponen | Fungsi | Status |
|---|---|---|---|
| E1 | Pemilih tipe | HSV, HSL, Wheel, RGB | V |
| E2 | Quick color selection | Riwayat warna (picker utama); warna palet (picker lain) | V |
| E3 | Input hex | Ketuk untuk mengetik kode | V |
| E4 | Indikator posisi warna pada panel | – | V |
| E5 | Drag knob | Mengubah ke bentuk kompak dan memindahkannya di atas kanvas (khusus picker utama) | V |
| E6 | Nilai dan slider kanal | Per kanal; slider alpha opsional di mode kompak | V |
| E7 | Warna saat ini / sebelumnya | Dua kotak perbandingan | V |
| E8 | Menu kustomisasi (...) | Bigger, Palette match; di kompak: panel atau slider, slider alpha | V |
| E9 | Bentuk kompak sticky | Tidak menutup sendiri | V |
| E10 | Tombol palet | Muat, simpan, More, Edit, tambah warna | V |

## F. Settings: inventaris opsi per tab

Total opsi yang disebut dokumentasi: General 15 butir, Canvas sekitar 17, Drawing sekitar 14 grup, Animation 2 + 8 parameter onion skin. Angka pasti: `U` karena beberapa butir memiliki sub-opsi.

**General `[D17]`:** Auto-save (default aktif) · Color mode (konversi RGBA↔Indexed) · Toast notification · Menu label duration · Layer panel position (bottom/left/right) · Layer-only panel · Expanded width · Undo/redo buttons · Undo/redo gestures · Opacity slider · Indices start at 0 · Export button on canvas · Languages (14 bahasa di listing S03) · Stats · User guide · Export artwork · Stateful bottom panels.

**Canvas `[D18]`:** Pixel grid + threshold · Canvas grid (disimpan per file) · Canvas border · Tiled mode · Clip reference layers · Guide line (per file) + show in preview · Canvas rotation + 90° snapping · Zoom snapping (x00%) · Layer flash · Quick pinch · Drawing preview size threshold · Cursor · Canvas resize · Canvas flip · Pixel size (rasio) · Reset layout.

**Drawing `[D19]`:** Only draw with pencil · Quick layer selection · Swipe navigation · One-finger canvas pan (tidak bisa bersamaan dengan swipe navigation) · Quick shape (tap) · Cursor mode · Quick color picker (finger, pencil, activation time, allowable travel) · Quick shape (hold, per tool) · Opacity slider · Select previous tool after eye dropper · Paste at original coordinate · Slider quick tool · Snap to guide lines and grid · Three-finger slide · History (tombol, gestur, laju rapid undo/redo, item opsional, clear).

**Animation `[D20]`:** Frame navigation looping · Manual navigation ignores tags · Onion skin: backward count, forward count, opacity, opacity step, per layer, looping, backward tint, forward tint.

**Tab yang tidak ada di overview tapi dirujuk dokumentasi:** Features (Left-hand mode, Handy joystick, Reference images, Symmetry tool `[D21, D22, D23, D35]`) dan Keyboard (daftar shortcut dapat dikustomisasi `[D34]`) `V` sebagai rujukan; tata letak sebenarnya `U`.

## G. Gallery: inventaris opsi

Folder baru · Preview (Icon, Large icon, List) · Sorting (nama, tanggal modifikasi, ukuran; naik/turun) · Storage location (perangkat/iCloud) · Auto back-up (interval, jumlah, lokasi) · Clear timelapse · Recently Deleted · Theme customization (gear) `[D14, D25, D26, D29]`.

## H. Statistik inventaris

| Kategori | Jumlah komponen tercatat |
|---|---|
| Layar/kontainer (A) | 15 |
| Area utama workspace (B) | 10 |
| Elemen tambahan (C) | 15 |
| Komponen dalam panel timeline/layer (D) | 17 |
| Komponen color picker/palet (E) | 10 |

## I. Celah inventaris

`L1`–`L3` menutup kelas visibilitas B1–B10, posisi modul pada satu layout iPad tangan kanan, bentuk B10 sebagai kolom tepi, serta isi panel symmetry dan reference yang terbuka.

Tetap `U`: label tiap ikon toolbox dan menu kontekstual, ukuran target sentuh, jarak antar kontrol, bobot warna tema, perilaku saat orientasi berubah, ketinggian baris timeline, bentuk dialog konfirmasi, isi menu "More" palet, isi Additional Tools (Fase 2), isi layar Stats, dan posisi jendela preview saat terbuka pada still `L1`.
