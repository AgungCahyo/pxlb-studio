import { createIdFactory, type Id, type IdFactory } from './ids'
import { isValidPaletteColor } from './palette'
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

export interface CellGridCoord {
  readonly col: number
  readonly row: number
}

export interface CellGridSpan {
  readonly cols: number
  readonly rows: number
}

export interface PixelPoint {
  readonly x: number
  readonly y: number
}

export interface TilesetSourceAsset {
  readonly id: Id
  readonly name: string
  readonly width: number
  readonly height: number
  readonly contentHash: string
  readonly pngBase64: string
  readonly createdAt: string
}

export interface TilesetSourceBinding {
  readonly id: Id
  readonly sourceAssetId: Id
  readonly name?: string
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
export type TerrainSetMode = 'corners-and-sides' | 'corners' | 'sides'

export interface TilesetTerrainSet {
  readonly id: Id
  readonly name: string
  readonly color: string
  readonly mode: AutotileRuleMode
}

export interface TilesetTerrainEntry {
  readonly id: Id
  readonly name: string
  readonly color: string
}

export interface TilesetTerrainSetGroup {
  readonly id: Id
  readonly name: string
  readonly mode: TerrainSetMode
  readonly terrains: readonly TilesetTerrainEntry[]
}

export interface TileTerrainRule {
  readonly terrainSetId?: Id
  readonly terrainId: Id
  /** 8 peering slots in clockwise order: [N, NE, E, SE, S, SW, W, NW]. */
  readonly peering: readonly (Id | null)[]
  readonly weight?: number
  readonly probability?: number
}

export interface TilesetNineSliceTemplate {
  readonly id: Id
  readonly name: string
  /** 9 tile IDs in row-major order: [TL, T, TR, L, C, R, BL, B, BR]. */
  readonly tileIds: readonly (Id | null)[]
}

export interface TileAlternativeDefinition {
  readonly id: Id
  readonly name?: string
  readonly flipX?: boolean
  readonly flipY?: boolean
  readonly transpose?: boolean
  readonly rotation?: TileRotation
  readonly modulate?: string
  readonly probability?: number
  readonly renderingOrigin?: PixelPoint
  readonly ySortOrigin?: number
  readonly zIndex?: number
  readonly terrainRule?: TileTerrainRule
  readonly collision?: TileCollisionSpec
  readonly customData?: Readonly<Record<string, string | number | boolean>>
}

export interface TilesetTileDefinition {
  readonly id: Id
  readonly name: string
  readonly sourceId?: Id
  readonly atlasCoords?: CellGridCoord
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly cellSpan?: CellGridSpan
  readonly renderingOrigin?: PixelPoint
  readonly ySortOrigin?: number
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
  readonly alternatives?: readonly TileAlternativeDefinition[]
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

export interface TilemapCellOverlay {
  readonly tilesetId: Id
  readonly tileId: Id
  readonly flipX: boolean
  readonly flipY: boolean
  readonly rotation: TileRotation
  readonly transpose?: boolean
  readonly alternativeId?: Id
  readonly zIndex?: number
  readonly terrainId?: Id
  readonly manualOverride?: boolean
}

export interface TilemapCell extends TilemapCellOverlay {
  readonly overlays?: readonly TilemapCellOverlay[]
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
  readonly ySortEnabled?: boolean
  readonly zIndex?: number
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

export function autotileModeToTerrainSetMode(mode: AutotileRuleMode): TerrainSetMode {
  if (mode === 'edge4') return 'sides'
  if (mode === 'corner') return 'corners'
  return 'corners-and-sides'
}

export function terrainSetModeToAutotileMode(mode: TerrainSetMode): AutotileRuleMode {
  if (mode === 'sides') return 'edge4'
  if (mode === 'corners') return 'corner'
  return 'blob47'
}

export function getTilesetSources(
  tileset: TilesetAsset | null | undefined,
): readonly TilesetSourceBinding[] {
  if (!tileset) return []
  if (tileset.sources && tileset.sources.length > 0) {
    return tileset.sources
  }
  if (tileset.sourceAssetId) {
    return [{ id: tileset.sourceAssetId, sourceAssetId: tileset.sourceAssetId }]
  }
  return []
}

export function resolveTileDefinitionSourceAssetId(
  tileset: TilesetAsset | null | undefined,
  def?: Pick<TilesetTileDefinition, 'sourceId'> | null,
): Id | undefined {
  if (!tileset) return undefined
  const sources = getTilesetSources(tileset)
  if (def?.sourceId) {
    const matched = sources.find((s) => s.id === def.sourceId || s.sourceAssetId === def.sourceId)
    if (matched) return matched.sourceAssetId
  }
  return sources[0]?.sourceAssetId ?? tileset.sourceAssetId
}

export interface ResolvedEffectiveTileData {
  readonly alternative: TileAlternativeDefinition | null
  readonly flipX: boolean
  readonly flipY: boolean
  readonly transpose: boolean
  readonly rotation: TileRotation
  readonly modulate: string | undefined
  readonly probability: number
  readonly renderingOrigin: PixelPoint
  readonly ySortOrigin: number | undefined
  readonly zIndex: number
  readonly terrainRule: TileTerrainRule | undefined
  readonly collision: TileCollisionSpec | undefined
  readonly customData: Readonly<Record<string, string | number | boolean>> | undefined
}

export function resolveTileEffectiveData(
  def: TilesetTileDefinition,
  alternativeId?: Id,
): ResolvedEffectiveTileData {
  const alt =
    alternativeId && def.alternatives
      ? def.alternatives.find((a) => a.id === alternativeId) ?? null
      : null
  const rule = alt?.terrainRule ?? def.terrainRule
  const rawProb = alt?.probability ?? rule?.probability ?? rule?.weight ?? 1
  const probability = Number.isFinite(rawProb) && rawProb > 0 ? rawProb : 1
  return {
    alternative: alt,
    flipX: Boolean(alt?.flipX),
    flipY: Boolean(alt?.flipY),
    transpose: Boolean(alt?.transpose),
    rotation: normalizeTileRotation(alt?.rotation ?? 0),
    modulate: alt?.modulate,
    probability,
    renderingOrigin: alt?.renderingOrigin ?? def.renderingOrigin ?? { x: 0, y: 0 },
    ySortOrigin: alt?.ySortOrigin ?? def.ySortOrigin,
    zIndex: Math.round(alt?.zIndex ?? 0),
    terrainRule: rule,
    collision: alt?.collision ?? def.collision,
    customData: alt?.customData ?? def.customData,
  }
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

export type TileCellTransformOp = 'flip-h' | 'flip-v' | 'rotate-cw' | 'rotate-ccw' | 'transpose' | 'reset'

/**
 * Exact D4 composition matching render convention:
 * local (x, y) -> optional transpose (swap x/y) -> optional flipX/flipY -> clockwise rotation `rotation` in screen space (+x right, +y down).
 */
function transformToMatrix(
  flipX: boolean,
  flipY: boolean,
  rotation: TileRotation,
  transpose = false,
): readonly [number, number, number, number] {
  const sx = flipX ? -1 : 1
  const sy = flipY ? -1 : 1
  const flipDiag = transpose
    ? ([0, sx, sy, 0] as const)
    : ([sx, 0, 0, sy] as const)
  switch (rotation) {
    case 0:
      return flipDiag
    case 90:
      return mulMat2([0, -1, 1, 0], flipDiag)
    case 180:
      return mulMat2([-1, 0, 0, -1], flipDiag)
    case 270:
      return mulMat2([0, 1, -1, 0], flipDiag)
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
  state: {
    readonly flipX: boolean
    readonly flipY: boolean
    readonly rotation: TileRotation
    readonly transpose?: boolean
  },
  op: TileCellTransformOp,
): { readonly flipX: boolean; readonly flipY: boolean; readonly rotation: TileRotation } {
  if (op === 'reset') {
    return { flipX: false, flipY: false, rotation: 0 }
  }
  const current = transformToMatrix(state.flipX, state.flipY, state.rotation, Boolean(state.transpose))
  const opMatrix: readonly [number, number, number, number] =
    op === 'flip-h'
      ? [-1, 0, 0, 1]
      : op === 'flip-v'
        ? [1, 0, 0, -1]
        : op === 'rotate-cw'
          ? [0, -1, 1, 0]
          : op === 'rotate-ccw'
            ? [0, 1, -1, 0]
            : [0, 1, 1, 0]
  return matrixToTransform(mulMat2(opMatrix, current))
}

function transformSingleOverlay(
  overlay: TilemapCellOverlay,
  op: TileCellTransformOp,
): TilemapCellOverlay {
  const next = composeTileTransformState(overlay, op)
  const { transpose: _clearedTranspose, ...rest } = overlay
  return {
    ...rest,
    flipX: next.flipX,
    flipY: next.flipY,
    rotation: next.rotation,
  }
}

export function transformTilemapCell(cell: TilemapCell, op: TileCellTransformOp): TilemapCell {
  const next = composeTileTransformState(cell, op)
  const { transpose: _clearedTranspose, ...rest } = cell
  const nextOverlays = cell.overlays?.map((ov) => transformSingleOverlay(ov, op))
  return {
    ...rest,
    flipX: next.flipX,
    flipY: next.flipY,
    rotation: next.rotation,
    ...(nextOverlays && nextOverlays.length > 0 ? { overlays: nextOverlays } : {}),
  }
}

function normalizeTilemapOverlay(cell: TilemapCellOverlay): TilemapCellOverlay {
  const terrainId =
    typeof cell.terrainId === 'string' && cell.terrainId.trim().length > 0
      ? cell.terrainId
      : undefined
  const alternativeId =
    typeof cell.alternativeId === 'string' && cell.alternativeId.trim().length > 0
      ? cell.alternativeId
      : undefined
  const zIndex =
    typeof cell.zIndex === 'number' && Number.isFinite(cell.zIndex) && cell.zIndex !== 0
      ? Math.round(cell.zIndex)
      : undefined
  const manualOverride = cell.manualOverride === true ? true : undefined
  const transpose = cell.transpose === true ? true : undefined
  return {
    tilesetId: cell.tilesetId,
    tileId: cell.tileId,
    flipX: Boolean(cell.flipX),
    flipY: Boolean(cell.flipY),
    rotation: normalizeTileRotation(cell.rotation),
    ...(transpose !== undefined ? { transpose } : {}),
    ...(alternativeId !== undefined ? { alternativeId } : {}),
    ...(zIndex !== undefined ? { zIndex } : {}),
    ...(terrainId !== undefined ? { terrainId } : {}),
    ...(manualOverride !== undefined ? { manualOverride } : {}),
  }
}

function normalizeTilemapCell(cell: TilemapCell): TilemapCell {
  const base = normalizeTilemapOverlay(cell)
  const overlays =
    cell.overlays && cell.overlays.length > 0
      ? cell.overlays.map((ov) => normalizeTilemapOverlay(ov))
      : undefined
  return {
    ...base,
    ...(overlays !== undefined ? { overlays } : {}),
  }
}

function tilemapOverlaysEqual(a: TilemapCellOverlay, b: TilemapCellOverlay): boolean {
  return (
    a.tilesetId === b.tilesetId &&
    a.tileId === b.tileId &&
    a.flipX === b.flipX &&
    a.flipY === b.flipY &&
    a.rotation === b.rotation &&
    Boolean(a.transpose) === Boolean(b.transpose) &&
    (a.alternativeId ?? undefined) === (b.alternativeId ?? undefined) &&
    (a.zIndex ?? 0) === (b.zIndex ?? 0) &&
    (a.terrainId ?? undefined) === (b.terrainId ?? undefined) &&
    Boolean(a.manualOverride) === Boolean(b.manualOverride)
  )
}

export function tilemapCellsEqual(a: TilemapCell | null, b: TilemapCell | null): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  if (!tilemapOverlaysEqual(a, b)) return false
  const aOv = a.overlays ?? []
  const bOv = b.overlays ?? []
  if (aOv.length !== bOv.length) return false
  for (let i = 0; i < aOv.length; i += 1) {
    if (!tilemapOverlaysEqual(aOv[i]!, bOv[i]!)) return false
  }
  return true
}

function overlayKey(cell: TilemapCellOverlay): string {
  return `${cell.tilesetId}\u0000${cell.tileId}\u0000${cell.flipX ? 1 : 0}${cell.flipY ? 1 : 0}${Boolean(cell.transpose) ? 1 : 0}${cell.rotation}\u0000${cell.alternativeId ?? ''}\u0000${cell.zIndex ?? 0}\u0000${cell.terrainId ?? ''}\u0000${cell.manualOverride ? 1 : 0}`
}

function cellKey(cell: TilemapCell): string {
  const base = overlayKey(cell)
  if (!cell.overlays || cell.overlays.length === 0) return base
  return `${base}\u0001${cell.overlays.map(overlayKey).join('\u0002')}`
}

export function getTilemapCellStack(
  cell: TilemapCell | null | undefined,
): readonly TilemapCellOverlay[] {
  if (!cell) return []
  const { overlays: _ignored, ...base } = cell
  if (!cell.overlays || cell.overlays.length === 0) return [base]
  return [base, ...cell.overlays]
}

export function pushOverlayToTilemapCell(
  existing: TilemapCell | null | undefined,
  overlay: TilemapCellOverlay,
): TilemapCell {
  const cleanOverlay = normalizeTilemapOverlay(overlay)
  if (!existing) {
    return cleanOverlay
  }
  const stack = getTilemapCellStack(existing)
  const top = stack[stack.length - 1]
  if (top && tilemapOverlaysEqual(top, cleanOverlay)) {
    return existing
  }
  return {
    ...normalizeTilemapOverlay(existing),
    overlays: [...(existing.overlays ?? []).map(normalizeTilemapOverlay), cleanOverlay],
  }
}

export function cloneTilemapChunk(chunk: TilemapChunk): TilemapChunk {
  return {
    cx: chunk.cx,
    cy: chunk.cy,
    palette: chunk.palette.map((c) => ({
      ...c,
      ...(c.overlays !== undefined ? { overlays: c.overlays.map((o) => ({ ...o })) } : {}),
    })),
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

function cloneTerrainRule(rule: TileTerrainRule): TileTerrainRule {
  return {
    ...rule,
    peering: [...rule.peering],
  }
}

function cloneCollisionSpec(spec: TileCollisionSpec): TileCollisionSpec {
  return {
    ...spec,
    ...(spec.bounds !== undefined ? { bounds: { ...spec.bounds } } : {}),
    ...(spec.tags !== undefined ? { tags: [...spec.tags] } : {}),
  }
}

export function cloneTilesetAsset(ts: TilesetAsset): TilesetAsset {
  return {
    ...ts,
    tiles: ts.tiles.map((t) => ({ ...t })),
    ...(ts.layoutSlots !== undefined ? { layoutSlots: [...ts.layoutSlots] } : {}),
    ...(ts.sources !== undefined ? { sources: ts.sources.map((s) => ({ ...s })) } : {}),
    ...(ts.slicing !== undefined ? { slicing: { ...ts.slicing } } : {}),
    ...(ts.terrains !== undefined ? { terrains: ts.terrains.map((t) => ({ ...t })) } : {}),
    ...(ts.terrainSets !== undefined
      ? {
          terrainSets: ts.terrainSets.map((set) => ({
            ...set,
            terrains: set.terrains.map((t) => ({ ...t })),
          })),
        }
      : {}),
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
            ...(def.atlasCoords !== undefined ? { atlasCoords: { ...def.atlasCoords } } : {}),
            ...(def.cellSpan !== undefined ? { cellSpan: { ...def.cellSpan } } : {}),
            ...(def.renderingOrigin !== undefined
              ? { renderingOrigin: { ...def.renderingOrigin } }
              : {}),
            ...(def.collision !== undefined ? { collision: cloneCollisionSpec(def.collision) } : {}),
            ...(def.customData !== undefined ? { customData: { ...def.customData } } : {}),
            ...(def.animation !== undefined
              ? { animation: def.animation.map((frame) => ({ ...frame })) }
              : {}),
            ...(def.terrainRule !== undefined
              ? { terrainRule: cloneTerrainRule(def.terrainRule) }
              : {}),
            ...(def.alternatives !== undefined
              ? {
                  alternatives: def.alternatives.map((alt) => ({
                    ...alt,
                    ...(alt.renderingOrigin !== undefined
                      ? { renderingOrigin: { ...alt.renderingOrigin } }
                      : {}),
                    ...(alt.terrainRule !== undefined
                      ? { terrainRule: cloneTerrainRule(alt.terrainRule) }
                      : {}),
                    ...(alt.collision !== undefined
                      ? { collision: cloneCollisionSpec(alt.collision) }
                      : {}),
                    ...(alt.customData !== undefined
                      ? { customData: { ...alt.customData } }
                      : {}),
                  })),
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
    readonly ySortEnabled?: boolean
    readonly zIndex?: number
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
    ...(options.ySortEnabled ? { ySortEnabled: true } : {}),
    ...(options.zIndex !== undefined && options.zIndex !== 0
      ? { zIndex: Math.round(options.zIndex) }
      : {}),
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
    readonly ySortEnabled?: boolean
    readonly zIndex?: number
  },
): ProjectDocument {
  const tilemap = doc.tilemap
  if (!tilemap) return doc
  const idx = tilemap.layers.findIndex((l) => l.id === layerId)
  if (idx < 0) return doc
  const current = tilemap.layers[idx]!
  let nextLayer: TilemapLayer = {
    ...current,
    ...(patch.name !== undefined ? { name: patch.name.trim() || current.name } : {}),
    ...(patch.visible !== undefined ? { visible: patch.visible } : {}),
    ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
    ...(patch.opacity !== undefined
      ? { opacity: Math.max(0, Math.min(100, Math.round(patch.opacity))) }
      : {}),
    ...(patch.blend !== undefined ? { blend: patch.blend } : {}),
  }
  if ('ySortEnabled' in patch) {
    if (patch.ySortEnabled === true) {
      nextLayer = { ...nextLayer, ySortEnabled: true }
    } else {
      const { ySortEnabled: _omitted, ...rest } = nextLayer
      nextLayer = rest
    }
  }
  if ('zIndex' in patch) {
    const cleanZ =
      typeof patch.zIndex === 'number' && Number.isFinite(patch.zIndex)
        ? Math.round(patch.zIndex)
        : 0
    if (cleanZ !== 0) {
      nextLayer = { ...nextLayer, zIndex: cleanZ }
    } else {
      const { zIndex: _omitted, ...rest } = nextLayer
      nextLayer = rest
    }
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

// ============================================================================
// Pure Lossless Terrain & Tileset Migration Helpers (Phase 7)
// ============================================================================

const LEGACY_MASK_BIT_N = 1
const LEGACY_MASK_BIT_E = 2
const LEGACY_MASK_BIT_S = 4
const LEGACY_MASK_BIT_W = 8

const MIGRATION_DEFAULT_COLORS = [
  '#22c55e',
  '#38bdf8',
  '#f59e0b',
  '#a855f7',
  '#ef4444',
  '#ec4899',
] as const

function parseLegacyTerrainMaskString(
  raw: string | undefined,
): { readonly terrainName: string; readonly bits: number } | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null
  const colonIdx = trimmed.indexOf(':')
  const rawName = colonIdx > 0 ? trimmed.slice(0, colonIdx) : 'Terrain'
  const terrainName = rawName.trim().replace(/:/g, '') || 'Terrain'
  const maskPart = (colonIdx > 0 ? trimmed.slice(colonIdx + 1) : trimmed).trim().toUpperCase()

  if (maskPart === '0' || maskPart === 'NONE') {
    return { terrainName, bits: 0 }
  }
  if (/^[01]{4}$/.test(maskPart)) {
    const bits =
      (maskPart[0] === '1' ? LEGACY_MASK_BIT_N : 0) |
      (maskPart[1] === '1' ? LEGACY_MASK_BIT_E : 0) |
      (maskPart[2] === '1' ? LEGACY_MASK_BIT_S : 0) |
      (maskPart[3] === '1' ? LEGACY_MASK_BIT_W : 0)
    return { terrainName, bits }
  }
  if (/^\d+$/.test(maskPart)) {
    const num = Number.parseInt(maskPart, 10)
    if (Number.isInteger(num) && num >= 0 && num <= 15) {
      return { terrainName, bits: num }
    }
  }
  if (/^[NESW,\s]+$/.test(maskPart) && /[NESW]/.test(maskPart)) {
    let bits = 0
    if (maskPart.includes('N')) bits |= LEGACY_MASK_BIT_N
    if (maskPart.includes('E')) bits |= LEGACY_MASK_BIT_E
    if (maskPart.includes('S')) bits |= LEGACY_MASK_BIT_S
    if (maskPart.includes('W')) bits |= LEGACY_MASK_BIT_W
    return { terrainName, bits }
  }
  return null
}

function legacyBitsToPeering(bits: number, terrainId: Id): (Id | null)[] {
  return [
    (bits & LEGACY_MASK_BIT_N) !== 0 ? terrainId : null,
    null,
    (bits & LEGACY_MASK_BIT_E) !== 0 ? terrainId : null,
    null,
    (bits & LEGACY_MASK_BIT_S) !== 0 ? terrainId : null,
    null,
    (bits & LEGACY_MASK_BIT_W) !== 0 ? terrainId : null,
    null,
  ]
}

export function resolveTilesetTerrainGroups(
  tileset: TilesetAsset | null | undefined,
): readonly TilesetTerrainSetGroup[] {
  if (!tileset) return []
  if (tileset.terrainSets && tileset.terrainSets.length > 0) {
    return tileset.terrainSets
  }
  const byMode = new Map<TerrainSetMode, TilesetTerrainEntry[]>()
  for (const t of tileset.terrains ?? []) {
    const mode = autotileModeToTerrainSetMode(t.mode)
    const list = byMode.get(mode) ?? []
    list.push({ id: t.id, name: t.name, color: t.color })
    byMode.set(mode, list)
  }
  for (const def of tileset.definitions ?? []) {
    if (def.terrainRule) continue
    const parsed = parseLegacyTerrainMaskString(def.terrainMask)
    if (!parsed) continue
    const alreadyExists = Array.from(byMode.values()).some((entries) =>
      entries.some((e) => e.name.toLowerCase() === parsed.terrainName.toLowerCase()),
    )
    if (alreadyExists) continue
    const sidesList = byMode.get('sides') ?? []
    const legacyId = `legacy:${parsed.terrainName}`
    if (!sidesList.some((e) => e.id === legacyId)) {
      sidesList.push({
        id: legacyId,
        name: parsed.terrainName,
        color: MIGRATION_DEFAULT_COLORS[sidesList.length % MIGRATION_DEFAULT_COLORS.length]!,
      })
      byMode.set('sides', sidesList)
    }
  }
  const out: TilesetTerrainSetGroup[] = []
  for (const [mode, terrains] of byMode.entries()) {
    out.push({
      id: `${tileset.id}:tset:${mode}`,
      name:
        terrains.length === 1
          ? terrains[0]!.name
          : mode === 'corners-and-sides'
            ? 'Terrain Set (Blob)'
            : mode === 'sides'
              ? 'Terrain Set (Edges)'
              : 'Terrain Set (Corners)',
      mode,
      terrains,
    })
  }
  return out
}

export function migrateTilesetAsset(
  tileset: TilesetAsset,
  sourcesLookup?: Readonly<Record<Id, TilesetSourceAsset>>,
): TilesetAsset {
  let changed = false
  let nextSources = tileset.sources
  if ((!nextSources || nextSources.length === 0) && tileset.sourceAssetId) {
    const srcMeta = sourcesLookup?.[tileset.sourceAssetId]
    nextSources = [
      {
        id: tileset.sourceAssetId,
        sourceAssetId: tileset.sourceAssetId,
        ...(srcMeta?.name ? { name: srcMeta.name } : {}),
      },
    ]
    changed = true
  }

  let nextTerrainSets = tileset.terrainSets
  const hasLegacyTerrains = (tileset.terrains?.length ?? 0) > 0
  const hasLegacyMask = (tileset.definitions ?? []).some(
    (d) => !d.terrainRule && Boolean(parseLegacyTerrainMaskString(d.terrainMask)),
  )
  if ((!nextTerrainSets || nextTerrainSets.length === 0) && (hasLegacyTerrains || hasLegacyMask)) {
    const resolved = resolveTilesetTerrainGroups(tileset)
    if (resolved.length > 0) {
      // Materialize any `legacy:Name` IDs into real terrain IDs during explicit migration
      nextTerrainSets = resolved.map((group) => ({
        ...group,
        terrains: group.terrains.map((t) => ({
          ...t,
          id: t.id.startsWith('legacy:')
            ? `terrain_${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'default'}`
            : t.id,
        })),
      }))
      changed = true
    }
  }

  // Build lookups from terrainSets
  const setByTerrainId = new Map<Id, Id>()
  const terrainByName = new Map<string, { readonly terrainSetId: Id; readonly terrainId: Id }>()
  for (const group of nextTerrainSets ?? []) {
    for (const entry of group.terrains) {
      setByTerrainId.set(entry.id, group.id)
      terrainByName.set(entry.name.toLowerCase(), { terrainSetId: group.id, terrainId: entry.id })
    }
  }

  let nextDefs = tileset.definitions
  if (tileset.definitions && (setByTerrainId.size > 0 || hasLegacyMask)) {
    let defsChanged = false
    const updatedDefs = tileset.definitions.map((def) => {
      if (def.terrainRule) {
        const expectedSetId = setByTerrainId.get(def.terrainRule.terrainId)
        if (expectedSetId && def.terrainRule.terrainSetId !== expectedSetId) {
          defsChanged = true
          return {
            ...def,
            terrainRule: {
              ...def.terrainRule,
              terrainSetId: expectedSetId,
            },
          }
        }
        return def
      }
      const parsed = parseLegacyTerrainMaskString(def.terrainMask)
      if (!parsed) return def
      const matched = terrainByName.get(parsed.terrainName.toLowerCase())
      if (!matched) return def
      defsChanged = true
      return {
        ...def,
        terrainRule: {
          terrainSetId: matched.terrainSetId,
          terrainId: matched.terrainId,
          peering: legacyBitsToPeering(parsed.bits, matched.terrainId),
          weight: 1,
          probability: 1,
        },
      }
    })
    if (defsChanged) {
      nextDefs = updatedDefs
      changed = true
    }
  }

  let nextLegacyTerrains = tileset.terrains
  if ((!nextLegacyTerrains || nextLegacyTerrains.length === 0) && nextTerrainSets && nextTerrainSets.length > 0) {
    nextLegacyTerrains = nextTerrainSets.flatMap((set) =>
      set.terrains.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        mode: terrainSetModeToAutotileMode(set.mode),
      })),
    )
    changed = true
  }

  if (!changed) return tileset
  return {
    ...tileset,
    ...(nextSources !== undefined ? { sources: nextSources } : {}),
    ...(nextTerrainSets !== undefined ? { terrainSets: nextTerrainSets } : {}),
    ...(nextLegacyTerrains !== undefined ? { terrains: nextLegacyTerrains } : {}),
    ...(nextDefs !== undefined ? { definitions: nextDefs } : {}),
  }
}

/**
 * Pure, idempotent Phase 7 migration across tilesets and tilemap definitions.
 * Safe to run during JSON deserialization, .px binary loading, or workspace activation.
 */
export function migrateTileSystemDocument(doc: ProjectDocument): ProjectDocument {
  if (!doc.tilesets) return doc
  let anyChanged = false
  const nextTilesets: Record<Id, TilesetAsset> = {}
  for (const [id, ts] of Object.entries(doc.tilesets)) {
    const migrated = migrateTilesetAsset(ts, doc.tilesetSources)
    if (migrated !== ts) anyChanged = true
    nextTilesets[id] = migrated
  }
  if (!anyChanged) return doc
  return {
    ...doc,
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

function validateTerrainRuleShape(
  rulePath: string,
  rule: TileTerrainRule,
  issues: TilemapValidationIssue[],
): void {
  if (typeof rule.terrainId !== 'string' || rule.terrainId.trim().length === 0) {
    issues.push(tIssue('TILESET_RULE_TERRAIN', `${rulePath}.terrainId`, 'terrainRule.terrainId must not be empty'))
  }
  if (!Array.isArray(rule.peering) || rule.peering.length !== 8) {
    issues.push(tIssue('TILESET_RULE_PEERING', `${rulePath}.peering`, 'terrainRule.peering must contain 8 neighbor slots'))
  }
  if (
    rule.weight !== undefined &&
    (!Number.isFinite(rule.weight) || rule.weight <= 0)
  ) {
    issues.push(tIssue('TILESET_RULE_WEIGHT', `${rulePath}.weight`, 'terrainRule.weight must be > 0'))
  }
  if (
    rule.probability !== undefined &&
    (!Number.isFinite(rule.probability) || rule.probability <= 0)
  ) {
    issues.push(tIssue('TILESET_RULE_PROBABILITY', `${rulePath}.probability`, 'terrainRule.probability must be > 0'))
  }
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
  if (tileset.sources !== undefined) {
    const seenBindings = new Set<string>()
    tileset.sources.forEach((binding, idx) => {
      const bPath = `${path}.sources[${idx}]`
      if (!binding.id || seenBindings.has(binding.id)) {
        issues.push(tIssue('TILESET_BINDING_ID', bPath, 'Source binding id must be unique and non-empty'))
      }
      seenBindings.add(binding.id)
      if (!binding.sourceAssetId || typeof binding.sourceAssetId !== 'string') {
        issues.push(tIssue('TILESET_BINDING_ASSET', `${bPath}.sourceAssetId`, 'sourceAssetId must not be empty'))
      }
    })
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
  if (tileset.terrainSets !== undefined) {
    const seenSetIds = new Set<string>()
    const seenTerrainIds = new Set<string>()
    tileset.terrainSets.forEach((group, gIdx) => {
      const gPath = `${path}.terrainSets[${gIdx}]`
      if (!group.id || seenSetIds.has(group.id)) {
        issues.push(tIssue('TILESET_TERRAIN_SET_ID', gPath, 'Terrain set id must be unique and non-empty'))
      }
      seenSetIds.add(group.id)
      if (typeof group.name !== 'string' || group.name.trim().length === 0) {
        issues.push(tIssue('TILESET_TERRAIN_SET_NAME', `${gPath}.name`, 'Terrain set name must not be empty'))
      }
      if (group.mode !== 'corners-and-sides' && group.mode !== 'corners' && group.mode !== 'sides') {
        issues.push(tIssue('TILESET_TERRAIN_SET_MODE', `${gPath}.mode`, 'Invalid terrain set mode'))
      }
      if (!Array.isArray(group.terrains)) {
        issues.push(tIssue('TILESET_TERRAIN_SET_LIST', `${gPath}.terrains`, 'Terrain set must define terrains array'))
      } else {
        group.terrains.forEach((t, tIdx) => {
          const tPath = `${gPath}.terrains[${tIdx}]`
          if (!t.id || seenTerrainIds.has(t.id)) {
            issues.push(tIssue('TILESET_TERRAIN_ID', tPath, 'Terrain id must be unique and non-empty'))
          }
          seenTerrainIds.add(t.id)
          if (typeof t.name !== 'string' || t.name.trim().length === 0) {
            issues.push(tIssue('TILESET_TERRAIN_NAME', `${tPath}.name`, 'Terrain name must not be empty'))
          }
        })
      }
    })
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
        def.atlasCoords !== undefined &&
        (!Number.isInteger(def.atlasCoords.col) ||
          def.atlasCoords.col < 0 ||
          !Number.isInteger(def.atlasCoords.row) ||
          def.atlasCoords.row < 0)
      ) {
        issues.push(tIssue('TILESET_DEF_ATLAS_COORDS', `${defPath}.atlasCoords`, 'atlasCoords must be non-negative integers'))
      }
      if (
        def.cellSpan !== undefined &&
        (!Number.isInteger(def.cellSpan.cols) ||
          def.cellSpan.cols <= 0 ||
          !Number.isInteger(def.cellSpan.rows) ||
          def.cellSpan.rows <= 0)
      ) {
        issues.push(tIssue('TILESET_DEF_CELL_SPAN', `${defPath}.cellSpan`, 'cellSpan must be positive integers'))
      }
      if (
        def.renderingOrigin !== undefined &&
        (!Number.isFinite(def.renderingOrigin.x) || !Number.isFinite(def.renderingOrigin.y))
      ) {
        issues.push(tIssue('TILESET_DEF_ORIGIN', `${defPath}.renderingOrigin`, 'renderingOrigin must contain finite coordinates'))
      }
      if (def.ySortOrigin !== undefined && !Number.isFinite(def.ySortOrigin)) {
        issues.push(tIssue('TILESET_DEF_YSORT', `${defPath}.ySortOrigin`, 'ySortOrigin must be finite'))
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
        validateTerrainRuleShape(`${defPath}.terrainRule`, def.terrainRule, issues)
      }
      if (def.alternatives !== undefined) {
        const seenAltIds = new Set<string>()
        def.alternatives.forEach((alt, aIdx) => {
          const altPath = `${defPath}.alternatives[${aIdx}]`
          if (!alt.id || seenAltIds.has(alt.id)) {
            issues.push(tIssue('TILESET_ALT_ID', altPath, 'Tile alternative id must be unique and non-empty'))
          }
          seenAltIds.add(alt.id)
          if (
            alt.rotation !== undefined &&
            alt.rotation !== 0 &&
            alt.rotation !== 90 &&
            alt.rotation !== 180 &&
            alt.rotation !== 270
          ) {
            issues.push(tIssue('TILESET_ALT_ROTATION', `${altPath}.rotation`, 'Invalid alternative rotation'))
          }
          if (alt.modulate !== undefined && !isValidPaletteColor(alt.modulate)) {
            issues.push(tIssue('TILESET_ALT_MODULATE', `${altPath}.modulate`, 'Alternative modulate must be a valid hex color'))
          }
          if (
            alt.probability !== undefined &&
            (!Number.isFinite(alt.probability) || alt.probability <= 0)
          ) {
            issues.push(tIssue('TILESET_ALT_PROBABILITY', `${altPath}.probability`, 'Alternative probability must be > 0'))
          }
          if (alt.terrainRule !== undefined) {
            validateTerrainRuleShape(`${altPath}.terrainRule`, alt.terrainRule, issues)
          }
        })
      }
    })
  }
  return issues
}

function validateCellOverlayShape(
  cPath: string,
  cell: TilemapCellOverlay,
  issues: TilemapValidationIssue[],
): boolean {
  if (!cell.tilesetId || !cell.tileId) {
    issues.push(tIssue('TILEMAP_CELL_REF', cPath, 'Cell must reference tilesetId and tileId'))
    return false
  }
  if (cell.rotation !== 0 && cell.rotation !== 90 && cell.rotation !== 180 && cell.rotation !== 270) {
    issues.push(tIssue('TILEMAP_CELL_ROT', cPath, 'Invalid cell rotation'))
    return false
  }
  if (cell.zIndex !== undefined && !Number.isFinite(cell.zIndex)) {
    issues.push(tIssue('TILEMAP_CELL_ZINDEX', cPath, 'Invalid cell zIndex'))
    return false
  }
  return true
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
    if (layer.zIndex !== undefined && !Number.isFinite(layer.zIndex)) {
      issues.push(tIssue('TILEMAP_LAYER_ZINDEX', `${lPath}.zIndex`, 'zIndex must be finite'))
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
        if (!validateCellOverlayShape(`${cPath}.palette[${p}]`, cell, issues)) {
          break
        }
        if (cell.overlays !== undefined) {
          let overlayValid = true
          for (let o = 0; o < cell.overlays.length; o += 1) {
            if (!validateCellOverlayShape(`${cPath}.palette[${p}].overlays[${o}]`, cell.overlays[o]!, issues)) {
              overlayValid = false
              break
            }
          }
          if (!overlayValid) break
        }
      }
    }
  })

  if (!seenLayerIds.has(tm.activeLayerId)) {
    issues.push(tIssue('TILEMAP_ACTIVE_LAYER', 'tilemap.activeLayerId', 'activeLayerId does not exist'))
  }

  return issues
}
