import { describe, expect, it } from 'vitest'
import {
  applyTilemapCellEditsInDocument,
  assertValidDocument,
  createDocument,
  createEmptyTilemapData,
  getTilemapCellFromLayer,
  setDocumentTilemap,
} from '@pxlb/document'
import { decodeAsepriteDocument, encodeAsepriteBytes } from './formats'
import { resolveTileRgba } from './tilemap/tileBitmapCache'
import { createTilesetFromRgbaSource } from './tilemap/tilemapEngine'

function makeMultiTileRgba(): Uint8ClampedArray {
  // 32x16 tileset: two distinct 16x16 tiles (Tile 1 = red, Tile 2 = green-blue)
  const w = 32
  const h = 16
  const rgba = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const off = (y * w + x) * 4
      if (x < 16) {
        rgba[off] = 220
        rgba[off + 1] = 40
        rgba[off + 2] = 40
        rgba[off + 3] = 255
      } else {
        rgba[off] = 30
        rgba[off + 1] = 190
        rgba[off + 2] = 140
        rgba[off + 3] = 255
      }
    }
  }
  return rgba
}

describe('Aseprite 1.3 0x2023 tileset & tilemap binary interop', () => {
  it('round-trips tileset pixels, tilemap layers, and all D4 flip/rotation bitmasks', () => {
    let doc = createDocument({ width: 32, height: 32, colorMode: 'rgba8', title: 'TileRoundTrip' })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'OverworldTiles',
      sourceName: 'overworld.png',
      rgba: makeMultiTileRgba(),
      width: 32,
      height: 16,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: false },
    })
    doc = created.document
    const ts = created.tileset
    const tile0 = ts.definitions![0]!
    const tile1 = ts.definitions![1]!

    const baseMap = createEmptyTilemapData({
      columns: 8,
      rows: 4,
      tileWidth: 16,
      tileHeight: 16,
      activeTilesetId: ts.id,
      layerName: 'GroundTM',
    })
    doc = setDocumentTilemap(doc, baseMap)
    const tmLayerId = doc.tilemap!.activeLayerId

    doc = applyTilemapCellEditsInDocument(doc, tmLayerId, [
      { col: 0, row: 0, cell: { tilesetId: ts.id, tileId: tile0.id, flipX: false, flipY: false, rotation: 0 } },
      { col: 1, row: 0, cell: { tilesetId: ts.id, tileId: tile1.id, flipX: true, flipY: false, rotation: 0 } },
      { col: 2, row: 0, cell: { tilesetId: ts.id, tileId: tile0.id, flipX: false, flipY: true, rotation: 0 } },
      { col: 3, row: 0, cell: { tilesetId: ts.id, tileId: tile1.id, flipX: false, flipY: false, rotation: 90 } },
      { col: 4, row: 0, cell: { tilesetId: ts.id, tileId: tile0.id, flipX: false, flipY: false, rotation: 180 } },
      { col: 5, row: 0, cell: { tilesetId: ts.id, tileId: tile1.id, flipX: false, flipY: false, rotation: 270 } },
      { col: 6, row: 0, cell: { tilesetId: ts.id, tileId: tile0.id, flipX: true, flipY: false, rotation: 90 } },
      { col: 7, row: 0, cell: { tilesetId: ts.id, tileId: tile1.id, flipX: true, flipY: false, rotation: 270 } },
    ])
    assertValidDocument(doc)

    const encoded = encodeAsepriteBytes(doc)
    const warnings: string[] = []
    const decoded = decodeAsepriteDocument(encoded, 'DecodedTilemap', warnings)

    expect(warnings).toEqual([])
    assertValidDocument(decoded)

    expect(decoded.tilemap).toBeDefined()
    expect(decoded.tilemap?.layers.length).toBe(1)
    expect(decoded.tilemap?.layers[0]?.name).toBe('GroundTM')
    expect(decoded.tilemap?.tileWidth).toBe(16)
    expect(decoded.tilemap?.tileHeight).toBe(16)

    const decodedTileset = Object.values(decoded.tilesets ?? {})[0]
    expect(decodedTileset).toBeDefined()
    expect(decodedTileset?.name).toBe('OverworldTiles')
    expect(decodedTileset?.definitions?.length).toBe(2)

    const decDef0 = decodedTileset!.definitions![0]!
    const decDef1 = decodedTileset!.definitions![1]!
    const px0 = resolveTileRgba(decoded, decodedTileset!.id, decDef0.id)
    const px1 = resolveTileRgba(decoded, decodedTileset!.id, decDef1.id)
    expect(px0.missing).toBe(false)
    expect(px0.pixels[0]).toBe(220)
    expect(px0.pixels[1]).toBe(40)
    expect(px1.missing).toBe(false)
    expect(px1.pixels[0]).toBe(30)
    expect(px1.pixels[1]).toBe(190)

    const decLayer = decoded.tilemap!.layers[0]!
    const cs = decoded.tilemap!.chunkSize
    expect(getTilemapCellFromLayer(decLayer, 0, 0, cs)).toMatchObject({
      tileId: decDef0.id,
      flipX: false,
      flipY: false,
      rotation: 0,
    })
    expect(getTilemapCellFromLayer(decLayer, 1, 0, cs)).toMatchObject({
      tileId: decDef1.id,
      flipX: true,
      flipY: false,
      rotation: 0,
    })
    expect(getTilemapCellFromLayer(decLayer, 2, 0, cs)).toMatchObject({
      tileId: decDef0.id,
      flipX: false,
      flipY: true,
      rotation: 0,
    })
    expect(getTilemapCellFromLayer(decLayer, 3, 0, cs)).toMatchObject({
      tileId: decDef1.id,
      flipX: false,
      flipY: false,
      rotation: 90,
    })
    expect(getTilemapCellFromLayer(decLayer, 4, 0, cs)).toMatchObject({
      tileId: decDef0.id,
      flipX: false,
      flipY: false,
      rotation: 180,
    })
    expect(getTilemapCellFromLayer(decLayer, 5, 0, cs)).toMatchObject({
      tileId: decDef1.id,
      flipX: false,
      flipY: false,
      rotation: 270,
    })
    expect(getTilemapCellFromLayer(decLayer, 6, 0, cs)).toMatchObject({
      tileId: decDef0.id,
      flipX: true,
      flipY: false,
      rotation: 90,
    })
    expect(getTilemapCellFromLayer(decLayer, 7, 0, cs)).toMatchObject({
      tileId: decDef1.id,
      flipX: true,
      flipY: false,
      rotation: 270,
    })
    expect(getTilemapCellFromLayer(decLayer, 0, 1, cs)).toBeNull()
  })

  it('gracefully warns and skips corrupted tileset chunk 0x2023 without crashing', () => {
    const doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    const base = encodeAsepriteBytes(doc)

    // Inject a 44-byte corrupted 0x2023 chunk claiming zlib tiles with garbage bytes
    const corruptBody = new Uint8Array(40)
    const bv = new DataView(corruptBody.buffer)
    bv.setUint32(0, 0, true)
    bv.setUint32(4, 2, true) // include tiles flag
    bv.setUint32(8, 2, true)
    bv.setUint16(12, 8, true)
    bv.setUint16(14, 8, true)
    bv.setInt16(16, 1, true)
    bv.setUint16(32, 0, true) // empty name
    bv.setUint32(34, 2, true) // compLen = 2, invalid zlib bytes [0xff, 0xff]
    corruptBody[38] = 0xff
    corruptBody[39] = 0xff

    const chunk = new Uint8Array(6 + corruptBody.length)
    const cv = new DataView(chunk.buffer)
    cv.setUint32(0, chunk.length, true)
    cv.setUint16(4, 0x2023, true)
    chunk.set(corruptBody, 6)

    const out = new Uint8Array(base.length + chunk.length)
    out.set(base)
    out.set(chunk, base.length)
    const dv = new DataView(out.buffer)
    dv.setUint32(0, out.length, true)
    dv.setUint32(128, dv.getUint32(128, true) + chunk.length, true)
    dv.setUint16(128 + 6, dv.getUint16(128 + 6, true) + 1, true)
    dv.setUint32(128 + 12, dv.getUint32(128 + 12, true) + 1, true)

    const warnings: string[] = []
    const decoded = decodeAsepriteDocument(out, 'CorruptTS', warnings)
    assertValidDocument(decoded)
    expect(warnings.some((w) => /tilemap/i.test(w))).toBe(true)
  })
})
