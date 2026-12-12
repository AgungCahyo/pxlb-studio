import { describe, expect, it } from 'vitest'
import {
  addTilemapLayerInDocument,
  applyTilemapCellEditsInDocument,
  assertValidDocument,
  composeTileTransformState,
  createDocument,
  createEmptyTilemapData,
  decodeTilePixelMask,
  duplicateTilemapLayerInDocument,
  encodeTilePixelMask,
  getTilemapCellFromLayer,
  getTilemapCellStack,
  getTilesetSources,
  isFullTilePixelMask,
  migrateTileSystemDocument,
  pushOverlayToTilemapCell,
  remapTilePixelMaskToRect,
  removeTilesetFromDocument,
  removeTilesetSourceAssetInDocument,
  removeTilemapLayerInDocument,
  reorderTilemapLayerInDocument,
  resizeTilemapInDocument,
  resolveTileDefinitionSourceAssetId,
  resolveTileEffectiveData,
  resolveTilePlacementOffset,
  resolveTilesetTerrainGroups,
  setDocumentTilemap,
  setDocumentTileset,
  setTilesetSourceAssetInDocument,
  transformTilemapCell,
  updateTilemapLayerInDocument,
  validateDocument,
  TILEMAP_CHUNK_SIZE,
  type TilemapCell,
} from './index'

describe('@pxlb/document tilemap & source-referenced tileset schema', () => {
  it('verifies D4 cell transform algebraic identities', () => {
    const base: TilemapCell = { tilesetId: 'ts1', tileId: 'tile_a', flipX: false, flipY: false, rotation: 0 }

    // 4x CW rotation returns to identity
    let cur: TilemapCell = base
    for (let i = 0; i < 4; i += 1) {
      cur = transformTilemapCell(cur, 'rotate-cw')
    }
    expect(cur).toEqual(base)

    // Flip H twice = identity
    const flippedH = transformTilemapCell(base, 'flip-h')
    expect(flippedH.flipX).toBe(true)
    expect(transformTilemapCell(flippedH, 'flip-h')).toEqual(base)

    // Flip V twice = identity
    const flippedV = transformTilemapCell(base, 'flip-v')
    expect(flippedV.flipY).toBe(true)
    expect(transformTilemapCell(flippedV, 'flip-v')).toEqual(base)

    // Flip H then Flip V = Rotate 180
    const hv = transformTilemapCell(transformTilemapCell(base, 'flip-h'), 'flip-v')
    expect(hv.rotation).toBe(180)
    expect(hv.flipX).toBe(false)
    expect(hv.flipY).toBe(false)

    // Screen-space Flip H after Rotate 90 CW reverses back properly
    const r90 = transformTilemapCell(base, 'rotate-cw')
    const r90fh = transformTilemapCell(r90, 'flip-h')
    expect(transformTilemapCell(r90fh, 'flip-h')).toEqual(r90)

    // Transpose twice = identity
    const tp = transformTilemapCell(base, 'transpose')
    expect(transformTilemapCell(tp, 'transpose')).toEqual(base)

    // Reset clears transforms
    expect(transformTilemapCell(r90fh, 'reset')).toEqual(base)

    // composeTileTransformState matches rotate-ccw inverse of rotate-cw
    const cw = composeTileTransformState({ flipX: true, flipY: false, rotation: 0 }, 'rotate-cw')
    expect(composeTileTransformState(cw, 'rotate-ccw')).toEqual({
      flipX: true,
      flipY: false,
      rotation: 0,
    })
  })

  it('stores cells sparsely in 16x16 palette-indexed chunks with structural sharing', () => {
    let doc = createDocument({ width: 16, height: 16 })
    const tm = createEmptyTilemapData({ columns: 48, rows: 32, tileWidth: 16, tileHeight: 16 })
    doc = setDocumentTilemap(doc, tm)
    assertValidDocument(doc)

    const layerId = tm.activeLayerId
    const cellA = { tilesetId: 'ts1', tileId: 't0', flipX: false, flipY: false, rotation: 0 as const }
    const cellB = { tilesetId: 'ts1', tileId: 't1', flipX: true, flipY: false, rotation: 90 as const }

    // Write into chunk (0,0) and chunk (2,1)
    doc = applyTilemapCellEditsInDocument(doc, layerId, [
      { col: 1, row: 2, cell: cellA },
      { col: 35, row: 20, cell: cellB },
    ])
    assertValidDocument(doc)

    const layer = doc.tilemap!.layers[0]!
    expect(Object.keys(layer.chunks).sort()).toEqual(['0,0', '2,1'])
    expect(layer.chunks['0,0']!.indices.length).toBe(TILEMAP_CHUNK_SIZE * TILEMAP_CHUNK_SIZE)
    expect(getTilemapCellFromLayer(layer, 1, 2)).toEqual(cellA)
    expect(getTilemapCellFromLayer(layer, 35, 20)).toEqual(cellB)
    expect(getTilemapCellFromLayer(layer, 0, 0)).toBeNull()

    // Editing only chunk (0,0) preserves reference equality on chunk (2,1)
    const untouchedChunkRef = layer.chunks['2,1']
    const nextDoc = applyTilemapCellEditsInDocument(doc, layerId, [
      { col: 1, row: 2, cell: null },
    ])
    const nextLayer = nextDoc.tilemap!.layers[0]!
    expect(nextLayer.chunks['0,0']).toBeUndefined() // empty chunk is removed automatically
    expect(nextLayer.chunks['2,1']).toBe(untouchedChunkRef)
  })

  it('supports layer add/duplicate/reorder/update/remove, ySortEnabled/zIndex, and resize cropping', () => {
    let doc = createDocument({ width: 16, height: 16 })
    doc = setDocumentTilemap(doc, createEmptyTilemapData({ columns: 20, rows: 20, tileWidth: 16, tileHeight: 16 }))
    const baseLayerId = doc.tilemap!.activeLayerId

    doc = applyTilemapCellEditsInDocument(doc, baseLayerId, [
      { col: 18, row: 18, cell: { tilesetId: 'ts1', tileId: 't9', flipX: false, flipY: false, rotation: 0 } },
    ])

    const added = addTilemapLayerInDocument(doc, { name: 'Foreground' })
    doc = added.document
    expect(doc.tilemap!.layers.map((l) => l.name)).toEqual(['Ground', 'Foreground'])
    expect(doc.tilemap!.activeLayerId).toBe(added.layerId)

    doc = reorderTilemapLayerInDocument(doc, added.layerId, 0)
    expect(doc.tilemap!.layers.map((l) => l.name)).toEqual(['Foreground', 'Ground'])

    doc = updateTilemapLayerInDocument(doc, added.layerId, {
      opacity: 50,
      locked: true,
      visible: false,
      ySortEnabled: true,
      zIndex: 5,
    })
    expect(doc.tilemap!.layers[0]!.opacity).toBe(50)
    expect(doc.tilemap!.layers[0]!.locked).toBe(true)
    expect(doc.tilemap!.layers[0]!.visible).toBe(false)
    expect(doc.tilemap!.layers[0]!.ySortEnabled).toBe(true)
    expect(doc.tilemap!.layers[0]!.zIndex).toBe(5)

    // Clearing ySortEnabled & resetting zIndex removes optional defaults cleanly
    doc = updateTilemapLayerInDocument(doc, added.layerId, { ySortEnabled: false, zIndex: 0 })
    expect(doc.tilemap!.layers[0]!.ySortEnabled).toBeUndefined()
    expect(doc.tilemap!.layers[0]!.zIndex).toBeUndefined()

    const dup = duplicateTilemapLayerInDocument(doc, baseLayerId)
    doc = dup.document
    expect(doc.tilemap!.layers).toHaveLength(3)

    // Remove down cleanly (cannot remove last remaining layer)
    doc = removeTilemapLayerInDocument(doc, added.layerId)
    doc = removeTilemapLayerInDocument(doc, dup.layerId)
    expect(doc.tilemap!.layers).toHaveLength(1)
    doc = removeTilemapLayerInDocument(doc, baseLayerId)
    expect(doc.tilemap!.layers).toHaveLength(1)

    // Resize smaller crops cell at (18, 18) and deletes empty chunk
    doc = resizeTilemapInDocument(doc, { columns: 10, rows: 10, tileWidth: 24, tileHeight: 24 })
    expect(doc.tilemap!.columns).toBe(10)
    expect(doc.tilemap!.tileWidth).toBe(24)
    expect(Object.keys(doc.tilemap!.layers[0]!.chunks)).toHaveLength(0)
    assertValidDocument(doc)
  })

  it('validates tilesetSources, multi-source bindings, decoupled geometry, alternatives, and cell overlays', () => {
    let doc = createDocument({ width: 16, height: 16 })
    doc = setTilesetSourceAssetInDocument(doc, {
      id: 'src_1',
      name: 'dungeon.png',
      width: 64,
      height: 64,
      contentHash: 'hash1',
      pngBase64: 'iVBORw0KGgo=',
      createdAt: '2026-01-01T00:00:00.000Z',
    })
    doc = setTilesetSourceAssetInDocument(doc, {
      id: 'src_2',
      name: 'props.png',
      width: 128,
      height: 128,
      contentHash: 'hash2',
      pngBase64: 'iVBORw0KGgo=',
      createdAt: '2026-01-01T00:00:00.000Z',
    })
    doc = setDocumentTileset(doc, {
      id: 'ts_1',
      name: 'Dungeon 16',
      tileWidth: 16,
      tileHeight: 16,
      tiles: [],
      sourceAssetId: 'src_1',
      sources: [
        { id: 'bind_main', sourceAssetId: 'src_1', name: 'Main Sheet' },
        { id: 'bind_props', sourceAssetId: 'src_2', name: 'Props Sheet' },
      ],
      slicingMode: 'atlas',
      terrainSets: [
        {
          id: 'tset_ground',
          name: 'Ground Transitions',
          mode: 'corners-and-sides',
          terrains: [
            { id: 'ter_grass', name: 'Grass', color: '#22c55e' },
            { id: 'ter_dirt', name: 'Dirt', color: '#f59e0b' },
          ],
        },
      ],
      definitions: [
        {
          id: 'tile_wall',
          name: 'Wall',
          sourceId: 'bind_props',
          atlasCoords: { col: 0, row: 0 },
          x: 0,
          y: 0,
          width: 32,
          height: 48,
          cellSpan: { cols: 2, rows: 2 },
          renderingOrigin: { x: 0, y: -4 },
          ySortOrigin: 14,
          anchor: 'bottom-center',
          collision: { solid: true, shape: 'full' },
          customData: { category: 'stone', cost: 2 },
          alternatives: [
            {
              id: 'alt_mossy',
              name: 'Mossy',
              flipX: true,
              modulate: '#88cc99',
              probability: 0.5,
              renderingOrigin: { x: 1, y: -6 },
              zIndex: 2,
            },
          ],
        },
      ],
    })
    expect(validateDocument(doc)).toEqual([])
    const ts = doc.tilesets!.ts_1!
    expect(getTilesetSources(ts)).toHaveLength(2)
    expect(resolveTileDefinitionSourceAssetId(ts, ts.definitions![0])).toBe('src_2')
    expect(resolveTilesetTerrainGroups(ts)).toHaveLength(1)

    const resolvedAlt = resolveTileEffectiveData(ts.definitions![0]!, 'alt_mossy')
    expect(resolvedAlt.flipX).toBe(true)
    expect(resolvedAlt.modulate).toBe('#88cc99')
    expect(resolvedAlt.probability).toBe(0.5)
    expect(resolvedAlt.renderingOrigin).toEqual({ x: 1, y: -6 })
    expect(resolvedAlt.ySortOrigin).toBe(14)
    expect(resolvedAlt.zIndex).toBe(2)

    // Test cell overlay stacking + chunk storage + transforms
    let tmDoc = setDocumentTilemap(doc, createEmptyTilemapData({ columns: 8, rows: 8 }))
    const layerId = tmDoc.tilemap!.activeLayerId
    const floorCell: TilemapCell = {
      tilesetId: 'ts_1',
      tileId: 'tile_wall',
      flipX: false,
      flipY: false,
      rotation: 0,
    }
    const stacked = pushOverlayToTilemapCell(floorCell, {
      tilesetId: 'ts_1',
      tileId: 'tile_wall',
      alternativeId: 'alt_mossy',
      flipX: false,
      flipY: false,
      rotation: 90,
      zIndex: 1,
    })
    // Pushing identical top overlay is a no-op
    expect(pushOverlayToTilemapCell(stacked, stacked.overlays![0]!)).toBe(stacked)
    expect(getTilemapCellStack(stacked)).toHaveLength(2)

    const rotatedStack = transformTilemapCell(stacked, 'rotate-cw')
    expect(rotatedStack.rotation).toBe(90)
    expect(rotatedStack.overlays![0]!.rotation).toBe(180)

    tmDoc = applyTilemapCellEditsInDocument(tmDoc, layerId, [{ col: 2, row: 3, cell: rotatedStack }])
    expect(validateDocument(tmDoc)).toEqual([])
    const readBack = getTilemapCellFromLayer(tmDoc.tilemap!.layers[0]!, 2, 3)
    expect(readBack).toEqual(rotatedStack)

    // Invalid alt / cellSpan / terrainSet / anchor caught cleanly
    const badDoc = {
      ...doc,
      tilesets: {
        ts_1: {
          ...doc.tilesets!.ts_1!,
          slicingMode: 'invalid' as never,
          definitions: [
            {
              ...doc.tilesets!.ts_1!.definitions![0]!,
              anchor: 'bad-anchor' as never,
              cellSpan: { cols: 0, rows: 1 },
              alternatives: [
                {
                  id: 'alt_bad',
                  modulate: 'not-a-hex',
                  probability: -1,
                },
              ],
            },
          ],
        },
      },
    }
    const codes = validateDocument(badDoc).map((i) => i.code)
    expect(codes).toContain('TILESET_SLICING_MODE')
    expect(codes).toContain('TILESET_DEF_ANCHOR')
    expect(codes).toContain('TILESET_DEF_CELL_SPAN')
    expect(codes).toContain('TILESET_ALT_MODULATE')
    expect(codes).toContain('TILESET_ALT_PROBABILITY')

    // Removing source does not crash validation (missing asset renders gracefully later)
    doc = removeTilesetSourceAssetInDocument(doc, 'src_1')
    doc = removeTilesetSourceAssetInDocument(doc, 'src_2')
    expect(doc.tilesetSources).toBeUndefined()
    expect(validateDocument(doc)).toEqual([])

    doc = removeTilesetFromDocument(doc, 'ts_1')
    expect(doc.tilesets).toBeUndefined()
  })

  it('idempotently migrates legacy terrainMask and flat terrains into structured terrainSets and sources', () => {
    let doc = createDocument({ width: 16, height: 16 })
    doc = setTilesetSourceAssetInDocument(doc, {
      id: 'src_legacy',
      name: 'legacy_sheet.png',
      width: 32,
      height: 16,
      contentHash: 'lh1',
      pngBase64: 'iVBORw0KGgo=',
      createdAt: '2026-01-01T00:00:00.000Z',
    })
    doc = setDocumentTileset(doc, {
      id: 'ts_legacy',
      name: 'Legacy Set',
      tileWidth: 16,
      tileHeight: 16,
      tiles: [],
      sourceAssetId: 'src_legacy',
      definitions: [
        {
          id: 't_nesw',
          name: 'Tile NESW',
          x: 0,
          y: 0,
          width: 16,
          height: 16,
          terrainMask: 'Road:NE',
        },
        {
          id: 't_sw',
          name: 'Tile SW',
          x: 16,
          y: 0,
          width: 16,
          height: 16,
          terrainMask: 'Road:0011',
        },
      ],
    })

    const migrated = migrateTileSystemDocument(doc)
    expect(validateDocument(migrated)).toEqual([])

    const ts = migrated.tilesets!.ts_legacy!
    expect(ts.sources).toEqual([
      { id: 'src_legacy', sourceAssetId: 'src_legacy', name: 'legacy_sheet.png' },
    ])
    expect(ts.terrainSets).toHaveLength(1)
    const tset = ts.terrainSets![0]!
    expect(tset.mode).toBe('sides')
    expect(tset.terrains[0]!.name).toBe('Road')
    const roadId = tset.terrains[0]!.id
    expect(ts.definitions![0]!.terrainRule).toEqual({
      terrainSetId: tset.id,
      terrainId: roadId,
      peering: [roadId, null, roadId, null, null, null, null, null],
      weight: 1,
      probability: 1,
    })
    expect(ts.definitions![1]!.terrainRule).toEqual({
      terrainSetId: tset.id,
      terrainId: roadId,
      peering: [null, null, null, null, roadId, null, roadId, null],
      weight: 1,
      probability: 1,
    })

    // Strictly idempotent when re-run
    const secondPass = migrateTileSystemDocument(migrated)
    expect(secondPass).toBe(migrated)
  })

  it('computes tile placement offsets across all anchors for uniform and oversized tiles', () => {
    // Uniform 16x16 in 16x16 cell always yields (0, 0)
    expect(resolveTilePlacementOffset(16, 16, 16, 16, 'bottom-left')).toEqual({ offsetX: 0, offsetY: 0 })
    expect(resolveTilePlacementOffset(16, 16, 16, 16, 'top-left')).toEqual({ offsetX: 0, offsetY: 0 })
    expect(resolveTilePlacementOffset(16, 16, 16, 16, 'bottom-center')).toEqual({ offsetX: 0, offsetY: 0 })
    expect(resolveTilePlacementOffset(16, 16, 16, 16, 'center')).toEqual({ offsetX: 0, offsetY: 0 })

    // Oversized 32x48 prop on 16x16 grid
    expect(resolveTilePlacementOffset(32, 48, 16, 16, 'bottom-left')).toEqual({ offsetX: 0, offsetY: -32 })
    expect(resolveTilePlacementOffset(32, 48, 16, 16, 'top-left')).toEqual({ offsetX: 0, offsetY: 0 })
    expect(resolveTilePlacementOffset(32, 48, 16, 16, 'bottom-center')).toEqual({ offsetX: -8, offsetY: -32 })
    expect(resolveTilePlacementOffset(32, 48, 16, 16, 'center')).toEqual({ offsetX: -8, offsetY: -16 })
  })

  it('encodes, decodes, remaps, and validates pixel selection masks and 4-side grid margins', () => {
    const mask = new Uint8Array(4 * 4)
    mask[0] = 1
    mask[1] = 1
    mask[5] = 1
    mask[10] = 1
    mask[15] = 1
    expect(isFullTilePixelMask(mask, 4, 4)).toBe(false)

    const encoded = encodeTilePixelMask(mask, 4, 4)
    expect(typeof encoded).toBe('string')
    const decoded = decodeTilePixelMask(encoded, 4, 4)
    expect(decoded).not.toBeNull()
    expect(Array.from(decoded!)).toEqual(Array.from(mask))

    // Remap (0, 0, 4x4) -> shifted crop (1, 1, 3x3) preserves overlapping selected pixels accurately
    const remapped = remapTilePixelMaskToRect(
      decoded!,
      { x: 0, y: 0, width: 4, height: 4 },
      { x: 1, y: 1, width: 3, height: 3 },
    )
    expect(remapped[0]).toBe(1) // (1,1)
    expect(remapped[4]).toBe(1) // (2,2)
    expect(remapped[8]).toBe(1) // (3,3)

    let doc = createDocument({ width: 16, height: 16 })
    doc = setDocumentTileset(doc, {
      id: 'ts_mask',
      name: 'Masked Atlas',
      tileWidth: 16,
      tileHeight: 16,
      tiles: [],
      slicingMode: 'grid',
      slicing: {
        tileWidth: 16,
        tileHeight: 16,
        offsetX: 1,
        offsetY: 2,
        spacingX: 2,
        spacingY: 3,
        marginTop: 4,
        marginRight: 5,
        marginBottom: 6,
        marginLeft: 7,
        skipEmpty: true,
      },
      definitions: [
        {
          id: 'tile_masked',
          name: 'MaskedTile',
          x: 2,
          y: 3,
          width: 4,
          height: 4,
          maskBase64: encoded,
        },
      ],
    })
    expect(validateDocument(doc)).toEqual([])

    const invalidMaskAndMargins = {
      ...doc,
      tilesets: {
        ts_mask: {
          ...doc.tilesets!.ts_mask!,
          slicing: {
            ...doc.tilesets!.ts_mask!.slicing!,
            marginLeft: -2,
          },
          definitions: [
            {
              ...doc.tilesets!.ts_mask!.definitions![0]!,
              maskBase64: '!!!invalid-base64!!!',
            },
          ],
        },
      },
    }
    const errCodes = validateDocument(invalidMaskAndMargins).map((issue) => issue.code)
    expect(errCodes).toContain('TILESET_SLICING_OFFSETS')
    expect(errCodes).toContain('TILESET_DEF_MASK')
  })
})


