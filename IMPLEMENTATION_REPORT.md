# IMPLEMENTATION_REPORT.md

Final implementation and verification report for the **PXLB Studio Tileset & Tilemap Architecture Reassessment and Redesign**, guided by **Godot Engine 4.x** architecture (`TileSet`, `TileSetAtlasSource`, `TileData`, `TileMapLayer`, Terrain Sets, and Peering Bits) and verified across unit, integration, boundary, production build, and Playwright end-to-end suites.

---

## 1. Previous Architecture & Audit Findings

The pre-redesign implementation (`CURRENT_ARCHITECTURE_AUDIT.md`) suffered from five structural flaws:

1. **Inverted Engine Boundaries**: Pure grid slicing, irregular atlas BFS segmentation, binary pixel masks, terrain constraint solving, and headless RGBA compositing lived inside `apps/studio-web/src/editor/tilemap/` rather than `@pxlb/engine`.
2. **Dead & Monolithic UI Modules**:
   - `TilesetWorkspace.tsx` (1,481 lines) was 100% dead code duplicating `TilemapWorkspace.tsx` + `TilesetSlicerDrawer.tsx`.
   - `TilemapWorkspace.tsx` (3,396 lines) combined palette/source preview, transform controls, layer management, canvas tool dispatch, undo/redo, keyboard shortcuts, and drawers into a single component.
   - `AutotileDrawer.tsx` and `TilePropertiesPopover.tsx` maintained duplicate 3×3 peering matrix editors with slightly divergent interaction logic.
3. **Conflated Spatial & Source Ownership**:
   - `TilesetAsset` bound a single `sourceAssetId` rather than supporting multi-source atlases (`sources[]` + `def.sourceId`).
   - `TilesetTileDefinition` mixed source pixel coordinates `(x, y, width, height)` with logical grid coordinates (`atlasCoords`), cell occupancy (`cellSpan`), visual placement offset (`renderingOrigin`), and depth sort key (`ySortOrigin`).
   - There was no lightweight `TileAlternativeDefinition` mechanism — flipped, transposed, tinted, or probability-weighted variants forced full tile duplication.
4. **Inconsistent D4 Transforms & Single-Entry Cells**:
   - Cells lacked `transpose` and exact D4 matrix composition (`H`, `V`, `R90`, `R180`, `R270`, `T`, plus `0x80000000` / `0x40000000` / `0x20000000` Tiled GID export parity).
   - Cells held only a single entry per `(col, row)`, blocking non-destructive decal/prop stacking on the same cell, and `TilemapLayer` lacked `zIndex` and `ySortEnabled` ordering.
5. **Dual Terrain Representation & Full-Grid Composite Scans**:
   - Flat `terrains[]` coexisted with legacy `terrainMask` (`"Name:NESW"` / `legacy:` virtual IDs) without hierarchical `TerrainSetGroup` ownership (`corners-and-sides` | `corners` | `sides`).
   - `renderTilemapCompositeRgba` scanned `rows × cols` densely even on sparse chunked maps.

---

## 2. Removed, Replaced & Consolidated Systems

| Subsystem | Action | Result |
| --- | --- | --- |
| `TilesetWorkspace.tsx` | **Removed** | Deleted obsolete dead workspace (~1,481 lines); unified editing lives cleanly in `TilemapWorkspace.tsx` + `TilesetSlicerDrawer.tsx`. |
| Pure Tile Engine Algorithms (`apps/studio-web/src/editor/tilemap/`) | **Moved & Refactored → `@pxlb/engine`** | Extracted into modular engine modules: `masks.ts`, `gridSlicer.ts`, `atlasDetector.ts`, `terrainSolver.ts`, `tilemapOps.ts`, `compositor.ts` (`@pxlb/engine/src/tilemap/`), with thin Canvas2D/PNG wrappers in `apps/studio-web`. |
| `detectObjectSelectionAtPoint(..., 'island')` | **Replaced (Algorithm)** | Local bounded BFS from click seed when `mergeGapPx === 0` avoids whole-sheet rescans. |
| Flat `terrains[]` & `"Name:NESW"` Runtime Branching | **Merged & Replaced** | Canonical `TilesetTerrainSetGroup[]` (`terrainSets`) + `TileTerrainRule` evaluated across base tiles and alternatives (`probability`-weighted selection). |
| D4 Cell Transform & Tiled GID Encoder | **Replaced** | Exact 2×2 D4 dihedral matrix algebra (`composeTileTransformState` & `tiledGid`) supporting all 8 dihedral states including transpose (`TILED_FLIP_D = 0x20000000`). |
| `renderTilemapCompositeRgba` & `drawTilemapViewport` | **Replaced** | Chunk-sparse collector, layer `zIndex` sorting, per-cell `ySortEnabled` + `ySortOrigin` draw sorting, stacked `overlays[]` compositing, alternative `modulate`/D4 resolution, and integer pixel snapping (`imageSmoothingEnabled = false`). |
| Duplicate Peering Matrix Pads | **Consolidated** | Extracted shared `<PeeringMatrixEditor />` reused in both `AutotileDrawer.tsx` and `TilePropertiesPopover.tsx`. |
| Monolithic `TilemapWorkspace.tsx` | **Decomposed** | Extracted `<TilePalettePanel />`, `<TilemapLayersPanel />`, and `<PeeringMatrixEditor />`; centralized brush transform, alternative selection, and Replace/Stack placement mode. |

---

## 3. New Tileset & TileMap Architecture

### Tileset Resource (`@pxlb/document` & `@pxlb/engine`)
- **Multi-Source Atlas Bindings**: `TilesetAsset.sources[]` (`TilesetSourceBinding[]`) with primary `sourceAssetId` mirror and per-definition optional `sourceId` (resolved via `resolveTileDefinitionSourceAssetId`).
- **Decoupled `TilesetTileDefinition`**:
  - Logical coordinates: `atlasCoords?: { col, row }`
  - Source pixel region: `x, y, width, height`
  - Logical cell footprint: `cellSpan?: { cols, rows }`
  - Visual render offsets & depth: `renderingOrigin?: { x, y }`, `anchor`, `ySortOrigin?: number`
  - Optional bit-packed pixel mask: `maskBase64` (`encodeTilePixelMask` / `decodeTilePixelMask`)
  - Alternatives: `alternatives?: TileAlternativeDefinition[]` supporting `flipX`, `flipY`, `transpose`, `rotation`, `modulate`, `probability`, `renderingOrigin`, `ySortOrigin`, `zIndex`, `terrainRule`, `collision`, and `customData` (resolved cleanly via `resolveTileEffectiveData`).
- **Terrain Sets**: `terrainSets?: TilesetTerrainSetGroup[]` with mode `'corners-and-sides' | 'corners' | 'sides'` matching Godot `TerrainSet`, owning `terrains: TilesetTerrainEntry[]`, plus weighted variant + alternative constraint matching (`selectTileForTerrainNeighborhood`).

### TileMap System & Unified Import Pipelines
- **Per-Cell Stacking (`overlays[]`)**: `TilemapCell` extends `TilemapCellOverlay` (`tilesetId`, `tileId`, `flipX`, `flipY`, `transpose`, `rotation`, `alternativeId`, `zIndex`, `terrainId`, `manualOverride`) with optional `overlays?: TilemapCellOverlay[]`, editable via Replace vs Stack brush modes (`pushOverlayToTilemapCell`).
- **Layer Ordering**: `TilemapLayer` supports `zIndex` and `ySortEnabled` (alongside `visible`, `locked`, `opacity`, `blend`, and 16×16 palette+index sparse chunks).
- **Dual Slicing / Atlas Import**: `GRID` (tile dimensions, asymmetric 4-side margins, spacing, offsets, empty skipping, live preview) and `OBJECTS / ATLAS` (border-BG detection, color tolerance, gap merge, magic wand local/global pick, freehand lasso, `+ Add` / `- Sub` pixel masks, split/subgrid/merge/trim) emit identical canonical `TilesetTileDefinition` records.
- **Interoperability (`projectExport.ts`)**: `buildTiledTilesetTsx` and `buildTiledMapJson` export `wangsets`, `probability`, `cellSpan`/`renderingOrigin`/`ySortOrigin`, exact D4 Tiled GID flags across all 8 states, layer `zIndex`/`ySortEnabled` properties, and `(Overlay N)` sub-layers for cells with stacked decals.

---

## 4. Data Migrations (`MIGRATION_PLAN.md`)

- **Pure Idempotent Migration (`migrateTileSystemDocument`)**:
  - Synthesizes `sources[]` from legacy `sourceAssetId` when absent.
  - Migrates legacy flat `terrains[]` and string `terrainMask` (`"Grass:N,E"`, `"N,E"`, `"0101"`, numeric `0..15`, etc.) into explicit `terrainSets[]` + structured `TileTerrainRule` (`terrainSetId`, `terrainId`, 8-slot `peering`).
  - Integrated at load boundaries (`deserializeDocument` in `persistence.ts`, `decodePxBinary` in `pxFormat.ts`) and Tilemap workspace initialization.
- **Classic 2D Tilemap Bridge (`migrateClassicTilemapLayers`)**: Preserves legacy Classic 2D `.px` / `.pxts` documents by packing layer tile imagery into `TilesetSourceAsset` + chunked `TilemapLayer` state upon entering the modern Tilemap workspace.
- **V1 Chunk & `.px` (`PXTM`) Compatibility**: Missing V2 fields default cleanly without data loss; both V1 and V2 `.px` binary archives round-trip pixel masks, multi-source bindings, terrain sets, alternatives, overlays, and layer depth settings losslessly.

---

## 5. Verification Results

Executed cleanly after final edits:

| Check | Command / Scope | Outcome |
| --- | --- | --- |
| Package Boundary Guard | `npm run guard:boundaries` | **Passed** (0 boundary violations) |
| Workspace Typecheck & Lint | `npm run typecheck` / `npm run lint` (`tsc -p tsconfig.json && tsc -p apps/studio-web/tsconfig.json`) | **Passed** (0 TypeScript errors) |
| Full Unit & Integration Suite | `npm test` (`vitest run`) | **Passed** — **93 / 93** test files, **601 / 601** tests passed (including `locale.test.ts` parity across all 14 locales, migration idempotency, D4 Tiled GID export, multi-source/alternatives/Y-sort/zIndex/overlay compositor pixel assertions) |
| Engine Perf Benchmarks | `npm run bench` | **Passed** — **2 / 2** files, **2 / 2** suites passed |
| Production Build + PWA Bundle | `npm run build` | **Passed** (`vite build` + `vercel-output.mjs` + precache SW) |
| Playwright Chromium E2E | `npm run test:e2e -- tileset-tilemap.spec.ts` | **Passed** — **9 / 9** real browser E2E scenarios passed (grid slicing, asymmetric 4-side margins, semi-transparent PNG pixel export, 3×3 autotile & 9-slice, source preview zoom/pan, contextual undo/redo isolation, multi-tileset import, irregular/opaque atlas auto-detect/lasso/masks/add/subtract, overlay stacking, transpose & tile alternatives, `cellSpan`/`renderingOrigin`, layer `zIndex`/`ySortEnabled`, Terrain Set creation, save/reload persistence, and 390×844 mobile layout with `scrollWidth - clientWidth <= 1`) |

---

## 6. Remaining Limitations & Scope Boundaries

- **External Format Import Limits**: PXLB exports Tiled `.tmj`/`.tsx` (including `<wangsets>`, D4 GID flags, and overlay sub-layers), PXLB JSON, and game-ready ZIP packs; importing arbitrary external `.tmj`/`.tsx` files directly into `TilemapWorkspace` remains out of scope for this release.
- **Per-Alternative Palette Lookup**: `alternatives[]` supports D4 flags, `transpose`, `modulate` color tint, `probability`, offsets, collision, terrain rules, and custom properties referencing the parent tile's source region; sub-region texture overrides per alternative still use the parent tile's `(x, y, width, height)` region (split definitions can cover distinct atlas regions).
- **Autotile Brush Cross-Cell `cellSpan`**: Terrain constraint solving operates on 1×1 terrain cells with alternative probability weighting; multi-cell (`cellSpan > 1`) oversized props are placed via standard Stamp/Stack tools and rendered cleanly with unclipped bounds, `renderingOrigin`, and `ySortOrigin`.
