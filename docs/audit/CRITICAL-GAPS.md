# Studio PXLB — Critical Gaps & `INCORRECT` Verification Report

> **Scope:** Deep source-code vs Pixquare reference verification of all **8** reported `INCORRECT` entries from the parity matrix, followed by critical architectural/workflow gaps impacting the `P0`–`P1` roadmap.

---

## Part 1 — Forensic Verification of All 8 `INCORRECT` Findings

### 1. Line Tool — Interactive Curve (`FEATURE-PARITY-MATRIX.md` Row 41)
- **Original Reference Behavior (`pixquare-reference/.../tools/line.md:111-117`):** Dragging from start to end initially draws a straight preview line without finishing the stroke. After releasing/completing the baseline endpoints, the user interactively taps or drags up to **2 Bezier control points** (`c1`, `c2`) to shape the curve. To commit a **1-control-point** curve early, the user either double-taps with a finger or taps the same coordinate again.
- **Current PXLB Behavior (`apps/studio-web/src/App.tsx:1794-1800, 5449-5460`):** Enabling the Curve toggle (`lineCurveModeRef.current`) immediately computes fixed perpendicular control points at `0.33` and `0.66` along `(origin → targetEnd)` offset by `±0.28 * perp` inside a single pointer drag, and commits permanently on `pointerUp`. Users cannot adjust curvature height/direction, choose 1 vs 2 control points, or reposition `c1`/`c2`.
- **Relevant Source Files & Lines:**
  - `apps/studio-web/src/App.tsx:1786-1802` (single-drag `line` session in `continueStroke`)
  - `apps/studio-web/src/App.tsx:5449-5460` (`lineCurveMode` contextual toggle)
  - `apps/studio-web/src/editor/pixquareTools.ts:1301-1329` (`cubicBezierPoints`)
- **Technical Root Cause:** `startStroke` / `continueStroke` / `finishStroke` (`App.tsx:1546, 1786, 1972`) treats `tool === 'line'` as a single-gesture `origin → last` stroke (`strokeRef.current`), with no multi-phase pending curve state (`awaiting-cp1` → `awaiting-cp2` → commit) or draggable handle overlay.
- **User Impact:** Curve mode always produces an identical hardcoded S/C bulge regardless of intent; users cannot draw shallow arcs, skewed curves, or S-curves accurately.
- **Verdict:** **CONFIRMED `INCORRECT`** (Behavioral defect).
- **Recommended Correction:**
  1. Introduce a `lineCurveSession` state machine (`phase: 'endpoints' | 'cp1' | 'cp2'`, `p0`, `p3`, `c1`, `c2`) keeping preview pixels on `StrokeCompositor` without pushing history until commit.
  2. Allow clicking/dragging `c1` (initially mirrored for quadratic-equivalent feel or editable directly) and `c2`, plus double-click / `Enter` / re-click same coordinate to commit 1-CP curves, and `Escape` to cancel cleanly.
  3. Render draggable handle markers in SVG/canvas overlay synchronized with viewport zoom/pan.
- **Required Regression Tests:**
  - *Unit (`pixquareTools.test.ts`):* Verify quadratic-equivalent 1-CP (`c1 === c2` or elevated `2/3`) and 2-CP (`c1 !== c2`) Bezier rasterization continuity (`cubicBezierPoints`).
  - *Playwright (`editor.spec.ts`):* Drag line baseline in Curve mode → drag `c1` handle → verify intermediate curve bends toward `c1` without committing early → double-click or place `c2` to commit single undoable stroke → assert `Ctrl+Z` restores pre-line canvas.

---

### 2. Color Picker — WHEEL Mode (`FEATURE-PARITY-MATRIX.md` Row 57)
- **Original Reference Behavior (`pixquare-reference/.../tools/color-picker.md:110`):** Pixquare provides **4** distinct color picker layouts: `HSV` (2D SV box + Hue), `HSL`, `Wheel` (circular 360° hue ring enclosing a 2D SV triangle/square), and `RGB`.
- **Current PXLB Behavior (`apps/studio-web/src/editor/components/ColorPickerModal.tsx:52, 70, 180-283`):** Clicking the `WHEEL` tab updates `mode` to `'wheel'`, which satisfies both `mode !== 'rgb'` (line 194, rendering the 220×132 rectangular `sv-canvas` with horizontal white + vertical black gradients) and `mode === 'hsv' || mode === 'wheel'` (line 233, rendering identical `H/S/V` sliders). The `WHEEL` tab is visually and functionally identical to `HSV`.
- **Relevant Source Files & Lines:**
  - `apps/studio-web/src/editor/components/ColorPickerModal.tsx:12` (`ColorPickerMode` union)
  - `apps/studio-web/src/editor/components/ColorPickerModal.tsx:70-92` (canvas gradient draw condition)
  - `apps/studio-web/src/editor/components/ColorPickerModal.tsx:180-283` (tab buttons, rectangular `sv-canvas`, and `mode === 'hsv' || mode === 'wheel'` sliders)
- **Technical Root Cause:** Placeholder UI tab `'wheel'` shares the `hsv` render branches without a polar hue-ring / inner SV geometry renderer or hit-testing math.
- **User Impact:** Selecting `WHEEL` misleads users into thinking a color wheel exists while showing the exact same rectangular HSV box.
- **Verdict:** **CONFIRMED `INCORRECT`** (Misleading / non-functional tab).
- **Recommended Correction:**
  1. When `mode === 'wheel'`, render a radial conic/pixel-computed 360° Hue Ring (`rInner..rOuter`) around an inner rotated SV triangle (or inscribed SV square) inside `ColorPickerModal`.
  2. Implement polar `(dx, dy)` ring angle hit-testing (`atan2`) and barycentric/square SV hit-testing with distinct pointer capture for ring vs inner SV area.
  3. Keep `Match` (palette snap), Hex input, Recent swatches, and Compact sticky mode synchronized.
- **Required Regression Tests:**
  - *Unit:* Polar ring angle → hue mapping (`0..359°`) and inner SV coordinate clamp/inversion round-trip.
  - *Playwright (`editor.spec.ts`):* Open Color Picker → click `WHEEL` tab → assert wheel canvas differs visually/DOM-wise from `HSV` → pointer-drag on hue ring and inner SV area → assert hex color updates and paints active pixel.

---

### 3. Base Layer ("Paper") Constraints vs Uniform Layer Stack (`FEATURE-PARITY-MATRIX.md` Row 82)
- **Original Reference Behavior (`pixquare-reference/.../timeline-and-layers/layer-operations/regular-layers-operations.md:111-151`):** Pixquare treats all regular layers uniformly; there is no locked, un-deletable bottom Paper base layer, and any layer can be deleted, reordered, grouped, renamed, clipping-masked, or given FX.
- **Current PXLB Behavior:** PXLB intentionally enforces a protected bottom raster layer (`rootLayerIds[0]`, named `"Background"` / `"Paper"`) whose index `0` represents opaque paper color (`PAPER_INDEX_0`), whereas upper layers use transparent index `0` (`EMPTY_INDEX_0`). Consequently, `isBaseLayer(doc, id)` blocks delete, reorder, group, rename, clipping mask, and FX outline (`TimelinePanel.tsx:448, 462, 527, 623`, `LayerDialogs.tsx:449, 522, 534`, `model.ts:3864-3889`, `App.tsx:3218, 3229`). Note one minor implementation inconsistency: `toggleLayerAlphaLock` (`App.tsx:3308-3316`) omits `!isBaseLayer`, allowing UI state to set `layer.alphaLock = true` on the base layer even though `startStroke` (`App.tsx:1544`) forces `alphaLock = (layer?.alphaLock ?? false) && !isBase`.
- **Relevant Source Files & Lines:**
  - `EXISTING_STUDIO_AUDIT.md:57, 108, 180` & `M2_0_EDITOR.md:17, 30, 39` (documents deliberate V1–V4 `paper-index-0` baseline)
  - `apps/studio-web/src/editor/model.ts:3864-3889` (`isBaseLayer`, `deleteLayersInDocument`, `reorderLayersInDocument`)
  - `apps/studio-web/src/editor/components/TimelinePanel.tsx:448, 462, 527, 623`
  - `apps/studio-web/src/editor/components/LayerDialogs.tsx:449, 522-535`
  - `apps/studio-web/src/App.tsx:1543-1544, 3218, 3229, 3308-3316`
  - `apps/studio-web/e2e/editor.spec.ts:115-120` (explicitly asserts `"base layer cannot be deleted"`)
- **Technical Root Cause:** Deliberate preservation of PXLB Studio V1–V4 `paper-index-0` document compatibility (`DEC-03`). Because index `0` on `rootLayerIds[0]` renders opaque paper rather than alpha `0`, reordering it above upper layers would hide upper layers behind opaque paper, and clipping/FX/alpha-lock against index `0` has inverted semantics compared to transparent layers.
- **User Impact:** Intentional divergence for legacy `.pxlb` fidelity, though Pixel-art users expecting Pixquare's transparent bottom background must draw on `Layer 2` and ignore/hide the Background layer; the `toggleLayerAlphaLock` UI mismatch can confuse users if toggled on Base.
- **Verdict:** **INVALID AS A DEFECT / RECLASSIFIED TO `PARTIAL PARITY`** (Intentional architectural compatibility decision; only `toggleLayerAlphaLock` guard mismatch is a minor bug).
- **Recommended Correction:**
  1. Preserve `isBaseLayer` protections unless/until `DEC-03` explicitly deprecates `paper-index-0` (document clearly in `UX-DIFFERENCES.md`).
  2. Fix the UI/engine mismatch by either guarding `toggleLayerAlphaLock` on `isBaseLayer` in `App.tsx:3308` & `LayerContextMenuPopover`, or removing the `!isBase` override if paper-index-0 pixels are treated consistently.
- **Required Regression Tests:**
  - *Vitest (`model.test.ts`):* Verify `isBaseLayer` protection invariants AND ensure `toggleLayerAlphaLock` cannot produce divergent UI vs stroke state on `rootLayerIds[0]`.

---

### 4. `LayerPropertiesModal` Name Draft State Sync (`FEATURE-PARITY-MATRIX.md` Row 92)
- **Original Reference Behavior (`regular-layers-operations.md` / standard dialog lifecycle):** Renaming one layer or dismissing the properties modal never leaks uncommitted edit state (`editingName`, `nameDraft`) onto another layer or the next modal open.
- **Current PXLB Behavior (`apps/studio-web/src/editor/components/TimelinePanel.tsx:1909-1925` & `LayerDialogs.tsx:371-374, 417-465`):** `<LayerPropertiesModal layer={propertiesLayer} ... />` remains mounted in `TimelinePanel` even when `propertiesLayer` is `undefined` (line 374 returns `null` after declaring `useState` hooks). Neither `layer?.id` changes nor closing (`layer === undefined`) resets `editingName` or `nameDraft`. If a user opens rename input on Layer A, closes the modal (or switches active/properties layer to Layer B without saving), and reopens properties for Layer B, the input opens pre-filled with **Layer A's** `nameDraft` — and clicking Save (`onRename(layer.id, nameDraft.trim())`) renames **Layer B** to Layer A's draft!
- **Relevant Source Files & Lines:**
  - `apps/studio-web/src/editor/components/TimelinePanel.tsx:1909-1925` (unconditionally rendered modal)
  - `apps/studio-web/src/editor/components/LayerDialogs.tsx:371-374` (`useState` without `useEffect` reset; early `return null`)
  - `apps/studio-web/src/editor/components/LayerDialogs.tsx:417-465` (inline `editingName` & `onRename(layer.id, ...)` save handler)
- **Technical Root Cause:** Missing `useEffect(() => { setEditingName(false); setNameDraft(layer?.name ?? '') }, [layer?.id])` (contrast with sibling popovers in `LayerDialogs.tsx` such as `FrameContextMenuPopover`, `FrameTagPopover`, and `CelContextMenuPopover` that do sync props on ID/open changes), combined with persistent mount returning `null`.
- **User Impact:** Silent data corruption of another layer's name (`onRename(layer.id, staleDraft)`) and confusing UI jump straight into edit mode on reopen.
- **Verdict:** **CONFIRMED `INCORRECT`** (React state bug / metadata corruption risk).
- **Recommended Correction:** Add `useEffect(() => { setEditingName(false); setNameDraft(layer?.name ?? '') }, [layer?.id])` inside `LayerPropertiesModal` (or key/conditionally mount `<LayerPropertiesModal key={propertiesLayer.id} ... />` when `propertiesLayer !== undefined`).
- **Required Regression Tests:**
  - *Playwright (`editor.spec.ts`):* Open `LayerPropertiesModal` on Layer 2 → click rename (`layer-props-rename-btn`) → type `"DraftName"` without pressing Enter → close modal → open `LayerPropertiesModal` on Layer 3 → assert `layer-props-name-input` is NOT visible and displayed name is `"Layer 3"`.

---

### 5. Tileset `Dedupe` and `Clean Empty` Buttons (`FEATURE-PARITY-MATRIX.md` Row 101)
- **Original Reference Behavior (`pixquare-reference/.../misc/tilemap-tileset-system.md:141-142`):**
  - *Remove duplicates:* Merges duplicate tiles in the tileset and re-points tilemap cells to the canonical surviving tile index.
  - *Remove empties:* Deletes empty/transparent tiles from the tileset and clears matching references on the tilemap.
- **Current PXLB Behavior (`apps/studio-web/src/editor/components/TilesetPanel.tsx:170-175` & `apps/studio-web/src/App.tsx:6681-6682`):** Both buttons are rendered prominently in `TilesetPanel`, yet `App.tsx` wires:
  - `onRemoveEmptyTiles={() => notify('Filtered empty tiles from palette view')}`
  - `onRemoveDuplicateTiles={() => notify(\`Showing ${tilesetTiles.length} unique tiles\`)}`
  Neither callback modifies `documentModel`, cels, active tile state, or `tilesetTiles` (which `extractUniqueTilesFromWorking` already dedupes & filters on read).
- **Relevant Source Files & Lines:**
  - `apps/studio-web/src/editor/components/TilesetPanel.tsx:170-175`
  - `apps/studio-web/src/App.tsx:6681-6682`
  - `apps/studio-web/src/editor/tileset.ts` (`extractUniqueTilesFromWorking`)
- **Technical Root Cause:** Because PXLB currently uses a raster-backed tile extractor (`extractUniqueTilesFromWorking` dynamically skips empty tiles and deduplicates by pixel signature rather than maintaining an explicit `Tileset` array + `UInt16` index map), the two action buttons were left as misleading toast-only stubs.
- **User Impact:** Users click `Dedupe` / `Clean Empty` expecting persistent tileset cleanup or tilemap compaction, receive reassuring toast messages, and see zero effect on the canvas, tileset, or undo stack.
- **Verdict:** **CONFIRMED `INCORRECT`** (Fake no-op UI stubs).
- **Recommended Correction:** Either (a) implement true `Tileset` + `TilemapFrameContent` index-grid operations (making `Dedupe` remap duplicate tile indices and `Clean Empty` strip empty tiles with undoable `commitDocument`), or (b) if retaining derived tilesets in the interim, implement real tile-grid canonicalization/empty-cell cleanup (e.g., clearing stray partial/alpha-0 noise below threshold / canonicalizing near-duplicates, or disabling/removing no-op buttons when no explicit tileset store exists). Option (a) achieves Pixquare parity.
- **Required Regression Tests:**
  - *Unit (`pixquareTools.test.ts` / `tileset.test.ts`):* Verify dedupe reduces duplicate tile IDs and preserves composite output; clean-empty removes empty tiles and remaps remaining tile IDs cleanly.
  - *Playwright (`editor.spec.ts`):* Click `Dedupe` / `Clean Empty` in `tileset-panel` → assert real tile count/canvas mutation and single `Ctrl+Z` undo restoration (never toast-only pass).

---

### 6. Tilemap Auto-Sync Matching Tile Instances (`FEATURE-PARITY-MATRIX.md` Row 102)
- **Original Reference Behavior (`pixquare-reference/.../timeline-and-layers/layer-operations/tilemap-layers-operations.md` & `tilemap-tileset-system.md`):** When auto-sync / linked tile editing is enabled on a tilemap layer, editing pixels inside one instance of a tile updates all other instances of that tile across the tilemap layer.
- **Current PXLB Behavior (`apps/studio-web/src/editor/model.ts:3893-3937`, `TilesetPanel.tsx:151-160`, `LayerDialogs.tsx:610-621`):**
  1. Both `TilesetPanel` (`"Sync matching instances"`) and `LayerPropertiesModal` allow toggling `config.syncMatchingTiles` (defaulting to `true` in `LayerDialogs.tsx:380`).
  2. `syncMatchingTilemapCells(working, width, height, config, originPoint, beforeWorking)` is implemented and exported in `model.ts:3893-3937`.
  3. **Grep across `apps/` and `packages/` confirms 0 call sites anywhere in the codebase** — `finishStroke`, `continueStroke`, `performBucketFillAt`, and shape tools never call `syncMatchingTilemapCells`!
  4. Furthermore, `syncMatchingTilemapCells` takes only a single `originPoint: Point`, so even if wired at `finishStroke`, a drag stroke crossing multiple tile boundaries would fail to sync tiles other than the `originPoint` cell.
- **Relevant Source Files & Lines:**
  - `apps/studio-web/src/editor/model.ts:3893-3937` (`syncMatchingTilemapCells`)
  - `apps/studio-web/src/editor/components/TilesetPanel.tsx:151-160` (`Sync matching instances` checkbox)
  - `apps/studio-web/src/editor/components/LayerDialogs.tsx:380, 610-621` (`syncMatchingTiles` checkbox)
  - `apps/studio-web/src/App.tsx:1545-2016` (stroke handlers omit `beforeWorking` capture/sync for tilemaps)
- **Technical Root Cause:** Unfinished feature wiring during Post-M2 integration: the helper was written in `model.ts` and the toggle exposed in two components, but `App.tsx` stroke handlers were never updated to snapshot pre-stroke tile signatures or propagate tile diffs on `pointerMove`/`pointerUp`.
- **User Impact:** Users see `Sync matching instances` checked by default, edit a repeated tile expecting live propagation across their map, and only the single painted instance changes.
- **Verdict:** **CONFIRMED `INCORRECT`** (Dead feature / unwired runtime logic + incomplete single-origin signature).
- **Recommended Correction:**
  1. Capture `beforeWorking` (already needed for `baseWorking`) whenever `layer.kind === 'tilemap' && config.syncMatchingTiles`.
  2. Generalize `syncMatchingTilemapCells` to scan **all dirty tile coordinates** touched during the stroke (not just `originPoint`), matching each dirty tile's pre-stroke pixel signature across the cel and replicating post-stroke edits in `continueStroke` (live preview) and `finishStroke` (committed buffer), or adopt explicit tile-ID grids where editing the tile definition updates all instances automatically.
- **Required Regression Tests:**
  - *Unit (`pixquareTools.test.ts`):* Verify multi-tile stroke spanning 2 matching tiles propagates edits across all matching cells in `working` and does not run when `syncMatchingTiles: false`.
  - *Playwright (`editor.spec.ts`):* Create tilemap with two identical 8×8 tiles → enable `Sync matching instances` → paint pixel in tile `(0,0)` → assert matching pixel updates in duplicate tile `(1,0)` and `Ctrl+Z` reverts both.

---

### 7. Isometric Grid & Perspective Guides Tool Snapping (`FEATURE-PARITY-MATRIX.md` Row 111 + Row 110 Gap)
- **Original Reference Behavior (`pixquare-reference/.../settings/drawing.md:173-175` & `settings/canvas/guide-line.md:97-103`):** Pixquare defines 3 Guide Line modes (`Grid`, `Isometric`, `Perspective`) plus Canvas Grid. When `"Snap to guide lines and grid"` is enabled: *"our drawing touches will be snapped to the corners of the guide lines or the canvas grid, if any of them are enabled. If both the guide lines and grid are enabled, guide lines will have higher priority."*
- **Current PXLB Behavior (`apps/studio-web/src/editor/render.ts:167-248`, `App.tsx:1722-1731`, `CanvasToolsDialogs.tsx:224-231`):**
  1. `GuideLinesGridsDialog` (`CanvasToolsDialogs.tsx:230`) labels the toggle `"Snap Move & Shape tools to guides"`, and `render.ts` draws **Custom Grid**, **Isometric Grid**, **Perspective Guides**, and **Rectangular Guides**.
  2. However, `snapPointWithGuides(pt, doc)` (`App.tsx:1722-1731`) begins with `if (!snapToGuidesRef.current || doc.guides.length === 0) return pt` and iterates **only** over `doc.guides` (`orientation === 'vertical' | 'horizontal'`).
  3. Consequently, **Isometric Grid snapping (Row 111)**, **Perspective Guide ray snapping (Row 111)**, AND **Custom Grid snapping (Row 110 — previously mislabeled `FULL PARITY`)** are all completely absent! Moreover, `snapPointWithGuides` is only called in `continueStroke` for `line` (`1789`), `rect` (`1825`), and `move` (`2840+`?) — never on `pointerDown` origin or Brush strokes.
- **Relevant Source Files & Lines:**
  - `apps/studio-web/src/App.tsx:1722-1731` (`snapPointWithGuides`)
  - `apps/studio-web/src/App.tsx:1789, 1825` (`line` & `rect` snap call sites)
  - `apps/studio-web/src/App.tsx:6547-6567` (`GuideLinesGridsDialog` state props)
  - `apps/studio-web/src/editor/render.ts:167-227` (visual-only Custom Grid, Isometric Grid, Perspective Guides)
  - `apps/studio-web/src/editor/components/CanvasToolsDialogs.tsx:224-231`
- **Technical Root Cause:** `customGrid`, `isometricGrid`, and `perspectiveGuides` live in React UI state (`App.tsx`) rather than `ProjectDocument`, and `snapPointWithGuides` was written solely against `doc.guides` before those 3 overlays were added to `render.ts`.
- **User Impact:** Enabling Snap with Custom Grid, Isometric Grid, or Perspective Guides active produces zero snapping (and even silently no-ops whenever `doc.guides.length === 0`).
- **Verdict:** **CONFIRMED `INCORRECT`** (Row 111 — zero iso/perspective snapping despite UI overlays & Snap toggle; plus Row 110 downgraded from `FULL PARITY` to `PARTIAL PARITY` because Custom Grid snapping is also missing).
- **Recommended Correction:**
  1. Pass active `customGrid`, `isometricGrid`, and `perspectiveGuides` configs into a pure geometry helper `snapPointToActiveGuides(pt, doc, overlays, radius)` (also callable on `pointerDown` origins).
  2. Snap to: (a) `doc.guides` X/Y intersections/lines (highest priority), (b) enabled `customGrid` cell corners/edges (`offsetX + k*width`, `offsetY + k*height`), (c) enabled `isometricGrid` lattice intersections (`render.ts:190-205` exact diamond crossings), and (d) nearest enabled `perspectiveGuides` vanishing ray projection within snap threshold.
  3. Extend snapping consistently to Move, Line, Shape, and optionally Brush/Selection to match `settings/drawing.md`.
- **Required Regression Tests:**
  - *Unit (`pixquareTools.test.ts`):* Deterministic snap tests for rectangular guides priority > custom grid intersection, isometric diamond intersection, and perspective ray projection.
  - *Playwright (`editor.spec.ts`):* Enable Isometric Grid (no rectangular `doc.guides`) + enable Snap → draw Line near iso intersection → assert snapped endpoint pixel lands on exact isometric grid coordinate.

---

### 8. `PreviewWindow` `syncCenter` Toggle (`FEATURE-PARITY-MATRIX.md` Row 128)
- **Original Reference Behavior (`pixquare-reference/.../interface-and-gestures/interface.md:136-141`):** *"In this window, we can zoom and pan the preview... Tapping on the preview will navigate the main canvas to that point. Preview also has an option that keeps the center of itself and the main canvas in sync."*
- **Current PXLB Behavior (`apps/studio-web/src/editor/components/FloatingPanels.tsx:59, 70-75, 186-194` & `App.tsx:5335-5345`):**
  1. `PreviewWindow` declares `const [syncCenter, setSyncCenter] = useState(true)` (line 59) and renders an active `<button title="Sync view center">` (lines 186–194) that toggles `syncCenter`.
  2. `syncCenter` is **never read anywhere** in `FloatingPanels.tsx`, never emitted to `App.tsx`, and `PreviewWindow` receives no `viewportPan`, `viewportZoom`, or `onCenterChange` props.
  3. Furthermore, `PreviewWindow` renders the full document scaled by `baseZoom * zoomScale` inside `.preview-canvas-wrap` without interactive panning of the preview canvas itself.
- **Relevant Source Files & Lines:**
  - `apps/studio-web/src/editor/components/FloatingPanels.tsx:38-55` (`PreviewWindowProps` omits pan/zoom)
  - `apps/studio-web/src/editor/components/FloatingPanels.tsx:59, 70-75` (unused `syncCenter` state; fixed draw loop)
  - `apps/studio-web/src/editor/components/FloatingPanels.tsx:186-194` (active-styled no-op `Sync view center` button)
  - `apps/studio-web/src/App.tsx:5335-5345` (`<PreviewWindow />` invocation)
- **Technical Root Cause:** Dead local UI state left unwired from the main editor viewport transform (`pan` / `zoom` refs/state in `App.tsx`).
- **User Impact:** The Sync button glows `active` by default, clicking it toggles CSS state, yet neither panning/zooming the main canvas nor zooming the preview ever centers or syncs the two views.
- **Verdict:** **CONFIRMED `INCORRECT`** (Dead local UI state / misleading active control).
- **Recommended Correction:**
  1. Pass main canvas viewport center (`pan`, `zoom`, `viewportSize`) to `PreviewWindow` (and add preview pan scroll offset state inside `PreviewWindow` when `zoomScale > 1`).
  2. When `syncCenter` is `true`, automatically scroll/pan the preview canvas around the main canvas's center pixel (and optionally show a subtle viewport reticle when zoomed out).
  3. When `syncCenter` is `false`, allow independent dragging/panning inside `PreviewWindow`, while preserving click-to-focus (`onFocusPixel`).
- **Required Regression Tests:**
  - *Playwright (`editor.spec.ts`):* Open `preview-panel` on a zoomed/panned 64×64 canvas → zoom preview to `3×` → pan main canvas and verify preview scroll/transform tracks center when Sync is ON, and stays decoupled when Sync is toggled OFF.

---

## Part 2 — Critical Functional & Architectural Gaps Distorting Parity

Beyond the 7 confirmed `INCORRECT` items, the audit surfaced 6 high-impact architectural/workflow gaps that govern `P0`–`P1` prioritization:

1. **Persistence & Storage Limits (`DEC-08` Violation — Row 126):** `apps/studio-web/src/editor/persistence.ts:153-264` relies strictly on `localStorage`, truncating both gallery and trash at **24 entries** (`.slice(0, 24)`) and silently discarding `QuotaExceededError` (`// Ignore quota errors cleanly.`). Neither IndexedDB working storage nor Google Drive sync (`ProjectStorageAdapter` / `WorkingStorageAdapter`) exists.
2. **`RGBA8` Mode Unexposed (`DEC-02` & Watercolor Dependency — Rows 31, 105, 107):** `@pxlb/document` and `@pxlb/engine` fully support `rgba8` buffers and lossless/quantized conversions, yet `apps/studio-web` hardcodes `indexed8` (`App.tsx:1490`, `model.ts:2907`). This blocks true translucent **Watercolor** brush/shape/bucket blending, Alpha slider in Color Picker, and RGBA-native `.px`/PNG editing.
3. **Interactive Transform Handles Absent (Row 52):** Move tool supports off-canvas pixel preservation (`App.tsx:2581-2643`), but `.selection-marquee` (`App.tsx:5181-5209`) has zero corner/edge resize, free-rotate, skew, or perspective handles on canvas.
4. **Dual Tilemap Architecture Gap (Row 100):** Storing tilemaps as full `indexed8` pixel buffers (`computeTileSignature` hash extraction in `tileset.ts`) instead of `TilemapFrameContent` (`UInt16` index grid + `Tileset` resource) prevents true tile-ID deduplication, tile reordering, grid resizing, and `.px` binary fidelity.
5. **Single-Origin / Missing Sampling Layer (`DEC-10` — Row 43):** Color Bucket supports Current Layer vs All Layers, lacking Pixquare's drag-assigned *Sampling Layer*, while Eyedropper (`App.tsx:2466`) always samples composite.
6. **Whole-Document Validation Scan Cost (`packages/document/src/validation.ts:299-307`):** `validateProjectDocument` loops byte-by-byte over every pixel of every `indexed8` cel in `doc.cels` on document mutations — an $O(\text{frames} \times \text{layers} \times W \times H)$ bottleneck on larger sprites/animations.
