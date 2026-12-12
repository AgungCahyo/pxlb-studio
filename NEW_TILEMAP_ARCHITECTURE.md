# NEW_TILEMAP_ARCHITECTURE.md

Phase 3D specification for PXLB Studio's redesigned **TileMap Layers**, **Cell Stacking**, **Multi-Cell Placement**, **Depth / Y-Sorting**, **Compositor / Viewport Rendering**, and **Tooling**.

---

## 1. Data Ownership & Layer Model

```ts
interface TilemapCellOverlay {
  tilesetId: Id
  tileId: Id
  flipX: boolean
  flipY: boolean
  rotation: TileRotation
  transpose?: boolean
  alternativeId?: Id
  zIndex?: number
  terrainId?: Id
  manualOverride?: boolean
}

interface TilemapCell extends TilemapCellOverlay {
  overlays?: readonly TilemapCellOverlay[] // Ordered bottom-to-top additional stacked tiles in the same cell
}

interface TilemapLayer {
  id: Id
  name: string
  visible: boolean
  locked: boolean
  opacity: number
  blend: BlendMode
  ySortEnabled?: boolean // Analogous to Godot TileMapLayer.y_sort_enabled
  zIndex?: number // Analogous to Godot CanvasItem.z_index for layer draw sorting
  chunks: Readonly<Record<string, TilemapChunk>> // Sparse 16x16 palette-indexed chunks
}
```

### Key Advantages Preserved
- Common case (1 tile per cell, non-stacked) stores **zero extra bytes**: `chunk.palette` deduplicates identical `TilemapCell` states per `16×16` chunk, with `chunk.indices[ly * 16 + lx]` storing 1-based palette slots (`0 = empty`).
- Multi-layer separation handles large parallax planes, floors vs walls vs props.
- In-cell `overlays[]` enables **same-layer stacking** (e.g., placing a rug, mug, or decal over a floor tile on the exact same logical layer without needing extra layers or erasing the base tile).

---

## 2. Multi-Cell Footprints & Oversized Tiles

Tileset definitions distinguish:
- **Visual size**: `(def.width, def.height)` pixels. Can be smaller, equal to, or much larger than `tilemap.tileWidth × tilemap.tileHeight` (e.g. a `48×64` tree on a `16×16` grid).
- **Logical cell footprint (`def.cellSpan`)**: `{ cols, rows }` (default `1×1`).
  - Placement origin `(anchorCol, anchorRow)` paints the tile in `(anchorCol, anchorRow)`.
  - For tiles with `cellSpan.cols > 1 || cellSpan.rows > 1`, interactive footprint helpers (`tilemapOps.ts`) let tools optionally reserve/clear occupied secondary cells cleanly or show the full `cols × rows` hover marquee outline.
- **Visual alignment formula** (pixel-exact, identical in both `@pxlb/engine` compositor and Canvas2D viewport renderer):
  1. Apply D4 + optional `transpose` to extract `(effW, effH)` and resolved `modulate` RGBA pixels via `resolveTileEffectiveData(def, cell.alternativeId)`.
  2. Compute anchor offset `(offsetX, offsetY)` using `def.anchor ?? getDefaultTileAnchor(tileset.slicingMode)` between `(effW, effH)` and `(tilemap.tileWidth, tilemap.tileHeight)`.
  3. Add visual offset `(originX, originY)` from `effective.renderingOrigin ?? { x: 0, y: 0 }`.
  4. Final top-left pixel coordinate on map:
     - `destX = Math.round(col * tilemap.tileWidth + offsetX + originX)`
     - `destY = Math.round(row * tilemap.tileHeight + offsetY + originY)`
  - Strictly `imageSmoothingEnabled = false`; zero fractional pixel blur.

---

## 3. Rendering & Depth Ordering Pipeline

Shared conceptual pipeline implemented in `@pxlb/engine/src/tilemap/compositor.ts` (offline RGBA export) and `apps/studio-web/src/editor/tilemap/tilemapRenderer.ts` (live Canvas2D viewport):

1. **Layer Ordering**: Visible layers (`visible && opacity > 0`) are ordered ascending by `(layer.zIndex ?? 0, originalLayerIndex)`.
2. **Sparse Chunk Enumeration**:
   - Instead of looping over every `0..columns-1 × 0..rows-1` cell unconditionally, iterate only populated chunks (`Object.values(layer.chunks)`) whose cell range `[cx * 16 .. (cx + 1) * 16 - 1]` intersects `[renderMinCol..renderMaxCol, renderMinRow..renderMaxRow]`.
   - Viewport culling expands bounds cleanly by max tile overhang in columns/rows so large trees/structures outside the viewport still draw their visible portions without clipping pop.
3. **Draw Item Collection & Sorting**:
   - Every cell produces 1 base `TileDrawItem` (`stackOrder = 0`) + optional `overlays` (`stackOrder = 1..n`).
   - Effective sort key within a layer:
     - If `layer.ySortEnabled === true`: sort ascending by `(zIndex, ySortKey, stackOrder, row, col)` where `ySortKey = row * tilemap.tileHeight + (effective.ySortOrigin ?? tilemap.tileHeight)`.
     - Otherwise: standard top-left isometric-safe pixel-art reading order `(zIndex, row, col, stackOrder)`.

---

## 4. Interactive Tooling & Operations

In `@pxlb/engine/src/tilemap/tilemapOps.ts`:
- **Paint Modes**: `replace` (replaces cell cleanly) vs `stack` (appends onto `cell.overlays` when target already contains a base tile or stamps base if empty, never duplicating identical top overlay).
- **Brush Transforms**: Live `flipX`, `flipY`, `rotation` (`0/90/180/270`), `transpose`, and selected `alternativeId`.
- **Operations**:
  - `stepTileCellsBresenham` continuous line strokes.
  - `computeTileRectPlacements` & `floodFillTilemapLayer` (respects layer/stack equality).
  - Rectangular `Selection`, `Copy/Cut/Paste`, `Move`, and `Transform` (`flip-h`, `flip-v`, `rotate-cw`, `rotate-ccw`, `reset`) transforming both base cell and all stacked `overlays[]` identically.
  - Stroke-level undo/redo batching inside `TilemapWorkspace` without duplicating full document clones on every intermediate pointer move.
- **Interoperability**:
  - Pixel-accurate `PNG` (`renderTilemapCompositeRgba` + nearest-neighbor scale).
  - Structured `pxlb-tilemap` JSON (preserving `ySortEnabled`, `zIndex`, `overlays`, `alternativeId`, `transpose`, `cellSpan`, `renderingOrigin`, `terrainSets`).
  - Tiled `.tmj` / `.tsx` interoperability export (mapping transforms via Tiled GID bits `FLIP_H / FLIP_V / FLIP_D`, animations, collisions, and WangSets).
