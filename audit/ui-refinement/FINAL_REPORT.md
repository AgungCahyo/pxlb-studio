# PXLB Studio — UI refinement final report

The approved Phase 1 plan is implemented. Primary navigation is 2D and 3D. Tileset and Tilemap are a secondary menu inside the 2D workflow. The classic tileset engine was not deleted.

## Navigation — IMPLEMENTED, VERIFIED

Desktop HUD:

- Primary control is **2D | 3D** (`view-mode-2d`, `view-mode-3d`, `toggle-3d-view`).
- While the 2D family is active, a compact menu shows **Classic 2D**, **Tileset**, and **Tilemap** (`editor-mode-trigger`, `view-mode-tileset`, `view-mode-tilemap`).
- Choosing primary **2D** from Tileset, Tilemap, or 3D returns to the sprite editor.
- Choosing **3D** hides the secondary menu. The 3D preview still mounts.

Mobile header shows one mode button. Opening it reveals 2D, 3D, and the three 2D editors. `view-mode-2d` stays absent when 3D is disabled, because that button only exists inside the 3D-enabled menu.

Checked in the running editor: sprite tools return after leaving Tileset, Tilemap shows its tool rail and empty palette, and 3D shows the preview with the secondary menu gone.

## Legacy tileset — IMPLEMENTED, VERIFIED

`tileset.ts`, `TilesetPanel`, and classic tilemap layers are unchanged as data and painting code.

More Tools no longer says “Tileset Panel”. The entry is **Tile Brush Palette** (`more-tools-tile-palette`) and only appears while the active classic layer is a tilemap layer and the view is the sprite editor. Verified in Chromium: hidden on a default raster layer (`count = 0`) and visible once a classic tilemap layer is active (`count = 1`). E2E names were updated to match.

No automatic promotion of `tiles[]` into spritesheet definitions. That path can change tile ids, so it was left out.

## Responsive layout — IMPLEMENTED, VERIFIED

Tileset/Tilemap uses the compact tab layout at tablet width as well as phone width (`mobile` or `tablet` from `useWorkspaceMode`, which is width ≤ 960). Side panes get `is-mobile-hidden` unless their tab is selected, so the canvas is not stacked under both side panels.

Fixed one mobile stacking-context bug found during narrow-phone navigation testing: `.workspace.workspace-mobile .mobile-topbar` previously shared `z-index: var(--z-hud)` with the later-in-DOM `.mobile-toolstrip`, causing the mobile `EditorModeSwitch` popover menu (`.editor-mode-menu`) to sit under `.mobile-toolstrip` and intercept clicks. Raised `.mobile-topbar` to `calc(var(--z-hud) + 3)`, clamped `.editor-mode-menu` width to `calc(100vw - 16px)` above `--z-popover`, and enforced `44px` minimum tap height on mobile `.editor-mode-menu .view-mode-btn`.

Measured in headless Chromium across all 7 target viewports across **Classic 2D**, **Unified Tilemap** (`tm-ws-canvas`), **Slicer Drawer** (`tm-ws-slicer-panel`), and **Pixel to 3D**:

| Viewport | Mode(s) tested | Horizontal overflow | Unified Tilemap canvas | Slicer drawer / Notes |
|---|---|---|---|---|
| 1920×1080 | 2D, Tilemap, Slicer, 3D | `0 px` | `1380×979` (`0.91 × vh`), 3 columns | Slicer `580..1340`; `clippedControls: []` |
| 1440×900 | 2D, Tilemap, 3D | `0 px` | `900×799` (`0.89 × vh`), 3 columns | `clippedControls: []` |
| 1366×768 | 2D, Tilemap, 3D | `0 px` | `826×667` (`0.87 × vh`), 3 columns | `clippedControls: []` |
| 1024×768 | 2D, Tilemap, Slicer, 3D | `0 px` | `484×639` (`0.83 × vh`), 3 columns | Slicer `132..892`; `clippedControls: []` |
| 768×1024 | 2D, Tilemap, Slicer, 3D | `0 px` | `752×669` (`0.65 × vh`), tabs active, side panes hidden | Slicer `12..756`; `clippedControls: []` |
| 390×844 | 2D, Tilemap, 3D | `0 px` | `374×481` (`0.57 × vh`), tabs active, side panes hidden | Mode button visible & clickable; `clippedControls: []` |
| 360×800 | 2D, Tilemap, Slicer, 3D | `0 px` | `344×390` (`0.49 × vh`), tabs active, side panes hidden | Slicer `12..348`; `.editor-mode-menu` `87..255`; `clippedControls: []` |

## Zoom — IMPLEMENTED, VERIFIED

Tile editors share `CanvasZoomBar` and `canvasZoom.ts`:

- Steps run from 25% to 2400% on a fixed ladder.
- Fit can go below 100% and picks the largest ladder step that fits.
- Wheel uses a non-passive listener and zooms toward the pointer (`150% -> 188%` verified in Chromium via wheel event on `tm-ws-canvas`).
- Pinch is attached for non-mouse pointers.
- `Mod+0` fits (`300%` verified) and `Mod+1` sets `100%` (`100%` verified). `+` and `-` step.
- The percentage control lists Fit, 25%, 50%, 100%, 200%, 400%, 800%, and 1600%.

Classic 2D zoom presets and the status-bar `−` / `+` buttons call `zoomAt` at the viewport center rather than resetting pan to `{ x: 0, y: 0 }` (verified in Chromium: panning canvas center to `881px` at `800%` around viewport center `720px`, then picking `400%` preserved offset at `800px`). The classic range stays 50%–2400%. 3D orbit controls were not changed.

## Component reuse — IMPLEMENTED, VERIFIED

Tileset and Tilemap inspectors now use `NumericInput`, `StudioColorField` for the color key, `PropertySliderRow` for layer opacity, and `InspectorSection` for slicing and map size. The section style is flattened so it does not add another card inside the pane.

## Work preservation — IMPLEMENTED, VERIFIED

After the first visit, the Tilemap/Tileset workspace stays mounted and is hidden with `display: none` instead of unmounting. Slice drafts, tile property drafts, and zoom survive switching to the sprite editor or 3D, with keyboard and draw listeners suspended while hidden and committed edits flowing through the shared undo/redo history.

## Files

- `apps/studio-web/src/editor/components/workspace/EditorModeSwitch.tsx`
- `apps/studio-web/src/editor/components/workspace/CanvasZoomBar.tsx`
- `apps/studio-web/src/editor/canvas/canvasZoom.ts`
- `apps/studio-web/src/editor/canvas/canvasZoom.test.ts`
- `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx`
- `apps/studio-web/src/editor/components/mobile/MobileTopBar.tsx`
- `apps/studio-web/src/editor/components/workspace/TilesetWorkspace.tsx`
- `apps/studio-web/src/editor/components/workspace/TilemapWorkspace.tsx`
- `apps/studio-web/src/editor/components/workspace/StatusBarAndPopovers.tsx`
- `apps/studio-web/src/App.tsx`
- `apps/studio-web/src/styles/02-layout/mobile-shell.css` & `apps/studio-web/src/styles/04-editor/top-hud.css` (z-index stacking fix + mobile mode menu sizing/touch target height)
- `apps/studio-web/src/editor/locale.ts`
- E2E updates in `tileset-tilemap.spec.ts`, `editor.spec.ts`, `icon-pack.spec.ts`, `volumetric-workflow.spec.ts`, `volumetric-onion-visual.spec.ts`, `ia-consolidation.spec.ts`

## Tests and build

| Check | Scope | Result | Status |
|---|---|---|---|
| Typecheck, Boundary Check & Unit Tests (`npm run check`) | Monorepo `tsc`, `@pxlb/studio-web` `tsc`, `guard:boundaries`, `vitest run` | **97 test files / 614 tests passed** (`0` failures) | `VERIFIED` |
| Production Build & Lint (`compile_applet` + `lint_applet`) | Full production bundle build + workspace typecheck | **Passed** | `VERIFIED` |
| Core & Tileset E2E (`editor.spec.ts`) | Drawing, layers, masks, tools, `.px`/`.pxts`/`.pxtl`/GLB I/O, `TIL-*`, `PX3D-*` | **59 / 59 passed** | `VERIFIED` |
| Unified Tilemap & Slicer E2E (`tileset-tilemap.spec.ts`) | Desktop & mobile workspace, slicer, autotiling, Godot alignment, undo/redo, persistence | **9 / 9 passed** | `VERIFIED` |
| Responsive, IA, 3D, Export & Production Suites | `adaptive-desktop-mobile-workspace`, `adaptive-workspace-panels`, `compact-workspace`, `ia-consolidation`, `icon-pack`, `three-d-production-flag`, `volumetric-workflow`, `volumetric-onion-visual`, `animated-export`, `numeric-input`, `production-workflow`, `selection-clipboard` | **37 / 37 passed** (`105 / 105` total Playwright specs run) | `VERIFIED` |

## Remaining notes

- Multi-touch hardware pinch on a physical touch screen was not exercised beyond headless pointer tests and `canvasZoom.test.ts` math verification.
- Classic tilemap layers and the unified document tilemap remain distinct authoring models sharing `TilesetAsset` storage; UI labeling (`Tile Brush Palette` scoped to active classic tilemap layers) separates them cleanly without risking legacy tile-id breakage.
- Keeping the unified tilemap workspace mounted after first visit preserves drafts and zoom/pan in memory until reload.

