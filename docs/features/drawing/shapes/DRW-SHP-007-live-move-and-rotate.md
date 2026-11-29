# DRW-SHP-007 — Live Move & Rotate While Dragging Shapes

## A. Overview
- **Feature ID**: `DRW-SHP-007`
- **Feature Name**: Live Move & Rotate while dragging Polygon / Shapes
- **System / Subsystem**: `Drawing` / `Shape Tools` (`DRW-SHP`)
- **Purpose**: Pops up interactive `Move` and `Rotate` hold modifiers beside the left slider rail while dragging a Shape (`rect`, `ellipse`, or `polygon`), allowing the user to reposition or rotate the live shape preview before pointer release without committing prematurely.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/tools/shape.md` (`### Move and rotate`)

## B. Functionality
- **Contextual Live Modifier Buttons**:
  - Hidden when idle (`shapeDragActive === false`).
  - Appear alongside the left slider rail (`data-testid="shape-live-modifiers"`) as soon as a Shape drag stroke (`tool === 'rect'`) begins, offering hold-to-activate **`Move`** (`data-testid="shape-live-move"`) and **`Rotate`** (`data-testid="shape-live-rotate"`) buttons with pointer capture (`setPointerCapture`) and automatic reset on pointer up/cancel/lost capture.
- **Keyboard Modifier Parity**:
  - Holding **`Space`** during an active Shape drag activates `'move'` mode (`useKeyboardShortcuts.ts`); holding **`Alt`** activates `'rotate'` mode; releasing either key returns `shapeModifier` to `'none'`.
- **Live Preview Geometry Transform**:
  - **`move`**: Translates both `session.shapeOrigin` and `session.shapeEnd` by `(dx, dy)` so the shape keeps its current dimensions, corner radius, and rotation while sliding across the canvas.
  - **`rotate`**: Computes current resolved shape center `(cx, cy)` via `resolveShapeBounds` and accumulates angular delta `atan2(point - center) - atan2(last - center)` into `session.shapeRotationDeg`, setting `session.shapeRotated = true` so subsequent un-modified dragging preserves the rotated orientation instead of resetting bounds.
  - **Shape Rasterizers**: Supports rotation across Rectangle (`rotatedRectPoints`), Ellipse (`rotatedEllipsePoints`), and N-sided Polygon (`regularPolygonPoints`), including rounded corners (`buildRoundedRotatedPolygonPoints`).
- **Single-Step Undo/Redo**:
  - Live translation and rotation mutate only the stroke preview working buffer (`session.working` copied from `session.baseWorking`); a single immutable history entry is committed upon pointer release.

## C. User Workflow
1. Select the **Shape** tool (`R`) from the toolbox and choose any Rectangle, Ellipse, or Polygon mode.
2. Press and drag on the canvas to start sizing the shape — the floating **`Move`** and **`Rotate`** buttons appear next to the left slider rail.
3. Hold the **`Move`** button (or hold **`Space`**) while dragging to reposition the live shape without changing its size or angle, then release the modifier to resume sizing.
4. Hold the **`Rotate`** button (or hold **`Alt`**) and sweep around the shape center to rotate the live preview smoothly.
5. Release the drawing pointer to commit the translated/rotated shape in one undoable step; the modifier buttons hide immediately.

## D. Technical Implementation
- **Workspace State (`apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts`)**:
  - Maintains `shapeDragActive` / `setShapeDragActive` and synced `shapeModifier` / `setShapeModifier` / `shapeModifierRef` (`'none' | 'move' | 'rotate'`).
- **Live Modifier UI (`apps/studio-web/src/editor/components/workspace/LeftSliderRail.tsx`)**:
  - Renders `shape-live-modifiers` (`shape-live-move`, `shape-live-rotate`) when `shapeDragActive && onSetShapeModifier !== undefined`, capturing pointers on `onPointerDown` and resetting to `'none'` on release.
- **Keyboard Modifiers (`apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts`)**:
  - Maps `Space` -> `'move'` and `Alt` -> `'rotate'` when `strokeRef.current?.tool === 'rect'`, resetting on `keyup`.
- **Stroke Engine (`apps/studio-web/src/editor/interaction/useStrokeEngine.ts`)**:
  - Applies `move` translation, `rotate` angular delta around `(cx, cy)`, and `shapeRotated` preservation during `continueStroke` before rasterizing via `rasterizeShapePoints` and updating the live `StrokeCompositor` preview.
- **Rotated Rasterizers (`apps/studio-web/src/editor/pixquareTools.ts`)**:
  - Implements `buildRoundedRotatedPolygonPoints`, `regularPolygonPoints`, `rotatedRectPoints`, `rotatedEllipsePoints`, and `rasterizeShapePoints(..., rotationDeg)`.
- **App Wiring (`apps/studio-web/src/App.tsx`)**:
  - Connects `ws.shapeModifierRef`, `ws.shapeDragActive`, `ws.shapeModifier`, and `ws.setShapeModifier` across `useStrokeEngine`, `useKeyboardShortcuts`, and `LeftSliderRail`.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/model.test.ts:1436-1472`)**:
  - `supports live rotation and translation bounds for rect, ellipse, and polygon shapes (DRW-SHP-007)`: verifies `rotatedRectPoints`, `rotatedEllipsePoints`, and `rasterizeShapePoints` (`polygon-outline`, 4 sides, `cornerRadius: 2`, `rotationDeg: 45`).
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:980-1030`)**:
  - `DRW-SHP-007: live Move and Rotate modifiers pop up while dragging shape and transform live preview`: verifies modifier visibility only during active drag, pointer-hold Move translation (`(4,4)..(12,12)` -> `(10,10)..(18,18)`), `Alt`-hold live rotation transforming corners, commit hiding modifiers, and single-click Undo restoration.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean, Vitest **30 test files / 233 tests passed**).
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly in 532ms).
  - Playwright E2E (`npm run test:e2e`): **PASSED** (**36 passed (1.3m)**, including `DRW-SHP-007` (`2.5s`)).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — live Move/Rotate popup modifiers + Space/Alt keyboard parity, live preview translation and rotation across rect/ellipse/polygon shapes, single-step undo commit, automated unit + Playwright E2E verification, and complete feature documentation.
