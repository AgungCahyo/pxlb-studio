# CURRENT_ARCHITECTURE_AUDIT.md

Complete codebase audit of PXLB Studio's Tileset & Tilemap subsystems conducted before Phase 4/5 refactoring.

---

## 1. Inventory of Current Files & Line Counts

| Layer | File | Lines | Responsibility |
| --- | --- | --- | --- |
| Schema | `packages/document/src/types.ts` | 413 | `TilesetAsset`, `TilesetTile`, `LayerKind='tilemap'`, `Cel.tilemapContent`, `ProjectDocument` |
| Schema | `packages/document/src/tilemap.ts` | 1,343 | `TilesetSourceAsset`, `TilesetTileDefinition`, `TilesetTerrainSet`, `TilemapChunk/Layer/ProjectData`, masks, D4 math, validation |
| App Legacy | `apps/studio-web/src/editor/tileset.ts` | 2,881 | Classic 2D tilemap layer operations, `TilesetTile[]` base64 pixel deduplication, `.pxts` encode/decode |
| App Legacy UI | `apps/studio-web/src/editor/components/TilesetPanel.tsx` | 2,370 | Classic 2D mode floating tileset palette modal |
| App Dead Code | `apps/studio-web/src/editor/components/workspace/TilesetWorkspace.tsx` | 1,481 | **Completely unreferenced/orphaned** older standalone Tileset workspace |
| App Engine (Misplaced) | `apps/studio-web/src/editor/tilemap/tilemapEngine.ts` | 2,083 | Slicing, CRUD, Bresenham/rect/fill/selection/clipboard, compositor, JSON/PNG export, `migrateClassicTilemapLayers` |
| App Engine (Misplaced) | `apps/studio-web/src/editor/tilemap/terrainRules.ts` | 1,368 | Legacy `terrainMask` parser, Blob47/Edge4/Corner autotiler, weighted random, 9-slice stamps |
| App Engine (Misplaced) | `apps/studio-web/src/editor/tilemap/atlasSlicer.ts` | 1,240 | Component detection, border-flood bg removal, magic pick, lasso mask, union/subtract/split/subgrid |
| App Render | `apps/studio-web/src/editor/tilemap/tileBitmapCache.ts` | 464 | PNG base64 decode cache, color-key extraction, D4 transform, canvas cache |
| App Render | `apps/studio-web/src/editor/tilemap/tilemapRenderer.ts` | 486 | Canvas2D viewport rendering with culling, previews, grid, selection |
| App UI (Monolith) | `apps/studio-web/src/editor/components/workspace/TilemapWorkspace.tsx` | 3,396 | Entire Tilemap UI, state, pointer gestures, clipboard, layers, palette, sheet preview, drawers |
| App UI | `apps/studio-web/src/editor/components/workspace/TilesetSlicerDrawer.tsx` | 1,484 | Grid slicing + Atlas detection/lasso/magic-pick drawer |
| App UI | `apps/studio-web/src/editor/components/workspace/AutotileDrawer.tsx` | 932 | Terrain rules studio + 9-slice editor |
| App UI | `apps/studio-web/src/editor/components/workspace/TilePropertiesPopover.tsx` | 819 | Tile inspector + duplicate 3×3 terrain peering pad |
| App UI | `apps/studio-web/src/editor/components/workspace/TilesetSourcePreviewCanvas.tsx` | 1,387 | Interactive sheet canvas (marquee/resize/lasso/pick) |
| Format / Export | `apps/studio-web/src/editor/pxFormat.ts`, `projectExport.ts`, `persistence.ts` | ~4,060 | `.px` binary (`PXTM` + legacy sections), Tiled `.tmj`/`.tsx`, JSON serialization |

**Total Tileset/Tilemap-specific footprint**: ~20,400+ lines, with significant duplication and boundary violations.

---

## 2. Structural & Architectural Defects Discovered

### Defect 1 — Package Boundary Inversion (`@pxlb/engine` has 0 Tilemap Code)
- `packages/engine/src/` contains **zero** tileset or tilemap modules.
- All pure algorithms — PNG region slicing, connected-component BFS, lasso rasterization, pixel mask algebra, autotile terrain solving, flood fill, and full-RGBA map compositing (`renderTilemapCompositeRgba`) — live inside `apps/studio-web/src/editor/tilemap/`, tightly coupled to app-level helpers (`hexToRgb`, `encodeRgbaPngBytes`).
- Pure engines cannot be cleanly benchmarked, reused, or isolated from React/DOM concerns.

### Defect 2 — Orphaned & Duplicate Systems
1. **`TilesetWorkspace.tsx` (1,481 lines)** is completely dead code: it has zero imports across `App.tsx`, components, or tests, yet duplicates slicing, inspector, canvas zoom, and terrain logic.
2. **Duplicate 3×3 Terrain Peering UI**: `AutotileDrawer.tsx` and `TilePropertiesPopover.tsx` independently implement separate 3×3 peering pads (`PEERING_GRID_SLOTS` vs `POPOVER_PEERING_SLOTS`), separate terrain color resolution, and separate terrain creation flows with subtly diverging behavior.
3. **Dual Terrain Rule Models (`terrainMask` vs `terrainRule`)**:
   - Old string format `def.terrainMask = "Grass:NESW"` coexists with `def.terrainRule = { terrainId, peering, weight }`.
   - `terrainRules.ts` maintains `resolveTilesetTerrains()` synthesizing `legacy:Name` virtual IDs and `parseTerrainMask()` / `collectTilesetTerrainEntries()` alongside `setTileTerrainRuleInTileset()`, which writes *both* fields on every edit.
   - `projectExport.ts` checks `terrainMask` properties while also building `<wangsets>`.
4. **Conflated `TilesetTerrainSet` Model**:
   - `TilesetTerrainSet` in `packages/document/src/tilemap.ts` is misnamed: it stores a **single terrain** (`id, name, color, mode`) directly inside `tileset.terrains[]` rather than a Godot-style **Terrain Set** (`mode` + `terrains[]`).
   - Because `mode` sits on each terrain instead of the parent set, two terrains in the same tileset can accidentally declare contradictory peering modes (`blob47` vs `edge4`) while peering with each other.
   - `TileTerrainRule` lacks explicit `terrainSetId` and forces top-level `terrainId` as the center bit without grouping rules cleanly under a Terrain Set.

### Defect 3 — Tileset Resource & Tile Definition Model Flaws
1. **1-to-1 Source Texture Lock-In**: `TilesetAsset` supports only a single `sourceAssetId?: Id`, preventing one logical Tileset from combining multiple spritesheets/atlases (whereas Godot's `TileSet` owns indexed `sources`).
2. **Missing Core Spatial Distinctions on `TilesetTileDefinition`**:
   - No `sourceId` reference (tiles cannot specify which source atlas they come from).
   - No `atlasCoords?: { col, row }` (logical sheet coordinate is lost after slicing; tiles are flat lists without sheet grid topology).
   - No `cellSpan?: { cols, rows }` (`size_in_atlas`): a 32×32 house or 16×32 tree placed on a 16×16 grid has no way to declare multi-cell logical footprint occupancy vs raw pixel bounds.
   - No continuous pixel `renderingOrigin?: { x, y }` (`texture_origin`) or `ySortOrigin?: number`: artists are constrained to 4 coarse `TileAnchor` presets (`top-left`, `bottom-left`, `bottom-center`, `center`) with no fine pixel adjustment or Y-sort anchor.
3. **No Tile Alternatives**:
   - Flip/rotate/tint/weight/rule variations require duplicating entire `TilesetTileDefinition` entries or flipping manually after placement on the map.
4. **Overlapping `offset` vs `margin` Slicing Parameters**:
   - `TilesetSlicingRule` mixes `offsetX/Y` and `marginLeft/Top/Right/Bottom` where `startX = marginLeft + offsetX`, creating ambiguity in both UX and serialized exports.

### Defect 4 — TileMap Cell, Stacking & Render Ordering Limitations
1. **Single-Entry-Per-Cell Limitation**:
   - Each `(col, row)` in `TilemapChunk` resolves to a single `TilemapCell`. Artists cannot stack decals, flowers, shadows, or overlapping props onto an occupied cell within the same layer without spawning extra layers.
2. **No Y-Sort or Z-Index Ordering**:
   - `tilemapRenderer.ts` and `renderTilemapCompositeRgba` draw strictly in array layer order and `(row, col)` order. Tall overlapping objects placed on lower rows cannot properly depth-sort by visual foot/sort line (`ySortOrigin`), and individual tiles/layers lack `zIndex` ordering.
3. **Compositor & Viewport Loop Inefficiency**:
   - `renderTilemapCompositeRgba` loops every `(row, col)` across `rows × cols` (e.g., 1024×1024 = 1M lookups) even when layers have only 1–2 sparse chunks!
   - `drawTilemapViewport` similarly probes every `(col, row)` in the visible box instead of iterating populated chunks, and computes unrounded float `dx / dy` when zoomed at non-integer values unless snapped cleanly.

### Defect 5 — Atlas Point-Pick Performance Bottleneck (`atlasSlicer.ts`)
- In `detectObjectSelectionAtPoint(..., 'island')` (lines 909–942), clicking **one** sprite on a spritesheet triggers `detectOpaqueObjectsWithMasks(...)` across the **entire image** (`srcWidth × srcHeight`) when `mergeGapPx === 0`, instead of performing a bounded local connected-component flood from `(seedX, seedY)`.

### Defect 6 — Monolithic React Component (`TilemapWorkspace.tsx`)
- At 3,396 lines, `TilemapWorkspace.tsx` mixes:
  - Live stroke state (`liveDocOverride`), fallback tilemap materialization (`fallbackTilemapRef`), pointer gesture math, keyboard shortcuts, Canvas2D animation loop, file upload parsing, export handlers, layer management CRUD, grid settings, and 3 modal/drawer orchestrations.
  - Because `TilemapWorkspace` uses local `useState` for nearly all sub-panels without separation, small UI updates re-evaluate large memoized JSX trees.
