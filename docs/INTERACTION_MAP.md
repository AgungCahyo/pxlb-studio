# INTERACTION_MAP.md
**Proyek:** PXLB Studio Next · **Fase:** 1 · **Subjek:** Pixquare
**Tanggal riset:** 27 November 2026 · **Pendamping:** WORKSPACE_TEARDOWN.md, UI_COMPONENT_INVENTORY.md

Peta interaksi menurut **input**, lalu **objek**, lalu **hubungan antarpanel**. Tidak ada gambar/video yang dilihat, sehingga yang terpetakan adalah apa yang **tertulis**. Hal yang mungkin ada tetapi tidak ditulis ditandai `U`, bukan dianggap tidak ada.

Kode: `V` VERIFIED · `I` INFERRED · `U` UNKNOWN · `P` PXLB PROPOSAL. Sumber: `D` (dokumentasi), `S` (listing/situs).

---

## 1. Peta gestur kanvas (input sentuh)

| Gestur | Aksi | Dapat dikonfigurasi | Status | Sumber |
|---|---|---|---|---|
| Dua jari geser | Pan kanvas | – | V | D05 |
| Satu jari geser | Pan kanvas | Opsi (tidak bisa bersamaan dengan swipe navigasi frame) | V | D19 |
| Pinch | Zoom | Snap ke kelipatan 100% (opsi) | V | D05, D18 |
| Pinch cepat | Fit kanvas ke layar | Opsi (Quick pinch) | V | D05, D18 |
| Putar dua jari | Rotasi kanvas | Opsi; snap 0/90/180/270 | V | D05, D18 |
| Tap dua jari | Undo | Dapat dimatikan | V | D05, D17 |
| Tahan dua jari | Undo cepat (rapid) | Laju dapat diatur | V | D05, D19 |
| Tap tiga jari | Redo | Dapat dimatikan | V | D05, D17 |
| Tahan tiga jari | Redo cepat | Laju dapat diatur | V | D05, D19 |
| Double-tap satu jari | Selesaikan tool saat ini | – | V | D05 |
| Tap empat jari | Mode tanpa UI | – | V | D05 |
| Geser tiga jari (atas/bawah; kiri/kanan) | Ukuran; opasitas | Opsi | V | D05, D19 |
| Swipe kiri | Frame berikutnya | Opsi (Swipe navigation) | V | D05, D19 |
| Swipe kiri/kanan/atas/bawah (jari, saat "Only draw with pencil") | Frame (kiri-kanan) dan layer (atas-bawah) | Opsi | V | D19 |
| Long press satu titik (jari atau pencil) | Quick eyedropper | Aktivasi jari/pencil, waktu, jarak toleransi | V | D05, D19 |
| Tap satu jari di kanvas saat menggambar | Brush/eraser: mode garis; Line: perfect angle; Shape: perfect ratio | Opsi (Quick shape) | V | D19 |
| Tahan diam saat menggambar (pointer tidak bergerak) | Brush/eraser: stabilisasi; Line: poly-line; Shape: toggle filled | Opsi; per tool | V | D19 |
| Tap pada konten layer | Pilih layer tersebut | Opsi (Quick layer selection) | V | D19 |
| Seret kotak warna ke kanvas | Bucket fill (color drop) | – | V | D05 |
| Seret warna dari palet ke kanvas (setelah long-press) | Bucket fill | – | V | D05 |
| Tahan tombol Preview | Zoom 100% sementara; lepas = kembali | – | V | D05 |
| Seret sisi pada slider ukuran | Papan semua ukuran | – | V | D05 |
| Tahan kotak di antara slider | Eyedropper (atau tool lain yang ditetapkan) sementara | Tool dapat dipilih | V | D05 |
| Seret segitiga di sudut panel | Ubah ukuran panel | – | V | D05 |

**Catatan:** tabel di atas menunjukkan konflik gestur yang dokumentasi akui sendiri. Satu jari pan versus swipe navigasi frame tidak bisa aktif bersamaan `[D19]`. Pencegahan sentuhan yang tidak disengaja ditangani lewat opsi "Only draw with pencil" `[D19]`; detail aturan telapak tangan/stylus: `U`.

## 2. Peta Apple Pencil dan stylus

| Input | Aksi | Status | Sumber |
|---|---|---|---|
| Double-tap pencil | Mengikuti pengaturan sistem pencil | V | D05 |
| Double-tap pencil pada kanvas | Memilih grid kanvas | V | D05 |
| Squeeze (Apple Pencil Pro) | Menu cepat dalam dua mode: kustomisasi tool, atau palet warna | V | D05 |
| Squeeze lalu tahan, hover ke tombol, lepas | Memilih item menu tanpa tap | V | D05 |
| Hover pencil | Pratinjau piksel sebelum diterapkan; kursor titik opsional | V | D18 |
| Long press pencil | Quick eyedropper | V | D19 |
| Tekanan | Pressure sensitivity pada brush dan eraser | V | S03 |
| Penolakan sentuhan (touch rejection) | Dinyatakan di listing | V (klaim), mekanisme U | S03 |
| Kemiringan (tilt), azimuth, jarak hover | Tidak disebut | U | – |

## 3. Peta input keyboard dan pointer

- Pixquare mendukung shortcut keyboard yang **dapat dikustomisasi penuh**; daftar ada di Settings/Keyboard `V [D34]`. Isi daftar: `U` (halaman hanya berisi satu paragraf).
- Changelog menyebut shortcut untuk: onion skin, stabilizer, alpha-lock, shading, selection modes, tiled mode toggle-all, mode line/shape, dan aksi squeeze `V [S03]`. Tombol Esc dapat kembali ke Gallery (perbaikan "Undesirable Esc key press" di 2.67.3) `V`.
- Input mouse/trackpad: tidak ada bagian khusus di dokumentasi → `U`. Kemungkinan ditangani oleh sistem pada Mac/iPad; `I` saja.

## 4. Peta tindakan pada objek

### 4.1 Layer `[D32, D31]`
| Tindakan | Cara | Status |
|---|---|---|
| Pilih | Ketuk | V |
| Multi-seleksi | Tombol Select → ketuk bergantian; Done untuk keluar | V |
| Menu kontekstual | Ketuk layer terpilih sekali lagi; otomatis bila >1 terpilih | V |
| Susun ulang | Pilih → long-press → drag; indikator tujuan | V |
| Copy/Cut | Long-press+drag nama layer → jatuhkan ke kotak Copy atau Cut | V |
| Visibilitas | Ketuk mata (satu; semua terpilih; semua di baris atas) | V |
| Lock | Sama seperti visibilitas, ikon kunci; kunci grup menurunkan ke semua anak | V |
| Hapus | Pilih → tombol hapus → konfirmasi | V |
| Rename/Opasitas/Warna/Blend | Menu kontekstual → Properties | V |
| Alpha lock | Menu kontekstual; ikon kunci di samping nama dapat diketuk untuk membuka | V |
| Masking | Menu kontekstual → Masking → jenis; memilih lagi pada layer mask = melepas | V |
| Merge | Menu kontekstual (≥2 terpilih, atau 1 terpilih bila punya mask) | V |
| Tambah layer | Ditempatkan di atas layer terpilih; bila banyak terpilih: satu di atas masing-masing; bila grup terpilih: di bagian atas anak grup | V |

### 4.2 Frame `[D33]`
| Tindakan | Cara | Status |
|---|---|---|
| Pilih | Ketuk nomor frame | V |
| Multi-seleksi / rentang | Tombol Select; drag-and-drop pada mode multi memilih rentang | V |
| Navigasi | Tombol awal/sebelumnya/Play/next/akhir; scrub dengan menggeser tombol | V |
| Tambah | Frame kosong setelah tiap frame terpilih; duplikat ditaruh setelah frame terpilih terakhir | V |
| Durasi | Menu kontekstual → Duration; dapat diubah lewat FPS; seret teks nilai | V |
| Tag | Pilih awal dan akhir → Tag di menu kontekstual → nama, warna | V |
| Copy/Cut | Long-press+drag nomor frame → kotak Copy/Cut | V |
| Navigasi looping | Opsi di Settings → Animation | V |

### 4.3 File di Gallery `[D24, D25]`
Long-press atau swipe kanan → menu 9 aksi; sama untuk memilih banyak; long-press+drag untuk memindahkan ke folder; Paste muncul setelah Copy/Cut. `V`.

### 4.4 Tile `[D10]` (ringkas; detail Fase 6)
Pilih tile (ketuk); multi-pilih (kotak di sebelah More); long-press+drag untuk reorder (mode Move/Swap); tahan tombol tileset = sembunyikan grid sementara. `V`.

### 4.5 Reference images dan color pick `[D23]`
Long-press+drag di atas gambar referensi untuk mengambil warna; ketuk gambar aktif memunculkan toolbar (minimize, drag memindah). `V`.

## 5. Respons UI terhadap perubahan tool

Hubungan **tool → UI yang berubah**, sejauh tertulis:

| Pemicu | Perubahan UI | Status | Sumber |
|---|---|---|---|
| Memilih tool brush/eraser/line/shape | Slider ukuran dan opasitas relevan; opsi tool | V | D04, D06 |
| Brush/line/shape dengan opasitas 0 | Bertindak sebagai penghapus | V | D05 |
| Memilih layer tilemap | Fitur tileset menjadi tersedia | V | D10 |
| Memilih >1 layer | Menu kontekstual layer terbuka sendiri | V | D32 |
| Memilih ≥2 frame | Menu kontekstual frame terbuka sendiri | V | D33 |
| Memilih rentang frame awal-akhir | Tombol Tag muncul di menu | V | D33 |
| Seleksi aktif + tool Move | Move memindahkan konten terpilih; tanpa seleksi, memindah satu tile | V | D10 |
| Seleksi aktif + ekspor dari Settings | Opsi "only selected area" | V | D13 |
| Eyedropper dipicu cepat | Setelahnya kembali ke tool gambar terakhir (opsi) | V | D19 |
| Auto-save mati | Tombol Save tampil di workspace | V | D04, D17 |
| Left-hand mode aktif | Layout dan menu kontekstual pindah sisi; bar info terbalik | V | D04, D21, S03 |
| Dock timeline berubah ke kiri/kanan | Opsi lebar penuh tidak tersedia | V | D17 |
| Batas memori cel tercapai | Tombol tambah layer/frame menjadi abu-abu | V | D12 |
| Ubah tool di tengah operasi, mis. "hasil sebelum diterapkan" | Tool shape/text/move memiliki langkah "finish" (double-tap satu jari selesaikan tool) | I | D05 |

Apa yang berubah pada panel opsi tool secara visual dan mana yang bersifat modal: `U` (bergantung pada halaman Tools, Fase 2).

## 6. Hubungan antarpanel

```
                       ┌──────────────┐
  Palet ◄──── sinkron ───► Color picker utama (riwayat, palette match)
    │                        │  │
    │ remap indeks (Indexed) │  └ drag knob → compact sticky di atas kanvas
    ▼                        │
 Kanvas ◄── bucket fill ◄─── kotak warna (drag) / palet (long-press + drag)
  ▲  ▲  │
  │  │  └──► Preview (tap = navigasi kanvas; sinkron pusat; loop animasi sendiri)
  │  └─────► Timeline/layer (tap konten = pilih layer; swipe = navigasi layer/frame)
  │
  └─ menu kontekstual ◄── state layer/frame/seleksi/tilemap
        │
        └─ clipboard menu (Copy/Cut) muncul bersama menu layer

 Symmetry ──► garis di atas kanvas; Liquify juga bekerja dengan garis symmetry (changelog 2.71.0)
 Guide line/Canvas grid ──► Snap (guide lebih tinggi prioritas daripada grid)
 Reference images ──► long-press+drag = color pick ke warna aktif
```

Bukti: D04, D05, D18, D19, D23, D31, D32, D33, D36, D37, S03 (2.71.0). Diagram sebagai bentuk adalah `I`; setiap hubungan memiliki bukti tertulis.

**Hubungan yang tidak terjelaskan `U`:** apakah memilih tool otomatis menutup panel lain, apakah dua panel melayang dapat saling bertumpuk, apakah menu kontekstual dan jendela tileset bisa muncul bersamaan.

## 7. Prinsip interaksi yang dapat disimpulkan (INFERRED)

Disusun dari seluruh bukti di atas; setiap butir `I` dan perlu diuji di fase berikutnya.

1. **Satu gestur, banyak makna menurut konteks.** Tap, tahan, double-tap, long-press dipakai ulang antar objek (layer, frame, tile, file). Contoh: "long-press lalu drag" = reorder/copy/cut/pindah di layer, frame, tile, dan file. Konsisten lintas objek.
2. **Konsistensi pola dua langkah untuk menu:** pilih → ketuk lagi → menu kontekstual (layer, frame, tag).
3. **Aksi cepat tanpa mengganti tool:** quick eyedropper, quick shape, color drop, tahan preview, slider quick tool, three-finger slide.
4. **Tiap perilaku adalah opsi:** hampir semua gestur dapat dimatikan atau dikonfigurasi, mengisyaratkan bahwa developer menghindari konflik dengan membiarkan pengguna memilih.
5. **Perangkat sebagai batasan, bukan fitur:** keyboard shortcut + gesture pad + joystick disediakan sebagai tiga lapis pengganti untuk "tidak ada keyboard" `[D04, D22]`.

## 8. Titik konflik dan risiko interaksi yang terdokumentasi

| Konflik | Dokumentasi | Resolusi menurut dokumentasi |
|---|---|---|
| Pan satu jari vs swipe navigasi frame | D19 | Tidak bisa aktif bersamaan |
| Jari vs telapak tangan saat menggambar | D19 | Opsi "Only draw with pencil" |
| Quick color picker (long press) vs awal goresan | D19 | Parameter "Allowable travel" dan waktu aktivasi |
| Guide line vs canvas grid saat snap | D19 | Guide line prioritas |
| Snap ke tepi kuas vs tengah | S03 (2.68.0) | Snap ke grid snap ke tepi kuas, bukan pusat |
| Undo/redo gestur dua/tiga jari vs gestur lain | D17 | Dapat dimatikan |
| Gestur tak terdokumentasi lain (mis. rotasi vs pinch ketika zoom) | – | U |

## 9. PXLB PROPOSAL (hipotesis untuk diuji, bukan keputusan)

- **P:** Pola "long-press+drag" yang seragam di layer/frame/tile/file adalah kandidat prinsip interaksi lintas-objek yang layak dipertahankan di PXLB. Padanan desktop (drag dengan mouse tanpa long-press, modifier key) perlu dirancang di Fase 9.
- **P:** Tiga lapis pengganti keyboard (shortcut, gesture pad, joystick) adalah solusi untuk keterbatasan iPad. PXLB harus menentukan apakah itu juga perlu di web touch (tablet, mobile) atau cukup satu mekanisme.
- **P:** "Quick shape" (tap/tahan sambil menggambar) berpotensi bertabrakan dengan gestur browser/sistem di web; konflik dengan gestur sistem harus dikaji di arsitektur input.
- **P:** Dokumentasi mengakui banyak konflik gestur dan menyelesaikannya dengan opsi. PXLB perlu memutuskan apakah akan **mengurangi** konflik lewat desain atau menyerahkannya ke pengguna lewat opsi; ini keputusan produk yang memengaruhi kompleksitas Settings.

## 10. Celah interaksi (untuk Fase 2–3 dan 9)

1. Daftar shortcut keyboard sebenarnya.
2. Perilaku multi-touch saat dua gestur bersaing (mis. pinch + rotate + pan).
3. Perilaku stylus: tilt, azimuth, rejection.
4. Interaksi mouse/trackpad (hover, scroll wheel, klik kanan).
5. Perilaku di iPhone (layar kecil): panel mana yang bisa tampil bersamaan.
6. Tata letak sebenarnya, bentuk visual dan animasi transisi.
7. Isi 6 video sematan di dokumentasi (selection, contextual menu, rearrangement, visibility, symmetry, color drop).
