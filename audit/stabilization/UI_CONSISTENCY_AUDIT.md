# PXLB Studio — UI Components & Design Consistency Audit

**Scope:** Shared CSS architecture (`apps/studio-web/src/styles.css`), theme system (`themeColors.ts`, `SettingsModal.tsx`), buttons, inputs, dropdowns, popovers, dialogs, drawers, floating panels, timeline, layers, color picker, inspector, context menus, and workspace switches.

---

## 1. Root-Cause Findings & Visual Consistency Matrix

| Component Area | Theme Respect | Sizing / Spacing | Cascade / Inheritance | Stacking / Clipping | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Global Buttons (`.tool-button`, `.icon-button`, `.button`) | Pass | Pass (Desktop) | **FAIL** (`BUG-UI-001` icon-only `.mini-button.active`) | Pass | **VERIFIED** |
| Text / Numeric Inputs | **FAIL** (`pixquare-classic` `1.99:1` `BUG-UI-002`) | Pass | **FAIL** (`--bevel-lo` used as bg) | Pass | **VERIFIED** |
| `<select>` Dropdowns | **PARTIAL** (hardcoded chevron `#8f98a6` `BUG-UI-006`) | Minor (`Indexed (25...`) | Uses `--panel-raised` | Text hits chevron | **VERIFIED** |
| Popovers (`New Doc`, `More Tools`, `Lighting`, `Panels`) | Pass | Pass | Pass | Pass (`--z-popover`) | **VERIFIED** |
| Modals (`StudioModal`, `Settings`, `Export`, `ProjectProps`) | Pass | **FAIL** (`Storage & B` clipped `BUG-UI-007`) | Pass | **FAIL** (`vol-enable-gate` traps `view-mode-2d` `BUG-3D-001`) | **VERIFIED** |
| Drawers (`TilesetSlicerDrawer`) | Pass | Pass | Uses `--panel` | Hardcoded `z-index: 90` (`BUG-UI-005`) | **VERIFIED** |
| Floating Panels (`Preview`, `Reference`, `Symmetry`, `Text`) | Pass | Pass | `floatingStack.ts` | `Text` obscures canvas/Preview (`BUG-TL-003`) | **VERIFIED** |
| `ColorPickerModal` & Swatches | Pass | Pass | Pass | Single-anchor enforcement passes (`theme-colors.spec.ts`) | **VERIFIED** |
| `TimelinePanel` & `Layers` | **FAIL** (`100`ms dark input in light theme) | **FAIL** (`Select` -> `Selec` clip `BUG-UI-003`) | **FAIL** (icon `.mini-button.active`) | Clips right at `768px` (`BUG-RS-004`) | **VERIFIED** |
| `PalettePanel` | Pass | **FAIL** (`PALE...` header truncation `BUG-UI-003`) | Pass | Pass on `1280px` | **VERIFIED** |
| `EffectsPanel` & `AdditionalToolsModal` | Pass | Pass | Pass | Default `'lighting'` hides `+ CRT` (`BUG-ST-004`) | **VERIFIED** |
| `TilemapWorkspace` & `TilesetWorkspace` | Pass | **FAIL** (`Import Ima...`, `From 2D (b...`) | **FAIL** (9 tools & Grid miss active state `BUG-UI-001`) | Pass on `1280px` | **VERIFIED** |
| `QuickActionMenu` & Context Menus | Pass | Pass | Pass | Works cleanly in `panel-interactions` & `interaction-polish` | **VERIFIED** |

---

## 2. Shared CSS & Architectural Root Causes

### 2.1 Specificity Collision on Icon-Only `.mini-button.active` (`BUG-UI-001` — VERIFIED)
- **Location:** `apps/studio-web/src/styles.css:671` vs `styles.css:3477-3493`.
- **Mechanism:** Line `671` defines `.mini-button.active` with accent border, tinted background, and `--accent` text color. At line `3477` (specificity `(0, 2, 0)` — equal to `.mini-button.active`), `.mini-button:has(> .icon:only-child)` sets:
  ```css
  border-color: transparent;
  background: transparent;
  box-shadow: none;
  color: var(--muted);
  ```
- **Blast Radius:** Breaks active visual feedback on **all 9 Tilemap workspace tools** (`tm-ws-tool-brush`, `tm-ws-tool-eraser`, etc.), Tilemap Grid toggle (`tm-ws-grid-toggle`), Layer solo/collapse/animation toggles, and Tileset icon-only controls (`screenshots/workspace-tilemap.png`).
- **Fix Pattern:** Append `:not(.active)` or lower specificity with `:where(...)` at line `3477`.

### 2.2 Theme Token Misalignment for Input Surfaces (`BUG-UI-002`, `BUG-UI-006` — VERIFIED)
- **Location:** `apps/studio-web/src/styles.css:15-92, 144-205`.
- **Mechanism:**
  - `.theme-pixquare-classic` defines `--bevel-lo: #24262a` (for dark bevel drop shadows) and `--text: #16181c` (for dark ink on `#c6cbd2` panels).
  - Global `input[type='text'], input[type='number'], input[type='search'], .numeric-input` (`styles.css:160-171`) sets `background: var(--bevel-lo); color: var(--text);`, and `input[type='range']::-webkit-slider-runnable-track` (`styles.css:192`) also uses `background: var(--bevel-lo)`.
  - Measured contrast in `pixquare-classic` (`screenshots/theme-pixquare-classic-inputs.png`):
    - `new-name` (`input`): `rgb(122, 126, 134)` vs `rgb(75, 80, 89)` placeholder/value = **1.99:1** (unreadable).
    - `new-width` (`NumericInput`): `rgb(122, 126, 134)` vs `rgb(22, 24, 28)` = **4.36:1** (fails WCAG AA 4.5:1).
    - `<select>` chevron SVG (`styles.css:148`) hardcodes `fill='%238f98a6'` instead of inheriting `--muted` / `--text`.
- **Fix Pattern:** Add explicit `--input-bg` and `--slider-track-bg` tokens to theme definitions + `themeColors.ts` custom theme derivation (`themeColors.ts` already passes unit & `theme-colors.spec.ts` checks for `--accent`, `--panel`, `--text`).

### 2.3 Hardcoded `z-index` Layering Fragmentation (`BUG-UI-005` — VERIFIED)
- **Location:** `apps/studio-web/src/styles.css:27-38` (`--z-*` tokens) vs ~40 explicit integer rules.
- **Findings:**
  - Token ladder defines `--z-hud` through `--z-toast` (`33–42`).
  - Numerous subsystems bypass the tokens with raw integers: `2`, `6`, `8`, `15`, `16`, `25`, `35`, `40`, `42`, `90` (for example, `TilesetSlicerDrawer` uses `z-index: 90`).
  - `floatingStack.ts` dynamically raises active floating windows (`Preview`, `Reference`, `Symmetry`, `AdditionalTools`); if hardcoded workspace drawers (`90`) exceed modal/popover tokens (`40–42`), drawers/popovers can render in inverted visual order.
- **Fix Pattern:** Map every non-local stacking rule to a single ordered `--z-*` scale (`base < hud < dock < floating-ceiling < popover < drawer < modal < toast`).

### 2.4 Horizontal Overflow Without Scroll Affordance (`BUG-UI-003`, `BUG-UI-007` — VERIFIED)
- **Evidence Screenshots:** `screenshots/desktop-1280-baseline.png`, `screenshots/theme-dark-citrus.png`, `screenshots/workspace-tilemap.png`.
- **Verified Truncations / Clips at `1280×800`:**
  1. **Timeline Toolbar:** `layer-multiselect-toggle` (`"Select"`) renders clipped as `"Selec"` inside `.layers-panel .timeline-toolbar` (`overflow-x: auto; scrollbar-width: none`).
  2. **Palette Panel Header:** `"PALETTE"` truncates to `"PALE..."` at default dock width (`248px`) due to 6 trailing action icons + swatch count badge.
  3. **Settings Dialog Tabs:** `"Storage & Backup"` clips at `"Storage & B"` inside the Settings modal tablist.
  4. **Tilemap Left Sidebar (`TILES`):** `"Import Image"` and `"From 2D (blank)"` buttons truncate to `"Import Ima..."` and `"From 2D (b..."` in the 240px side pane.

---

## 3. Additional Components Verified Healthy (`VERIFIED`)
- **Theme Token Engine & Custom Cloning (`theme-colors.spec.ts`, `community-themes.spec.ts`):** Modifying any swatch in `StudioColorField` cleanly clones presets into `'custom'`, persists across reload, updates `color-scheme` (`light` vs `dark`), and enforces single-anchor `ColorPickerModal` placement.
- **Floating Panels (`floating-windows.spec.ts`, `floating-panel-controls.spec.ts`, `floating-position.spec.ts`):** Dragging, resizing, collapsing, docking/undocking, and position persistence all pass E2E suites.
- **NumericInput (`numeric-input.spec.ts`):** Decimal/integer validation, clamp-on-blur, Enter commit, and Escape revert pass all 4 E2E tests.
