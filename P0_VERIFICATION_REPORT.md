# P0 AUDIT VERIFICATION REPORT — PXLB STUDIO NEXT

**Auditor:** Independent Technical Auditor (Antigravity)  
**Date:** 27 November 2026  
**Scope:** In-depth technical verification of the three P0 findings raised in `INDEPENDENT_AUDIT_REPORT.md`:
1. Linked Cel Semantics (`packages/document/src/document.ts`)
2. RGBA8 → Indexed8 Quantization (`packages/engine/src/conversion.ts`)
3. Live Stroke Rendering (`apps/studio-web/src/App.tsx`)
**Audit Mode:** Strict READ-ONLY. No project files, configurations, or dependencies modified.

---

## Executive Summary of Findings

| Item | Focus Area | Initial Audit Claim | Investigation Result | Final Classification |
|---|---|---|---|---|
| **P0-1** | Linked Cel Semantics | Desynchronization & Broken COW on Source Cel Edit | Contract is Copy-On-Write (DEC-05). Editing child unlinks cleanly; editing source cel leaves stale child references pointing to the modified parent while desynchronized. | **CONFIRMED BUG** |
| **P0-2** | RGBA8 → Indexed8 Quantization | Palette Corruption & Pixel Output Alteration | Roundtrip RGBA pixel output and transparency are 100% correct. Duplicate `#000000` is intentional for `empty-index-0` (transparent index 0 vs opaque black index 1). In `paper-index-0`, it is a minor 1-slot capacity waste, not a pixel corruption bug. | **FALSE POSITIVE / DESIGN AMBIGUITY** |
| **P0-3** | Live Stroke Rendering | Zero Live Visual Feedback During Stroke | Empirical Playwright browser automation with Chrome proved pixels remain blank white `[255,255,255,255]` during mouse/touch drag and only pop in after `pointerup`/`touchEnd`. | **CONFIRMED BUG** |

---

## 1. Deep Dive: Linked Cel Semantics

### 1.1 Specification & Architectural Contracts

#### DEC-05 (`DECISION_LOG.md` & `DECISION_REVIEW.md`)
- **Mandate:** "Shared reference dengan copy-on-write. Perubahan pada linked cel harus konsisten, dapat diprediksi, dan bisa dibatalkan melalui history."
- **Rationale:** Option (b) (*shared reference + copy-on-write saat edit*) was explicitly chosen over live reference sharing specifically to prevent edits in one frame from accidentally mutating other frames.

#### Domain Model (`EDITOR_DOMAIN_MODEL.md`)
- Line 102: `readonly linkedFrom: Id | null // celId; cycle dilarang`
- Line 148: `3. Link graph: linkedFrom membentuk forest; edit pada linked cel memakai copy-on-write (DESIGN DECISION DEC-05). Tidak boleh ada cycle; unlink menghasilkan buffer baru.`
- Line 222: `Linked cel: edit cel A tidak mengubah cel B sampai di-unlink; undo mengembalikan link semula.`
- Lines 271–273:
  - "Linked cel menyimpan reference `PixelBuffer` yang sama dengan sumbernya dan menuliskan `linkedFrom = sourceCelId`."
  - "`setCelBuffer` meng-clone buffer baru, menulisnya ke cel target, dan menghapus `linkedFrom` target. Sumber serta linked cel lain tetap memegang buffer lama."
  - "`unlinkCel` meng-clone buffer bersama sebelum menghapus link, sehingga source tidak berubah."

### 1.2 Evaluation of Specific Architectural Questions

1. **Apakah linked cel merupakan shared live reference?**
   **TIDAK.** Berdasarkan DEC-05 dan `EDITOR_DOMAIN_MODEL.md`, linked cel di PXLB bukan live reference (seperti Aseprite linked cel di mana mutasi pada satu cel langsung mengubah cel lain). PXLB secara eksplisit menetapkan model **Copy-On-Write (COW)**: cels berbagi buffer yang sama secara read-only untuk efisiensi memori sampai terjadi operasi edit.

2. **Apakah `linkedFrom` hanya provenance (riwayat asal)?**
   **TIDAK.** `linkedFrom` adalah *active link invariant*:
   - Ketika cel anak diedit via `setCelBuffer`, sistem secara aktif menghapus link (`linkedFrom: null`). Jika `linkedFrom` hanya provenance riwayat, field ini tidak akan dihapus saat diedit.
   - `validateDocument` memvalidasi graph forest `linkedFrom` (tidak boleh ada cycle, layer harus sama, frame harus berbeda, shape buffer harus identik).

3. **Apa yang seharusnya terjadi ketika child cel diedit?**
   Cel anak meng-clone buffer baru secara independen, dan menghapus tautan (`linkedFrom = null`). Cel sumber tetap memegang buffer lama. Perilaku ini telah bekerja dengan benar pada implementasi saat ini.

4. **Apa yang seharusnya terjadi ketika source cel diedit?**
   Berdasarkan prinsip Copy-On-Write dan konsistensi graph:
   - Jika cel sumber A diedit dengan buffer baru, maka cel anak B yang tadinya berbagi buffer dengan A tidak lagi berbagi buffer yang sama.
   - Agar konsisten dengan kontrak `linkedFrom`, cel anak B harus secara otomatis di-unlink (`celB.linkedFrom = null`), ATAU jika link dianggap hierarkis, `validateDocument` harus menegakkan konsistensi status link.
   - **Kondisi aktual:** Cel sumber A mendapatkan buffer baru, tetapi cel anak B tetap memiliki `linkedFrom: celA.id`, padahal buffer keduanya kini berbeda (`celA.buffer !== celB.buffer`).

5. **Apakah implementasi sekarang melanggar kontrak?**
   **YA.** Implementasi melanggar kontrak invariant link: `linkedFrom` mengklaim Cel B terhubung ke Cel A, padahal buffernya sudah tidak identik dan Cel B tidak lagi merepresentasikan Cel A.

### 1.3 Minimal Reproduction & State Inspection

Diuji menggunakan modul `@pxlb/document` (`document.ts`):

```ts
const doc = createDocument({ width: 8, height: 8 })
const frame1Id = doc.activeFrameId
const layerId = doc.rootLayerIds[0]!

// 1. Buat Frame 2 dengan opsi link: true
const doc2 = duplicateFrame(doc, frame1Id, { link: true })
const frame2Id = doc2.activeFrameId

const celA = findCel(doc2, layerId, frame1Id)!
const celB = findCel(doc2, layerId, frame2Id)!
```

#### Kondisi 1: Sebelum Mutasi
```text
Cel A (Frame 1): id = pxlb_cel_A | linkedFrom = null
Cel B (Frame 2): id = pxlb_cel_B | linkedFrom = pxlb_cel_A
celA.buffer === celB.buffer: TRUE (Shared reference identik)
```

#### Kondisi 2: Mutasi pada Cel Anak (Cel B)
```ts
const docAfterChild = setCelBuffer(doc2, celB.id, newBufB)
```
```text
Cel A: id = pxlb_cel_A | linkedFrom = null | buffer = Buffer_Original
Cel B: id = pxlb_cel_B | linkedFrom = null | buffer = Buffer_B_New
celA.buffer === celB.buffer: FALSE
Validasi: Lolos (0 issue). Kedua cel sekarang independen (COW sukses).
```

#### Kondisi 3: Mutasi pada Cel Sumber (Cel A)
```ts
const docAfterSource = setCelBuffer(doc2, celA.id, newBufA)
```
```text
Cel A: id = pxlb_cel_A | linkedFrom = null       | buffer = Buffer_A_New
Cel B: id = pxlb_cel_B | linkedFrom = pxlb_cel_A | buffer = Buffer_Original
celA.buffer === celB.buffer: FALSE
celB.buffer berubah?: FALSE (Tetap memegang buffer lama)
celB.linkedFrom masih pxlb_cel_A?: TRUE (Link usang/stale)
Validasi: Lolos (0 issue) -> validateDocument tidak mendeteksi desinkronisasi ini!
```

---

## 2. Deep Dive: RGBA8 → Indexed8 Quantization

### 2.1 Specification & Architectural Contracts

#### `DRAWING_ENGINE_SPEC.md` & `conversion.ts`
- **Indexed Transparency Policy:**
  - `empty-index-0`: Index 0 dicadangkan secara eksklusif untuk piksel transparan (`a: 0`).
  - `paper-index-0`: Digunakan untuk Base Layer di mana kanvas selalu opak (Paper). Piksel transparan atau parsial ditolak (`throw Error`).
- **Quantization Policy:**
  - `partialAlpha`: `'treat-as-opaque' | 'map-to-transparent-index'`.
  - Palet Indexed8 dibatasi maksimal 256 warna.

### 2.2 Hasil Pengujian Empiris Lengkap

Pengujian dilakukan terhadap seluruh kasus yang diminta:

```text
1. Opaque black only (empty-index-0):
   Input: 64 piksel [0, 0, 0, 255]
   Palette colors: ['#000000', '#000000']
   Pixel index: 1
   Roundtrip RGBA: [0, 0, 0, 255] (Opaque Black)

2. Transparent pixel only (empty-index-0):
   Input: 64 piksel [0, 0, 0, 0]
   Palette colors: ['#000000']
   Pixel index: 0
   Roundtrip RGBA: [0, 0, 0, 0] (Transparent)

3. Opaque black + Transparent pixel dalam satu buffer (empty-index-0):
   Input: Pixel 0 = [0, 0, 0, 0], Pixel 1 = [0, 0, 0, 255]
   Palette colors: ['#000000', '#000000']
   Pixel 0 index: 0 -> Roundtrip: { r: 0, g: 0, b: 0, a: 0 } (TRANSPARENT - BENAR)
   Pixel 1 index: 1 -> Roundtrip: { r: 0, g: 0, b: 0, a: 255 } (OPAQUE BLACK - BENAR)

4. Transparent pixel pada paper-index-0:
   Hasil: Melempar error "paper-index-0 cannot represent transparent or partial-alpha pixels" (SESUAI KONTRAK).

5. Opaque white pada paper-index-0 (warna matching paper):
   Input: 64 piksel [255, 255, 255, 255]
   Palette colors: ['#000000', '#ffffff']
   Pixel index: 1
   Roundtrip RGBA: { r: 255, g: 255, b: 255, a: 255 } (OPAQUE WHITE - BENAR)

6. 256 unique colors pada paper-index-0:
   Palette count: 256 entries.
   Piksel 0 s/d 254 terpetakan ke indeks 1 s/d 255.
   Warna ke-256 (jika tidak ada black) dikuantisasi ke warna terdekat.

7. Overflow 300 unique colors:
   Palette count: 256 entries.
   Piksel di luar 255 warna pertama dikuantisasi secara deterministik via nearestOpaqueColorIndex (SESUAI KONTRAK).
```

### 2.3 Pemisahan Kategori Temuan

#### A. Apakah ada Bug yang Mengubah Pixel Output?
**TIDAK ADA.**
- Pada pengujian roundtrip `RGBA8 → Indexed8 → RGBA8`, seluruh piksel transparan (`a: 0`) menghasilkan `a: 0`.
- Seluruh piksel hitam pekat (`[0,0,0,255]`) menghasilkan `[0,0,0,255]`.
- Klaim pada audit awal bahwa piksel hitam menjadi transparan atau sebaliknya terbukti **tidak terjadi**. Nilai RGBA hasil konversi 100% akurat sesuai input.

#### B. Mengapa Palette Memiliki Dua Entri `'#000000'`?
Pada mode `empty-index-0`, Index 0 wajib diperlakukan sebagai transparan:
$$\text{Pixel}(x, y) = 0 \implies \alpha = 0$$
Oleh karena itu, jika gambar memiliki piksel hitam pekat ber-alpha 255, piksel tersebut **dilarang menggunakan index 0**. Jika ia menggunakan index 0, piksel hitam tersebut akan berubah menjadi transparan!
Sistem secara sengaja menambahkan entri hitam opak di Index 1 (`colors[1] = '#000000'`).
- `colors[0] = '#000000'` (Index 0: Transparan)
- `colors[1] = '#000000'` (Index 1: Hitam Opak)
Ini adalah **perilaku yang disengaja oleh kontrak transparansi**, bukan bug output.

#### C. Inefisiensi Kapasitas pada `paper-index-0`
Pada `paper-index-0`, kanvas tidak memiliki transparansi. Namun `conversion.ts` tetap menginisialisasi `colors = ['#000000']` dan memulai pemetaan warna baru dari index 1.
- Dampak: Jika input gambar opak memiliki 256 warna unik yang tidak mencakup hitam `#000000`, 1 slot palet di index 0 terbuang, sehingga hanya 255 warna unik yang dapat ditampung sebelum kuantisasi lossy aktif.
- Ini adalah **inefisiensi kapasitas minor**, bukan bug perusak piksel.

---

## 3. Deep Dive: Live Stroke Rendering

### 3.1 Analisis Lifecycle & Kode Program

#### `apps/studio-web/src/App.tsx`
- **Pointer Down:**
  ```ts
  function beginStroke(point: Point): void {
    ...
    const working = createWorkingFromImmutable(cel.buffer)
    strokeRef.current = { working, celId, colorDocument, paletteIndex, ... }
  }
  ```
  Inisialisasi sesi menggambar ke dalam `strokeRef.current`.
- **Pointer Move:**
  ```ts
  function continueStroke(point: Point): void {
    const session = strokeRef.current
    if (session === null) return
    for (const sample of linePoints(session.last, point)) {
      writePaletteIndex(session.working, index, session.paletteIndex, session.colorDocument.palette)
    }
    session.last = point
  }
  ```
  `continueStroke()` menulis langsung ke `session.working` (objek mutable di memori).
  **Fungsi ini tidak memanggil `drawEditorCanvas()`, tidak memanggil `requestAnimationFrame()`, tidak menulis ke scratch canvas, dan tidak mengubah state React yang memicu re-render.**
- **Canvas Render Lifecycle:**
  ```ts
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    drawEditorCanvas(canvas, composite, width, height, zoom)
  }, [composite, width, height, zoom])
  ```
  Kanvas hanya dirender saat `composite` berubah. `composite` di-memoize dari `documentModel`.
- **Pointer Up:**
  ```ts
  function finishStroke(): void {
    ...
    const nextDocument = setCelBuffer(baseDocument, session.celId, commitWorkingBuffer(session.working))
    commitDocument({ ...current, document: nextDocument }, session.label)
  }
  ```
  `documentModel` baru diperbarui ketika pointer dilepas (`handlePointerUp` memanggil `finishStroke`).

### 3.2 Pengujian Browser Nyata (Playwright + Chrome)

Pengujian otomatis independen dijalankan via Playwright (`live_stroke.spec.ts`) dengan membaca langsung pixel buffer kanvas (`2D context getImageData`) saat pointer dalam kondisi aktif (pressed) dan setelah dilepas.

#### Hasil Uji Mouse:
- Warna kuas: Merah (`#e5484d` $\to$ `[229, 72, 77, 255]`)
- Titik koordinat stroke: (4, 4) $\to$ (8, 4) $\to$ (12, 4)
- **SAAT MOUSE DITEKAN (SEBELUM `mouseup`):**
  - Piksel (4, 4): `[255, 255, 255, 255]` (PUTIH PAPER — BELUM MUNCUL)
  - Piksel (8, 4): `[255, 255, 255, 255]` (PUTIH PAPER — BELUM MUNCUL)
  - Piksel (12, 4): `[255, 255, 255, 255]` (PUTIH PAPER — BELUM MUNCUL)
- **SETELAH MOUSE DILEPAS (SETELAH `mouseup`):**
  - Piksel (4, 4): `[229, 72, 77, 255]` (MERAH — BARU MUNCUL)
  - Piksel (8, 4): `[229, 72, 77, 255]` (MERAH — BARU MUNCUL)
  - Piksel (12, 4): `[229, 72, 77, 255]` (MERAH — BARU MUNCUL)

#### Hasil Uji Touch (CDP Touch Events):
- Warna kuas: Merah (`#e5484d`)
- Titik koordinat stroke: (4, 10) $\to$ (8, 10) $\to$ (12, 10)
- **SAAT TOUCH AKTIF (`touchStart` $\to$ `touchMove`, SEBELUM `touchEnd`):**
  - Piksel (4, 10): `[255, 255, 255, 255]` (PUTIH PAPER — BELUM MUNCUL)
  - Piksel (8, 10): `[255, 255, 255, 255]` (PUTIH PAPER — BELUM MUNCUL)
  - Piksel (12, 10): `[255, 255, 255, 255]` (PUTIH PAPER — BELUM MUNCUL)
- **SETELAH TOUCH DILEPAS (SETELAH `touchEnd`):**
  - Piksel (4, 10): `[229, 72, 77, 255]` (MERAH — BARU MUNCUL)
  - Piksel (8, 10): `[229, 72, 77, 255]` (MERAH — BARU MUNCUL)
  - Piksel (12, 10): `[229, 72, 77, 255]` (MERAH — BARU MUNCUL)

#### Bukti Screenshot:
Screenshot perbandingan saat pointer ditekan vs dilepas telah diambil dan tersimpan di:
- `C:/Users/cahyo/.gemini/antigravity/brain/21d059c1-1d84-4f16-a2e7-70d8fee00451/scratch/mouse-pressed.png` (Kanvas bersih tanpa garis)
- `C:/Users/cahyo/.gemini/antigravity/brain/21d059c1-1d84-4f16-a2e7-70d8fee00451/scratch/mouse-released.png` (Garis merah muncul)
- `C:/Users/cahyo/.gemini/antigravity/brain/21d059c1-1d84-4f16-a2e7-70d8fee00451/scratch/touch-pressed.png` (Kanvas bersih tanpa garis)
- `C:/Users/cahyo/.gemini/antigravity/brain/21d059c1-1d84-4f16-a2e7-70d8fee00451/scratch/touch-released.png` (Garis merah muncul)

---

## 4. Rincian Bukti & Dampak Tiap Temuan

### Temuan 1: Desinkronisasi Cel Tertaut pada Mutasi Cel Sumber
- **File & Baris:** `packages/document/src/document.ts:641–655`
- **Fungsi:** `setCelBuffer`
- **Expected Behavior:** Ketika Cel A (sumber) diedit, cel anak B yang tertaut (`linkedFrom: A`) harus ikut diputuskan tautannya (`linkedFrom: null`) karena buffernya tidak lagi sama dengan A, ATAU dokumen harus menolak status desinkronisasi pada `validateDocument`.
- **Actual Behavior:** Cel A diperbarui dengan buffer baru, sedangkan Cel B tetap mempertahankan `linkedFrom: Cel A` meskipun buffernya sudah tidak identik. `validateDocument` membiarkan kondisi cacat ini lolos.
- **Kesimpulan:** Bug struktural pada integritas model dokumen.

### Temuan 2: Duplikasi Warna Hitam pada Kuantisasi RGBA8 → Indexed8
- **File & Baris:** `packages/engine/src/conversion.ts:189–227`
- **Fungsi:** `convertRgba8ToIndexed8`
- **Expected Behavior:** Output RGBA setelah kuantisasi harus mempertahankan transparansi dan warna aslinya.
- **Actual Behavior:** Output RGBA mempertahankan transparansi dan warna aslinya 100%. Duplikasi `#000000` di Index 0 dan Index 1 pada mode `empty-index-0` merupakan konsekuensi yang disengaja agar hitam opak tidak menjadi transparan. Pada `paper-index-0`, ada inefisiensi 1 slot palet.
- **Kesimpulan:** Bukan bug perusak piksel (False Positive terhadap klaim bug output), melainkan Design Ambiguity / inefisiensi kapasitas 1 warna pada base layer.

### Temuan 3: Ketiadaan Umpan Balik Visual Langsung Saat Menggambar
- **File & Baris:** `apps/studio-web/src/App.tsx:346–371, 171–180`
- **Fungsi:** `continueStroke`, `useEffect` (rendering pipeline)
- **Expected Behavior:** Setiap pergerakan kursor saat mouse/touch ditekan harus langsung menampilkan piksel yang sedang digambar secara realtime di layar.
- **Actual Behavior:** Kanvas tidak melakukan redraw sama sekali selama pointer masih ditekan. Piksel baru dirender setelah mouse/touch dilepas.
- **Kesimpulan:** Confirmed Bug pada arsitektur rendering editor web.

---

## 5. Klasifikasi Final (Final Classification)

1. **Linked Cel Semantics:**  
   **CONFIRMED BUG**  
   *Alasan:* Mutasi pada cel sumber merusak invariant kesamaan buffer tanpa memutus tautan pada cel turunan (`linkedFrom`), menyebabkan data model berada dalam kondisi inkonsisten yang lolos dari validasi dokumen.

2. **RGBA8 → Indexed8 Quantization:**  
   **FALSE POSITIVE (Pixel Output) / DESIGN AMBIGUITY (Capacity)**  
   *Alasan:* Piksel output terbukti 100% akurat pada pengujian roundtrip. Pemisahan Index 0 (transparan) dan Index 1 (hitam opak) pada `empty-index-0` adalah perilaku yang benar dan disengaja oleh kontrak transparansi Indexed8. Hanya terdapat inefisiensi 1 slot palet pada `paper-index-0`.

3. **Live Stroke Rendering:**  
   **CONFIRMED BUG**  
   *Alasan:* Terbukti secara empiris melalui browser automation bahwa kanvas sama sekali tidak merender stroke selama pointer ditekan, baik pada input mouse maupun touch.

---

*Laporan audit lanjutan selesai. Berhenti di sini dan menunggu instruksi Owner.*
