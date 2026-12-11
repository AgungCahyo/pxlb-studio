# SEL-MASK — Lasso, Polygon, Magic Wand, Boolean Selection & Marching Ants Opacity

## A. Overview
- **Feature IDs**: `SEL-TOL-003`, `SEL-TOL-004`, `SEL-TOL-005`, `SEL-MOD-001`, `SEL-MOD-003`
- **System / Subsystem**: `Selection` (`SEL-TOL`, `SEL-MOD`)
- **Purpose**: Extends rectangular and elliptical marquee selection with freehand Lasso, click-to-place Polygon masks, Contiguous/Global tolerance-based Magic Wand flood selection, 5 boolean combination modes (`Replace`, `Add`, `Subtract`, `Intersect`, `XOR`), and an adjustable Marching Ants opacity slider.

## B. Functionality
- **Freehand Lasso (`SEL-TOL-003`)**:
  - `sel-type-lasso` traces pointer-interpolated pixels (`linePoints`) during drag and auto-closes into a rasterized selection mask via `createSelectionMaskFromShape('lasso', ...)`.
- **Polygon Point-to-Point Marquee (`SEL-TOL-004`)**:
  - `sel-type-polygon` places vertices on canvas clicks with live rubberband preview (`polygon-preview`) and first-vertex snap closing when `>= 3` points are placed; exposes `polygon-commit` (disabled while `< 3` points) and `polygon-cancel`.
- **Magic Wand (`SEL-TOL-005`)**:
  - `sel-type-wand` runs `createMagicWandSelectionMask` with:
    - `wand-contiguous` toggle (`Contiguous` flood fill vs `Global` matching across the entire cel/composite),
    - `wand-tolerance` slider (`0..64` per-channel color tolerance),
    - `wand-sampling` toggle (`Current Layer` vs `All Layers` composite RGBA sampling).
- **Boolean Selection Modes (`SEL-MOD-001`)**:
  - `sel-mode-{replace,add,subtract,intersect,xor}` passes the incoming selection mask into `combineEditorSelections(base, incoming, mode, width, height)`, updating the union bounding rectangle and per-pixel mask cleanly.
- **Marching Ants Border Opacity (`SEL-MOD-003`)**:
  - `marching-ants-opacity` range slider updates `--selection-ants-opacity` on `.canvas-surface`, scaling `.selection-svg-outline` and `.selection-marquee` opacity live without affecting pixel buffers.

## C. Technical Implementation
- `apps/studio-web/src/editor/components/SelectionOptionsBar.tsx` — selection type pills, boolean mode pills, Magic Wand controls, Polygon Commit/Cancel buttons, and Marching Ants opacity slider.
- `apps/studio-web/src/editor/components/workspace/CanvasViewportOverlays.tsx` — `polygon-preview` SVG rubberband overlay & `.selection-svg-outline` marching ants vector path.
- `apps/studio-web/src/editor/model.ts` — `createSelectionMaskFromShape`, `createMagicWandSelectionMask`, `combineEditorSelections`.
- `apps/studio-web/src/editor/interaction/usePointerAndGestureController.ts` — pointer handlers for Lasso, Polygon vertices/commit, and Magic Wand sampling.
- `apps/studio-web/src/styles/04-editor/rails-and-viewport.css` — `--selection-ants-opacity` opacity binding on `.selection-marquee` and `.selection-svg-outline`.

## D. Testing & Verification
- **Unit Tests**:
  - `apps/studio-web/src/editor/model.test.ts` — tests `combineEditorSelections` (`add`, `subtract`, `intersect`, `xor`) and `createMagicWandSelectionMask` (contiguous vs global & `all-layers` compositing).
- **Playwright E2E (`apps/studio-web/e2e/klaster1-selection-transform.spec.ts`)**:
  - Verifies Contiguous vs Global Magic Wand bounds, tolerance/sampling toggles, Boolean Replace/Add/Subtract/Intersect/XOR mask outcomes + pixel clear, Marching Ants opacity slider (`40%` computed opacity `0.4`), Polygon disabled `<3` pts / cancel / apply + clear, and Lasso freehand loop + masked clear.

## E. Completion
- **Status**: `VERIFIED`
