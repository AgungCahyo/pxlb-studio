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
import { decodeTilePixelMask } from '@pxlb/document'
import { decodePngRgbaBytes, encodeRgbaPngBytes } from '../formats'
import { decodePxBinary, encodePxBinary } from '../pxFormat'
import { deserializeDocument, serializeDocument } from '../persistence'
import { ensureTilesetForTilemapLayer } from '../tileset'
import { decodeTilesetImageFileToRgba } from '../components/workspace/TilesetSlicerDrawer'
import {
  addManualTileDefinitionInDocument,
  applyAtlasSelectionMaskInDocument,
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
  buildLassoSelectionMask,
  detectObjectBoundsAtPoint,
  detectObjectSelectionAtPoint,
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

  it('slices 16x16 & 32x32 grids with asymmetric 4-side margins, spacing, and offsets at exact coordinates without bleed', () => {
    // Sheet size: left margin 3 + offsetX 1 = 4, right margin 5, top margin 2 + offsetY 1 = 3, bottom margin 4
    // Two 16x16 tiles horizontally separated by spacingX=2 -> width = 4 + 16 + 2 + 16 + 5 = 43
    // Two 16x16 tiles vertically separated by spacingY=3 -> height = 3 + 16 + 3 + 16 + 4 = 42
    const w = 43
    const h = 42
    const rgba = new Uint8ClampedArray(w * h * 4)
    // Paint every margin and spacing pixel bright magenta (255, 0, 255, 255) so ANY bleed is caught immediately
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 255
      rgba[i + 1] = 0
      rgba[i + 2] = 255
      rgba[i + 3] = 255
    }
    const paintTile = (ox: number, oy: number, r: number, g: number, b: number) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const off = ((oy + y) * w + (ox + x)) * 4
          // Unique per-pixel gradient to guarantee zero scaling or interpolation drift
          rgba[off] = (r + x) & 0xff
          rgba[off + 1] = (g + y) & 0xff
          rgba[off + 2] = b
          rgba[off + 3] = 255
        }
      }
    }
    paintTile(4, 3, 20, 40, 200)
    paintTile(22, 3, 60, 120, 40)
    paintTile(4, 22, 180, 30, 80)
    paintTile(22, 22, 10, 190, 170)

    let doc = createDocument({ width: 32, height: 32 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'FourSideMargins',
      sourceName: 'margins.png',
      rgba,
      width: w,
      height: h,
      slicing: {
        tileWidth: 16,
        tileHeight: 16,
        marginTop: 2,
        marginRight: 5,
        marginBottom: 4,
        marginLeft: 3,
        offsetX: 1,
        offsetY: 1,
        spacingX: 2,
        spacingY: 3,
        skipEmpty: true,
      },
    })
    doc = created.document
    const defs = created.tileset.definitions!
    expect(defs).toHaveLength(4)
    expect(defs.map((d) => [d.x, d.y, d.width, d.height])).toEqual([
      [4, 3, 16, 16],
      [22, 3, 16, 16],
      [4, 22, 16, 16],
      [22, 22, 16, 16],
    ])

    // Every extracted pixel matches source coordinate identically with zero magenta margin/spacing pixels
    for (const def of defs) {
      const resolved = resolveTileRgba(doc, created.tileset.id, def.id)
      expect(resolved.missing).toBe(false)
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const tileOff = (y * 16 + x) * 4
          const srcOff = ((def.y + y) * w + (def.x + x)) * 4
          expect(resolved.pixels[tileOff]).toBe(rgba[srcOff])
          expect(resolved.pixels[tileOff + 1]).toBe(rgba[srcOff + 1])
          expect(resolved.pixels[tileOff + 2]).toBe(rgba[srcOff + 2])
          expect(resolved.pixels[tileOff + 3]).toBe(255)
        }
      }
    }

    // Also verify 32x32 uniform reslice extracts exact 32x32 pixels
    const sheet32 = new Uint8ClampedArray(64 * 32 * 4)
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const off = (y * 64 + x) * 4
        sheet32[off] = x < 32 ? 11 + x : 200
        sheet32[off + 1] = 22 + y
        sheet32[off + 2] = 99
        sheet32[off + 3] = 255
      }
    }
    const ts32 = createTilesetFromRgbaSource(doc, {
      name: 'Grid32',
      sourceName: 'grid32.png',
      rgba: sheet32,
      width: 64,
      height: 32,
      slicing: { tileWidth: 32, tileHeight: 32, skipEmpty: true },
    })
    expect(ts32.tileset.definitions).toHaveLength(2)
    const first32 = resolveTileRgba(ts32.document, ts32.tileset.id, ts32.tileset.definitions![0]!.id)
    expect(first32.width).toBe(32)
    expect(first32.height).toBe(32)
    expect(first32.pixels[(5 * 32 + 9) * 4]).toBe(11 + 9)
    expect(first32.pixels[(5 * 32 + 9) * 4 + 1]).toBe(22 + 5)
  })

  it('decodes and exports semi-transparent PNG pixels losslessly without premultiplication drift', async () => {
    const w = 16
    const h = 16
    const rgba = new Uint8ClampedArray(w * h * 4)
    // Distinct semi-transparent pixel at (4, 5) and fully opaque marker at (0, 0)
    rgba[0] = 240
    rgba[1] = 40
    rgba[2] = 80
    rgba[3] = 255
    const semiOff = (5 * w + 4) * 4
    rgba[semiOff] = 17
    rgba[semiOff + 1] = 193
    rgba[semiOff + 2] = 240
    rgba[semiOff + 3] = 128

    const pngBytes = encodeRgbaPngBytes(rgba, w, h)
    const mockFile = {
      name: 'semi.png',
      type: 'image/png',
      arrayBuffer: async () =>
        pngBytes.buffer.slice(pngBytes.byteOffset, pngBytes.byteOffset + pngBytes.byteLength),
    } as unknown as File

    const decoded = await decodeTilesetImageFileToRgba(mockFile)
    expect(decoded.width).toBe(16)
    expect(decoded.height).toBe(16)
    expect(Array.from(decoded.rgba.slice(semiOff, semiOff + 4))).toEqual([17, 193, 240, 128])

    let doc = createDocument({ width: 16, height: 16 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'SemiAlpha',
      sourceName: 'semi.png',
      rgba: decoded.rgba,
      width: decoded.width,
      height: decoded.height,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: true },
    })
    doc = created.document
    const resolved = resolveTileRgba(doc, created.tileset.id, created.tileset.definitions![0]!.id)
    expect(Array.from(resolved.pixels.slice(semiOff, semiOff + 4))).toEqual([17, 193, 240, 128])

    const tm = createEmptyTilemapData({
      columns: 1,
      rows: 1,
      tileWidth: 16,
      tileHeight: 16,
      activeTilesetId: created.tileset.id,
    })
    doc = setDocumentTilemap(doc, tm)
    doc = applyTilemapCellEditsInDocument(doc, tm.activeLayerId, [
      {
        col: 0,
        row: 0,
        cell: {
          tilesetId: created.tileset.id,
          tileId: created.tileset.definitions![0]!.id,
          flipX: false,
          flipY: false,
          rotation: 0,
        },
      },
    ])
    const exportedPng = decodePngRgbaBytes(exportTilemapPngBytes(doc, 1))
    expect(Array.from(exportedPng.pixels.slice(semiOff, semiOff + 4))).toEqual([17, 193, 240, 128])
  })

  it('isolates overlapping-AABB diagonal objects using pixel masks with zero neighbor pixel bleed and supports .px round-trip', () => {
    const w = 32
    const h = 32
    const rgba = new Uint8ClampedArray(w * h * 4)
    const setPx = (x: number, y: number, r: number, g: number, b: number) => {
      const off = (y * w + x) * 4
      rgba[off] = r
      rgba[off + 1] = g
      rgba[off + 2] = b
      rgba[off + 3] = 255
    }
    // Object A (red L-sword diagonal top-left to center): AABB = (2, 2, 16, 16)
    for (let i = 0; i < 16; i += 1) {
      setPx(2 + i, 2 + i, 230, 40, 50)
      if (i < 15) setPx(3 + i, 2 + i, 230, 40, 50)
    }
    // Object B (cyan diagonal stripe running parallel 3px below-left, whose AABB (1, 6, 14, 14) OVERLAPS Object A's AABB!)
    for (let i = 0; i < 12; i += 1) {
      setPx(2 + i, 7 + i, 30, 210, 240)
      setPx(2 + i, 8 + i, 30, 210, 240)
    }

    let doc = createDocument({ width: 32, height: 32 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'DiagonalOverlap',
      sourceName: 'diag.png',
      rgba,
      width: w,
      height: h,
      slicingMode: 'atlas',
      autoDetectOptions: { mergeGapPx: 0, minSize: 4 },
    })
    doc = created.document
    const defs = created.tileset.definitions!
    expect(defs).toHaveLength(2)

    const objA = defs.find((d) => d.y === 2)!
    const objB = defs.find((d) => d.y === 7)!
    expect(objA.maskBase64).toBeTruthy()
    expect(objB.maskBase64).toBeTruthy()

    const rgbaA = resolveTileRgba(doc, created.tileset.id, objA.id)
    const rgbaB = resolveTileRgba(doc, created.tileset.id, objB.id)
    // Verify Object A has ZERO cyan pixels from Object B despite overlapping AABB
    for (let i = 0; i < rgbaA.pixels.length; i += 4) {
      if (rgbaA.pixels[i + 3]! > 0) {
        expect(rgbaA.pixels[i]).toBe(230)
        expect(rgbaA.pixels[i + 2]).toBe(50)
      }
    }
    // Verify Object B has ZERO red pixels from Object A
    for (let i = 0; i < rgbaB.pixels.length; i += 4) {
      if (rgbaB.pixels[i + 3]! > 0) {
        expect(rgbaB.pixels[i]).toBe(30)
        expect(rgbaB.pixels[i + 2]).toBe(240)
      }
    }

    // Verify maskBase64 survives .px binary round-trip losslessly
    const decodedPx = decodePxBinary(encodePxBinary(doc), 'OverlapPx')
    const decodedObjA = decodedPx.tilesets![created.tileset.id]!.definitions!.find((d) => d.id === objA.id)!
    expect(decodedObjA.maskBase64).toBe(objA.maskBase64)
    const resolvedAfterPx = resolveTileRgba(decodedPx, created.tileset.id, objA.id)
    expect(Array.from(resolvedAfterPx.pixels)).toEqual(Array.from(rgbaA.pixels))
  })

  it('supports contiguous color-match, non-contiguous color-global, freehand lasso, and add/subtract mask combination', () => {
    const w = 32
    const h = 32
    const rgba = new Uint8ClampedArray(w * h * 4)
    const fillBox = (rx: number, ry: number, rw: number, rh: number, r: number, g: number, b: number) => {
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
    // Two separated gold patches + one blue bridge
    fillBox(2, 2, 6, 6, 250, 200, 30) // gold left
    fillBox(8, 2, 6, 6, 40, 120, 240) // blue bridge
    fillBox(14, 2, 6, 6, 250, 200, 30) // gold right (non-contiguous same color)

    // Contiguous color-match at (4,4) selects ONLY gold left (6x6 = 36 px)
    const contiguous = detectObjectSelectionAtPoint(rgba, w, h, 4, 4, {
      mode: 'color-match',
      colorTolerance: 0,
    })
    expect(contiguous).not.toBeNull()
    expect({ x: contiguous!.x, y: contiguous!.y, width: contiguous!.width, height: contiguous!.height }).toEqual({
      x: 2,
      y: 2,
      width: 6,
      height: 6,
    })

    // Non-contiguous color-global at (4,4) selects BOTH gold patches (x: 2..20 => width 18) WITHOUT blue bridge!
    const nonContiguous = detectObjectSelectionAtPoint(rgba, w, h, 4, 4, {
      mode: 'color-global',
      colorTolerance: 0,
    })
    expect(nonContiguous).not.toBeNull()
    expect({
      x: nonContiguous!.x,
      y: nonContiguous!.y,
      width: nonContiguous!.width,
      height: nonContiguous!.height,
    }).toEqual({ x: 2, y: 2, width: 18, height: 6 })
    // Blue bridge pixels inside combined bbox (local x=6..11) are ZERO in the pixel mask
    const maskNC = decodeTilePixelMask(nonContiguous!.maskBase64, nonContiguous!.width, nonContiguous!.height)!
    expect(maskNC[0 * 18 + 0]).toBe(1) // gold left
    expect(maskNC[0 * 18 + 7]).toBe(0) // blue bridge excluded
    expect(maskNC[0 * 18 + 13]).toBe(1) // gold right

    // Add blue bridge via applyAtlasSelectionMaskInDocument('add'), then subtract right gold via ('subtract')
    let doc = createDocument({ width: 32, height: 32 })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'CombineMask',
      sourceName: 'combine.png',
      rgba,
      width: w,
      height: h,
      slicingMode: 'atlas',
      autoDetectOptions: { mergeGapPx: 0 },
    })
    doc = created.document
    const tsId = created.tileset.id

    const pickedLeft = applyAtlasSelectionMaskInDocument(doc, tsId, contiguous!, { mode: 'replace' })
    doc = pickedLeft.document
    expect(pickedLeft.tileId).toBeTruthy()
    const bluePick = detectObjectSelectionAtPoint(rgba, w, h, 10, 4, { mode: 'color-match', colorTolerance: 0 })!
    const addedBlue = applyAtlasSelectionMaskInDocument(doc, tsId, bluePick, {
      mode: 'add',
      targetTileId: pickedLeft.tileId,
    })
    doc = addedBlue.document
    const combinedDef = doc.tilesets![tsId]!.definitions!.find((d) => d.id === addedBlue.tileId)!
    expect({ x: combinedDef.x, y: combinedDef.y, width: combinedDef.width, height: combinedDef.height }).toEqual({
      x: 2,
      y: 2,
      width: 12,
      height: 6,
    })

    // Subtract blue bridge back -> shrinks cleanly to original 6x6 left gold!
    const subtracted = applyAtlasSelectionMaskInDocument(doc, tsId, bluePick, {
      mode: 'subtract',
      targetTileId: addedBlue.tileId,
    })
    doc = subtracted.document
    expect(subtracted.action).toBe('updated')
    const shrunkDef = doc.tilesets![tsId]!.definitions!.find((d) => d.id === subtracted.tileId)!
    expect({ x: shrunkDef.x, y: shrunkDef.y, width: shrunkDef.width, height: shrunkDef.height }).toEqual({
      x: 2,
      y: 2,
      width: 6,
      height: 6,
    })

    // Subtracting remaining gold removes the tile definition completely
    const emptied = applyAtlasSelectionMaskInDocument(doc, tsId, contiguous!, {
      mode: 'subtract',
      targetTileId: shrunkDef.id,
    })
    expect(emptied.action).toBe('deleted')

    // Freehand lasso polygon around diamond inside 16x16 region produces a trimmed non-full pixel mask
    const lasso = buildLassoSelectionMask(
      [
        { x: 8, y: 20 },
        { x: 14, y: 24 },
        { x: 8, y: 28 },
        { x: 2, y: 24 },
      ],
      w,
      h,
    )
    expect(lasso).not.toBeNull()
    expect(lasso!.object.maskBase64).toBeTruthy()
    const lassoMask = decodeTilePixelMask(lasso!.object.maskBase64, lasso!.rect.width, lasso!.rect.height)!
    // Corner (0,0) of lasso bbox is outside diamond polygon
    expect(lassoMask[0]).toBe(0)
  })

  it('supports multi-source bindings, tile alternatives with transpose/modulate, cellSpan/renderingOrigin, stacked overlays, Y-sort, and zIndex', async () => {
    const {
      addAlternativeToTileInTileset,
      addTilesetSourceToTileset,
    } = await import('./tilemapEngine')
    const {
      migrateTileSystemDocument,
      pushOverlayToTilemapCell,
      updateTilemapLayerInDocument,
    } = await import('@pxlb/document')

    let doc = createDocument({ width: 32, height: 32, colorMode: 'rgba8' })
    const sheetA = new Uint8ClampedArray(16 * 16 * 4)
    // Top-left (0,0) white, rest solid opaque red (200, 40, 40)
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const off = (y * 16 + x) * 4
        if (x === 0 && y === 0) {
          sheetA[off] = 255
          sheetA[off + 1] = 255
          sheetA[off + 2] = 255
        } else {
          sheetA[off] = 200
          sheetA[off + 1] = 40
          sheetA[off + 2] = 40
        }
        sheetA[off + 3] = 255
      }
    }
    const created = createTilesetFromRgbaSource(doc, {
      name: 'MultiAtlas',
      sourceName: 'sheetA.png',
      rgba: sheetA,
      width: 16,
      height: 16,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: false },
    })
    doc = created.document
    const tsId = created.tileset.id
    const tileAId = created.tileset.definitions![0]!.id

    // Add second spritesheet source to the SAME tileset & bind a 16x16 blue tile (0, 200, 240)
    const sheetB = new Uint8ClampedArray(16 * 16 * 4)
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        // Leave center 8x8 opaque blue, outer border transparent
        if (x >= 4 && x < 12 && y >= 4 && y < 12) {
          const off = (y * 16 + x) * 4
          sheetB[off] = 0
          sheetB[off + 1] = 200
          sheetB[off + 2] = 240
          sheetB[off + 3] = 255
        }
      }
    }
    const addedSrc = addTilesetSourceToTileset(doc, tsId, {
      sourceName: 'sheetB.png',
      rgba: sheetB,
      width: 16,
      height: 16,
    })
    doc = addedSrc.document
    expect(addedSrc.binding).not.toBeNull()
    const addedTileB = addManualTileDefinitionInDocument(
      doc,
      tsId,
      { x: 0, y: 0, width: 16, height: 16 },
      { name: 'BlueGem', sourceId: addedSrc.binding!.id, trimToContent: false },
    )
    doc = addedTileB.document
    const tileBId = addedTileB.tileId!

    // Add an alternative to tileA with transpose + modulate + cellSpan + renderingOrigin
    doc = updateTileDefinitionInTileset(doc, tsId, tileAId, {
      cellSpan: { cols: 2, rows: 1 },
      renderingOrigin: { x: 2, y: 0 },
    })
    const altRes = addAlternativeToTileInTileset(doc, tsId, tileAId, {
      name: 'TintedTranspose',
      transpose: true,
      modulate: '#80ff80',
      probability: 2,
    })
    doc = altRes.document
    expect(altRes.alternativeId).toBeTruthy()

    // Test direct resolveTileRgba with transpose & alternativeId modulate
    const altPixels = resolveTileRgba(doc, tsId, tileAId, false, false, 0, false, altRes.alternativeId!)
    // At (1, 0), source was modulated by (0.5, 1, 0.5) => (200 * 128 / 255 ≈ 100, 40, 20)
    const p1Off = 1 * 4
    expect(altPixels.pixels[p1Off]!).toBeLessThan(110)
    expect(altPixels.pixels[p1Off]!).toBeGreaterThan(90)

    // Test overlay stacking on single cell: base tileA + overlay tileB (transparent outer + blue center)
    const tm = createEmptyTilemapData({
      columns: 4,
      rows: 3,
      tileWidth: 16,
      tileHeight: 16,
      activeTilesetId: tsId,
      layerName: 'Upper',
    })
    doc = setDocumentTilemap(doc, tm)
    const upperLayerId = tm.activeLayerId
    const lowerLayerRes = addTilemapLayerInDocument(doc, {
      name: 'OverlayLowArray',
      activate: false,
      zIndex: 10,
    })
    doc = lowerLayerRes.document

    const baseCell: TilemapCell = {
      tilesetId: tsId,
      tileId: tileAId,
      flipX: false,
      flipY: false,
      rotation: 0,
    }
    const stacked = pushOverlayToTilemapCell(baseCell, {
      tilesetId: tsId,
      tileId: tileBId,
      flipX: false,
      flipY: false,
      rotation: 0,
    })
    doc = applyTilemapCellEditsInDocument(doc, upperLayerId, [{ col: 0, row: 0, cell: stacked }])

    // Because lowerLayer has zIndex=10 > upperLayer zIndex=0, putting tileB at (1,0) on lowerLayer must draw ON TOP even though lowerLayer is later/higher or vice versa: test zIndex reordering directly!
    doc = applyTilemapCellEditsInDocument(doc, upperLayerId, [{ col: 2, row: 0, cell: baseCell }])
    doc = applyTilemapCellEditsInDocument(doc, lowerLayerRes.layerId, [
      { col: 2, row: 0, cell: { tilesetId: tsId, tileId: tileBId, flipX: false, flipY: false, rotation: 0 } },
    ])
    doc = updateTilemapLayerInDocument(doc, upperLayerId, { zIndex: 20, ySortEnabled: true })

    const comp = renderTilemapCompositeRgba(doc)
    // At (0, 0) stacked cell: outer pixel (x=2+1, y=1) uses renderingOrigin (+2) -> shows red base, while center (8,8) shows blue overlay
    const outerOff = (1 * comp.width + 3) * 4
    expect(comp.pixels[outerOff]).toBe(200)
    const innerOff = (8 * comp.width + 10) * 4 // shifted by renderingOrigin x=2 -> 8+2=10? Note overlay tileB has no renderingOrigin so center at x=8
    expect(comp.pixels[(8 * comp.width + 8) * 4 + 2]).toBe(240)
    // At (2, 0), upperLayer has zIndex=20 > 10 so solid red tileA wins over tileB!
    const zWinOff = (8 * comp.width + (2 * 16 + 8)) * 4
    expect(comp.pixels[zWinOff]).toBe(200)

    // Y-sort draw order test: make a 16x24 red tile at row 0 (top-left anchor extends down into row 1!)
    // When ySortOrigin=40, effective Y of row 0 = 0 + 40 = 40 > row 1 (16 + 0 = 16), so row 0 red draws ON TOP of row 1 blue!
    const tallRed = new Uint8ClampedArray(16 * 24 * 4)
    for (let i = 0; i < tallRed.length; i += 4) {
      tallRed[i] = 210
      tallRed[i + 1] = 30
      tallRed[i + 2] = 30
      tallRed[i + 3] = 255
    }
    const tallSrc = addTilesetSourceToTileset(doc, tsId, {
      sourceName: 'tall.png',
      rgba: tallRed,
      width: 16,
      height: 24,
    })
    doc = tallSrc.document
    const tallTile = addManualTileDefinitionInDocument(
      doc,
      tsId,
      { x: 0, y: 0, width: 16, height: 24 },
      { name: 'TallRed', sourceId: tallSrc.binding!.id, trimToContent: false },
    )
    doc = tallTile.document
    doc = updateTileDefinitionInTileset(doc, tsId, tallTile.tileId!, {
      anchor: 'top-left',
      ySortOrigin: 40,
    })
    doc = updateTileDefinitionInTileset(doc, tsId, tileBId, {
      width: 16,
      height: 16,
      anchor: 'top-left',
      ySortOrigin: 0,
    })
    doc = applyTilemapCellEditsInDocument(doc, upperLayerId, [
      { col: 3, row: 1, cell: { tilesetId: tsId, tileId: tileBId, flipX: false, flipY: false, rotation: 0 } },
      { col: 3, row: 0, cell: { tilesetId: tsId, tileId: tallTile.tileId!, flipX: false, flipY: false, rotation: 0 } },
    ])
    // Pixel (3*16 + 8, 1*16 + 6) is inside row 1's overlapping region; with ySortOrigin=40, tallRed draws ON TOP of tileBId!
    const ySortComp = renderTilemapCompositeRgba(doc)
    const ySortOff = (22 * ySortComp.width + 56) * 4
    expect(ySortComp.pixels[ySortOff]).toBe(210)
    expect(ySortComp.pixels[ySortOff + 2]).toBe(30)

    // Migration test: legacy tileset with sourceAssetId + legacy terrains + legacy terrainMask="Grass:N,E"
    const legacyDoc = migrateTileSystemDocument({
      ...createDocument({ width: 16, height: 16 }),
      tilesetSources: {
        src_legacy: {
          id: 'src_legacy',
          name: 'legacy.png',
          width: 16,
          height: 16,
          contentHash: 'h',
          pngBase64: doc.tilesetSources![created.source.id]!.pngBase64,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      },
      tilesets: {
        ts_legacy: {
          id: 'ts_legacy',
          name: 'Legacy',
          tileWidth: 16,
          tileHeight: 16,
          tiles: [],
          sourceAssetId: 'src_legacy',
          definitions: [
            {
              id: 'tile_legacy_0',
              name: 'Tile 0',
              x: 0,
              y: 0,
              width: 16,
              height: 16,
              terrainMask: 'Grass:N,E',
            },
          ],
        },
      },
    })
    const migratedTs = legacyDoc.tilesets!.ts_legacy!
    expect(migratedTs.sources).toHaveLength(1)
    expect(migratedTs.terrainSets).toHaveLength(1)
    expect(migratedTs.terrainSets![0]!.terrains[0]!.name).toBe('Grass')
    expect(migratedTs.definitions![0]!.terrainRule?.terrainId).toBe(
      migratedTs.terrainSets![0]!.terrains[0]!.id,
    )
    expect(migratedTs.definitions![0]!.terrainRule?.peering[0]).toBeTruthy()
    expect(migratedTs.definitions![0]!.terrainRule?.peering[2]).toBeTruthy()
    expect(migratedTs.definitions![0]!.terrainRule?.peering[4]).toBeNull()
    // Idempotency
    expect(migrateTileSystemDocument(legacyDoc)).toBe(legacyDoc)
  })
})


