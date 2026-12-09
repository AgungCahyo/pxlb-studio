import { describe, expect, it } from 'vitest'
import {
  addLayer,
  addTilemapLayerInDocument,
  applyTilemapCellEditsInDocument,
  createDocument,
  createEmptyTilemapData,
  getTilemapCellFromLayer,
  removeTilesetSourceAssetInDocument,
  setDocumentTilemap,
  transformTilemapCell,
  type TilemapCell,
} from '@pxlb/document'
import { decodePngRgbaBytes } from '../formats'
import { decodePxBinary, encodePxBinary } from '../pxFormat'
import { deserializeDocument, serializeDocument } from '../persistence'
import { ensureTilesetForTilemapLayer } from '../tileset'
import {
  buildTilemapExportJson,
  computeTileRectPlacements,
  copyTilemapSelection,
  createTilesetFromClassic2D,
  createTilesetFromRgbaSource,
  createTilesetsFromRgbaSources,
  deleteTileDefinitionInDocument,
  deleteTilemapSelection,
  duplicateTileDefinitionInDocument,
  exportTilemapPngBytes,
  exportTilesetSheetAndMetadata,
  floodFillTilemapLayer,
  moveTilemapSelection,
  pasteTilemapBlock,
  renameTilesetInDocument,
  reorderTilesetDefinitionsInDocument,
  renderTilemapCompositeRgba,
  resliceTilesetInDocument,
  stepTileCellsBresenham,
  transformTilemapSelection,
  updateTileDefinitionInTileset,
} from './tilemapEngine'
import { resolveTileRgba } from './tileBitmapCache'

function makeTestSheetRgba(width = 32, height = 16): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4)
  // Left 16x16 tile: directional asymmetric marker (top-left pixel red, rest blue)
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const off = (y * width + x) * 4
      if (x === 0 && y === 0) {
        rgba[off] = 255
        rgba[off + 1] = 0
        rgba[off + 2] = 0
        rgba[off + 3] = 255
      } else {
        rgba[off] = 0
        rgba[off + 1] = 120
        rgba[off + 2] = 255
        rgba[off + 3] = 255
      }
    }
  }
  // Right 16x16 tile: green
  for (let y = 0; y < 16; y += 1) {
    for (let x = 16; x < 32; x += 1) {
      const off = (y * width + x) * 4
      rgba[off] = 30
      rgba[off + 1] = 200
      rgba[off + 2] = 70
      rgba[off + 3] = 255
    }
  }
  return rgba
}

describe('tilemapEngine & source-referenced tileset pipeline', () => {
  it('slices source image without duplicating pixels per tile and preserves definitions on reslice', () => {
    let doc = createDocument({ width: 32, height: 32 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Overworld',
      sourceName: 'overworld.png',
      rgba: makeTestSheetRgba(32, 16),
      width: 32,
      height: 16,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: true },
    })
    doc = created.document
    expect(created.tileset.tiles).toHaveLength(0) // zero per-tile pixel duplication
    expect(created.tileset.definitions).toHaveLength(2)
    expect(Object.keys(doc.tilesetSources ?? {})).toHaveLength(1)

    const firstId = created.tileset.definitions![0]!.id
    doc = updateTileDefinitionInTileset(doc, created.tileset.id, firstId, {
      name: 'WaterCorner',
      collision: { solid: true, shape: 'full' },
      customData: { slippery: false },
    })
    // Re-slicing with same cell size preserves tile ID & metadata!
    doc = resliceTilesetInDocument(doc, created.tileset.id, { tileWidth: 16, tileHeight: 16 })
    const preserved = doc.tilesets![created.tileset.id]!.definitions!.find((d) => d.id === firstId)
    expect(preserved?.name).toBe('WaterCorner')
    expect(preserved?.collision?.solid).toBe(true)

    // Rename, duplicate, reorder, delete definition
    doc = renameTilesetInDocument(doc, created.tileset.id, 'Overworld v2')
    expect(doc.tilesets![created.tileset.id]!.name).toBe('Overworld v2')
    const dup = duplicateTileDefinitionInDocument(doc, created.tileset.id, firstId)
    doc = dup.document
    expect(doc.tilesets![created.tileset.id]!.definitions).toHaveLength(3)
    doc = reorderTilesetDefinitionsInDocument(doc, created.tileset.id, 0, 2)
    expect(doc.tilesets![created.tileset.id]!.definitions![2]!.id).toBe(firstId)
    doc = deleteTileDefinitionInDocument(doc, created.tileset.id, dup.duplicatedTileId!)
    expect(doc.tilesets![created.tileset.id]!.definitions).toHaveLength(2)

    const exportedSheet = exportTilesetSheetAndMetadata(doc, created.tileset.id, 2)
    expect(exportedSheet).not.toBeNull()
    const pngDecoded = decodePngRgbaBytes(exportedSheet!.pngBytes)
    expect(pngDecoded.width).toBe(64)
    expect(pngDecoded.height).toBe(32)
    expect(exportedSheet!.jsonText).toContain('WaterCorner')
  })

  it('extracts Classic 2D canvas into a source-referenced tileset without altering 2D layers', () => {
    const doc = createDocument({ width: 16, height: 16, colorMode: 'rgba8' })
    const created = createTilesetFromClassic2D(doc, {
      mode: 'composite',
      slicing: { tileWidth: 8, tileHeight: 8, skipEmpty: false },
      name: 'FromCanvas',
    })
    expect(created.tileset.name).toBe('FromCanvas')
    expect(created.tileset.definitions).toHaveLength(4)
  })

  it('resolves D4 pixel transforms accurately and renders graceful missing-asset placeholders', () => {
    let doc = createDocument({ width: 16, height: 16 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Markers',
      sourceName: 'markers.png',
      rgba: makeTestSheetRgba(32, 16),
      width: 32,
      height: 16,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: true },
    })
    doc = created.document
    const tileId = created.tileset.definitions![0]!.id

    // Identity: top-left pixel is red (0, 0)
    const idPx = resolveTileRgba(doc, created.tileset.id, tileId, false, false, 0)
    expect(idPx.missing).toBe(false)
    expect(idPx.pixels[0]).toBe(255)
    expect(idPx.pixels[2]).toBe(0)

    // Flip H: top-right pixel is red (15, 0)
    const fhPx = resolveTileRgba(doc, created.tileset.id, tileId, true, false, 0)
    const trOff = (0 * 16 + 15) * 4
    expect(fhPx.pixels[trOff]).toBe(255)
    expect(fhPx.pixels[trOff + 2]).toBe(0)

    // Rotate 90 CW: (0, 0) -> (15, 0)
    const r90Px = resolveTileRgba(doc, created.tileset.id, tileId, false, false, 90)
    expect(r90Px.pixels[trOff]).toBe(255)

    // Missing source renders fallback cleanly instead of throwing
    const missingDoc = removeTilesetSourceAssetInDocument(doc, created.source.id)
    const fallbackPx = resolveTileRgba(missingDoc, created.tileset.id, tileId, false, false, 0)
    expect(fallbackPx.missing).toBe(true)
    expect(fallbackPx.width).toBe(16)
    expect(fallbackPx.height).toBe(16)
  })

  it('supports Bresenham paint, rect fill, flood fill, copy/cut/paste/move/transform, and PNG+JSON export', () => {
    let doc = createDocument({ width: 16, height: 16 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Terrain',
      sourceName: 'terrain.png',
      rgba: makeTestSheetRgba(32, 16),
      width: 32,
      height: 16,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: true },
    })
    doc = created.document
    const tsId = created.tileset.id
    const t0 = created.tileset.definitions![0]!.id
    const t1 = created.tileset.definitions![1]!.id
    const tm = createEmptyTilemapData({ columns: 8, rows: 6, tileWidth: 16, tileHeight: 16, activeTilesetId: tsId })
    doc = setDocumentTilemap(doc, tm)
    const layerId = tm.activeLayerId

    const cell0: TilemapCell = { tilesetId: tsId, tileId: t0, flipX: false, flipY: false, rotation: 0 }
    const cell1: TilemapCell = { tilesetId: tsId, tileId: t1, flipX: false, flipY: false, rotation: 0 }

    // Bresenham stroke from (0,0) to (3,3)
    const linePts = stepTileCellsBresenham(0, 0, 3, 3)
    expect(linePts).toHaveLength(4)
    doc = applyTilemapCellEditsInDocument(
      doc,
      layerId,
      linePts.map((pt) => ({ ...pt, cell: cell0 })),
    )

    // Rect fill bottom row
    doc = applyTilemapCellEditsInDocument(
      doc,
      layerId,
      computeTileRectPlacements(0, 5, 7, 5, 8, 6, cell1),
    )

    // Flood fill corner empty region near (0, 1)
    doc = floodFillTilemapLayer(doc, layerId, 0, 1, cell1)
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 0, 2)).toEqual(cell1)

    // Selection copy/paste/move/transform
    const clip = copyTilemapSelection(doc, layerId, { col: 0, row: 0, width: 2, height: 2 })
    expect(clip).not.toBeNull()
    const pasted = pasteTilemapBlock(doc, layerId, clip!, 4, 0)
    doc = pasted.document
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 4, 0)).toEqual(cell0)

    const rotatedSel = transformTilemapSelection(doc, layerId, { col: 4, row: 0, width: 2, height: 2 }, 'rotate-cw')
    doc = rotatedSel.document
    // Original (0,0) relative inside 2x2 rotated CW moves to (1,0) -> (5,0) with rotation=90
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 5, 0)).toEqual(
      transformTilemapCell(cell0, 'rotate-cw'),
    )

    const moved = moveTilemapSelection(doc, layerId, { col: 4, row: 0, width: 2, height: 2 }, 5, 2)
    doc = moved.document
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 6, 2)).toEqual(
      transformTilemapCell(cell0, 'rotate-cw'),
    )
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 5, 0)).toBeNull()

    doc = deleteTilemapSelection(doc, layerId, { col: 5, row: 2, width: 2, height: 2 })
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 6, 2)).toBeNull()

    // Second layer + composite PNG & JSON export
    const layer2 = addTilemapLayerInDocument(doc, { name: 'Decals' })
    doc = layer2.document
    doc = applyTilemapCellEditsInDocument(doc, layer2.layerId, [{ col: 0, row: 0, cell: cell1 }])

    const comp = renderTilemapCompositeRgba(doc)
    expect(comp.width).toBe(8 * 16)
    expect(comp.height).toBe(6 * 16)
    // Top-left layer2 green overwrites layer1 red at (0,0)
    expect(comp.pixels[0]).toBe(30)
    expect(comp.pixels[1]).toBe(200)

    const png1x = exportTilemapPngBytes(doc, 1)
    const pngDecoded = decodePngRgbaBytes(png1x)
    expect(pngDecoded.width).toBe(128)
    expect(pngDecoded.height).toBe(96)

    const png2x = exportTilemapPngBytes(doc, 2)
    const png2Decoded = decodePngRgbaBytes(png2x)
    expect(png2Decoded.width).toBe(256)
    expect(png2Decoded.height).toBe(192)

    const jsonText = buildTilemapExportJson(doc)
    const parsedJson = JSON.parse(jsonText) as {
      format: string
      layers: unknown[]
      tilesets: unknown[]
    }
    expect(parsedJson.format).toBe('pxlb-tilemap')
    expect(parsedJson.layers).toHaveLength(2)
    expect(parsedJson.tilesets).toHaveLength(1)
  })

  it('round-trips source-referenced tilesets and isolated tilemap cleanly through .pxlb.json and .px binary', () => {
    let doc = createDocument({ width: 32, height: 32, colorMode: 'rgba8' })
    // Also include a Classic 2D tilemap layer to prove full coexistence
    doc = addLayer(doc, {
      kind: 'tilemap',
      name: 'ClassicTiles',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const classicLayerId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = ensureTilesetForTilemapLayer(doc, classicLayerId).document

    const tsRes = createTilesetFromRgbaSource(doc, {
      name: 'ModernSheet',
      sourceName: 'sheet.png',
      rgba: makeTestSheetRgba(32, 16),
      width: 32,
      height: 16,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: true },
    })
    doc = tsRes.document
    const tm = createEmptyTilemapData({
      columns: 12,
      rows: 10,
      tileWidth: 16,
      tileHeight: 16,
      activeTilesetId: tsRes.tileset.id,
    })
    doc = setDocumentTilemap(doc, tm)
    doc = applyTilemapCellEditsInDocument(doc, tm.activeLayerId, [
      {
        col: 2,
        row: 3,
        cell: {
          tilesetId: tsRes.tileset.id,
          tileId: tsRes.tileset.definitions![0]!.id,
          flipX: true,
          flipY: false,
          rotation: 90,
        },
      },
    ])

    // .pxlb.json round-trip
    const jsonRoundTrip = deserializeDocument(serializeDocument(doc))
    expect(jsonRoundTrip).not.toBeNull()
    expect(Object.keys(jsonRoundTrip!.tilesetSources ?? {})).toEqual(Object.keys(doc.tilesetSources ?? {}))
    expect(jsonRoundTrip!.tilemap?.columns).toBe(12)
    expect(
      getTilemapCellFromLayer(jsonRoundTrip!.tilemap!.layers[0]!, 2, 3),
    ).toEqual({
      tilesetId: tsRes.tileset.id,
      tileId: tsRes.tileset.definitions![0]!.id,
      flipX: true,
      flipY: false,
      rotation: 90,
    })

    // .px binary round-trip via PXTM chunk
    const pxBytes = encodePxBinary(doc)
    const pxDecoded = decodePxBinary(pxBytes, 'Roundtrip')
    expect(Object.keys(pxDecoded.tilesetSources ?? {})).toEqual(Object.keys(doc.tilesetSources ?? {}))
    expect(pxDecoded.tilesets?.[tsRes.tileset.id]?.definitions).toHaveLength(2)
    expect(pxDecoded.tilemap?.columns).toBe(12)
    expect(
      getTilemapCellFromLayer(pxDecoded.tilemap!.layers[0]!, 2, 3),
    ).toEqual({
      tilesetId: tsRes.tileset.id,
      tileId: tsRes.tileset.definitions![0]!.id,
      flipX: true,
      flipY: false,
      rotation: 90,
    })
  })

  it('batch-imports multiple spritesheet images as separate tilesets in one document update', () => {
    const doc = createDocument({ width: 32, height: 32 })
    const batch = createTilesetsFromRgbaSources(
      doc,
      [
        {
          name: 'Forest',
          sourceName: 'forest.png',
          rgba: makeTestSheetRgba(32, 16),
          width: 32,
          height: 16,
        },
        {
          name: 'Dungeon',
          sourceName: 'dungeon.png',
          rgba: makeTestSheetRgba(32, 16),
          width: 32,
          height: 16,
        },
      ],
      { slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: true } },
    )

    expect(batch.tilesets).toHaveLength(2)
    expect(batch.tilesets[0]!.name).toBe('Forest')
    expect(batch.tilesets[1]!.name).toBe('Dungeon')
    expect(batch.tilesets[0]!.id).not.toBe(batch.tilesets[1]!.id)
    expect(batch.totalTiles).toBe(4)
    expect(Object.keys(batch.document.tilesets ?? {})).toHaveLength(2)
  })
})
