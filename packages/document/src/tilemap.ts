import { createIdFactory, type Id, type IdFactory } from './ids'
import type {
  BlendMode,
  ProjectDocument,
  Rect,
  TilesetAsset,
} from './types'

export const TILEMAP_FORMAT_VERSION = 1 as const
export const TILEMAP_CHUNK_SIZE = 16 as const
export const MIN_TILE_SIZE = 1
export const MAX_TILE_SIZE = 256
export const MIN_TILEMAP_GRID_DIM = 1
export const MAX_TILEMAP_GRID_DIM = 1024

export const TILE_SIZE_PRESETS = [8, 16, 24, 32, 48, 64] as const
export type TileSizePreset = (typeof TILE_SIZE_PRESETS)[number]

export type TileRotation = 0 | 90 | 180 | 270
export type TilesetSlicingMode = 'grid' | 'atlas'
export type TileAnchor = 'top-left' | 'bottom-left' | 'bottom-center' | 'center'

export interface TilesetSourceAsset {
  readonly id: Id
  readonly name: string
  readonly width: number
  readonly height: number
  readonly contentHash: string
  readonly pngBase64: string
  readonly createdAt: string
}

export interface TileCollisionSpec {
  readonly solid: boolean
  readonly shape?: 'full' | 'rect' | 'polygon' | 'custom'
  readonly bounds?: Rect
  readonly tags?: readonly string[]
}

export interface TileAnimationFrameRef {
  readonly tileId: Id
  readonly durationMs: number
}

export type AutotileRuleMode = 'blob47' | 'edge4' | 'corner'

export interface TilesetTerrainSet {
  readonly id: Id
  readonly name: string
  readonly color: string
  readonly mode: AutotileRuleMode
}

export interface TileTerrainRule {
  readonly terrainId: Id
  /** 8 peering slots in clockwise order: [N, NE, E, SE, S, SW, W, NW]. */
  readonly peering: readonly (Id | null)[]
  readonly weight?: number
}

export interface TilesetNineSliceTemplate {
  readonly id: Id
  readonly name: string
  /** 9 tile IDs in row-major order: [TL, T, TR, L, C, R, BL, B, BR]. */
  readonly tileIds: readonly (Id | null)[]
}

export interface TilesetTileDefinition {
  readonly id: Id
  readonly name: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /**
   * Optional row-major bit-packed (LSBit-first) pixel selection mask aligned to (x, y, width, height).
   * When present, only pixels with bit = 1 belong to this tile/object; bit = 0 pixels stay transparent.
   */
  readonly maskBase64?: string
  readonly anchor?: TileAnchor
  readonly collision?: TileCollisionSpec
  readonly customData?: Readonly<Record<string, string | number | boolean>>
  readonly animation?: readonly TileAnimationFrameRef[]
  readonly terrainMask?: string
  readonly terrainRule?: TileTerrainRule
  readonly legacyTileIndex?: number
}

export interface TilesetSlicingRule {
  readonly tileWidth: number
  readonly tileHeight: number
  readonly offsetX: number
  readonly offsetY: number
  readonly spacingX: number
  readonly spacingY: number
  readonly marginTop?: number
  readonly marginBottom?: number
  readonly marginLeft?: number
  readonly marginRight?: number
  readonly skipEmpty: boolean
}

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1)
  for (let i = 0; i < B64_ALPHABET.length; i += 1) {
    table[B64_ALPHABET.charCodeAt(i)] = i
  }
  return table
})()

function encodeBytesBase64Pure(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0
    const has1 = i + 1 < bytes.length
    const has2 = i + 2 < bytes.length
    const b1 = has1 ? (bytes[i + 1] ?? 0) : 0
    const b2 = has2 ? (bytes[i + 2] ?? 0) : 0
    const triplet = (b0 << 16) | (b1 << 8) | b2
    out += B64_ALPHABET[(triplet >> 18) & 63]!
    out += B64_ALPHABET[(triplet >> 12) & 63]!
    out += has1 ? B64_ALPHABET[(triplet >> 6) & 63]! : '='
    out += has2 ? B64_ALPHABET[triplet & 63]! : '='
  }
  return out
}

function decodeBase64BytesPure(base64: string): Uint8Array | null {
  const clean = base64.trim()
  if (clean.length === 0 || clean.length % 4 !== 0) return null
  let pad = 0
  if (clean.endsWith('==')) pad = 2
  else if (clean.endsWith('=')) pad = 1
  const outLen = (clean.length / 4) * 3 - pad
  if (outLen < 0) return null
  const out = new Uint8Array(outLen)
  let outIdx = 0
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = clean.charCodeAt(i)
    const c1 = clean.charCodeAt(i + 1)
    const c2 = clean.charCodeAt(i + 2)
    const c3 = clean.charCodeAt(i + 3)
    const v0 = c0 < 128 ? B64_LOOKUP[c0]! : -1
    const v1 = c1 < 128 ? B64_LOOKUP[c1]! : -1
    const v2 = c2 === 61 ? 0 : c2 < 128 ? B64_LOOKUP[c2]! : -1
    const v3 = c3 === 61 ? 0 : c3 < 128 ? B64_LOOKUP[c3]! : -1
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return null
    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3
    if (outIdx < outLen) out[outIdx++] = (triplet >> 16) & 0xff
    if (outIdx < outLen) out[outIdx++] = (triplet >> 8) & 0xff
    if (outIdx < outLen) out[outIdx++] = triplet & 0xff
  }
  return out
}

/** Encodes a binary pixel mask (`0`/`1` per pixel, length >= width * height) to compact LSBit-first Base64. */
export function encodeTilePixelMask(
  mask: Uint8Array,
  width: number,
  height: number,
): string {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const total = w * h
  const packed = new Uint8Array(Math.ceil(total / 8))
  for (let i = 0; i < total; i += 1) {
    if ((mask[i] ?? 0) !== 0) {
      packed[i >> 3]! |= 1 << (i & 7)
    }
  }
  return encodeBytesBase64Pure(packed)
}

/** Decodes a Base64 pixel mask back into a `Uint8Array` (`0` | `1`) of length `width * height`. */
export function decodeTilePixelMask(
  maskBase64: string | undefined,
  width: number,
  height: number,
): Uint8Array | null {
  if (!maskBase64 || width <= 0 || height <= 0) return null
  const total = Math.round(width) * Math.round(height)
  const expectedBytes = Math.ceil(total / 8)
  const packed = decodeBase64BytesPure(maskBase64)
  if (!packed || packed.length !== expectedBytes) return null
  const out = new Uint8Array(total)
  for (let i = 0; i < total; i += 1) {
    out[i] = (packed[i >> 3]! >> (i & 7)) & 1
  }
  return out
}

export function isFullTilePixelMask(
  mask: Uint8Array,
  width: number,
  height: number,
): boolean {
  const total = Math.max(0, Math.round(width) * Math.round(height))
  for (let i = 0; i < total; i += 1) {
    if ((mask[i] ?? 0) === 0) return false
  }
  return true
}

export function remapTilePixelMaskToRect(
  srcMask: Uint8Array,
  srcRect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  dstRect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
): Uint8Array {
  const out = new Uint8Array(Math.max(1, dstRect.width * dstRect.height))
  const minX = Math.max(srcRect.x, dstRect.x)
  const minY = Math.max(srcRect.y, dstRect.y)
  const maxX = Math.min(srcRect.x + srcRect.width, dstRect.x + dstRect.width)
  const maxY = Math.min(srcRect.y + srcRect.height, dstRect.y + dstRect.height)
  for (let gy = minY; gy < maxY; gy += 1) {
    const sy = gy - srcRect.y
    const dy = gy - dstRect.y
    for (let gx = minX; gx < maxX; gx += 1) {
      const sx = gx - srcRect.x
      const dx = gx - dstRect.x
      out[dy * dstRect.width + dx] = srcMask[sy * srcRect.width + sx] ? 1 : 0
    }
  }
  return out
}

export interface TilemapCell {
  readonly tilesetId: Id
  readonly tileId: Id
  readonly flipX: boolean
  readonly flipY: boolean
  readonly rotation: TileRotation
  readonly terrainId?: Id
  readonly manualOverride?: boolean
}

export interface TilemapChunk {
  readonly cx: number
  readonly cy: number
  readonly palette: readonly TilemapCell[]
  readonly indices: readonly number[]
}

export interface TilemapLayer {
  readonly id: Id
  readonly name: string
  readonly visible: boolean
  readonly locked: boolean
  readonly opacity: number
  readonly blend: BlendMode
  readonly chunks: Readonly<Record<string, TilemapChunk>>
}

export interface TilemapProjectData {
  readonly formatVersion: typeof TILEMAP_FORMAT_VERSION
  readonly columns: number
  readonly rows: number
  readonly tileWidth: number
  readonly tileHeight: number
  readonly activeLayerId: Id
  readonly layers: readonly TilemapLayer[]
  readonly activeTilesetId?: Id | null
  readonly gridVisible?: boolean
  readonly chunkSize?: number
}

export interface TilemapCellPlacement {
  readonly col: number
  readonly row: number
  readonly cell: TilemapCell | null
}

export interface TilemapValidationIssue {
  readonly code: string
  readonly path: string
  readonly message: string
}

function tIssue(code: string, path: string, message: string): TilemapValidationIssue {
  return { code, path, message }
}

export function formatTilemapChunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`
}

export function normalizeTileRotation(deg: unknown): TileRotation {
  if (deg === 90 || deg === 180 || deg === 270) return deg
  return 0
}

export function getDefaultTileAnchor(slicingMode?: TilesetSlicingMode): TileAnchor {
  return slicingMode === 'atlas' ? 'bottom-left' : 'top-left'
}

export function resolveTilePlacementOffset(
  tileWidth: number,
  tileHeight: number,
  cellWidth: number,
  cellHeight: number,
  anchor: TileAnchor = 'bottom-left',
): { readonly offsetX: number; readonly offsetY: number } {
  switch (anchor) {
    case 'top-left':
      return { offsetX: 0, offsetY: 0 }
    case 'bottom-center':
      return {
        offsetX: Math.round((cellWidth - tileWidth) / 2),
        offsetY: cellHeight - tileHeight,
      }
    case 'center':
      return {
        offsetX: Math.round((cellWidth - tileWidth) / 2),
        offsetY: Math.round((cellHeight - tileHeight) / 2),
      }
    case 'bottom-left':
    default:
      return {
        offsetX: 0,
        offsetY: cellHeight - tileHeight,
      }
  }
}

export function rotateTileRotation(rotation: TileRotation, quarterTurnsCW = 1): TileRotation {
  const steps = ((quarterTurnsCW % 4) + 4) % 4
  const next = (rotation + steps * 90) % 360
  return normalizeTileRotation(next)
}

export type TileCellTransformOp = 'flip-h' | 'flip-v' | 'rotate-cw' | 'rotate-ccw' | 'reset'

/**
 * Exact D4 composition matching render convention:
 * local (x, y) -> optional flipX/flipY -> clockwise rotation `rotation` in screen space (+x right, +y down).
 */
function transformToMatrix(
  flipX: boolean,
  flipY: boolean,
  rotation: TileRotation,
): readonly [number, number, number, number] {
  const sx = flipX ? -1 : 1
  const sy = flipY ? -1 : 1
  switch (rotation) {
    case 0:
      return [sx, 0, 0, sy]
    case 90:
      return [0, -sy, sx, 0]
    case 180:
      return [-sx, 0, 0, -sy]
    case 270:
      return [0, sy, -sx, 0]
  }
}

function mulMat2(
  left: readonly [number, number, number, number],
  right: readonly [number, number, number, number],
): readonly [number, number, number, number] {
  return [
    left[0] * right[0] + left[1] * right[2],
    left[0] * right[1] + left[1] * right[3],
    left[2] * right[0] + left[3] * right[2],
    left[2] * right[1] + left[3] * right[3],
  ]
}

function matrixToTransform(
  m: readonly [number, number, number, number],
): { readonly flipX: boolean; readonly flipY: boolean; readonly rotation: TileRotation } {
  const [a, b, c, d] = m
  if (a === 1 && b === 0 && c === 0 && d === 1) return { flipX: false, flipY: false, rotation: 0 }
  if (a === 0 && b === -1 && c === 1 && d === 0) return { flipX: false, flipY: false, rotation: 90 }
  if (a === -1 && b === 0 && c === 0 && d === -1) return { flipX: false, flipY: false, rotation: 180 }
  if (a === 0 && b === 1 && c === -1 && d === 0) return { flipX: false, flipY: false, rotation: 270 }
  if (a === -1 && b === 0 && c === 0 && d === 1) return { flipX: true, flipY: false, rotation: 0 }
  if (a === 1 && b === 0 && c === 0 && d === -1) return { flipX: false, flipY: true, rotation: 0 }
  if (a === 0 && b === -1 && c === -1 && d === 0) return { flipX: true, flipY: false, rotation: 90 }
  if (a === 0 && b === 1 && c === 1 && d === 0) return { flipX: true, flipY: false, rotation: 270 }
  return { flipX: false, flipY: false, rotation: 0 }
}

export function composeTileTransformState(
  state: { readonly flipX: boolean; readonly flipY: boolean; readonly rotation: TileRotation },
  op: TileCellTransformOp,
): { readonly flipX: boolean; readonly flipY: boolean; readonly rotation: TileRotation } {
  if (op === 'reset') {
    return { flipX: false, flipY: false, rotation: 0 }
  }
  const current = transformToMatrix(state.flipX, state.flipY, state.rotation)
  const opMatrix: readonly [number, number, number, number] =
    op === 'flip-h'
      ? [-1, 0, 0, 1]
      : op === 'flip-v'
        ? [1, 0, 0, -1]
        : op === 'rotate-cw'
          ? [0, -1, 1, 0]
          : [0, 1, -1, 0]
  return matrixToTransform(mulMat2(opMatrix, current))
}

export function transformTilemapCell(cell: TilemapCell, op: TileCellTransformOp): TilemapCell {
  const next = composeTileTransformState(cell, op)
  return {
    ...cell,
    flipX: next.flipX,
    flipY: next.flipY,
    rotation: next.rotation,
  }
}

function normalizeTilemapCell(cell: TilemapCell): TilemapCell {
  const terrainId =
    typeof cell.terrainId === 'string' && cell.terrainId.trim().length > 0
      ? cell.terrainId
      : undefined
  const manualOverride = cell.manualOverride === true ? true : undefined
  return {
    tilesetId: cell.tilesetId,
    tileId: cell.tileId,
    flipX: Boolean(cell.flipX),
    flipY: Boolean(cell.flipY),
    rotation: normalizeTileRotation(cell.rotation),
    ...(terrainId !== undefined ? { terrainId } : {}),
    ...(manualOverride !== undefined ? { manualOverride } : {}),
  }
}

export function tilemapCellsEqual(a: TilemapCell | null, b: TilemapCell | null): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  return (
    a.tilesetId === b.tilesetId &&
    a.tileId === b.tileId &&
    a.flipX === b.flipX &&
    a.flipY === b.flipY &&
    a.rotation === b.rotation &&
    (a.terrainId ?? undefined) === (b.terrainId ?? undefined) &&
    Boolean(a.manualOverride) === Boolean(b.manualOverride)
  )
}

function cellKey(cell: TilemapCell): string {
  return `${cell.tilesetId}\u0000${cell.tileId}\u0000${cell.flipX ? 1 : 0}${cell.flipY ? 1 : 0}${cell.rotation}\u0000${cell.terrainId ?? ''}\u0000${cell.manualOverride ? 1 : 0}`
}

export function cloneTilemapChunk(chunk: TilemapChunk): TilemapChunk {
  return {
    cx: chunk.cx,
    cy: chunk.cy,
    palette: chunk.palette.map((c) => ({ ...c })),
    indices: [...chunk.indices],
  }
}

export function cloneTilemapLayer(layer: TilemapLayer): TilemapLayer {
  const chunks: Record<string, TilemapChunk> = {}
  for (const [k, chunk] of Object.entries(layer.chunks)) {
    chunks[k] = cloneTilemapChunk(chunk)
  }
  return {
    ...layer,
    chunks,
  }
}

export function cloneTilemapProjectData(tilemap: TilemapProjectData): TilemapProjectData {
  return {
    ...tilemap,
    layers: tilemap.layers.map((layer) => cloneTilemapLayer(layer)),
  }
}

export function cloneTilesetSourceAsset(source: TilesetSourceAsset): TilesetSourceAsset {
  return { ...source }
}

export function cloneTilesetSources(
  sources: Readonly<Record<Id, TilesetSourceAsset>>,
): Record<Id, TilesetSourceAsset> {
  const out: Record<Id, TilesetSourceAsset> = {}
  for (const [id, src] of Object.entries(sources)) {
    out[id] = cloneTilesetSourceAsset(src)
  }
  return out
}

export function cloneTilesetAsset(ts: TilesetAsset): TilesetAsset {
  return {
    ...ts,
    tiles: ts.tiles.map((t) => ({ ...t })),
    ...(ts.layoutSlots !== undefined ? { layoutSlots: [...ts.layoutSlots] } : {}),
    ...(ts.slicing !== undefined ? { slicing: { ...ts.slicing } } : {}),
    ...(ts.terrains !== undefined ? { terrains: ts.terrains.map((t) => ({ ...t })) } : {}),
    ...(ts.nineSlices !== undefined
      ? {
          nineSlices: ts.nineSlices.map((ns) => ({
            ...ns,
            tileIds: [...ns.tileIds],
          })),
        }
      : {}),
    ...(ts.definitions !== undefined
      ? {
          definitions: ts.definitions.map((def) => ({
            ...def,
            ...(def.collision !== undefined
              ? {
                  collision: {
                    ...def.collision,
                    ...(def.collision.bounds !== undefined ? { bounds: { ...def.collision.bounds } } : {}),
                    ...(def.collision.tags !== undefined ? { tags: [...def.collision.tags] } : {}),
                  },
                }
              : {}),
            ...(def.customData !== undefined ? { customData: { ...def.customData } } : {}),
            ...(def.animation !== undefined
              ? { animation: def.animation.map((frame) => ({ ...frame })) }
              : {}),
            ...(def.terrainRule !== undefined
              ? {
                  terrainRule: {
                    ...def.terrainRule,
                    peering: [...def.terrainRule.peering],
                  },
                }
              : {}),
          })),
        }
      : {}),
  }
}

export function createEmptyTilemapData(options: {
  readonly columns?: number
  readonly rows?: number
  readonly tileWidth?: number
  readonly tileHeight?: number
  readonly activeTilesetId?: Id | null
  readonly layerName?: string
  readonly idFactory?: IdFactory
} = {}): TilemapProjectData {
  const idFactory = options.idFactory ?? createIdFactory('tm')
  const columns = clampGridDim(options.columns ?? 32)
  const rows = clampGridDim(options.rows ?? 24)
  const tileWidth = clampTileDim(options.tileWidth ?? 16)
  const tileHeight = clampTileDim(options.tileHeight ?? 16)
  const layerId = idFactory('tmlayer')
  const layer: TilemapLayer = {
    id: layerId,
    name: options.layerName?.trim() || 'Ground',
    visible: true,
    locked: false,
    opacity: 100,
    blend: 'normal',
    chunks: {},
  }
  return {
    formatVersion: TILEMAP_FORMAT_VERSION,
    columns,
    rows,
    tileWidth,
    tileHeight,
    activeLayerId: layerId,
    layers: [layer],
    activeTilesetId: options.activeTilesetId ?? null,
    gridVisible: true,
    chunkSize: TILEMAP_CHUNK_SIZE,
  }
}

function clampGridDim(value: number): number {
  if (!Number.isFinite(value)) return 32
  return Math.max(MIN_TILEMAP_GRID_DIM, Math.min(MAX_TILEMAP_GRID_DIM, Math.round(value)))
}

function clampTileDim(value: number): number {
  if (!Number.isFinite(value)) return 16
  return Math.max(MIN_TILE_SIZE, Math.min(MAX_TILE_SIZE, Math.round(value)))
}

export function getTilemapCellFromLayer(
  layer: TilemapLayer,
  col: number,
  row: number,
  chunkSize: number = TILEMAP_CHUNK_SIZE,
): TilemapCell | null {
  if (col < 0 || row < 0) return null
  const cx = Math.floor(col / chunkSize)
  const cy = Math.floor(row / chunkSize)
  const chunk = layer.chunks[formatTilemapChunkKey(cx, cy)]
  if (!chunk) return null
  const lx = col - cx * chunkSize
  const ly = row - cy * chunkSize
  const palSlot = chunk.indices[ly * chunkSize + lx] ?? 0
  if (palSlot <= 0) return null
  return chunk.palette[palSlot - 1] ?? null
}

function buildCompactChunk(
  cx: number,
  cy: number,
  cells: readonly (TilemapCell | null)[],
): TilemapChunk | null {
  const palette: TilemapCell[] = []
  const keyToSlot = new Map<string, number>()
  const indices = new Array<number>(cells.length)
  let nonEmpty = 0

  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]
    if (!cell) {
      indices[i] = 0
      continue
    }
    nonEmpty += 1
    const key = cellKey(cell)
    let slot = keyToSlot.get(key)
    if (slot === undefined) {
      palette.push(normalizeTilemapCell(cell))
      slot = palette.length
      keyToSlot.set(key, slot)
    }
    indices[i] = slot
  }

  if (nonEmpty === 0) return null
  return { cx, cy, palette, indices }
}

export function setTilemapCellsInLayer(
  layer: TilemapLayer,
  columns: number,
  rows: number,
  placements: readonly TilemapCellPlacement[],
  chunkSize: number = TILEMAP_CHUNK_SIZE,
): TilemapLayer {
  if (placements.length === 0) return layer

  const grouped = new Map<string, { cx: number; cy: number; edits: TilemapCellPlacement[] }>()
  for (const edit of placements) {
    if (!Number.isInteger(edit.col) || !Number.isInteger(edit.row)) continue
    if (edit.col < 0 || edit.row < 0 || edit.col >= columns || edit.row >= rows) continue
    const cx = Math.floor(edit.col / chunkSize)
    const cy = Math.floor(edit.row / chunkSize)
    const key = formatTilemapChunkKey(cx, cy)
    let entry = grouped.get(key)
    if (!entry) {
      entry = { cx, cy, edits: [] }
      grouped.set(key, entry)
    }
    entry.edits.push(edit)
  }

  if (grouped.size === 0) return layer

  const nextChunks: Record<string, TilemapChunk> = { ...layer.chunks }
  let layerChanged = false

  for (const [key, group] of grouped.entries()) {
    const existing = nextChunks[key]
    const total = chunkSize * chunkSize
    const expanded = new Array<TilemapCell | null>(total)

    if (existing) {
      for (let i = 0; i < total; i += 1) {
        const slot = existing.indices[i] ?? 0
        expanded[i] = slot > 0 ? (existing.palette[slot - 1] ?? null) : null
      }
    } else {
      expanded.fill(null)
    }

    let chunkChanged = false
    for (const edit of group.edits) {
      const lx = edit.col - group.cx * chunkSize
      const ly = edit.row - group.cy * chunkSize
      const idx = ly * chunkSize + lx
      const prev = expanded[idx] ?? null
      const normalized = edit.cell ? normalizeTilemapCell(edit.cell) : null
      if (!tilemapCellsEqual(prev, normalized)) {
        expanded[idx] = normalized
        chunkChanged = true
      }
    }

    if (!chunkChanged) continue
    layerChanged = true
    const rebuilt = buildCompactChunk(group.cx, group.cy, expanded)
    if (rebuilt === null) {
      delete nextChunks[key]
    } else {
      nextChunks[key] = rebuilt
    }
  }

  if (!layerChanged) return layer
  return {
    ...layer,
    chunks: nextChunks,
  }
}

export function ensureDocHasTilemap(
  doc: ProjectDocument,
  options?: {
    readonly columns?: number
    readonly rows?: number
    readonly tileWidth?: number
    readonly tileHeight?: number
  },
): TilemapProjectData {
  if (doc.tilemap !== undefined) return doc.tilemap
  const firstTilesetId = doc.tilesets ? Object.keys(doc.tilesets)[0] ?? null : null
  const firstTileset = firstTilesetId && doc.tilesets ? doc.tilesets[firstTilesetId] : undefined
  return createEmptyTilemapData({
    columns: options?.columns ?? 32,
    rows: options?.rows ?? 24,
    tileWidth: options?.tileWidth ?? firstTileset?.tileWidth ?? 16,
    tileHeight: options?.tileHeight ?? firstTileset?.tileHeight ?? 16,
    activeTilesetId: firstTilesetId,
  })
}

export function setDocumentTilemap(
  doc: ProjectDocument,
  tilemap: TilemapProjectData | undefined,
): ProjectDocument {
  const next: ProjectDocument = {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    ...(tilemap !== undefined ? { tilemap: cloneTilemapProjectData(tilemap) } : {}),
  }
  if (tilemap === undefined && 'tilemap' in next) {
    const { tilemap: _removed, ...rest } = next
    return rest
  }
  return next
}

export function applyTilemapCellEditsInDocument(
  doc: ProjectDocument,
  layerId: Id,
  placements: readonly TilemapCellPlacement[],
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const idx = tilemap.layers.findIndex((l) => l.id === layerId)
  if (idx < 0) return doc
  const target = tilemap.layers[idx]!
  const chunkSize = tilemap.chunkSize ?? TILEMAP_CHUNK_SIZE
  const nextLayer = setTilemapCellsInLayer(target, tilemap.columns, tilemap.rows, placements, chunkSize)
  if (nextLayer === target) return doc
  const nextLayers = [...tilemap.layers]
  nextLayers[idx] = nextLayer
  return {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    tilemap: {
      ...tilemap,
      layers: nextLayers,
    },
  }
}

export function addTilemapLayerInDocument(
  doc: ProjectDocument,
  options: {
    readonly name?: string
    readonly insertAfterLayerId?: Id
    readonly activate?: boolean
    readonly idFactory?: IdFactory
  } = {},
): { readonly document: ProjectDocument; readonly layerId: Id } {
  const tilemap = ensureDocHasTilemap(doc)
  const idFactory = options.idFactory ?? createIdFactory('tm')
  const layerId = idFactory('tmlayer')
  const newLayer: TilemapLayer = {
    id: layerId,
    name: options.name?.trim() || `Layer ${tilemap.layers.length + 1}`,
    visible: true,
    locked: false,
    opacity: 100,
    blend: 'normal',
    chunks: {},
  }
  const nextLayers = [...tilemap.layers]
  const anchorIdx = options.insertAfterLayerId
    ? nextLayers.findIndex((l) => l.id === options.insertAfterLayerId)
    : -1
  if (anchorIdx >= 0) {
    nextLayers.splice(anchorIdx + 1, 0, newLayer)
  } else {
    nextLayers.push(newLayer)
  }
  const nextDoc: ProjectDocument = {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    tilemap: {
      ...tilemap,
      layers: nextLayers,
      activeLayerId: options.activate === false ? tilemap.activeLayerId : layerId,
    },
  }
  return { document: nextDoc, layerId }
}

export function removeTilemapLayerInDocument(doc: ProjectDocument, layerId: Id): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap || tilemap.layers.length <= 1) return doc
  const idx = tilemap.layers.findIndex((l) => l.id === layerId)
  if (idx < 0) return doc
  const nextLayers = tilemap.layers.filter((l) => l.id !== layerId)
  const nextActive =
    tilemap.activeLayerId === layerId
      ? (nextLayers[Math.max(0, idx - 1)]?.id ?? nextLayers[0]!.id)
      : tilemap.activeLayerId
  return {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    tilemap: {
      ...tilemap,
      layers: nextLayers,
      activeLayerId: nextActive,
    },
  }
}

export function duplicateTilemapLayerInDocument(
  doc: ProjectDocument,
  layerId: Id,
  idFactory: IdFactory = createIdFactory('tm'),
): { readonly document: ProjectDocument; readonly layerId: Id } {
  const tilemap = doc.tilemap
  if (!tilemap) return { document: doc, layerId }
  const idx = tilemap.layers.findIndex((l) => l.id === layerId)
  if (idx < 0) return { document: doc, layerId }
  const source = tilemap.layers[idx]!
  const copyId = idFactory('tmlayer')
  const copied = cloneTilemapLayer({
    ...source,
    id: copyId,
    name: `${source.name} Copy`,
  })
  const nextLayers = [...tilemap.layers]
  nextLayers.splice(idx + 1, 0, copied)
  return {
    document: {
      ...doc,
      meta: { ...doc.meta, updatedAt: new Date().toISOString() },
      tilemap: {
        ...tilemap,
        layers: nextLayers,
        activeLayerId: copyId,
      },
    },
    layerId: copyId,
  }
}

export function reorderTilemapLayerInDocument(
  doc: ProjectDocument,
  layerId: Id,
  targetIndex: number,
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const fromIdx = tilemap.layers.findIndex((l) => l.id === layerId)
  if (fromIdx < 0) return doc
  const clamped = Math.max(0, Math.min(tilemap.layers.length - 1, Math.round(targetIndex)))
  if (fromIdx === clamped) return doc
  const nextLayers = [...tilemap.layers]
  const [moved] = nextLayers.splice(fromIdx, 1)
  if (!moved) return doc
  nextLayers.splice(clamped, 0, moved)
  return {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    tilemap: {
      ...tilemap,
      layers: nextLayers,
    },
  }
}

export function updateTilemapLayerInDocument(
  doc: ProjectDocument,
  layerId: Id,
  patch: {
    readonly name?: string
    readonly visible?: boolean
    readonly locked?: boolean
    readonly opacity?: number
    readonly blend?: BlendMode
  },
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const idx = tilemap.layers.findIndex((l) => l.id === layerId)
  if (idx < 0) return doc
  const current = tilemap.layers[idx]!
  const nextLayer: TilemapLayer = {
    ...current,
    ...(patch.name !== undefined ? { name: patch.name.trim() || current.name } : {}),
    ...(patch.visible !== undefined ? { visible: patch.visible } : {}),
    ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
    ...(patch.opacity !== undefined
      ? { opacity: Math.max(0, Math.min(100, Math.round(patch.opacity))) }
      : {}),
    ...(patch.blend !== undefined ? { blend: patch.blend } : {}),
  }
  const nextLayers = [...tilemap.layers]
  nextLayers[idx] = nextLayer
  return {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    tilemap: {
      ...tilemap,
      layers: nextLayers,
    },
  }
}

export function setActiveTilemapLayerInDocument(doc: ProjectDocument, layerId: Id): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap || tilemap.activeLayerId === layerId) return doc
  if (!tilemap.layers.some((l) => l.id === layerId)) return doc
  return {
    ...doc,
    tilemap: {
      ...tilemap,
      activeLayerId: layerId,
    },
  }
}

export function resizeTilemapInDocument(
  doc: ProjectDocument,
  options: {
    readonly columns?: number
    readonly rows?: number
    readonly tileWidth?: number
    readonly tileHeight?: number
  },
): ProjectDocument {
  const tilemap = ensureDocHasTilemap(doc)
  const columns = clampGridDim(options.columns ?? tilemap.columns)
  const rows = clampGridDim(options.rows ?? tilemap.rows)
  const tileWidth = clampTileDim(options.tileWidth ?? tilemap.tileWidth)
  const tileHeight = clampTileDim(options.tileHeight ?? tilemap.tileHeight)
  const chunkSize = tilemap.chunkSize ?? TILEMAP_CHUNK_SIZE

  const shrunk = columns < tilemap.columns || rows < tilemap.rows
  const layers = shrunk
    ? tilemap.layers.map((layer) => {
        const nextChunks: Record<string, TilemapChunk> = {}
        for (const chunk of Object.values(layer.chunks)) {
          const baseCol = chunk.cx * chunkSize
          const baseRow = chunk.cy * chunkSize
          if (baseCol >= columns || baseRow >= rows) continue
          const total = chunkSize * chunkSize
          const expanded = new Array<TilemapCell | null>(total).fill(null)
          for (let ly = 0; ly < chunkSize; ly += 1) {
            const globalRow = baseRow + ly
            if (globalRow >= rows) continue
            for (let lx = 0; lx < chunkSize; lx += 1) {
              const globalCol = baseCol + lx
              if (globalCol >= columns) continue
              const slot = chunk.indices[ly * chunkSize + lx] ?? 0
              expanded[ly * chunkSize + lx] = slot > 0 ? (chunk.palette[slot - 1] ?? null) : null
            }
          }
          const compacted = buildCompactChunk(chunk.cx, chunk.cy, expanded)
          if (compacted !== null) {
            nextChunks[formatTilemapChunkKey(chunk.cx, chunk.cy)] = compacted
          }
        }
        return { ...layer, chunks: nextChunks }
      })
    : tilemap.layers

  return {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    tilemap: {
      ...tilemap,
      columns,
      rows,
      tileWidth,
      tileHeight,
      layers,
    },
  }
}

export function setTilesetSourceAssetInDocument(
  doc: ProjectDocument,
  source: TilesetSourceAsset,
): ProjectDocument {
  return {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    tilesetSources: {
      ...(doc.tilesetSources ?? {}),
      [source.id]: cloneTilesetSourceAsset(source),
    },
  }
}

export function removeTilesetSourceAssetInDocument(
  doc: ProjectDocument,
  sourceId: Id,
): ProjectDocument {
  if (!doc.tilesetSources || !(sourceId in doc.tilesetSources)) return doc
  const nextSources = cloneTilesetSources(doc.tilesetSources)
  delete nextSources[sourceId]
  const nextDoc: ProjectDocument = {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
  }
  if (Object.keys(nextSources).length === 0) {
    const { tilesetSources: _omitted, ...rest } = nextDoc
    return rest
  }
  return {
    ...nextDoc,
    tilesetSources: nextSources,
  }
}

export function removeTilesetFromDocument(
  doc: ProjectDocument,
  tilesetId: Id,
): ProjectDocument {
  if (!doc.tilesets || !(tilesetId in doc.tilesets)) return doc
  const nextTilesets: Record<Id, TilesetAsset> = {}
  for (const [id, ts] of Object.entries(doc.tilesets)) {
    if (id !== tilesetId) nextTilesets[id] = cloneTilesetAsset(ts)
  }

  let nextTilemap = doc.tilemap
  if (nextTilemap && nextTilemap.activeTilesetId === tilesetId) {
    const remainingIds = Object.keys(nextTilesets)
    nextTilemap = {
      ...nextTilemap,
      activeTilesetId: remainingIds[0] ?? null,
    }
  }

  const nextLayers: Record<Id, ProjectDocument['layers'][string]> = {}
  for (const [id, layer] of Object.entries(doc.layers)) {
    if (layer.tilesetId === tilesetId) {
      const { tilesetId: _removed, ...rest } = layer
      nextLayers[id] = rest
    } else {
      nextLayers[id] = layer
    }
  }

  const base: ProjectDocument = {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
    layers: nextLayers,
    ...(nextTilemap !== undefined ? { tilemap: nextTilemap } : {}),
  }
  if (Object.keys(nextTilesets).length === 0) {
    const { tilesets: _omitted, ...rest } = base
    return rest
  }
  return {
    ...base,
    tilesets: nextTilesets,
  }
}

export function validateTilesetSources(doc: ProjectDocument): TilemapValidationIssue[] {
  const sources = doc.tilesetSources
  if (sources === undefined) return []
  const issues: TilemapValidationIssue[] = []
  for (const [key, src] of Object.entries(sources)) {
    const path = `tilesetSources[${key}]`
    if (!src || typeof src !== 'object') {
      issues.push(tIssue('TILESET_SRC_INVALID', path, 'Tileset source entry must be an object'))
      continue
    }
    if (key !== src.id) {
      issues.push(tIssue('TILESET_SRC_KEY', path, 'Tileset source key must equal src.id'))
    }
    if (typeof src.name !== 'string' || src.name.trim().length === 0) {
      issues.push(tIssue('TILESET_SRC_NAME', `${path}.name`, 'Tileset source name must not be empty'))
    }
    if (!Number.isInteger(src.width) || src.width <= 0 || !Number.isInteger(src.height) || src.height <= 0) {
      issues.push(tIssue('TILESET_SRC_DIMS', path, 'Tileset source width/height must be positive integers'))
    }
    if (typeof src.pngBase64 !== 'string' || src.pngBase64.length === 0) {
      issues.push(tIssue('TILESET_SRC_DATA', `${path}.pngBase64`, 'Tileset source image data must not be empty'))
    }
  }
  return issues
}

export function validateTilesetExtensions(
  path: string,
  tileset: TilesetAsset,
): TilemapValidationIssue[] {
  const issues: TilemapValidationIssue[] = []
  if (
    tileset.slicingMode !== undefined &&
    tileset.slicingMode !== 'grid' &&
    tileset.slicingMode !== 'atlas'
  ) {
    issues.push(
      tIssue('TILESET_SLICING_MODE', `${path}.slicingMode`, 'slicingMode must be grid or atlas'),
    )
  }
  if (tileset.slicing !== undefined) {
    const s = tileset.slicing
    if (
      !Number.isInteger(s.tileWidth) ||
      s.tileWidth < MIN_TILE_SIZE ||
      s.tileWidth > MAX_TILE_SIZE ||
      !Number.isInteger(s.tileHeight) ||
      s.tileHeight < MIN_TILE_SIZE ||
      s.tileHeight > MAX_TILE_SIZE
    ) {
      issues.push(tIssue('TILESET_SLICING_SIZE', `${path}.slicing`, 'Slicing tile size is invalid'))
    }
    if (
      !Number.isInteger(s.offsetX) ||
      s.offsetX < 0 ||
      !Number.isInteger(s.offsetY) ||
      s.offsetY < 0 ||
      !Number.isInteger(s.spacingX) ||
      s.spacingX < 0 ||
      !Number.isInteger(s.spacingY) ||
      s.spacingY < 0 ||
      (s.marginTop !== undefined && (!Number.isInteger(s.marginTop) || s.marginTop < 0)) ||
      (s.marginBottom !== undefined && (!Number.isInteger(s.marginBottom) || s.marginBottom < 0)) ||
      (s.marginLeft !== undefined && (!Number.isInteger(s.marginLeft) || s.marginLeft < 0)) ||
      (s.marginRight !== undefined && (!Number.isInteger(s.marginRight) || s.marginRight < 0))
    ) {
      issues.push(tIssue('TILESET_SLICING_OFFSETS', `${path}.slicing`, 'Slicing offset/spacing/margins must be non-negative integers'))
    }
  }
  if (tileset.terrains !== undefined) {
    const seenTerrainIds = new Set<string>()
    tileset.terrains.forEach((terrain, idx) => {
      const tPath = `${path}.terrains[${idx}]`
      if (!terrain.id || seenTerrainIds.has(terrain.id)) {
        issues.push(tIssue('TILESET_TERRAIN_ID', tPath, 'Terrain id must be unique and non-empty'))
      }
      seenTerrainIds.add(terrain.id)
      if (typeof terrain.name !== 'string' || terrain.name.trim().length === 0) {
        issues.push(tIssue('TILESET_TERRAIN_NAME', `${tPath}.name`, 'Terrain name must not be empty'))
      }
      if (terrain.mode !== 'blob47' && terrain.mode !== 'edge4' && terrain.mode !== 'corner') {
        issues.push(tIssue('TILESET_TERRAIN_MODE', `${tPath}.mode`, 'Invalid terrain rule mode'))
      }
    })
  }
  if (tileset.nineSlices !== undefined) {
    const seenSliceIds = new Set<string>()
    tileset.nineSlices.forEach((slice, idx) => {
      const sPath = `${path}.nineSlices[${idx}]`
      if (!slice.id || seenSliceIds.has(slice.id)) {
        issues.push(tIssue('TILESET_9SLICE_ID', sPath, '9-slice template id must be unique and non-empty'))
      }
      seenSliceIds.add(slice.id)
      if (typeof slice.name !== 'string' || slice.name.trim().length === 0) {
        issues.push(tIssue('TILESET_9SLICE_NAME', `${sPath}.name`, '9-slice name must not be empty'))
      }
      if (!Array.isArray(slice.tileIds) || slice.tileIds.length !== 9) {
        issues.push(tIssue('TILESET_9SLICE_GRID', `${sPath}.tileIds`, '9-slice template must contain exactly 9 slots'))
      }
    })
  }
  if (tileset.definitions !== undefined) {
    const seenIds = new Set<string>()
    tileset.definitions.forEach((def, idx) => {
      const defPath = `${path}.definitions[${idx}]`
      if (!def.id || seenIds.has(def.id)) {
        issues.push(tIssue('TILESET_DEF_ID', defPath, 'Tile definition id must be unique and non-empty'))
      }
      seenIds.add(def.id)
      if (typeof def.name !== 'string' || def.name.trim().length === 0) {
        issues.push(tIssue('TILESET_DEF_NAME', `${defPath}.name`, 'Tile definition name must not be empty'))
      }
      if (
        !Number.isInteger(def.x) ||
        def.x < 0 ||
        !Number.isInteger(def.y) ||
        def.y < 0 ||
        !Number.isInteger(def.width) ||
        def.width <= 0 ||
        !Number.isInteger(def.height) ||
        def.height <= 0
      ) {
        issues.push(tIssue('TILESET_DEF_RECT', defPath, 'Tile definition rect is invalid'))
      }
      if (
        def.maskBase64 !== undefined &&
        decodeTilePixelMask(def.maskBase64, def.width, def.height) === null
      ) {
        issues.push(tIssue('TILESET_DEF_MASK', `${defPath}.maskBase64`, 'Tile definition pixel mask is invalid'))
      }
      if (
        def.anchor !== undefined &&
        def.anchor !== 'top-left' &&
        def.anchor !== 'bottom-left' &&
        def.anchor !== 'bottom-center' &&
        def.anchor !== 'center'
      ) {
        issues.push(tIssue('TILESET_DEF_ANCHOR', `${defPath}.anchor`, 'Tile definition anchor is invalid'))
      }
      if (def.terrainRule !== undefined) {
        const rulePath = `${defPath}.terrainRule`
        if (typeof def.terrainRule.terrainId !== 'string' || def.terrainRule.terrainId.trim().length === 0) {
          issues.push(tIssue('TILESET_RULE_TERRAIN', `${rulePath}.terrainId`, 'terrainRule.terrainId must not be empty'))
        }
        if (!Array.isArray(def.terrainRule.peering) || def.terrainRule.peering.length !== 8) {
          issues.push(tIssue('TILESET_RULE_PEERING', `${rulePath}.peering`, 'terrainRule.peering must contain 8 neighbor slots'))
        }
        if (
          def.terrainRule.weight !== undefined &&
          (!Number.isFinite(def.terrainRule.weight) || def.terrainRule.weight <= 0)
        ) {
          issues.push(tIssue('TILESET_RULE_WEIGHT', `${rulePath}.weight`, 'terrainRule.weight must be > 0'))
        }
      }
    })
  }
  return issues
}

export function validateTilemapProjectData(doc: ProjectDocument): TilemapValidationIssue[] {
  const tm = doc.tilemap
  if (tm === undefined) return []
  const issues: TilemapValidationIssue[] = []

  if (tm.formatVersion !== TILEMAP_FORMAT_VERSION) {
    issues.push(tIssue('TILEMAP_VERSION', 'tilemap.formatVersion', 'Unsupported tilemap version'))
  }
  if (
    !Number.isInteger(tm.columns) ||
    tm.columns < MIN_TILEMAP_GRID_DIM ||
    tm.columns > MAX_TILEMAP_GRID_DIM ||
    !Number.isInteger(tm.rows) ||
    tm.rows < MIN_TILEMAP_GRID_DIM ||
    tm.rows > MAX_TILEMAP_GRID_DIM
  ) {
    issues.push(
      tIssue(
        'TILEMAP_DIMS',
        'tilemap',
        `Tilemap grid must be ${MIN_TILEMAP_GRID_DIM}..${MAX_TILEMAP_GRID_DIM} integers`,
      ),
    )
  }
  if (
    !Number.isInteger(tm.tileWidth) ||
    tm.tileWidth < MIN_TILE_SIZE ||
    tm.tileWidth > MAX_TILE_SIZE ||
    !Number.isInteger(tm.tileHeight) ||
    tm.tileHeight < MIN_TILE_SIZE ||
    tm.tileHeight > MAX_TILE_SIZE
  ) {
    issues.push(
      tIssue(
        'TILEMAP_TILE_SIZE',
        'tilemap',
        `Tilemap tile size must be ${MIN_TILE_SIZE}..${MAX_TILE_SIZE} integers`,
      ),
    )
  }
  const chunkSize = tm.chunkSize ?? TILEMAP_CHUNK_SIZE
  if (chunkSize !== TILEMAP_CHUNK_SIZE) {
    issues.push(tIssue('TILEMAP_CHUNK_SIZE', 'tilemap.chunkSize', `chunkSize must be ${TILEMAP_CHUNK_SIZE}`))
  }

  if (!Array.isArray(tm.layers) || tm.layers.length === 0) {
    issues.push(tIssue('TILEMAP_LAYERS_EMPTY', 'tilemap.layers', 'Tilemap requires at least one layer'))
    return issues
  }

  const seenLayerIds = new Set<string>()
  const chunkCap = chunkSize * chunkSize
  tm.layers.forEach((layer, lIdx) => {
    const lPath = `tilemap.layers[${lIdx}]`
    if (!layer.id || seenLayerIds.has(layer.id)) {
      issues.push(tIssue('TILEMAP_LAYER_ID', lPath, 'Tilemap layer id must be unique and non-empty'))
    }
    seenLayerIds.add(layer.id)
    if (!layer.name || layer.name.trim().length === 0) {
      issues.push(tIssue('TILEMAP_LAYER_NAME', `${lPath}.name`, 'Tilemap layer name must not be empty'))
    }
    if (!Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 100) {
      issues.push(tIssue('TILEMAP_LAYER_OPACITY', `${lPath}.opacity`, 'Opacity must be 0..100'))
    }
    if (typeof layer.visible !== 'boolean' || typeof layer.locked !== 'boolean') {
      issues.push(tIssue('TILEMAP_LAYER_FLAGS', lPath, 'visible and locked must be booleans'))
    }

    for (const [key, chunk] of Object.entries(layer.chunks) as Array<[string, TilemapChunk]>) {
      const cPath = `${lPath}.chunks[${key}]`
      const expectedKey = formatTilemapChunkKey(chunk.cx, chunk.cy)
      if (key !== expectedKey) {
        issues.push(tIssue('TILEMAP_CHUNK_KEY', cPath, `Chunk key must equal ${expectedKey}`))
      }
      if (!Number.isInteger(chunk.cx) || chunk.cx < 0 || !Number.isInteger(chunk.cy) || chunk.cy < 0) {
        issues.push(tIssue('TILEMAP_CHUNK_COORDS', cPath, 'Chunk coordinates must be non-negative integers'))
      }
      if (!Array.isArray(chunk.indices) || chunk.indices.length !== chunkCap) {
        issues.push(tIssue('TILEMAP_CHUNK_LEN', `${cPath}.indices`, `Chunk indices length must be ${chunkCap}`))
        continue
      }
      for (let i = 0; i < chunk.indices.length; i += 1) {
        const slot = chunk.indices[i]!
        if (!Number.isInteger(slot) || slot < 0 || slot > chunk.palette.length) {
          issues.push(tIssue('TILEMAP_CHUNK_SLOT', `${cPath}.indices`, 'Chunk palette slot out of range'))
          break
        }
      }
      for (let p = 0; p < chunk.palette.length; p += 1) {
        const cell = chunk.palette[p]!
        if (!cell.tilesetId || !cell.tileId) {
          issues.push(tIssue('TILEMAP_CELL_REF', `${cPath}.palette[${p}]`, 'Cell must reference tilesetId and tileId'))
          break
        }
        if (cell.rotation !== 0 && cell.rotation !== 90 && cell.rotation !== 180 && cell.rotation !== 270) {
          issues.push(tIssue('TILEMAP_CELL_ROT', `${cPath}.palette[${p}]`, 'Invalid cell rotation'))
          break
        }
      }
    }
  })

  if (!seenLayerIds.has(tm.activeLayerId)) {
    issues.push(tIssue('TILEMAP_ACTIVE_LAYER', 'tilemap.activeLayerId', 'activeLayerId does not exist'))
  }

  return issues
}
