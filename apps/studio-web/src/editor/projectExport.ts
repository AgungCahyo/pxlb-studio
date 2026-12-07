import {
  getTilemapCellFromLayer,
  type ProjectDocument,
  type TilemapCell,
} from '@pxlb/document'
import { getTilesetDisplayDefinitions } from './tilemap/tileBitmapCache'

const TILED_FLIP_H = 0x80000000
const TILED_FLIP_V = 0x40000000
const TILED_FLIP_D = 0x20000000

export interface ProjectExportFile {
  readonly role: 'sprite-sheet' | 'palette' | 'tilemap' | 'model'
  readonly name: string
  readonly format: string
  readonly optional: boolean
}

export interface ProjectExportManifest {
  readonly format: 'pxlb-export-manifest'
  readonly version: 1
  readonly title: string
  readonly files: readonly ProjectExportFile[]
  readonly frames: readonly { readonly index: number; readonly name: string; readonly durationMs: number }[]
  readonly tileFlips: readonly {
    readonly layer: string
    readonly col: number
    readonly row: number
    readonly tileId: string
    readonly flipX: boolean
    readonly flipY: boolean
    readonly rotation: 0 | 90 | 180 | 270
  }[]
}

function tiledGid(index: number, cell: TilemapCell): number {
  let gid = index + 1
  if (cell.flipX) gid |= TILED_FLIP_H
  if (cell.flipY) gid |= TILED_FLIP_V
  if (cell.rotation === 90 || cell.rotation === 270) gid |= TILED_FLIP_D
  return gid >>> 0
}

export function buildTiledMapJson(doc: ProjectDocument): string | null {
  const tilemap = doc.tilemap
  if (tilemap === undefined) return null
  const tilesets = Object.values(doc.tilesets ?? {})
  let nextGid = 1
  const tiledTilesets = tilesets.map((tileset) => {
    const definitions = getTilesetDisplayDefinitions(tileset)
    const columns = Math.max(1, tileset.tilesPerRow ?? definitions.length)
    const entry = {
      firstgid: nextGid,
      name: tileset.name,
      tilewidth: tileset.tileWidth,
      tileheight: tileset.tileHeight,
      columns,
      tilecount: Math.max(1, definitions.length),
      margin: 0,
      spacing: 0,
      image: `${tileset.name.replace(/\s+/g, '_')}.png`,
    }
    nextGid += entry.tilecount
    return { tileset, entry, definitions }
  })
  const gidByTile = new Map<string, number>()
  for (const packed of tiledTilesets) {
    packed.definitions.forEach((definition, index) => {
      gidByTile.set(`${packed.tileset.id}:${definition.id}`, packed.entry.firstgid + index)
    })
  }

  const layers = tilemap.layers.map((layer, layerIndex) => {
    const data: number[] = []
    for (let row = 0; row < tilemap.rows; row += 1) {
      for (let col = 0; col < tilemap.columns; col += 1) {
        const cell = getTilemapCellFromLayer(layer, col, row, tilemap.chunkSize)
        if (cell === null) {
          data.push(0)
          continue
        }
        const base = gidByTile.get(`${cell.tilesetId}:${cell.tileId}`)
        data.push(base === undefined ? 0 : tiledGid(base - 1, cell))
      }
    }
    return {
      id: layerIndex + 1,
      name: layer.name,
      type: 'tilelayer',
      x: 0,
      y: 0,
      width: tilemap.columns,
      height: tilemap.rows,
      opacity: Math.max(0, Math.min(1, layer.opacity / 100)),
      visible: layer.visible,
      data,
    }
  })

  return JSON.stringify(
    {
      compressionlevel: -1,
      type: 'map',
      orientation: 'orthogonal',
      renderorder: 'right-down',
      infinite: false,
      width: tilemap.columns,
      height: tilemap.rows,
      tilewidth: tilemap.tileWidth,
      tileheight: tilemap.tileHeight,
      tilesets: tiledTilesets.map((packed) => packed.entry),
      layers,
    },
    null,
    2,
  )
}

export function buildProjectExportManifest(doc: ProjectDocument): ProjectExportManifest {
  const title = doc.meta.title.trim() || 'sprite'
  const tileFlips: ProjectExportManifest['tileFlips'][number][] = []
  const tilemap = doc.tilemap
  if (tilemap !== undefined) {
    for (const layer of tilemap.layers) {
      for (let row = 0; row < tilemap.rows; row += 1) {
        for (let col = 0; col < tilemap.columns; col += 1) {
          const cell = getTilemapCellFromLayer(layer, col, row, tilemap.chunkSize)
          if (cell === null) continue
          if (!cell.flipX && !cell.flipY && cell.rotation === 0) continue
          tileFlips.push({
            layer: layer.name,
            col,
            row,
            tileId: cell.tileId,
            flipX: cell.flipX,
            flipY: cell.flipY,
            rotation: cell.rotation,
          })
        }
      }
    }
  }
  return {
    format: 'pxlb-export-manifest',
    version: 1,
    title: doc.meta.title,
    files: [
      { role: 'sprite-sheet', name: `${title}-sheet.png`, format: 'png', optional: false },
      { role: 'palette', name: `${title}.hex`, format: 'hex', optional: false },
      {
        role: 'tilemap',
        name: `${title}.tmj`,
        format: 'tiled-json',
        optional: tilemap === undefined,
      },
      {
        role: 'model',
        name: `${title}.glb`,
        format: 'glb',
        optional: doc.volumetric === undefined,
      },
    ],
    frames: doc.frames.map((frame, index) => ({
      index,
      name: frame.name,
      durationMs: frame.durationMs,
    })),
    tileFlips,
  }
}
