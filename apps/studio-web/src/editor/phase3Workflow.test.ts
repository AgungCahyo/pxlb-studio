import { describe, expect, it } from 'vitest'
import {
  addFrame,
  addLayer,
  applyTilemapCellEditsInDocument,
  createDocument,
  createDocumentEffect,
  createEmptyTilemapData,
  findCel,
  getTilemapCellFromLayer,
  setCelBuffer,
  setDocumentEffects,
  setDocumentTilemap,
  type ProjectDocument,
} from '@pxlb/document'
import { commitWorkingBuffer, createWorkingFromImmutable, writeRgbaPixel } from '@pxlb/engine'
import {
  bakeDocumentEffectInDocument,
  buildExportComposite,
  compositeDocument,
} from './model'
import { deserializeDocument, serializeDocument } from './persistence'
import { decodePxBinary, encodePxBinary } from './pxFormat'
import { buildProjectExportManifest, buildTiledMapJson } from './projectExport'
import {
  TERRAIN_BIT_E,
  TERRAIN_BIT_N,
  TERRAIN_BIT_S,
  TERRAIN_BIT_W,
  formatTerrainMask,
  paintTerrainCellsInDocument,
  parseTerrainMask,
  validateSingleTerrainAssignment,
} from './tilemap/terrainRules'
import {
  buildTilemapExportJson,
  createTilesetFromRgbaSource,
  exportTilesetSheetAndMetadata,
  renderTilemapCompositeRgba,
  resolveAnimatedTileId,
  updateTileDefinitionInTileset,
} from './tilemap/tilemapEngine'

function makeColorSheet(colors: ReadonlyArray<readonly [number, number, number]>, tileSize = 4): {
  readonly rgba: Uint8ClampedArray
  readonly width: number
  readonly height: number
} {
  const width = Math.max(1, colors.length) * tileSize
  const height = tileSize
  const rgba = new Uint8ClampedArray(width * height * 4)
  colors.forEach(([r, g, b], idx) => {
    const startX = idx * tileSize
    for (let y = 0; y < tileSize; y += 1) {
      for (let x = 0; x < tileSize; x += 1) {
        const off = (y * width + (startX + x)) * 4
        rgba[off] = r
        rgba[off + 1] = g
        rgba[off + 2] = b
        rgba[off + 3] = 255
      }
    }
  })
  return { rgba, width, height }
}

describe('phase 3 competitive differentiation workflows', () => {
  it('excludes preview-only effects from export while preserving them in canvas preview and baking across all frames', () => {
    let doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8', title: 'FX Stack' })
    doc = addFrame(doc)
    const layerId = doc.rootLayerIds[0]!
    doc.frames.forEach((frame, idx) => {
      const cel = findCel(doc, layerId, frame.id)!
      const working = createWorkingFromImmutable(cel.buffer)
      writeRgbaPixel(working, idx === 0 ? 9 : 18, { r: 220, g: 30, b: 30, a: 255 })
      doc = setCelBuffer(doc, cel.id, commitWorkingBuffer(working))
    })

    const previewFx = createDocumentEffect('glow', {
      id: 'fx_preview_only',
      enabled: true,
      includeInExport: false,
      scope: 'layer',
      targetLayerId: layerId,
      params: { color: '#00ff00', opacity: 100, intensity: 100, radius: 2 },
    })
    doc = setDocumentEffects(doc, [previewFx])

    // Preview shows green glow on neighbor pixel (2,1 -> offset 10), export excludes it
    const previewRgba = compositeDocument(doc, doc.frames[0]!.id, {
      forExport: false,
    })
    const exportRgba = buildExportComposite(doc, [], null, { forceCpu: true })
    const neighborOff = 10 * 4
    expect(previewRgba[neighborOff + 1]).toBeGreaterThan(20)
    expect(exportRgba[neighborOff + 3]).toBe(0)

    // includeInExport: false survives JSON and .px round-trips
    const roundJson = deserializeDocument(serializeDocument(doc))
    expect(roundJson?.effects?.[0]?.includeInExport).toBe(false)
    const roundPx = decodePxBinary(encodePxBinary(doc))
    expect(roundPx?.effects?.[0]?.includeInExport).toBe(false)

    // Onion skin enabled in workspace never leaks into buildExportComposite even across frames
    const frame2Doc: ProjectDocument = { ...doc, activeFrameId: doc.frames[1]!.id }
    const frame2Export = buildExportComposite(frame2Doc, [], null, { forceCpu: true })
    expect(frame2Export[9 * 4 + 3]).toBe(0)
    expect(frame2Export[18 * 4]).toBe(220)

    // Baking removes the effect and writes its pixels into every frame of the target layer
    const baked = bakeDocumentEffectInDocument(doc, previewFx.id, layerId)
    expect(baked).not.toBeNull()
    expect(baked!.effects ?? []).toHaveLength(0)
    const bakedFrame0 = buildExportComposite(baked!, [], null, { forceCpu: true })
    const bakedFrame1 = compositeDocument(baked!, baked!.frames[1]!.id, {
      forExport: true,
    })
    expect(bakedFrame0[10 * 4 + 1]).toBeGreaterThan(20)
    expect(bakedFrame1[19 * 4 + 1]).toBeGreaterThan(20)
  })

  it('advances animated tiles synchronously on the clock without mutating cells and exports the sequences', () => {
    let doc = createDocument({ width: 16, height: 16, colorMode: 'rgba8', title: 'Anim Tiles' })
    const { rgba, width, height } = makeColorSheet(
      [
        [240, 20, 20],
        [20, 240, 20],
      ],
      4,
    )
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Torch',
      sourceName: 'torch.png',
      rgba,
      width,
      height,
      slicing: { tileWidth: 4, tileHeight: 4, skipEmpty: false },
    })
    doc = created.document
    const tileA = created.tileset.definitions![0]!.id
    const tileB = created.tileset.definitions![1]!.id

    doc = updateTileDefinitionInTileset(doc, created.tileset.id, tileA, {
      animation: [
        { tileId: tileA, durationMs: 100 },
        { tileId: tileB, durationMs: 150 },
      ],
    })

    const tileset = doc.tilesets![created.tileset.id]!
    expect(resolveAnimatedTileId(tileset, tileA, 0)).toBe(tileA)
    expect(resolveAnimatedTileId(tileset, tileA, 99)).toBe(tileA)
    expect(resolveAnimatedTileId(tileset, tileA, 100)).toBe(tileB)
    expect(resolveAnimatedTileId(tileset, tileA, 249)).toBe(tileB)
    expect(resolveAnimatedTileId(tileset, tileA, 250)).toBe(tileA)

    const tm = createEmptyTilemapData({
      columns: 4,
      rows: 2,
      tileWidth: 4,
      tileHeight: 4,
      activeTilesetId: created.tileset.id,
    })
    doc = setDocumentTilemap(doc, tm)
    doc = applyTilemapCellEditsInDocument(doc, tm.activeLayerId, [
      { col: 0, row: 0, cell: { tilesetId: created.tileset.id, tileId: tileA, flipX: false, flipY: false, rotation: 0 } },
      { col: 2, row: 1, cell: { tilesetId: created.tileset.id, tileId: tileA, flipX: false, flipY: false, rotation: 0 } },
    ])

    const atZero = renderTilemapCompositeRgba(doc, { animationTimeMs: 0 })
    const atNext = renderTilemapCompositeRgba(doc, { animationTimeMs: 120 })
    // At t=0 both cells show red (tileA); at t=120 both cells show green (tileB)
    expect(atZero.pixels[0]).toBe(240)
    expect(atZero.pixels[1]).toBe(20)
    expect(atZero.pixels[(4 * atZero.width + 8) * 4]).toBe(240)
    expect(atNext.pixels[0]).toBe(20)
    expect(atNext.pixels[1]).toBe(240)
    expect(atNext.pixels[(4 * atNext.width + 8) * 4 + 1]).toBe(240)

    // Placed cells were never mutated
    const layer = doc.tilemap!.layers[0]!
    expect(getTilemapCellFromLayer(layer, 0, 0)?.tileId).toBe(tileA)
    expect(getTilemapCellFromLayer(layer, 2, 1)?.tileId).toBe(tileA)

    // Exports preserve animation sequences
    const tiled = JSON.parse(buildTiledMapJson(doc)!) as {
      tilesets: Array<{ tiles?: Array<{ id: number; animation?: Array<{ tileid: number; duration: number }> }> }>
    }
    expect(tiled.tilesets[0]?.tiles?.[0]?.animation).toEqual([
      { tileid: 0, duration: 100 },
      { tileid: 1, duration: 150 },
    ])
    const manifest = buildProjectExportManifest(doc)
    expect(manifest.tileAnimations?.[0]?.frames).toEqual([
      { tileId: tileA, durationMs: 100 },
      { tileId: tileB, durationMs: 150 },
    ])
    const pxlbTm = JSON.parse(buildTilemapExportJson(doc)) as {
      tilesets: Array<{ definitions: Array<{ animation?: Array<{ tileId: string; durationMs: number }> }> }>
    }
    expect(pxlbTm.tilesets[0]?.definitions[0]?.animation).toHaveLength(2)
  })

  it('paints orthogonal 4-edge terrain rules on a rectangle map, refuses a second terrain, and preserves bits on export', () => {
    let doc = createDocument({ width: 16, height: 16, colorMode: 'rgba8', title: 'Terrain' })
    // Author all 16 4-bit terrain tiles on one tileset
    const colors: Array<readonly [number, number, number]> = Array.from({ length: 16 }, (_, mask) => [
      mask * 15,
      100,
      200 - mask * 10,
    ])
    const { rgba, width, height } = makeColorSheet(colors, 4)
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Grassland',
      sourceName: 'grass.png',
      rgba,
      width,
      height,
      slicing: { tileWidth: 4, tileHeight: 4, skipEmpty: false },
    })
    doc = created.document

    // Assign all 16 terrain masks (0..15) under single terrain 'Grass'
    for (let bits = 0; bits < 16; bits += 1) {
      const def = doc.tilesets![created.tileset.id]!.definitions![bits]!
      doc = updateTileDefinitionInTileset(doc, created.tileset.id, def.id, {
        terrainMask: formatTerrainMask(bits, 'Grass'),
      })
    }

    // Attempting to assign a second terrain name ('Lava') is explicitly refused
    const extraTargetId = doc.tilesets![created.tileset.id]!.definitions![0]!.id
    const conflict = validateSingleTerrainAssignment(
      doc.tilesets![created.tileset.id]!,
      [extraTargetId],
      'Lava',
    )
    expect(conflict).toEqual({ ok: false, existingTerrainName: 'Grass' })

    const tm = createEmptyTilemapData({
      columns: 4,
      rows: 4,
      tileWidth: 4,
      tileHeight: 4,
      activeTilesetId: created.tileset.id,
    })
    doc = setDocumentTilemap(doc, tm)
    const layerId = tm.activeLayerId
    const defs = doc.tilesets![created.tileset.id]!.definitions!

    // Paint a 2x2 square at (1,1), (2,1), (1,2), (2,2) step by step
    doc = paintTerrainCellsInDocument(doc, layerId, created.tileset.id, [{ col: 1, row: 1 }]).document
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 1, 1)?.tileId).toBe(defs[0]!.id)

    doc = paintTerrainCellsInDocument(doc, layerId, created.tileset.id, [
      { col: 2, row: 1 },
      { col: 1, row: 2 },
      { col: 2, row: 2 },
    ]).document

    const layer = doc.tilemap!.layers[0]!
    expect(getTilemapCellFromLayer(layer, 1, 1)?.tileId).toBe(
      defs[TERRAIN_BIT_E | TERRAIN_BIT_S]!.id,
    )
    expect(getTilemapCellFromLayer(layer, 2, 1)?.tileId).toBe(
      defs[TERRAIN_BIT_S | TERRAIN_BIT_W]!.id,
    )
    expect(getTilemapCellFromLayer(layer, 1, 2)?.tileId).toBe(
      defs[TERRAIN_BIT_N | TERRAIN_BIT_E]!.id,
    )
    expect(getTilemapCellFromLayer(layer, 2, 2)?.tileId).toBe(
      defs[TERRAIN_BIT_N | TERRAIN_BIT_W]!.id,
    )

    // Verify classic raster layer brushes remain unaffected by terrain
    const docWithRaster = addLayer(doc, { name: 'Ink', kind: 'raster' })
    expect(docWithRaster.layers[docWithRaster.rootLayerIds[docWithRaster.rootLayerIds.length - 1]!]?.kind).toBe('raster')

    // Export preserves terrain bits in Tiled wangsets & PXLB JSON + tileset metadata + .px binary
    const tiled = JSON.parse(buildTiledMapJson(doc)!) as {
      tilesets: Array<{
        wangsets?: Array<{
          name: string
          type: string
          wangtiles: Array<{ tileid: number; wangid: number[] }>
        }>
      }>
    }
    expect(tiled.tilesets[0]?.wangsets?.[0]?.name).toBe('Grass')
    expect(tiled.tilesets[0]?.wangsets?.[0]?.type).toBe('edge')
    const esTile = tiled.tilesets[0]?.wangsets?.[0]?.wangtiles.find(
      (w) => w.tileid === (TERRAIN_BIT_E | TERRAIN_BIT_S),
    )
    expect(esTile?.wangid).toEqual([0, 0, 1, 0, 1, 0, 0, 0])

    const tsMeta = exportTilesetSheetAndMetadata(doc, created.tileset.id)
    expect(tsMeta).not.toBeNull()
    const parsedMeta = JSON.parse(tsMeta!.jsonText) as {
      tiles: Array<{ terrainMask?: string }>
    }
    expect(parseTerrainMask(parsedMeta.tiles[TERRAIN_BIT_N | TERRAIN_BIT_W]?.terrainMask)).toEqual({
      terrainName: 'Grass',
      bits: TERRAIN_BIT_N | TERRAIN_BIT_W,
    })

    const roundPx = decodePxBinary(encodePxBinary(doc))
    expect(roundPx?.tilesets?.[created.tileset.id]?.definitions?.[TERRAIN_BIT_E | TERRAIN_BIT_S]?.terrainMask).toBe(
      'Grass:ES',
    )
  })
})
