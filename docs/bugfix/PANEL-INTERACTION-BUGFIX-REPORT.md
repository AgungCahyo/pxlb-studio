# Panel Interaction Bugfix Report

## Ringkasan Eksekutif

Investigasi dan perbaikan telah dilakukan terhadap tiga bug interaksi panel pada `apps/studio-web` (ditambah satu bug overlap & stale popover pada `TimelinePanel` yang terungkap oleh Playwright E2E) tanpa mengubah arsitektur Wave 1–6 maupun menyentuh `packages/document` atau `packages/engine`. Seluruh `data-testid` (268 atribut), label ARIA, CSS classes, dan shortcut tetap dipertahankan.

---

## BUG 1 — Panel Close Button Tidak Berfungsi

### Root Cause
1. **Pointer capture pada header draggable (`FloatingPanels.tsx`, `ColorPickerModal.tsx`, `HandyJoystick.tsx`)**: Handler `onPointerDown` di header panel `PreviewWindow`, floating `ReferenceBoard`, `ColorPickerModal`, dan `HandyJoystick` memanggil `e.currentTarget.setPointerCapture(e.pointerId)` tanpa memeriksa apakah target awal adalah kontrol interaktif (`button`, `input`, `select`, `a`). Akibatnya event klik pada tombol close / collapse / unpin / toggle dibajak oleh elemen `<header>` sehingga `onClick` tombol anak tidak selalu terpanggil.
2. **Header action button vs drag handle (`TimelinePanel.tsx`, `styles.css`)**: Pada layar sentuh / tablet (`@media (pointer: coarse), (max-width: 768px)`), `.dock-height-handle` membentang `left: 0; right: 0` di atas tepi kanan header `.layers-panel`, menutupi tombol collapse `data-testid="toggle-layers"`, sementara `.dock-head .mini-button` tidak memiliki layer `z-index` yang lebih tinggi dari `.dock-height-handle`.
3. **Stacking floating reference board (`FloatingPanels.tsx`, `styles.css`)**: `pinnedRefs` dirender sebelum `.reference-window` dengan `z-index` sejajar, menyebabkan board mengambang bisa tertutup jendela Reference Manager.
4. **Konsistensi header dock (`FloatingPanels.tsx`)**: `PalettePanel` dan `GesturePadPanel` kini konsisten dengan `TimelinePanel` dalam menambahkan `dock-head-collapsed`, `aria-expanded={open}`, dan `e.stopPropagation()` pada tombol header.

### Perbaikan
- **`apps/studio-web/src/editor/components/FloatingPanels.tsx`**:
  - Menambahkan guard `if (event.target instanceof Element && event.target.closest('button, input, select, a') !== null) return` pada `onPointerDown` header `PreviewWindow` dan floating pinned `ReferenceBoard`.
  - Memindahkan render `pinnedRefs.map(...)` setelah `.reference-window` agar reference board yang di-float berada di atas manager window.
  - Menambahkan `dock-head-collapsed`, `aria-expanded={open}`, `title`, dan `e.stopPropagation()` pada tombol header `PalettePanel` dan `GesturePadPanel` (sambil mempertahankan `aria-label` yang ada).
- **`apps/studio-web/src/editor/components/ColorPickerModal.tsx`**:
  - Menambahkan guard elemen interaktif (`closest('button, input, select, a')`) di `startDrag` sebelum `setPointerCapture`.
- **`apps/studio-web/src/editor/components/HandyJoystick.tsx`**:
  - Menambahkan guard elemen interaktif (`closest('button, input, select, a')`) di header `onPointerDown` sebelum `setPointerCapture`.
- **`apps/studio-web/src/styles.css`**:
  - Menambahkan `position: relative; z-index: 6;` pada `.dock-head .mini-button, .dock-head .head-actions` dan `z-index: 9` pada `.reference-floating-board`.

---

## BUG 2 — Expand State Panel Tidak Independen

### Root Cause
State boolean di `useToolAndWorkspaceState.ts` (`layersOpen`, `paletteOpen`, `gestureOpen`) sudah terpisah, tetapi CSS grid `.bottom-dock` memaksa tinggi seragam berbasis `--dock-effective-height` dengan default `align-items: stretch`. Akibatnya:
- Saat `Layers` di-expand / resize secara vertikal (`--dock-height: 280px..440px`), `Palette` dan `Gesture` ikut tertarik memanjang mengikuti tinggi `Layers`.
- Offset workspace (`.workspace`) tidak membedakan kondisi ketika `Layers` collapse vs `Palette` + `Gesture` collapse.
- `.palette-submenu` belum memiliki pembatas tinggi lokal saat submenu dibuka.

### Perbaikan
- **`apps/studio-web/src/App.tsx`**:
  - Menambahkan class kondisi `${ws.layersOpen ? '' : 'layers-collapsed'}` dan `${!ws.gestureOpen && !ws.paletteOpen ? 'side-docks-collapsed' : ''}` pada `.workspace`.
- **`apps/studio-web/src/styles.css`**:
  - Memisahkan `--dock-base-height: 170px` dari `--layers-effective-height: min(var(--dock-height, 170px), calc(100vh - 144px))`, dengan aturan viewport-safe (`100vh`-based caps) pada media query `max-width: 820px`, `max-height: 740px`, `max-height: 540px`, dan `max-width: 620px` agar tinggi persen tidak kolaps di dalam `.bottom-dock { height: auto; align-items: end; }`.
  - Menetapkan tinggi independen per panel:
    - `[data-testid='gesture-pad'].dock-panel.open` & `.palette-section.dock-panel.open` → `height: var(--dock-base-height, 170px)`
    - `.layers-panel.dock-panel.open` → `height: var(--layers-effective-height, var(--dock-base-height, 170px))`
    - `.dock-panel:not(.open)` → `height: auto; align-self: end;`
  - Membatasi `.palette-submenu` dengan `max-height: 90px; overflow-y: auto; flex-shrink: 0;`.

---

## BUG 3 — Expanded Panel Menutupi Konten Lain

### Root Cause
1. **Regangan sibling dock & `.bottom-dock`**: `.bottom-dock` memiliki tinggi tetap `--dock-effective-height` dengan anak teregang, membuat ruang kosong/panel samping memblokir area viewport di atasnya ketika hanya `Layers` yang di-expand.
2. **Oversized resize handle**: Pada desktop dan terutama `@media (pointer: coarse), (max-width: 768px)`, `.dock-height-handle` (`top: -22px; height: 44px; left: 0; right: 0;`) membentuk strip transparan setinggi `22px` di atas panel Layer yang memblokir klik kanvas di atas panel serta menutupi tombol collapse.
3. **Overlap `LayerContextMenuPopover` terhadap `.timeline-toolbar` (`TimelinePanel.tsx`)**: `<LayerContextMenuPopover>` sebelumnya dirender di dalam `<div className="layer-column" style={{ position: 'relative' }}>` (di bawah `.timeline-toolbar`), sehingga CSS `bottom: calc(100% + 6px)` menempatkannya persis di atas tombol toolbar (`add-group`, `add-layer`, `delete-layer`, dll.). Selain itu, tombol `add-group` dan `merge-layer-down` saat multi-select lupa mereset `setContextMenuOpen(false)`, sehingga klik berikutnya pada baris grup aktif malah menutup menu konteks alih-alih membukanya.

### Perbaikan
- **`apps/studio-web/src/styles.css`**:
  - Mengubah `.bottom-dock` menjadi `height: auto; align-items: end;` sehingga panel hanya menempati bounding box-nya masing-masing dan area viewport di atas `Gesture`/`Palette` tetap dapat menerima pointer event kanvas secara langsung.
  - Memperkecil `.dock-height-handle` menjadi `top: -4px; left: 0; right: 32px; height: 8px;` pada desktop dan `top: -4px; right: 52px; height: 14px; min-height: 14px;` pada `@media (pointer: coarse), (max-width: 768px)` agar tidak membuat area transparan di atas panel atau menutupi `toggle-layers`.
- **`apps/studio-web/src/editor/components/TimelinePanel.tsx`**:
  - Memindahkan `<LayerContextMenuPopover>` dari dalam `.layer-column` ke root `.layers-panel` sejajar dengan `<NewLayerTypePopover>` (saat `open`), sehingga `bottom: calc(100% + 6px)` mengambangkannya di atas header panel tanpa menutupi `.timeline-toolbar`.
  - Memanggil `setContextMenuOpen(false)` saat aksi `add-group`, `merge-layer-down` multi-select, atau `NewLayerTypePopover` (`group` multi-select) selesai.

---

## Regression Tests (`apps/studio-web/e2e/panel-interactions.spec.ts`)

Ditambahkan 3 suite E2E regresi di `apps/studio-web/e2e/panel-interactions.spec.ts`:
1. **`Panel visibility`**: Memverifikasi close/collapse/unpin seluruh floating panel (`PreviewWindow`, `ColorPickerModal`, `HandyJoystick`, pinned `ReferenceBoard`) serta penutupan independen `Layer`, `Palette`, dan `Gesture` (menutup satu panel tidak memengaruhi dua panel lain).
2. **`Panel expansion`**: Memverifikasi expand/resize `Layer` tanpa mengubah tinggi `Palette`/`Gesture`, expand masing-masing panel secara individual, dan kombinasi mixed state (`Gesture` terbuka + `Palette` collapse + `Layer` expanded).
3. **`Panel interaction`**: Memverifikasi hit-testing `document.elementFromPoint` di atas panel `Gesture`, `Palette`, dan `Layer` (desktop & tablet `768x1024`) mengenai `.viewport`, menggambar piksel pada kanvas saat `Layer` expanded, tombol close tetap bekerja setelah expand, serta siklus expand/collapse berulang menjaga state tetap konsisten.

---

## Daftar File yang Dimodifikasi / Ditambahkan

- `apps/studio-web/src/App.tsx`
- `apps/studio-web/src/styles.css`
- `apps/studio-web/src/editor/components/FloatingPanels.tsx`
- `apps/studio-web/src/editor/components/ColorPickerModal.tsx`
- `apps/studio-web/src/editor/components/HandyJoystick.tsx`
- `apps/studio-web/src/editor/components/TimelinePanel.tsx`
- `apps/studio-web/e2e/panel-interactions.spec.ts` (baru)
- `docs/bugfix/PANEL-INTERACTION-BUGFIX-REPORT.md` (baru)

---

## Hasil Verifikasi

| Pemeriksaan | Hasil | Detail |
| --- | --- | --- |
| `npm run check` | PASS | Typecheck + boundary guard + 29 test files / 213 unit tests pass |
| `npm run build` | PASS | Vite production build selesai dalam 524ms |
| `data-testid` count | PASS | 268 `data-testid` tetap utuh (awal: 266) |
| Playwright E2E (`editor.spec.ts` + `panel-interactions.spec.ts`) | PASS (32/32) | 29/29 di `editor.spec.ts` + 3/3 di `panel-interactions.spec.ts` (dijalankan terhadap dev server port `3000` dengan `chromium_headless_shell`) |

---

## Stabilization Addendum (2026-11-29)

- **Root Cause Timeout `panel-interactions.spec.ts:149` (line 204)**: Pada pengujian ke-3, menggambar piksel memicu timer `writeRecoverySnapshot(..., true)` (`350ms`) sekaligus timer `autoSave` (`900ms`) di `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`. Ketika `autoSave` selesai menyimpan ke IndexedDB, snapshot crash recovery tidak dibersihkan (`clearRecoverySnapshot()` hanya dipanggil pada manual `handleSaveProject`), sehingga reload ke `/` pada viewport tablet menampilkan modal **Crash Recovery** (`data-testid="recovery-modal"`) yang memblokir `dock-height-handle`.
- **Perbaikan (`apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts`)**: Memanggil `void clearRecoverySnapshot()` saat `saveProjectToStudioStorage` auto-save berhasil (`res.writeResult.ok`).
- **Verifikasi Lanjutan**: `npm run test:e2e` lengkap lulus **36/36** (`1.3m`), termasuk `panel-interactions.spec.ts:149` (`5.7s`).
