import {
  decodeTilePixelMask,
  normalizeTileRotation,
  type Id,
  type ProjectDocument,
  type TileRotation,
  type TilesetAsset,
  type TilesetSourceAsset,
  type TilesetTileDefinition,
} from '@pxlb/document'
import { decodePngRgbaBytes } from '../formats'
import { hexToRgb } from '../model'
import { decodeTilesetTileBuffer } from '../tileset'

export interface DecodedSourceRgba {
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
}

export interface ResolvedTilePixels {
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
  readonly missing: boolean
}

const SOURCE_CACHE_LIMIT = 64
const TILE_CACHE_LIMIT = 2048
const CANVAS_CACHE_LIMIT = 1024

const decodedSourceCache = new Map<string, DecodedSourceRgba>()
const transformedTileCache = new Map<string, ResolvedTilePixels>()
const tileCanvasCache = new Map<string, HTMLCanvasElement>()

function setBounded<K, V>(map: Map<K, V>, key: K, value: V, limit: number): void {
  if (map.has(key)) {
    map.delete(key)
  } else if (map.size >= limit) {
    const oldest = map.keys().next().value
    if (oldest !== undefined) map.delete(oldest)
  }
  map.set(key, value)
}

export function clearTileBitmapCaches(): void {
  decodedSourceCache.clear()
  transformedTileCache.clear()
  tileCanvasCache.clear()
}

export function stripDataUrlPrefix(base64OrDataUrl: string): string {
  const comma = base64OrDataUrl.indexOf(',')
  if (base64OrDataUrl.startsWith('data:') && comma >= 0) {
    return base64OrDataUrl.slice(comma + 1)
  }
  return base64OrDataUrl
}

export function pngBase64ToBytes(base64OrDataUrl: string): Uint8Array {
  const clean = stripDataUrlPrefix(base64OrDataUrl).trim()
  if (!clean) return new Uint8Array(0)
  const bin = atob(clean)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i)
  }
  return out
}

export function bytesToPngBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return ''
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

export function computeRgbaHash(pixels: Uint8ClampedArray | Uint8Array): string {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b1
  for (let i = 0; i < pixels.length; i += 1) {
    const b = pixels[i]!
    h1 ^= b
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= b + (i & 0xff)
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

export function decodeTilesetSourceRgba(source: TilesetSourceAsset): DecodedSourceRgba | null {
  const cacheKey = `${source.id}:${source.contentHash}:${source.width}x${source.height}`
  const hit = decodedSourceCache.get(cacheKey)
  if (hit) {
    decodedSourceCache.delete(cacheKey)
    decodedSourceCache.set(cacheKey, hit)
    return hit
  }
  try {
    const bytes = pngBase64ToBytes(source.pngBase64)
    if (bytes.length === 0) return null
    const decoded = decodePngRgbaBytes(bytes)
    const entry: DecodedSourceRgba = {
      width: decoded.width,
      height: decoded.height,
      pixels: decoded.pixels,
    }
    setBounded(decodedSourceCache, cacheKey, entry, SOURCE_CACHE_LIMIT)
    return entry
  } catch {
    return null
  }
}

export function applyColorKeyTransparency(
  pixels: Uint8ClampedArray,
  transparentColor: string | null | undefined,
): Uint8ClampedArray {
  if (!transparentColor) return pixels
  const target = hexToRgb(transparentColor)
  let copy: Uint8ClampedArray | null = null
  for (let i = 0; i < pixels.length; i += 4) {
    if (
      pixels[i + 3]! > 0 &&
      pixels[i] === target.r &&
      pixels[i + 1] === target.g &&
      pixels[i + 2] === target.b
    ) {
      if (copy === null) copy = new Uint8ClampedArray(pixels)
      copy[i] = 0
      copy[i + 1] = 0
      copy[i + 2] = 0
      copy[i + 3] = 0
    }
  }
  return copy ?? pixels
}

export function sampleSourcePixelHex(
  decoded: DecodedSourceRgba,
  x: number,
  y: number,
): string | null {
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (px < 0 || py < 0 || px >= decoded.width || py >= decoded.height) return null
  const off = (py * decoded.width + px) * 4
  const a = decoded.pixels[off + 3] ?? 0
  if (a === 0) return null
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')
  return `#${toHex(decoded.pixels[off] ?? 0)}${toHex(decoded.pixels[off + 1] ?? 0)}${toHex(decoded.pixels[off + 2] ?? 0)}`
}

export function extractTileRgbaFromSource(
  sourceRgba: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  transparentColor?: string | null,
  pixelMask?: Uint8Array | null,
): Uint8ClampedArray {
  const tw = Math.max(1, Math.round(rect.width))
  const th = Math.max(1, Math.round(rect.height))
  const out = new Uint8ClampedArray(tw * th * 4)
  const target = transparentColor ? hexToRgb(transparentColor) : null

  for (let y = 0; y < th; y += 1) {
    const sy = rect.y + y
    if (sy < 0 || sy >= sourceHeight) continue
    for (let x = 0; x < tw; x += 1) {
      if (pixelMask && (pixelMask[y * tw + x] ?? 0) === 0) continue
      const sx = rect.x + x
      if (sx < 0 || sx >= sourceWidth) continue
      const srcOff = (sy * sourceWidth + sx) * 4
      const a = sourceRgba[srcOff + 3] ?? 0
      if (a === 0) continue
      const r = sourceRgba[srcOff] ?? 0
      const g = sourceRgba[srcOff + 1] ?? 0
      const b = sourceRgba[srcOff + 2] ?? 0
      if (target && r === target.r && g === target.g && b === target.b) continue
      const dstOff = (y * tw + x) * 4
      out[dstOff] = r
      out[dstOff + 1] = g
      out[dstOff + 2] = b
      out[dstOff + 3] = a
    }
  }
  return out
}

/**
 * Transforms tile pixels in exact D4 screen-space convention:
 * 1) flipX / flipY in tile local coords
 * 2) clockwise rotation `rotation` (0 | 90 | 180 | 270)
 */
export function applyTileTransformRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  flipX: boolean,
  flipY: boolean,
  rotation: TileRotation,
): { readonly width: number; readonly height: number; readonly pixels: Uint8ClampedArray } {
  const rot = normalizeTileRotation(rotation)
  if (!flipX && !flipY && rot === 0) {
    return { width, height, pixels: src }
  }
  const outWidth = rot === 90 || rot === 270 ? height : width
  const outHeight = rot === 90 || rot === 270 ? width : height
  const out = new Uint8ClampedArray(outWidth * outHeight * 4)

  for (let sy = 0; sy < height; sy += 1) {
    const fxY = flipY ? height - 1 - sy : sy
    for (let sx = 0; sx < width; sx += 1) {
      const fxX = flipX ? width - 1 - sx : sx
      let dx: number
      let dy: number
      if (rot === 0) {
        dx = fxX
        dy = fxY
      } else if (rot === 90) {
        dx = height - 1 - fxY
        dy = fxX
      } else if (rot === 180) {
        dx = width - 1 - fxX
        dy = height - 1 - fxY
      } else {
        dx = fxY
        dy = width - 1 - fxX
      }
      const srcOff = (sy * width + sx) * 4
      const dstOff = (dy * outWidth + dx) * 4
      out[dstOff] = src[srcOff] ?? 0
      out[dstOff + 1] = src[srcOff + 1] ?? 0
      out[dstOff + 2] = src[srcOff + 2] ?? 0
      out[dstOff + 3] = src[srcOff + 3] ?? 0
    }
  }

  return { width: outWidth, height: outHeight, pixels: out }
}

export function createMissingTileRgba(width: number, height: number): Uint8ClampedArray {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const out = new Uint8ClampedArray(w * h * 4)
  const cell = Math.max(2, Math.floor(Math.min(w, h) / 4))
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const off = (y * w + x) * 4
      const border = x === 0 || y === 0 || x === w - 1 || y === h - 1
      if (border) {
        out[off] = 229
        out[off + 1] = 72
        out[off + 2] = 77
        out[off + 3] = 230
        continue
      }
      const checker = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0
      if (checker) {
        out[off] = 180
        out[off + 1] = 56
        out[off + 2] = 94
        out[off + 3] = 175
      } else {
        out[off] = 44
        out[off + 1] = 28
        out[off + 2] = 48
        out[off + 3] = 175
      }
    }
  }
  return out
}

export function findTileDefinitionInTileset(
  tileset: TilesetAsset,
  tileId: Id,
): TilesetTileDefinition | null {
  if (tileset.definitions) {
    const found = tileset.definitions.find((def) => def.id === tileId)
    if (found) return found
  }
  return null
}

function resolveLegacyTileRgba(
  doc: ProjectDocument,
  tileset: TilesetAsset,
  tileId: Id,
): ResolvedTilePixels | null {
  const numMatch = /^legacy-(\d+)$/.exec(tileId)
  const parsedNum = numMatch ? Number.parseInt(numMatch[1]!, 10) : Number.parseInt(tileId, 10)
  const legacyTile = Number.isInteger(parsedNum)
    ? tileset.tiles.find((t) => t.id === parsedNum) ?? tileset.tiles[parsedNum]
    : undefined
  if (!legacyTile) return null

  const tw = Math.max(1, tileset.tileWidth)
  const th = Math.max(1, tileset.tileHeight)
  const buf = decodeTilesetTileBuffer(doc, legacyTile, tw, th)
  const rgba = new Uint8ClampedArray(tw * th * 4)
  if (buf.kind === 'rgba8') {
    rgba.set(buf.data.toUint8Array())
  } else {
    for (let i = 0; i < tw * th; i += 1) {
      const idx = buf.data.byteAt(i)
      if (idx === 0) continue
      const rgb = hexToRgb(doc.palette.colors[idx] ?? '#000000')
      rgba[i * 4] = rgb.r
      rgba[i * 4 + 1] = rgb.g
      rgba[i * 4 + 2] = rgb.b
      rgba[i * 4 + 3] = 255
    }
  }
  return { width: tw, height: th, pixels: rgba, missing: false }
}

export function resolveTileRgba(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  flipX = false,
  flipY = false,
  rotation: TileRotation = 0,
): ResolvedTilePixels {
  const tileset = doc.tilesets?.[tilesetId]
  const fallbackW = Math.max(1, tileset?.tileWidth ?? doc.tilemap?.tileWidth ?? 16)
  const fallbackH = Math.max(1, tileset?.tileHeight ?? doc.tilemap?.tileHeight ?? 16)

  if (!tileset) {
    return {
      width: fallbackW,
      height: fallbackH,
      pixels: createMissingTileRgba(fallbackW, fallbackH),
      missing: true,
    }
  }

  const def = findTileDefinitionInTileset(tileset, tileId)
  const source = tileset.sourceAssetId ? doc.tilesetSources?.[tileset.sourceAssetId] : undefined
  const rot = normalizeTileRotation(rotation)
  const transKey = tileset.transparentColor ?? ''
  const srcRevision = source ? source.contentHash : 'legacy'
  const defKey = def ? `${def.x},${def.y},${def.width}x${def.height}:${def.maskBase64 ?? ''}` : tileId
  const cacheKey = `${tilesetId}|${srcRevision}|${defKey}|${transKey}|${flipX ? 1 : 0}${flipY ? 1 : 0}${rot}`

  const hit = transformedTileCache.get(cacheKey)
  if (hit) {
    transformedTileCache.delete(cacheKey)
    transformedTileCache.set(cacheKey, hit)
    return hit
  }

  let base: ResolvedTilePixels | null = null
  if (def && source) {
    const decoded = decodeTilesetSourceRgba(source)
    if (decoded) {
      const pixelMask = def.maskBase64
        ? decodeTilePixelMask(def.maskBase64, def.width, def.height)
        : null
      const cropped = extractTileRgbaFromSource(
        decoded.pixels,
        decoded.width,
        decoded.height,
        def,
        tileset.transparentColor,
        pixelMask,
      )
      base = { width: def.width, height: def.height, pixels: cropped, missing: false }
    }
  }

  if (base === null) {
    const legacy = resolveLegacyTileRgba(doc, tileset, tileId)
    if (legacy) {
      base = legacy
    } else if (def?.legacyTileIndex !== undefined) {
      base = resolveLegacyTileRgba(doc, tileset, `legacy-${def.legacyTileIndex}`)
    }
  }

  if (base === null) {
    const missingW = def?.width ?? fallbackW
    const missingH = def?.height ?? fallbackH
    return {
      width: missingW,
      height: missingH,
      pixels: createMissingTileRgba(missingW, missingH),
      missing: true,
    }
  }

  const transformed = applyTileTransformRgba(base.pixels, base.width, base.height, flipX, flipY, rot)
  const resolved: ResolvedTilePixels = {
    width: transformed.width,
    height: transformed.height,
    pixels: transformed.pixels,
    missing: false,
  }
  setBounded(transformedTileCache, cacheKey, resolved, TILE_CACHE_LIMIT)
  return resolved
}

export function resolveTileCanvas(
  doc: ProjectDocument,
  tilesetId: Id,
  tileId: Id,
  flipX = false,
  flipY = false,
  rotation: TileRotation = 0,
): { readonly canvas: HTMLCanvasElement; readonly missing: boolean } | null {
  if (typeof document === 'undefined') return null
  const resolved = resolveTileRgba(doc, tilesetId, tileId, flipX, flipY, rotation)
  const tileset = doc.tilesets?.[tilesetId]
  const def = tileset ? findTileDefinitionInTileset(tileset, tileId) : null
  const source = tileset?.sourceAssetId ? doc.tilesetSources?.[tileset.sourceAssetId] : undefined
  const defKey = def ? `${def.x},${def.y},${def.width}x${def.height}:${def.maskBase64 ?? ''}` : tileId
  const key = `${tilesetId}|${source?.contentHash ?? 'legacy'}|${defKey}|${tileset?.transparentColor ?? ''}|${flipX ? 1 : 0}${flipY ? 1 : 0}${normalizeTileRotation(rotation)}|${resolved.missing ? 'm' : 'ok'}`

  const hit = tileCanvasCache.get(key)
  if (hit && hit.width === resolved.width && hit.height === resolved.height) {
    tileCanvasCache.delete(key)
    tileCanvasCache.set(key, hit)
    return { canvas: hit, missing: resolved.missing }
  }

  const canvas = document.createElement('canvas')
  canvas.width = resolved.width
  canvas.height = resolved.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(resolved.pixels), resolved.width, resolved.height),
    0,
    0,
  )
  setBounded(tileCanvasCache, key, canvas, CANVAS_CACHE_LIMIT)
  return { canvas, missing: resolved.missing }
}

/**
 * Ensures any legacy Classic 2D tileset (using `tiles` base64 pixel buffers without `definitions`)
 * produces uniform virtual `TilesetTileDefinition[]` views for display/painting in Tilemap Editor.
 */
export function getTilesetDisplayDefinitions(tileset: TilesetAsset): readonly TilesetTileDefinition[] {
  if (tileset.definitions && tileset.definitions.length > 0) {
    return tileset.definitions
  }
  const cols = Math.max(1, tileset.tilesPerRow ?? 6)
  return tileset.tiles.map((t, idx) => ({
    id: `legacy-${t.id}`,
    name: `Tile ${idx + 1}`,
    x: (idx % cols) * tileset.tileWidth,
    y: Math.floor(idx / cols) * tileset.tileHeight,
    width: tileset.tileWidth,
    height: tileset.tileHeight,
    legacyTileIndex: t.id,
  }))
}
