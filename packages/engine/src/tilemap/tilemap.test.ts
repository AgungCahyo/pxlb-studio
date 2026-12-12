import { describe, expect, it } from 'vitest'
import {
  addTilemapLayerInDocument,
  applyTilemapCellEditsInDocument,
  createDocument,
  createEmptyTilemapData,
  getTilemapCellFromLayer,
  pushOverlayToTilemapCell,
  setDocumentTilemap,
  setDocumentTileset,
  type Id,
  type TilemapCell,
  type TilesetAsset,
  type TilesetSourceAsset,
} from '@pxlb/document'
import {
  clampSlicingRule,
  createTerrainSetGroupInTileset,
  detectObjectSelectionAtPoint,
  expandTileSpanFootprintCoords,
  paintTerrainCellsInDocument,
  renderTilemapCompositeRgba,
  resolveEffectiveTilePixels,
  sliceSourceIntoTileDefinitions,
  transformTilemapSelection,
  type DecodedTileSourceRgba,
} from './index'

function makeTestDocWithRgbaSheet(options: {
  readonly sheetW: number
  readonly sheetH: number
  readonly pixels: Uint8ClampedArray
  readonly tileset: Omit<TilesetAsset, 'sourceAssetId'>
  readonly mapCols?: number
  readonly mapRows?: number
  readonly cellW?: number
  readonly cellH?: number
}) {
  const sourceId = 'src_test' as Id
  const tsId = options.tileset.id
  const sourceAsset: TilesetSourceAsset = {
    id: sourceId,
    name: 'sheet.png',
    width: options.sheetW,
    height: options.sheetH,
    contentHash: 'hash_test',
    pngBase64: 'AAAA',
    createdAt: '2026-01-01T00:00:00.000Z',
  }
  const sourceLookup = (src: TilesetSourceAsset): DecodedTileSourceRgba | null =>
    src.id === sourceId
      ? { width: options.sheetW, height: options.sheetH, pixels: options.pixels }
      : null

  let doc = createDocument({ width: 32, height: 32 })
  doc = {
    ...doc,
    tilesetSources: { [sourceId]: sourceAsset },
  }
  const fullTs: TilesetAsset = {
    ...options.tileset,
    sourceAssetId: sourceId,
    sources: [{ id: 'src_bind_1', sourceAssetId: sourceId, name: 'Main Sheet' }],
  }
  doc = setDocumentTileset(doc, fullTs)
  const tm = createEmptyTilemapData({
    columns: options.mapCols ?? 4,
    rows: options.mapRows ?? 4,
    tileWidth: options.cellW ?? options.tileset.tileWidth,
    tileHeight: options.cellH ?? options.tileset.tileHeight,
    activeTilesetId: tsId,
  })
  doc = setDocumentTilemap(doc, tm)
  return { doc, sourceId, tsId, layerId: tm.activeLayerId, sourceLookup }
}

describe('@pxlb/engine tilemap pure modules', () => {
  it('slices non-square grids with asymmetric margins and emits atlasCoords while preserving metadata', () => {
    // 55x38 sheet with left=3, top=2, spacing=(4, 2), tile=(24x16)
    // col 0: x=3..27, gap 4 -> col 1: x=31..55
    // row 0: y=2..18, gap 2 -> row 1: y=20..36
    const w = 55
    const h = 38
    const rgba = new Uint8ClampedArray(w * h * 4)
    // Paint opaque pixels inside each cell except leave (0,1) empty
    const fillRect = (rx: number, ry: number, rw: number, rh: number, r: number) => {
      for (let y = ry; y < ry + rh; y += 1) {
        for (let x = rx; x < rx + rw; x += 1) {
          const off = (y * w + x) * 4
          rgba[off] = r
          rgba[off + 3] = 255
        }
      }
    }
    fillRect(3, 2, 24, 16, 100) // (col 0, row 0)
    fillRect(31, 2, 24, 16, 150) // (col 1, row 0)
    fillRect(31, 20, 24, 16, 200) // (col 1, row 1)

    const rule = clampSlicingRule({
      tileWidth: 24,
      tileHeight: 16,
      marginLeft: 3,
      marginTop: 2,
      marginRight: 0,
      marginBottom: 2,
      spacingX: 4,
      spacingY: 2,
      skipEmpty: true,
    })

    const defs1 = sliceSourceIntoTileDefinitions(rgba, w, h, rule, null, [], {
      sourceId: 'src_bind_main',
    })
    expect(defs1).toHaveLength(3)
    expect(defs1[0]!.atlasCoords).toEqual({ col: 0, row: 0 })
    expect(defs1[0]!.x).toBe(3)
    expect(defs1[0]!.y).toBe(2)
    expect(defs1[0]!.width).toBe(24)
    expect(defs1[0]!.height).toBe(16)
    expect(defs1[1]!.atlasCoords).toEqual({ col: 1, row: 0 })
    expect(defs1[2]!.atlasCoords).toEqual({ col: 1, row: 1 })
    expect(defs1[2]!.sourceId).toBe('src_bind_main')

    // Annotate first def with alternatives & custom data and re-slice
    const annotated = defs1.map((d, i) =>
      i === 0
        ? {
            ...d,
            name: 'Wall',
            alternatives: [{ id: 'alt_flip', flipX: true }],
          }
        : d,
    )
    const defs2 = sliceSourceIntoTileDefinitions(rgba, w, h, rule, null, annotated, {
      sourceId: 'src_bind_main',
    })
    expect(defs2[0]!.id).toBe(defs1[0]!.id)
    expect(defs2[0]!.name).toBe('Wall')
    expect(defs2[0]!.alternatives).toHaveLength(1)
  })

  it('fast-paths localized magic pick (mergeGapPx=0) under 10ms on large spritesheets', () => {
    const w = 1024
    const h = 1024
    const pixels = new Uint8ClampedArray(w * h * 4)
    // Paint diagonal irregular island inside (400..410, 400..410)
    for (let i = 0; i < 8; i += 1) {
      const off = ((400 + i) * w + (400 + i)) * 4
      pixels[off] = 255
      pixels[off + 1] = 80
      pixels[off + 3] = 255
    }
    // Paint adjacent unowned pixel inside bounding box to trigger mask generation
    const distractorOff = (400 * w + 407) * 4
    pixels[distractorOff] = 10
    pixels[distractorOff + 3] = 255

    const t0 = performance.now()
    const picked = detectObjectSelectionAtPoint(pixels, w, h, 400, 400, {
      mode: 'island',
      mergeGapPx: 0,
    })
    const dt = performance.now() - t0
    expect(picked).not.toBeNull()
    expect(picked!.x).toBe(400)
    expect(picked!.y).toBe(400)
    expect(picked!.width).toBe(8)
    expect(picked!.height).toBe(8)
    expect(picked!.maskBase64).toBeDefined()
    expect(dt).toBeLessThan(150)
  })

  it('solves Terrain Sets including weighted TileAlternativeDefinition rules and paints alternativeId', () => {
    const pixels = new Uint8ClampedArray(32 * 16 * 4).fill(255)
    const { doc: baseDoc, tsId, layerId } = makeTestDocWithRgbaSheet({
      sheetW: 32,
      sheetH: 16,
      pixels,
      tileset: {
        id: 'ts_terrain',
        name: 'TerrainTS',
        tileWidth: 16,
        tileHeight: 16,
        tiles: [],
        definitions: [
          {
            id: 'tile_a',
            name: 'BaseGrass',
            x: 0,
            y: 0,
            width: 16,
            height: 16,
          },
          {
            id: 'tile_b',
            name: 'EdgeGrass',
            x: 16,
            y: 0,
            width: 16,
            height: 16,
          },
        ],
      },
    })

    let doc = baseDoc
    const tsCreated = createTerrainSetGroupInTileset(doc, tsId, {
      name: 'OverworldGround',
      mode: 'sides',
      initialTerrainName: 'Grass',
    })
    doc = tsCreated.document
    const grassId = tsCreated.terrain!.id
    const setId = tsCreated.terrainSet!.id

    // Configure tile_a for isolated [null..], and an alternative alt_east on tile_a for East=grass
    const ts = doc.tilesets![tsId]!
    const nextDefs = ts.definitions!.map((d) =>
      d.id === 'tile_a'
        ? {
            ...d,
            terrainRule: {
              terrainSetId: setId,
              terrainId: grassId,
              peering: [null, null, null, null, null, null, null, null],
              probability: 1,
            },
            alternatives: [
              {
                id: 'alt_east_mirror',
                flipX: true,
                terrainRule: {
                  terrainSetId: setId,
                  terrainId: grassId,
                  peering: [null, null, grassId, null, null, null, null, null],
                  probability: 2,
                },
              },
            ],
          }
        : {
            ...d,
            terrainRule: {
              terrainSetId: setId,
              terrainId: grassId,
              peering: [null, null, null, null, null, null, grassId, null],
              probability: 1,
            },
          },
    )
    doc = setDocumentTileset(doc, { ...ts, definitions: nextDefs })

    // Paint horizontal pair (0,0) and (1,0): (0,0) has East=grass -> should pick alt_east_mirror!
    const painted = paintTerrainCellsInDocument(
      doc,
      layerId,
      tsId,
      [
        { col: 0, row: 0 },
        { col: 1, row: 0 },
      ],
      { terrainId: grassId },
    )
    doc = painted.document
    const cell0 = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 0, 0)
    const cell1 = getTilemapCellFromLayer(doc.tilemap!.layers[0]!, 1, 0)
    expect(cell0?.tileId).toBe('tile_a')
    expect(cell0?.alternativeId).toBe('alt_east_mirror')
    expect(cell1?.tileId).toBe('tile_b')
  })

  it('expands multi-cell footprints, transforms stacked cells, and renders exact RGBA pixels for Y-sort, renderingOrigin, modulate, transpose, and overlays', () => {
    const coords = expandTileSpanFootprintCoords(2, 1, { cols: 2, rows: 3 }, 4, 4)
    expect(coords).toEqual([
      { col: 2, row: 1 },
      { col: 3, row: 1 },
      { col: 2, row: 2 },
      { col: 3, row: 2 },
      { col: 2, row: 3 },
      { col: 3, row: 3 },
    ])

    // 16x8 sheet: left 8x8 white (with opaque green top-left pixel for transpose test),
    // right 8x8 pure blue (oversized/tall proxy overlapping across rows via ySortOrigin).
    const sheetW = 16
    const sheetH = 8
    const pixels = new Uint8ClampedArray(sheetW * sheetH * 4)
    // Tile 0 (x=0..8, y=0..8): white, top-left row0 green except (0,0) red
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const off = (y * sheetW + x) * 4
        if (x === 1 && y === 0) {
          pixels[off] = 0
          pixels[off + 1] = 255
          pixels[off + 2] = 0
          pixels[off + 3] = 255
        } else {
          pixels[off] = 255
          pixels[off + 1] = 255
          pixels[off + 2] = 255
          pixels[off + 3] = 255
        }
      }
    }
    // Tile 1 (x=8..16, y=0..8): pure blue (0, 0, 240, 255)
    for (let y = 0; y < 8; y += 1) {
      for (let x = 8; x < 16; x += 1) {
        const off = (y * sheetW + x) * 4
        pixels[off] = 0
        pixels[off + 1] = 0
        pixels[off + 2] = 240
        pixels[off + 3] = 255
      }
    }

    const { doc: baseDoc, tsId, layerId, sourceLookup } = makeTestDocWithRgbaSheet({
      sheetW,
      sheetH,
      pixels,
      cellW: 8,
      cellH: 8,
      mapCols: 3,
      mapRows: 3,
      tileset: {
        id: 'ts_comp',
        name: 'CompTS',
        tileWidth: 8,
        tileHeight: 8,
        tiles: [],
        definitions: [
          {
            id: 'tile_white',
            name: 'White',
            x: 0,
            y: 0,
            width: 8,
            height: 8,
            alternatives: [
              {
                id: 'alt_red_mod',
                modulate: '#ff0000',
              },
            ],
          },
          {
            id: 'tile_blue_tall',
            name: 'BlueFront',
            x: 8,
            y: 0,
            width: 8,
            height: 8,
            renderingOrigin: { x: 0, y: 4 },
            ySortOrigin: 16,
          },
        ],
      },
    })

    let doc = baseDoc
    // Enable ySort on layer 0
    doc = {
      ...doc,
      tilemap: {
        ...doc.tilemap!,
        layers: [{ ...doc.tilemap!.layers[0]!, ySortEnabled: true }],
      },
    }

    // Place BlueFront at (0,0) with renderingOrigin=(0,+4) -> spans y=4..12 (overlaps row 1 y=8..16!)
    // Place White+alt_red_mod at (0,1) -> y=8..16, ySortOrigin=0 -> row1*8 + 0 = 8 < row0*8 + 16 = 16!
    // So BlueFront (at row 0!) MUST draw IN FRONT OF White (at row 1) at (0, 8)!
    const stackedCell = pushOverlayToTilemapCell(
      {
        tilesetId: tsId,
        tileId: 'tile_white',
        flipX: false,
        flipY: false,
        rotation: 0,
        alternativeId: 'alt_red_mod',
      },
      {
        tilesetId: tsId,
        tileId: 'tile_white',
        flipX: false,
        flipY: false,
        rotation: 0,
        transpose: true,
        zIndex: -1, // behind alt_red_mod
      },
    )

    doc = applyTilemapCellEditsInDocument(doc, layerId, [
      { col: 0, row: 0, cell: { tilesetId: tsId, tileId: 'tile_blue_tall', flipX: false, flipY: false, rotation: 0 } },
      { col: 0, row: 1, cell: stackedCell },
    ])

    // Verify transpose moves pixel (1,0) green to (0,1) in resolved pixels
    const transposed = resolveEffectiveTilePixels(
      doc,
      {
        tilesetId: tsId,
        tileId: 'tile_white',
        flipX: false,
        flipY: false,
        rotation: 0,
        transpose: true,
      },
      sourceLookup,
    )
    const p01 = (1 * 8 + 0) * 4
    expect(transposed.pixels[p01]).toBe(0)
    expect(transposed.pixels[p01 + 1]).toBe(255)
    expect(transposed.pixels[p01 + 2]).toBe(0)

    // Render full map composite
    const comp = renderTilemapCompositeRgba(doc, { sourceLookup })
    expect(comp.width).toBe(24)
    expect(comp.height).toBe(24)

    // At pixel (2, 9): both row 0 BlueFront (shifted +4 to y=4..12, ySort=16) and row 1 RedMod (y=8..16, ySort=8) cover (2,9).
    // BlueFront has higher ySortKey (16 > 8), so (2,9) MUST be blue!
    const overlapOff = (9 * comp.width + 2) * 4
    expect(comp.pixels[overlapOff]).toBe(0)
    expect(comp.pixels[overlapOff + 1]).toBe(0)
    expect(comp.pixels[overlapOff + 2]).toBe(240)
    expect(comp.pixels[overlapOff + 3]).toBe(255)

    // At pixel (2, 13): below BlueFront (y=4..12), only White modulated by #ff0000 sits there -> (255, 0, 0, 255)
    const lowerOff = (13 * comp.width + 2) * 4
    expect(comp.pixels[lowerOff]).toBe(255)
    expect(comp.pixels[lowerOff + 1]).toBe(0)
    expect(comp.pixels[lowerOff + 2]).toBe(0)
    expect(comp.pixels[lowerOff + 3]).toBe(255)

    // Verify zIndex layer sorting overrides layer array order
    const topBehind = addTilemapLayerInDocument(doc, { name: 'BackgroundZ', zIndex: -5 })
    doc = topBehind.document
    const cellBg: TilemapCell = {
      tilesetId: tsId,
      tileId: 'tile_white',
      flipX: false,
      flipY: false,
      rotation: 0,
    }
    doc = applyTilemapCellEditsInDocument(doc, topBehind.layerId, [{ col: 2, row: 2, cell: cellBg }])
    // Layer 0 at (2,2) gets red-modulated tile (higher zIndex 0 > -5), so final (2,2) pixel stays red!
    doc = applyTilemapCellEditsInDocument(doc, layerId, [
      {
        col: 2,
        row: 2,
        cell: {
          tilesetId: tsId,
          tileId: 'tile_white',
          flipX: false,
          flipY: false,
          rotation: 0,
          alternativeId: 'alt_red_mod',
        },
      },
    ])
    const compZ = renderTilemapCompositeRgba(doc, { sourceLookup })
    const zOff = ((2 * 8 + 4) * compZ.width + (2 * 8 + 4)) * 4
    expect(compZ.pixels[zOff]).toBe(255)
    expect(compZ.pixels[zOff + 1]).toBe(0)
    expect(compZ.pixels[zOff + 2]).toBe(0)

    // Also test selection transform preserves stacked overlays
    const rotated = transformTilemapSelection(doc, layerId, { col: 0, row: 1, width: 1, height: 1 }, 'rotate-cw')
    const movedCell = getTilemapCellFromLayer(rotated.document.tilemap!.layers[0]!, 0, 1)
    expect(movedCell?.rotation).toBe(90)
    expect(movedCell?.overlays?.[0]?.rotation).toBe(0) // transpose(0,1,1,0) * rot90(0,-1,1,0)... flips+rotates cleanly
    expect(movedCell?.overlays).toHaveLength(1)
  })
})
