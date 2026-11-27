import {
  assertPaletteIndex,
  type Id,
  type Palette,
  type PixelBuffer,
} from '@pxlb/document'
import { assertWorkingPaletteLink } from './indexed8'
import { assertRgbaColor, type RgbaColor } from './rgba8'
import type { WorkingPixelBuffer } from './working-buffer'
import {
  assertPointShape,
  assertRegionDataCompatible,
  assertRegionDataShape,
  assertRegionFits,
  assertRegionShape,
  clipRegion,
  createIndexedRegionData,
  createRegion,
  createRgba8RegionData,
  EMPTY_REGION,
  isRegionEmpty,
  type CanvasBounds,
  type Point,
  type Region,
  type RegionClipMode,
  type RegionData,
} from './region'

/** Read-only adapter for immutable snapshots and working buffers. */
export interface RegionSource {
  readonly kind: PixelBuffer['kind']
  readonly width: number
  readonly height: number
  readonly paletteId: Id | null
  readByte(index: number): number
}

function sourceFromBuffer(buffer: PixelBuffer): RegionSource {
  return {
    kind: buffer.kind,
    width: buffer.width,
    height: buffer.height,
    paletteId: buffer.kind === 'indexed8' ? buffer.paletteId : null,
    readByte(index: number): number {
      return buffer.data.byteAt(index)
    },
  }
}

function sourceFromWorking(working: WorkingPixelBuffer): RegionSource {
  return {
    kind: working.kind,
    width: working.width,
    height: working.height,
    paletteId: working.paletteId,
    readByte(index: number): number {
      return working.readByte(index)
    },
  }
}

function assertSourcePalette(source: RegionSource): Id {
  if (source.kind !== 'indexed8') {
    throw new Error('Indexed8 region operation requires an indexed8 source')
  }
  if (source.paletteId === null || source.paletteId.length === 0) {
    throw new Error('Indexed8 region source has no palette id')
  }
  return source.paletteId
}

function bytesPerPixel(kind: RegionSource['kind']): number {
  return kind === 'rgba8' ? 4 : 1
}

function resolveRegion(
  region: Region,
  bounds: CanvasBounds,
  mode: RegionClipMode,
): Region {
  assertRegionShape(region)
  if (mode === 'reject') {
    assertRegionFits(region, bounds.width, bounds.height)
    return region
  }
  return clipRegion(region, bounds.width, bounds.height)
}

/** Read a region from an immutable snapshot. `mode` is mandatory: `reject` or `clip`. */
export function readRegionFromBuffer(
  buffer: PixelBuffer,
  region: Region,
  mode: RegionClipMode,
): RegionData {
  return readRegion(sourceFromBuffer(buffer), region, mode)
}

/** Read a region from a working buffer. `mode` is mandatory: `reject` or `clip`. */
export function readRegionFromWorking(
  working: WorkingPixelBuffer,
  region: Region,
  mode: RegionClipMode,
): RegionData {
  return readRegion(sourceFromWorking(working), region, mode)
}

export function readRegion(
  source: RegionSource,
  region: Region,
  mode: RegionClipMode,
): RegionData {
  assertRegionShape(region)
  const effective = resolveRegion(
    region,
    { width: source.width, height: source.height },
    mode,
  )
  const data: RegionData =
    source.kind === 'indexed8'
      ? createIndexedRegionData(
          effective.width,
          effective.height,
          assertSourcePalette(source),
        )
      : createRgba8RegionData(effective.width, effective.height)

  const stride = bytesPerPixel(source.kind)
  for (let row = 0; row < effective.height; row += 1) {
    for (let column = 0; column < effective.width; column += 1) {
      const sourceOffset =
        ((effective.y + row) * source.width + effective.x + column) * stride
      const targetOffset = (row * effective.width + column) * stride
      for (let byte = 0; byte < stride; byte += 1) {
        const value = source.readByte(sourceOffset + byte)
        if (data.kind === 'rgba8') data.pixels[targetOffset + byte] = value
        else data.indexes[targetOffset + byte] = value
      }
    }
  }
  return data
}

/** Write detached region data into a working buffer. Returns the effective region written. */
export function writeRegion(
  working: WorkingPixelBuffer,
  region: Region,
  data: RegionData,
  mode: RegionClipMode,
): Region {
  assertRegionShape(region)
  assertRegionDataShape(data, region)
  assertRegionDataCompatible(data, working.kind, working.paletteId)
  const effective = resolveRegion(
    region,
    { width: working.width, height: working.height },
    mode,
  )

  const stride = bytesPerPixel(working.kind)
  const sourceColumnOffset = effective.x - region.x
  const sourceRowOffset = effective.y - region.y
  for (let row = 0; row < effective.height; row += 1) {
    for (let column = 0; column < effective.width; column += 1) {
      const sourceOffset =
        ((sourceRowOffset + row) * region.width + sourceColumnOffset + column) * stride
      const targetOffset =
        ((effective.y + row) * working.width + effective.x + column) * stride
      for (let byte = 0; byte < stride; byte += 1) {
        const value =
          data.kind === 'rgba8'
            ? data.pixels[sourceOffset + byte]
            : data.indexes[sourceOffset + byte]
        working.writeByte(targetOffset + byte, value ?? 0)
      }
    }
  }
  return effective
}

interface CopyPlan {
  readonly source: Region
  readonly target: Region
}

function planCopy(
  sourceRegion: Region,
  targetRegion: Region,
  sourceBounds: CanvasBounds,
  targetBounds: CanvasBounds,
  mode: RegionClipMode,
): CopyPlan {
  assertRegionShape(sourceRegion)
  assertRegionShape(targetRegion)
  if (
    sourceRegion.width !== targetRegion.width ||
    sourceRegion.height !== targetRegion.height
  ) {
    throw new Error('Copy regions must have the same dimensions')
  }
  if (mode === 'reject') {
    assertRegionFits(sourceRegion, sourceBounds.width, sourceBounds.height)
    assertRegionFits(targetRegion, targetBounds.width, targetBounds.height)
    return { source: sourceRegion, target: targetRegion }
  }

  const clippedSource = clipRegion(
    sourceRegion,
    sourceBounds.width,
    sourceBounds.height,
  )
  const clippedTarget = clipRegion(
    targetRegion,
    targetBounds.width,
    targetBounds.height,
  )
  const width = Math.min(clippedSource.width, clippedTarget.width)
  const height = Math.min(clippedSource.height, clippedTarget.height)
  if (width === 0 || height === 0) return { source: EMPTY_REGION, target: EMPTY_REGION }
  return {
    source: { x: clippedSource.x, y: clippedSource.y, width, height },
    target: { x: clippedTarget.x, y: clippedTarget.y, width, height },
  }
}

function assertSourcesCompatible(source: RegionSource, target: RegionSource): void {
  if (source.kind !== target.kind) {
    throw new Error('Copy source and target representations must match')
  }
  if (source.kind === 'indexed8' && source.paletteId !== target.paletteId) {
    throw new Error('Copy source and target palette ids must match')
  }
}

/**
 * Overlapping copies are safe: the source is first snapshotted into detached
 * region data, then written to the target. Only the region is copied, never the
 * full buffer.
 */
function executeCopy(
  source: RegionSource,
  target: WorkingPixelBuffer,
  plan: CopyPlan,
): Region {
  if (isRegionEmpty(plan.source)) return plan.target
  const data = readRegion(source, plan.source, 'reject')
  writeRegion(target, plan.target, data, 'reject')
  return plan.target
}

export function copyRegionWithinWorking(
  working: WorkingPixelBuffer,
  sourceRegion: Region,
  targetOrigin: Point,
  mode: RegionClipMode,
): Region {
  assertPointShape(targetOrigin)
  const targetRegion = createRegionForCopy(
    targetOrigin.x,
    targetOrigin.y,
    sourceRegion,
  )
  const bounds = { width: working.width, height: working.height }
  const plan = planCopy(sourceRegion, targetRegion, bounds, bounds, mode)
  return executeCopy(sourceFromWorking(working), working, plan)
}

export function copyRegionBetweenWorking(
  sourceWorking: WorkingPixelBuffer,
  sourceRegion: Region,
  targetWorking: WorkingPixelBuffer,
  targetRegion: Region,
  mode: RegionClipMode,
): Region {
  const source = sourceFromWorking(sourceWorking)
  const target = sourceFromWorking(targetWorking)
  assertSourcesCompatible(source, target)
  const plan = planCopy(
    sourceRegion,
    targetRegion,
    { width: source.width, height: source.height },
    { width: target.width, height: target.height },
    mode,
  )
  return executeCopy(source, targetWorking, plan)
}

export function copyRegionFromBufferToWorking(
  sourceBuffer: PixelBuffer,
  sourceRegion: Region,
  targetWorking: WorkingPixelBuffer,
  targetRegion: Region,
  mode: RegionClipMode,
): Region {
  const source = sourceFromBuffer(sourceBuffer)
  const target = sourceFromWorking(targetWorking)
  assertSourcesCompatible(source, target)
  const plan = planCopy(
    sourceRegion,
    targetRegion,
    { width: source.width, height: source.height },
    { width: target.width, height: target.height },
    mode,
  )
  return executeCopy(source, targetWorking, plan)
}

function createRegionForCopy(x: number, y: number, source: Region): Region {
  assertRegionShape(source)
  assertPointShape({ x, y })
  return createRegion(x, y, source.width, source.height)
}

/** Clear an Indexed8 region to an explicitly supplied, validated palette index. */
export function clearIndexedRegion(
  working: WorkingPixelBuffer,
  region: Region,
  paletteIndex: number,
  palette: Palette,
  mode: RegionClipMode,
): Region {
  assertWorkingPaletteLink(working, palette)
  assertPaletteIndex(palette, paletteIndex)
  const effective = resolveRegion(
    region,
    { width: working.width, height: working.height },
    mode,
  )
  for (let row = 0; row < effective.height; row += 1) {
    for (let column = 0; column < effective.width; column += 1) {
      working.writeByte(
        (effective.y + row) * working.width + effective.x + column,
        paletteIndex,
      )
    }
  }
  return effective
}

/** Clear an RGBA8 region to an exact RGBA value; alpha is not normalized. */
export function clearRgbaRegion(
  working: WorkingPixelBuffer,
  region: Region,
  color: RgbaColor,
  mode: RegionClipMode,
): Region {
  if (working.kind !== 'rgba8') {
    throw new Error('clearRgbaRegion requires an rgba8 working buffer')
  }
  assertRgbaColor(color)
  assertRegionShape(region)
  const effective = resolveRegion(
    region,
    { width: working.width, height: working.height },
    mode,
  )
  for (let row = 0; row < effective.height; row += 1) {
    for (let column = 0; column < effective.width; column += 1) {
      const offset =
        ((effective.y + row) * working.width + effective.x + column) * 4
      working.writeByte(offset, color.r)
      working.writeByte(offset + 1, color.g)
      working.writeByte(offset + 2, color.b)
      working.writeByte(offset + 3, color.a)
    }
  }
  return effective
}
