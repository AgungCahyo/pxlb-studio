# GODOT_ARCHITECTURE_REFERENCE.md

Reference analysis of **Godot Engine 4.x** TileSet and TileMap architecture (`scene/resources/tile_set.h/.cpp`, `scene/2d/tile_map_layer.h/.cpp`, and official 4.4/4.5 documentation) used as the architectural baseline for PXLB Studio.

---

## 1. Core Ownership Hierarchy

```
TileSet (Resource)
├── tile_size: Vector2i                       # Canonical logical grid cell size in the TileMap
├── tile_shape / tile_layout / tile_offset_axis
├── terrain_sets: Array<TerrainSet>           # Each TerrainSet owns ONE TerrainMode + Array<Terrain>
├── custom_data_layers / physics_layers / navigation_layers / occlusion_layers
└── sources: Map<source_id: int, TileSetSource>
      └── TileSetAtlasSource (extends TileSetSource)
            ├── texture: Texture2D
            ├── margins: Vector2i             # Top-left padding before cell (0, 0)
            ├── separation: Vector2i          # Gap between atlas grid cells
            ├── texture_region_size: Vector2i # Native pixel size of ONE atlas grid unit
            └── tiles: Map<atlas_coords: Vector2i, TileAlternatives>
                  ├── alternative_id = 0      # Base tile (owns size_in_atlas, animation cols/frames)
                  │     └── TileData
                  └── alternative_id > 0      # Variations sharing base texture rect
                        └── TileData
                              ├── flip_h, flip_v, transpose
                              ├── modulate: Color
                              ├── texture_origin: Vector2i   # Visual pixel shift only
                              ├── y_sort_origin: int         # Depth sort line offset (px)
                              ├── z_index: int
                              ├── probability: float         # Weighted random / terrain scatter weight
                              ├── terrain_set: int
                              ├── terrain: int               # Center terrain index (-1 if none)
                              ├── terrain_peering_bits[0..15]
                              ├── physics polygons / one_way
                              └── custom_data_map

TileMapLayer (Node2D)
├── tile_set: TileSet
├── enabled, visible, modulate, z_index
├── y_sort_enabled: bool
├── y_sort_origin: int
├── rendering_quadrant_size: int (default 16) # Spatial batching chunks when y_sort_enabled = false
└── tile_map_data: Map<Vector2i, CellData>    # (source_id, atlas_coords, alternative_tile)
```

---

## 2. Critical Architectural Principles Extracted from Godot 4.x

### 2.1 Separation of Coordinates & Dimensions
Godot strictly separates **four distinct spatial quantities** that naive tile editors conflate:

1. **`TileSet.tile_size`**: Logical cell spacing of the world grid (`TileMapLayer`). Controls `map_to_local(coords)` / `local_to_map(pos)`.
2. **`TileSetAtlasSource.texture_region_size`**: Native pixel size of a single unit cell in the source spritesheet texture. May differ from `TileSet.tile_size` (e.g., 24×24 sprites placed cleanly onto a 16×16 logical map grid).
3. **`size_in_atlas` (`Vector2i`)**: How many logical atlas grid units a tile spans (`cols × rows`). Computed in source pixel coordinates by `get_tile_texture_region(atlas_coords, frame)`:
   - `origin = margins + atlas_coords * (texture_region_size + separation)`
   - `size = size_in_atlas * texture_region_size + (size_in_atlas - 1) * separation`
   - Note that multi-cell tiles (`size_in_atlas > (1, 1)`) occupy multiple atlas coordinates (`has_room_for_tile` prevents accidental overlap in atlas space), yet are placed in the TileMap from a single anchor coordinate.
4. **`TileData.texture_origin` (`Vector2i`)**: Purely **visual pixel offset** applied when rendering the sprite relative to its cell position (`map_to_local`), **without shifting** logical map coordinates, hit-testing, or grid snapping. Crucial for oversized trees, roofs, characters, and tall walls whose base sits in cell `(c, r)` while their visual canopy extends upward/outward.

### 2.2 Tile Alternatives (`alternative_id`)
- Every base tile at `(atlas_coords, 0)` can spawn lightweight **alternatives** (`alternative_id > 0`).
- Alternatives **do not duplicate texture pixels or atlas regions**. They reference the exact same base `sourceRect` + mask and override per-variant `TileData`:
  - Geometric orientation (`flip_h`, `flip_v`, `transpose`)
  - Color modulation (`modulate`)
  - Rendering/sort offsets (`texture_origin`, `y_sort_origin`, `z_index`)
  - Selection weight (`probability`) for random/terrain scatter
  - Independent `terrain_peering_bits`, physics, and custom metadata.
- This solves the classic duplication problem where artists otherwise clone a tile 4–8 times to give flipped/tinted/weighted variants separate properties or terrain rules.

### 2.3 Terrain Sets vs. Terrains & Constraint Solving
- **Terrain Set** owns the connectivity **Mode**:
  - `TERRAIN_MODE_MATCH_CORNERS_AND_SIDES` (Blob / 47-tile corner+edge matching — corners + edges)
  - `TERRAIN_MODE_MATCH_CORNERS` (16-tile Wang corner matching — diagonals only)
  - `TERRAIN_MODE_MATCH_SIDES` (16-tile Wang edge matching — N/E/S/W only)
- Inside one Terrain Set sit **multiple Terrains** (`terrain 0 = Grass`, `terrain 1 = Dirt`, `terrain 2 = Water`), allowing transitions *between terrains* using exact peering bits (e.g., center = `Grass`, East peering = `Dirt`).
- **Bit Symmetry**: Neighbor peering is constraint-driven — touching peering bits across an edge or shared corner between `(x, y)` and `(x+dx, y+dy)` must agree on terrain ID.
- Godot's `TileMapLayer::terrain_fill_connect()` / `terrain_fill_path()` collects constraints (`TerrainConstraint`), scores candidate tiles (both base tiles and alternatives) by minimum constraint mismatch + valid peering symmetry, and resolves weighted ties via `probability`.

### 2.4 Rendering, Quadrants, and Y-Sorting
- When **`y_sort_enabled = false`**: tiles are grouped into `rendering_quadrant_size` (16×16) spatial chunks for fast culled drawing in deterministic `(row, col)` order.
- When **`y_sort_enabled = true`**: Godot splits rendering into per-Y-row buckets sorted by **`cell_pixel_y + tile_data.y_sort_origin`**. Thus a tall pillar at row `5` renders *behind* a rock at row `6` cleanly, and oversized roof/tree tops overlap lower rows accurately even within a single layer.
- Layer stacking across different `TileMapLayer` nodes follows **tree order + `z_index`**, allowing multiple independent layers and overlapping props.

---

## 3. Where PXLB Has Requirements Beyond Vanilla Godot
While adopting Godot's resource/layer/terrain/alternative architecture cleanly, PXLB Studio is a **pixel-art creation & asset-slicing studio**, not just a consumer of pre-aligned Godot `.tres` files:

1. **Irregular Atlas / Spritesheet Extraction**:
   - Pixel artists frequently import unaligned sprite sheets, opaque-background sheets (`#ff00ff` or edge-flood background), or densely packed irregular object sheets where sprites interlock tightly within rectangular bounding boxes.
   - PXLB requires **first-class `OBJECTS / ATLAS` extraction** with connected-component islands, color-key + border-flood removal, lasso selection, magic wand, add/subtract boolean **pixel masks (`maskBase64`)**, and asymmetric 4-side sheet margins (`top, right, bottom, left`).
   - Both `GRID` and `OBJECTS/ATLAS` must emit **one unified `TilesetTileDefinition` model** rather than splitting into incompatible tile types.
2. **In-Layer Tile / Object Stacking**:
   - In Godot 4, placing a prop on top of a ground tile normally requires a second `TileMapLayer`. PXLB additionally benefits from explicit **per-cell stacking / overlay entries** within a layer (when desired by the artist), while preserving multi-layer composition and clean exports.
3. **Interoperability Exports**:
   - Must export crisp pixel-exact PNGs, native JSON (`.px` / `.pxlb.json`), Tiled `.tmj` / `.tsx`, and Aseprite/game-ready ZIP packages cleanly.
