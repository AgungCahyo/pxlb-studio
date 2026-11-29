# DRW-LIN-003 — Poly-line Chaining via Hold Quick Shape

## A. Overview
- **Feature ID**: `DRW-LIN-003`
- **Feature Name**: Poly-line chaining via Hold Quick Shape
- **System / Subsystem**: `Drawing Engine` / `Line & Curve Tool` (`DRW-LIN`)
- **Purpose**: Enables artists using the straight-line tool to seamlessly promote an in-progress straight line drag into an interactive multi-segment poly-line by holding the pointer stationary near the endpoint (`450ms`), chaining connected vertices with live preview, point undo, drag-adjustment, and single atomic history commit.
- **Pixquare Reference**:
  - `pixquare-reference/pixquare-knowledge-base/documentation/tools/line-curve.md` (Poly-line chaining via Hold Quick Shape)
  - `pixquare-reference/pixquare-knowledge-base/documentation/settings/drawing.md` (Hold Quick Shape on Line tool)

## B. Functionality
- **Settings Preference (`SettingsModal.tsx`, `workspaceDefaults.ts`)**:
  - Adds optional `quickShapeHoldLine?: boolean` to `WorkspacePreferences`, defaulting to `true` in `DEFAULT_PREFS` and normalized via `normalizeQuickShapeHoldLine` and `normalizeWorkspacePrefs`.
  - Exposes **Hold Quick Shape on Line tool (Poly-line chaining)** (`data-testid="settings-quick-shape-line"`) under **Settings → Drawing**.
  - When unchecked, holding stationary on the straight Line tool leaves the stroke in normal single-segment drag mode without activating Poly-line chaining.
- **Stationary Hold Promotion (`usePointerAndGestureController.ts`, `useStrokeEngine.ts`)**:
  - Tracks stationary pointer hold (`QUICK_SHAPE_HOLD_MS = 450`, `QUICK_SHAPE_MOVE_TOLERANCE_PX = 5`) during an active `'line'` stroke when Curve mode is OFF, `quickShapeHoldLine` is enabled, and the dragged endpoint differs from the stroke origin (`last !== origin`).
  - Moving more than `5px` resets the hold timer around the new client coordinate; releasing before `450ms` commits a standard straight line.
  - Suppresses the Quick Color Picker long-press eyedropper whenever `linePolylineSessionRef.current !== null || lineCurveSessionRef.current !== null`.
  - Once `450ms` elapses stationary, `promoteLineStrokeToPolyline()` converts the active `StrokeSession` into a `LinePolylineSession` seeded with `[origin, snappedEnd]`, preserving brush mode/size/opacity/eraser/alphaLock/autoAA/tilemap/tileWrap/selectionMask/dither/shading/watercolor context.
- **Multi-Segment Chaining & Rasterizer (`model.ts`, `useOverlaySessions.ts`, `usePointerAndGestureController.ts`)**:
  - `polylinePoints(vertices)` chains Bresenham `linePoints` segments across consecutive vertices while skipping the duplicate leading pixel of each subsequent segment so shared junction corners are stamped once without double-blending.
  - Hovering moves a live dashed rubber-band segment (`hoverEnd`) and previews the next segment directly on the working pixel buffer (`redrawLinePolylineSession`), respecting both active Guides/Grid snapping and `perfectAngle` snapping via `snapPolylineTarget`.
  - Clicking/tapping appends the next vertex; holding and dragging immediately after placement live-adjusts the newly placed tip vertex (`polylineActiveDragRef`).
- **Completion, Point Undo & Cancellation (`CanvasViewportOverlays.tsx`, `useOverlaySessions.ts`, `useKeyboardShortcuts.ts`, `App.tsx`)**:
  - Floating `[data-testid="polyline-overlay"]` SVG renders the active vertex polyline, dashed rubber-band segment, and vertex markers; `[data-testid="polyline-toolbar"]` below `.canvas-surface` provides vertex count (`polyline-point-count`), **Undo Pt** (`polyline-undo-point`, disabled at `<= 2` vertices), **Finish** (`polyline-apply`), and **Cancel** (`polyline-cancel`).
  - Commits via **Finish** button, `Enter`, double-click (`detail >= 2` / `onDoubleClick`), touch 1-finger double-tap (`< 300ms`, `< 24px`), tapping the exact coordinate of the latest vertex when `vertices.length >= 3`, or switching away from the Line tool / toggling Curve mode ON.
  - Cancels via **Cancel** button or `Escape`, restoring the canvas composite cleanly without committing history.
  - Also clears any active `linePolylineSession` when creating a fresh document or opening/loading a saved project (`useStorageAndFileSync.ts`).
  - `commitLinePolylineSession` applies optional auto-anti-aliasing (`applyAutoAntiAliasing`), tilemap `syncMatchingTilemapCells`, and `syncLinkedCelBuffer`, committing the entire multi-segment path as one atomic `'Poly-line'` history step.

## C. User Workflow
1. Select the **Line** tool (`L`) with **Curve** mode OFF (default).
2. Press and drag to draw the initial straight segment, then pause stationary at the endpoint for ~`450ms` until the Poly-line vertex overlay and bottom toolbar (`2 pts`) appear.
3. Release the pointer — Poly-line chaining stays active. Move the cursor to preview the next segment, then click/tap to chain additional points (or drag right after tapping to fine-tune the tip vertex).
4. Click **Undo Pt** to remove the most recently added vertex down to the 2-point baseline.
5. Finish by clicking **Finish**, pressing `Enter`, double-clicking/double-tapping, or tapping the last vertex coordinate again (`>= 3` points) to commit the entire chained poly-line in a single undoable history entry; or press `Escape` / **Cancel** to discard.
6. Toggle **Hold Quick Shape on Line tool (Poly-line chaining)** under **Settings → Drawing** to enable or disable automatic hold promotion.

## D. Technical Implementation
- **Polyline Raster Helper (`apps/studio-web/src/editor/model.ts:566-581`)**:
  - `polylinePoints(vertices: readonly Point[]): Point[]` chains `linePoints(vertices[i - 1], vertices[i])` without duplicating shared junction pixels.
- **Types & Workspace Preferences (`apps/studio-web/src/editor/config/workspaceDefaults.ts:91-118,186-210`)**:
  - Defines `LinePolylineSession`, `DEFAULT_PREFS.quickShapeHoldLine = true`, `normalizeQuickShapeHoldLine`, and `normalizeWorkspacePrefs` integration.
- **Settings UI (`apps/studio-web/src/editor/components/SettingsModal.tsx:42,438-446`)**:
  - `WorkspacePreferences.quickShapeHoldLine` and checkbox `data-testid="settings-quick-shape-line"`.
- **Workspace State (`apps/studio-web/src/editor/state/useToolAndWorkspaceState.ts:228-229`)**:
  - `[linePolylineSession, setLinePolylineSession, linePolylineSessionRef]` via `useSyncedState`.
- **Overlay Session Lifecycle (`apps/studio-web/src/editor/interaction/useOverlaySessions.ts:371-528`)**:
  - `redrawLinePolylineSession`, `appendLinePolylineVertex`, `undoLinePolylineVertex`, `commitLinePolylineSession`, and `cancelLinePolylineSession`.
- **Stroke Promotion (`apps/studio-web/src/editor/interaction/useStrokeEngine.ts:1242-1290`)**:
  - `promoteLineStrokeToPolyline()` migrates an active straight-line `StrokeSession` into `LinePolylineSession`.
- **Pointer Hold Timer & Vertex Editing (`apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts:456-495,835-860,1367-1405,1694-1725,1840-1893`)**:
  - Manages `QUICK_SHAPE_HOLD_MS = 450` / `QUICK_SHAPE_MOVE_TOLERANCE_PX = 5`, long-press eyedropper suppression, vertex appending/drag-adjust/hover preview, same-coordinate commit, double-click/touch double-tap completion, and pointer-cancel rollback.
- **Shortcuts, Document Lifecycle & App Wiring (`apps/studio-web/src/editor/hooks/useKeyboardShortcuts.ts:213-217,243-246`, `apps/studio-web/src/editor/hooks/useStorageAndFileSync.ts:281-282`, `apps/studio-web/src/App.tsx:460-480`)**:
  - Handles `Enter` / `Escape`, clears active polyline sessions on document load/new, and auto-commits on tool change or Curve mode toggle.
- **Viewport Overlay & Styling (`apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx:323-395`, `apps/studio-web/src/styles.css:933-949`)**:
  - Renders `polyline-overlay`, `polyline-vertex-*`, dashed rubber-band segment, `polyline-toolbar` (`polyline-point-count`, `polyline-undo-point`, `polyline-apply`, `polyline-cancel`), and styling below `.canvas-surface`.

## E. Testing
- **Unit Tests (`apps/studio-web/src/editor/wave1.test.ts:238-258`)**:
  - `Quick Shape Hold preference for Poly-line (DRW-LIN-003)`: verifies `DEFAULT_PREFS.quickShapeHoldLine === true`, `normalizeQuickShapeHoldLine`, and `normalizeWorkspacePrefs` handling for valid and invalid inputs.
- **Unit Tests (`apps/studio-web/src/editor/model.test.ts:1654-1679`)**:
  - `chains polyline vertices without duplicating shared junction pixels (DRW-LIN-003)`: verifies empty/single-point edge cases, multi-segment L-path rasterization, and strict uniqueness of every junction coordinate.
- **Playwright E2E (`apps/studio-web/e2e/editor.spec.ts:1353-1439`)**:
  - `DRW-LIN-003: Hold Quick Shape on Straight Line activates Poly-line chaining, Undo Pt, same-coord commit, single undo step, and settings toggle`: verifies default checkbox checked under Settings → Drawing, stationary hold (`550ms`) activating `polyline-overlay` & `polyline-toolbar` (`2 pts`, `Undo Pt` disabled), release keeping polyline open, hover preview + vertex chaining (`3 pts`, `4 pts`), `Undo Pt` revert & re-append, tapping final coordinate twice to commit, pixel accuracy across all 3 chained segments, single atomic `Control+z` / `Control+y` undo/redo, and unchecking `settings-quick-shape-line` preventing promotion.
- **Verification Results**:
  - `npm run check`: **PASSED** (`tsc` typecheck clean, `guard:boundaries` clean across 2 core packages / 32 files, Vitest **30 test files / 239 tests passed**).
  - `npm run build`: **PASSED** (`vite build` succeeded cleanly in `841ms`).
  - `compile_applet` & `lint_applet`: **PASSED**.
  - Playwright E2E (`npm run test:e2e`): **PASSED** (**40 passed (2.2m)**, including `DRW-LIN-003` (`6.3s`)).

## F. Completion
- **Status**: `VERIFIED`
- **All Acceptance Criteria Met**: Yes — stationary hold (`450ms`) promotion on Straight Line tool, live preview & vertex chaining with guide/angle snapping, Undo Pt & vertex drag-adjust, multi-way completion (Finish / Enter / double-click / double-tap / same-coordinate tap / tool-switch auto-commit) & Escape/Cancel discard, single atomic undo/redo step, Settings → Drawing toggle & persistence, unit + Playwright E2E verification, and complete feature documentation.
