import { describe, expect, it } from 'vitest'
import {
  createDocument,
  type TilesetAsset,
} from '@pxlb/document'
import { decodeZipArchive } from './formats'
import {
  buildTiledMapJson,
  buildTiledTilesetTsx,
  exportDocumentGameReadyZip,
} from './projectExport'
import { createTilesetFromRgbaSource } from './tilemap/tilemapEngine'

function makeTestRgba(): Uint8ClampedArray {
  const w = 32
  const h = 32
  const rgba = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i += 1) {
    rgba[i * 4] = 220
    rgba[i * 4 + 1] = 50
    rgba[i * 4 + 2] = 50
    rgba[i * 4 + 3] = 255
  }
  return rgba
}

describe('projectExport - Phase 3 Game-Ready Export & Tiled Interop', () => {
  it('buildTiledTilesetTsx produces valid XML with collision, animation, properties, and wangsets', () => {
    const tileset: TilesetAsset = {
      id: 'ts_test' as any,
      name: 'Forest & Dungeon <Tiles>',
      tileWidth: 16,
      tileHeight: 16,
      tilesPerRow: 2,
      tiles: [],
      definitions: [
        {
          id: 'tile_0' as any,
          name: 'Solid Rock',
          x: 0,
          y: 0,
          width: 16,
          height: 16,
          collision: {
            solid: true,
            shape: 'rect',
            bounds: { x: 2, y: 2, width: 12, height: 12 },
            tags: ['obstacle', 'rock'],
          },
          terrainMask: 'N,E',
          customData: { hardness: 5 },
        },
        {
          id: 'tile_1' as any,
          name: 'Water Stream',
          x: 16,
          y: 0,
          width: 16,
          height: 16,
          animation: [
            { tileId: 'tile_1' as any, durationMs: 120 },
            { tileId: 'tile_0' as any, durationMs: 180 },
          ],
        },
      ],
    }

    const xml = buildTiledTilesetTsx(tileset, 'forest_dungeon.png')
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
    expect(xml).toContain('<tileset version="1.10" tiledversion="1.10.2"')
    expect(xml).toContain('name="Forest &amp; Dungeon &lt;Tiles&gt;"')
    expect(xml).toContain('tilewidth="16" tileheight="16" tilecount="2" columns="2"')
    expect(xml).toContain('<image source="forest_dungeon.png" width="32" height="16"/>')

    // Collision & properties on tile 0
    expect(xml).toContain('<tile id="0">')
    expect(xml).toContain('<property name="terrainMask" value="N,E"/>')
    expect(xml).toContain('<property name="hardness" value="5"/>')
    expect(xml).toContain('<object id="1" name="obstacle, rock" x="2" y="2" width="12" height="12"/>')

    // Animation on tile 1
    expect(xml).toContain('<tile id="1">')
    expect(xml).toContain('<frame tileid="1" duration="120"/>')
    expect(xml).toContain('<frame tileid="0" duration="180"/>')
  })

  it('buildTiledMapJson maintains strict 0-args backward compatibility', () => {
    let doc = createDocument({ width: 16, height: 16, title: 'Classic Map' })
    const rgba = makeTestRgba()
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Dungeon',
      sourceName: 'dungeon.png',
      rgba,
      width: 32,
      height: 32,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: false },
    })
    doc = {
      ...created.document,
      tilemap: {
        formatVersion: 1,
        columns: 2,
        rows: 2,
        tileWidth: 16,
        tileHeight: 16,
        activeLayerId: 'layer_1' as any,
        layers: [
          {
            id: 'layer_1' as any,
            name: 'Ground',
            visible: true,
            locked: false,
            opacity: 100,
            blend: 'normal',
            chunks: {},
          },
        ],
      },
    }

    const tiledWithoutOptions = JSON.parse(buildTiledMapJson(doc)!)
    expect(tiledWithoutOptions.type).toBe('map')
    expect(tiledWithoutOptions.tilesets[0].name).toBe('Dungeon')
    expect(tiledWithoutOptions.tilesets[0].image).toBe('Dungeon.png')
    expect(tiledWithoutOptions.tilesets[0].firstgid).toBe(1)
    expect(tiledWithoutOptions.tilesets[0].source).toBeUndefined()
  })

  it('buildTiledMapJson links external TSX when externalTilesetSources is supplied', () => {
    let doc = createDocument({ width: 16, height: 16, title: 'External Map' })
    const rgba = makeTestRgba()
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Dungeon',
      sourceName: 'dungeon.png',
      rgba,
      width: 32,
      height: 32,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: false },
    })
    doc = {
      ...created.document,
      tilemap: {
        formatVersion: 1,
        columns: 2,
        rows: 2,
        tileWidth: 16,
        tileHeight: 16,
        activeLayerId: 'layer_1' as any,
        layers: [
          {
            id: 'layer_1' as any,
            name: 'Ground',
            visible: true,
            locked: false,
            opacity: 100,
            blend: 'normal',
            chunks: {},
          },
        ],
      },
    }

    const tiledWithOptions = JSON.parse(
      buildTiledMapJson(doc, {
        externalTilesetSources: {
          [created.tileset.id]: '../tileset/dungeon.tsx',
        },
      })!,
    )
    expect(tiledWithOptions.tilesets).toEqual([
      {
        firstgid: 1,
        source: '../tileset/dungeon.tsx',
      },
    ])
  })

  it('exportDocumentGameReadyZip packages standalone sprite sheet, palette, and manifest', async () => {
    const doc = createDocument({ width: 16, height: 16, title: 'Hero Knight' })
    const zipBytes = await exportDocumentGameReadyZip(doc)
    expect(zipBytes.byteLength).toBeGreaterThan(100)

    const entries = decodeZipArchive(zipBytes)
    const entryNames = entries.map((e) => e.name)

    expect(entryNames).toContain('export.json')
    expect(entryNames).toContain('sprites/hero-knight-sheet.png')
    expect(entryNames).toContain('sprites/hero-knight-sheet.json')
    expect(entryNames).toContain('palettes/hero-knight.hex')

    const manifestEntry = entries.find((e) => e.name === 'export.json')
    expect(manifestEntry).toBeDefined()
    const manifest = JSON.parse(new TextDecoder().decode(manifestEntry!.data))
    expect(manifest.format).toBe('pxlb-export-manifest')
    expect(manifest.version).toBe(1)
    expect(manifest.title).toBe('Hero Knight')
    expect(manifest.files.every((f: any) => f.optional === false)).toBe(true)
    expect(manifest.files.map((f: any) => f.name)).toEqual([
      'sprites/hero-knight-sheet.png',
      'sprites/hero-knight-sheet.json',
      'palettes/hero-knight.hex',
    ])
  })

  it('exportDocumentGameReadyZip bundles tileset PNG/TSX and Tiled TMJ when tilemap is present', async () => {
    let doc = createDocument({ width: 16, height: 16, title: 'Level Map' })
    const rgba = makeTestRgba()
    const created = createTilesetFromRgbaSource(doc, {
      name: 'Dungeon',
      sourceName: 'dungeon.png',
      rgba,
      width: 32,
      height: 32,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: false },
    })
    doc = {
      ...created.document,
      tilemap: {
        formatVersion: 1,
        columns: 4,
        rows: 4,
        tileWidth: 16,
        tileHeight: 16,
        activeLayerId: 'layer_1' as any,
        layers: [
          {
            id: 'layer_1' as any,
            name: 'Ground',
            visible: true,
            locked: false,
            opacity: 100,
            blend: 'normal',
            chunks: {},
          },
        ],
      },
    }

    const zipBytes = await exportDocumentGameReadyZip(doc)
    const entries = decodeZipArchive(zipBytes)
    const entryNames = entries.map((e) => e.name)

    expect(entryNames).toContain('export.json')
    expect(entryNames).toContain('sprites/level-map-sheet.png')
    expect(entryNames).toContain('sprites/level-map-sheet.json')
    expect(entryNames).toContain('palettes/level-map.hex')
    expect(entryNames).toContain('tileset/dungeon.png')
    expect(entryNames).toContain('tileset/dungeon.tsx')
    expect(entryNames).toContain('tilemap/level.tmj')

    // TMJ should reference ../tileset/dungeon.tsx
    const tmjEntry = entries.find((e) => e.name === 'tilemap/level.tmj')
    expect(tmjEntry).toBeDefined()
    const tmjJson = JSON.parse(new TextDecoder().decode(tmjEntry!.data))
    expect(tmjJson.tilesets[0]?.source).toBe('../tileset/dungeon.tsx')

    // Manifest lists all actual included files with relative paths
    const manifestEntry = entries.find((e) => e.name === 'export.json')
    const manifest = JSON.parse(new TextDecoder().decode(manifestEntry!.data))
    expect(manifest.files.map((f: any) => f.name)).toEqual([
      'sprites/level-map-sheet.png',
      'sprites/level-map-sheet.json',
      'palettes/level-map.hex',
      'tileset/dungeon.png',
      'tileset/dungeon.tsx',
      'tilemap/level.tmj',
    ])
  })

  it('exports all 8 D4 states, cell overlay sub-layers, terrainSets wangsets, and layer zIndex/ySortEnabled cleanly', () => {
    let doc = createDocument({ width: 16, height: 16, title: 'Godot Export' })
    const created = createTilesetFromRgbaSource(doc, {
      name: 'WorldSet',
      sourceName: 'world.png',
      rgba: makeTestRgba(),
      width: 32,
      height: 32,
      slicing: { tileWidth: 16, tileHeight: 16, skipEmpty: false },
    })
    doc = created.document
    const tsId = created.tileset.id
    const defs = created.tileset.definitions!
    const tile0 = defs[0]!
    const tile1 = defs[1]!

    // Configure terrainSets + probability + cellSpan + renderingOrigin + ySortOrigin
    const terrainSetId = 'tset_world' as any
    const grassId = 'tr_grass' as any
    doc = {
      ...doc,
      tilesets: {
        ...doc.tilesets,
        [tsId]: {
          ...doc.tilesets![tsId]!,
          terrainSets: [
            {
              id: terrainSetId,
              name: 'Overworld',
              mode: 'corners-and-sides',
              terrains: [{ id: grassId, name: 'Grass', color: '#22c55e' }],
            },
          ],
          definitions: defs.map((d, i) =>
            i === 0
              ? {
                  ...d,
                  cellSpan: { cols: 2, rows: 1 },
                  renderingOrigin: { x: 0, y: -4 },
                  ySortOrigin: 6,
                  terrainRule: {
                    terrainSetId,
                    terrainId: grassId,
                    peering: [grassId, null, grassId, null, null, null, null, null],
                    probability: 2.5,
                  },
                }
              : d,
          ),
        },
      },
      tilemap: {
        formatVersion: 1,
        columns: 4,
        rows: 2,
        tileWidth: 16,
        tileHeight: 16,
        activeLayerId: 'layer_fg' as any,
        layers: [
          {
            id: 'layer_fg' as any,
            name: 'Foreground',
            visible: true,
            locked: false,
            opacity: 100,
            blend: 'normal',
            zIndex: 5,
            ySortEnabled: true,
            chunks: {
              '0,0': {
                cx: 0,
                cy: 0,
                palette: [
                  // 8 D4 states across row 0 & row 1 + stacked overlay at (0,0)
                  {
                    tilesetId: tsId,
                    tileId: tile0.id,
                    flipX: false,
                    flipY: false,
                    rotation: 0,
                    overlays: [
                      {
                        tilesetId: tsId,
                        tileId: tile1.id,
                        flipX: false,
                        flipY: false,
                        transpose: true,
                        rotation: 0,
                      },
                    ],
                  },
                  { tilesetId: tsId, tileId: tile0.id, flipX: true, flipY: false, rotation: 0 },
                  { tilesetId: tsId, tileId: tile0.id, flipX: false, flipY: true, rotation: 0 },
                  { tilesetId: tsId, tileId: tile0.id, flipX: true, flipY: true, rotation: 0 },
                  { tilesetId: tsId, tileId: tile0.id, flipX: false, flipY: false, transpose: true, rotation: 0 },
                  { tilesetId: tsId, tileId: tile0.id, flipX: false, flipY: false, rotation: 90 },
                  { tilesetId: tsId, tileId: tile0.id, flipX: false, flipY: true, transpose: true, rotation: 0 },
                  { tilesetId: tsId, tileId: tile0.id, flipX: false, flipY: false, rotation: 270 },
                ],
                indices: [
                  1, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                  5, 6, 7, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                  ...new Array(16 * 14).fill(0),
                ],
              },
            },
          },
          {
            id: 'layer_bg' as any,
            name: 'Background',
            visible: true,
            locked: false,
            opacity: 100,
            blend: 'normal',
            zIndex: -1,
            chunks: {},
          },
        ],
      },
    }

    const tsx = buildTiledTilesetTsx(doc.tilesets![tsId]!, 'world.png')
    expect(tsx).toContain('<wangset name="Overworld" type="mixed"')
    expect(tsx).toContain('<tile id="0" probability="2.5">')
    expect(tsx).toContain('<property name="cellSpanCols" value="2"/>')
    expect(tsx).toContain('<property name="renderingOriginY" value="-4"/>')
    expect(tsx).toContain('<property name="ySortOrigin" value="6"/>')

    const tmj = JSON.parse(buildTiledMapJson(doc)!) as {
      tilesets: Array<{ wangsets?: Array<{ name: string; type: string }> }>
      layers: Array<{
        name: string
        properties?: Array<{ name: string; value: unknown }>
        data: number[]
      }>
    }
    expect(tmj.tilesets[0]?.wangsets?.[0]).toMatchObject({ name: 'Overworld', type: 'mixed' })
    // Sorted by zIndex ascending: Background (-1), Foreground (5), Foreground (Overlay 1)
    expect(tmj.layers.map((l) => l.name)).toEqual([
      'Background',
      'Foreground',
      'Foreground (Overlay 1)',
    ])
    const fgLayer = tmj.layers[1]!
    expect(fgLayer.properties).toEqual([
      { name: 'ySortEnabled', type: 'bool', value: true },
      { name: 'zIndex', type: 'int', value: 5 },
    ])
    const flags = (raw: number) => ((raw >>> 0) & 0xe0000000) >>> 0
    expect(flags(fgLayer.data[0]!)).toBe(0) // identity
    expect(flags(fgLayer.data[1]!)).toBe(0x80000000) // H
    expect(flags(fgLayer.data[2]!)).toBe(0x40000000) // V
    expect(flags(fgLayer.data[3]!)).toBe(0xc0000000) // HV = 180
    expect(flags(fgLayer.data[4]!)).toBe(0x20000000) // D (transpose)
    expect(flags(fgLayer.data[5]!)).toBe(0xa0000000) // H | D (90 CW)
    expect(flags(fgLayer.data[6]!)).toBe(0x60000000) // V | D (transpose then flipY => 270 CW)
    expect(flags(fgLayer.data[7]!)).toBe(0x60000000) // V | D (270 CW)

    // Overlay sub-layer has tile1 with transpose (0x20000000) at (0,0)
    const ovLayer = tmj.layers[2]!
    expect(ovLayer.data[0]! >>> 0).toBe((0x20000000 | 2) >>> 0)
  })
})

