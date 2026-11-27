import {
  assertPixelDimensions,
  clonePixelBuffer,
  createEmptyPixelBuffer,
  pixelBufferEquals,
  type Id,
  type PixelBuffer,
  type PixelBufferKind,
} from '@pxlb/document'
import { assertByteIndex, expectedByteLength } from './shared'

export function createImmutablePixelBuffer(
  kind: 'indexed8',
  width: number,
  height: number,
  paletteId: Id,
): PixelBuffer
export function createImmutablePixelBuffer(
  kind: 'rgba8',
  width: number,
  height: number,
): PixelBuffer
export function createImmutablePixelBuffer(
  kind: PixelBufferKind,
  width: number,
  height: number,
  paletteId?: Id,
): PixelBuffer {
  assertPixelDimensions(width, height)
  if (kind === 'indexed8') {
    if (!paletteId || paletteId.length === 0) {
      throw new Error('Indexed8 buffer requires a palette id')
    }
    return createEmptyPixelBuffer('indexed8', width, height, paletteId)
  }
  return createEmptyPixelBuffer('rgba8', width, height)
}

export function cloneImmutablePixelBuffer(buffer: PixelBuffer): PixelBuffer {
  return clonePixelBuffer(buffer)
}

export function immutableByteLength(buffer: PixelBuffer): number {
  return expectedByteLength(buffer.kind, buffer.width, buffer.height)
}

export function immutableReadByte(buffer: PixelBuffer, index: number): number {
  assertByteIndex(index, immutableByteLength(buffer))
  return buffer.data.byteAt(index)
}

export function immutableEquals(left: PixelBuffer, right: PixelBuffer): boolean {
  return pixelBufferEquals(left, right)
}
