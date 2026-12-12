import { describe, expect, it } from 'vitest'
import {
  addLayer,
  applyTilemapCellEditsInDocument,
  assertValidDocument,
  createDocument,
  createEmptyTilemapData,
  findCel,
  getTilemapCellFromLayer,
  setCelBuffer,
  setDocumentTilemap,
  setTilesetSourceAssetInDocument,
} from '@pxlb/document'
import { commitWorkingBuffer, createWorkingFromImmutable, writeRgbaPixel } from '@pxlb/engine'
import { reconstructDocumentVolumetric } from '@pxlb/volumetric'
import { decodeAsepriteDocument, encodeAsepriteBytes, encodeRgbaPngBytes } from './formats'
import { bytesToPngBase64 } from './tilemap/tileBitmapCache'
import {
  createTilesetFromRgbaSource,
  migrateClassicTilemapLayers,
  renderTilemapCompositeRgba,
} from './tilemap/tilemapEngine'
import { buildProjectExportManifest, buildTiledMapJson } from './projectExport'
import { enableVolumetricModeOnDocument, noteClassicCanvasEdit } from './volumetric/faceCanvasBridge'

describe('phase 2 workflow integration', () => {
  it('migrates a classic tilemap layer into the workspace and drops the second index store', () => {
    let doc = createDocument({ width: 16, height: 16, colorMode: 'rgba8', title: 'Classic map' })
    doc = addLayer(doc, {
      kind: 'tilemap',
      name: 'Ground',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: false, syncMatchingTiles: false },
    })
    const layerId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    const cel = findCel(doc, layerId, doc.activeFrameId)
    if (cel === null) throw new Error('missing cel')
    const working = createWorkingFromImmutable(cel.buffer)
    writeRgbaPixel(working, 1, { r: 12, g: 34, b: 56, a: 255 })
    doc = setCelBuffer(doc, cel.id, commitWorkingBuffer(working))

    const migrated = migrateClassicTilemapLayers(doc)
    expect(Object.values(migrated.layers).some((layer) => layer.kind === 'tilemap')).toBe(false)
    expect(migrated.layers[layerId]?.kind).toBe('raster')
    expect(findCel(migrated, layerId, migrated.activeFrameId)?.tilemapContent).toBeUndefined()
    const cell = getTilemapCellFromLayer(migrated.tilemap!.layers[0]!, 0, 0)
    expect(cell).not.toBeNull()
    expect(cell?.flipX).toBe(false)
    expect(migrateClassicTilemapLayers(migrated)).toBe(migrated)
  })

  it('updates every cell that references an edited tile', () => {
    let doc = createDocument({ width: 32, height: 16, colorMode: 'rgba8' })
    const rgba = new Uint8ClampedArray(16 * 8 * 4)
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 200
      rgba[i + 3] = 255
    }
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Shared',
      sourceName: 'shared.png',
      rgba,
      width: 16,
      height: 8,
      slicing: { tileWidth: 8, tileHeight: 8, skipEmpty: false },
    })
    doc = created.document
    const tileId = created.tileset.definitions![0]!.id
    const tilemap = createEmptyTilemapData({
      columns: 2,
      rows: 1,
      tileWidth: 8,
      tileHeight: 8,
      activeTilesetId: created.tileset.id,
    })
    doc = setDocumentTilemap(doc, tilemap)
    doc = applyTilemapCellEditsInDocument(doc, tilemap.activeLayerId, [
      {
        col: 0,
        row: 0,
        cell: { tilesetId: created.tileset.id, tileId, flipX: true, flipY: false, rotation: 0 },
      },
      {
        col: 1,
        row: 0,
        cell: { tilesetId: created.tileset.id, tileId, flipX: false, flipY: true, rotation: 90 },
      },
    ])
    const blue = new Uint8ClampedArray(rgba.length)
    for (let i = 0; i < blue.length; i += 4) {
      blue[i + 2] = 220
      blue[i + 3] = 255
    }
    const source = doc.tilesetSources![created.tileset.sourceAssetId!]!
    doc = setTilesetSourceAssetInDocument(doc, {
      ...source,
      pngBase64: bytesToPngBase64(encodeRgbaPngBytes(blue, 16, 8)),
      contentHash: 'edited-source',
    })
    const rendered = renderTilemapCompositeRgba(doc)
    expect(rendered.pixels[2]).toBe(220)
    expect(rendered.pixels[(8 * rendered.width + 2)]).toBe(220)

    const manifest = buildProjectExportManifest(doc)
    expect(manifest.files.map((file) => file.role)).toEqual([
      'sprite-sheet',
      'palette',
      'tilemap',
      'model',
    ])
    expect(manifest.frames[0]?.durationMs).toBe(doc.frames[0]?.durationMs)
    expect(manifest.tileFlips).toEqual([
      expect.objectContaining({ col: 0, flipX: true, flipY: false, rotation: 0 }),
      expect.objectContaining({ col: 1, flipX: false, flipY: true, rotation: 90 }),
    ])
    const tiled = JSON.parse(buildTiledMapJson(doc)!) as {
      type: string
      tilesets: unknown[]
      layers: { data: number[] }[]
    }
    expect(tiled.type).toBe('map')
    expect(tiled.tilesets.length).toBeGreaterThan(0)
    expect(tiled.layers[0]?.data[0]).not.toBe(0)
    expect(((tiled.layers[0]?.data[0]! >>> 0) & 0x80000000) !== 0).toBe(true)
    expect(((tiled.layers[0]?.data[1]! >>> 0) & 0xe0000000) >>> 0).toBe(0x20000000)
  })

  it('reopens an Aseprite group and slice, and warns when a tilemap chunk is skipped', () => {
    let doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8', title: 'Grouped' })
    doc = addLayer(doc, { kind: 'group', name: 'Body', id: 'group_body' })
    doc = addLayer(doc, { kind: 'raster', name: 'Arm', parentId: 'group_body', id: 'layer_arm' })
    doc = {
      ...doc,
      slices: [{ id: 'slice_hand', name: 'Hand', x: 1, y: 2, width: 3, height: 4 }],
    }
    assertValidDocument(doc)
    const decoded = decodeAsepriteDocument(encodeAsepriteBytes(doc))
    const body = Object.values(decoded.layers).find((layer) => layer.name === 'Body')
    const arm = Object.values(decoded.layers).find((layer) => layer.name === 'Arm')
    expect(body?.kind).toBe('group')
    expect(arm?.parentId).toBe(body?.id)
    expect(decoded.slices?.[0]).toMatchObject({ name: 'Hand', x: 1, y: 2, width: 3, height: 4 })

    const warnings: string[] = []
    const withTiles = appendAsepriteChunk(encodeAsepriteBytes(createDocument({ width: 8, height: 8 })))
    const skipped = decodeAsepriteDocument(withTiles, 'Tiles', warnings)
    expect(warnings[0]).toMatch(/tilemap/i)
    expect(Object.keys(skipped.layers).length).toBeGreaterThan(0)
  })

  it('marks a later classic stroke stale and rebuilds from the current front face', () => {
    let doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    const layerId = doc.rootLayerIds[0]!
    const cel = findCel(doc, layerId, doc.activeFrameId)
    if (cel === null) throw new Error('missing cel')
    const working = createWorkingFromImmutable(cel.buffer)
    writeRgbaPixel(working, 0, { r: 200, g: 10, b: 10, a: 255 })
    doc = setCelBuffer(doc, cel.id, commitWorkingBuffer(working))
    const enabled = enableVolumetricModeOnDocument(doc, 8, '2026-12-07T00:00:00.000Z')
    expect(enabled.canvas.width).toBeLessThanOrEqual(256)
    expect(enabled.volumetric?.faces.front.buffer.data.byteAt(0)).toBe(200)

    const editedCel = findCel(enabled, layerId, enabled.activeFrameId)
    if (editedCel === null) throw new Error('missing cel')
    const nextWorking = createWorkingFromImmutable(editedCel.buffer)
    writeRgbaPixel(nextWorking, 0, { r: 10, g: 10, b: 220, a: 255 })
    const edited = setCelBuffer(enabled, editedCel.id, commitWorkingBuffer(nextWorking))
    const stale = noteClassicCanvasEdit(enabled, edited, '2026-12-07T00:01:00.000Z')
    expect(stale.volumetric?.sync.status).toBe('2d-ahead')
    expect(stale.volumetric?.voxelModel).toBe(enabled.volumetric?.voxelModel)
    expect(stale.volumetric?.faces.front.buffer.data.byteAt(0)).toBe(200)

    const rebuilt = reconstructDocumentVolumetric(stale, { now: '2026-12-07T00:02:00.000Z' })
    expect(rebuilt.volumetric?.faces.front.buffer.data.byteAt(0)).toBe(200)
    expect(rebuilt.volumetric?.sync.status === 'in-sync' || rebuilt.volumetric?.sync.status === '3d-ahead').toBe(
      true,
    )
    expect(findCel(rebuilt, layerId, rebuilt.activeFrameId)?.buffer.data.byteAt(2)).toBe(220)
  })
})

function appendAsepriteChunk(bytes: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(10)
  const chunkView = new DataView(chunk.buffer)
  chunkView.setUint32(0, chunk.length, true)
  chunkView.setUint16(4, 0x2023, true)
  const out = new Uint8Array(bytes.length + chunk.length)
  out.set(bytes)
  out.set(chunk, bytes.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, out.length, true)
  view.setUint32(128, view.getUint32(128, true) + chunk.length, true)
  view.setUint16(128 + 6, view.getUint16(128 + 6, true) + 1, true)
  view.setUint32(128 + 12, view.getUint32(128 + 12, true) + 1, true)
  return out
}
