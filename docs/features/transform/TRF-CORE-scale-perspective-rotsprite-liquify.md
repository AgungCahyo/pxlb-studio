# TRF-CORE — Scaling, 4-Corner Perspective Warp, RotSprite, Move Operations, Handy Joystick Nudge & Liquify

## A. Overview
- **Feature IDs**: `TRF-MOV-003`, `TRF-MOV-005`, `TRF-MOV-006`, `TRF-MOV-007`, `TRF-SNP-001`, `TRF-LIQ-001`, `TRF-LIQ-002`, `TRF-LIQ-003`
- **System / Subsystem**: `Transform` (`TRF-MOV`, `TRF-SNP`, `TRF-LIQ`)
- **Purpose**: Provides interactive bounding-box scaling and 4-corner perspective warping, crisp RotSprite angular rotation, contextual Flip H/V & Rotate 90°/Clear operations, a floating Handy Joystick D-pad nudge UI, and pixel-displacement Liquify brushes (`Push`, `Expand`, `Shrink`).

## B. Functionality
- **Interactive Scaling (`TRF-MOV-003`) & 4-Corner Perspective Warp (`TRF-MOV-005`)**:
  - Entering `Transform` (`sel-transform-toggle`) mounts `transform-overlay` with 8 affine corner/edge scale handles (`transform-handle-{nw,n,ne,e,se,s,sw,w}`), rotation handle (`transform-rotate`), `transform-perspective-toggle` (`tl`, `tr`, `br`, `bl` homography corner handles), `transform-apply`, and `transform-cancel`.
  - `applySelectionTransformToMaterializedCel` supports affine scaling/rotation and projective 4-corner homography mapping cleanly across `indexed8` and `rgba8` cels with single-step Undo/Redo.
- **RotSprite Rotation (`TRF-MOV-006`) & Move Contextual Actions (`TRF-MOV-007`)**:
  - When `tool === 'move'`, `ContextActionRail` provides Flip Horizontally (`move-flip-h`), Flip Vertically (`move-flip-v`), Rotate 90° CW (`move-rot-90`), RotSprite free-angle commit (`move-rotsprite`) with angle cycler (`move-rotsprite-angle`: `15° / 30° / 45° / -15°` via Scale2x EPX upsample + inverse rotate), and Clear (`move-clear`) scoped to active selection or whole cel.
- **Handy Joystick D-Pad Nudge (`TRF-SNP-001`)**:
  - `HandyJoystick` renders a floating draggable panel (`handy-joystick`) with a 4-way D-pad (`joystick-nudge-{up,left,right,down}`) nudging active layer/selection pixels by `1px` per tap with Undo support, plus customizable radial quick-action slots.
- **Liquify Displacement Brushes (`TRF-LIQ-001`, `TRF-LIQ-002`, `TRF-LIQ-003`)**:
  - `tool === 'liquify'` exposes `liquify-mode-{push,expand,shrink}` mode toggles in `ContextActionRail`, coupled to brush size (`radius = size / 2`), radial distance falloff `(1 - dist / radius) * strength`, and pressure/intensity scaling (`applyLiquifyBrush` in `pixquareTools.ts`).

## C. Technical Implementation
- `apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx` — `transform-overlay` handles, perspective corners, Apply/Cancel toolbar.
- `apps/studio-web/src/editor/components/workspace/ContextActionRail.tsx` — Move operations (`move-flip-h/v`, `move-rot-90`, `move-rotsprite*`, `move-clear`) and Liquify mode selector (`liquify-mode-*`).
- `apps/studio-web/src/editor/components/HandyJoystick.tsx` — floating D-pad & radial quick-action overlay.
- `apps/studio-web/src/editor/pixquareTools.ts` — `rotateWorkingBufferAngle`, `applySelectionTransformToMaterializedCel`, `applyLiquifyBrush`.
- `apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts` & `useStrokeEngine.ts` — interactive transform handle drags and Liquify pointer strokes.

## D. Testing & Verification
- **Unit Tests**:
  - `apps/studio-web/src/editor/pixquareTools.test.ts` — validates `applyLiquifyBrush` (`push`, `expand`, `shrink`, radius/intensity), `rotateWorkingBufferAngle` (selection-mask scoping + Scale2x RotSprite output), and `applySelectionTransformToMaterializedCel`.
- **Playwright E2E (`apps/studio-web/e2e/klaster1-selection-transform.spec.ts`)**:
  - Verifies Move Flip H, Flip V, Rotate 90°, RotSprite `30°` cycle + commit + Undo; Transform SE handle scale + Apply + Undo; 4-corner Perspective BR handle warp + Apply + Undo; Handy Joystick D-pad 1px nudge + Undo; and Liquify `push`/`expand`/`shrink` mode switching, drag displacement + Undo.

## E. Completion
- **Status**: `VERIFIED`
- *Scope Note*: `TRF-MOV-002` (multi-layer/group simultaneous transform UI), `TRF-MOV-004` (dedicated interactive skew handle/control), `TRF-SNP-002` (Move 90° snap), and `TRF-SNP-003` (bounds snap against sibling layers) remain honestly tracked as `IMPLEMENTED` pending full interactive wiring & E2E verification.
