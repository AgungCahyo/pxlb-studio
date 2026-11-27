import type { Id, PixelBufferKind } from '@pxlb/document'

/**
 * Region convention (M1.3.3):
 * - The origin `(0, 0)` is the top-left pixel of a canvas.
 * - `x` increases to the right and `y` increases downwards.
 * - A region covers the half-open rectangle `[x, x + width) x [y, y + height)`.
 * - Coordinates and sizes are non-negative integers.
 * - A region is empty when `width === 0` or `height === 0`.
 */
export interface Region {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface Point {
  readonly x: number
  readonly y: number
}

export interface CanvasBounds {
  readonly width: number
  readonly height: number
}

export type RegionClipMode = 'reject' | 'clip'

export const EMPTY_REGION: Region = Object.freeze({
  x: 0,
  y: 0,
  width: 0,
  height: 0,
})

export interface Indexed8RegionData {
  readonly kind: 'indexed8'
  readonly paletteId: Id
  readonly width: number
  readonly height: number
  /** Detached copy owned by the caller; it never aliases a working buffer. */
  readonly indexes: Uint8Array
}

export interface Rgba8RegionData {
  readonly kind: 'rgba8'
  readonly width: number
  readonly height: number
  /** Detached copy in `r, g, b, a` order owned by the caller. */
  readonly pixels: Uint8ClampedArray
}

export type RegionData = Indexed8RegionData | Rgba8RegionData

function assertNonNegativeInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer: ${value}`)
  }
}

export function createRegion(x: number, y: number, width: number, height: number): Region {
  assertNonNegativeInteger(x, 'Region x')
  assertNonNegativeInteger(y, 'Region y')
  assertNonNegativeInteger(width, 'Region width')
  assertNonNegativeInteger(height, 'Region height')
  return { x, y, width, height }
}

export function assertRegionShape(region: Region): void {
  assertNonNegativeInteger(region.x, 'Region x')
  assertNonNegativeInteger(region.y, 'Region y')
  assertNonNegativeInteger(region.width, 'Region width')
  assertNonNegativeInteger(region.height, 'Region height')
}

export function assertPointShape(point: Point): void {
  assertNonNegativeInteger(point.x, 'Point x')
  assertNonNegativeInteger(point.y, 'Point y')
}

export function isRegionEmpty(region: Region): boolean {
  assertRegionShape(region)
  return region.width === 0 || region.height === 0
}

export function regionPixelCount(region: Region): number {
  assertRegionShape(region)
  return isRegionEmpty(region) ? 0 : region.width * region.height
}

export function regionByteLength(kind: PixelBufferKind, region: Region): number {
  return regionPixelCount(region) * (kind === 'rgba8' ? 4 : 1)
}

/** Strict bounds check used by every `reject` operation. */
export function assertRegionFits(
  region: Region,
  boundsWidth: number,
  boundsHeight: number,
): void {
  assertRegionShape(region)
  assertNonNegativeInteger(boundsWidth, 'Bounds width')
  assertNonNegativeInteger(boundsHeight, 'Bounds height')
  if (isRegionEmpty(region)) {
    if (region.x > boundsWidth || region.y > boundsHeight) {
      throw new Error('Region origin is outside buffer bounds')
    }
    return
  }
  if (
    region.x + region.width > boundsWidth ||
    region.y + region.height > boundsHeight
  ) {
    throw new Error('Region is outside buffer bounds')
  }
}

/** Explicit clip-to-bounds policy. Returns the canonical empty region when nothing overlaps. */
export function clipRegion(
  region: Region,
  boundsWidth: number,
  boundsHeight: number,
): Region {
  assertRegionShape(region)
  assertNonNegativeInteger(boundsWidth, 'Bounds width')
  assertNonNegativeInteger(boundsHeight, 'Bounds height')
  if (isRegionEmpty(region)) return EMPTY_REGION

  const left = Math.max(region.x, 0)
  const top = Math.max(region.y, 0)
  const right = Math.min(region.x + region.width, boundsWidth)
  const bottom = Math.min(region.y + region.height, boundsHeight)
  if (right <= left || bottom <= top) return EMPTY_REGION
  return createRegion(left, top, right - left, bottom - top)
}

export function intersectRegions(left: Region, right: Region): Region {
  assertRegionShape(left)
  assertRegionShape(right)
  if (isRegionEmpty(left) || isRegionEmpty(right)) return EMPTY_REGION
  const x = Math.max(left.x, right.x)
  const y = Math.max(left.y, right.y)
  const rightEdge = Math.min(left.x + left.width, right.x + right.width)
  const bottomEdge = Math.min(left.y + left.height, right.y + right.height)
  if (rightEdge <= x || bottomEdge <= y) return EMPTY_REGION
  return createRegion(x, y, rightEdge - x, bottomEdge - y)
}

export function containsRegion(outer: Region, inner: Region): boolean {
  assertRegionShape(outer)
  assertRegionShape(inner)
  if (isRegionEmpty(inner)) return true
  if (isRegionEmpty(outer)) return false
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  )
}

export function createIndexedRegionData(
  width: number,
  height: number,
  paletteId: Id,
  fillIndex = 0,
): Indexed8RegionData {
  assertNonNegativeInteger(width, 'Region width')
  assertNonNegativeInteger(height, 'Region height')
  if (!paletteId || paletteId.length === 0) {
    throw new Error('Indexed8 region data requires a palette id')
  }
  if (!Number.isInteger(fillIndex) || fillIndex < 0 || fillIndex > 255) {
    throw new Error(`Region fill index must be an integer in 0..255: ${fillIndex}`)
  }
  const indexes = new Uint8Array(
    regionByteLength('indexed8', createRegion(0, 0, width, height)),
  )
  indexes.fill(fillIndex)
  return { kind: 'indexed8', paletteId, width, height, indexes }
}

export function createRgba8RegionData(width: number, height: number): Rgba8RegionData {
  assertNonNegativeInteger(width, 'Region width')
  assertNonNegativeInteger(height, 'Region height')
  const pixels = new Uint8ClampedArray(
    regionByteLength('rgba8', createRegion(0, 0, width, height)),
  )
  return { kind: 'rgba8', width, height, pixels }
}

export function createEmptyRegionData(
  kind: PixelBufferKind,
  width: number,
  height: number,
  paletteId?: Id,
): RegionData {
  if (kind === 'indexed8') {
    if (paletteId === undefined) {
      throw new Error('Indexed8 region data requires a palette id')
    }
    return createIndexedRegionData(width, height, paletteId)
  }
  return createRgba8RegionData(width, height)
}

export function assertRegionDataShape(data: RegionData, region: Region): void {
  assertRegionShape(region)
  if (data.width !== region.width || data.height !== region.height) {
    throw new Error('Region data dimensions do not match the region')
  }
  const expected = regionByteLength(data.kind, region)
  const actual = data.kind === 'indexed8' ? data.indexes.length : data.pixels.length
  if (actual !== expected) {
    throw new Error(`Expected ${expected} region bytes, received ${actual}`)
  }
  if (data.kind === 'indexed8' && (!data.paletteId || data.paletteId.length === 0)) {
    throw new Error('Indexed8 region data requires a palette id')
  }
}

export function assertRegionDataCompatible(data: RegionData, kind: PixelBufferKind, paletteId: Id | null): void {
  if (data.kind !== kind) {
    throw new Error(`Region data kind ${data.kind} is not compatible with ${kind}`)
  }
  if (kind === 'indexed8' && data.kind === 'indexed8') {
    if (paletteId === null || data.paletteId !== paletteId) {
      throw new Error('Region data palette id does not match the target buffer')
    }
  }
}
