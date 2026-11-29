# DRW-SHP-003 — Polygon Corner Radius Rounding

## A. Overview
- **Feature ID**: `DRW-SHP-003`
- **Feature Name**: Polygon Corner Radius Rounding
- **System / Subsystem**: `Drawing` / `Shape Tools` (`DRW-SHP`)
- **Purpose**: Adds pixel-accurate corner radius rounding to rectangle and N-sided polygon shapes (both outline and filled modes) while hiding the control when Ellipse mode is active, matching Pixquare's Polygon `Radius` specification.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/tools/shape.md` (`### Polygon config → #### Radius`)

## B. Functionality
- **Rounded Rectangles (`roundedRectPoints`)**:
  - When `cornerRadius > 0` on `rect-outline` or `rect-filled`, clamps effective radius `r` to fit within `Math.floor((width - 1) / 2)` and `Math.floor((height - 1) / 2)`, computes clean pixel-art corner arcs using SDF boundary `dx² + dy² <= (r + 0.2)²`, and emits either filled interior pixels or exact 4-connected outline pixels.
  - Falls back identically to sharp `rectOutlinePoints` / `rectFilledPoints` when `cornerRadius === 0` or dimensions `< 3`.
- **Rounded N-Sided Polygons (`regularPolygonPoints`)**:
  - Accepts `cornerRadius` as an optional parameter (`regularPolygonPoints(from, to, sides, filled, rotationDeg, cornerRadius)`).
  - Trims each vertex proportionally along adjacent edges (`Math.min(cornerRadius / tanHalf, len1 * 0.45, len2 * 0.45)`) and samples smooth quadratic corner arcs before rasterizing perimeter lines and scanline fill.
- **Contextual Availability**:
  - Displays the `R<N>` (`shape-corner-radius`, range `0..16px`) slider in the Shape tool contextual rail whenever `shapeMode` is `rect-*` or `polygon-*`, and hides it for `ellipse-outline` / `ellipse-filled`.

## C. User Workflow
1. Select the **Shape** tool (`R`) from the right toolbox.
2. Choose any Rectangle or Polygon mode (`rect-outline`, `rect-filled`, `polygon-outline`, or `polygon-filled`).
3. Adjust the **R** (`shape-corner-radius`) slider (`0`–`16` px) in the contextual action rail.
4. Drag across the canvas to preview rounded corners live; release the pointer to commit the rounded shape to the active layer.
5. Switch to Ellipse mode (`ellipse-outline` / `ellipse-filled`) — the Corner Radius slider automatically hides.

## D. Technical Implementation
- **Geometry & Rasterizers**:
  - `apps/studio-web/src/editor/model.ts`: Added exported `roundedRectPoints(from, to, cornerRadius, filled)`.
  - `apps/studio-web/src/editor/pixquareTools.ts`: Extended `regularPolygonPoints` with optional `cornerRadius = 0` parameter and edge-clamped quadratic corner rounding.
- **State & Stroke Integration**:
  - `apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts`: Added `polygonCornerRadius`, `setPolygonCornerRadius`, and `polygonCornerRadiusRef` (default `0`).
  - `apps/studio-web/src/editor/interaction/useStrokeEngine.ts`: Added `polygonCornerRadiusRef` parameter and routed `rect-outline`, `rect-filled`, `polygon-outline`, and `polygon-filled` shape strokes through `roundedRectPoints` / `regularPolygonPoints` during live drag preview and commit.
- **UI & Wiring**:
  - `apps/studio-web/src/editor/components/workspace/ContextActionRail.tsx`: Added `data-testid="shape-corner-radius"` slider (`0..16`), `data-testid="shape-mode-${modeId}"` shape selectors, and `data-testid="shape-polygon-sides"` polygon side cycler.
  - `apps/studio-web/src/App.tsx`: Wired `polygonCornerRadiusRef`, `polygonCornerRadius`, and `setPolygonCornerRadius` to `useStrokeEngine` and `ContextActionRail`.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/model.test.ts`)**:
  - Verified sharp `cornerRadius = 0` vs rounded `cornerRadius = 3` rectangle outline & filled (corners excluded, straight midpoints preserved, hollow outline interior vs solid interior).
  - Verified `regularPolygonPoints` with `cornerRadius = 4` rounds vertices smoothly inward in both outline and filled pentagon modes.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean, Vitest **30 test files / 232 tests passed**).
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly).
  - Playwright E2E (`apps/studio-web/e2e/editor.spec.ts`): **PASSED** (`3 passed (7.0s)` covering `DRW-SHP-003` + line/rect regressions; verified slider visibility toggle across Rect/Ellipse/Polygon modes and rounded corner canvas pixels).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — pixel-art rounded rectangles & N-sided polygons (outline & filled), ellipse exclusion rule, live preview & commit, automated unit + Playwright E2E verification, and documentation complete.
