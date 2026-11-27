# TOOL_SYSTEM_SPEC.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026 · **Status:** APPROVED WITH NOTES — Gate 0 closed; bukan otorisasi implementasi.  
**Sumber:** `EXISTING_STUDIO_AUDIT.md` §2.3/§2.4, `[ws]/docs/PHASE_2_DEEP_OBSERVATION.md` §3–4, `INTERACTION_MAP.md` §4, `DRAWING_ENGINE_SPEC.md`.

## Ringkasan format audit

- **Apa yang diperiksa:** tool union di `lib/pixel.ts:85-104`, props/inspector/shortcut di `PixelBoard.tsx` dan `StudioInspector.tsx`, brush/fill/transform/text controller, serta daftar tool pada observasi Phase 2.
- **Apa yang ditemukan:** 18 tool dasar sudah ada dan teruji; pengaturan tool hidup di React state; tidak ada registry bersama, state machine per tool, preview cursor, atau fingerprint deterministik untuk tool random.
- **Apa yang sudah tersedia:** pencil/eraser/brush, line/rect/ellipse/polygon/bezier, fill/tolerance/pattern, eyedropper komposit, 5 tool seleksi, text editable, transform dasar.
- **Apa yang perlu diperbaiki:** sampling source fill/wand, mode XOR, palette remap, shortcut yang hard-coded, menu pasif, pengaturan yang tidak tersimpan.
- **Apa yang perlu dibangun:** `ToolRegistry`, `ToolSession` per tool, tool settings schema v1, command binding, cursor/preview overlay, brush lanjutan dengan seed.
- **Risiko teknis:** ekstraksi tool merusak perilaku brush/selection; duplikasi logika di menu vs shortcut; tool random tidak bisa di-replay; preview menulis dokumen.
- **Keputusan yang dibutuhkan:** DEC-01, DEC-02, DEC-05, DEC-09–DEC-11, DEC-13, DEC-15.
- **Langkah berikutnya:** setujui daftar tool + kontrak `ToolSession`, lalu M3 mengimplementasikan registry dan mem-port tool existing sebelum menambah tool baru.

---

## 1. Prinsip

1. **Tool = deklarasi + state machine, bukan komponen React.** React hanya menampilkan kontrol dan menerima derived state.
2. **Satu command ID untuk semua input pathway.** Shortcut, menu, touch sheet, dan tombol inspector memanggil perintah yang sama (lihat `INPUT_SYSTEM_SPEC.md`).
3. **Preview bukan mutasi.** Cursor, ghost brush, shape draft, gradient drag, transform handle, dan floating selection tinggal di overlay.
4. **Pengaturan tool milik workspace, bukan dokumen.** Dokumen menyimpan hasil; workspace menyimpan preferensi ukuran/opacity/tolerance.
5. **Kompatibel dulu, baru perluasan.** Tool existing dipertahankan dengan default dan determinisme yang sama; tool baru masuk belakang feature flag bila perlu.
6. **Setiap tool punya alasan disabled.** UI tidak boleh menampilkan tombol pasif tanpa info `disabledReason`.

## 2. Kontrak registry

```ts
type ToolId =
  | "pencil" | "circle" | "eraser" | "pan" | "eyedropper"
  | "fill" | "line" | "rect" | "ellipse" | "bezier" | "polygon"
  | "gradient" | "text" | "transform"
  | "select" | "selectEllipse" | "selectContiguous"
  | "selectColor" | "lasso" | "selectPolygon";

interface ToolDefinition<S = unknown> {
  id: ToolId;
  labelKey: string;               // i18n key, bukan string UI hard-coded
  icon: IconToken;                // PXLB PixelIcon / lucide token, bukan emoji generik
  group: "draw" | "shape" | "fill" | "select" | "navigate" | "text";
  accepts: InputSource[];         // mouse | pen | touch
  settingsSchema: SettingsSchema<S>;
  defaultSettings: S;
  createSession(ctx: ToolContext, settings: S): ToolSession;
  describeState(state: unknown): ToolDescription; // untuk status bar / a11y
}

interface ToolSession {
  onEnter(): void;
  onPointer(sample: NormalizedSample): ToolEvent;  // preview atau commit intent
  onKey(event: NormalizedKey): ToolEvent | null;
  overlay(): OverlayDescriptor[];                 // read-only
  buildOperation(): Operation | null;             // op engine saat commit
  cancel(): void;
  dispose(): void;
}

interface ToolContext {
  document: ProjectDocument;
  camera: CameraState;
  selection: SelectionState | null;
  activeLayerId: Id;
  activeCelId: Id;
  palette: Palette;
  commandBus: CommandBus;
  hostCapabilities: { stylusPressure: boolean; tilt: boolean; clipboard: boolean };
}
```

`ToolEvent` hanya boleh berupa `preview`, `commit`, `cancel`, `delegate` (ke gesture/command lain), atau `ignore`. Tool tidak pernah memanggil `engine.apply` sendiri; tool mengembalikan `Operation` ke command pipeline.

## 3. Tool settings schema (v1)

```ts
interface ToolSettingsV1 {
  version: 1;
  activeToolId: ToolId;
  color: string;                    // single active color; secondary lihat DEC-15
  brush: BrushSettings;             // lihat DRAWING_ENGINE_SPEC §4.1
  shape: { filled: boolean; strokeWidth: number; snap: "off"|"axis"|"ratio"|"angle" };
  fill: { tolerance: number; contiguous: boolean; sampling: SamplingSource; patternId?: string };
  gradient: { type: "linear"|"radial"; stops: ColorStop[]; dither: boolean; angleSnap: number };
  selection: { shape: SelectionShape; combineMode: SelectionCombineMode; tolerance: number; sampling: SamplingSource };
  transform: { target: TransformTarget; interpolation: Interpolation; keepAspect: boolean };
  text: { fontId: string; size: number; align: "left"|"center"|"right" };
  navigation: { spacePan: boolean; wheelZoom: boolean; zoomStep: "fixed"|"percent" };
}
```

- Disimpan di workspace preset (local + host bila tersedia), bukan di `PixelSource`.
- Migrasi schema melalui `migrateToolSettings(from, to)`; invalid field jatuh ke default dengan notice, bukan crash.
- Perubahan settings **tidak masuk history undo** (DESIGN DECISION), kecuali mengubah dokumen saat commit.

## 4. Inventaris tool & perlakuan

| Tool | Existing | Target Studio Next | Status |
|---|---|---|---|
| Pencil / Circle / Eraser | Ada; brush options deterministik | Porting apa adanya + cursor footprint + pixelPerfect/stabilizer/spray opsional | KEEP + ADD |
| Pan | Space-hold & drag | Tetap; masuk `ToolSession` navigasi + gesture dua jari | KEEP + IMPROVE |
| Eyedropper | Sampling dari komposit | Tetap; + long-press gesture + opsi kembali ke tool sebelumnya | KEEP + IMPROVE |
| Fill | 4-connected, tolerance, pattern, clip | Sampling source eksplisit, cancellable, pattern anchor dokumen | IMPROVE |
| Line / Rect / Ellipse / Polygon / Bezier | Ada; shift snap line/gradient | + snap ratio/angle penuh, preview commit/cancel konsisten | IMPROVE |
| Gradient | Linear color → Paper, 8 stop | + second color, multi-stop, radial, dither; default kompatibel | ADD |
| Text | Objek editable + 5×7 bitmap + rasterize | Tetap; font import DEFER; caret/IME di UI adapter | KEEP + DEFER |
| Select / SelectEllipse | Rect + ellipse marquee | + XOR, preview/commit, constraint DEC-11 | IMPROVE |
| SelectContiguous / SelectColor | Ada (belum bernama wand) | Namai sebagai magic-wand family; + sampling source | IMPROVE |
| Lasso / SelectPolygon | Ada | Tetap; uji mask combine | KEEP |
| Transform | Move/resize/rotate + dialog | Target resolver eksplisit; handle touch 44px; skew/perspective DEFER | IMPROVE |
| Brush lanjutan | Tidak ada | pixelPerfect, stabilizer, spray/jumble/blur dengan seed | ADD |
| Reference / Symmetry tools | Symmetry off/x/y/xy di brush | Symmetry multi-axis & reference board masuk M7, bukan tool menggambar | ADD (M7) |
| Tilemap | Tidak ada | DEFER sampai model & UX disetujui | DEFER |

> Jumlah ID di tabel (20 termasuk `selectEllipse` dan `transform`) adalah **tool registry ID**, bukan klaim bahwa Pixquare memiliki 20 tool. Beberapa nama memisahkan perilaku yang dalam UI existing masih satu tool.

## 5. State machine umum

```text
enter → idle
idle --pointerenter--> hovering --pointerdown--> dragging
hovering --pointerleave--> idle
dragging --move--> previewing
previewing --pointerup--> commit → idle
previewing --Escape / cancel command--> idle
dragging --pointercancel--> idle
```

Khusus:
- **Brush/eraser:** tiap `pointermove` menghasilkan segmen stroke; commit terjadi pada `pointerup` sebagai **satu transaksi** (`HISTORY_SYSTEM_SPEC.md`).
- **Shape/gradient/transform:** preview terus diperbarui; hanya geometri akhir yang jadi `Operation`.
- **Selection:** mask preview ditampilkan; commit saat pointerup; floating selection punya `commit`/`cancel` eksplisit.
- **Text:** tool tidak menulis piksel; membuka `TextEditOverlay`, commit objek teks.
- **Eyedropper:** `sampleColor` adalah command; tidak mengubah tool kecuali opsi "return to previous tool" aktif.
- **Pan/zoom:** tidak menghasilkan `Operation`, hanya view store patch.

## 6. Command binding

Contoh pembagian:

| Command ID | Dipanggil dari | Catatan |
|---|---|---|
| `tool.set` | rail, shortcut huruf, touch sheet | Satu registry; shortcut bisa di-remap |
| `tool.cancel` | Esc, pointercancel, context sheet | Harus membatalkan preview tanpa history entry |
| `brush.size.increment` | `[`, slider, gesture tiga jari (DEFER) | Target 44px di touch |
| `edit.undo` / `edit.redo` | Ctrl/Cmd+Z/Y/Shift+Z, tombol, menu, gesture (DEFER) | Lihat `INPUT_SYSTEM_SPEC.md` |
| `select.combine.xor` | modifier, inspector, menu | Mode baru; uji mask |
| `fill.apply` | klik, menu, shortcut opsional | Sampling dari settings |
| `color.sample` | eyedropper, Alt-hold, long-press | Sama persis di semua pathway |

Context menu tidak lagi berisi item pasif seperti di `StudioContextMenu.tsx:7-18`; setiap item memetakan ke command ID + `enabled` + `disabledReason`.

## 7. Cursor, preview, feedback

- Footprint brush ditampilkan di koordinat view dengan DPR integer; ukuran besar dithreshold sesuai preferensi workspace (DESIGN DECISION).
- Hover eyedropper menampilkan warna sampel + koordinat, tanpa menulis palet sampai klik.
- Shape/gradient preview memakai `OverlayDescriptor`, bukan layer sementara.
- Tool yang ditolak (layer locked, text layer, palette penuh) menampilkan `EngineNotice` berupa toast/-status, bukan dialog modal.
- Setiap perubahan tool menulis `ToolDescription` ke status bar untuk aksesibilitas.

## 8. Acceptance criteria

- [ ] Rail, shortcut, dan touch sheet memanggil `tool.set` dengan hasil identik (uji command bus).
- [ ] Cancel pada shape/gradient/selection tidak menghasilkan history entry dan tidak mengubah dokumen (hash byte identik).
- [ ] Tool settings v1 tersimpan → reload → dipulihkan; field invalid jatuh ke default + notice.
- [ ] `ToolSession` untuk 20 ID lolos uji state machine: enter/move/up/cancel/dispose tanpa DOM.
- [ ] Brush dengan `seed` menghasilkan op identik pada replay; tanpa seed tool spray ditolak.
- [ ] Eyedropper, menu "sample color", dan long-press menghasilkan warna yang sama.
- [ ] Tool yang disabled menyediakan `disabledReason` yang ditampilkan UI.
- [ ] Tidak ada `setState`/DOM API di paket `tools`.

## 9. Risiko & keputusan

**Risiko:** state machine baru tidak menangkap kasus pointercancel; opsi "return to previous tool" mengubah urutan status; preview overlay stale saat camera berubah; tool settings berbeda antar host.

**Keputusan:** DEC-01 (boundary paket), DEC-02 (mode piksel), DEC-05 (cel link saat transform), DEC-09 (gesture), DEC-10 (sampling), DEC-11 (target transform), DEC-13 (browser test), DEC-15 (FG/BG).

**Langkah berikutnya:** Gate 0 menyetujui daftar `ToolId` + kontrak `ToolSession`; M3 mem-port tool existing dengan golden fixture sebelum tool baru diaktifkan.
