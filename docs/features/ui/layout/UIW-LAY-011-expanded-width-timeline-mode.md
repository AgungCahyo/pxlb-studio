# UIW-LAY-011 — Expanded Width Timeline Mode

## A. Overview
- **Feature ID**: `UIW-LAY-011`
- **Feature Name**: Expanded width timeline mode
- **System / Subsystem**: `UI & Workspace` / `Workspace Layout` (`UIW-LAY`)
- **Purpose**: Expands the bottom-docked **Timeline & Layers** panel across the full horizontal width of the workspace for long animation workflows, moving the **Gesture Pad** and **Palette** panels cleanly onto a shared row above the timeline while enforcing Bottom-dock-only availability.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/settings/general.md` (§5.2 Expanded width)

## B. Functionality
- **Settings Toggle (`SettingsModal.tsx`)**:
  - Adds **Expanded width timeline** (`data-testid="settings-expanded-width-timeline"`) under **Settings → General**, directly beneath **Layer-only panel**.
  - Automatically disables with a `(Bottom dock only)` hint whenever `resolveEffectiveLayerDockPosition(prefs) !== 'bottom'` (either when **Layer panel position** is set to `Left`/`Right` or while **Layer-only panel** auto-docks to a side edge), preserving the saved `expandedWidthTimeline` preference so returning to Bottom dock immediately re-engages it.
- **Workspace Preference Normalization & Resolution (`workspaceDefaults.ts`, `App.tsx`)**:
  - Adds `expandedWidthTimeline: false` to `DEFAULT_PREFS`, `normalizeExpandedWidthTimeline`, `resolveExpandedWidthTimeline`, and `normalizeWorkspacePrefs` validation.
  - `resolveExpandedWidthTimeline(prefs)` returns `true` only when `expandedWidthTimeline === true` and `resolveEffectiveLayerDockPosition(prefs) === 'bottom'`.
  - **Reset workspace layout** under **Settings → Canvas** resets `expandedWidthTimeline: false`.
- **Full-Width Bottom Timeline Layout (`TimelinePanel.tsx`, `styles.css`)**:
  - Sets `.workspace.timeline-expanded-width` on `.workspace` and `data-expanded-width="true"` + `.expanded-width` on `[data-testid="layers-panel"]`.
  - Stretches `.bottom-dock` to `left: 6px; right: 6px; bottom: 48px;` across desktop, tablet, and mobile viewports (including Left-Hand Mode and No-Context Mode), keeping bottom corner toggles (`.corner-toggle.left`, `.corner-toggle.right`, `.corner-toggle.right-upper`) unobstructed along the `bottom: 6px` edge strip.
  - Places `GesturePadPanel` and `PalettePanel` in row 1 (`--expanded-row1-height`) above `TimelinePanel`, which spans `grid-column: 1 / -1` across the full width in row 2, while leaving the open space to the right of `PalettePanel` pointer-transparent (`pointer-events: none` on `.bottom-dock`) so the canvas remains directly interactive.
  - Rebalances `.timeline-matrix` to `minmax(220px, 320px) minmax(240px, 1fr)` on desktop (`minmax(200px, 280px) minmax(200px, 1fr)` at `<= 1080px`, `minmax(160px, 220px) minmax(160px, 1fr)` at `<= 820px`, `minmax(120px, 148px) minmax(0, 1fr)` at `<= 620px`) so extra horizontal space expands the animation frame/cel grid rather than bloating the layer name column.
  - Recomputes `--dock-effective-height` dynamically for expanded, collapsed, side-docks-collapsed, and resized (`dock-height-handle`) states across desktop, tablet (`<= 820px`), mobile (`<= 620px`), and short-height (`<= 740px` / `<= 540px`) viewports so `.viewport`, `.slider-rail`, `.context-rail`, `.selection-options-bar`, and `.symmetry-panel` never overlap.

## C. User Workflow
1. Ensure **Settings → General → Layer panel position** is **Bottom** (and **Layer-only panel** is unchecked).
2. Enable **Expanded width timeline** in **Settings → General**.
3. Close Settings — the **Timeline & Layers** panel expands across the full width of the workspace bottom edge with extra horizontal room for animation frame columns, while **Gesture Pad** and **Palette** sit neatly on the compact row above it.
4. Switching **Layer panel position** to **Left** or **Right** (or enabling **Layer-only panel**) disables the Expanded width toggle and docks the panel to the side; returning to **Bottom** restores the full-width timeline.
5. Reload the studio to confirm persistence in `localStorage`, or click **Reset workspace layout** under **Settings → Canvas** to restore the default shared bottom row.

## D. Technical Implementation
- **Preferences & Resolution (`apps/studio-web/src/editor/config/workspaceDefaults.ts`)**:
  - `normalizeExpandedWidthTimeline`, `resolveExpandedWidthTimeline`, `normalizeWorkspacePrefs`, and `DEFAULT_PREFS.expandedWidthTimeline = false`.
- **Settings UI (`apps/studio-web/src/editor/components/SettingsModal.tsx`)**:
  - `WorkspacePreferences.expandedWidthTimeline` and `<input type="checkbox" data-testid="settings-expanded-width-timeline" />` gated by `resolveEffectiveLayerDockPosition(prefs) === 'bottom'`.
- **Panel Attributes (`apps/studio-web/src/editor/components/TimelinePanel.tsx`)**:
  - `expandedWidth` prop, `.expanded-width` class, and `data-expanded-width` attribute on `.layers-panel`.
- **Workspace Composition (`apps/studio-web/src/App.tsx`)**:
  - Computes `timelineExpandedWidth = resolveExpandedWidthTimeline(ws.prefs)`, sets `.timeline-expanded-width` on `.workspace`, passes `expandedWidth={timelineExpandedWidth}` to `<TimelinePanel>`, and resets `expandedWidthTimeline: false` in `onResetLayout`.
- **Responsive Layout Styles (`apps/studio-web/src/styles.css`)**:
  - `.check-row.disabled`, `.workspace.timeline-expanded-width` `--dock-effective-height` & `--expanded-row1-height` state rules, full-width `.bottom-dock`, `.timeline-matrix` frame-priority columns, `.corner-toggle.right-upper` placement, and `@media` adaptations (`<= 1080px`, `<= 820px`, `<= 620px`, `max-height: 740px`, `max-height: 540px`).

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/wave1.test.ts:258-323`)**:
  - `Workspace Expanded width timeline mode preferences (UIW-LAY-011)`: verifies `DEFAULT_PREFS.expandedWidthTimeline === false`, `normalizeExpandedWidthTimeline`, `normalizeWorkspacePrefs` sanitization, and `resolveExpandedWidthTimeline` across Bottom, Left, Right, Left-Hand Mode, and Layer-only mode.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1531-1677`)**:
  - `UIW-LAY-011: expanded width timeline mode spans full bottom width, enforces Bottom-only availability, avoids overlap, and persists`: adds 6 frames, enables Expanded width timeline in Settings → General, verifies full-width span (`left <= 10`, `right >= cw - 10`) and wider `.frames-column`, verifies zero overlap with `gesture-pad`, `palette-panel`, `slider-rail`, `contextual-menu`, `toggle-symmetry`, and `toggle-reference`, verifies `elementFromPoint` above-right hits `.viewport`, verifies canvas painting, verifies Bottom-only enforcement across Left dock and Layer-only toggles, verifies `page.reload()` persistence, verifies responsive tablet (`768×1024`) and mobile (`375×667`) non-overflow & non-overlap, and verifies `Reset workspace layout` restoration.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 243 tests passed**).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Playwright E2E (`npm run test:e2e`): **PASSED** (**42 passed (2.2m)**, including `UIW-LAY-011` (`6.5s`)).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — Settings → General toggle with Bottom-dock-only gating, full-width bottom timeline layout with extra frame-column allocation and non-blocking row 1 above, overlap-free geometry across desktop/tablet/mobile and Left-Hand Mode, `localStorage` persistence & reset support, unit + Playwright E2E verification, and complete feature documentation.
