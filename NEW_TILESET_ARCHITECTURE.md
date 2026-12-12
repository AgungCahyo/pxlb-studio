# NEW_TILESET_ARCHITECTURE.md

Phase 3A, 3B, 3C, & 3E specification for PXLB Studio's redesigned **Tileset Resource**, **Tile Definition**, **Tile Alternatives**, **Terrain Sets**, and **Unified Import Pipeline**.

---

## 1. Core Architectural Separation

Drawing directly from Godot 4.x's `TileSet` → `TileSetAtlasSource` → `TileData` hierarchy—adapted cleanly for PXLB's pixel-art studio workflows:

1. **Source Texture (`TilesetSourceAsset`)**: Pure raw spritesheet asset stored once per unique `(width, height, contentHash)` in `document.tilesetSources`, shared across tilesets and multi-source bindings.
2. **Atlas Source Binding (`TilesetSourceBinding`)**: Binds one or more source textures into a `TilesetAsset` (`sources?: readonly TilesetSourceBinding[]`, with `sourceAssetId` mirrored to the primary source for compatibility).
3. **Tile Definition (`TilesetTileDefinition`)**: Decouples five independent coordinate/spatial concepts:
   - **Source Identity & Logical Atlas Position**: `sourceId?: Id`, `atlasCoords?: { col: number; row: number }`.
   - **Source Pixel Crop**: `x, y, width, height` in exact integer source-texture pixels (can be standard, non-square, multi-cell oversized, or irregular).
   - **Logical Cell Occupancy**: `cellSpan?: { cols: number; rows: number }` (analogous to Godot `size_in_atlas`, defaults to `1×1`). Distinct from pixel `(width, height)`.
   - **Visual Placement & Depth Anchoring**:
     - `anchor?: TileAnchor` (`'top-left' | 'bottom-left' | 'bottom-center' | 'center'`).
     - `renderingOrigin?: { x: number; y: number }` (analogous to Godot `texture_origin`, integer pixel shift applied purely during rendering).
     - `ySortOrigin?: number` (integer pixel baseline relative to the anchor cell used when layer Y-sort is enabled).
   - **Optional Irregular Mask**: `maskBase64?: string` (LSBit-first row-major mask aligned to `(x, y, width, height)` preserving irregular silhouettes, lasso cuts, and overlapping sprite extraction with zero neighbor bleed).
4. **Tile Alternatives (`TileAlternativeDefinition[]`)**:
   - Attached per `TilesetTileDefinition` (`alternatives?: readonly TileAlternativeDefinition[]`), avoiding duplication of source pixels or bounding rects.
   - Each alternative (`id`, optional `name`) can override visual transforms (`flipX`, `flipY`, `transpose`, `rotation`), `modulate` (`#RRGGBB` / `#RRGGBBAA` tint), `probability` (weighted selection in Terrain painting / random scatter), `renderingOrigin`, `ySortOrigin`, `zIndex`, `terrainRule`, `collision`, and `customData`.
   - `resolveTileEffectiveData(def, alternativeId?)` deterministically merges base `def` properties with the active alternative override.

---

## 2. Terrain Sets & Constraint Solver Architecture (Godot Model)

Replaces flat per-terrain mode ambiguity and eliminates dual `terrainMask` runtime paths:

### Data Model
```ts
type TerrainSetMode = 'corners-and-sides' | 'corners' | 'sides'

interface TilesetTerrainEntry {
  id: Id
  name: string
  color: string
}

interface TilesetTerrainSetGroup {
  id: Id
  name: string
  mode: TerrainSetMode // corners-and-sides (~blob47), corners (~corner), sides (~edge4)
  terrains: readonly TilesetTerrainEntry[]
}

interface TileTerrainRule {
  terrainSetId?: Id
  terrainId: Id // Center terrain painted in this tile
  peering: readonly (Id | null)[] // [N, NE, E, SE, S, SW, W, NW] (null = unset / empty border)
  weight?: number // Legacy alias for probability (> 0)
  probability?: number // Weighted selection priority (default 1)
}
```
Note: `TilesetAsset.terrainSets` is the canonical storage; legacy `ts.terrains` and `def.terrainMask` are deterministically migrated at document load time (`migrateTileSystemDocument()`), with `resolveTilesetTerrainGroups(ts)` guaranteeing every caller receives normalized `TilesetTerrainSetGroup[]`.

### Solver Rules (in `@pxlb/engine/src/tilemap/terrainSolver.ts`)
- Candidates are built from BOTH base `TilesetTileDefinition`s and any `alternatives[]` that define or inherit a `terrainRule` for the active Terrain Set & Terrain.
- Evaluation order per cell:
  1. Compute actual 8-neighbor peering vector from neighboring cells within the same Terrain Set (respecting `connectMapEdges` and ignoring cells outside the set cleanly, treating `manualOverride` cells as read-only fixed neighbor constraints).
  2. Apply mode slot filtering (`sides` -> `[N, E, S, W]`, `corners` -> `[NE, SE, SW, NW]`, `corners-and-sides` -> all 8 slots with same-terrain diagonal gating).
  3. **Tier 1 (Exact Multi-Terrain Match)**: Matches every relevant slot identically across distinct transition terrains in the same Terrain Set.
  4. **Tier 2 (Same-Terrain Binary Match)**: Collapses foreign terrain IDs to non-matching boundary when explicit multi-terrain transition tiles are missing.
  5. **Tier 3 (Weighted Minimum Bit-Mismatch)**: Selects candidates minimizing mismatch penalty (orthogonal edges weighted 3× higher than diagonal corners).
  6. Within tied candidates, performs deterministic weighted random draw using `probability ?? weight ?? 1` mixed with `(col, row, variationSeed)`.
- Spatial **9-Slice Templates (`TilesetNineSliceTemplate`)** remain a dedicated structural rect-stamp mechanism inside `@pxlb/engine/src/tilemap/terrainSolver.ts`.

---

## 3. Unified Import System (`GRID` & `OBJECTS / ATLAS`)

Both slicing pipelines live purely in `@pxlb/engine/src/tilemap/`:

### A. `gridSlicer.ts` (`slicingMode = 'grid'`)
- Supports fixed `tileWidth × tileHeight` (including non-square tiles such as `16×24`, `32×16`), 4-side asymmetric `marginTop/Bottom/Left/Right`, `spacingX/Y`, `offsetX/Y`, `skipEmpty`, and optional `transparentColor` keying.
- Computes exact `atlasCoords: { col, row }` alongside pixel rect `(x, y, width, height)` for every sliced cell.
- Preserves existing tile `id`, `name`, `alternatives`, `terrainRule`, `collision`, `animation`, `customData`, `renderingOrigin`, `ySortOrigin`, and `cellSpan` whenever re-slicing produces a matching `(sourceId, x, y, width, height)`.

### B. `atlasDetector.ts` (`slicingMode = 'atlas'`)
- Supports transparent alpha and opaque solid-background spritesheets (`transparentColor` + `colorTolerance` + border flood `autoBgFromBorder`).
- Single-click localized BFS for `pointPick(..., 'island')` when `mergeGapPx === 0` (avoids full-sheet re-scans for instant UI responsiveness).
- Magic color flood (`'color-match'`), global color select (`'color-global'`), polygon lasso (`buildLassoSelectionMask`), add/subtract boolean mask editing (`combineAtlasSelectionObjects`), split/subdivide, merge, and content trimming—all emitting standard `TilesetTileDefinition` records indistinguishable to `TilemapLayer` and rendering pipelines.
