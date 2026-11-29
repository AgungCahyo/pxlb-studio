# INPUT_SYSTEM_SPEC.md — PXLB Studio Next

**Version:** 1.0 · **Date:** 27 November 2026 · **Status:** APPROVED WITH NOTES — Gate 0 closed; bukan otorisasi implementasi.  
**Sumber:** `EXISTING_STUDIO_AUDIT.md` §2.3, `[ws]/docs/INTERACTION_MAP.md`, `WORKSPACE_TEARDOWN.md` §6–9, `PHASE_2_DEEP_OBSERVATION.md` §2, `TOOL_SYSTEM_SPEC.md`.

## Ringkasan format audit

- **Apa yang diperiksa:** pointer capture, coalesced events, wheel/pinch/space-pan, shortcut keyboard, long-press/context menu, serta daftar gestur dan konfliknya di `INTERACTION_MAP.md`.
- **Apa yang ditemukan:** input dasar mouse/pen sudah kuat, tetapi handler terpusat di `PixelBoard.tsx` dan bercampur dengan logika tool; tidak ada arbitrator, keymap registry, atau uji browser gestur.
- **Apa yang sudah tersedia:** pointer capture, DPR-aware hit-testing, pressure pen, coalesced samples, pinch/wheel zoom, space-pan, Alt-sample, shortcut desktop, guard saat mengetik/dialog.
- **Apa yang perlu diperbaiki:** shortcut hard-coded, konflik huruf tool vs Ctrl+Y, menu pasif, target sentuh 36px/28px, status save tersembunyi di mobile.
- **Apa yang perlu dibangun:** normalisasi input, gesture arbitrator, keymap v1, gestur v1 dengan fallback tombol, palm rejection, browser test harness.
- **Risiko teknis:** konflik dengan browser scroll/zoom/OS gesture, palm vs jari, IME/caret, event coalescing yang hilang saat ekstraksi, aksesibilitas gestur tanpa alternatif.
- **Keputusan yang dibutuhkan:** DEC-09, DEC-12, DEC-13, DEC-14, DEC-15.
- **Langkah berikutnya:** setujui gesture matrix v1 dan prioritas arbitrasi, lalu M5 membangun `input/` sebelum workspace dipindah.

---

## 1. Tujuan

Satu lapis input yang:
- menerima mouse, pen, dan touch lewat normalisasi event yang sama;
- memutuskan **siapa yang menang** sebelum tool/view/browser menerima event;
- menghasilkan `Command` atau `ToolEvent`, bukan mutasi piksel;
- menyediakan fallback eksplisit untuk setiap gestur;
- dapat diuji dengan event sintetis dan browser harness (DEC-13).

## 2. Normalisasi event

```ts
type InputSource = "mouse" | "pen" | "touch";

interface NormalizedSample {
  id: number;
  pointerId: number;
  source: InputSource;
  region: "canvas" | "panel" | "overlay" | "textOverlay";
  x: number; y: number;                 // CSS px relatif kanvas
  pressure?: number;                   // 0..1; pen saja
  tiltX?: number; tiltY?: number;
  azimuth?: number; altitude?: number;
  twist?: number; squeeze?: number;
  buttons: number;
  timeStamp: number;
  coalesced?: NormalizedSample[];
  primary: boolean;
}

type InputIntent =
  | { kind: "command"; commandId: CommandId; args?: unknown; source: InputSource }
  | { kind: "tool"; toolId: ToolId; event: ToolEvent }
  | { kind: "gesture"; gestureId: GestureId; phase: "start"|"update"|"end"|"cancel" }
  | { kind: "dom"; reason: "typing"|"dialog"|"panel" };
```

`viewToPixel` dipakai **setelah** arbitrasi dan memakai kamera yang sama dengan renderer (lihat `DRAWING_ENGINE_SPEC.md` §3).

## 3. Prioritas arbitrasi

Ketika sebuah event masuk, evaluator berjalan berurutan; evaluasi berhenti pada match pertama.

| Prioritas | Kondisi | Penerima | Tindakan |
|---|---|---|---|
| 0 | `dialog[open]`, text overlay aktif, focus di input/textarea/contentEditable, IME composing | DOM | Jangan kirim ke tool/gesture; `preventDefault` hanya bila diperlukan |
| 1 | Region panel/rail/inspector/sheet | UI panel | Command tombol; tidak ada canvas gesture |
| 2 | Gesture aktif (`pinch`/`twoFingerPan`/`longPress`) | Gesture machine | Lanjutkan sampai `end`/`cancel`; tool ditahan |
| 3 | `pen` + mode "only draw with pencil" aktif | Tool | Jari diabaikan untuk menggambar (palm rejection) |
| 4 | Tool aktif menerima source ini | `ToolSession` | `preview`/`commit` |
| 5 | Modifier global (Space, Alt) | View/sample command | Space-pan, Alt-sample |
| 6 | Shortcut | Command registry | Hanya bila tidak typing & tidak konflik keymap |
| 7 | Tidak ada yang menerima | `ignore` | Biarkan browser default (mis. scroll panel) |

Aturan penting:
- `touch-action: none` hanya dipasang pada **elemen kanvas**, bukan seluruh halaman.
- `preventDefault()` dipanggil hanya setelah arbitrasi memutuskan event dimiliki kanvas. Jangan menekan scroll halaman sebelum yakin.
- Gesture yang sedang aktif memiliki prioritas lebih tinggi daripada tool; tool menerima `pointercancel` dan membuang preview.
- Setiap `GestureId` yang aktif hanya boleh ada satu instance; gesture baru menolak/menggantikan sesuai matrix.

## 4. Gesture matrix v1 (DEC-09)

Status: `AKTIF` = masuk v1; `OPSI` = tersedia tapi default off; `TUNDA` = tidak diimplementasikan di v1.

| Gesture | Source | Hasil | Konflik | Fallback UI | Status |
|---|---|---|---|---|---|
| One-finger draw | pen/touch/mouse | Tool session aktif | Swipe navigasi frame | Rail tool | AKTIF |
| Two-finger pan | touch | View pan | One-finger pan, swipe frame | Space-pan, scrollbar/minimap | AKTIF (default off di tablet?) |
| Pinch zoom | touch | Zoom dengan anchor midpoint | Browser page zoom | Wheel zoom, `+/-`, fit | AKTIF |
| Wheel zoom | mouse | Zoom step | Scroll halaman | Tombol zoom | AKTIF |
| Space + drag pan | mouse/pen | View pan | Shortcut Space tool | Tombol hand/pan | AKTIF |
| Alt-hold sample | mouse/pen | Eyedropper sesaat | Alt viewer browser | Tombol eyedropper | AKTIF |
| Long-press sample | pen/touch | Eyedropper | Awal goresan | Tombol eyedropper | AKTIF |
| Color-drop (drag warna ke swatch/layer) | mouse/pen | Atur warna/label | Drag layer reorder | Klik swatch, menu | AKTIF (DEC-15) |
| Tap di konten layer | touch/pen | Quick layer select | Tool select | Panel layer | OPSI |
| Quick pinch (fit) | touch | Fit canvas | Pinch zoom | Tombol fit | TUNDA |
| Rotate view dua jari | touch | Rotasi view | Pinch/pan | Menu view rotate | TUNDA |
| Tap dua jari / tahan dua jari | touch | Undo / rapid undo | Pan dua jari | Tombol Ctrl+Z/menu | TUNDA |
| Tap tiga jari / tahan tiga jari | touch | Redo / rapid redo | Three-finger slide | Tombol redo/menu | TUNDA |
| Geser tiga jari | touch | Brush size/opacity | Tool session | Slider | TUNDA |
| Swipe empat arah | touch | Frame/layer navigation | One-finger pan | Timeline | TUNDA |
| Stylus hover preview | pen | Cursor footprint | OS hover | Tidak ada | TUNDA |
| Stylus squeeze / double-tap | pen | Command cepat | OS gesture | Tombol | TUNDA |

> **DESIGN DECISION:** gesture undo/redo sengaja ditunda karena sudah ada tombol/shortcut dan konfliknya nyata dengan pan dua jari. Menambahnya tanpa uji perangkat akan merusak kepercayaan input.

## 5. Keyboard & keymap v1

```ts
interface KeymapV1 {
  version: 1;
  bindings: Record<CommandId, string[]>;   // "mod+key", "key", "space", "alt"
  enabled: boolean;
  conflictPolicy: "reject" | "lastWins";
}
```

- Default mempertahankan shortcut existing yang sudah dipakai pengguna: tool letters, Space, Alt, Ctrl/Cmd+Z/Y/Shift+Z, Ctrl/Cmd+A/C/X/V, Ctrl+Shift+I, `[`/`]`, Shift+`[`/`]`.
- Konflik (misalnya huruf tool vs `Ctrl+Y`) diselesaikan di registry: modifier selalu menang; plain key tetap tool. Uji konflik wajib.
- Remap oleh pengguna disimpan di workspace preset; `conflictPolicy = reject` saat dua command memakai kombinasi sama.
- Guard: `isTyping`, `dialog[open]`, `event.isComposing`, dan target `input/textarea/contentEditable`.
- In-app shortcut help dihasilkan dari keymap yang sama, bukan ditulis manual.

## 6. Pen & touch detail

- Pressure: pakai `pressure` hanya untuk `pen`; floor 15% dan fallback 0.5 seperti engine existing. Tidak ada pressure untuk touch.
- Coalesced samples: dibaca dan diteruskan ke `ToolSession` dalam urutan; uji replay harus menghasilkan piksel identik dengan sample yang di-downsample.
- Tilt/azimuth/twist hanya dipakai bila `hostCapabilities` true; bila tidak, tool tidak mengklaim dukungan.
- Palm rejection: opsi "only draw with pencil" mengabaikan `touch` untuk menggambar tetapi tetap mengizinkan pan/pinch.
- Long-press: ambang waktu + allowable travel (DESIGN DECISION; nilai default diuji, bukan diklaim dari Pixquare). Melewati ambang → eyedropper; sebelum ambang dan jari bergerak → tetap stroke.
- Target sentuh: 44 CSS px untuk aksi kritis (DEC-12); kontrol non-kritis boleh 36px dengan label jelas; handle transform masuk kritis.

## 7. Dom & aksesibilitas

- Setiap gesture memiliki fallback tombol/menu yang memanggil command ID sama.
- Status bar menampilkan tool aktif, koordinat, zoom, dan alasan disabled.
- Toast untuk notice engine tidak boleh menjadi satu-satunya informasi untuk akses gagal; gunakan `aria-live="polite"`.
- Tidak ada aksi yang hanya bisa dibatalkan dengan gesture khusus; `Escape` dan tombol Cancel selalu tersedia.

## 8. Acceptance criteria

- [ ] Event sintetis untuk 8 gesture AKTIF menghasilkan `InputIntent` yang diharapkan (unit test).
- [ ] Tab/browser harness membuktikan: stroke tidak meng-scroll halaman; pinch tidak memicu browser zoom; long-press tidak mengakhiri stroke.
- [ ] Shortcut dari keymap, menu, dan tombol touch memanggil command ID yang sama (satu assertion lintas tiga pathway).
- [ ] Saat mengetik atau dialog terbuka, tidak ada command kanvas yang terpicu (uji IME `isComposing`).
- [ ] Gesture aktif dibatalkan oleh `pointercancel` tanpa history entry.
- [ ] Semua gesture AKTIF memiliki fallback UI yang terlihat di breakpoint mobile.
- [ ] Target 44px terverifikasi oleh DOM measurement, bukan regex source (DEC-13).
- [ ] Paket `input` tidak mengimpor React/Next/canvas API.

## 9. Risiko & keputusan

**Risiko:** browser/OS mengambil gesture lebih dulu; palm rejection membuat jari tidak bisa menggambar di tablet; event coalescing berubah saat ekstraksi dari `PixelBoard`; keymap bertabrakan dengan shortcut browser hosting PXLB.

**Keputusan:** DEC-09 (gesture v1), DEC-12 (target sentuh), DEC-13 (browser harness), DEC-14 (integrasi/rollback), DEC-15 (secondary color untuk color-drop).

**Langkah berikutnya:** Gate 0 menyetujui matrix dan prioritas; M5 membangun arbitrator + keymap dengan uji sintetis sebelum panel UI dipindah.
