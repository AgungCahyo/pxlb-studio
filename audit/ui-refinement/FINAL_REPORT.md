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

## Legacy tileset — IMPLEMENTED, PARTIALLY VERIFIED

`tileset.ts`, `TilesetPanel`, and classic tilemap layers are unchanged as data and painting code.

More Tools no longer says “Tileset Panel”. The entry is **Tile Brush Palette** and only appears while the active classic layer is a tilemap layer and the view is the sprite editor. E2E names were updated to match.

No automatic promotion of `tiles[]` into spritesheet definitions. That path can change tile ids, so it was left out.

The palette button’s new visibility rule was not clicked through in the browser. The editor tests that open it still create a tilemap layer first.

## Responsive layout — IMPLEMENTED, PARTIALLY VERIFIED

Tileset and Tilemap use the compact tab layout at tablet width as well as phone width (`mobile` or `tablet` from `useWorkspaceMode`, which is width ≤ 960). Side panes get `is-mobile-hidden` unless their tab is selected, so the canvas is not stacked under both side panels.

Measured in the browser on the Tilemap editor:

| Viewport | Result |
|---|---|
| 768×1024 | Overflow 0. Canvas pane 756×922. Left and right panes hidden. Tabs visible. |
| 390×844 | Overflow 0. Canvas 374×653. Mode button visible. Header ends inside the viewport (right edge 384). |
| ~1298×974 | Three columns. Canvas about 755px wide. No off-screen buttons. A requested 1024×768 override did not stick in this browser session, so that exact size was not measured. |

1920, 1440, 1366, and 360 were not remeasured in this pass.

## Zoom — IMPLEMENTED, PARTIALLY VERIFIED

Tile editors share `CanvasZoomBar` and `canvasZoom.ts`:

- Steps run from 25% to 2400% on a fixed ladder.
- Fit can go below 100% and picks the largest ladder step that fits.
- Wheel uses a non-passive listener and zooms toward the pointer.
- Pinch is attached for non-mouse pointers.
- `Mod+0` fits. `Mod+1` goes to 100%. `+` and `-` step.
- The percentage control lists Fit, 25%, 50%, 100%, 200%, 400%, 800%, and 1600%.

Classic 2D zoom presets and the new status-bar − / + buttons call `zoomAt` at the viewport center, so choosing 200% no longer resets pan to the origin. The classic range stays 50%–2400%. 3D orbit controls were not changed.

`canvasZoom.test.ts`: 4 passed. The Tilemap editor showed **300%** after fit on a large desktop canvas, which matches the ladder for that map. Pointer-anchored wheel and pinch were not exercised on a device.

## Component reuse — IMPLEMENTED

Tileset and Tilemap inspectors now use `NumericInput`, `StudioColorField` for the color key, `PropertySliderRow` for layer opacity, and `InspectorSection` for slicing and map size. The section style is flattened so it does not add another card inside the pane.

Settings, Export, and the other older dialogs were left on their current controls.

## Work preservation — IMPLEMENTED

After the first visit, Tileset and Tilemap stay mounted and are hidden with `display: none` instead of unmounting. Slice drafts, tile property drafts, and zoom survive a trip to the sprite editor or 3D. Keyboard and draw listeners are suspended while hidden. Committed document edits still go through the shared history.

## Files

- `apps/studio-web/src/editor/components/workspace/EditorModeSwitch.tsx`
- `apps/studio-web/src/editor/components/workspace/CanvasZoomBar.tsx`
- `apps/studio-web/src/editor/canvas/canvasZoom.ts`
- `apps/studio-web/src/editor/canvas/canvasZoom.test.ts`
- `apps/studio-web/src/editor/components/workspace/TopHudBar.tsx`
- `apps/studio-web/src/editor/components/workspace/MobileTopBar.tsx` (under `components/mobile`)
- `apps/studio-web/src/editor/components/workspace/TilesetWorkspace.tsx`
- `apps/studio-web/src/editor/components/workspace/TilemapWorkspace.tsx`
- `apps/studio-web/src/editor/components/workspace/StatusBarAndPopovers.tsx`
- `apps/studio-web/src/App.tsx`
- `apps/studio-web/src/styles.css`
- `apps/studio-web/src/editor/locale.ts`
- E2E updates in `tileset-tilemap.spec.ts`, `editor.spec.ts`, `icon-pack.spec.ts`, `volumetric-workflow.spec.ts`, `volumetric-onion-visual.spec.ts`, `ia-consolidation.spec.ts`

`npm install` earlier in this session also linked `@pxlb/volumetric` and updated `package-lock.json`. That was required for the dev server and is separate from the UI edits.

## Tests and build

| Check | Status |
|---|---|
| `vitest` `canvasZoom.test.ts` | **VERIFIED** — 4 passed |
| Production `vite build` for `@pxlb/studio-web` | **VERIFIED** — built in 1.79s. Existing chunk-size warning remains. |
| Browser: 2D, Tileset, Tilemap, 3D switching | **VERIFIED** |
| Browser: 768×1024 and 390×844 Tilemap layout | **VERIFIED** |
| Full Playwright suite | **NOT RUN** |
| `tsc -p apps/studio-web/tsconfig.json` | **BLOCKED** by existing errors in `characterReconstruction.test.ts` and `geometryBuilder.test.ts`: `export3d.ts` has no `exportDocumentToGlb`, `exportSceneToGlb`, or `exportAnimatedDocumentToGlb`. Those files were not part of this change. |

## Regression

| Area | Status |
|---|---|
| Classic 2D tool chrome after leaving Tileset / 3D | **VERIFIED** — brush, timeline, and docks came back |
| 3D preview mount | **VERIFIED** — preview pane present, secondary menu hidden |
| Tileset empty state, slice fields, zoom readout | **VERIFIED** |
| Tilemap empty palette, layers, map size, zoom | **VERIFIED** |
| Drawing, animation, save/load, `.pxlb`, PNG export, GLB export, copy/paste | **NOT RE-TESTED** in this pass |

## Remaining limitations

- The seven-size viewport matrix was not completed. 1024×768 did not apply in the browser session used for measurement.
- Pinch and cursor-wheel zoom were implemented and unit-tested for the math, not tried with a trackpad or touch screen.
- Classic tilemap layers and the new document tilemap are still two stores on one `TilesetAsset`. The UI no longer presents them as the same command.
- Keeping both tile editors mounted after the first visit uses extra canvas memory until reload.
- Playwright was updated for the new menu but not executed here.
