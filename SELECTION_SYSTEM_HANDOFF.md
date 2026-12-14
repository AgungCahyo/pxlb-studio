# PXLB Studio — Selection System & Architecture Handoff

## 1. Executive Summary & Status
- **Status**: Production Ready & Fully Stabilized.
- **Unit & Regression Tests**: 73 test files (464 tests) passed (100% green).
- **TypeScript & Linting**: Clean build with zero type errors (`bun run typecheck` passes).
- **Vite Production Build**: Compiles cleanly (`npm run build`).

---

## 2. Architecture & File Structure

```
apps/studio-web/src/
├── App.tsx                                 # Root orchestrator; handles drag sessions & hotkeys
└── editor/
    ├── selection/
    │   └── selectionEngine.ts              # Pure mathematical selection engine & SVG path generation
    ├── pixquareTools.ts                    # TransformPivot types, pivot world coordinate calculations, handle scaling
    ├── history.ts                          # HistoryStep with beforeSelection & afterSelection sync
    ├── model.ts                            # Re-exports selectionEngine for backwards compatibility across the workspace
    ├── state/
    │   ├── useEditorHistory.ts             # Selection restoration on undo & redo
    │   └── useToolAndWorkspaceState.ts     # Synchronized selection state (shape, mode, wand tolerance, etc.)
    ├── controllers/
    │   ├── useSelectionClipboard.ts        # Floating paste & duplicate sessions, cut/copy/paste, polygon vertex undo
    │   ├── useSelectionNudge.ts            # Arrow key nudge with history snapshotting
    │   └── useLayerController.ts           # Cel operations (crop, flip, rotate) respecting active selection mask
    ├── interaction/
    │   ├── useOverlaySessions.ts           # Free transform & floating paste session initialization
    │   └── usePointerAndGestureController.ts# Marquee drafting, wand/color-range tap, drag handles & pivot tracking
    └── components/workspace/
        ├── CanvasViewportOverlays.tsx      # SVG marching ants overlay, 3x3 pivot grid, pivot crosshairs
        ├── ContextActionRail.tsx           # Contextual selection actions (cut, copy, paste, duplicate, flip, rotate)
        └── SecondaryToolsModalStack.tsx    # Selection mask remapping on canvas resize & joystick flip
```

---

## 3. Core Capabilities & Mechanics

### 3.1 Selection Engine (`selection/selectionEngine.ts`)
- **Shapes Supported**:
  - `box`: Rectangular marquee with corner/edge drags and out-of-canvas initiation support.
  - `ellipse`: Pixel-art symmetric circle/ellipse bounding box calculations.
  - `lasso`: Freehand path rasterization with boundary clamping.
  - `polygon`: Multi-vertex click-to-draft polygon with real-time segment preview and `Backspace` vertex undo.
  - `wand`: Scanline flood fill with 4-way/8-way diagonal connectivity, color tolerance, alpha sensitivity, and tile wrap.
  - `color-range`: Global or localized color sampling based on Euclidean RGBA distance tolerance.
- **Boolean Combine Modes**:
  - `replace`: New selection replaces active selection.
  - `add`: Union of masks ($A \cup B$).
  - `subtract`: Difference ($A \setminus B$).
  - `intersect`: Intersection ($A \cap B$).
  - `xor`: Symmetric difference ($A \oplus B$).
- **Optimized SVG Marching Ants (`selectionMaskToSvgPath`)**:
  - Runs boundary edge detection on the 1-bit selection mask.
  - Collapses sequential horizontal and vertical boundary edges into merged run-length span commands (`hN`, `vN`).
  - Reduces SVG path segment counts by >80%, eliminating frame-rate drops during viewport pan/zoom on large selections.
- **Morphological Operations**:
  - `morphEditorSelection(sel, 'expand' | 'contract', radius)`: Expands or contracts the 1-bit pixel mask using Chebyshev or Manhattan metric.
  - `invertEditorSelection(sel, docWidth, docHeight)`: Inverts mask across document bounds.

### 3.2 Transform Pivot Anchoring (`pixquareTools.ts` & `CanvasViewportOverlays.tsx`)
- **Pivot Types**: `'auto' | 'nw' | 'n' | 'ne' | 'w' | 'c' | 'e' | 'sw' | 's' | 'se'`.
- **Anchor Pinning Mechanics**:
  - For free transform and floating paste sessions, rotation around an arbitrary pivot point normally introduces an unwanted translation drift in screen space.
  - `computePivotWorldPoint`: Resolves normalized coordinates `[0..1]` of the selected anchor relative to the unrotated bounding box.
  - `computePivotRotationOffset`: Calculates local-to-world compensation shifts `(shiftDocX, shiftDocY)` so the anchor point remains stationary in canvas space during rotation.
  - `scaleFromTransformHandle`: Scales bounds anchored opposite to the handle or pinned to the selected pivot.
- **UI Integration**:
  - Interactive 3x3 pivot grid widget rendered inside transform and floating paste toolbars.
  - High-visibility pivot crosshair marker rendered directly on the canvas viewport (`data-testid="transform-pivot-marker"` and `data-testid="floating-paste-pivot-marker"`).

### 3.3 Selection State Synchronization with History (`history.ts` & `useEditorHistory.ts`)
- **State Coupling**:
  - Each `HistoryStep` optionally attaches `beforeSelection?: EditorSelection | null` and `afterSelection?: EditorSelection | null`.
  - Operations that manipulate selected pixels (Nudge, Drag Move, Free Transform commit, Floating Paste commit, Cut, Clear, Canvas Resize) attach both selection snapshots to the commit options.
  - When the user presses `Ctrl+Z` (Undo) or `Ctrl+Y` / `Ctrl+Shift+Z` (Redo), `useEditorHistory` invokes `onRestoreSelectionRef.current(...)` to restore the exact marquee bounds without affecting unselected pixel strokes.
- **Document Resizing**:
  - `remapEditorSelectionOnResize`: Remaps active selection masks during document dimension changes (`offsetX`, `offsetY`, `rescale`), preserving pixel alignment across canvas expansions or crops.

---

## 4. Key Decisions & Non-Obvious Solutions
1. **Out-of-Canvas Pointer Drag**:
   - Desktop pixel art editors (Aseprite, Photoshop) allow dragging from outside the canvas into the canvas to select cleanly to the outer edge. The pointer event check was relaxed for box/ellipse/lasso selection tools while preserving canvas-bounds clamping for drawing tools.
2. **Keyboard Ergonomics**:
   - `Backspace` while drafting a polygon calls `undoPolygonVertex` to step back individual vertices instead of cancelling the entire polygon.
   - `Shift` constrains box/ellipse marquees to 1:1 aspect ratio (square / circle).
   - `Alt` switches marquee origin from top-left to center.
3. **Backwards Compatibility**:
   - `apps/studio-web/src/editor/model.ts` re-exports all math, mask, and path helpers from `./selection/selectionEngine`. Existing components across the studio import from `model.ts` without breaking changes.

---

## 5. Verification Commands
- Run selection and history unit tests:
  ```bash
  npm test -- apps/studio-web/src/editor/transformScale.test.ts apps/studio-web/src/editor/history.test.ts apps/studio-web/src/editor/toolInteractions.test.ts
  ```
- Run full test suite:
  ```bash
  npm test -- apps/studio-web/src/
  ```
- Typecheck & Lint:
  ```bash
  npm run lint
  ```
- Production build:
  ```bash
  npm run build
  ```
