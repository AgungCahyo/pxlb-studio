import {
  getTilemapCellFromLayer,
  getTilemapCellStack,
  resolveTileEffectiveData,
  type ProjectDocument,
  type ResolvedEffectiveTileData,
  type TileRotation,
  type TilemapCellOverlay,
  type TilesetAsset,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { hasActiveDocumentEffects, applyDocumentEffectStack } from './effects/applyEffectStack'
import { buildSpriteSheetMetadataFormatted, composeSpriteSheetRgba } from './export'
import { encodeRgbaPngBytes, type ZipArchiveEntry } from './formats'
import { encodeZipAsync } from './workers/encodeClient'
import { compositeDocument } from './model'
import { getTilesetDisplayDefinitions, resolveTileRgba } from './tilemap/tileBitmapCache'
import {
  resolveDefinitionTerrainRule,
  resolveTilesetTerrains,
} from './tilemap/terrainRules'

const TILED_FLIP_H = 0x80000000
const TILED_FLIP_V = 0x40000000
const TILED_FLIP_D = 0x20000000

const enc = new TextEncoder()

function slugifyExportName(raw: string, fallback = 'sprite'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || fallback
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export interface ProjectExportFile {
  readonly role: 'sprite-sheet' | 'palette' | 'tilemap' | 'tileset' | 'model' | 'metadata'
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
  readonly tileAnimations?: readonly {
    readonly tilesetId: string
    readonly tileId: string
    readonly frames: readonly { readonly tileId: string; readonly durationMs: number }[]
  }[]
}

type Mat2 = readonly [number, number, number, number]

function d4Matrix(
  flipX: boolean,
  flipY: boolean,
  rotation: TileRotation,
  transpose = false,
): Mat2 {
  const sx = flipX ? -1 : 1
  const sy = flipY ? -1 : 1
  const f: Mat2 = transpose ? [0, sx, sy, 0] : [sx, 0, 0, sy]
  switch (rotation) {
    case 0:
      return f
    case 90:
      return [-f[2], -f[3], f[0], f[1]]
    case 180:
      return [-f[0], -f[1], -f[2], -f[3]]
    case 270:
      return [f[2], f[3], -f[0], -f[1]]
  }
}

function mulD4(left: Mat2, right: Mat2): Mat2 {
  return [
    left[0] * right[0] + left[1] * right[2],
    left[0] * right[1] + left[1] * right[3],
    left[2] * right[0] + left[3] * right[2],
    left[2] * right[1] + left[3] * right[3],
  ]
}

function tiledGid(
  index: number,
  overlay: TilemapCellOverlay,
  eff?: ResolvedEffectiveTileData | null,
): number {
  let m = d4Matrix(
    overlay.flipX,
    overlay.flipY,
    overlay.rotation,
    Boolean(overlay.transpose),
  )
  if (eff && (eff.flipX || eff.flipY || eff.transpose || eff.rotation !== 0)) {
    m = mulD4(m, d4Matrix(eff.flipX, eff.flipY, eff.rotation, eff.transpose))
  }
  const [a, b, c, d] = m
  let gid = index + 1
  if (a === 1 && b === 0 && c === 0 && d === 1) return gid >>> 0
  if (a === -1 && b === 0 && c === 0 && d === 1) gid |= TILED_FLIP_H
  else if (a === 1 && b === 0 && c === 0 && d === -1) gid |= TILED_FLIP_V
  else if (a === -1 && b === 0 && c === 0 && d === -1) gid |= TILED_FLIP_H | TILED_FLIP_V
  else if (a === 0 && b === 1 && c === 1 && d === 0) gid |= TILED_FLIP_D
  else if (a === 0 && b === -1 && c === 1 && d === 0) gid |= TILED_FLIP_H | TILED_FLIP_D
  else if (a === 0 && b === 1 && c === -1 && d === 0) gid |= TILED_FLIP_V | TILED_FLIP_D
  else if (a === 0 && b === -1 && c === -1 && d === 0) gid |= TILED_FLIP_H | TILED_FLIP_V | TILED_FLIP_D
  return gid >>> 0
}

interface TiledWangSetExport {
  readonly name: string
  readonly type: 'edge' | 'corner' | 'mixed'
  readonly tile: number
  readonly colors: readonly {
    readonly name: string
    readonly color: string
    readonly tile: number
    readonly probability: number
  }[]
  readonly wangtiles: readonly {
    readonly tileid: number
    readonly wangid: readonly number[]
  }[]
  readonly tileProbabilities: ReadonlyMap<number, number>
}

function buildTiledWangSetsExport(tileset: TilesetAsset): readonly TiledWangSetExport[] {
  const definitions = getTilesetDisplayDefinitions(tileset)

  if (tileset.terrainSets && tileset.terrainSets.length > 0) {
    const out: TiledWangSetExport[] = []
    for (const group of tileset.terrainSets) {
      if (group.terrains.length === 0) continue
      const colorIndexByTerrainId = new Map<string, number>()
      group.terrains.forEach((t, idx) => {
        colorIndexByTerrainId.set(t.id, idx + 1)
      })
      const firstTileByTerrainId = new Map<string, number>()
      const wangtiles: Array<{ tileid: number; wangid: number[] }> = []
      const tileProbabilities = new Map<number, number>()

      definitions.forEach((def, localIndex) => {
        const rule = def.terrainRule
        if (!rule) return
        if (rule.terrainSetId && rule.terrainSetId !== group.id) return
        if (!colorIndexByTerrainId.has(rule.terrainId)) return
        if (!firstTileByTerrainId.has(rule.terrainId)) {
          firstTileByTerrainId.set(rule.terrainId, localIndex)
        }
        const wangid = rule.peering.map((p) => (p ? (colorIndexByTerrainId.get(p) ?? 0) : 0))
        wangtiles.push({ tileid: localIndex, wangid })
        const prob = rule.probability ?? rule.weight
        if (typeof prob === 'number' && Number.isFinite(prob) && prob > 0 && prob !== 1) {
          tileProbabilities.set(localIndex, prob)
        }
      })

      if (wangtiles.length === 0) continue
      const type: 'edge' | 'corner' | 'mixed' =
        group.mode === 'sides' ? 'edge' : group.mode === 'corners' ? 'corner' : 'mixed'
      out.push({
        name: group.name,
        type,
        tile: wangtiles[0]!.tileid,
        colors: group.terrains.map((t) => ({
          name: t.name,
          color: t.color,
          tile: firstTileByTerrainId.get(t.id) ?? 0,
          probability: 1,
        })),
        wangtiles,
        tileProbabilities,
      })
    }
    if (out.length > 0) return out
  }

  const terrains = resolveTilesetTerrains(tileset)
  if (terrains.length === 0) return []

  const colorIndexByTerrainId = new Map<string, number>()
  terrains.forEach((t, idx) => {
    colorIndexByTerrainId.set(t.id, idx + 1)
  })

  const firstTileByTerrainId = new Map<string, number>()
  const wangtiles: Array<{ tileid: number; wangid: number[] }> = []
  const tileProbabilities = new Map<number, number>()

  definitions.forEach((def, localIndex) => {
    const rule = resolveDefinitionTerrainRule(def, terrains)
    if (!rule) return
    if (!firstTileByTerrainId.has(rule.terrainId)) {
      firstTileByTerrainId.set(rule.terrainId, localIndex)
    }
    const wangid = rule.peering.map((p) => (p ? (colorIndexByTerrainId.get(p) ?? 0) : 0))
    wangtiles.push({ tileid: localIndex, wangid })
    const prob = rule.probability ?? rule.weight
    if (typeof prob === 'number' && Number.isFinite(prob) && prob > 0 && prob !== 1) {
      tileProbabilities.set(localIndex, prob)
    }
  })

  if (wangtiles.length === 0) return []

  const allEdge = terrains.every((t) => t.mode === 'edge4')
  const allCorner = terrains.every((t) => t.mode === 'corner')
  const type: 'edge' | 'corner' | 'mixed' = allEdge ? 'edge' : allCorner ? 'corner' : 'mixed'
  const isSingleLegacy =
    terrains.length === 1 &&
    allEdge &&
    !(tileset.terrains && tileset.terrains.length > 0)

  const colors = terrains.map((t) => ({
    name: t.name,
    color: isSingleLegacy ? '#22c55e' : t.color,
    tile: firstTileByTerrainId.get(t.id) ?? 0,
    probability: 1,
  }))

  return [
    {
      name: terrains.length === 1 ? terrains[0]!.name : `${tileset.name} Terrains`,
      type,
      tile: wangtiles[0]!.tileid,
      colors,
      wangtiles,
      tileProbabilities,
    },
  ]
}

export function buildTiledTilesetTsx(tileset: TilesetAsset, imageFilename: string): string {
  const definitions = getTilesetDisplayDefinitions(tileset)
  const columns = Math.max(1, tileset.tilesPerRow ?? definitions.length)
  const tileCount = Math.max(1, definitions.length)
  const rows = Math.max(1, Math.ceil(tileCount / columns))
  const tw = Math.max(1, Math.round(tileset.tileWidth))
  const th = Math.max(1, Math.round(tileset.tileHeight))
  const imgW = columns * tw
  const imgH = rows * th

  const localIndexByTileId = new Map<string, number>()
  definitions.forEach((def, index) => {
    localIndexByTileId.set(def.id, index)
  })

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<tileset version="1.10" tiledversion="1.10.2" name="${escapeXml(tileset.name)}" tilewidth="${tw}" tileheight="${th}" tilecount="${tileCount}" columns="${columns}">`,
    ` <image source="${escapeXml(imageFilename)}" width="${imgW}" height="${imgH}"/>`,
  ]

  const wangExports = buildTiledWangSetsExport(tileset)
  const mergedTileProbabilities = new Map<number, number>()
  for (const ws of wangExports) {
    for (const [tid, prob] of ws.tileProbabilities) {
      mergedTileProbabilities.set(tid, prob)
    }
  }

  definitions.forEach((def, index) => {
    const props: { name: string; type: 'string' | 'int' | 'float' | 'bool'; value: string }[] = []
    if (typeof def.terrainMask === 'string' && def.terrainMask.trim().length > 0) {
      props.push({ name: 'terrainMask', type: 'string', value: def.terrainMask })
    }
    if (def.renderingOrigin && (def.renderingOrigin.x !== 0 || def.renderingOrigin.y !== 0)) {
      props.push({ name: 'renderingOriginX', type: 'int', value: String(def.renderingOrigin.x) })
      props.push({ name: 'renderingOriginY', type: 'int', value: String(def.renderingOrigin.y) })
    }
    if (def.cellSpan && (def.cellSpan.cols > 1 || def.cellSpan.rows > 1)) {
      props.push({ name: 'cellSpanCols', type: 'int', value: String(def.cellSpan.cols) })
      props.push({ name: 'cellSpanRows', type: 'int', value: String(def.cellSpan.rows) })
    }
    if (def.ySortOrigin !== undefined) {
      props.push({ name: 'ySortOrigin', type: 'int', value: String(def.ySortOrigin) })
    }
    if (def.customData) {
      for (const [k, v] of Object.entries(def.customData)) {
        if (v === null || v === undefined) continue
        if (typeof v === 'boolean') {
          props.push({ name: k, type: 'bool', value: v ? 'true' : 'false' })
        } else if (typeof v === 'number' && Number.isFinite(v)) {
          props.push({ name: k, type: Number.isInteger(v) ? 'int' : 'float', value: String(v) })
        } else {
          props.push({ name: k, type: 'string', value: String(v) })
        }
      }
    }
    const probability = mergedTileProbabilities.get(index)
    const hasCollision = Boolean(def.collision && def.collision.solid !== false)
    const hasAnim = Boolean(def.animation && def.animation.length > 0)
    if (props.length === 0 && !hasCollision && !hasAnim && probability === undefined) return

    lines.push(
      probability !== undefined
        ? ` <tile id="${index}" probability="${probability}">`
        : ` <tile id="${index}">`,
    )
    if (props.length > 0) {
      lines.push('  <properties>')
      for (const p of props) {
        lines.push(`   <property name="${escapeXml(p.name)}" value="${escapeXml(p.value)}"/>`)
      }
      lines.push('  </properties>')
    }
    if (hasCollision && def.collision) {
      const colSpec = def.collision
      const bx = colSpec.bounds?.x ?? 0
      const by = colSpec.bounds?.y ?? 0
      const bw = colSpec.bounds?.width ?? tw
      const bh = colSpec.bounds?.height ?? th
      const objName = colSpec.tags && colSpec.tags.length > 0 ? colSpec.tags.join(', ') : def.name
      lines.push('  <objectgroup draworder="index" id="2">')
      lines.push(
        `   <object id="1" name="${escapeXml(objName)}" x="${bx}" y="${by}" width="${bw}" height="${bh}"/>`,
      )
      lines.push('  </objectgroup>')
    }
    if (hasAnim && def.animation) {
      lines.push('  <animation>')
      for (const frame of def.animation) {
        const refIdx = localIndexByTileId.get(frame.tileId) ?? index
        const dur = Math.max(1, Math.round(frame.durationMs))
        lines.push(`   <frame tileid="${refIdx}" duration="${dur}"/>`)
      }
      lines.push('  </animation>')
    }
    lines.push(' </tile>')
  })

  if (wangExports.length > 0) {
    lines.push(' <wangsets>')
    for (const wangExport of wangExports) {
      lines.push(
        `  <wangset name="${escapeXml(wangExport.name)}" type="${wangExport.type}" tile="${wangExport.tile}">`,
      )
      for (const c of wangExport.colors) {
        lines.push(
          `   <wangcolor name="${escapeXml(c.name)}" color="${escapeXml(c.color)}" tile="${c.tile}" probability="${c.probability}"/>`,
        )
      }
      for (const wt of wangExport.wangtiles) {
        lines.push(`   <wangtile tileid="${wt.tileid}" wangid="${wt.wangid.join(',')}"/>`)
      }
      lines.push('  </wangset>')
    }
    lines.push(' </wangsets>')
  }

  lines.push('</tileset>')
  return `${lines.join('\n')}\n`
}

export function buildTiledMapJson(
  doc: ProjectDocument,
  options?: { readonly externalTilesetSources?: Readonly<Record<string, string>> },
): string | null {
  const tilemap = doc.tilemap
  if (tilemap === undefined) return null
  const tilesets = Object.values(doc.tilesets ?? {})
  const externalSources = options?.externalTilesetSources
  let nextGid = 1
  const tiledTilesets = tilesets.map((tileset) => {
    const definitions = getTilesetDisplayDefinitions(tileset)
    const columns = Math.max(1, tileset.tilesPerRow ?? definitions.length)
    const tilecount = Math.max(1, definitions.length)
    const externalSource = externalSources?.[tileset.id]

    if (typeof externalSource === 'string' && externalSource.trim().length > 0) {
      const entry = {
        firstgid: nextGid,
        source: externalSource,
      }
      nextGid += tilecount
      return { tileset, entry, firstgid: entry.firstgid, definitions }
    }

    const localIndexByTileId = new Map<string, number>()
    definitions.forEach((def, index) => {
      localIndexByTileId.set(def.id, index)
    })

    const wangExports = buildTiledWangSetsExport(tileset)
    const mergedTileProbabilities = new Map<number, number>()
    for (const ws of wangExports) {
      for (const [tid, prob] of ws.tileProbabilities) {
        mergedTileProbabilities.set(tid, prob)
      }
    }

    const tiledTiles: Array<{
      id: number
      probability?: number
      animation?: Array<{ tileid: number; duration: number }>
      properties?: Array<{ name: string; type: 'string'; value: string }>
    }> = []

    definitions.forEach((def, index) => {
      const hasAnim = Boolean(def.animation && def.animation.length > 0)
      const hasTerrain = typeof def.terrainMask === 'string' && def.terrainMask.trim().length > 0
      const probability = mergedTileProbabilities.get(index)
      if (!hasAnim && !hasTerrain && probability === undefined) return
      tiledTiles.push({
        id: index,
        ...(probability !== undefined ? { probability } : {}),
        ...(hasAnim
          ? {
              animation: def.animation!.map((frame) => ({
                tileid: localIndexByTileId.get(frame.tileId) ?? index,
                duration: Math.max(1, Math.round(frame.durationMs)),
              })),
            }
          : {}),
        ...(hasTerrain
          ? {
              properties: [{ name: 'terrainMask', type: 'string', value: def.terrainMask! }],
            }
          : {}),
      })
    })

    const wangsets =
      wangExports.length > 0
        ? wangExports.map((ws) => ({
            name: ws.name,
            type: ws.type,
            tile: ws.tile,
            colors: ws.colors,
            wangtiles: ws.wangtiles,
          }))
        : undefined

    const entry = {
      firstgid: nextGid,
      name: tileset.name,
      tilewidth: tileset.tileWidth,
      tileheight: tileset.tileHeight,
      columns,
      tilecount,
      margin: 0,
      spacing: 0,
      image: `${tileset.name.replace(/\s+/g, '_')}.png`,
      ...(tiledTiles.length > 0 ? { tiles: tiledTiles } : {}),
      ...(wangsets !== undefined ? { wangsets } : {}),
    }
    nextGid += tilecount
    return { tileset, entry, firstgid: entry.firstgid, definitions }
  })
  const gidByTile = new Map<string, number>()
  const defByTile = new Map<string, TilesetTileDefinition>()
  for (const packed of tiledTilesets) {
    packed.definitions.forEach((definition, index) => {
      const key = `${packed.tileset.id}:${definition.id}`
      gidByTile.set(key, packed.firstgid + index)
      defByTile.set(key, definition)
    })
  }

  let nextLayerId = 1
  const orderedLayers = tilemap.layers
    .map((layer, index) => ({ layer, index }))
    .sort((a, b) => (a.layer.zIndex ?? 0) - (b.layer.zIndex ?? 0) || a.index - b.index)

  const layers: Array<Record<string, unknown>> = []
  for (const { layer } of orderedLayers) {
    let maxOverlays = 0
    const stacks: Array<readonly TilemapCellOverlay[]> = []
    for (let row = 0; row < tilemap.rows; row += 1) {
      for (let col = 0; col < tilemap.columns; col += 1) {
        const cell = getTilemapCellFromLayer(layer, col, row, tilemap.chunkSize)
        const stack = getTilemapCellStack(cell)
        stacks.push(stack)
        if (stack.length > 1) {
          maxOverlays = Math.max(maxOverlays, stack.length - 1)
        }
      }
    }

    const buildDataSlice = (stackIndex: number): number[] =>
      stacks.map((stack) => {
        const entry = stack[stackIndex]
        if (!entry) return 0
        const key = `${entry.tilesetId}:${entry.tileId}`
        const base = gidByTile.get(key)
        if (base === undefined) return 0
        const def = defByTile.get(key)
        const eff = def && entry.alternativeId ? resolveTileEffectiveData(def, entry.alternativeId) : null
        return tiledGid(base - 1, entry, eff)
      })

    const layerProps: Array<{ name: string; type: string; value: unknown }> = []
    if (layer.ySortEnabled === true) {
      layerProps.push({ name: 'ySortEnabled', type: 'bool', value: true })
    }
    if ((layer.zIndex ?? 0) !== 0) {
      layerProps.push({ name: 'zIndex', type: 'int', value: layer.zIndex })
    }

    const baseOpacity = Math.max(0, Math.min(1, layer.opacity / 100))
    layers.push({
      id: nextLayerId++,
      name: layer.name,
      type: 'tilelayer',
      x: 0,
      y: 0,
      width: tilemap.columns,
      height: tilemap.rows,
      opacity: baseOpacity,
      visible: layer.visible,
      ...(layerProps.length > 0 ? { properties: layerProps } : {}),
      data: buildDataSlice(0),
    })

    for (let ovIdx = 1; ovIdx <= maxOverlays; ovIdx += 1) {
      layers.push({
        id: nextLayerId++,
        name: `${layer.name} (Overlay ${ovIdx})`,
        type: 'tilelayer',
        x: 0,
        y: 0,
        width: tilemap.columns,
        height: tilemap.rows,
        opacity: baseOpacity,
        visible: layer.visible,
        data: buildDataSlice(ovIdx),
      })
    }
  }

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

function collectTileFlipsAndAnimations(doc: ProjectDocument): {
  tileFlips: ProjectExportManifest['tileFlips']
  tileAnimations: NonNullable<ProjectExportManifest['tileAnimations']>
} {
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
  const tileAnimations: NonNullable<ProjectExportManifest['tileAnimations']>[number][] = []
  for (const tileset of Object.values(doc.tilesets ?? {})) {
    for (const def of tileset.definitions ?? []) {
      if (def.animation && def.animation.length > 0) {
        tileAnimations.push({
          tilesetId: tileset.id,
          tileId: def.id,
          frames: def.animation.map((f) => ({ tileId: f.tileId, durationMs: f.durationMs })),
        })
      }
    }
  }
  return { tileFlips, tileAnimations }
}

export function buildProjectExportManifest(doc: ProjectDocument): ProjectExportManifest {
  const title = doc.meta.title.trim() || 'sprite'
  const { tileFlips, tileAnimations } = collectTileFlipsAndAnimations(doc)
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
        optional: doc.tilemap === undefined,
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
    ...(tileAnimations.length > 0 ? { tileAnimations } : {}),
  }
}

function rasterizeTilesetSheetRgba(
  doc: ProjectDocument,
  tileset: TilesetAsset,
): { width: number; height: number; pixels: Uint8ClampedArray } {
  const definitions = getTilesetDisplayDefinitions(tileset)
  const columns = Math.max(1, tileset.tilesPerRow ?? definitions.length)
  const tileCount = Math.max(1, definitions.length)
  const rows = Math.max(1, Math.ceil(tileCount / columns))
  const tw = Math.max(1, Math.round(tileset.tileWidth))
  const th = Math.max(1, Math.round(tileset.tileHeight))
  const width = columns * tw
  const height = rows * th
  const out = new Uint8ClampedArray(width * height * 4)

  definitions.forEach((def, index) => {
    const resolved = resolveTileRgba(doc, tileset.id, def.id)
    const gx = index % columns
    const gy = Math.floor(index / columns)
    const dx0 = gx * tw
    const dy0 = gy * th
    for (let y = 0; y < th && y < resolved.height; y += 1) {
      for (let x = 0; x < tw && x < resolved.width; x += 1) {
        const sOff = (y * resolved.width + x) * 4
        const dOff = ((dy0 + y) * width + (dx0 + x)) * 4
        out[dOff] = resolved.pixels[sOff] ?? 0
        out[dOff + 1] = resolved.pixels[sOff + 1] ?? 0
        out[dOff + 2] = resolved.pixels[sOff + 2] ?? 0
        out[dOff + 3] = resolved.pixels[sOff + 3] ?? 0
      }
    }
  })

  return { width, height, pixels: out }
}

function hasNonEmptyVolumetricVoxels(doc: ProjectDocument): boolean {
  const vol = doc.volumetric
  if (!vol) return false
  if (vol.voxelModel !== null && Object.values(vol.voxelModel.chunks).some((c) => c.nonEmptyCount > 0)) {
    return true
  }
  return vol.sync.status === '2d-ahead' && !vol.sync.hasManual3DEdits
}

export async function exportDocumentGameReadyZip(doc: ProjectDocument): Promise<Uint8Array> {
  const title = doc.meta.title.trim() || 'sprite'
  const slug = slugifyExportName(title, 'sprite')
  const { width, height } = doc.canvas
  const entries: ZipArchiveEntry[] = []
  const manifestFiles: ProjectExportFile[] = []

  // 1. Composited Spritesheet PNG + Metadata JSON (with export FX, no onion skin)
  const framePixels = doc.frames.map((frame) => {
    let rgba = compositeDocument(doc, frame.id, { forExport: true })
    if (hasActiveDocumentEffects(doc, [], true)) {
      rgba = applyDocumentEffectStack(rgba, width, height, doc, [], {
        forceCpu: true,
        forExport: true,
      })
    }
    return rgba
  })
  const frameDurations = doc.frames.map((f) => f.durationMs)
  const sheet = composeSpriteSheetRgba(
    framePixels,
    width,
    height,
    'horizontal',
    doc.frames.length,
    0,
    0,
    frameDurations,
  )
  const sheetPngPath = `sprites/${slug}-sheet.png`
  const sheetPngBytes = encodeRgbaPngBytes(sheet.pixels, sheet.width, sheet.height)
  entries.push({ name: sheetPngPath, data: sheetPngBytes })
  manifestFiles.push({ role: 'sprite-sheet', name: sheetPngPath, format: 'png', optional: false })

  const sheetJsonPath = `sprites/${slug}-sheet.json`
  const sheetMetaJson = buildSpriteSheetMetadataFormatted(
    'aseprite',
    title,
    sheet.width,
    sheet.height,
    sheet.entries,
    1,
  )
  entries.push({ name: sheetJsonPath, data: enc.encode(sheetMetaJson) })
  manifestFiles.push({ role: 'metadata', name: sheetJsonPath, format: 'json', optional: false })

  // 2. Palette HEX
  const hexPath = `palettes/${slug}.hex`
  const hexLines = doc.palette.colors.map((c) => c.replace(/^#/, '').toLowerCase()).join('\n')
  entries.push({ name: hexPath, data: enc.encode(`${hexLines}\n`) })
  manifestFiles.push({ role: 'palette', name: hexPath, format: 'hex', optional: false })

  // 3. Tilesets & Tilemap (when present)
  const tilesets = Object.values(doc.tilesets ?? {})
  if (doc.tilemap !== undefined && tilesets.length > 0) {
    const usedTsSlugs = new Set<string>()
    const externalTilesetSources: Record<string, string> = {}

    for (const ts of tilesets) {
      let tsSlug = slugifyExportName(ts.name, 'tileset')
      if (usedTsSlugs.has(tsSlug)) {
        let suffix = 2
        while (usedTsSlugs.has(`${tsSlug}-${suffix}`)) suffix += 1
        tsSlug = `${tsSlug}-${suffix}`
      }
      usedTsSlugs.add(tsSlug)

      const tsImageFilename = `${tsSlug}.png`
      const tsPngPath = `tileset/${tsImageFilename}`
      const raster = rasterizeTilesetSheetRgba(doc, ts)
      entries.push({ name: tsPngPath, data: encodeRgbaPngBytes(raster.pixels, raster.width, raster.height) })
      manifestFiles.push({ role: 'tileset', name: tsPngPath, format: 'png', optional: false })

      const tsxPath = `tileset/${tsSlug}.tsx`
      const tsxXml = buildTiledTilesetTsx(ts, tsImageFilename)
      entries.push({ name: tsxPath, data: enc.encode(tsxXml) })
      manifestFiles.push({ role: 'tileset', name: tsxPath, format: 'tsx', optional: false })

      externalTilesetSources[ts.id] = `../tileset/${tsSlug}.tsx`
    }

    const tmj = buildTiledMapJson(doc, { externalTilesetSources })
    if (tmj !== null) {
      const tmjPath = 'tilemap/level.tmj'
      entries.push({ name: tmjPath, data: enc.encode(tmj) })
      manifestFiles.push({ role: 'tilemap', name: tmjPath, format: 'tiled-json', optional: false })
    }
  }

  // 4. Optional 3D GLB when volumetric is active and non-empty
  if (hasNonEmptyVolumetricVoxels(doc)) {
    try {
      const { exportVolumetricDocumentToGlb } = await import('./three/export3d')
      const glbBlob = await exportVolumetricDocumentToGlb(doc, {
        roughness: doc.threeD?.roughness ?? 0.65,
        metalness: doc.threeD?.metalness ?? 0.05,
      })
      const glbBytes = new Uint8Array(await glbBlob.arrayBuffer())
      if (glbBytes.byteLength > 0) {
        const glbPath = `models/${slug}.glb`
        entries.push({ name: glbPath, data: glbBytes })
        manifestFiles.push({ role: 'model', name: glbPath, format: 'glb', optional: false })
      }
    } catch {
      // Omit GLB cleanly if reconstruction/voxel count is empty
    }
  }

  // 5. Exact manifest listing only files actually in the ZIP
  const { tileFlips, tileAnimations } = collectTileFlipsAndAnimations(doc)
  const manifest: ProjectExportManifest = {
    format: 'pxlb-export-manifest',
    version: 1,
    title: doc.meta.title,
    files: manifestFiles,
    frames: doc.frames.map((frame, index) => ({
      index,
      name: frame.name,
      durationMs: frame.durationMs,
    })),
    tileFlips,
    ...(tileAnimations.length > 0 ? { tileAnimations } : {}),
  }

  const finalEntries: ZipArchiveEntry[] = [
    { name: 'export.json', data: enc.encode(`${JSON.stringify(manifest, null, 2)}\n`) },
    ...entries,
  ]

  return encodeZipAsync(finalEntries)
}

