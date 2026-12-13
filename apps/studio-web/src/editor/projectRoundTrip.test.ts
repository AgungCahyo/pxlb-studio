import { describe, expect, it } from 'vitest'
import {
  addGuide,
  applyTilemapCellEditsInDocument,
  assertValidDocument,
  createDocument,
  createDocumentEffect,
  createEmptyTilemapData,
  createPixelBufferFromBytes,
  findCel,
  getTilemapCellFromLayer,
  normalizeGridConfig,
  normalizePerspectiveGuideConfig,
  setCelBuffer,
  setDocumentEffects,
  setDocumentTilemap,
  type ProjectDocument,
} from '@pxlb/document'
import { commitWorkingBuffer, createWorkingFromImmutable, writeRgbaPixel } from '@pxlb/engine'
import {
  attachVolumetricToDocument,
  createDefaultVolumetricProjectData,
  updateVolumetricFaceBuffer,
} from '@pxlb/volumetric'
import { deserializeDocument, serializeDocument } from './persistence'
import { decodePxBinary, encodePxBinary } from './pxFormat'
import { createTilesetFromRgbaSource } from './tilemap/tilemapEngine'

function paintPixel(doc: ProjectDocument, r: number, g: number, b: number): ProjectDocument {
  const layerId = doc.rootLayerIds[0]!
  const cel = findCel(doc, layerId, doc.activeFrameId)
  if (cel == null) throw new Error('missing cel')
  const working = createWorkingFromImmutable(cel.buffer)
  writeRgbaPixel(working, 0, { r, g, b, a: 255 })
  return setCelBuffer(doc, cel.id, commitWorkingBuffer(working))
}

function opaqueSheet(width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 180
    rgba[i + 1] = 40
    rgba[i + 2] = 40
    rgba[i + 3] = 255
  }
  return rgba
}

function buildFullProject(): { readonly doc: ProjectDocument; readonly guideId: string; readonly tileId: string } {
  let doc = createDocument({
    width: 1024,
    height: 8,
    colorMode: 'rgba8',
    title: 'Round trip',
  })
  doc = paintPixel(doc, 11, 22, 33)
  doc = addGuide(doc, 'vertical', 40)
  const guideId = doc.guides[0]!.id
  doc = setDocumentEffects(doc, [
    createDocumentEffect('glow', {
      id: 'fx_roundtrip',
      enabled: true,
      params: { color: '#ffcc00', radius: 2, intensity: 40, opacity: 80 },
    }),
  ])
  const grid = normalizeGridConfig({
    visible: true,
    type: 'isometric',
    cellWidth: 24,
    cellHeight: 12,
    offsetX: 3,
    offsetY: 5,
    isoRatio: 2,
    isoShowGuides: true,
    color: '#22c55e',
    opacity: 60,
    snapEnabled: true,
    snapStrength: 85,
    snapTarget: 'intersections',
  })
  const perspectiveGuides = normalizePerspectiveGuideConfig(
    {
      enabled: true,
      mode: '3-point',
      lineCount: 16,
      color: '#f97316',
      horizonY: 4,
      showHorizon: true,
      snapEnabled: true,
      points: [
        { id: 'vp-1', x: -120, y: 4 },
        { id: 'vp-2', x: 1144, y: 4 },
        { id: 'vp-3', x: 512, y: 36 },
      ],
    },
    1024,
    8,
  )
  doc = { ...doc, grid, perspectiveGuides }

  const sliced = createTilesetFromRgbaSource(doc, {
    name: 'Sheet',
    sourceName: 'sheet.png',
    rgba: opaqueSheet(16, 16),
    width: 16,
    height: 16,
    slicing: { tileWidth: 8, tileHeight: 8, skipEmpty: true },
  })
  doc = sliced.document
  const tileId = sliced.tileset.definitions![0]!.id
  const tilemap = createEmptyTilemapData({
    columns: 4,
    rows: 4,
    tileWidth: 8,
    tileHeight: 8,
    activeTilesetId: sliced.tileset.id,
  })
  doc = setDocumentTilemap(doc, tilemap)
  doc = applyTilemapCellEditsInDocument(doc, tilemap.activeLayerId, [
    {
      col: 1,
      row: 2,
      cell: {
        tilesetId: sliced.tileset.id,
        tileId,
        flipX: true,
        flipY: false,
        rotation: 90,
      },
    },
  ])

  let volume = createDefaultVolumetricProjectData({
    dimensions: { width: 8, height: 8, depth: 8 },
    colorMode: 'rgba8',
  })
  const front = new Uint8ClampedArray(8 * 8 * 4)
  front[4] = 240
  front[5] = 80
  front[6] = 30
  front[7] = 200
  volume = updateVolumetricFaceBuffer(
    volume,
    'front',
    createPixelBufferFromBytes('rgba8', 8, 8, front),
  )
  doc = attachVolumetricToDocument(doc, volume)
  assertValidDocument(doc)
  return { doc, guideId, tileId }
}

function expectSameProject(source: ProjectDocument, restored: ProjectDocument, guideId: string, tileId: string): void {
  assertValidDocument(restored)
  expect(restored.canvas.width).toBe(1024)
  expect(restored.canvas.height).toBe(8)
  const sourceCel = findCel(source, source.rootLayerIds[0]!, source.activeFrameId)!
  const restoredCel = findCel(restored, restored.rootLayerIds[0]!, restored.activeFrameId)!
  expect(restoredCel.id).toBe(sourceCel.id)
  expect(restoredCel.buffer.data.byteAt(0)).toBe(11)
  expect(restoredCel.buffer.data.byteAt(1)).toBe(22)
  expect(restoredCel.buffer.data.byteAt(2)).toBe(33)
  expect(restoredCel.buffer.data.byteAt(3)).toBe(255)
  expect(restored.guides.map((guide) => ({ id: guide.id, position: guide.position }))).toEqual([
    { id: guideId, position: 40 },
  ])
  expect(restored.effects?.[0]?.id).toBe('fx_roundtrip')
  expect(restored.effects?.[0]?.enabled).toBe(true)
  expect(restored.grid).toEqual(source.grid)
  expect(restored.perspectiveGuides).toEqual(source.perspectiveGuides)
  const sourceCell = getTilemapCellFromLayer(source.tilemap!.layers[0]!, 1, 2)
  const restoredCell = getTilemapCellFromLayer(restored.tilemap!.layers[0]!, 1, 2)
  expect(restoredCell).toEqual({
    tilesetId: sourceCell?.tilesetId,
    tileId,
    flipX: true,
    flipY: false,
    rotation: 90,
  })
  expect(restored.volumetric?.faces.front.buffer.data.byteAt(4)).toBe(240)
  expect(restored.volumetric?.faces.front.buffer.data.byteAt(7)).toBe(200)
}

describe('full project round trip', () => {
  it('keeps pixels, ids, and flip flags through JSON and .px, and rejects an edge above 3000', () => {
    const { doc, guideId, tileId } = buildFullProject()

    const fromJson = deserializeDocument(serializeDocument(doc))
    expect(fromJson).not.toBeNull()
    expectSameProject(doc, fromJson!, guideId, tileId)

    const fromPx = decodePxBinary(encodePxBinary(doc), 'round-trip.px')
    expectSameProject(doc, fromPx, guideId, tileId)

    const packed = encodePxBinary(createDocument({ width: 8, height: 8, colorMode: 'rgba8' }))
    const docIdLength = packed[8] ?? 0
    const oversized = new Uint8Array(packed)
    new DataView(oversized.buffer).setUint32(64 + docIdLength, 3001, true)
    expect(() => decodePxBinary(oversized, 'too-big.px')).toThrow(/3000/)
  })

  it('preserves slices and cel spatial offset/offCanvasPixels through JSON and .px round trips', () => {
    let doc = createDocument({
      width: 16,
      height: 16,
      colorMode: 'rgba8',
      title: 'Spatial Slice Roundtrip',
    })
    doc = paintPixel(doc, 90, 140, 210)
    const cel = findCel(doc, doc.rootLayerIds[0]!, doc.activeFrameId)!
    doc = setCelBuffer(doc, cel.id, cel.buffer, {
      offsetX: -2,
      offsetY: 3,
      offCanvasPixels: [{ x: 18, y: -1, value: 0x5a8cd2ff }],
    })
    doc = {
      ...doc,
      slices: [{ id: 'sl-1', name: 'TileA', x: 4, y: 5, width: 8, height: 6 }],
    }
    assertValidDocument(doc)

    const fromJson = deserializeDocument(serializeDocument(doc))
    expect(fromJson).not.toBeNull()
    assertValidDocument(fromJson!)
    const jsonCel = findCel(fromJson!, fromJson!.rootLayerIds[0]!, fromJson!.activeFrameId)!
    expect(jsonCel.offsetX).toBe(-2)
    expect(jsonCel.offsetY).toBe(3)
    expect(jsonCel.offCanvasPixels).toEqual([{ x: 18, y: -1, value: 0x5a8cd2ff }])
    expect(fromJson!.slices).toEqual([{ id: 'sl-1', name: 'TileA', x: 4, y: 5, width: 8, height: 6 }])

    const fromPx = decodePxBinary(encodePxBinary(doc), 'spatial.px')
    assertValidDocument(fromPx)
    const pxCel = findCel(fromPx, fromPx.rootLayerIds[0]!, fromPx.activeFrameId)!
    expect(pxCel.offsetX).toBe(-2)
    expect(pxCel.offsetY).toBe(3)
    expect(pxCel.offCanvasPixels).toEqual([{ x: 18, y: -1, value: 0x5a8cd2ff }])
    expect(fromPx.slices).toEqual([{ id: 'sl-1', name: 'TileA', x: 4, y: 5, width: 8, height: 6 }])
  })
})
