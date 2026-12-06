# Visual Onion Skin Failure — Investigation & Correction Report

## 1. Root Cause Summary

Visual inspection of the prior Multi-View Onion Skin implementation in Chromium (`audit/volumetric-3d/screenshots/before/`) confirmed three compounded defects causing the reported failure ("mostly empty checkerboard with faint pink regions around borders/corners and unrecognizable silhouettes"):

1. **Boundary-Fringe Collapse in Orthogonal Projection (`apps/studio-web/src/editor/volumetric/crossViewOverlay.ts:projectOrthogonalFaceToActiveGrid`)**:
   - The previous orthogonal projection sampled only the touching boundary row/column (`v=0`/`height-1` or `u=0`/`width-1`), halted on the first hit along depth, and painted at most a `fringeDepth = min(3, ...)` 1–3px border strip along the touching canvas edge.
   - Because orthogonal silhouettes were collapsed into 1–3px edge smudges, switching from `Front` (large circle) to `Right` rendered only a faint 3px red bar on the far-left edge instead of the circle's spatial footprint.
2. **Full-Cell Pink Guide Wash (`CanvasViewportOverlays.tsx` & `styles.css:.vol-cross-view-band`)**:
   - `CanvasViewportOverlays` previously rendered solid `1×W` and `1×H` SVG `<rect>` fills (`fill: var(--accent)` `#ff6b45`, `fill-opacity: 0.1`) across every painted row/column, turning the checkerboard interior into a flat reddish-pink haze while masking spatial boundaries.
3. **Unweighted Compositing Without View Differentiation or Silhouette Contours**:
   - Raw source colors from multiple reference views were alpha-accumulated directly over each other without per-view color coding or crisp silhouette outlines, making overlapping silhouettes ambiguous and muddying the checkerboard.

---

## 2. Rendering Pipeline & Source Files Traced

1. **Reference Visibility & Settings State**:
   - `apps/studio-web/src/editor/StudioWorkspace.tsx` manages `volumetricOnionSkinSettings` (`enabled`, `opacity` `[0.10..0.75]`, `showAlignmentGuides`, `visibleFaces` per `VolumetricFaceId`) completely independently of undo/redo document history.
2. **Source Face Pixel Data & Resolution**:
   - `computeVolumetricCrossViewOverlay` (`apps/studio-web/src/editor/volumetric/crossViewOverlay.ts`) resolves `rgba8` or `indexed8` palette buffers for all 6 faces (`doc.volumetric.faces`) and computes per-face opaque counts against `doc.volumetric.reconstruction.alphaThreshold`.
3. **3D Coordinate Transformation & Active-Grid Projection**:
   - Uses canonical right-handed voxel coordinates (`packages/volumetric/src/coordinates/faceProjection.ts`: `faceCoordToVoxel`, `voxelToFaceCoord`, `getFaceAxisBasis`, `getOppositeFaceId`).
4. **Canvas Compositing & Overlay Rendering**:
   - `CanvasViewportOverlays` (`apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx`) renders the non-destructive `<canvas data-testid="volumetric-cross-view-canvas">` inside `.canvas-surface` (with `image-rendering: pixelated`), attenuates projection alpha to `0.08` under active painted pixels so active strokes stay dominant, and layers an aligned SVG (`viewBox="0 0 W H"`) for silhouette contours (`.vol-cross-view-contour`) and hairline extent guides (`.vol-cross-view-band`).
5. **Controls & Swatch Legend UI**:
   - `SixFaceSwitcherStrip` (`apps/studio-web/src/editor/volumetric/components/SixFaceSwitcherStrip.tsx`), `apps/studio-web/src/editor/locale.ts`, and `apps/studio-web/src/styles.css` provide per-face signature color dots/swatches, `All` / `Opposite` / `Clear` 1-click presets, opacity slider, alignment guide toggle, and responsive popover positioning.

---

## 3. 3D Spatial Projection & Coordinate Transform Design

- **Opposite Face (`relation === 'opposite'`)**:
  - Maps active face pixel `(u, v)` at `d = 0` via `faceCoordToVoxel(activeFaceId, u, v, 0, dims)` -> `voxelToFaceCoord(vx, vy, vz, refFaceId, dims)`, preserving true spatial mirroring across opposite faces (`Front <-> Back`, `Right <-> Left`, `Top <-> Bottom`).
- **Orthogonal Neighbors (`left`, `right`, `top`, `bottom`)**:
  - **Shared Axis (1:1 Alignment)**: `left`/`right` neighbors share vertical `v` rows (`sampleV = v`); `top`/`bottom` neighbors share horizontal `u` columns (`sampleU = u`).
  - **Depth Unfolding (Full Canvas Span)**: The perpendicular depth step `d ∈ [0..depthExtent-1]` starting from the touching edge (`posFromEdge`: `u` for `left`, `width-1-u` for `right`, `v` for `top`, `height-1-v` for `bottom`) maps across the orthogonal span `spanLen` using interval coverage `[dStart..dEnd]`:
    - `dStart = floor((posFromEdge / spanLen) * depthExtent)`
    - `dEnd = max(dStart, ceil(((posFromEdge + 1) / spanLen) * depthExtent) - 1)`
  - Interval coverage ensures non-square dimensions (including down-projection such as `16 -> 8`) never clip or skip 1px lines, while `perFaceProjections[faceId].rgba` preserves exact raw RGBA values for inspection/testing.
- **Per-Face Signature Colors & Bounded Layer Compositing**:
  - Signature palette: `front: #38bdf8` (sky), `back: #fb923c` (orange), `right: #f472b6` (pink), `left: #34d399` (emerald), `top: #facc15` (yellow), `bottom: #a78bfa` (violet).
  - `projectedRgba` blends 38% source RGB + 62% face signature color with higher contour-edge opacity (`0.92`, cap `245`) and light interior fill (`0.38`, cap `148`) so overlapping views remain distinguishable and the underlying checkerboard remains legible.

---

## 4. Fixes Implemented

- `apps/studio-web/src/editor/volumetric/crossViewOverlay.ts`:
  - Replaced 3px boundary-fringe logic in `projectOrthogonalFaceToActiveGrid` with full 3D interval-mapped spatial projection.
  - Added per-face signature colors (`VOLUMETRIC_REFERENCE_COLORS`), `silhouetteMask`, SVG boundary path extraction (`buildSilhouetteOutlinePath`), bounding extents (`bounds`), shared-axis `guideCoords`, and bounded tint-blended compositing.
- `apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx`:
  - Reduced active-pixel overlay attenuation from `0.22` to `0.08` for crisp active-stroke dominance.
  - Added crisp `<path className="vol-cross-view-contour">` silhouette outlines (solid for `opposite`, dashed for orthogonal) and replaced full-cell pink `<rect>` fills with hairline bounding `<line className="vol-cross-view-band">` guides + compact edge ticks.
- `apps/studio-web/src/editor/volumetric/components/SixFaceSwitcherStrip.tsx`, `apps/studio-web/src/editor/locale.ts`, `apps/studio-web/src/styles.css`:
  - Styled `.vol-face-tab-dot` and popover reference swatches (`.vol-onion-ref-swatch`) with matching per-face signature colors and added `All` / `Opposite` / `Clear` preset buttons.
- Tests:
  - Updated `apps/studio-web/src/editor/volumetric/crossViewOverlay.test.ts` (all 6 faces, 30 relations, axis transpose, per-face toggles, non-square resize, `16->8` down-projection coverage).
  - Created `apps/studio-web/e2e/volumetric-onion-visual.spec.ts` to paint 6 distinct asymmetric shapes across all 6 faces, capture before/after evidence, and verify drawing/erasing/undo/redo/GLB isolation on desktop (`1280×800`) and mobile (`390×844`).

---

## 5. Before & After Visual Evidence

All screenshots are stored under `audit/volumetric-3d/screenshots/`:

| Scenario | Before | After | Observed Change |
| --- | --- | --- | --- |
| `Right` with only `Front` circle painted | `before/right-with-only-front-circle.png` | `after/right-with-only-front-circle.png` | Replaced 3px left-edge smear + pink full-row wash with a clear sky-blue circular silhouette projected across `Right`, crisp dashed contour, left-edge ticks, and clean dark checkerboard. |
| `Front` (all 5 refs enabled) | `before/front-all-refs.png` | `after/front-all-refs.png` | Eliminated murky reddish interior wash and edge-only smudges; all orthogonal contours/ticks and active red circle read cleanly. |
| `Right` (all 5 refs enabled) | `before/right-all-refs.png` | `after/right-all-refs.png` | Active blue staircase clearly dominates; `Front` sky-blue circle, `Left` green vertical strip, `Back` orange square, `Top` yellow ticks, and `Bottom` purple L are cleanly separated. |
| `Top` (all 5 refs enabled) | `before/top-all-refs.png` | `after/top-all-refs.png` | Black horizontal oval active over crisp `Front` sky-blue circle arc, `Bottom` purple L contour, and `Left`/`Right`/`Back` alignment ticks. |
| `Back` (all 5 refs enabled) | `before/back-all-refs.png` | `after/back-all-refs.png` | Active orange square cleanly framed inside `Front` circle, `Left` green strip, `Right` pink staircase, and `Bottom` purple L. |
| `Left` (all 5 refs enabled) | `before/left-all-refs.png` | `after/left-all-refs.png` | Active emerald vertical strip cleanly dominant over `Front` circle, `Back` square, `Bottom` purple L, and `Right`/`Top` border ticks. |
| `Bottom` (all 5 refs enabled) | `before/bottom-all-refs.png` | `after/bottom-all-refs.png` | Active white L clearly readable over `Top` oval contour, `Left` green bar, `Front`/`Back` row ticks, and `Right` column ticks. |
| Onion OFF / Opposite-only / Top-only | — | `after/front-without-onion.png`, `after/front-opposite-only.png`, `after/front-top-only.png` | Clean removal when disabled (`0` overlay nodes); accurate `1/5` filtering for Opposite (`Back`) and orthogonal (`Top` ticks + behind-circle projection). |
| Desktop `2D+3D` Split | — | `after/desktop-split-3d.png` | Multi-view Onion Skin operates cleanly alongside real-time 3D volumetric preview. |
| Mobile `390×844` & Popover | — | `after/mobile-390x844.png`, `after/mobile-onion-popover.png` | Clear circular `Front` projection on `Right` with zero horizontal overflow; Onion Skin popover fits completely within `390×844` bounds with legend swatches and presets. |

---

## 6. Verification Results

- **Unit & Static Checks (`npm run check` & `npm run build`)**:
  - `PASSED`: `npm run check` (`typecheck`, `guard:boundaries`, `vitest run`: **78 test files, 501 tests passed** including `crossViewOverlay.test.ts` 6/6 and `locale.test.ts` 7/7).
  - `PASSED`: `npm run build` (`vite build` + Vercel output build).
- **Playwright Browser Verification (`npx playwright test --config apps/studio-web/playwright.config.ts --timeout=90000 apps/studio-web/e2e/volumetric-onion-visual.spec.ts apps/studio-web/e2e/volumetric-workflow.spec.ts`)**:
  - `PASSED` (4/4 specs):
    - `volumetric-onion-visual.spec.ts` desktop (`1280×800`) 6-view projection, toggle presets, active pixel drawing/erasing baseline restore, Undo/Redo isolation, and binary `glTF` GLB byte-length equality with Onion ON vs OFF.
    - `volumetric-onion-visual.spec.ts` mobile (`390×844`) 6-view projection + popover viewport fit.
    - `volumetric-workflow.spec.ts` desktop & mobile end-to-end 6-view workflow, `16×16×12` dimension resize, GLB export, and responsive settings fit.

---

## 7. Known Scope Boundaries & Remaining Limitations

- **Active Pixel Occlusion**: Over opaque pixels already painted on the active face, Onion Skin attenuation (`0.08`) intentionally keeps active strokes visually dominant (`VOLUMETRIC` reference silhouettes hidden underneath opaque active fill remain visible around edges/unpainted regions or via Onion Skin opacity adjustment).
- **6-Face Orthographic Scope**: Projections represent each face's 2D silhouette unfolded along depth in canonical `W×H×D` space (not arbitrary free-angle perspective projection or 3D raycast painting, which remain outside this task's scope).
- **Classic 2D Mode**: Untouched and remains isolated (`volumetricOverlay` is `null` unless Volumetric 3D mode is active).
