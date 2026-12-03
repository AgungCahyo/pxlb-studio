# PXLB Studio — UI Polish & Interaction Audit Report

**Document:** `docs/implementations/UI-POLISH-INTERACTION-AUDIT-REPORT.md`  
**Date:** 2026-12-03  
**Workspace:** `/app/applet` (`apps/studio-web`)  
**Scope:** Studio-wide Micro-interactions, Keyboard Navigation, Focus Return, Input Consistency, and State Hierarchy

---

## 1. Executive Summary

As PXLB Studio evolved to support full 2D pixel-art editing, procedural 3D extrusion, multi-level bevel systems, 3D character reconstruction, and multi-format publishing, consistency across visual styling was established. However, prolonged user sessions revealed subtle behavioral discrepancies between dialogs, popovers, numeric inputs, and floating panels.

In accordance with product guidance, **no major new editing features or disruptive redesigns were introduced**. Instead, this milestone established **comprehensive behavioral consistency** across the studio:
1. **Escape Dismiss & Focus Restoration**: Every dropdown, context menu, and popover dismisses cleanly on `Escape` and outside pointerdown, reliably restoring focus to its trigger element without colliding with nested portals.
2. **Keyboard Navigation & Roving Focus**: All tablists (`SettingsModal`, `ColorPickerModal`, `ExportModal`, `CanvasToolsDialogs`) adhere to WAI-ARIA tablist patterns supporting `ArrowLeft`, `ArrowRight`, `Home`, and `End` navigation with roving `tabIndex`.
3. **Unified Numeric Input Behavior**: All numeric inputs utilize `NumericInput.tsx` with unified draft typing, constraint evaluation, and `Escape` key draft reversion prior to popover dismissal.
4. **Predictable Panel Collapse & Resize**: Panels enforce consistent `aria-expanded` attributes, informative tooltips, and double-click-to-reset capabilities on width, height, and corner resize handles.
5. **Zero-Match & Empty Search States**: Dynamic filter inputs across Settings (shortcuts search, icon pack search) and Gallery overlay render responsive zero-match empty states with reset guidance.
6. **14-Locale Tooltip & Label Parity**: All new UI strings and tooltips are synchronized across English and all 13 translated locales without placeholder discrepancies.

---

## 2. Core Behavioral Consistencies Implemented

### 2.1 Unified Popover Dismissal & Focus Return (`usePopoverDismiss`)

A reusable React hook (`apps/studio-web/src/editor/components/usePopoverDismiss.ts`) was implemented and wired across all studio popovers and menus:
- **Top HUD & Navigation**:
  - `NewDocumentPopover` (in `TopHudBar.tsx`)
  - `MoreToolsPopover` (in `TopHudBar.tsx`)
  - `WorkspacePanelsPopover` (in `WorkspacePanelsPopover.tsx`)
  - `QuickActionMenu` (in `QuickActionMenu.tsx`)
  - `StatusBarAndPopovers` (Zoom presets menu in `StatusBarAndPopovers.tsx`)
- **Slider Rails & Panels**:
  - `BrushSizeBoardPopover` (in `SliderPopovers.tsx`)
  - `BrushOpacityPopover` (in `SliderPopovers.tsx`)
  - `BookmarkDropdown` (in `SliderPopovers.tsx`)
  - `LeftSliderRail` bookmark dropdowns (in `LeftSliderRail.tsx`)
- **Timeline & Layers**:
  - `NewLayerTypePopover` (in `LayerDialogs.tsx`)
  - `LayerContextMenuPopover` (in `LayerDialogs.tsx`)
  - `FrameContextMenuPopover` (in `LayerDialogs.tsx`)
  - `FrameTagPopover` (in `LayerDialogs.tsx`)
  - `CelContextMenuPopover` (in `LayerDialogs.tsx`)
- **Floating Panels & Submenus**:
  - `PalettePanel` Presets, Tools, Edit swatches submenus (in `FloatingPanels.tsx`)
  - `GalleryOverlay` backup info dialog (`gallery-backup-dialog`)

**Behavioral Contract**:
- Dismisses upon pressing `Escape`.
- If an uncommitted draft or nested portal (`.color-picker-modal`, `.studio-modal-backdrop`) handles the keydown event, dismissal is deferred until the child closes or reverts.
- Returns focus to `triggerSelector` upon dismissal, preventing focus from being dropped onto `document.body`.
- Ignores outside pointer clicks when the user clicks inside trigger buttons or color picker portal backdrops.

### 2.2 WAI-ARIA Tablists & Roving Keyboard Focus (`tablistKeyboard.ts`)

A shared keyboard handler (`apps/studio-web/src/editor/components/tablistKeyboard.ts`) standardizes tab navigation across all multi-tab modals:
- `SettingsModal.tsx`: Navigation across General, Canvas, Drawing, Features, and Keyboard Shortcuts tabs.
- `ColorPickerModal.tsx`: Navigation across Palette, RGB, HSL, and Wheel color tabs.
- `ExportModal.tsx`: Navigation across PNG, Sprite Sheet, GIF, 3D GLB, and Project formats.
- `CanvasToolsDialogs.tsx`: Navigation across Guidelines & Grids dialog tabs and Brush Presets tabs.

**Keyboard Specifications**:
- `ArrowRight` / `ArrowDown`: Moves focus and selects the next tab (wraps from last to first).
- `ArrowLeft` / `ArrowUp`: Moves focus and selects the previous tab (wraps from first to last).
- `Home`: Immediately selects the first tab.
- `End`: Immediately selects the last tab.
- Selected tab retains `tabIndex={0}`; unselected tabs retain `tabIndex={-1}`.

### 2.3 Unified Numeric Inputs & Draft Reversion (`NumericInput.tsx`)

Numeric inputs previously scattered across raw `<input type="number">` elements were unified into `apps/studio-web/src/editor/input/NumericInput.tsx`:
- **New Document Modal**: Width and Height dimension inputs with min `1` and max device RAM limits.
- **Character Reconstruction**: Part bounding box controls (`X`, `Y`, `W`, `H`) in `CharacterReconstructionSection.tsx`.
- **Color Picker**: RGB channel inputs (0–255) in `ColorPickerModal.tsx`.
- **Timeline & Layer Context**: Cel Z-index and frame duration inputs.

**Input Behavior Contract**:
- **Draft State**: Typing maintains local draft state without premature document mutation.
- **Escape Key**: If dirty or invalid, pressing `Escape` reverts the input to the last committed value (`String(value)`) and clears error tooltips without dismissing the surrounding dialog. Pressing `Escape` a second time dismisses the parent dialog.
- **Commit Triggers**: Valid drafts commit on `Enter` or `onBlur`. In real-time sliders or color channels, `commitOnValidChange={true}` commits valid values instantaneously.

### 2.4 Panel Collapse, Reorder & Resize Resets

To eliminate arbitrary resizing behaviors, all resizable floating and docked panels (`PalettePanel`, `GesturePadPanel`, `PreviewFloatWindow`, `ReferenceBoard`, `SymmetryPanel`) now provide:
- **ARIA Attributes**: `aria-expanded={open}` on all collapse/expand toggle buttons.
- **Accessible Descriptions**: Informative `title` and `aria-label` attributes distinguishing between top-edge height resize, left/right width resize, and corner dimension resize handles.
- **Double-Click Reset**:
  - Width handle double-click resets width to default preset (e.g., `DEFAULT_PALETTE_WIDTH = 248px`).
  - Height handle double-click resets height to default automatic layout (`null`).
  - Preview & Reference window handles double-click reset to default initial bounds.

### 2.5 Structured Settings Navigation & Empty States

As configuration options grew, the Drawing settings tab was reorganized into semantic `.studio-section` cards:
1. `settings-section-drawing-tools`: Brush smoothing, pixel perfect, contour modes, and line guides.
2. `settings-section-drawing-gestures`: Gesture pad sensitivities, double-tap shortcuts, and canvas touch gestures.
3. `settings-section-drawing-input`: Stylus pressure curves, palm rejection, and mouse wheel behavior.

**Zero-Match Filter States**:
- **Keyboard Shortcuts Search**: Shows `data-testid="shortcuts-empty-state"` with feedback: *"No shortcuts match “{query}”"*.
- **Icon Pack Search**: Shows `data-testid="icon-pack-empty-state"` with feedback: *"No icons match “{query}”"*.
- **Gallery Search**: Shows `data-testid="gallery-search-empty-state"` when search returns zero matching projects.

---

## 3. Localization Parity (14 Locales)

All new keys introduced for section headers, search zero-match states, and tooltips were integrated with full placeholder parity (`{query}`, `{key}`) across 14 locales:
- `en`, `de`, `es`, `fr`, `id`, `it`, `ja`, `ko`, `nl`, `pl`, `pt`, `th`, `zh-Hans`, `zh-Hant`.

New locale keys registered in `deltaKeys.ts` and translated across all `delta<Lang>.ts` files:
- `settings.iconPack.noMatch`
- `gallery.noSearchMatch`
- `gallery.noSearchHint`
- `settings.drawing.sectionTools`
- `settings.drawing.sectionGestures`
- `settings.drawing.sectionInput`

Locale integrity verified via Vitest:
`npx vitest run apps/studio-web/src/editor/locale.test.ts` (7/7 tests passed).

---

## 4. Verification & Automated Testing

### 4.1 Vitest Unit & Integration Suites
Ran monorepo validation check:
```bash
npm run check
```
**Results**:
- **61 test suites passed** (100%).
- **434 unit/integration tests passed** (100%).
- `numericDraft.test.ts`, `locale.test.ts`, `themeColors.test.ts`, `canvasLimits.test.ts`, `conversion.test.ts`, etc. all passed.

### 4.2 Playwright E2E Interaction Test Suite
Executed end-to-end browser suite:
```bash
npx playwright test apps/studio-web/e2e/interaction-polish.spec.ts --config apps/studio-web/playwright.config.ts
```
**Results (4/4 passed)**:
1. `dropdowns and popovers close on Escape and restore focus to trigger` (4.2s) — Verified layer types menu, zoom status menu, and new document dialog close on Escape and restore focus.
2. `tablists support WAI-ARIA ArrowLeft, ArrowRight, Home, and End roving focus` (5.6s) — Verified roving focus across settings tabs, drawing studio-section cards, and zero-match search empty states.
3. `numeric inputs revert uncommitted draft or error on Escape key` (3.7s) — Verified draft 999 reverts to 32 on first Escape, and closes popover on second Escape.
4. `palette panel submenus close on Escape and handle double-click resize resets` (3.7s) — Verified palette presets submenu Escape dismissal and double-click resize reset.

### 4.3 Production Compilation
```bash
npm run build
```
- Built `apps/studio-web` in 1.52s with zero TypeScript or Rollup bundling errors.

---

## 5. Conclusion & Next Steps

PXLB Studio's interface now behaves as a cohesive, professional workstation:
- Micro-interactions, keyboard traversal, and focus states are predictable.
- Error prevention and draft reversion protect users from accidental data loss.
- Visual hierarchy and search feedback scale gracefully without requiring structural redesigns.
