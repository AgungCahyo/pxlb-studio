import { describe, expect, it } from 'vitest'
import {
  addTilemapLayerInDocument,
  applyTilemapCellEditsInDocument,
  createDocument,
  createEmptyTilemapData,
  getTilemapCellFromLayer,
  setDocumentTilemap,
  type TilemapCell,
} from '@pxlb/document'
import { decodePxBinary, encodePxBinary } from '../pxFormat'
import { deserializeDocument, serializeDocument } from '../persistence'
import { buildTiledMapJson, buildTiledTilesetTsx } from '../projectExport'
import {
  BLOB_47_CANONICAL_MASKS,
  BLOB_BIT_E,
  BLOB_BIT_N,
  BLOB_BIT_NE,
  BLOB_BIT_NW,
  BLOB_BIT_S,
  BLOB_BIT_SE,
  BLOB_BIT_SW,
  BLOB_BIT_W,
  MINIMAL_13_BLOB_MASKS,
  applyAutotileSheetPresetInTileset,
  canonicalizeBlobMask,
  createNineSliceInTileset,
  createTerrainInTileset,
  eraseTerrainCellsInDocument,
  floodFillTerrainInDocument,
  getTerrainCoverageSummary,
  paintNineSliceRectInDocument,
  paintTerrainCellsInDocument,
  reapplyAutotileSelectionInDocument,
  rectTerrainInDocument,
  setSelectionManualOverrideInDocument,
  setTileTerrainRuleInTileset,
} from './terrainRules'
import { createTilesetFromRgbaSource, deleteTilemapSelection, moveTilemapSelection } from './tilemapEngine'

function makeBlankSheetDoc(tileCount = 48, columns = 8) {
  const rows = Math.ceil(tileCount / columns)
  const w = columns * 8
  const h = rows * 8
  const rgba = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i += 1) {
    rgba[i * 4] = 80
    rgba[i * 4 + 1] = 160
    rgba[i * 4 + 2] = 90
    rgba[i * 4 + 3] = 255
  }
  let doc = createDocument({ width: 16, height: 16 })
  const created = createTilesetFromRgbaSource(doc, {
    name: 'Biome',
    sourceName: 'biome.png',
    rgba,
    width: w,
    height: h,
    slicing: { tileWidth: 8, tileHeight: 8, skipEmpty: false },
  })
  doc = created.document
  const tm = createEmptyTilemapData({ columns: 10, rows: 10, tileWidth: 8, tileHeight: 8 })
  doc = setDocumentTilemap(doc, { ...tm, activeTilesetId: created.tileset.id })
  return {
    doc,
    tilesetId: created.tileset.id,
    layerId: doc.tilemap!.activeLayerId,
    defs: doc.tilesets![created.tileset.id]!.definitions!,
  }
}

describe('3x3 Autotiling, 47-tile Blob & 9-Slice Engine', () => {
  it('canonicalizes exactly 47 distinct 3x3 Blob masks via diagonal corner-gating', () => {
    expect(BLOB_47_CANONICAL_MASKS).toHaveLength(47)
    expect(MINIMAL_13_BLOB_MASKS).toHaveLength(13)

    // NE bit alone without both N and E must be gated off
    expect(canonicalizeBlobMask(BLOB_BIT_NE)).toBe(0)
    expect(canonicalizeBlobMask(BLOB_BIT_N | BLOB_BIT_NE)).toBe(BLOB_BIT_N)
    expect(canonicalizeBlobMask(BLOB_BIT_E | BLOB_BIT_NE)).toBe(BLOB_BIT_E)
    // NE activates only when BOTH N and E are present
    expect(canonicalizeBlobMask(BLOB_BIT_N | BLOB_BIT_E | BLOB_BIT_NE)).toBe(
      BLOB_BIT_N | BLOB_BIT_E | BLOB_BIT_NE,
    )
  })

  it('distinguishes 47-Blob inner corners, 16-Edge orthogonal masks, and 9-Slice templates', () => {
    const setup = makeBlankSheetDoc(48, 8)
    let { doc } = setup
    const { tilesetId, layerId } = setup

    const createdTerrain = createTerrainInTileset(doc, tilesetId, {
      name: 'Grass',
      mode: 'blob47',
    })
    doc = createdTerrain.document
    const grassId = createdTerrain.terrain!.id

    // Apply full 47-tile blob preset across the 48 definitions
    doc = applyAutotileSheetPresetInTileset(doc, tilesetId, grassId, 'blob47-seq', 0)
    const cov = getTerrainCoverageSummary(doc.tilesets![tilesetId]!, grassId)
    expect(cov.uniqueMasks).toBe(47)
    expect(cov.expectedMasks).toBe(47)

    // Paint an L-shape of 3 tiles: (2,2), (3,2), (2,3) -> (2,2) has E & S, NO SE diagonal!
    const lShape = paintTerrainCellsInDocument(
      doc,
      layerId,
      tilesetId,
      [
        { col: 2, row: 2 },
        { col: 3, row: 2 },
        { col: 2, row: 3 },
      ],
      { terrainId: grassId },
    )
    doc = lShape.document
    const cornerWithoutSE = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 2, 2)!
    const ruleWithoutSE = doc.tilesets![tilesetId]!.definitions!.find(
      (d) => d.id === cornerWithoutSE.tileId,
    )!.terrainRule!
    expect(ruleWithoutSE.peering[2]).toBe(grassId) // E
    expect(ruleWithoutSE.peering[4]).toBe(grassId) // S
    expect(ruleWithoutSE.peering[3]).toBeNull() // SE missing -> inner-corner notch

    // Now paint (3,3) completing the 2x2 block -> (2,2) upgrades to E + S + SE solid corner!
    const completed2x2 = paintTerrainCellsInDocument(
      doc,
      layerId,
      tilesetId,
      [{ col: 3, row: 3 }],
      { terrainId: grassId },
    )
    doc = completed2x2.document
    const cornerWithSE = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 2, 2)!
    const ruleWithSE = doc.tilesets![tilesetId]!.definitions!.find(
      (d) => d.id === cornerWithSE.tileId,
    )!.terrainRule!
    expect(cornerWithSE.tileId).not.toBe(cornerWithoutSE.tileId)
    expect(ruleWithSE.peering[3]).toBe(grassId) // SE now active

    // Erase (3,3) -> (2,2) automatically reverts back to the E+S without-SE tile
    doc = eraseTerrainCellsInDocument(doc, layerId, [{ col: 3, row: 3 }])
    const reverted = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 2, 2)!
    expect(reverted.tileId).toBe(cornerWithoutSE.tileId)

    // Compare against 9-Slice rectangular frame (stretches TL, T, TR, L, C, R, BL, B, BR independently of neighbor graph)
    const nsCreated = createNineSliceInTileset(doc, tilesetId, {
      name: 'Panel',
      tileIds: setup.defs.slice(0, 9).map((d) => d.id),
    })
    doc = nsCreated.document
    doc = paintNineSliceRectInDocument(
      doc,
      layerId,
      tilesetId,
      nsCreated.nineSlice!.id,
      5,
      5,
      8,
      7,
    )
    const layer = doc.tilemap!.layers[0]!
    expect(getTilemapCellFromLayer(layer, 5, 5)?.tileId).toBe(setup.defs[0]!.id) // TL
    expect(getTilemapCellFromLayer(layer, 6, 5)?.tileId).toBe(setup.defs[1]!.id) // T
    expect(getTilemapCellFromLayer(layer, 8, 5)?.tileId).toBe(setup.defs[2]!.id) // TR
    expect(getTilemapCellFromLayer(layer, 6, 6)?.tileId).toBe(setup.defs[4]!.id) // C
    expect(getTilemapCellFromLayer(layer, 8, 7)?.tileId).toBe(setup.defs[8]!.id) // BR
  })

  it('selects weighted variations deterministically by coordinate and supports multi-terrain transitions', () => {
    const setup = makeBlankSheetDoc(12, 6)
    let { doc } = setup
    const { tilesetId, layerId, defs } = setup

    const grassRes = createTerrainInTileset(doc, tilesetId, { name: 'Grass', mode: 'edge4' })
    doc = grassRes.document
    const grassId = grassRes.terrain!.id

    const dirtRes = createTerrainInTileset(doc, tilesetId, { name: 'Dirt', mode: 'edge4' })
    doc = dirtRes.document
    const dirtId = dirtRes.terrain!.id

    // Two isolated Grass variants with weights 1 and 5
    doc = setTileTerrainRuleInTileset(doc, tilesetId, defs[0]!.id, {
      terrainId: grassId,
      peering: [null, null, null, null, null, null, null, null],
      weight: 1,
    })
    doc = setTileTerrainRuleInTileset(doc, tilesetId, defs[1]!.id, {
      terrainId: grassId,
      peering: [null, null, null, null, null, null, null, null],
      weight: 5,
    })
    // Grass tile specifically transitioning to Dirt on East (slot 2)
    doc = setTileTerrainRuleInTileset(doc, tilesetId, defs[2]!.id, {
      terrainId: grassId,
      peering: [null, null, dirtId, null, null, null, null, null],
      weight: 1,
    })
    // Dirt base tile
    doc = setTileTerrainRuleInTileset(doc, tilesetId, defs[3]!.id, {
      terrainId: dirtId,
      peering: [null, null, null, null, null, null, null, null],
      weight: 1,
    })

    // Paint isolated checkerboard Grass cells -> deterministically repeatable & distributes across both variants
    const pickedIds = new Set<string>()
    for (let r = 0; r < 10; r += 2) {
      for (let c = 0; c < 10; c += 2) {
        const res = paintTerrainCellsInDocument(
          doc,
          layerId,
          tilesetId,
          [{ col: c, row: r }],
          { terrainId: grassId },
        )
        doc = res.document
        pickedIds.add(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, c, r)!.tileId)
      }
    }
    expect(pickedIds.size).toBe(2)

    // Re-painting same coordinate picks exact same tile deterministically
    const beforeRe = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 4, 0)!.tileId
    doc = paintTerrainCellsInDocument(doc, layerId, tilesetId, [{ col: 4, row: 0 }], {
      terrainId: grassId,
    }).document
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 4, 0)!.tileId).toBe(beforeRe)

    // Paint Dirt at (5,0) next to Grass at (4,0) -> (4,0) resolves the Grass->Dirt East transition tile!
    doc = paintTerrainCellsInDocument(doc, layerId, tilesetId, [{ col: 5, row: 0 }], {
      terrainId: dirtId,
    }).document
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 4, 0)!.tileId).toBe(defs[2]!.id)
  })

  it('isolates neighbor updates per layer, respects manualOverride locks, and refreshes neighbors on move/delete', () => {
    const setup = makeBlankSheetDoc(16, 4)
    let { doc } = setup
    const { tilesetId, layerId, defs } = setup

    const grassRes = createTerrainInTileset(doc, tilesetId, { name: 'Grass', mode: 'edge4' })
    doc = grassRes.document
    const grassId = grassRes.terrain!.id
    doc = applyAutotileSheetPresetInTileset(doc, tilesetId, grassId, 'edge16-seq', 0)

    // Paint rect (1,1)->(3,1) on Layer 1
    doc = rectTerrainInDocument(doc, layerId, tilesetId, 1, 1, 3, 1, { terrainId: grassId }).document
    const origLeft = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 1, 1)!
    const origMid = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 2, 1)!
    expect(origLeft.tileId).not.toBe(defs[0]!.id) // connected to East

    // Layer 2 painted adjacent at (1,0) must NOT alter Layer 1's tile at (1,1)
    const layer2 = addTilemapLayerInDocument(doc, { name: 'Overlay' })
    doc = layer2.document
    doc = paintTerrainCellsInDocument(
      doc,
      layer2.layerId,
      tilesetId,
      [{ col: 1, row: 0 }],
      { terrainId: grassId },
    ).document
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 1, 1)!.tileId).toBe(origLeft.tileId)

    // Manual override lock prevents neighbor recalculation from replacing (2,1)
    const manualTile: TilemapCell = {
      tilesetId,
      tileId: defs[15]!.id,
      flipX: false,
      flipY: false,
      rotation: 0,
      terrainId: grassId,
      manualOverride: true,
    }
    doc = applyTilemapCellEditsInDocument(doc, layerId, [{ col: 2, row: 1, cell: manualTile }])
    // Deleting neighbor (3,1) leaves manual tile untouched while updating non-locked neighbors
    doc = deleteTilemapSelection(doc, layerId, { col: 3, row: 1, width: 1, height: 1 })
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 2, 1)!.tileId).toBe(defs[15]!.id)
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 2, 1)!.manualOverride).toBe(true)

    // Unlocking + re-applying autotile snaps (2,1) back into rule selection (connected only West to (1,1))
    doc = setSelectionManualOverrideInDocument(doc, layerId, { col: 2, row: 1, width: 1, height: 1 }, false)
    doc = reapplyAutotileSelectionInDocument(doc, layerId, { col: 2, row: 1, width: 1, height: 1 })
    const reapplied = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 2, 1)!
    expect(reapplied.tileId).not.toBe(origMid.tileId)
    expect(reapplied.manualOverride).toBeUndefined()

    // Flood fill & move selection update neighbors
    doc = floodFillTerrainInDocument(doc, layerId, tilesetId, 1, 1, { terrainId: grassId }).document
    const moved = moveTilemapSelection(doc, layerId, { col: 1, row: 1, width: 1, height: 1 }, 5, 5)
    doc = moved.document
    // Tile moved away from (1,1) -> neighbor (2,1) loses its West connection and switches to isolated (defs[0])
    expect(getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 2, 1)!.tileId).toBe(defs[0]!.id)
  })

  it('exports Tiled TSX/TMJ wangsets and round-trips terrains & nineSlices through JSON and .px binary', () => {
    const setup = makeBlankSheetDoc(16, 4)
    let { doc } = setup
    const { tilesetId, defs } = setup

    const tr = createTerrainInTileset(doc, tilesetId, {
      name: 'Stone',
      color: '#38bdf8',
      mode: 'blob47',
    })
    doc = tr.document
    const stoneId = tr.terrain!.id
    doc = applyAutotileSheetPresetInTileset(doc, tilesetId, stoneId, 'minimal13-seq', 0)

    const ns = createNineSliceInTileset(doc, tilesetId, {
      name: 'Frame',
      tileIds: defs.slice(0, 9).map((d) => d.id),
    })
    doc = ns.document

    const tsx = buildTiledTilesetTsx(doc.tilesets![tilesetId]!, 'biome.png')
    expect(tsx).toContain('<wangsets>')
    expect(tsx).toContain('name="Stone" type="mixed"')
    expect(tsx).toContain('wangid="')

    const tmj = JSON.parse(buildTiledMapJson(doc)!) as {
      tilesets: Array<{ wangsets?: Array<{ name: string; type: string; wangtiles: unknown[] }> }>
    }
    expect(tmj.tilesets[0]?.wangsets?.[0]?.name).toBe('Stone')
    expect(tmj.tilesets[0]?.wangsets?.[0]?.type).toBe('mixed')
    expect(tmj.tilesets[0]?.wangsets?.[0]?.wangtiles.length).toBeGreaterThanOrEqual(13)

    // JSON persistence roundtrip
    const jsonRoundtrip = deserializeDocument(serializeDocument(doc))
    expect(jsonRoundtrip?.tilesets?.[tilesetId]?.terrains?.[0]?.name).toBe('Stone')
    expect(jsonRoundtrip?.tilesets?.[tilesetId]?.nineSlices?.[0]?.name).toBe('Frame')

    // Binary .px PXTM roundtrip
    const pxDecoded = decodePxBinary(encodePxBinary(doc))
    expect(pxDecoded.tilesets?.[tilesetId]?.terrains?.[0]?.name).toBe('Stone')
    expect(pxDecoded.tilesets?.[tilesetId]?.nineSlices?.[0]?.name).toBe('Frame')
  })
})
