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
})
