# Unified Grid System — Audit & Architecture

**Status:** Architecture & Design Baseline (Deliverables 1 & 2)  
**Target Product:** PXLB Studio (`@pxlb/studio-next`)

---

## 1. Deliverable 1: Existing Grid Implementation Audit

### 1.1 Current Grid Overlays (`apps/studio-web/src/editor/render.ts`)
Prior to the unified grid engine, PXLB Studio rendered four separate, ad-hoc overlays inside `drawEditorCanvas`:
1. **Pixel Grid (`showPixelGrid`, `gridThreshold`)**  
   - Activated when `!tiledMode && zoom >= (gridThreshold ?? 6)`.  
   - Hardcoded `rgba(130, 145, 165, 0.28)` stroke, `1px` width, iterating `1..width-1` and `1..height-1` without viewport culling.
2. **Custom Rectangular Grid (`customGrid`)**  
   - Volatile React state `{ enabled, width, height, offsetX, offsetY, color }` in `useToolAndWorkspaceState.ts`.  
   - No horizontal/vertical gutter spacing, no origin, no rotation, no opacity/thickness control, not persisted to project documents.
3. **Isometric Grid (`isometricGrid`)**  
   - Volatile React state `{ enabled, size, color }`.  
   - Fixed 2:1 diamond sweep across `displayWidth`/`displayHeight`; no customizable ratio, origin, offset, alignment guides, or culling.
4. **Active Tilemap Layer Grid (`tileGrid`)**  
   - Dashed cyan overlay (`rgba(72, 187, 255, 0.65)`) shown when the active layer in Classic 2D has `kind === 'tilemap'`.

### 1.2 Coordinate Systems & Pointer Mapping
- **Classic 2D & Volumetric Face Canvas (`useOverlaySessions.ts`)**  
  - `localPoint`: CSS pixels relative to viewport top-left.  
  - `canvasPoint`: CSS pixels relative to the scaled surface `[0, width * zoom] × [0, height * zoom]`, inverting `canvasRotation`.  
  - `documentPoint` / `documentPosition`: Integer / sub-pixel document coordinates `[0..width, 0..height]`.
- **Tilemap Workspace (`TilemapWorkspace.tsx`, `tilemapRenderer.ts`)**  
  - Viewport-culled 2D canvas using `pan` + `zoom` + `(columns, rows, tileWidth, tileHeight)`.  
  - Pointer conversion (`clientPointToCell` / `clientPointToClampedCell`) maps CSS viewport offset cleanly to `(col, row)`.
- **Tileset Workspace (`TilesetWorkspace.tsx`)**  
  - Spritesheet viewer + slicer drawing `(offsetX, offsetY, sliceW, sliceH, spacingX, spacingY)` cell rectangles directly on canvas.
- **3D Workspace (`ThreeCanvasViewport.tsx`)**  
  - Three.js floor `THREE.GridHelper(8, 16, ...)` with local `showGrid` toggle, independent from 2D artwork coordinates.

### 1.3 Existing Snapping Pipeline (`model.ts`, `useStrokeEngine.ts`, `usePointerAndGestureController.ts`)
- `snapPointToActiveGuides(pt, ctx)` in `apps/studio-web/src/editor/model.ts` handles horizontal/vertical document guides, rectangular `customGrid` intersections, 2:1 `isometricGrid` vertices and diagonal projections, and perspective rays.
- Consumed via `snapPointWithGuides(pt, doc)` (`threshold = 2`) in `line`, `rect` shapes, `light-beam`/`light-streak`, `polyline`, and `move` tool.
- Freehand `brush`, `eraser`, `liquify`, and `contour` strokes do **not** snap, keeping classic pixel drawing responsive.
- Box/ellipse/polygon `selection` and `transformSession` move/handle drags previously bypassed grid snapping.

### 1.4 Export Isolation (`apps/studio-web/src/editor/export.ts`)
- All exports (PNG, JPEG, BMP, GIF, Sprite Sheet, PSD, Aseprite, `.px`, `.pxlb`) read exclusively from composited pixel buffers (`buildExportComposite` / `compositeDocument`). Display canvas overlays are strictly non-destructive and never written to pixel buffers or exported artwork.

### 1.5 Identified Risks & Constraints
1. **Package Boundary Constraint (`scripts/check-boundaries.mjs`)**: `@pxlb/document` must stay free of React/DOM/`@pxlb/engine` imports. Therefore pure `GridConfig` types and normalization belong in `@pxlb/document`, while Canvas2D rendering stays in `apps/studio-web`.
2. **Backward Compatibility**: Existing `.pxlb.json` documents and Gallery entries do not include a `grid` field. Validation must treat `doc.grid` as optional, and Classic 2D defaults must preserve the exact square pixel-art workflow unless the user changes grid settings.
3. **14-Locale Parity (`locale.test.ts`)**: All new UI labels must exist with identical keys and placeholders across all 14 supported studio locales.
4. **Large Canvas & High Zoom Performance**: Unculled grid loops freeze or turn solid opaque at `1024×1024+` or zoomed out. The renderer must compute visible bounds/stride and cap draw density.

---

## 2. Deliverable 2: Unified Grid System Architecture

### 2.1 Layered Responsibility Split

1. **Configuration & Normalization (`packages/document/src/grid.ts` + `apps/studio-web/src/editor/grid/gridConfig.ts`)**  
   - Defines `GridConfig`, `GridType` (`'square' | 'isometric' | 'hexagonal' | 'diamond' | 'dot' | 'triangular' | 'custom'`), `HexOrientation`, `TriangleOrientation`, and `GridSnapTarget`.  
   - Declares `getGridTypeCapabilities(type)` metadata so the UI hides irrelevant fields per grid type.  
   - Provides bidirectional legacy adapters (`gridConfigFromLegacy`, `toLegacyGridOptions`) for compatibility with `CustomGridOptions` and `IsometricGridOptions`.

2. **Pure Grid Geometry & Coordinate Conversion (`apps/studio-web/src/editor/grid/gridGeometry.ts`)**  
   - **Frame transforms**: `canvasToGridLocal` / `gridLocalToCanvas` handling `(originX, originY)`, `(offsetX, offsetY)`, and `rotationDeg` accurately across all types.  
   - **Bi-directional mapping**: `canvasToGridCell(point, config)` and `gridCellToCanvasCenter(cell, config)` + `getGridCellPolygon(cell, config)` for all 7 types:
     - `square` / `custom`: independent `cellWidth`, `cellHeight`, `spacingX`, `spacingY` (`stride = cell + spacing`).
     - `isometric`: configurable `cellWidth` + `isoRatio` (default `2:1`), staggered diamond basis `u = (W/2, H/2)`, `v = (-W/2, H/2)`.
     - `hexagonal`: axial `(q, r)` with pointy-top / flat-top orientation and exact fractional cube rounding (`cubeRound`).
     - `diamond`: staggered rhombus lattice with independent `cellWidth` × `cellHeight` and rotation.
     - `dot`: configurable spacing lattice with Voronoi point cell assignment.
     - `triangular`: upward / downward base-`W` × height-`H` triangle parity picking and exact 3-vertex polygon construction.

3. **Snapping Engine (`apps/studio-web/src/editor/grid/gridSnapping.ts`)**  
   - `snapPointToUnifiedGrid(pt, config, options)` evaluates candidate snap points according to `config.snapTarget` (`auto`, `intersections`, `centers`, `edges`, `dots`) and `snapStrength` (`0..100%`).  
   - Integrated into `snapPointToActiveGuides(pt, ctx)` alongside document guides and perspective rays without interfering with classic unscoped freehand strokes.

4. **Viewport-Culled Renderer (`apps/studio-web/src/editor/grid/gridRenderer.ts`)**  
   - `drawUnifiedGridOverlay(ctx, config, viewport)` computes visible bounds inside rotated/panned/zoomed viewports, applies automatic LOD stride/opacity attenuation when screen spacing `< 4px`, draws origin crosshairs and isometric alignment guides when active, and renders crisp pixel-aligned geometry.

5. **Persistence & Non-Destructiveness (`packages/document`, `persistence.ts`, `useToolAndWorkspaceState.ts`)**  
   - `ProjectDocument.grid` optionally stores the project's `GridConfig` (normalized on load/validate).  
   - Live grid adjustments update React state and autosave cleanly without mutating pixel buffers, creating extra layers, altering exports, or polluting the pixel undo/redo stack.

6. **Workspace Integration**  
   - **Classic 2D**: `drawEditorCanvas`, `line`, `polyline`, `rect`/shapes, `light-beam`/`light-streak`, `move`, `selection` (`box`/`ellipse`/`polygon`), and `transformSession` respect active grid config & snapping.  
   - **Tilemap Editor**: Respects configurable grid type/appearance (`square`, `isometric`, `hexagonal`, `diamond` overlay & cell coordinate picking when explicitly selected) while defaulting cleanly to standard square tiles.  
   - **Tileset Editor**: Applies shared grid appearance to spritesheet slicing boundaries without altering slice extraction bounds.  
   - **3D Workspace**: Shares non-destructive floor grid visibility/appearance options cleanly without injecting 3D controls into 2D grid dialogs.

7. **Compact "Grid & Guides" UI (`apps/studio-web/src/editor/grid/UnifiedGridSettings.tsx` & `CanvasToolsDialogs.tsx`)**  
   - `GuideLinesGridsDialog` opens directly to the `Grid & Guides` (`grids`) tab by default.  
   - Organized into three cards with collapsed `"More Options"` accordions:  
     - **Pixel Grid**: `1×1 Pixel Grid` visibility toggle + optional `Snap to Pixels` (`pixelSnap: false` by default, non-destructive).  
     - **Geometric Grid**: Visibility, Snap to Grid, 7-type selector, contextual Size/Spacing inputs, and `"More Options"` `<details>` for advanced spacing, origin/offset, appearance, orientation/iso ratio, rotation, snap target/strength, pixel threshold, and reset.  
     - **Perspective Guides**: Enable toggle, preset selector (`1-Point`, `2-Point`, `3-Point`, `Custom`), `Edit Guides` button (closes dialog and mounts interactive canvas vanishing-point/horizon handles + floating preset/Done bar with `Escape` exit), and `"More Options"` `<details>` for `Snap to Perspective`, `Show Horizon Line`, `Horizon Y`, ray count, color, and VP coordinates.

8. **Pixel Grid Alignment & Perspective Engine (`render.ts`, `perspectiveGuides.ts`, `model.ts`)**  
   - `computePixelGridLinePositions` aligns `1×1` pixel grid strokes to exact `Math.round(i * pxScale) + 0.5` positions so lines do not drift under fractional zoom.  
   - `perspectiveGuides.ts` provides pure helpers (`createPerspectivePreset`, `normalizePerspectiveGuides`, `movePerspectiveHorizon`, `movePerspectiveVanishingPoint`, `snapPointToPixelGrid`).  
   - `snapPointToActiveGuides` integrates horizon line snapping and optional `pixelSnap` coordinate rounding when unified geometric grid snap is inactive.

---

## 3. Deliverable 6: Regression Verification Report

All checks below were executed directly against the workspace codebase after completing the final UI wiring and tests:

| Check | Command | Observed Outcome | Scope Verified |
|---|---|---|---|
| Monorepo boundary guard | `npm run guard:boundaries` | Exited `0` (`Boundary check passed.`) | `@pxlb/document` free of React/DOM/`@pxlb/engine` imports |
| Unit & integration suite | `npm test` | Exited `0` (**89 test files, 570 tests passed**) | `packages/document/src/grid.test.ts` (5 tests), `apps/studio-web/src/editor/grid/gridEngine.test.ts` (20 tests incl. perspective presets, pixelSnap, horizon snap & pixel grid alignment), `locale.test.ts` (7 tests across 14 locales), plus full existing studio regression suite |
| Production build | `npm run build` | Exited `0` (`vite v8.4.1`, 303 modules, PWA SW 46 precache entries) | Production bundle + CSS + worker/tree-shaking build |
| Grid & Guides E2E | `npx playwright test --config apps/studio-web/playwright.config.ts apps/studio-web/e2e/unified-grid.spec.ts` | Exited `0` (**2/2 passed**) | Desktop `1280×720` classic pixel paint untouched, `Grid & Guides` default tab, Pixel Grid/Snap toggles, Geometric Grid switching & More Options, `Edit Guides` VP/horizon handle drag without stray canvas paint, preset bar & `Done`/`Escape`; Mobile `390×844` zero horizontal overflow |

---

## 4. Deliverable 8: Implementation Status Matrix

Status labels follow strict verification evidence criteria (`IMPLEMENTED`, `TESTED`, `VERIFIED`, `PARTIALLY VERIFIED`, `BLOCKED`):

| Capability | Status | Evidence Basis |
|---|---|---|
| Centralized `GridConfig` schema, defaults & capabilities | **VERIFIED** | `packages/document/src/grid.ts`, validated by `grid.test.ts` (5/5) + `guard:boundaries` |
| Fractional-zoom 1×1 Pixel Grid alignment & `pixelSnap` | **VERIFIED** | `computePixelGridLinePositions` (`render.ts`), `snapPointToPixelGrid` (`perspectiveGuides.ts`), `model.ts` / `useStrokeEngine.ts` / `usePointerAndGestureController.ts`, verified in `gridEngine.test.ts` & `unified-grid.spec.ts` |
| Square Grid (cell W×H, spacing, origin/offset, snap) | **VERIFIED** | `gridGeometry.ts`, `gridSnapping.ts`, `gridRenderer.ts`, `gridEngine.test.ts`, default classic workflow in `unified-grid.spec.ts` |
| Isometric Grid (2:1 & custom ratio, guides, coord & snap) | **VERIFIED** | Bidirectional cell math, 2:1 & custom ratio snap tests (`gridEngine.test.ts`), desktop UI capability gating (`unified-grid.spec.ts`) |
| Hexagonal Grid (pointy-top & flat-top, axial rounding, snap) | **VERIFIED** | Symmetric pointy/flat cell round-trip, rotation & snapping tests (`gridEngine.test.ts`), UI orientation toggle (`unified-grid.spec.ts`) |
| Diamond Grid (custom W×H rhombus, coord & snap) | **VERIFIED** | Cell/polygon/snap tests in `gridEngine.test.ts` + renderer pass + UI selector |
| Dot Grid (spacing, dot size, opacity, point snap) | **VERIFIED** | `gridEngine.test.ts` cell & dot snap accuracy + `fillRect` render test + UI hiding of irrelevant thickness/size (`unified-grid.spec.ts`) |
| Triangular Grid (up/down orientation, dimensions, snap) | **VERIFIED** | Parity cell/center/polygon tests (`gridEngine.test.ts`) + UI orientation switching (`unified-grid.spec.ts`) |
| Custom Grid (spacing, origin, offset, rotation, snap) | **VERIFIED** | Rotation/origin/offset/gutter tests (`gridEngine.test.ts`) + UI capability controls |
| Perspective Guides (`1-Point`, `2-Point`, `3-Point`, `Custom`, horizon snap & canvas `Edit Guides` handles) | **VERIFIED** | `perspectiveGuides.ts`, `render.ts`, `CanvasViewportOverlays.tsx`, `usePointerAndGestureController.ts`, verified via `gridEngine.test.ts` & Playwright E2E handle drag + `Done`/`Escape` (`unified-grid.spec.ts`) |
| Viewport-culled & LOD-capped renderer (zoom/pan aware) | **VERIFIED** | `computeVisibleDocumentBounds` + `drawUnifiedGridOverlay` primitive/perf checks at 2048×2048 in `gridEngine.test.ts` |
| Non-destructive overlay (export & history isolation) | **VERIFIED** | `compositeDocument` / `encodeIndexedPngBytes` byte-for-byte parity & `updateHistoryDocumentSilently` tests in `gridEngine.test.ts` |
| Project persistence & legacy backward compatibility | **VERIFIED** | `serializeDocument` / `deserializeDocument` with and without `doc.grid`, `gridConfigFromLegacy` adapters, legacy doc validation (`grid.test.ts`, `gridEngine.test.ts`) |
| Compact Grid & Guides UI (Desktop & Mobile, 14 locales) | **VERIFIED** | `UnifiedGridSettings.tsx`, `CanvasToolsDialogs.tsx`, `locale.test.ts` (14 locales), Playwright desktop `1280×720` & mobile `390×844` specs (`unified-grid.spec.ts`) |
| Classic 2D pointer tool integration (`useStrokeEngine`, selection, transform) | **TESTED** | `pixelSnap` & guide snapping wired across `beginStroke`, `continueStroke`, `snapSelectionPointIfGridEnabled`, `transformDragRef`, and `moveSessionRef`; unit-tested via `snapPointToActiveGuides` (`gridEngine.test.ts`) and classic paint verified via Playwright (`unified-grid.spec.ts`) |
| Tilemap & Tileset workspace grid integration | **PARTIALLY VERIFIED** | Integrated in `TilemapWorkspace.tsx` and `TilesetWorkspace.tsx`, verified by production `vite build`; dedicated Playwright visual assertion for non-square Tilemap overlay not yet re-run in this session |
| 3D Workspace floor grid tint/opacity sync | **PARTIALLY VERIFIED** | Integrated in `ThreeCanvasViewport.tsx`, verified cleanly by `vite build`; WebGL pixel inspection not yet scripted |

