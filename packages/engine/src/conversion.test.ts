import { describe, expect, it } from 'vitest'
import {
  createDocument,
  createPalette,
  createPixelBufferFromBytes,
  findCel,
  type Indexed8Buffer,
  type Palette,
  type PixelBuffer,
  type Rgba8Buffer,
} from '@pxlb/document'
import {
  DEFAULT_RGBA_QUANTIZATION_POLICY,
  convertIndexed8ToRgba8,
  convertRgba8ToIndexed8,
  parsePaletteColor,
  toHexColor,
  type RgbaQuantizationPolicy,
} from './conversion'
import type { IndexedTransparencyPolicy } from './transparency'
import { immutableReadRgbaPixel, writeRgbaPixel } from './rgba8'
import { immutableReadPaletteIndex, writePaletteIndex } from './indexed8'
import {
  clearRgbaRegion,
  readRegionFromBuffer,
} from './region-operations'
import { createRegion } from './region'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
} from './working-buffer'

const EMPTY_POLICY: IndexedTransparencyPolicy = { mode: 'empty-index-0' }
const PAPER_POLICY: IndexedTransparencyPolicy = { mode: 'paper-index-0' }

function indexedSource(
  paletteId: string,
  colors: readonly string[],
  indexes: readonly number[],
  width = 8,
  height = 8,
): { buffer: Indexed8Buffer; palette: Palette } {
  const bytes = new Uint8Array(width * height)
  for (let index = 0; index < indexes.length; index += 1) {
    bytes[index] = indexes[index] ?? 0
  }
  return {
    buffer: createPixelBufferFromBytes('indexed8', width, height, paletteId, bytes),
    palette: createPalette(paletteId, colors, true),
  }
}

function rgbaSource(
  width: number,
  height: number,
  pixels: readonly (readonly [number, number, number, number])[],
): Rgba8Buffer {
  const bytes = new Uint8Array(width * height * 4)
  for (let index = 0; index < pixels.length; index += 1) {
    const pixel = pixels[index]
    if (pixel === undefined) continue
    const offset = index * 4
    bytes[offset] = pixel[0]
    bytes[offset + 1] = pixel[1]
    bytes[offset + 2] = pixel[2]
    bytes[offset + 3] = pixel[3]
  }
  return createPixelBufferFromBytes('rgba8', width, height, bytes)
}

function bytesOf(buffer: PixelBuffer): Uint8Array {
  return buffer.data.toUint8Array()
}

describe('M1.3.4 Indexed8 to RGBA8 conversion', () => {
  it('preserves palette RGB and applies the explicit transparency policy', () => {
    const { buffer, palette } = indexedSource(
      'palette-c1',
      ['#112233', '#aabbcc', '#010203'],
      [0, 1, 2],
    )
    const before = [...palette.colors]

    const empty = convertIndexed8ToRgba8(buffer, palette, { mode: 'empty-index-0' })
    expect(immutableReadRgbaPixel(empty, 0)).toEqual({ r: 17, g: 34, b: 51, a: 0 })
    expect(immutableReadRgbaPixel(empty, 1)).toEqual({
      r: 170,
      g: 187,
      b: 204,
      a: 255,
    })
    expect(immutableReadRgbaPixel(empty, 2)).toEqual({ r: 1, g: 2, b: 3, a: 255 })

    const paper = convertIndexed8ToRgba8(buffer, palette, { mode: 'paper-index-0' })
    expect(immutableReadRgbaPixel(paper, 0)).toEqual({
      r: 17,
      g: 34,
      b: 51,
      a: 255,
    })
    expect([...palette.colors]).toEqual(before)
  })

  it('converts a full 256-color palette without changing the palette', () => {
    const colors = Array.from({ length: 256 }, (_, index) =>
      toHexColor({ r: index, g: 255 - index, b: index % 16 }),
    )
    const { buffer, palette } = indexedSource('palette-c5', colors, [255, 0, 128])
    expect(palette.colors.length).toBe(256)

    const converted = convertIndexed8ToRgba8(buffer, palette, {
      mode: 'paper-index-0',
    })
    expect(immutableReadRgbaPixel(converted, 0)).toEqual({
      r: 255,
      g: 0,
      b: 15,
      a: 255,
    })
    expect(immutableReadRgbaPixel(converted, 1)).toEqual({
      r: 0,
      g: 255,
      b: 0,
      a: 255,
    })
    expect(immutableReadRgbaPixel(converted, 2)).toEqual({
      r: 128,
      g: 127,
      b: 0,
      a: 255,
    })
    expect(palette.colors.length).toBe(256)
    expect(immutableReadPaletteIndex(buffer, 0)).toBe(255)
  })

  it('validates representation, palette link, policy, and palette indexes', () => {
    const { buffer, palette } = indexedSource(
      'palette-c2',
      ['#ffffff', '#000000'],
      [0, 1],
    )

    expect(() =>
      convertIndexed8ToRgba8(buffer, palette, {
        mode: 'unknown',
      } as unknown as IndexedTransparencyPolicy),
    ).toThrow('IndexedTransparencyPolicy')
    expect(() =>
      convertIndexed8ToRgba8(buffer, createPalette('other', ['#ffffff'], true), {
        mode: 'empty-index-0',
      }),
    ).toThrow('does not match')
    expect(() =>
      convertIndexed8ToRgba8(
        buffer,
        { ...palette, colors: ['not-a-color', '#000000'] },
        { mode: 'empty-index-0' },
      ),
    ).toThrow('Invalid palette color')

    const outOfRange = indexedSource('palette-c2', ['#ffffff', '#000000'], [2]).buffer
    expect(() =>
      convertIndexed8ToRgba8(outOfRange, palette, { mode: 'empty-index-0' }),
    ).toThrow('Palette index out of range')

    const wrongKind = rgbaSource(8, 8, [[0, 0, 0, 255]])
    expect(() =>
      convertIndexed8ToRgba8(wrongKind, palette, { mode: 'empty-index-0' }),
    ).toThrow('requires an indexed8 buffer')
  })

  it('rejects mismatched byte length and dimensions', () => {
    const { palette } = indexedSource('palette-c3', ['#ffffff'], [0])
    const malformed = {
      kind: 'indexed8',
      width: 8,
      height: 8,
      paletteId: 'palette-c3',
      data: {
        length: 4,
        byteAt: () => 0,
        toUint8Array: () => new Uint8Array(4),
      },
    } as unknown as PixelBuffer
    expect(() =>
      convertIndexed8ToRgba8(malformed, palette, { mode: 'empty-index-0' }),
    ).toThrow('Expected 64 bytes, received 4')

    const badDimensions = {
      ...malformed,
      width: 7,
    } as unknown as PixelBuffer
    expect(() =>
      convertIndexed8ToRgba8(badDimensions, palette, { mode: 'empty-index-0' }),
    ).toThrow('Canvas dimensions must be')
  })

  it('returns detached output and leaves the source untouched', () => {
    const { buffer, palette } = indexedSource(
      'palette-c4',
      ['#ffffff', '#000000', '#ff0000'],
      [0, 1],
    )
    const converted = convertIndexed8ToRgba8(buffer, palette, {
      mode: 'empty-index-0',
    })
    const originalPixel = immutableReadRgbaPixel(converted, 1)

    const workingOutput = createWorkingFromImmutable(converted)
    writeRgbaPixel(workingOutput, 1, { r: 9, g: 9, b: 9, a: 9 })
    const committedOutput = commitWorkingBuffer(workingOutput)

    expect(immutableReadRgbaPixel(converted, 1)).toEqual(originalPixel)
    expect(immutableReadRgbaPixel(committedOutput, 1)).toEqual({ r: 9, g: 9, b: 9, a: 9 })

    const workingSource = createWorkingFromImmutable(buffer)
    writePaletteIndex(workingSource, 1, 2, palette)
    expect(immutableReadRgbaPixel(converted, 1)).toEqual(originalPixel)
    expect(immutableReadPaletteIndex(buffer, 1)).toBe(1)
  })
})

describe('M1.3.4 RGBA8 to Indexed8 conversion', () => {
  it('quantizes few colors deterministically with empty-index-0', () => {
    const source = rgbaSource(8, 8, [
      [1, 2, 3, 0],
      [10, 20, 30, 255],
      [40, 50, 60, 255],
      [10, 20, 30, 255],
    ])
    const first = convertRgba8ToIndexed8(
      source,
      'palette-q1',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      EMPTY_POLICY,
    )
    const second = convertRgba8ToIndexed8(
      source,
      'palette-q1',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      EMPTY_POLICY,
    )

    expect(first.palette.colors).toEqual(['#000000', '#0a141e', '#28323c'])
    expect(first.palette.maxColors).toBe(256)
    expect(immutableReadPaletteIndex(first.buffer, 0)).toBe(0)
    expect(immutableReadPaletteIndex(first.buffer, 1)).toBe(1)
    expect(immutableReadPaletteIndex(first.buffer, 2)).toBe(2)
    expect(immutableReadPaletteIndex(first.buffer, 3)).toBe(1)
    expect(first.palette.colors).toEqual(second.palette.colors)
    expect(bytesOf(first.buffer)).toEqual(bytesOf(second.buffer))
  })

  it('handles alpha 0, 1..254, and 255 under both partial-alpha policies', () => {
    const source = rgbaSource(8, 8, [
      [7, 8, 9, 0],
      [7, 8, 9, 1],
      [7, 8, 9, 128],
      [7, 8, 9, 254],
      [7, 8, 9, 255],
    ])

    const opaque = convertRgba8ToIndexed8(
      source,
      'palette-q2',
      { partialAlpha: 'treat-as-opaque' },
      EMPTY_POLICY,
    )
    expect(immutableReadPaletteIndex(opaque.buffer, 0)).toBe(0)
    expect(immutableReadPaletteIndex(opaque.buffer, 1)).toBe(1)
    expect(immutableReadPaletteIndex(opaque.buffer, 2)).toBe(1)
    expect(immutableReadPaletteIndex(opaque.buffer, 3)).toBe(1)
    expect(immutableReadPaletteIndex(opaque.buffer, 4)).toBe(1)
    expect(opaque.palette.colors).toEqual(['#000000', '#070809'])

    const transparent = convertRgba8ToIndexed8(
      source,
      'palette-q2',
      { partialAlpha: 'map-to-transparent-index' },
      EMPTY_POLICY,
    )
    expect(immutableReadPaletteIndex(transparent.buffer, 0)).toBe(0)
    expect(immutableReadPaletteIndex(transparent.buffer, 1)).toBe(0)
    expect(immutableReadPaletteIndex(transparent.buffer, 2)).toBe(0)
    expect(immutableReadPaletteIndex(transparent.buffer, 3)).toBe(0)
    expect(immutableReadPaletteIndex(transparent.buffer, 4)).toBe(1)
    expect(transparent.palette.colors).toEqual(['#000000', '#070809'])
  })

  it('preserves transparent RGBA pixels for an upper layer with empty-index-0', () => {
    const source = rgbaSource(8, 8, [
      [7, 8, 9, 0],
      [7, 8, 9, 255],
    ])
    const result = convertRgba8ToIndexed8(
      source,
      'palette-upper',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      EMPTY_POLICY,
    )

    expect(result.transparencyPolicy).toEqual({ mode: 'empty-index-0' })
    expect(immutableReadPaletteIndex(result.buffer, 0)).toBe(0)
    expect(immutableReadPaletteIndex(result.buffer, 1)).toBe(1)
    expect(result.palette.colors[0]).toBe('#000000')

    const resolved = convertIndexed8ToRgba8(
      result.buffer,
      result.palette,
      result.transparencyPolicy,
    )
    expect(immutableReadRgbaPixel(resolved, 0)).toEqual({ r: 0, g: 0, b: 0, a: 0 })
    expect(immutableReadRgbaPixel(resolved, 1)).toEqual({ r: 7, g: 8, b: 9, a: 255 })
  })

  it('supports an opaque base-layer result with paper-index-0', () => {
    const pixels: [number, number, number, number][] = []
    for (let pixel = 0; pixel < 64; pixel += 1) {
      pixels.push(pixel % 2 === 0 ? [10, 20, 30, 255] : [40, 50, 60, 255])
    }
    const source = rgbaSource(8, 8, pixels)
    const result = convertRgba8ToIndexed8(
      source,
      'palette-base',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      PAPER_POLICY,
    )

    expect(result.transparencyPolicy).toEqual({ mode: 'paper-index-0' })
    expect(result.palette.colors[0]).toBe('#000000')
    expect(immutableReadPaletteIndex(result.buffer, 0)).toBe(1)
    expect(immutableReadPaletteIndex(result.buffer, 1)).toBe(2)

    const resolved = convertIndexed8ToRgba8(
      result.buffer,
      result.palette,
      result.transparencyPolicy,
    )
    expect(immutableReadRgbaPixel(resolved, 0)).toEqual({ r: 10, g: 20, b: 30, a: 255 })
    expect(immutableReadRgbaPixel(resolved, 1)).toEqual({ r: 40, g: 50, b: 60, a: 255 })
  })

  it('rejects transparent and partial-alpha pixels for paper-index-0', () => {
    const transparent = rgbaSource(8, 8, [[1, 2, 3, 0]])
    expect(() =>
      convertRgba8ToIndexed8(
        transparent,
        'palette-base-reject',
        DEFAULT_RGBA_QUANTIZATION_POLICY,
        PAPER_POLICY,
      ),
    ).toThrow('paper-index-0 cannot represent transparent')

    const partial = rgbaSource(8, 8, [[1, 2, 3, 128]])
    expect(() =>
      convertRgba8ToIndexed8(
        partial,
        'palette-base-reject',
        { partialAlpha: 'treat-as-opaque' },
        PAPER_POLICY,
      ),
    ).toThrow('paper-index-0 cannot represent transparent')
  })

  it('round-trips transparency through upper-layer conversion', () => {
    const source = indexedSource(
      'palette-round-upper',
      ['#112233', '#445566'],
      [0, 1],
    )
    const rgba = convertIndexed8ToRgba8(
      source.buffer,
      source.palette,
      EMPTY_POLICY,
    )
    expect(immutableReadRgbaPixel(rgba, 0).a).toBe(0)
    expect(immutableReadRgbaPixel(rgba, 1).a).toBe(255)

    const result = convertRgba8ToIndexed8(
      rgba,
      'palette-round-upper-out',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      EMPTY_POLICY,
    )
    expect(result.transparencyPolicy).toEqual({ mode: 'empty-index-0' })
    expect(immutableReadPaletteIndex(result.buffer, 0)).toBe(0)
    expect(immutableReadPaletteIndex(result.buffer, 1)).toBe(1)
    expect(result.palette.colors[1]).toBe('#445566')

    const resolved = convertIndexed8ToRgba8(
      result.buffer,
      result.palette,
      result.transparencyPolicy,
    )
    expect(immutableReadRgbaPixel(resolved, 0).a).toBe(0)
    expect(immutableReadRgbaPixel(resolved, 1)).toEqual({
      r: 68,
      g: 85,
      b: 102,
      a: 255,
    })
  })

  it('round-trips opaque base-layer content with paper-index-0', () => {
    const source = indexedSource(
      'palette-round-base',
      ['#112233', '#445566'],
      [0, 1],
    )
    const rgba = convertIndexed8ToRgba8(
      source.buffer,
      source.palette,
      PAPER_POLICY,
    )
    expect(immutableReadRgbaPixel(rgba, 0).a).toBe(255)

    const result = convertRgba8ToIndexed8(
      rgba,
      'palette-round-base-out',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      PAPER_POLICY,
    )
    expect(result.transparencyPolicy).toEqual({ mode: 'paper-index-0' })
    const resolved = convertIndexed8ToRgba8(
      result.buffer,
      result.palette,
      result.transparencyPolicy,
    )
    expect(immutableReadRgbaPixel(resolved, 0)).toEqual({
      r: 17,
      g: 34,
      b: 51,
      a: 255,
    })
    expect(immutableReadRgbaPixel(resolved, 1)).toEqual({
      r: 68,
      g: 85,
      b: 102,
      a: 255,
    })
  })

  it('caps the palette at 256 colors and maps overflow to the nearest color', () => {
    const width = 16
    const height = 20
    const pixels: [number, number, number, number][] = []
    for (let index = 0; index < 320; index += 1) {
      pixels.push([index % 256, Math.floor(index / 256), 2, 255])
    }
    const source = rgbaSource(width, height, pixels)
    const result = convertRgba8ToIndexed8(
      source,
      'palette-q3',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      EMPTY_POLICY,
    )

    expect(result.palette.colors.length).toBe(256)
    expect(result.palette.colors[1]).toBe('#000002')
    expect(result.palette.colors[255]).toBe('#fe0002')
    expect(immutableReadPaletteIndex(result.buffer, 0)).toBe(1)
    expect(immutableReadPaletteIndex(result.buffer, 254)).toBe(255)
    expect(immutableReadPaletteIndex(result.buffer, 255)).toBe(255)

    const repeat = convertRgba8ToIndexed8(
      source,
      'palette-q3',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      EMPTY_POLICY,
    )
    expect(repeat.palette.colors).toEqual(result.palette.colors)
    expect(bytesOf(repeat.buffer)).toEqual(bytesOf(result.buffer))
  })

  it('validates representation, palette id, policy, byte length, and dimensions', () => {
    const source = rgbaSource(8, 8, [[1, 2, 3, 255]])
    const indexed = indexedSource('palette-q4', ['#000000'], [0]).buffer

    expect(() =>
      convertRgba8ToIndexed8(
        indexed,
        'palette-q4',
        DEFAULT_RGBA_QUANTIZATION_POLICY,
        EMPTY_POLICY,
      ),
    ).toThrow('requires an rgba8 buffer')
    expect(() =>
      convertRgba8ToIndexed8(
        source,
        '',
        DEFAULT_RGBA_QUANTIZATION_POLICY,
        EMPTY_POLICY,
      ),
    ).toThrow('non-empty palette id')
    expect(() =>
      convertRgba8ToIndexed8(
        source,
        'palette-q4',
        { partialAlpha: 'unknown' } as unknown as RgbaQuantizationPolicy,
        EMPTY_POLICY,
      ),
    ).toThrow('partialAlpha must be')
    expect(() =>
      convertRgba8ToIndexed8(
        source,
        'palette-q4',
        DEFAULT_RGBA_QUANTIZATION_POLICY,
        { mode: 'unknown' } as unknown as IndexedTransparencyPolicy,
      ),
    ).toThrow('IndexedTransparencyPolicy')

    const malformed = {
      kind: 'rgba8',
      width: 8,
      height: 8,
      data: {
        length: 4,
        byteAt: () => 0,
        toUint8Array: () => new Uint8Array(4),
      },
    } as unknown as PixelBuffer
    expect(() =>
      convertRgba8ToIndexed8(
        malformed,
        'palette-q4',
        DEFAULT_RGBA_QUANTIZATION_POLICY,
        EMPTY_POLICY,
      ),
    ).toThrow('Expected 256 bytes, received 4')

    const badDimensions = { ...malformed, width: 7 } as unknown as PixelBuffer
    expect(() =>
      convertRgba8ToIndexed8(
        badDimensions,
        'palette-q4',
        DEFAULT_RGBA_QUANTIZATION_POLICY,
        EMPTY_POLICY,
      ),
    ).toThrow('Canvas dimensions must be')
  })

  it('returns detached output and does not mutate the source', () => {
    const source = rgbaSource(8, 8, [
      [1, 2, 3, 255],
      [4, 5, 6, 255],
    ])
    const before = bytesOf(source)
    const result = convertRgba8ToIndexed8(
      source,
      'palette-q5',
      DEFAULT_RGBA_QUANTIZATION_POLICY,
      EMPTY_POLICY,
    )
    const resultBytes = bytesOf(result.buffer)

    const workingResult = createWorkingFromImmutable(result.buffer)
    writePaletteIndex(workingResult, 0, 0, result.palette)
    expect(bytesOf(result.buffer)).toEqual(resultBytes)

    const workingSource = createWorkingFromImmutable(source)
    writeRgbaPixel(workingSource, 0, { r: 99, g: 99, b: 99, a: 99 })
    expect(bytesOf(source)).toEqual(before)
    expect(bytesOf(result.buffer)).toEqual(resultBytes)
  })

  it('parses and formats palette colors consistently', () => {
    expect(parsePaletteColor('#0a141e')).toEqual({ r: 10, g: 20, b: 30 })
    expect(toHexColor({ r: 10, g: 20, b: 30 })).toBe('#0a141e')
    expect(() => parsePaletteColor('#fff')).toThrow('Invalid palette color')
  })
})

describe('M1.3.4 regression coverage', () => {
  it('keeps M1.3.1-M1.3.3 behavior intact after conversion', () => {
    const doc = createDocument({
      colorMode: 'indexed8',
      width: 8,
      height: 8,
      paletteId: 'palette-regression',
      paletteColors: ['#ffffff', '#000000', '#ff0000'],
    })
    const layerId = doc.rootLayerIds[0]
    const frameId = doc.frames[0]?.id ?? ''
    if (layerId === undefined) throw new Error('Missing root layer')
    const cel = findCel(doc, layerId, frameId)
    if (cel === null) throw new Error('Missing cel')

    const converted = convertIndexed8ToRgba8(cel.buffer, doc.palette, {
      mode: 'empty-index-0',
    })
    const region = readRegionFromBuffer(converted, createRegion(0, 0, 8, 8), 'reject')
    expect(region.kind).toBe('rgba8')

    const working = createWorkingFromImmutable(converted)
    clearRgbaRegion(
      working,
      createRegion(0, 0, 2, 2),
      { r: 1, g: 2, b: 3, a: 4 },
      'reject',
    )
    const committed = commitWorkingBuffer(working)
    expect(immutableReadRgbaPixel(converted, 0)).toEqual({ r: 255, g: 255, b: 255, a: 0 })
    expect(immutableReadRgbaPixel(committed, 0)).toEqual({ r: 1, g: 2, b: 3, a: 4 })
    expect(immutableReadPaletteIndex(cel.buffer, 0)).toBe(0)
  })
})
