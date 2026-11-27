import { describe, expect, it } from 'vitest'
import type { PixelBuffer } from '@pxlb/document'
import { createPixelBufferFromBytes } from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  createWorkingPixelBuffer,
} from './working-buffer'
import {
  assertRgbaColor,
  immutableReadRgbaPixel,
  isOpaqueRgba,
  isTransparentRgba,
  OPAQUE_WHITE_RGBA,
  readRgbaPixel,
  rgbaEquals,
  TRANSPARENT_RGBA,
  writeRgbaPixel,
} from './rgba8'

function rgbaSnapshot(bytes: Uint8Array): PixelBuffer {
  return createPixelBufferFromBytes('rgba8', 8, 8, bytes)
}

describe('M1.3.2 RGBA8 semantics', () => {
  it('writes and reads exact channel bytes including partial alpha', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    const color = Object.freeze({ r: 12, g: 34, b: 56, a: 78 })

    writeRgbaPixel(working, 7, color)

    expect(readRgbaPixel(working, 7)).toEqual(color)
    expect(readRgbaPixel(working, 6)).toEqual(TRANSPARENT_RGBA)
    expect(isTransparentRgba(color)).toBe(false)
    expect(isOpaqueRgba(color)).toBe(false)
  })

  it('does not clamp, normalize, or premultiply alpha', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    const color = Object.freeze({ r: 255, g: 1, b: 128, a: 1 })

    writeRgbaPixel(working, 0, color)
    const read = readRgbaPixel(working, 0)

    expect(read).toEqual(color)
    expect(read.a).toBe(1)
    expect(read.r).toBe(255)
  })

  it('treats alpha 0 as transparent and 255 as opaque', () => {
    expect(isTransparentRgba(TRANSPARENT_RGBA)).toBe(true)
    expect(isOpaqueRgba(OPAQUE_WHITE_RGBA)).toBe(true)
    expect(rgbaEquals(TRANSPARENT_RGBA, { r: 0, g: 0, b: 0, a: 0 })).toBe(true)
    expect(rgbaEquals(TRANSPARENT_RGBA, OPAQUE_WHITE_RGBA)).toBe(false)
  })

  it('rejects invalid channels and out-of-range pixel indexes', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)

    expect(() => assertRgbaColor({ r: 256, g: 0, b: 0, a: 0 })).toThrow(
      'RGBA channel r',
    )
    expect(() => assertRgbaColor({ r: 0, g: -1, b: 0, a: 0 })).toThrow(
      'RGBA channel g',
    )
    expect(() => assertRgbaColor({ r: 0, g: 0, b: 1.5, a: 0 })).toThrow(
      'RGBA channel b',
    )
    expect(() => assertRgbaColor({ r: 0, g: 0, b: 0, a: 256 })).toThrow(
      'RGBA channel a',
    )
    expect(() => writeRgbaPixel(working, 0, { r: 0, g: 0, b: 0, a: 1.2 })).toThrow(
      'RGBA channel a',
    )
    expect(() => writeRgbaPixel(working, 64, TRANSPARENT_RGBA)).toThrow(
      'Pixel index out of range',
    )
    expect(() => readRgbaPixel(working, -1)).toThrow('Pixel index out of range')
  })

  it('rejects RGBA operations on indexed8 working buffers', () => {
    const working = createWorkingPixelBuffer('indexed8', 8, 8, 'palette-main')
    expect(() => readRgbaPixel(working, 0)).toThrow('requires an rgba8')
    expect(() => writeRgbaPixel(working, 0, TRANSPARENT_RGBA)).toThrow(
      'requires an rgba8',
    )
  })

  it('reads RGBA pixels from committed immutable buffers', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    writeRgbaPixel(working, 10, { r: 200, g: 100, b: 50, a: 77 })
    const snapshot = commitWorkingBuffer(working)

    expect(immutableReadRgbaPixel(snapshot, 10)).toEqual({
      r: 200,
      g: 100,
      b: 50,
      a: 77,
    })
    expect(immutableReadRgbaPixel(snapshot, 11)).toEqual(TRANSPARENT_RGBA)
  })

  it('reads immutable RGBA snapshots created from arbitrary bytes', () => {
    const bytes = new Uint8Array(8 * 8 * 4)
    bytes[4] = 9
    bytes[7] = 3
    const snapshot = rgbaSnapshot(bytes)

    expect(immutableReadRgbaPixel(snapshot, 1)).toEqual({
      r: 9,
      g: 0,
      b: 0,
      a: 3,
    })
    expect(() => immutableReadRgbaPixel(snapshot, 64)).toThrow(
      'Pixel index out of range',
    )
  })

  it('does not alias a working buffer with the snapshot it was created from', () => {
    const snapshot = rgbaSnapshot(new Uint8Array(8 * 8 * 4))
    const working = createWorkingFromImmutable(snapshot)

    writeRgbaPixel(working, 2, { r: 1, g: 2, b: 3, a: 4 })

    expect(immutableReadRgbaPixel(snapshot, 2)).toEqual(TRANSPARENT_RGBA)
    expect(readRgbaPixel(working, 2)).toEqual({ r: 1, g: 2, b: 3, a: 4 })
  })
})
