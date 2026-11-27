import { immutableReadByte } from './immutable-buffer'
import { assertPixelIndex } from './shared'
import type { PixelBuffer } from '@pxlb/document'
import type { WorkingPixelBuffer } from './working-buffer'

export interface RgbaColor {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

export const TRANSPARENT_RGBA: RgbaColor = Object.freeze({ r: 0, g: 0, b: 0, a: 0 })
export const OPAQUE_WHITE_RGBA: RgbaColor = Object.freeze({
  r: 255,
  g: 255,
  b: 255,
  a: 255,
})

function assertRgbaChannel(name: string, value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new Error(`RGBA channel ${name} must be an integer in 0..255: ${value}`)
  }
}

export function assertRgbaColor(color: RgbaColor): void {
  assertRgbaChannel('r', color.r)
  assertRgbaChannel('g', color.g)
  assertRgbaChannel('b', color.b)
  assertRgbaChannel('a', color.a)
}

export function isTransparentRgba(color: RgbaColor): boolean {
  return color.a === 0
}

export function isOpaqueRgba(color: RgbaColor): boolean {
  return color.a === 255
}

export function rgbaEquals(left: RgbaColor, right: RgbaColor): boolean {
  return (
    left.r === right.r &&
    left.g === right.g &&
    left.b === right.b &&
    left.a === right.a
  )
}

export function readRgbaPixel(
  working: WorkingPixelBuffer,
  pixelIndex: number,
): RgbaColor {
  if (working.kind !== 'rgba8') {
    throw new Error('readRgbaPixel requires an rgba8 working buffer')
  }
  assertPixelIndex(pixelIndex, working.width, working.height)
  const offset = pixelIndex * 4
  return {
    r: working.readByte(offset),
    g: working.readByte(offset + 1),
    b: working.readByte(offset + 2),
    a: working.readByte(offset + 3),
  }
}

export function writeRgbaPixel(
  working: WorkingPixelBuffer,
  pixelIndex: number,
  color: RgbaColor,
): void {
  if (working.kind !== 'rgba8') {
    throw new Error('writeRgbaPixel requires an rgba8 working buffer')
  }
  assertPixelIndex(pixelIndex, working.width, working.height)
  assertRgbaColor(color)
  const offset = pixelIndex * 4
  working.writeByte(offset, color.r)
  working.writeByte(offset + 1, color.g)
  working.writeByte(offset + 2, color.b)
  working.writeByte(offset + 3, color.a)
}

export function immutableReadRgbaPixel(
  buffer: PixelBuffer,
  pixelIndex: number,
): RgbaColor {
  if (buffer.kind !== 'rgba8') {
    throw new Error('immutableReadRgbaPixel requires an rgba8 buffer')
  }
  assertPixelIndex(pixelIndex, buffer.width, buffer.height)
  const offset = pixelIndex * 4
  return {
    r: immutableReadByte(buffer, offset),
    g: immutableReadByte(buffer, offset + 1),
    b: immutableReadByte(buffer, offset + 2),
    a: immutableReadByte(buffer, offset + 3),
  }
}
