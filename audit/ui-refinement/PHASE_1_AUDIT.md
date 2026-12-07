# PXLB Studio — Phase 1 UI/UX and Architecture Audit

Status: read-only inspection complete. No application source was modified. Waiting for approval before Phase 2.

This pass is based on the current editor source. Viewport pixel measurements were not re-run in a browser during this inspection. Responsive findings below are structural: they follow from layout breakpoints, column minimums, and which panes stay mounted. Exact overflow distances should be measured in Phase 4 before calling a screen fixed.

---

## 1. Executive summary

Six problems are real in the current code:

1. **Primary navigation is flat.** Desktop and mobile treat Classic 2D, Tileset, Tilemap, and Pixel-to-3D as peers in one switcher (`WorkspaceViewMode = '2d' | 'tileset' | 'tilemap' | '3d'`).
2. **Two tileset workflows share one asset record.** The classic layer-tilemap engine (`tileset.ts`, `TilesetPanel`) and the new spritesheet editors (`TilesetWorkspace`, `TilemapWorkspace`) both read and write `ProjectDocument.tilesets`. They are not safe to collapse by deleting the older one.
3. **Tablet layout and the tile editors disagree.** CSS stacks the tileset and tilemap grids at `max-width: 960px`, but the mobile tab system only hides panes when the workspace mode is phone (`width <= 640`, or a short landscape phone). A 768px-wide tablet therefore stacks library, canvas, and inspector with nothing hidden.
4. **Zoom is three different behaviors.** Classic 2D zooms with a cursor-anchored float range. Tileset and Tilemap use integer steps from 1× to 16×, keep pan fixed, and cannot show a large sheet or map fitted below 100%. 3D camera dolly is separate and should stay separate.
5. **The new editors mostly use local form controls.** Equivalent studio controls already exist (`NumericInput`, `StudioColorField`, `PropertySliderRow`, `InspectorSection`). Settings, export, and layer dialogs also still use native selects and sliders. Those older dialogs should not be rewritten wholesale in this pass.
6. **Leaving Tileset or Tilemap throws away uncommitted editor state.** The document and undo history survive the switch. Zoom, pan, selection, unsaved tile-property drafts, and an unapplied slice form do not, because both workspaces unmount.

Recommended order stays the one in the brief: navigation, then legacy-tileset clarification without deleting the classic engine, then responsive layout, then zoom, then a narrow component pass.

---

## 2. Navigation

### What exists

`TopHudBar` renders one `.view-mode-switch`:

- With 3D enabled: Classic 2D, Tileset, Tilemap, Pixel to 3D (`data-testid="toggle-3d-view"`).
- With 3D disabled: Classic 2D, Tileset, Tilemap (`data-testid="tile-workspace-switch"`). The 2D button’s test id in that branch is `view-mode-pixel2d`, not `view-mode-2d`.

`MobileTopBar` repeats the same four- or three-way group, but only inside the More sheet. The always-visible mobile header does not show which editor is active.

`App.tsx` mounts `TilesetWorkspace` or `TilemapWorkspace` only while that view is active. Classic chrome (toolbox, docks, footer) is hidden for those views. The top bar keeps a small undo/redo cluster instead of the drawing toolbox.

`resolveAllowedWorkspaceView` already treats `tileset` and `tilemap` as legal even when 3D is off, and maps the old `split` value to `3d` or `2d`. Initial view can come from `?view=`, the hash, or `persistedPrefs.activeView`.

There is a second tileset entry that is easy to confuse with the editor: **More Tools → Tileset Panel** (`hud.more.tilesetPanel`). That opens the floating classic `TilesetPanel`, which edits the active classic tilemap layer. It does not open `TilesetWorkspace`.

### Why this is the wrong hierarchy

2D and 3D are environments. Sprite editing, tileset slicing, and tilemap painting are editors inside the 2D asset workflow. Putting all four in one primary control:

- Makes Tileset and Tilemap look like alternatives to 3D.
- Widens `.settings-cluster` on every desktop width. The document title is already removed at `max-width: 1240px`, and the toolbox is capped with `max-width: calc(100% - 280px)` plus `overflow-x: auto`.
- Hides the current mode on phones until More is opened.

### Recommended navigation

Keep one primary switch, using the existing `.view-mode-switch` treatment:

| Control | Options | When it is visible |
|---|---|---|
| Primary | **2D**, **3D** | Always, when 3D is enabled. Hidden as today when 3D is disabled. |
| Secondary | **Sprite**, **Tileset**, **Tilemap** | Only while the 2D family is active. |

Placement:

- Desktop: primary switch stays in the HUD settings cluster. Secondary is a compact labeled menu (`Sprite`, `Tileset`, or `Tilemap`) immediately beside it, not a second row of three text buttons. A second full segmented control would make the bar wider than it is now.
- Mobile: the same two controls stay in More, and the visible top bar shows the current secondary label so the mode is obvious with the sheet closed.
- Clicking primary **2D** from 3D returns to the classic sprite editor. Tileset and Tilemap stay one action away from the secondary menu, including from classic 2D.
- Clicking primary **3D** leaves the 2D family. Do not add a tileset or tilemap control inside the 3D view.

Do not add a third navigator in the workspace panel manager or the layer panel.

### Work preservation

Committed document edits are safe. `TilesetWorkspace` and `TilemapWorkspace` call `onCommitDocument`, and `disableClassicShortcuts` still routes undo and redo while those views are active.

Uncommitted UI state is not safe:

- Both workspaces are unmounted on view change, so zoom, pan, tile selection, and in-progress strokes live only in component state.
- Tile name, collision, tags, and custom data are drafts until **Save properties** (`handleSaveTileProperties`).
- Slice width, offset, spacing, and color key are drafts until **Apply**.
- Tileset rename commits on blur only.

Phase 2 should not add a discard dialog for ordinary switching. It should either keep the workspace mounted and hidden, or commit/persist the drafts that users would expect to survive a trip to Sprite or 3D. Viewport zoom can reset. An unsaved tile name should not.

### Test ids to preserve

`view-mode-2d`, `view-mode-3d`, `view-mode-tileset`, `view-mode-tilemap`, and `toggle-3d-view` are queried by `editor.spec.ts`, `tileset-tilemap.spec.ts`, `three-d-production-flag.spec.ts`, `volumetric-workflow.spec.ts`, and `adaptive-workspace-panels.spec.ts`. Move the elements. Do not rename the ids. When 3D is disabled, `view-mode-2d` must remain absent, matching `three-d-production-flag.spec.ts`.

---

## 3. Legacy tileset findings

### Two workflows, one `TilesetAsset`

| | Classic layer tileset | New tileset / tilemap editors |
|---|---|---|
| UI | `TilesetPanel.tsx` (floating panel from More Tools) | `TilesetWorkspace.tsx`, `TilemapWorkspace.tsx` |
| Engine | `editor/tileset.ts` plus stroke sync in the classic canvas | `packages/document/src/tilemap.ts`, `tilemapRenderer.ts`, `tileBitmapCache.ts` |
| Where pixels live | `TilesetAsset.tiles[]` base64 buffers, painted through `cel.tilemapContent.tileIndices` on a layer with `kind === 'tilemap'` | `tilesetSources` PNG plus `TilesetAsset.definitions` and slicing rules |
| Map storage | Per-cel index grid (`TilemapContent`) | Document-level `tilemap` chunks (`TilemapProjectData`), with flip, rotation, collision, and animation |
| Interchange | `.pxts`, PNG sheet, individual PNG zip, merge | Spritesheet PNG plus JSON metadata export from the workspace |

`TilesetAsset` in `packages/document/src/types.ts` carries both shapes: required `tiles`, plus optional `definitions`, `slicing`, `sourceAssetId`, and `transparentColor`. `getTilesetDisplayDefinitions()` in `tileBitmapCache.ts` synthesizes virtual definitions from `tiles[]` when `definitions` is empty, using ids like `legacy-${tile.id}`. The new tilemap editor can therefore paint from an older tileset, but that view is derived. It is not a migrated copy.

### Classification

| Piece | Class | Why |
|---|---|---|
| `TilesetAsset`, `TilesetTile`, `TilemapContent`, layer `kind: 'tilemap'`, `tilesetId` | **STILL REQUIRED** | Persisted classic project data and `.pxts`. |
| `tileset.ts` slice, stamp, flood-fill, import, export, merge, reorder | **STILL REQUIRED** | Classic tilemap-layer painting and the `TIL-*` flows. Slicing helpers are also **REUSABLE** by the new importer if a later pass extracts shared math. |
| `TilesetPanel.tsx` | **STILL REQUIRED** as the classic brush palette. **DUPLICATED** as a product entry named “Tileset Panel”. | Removing it removes layer-tilemap editing. Leaving the label unchanged keeps the confusion. |
| `LayerDialogs` tilemap layer config | **STILL REQUIRED** | Creates and configures classic tilemap layers. |
| `TilesetSourceAsset`, `TilesetTileDefinition`, `TilemapProjectData`, both workspaces, `tilemapRenderer` | **STILL REQUIRED** | This is the source of truth for the new editors. |
| `getTilesetDisplayDefinitions` | **STILL REQUIRED** | Bridge so legacy `tiles[]` can appear in the new editors. |
| A second tileset document type or a second tile bitmap cache | **OBSOLETE** if anyone proposes one | The overlap is already inside `TilesetAsset`. Another store would make it worse. |
| Whether every classic tileset can round-trip through spritesheet slicing without changing tile ids | **UNKNOWN** | Virtual legacy definitions use synthetic ids and a packed layout. Reslicing or “promoting” them can detach `tileIndices` and chunk `tileId`s. Needs a fixture check in Phase 3 before any migration button writes data. |

### What should not happen in Phase 3

- Do not delete `tileset.ts`, `TilesetPanel`, or classic tilemap layers.
- Do not make `TilesetWorkspace` the only writer of `tiles[]` until a promotion path is proven against saved `.pxlb` files and the `TIL-*` tests.
- Do not keep two equal “open a tileset” commands. Rename or scope the More Tools entry so it is clearly the palette for the current classic tilemap layer, and add a jump to the Tileset editor only when that jump does not rewrite the asset.

The new editors are the source of truth for spritesheet slicing and document-level tilemaps. The classic engine remains the source of truth for layer-bound tile painting and `.pxts`.

---

## 4. Responsive problems

`useWorkspaceMode` classifies:

- Phone: width ≤ 640, or height ≤ 480 and width ≤ 960.
- Tablet: not a phone, and width ≤ 960.
- Desktop: width > 960.

`TilesetWorkspace` and `TilemapWorkspace` only render their three-way tabs when `isMobileWorkspace` is true. `.is-mobile-hidden` is applied only in that case. CSS then does this at `max-width: 960px`:

```css
.tile-ws-grid { grid-template-columns: 1fr; }
```

So:

| Viewport | Mode class | Tile editor layout | Problem |
|---|---|---|---|
| 1920×1080, 1440×900, 1366×768 | Desktop | Three columns: `clamp(232px, 19vw, 276px)` + canvas + `clamp(256px, 21vw, 304px)` | Usable. Side panes are fixed-ish, but the canvas gets the remainder. |
| 1024×768 | Desktop (1008px content area is still above the 960px stack) | Three columns whose minimums are about 232 + 256 plus gaps and the 6px shell inset | Canvas is the leftover strip. Usable only if the side panes scroll. Confirm in Phase 4; do not stack this width. |
| 768×1024 | Tablet | CSS stacks to one column. React still mounts all three panes. | Library, canvas, and inspector share one vertical stack. The canvas cannot keep a useful drawing area. This is the main responsive defect. |
| 390×844, 360×800 | Phone | Tabs hide the inactive panes | Structure is right. Touch targets in the stacked CSS (`min-height: 36px` under 960px) are slightly under a 44px touch target. |

Classic 2D and 3D on a tablet-width desktop layout still use the desktop HUD. `.toolbox` scrolls horizontally instead of wrapping until `max-width: 820px`. At 768×1024 the toolbox becomes full width and wraps under the HUD, while side rails stay on screen (`top: 86px`, narrow fixed widths). Tools are reachable only by scrolling the toolbar. The bottom dock also tightens at `max-width: 1080px` and again at 820px. Phase 4 should check the timeline’s delete-frame and numeric controls at 1024×768 and 768×1024 specifically; the dock uses fixed minmax tracks that are the likely clip.

3D face strip: the desktop strip is absolutely positioned between the side rails. The mobile strip (`.vol-face-strip.is-mobile`) is `width: 100%` and its tab row is `overflow-x: auto`. That is containment, not proof that every face label is comfortable. Phase 4 should confirm the strip does not paint outside 390 and 360. Do not change 3D camera behavior while fixing that bar.

Settings and export modals were not remeasured. They are not the first layout failure. Check them at 390 and 360 after the workspace fixes, and only patch a dialog if it actually overflows.

### Responsive change to make

Treat width ≤ 960 as the compact tile-editor layout, matching the CSS breakpoint: tabbed or drawer panes, one surface at a time, canvas tab default. Do not rely on `isMobileWorkspace` alone. On desktop, keep three columns. At 1024×768, allow the side panes to collapse before the canvas drops below a usable width. Classic and 3D toolbars should scroll or overflow into the existing More menu without pushing controls outside the viewport. Do not scale the desktop three-column tile layout down to a phone.

---

## 5. Zoom problems

| Surface | Range and anchor | Controls | Gaps |
|---|---|---|---|
| Classic 2D | Float `0.5×`–`24×` via `clampZoom`. Wheel and pinch call `computeAnchoredZoomPan` toward the pointer. Native wheel listener is `{ passive: false }`. | Footer shows percent. Preset menu is 50% through 1600% plus Fit. `Mod+0` fits. Mobile dock has − / Fit / +. Pinch is in `usePointerAndGestureController`. | Preset clicks pass pan `{ x: 0, y: 0 }`, so choosing 200% jumps the canvas back to the origin. There is no keyboard `+` / `−`. There is no zoom-out below 50%. |
| Tileset | Integer `1`–`16`. Wheel and buttons change zoom and leave pan where it was. | −, `N×`, +, Fit in the canvas bar. Fit uses `Math.floor` and a minimum of 1. | A sheet larger than the viewport cannot fit. Wheel is not cursor-anchored. React `onWheel` cannot reliably `preventDefault`, so the gesture can scroll the page. No pinch, no keyboard zoom, no 100% action. Alt or middle-drag pans. |
| Tilemap | Same integer `1`–`16` helper, copied. | Same bar, plus a separate tool rail. | Same zoom defects. Large maps are stuck at 1× if they are bigger than the view. Fit runs once on mount. |
| 3D | Orbit dolly in `ThreeCanvasViewport`. | Existing camera controls. | Leave this alone. Do not route it through 2D zoom. |

Tileset drawing sets `imageSmoothingEnabled = false` and sizes the backing store from device pixel ratio, so integer zoom stays crisp. Fractional zoom on those canvases is acceptable only if the blit stays on whole device pixels or smoothing stays off. Classic 2D already rounds zoom to three decimals; do not force the classic canvas onto integer steps.

Tilemap already has its own keydown listener for tools, copy, paste, and transforms. Classic shortcuts are suppressed except undo, redo, and Escape. New zoom shortcuts must be handled in that listener, or they will never fire while a tile editor is open.

### Zoom change to make

One small zoom bar for the two tile editors, and the classic footer only where it is missing a step control:

- −, current percent, +, Fit, and a short preset list that includes 100%.
- Pointer wheel and pinch zoom toward the cursor using the existing `computeAnchoredZoomPan` math.
- Tile editors need a floor below 1× (0.25× is enough) and the same 24× ceiling, with smoothing off.
- Fit must be allowed to return a value below 1.
- Preset selection in classic 2D should anchor on the viewport center, not reset pan to the origin.
- Attach wheel with a non-passive native listener, the same way classic 2D already does.
- Do not add a second zoom control to the 3D viewport.

---

## 6. Custom component reuse

These already exist and match the new editors’ needs:

| Existing component | Use it for |
|---|---|
| `NumericInput` | Slice size, offset, spacing, map columns, rows, tile size. |
| `StudioColorField` | Tileset color key. |
| `PropertySliderRow` | Tilemap layer opacity. |
| `InspectorSection` | Tileset slicing, tile properties, tilemap map properties, layers. |
| `.view-mode-switch` | Primary 2D / 3D switch. It is already the HUD control. `SegmentedControl` is the inspector version; do not put a second segmented style in the top bar. |
| Existing popover dismiss | Secondary Sprite / Tileset / Tilemap menu. |

There is no shared zoom bar and no shared select. A zoom bar is justified because the same four controls are copied in `TilesetWorkspace` and `TilemapWorkspace`, and classic 2D’s preset menu has the pan bug. A new select component is not justified yet: tile-editor selects are already styled in `.tile-ws-pane select`, and replacing every `<select>` in `SettingsModal`, `ExportModal`, `LayerDialogs`, and `EffectsPanel` is a large accessibility risk for little editing benefit.

Phase 6 scope:

- Tileset and tilemap number, color, slider, and section headings.
- Shared zoom bar for those two editors, then the classic preset action if the pan fix needs a home.
- Leave Settings, Export, gallery, and marketing pages on their current controls unless a specific control is broken during the responsive pass.

Native `<button>`, `<label>`, and `<input>` stay. The change is to use the studio field components where the behavior already exists (scrubbable numbers, color field, labeled slider), not to wrap every DOM node.

---

## 7. Design inconsistencies in the new editors

Observed in `TilesetWorkspace` and `TilemapWorkspace`, not as a request to restyle the whole app:

- Section titles are raw `<h3>` inside `.tile-ws-head`, while the rest of the inspector uses `InspectorSection`.
- Zoom is a one-off button row. Classic 2D uses a percent pill. The numbers do not even use the same unit (`3×` versus `300%`).
- Tilemap puts tools and zoom in one canvas bar. Tileset has zoom only. That split is fine. Duplicating the zoom buttons is not.
- Empty spritesheet state is clear (upload or capture from the 2D canvas). Empty tilemap state is weaker: the canvas still renders a grid, and the active tileset is only implied by the palette selection.
- The library list caps at `max-height: 148px` inside a column that is already scrollable, so the tile list is short on a tall desktop and crushed on a stacked tablet.
- Color key uses a native color input. Slice fields use native number inputs with no shared commit behavior.
- More Tools still says “Tileset Panel” while the top bar says “Tileset”.

Do not add panels. The useful clarity work is: current spritesheet name on the canvas bar (already present), current tile selection (already present), an obvious active tileset and layer in the tilemap bar, and a visible way back to Sprite.

---

## 8. Recommended phase plan

### Phase 2 — Navigation

- Primary switch is 2D and 3D only.
- Secondary Sprite / Tileset / Tilemap menu, visible in the 2D family on desktop and named in the mobile header.
- Primary 2D always returns to the sprite editor.
- Keep the test ids listed above.
- Preserve committed documents. Decide explicitly whether uncommitted tile-property and slice drafts persist. Prefer persisting them over a confirmation dialog.

### Phase 3 — Legacy tileset

- Relabel the classic panel so it cannot be mistaken for the Tileset editor.
- Keep `tileset.ts` and classic layer data.
- Do not write a promotion that replaces `tiles[]` until a fixture proves tile ids and `tileIndices` survive.
- No second renderer and no second tileset table.

### Phase 4 — Responsive

- Compact tile editors at ≤ 960px, canvas-first.
- Stop classic and 3D toolbars from hiding controls at 1024×768 and 768×1024.
- Check the 3D face strip at 390 and 360.
- Measure the seven target viewports and record pass or fail. This audit did not.

### Phase 5 — Zoom

- Shared tile-editor zoom behavior: cursor anchor, fit below 100%, crisp blit, non-passive wheel, pinch where the classic canvas already supports it.
- Fix classic preset pan reset.
- Leave 3D orbit controls unchanged.

### Phase 6 — Components

- Swap the new editors’ raw number, color, range, and section headings onto the existing studio components.
- Do not boil the ocean in Settings and Export.

### Phase 7 — Regression

Run the existing unit tests, the tileset/tilemap and 3D e2e specs, and a production build. Then exercise classic drawing, undo, save/load, both tile editors, and 3D export in the browser. Compilation is not verification.

---

## 9. Risk assessment

| Risk | What would go wrong | Mitigation |
|---|---|---|
| E2E ids move or disappear | `view-mode-*`, `toggle-3d-view`, `ts-ws-*`, `tm-ws-*` specs fail | Keep ids. Change placement only. |
| Deleting `TilesetPanel` or `tileset.ts` | Classic tilemap layers and `.pxts` import/export break | Classification above is the gate. Do not delete them in Phase 3. |
| Promoting a legacy tileset by reslicing | `legacy-*` ids and cel indices no longer match | No automatic migration. Fixture first. |
| Unmount on view switch | Users lose unsaved tile properties | Persist drafts or keep state above the workspace component. |
| Global and tilemap keydown both listen | Zoom keys get swallowed, or classic shortcuts leak back in | Tile editors already set `disableClassicShortcuts`. Handle zoom inside the tile listener. |
| Wheel listener is passive | Zoom also scrolls the page | Use the classic non-passive listener. |
| Restyling every native select | Settings and export regressions, worse keyboard behavior | Limit Phase 6 to the new editors. |
| 3D zoom “consistency” | Orbit controls regress | Out of scope. |

---

## 10. Approval gate

Phase 2 should start only after this direction is accepted:

1. Primary navigation becomes **2D | 3D**.
2. Sprite, Tileset, and Tilemap become a compact secondary menu in the 2D family, not four primary tabs and not a second full toolbar.
3. Classic `TilesetPanel` stays, with a clearer name, and is not merged by deleting code.
4. Responsive and zoom work follow navigation, with live viewport measurement done in Phase 4 rather than assumed from this document.
