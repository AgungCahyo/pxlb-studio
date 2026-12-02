# PXLB Studio — UI Compaction & Styling Overhaul Report

## Summary

Completed a product-wide UI compaction, control styling, icon consistency, and responsive polish pass across `apps/studio-web` while preserving the pixel-art bevel aesthetic (`--bevel-hi`, `--bevel-lo`, `--border`, `--panel`, `--panel-raised`, `--accent`) across Dark, Classic Light, Dark Citrus, and custom themes, as well as all `data-testid`, `aria-label`, and functional contracts.

---

## 1. Shared Icons & Design Primitives

- **Pixel Close Icon (`apps/studio-web/src/editor/icons.tsx`, `apps/studio-web/src/editor/iconPacks.ts`)**:
  - Added `'close'` to `IconName`, `PIXEL_ICONS`, and `ICON_FILENAME_ALIASES` so every dismiss/close/clear button uses a dedicated crisp 16×16 pixel `×` icon instead of rotated chevrons (`<Icon name="chevron" />`) or raw text glyphs (`×` / `✕`).
- **Base Interactive & Form Primitives (`apps/studio-web/src/styles.css`)**:
  - Added pressed bevel depression (`button:active`) and consistent `:focus-visible` outlines (`--focus`).
  - Replaced unstyled native form controls with custom pixel-styled `<select>` (crisp SVG chevron indicator + bevel border), `.numeric-input` / `input[type="text"|"number"|"search"]`, `input[type="range"]` (track + square bevel thumb), and `input[type="checkbox"]` (pixel checkmark).
  - Fixed `background:` shorthand overrides on `.new-document select`, `.gesture-config select`, `.layer-blend-select`, `.symmetry-card-bottom select`, `.gallery-new-form select`, `.layer-props-row select`, and `.create-field select` to use `background-color:` with preserved right padding so custom pixel arrows remain visible everywhere.
  - Added `.button-danger` and `.button-subtle` variants and separated text `.mini-button` buttons from icon-only `.mini-button:has(> .icon:only-child)` and `.icon-pack-slot .mini-button`.
  - Scoped dock collapse chevron rotation strictly to `.dock-panel .dock-head > .mini-button:last-child` so close buttons in non-collapsible popovers/windows are not rotated.

---

## 2. HUD Bar & Status Bar

- Updated `TopHudBar.tsx`, `CommunityBridge.tsx`, and `styles.css`:
  - Compacted `.icon-button` / `.tool-button` HUD buttons to 28×28px with consistent bevels and active states.
  - Tightened `.document-title` (`max-width: min(180px, 16vw)`) and compacted `.new-document`, `.more-tools-popover`, and `.community-bridge` buttons/links.
  - Refined `.statusbar` vertical dividers, truncation rules, and `.zoom-pill-btn` bevel interaction.

---

## 3. Settings, Modals & Secondary Dialogs

- Updated `SettingsModal.tsx`, `CanvasToolsDialogs.tsx`, `ExportModal.tsx`, `KeyboardShortcutsModal.tsx`, `HandyJoystick.tsx`, `OnboardingModal.tsx`, and `styles.css`:
  - Compacted `.settings-tabs`, `.settings-body`, `.select-row`, `.check-row`, `.artwork-stats-row`, `.export-body`, the 3×3 canvas anchor grid, and `.preset-load-btn`.
  - Converted plain text/unstyled buttons in `LayerDialogs.tsx`, `AdditionalToolsModal.tsx`, `TilesetPanel.tsx`, and `FloatingPanels.tsx` to `.button`, `.button-subtle`, `.button-accent`, and `.button-danger`.

---

## 4. Floating Panels & Secondary Tools

- Standardized close buttons to `<Icon name="close" />` across `FloatingToolPanel.tsx`, `FloatingPanels.tsx` (`PreviewWindow`, `ReferenceBoard`, pinned reference board, `SymmetryPanel`, `PalettePlacementModal`), `ColorPickerModal.tsx`, `QuickActionMenu.tsx`, `SliderPopovers.tsx`, `GalleryOverlay.tsx` (also upgrading the gallery info trigger `'i'` to `<Icon name="info" />`), `TilesetPanel.tsx`, `LayerDialogs.tsx`, and `AdditionalToolsModal.tsx` (`.ignored-chip` close icon).
- Kept desktop `.tool-panel .tool-panel-close` compact (`22px × 22px` via `.dock-head > .mini-button`), reserving `36px` / `44px` close sizing for `.tool-panel.sheet` and mobile/coarse-pointer layouts.
- Added bevel styling and alignment to `.segment-row button`, `.color-chip-row button`, `.fx-add-bar button`, `.ignored-chip`, and active styling for `.preset-chips button.active`.

---

## 5. Responsive Layout & Touch Targets

- Fixed `@media (max-width: 620px)` `.select-row input` selector with `:not([type='range']):not([type='checkbox'])` so mobile checkboxes and sliders inside `.select-row` do not stretch.
- Upgraded `.tool-panel.sheet` and `.color-picker-modal.sheet` interactive action buttons, close buttons, tabs, selects, and text/numeric inputs to `44px` touch targets on narrow mobile viewports (`max-width: 620px`), while keeping swatches, checkboxes, and slider tracks compact.
- Added `36px–40px` touch targets on `.settings-tab` and modal footer actions under `@media (pointer: coarse), (max-width: 768px)` without exceeding mobile dock height budgets.

---

## 6. Verification Results

- **`npm run check`** (typecheck + `guard:boundaries` + `vitest run`): **Passed** — 55 test files, 373 tests passed.
- **`compile_applet` & `lint_applet`**: **Passed** — production build compiled cleanly and TypeScript checks passed with zero errors.
- **Playwright E2E Verification**:
  - `e2e/production-workflow.spec.ts`: **7/7 passed** (including `1280×800` desktop & `390×844` mobile zero-overflow and `>=44px` touch target assertions).
  - `e2e/floating-panel-controls.spec.ts`: **4/4 passed**.
  - `e2e/tool-panels.spec.ts`: **6/6 passed** (including mobile sheet & touch close tests).
  - `e2e/language.spec.ts`: **1/1 passed**.
  - `e2e/storage-location.spec.ts`: **2/2 passed** (including mobile touch targets & zero horizontal overflow).
  - `e2e/panel-interactions.spec.ts`: **2/3 passed** (1 failure on line 203 calling `openEditor(page)` a second time in the same page session due to pre-existing landing/portal `openEditor` redirect behavior in `e2e/helpers.ts`).
  - `e2e/compact-workspace.spec.ts`: **2/3 passed** (`320×568` dock/canvas clearance, narrowed panel headers, and `390×844` mobile workflow passed; loop test failed on iteration 2 calling `openEditor(page)` twice in the same page session due to the same pre-existing `helpers.ts` / portal behavior).
  - `e2e/editor.spec.ts`: **54/57 passed** (3 pre-existing failures: `editor.spec.ts:680` and `editor.spec.ts:702` calling `openEditor(page)` repeatedly in a loop, and `editor.spec.ts:2436` `GAL-FIL-003` reload routing behavior). Zero regressions introduced by UI compaction/styling edits.
