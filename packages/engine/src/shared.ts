import { assertPixelDimensions, type PixelBufferKind } from '@pxlb/document'

export function expectedByteLength(
  kind: PixelBufferKind,
  width: number,
  height: number,
): number {
  assertPixelDimensions(width, height)
  return kind === 'indexed8' ? width * height : width * height * 4
}

export function assertByteIndex(index: number, length: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= length) {
    throw new Error(`Byte index out of range: ${index}`)
  }
}

export function assertByteValue(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new Error(`Byte value must be an integer in 0..255: ${value}`)
  }
}

export function pixelCount(width: number, height: number): number {
  assertPixelDimensions(width, height)
  return width * height
}

export function assertPixelIndex(index: number, width: number, height: number): void {
  const count = pixelCount(width, height)
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new Error(`Pixel index out of range: ${index}`)
  }
}

export function copyBytes(
  values: Uint8Array | Uint8ClampedArray,
  kind: PixelBufferKind,
): Uint8Array | Uint8ClampedArray {
  return kind === 'rgba8' ? new Uint8ClampedArray(values) : new Uint8Array(values)
}
