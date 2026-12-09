# PXLB Studio — CSS Architecture Audit & Refactoring Report

**Date:** December 9, 2026  
**Scope:** Refactoring monolithic `apps/studio-web/src/styles.css` (17,006 lines) into a layered modular CSS architecture under `apps/studio-web/src/styles/` without changing visual appearance, theme behavior, responsive layouts, cascade semantics, or introducing new styling dependencies.  
**Entry Point:** `apps/studio-web/src/main.tsx:6` (`import './styles.css'`) -> `apps/studio-web/src/styles.css` (30-line `@import` orchestrator importing 29 modular stylesheets).

---

## 1. Original CSS Structure

Before refactoring, `apps/studio-web/src/styles.css` was the single `.css` file in the monorepo, containing **17,006 lines** across interleaved sections of base tokens, editor chrome, popovers, responsive breakpoints, 3D volumetric workspace, tileset/tilemap workspaces, portal/legal views, and the immersive landing page:

| Original Metric | Count |
| --- | --- |
| Total lines | 17,006 |
| Total style rule blocks | 2,274 |
| Unique top-level rule selector strings | 1,925 |
| `@media` rule blocks | 33 |
| `@keyframes` blocks | 1 (`marching-ants`) |
| Unique CSS class tokens | 1,310 |
| React components referencing CSS classes | Static + dynamic template-literal bindings |

---

## 2. Target Modular Architecture (29 Modules in 7 Layers)

`apps/studio-web/src/styles.css` now imports modules strictly in original cascade order across seven responsibility directories:

| Layer & Module | Lines | Rules | Primary React / TS Consumers |
| --- | --- | --- | --- |
| **01-foundation** | | | |
| `01-foundation/tokens-and-themes.css` | 98 | 6 | Global `:root` + `.theme-retro-dark`, `.theme-pixquare-classic`, `.theme-dark-citrus` tokens |
| `01-foundation/primitives.css` | 209 | 25 | `StudioDashboardPage.tsx`, `CanvasToolsDialogs.tsx`, `FloatingPanels.tsx`, `GalleryOverlay.tsx`, `LayerDialogs.tsx`, `TilesetPanel.tsx` |
| `01-foundation/animations.css` | 6 | 1 | `CanvasViewportOverlays.tsx` (`marching-ants` keyframe) |
| **02-layout** | | | |
| `02-layout/shell.css` | 106 | 20 | `App.tsx`, `SettingsModal.tsx`, `TimelinePanel.tsx`, `MobileTopBar.tsx` |
| `02-layout/responsive-desktop.css` | 559 | 109 | `TimelinePanel.tsx`, `App.tsx`, `TopHudBar.tsx`, `FloatingPanels.tsx`, `SettingsModal.tsx` |
| `02-layout/responsive-compact.css` | 466 | 80 | `App.tsx`, `TopHudBar.tsx`, `ColorPickerModal.tsx`, `FloatingPanels.tsx`, `WorkspacePanelsPopover.tsx` |
| `02-layout/resizers-and-modes.css` | 117 | 17 | `FloatingPanels.tsx`, `App.tsx`, `TimelinePanel.tsx`, `SettingsModal.tsx` |
| `02-layout/responsive-touch.css` | 76 | 13 | `TimelinePanel.tsx`, `SettingsModal.tsx`, `ContextActionRail.tsx`, `GalleryOverlay.tsx`, `LayerDialogs.tsx` |
| `02-layout/mobile-shell.css` | 1,080 | 136 | `MobileContextualDock.tsx`, `MobileTopBar.tsx`, `TimelinePanel.tsx`, `MobileToolStrip.tsx`, `App.tsx` |
| `02-layout/responsive-overrides.css` | 20 | 3 | `TilemapWorkspace.tsx`, `TilesetWorkspace.tsx`, `App.tsx`, `TimelinePanel.tsx`, `TopHudBar.tsx`, `SixFaceSwitcherStrip.tsx` |
| **03-components** | | | |
| `03-components/hud-popovers.css` | 418 | 46 | `WorkspacePanelsPopover.tsx`, `TopHudBar.tsx`, `SettingsModal.tsx`, `CanvasToolsDialogs.tsx`, `ExportModal.tsx` |
| `03-components/disclosure-and-inspector.css` | 645 | 80 | `SettingsModal.tsx`, `KeyboardShortcutsModal.tsx`, `CanvasToolsDialogs.tsx`, `ExportModal.tsx`, `AdditionalToolsModal.tsx`, `TilesetPanel.tsx` |
| `03-components/color-picker.css` | 207 | 27 | `ColorPickerModal.tsx`, `QuickActionMenu.tsx`, `StudioColorField.tsx`, `TilesetPanel.tsx` |
| `03-components/gallery.css` | 875 | 120 | `GalleryOverlay.tsx`, `SettingsModal.tsx`, `AdditionalToolsModal.tsx`, `CanvasToolsDialogs.tsx`, `TilesetPanel.tsx`, `ExportModal.tsx` |
| `03-components/slider-popovers.css` | 153 | 22 | `SliderPopovers.tsx`, `QuickActionMenu.tsx`, `ContextActionRail.tsx`, `LeftSliderRail.tsx` |
| `03-components/modals-and-dialogs.css` | 430 | 55 | `LayerDialogs.tsx`, `SettingsModal.tsx`, `FloatingPanels.tsx`, `CanvasToolsDialogs.tsx`, `ExportModal.tsx` |
| `03-components/extended-dialogs.css` | 1,677 | 210 | `TilesetPanel.tsx`, `EffectsPanel.tsx`, `FloatingPanels.tsx`, `HandyJoystick.tsx`, `GalleryOverlay.tsx`, `AdditionalToolsModal.tsx` |
| `03-components/ia-popovers-and-themes.css` | 1,163 | 152 | `SettingsModal.tsx`, `UserGuideModal.tsx`, `InspectorPrimitives.tsx`, `CanvasToolsDialogs.tsx`, `TopHudBar.tsx`, `ExportModal.tsx` |
| **04-editor** | | | |
| `04-editor/top-hud.css` | 484 | 56 | `TopHudBar.tsx`, `App.tsx`, `LayerDialogs.tsx`, `TilemapWorkspace.tsx`, `TilesetWorkspace.tsx`, `MobileTopBar.tsx` |
| `04-editor/rails-and-viewport.css` | 1,017 | 119 | `CanvasViewportOverlays.tsx`, `LeftSliderRail.tsx`, `App.tsx`, `ContextActionRail.tsx`, `SliderPopovers.tsx` |
| `04-editor/floating-panels.css` | 340 | 44 | `FloatingPanels.tsx`, `TilesetPanel.tsx`, `App.tsx`, `ColorPickerModal.tsx`, `TimelinePanel.tsx`, `HandyJoystick.tsx` |
| `04-editor/bottom-dock.css` | 990 | 135 | `TimelinePanel.tsx`, `FloatingPanels.tsx`, `App.tsx`, `LayerDialogs.tsx`, `TilesetPanel.tsx`, `TilemapWorkspace.tsx` |
| `04-editor/layers-tree.css` | 227 | 32 | `TimelinePanel.tsx`, `LayerDialogs.tsx`, `GalleryOverlay.tsx`, `TilemapWorkspace.tsx` |
| `04-editor/statusbar.css` | 122 | 18 | `StatusBarAndPopovers.tsx`, `App.tsx` |
| **05-workspaces** | | | |
| `05-workspaces/three-d-workspace.css` | 1,885 | 241 | `ThreeSidePanel.tsx`, `SixFaceSwitcherStrip.tsx`, `PixelTo3dCanvasesPanel.tsx`, `PixelTo3dContextualBar.tsx`, `CharacterReconstructionSection.tsx`, `ThreeCanvasViewport.tsx` |
| `05-workspaces/tile-workspaces.css` | 1,021 | 127 | `TilemapWorkspace.tsx`, `TilesetWorkspace.tsx`, `TilesetSlicerDrawer.tsx`, `TilePropertiesPopover.tsx`, `TilesetSourcePreviewCanvas.tsx` |
| **06-pages** | | | |
| `06-pages/portal-and-legal.css` | 738 | 94 | `StudioDashboardPage.tsx`, `CommunityBridge.tsx`, `CreateProjectPage.tsx`, `LegalPages.tsx`, `OnboardingModal.tsx`, `PublicFooter.tsx` |
| `06-pages/landing-world.css` | 1,434 | 190 | `StudioLandingPage.tsx`, `PixelParallaxWorld.tsx` |
| **07-utilities** | | | |
| `07-utilities/accessibility.css` | 6 | 1 | `CanvasViewportOverlays.tsx` (`.sr-only`) |

**Post-Refactoring Totals:** 29 modules + 1 entry file, **16,569 module lines** (-437 redundant/obsolete lines vs 17,006), **2,179 style rule blocks**, **31 `@media` blocks**, **1 `@keyframes`**, **1,268 unique classes**, 0 brace imbalances.

---

## 3. Duplicate & Conflicting Rules Resolved (Phase 4)

Verified duplicate or 100%-shadowed declarations were consolidated without altering winning cascade values:

1. **`04-editor/top-hud.css` & `04-editor/rails-and-viewport.css`**:
   - Separated `.button { padding: 0 8px; }` off `.icon-button` (where `padding: 0` immediately won), and eliminated duplicate `.history-pair .icon-button` box-shadow overrides by moving the effective rule cleanly into `rails-and-viewport.css` with explicit `border-radius`/`background`.
2. **`03-components/hud-popovers.css`**:
   - Removed dead `padding: 10px` on `.new-document, .more-tools-popover`, isolated `.new-document input { width: 90px; }` outside the overridden `.new-document input, .new-document select` rule, and merged split `.settings-popover` blocks.
3. **`03-components/modals-and-dialogs.css`**:
   - Removed shadowed `width: 52px` on text inputs inside `.ctx-field-row` / `.ctx-inline-form`.
4. **`02-layout/responsive-desktop.css`**:
   - Removed exact dead rules inside `@media (max-width: 820px)` and `@media (max-width: 620px)` that were completely shadowed downstream in `02-layout/responsive-compact.css` (e.g., superseded `.top-hud { flex-wrap: wrap }`, `.toolbox { order: 2 }`, old `.viewport` paddings, `.slider-rail { width: 38px }` immediately shadowed by `46px`, and duplicate `.statusbar`).
   - Preserved intentional partial overrides across `responsive-desktop.css` -> `responsive-compact.css` (14 remaining cross-block rule pairs) where later blocks only refine a subset of properties.
5. **`03-components/extended-dialogs.css`**:
   - Merged effective `.joystick-slot-row` declarations (`gap: 6px; padding: 4px 0; align-items: center; font-size: 12px`) into the primary definition and removed the shadowed collision.
6. **`02-layout/responsive-touch.css`**:
   - Combined two adjacent identical `@media (pointer: coarse), (max-width: 768px)` blocks into one block.

---

## 4. Confirmed Obsolete Rules Removed (Phase 5) & Dynamic Class Safety

Every removed selector below was confirmed to have **zero literal or dynamic/template consumers** across `apps/` and `packages/`:

- **`03-components/extended-dialogs.css`**: Removed `.additional-tools-dialog`, `.additional-tools-tabs`, `.histogram-bar`, legacy `.joystick-settings-*` / `.joystick-catalog-*` / `.joystick-slot-list`, and obsolete `.anchor-cell` / `.anchor-cell.active` selector aliases (retaining `.anchor-grid-3x3 button` used by `CanvasToolsDialogs.tsx`). Preserved `.tile-drop-swap` after verifying dynamic template `tile-drop-${reorderMode}` in `TilesetPanel.tsx`.
- **`06-pages/portal-and-legal.css`**: Removed retired pre-redesign `.landing-*` styling rules (`.landing-main`, `.landing-hero`, `.landing-kicker`, `.landing-lead`, `.landing-cta-*`, `.landing-meta-row`, `.landing-legal-inline`, `.landing-capabilities`, `.landing-cap-card`), while keeping `StudioLandingPage.tsx`'s active `.pxlb-*` rules in `06-pages/landing-world.css`.
- **`03-components/disclosure-and-inspector.css`**: Removed unused `.studio-disclosure-toggle`, `.artwork-stats-header`, `.artwork-stats-title`.
- **`05-workspaces/three-d-workspace.css`**: Removed unused `.three-slider-field`, `.layer-three-badge*`, `.three-char-paper-btn`, `.has-volumetric-strip*`.
- **`05-workspaces/tile-workspaces.css`**: Removed unused `.tile-ws-zoom-val`, `.tile-ws-layer-opacity`, and shadowed `.tile-ws-left { overflow-y: auto; }` duplicate.
- **`04-editor/floating-panels.css` & `03-components/hud-popovers.css`**: Removed unused `.symmetry-color-input` and `.symmetry-fields`.
- **`04-editor/bottom-dock.css` & `02-layout/responsive-compact.css`**: Removed unused `.timeline-row-top-row` rules.
- **`02-layout/responsive-touch.css` & `03-components/modals-and-dialogs.css`**: Removed unused `.modal-footer button` and `.icon-pack-slot-actions` selectors (retaining `.icon-pack-slot .mini-button`).

Dynamic class families preserved intact via template-literal verification: `dock-align-*`, `dock-side-*`, `dock-width-handle-*`, `layers-dock-*`, `handle-*`, `drop-*`, `tile-drop-*`, `status-*`, `theme-*`, `view-*`, `is-*`, `role-*`, `aspect-*`.

---

## 5. Remaining Technical Debt (Intentionally Preserved Out-of-Scope Issues)

To preserve strict visual equivalence during structural migration, pre-existing defects documented in `audit/stabilization/BUG_INVENTORY.md` remain intentionally untouched for the dedicated Stabilization fix wave:

1. **`BUG-UI-001` (Icon-Only `.mini-button.active` Override):** `.mini-button:has(> .icon:only-child)` in `04-editor/bottom-dock.css` still overrides `.mini-button.active` background/color.
2. **`BUG-UI-002` & `BUG-UI-006` (Light Theme `pixquare-classic` Tokens):** Inputs continue using `--bevel-lo` (`#dfe2e9` / `#20242c` contrast deficit) and hardcoded `#8f98a6` `<select>` SVG chevron.
3. **`BUG-UI-005` (Z-Index Token Consistency):** ~40 hardcoded numeric `z-index` values remain interleaved alongside `--z-*` tokens.
4. **`BUG-RS-001`..`BUG-RS-005` (Mobile/Tablet Sizing & Overflow):** Responsive layout/hit-target bugs in `02-layout/mobile-shell.css` and `02-layout/responsive-compact.css` remain untouched so behavior matches baseline prior to dedicated stabilization fixes.
5. **Cascading Refinement Pairs:** 14 cross-block rule pairs (e.g., `.studio` across `primitives.css`/`shell.css`, `.more-tools-popover` across `hud-popovers.css`/`ia-popovers-and-themes.css`, `.gallery-card` in `gallery.css`, `.tile-ws-right` in `tile-workspaces.css`, and partial responsive deltas between `responsive-desktop.css` and `responsive-compact.css`) remain split across original cascade points for safety; future consolidation should merge them inside component CSS modules once responsive bugs (`BUG-RS-*`) are fixed.

---

## 6. Verification & Regression Evidence

### Build, Typecheck, Lint & Unit Suite
- `npm run check` (`typecheck && guard:boundaries && vitest`): **PASS** (`85` test files, `517` tests passed).
- `compile_applet` & `lint_applet`: **PASS**.

### Playwright End-to-End Suites
- `apps/studio-web/e2e/theme-colors.spec.ts`: **PASS** (1/1)
- `apps/studio-web/e2e/tileset-tilemap.spec.ts`: **PASS** (4/4)
- `apps/studio-web/e2e/landing-redesign.spec.ts`: **PASS** (4/4)
- `apps/studio-web/e2e/compact-workspace.spec.ts`: **2/3 PASS** (`palette header and timeline buttons...` and `phone workspace still paints...` passed; `keeps the canvas clear of the dock across phone, tablet, and desktop viewports` exceeded the single-test 30s default timeout while looping through all 12 full `openEditor` browser reloads).

### Computed CSS & Pixel Parity (Pre-Refactor Baseline vs. Post-Phase-5)
Headless Chromium comparison across all 8 critical views (`1280×800` Desktop `retro-dark`, `pixquare-classic`, `dark-citrus`, `Tilemap`, `3D Volumetric`, `768×1024` Tablet, `390×844` Mobile, and `1280×800` Landing Page) and 14 structural selectors (`studio`, `topHud`, `toolbox`, `viewport`, `bottomDock`, `statusbar`, `toolBrush`, `modeTrigger`, `colorToggle`, `sliderRail`, `contextRail`, `layersPanel`, `tileRail`, `volRail`):
- **Computed CSS & Bounding Rect Metrics:** **100% Identical (`METRICS EQUAL: true`)** — every sampled width, height, x/y coordinate, background color, border color, z-index, font-size, and padding matched the pre-refactor baseline byte-for-byte.
- **Screenshot Visual Parity:**
  - `desktop-3d.png`: **0.00% diff** (0 changed pixels).
  - `desktop-dark-citrus.png`, `desktop-retro-dark.png`, `desktop-pixquare-classic.png`, `tablet-768.png`, `mobile-390.png`: identical layout and styling; 0.09%–2.40% pixel delta strictly confined to ephemeral status toast timing and live bottom-right statusbar clock text.
  - `landing-1280.png`: 0.28%–0.46% live animated 2.5D WebGL/canvas world frame delta.
  - Phase 3 pure structural split achieved **7/7 byte-for-byte identical Studio PNG captures**.
