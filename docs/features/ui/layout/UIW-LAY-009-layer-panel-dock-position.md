# UIW-LAY-009 — Layer Panel Dock Position Selection

## A. Overview
- **Feature ID**: `UIW-LAY-009`
- **Feature Name**: Layer panel dock position selection
- **System / Subsystem**: `UI & Workspace` / `Workspace Layout` (`UIW-LAY`)
- **Purpose**: Allows artists to dock the Layer & Timeline panel (`TimelinePanel`) to the **Bottom**, **Left**, or **Right** edge of the workspace via **Settings → General → Layer panel position**, preserving full panel collapse/expand, resizing, persistence, Left-Hand Mode compatibility, and overlap-free edge rails across desktop, tablet, and mobile viewports.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/settings/general.md` (§5 Layer panel position)

## B. Functionality
- **Settings Selector (`SettingsModal.tsx`)**:
  - Adds **Layer panel position** (`data-testid="settings-layer-panel-position"`) under **Settings → General** with three options: **`Bottom`** (default), **`Left`**, and **`Right`** (`LayerPanelDockPosition = 'bottom' | 'left' | 'right'`).
- **Workspace Preference Normalization & Persistence (`workspaceDefaults.ts`, `useToolAndWorkspaceState.ts`)**:
  - Defaults `layerPanelPosition` to `'bottom'` in `DEFAULT_PREFS`.
  - Normalizes loaded/updated preferences via `normalizeLayerPanelPosition` and `normalizeWorkspacePrefs` so invalid or legacy values safely fall back to `'bottom'` while persisting valid selections in `localStorage`.
- **Dual Dock Modes & Side-Width Resizing (`TimelinePanel.tsx`, `App.tsx`)**:
  - When `'bottom'`, `TimelinePanel` renders inside `.bottom-dock` alongside Gesture Pad and Palette with its existing vertical `dock-height-handle` (`data-testid="dock-height-handle"`).
  - When `'left'` or `'right'`, `TimelinePanel` mounts directly inside `.workspace` as `.layers-panel.dock-side.dock-side-{left|right}` with `data-dock-position={dockPosition}` and renders an inner-edge horizontal resize handle (`data-testid="dock-width-handle"`) supporting pointer drag (`220px..460px`) and double-click width toggle (`296px <-> 380px`).
  - **Reset workspace layout** restores `layerPanelPosition: 'bottom'` and `sideDockWidth: 296`.
- **Overlap-Free Adaptive Layout (`styles.css`)**:
  - Defines `--layers-side-effective-width`, `--layers-left-offset`, and `--layers-right-offset` on `.workspace` (`0px` when docked Bottom or collapsed, `calc(var(--layers-side-effective-width) + 6px)` when docked Left/Right and expanded).
  - Automatically shifts `.slider-rail`, `.context-rail`, `.corner-toggle.*`, `.bottom-dock`, `.viewport` padding, `.selection-options-bar`, `.preview-window`, `.reference-window`, `.symmetry-panel`, `.tileset-window`, `.slider-bookmark-popover`, `.brush-size-board`, and Left-Hand Mode (`.left-handed`) mirror positions without clipping or overlapping.
  - Restores `--dock-effective-height` to `--dock-base-height` (or `34px` when `.side-docks-collapsed`) when the Layer panel is docked to a side edge, and anchors internal layer/frame/cel/tag popovers downward inside `.layers-panel.dock-side`.
  - Adapts side-dock matrix layout and width clamps cleanly at `<= 820px` (tablet) and `<= 620px` (mobile).

## C. User Workflow
1. Open **Settings** from the top-left HUD and switch to the **General** tab.
2. Locate **Layer panel position** and choose **Bottom**, **Left**, or **Right**.
3. Close Settings — the Layer & Timeline panel immediately docks to the chosen edge while the side rails, bottom dock, canvas viewport, and floating windows reflow cleanly around it.
4. Drag or double-click the inner edge handle (`dock-width-handle`) in **Left** or **Right** mode to resize panel width, or collapse the panel via its header toggle without obstructing the adjacent rail.
5. Reload the studio to confirm persistence, or click **Reset workspace layout** under **Settings → Canvas** to return to the default **Bottom** dock.

## D. Technical Implementation
- **Preference Types & Control (`apps/studio-web/src/editor/components/SettingsModal.tsx`)**:
  - Exports `LayerPanelDockPosition`, adds `layerPanelPosition` to `WorkspacePreferences`, and renders `<select data-testid="settings-layer-panel-position">` in the `general` tab.
- **Defaults & Validation (`apps/studio-web/src/editor/config/workspaceDefaults.ts`)**:
  - Adds `layerPanelPosition: 'bottom'` to `DEFAULT_PREFS`, `normalizeLayerPanelPosition()`, and `normalizeWorkspacePrefs()`.
- **Workspace State (`apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts`)**:
  - Normalizes `prefs` on initialization and manages `sideDockWidth` / `setSideDockWidth` (`296` default).
- **Layer & Timeline Panel (`apps/studio-web/src/editor/components/TimelinePanel.tsx`)**:
  - Accepts `dockPosition`, `sideWidth`, and `onResizeSideWidth`, sets `data-dock-position` and `.dock-side` / `.dock-side-{left|right}` classes, and switches between `dock-height-handle` (Bottom) and `dock-width-handle` (Left/Right).
- **Workspace Composition (`apps/studio-web/src/App.tsx`)**:
  - Places `timelinePanelElement` inside `.bottom-dock` or `.workspace`, sets `.layers-dock-{bottom|left|right}` and `--layers-side-width`, and resets `layerPanelPosition` + `sideDockWidth` in `onResetLayout`.
- **Responsive Layout Styles (`apps/studio-web/src/styles.css`)**:
  - Uses `--layers-left-offset` / `--layers-right-offset`, `.layers-panel.dock-side` rules, top-anchored side-dock popovers, and `@media (max-width: 820px)` / `@media (max-width: 620px)` / `@media (max-height: 540px)` adaptations.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/wave1.test.ts:157-176`)**:
  - `Workspace layer panel dock position preferences (UIW-LAY-009)`: verifies `DEFAULT_PREFS.layerPanelPosition === 'bottom'`, `normalizeLayerPanelPosition`, and `normalizeWorkspacePrefs` fallback for invalid values.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1032-1164`)**:
  - `UIW-LAY-009: layer panel dock position switches between Bottom, Left, and Right without overlap and persists`: verifies switching Bottom -> Left -> Right via Settings → General, bounding-box non-overlap with `slider-rail`, `contextual-menu`, `bottom-dock`, `top-hud`, and `editor-canvas`, `dock-width-handle` double-click resize, collapse/expand without blocking `slider-rail`, `page.reload()` persistence, canvas pixel painting while side-docked, tablet (`768×1024`) & mobile (`375×667`) non-overflow and non-overlap in Left and Right modes, and `Reset workspace layout` restoration to `bottom`.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean, Vitest **30 test files / 234 tests passed**).
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly in 512ms).
  - Playwright E2E (`npm run test:e2e`): **PASSED** (**37 passed (1.3m)**, including `UIW-LAY-009` (`4.7s`)).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — Bottom/Left/Right dock selector in Settings → General, `localStorage` persistence & reset support, horizontal side-dock resizing & collapse/expand, overlap-free workspace geometry across desktop/tablet/mobile and Left-Hand Mode, unit + Playwright E2E verification, and complete feature documentation.
