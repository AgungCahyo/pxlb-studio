# MIGRATION_PLAN.md

Phase 7 lossless migration plan for existing PXLB projects, tilesets, terrains, chunks, `.px` archives, and JSON persistence.

---

## 1. Guiding Principles

1. **Idempotent Pure Migrations**: Running `migrateTileSystemDocument(doc)` multiple times produces the exact same `ProjectDocument` object without unnecessary timestamp churn when nothing changed.
2. **Zero Silent Data Loss**: Every legacy tileset source, tile rect, pixel mask, animation, collision, custom property, cell transform, `"Name:NESW"` rule, and Classic 2D tilemap layer is preserved.
3. **Migrate at Load Boundaries**: Migrations run automatically when reading persisted projects (`deserializeDocument()` in `persistence.ts`) and binary `.px` files (`decodePxBinary()` in `pxFormat.ts`), and explicitly when switching into `TilemapWorkspace`.
4. **Canonical Internal Formats**: Once migrated, the engine operates exclusively on canonical fields (`sources`, `terrainSets`, `terrainRule` with `terrainSetId`, typed `TilemapCell`), while UI/tests and `.tmj`/`.tsx` serializers remain clean.

---

## 2. Migration Cases & Rules

### Case 1: Single-Source `TilesetAsset` → Multi-Source `sources[]`
- **Condition**: `ts.sourceAssetId` is defined, and `ts.sources` is missing or does not include an entry for `ts.sourceAssetId`.
- **Action**: Synthesize primary `TilesetSourceBinding`:
  ```ts
  { id: ts.sourceAssetId, sourceAssetId: ts.sourceAssetId, name: doc.tilesetSources?.[ts.sourceAssetId]?.name }
  ```
- **Tile binding**: Any `def` on a single-source tileset without `def.sourceId` cleanly resolves to `ts.sources[0].id` (via helper `resolveDefinitionSourceBinding(ts, def)`), avoiding noisy mutation of untouched definitions while allowing newly added sheets/definitions to specify distinct `sourceId`s cleanly.

### Case 2: Legacy `def.terrainMask` & Flat `ts.terrains` → `ts.terrainSets[]`
- **Condition A (`ts.terrainSets` missing, `ts.terrains` populated)**:
  - Group contiguous or mode-matching terrains from `ts.terrains` into canonical `TilesetTerrainSetGroup`s (`blob47` → `'corners-and-sides'`, `edge4` → `'sides'`, `corner` → `'corners'`) with deterministic group IDs (`${ts.id}:tset:${mode}`).
  - Attach `terrainSetId` to every `def.terrainRule` matching that `terrainId`.
- **Condition B (`def.terrainMask` present without structured `def.terrainRule`)**:
  - Parse `"Name:NESW"` strings cleanly.
  - Ensure corresponding `TilesetTerrainEntry` exists in a `'sides'` `TilesetTerrainSetGroup` (creating a deterministic terrain ID derived from terrain name if absent from `ts.terrains`).
  - Convert bitmask into canonical 8-slot `peering` array `[N, NE, E, SE, S, SW, W, NW]` and assign `def.terrainRule = { terrainSetId, terrainId, peering, weight: 1, probability: 1 }`.
- **Preservation**: Existing `ts.terrains` and `def.terrainMask` strings can optionally remain synced or derived safely for legacy validators/exports during transition without driving any runtime branching.

### Case 3: Classic 2D `LayerKind = 'tilemap'` → Modern `document.tilemap`
- Already implemented in `migrateClassicTilemapLayers(doc)`:
  - Keeps Classic 2D `.px` / `.pxts` workflow working seamlessly for users who stay in Classic 2D.
  - On first switch to `TilemapWorkspace` (or explicit import), converts non-empty Classic `tilemap` layers & `Cel.tilemapContent` into packed RGBA `TilesetSourceAsset` + `TilesetAsset` (`slicingMode: 'grid'`) + `TilemapLayer` chunks, then calls `retireClassicTilemapLayer()` to prevent duplicate state.

### Case 4: V1 `TilemapProjectData` / `TilemapChunk` Compatibility
- Missing optional fields on V1 structures default cleanly via helpers rather than breaking old serialized JSON:
  - `layer.ySortEnabled` → `false`
  - `layer.zIndex` → `0`
  - `def.cellSpan` → `{ cols: 1, rows: 1 }`
  - `def.renderingOrigin` → `{ x: 0, y: 0 }`
  - `def.ySortOrigin` → anchor baseline (`tilemap.tileHeight` for bottom-aligned / `0` otherwise)
  - `cell.overlays` → `[]`
  - `cell.transpose` → `false`

---

## 3. Binary `.px` (`PXTM` Chunk) Compatibility

- `encodePxBinary` writes both `terrainSets`, `sources`, `tilemap` (including layer `ySortEnabled`/`zIndex` and cell `overlays`/`alternativeId`/`transpose`), and mirrors `sourceAssetId`/`terrains` cleanly inside JSON payload `PXTM`.
- `decodePxBinary` reads `PXTM` and invokes `migrateTileSystemDocument(doc)` before `assertValidDocument(doc)`, ensuring both V1 and V2 `.px` files open cleanly with full metadata preserved.
