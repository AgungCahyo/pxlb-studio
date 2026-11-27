import { describe, expect, it } from 'vitest'
import { createPalette, type Palette } from '@pxlb/document'
import {
  assertPixelBufferPaletteLink,
  assertWorkingPaletteLink,
  immutableReadPaletteIndex,
  lookupPaletteColor,
  readPaletteIndex,
  resolveIndexedColor,
  resolveIndexedPixel,
  writePaletteIndex,
} from './indexed8'
import {
  commitWorkingBuffer,
  createWorkingPixelBuffer,
} from './working-buffer'

function testPalette(): Palette {
  return createPalette(
    'palette-main',
    ['#ffffff', '#000000', '#ff0000', '#0000ff'],
    true,
  )
}

describe('M1.3.2 Indexed8 semantics', () => {
  it('reads and writes palette indexes through validated pixel indexes', () => {
    const palette = testPalette()
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)

    writePaletteIndex(working, 3, 2, palette)
    expect(readPaletteIndex(working, 3)).toBe(2)
    expect(readPaletteIndex(working, 4)).toBe(0)
  })

  it('rejects invalid palette indexes and pixel indexes', () => {
    const palette = testPalette()
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)

    expect(() => readPaletteIndex(working, 64)).toThrow('Pixel index out of range')
    expect(() => writePaletteIndex(working, 0, 4, palette)).toThrow(
      'Palette index out of range',
    )
    expect(() => writePaletteIndex(working, 0, -1, palette)).toThrow(
      'Palette index out of range',
    )
    expect(() => writePaletteIndex(working, 0, 1.5, palette)).toThrow(
      'Palette index out of range',
    )
  })

  it('looks up palette colors without shifting indexes', () => {
    const palette = testPalette()
    expect(lookupPaletteColor(palette, 0)).toBe('#ffffff')
    expect(lookupPaletteColor(palette, 2)).toBe('#ff0000')
    expect(palette.colors).toEqual([
      '#ffffff',
      '#000000',
      '#ff0000',
      '#0000ff',
    ])
  })

  it('resolves transparency with an explicit engine-level policy', () => {
    const palette = testPalette()
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)

    expect(resolveIndexedColor(palette, 0)).toEqual({
      index: 0,
      color: '#ffffff',
      transparent: true,
    })
    expect(
      resolveIndexedColor(palette, 0, { mode: 'paper-index-0' }),
    ).toEqual({
      index: 0,
      color: '#ffffff',
      transparent: false,
    })
    expect(resolveIndexedColor(palette, 1)).toEqual({
      index: 1,
      color: '#000000',
      transparent: false,
    })

    writePaletteIndex(working, 5, 0, palette)
    expect(resolveIndexedPixel(working, 5, palette).transparent).toBe(true)
  })

  it('validates buffer and palette linkage', () => {
    const palette = testPalette()
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)
    expect(() => assertWorkingPaletteLink(working, palette)).not.toThrow()

    const wrongId = createWorkingPixelBuffer('indexed8', 8, 8, 'other-palette')
    expect(() => assertWorkingPaletteLink(wrongId, palette)).toThrow(
      'does not match',
    )

    const nonIndexed: Palette = { ...palette, indexed: false }
    expect(() => assertWorkingPaletteLink(working, nonIndexed)).toThrow(
      'Palette is not indexed',
    )

    const wrongMax: Palette = { ...palette, maxColors: 255 }
    expect(() => assertWorkingPaletteLink(working, wrongMax)).toThrow(
      'maxColors must be',
    )

    const rgbaWorking = createWorkingPixelBuffer('rgba8', 8, 8)
    expect(() => assertWorkingPaletteLink(rgbaWorking, palette)).toThrow(
      'only valid for indexed8',
    )
  })

  it('reads palette indexes from committed immutable buffers', () => {
    const palette = testPalette()
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)
    writePaletteIndex(working, 9, 3, palette)
    const snapshot = commitWorkingBuffer(working)

    expect(() => assertPixelBufferPaletteLink(snapshot, palette)).not.toThrow()
    expect(immutableReadPaletteIndex(snapshot, 9)).toBe(3)
    expect(resolveIndexedColor(palette, immutableReadPaletteIndex(snapshot, 9))).toEqual({
      index: 3,
      color: '#0000ff',
      transparent: false,
    })
  })
})
