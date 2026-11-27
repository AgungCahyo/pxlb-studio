import {
  assertPaletteIndex,
  assertPixelDimensions,
  createPalette,
  createPixelBufferFromBytes,
  isValidPaletteColor,
  MAX_PALETTE_COLORS,
  type Id,
  type Indexed8Buffer,
  type Palette,
  type PixelBuffer,
  type Rgba8Buffer,
} from '@pxlb/document'
import { assertPixelBufferPaletteLink } from './indexed8'
import { expectedByteLength } from './shared'
import {
  isTransparentIndexedIndex,
  type IndexedTransparencyPolicy,
} from './transparency'

export type PartialAlphaPolicy = 'treat-as-opaque' | 'map-to-transparent-index'

export interface RgbaQuantizationPolicy {
  readonly partialAlpha: PartialAlphaPolicy
}

export const DEFAULT_RGBA_QUANTIZATION_POLICY: RgbaQuantizationPolicy = Object.freeze({
  partialAlpha: 'treat-as-opaque',
})

export interface Indexed8ConversionResult {
  readonly buffer: Indexed8Buffer
  readonly palette: Palette
  /**
   * Output contract: callers must resolve or install the buffer with this
   * policy. It must match the target layer context (base = paper-index-0,
   * upper = empty-index-0).
   */
  readonly transparencyPolicy: IndexedTransparencyPolicy
}

export interface RgbChannels {
  readonly r: number
  readonly g: number
  readonly b: number
}

function assertConversionBuffer(buffer: PixelBuffer): void {
  assertPixelDimensions(buffer.width, buffer.height)
  const expected = expectedByteLength(buffer.kind, buffer.width, buffer.height)
  if (buffer.data.length !== expected) {
    throw new Error(`Expected ${expected} bytes, received ${buffer.data.length}`)
  }
}

function assertPaletteColors(palette: Palette): void {
  for (const color of palette.colors) {
    if (!isValidPaletteColor(color)) throw new Error(`Invalid palette color: ${color}`)
  }
}

function assertIndexedTransparencyPolicy(policy: IndexedTransparencyPolicy): void {
  if (
    !policy ||
    (policy.mode !== 'empty-index-0' && policy.mode !== 'paper-index-0')
  ) {
    throw new Error('IndexedTransparencyPolicy must be empty-index-0 or paper-index-0')
  }
}

function assertPaletteId(paletteId: Id): void {
  if (typeof paletteId !== 'string' || paletteId.length === 0) {
    throw new Error('Conversion requires a non-empty palette id')
  }
}

function assertQuantizationPolicy(policy: RgbaQuantizationPolicy): void {
  if (
    !policy ||
    (policy.partialAlpha !== 'treat-as-opaque' &&
      policy.partialAlpha !== 'map-to-transparent-index')
  ) {
    throw new Error(
      'partialAlpha must be treat-as-opaque or map-to-transparent-index',
    )
  }
}

export function parsePaletteColor(color: string): RgbChannels {
  if (!isValidPaletteColor(color)) throw new Error(`Invalid palette color: ${color}`)
  return {
    r: Number.parseInt(color.slice(1, 3), 16),
    g: Number.parseInt(color.slice(3, 5), 16),
    b: Number.parseInt(color.slice(5, 7), 16),
  }
}

export function toHexColor(channels: RgbChannels): string {
  const hex = (value: number): string => value.toString(16).padStart(2, '0')
  return `#${hex(channels.r)}${hex(channels.g)}${hex(channels.b)}`
}

function colorKey(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b
}

function squaredDistance(
  left: RgbChannels,
  right: RgbChannels,
): number {
  const dr = left.r - right.r
  const dg = left.g - right.g
  const db = left.b - right.b
  return dr * dr + dg * dg + db * db
}

/** Lowest palette index wins when two colors are equally close. */
function nearestOpaqueColorIndex(
  colors: readonly RgbChannels[],
  target: RgbChannels,
): number {
  let bestIndex = -1
  let bestDistance = Number.POSITIVE_INFINITY
  for (let index = 1; index < colors.length; index += 1) {
    const color = colors[index]
    if (color === undefined) continue
    const distance = squaredDistance(color, target)
    if (distance < bestDistance) {
      bestDistance = distance
      bestIndex = index
    }
  }
  if (bestIndex < 0) throw new Error('No opaque palette color is available')
  return bestIndex
}

/**
 * Convert an immutable Indexed8 buffer to a detached RGBA8 buffer.
 * The caller must supply the transparency policy for the layer context.
 */
export function convertIndexed8ToRgba8(
  buffer: PixelBuffer,
  palette: Palette,
  policy: IndexedTransparencyPolicy,
): Rgba8Buffer {
  if (buffer.kind !== 'indexed8') {
    throw new Error('convertIndexed8ToRgba8 requires an indexed8 buffer')
  }
  assertConversionBuffer(buffer)
  assertPixelBufferPaletteLink(buffer, palette)
  assertPaletteColors(palette)
  assertIndexedTransparencyPolicy(policy)

  // Parsed once per palette entry so per-pixel conversion does not reparse hex.
  const paletteChannels = palette.colors.map(parsePaletteColor)
  const bytes = new Uint8Array(buffer.width * buffer.height * 4)
  for (let pixel = 0; pixel < buffer.width * buffer.height; pixel += 1) {
    const index = buffer.data.byteAt(pixel)
    assertPaletteIndex(palette, index)
    const channels = paletteChannels[index]
    if (channels === undefined) throw new Error(`Palette color missing at index ${index}`)
    const offset = pixel * 4
    bytes[offset] = channels.r
    bytes[offset + 1] = channels.g
    bytes[offset + 2] = channels.b
    bytes[offset + 3] = isTransparentIndexedIndex(index, policy) ? 0 : 255
  }
  return createPixelBufferFromBytes('rgba8', buffer.width, buffer.height, bytes)
}

/**
 * Quantize an immutable RGBA8 buffer into a detached Indexed8 buffer and a new palette.
 * This conversion is lossy for partial alpha and for more than 255 distinct RGB colors.
 */
export function convertRgba8ToIndexed8(
  buffer: PixelBuffer,
  paletteId: Id,
  policy: RgbaQuantizationPolicy,
  transparencyPolicy: IndexedTransparencyPolicy,
): Indexed8ConversionResult {
  if (buffer.kind !== 'rgba8') {
    throw new Error('convertRgba8ToIndexed8 requires an rgba8 buffer')
  }
  assertConversionBuffer(buffer)
  assertPaletteId(paletteId)
  assertQuantizationPolicy(policy)
  assertIndexedTransparencyPolicy(transparencyPolicy)

  const colors: string[] = ['#000000']
  const opaqueChannels: RgbChannels[] = [{ r: 0, g: 0, b: 0 }]
  const keyToIndex = new Map<number, number>()
  const bytes = new Uint8Array(buffer.width * buffer.height)

  for (let pixel = 0; pixel < buffer.width * buffer.height; pixel += 1) {
    const offset = pixel * 4
    const r = buffer.data.byteAt(offset)
    const g = buffer.data.byteAt(offset + 1)
    const b = buffer.data.byteAt(offset + 2)
    const a = buffer.data.byteAt(offset + 3)

    if (a < 255) {
      if (transparencyPolicy.mode === 'paper-index-0') {
        throw new Error(
          'paper-index-0 cannot represent transparent or partial-alpha pixels; ' +
            'use empty-index-0 for layers with transparency',
        )
      }
      if (a === 0 || policy.partialAlpha === 'map-to-transparent-index') {
        bytes[pixel] = 0
        continue
      }
    }

    const key = colorKey(r, g, b)
    let index = keyToIndex.get(key)
    if (index === undefined) {
      if (colors.length < MAX_PALETTE_COLORS) {
        index = colors.length
        colors.push(toHexColor({ r, g, b }))
        opaqueChannels.push({ r, g, b })
      } else {
        index = nearestOpaqueColorIndex(opaqueChannels, { r, g, b })
      }
      keyToIndex.set(key, index)
    }
    bytes[pixel] = index
  }

  const palette = createPalette(paletteId, colors, true)
  return {
    buffer: createPixelBufferFromBytes(
      'indexed8',
      buffer.width,
      buffer.height,
      paletteId,
      bytes,
    ),
    palette,
    transparencyPolicy:
      transparencyPolicy.mode === 'empty-index-0'
        ? Object.freeze({ mode: 'empty-index-0' })
        : Object.freeze({ mode: 'paper-index-0' }),
  }
}
