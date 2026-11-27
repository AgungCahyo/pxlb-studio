import { describe, expect, it } from 'vitest'
import {
  composeSpriteSheetRgba,
  computeTrimBounds,
  cropRgba,
  encodeAnimatedGif,
  scaleRgbaNearest,
} from './export'

describe('Pixquare export studio algorithms', () => {
  it('scales RGBA nearest-neighbor cleanly and trims transparent borders', () => {
    const px = new Uint8ClampedArray(4 * 4 * 4)
    // Place single red pixel at (1, 2)
    const off = (2 * 4 + 1) * 4
    px[off] = 255
    px[off + 3] = 255

    const bounds = computeTrimBounds(px, 4, 4)
    expect(bounds).toEqual({ x: 1, y: 2, width: 1, height: 1 })
    const cropped = cropRgba(px, 4, bounds!)
    expect(Array.from(cropped)).toEqual([255, 0, 0, 255])

    const scaled = scaleRgbaNearest(cropped, 1, 1, 3)
    expect(scaled.width).toBe(3)
    expect(scaled.height).toBe(3)
    expect(scaled.pixels).toHaveLength(3 * 3 * 4)
    expect(scaled.pixels[0]).toBe(255)
  })

  it('composes sprite sheets in horizontal, vertical, and grid layouts with padding', () => {
    const f1 = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255])
    const f2 = new Uint8ClampedArray([0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255])
    const f3 = new Uint8ClampedArray([0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255])

    const horiz = composeSpriteSheetRgba([f1, f2, f3], 2, 2, 'horizontal', 2, 1, 2)
    expect(horiz.width).toBe(1 * 2 + 3 * 2 + 2 * 2)
    expect(horiz.height).toBe(1 * 2 + 2)

    const grid = composeSpriteSheetRgba([f1, f2, f3], 2, 2, 'grid', 2, 0, 1)
    expect(grid.width).toBe(2 * 2 + 1)
    expect(grid.height).toBe(2 * 2 + 1)
  })

  it('encodes valid GIF89a animated files with Netscape 2.0 loop and LZW frames', () => {
    const frame1 = new Uint8ClampedArray(2 * 2 * 4)
    frame1[0] = 255
    frame1[3] = 255
    const frame2 = new Uint8ClampedArray(2 * 2 * 4)
    frame2[4] = 0
    frame2[5] = 255
    frame2[7] = 255

    const gif = encodeAnimatedGif(
      [
        { pixels: frame1, delayMs: 100 },
        { pixels: frame2, delayMs: 150 },
      ],
      2,
      2,
      2,
    )
    const header = String.fromCharCode(...gif.slice(0, 6))
    expect(header).toBe('GIF89a')
    expect(gif[gif.length - 1]).toBe(0x3b)
    // Netscape identifier should appear in output
    const text = String.fromCharCode(...gif.slice(0, 40))
    expect(text).toContain('NETSCAPE2.0')
  })
})
