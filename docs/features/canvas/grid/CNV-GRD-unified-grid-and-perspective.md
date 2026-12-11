# CNV-GRD — Unified Grid System, Pixel Grid Alignment & Perspective Guides

## A. Overview
- **Feature IDs**: `CNV-GRD-001`, `CNV-GRD-004`, `CNV-GRD-005`, `CNV-GRD-006`, `CNV-GRD-008`
- **System / Subsystem**: `Canvas` / `Grid & Perspective Guides` (`CNV-GRD`)
- **Architecture Baseline**: `docs/architecture/UNIFIED_GRID_SYSTEM.md`
- **Purpose**: Consolidates PXLB Studio's 1×1 pixel grid alignment, configurable geometric grids (`square`, `isometric`, `hexagonal`, `diamond`, `dot`, `triangular`, `custom`), `pixelSnap`, and interactive `1-Point` / `2-Point` / `3-Point` / `Custom` perspective guides into a unified, non-destructive, viewport-culled overlay and snapping pipeline.

## B. Functionality
- **Fractional-Zoom 1×1 Pixel Grid & `pixelSnap` (`CNV-GRD-001`)**:
  - `computePixelGridLinePositions` (`apps/studio-web/src/editor/render.ts`) snaps `1×1` grid strokes to `Math.round(i * pxScale) + 0.5` so pixel borders stay sharp across sub-pixel zoom scales.
  - Optional `pixelSnap` toggle (`false` by default) preserves classic freehand behavior unless explicitly enabled.
- **Unified Geometric Grid Engine (`CNV-GRD-004`, `CNV-GRD-005`)**:
  - Single typed schema (`@pxlb/document/src/grid.ts`) supporting `square`, `isometric`, `hexagonal`, `diamond`, `dot`, `triangular`, and `custom` with contextual field gating via `getGridTypeCapabilities`.
  - Pure bidirectional cell/polygon geometry (`gridGeometry.ts`), viewport-culled & LOD-attenuated cached Canvas2D rendering (`gridRenderer.ts` / `render.ts`), and project persistence (`doc.grid`) isolated from pixel history and exports.
- **Non-Blocking Floating Panel UX (`FloatingToolPanel`)**:
  - `GuideLinesGridsDialog` (`CanvasToolsDialogs.tsx`) uses `FloatingToolPanel` (two focused tabs: `Grid & Guides` and `Guide Lines`, without duplicate perspective tab or blocking center modal backdrop) so users can draw, pan, zoom, undo/redo, and use keyboard shortcuts while the panel remains open on desktop and mobile sheets.
- **Perspective Guides, Sync & Interactive Edit Mode (`CNV-GRD-006`)**:
  - Preset builder (`perspectiveGuides.ts`: `1-point`, `2-point`, `3-point`, `Custom`), automatic dimension sync on document creation/open/resize (`App.tsx`), horizon line movement, vanishing-point ray construction, RAF-coalesced VP/horizon handle dragging, and canvas `Edit Guides` floating overlay (`CanvasViewportOverlays.tsx`) with `Done` button and `Escape` exit without leaking stray brush strokes onto the artwork.
- **Unified Grid & Guide Snapping Priority + Performance (`CNV-GRD-008`)**:
  - `snapPointToUnifiedGrid` (`gridSnapping.ts`, allocation-free scalar candidate evaluation) and `snapPointToActiveGuides` (`model.ts`) snap geometric tools (`line`, `polyline`, shapes, lighting beams/streaks, selection/transform/floating-paste drags) to active perspective rays, horizon line, geometric grid intersections/centers/edges/dots, or `pixelSnap`.
  - Freehand tools (`brush`, `eraser`, `light-brush`, `light-trail`, `neon-pen`) bypass geometric/perspective snapping to prevent mid-stroke jitter, alongside `StrokeCompositor` dirty-pixel diffing / immutable above-layer pre-baking, `O(1)` incremental pixel-perfect filtering, and `requestAnimationFrame`-coalesced stroke previews (`useStrokeEngine.ts`).

## C. Technical Implementation
- `packages/engine/src/working-buffer.ts`: bulk `copyBytesTo` transfer for compositor working copies.
- `packages/document/src/grid.ts`: `GridConfig`, capability metadata, normalization, and legacy grid adapters.
- `apps/studio-web/src/editor/grid/`: `gridConfig.ts`, `gridGeometry.ts`, `gridSnapping.ts`, `gridRenderer.ts`, `UnifiedGridSettings.tsx`.
- `apps/studio-web/src/editor/grid/perspectiveGuides.ts`, `render.ts`, `model.ts`, `interaction/useStrokeEngine.ts`, `interaction/usePointerAndGestureController.ts`, `state/useEditorHistory.ts`.
- `apps/studio-web/src/editor/components/CanvasToolsDialogs.tsx` & `CanvasViewportOverlays.tsx`: floating `GuideLinesGridsDialog` panel, interactive VP/horizon drag handles, and `perspective-edit-bar`.
- `apps/studio-web/src/editor/locales/gridCatalogs.ts`: 14-locale parity keys for all grid and perspective controls.

## D. Testing & Verification
- **Unit & Schema Tests**:
  - `packages/document/src/grid.test.ts` — schema normalization and legacy migration guards.
  - `apps/studio-web/src/editor/grid/gridEngine.test.ts` — pixel grid boundary alignment, 7 grid geometries, snapping priority, `StrokeCompositor` optimization parity, horizon & perspective presets, export/history non-destructiveness, 2048×2048 culling performance.
  - `apps/studio-web/src/editor/locale.test.ts` — 14-language localization completeness.
- **Playwright E2E (`apps/studio-web/e2e/unified-grid.spec.ts`)**:
  - Desktop (`1280×720`): classic 2D paint untouched, floating `FloatingToolPanel` non-blocking drawing + `Ctrl+Z` undo while panel stays open, canvas resize `256×256` perspective sync, contextual grid type switching & collapsed More Options accordions, reset behavior, `2-Point`/`1-Point` perspective handle dragging without stray paint, and `Done`/`Escape` exit.
  - Mobile (`390×844`): responsive `Grid & Guides` bottom sheet and `perspective-edit-bar` with zero horizontal overflow.

## E. Completion
- **Status**: `VERIFIED`
