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
  isFullTilePixelMask,
  remapTilePixelMaskToRect,
  removeTilesetFromDocument,
  removeTilesetSourceAssetInDocument,
  removeTilemapLayerInDocument,
  reorderTilemapLayerInDocument,
  resizeTilemapInDocument,
  resolveTilePlacementOffset,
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

  it('supports layer add/duplicate/reorder/update/remove and resize cropping', () => {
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

    doc = updateTilemapLayerInDocument(doc, added.layerId, { opacity: 50, locked: true, visible: false })
    expect(doc.tilemap!.layers[0]!.opacity).toBe(50)
    expect(doc.tilemap!.layers[0]!.locked).toBe(true)
    expect(doc.tilemap!.layers[0]!.visible).toBe(false)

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

  it('validates tilesetSources and source-referenced tilesets without altering Classic 2D layers', () => {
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
    doc = setDocumentTileset(doc, {
      id: 'ts_1',
      name: 'Dungeon 16',
      tileWidth: 16,
      tileHeight: 16,
      tiles: [],
      sourceAssetId: 'src_1',
      slicingMode: 'atlas',
      slicing: {
        tileWidth: 16,
        tileHeight: 16,
        offsetX: 0,
        offsetY: 0,
        spacingX: 0,
        spacingY: 0,
        skipEmpty: true,
      },
      definitions: [
        {
          id: 'tile_wall',
          name: 'Wall',
          x: 0,
          y: 0,
          width: 32,
          height: 48,
          anchor: 'bottom-center',
          collision: { solid: true, shape: 'full' },
          customData: { category: 'stone', cost: 2 },
        },
      ],
    })
    expect(validateDocument(doc)).toEqual([])
    expect(doc.rootLayerIds).toHaveLength(1)

    // Invalid anchor & slicingMode are caught by validator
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
            },
          ],
        },
      },
    }
    const codes = validateDocument(badDoc).map((i) => i.code)
    expect(codes).toContain('TILESET_SLICING_MODE')
    expect(codes).toContain('TILESET_DEF_ANCHOR')

    // Removing source does not crash validation (missing asset renders gracefully later)
    doc = removeTilesetSourceAssetInDocument(doc, 'src_1')
    expect(doc.tilesetSources).toBeUndefined()
    expect(validateDocument(doc)).toEqual([])

    doc = removeTilesetFromDocument(doc, 'ts_1')
    expect(doc.tilesets).toBeUndefined()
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

