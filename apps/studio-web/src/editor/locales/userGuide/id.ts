import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_ID: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Rel Penggeser Kiri, Alat Cepat & Mesin Kuas',
      location: 'Alat Bilah Atas · Rel Penggeser Kiri · Bilah Aksi Kontekstual (di atas kanvas)',
      body: 'Padukan penggeser Ukuran/Opasitas langsung di rel kiri dengan mode kuas khusus di Bilah Aksi Kontekstual untuk penempatan piksel tajam, dithering, pencampuran cat air, atau stempel tekstur.',
      items: [
        'Rel Ukuran & Opasitas: Ukuran kuas menjangkau 1–32px (ketuk angka px untuk Penanda Ukuran atau geser mendatar / klik ikon papan untuk membuka Papan Ukuran 1–32px lengkap). Opasitas menjangkau 0–100%; mengatur opasitas 0% mengubah Kuas menjadi penghapus non-destruktif.',
        'Alat Cepat Penggeser: Tombol bulat di antara Ukuran dan Opasitas mengaktifkan alat cepat pilihan Anda (Pipet Warna secara bawaan). Ketuk untuk berpindah alat, atau tekan tahan (>180 ms) untuk peralihan sesaat yang kembali otomatis saat dilepas.',
        '9 Mode Kuas: Kotak, Bulat, Dither (pola Bayer 4×4, Diagonal, Garis-H, Garis-V, Noise), Semprot, Semprot dengan Opasitas, Acak (Jumble), Kontur (goresan laso isi bebas), Kabur/Blur (blur radial 3×3, juga didukung di Penghapus), dan Kustom (stempel piksel dari seleksi dengan jarak Sejajar atau Berkelanjutan).',
        'Penyempurnaan Goresan: Aktifkan Pixel-Perfect pada kuas 1px untuk mencegah sudut L tidak sengaja, atur penggeser Stabilizer untuk lengkungan lebih mulus, atau aktifkan mode Cat Air agar goresan bertumpuk menyatu rapi.',
      ],
      steps: [
        'Pilih Kuas (B) di Bilah Atas lalu tentukan ukuran dasar melalui Rel Penggeser Kiri atau Papan Ukuran.',
        'Aktifkan Pixel-Perfect di Bilah Aksi Kontekstual saat menggambar garis tepi 1px yang rapi.',
        'Untuk mengarsir cepat dengan pola, ubah mode kuas ke Dither dan pilih Bayer 4×4 atau Diagonal.',
        'Untuk menstempel detail sprite yang dapat dipakai ulang, seleksi piksel dengan Seleksi (S), simpan/tangkap kuas Kustom di Objek/Kuas Prasetel, lalu gambar dalam mode Kustom → Sejajar atau Berkelanjutan.',
      ],
      tip: 'Tekan tahan >180 ms pada Alat Cepat di antara kedua penggeser untuk mengambil warna dengan Pipet atau menghapus piksel meleset, lalu lepas untuk langsung kembali ke alat sebelumnya.',
    },
    {
      heading: 'Garis, Kurva, Poli-Garis, Bentuk & Isi Warna',
      location: 'Bilah Atas (Garis, Bentuk, Isi) · Bilah Aksi Kontekstual · Pengubah Bentuk Rel Kiri',
      body: 'Bangun sprite geometris, ubin isometrik, dan isian bergradasi secara presisi memakai pengunci sudut, pegangan kurva yang dapat diedit, serta ember gradien bergaya vektor.',
      items: [
        'Mode Garis & Kurva: Garis lurus dengan opsi Sudut Sempurna isometrik (0°, 26,565° isometrik 2:1, 45°, 63,435° 1:2, dan 90°), mode Kurva Bezier 2 pegangan langsung (ketuk ganda dengan satu titik untuk penerapan cepat), serta Anti-Aliasing Goresan opsional.',
        'Rantai Poli-Garis: Aktifkan "Tahan Bentuk Cepat pada Garis" di Pengaturan → Input & Alat lalu jeda sebentar di akhir tarikan Garis untuk menyambung segmen berikutnya; tekan Enter / Selesai untuk menerapkan atau Escape untuk membatalkan.',
        'Alat Bentuk: Gambar Persegi Panjang Isi atau Garis Tepi, Persegi Panjang Membulat (Radius Sudut), Elips/Lingkaran, atau Poligon (3+ sisi). Tahan Shift (atau aktifkan 1:1) untuk rasio sempurna, pilih tarikan dari Sudut atau Tengah, dan tahan Alt atau gunakan tombol Geser/Putar di Rel Kiri saat menyeret untuk memosisikan atau memutar.',
        'Ember Isi & Isi Gradien: Pilih Isi Padat atau Gradien Linear/Radial (seret vektor arah dengan snap 45° opsional serta dither Bayer 4×4 / Noise / Garis-H), pencocokan Berdekatan vs Global, hubung sudut diagonal, Toleransi (0–64), dan sampel Lapisan Aktif vs Terlihat.',
      ],
      steps: [
        'Pilih Garis (L) lalu aktifkan Sudut Sempurna di Bilah Aksi Kontekstual untuk menarik tepi bata isometrik 2:1 yang bersih.',
        'Beralih ke Bentuk (R), pilih Poligon bersisi 6 dalam mode Isi, lalu tahan Alt (atau ketuk Putar di Rel Kiri) sembari menyeret untuk meluruskan heksagon.',
        'Pilih Isi Warna (G), ganti ke Gradien Linear dengan dither Bayer 4×4, lalu seret diagonal melintasi langit atau lantai untuk membuat gradasi dither instan.',
      ],
      tip: 'Anda juga dapat menyeret langsung kotak warna aktif atau sebelumnya dari Bilah Atas ke area piksel mana pun di kanvas untuk langsung mengisi warna.',
    },
    {
      heading: 'Seleksi, Transformasi Bebas, RotSprite & Cairkan',
      location: 'Bilah Atas (Seleksi S, Geser M, Cairkan) · Bilah Opsi Seleksi · Pintasan Mod+T',
      body: 'Isolasi area memakai masker seleksi boolean, olah piksel dengan rotasi piksel yang tajam, ubah bentuk siluet, atau pindahkan potongan antarkarya.',
      items: [
        '5 Tipe Seleksi & 5 Mode Boolean: Pilih Kotak, Elips, Laso Bebas, Poligon (klik tiap sudut, klik ganda atau Terapkan untuk menutup), atau Tongkat Sihir (Berdekatan/Global, Toleransi 0–64, Lapisan Aktif/Semua). Gabungkan masker dengan Ganti, Tambah, Kurangi, Irisan, atau XOR, serta atur opasitas garis semut seleksi.',
        'Transformasi (Mod+T): Seret tepi/sudut untuk Geser, Skala, atau Condong; seret sudut pada mode Perspektif 4-Sudut; aktifkan penghalusan rotasi seni piksel RotSprite; geser 1px lewat D-pad layar; Balik H/V; atau rapatkan perataan.',
        'Papan Klip Antarkarya: Salin (Mod+C) atau Potong (Mod+X) seleksi lalu Tempel (Mod+V) di dokumen yang sama atau antarkarya Galeri; aktifkan "Tempel seleksi pada koordinat asal" di Pengaturan → Input & Alat saat menyelaraskan bingkai atau lapisan.',
        'Alat Cairkan (Liquify): Ubah siluet secara organik dengan mode Dorong, Perluas, atau Susutkan sebelum merapikan piksel.',
      ],
      steps: [
        'Pilih Seleksi (S), gunakan Tongkat Sihir mode Ganti, ketuk latar kosong atau polos, lalu klik Balikkan Seleksi di Bilah Opsi Seleksi untuk mengisolasi karakter.',
        'Tekan Mod+T untuk masuk ke Transformasi Bebas, aktifkan RotSprite di bilah opsi, lalu seret pegangan rotasi agar sudut sprite jauh lebih bersih daripada rotasi biasa.',
        'Tekan Enter untuk menerapkan, atau Escape untuk membatalkan transformasi tanpa merusak piksel.',
      ],
      tip: 'Aktifkan "Tempel seleksi pada koordinat asal" di Pengaturan → Input & Alat saat menyalin bagian tubuh atau properti antarbingkai agar posisi piksel tetap presisi.',
    },
    {
      heading: 'Hub Alat Lainnya, Penyesuaian, Efek & Alat Bantu Tampilan',
      location: 'Bilah Atas → Alat tambahan (⋯) · Pengelola Panel Ruang Kerja',
      body: 'Akses efek pratinjau non-destruktif, olah warna, kisi, simetri, stempel teks, dan utilitas cel yang tertata dalam empat kelompok fungsi.',
      items: [
        'Proyek & Kanvas: Properti Proyek (ukuran kanvas + konversi Indexed8/RGBA8), Ubah Ukuran Kanvas (L/T, Asal X/Y, perataan 9 jangkar, ubah skala, kunci rasio), dan Panduan & Kisi (ambang zoom Kisi Piksel, Persegi Panjang, Isometrik, serta kisi Perspektif hingga 3 titik dengan prioritas snap).',
        'Warna & Penyesuaian: Sesuaikan Warna (rona/saturasi/kecerahan), Level (histogram RGB/R/G/B/A), Ganti Warna, Penolong Warna (analisis bayangan/sorotan geser rona), dan Petakan Ulang Warna (re-palette karya secara otomatis).',
        'Efek & Penyelesaian: FX Garis Tepi (4-arah atau 8-arah, Dalam/Luar, Warna Diabaikan), Alat Teks (font piksel bawaan atau impor font kustom dengan pratinjau seret selaras zoom langsung dan ambang AA), Auto Anti-Aliasing, Tumpukan Pasca-Proses non-destruktif (CRT, Vinyet, Bloom, Piksel Bulat), dan Pengubah (Pengali Kecepatan Animasi + Bake).',
        'Prasetel, Ruang Kerja & Cel: Prasetel Kuas/Objek Kustom, Ruang Kerja Tileset & Ruang Kerja Tilemap (lewat Pengalih Mode Editor Bilah Atas), Joystick Praktis, Garis Tepi Cepat, Ganti Warna Cepat (Sebelumnya → Aktif), Balik Cel H/V, Putar Cel 90°, Bersihkan Cel, serta Panel Simetri (sumbu cermin/radial multi-grup), Mode Ubin 3×3, Papan Referensi, dan Jendela Pratinjau.',
      ],
      steps: [
        'Buka Alat tambahan → Panduan & Kisi, pasang panduan Isometrik 2:1 atau Perspektif 2-titik, dan nyalakan Mode Ubin 3×3 dari Panel Ruang Kerja saat menggambar tekstur gim seamless.',
        'Buka Alat tambahan → Garis Tepi (Outline FX), pilih posisi Luar dengan sudut 4-arah untuk melihat pratinjau tepi siluet sebelum diterapkan.',
        'Buka Pasca-Proses untuk mencoba garis pindai CRT, Bloom, atau Vinyet langsung di atas animasi Anda tanpa mengubah piksel cel asli.',
      ],
      tip: 'Ubah Ukuran Kanvas bersifat permanen dan tidak bisa di-undo setelah dikonfirmasi—simpan ke Galeri atau ekspor salinan .pxlb terlebih dahulu sebelum memperkecil kanvas.',
    },
  ],
  gestures: [
    {
      heading: 'Navigasi Sentuh & Pintasan Multi-Jari',
      location: 'Pengaturan → Input & Alat → Gestur & Stilus',
      body: 'Jelajahi kanvas yang diperbesar dengan mulus menggunakan gestur multisentuh sambil menyesuaikan ambang batas untuk tablet, trackpad, atau layar sentuh.',
      items: [
        'Geser, Cubit & Putar: Seret dua jari untuk menggeser kanvas sembari mencubit zoom 0,5×–24×. Aktifkan Cubit Cepat untuk mengepaskan seluruh kanvas secara instan, serta Rotasi Kanvas Dua Jari saat menggambar di sudut miring.',
        'Urungkan / Ulangi Multi-Jari: Ketuk dua jari untuk Urungkan (Undo) dan ketuk tiga jari untuk Ulangi (Redo); menahan jari setelah ketuk akan melangkah riwayat terus-menerus.',
        'Geser Tiga Jari & Usap Bingkai: Atur geseran horizontal tiga jari untuk mengubah Ukuran & Opasitas, menggeser Bingkai, atau Nonaktif. Aktifkan Usap untuk Pindah Bingkai.',
        'Mode Tanpa-UI Empat Jari: Ketuk empat jari (atau tekan Tab di kibor) untuk menyembunyikan seluruh antarmuka agar fokus menggambar; ulangi atau klik tombol pulihkan untuk menampilkan panel kembali.',
      ],
      steps: [
        'Buka Pengaturan → Input & Alat → Gestur & Stilus lalu aktifkan Cubit Cepat dan Urungkan Dua Jari / Ulangi Tiga Jari.',
        'Atur Geser Tiga Jari ke "Ukuran / Opasitas" agar Anda bisa mengatur ukuran kuas langsung di kanvas tanpa meraih rel penggeser kiri.',
        'Aktifkan ketuk Empat Jari Mode Tanpa-UI saat bekerja layar penuh di tablet berukuran ringkas.',
      ],
      tip: 'Jika telapak tangan sering menyentuh tepi tablet, aktifkan mode khusus Stilus (atau matikan gambar sentuh jari) agar jari hanya menggeser/zoom sementara goresan digambar memakai pena.',
    },
    {
      heading: 'Tekanan Stilus, Pencet Pena & Ketuk Ganda',
      location: 'Pengaturan → Input & Alat → Tekanan & Papan Klip / Gestur & Stilus',
      body: 'Atur respons tekanan Apple Pencil / stilus tablet serta pemicu perangkat keras badan pena untuk arsiran cepat dan pergantian alat.',
      items: [
        'Pemetaan Tekanan: Hubungkan tekanan stilus secara terpisah ke Ukuran Kuas dan ke Kepadatan Dithering Berbasis Tekanan (memvariasikan kerapatan pola Bayer/dither secara dinamis saat ditekan lebih kuat).',
        'Kurva Tekanan: Pilih Linear, Lembut, Tegas, atau Gamma Kustom (0,30–3,00) dengan respons kurva langsung.',
        'Aksi Badan Pena & Tekan Lama: Atur Pencet Pena untuk membuka Kustomisasi Alat atau Palet Cepat, atur Ketuk Ganda Barel ke Penghapus, Pipet Cepat, Kisi Piksel, atau Urungkan, serta aktifkan Pipet Tekan-Lama dan Pilih Lapisan / Geser Khusus Pena.',
      ],
      steps: [
        'Buka Pengaturan → Input & Alat lalu aktifkan Tekanan → Ukuran atau Kepadatan Dithering sesuai gaya arsiran Anda.',
        'Atur Kurva Tekanan ke Tegas (atau naikkan Gamma Kustom di atas 1,2) untuk kendali lebih halus pada goresan piksel kecil 1px–4px.',
        'Tetapkan Ketuk Ganda Barel ke Pipet Cepat dan aktifkan Pipet Tekan-Lama agar transisi warna bayangan terasa seketika.',
      ],
      tip: 'Kepadatan Dithering Berbasis Tekanan bekerja paling efektif saat Kuas disetel ke mode Dither—tekanan ringan menghasilkan titik jarang sementara tekanan kuat mengisi papan catur rapat.',
    },
    {
      heading: 'Panel Gestur, Joystick Praktis & Ergonomi Tangan Kiri',
      location: 'Pengelola Panel Ruang Kerja · Alat tambahan → Joystick Praktis · Pengaturan → Input & Alat / Ruang Kerja',
      body: 'Letakkan pengubah yang paling sering dipakai, urungkan/ulangi, dan 6 pintasan kustom tepat dalam jangkauan ibu jari tangan non-gambar Anda.',
      items: [
        'Panel Gestur Tertambat: Menyediakan tombol ramah sentuh untuk Urungkan, Ulangi, pengubah alat/warna, dan reset tampilan di dok bawah.',
        'Joystick Praktis (6 Slot): Buka Alat tambahan → Joystick Praktis dan atur 6 slot arah di Pengaturan → Input & Alat; aktifkan opsi "Reset setelah aksi" agar tuas kembali ke tengah setelah memicu perintah.',
        'Ruang Kerja Tangan Kiri: Aktifkan Mode Tangan Kiri di Pengaturan → Ruang Kerja untuk membalik tata letak rel studio secara nyaman bagi seniman kidal.',
      ],
      steps: [
        'Buka Pengaturan → Input & Alat lalu isi 6 slot Joystick Praktis dengan aksi terfavorit (misalnya Pipet, Kisi Piksel, Balik H, Bingkai Berikutnya, Simetri, Paskan Tampilan).',
        'Tampilkan Joystick Praktis dari Alat tambahan lalu geser ke arah slot saat membutuhkan aksi tersebut di tengah goresan.',
        'Untuk menggambar tablet tanpa kibor, tampilkan Panel Gestur dari Panel Ruang Kerja agar Urungkan/Ulangi cukup sekali ketuk.',
      ],
      tip: 'Padukan Panel Gestur dengan tombol Alat Cepat pada Rel Penggeser Kiri agar tangan dominan Anda hampir tidak perlu meninggalkan kanvas saat merapikan detail.',
    },
  ],
  timeline: [
    {
      heading: '5 Tipe Lapisan, Masker, Mode Padu & Layer FX Non-Destruktif',
      location: 'Panel Linimasa (Kolom Lapisan & Menu Lapisan)',
      body: 'Susun sprite dan latar kompleks menggunakan lima tipe lapisan khusus, efek lapisan non-destruktif, dan pengaturan komposit per lapisan.',
      items: [
        '5 Tipe Lapisan: Lapisan Piksel Biasa, Grup hierarkis yang dapat dilipat (dengan Masker Grup opsional), Lapisan Referensi (impor gambar/GIF alas dengan transformasi skala/posisi, Reset 1:1, Klip, dan Rasterisasi), Lapisan Tilemap, dan Lapisan Ajaib (Magic) prosedural.',
        'Properti Lapisan & Masker: 16 Mode Padu, Opasitas per lapisan, Kunci Alfa (hanya menggambar di atas piksel buram yang ada), Masker Pangkas, Masker Kliping, Tag Warna, Visibilitas/Kunci, serta Gabung ke Bawah / Gabung Grup.',
        'Layer FX Non-Destruktif: Tumpuk Hamparan Warna, Garis Tepi, Anti-Aliasing, dan Hamparan Pola secara real-time per lapisan, lalu Rasterisasi FX hanya jika ingin memanggang piksel permanen.',
        'Mode Ruang Kerja: Tambatkan Linimasa di Bawah, Kiri, atau Kanan; aktifkan Linimasa Lebar Diperluas untuk animasi padat atau Mode Khusus Lapisan untuk pratinjau lapisan besar pada ilustrasi statis; aktifkan Kilat Lapisan Aktif untuk menyorot lapisan yang dipilih.',
      ],
      steps: [
        'Tambahkan Lapisan Referensi dari menu Linimasa untuk menjiplak sketsa atau GIF, atur skala/opasitasnya, lalu gambar di lapisan Biasa di atasnya.',
        'Kelompokkan lapisan arsiran karakter dalam Grup lalu pasang Layer FX → Garis Tepi non-destruktif agar tiap perubahan tetap mempertahankan tepi siluet rapi.',
        'Nyalakan Kunci Alfa di lapisan warna dasar untuk melukis bayangan persis di dalam batas sprite tanpa keluar jalur.',
      ],
      tip: 'Lapisan dasar selalu berada di paling bawah dan tidak dapat dihapus, dikunci alfa, atau digabung ke bawah—buat lapisan baru di atasnya untuk bagian sprite transparan.',
    },
    {
      heading: 'Lapisan Ajaib / Magic Layers (Animasi & Gerak Prosedural)',
      location: 'Panel Linimasa → Tambah Lapisan Ajaib · Pengaturan Magic',
      body: 'Animasikan riak air, spanduk berkibar, latar paralaks, atau siklus warna secara prosedural di atas satu gambar sumber statis.',
      items: [
        'Efek Prosedural: Atur gulir Paralaks, Condong Sinus (Sine Skew), distorsi Gelombang (Wave), serta Tween Warna atau Gerak lintas bingkai menggunakan 7 kurva pelonggaran (easing) bawaan.',
        'Satu Bingkai Sumber: Gambar grafis dasar Anda di Bingkai 1 Lapisan Ajaib—PXLB Studio menghitung otomatis keluaran semua bingkai berikutnya secara dinamis.',
        'Konversi & Gabung: Biarkan Lapisan Ajaib tetap hidup saat ekspor/pemutaran, atau rasterisasi menjadi bingkai biasa bila ingin menyentuh piksel tiap bingkai secara manual.',
      ],
      steps: [
        'Tambahkan Lapisan Ajaib di panel Linimasa dan pastikan Anda berada di Bingkai 1 untuk menggambar jubah, permukaan air, atau ubin latar bergulir.',
        'Buka popover pengaturan Lapisan Ajaib, pilih mode efek (seperti Gelombang atau Paralaks) serta salah satu dari 7 opsi Easing.',
        'Tekan P untuk memutar animasi dan sesuaikan amplitudo/kecepatan secara langsung sesuai jumlah bingkai.',
      ],
      tip: 'Ingat untuk kembali memilih Bingkai 1 setiap kali mengedit piksel gambar sumber Lapisan Ajaib; bingkai 2+ hanya menampilkan hasil prosedural langsungnya.',
    },
    {
      heading: 'Bingkai, Tag Bingkai, Z-Index Cel & Kulit Bawang',
      location: 'Panel Linimasa · Popover Kulit Bawang · Pengatur Kecepatan Animasi',
      body: 'Kendalikan tempo animasi gim, segmen berulang, bagian sprite tertaut, serta lapisan bayangan referensi antarbingkai secara presisi.',
      items: [
        'Bingkai & Waktu: Tambah, duplikat, potong/salin/tempel, susun ulang, atau hapus bingkai; atur FPS proyek atau durasi milidetik khusus per bingkai; serta kelola segmen dengan Tag Bingkai berwarna berarah Maju, Mundur, atau Ping-Pong dan jumlah loop.',
        'Alat Cel: Tautkan Cel (serta aktifkan Tautkan Otomatis saat Duplikat Bingkai) agar latar atau bagian tubuh yang sama diperbarui serentak di banyak bingkai; Lepas Tautan untuk memisahkan; atur Opasitas Per-Cel; tetapkan Z-Index Kustom Per-Cel (lencana "z") untuk menukar urutan kedalaman per bingkai tanpa menduplikasi lapisan; Geser Cel (Tukar/Celah); atau simpan Data Kustom Cel.',
        'Kulit Bawang (Onion Skinning): Buka popover Kulit Bawang di Linimasa (atau Pengaturan → Ruang Kerja untuk bawaan) guna mengatur jumlah bingkai sebelum/sesudah, kurva opasitas, langkah spasi, warna tint kustom, serta visibilitas bungkus loop.',
      ],
      steps: [
        'Buat 4–8 bingkai untuk siklus berjalan atau diam, lalu klik bilah Tag Bingkai untuk membuat tag bernama seperti "Idle" (Ping-Pong) dan "Run" (Maju).',
        'Buka popover Kulit Bawang, aktifkan 1–2 bingkai ke belakang dengan tint biru/merah serta mode bungkus loop agar bingkai terakhir menyambung mulus ke Bingkai 1.',
        'Jika lengan karakter harus berada di belakang badan pada Bingkai 3 lalu ke depan pada Bingkai 6, ubah Z-Index Kustom cel tersebut tanpa perlu memecah lapisan.',
      ],
      tip: 'Tekan Koma (,) dan Titik (.) untuk melangkah mundur/maju satu bingkai sambil memeriksa kurva gerak di Kulit Bawang, lalu tekan P untuk meninjau pemutaran.',
    },
    {
      heading: 'Ruang Kerja Tileset & Ruang Kerja Tilemap',
      location: 'Pengalih Mode Editor Bilah Atas (2D → Tileset / Tilemap) · Panel Linimasa (lapisan Tilemap)',
      body: 'Iris atau lukis lembar ubin lengkap dengan kotak benturan, tag, animasi, dan aturan medan 4-tepi di Ruang Kerja Tileset, susun peta berlapis berbasis chunk di Ruang Kerja Tilemap, lalu ekspor PNG, Tiled .tmj/.tsx, atau Paket Aset Siap Gim (.zip).',
      items: [
        'Ruang Kerja Tileset: Buat tileset dari impor PNG, kisi kosong, atau karya 2D Klasik; iris dengan Ukuran Ubin, Offset X/Y, Spasi X/Y, Lewati Kosong, dan Kunci Warna transparan; ubah nama ubin, bentuk benturan (Tanpa/Penuh/Kustom), tag & properti kustom, aturan Medan 4-tepi (bitmask U/T/S/B), dan animasi ubin multi-bingkai; susun ulang, duplikat, atau hapus ubin tak terpakai.',
        'Ruang Kerja Tilemap (9 Alat): Lukis lapisan chunk 16×16 memakai Kuas, Kuas Medan 4-tepi, Penghapus, Kotak, Isi Banjir, Pipet, Pilih, Geser, dan Pan; pasang transformasi Balik H, Balik V, dan Putar 90° per sel; nyalakan pemutaran animasi ubin langsung dan kisi; ubah ukuran kisi peta dengan rapi.',
        'Migrasi Otomatis & Interop Mesin Gim: Lapisan Tilemap linimasa lama tetap terbaca dan otomatis bermigrasi ke model Tilemap terpadu; ekspor peta PNG, JSON PXLB, peta Tiled .tmj/.tsx, atau Paket Aset Siap Gim (.zip).',
      ],
      steps: [
        'Ubah Pengalih Mode Editor di Bilah Atas ke Tileset untuk mengimpor atau mengiris lembar ubin (mengatur ukuran ubin, offset/spasi, kunci warna, bentuk benturan, aturan medan 4-tepi, dan animasi).',
        'Beralih ke Tilemap pada Pengalih Mode Editor Bilah Atas untuk melukis bata, air, dan medan otomatis 4-tepi di lapisan chunk dengan Balik H/V dan Putar 90°.',
        'Gunakan Kotak, Isi Banjir, dan Pilih/Geser untuk menyusun area level luas dengan cepat lalu putar animasi ubin langsung di kanvas.',
        'Buka Studio Ekspor → Cadangan / Proyek (atau aksi ekspor Tilemap) untuk mengunduh PNG, Tiled .tmj/.tsx, atau Paket Siap Gim ZIP lengkap.',
      ],
      tip: 'Atur masker tepi Utara/Timur/Selatan/Barat secara konsisten di Ruang Kerja Tileset agar Kuas Medan 4-tepi menyambung sudut dan batas peta secara otomatis.',
    },
  ],
  palette: [
    {
      heading: 'Mode Warna Indexed8 vs RGBA8 & Pewarnaan Ulang Langsung',
      location: 'Popover Dokumen Baru · Alat tambahan → Properti Proyek',
      body: 'Pilih antara sprite terindeks 256 warna autentik dengan pergantian palet global instan atau kebebasan warna penuh 32-bit RGBA + alfa.',
      items: [
        'Mode Indexed8 (Hingga 255 Warna + Indeks 0 Transparan): Menyimpan indeks slot palet per piksel. Mengubah satu kotak warna di palet langsung mengubah warna seluruh piksel terkait di seluruh karya.',
        'Mode RGBA8: Menyimpan nilai 32-bit RGBA penuh per piksel dengan warna dan gradien tak terbatas; cocok untuk ilustrasi bebas atau efek pasca-proses.',
        'Konversi Non-Destruktif: Ubah proyek antara Indexed8 dan RGBA8 kapan saja lewat Properti Proyek.',
      ],
      steps: [
        'Pilih Indexed8 atau RGBA8 pada popover Dokumen Baru (atau konversi nanti lewat Alat tambahan → Properti Proyek).',
        'Dalam mode Indexed8, pilih sebuah warna di palet, ubah di Pemilih Warna, dan lihat seluruh bingkai yang memakai slot tersebut langsung berubah—ideal untuk varian kostum atau warna tim.',
      ],
      tip: 'Jika palet penuh (maksimal 256 warna di Indexed8), ubah ke RGBA8 di Properti Proyek atau jalankan Reduksi Palet sebelum menambah warna baru.',
    },
    {
      heading: 'Pemilih Warna, Seret-Isi Warna & Ramp Arsiran',
      location: 'Kotak Warna Bilah Atas (Pemilih Warna) · Panel Palet Tertambat',
      body: 'Ambil, padukan, dan arsir karya piksel secara efisien dengan beragam model warna, seret-isi langsung ke kanvas, serta generator ramp bayangan/sorotan.',
      items: [
        'Tampilan Pemilih Warna: Beralih antara Roda Warna, penggeser HSV, HSL, RGB, input Hex presisi, Riwayat Warna Terkini, serta penunjuk Kecocokan Palet terdekat.',
        'Seret-untuk-Isi Warna: Seret kotak warna Aktif atau Sebelumnya dari Bilah Atas (atau kotak palet) langsung ke kanvas untuk langsung mengisi area target.',
        'Mode Arsiran & Generator Gradien: Buka bagian Arsiran di Panel Palet untuk memindahkan kuas ke mode Mati, Terangkan, atau Gelapkan mengikuti ramp aktif, atau buat gradien RGB/HSV Dalam/Luar di antara dua warna.',
        'Penempatan Padat vs Bebas & Kunci Palet: Tampilkan kotak warna rapat pada mode Padat (Packed) atau kelompokkan bebas dalam kolom tetap pada mode Bebas (Anywhere), lalu Kunci Palet untuk mencegah perubahan tak sengaja.',
      ],
      steps: [
        'Pilih warna bayangan dan sorotan di Panel Palet, lalu jalankan Generator Gradien (mode HSV sangat bagus untuk geseran rona alami).',
        'Setel Mode Arsiran ke Gelapkan pada Kuas untuk melukis bayangan mengikuti ramp Anda tanpa perlu bolak-balik memilih warna.',
        'Alihkan tata letak Palet ke Bebas saat mengelompokkan warna per objek (Kulit, Baju Zirah, Daun) lalu aktifkan Kunci Palet setelah ramp mantap.',
      ],
      tip: 'Di Pemilih Warna atau Alat tambahan → Penolong Warna, buat variasi gelap/terang dengan pergeseran rona alih-alih sekadar mencampur hitam/putih agar warna tetap hidup.',
    },
    {
      heading: 'Impor Lospec, Ekstraksi Palet, Urutkan & Reduksi',
      location: 'Menu Panel Palet · Prasetel Dokumen Baru · Aksi Ekspor/Impor',
      body: 'Unduh palet komunitas memakai slug, ekstrak warna dari gambar atau lapisan yang ada, dan rampingkan jumlah warna secara otomatis.',
      items: [
        'Ambil Langsung dari Lospec: Masukkan slug palet Lospec pada Panel Palet atau dialog Dokumen Baru untuk memuat daftar hex resminya.',
        'Impor & Ekstraksi: Impor palet dari .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, gambar PNG/JPG, Karya aktif, atau hanya dari Seleksi aktif.',
        'Urutkan, Reduksi & Bersihkan: Urutkan warna berdasarkan 8 atribut (Rona, Saturasi, Kecerahan/Luminansi, Merah, Hijau, Biru, Alfa, Pemakaian), gunakan penggeser Reduksi untuk kuantisasi warna, atau Hapus Warna Tak Terpakai, lalu ekspor kembali ke .hex, .gpl, .pal, atau PNG Palet.',
      ],
      steps: [
        'Buka menu Panel Palet, pilih Impor dari Lospec, lalu ketik slug seperti "endesga-32" atau "resurrect-64".',
        'Atau buka referensi PNG, pilih Ekstrak → Dari Seleksi, lalu jalankan Hapus Tak Terpakai dan Urutkan per Rona + Luminansi untuk membentuk palet rapi.',
      ],
      tip: 'Gabungkan Petakan Ulang Warna (Color Remap di Alat tambahan) bersama palet Lospec untuk mewarnai ulang otomatis sprite RGBA penuh agar sesuai palet retro target.',
    },
  ],
  export: [
    {
      heading: 'Gambar Statis & Sprite Sheet (Dengan Metadata Mesin Gim)',
      location: 'Bilah Atas → Studio Ekspor (Tab Gambar & Sprite Sheet)',
      body: 'Hasilkan ekspor piksel tetangga-terdekat yang tajam pada skala bilangan bulat persis bersama sprite sheet terstruktur siap pakai untuk PXLB, Aseprite, Unity, atau Godot.',
      items: [
        'Tab Gambar: Ekspor PNG, Indexed PLTE PNG (PNG terindeks warna asli pada mode Indexed), BMP, atau JPEG berskala 1×–16×. Saring dengan Pangkas tepi transparan, Khusus Seleksi, Ekspor Lapisan Aktif Saja PNG, Ekspor Semua Bingkai sebagai ZIP, atau beri Watermark kustom.',
        'Tab Sprite Sheet: Pilih tata letak Strip Horizontal, Strip Vertikal, Kisi tetap, atau Atlas Padat (Packed) dengan bantalan luar, jarak antarbingkai, skala 1×–8×, dan metadata JSON format PXLB, Aseprite, Unity, atau Godot.',
        'Pemotong Impor Sprite Sheet: Impor PNG sprite sheet eksternal dengan ukuran sel 4–256px yang dapat diatur untuk memotong bingkai menjadi animasi PXLB baru.',
      ],
      steps: [
        'Buka Studio Ekspor → Gambar untuk merender PNG pamer berskala 4× atau 8×, lalu centang Pangkas bila ingin batas ketat mengikuti sprite.',
        'Pindah ke tab Sprite Sheet, pilih tata letak Packed atau Grid dengan padding 1–2px guna mencegah kebocoran tekstur, pilih format JSON Unity atau Godot, lalu unduh PNG + JSON.',
      ],
      tip: 'Gunakan Indexed PLTE PNG saat menargetkan pipeline perangkat keras retro atau membutuhkan berkas super ringan yang menjaga slot palet asli.',
    },
    {
      heading: 'Animasi, Rentang Tag & Rekaman Timelapse (.pxtl)',
      location: 'Studio Ekspor (Tab Animasi & Timelapse) · Pengaturan → Penyimpanan & Cadangan',
      body: 'Bagikan sprite animasi berulang atau video proses melukis berkecepatan tinggi yang direkam otomatis per goresan kuas.',
      items: [
        'Tab Animasi: Ekspor GIF berulang (GIF89a), APNG 32-bit lossless, atau video MOV lossless berskala 1×–8×; batasi ekspor ke rentang bingkai atau Tag Bingkai tertentu dan pilih arah putar (Maju, Mundur, Ping-Pong).',
        'Rekaman Timelapse (.pxtl): Merekam goresan penyuntingan secara berkelanjutan di latar belakang saat diaktifkan di Pengaturan → Penyimpanan & Cadangan.',
        'Ekspor Timelapse: Render sesi .pxtl menjadi MOV, APNG, atau GIF 24fps dengan prasetel kecepatan putar dan skala bulat, atau ekspor/impor arsip mentah .pxtl itu sendiri.',
      ],
      steps: [
        'Buka Studio Ekspor → Animasi, pilih GIF atau APNG, tentukan Tag Bingkai (misalnya "Run") dan skala 4× agar media sosial menampilkan piksel tajam tanpa buram.',
        'Buka tab Timelapse setelah karya selesai, atur pengali kecepatan agar pas berulang, lalu ekspor MOV/GIF bersama arsip sesi .pxtl.',
      ],
      tip: 'APNG mempertahankan transparansi alfa 8-bit penuh tanpa pinggiran bergerigi 1-bit atau batas 256 warna per bingkai milik GIF.',
    },
    {
      heading: 'ZIP Siap Gim, Berkas Proyek, Format Tukar & Cadangan / Google Drive',
      location: 'Studio Ekspor → Tab Cadangan / Proyek · Simpan Bilah Atas · Galeri · Pengaturan → Penyimpanan & Cadangan',
      body: 'Kirim paket ZIP terstruktur siap mesin gim, tukar format proyek berlapis lintas editor desktop, dan lindungi karya dengan pemulihan lokal serta Google Drive.',
      items: [
        'Paket Aset Siap Gim (.zip): Ekspor satu klik berisi manifes export.json, sprite sheet PNG + JSON terkomposit, palet .hex, lembar PNG tileset + .tsx Tiled, peta Tiled .tmj, serta model 3D .glb (jika voxel volumetrik tersedia) dalam folder relatif rapi.',
        'Proyek PXLB (.pxlb.json) & Galeri: Setiap tombol Simpan memperbarui Galeri lokal (mendukung Folder, Statistik Karya [i], Sampah pemulihan 3 hari, serta tautan langsung URL). Ekspor .pxlb.json untuk snapshot utuh berisi lapisan, cel, tag, tilemap, dan data 3D Enam Sisi.',
        'Interoperabilitas Editor Piksel: Impor dan ekspor proyek biner .px, animasi .aseprite / .ase (menjaga lapisan, tag, palet, dan chunk tilemap), serta berkas berlapis .psd.',
        'Cadangan Otomatis & Sinkronisasi Google Drive: Aktifkan Simpan Otomatis dan Cadangan Otomatis berversi di IndexedDB dengan pemulihan satu klik di Pengaturan → Penyimpanan & Cadangan, atau hubungkan Google Drive untuk sinkronisasi lintas perangkat beserta penyelesaian konflik.',
      ],
      steps: [
        'Tekan Simpan di Bilah Atas secara berkala untuk memperbarui karya di Galeri dan memicu titik cadangan otomatis.',
        'Buka Studio Ekspor → Cadangan / Proyek lalu klik Unduh ZIP Siap Gim untuk membungkus sprite, palet, tileset/tilemap, dan model 3D .glb opsional dalam satu arsip.',
        'Untuk berkolaborasi dengan pengguna editor lain, ekspor .aseprite, .psd, atau .px selain .pxlb.json, atau aktifkan sinkronisasi Google Drive di Pengaturan → Penyimpanan & Cadangan.',
      ],
      tip: 'Karya yang dihapus tetap tersimpan di Sampah Galeri selama 3 hari sebelum terhapus permanen—buka Sampah di Galeri untuk memulihkannya.',
    },
  ],
  themes: [
    {
      heading: 'Prasetel Bawaan, 12 Token Warna & Aset Kustom',
      location: 'Pengaturan → Tampilan → Tema & Ikon Kustom & Font',
      body: 'Ubah tampilan seluruh panel, sorotan bevel, latar viewport, ikon, dan font UI PXLB Studio secara langsung.',
      items: [
        'Prasetel & Editor 12-Token Langsung: Pilih PXLB Dark, PXLB Classic Gray, Dark Citrus, atau pindah ke Kustom untuk menyetel bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk, dan focus dengan pratinjau langsung.',
        'Paket Ikon PNG Kustom: Ganti ikon PNG HUD/alat satuan lewat kisi ikon yang bisa dicari, unggah kumpulan PNG/ZIP, atau periksa slot yang belum diganti tanpa meninggalkan Pengaturan.',
        'Font UI Kustom (.ttf): Muat berkas font TrueType (.ttf) langsung untuk UI (mendukung direktori Custom/font/ serta folder warisan Pixquare/themes/Custom/ di dalam arsip tema).',
      ],
      steps: [
        'Buka Pengaturan → Tampilan dan pilih prasetel awal (misalnya PXLB Dark), lalu ubah token accent, viewport, dan bevelHi hingga kontras terasa nyaman.',
        'Gulir ke Ikon & Font Kustom untuk mengunggah font piksel .ttf atau memasang ikon PNG pengganti dari folder lokal Anda.',
      ],
      tip: 'Pastikan kontras antara token panel, border, text, dan muted tetap kuat agar garis kisi linimasa tipis dan bingkai alat aktif mudah terlihat.',
    },
    {
      heading: 'Pengunduh Tema Komunitas & Penuh vs Warna Saja',
      location: 'Pengaturan → Tampilan → Tema komunitas',
      body: 'Jelajahi tema komunitas pilihan secara daring maupun luring, impor paket tema .zip pihak ketiga, dan ganti gaya dengan aman.',
      items: [
        'Katalog & Impor .zip: Saring Tema Komunitas lewat pencarian, lihat lencana isi aset (Warna, Ikon, Font) serta skema gelap/terang, atau klik Impor .zip... untuk memasang arsip lokal.',
        'Terapkan vs Warna Saja: Klik Terapkan untuk memasang bundel lengkap (warna + ikon kustom + font UI), atau pilih Warna saja untuk mengadopsi palet warna tanpa mengubah ikon dan font Anda.',
        'Kelola Paket Terunduh: Beralih antar tema Terunduh atau Hapus paket yang tidak lagi diperlukan.',
      ],
      steps: [
        'Pada Pengaturan → Tampilan → Tema komunitas, klik Unduh pada tema pilihan Anda di tab Katalog.',
        'Pindah ke tab Terunduh lalu klik Terapkan (untuk tampilan penuh) atau Warna saja (jika tetap ingin memakai ikon bawaan PXLB).',
      ],
      tip: 'Ingin menguji zip tema lokal? Klik Impor .zip... langsung—arsip tidak valid yang tidak memiliki theme.json atau colors.json akan ditolak aman tanpa merusak ruang kerja aktif.',
    },
    {
      heading: 'Mengemas & Mengirim Tema Sendiri (Bundel .zip)',
      location: 'Pengaturan → Tampilan → Tema komunitas → Kemas & bagikan tema',
      body: 'Kemas warna aktif Anda beserta ikon kustom dan font .ttf opsional menjadi berkas <id>-theme.zip tervalidasi yang siap dibagikan ke komunitas.',
      items: [
        'Formulir Manifes & Validasi Langsung: Isi Nama Tema, Slug ID Tema kebab-case, Penulis, Versi SemVer (mis. 1.0.0), dan Deskripsi; pilih apakah Ikon Kustom dan Font UI yang termuat ikut disertakan.',
        'Pemeriksaan Batas Ukuran Otomatis: Pengemas memeriksa kelengkapan kolom wajib serta memastikan ukuran arsip tidak melebihi batas 8 MiB sebelum ekspor.',
        'Ekspor, Simpan Lokal & Kanal Pengiriman: Unduh <id>-theme.zip, Simpan ke Terunduh untuk diuji langsung di katalog lokal, Salin manifes theme.json, atau kirim melalui support@pxlb.fun / https://pxlb.fun.',
      ],
      steps: [
        'Matangkan 12 token warna serta ikon/font kustom Anda di Pengaturan → Tampilan.',
        'Buka panel "Kemas & bagikan tema", lengkapi Nama Tema, Slug ID valid, Penulis, dan Versi (seperti 1.0.0), dan pastikan indikator status menunjukkan Siap.',
        'Klik "Simpan ke Terunduh" untuk meninjau paket secara langsung, lalu klik "Unduh bundel .zip" untuk menyimpan <id>-theme.zip.',
      ],
      tip: 'Bila bundel melebihi 8 MiB karena ikon beresolusi besar atau font sangat berat, lepas centang aset opsional atau optimalkan ikon menjadi PNG 16×16 / 24×24.',
    },
  ],
  shortcuts: [
    {
      heading: 'Pintasan Bawaan Alat, Sunting & Navigasi',
      location: 'Kanvas · Referensi Pintasan Kibor (?) · Pengaturan → Pintasan',
      body: 'Seluruh alat utama, perintah sunting, aksi tumpukan lapisan, dan kendali pemutaran memakai pintasan konsisten lintas platform (Mod = Ctrl di Windows/Linux atau ⌘ di macOS).',
      items: [
        'Alat: B (Kuas), E (Penghapus), L (Garis), R (Bentuk), S (Seleksi), G (Isi Warna), I (Pipet), M atau V (Geser), H (Tangan / Geser Kanvas). Tahan Spasi (Space) kapan saja di kanvas untuk menggeser kanvas sementara.',
        'Sunting & Seleksi: Mod+Z (Urungkan), Mod+Y atau Ctrl/⌘+Shift+Z (Ulangi), Mod+A (Pilih Semua), Mod+C (Salin), Mod+X (Potong), Mod+V (Tempel), Mod+T (Transformasi Bebas), Delete/Backspace (Hapus Seleksi).',
        'Kuas & Tampilan: [ / ] (Perkecil / Perbesar Kuas), Q (Menu Aksi Cepat), Tab (Mode Tanpa-UI), Mod+0 (Paskan Kanvas ke Layar), ? (Buka Referensi Pintasan Kibor).',
        'Pengubah Bentuk & Hamparan: Shift (Kunci rasio 1:1 / 45°), Alt (Putar di alat Bentuk), Enter (Terapkan Kurva/Poli-Garis/Transformasi), Escape (Batalkan hamparan atau dialog aktif).',
      ],
      steps: [
        'Tekan ? kapan saja di kanvas (atau klik tombol Pintasan kibor pada panduan ini) untuk membuka daftar pintasan langsung sesuai kustomisasi Anda.',
        'Gunakan Spasi + seret untuk meluncur di kanvas yang diperbesar dan [ / ] untuk mengubah ukuran kuas tanpa menggeser kursor dari piksel.',
      ],
      tip: 'Spasi berfungsi menahan Geser Kanvas sementara—tombol Putar/Jeda animasi bawaannya adalah P, bukan Spasi.',
    },
    {
      heading: 'Pintasan Lapisan & Pemutaran Linimasa',
      location: 'Panel Linimasa · Pengaturan → Pintasan (Kategori Lapisan & Linimasa)',
      body: 'Berpindah lapisan dan bingkai secara cepat dengan tombol tunggal linimasa serta pengubah Shift/Alt untuk tumpukan lapisan.',
      items: [
        'Lapisan: Shift+N (Lapisan Baru), Shift+D (Duplikat Lapisan), Shift+M (Gabung ke Bawah), Shift+V (Ubah Visibilitas), Alt+↑ (Pilih Lapisan Atas), Alt+↓ (Pilih Lapisan Bawah).',
        'Navigasi Linimasa & Pemutaran: Koma , (Bingkai Sebelumnya), Titik . (Bingkai Berikutnya), dan P (Putar / Jeda animasi).',
      ],
      steps: [
        'Tekan Alt+PanahAtas / Alt+PanahBawah untuk berpindah antara lapisan garis dan bayangan sembari melihat sorotan kilat lapisan.',
        'Langkahkan bingkai satu per satu memakai , dan . untuk mengecek lengkungan gerak, lalu tekan P untuk meninjau animasi waktu nyata.',
      ],
      tip: 'Saat hamparan alat aktif (Transformasi Bebas, Kurva Bezier, atau Poli-Garis) terbuka, tombol Enter menerapkan dan Escape membatalkan sebelum pintasan alat diproses.',
    },
    {
      heading: 'Penyesuaian Ulang Pintasan & Penanganan Bentrok',
      location: 'Pengaturan → Pintasan',
      body: 'Atur ulang 30 perintah yang dapat dikustomisasi agar sesuai kebiasaan tangan atau macropad eksternal Anda.',
      items: [
        'Rekam Tombol Interaktif: Klik baris aksi mana pun di Pengaturan → Pintasan lalu tekan kombinasi tombol yang diinginkan (tombol tunggal atau kombinasi Mod/Alt/Shift).',
        'Resolusi Konflik Otomatis: Menetapkan tombol yang sudah dipakai otomatis mengosongkan penetapan lama dan menyoroti pembaruan agar dua alat tidak saling bertabrakan.',
        'Kosongkan & Reset: Hapus penetapan satu pintasan atau kembalikan ke bawaan PXLB Studio kapan pun diperlukan.',
      ],
      steps: [
        'Buka Pengaturan → Pintasan (atau klik Pintasan kibor di bagian atas panduan ini lalu buka tab Pintasan).',
        'Pilih perintah yang ingin diubah (misalnya Putar/Jeda atau Pipet) lalu tekan kombinasi tombol baru Anda.',
        'Kembali ke kanvas dan tekan ? untuk memastikan pintasan baru muncul pada tabel referensi langsung.',
      ],
      tip: 'Tombol struktural kanvas (Spasi geser, Shift kunci proporsi, Enter terapkan, Escape batal, Delete bersihkan) tetap dipesan agar kendali dialog dan kanvas selalu andal.',
    },
  ],
  workflows3d: [
    {
      heading: '2D Klasik Utama & Pengalihan Mode 2D / 3D di Bilah Atas',
      location: 'Pengalih Bilah Atas (2D / 3D) · Bilah Sub-Tampilan (Sisi 2D / Tampilan 3D) · Panel Kanvas',
      body: 'PXLB Studio selalu mempertahankan editor sprite, tileset, dan tilemap 2D Klasik sebagai mode utama, sembari menyediakan ruang kerja Pixel-ke-3D Enam Sisi aditif dalam ProjectDocument yang sama.',
      items: [
        'Kontrol Flag Fitur: Pengalih 2D ↔ 3D di Bilah Atas dan ekspor .glb hanya tampil saat NEXT_PUBLIC_PXLB_3D_ENABLED aktif dan tetap tersembunyi rapi pada build 2D murni.',
        'Masuk 2D Non-Destruktif: Beralih ke 3D menawarkan penyalinan tampilan depan 2D Klasik (maksimal 256px per sumbu) ke sisi volumetrik Depan (+Z) sambil menjaga lapisan 2D dan model volumetrik tetap terpisah.',
        'Dimensi Volume & Peta Jaring: Atur Lebar × Tinggi × Kedalaman hingga 256px dan pilih langsung 6 sisi ortografis (Depan +Z, Belakang -Z, Kanan +X, Kiri -X, Atas +Y, Bawah -Y) dari Panel Kanvas.',
      ],
      steps: [
        'Gambar piksel tampak depan dasar Anda dengan rapi pada tampilan 2D Klasik.',
        'Klik 3D di pengalih Bilah Atas lalu konfirmasi penyalinan sisi Depan (+Z) ke mode Volumetrik 6-Sisi.',
        'Berpindah antara Sisi 2D (untuk melukis tampilan ortografis) dan Tampilan 3D (untuk memeriksa dan memutar voxel) lewat bilah ruang kerja 3D.',
      ],
      tip: 'Keluar dari mode 3D atau kembali ke 2D tetap menyimpan data volumetrik 6-sisi Anda di `.pxlb.json` tanpa mengubah komposisi 2D Klasik.',
    },
    {
      heading: 'Enam Sisi Ortografis, Asal Sisi, Kulit Bawang Lintas-Sisi & Pencerminan',
      location: 'Bilah Pengalih 6-Sisi · Panel Kanvas Volumetrik · Popover Kulit Bawang',
      body: 'Bentuk proporsi piksel multi-pandangan sejati pada enam sumbu ortografis memakai lencana asal sisi, pencerminan sisi berlawanan, dan panduan pelurusan khusus editor.',
      items: [
        'Asal Sisi & Aksi Sisi: Setiap sisi melacak status Digambar, Cermin otomatis, atau Kosong; atur Tampak per sisi, Cerminkan sisi berlawanan, Wujudkan (Materialize) cermin otomatis menjadi piksel yang dapat diedit, atau Bersihkan sisi.',
        'Kulit Bawang Lintas-Sisi & Panduan Pelurusan: Proyeksikan siluet transparan dari sisi bersebelahan atau berlawanan (prasetel Mati, Bersebelahan, Berlawanan, Semua) dengan Opasitas dan Panduan Pelurusan—hanya alat bantu visual yang tidak pernah diekspor.',
        'Simetri & Kulit Alfa: Aktifkan Cerminkan sisi berlawanan yang kosong secara otomatis dan Pertahankan transparan untuk menjaga voxel semi-transparan.',
      ],
      steps: [
        'Lukis siluet depan di Depan (+Z), lalu pilih Kanan (+X) atau Atas (+Y) pada Bilah Pengalih 6-Sisi.',
        'Buka opsi Kulit Bawang, pilih prasetel Bersebelahan atau Semua, lalu sejajarkan garis tinggi dan kedalaman terhadap bayangan tepi proyeksi.',
        'Klik Wujudkan pada sisi cermin otomatis kapan pun Anda ingin menambah detail belakang atau samping yang asimetris.',
      ],
      tip: 'Kulit Bawang Lintas-Sisi dan Panduan Pelurusan hanya hamparan tampilan editor—keduanya tidak pernah masuk ke rekonstruksi voxel atau ekspor `.glb`.',
    },
    {
      heading: 'Algoritma Rekonstruksi, Sinkronisasi Eksplisit & Ekspor 3D GLB',
      location: 'Kontrol Sisi Volumetrik 3D · Bilah Viewport 3D · Studio Ekspor → Model 3D (.glb)',
      body: 'Rekonstruksi model voxel greedy-meshed memakai Visual Hull atau Ukir & Isi dengan kendali status sinkronisasi eksplisit, inspeksi orbit 360°, serta ekspor biner .glb.',
      items: [
        'Algoritma & Pengisian Interior: Pilih Visual Hull (irisan siluet ortografis) atau Ukir & Isi (Carve & Fill), dipadukan dengan mode isi Rongga (Hollow), Padat (Solid), atau Kulit (Shell dengan ketebalan dapat diatur).',
        'Aturan Prioritas Warna: Tentukan warna perpotongan beberapa sisi memakai Permukaan terdekat, Rata-rata terlihat, Prioritas sumbu, atau Prioritas depan.',
        'Kontrak Sinkronisasi Rekonstruksi 3D Eksplisit: Pantau indikator status sinkronisasi (Kosong, Tersinkron, 2D menunggu, 3D lebih baru, Berbeda) dan klik Rekonstruksi 3D untuk membangun ulang geometri voxel secara bersih dari sisi 2D.',
        'Inspeksi 3D & Ekspor GLB (.glb): Putar 360°, loncat ke sudut Kanan/Kiri/Bawah, Putar 90°, nyalakan Sumbu/Model, lalu ekspor berkas biner .glb dari Studio Ekspor → Model 3D (.glb) atau di dalam paket ZIP Siap Gim.',
      ],
      steps: [
        'Pilih Visual Hull atau Ukir & Isi, tentukan isi Rongga/Padat/Kulit serta aturan Prioritas Warna pada kontrol Volumetrik 3D.',
        'Klik Rekonstruksi 3D setiap kali lencana status menampilkan 2D menunggu agar mesh voxel mencerminkan suntingan sisi terbaru.',
        'Periksa seluruh sisi dengan orbit 360° dan tombol sudut Kanan/Kiri/Bawah, lalu ekspor .glb via Studio Ekspor → Model 3D (.glb) (atau Unduh ZIP Siap Gim) untuk Godot, Unity, atau Blender.',
      ],
      tip: 'Lukis minimal satu sisi ortografis dengan piksel buram lalu jalankan Rekonstruksi 3D sebelum mengekspor .glb agar model memiliki voxel aktif.',
    },
  ],
}
