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
  addManualTileDefinitionInDocument,
  applyAutoDetectedObjectsInDocument,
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
  mergeTileDefinitionsInDocument,
  moveTilemapSelection,
  pasteTilemapBlock,
  renameTilesetInDocument,
  reorderTilesetDefinitionsInDocument,
  renderTilemapCompositeRgba,
  resliceTilesetInDocument,
  setTilesetSlicingModeInDocument,
  setTilesetTransparentColorInDocument,
  splitTileDefinitionAtAxisInDocument,
  splitTileDefinitionByIslandsInDocument,
  stepTileCellsBresenham,
  subdivideTileDefinitionGridInDocument,
  transformTilemapSelection,
  trimTileDefinitionsInDocument,
  updateTileDefinitionInTileset,
} from './tilemapEngine'
import {
  detectObjectBoundsAtPoint,
  detectOpaqueObjectBounds,
  trimRectToOpaquePixels,
} from './atlasSlicer'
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

  it('auto-detects irregular atlas objects with uneven gaps, transparent keys, proximity merge, and magic pick', () => {
    const w = 64
    const h = 64
    const rgba = new Uint8ClampedArray(w * h * 4)
    // Paint background color key (#ff00ff)
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 255
      rgba[i + 1] = 0
      rgba[i + 2] = 255
      rgba[i + 3] = 255
    }
    const paintRect = (rx: number, ry: number, rw: number, rh: number, r: number, g: number, b: number) => {
      for (let y = ry; y < ry + rh; y += 1) {
        for (let x = rx; x < rx + rw; x += 1) {
          const off = (y * w + x) * 4
          rgba[off] = r
          rgba[off + 1] = g
          rgba[off + 2] = b
          rgba[off + 3] = 255
        }
      }
    }
    // Small irregular rock (10x12) at (3, 5)
    paintRect(3, 5, 10, 12, 120, 120, 130)
    // Tall 2-part tree (crown + 2px gap + trunk) spanning 24x36 at (20, 4)
    paintRect(20, 4, 24, 18, 40, 180, 70)
    paintRect(28, 24, 8, 16, 140, 90, 40)
    // Tiny 1x1 speck noise at (2, 50)
    paintRect(2, 50, 1, 1, 255, 255, 255)
    // Hollow frame (50, 44, 12x12) with inner floating dot at (55, 49, 2x2) -> nested overlap merges into 1!
    paintRect(50, 44, 12, 2, 200, 180, 60)
    paintRect(50, 54, 12, 2, 200, 180, 60)
    paintRect(50, 44, 2, 12, 200, 180, 60)
    paintRect(60, 44, 2, 12, 200, 180, 60)
    paintRect(55, 49, 2, 2, 250, 100, 100)

    // Without mergeGapPx: rock, crown, trunk, speck, hollow+nested = 5
    const rawBoxes = detectOpaqueObjectBounds(rgba, w, h, {
      transparentColor: '#ff00ff',
      mergeGapPx: 0,
      minSize: 1,
    })
    expect(rawBoxes).toHaveLength(5)
    expect(rawBoxes[0]).toEqual({ x: 3, y: 5, width: 10, height: 12 })

    // With mergeGapPx=2 & minSize=4: tree merges into single 24x36 box, speck filtered out -> 3 objects!
    const grouped = detectOpaqueObjectBounds(rgba, w, h, {
      transparentColor: '#ff00ff',
      mergeGapPx: 2,
      minSize: 4,
    })
    expect(grouped).toEqual([
      { x: 3, y: 5, width: 10, height: 12 },
      { x: 20, y: 4, width: 24, height: 36 },
      { x: 50, y: 44, width: 12, height: 12 },
    ])

    // Magic pick near trunk with mergeGapPx=2 picks whole 24x36 tree
    const pickedTree = detectObjectBoundsAtPoint(rgba, w, h, 31, 30, {
      transparentColor: '#ff00ff',
      mergeGapPx: 2,
    })
    expect(pickedTree).toEqual({ x: 20, y: 4, width: 24, height: 36 })

    // Trim trims padding cleanly
    expect(
      trimRectToOpaquePixels(rgba, w, h, { x: 0, y: 0, width: 16, height: 20 }, { transparentColor: '#ff00ff' }),
    ).toEqual({ x: 3, y: 5, width: 10, height: 12 })
  })

  it('supports manual atlas CRUD, metadata preservation, unclipped oversized rendering, and .px persistence', () => {
    const w = 64
    const h = 64
    const rgba = new Uint8ClampedArray(w * h * 4)
    const fill = (rx: number, ry: number, rw: number, rh: number, r: number, g: number, b: number) => {
      for (let y = ry; y < ry + rh; y += 1) {
        for (let x = rx; x < rx + rw; x += 1) {
          const off = (y * w + x) * 4
          rgba[off] = r
          rgba[off + 1] = g
          rgba[off + 2] = b
          rgba[off + 3] = 255
        }
      }
    }
    // 10x12 red rock at (2, 2)
    fill(2, 2, 10, 12, 220, 60, 60)
    // Tall 24x36 green tree at (20, 4): canopy (y=4..25), 2px gap (y=26..27), trunk (y=28..39)
    fill(20, 4, 24, 22, 40, 210, 80)
    fill(28, 28, 8, 12, 130, 80, 40)

    let doc = createDocument({ width: 16, height: 16 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'PropsAtlas',
      sourceName: 'props.png',
      rgba,
      width: w,
      height: h,
      slicingMode: 'atlas',
      autoDetectOptions: { mergeGapPx: 2 },
    })
    doc = created.document
    expect(created.tileset.slicingMode).toBe('atlas')
    expect(created.tileset.definitions).toHaveLength(2)

    const rockId = created.tileset.definitions![0]!.id
    const treeId = created.tileset.definitions![1]!.id
    expect(created.tileset.definitions![1]).toMatchObject({ x: 20, y: 4, width: 24, height: 36 })

    // Add oversized padded box with trimToContent=true -> snaps tightly to 24x36
    const addedTrim = addManualTileDefinitionInDocument(
      doc,
      created.tileset.id,
      { x: 18, y: 2, width: 28, height: 42 },
      { name: 'TreeTrimmed', trimToContent: true },
    )
    doc = addedTrim.document
    expect(addedTrim.tileId).toBeTruthy()
    const trimmedDef = doc.tilesets![created.tileset.id]!.definitions!.find((d) => d.id === addedTrim.tileId)!
    expect({ x: trimmedDef.x, y: trimmedDef.y, width: trimmedDef.width, height: trimmedDef.height }).toEqual({
      x: 20,
      y: 4,
      width: 24,
      height: 36,
    })

    // Split tree by islands (crown + trunk = 2 boxes), then merge them back into 1 while keeping metadata
    doc = updateTileDefinitionInTileset(doc, created.tileset.id, treeId, {
      name: 'AncientTree',
      collision: { solid: true, shape: 'full' },
      anchor: 'bottom-left',
    })
    const splitRes = splitTileDefinitionByIslandsInDocument(doc, created.tileset.id, treeId, { mergeGapPx: 0 })
    doc = splitRes.document
    expect(splitRes.createdTileIds).toHaveLength(2)
    const mergedRes = mergeTileDefinitionsInDocument(doc, created.tileset.id, splitRes.createdTileIds)
    doc = mergedRes.document
    const mergedTree = doc.tilesets![created.tileset.id]!.definitions!.find((d) => d.id === mergedRes.mergedTileId)!
    expect({ x: mergedTree.x, y: mergedTree.y, width: mergedTree.width, height: mergedTree.height }).toEqual({
      x: 20,
      y: 4,
      width: 24,
      height: 36,
    })
    expect(mergedTree.collision?.solid).toBe(true)

    // Trim & append auto-detect
    doc = updateTileDefinitionInTileset(doc, created.tileset.id, rockId, { x: 0, y: 0, width: 16, height: 16 })
    doc = trimTileDefinitionsInDocument(doc, created.tileset.id, [rockId])
    const trimmedRock = doc.tilesets![created.tileset.id]!.definitions!.find((d) => d.id === rockId)!
    expect({ x: trimmedRock.x, y: trimmedRock.y, width: trimmedRock.width, height: trimmedRock.height }).toEqual({
      x: 2,
      y: 2,
      width: 10,
      height: 12,
    })
    doc = applyAutoDetectedObjectsInDocument(doc, created.tileset.id, { replace: false })
    doc = setTilesetSlicingModeInDocument(doc, created.tileset.id, 'atlas')

    // Paint 24x36 tree onto cell (1, 3) of a 16x16 map with bottom-left anchor:
    // Base cell (1, 3) is at px (16, 48)..(31, 63), so tree top extends UP to y = 48 + (16 - 36) = 28 (row 1!) and RIGHT to x = 39!
    const tm = createEmptyTilemapData({
      columns: 6,
      rows: 5,
      tileWidth: 16,
      tileHeight: 16,
      activeTilesetId: created.tileset.id,
    })
    doc = setDocumentTilemap(doc, tm)
    doc = applyTilemapCellEditsInDocument(doc, tm.activeLayerId, [
      {
        col: 1,
        row: 3,
        cell: {
          tilesetId: created.tileset.id,
          tileId: mergedTree.id,
          flipX: false,
          flipY: false,
          rotation: 0,
        },
      },
    ])

    const comp = renderTilemapCompositeRgba(doc)
    // Crown pixel at (36, 30) -> x = 36 > 31 (right overhang) and y = 30 < 48 (upward overhang!)
    const overOff = (30 * comp.width + 36) * 4
    expect(comp.pixels[overOff]).toBe(40)
    expect(comp.pixels[overOff + 1]).toBe(210)
    expect(comp.pixels[overOff + 2]).toBe(80)
    expect(comp.pixels[overOff + 3]).toBe(255)

    // .px binary round-trip preserves slicingMode='atlas', arbitrary WxH definitions, and anchor
    const pxDecoded = decodePxBinary(encodePxBinary(doc), 'AtlasRoundtrip')
    const decodedTs = pxDecoded.tilesets?.[created.tileset.id]
    expect(decodedTs?.slicingMode).toBe('atlas')
    const decodedTree = decodedTs?.definitions?.find((d) => d.id === mergedTree.id)
    expect(decodedTree).toMatchObject({ x: 20, y: 4, width: 24, height: 36, anchor: 'bottom-left' })
  })

  it('handles opaque/noisy backgrounds, interlocking sprites, color-match pick, and manual touching splits', () => {
    const w = 64
    const h = 48
    const rgba = new Uint8ClampedArray(w * h * 4)
    // Paint opaque slightly noisy off-white background (#f4f4f4 .. #f8f8f8)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const off = (y * w + x) * 4
        const v = (x + y) % 2 === 0 ? 244 : 248
        rgba[off] = v
        rgba[off + 1] = v
        rgba[off + 2] = v
        rgba[off + 3] = 255
      }
    }
    const fill = (rx: number, ry: number, rw: number, rh: number, r: number, g: number, b: number) => {
      for (let y = ry; y < ry + rh; y += 1) {
        for (let x = rx; x < rx + rw; x += 1) {
          const off = (y * w + x) * 4
          rgba[off] = r
          rgba[off + 1] = g
          rgba[off + 2] = b
          rgba[off + 3] = 255
        }
      }
    }

    // 1. Sprite with matching white interior highlight inside dark outline (2, 2, 10x10)
    fill(2, 2, 10, 10, 32, 36, 48)
    fill(5, 5, 4, 4, 246, 246, 246) // matches background color!

    // 2. Interlocking L-shapes with overlapping AABBs at 0px gap:
    // Upper-left L (16..27, 2..13) and lower-right L (22..31, 8..17) do NOT touch directly
    fill(16, 2, 12, 4, 220, 70, 70)
    fill(16, 2, 4, 12, 220, 70, 70)
    fill(28, 8, 4, 10, 60, 140, 230)
    fill(22, 14, 10, 4, 60, 140, 230)

    // 3. Touching 0px-gap colored blocks side-by-side at (4, 22, 24x12): left red 12x12 + right green 12x12
    fill(4, 22, 12, 12, 210, 50, 50)
    fill(16, 22, 12, 12, 50, 190, 90)

    // autoBgFromBorder + colorTolerance detects exterior noisy off-white cleanly without splitting interior highlight,
    // AND mergeGapPx=0 keeps the interlocking L-shapes as 2 distinct bounding boxes!
    const detected = detectOpaqueObjectBounds(rgba, w, h, {
      autoBgFromBorder: true,
      colorTolerance: 6,
      mergeGapPx: 0,
      minSize: 2,
    })
    expect(detected).toEqual([
      { x: 2, y: 2, width: 10, height: 10 },
      { x: 16, y: 2, width: 12, height: 12 },
      { x: 22, y: 8, width: 10, height: 10 },
      { x: 4, y: 22, width: 24, height: 12 },
    ])

    // Auto-Pick color-match mode isolates the touching green block (12x12) inside the 24x12 touching cluster!
    const colorPicked = detectObjectBoundsAtPoint(rgba, w, h, 20, 28, {
      mode: 'color-match',
      colorTolerance: 8,
      autoBgFromBorder: true,
    })
    expect(colorPicked).toEqual({ x: 16, y: 22, width: 12, height: 12 })

    let doc = createDocument({ width: 16, height: 16 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'DenseAtlas',
      sourceName: 'dense.png',
      rgba,
      width: w,
      height: h,
      slicingMode: 'atlas',
      autoDetectOptions: { autoBgFromBorder: true, colorTolerance: 6, mergeGapPx: 0 },
    })
    doc = created.document
    const tsId = created.tileset.id
    expect(created.tileset.definitions).toHaveLength(4)

    // Empty-region trim guard returns null tileId when trimToContent is true over pure background
    const emptyTrimmed = addManualTileDefinitionInDocument(
      doc,
      tsId,
      { x: 48, y: 34, width: 10, height: 10 },
      { trimToContent: true, autoBgFromBorder: true, colorTolerance: 6 },
    )
    expect(emptyTrimmed.tileId).toBeNull()

    // While trimToContent=false keeps exact manual bounds on background/custom region
    const rawManual = addManualTileDefinitionInDocument(
      doc,
      tsId,
      { x: 48, y: 34, width: 10, height: 10 },
      { trimToContent: false },
    )
    expect(rawManual.tileId).toBeTruthy()
    doc = rawManual.document

    // Persist transparent key via setTilesetTransparentColorInDocument
    doc = setTilesetTransparentColorInDocument(doc, tsId, '#f6f6f6')
    expect(doc.tilesets![tsId]!.transparentColor).toBe('#f6f6f6')

    // Split touching 24x12 block vertically -> two 12x12 tiles
    const touchingDef = doc.tilesets![tsId]!.definitions!.find(
      (d) => d.x === 4 && d.y === 22 && d.width === 24 && d.height === 12,
    )!
    const splitV = splitTileDefinitionAtAxisInDocument(doc, tsId, touchingDef.id, 'x')
    doc = splitV.document
    expect(splitV.createdTileIds).toHaveLength(2)
    const leftHalf = doc.tilesets![tsId]!.definitions!.find((d) => d.id === splitV.createdTileIds[0])!
    const rightHalf = doc.tilesets![tsId]!.definitions!.find((d) => d.id === splitV.createdTileIds[1])!
    expect({ x: leftHalf.x, y: leftHalf.y, width: leftHalf.width, height: leftHalf.height }).toEqual({
      x: 4,
      y: 22,
      width: 12,
      height: 12,
    })
    expect({ x: rightHalf.x, y: rightHalf.y, width: rightHalf.width, height: rightHalf.height }).toEqual({
      x: 16,
      y: 22,
      width: 12,
      height: 12,
    })

    // Split horizontally then sub-slice 2x2 grid
    const splitH = splitTileDefinitionAtAxisInDocument(doc, tsId, leftHalf.id, 'y')
    doc = splitH.document
    expect(splitH.createdTileIds).toHaveLength(2)
    const topQuarter = doc.tilesets![tsId]!.definitions!.find((d) => d.id === splitH.createdTileIds[0])!
    expect(topQuarter.height).toBe(6)

    const subgrid = subdivideTileDefinitionGridInDocument(doc, tsId, rightHalf.id, 2, 2, { trimToContent: false })
    doc = subgrid.document
    expect(subgrid.createdTileIds).toHaveLength(4)
    const sub0 = doc.tilesets![tsId]!.definitions!.find((d) => d.id === subgrid.createdTileIds[0])!
    expect({ x: sub0.x, y: sub0.y, width: sub0.width, height: sub0.height }).toEqual({
      x: 16,
      y: 22,
      width: 6,
      height: 6,
    })

    // Verify interior highlight pixel on first sprite stays opaque (was not knocked out by edge-only flood fill)
    const spriteWithHighlight = doc.tilesets![tsId]!.definitions![0]!
    const spriteRgba = resolveTileRgba(doc, tsId, spriteWithHighlight.id)!
    // Wait: setTilesetTransparentColorInDocument set exact #f6f6f6 above; test resolveTileRgba when key is cleared back to null
    doc = setTilesetTransparentColorInDocument(doc, tsId, null)
    const spriteRgbaNoKey = resolveTileRgba(doc, tsId, spriteWithHighlight.id)!
    const centerOff = (4 * spriteWithHighlight.width + 4) * 4
    expect(spriteRgba.pixels[centerOff + 3]).toBe(0)
    expect(spriteRgbaNoKey.pixels[centerOff]).toBe(246)
    expect(spriteRgbaNoKey.pixels[centerOff + 3]).toBe(255)

    // Non-destructive re-detect inside a single bounding region covering the two interlocking L-shapes
    const mergedL = mergeTileDefinitionsInDocument(doc, tsId, [
      doc.tilesets![tsId]!.definitions![1]!.id,
      doc.tilesets![tsId]!.definitions![2]!.id,
    ])
    doc = mergedL.document
    const countBeforeRedetect = doc.tilesets![tsId]!.definitions!.length
    doc = applyAutoDetectedObjectsInDocument(doc, tsId, {
      targetTileIdToReplace: mergedL.mergedTileId!,
      autoBgFromBorder: true,
      colorTolerance: 6,
      mergeGapPx: 0,
      minSize: 2,
    })
    expect(doc.tilesets![tsId]!.definitions!.length).toBe(countBeforeRedetect + 1)
  })
})
