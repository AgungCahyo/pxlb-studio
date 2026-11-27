import { describe, expect, it } from 'vitest'
import {
  createDocument,
  createPalette,
  createPixelBufferFromBytes,
  duplicateFrame,
  findCel,
  setCelBuffer,
  type Palette,
} from '@pxlb/document'
import {
  clearIndexedRegion,
  clearRgbaRegion,
  copyRegionBetweenWorking,
  copyRegionFromBufferToWorking,
  copyRegionWithinWorking,
  readRegionFromBuffer,
  readRegionFromWorking,
  writeRegion,
} from './region-operations'
import {
  cloneWorkingBuffer,
  commitWorkingBuffer,
  createWorkingFromImmutable,
  createWorkingPixelBuffer,
  writeByte,
} from './working-buffer'
import {
  createIndexedRegionData,
  createRegion,
  createRgba8RegionData,
} from './region'
import { immutableReadRgbaPixel, readRgbaPixel } from './rgba8'
import { readPaletteIndex, writePaletteIndex } from './indexed8'

function fillPattern(working: ReturnType<typeof createWorkingPixelBuffer>): void {
  for (let pixel = 0; pixel < 64; pixel += 1) {
    const offset = pixel * 4
    writeByte(working, offset, pixel % 251)
    writeByte(working, offset + 1, (pixel + 1) % 251)
    writeByte(working, offset + 2, (pixel + 2) % 251)
    writeByte(working, offset + 3, (pixel + 3) % 251)
  }
}

function indexedPalette(id: string): Palette {
  return createPalette(id, ['#ffffff', '#000000', '#ff0000'], true)
}

describe('M1.3.3 region read and write', () => {
  it('reads detached region data from an immutable buffer', () => {
    const bytes = new Uint8Array(8 * 8 * 4)
    bytes[0] = 11
    bytes[1] = 22
    bytes[2] = 33
    bytes[3] = 44
    const snapshot = createPixelBufferFromBytes('rgba8', 8, 8, bytes)

    const data = readRegionFromBuffer(snapshot, createRegion(0, 0, 2, 2), 'reject')
    if (data.kind !== 'rgba8') throw new Error('Unexpected region data kind')
    expect(Array.from(data.pixels.slice(0, 4))).toEqual([11, 22, 33, 44])

    data.pixels[0] = 99
    expect(immutableReadRgbaPixel(snapshot, 0)).toEqual({
      r: 11,
      g: 22,
      b: 33,
      a: 44,
    })
  })

  it('reads detached region data from a working buffer', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    fillPattern(working)
    const data = readRegionFromWorking(working, createRegion(1, 2, 2, 2), 'reject')
    if (data.kind !== 'rgba8') throw new Error('Unexpected region data kind')

    data.pixels[0] = 200
    expect(readRgbaPixel(working, 17)).toEqual({ r: 17, g: 18, b: 19, a: 20 })
  })

  it('rejects out-of-bounds reads and clips explicitly when requested', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    expect(() =>
      readRegionFromWorking(working, createRegion(7, 7, 2, 2), 'reject'),
    ).toThrow('outside buffer bounds')

    const clipped = readRegionFromWorking(working, createRegion(7, 7, 2, 2), 'clip')
    expect(clipped.width).toBe(1)
    expect(clipped.height).toBe(1)
    expect(clipped.kind).toBe('rgba8')
  })

  it('writes region data into a working buffer with compatibility checks', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    const data = createRgba8RegionData(2, 2)
    data.pixels.fill(120)
    const effective = writeRegion(working, createRegion(3, 4, 2, 2), data, 'reject')

    expect(effective).toEqual({ x: 3, y: 4, width: 2, height: 2 })
    expect(readRgbaPixel(working, 3 + 4 * 8)).toEqual({
      r: 120,
      g: 120,
      b: 120,
      a: 120,
    })

    const wrongSize = createRgba8RegionData(3, 3)
    expect(() => writeRegion(working, createRegion(0, 0, 2, 2), wrongSize, 'reject')).toThrow(
      'dimensions do not match',
    )
    const indexedData = createIndexedRegionData(2, 2, 'palette-a')
    expect(() =>
      writeRegion(working, createRegion(0, 0, 2, 2), indexedData, 'reject'),
    ).toThrow('not compatible')
  })

  it('validates indexed palette ids on region writes', () => {
    const palette = indexedPalette('palette-write')
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)
    const data = createIndexedRegionData(2, 2, 'other-palette', 2)
    expect(() => writeRegion(working, createRegion(0, 0, 2, 2), data, 'reject')).toThrow(
      'palette id does not match',
    )

    const valid = createIndexedRegionData(2, 2, palette.id, 2)
    writeRegion(working, createRegion(0, 0, 2, 2), valid, 'reject')
    expect(readPaletteIndex(working, 0)).toBe(2)
  })

  it('clips writes without touching pixels outside the buffer', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    const data = createRgba8RegionData(4, 4)
    data.pixels.fill(90)
    const effective = writeRegion(working, createRegion(6, 6, 4, 4), data, 'clip')

    expect(effective).toEqual({ x: 6, y: 6, width: 2, height: 2 })
    expect(readRgbaPixel(working, 6 + 6 * 8).r).toBe(90)
    expect(readRgbaPixel(working, 7 + 7 * 8).a).toBe(90)
    expect(readRgbaPixel(working, 5 + 5 * 8).r).toBe(0)
  })
})

describe('M1.3.3 region copy', () => {
  it('copies overlapping regions safely within one working buffer', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    fillPattern(working)
    const reference = cloneWorkingBuffer(working)

    const effective = copyRegionWithinWorking(
      working,
      createRegion(1, 1, 4, 4),
      { x: 2, y: 2 },
      'reject',
    )
    expect(effective).toEqual({ x: 2, y: 2, width: 4, height: 4 })

    const expected = readRegionFromWorking(reference, createRegion(1, 1, 4, 4), 'reject')
    const actual = readRegionFromWorking(working, createRegion(2, 2, 4, 4), 'reject')
    if (expected.kind !== 'rgba8' || actual.kind !== 'rgba8') {
      throw new Error('Unexpected region data kind')
    }
    expect(actual.pixels).toEqual(expected.pixels)
  })

  it('copies between compatible working buffers without damaging the source', () => {
    const source = createWorkingPixelBuffer('rgba8', 8, 8)
    fillPattern(source)
    const sourceBefore = cloneWorkingBuffer(source)
    const target = createWorkingPixelBuffer('rgba8', 8, 8)

    copyRegionBetweenWorking(
      source,
      createRegion(0, 0, 4, 4),
      target,
      createRegion(2, 2, 4, 4),
      'reject',
    )

    const expected = readRegionFromWorking(sourceBefore, createRegion(0, 0, 4, 4), 'reject')
    const copied = readRegionFromWorking(target, createRegion(2, 2, 4, 4), 'reject')
    if (expected.kind !== 'rgba8' || copied.kind !== 'rgba8') {
      throw new Error('Unexpected region data kind')
    }
    expect(copied.pixels).toEqual(expected.pixels)
    expect(readRegionFromWorking(source, createRegion(0, 0, 4, 4), 'reject')).toEqual(
      expected,
    )
  })

  it('copies from an immutable buffer into a working buffer', () => {
    const bytes = new Uint8Array(8 * 8 * 4)
    for (let pixel = 0; pixel < 64; pixel += 1) bytes[pixel * 4] = pixel
    const snapshot = createPixelBufferFromBytes('rgba8', 8, 8, bytes)
    const target = createWorkingPixelBuffer('rgba8', 8, 8)

    copyRegionFromBufferToWorking(
      snapshot,
      createRegion(4, 4, 2, 2),
      target,
      createRegion(0, 0, 2, 2),
      'reject',
    )

    expect(readRgbaPixel(target, 0).r).toBe(4 + 4 * 8)
    expect(immutableReadRgbaPixel(snapshot, 4 + 4 * 8).r).toBe(4 + 4 * 8)
  })

  it('rejects incompatible representations and mismatched region sizes', () => {
    const rgba = createWorkingPixelBuffer('rgba8', 8, 8)
    const indexed = createWorkingPixelBuffer('indexed8', 8, 8, 'palette-a')
    expect(() =>
      copyRegionBetweenWorking(
        rgba,
        createRegion(0, 0, 2, 2),
        indexed,
        createRegion(0, 0, 2, 2),
        'reject',
      ),
    ).toThrow('representations must match')
    expect(() =>
      copyRegionWithinWorking(
        rgba,
        createRegion(0, 0, 2, 2),
        { x: 0, y: 0 },
        'reject',
      ),
    ).not.toThrow()
    expect(() =>
      copyRegionBetweenWorking(
        rgba,
        createRegion(0, 0, 2, 2),
        createWorkingPixelBuffer('rgba8', 8, 8),
        createRegion(0, 0, 3, 2),
        'reject',
      ),
    ).toThrow('same dimensions')
  })

  it('clips source and target independently with top-left alignment', () => {
    const source = createWorkingPixelBuffer('rgba8', 8, 8)
    fillPattern(source)
    const target = createWorkingPixelBuffer('rgba8', 8, 8)

    expect(() =>
      copyRegionBetweenWorking(
        source,
        createRegion(7, 7, 2, 2),
        target,
        createRegion(0, 0, 2, 2),
        'reject',
      ),
    ).toThrow('outside buffer bounds')

    const effective = copyRegionBetweenWorking(
      source,
      createRegion(7, 7, 2, 2),
      target,
      createRegion(0, 0, 2, 2),
      'clip',
    )
    expect(effective).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    expect(readRgbaPixel(target, 0)).toEqual(readRgbaPixel(source, 7 + 7 * 8))
    expect(readRgbaPixel(target, 1)).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    })
  })
})

describe('M1.3.3 region clear', () => {
  it('clears an Indexed8 region to an explicitly validated palette index', () => {
    const palette = indexedPalette('palette-clear')
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)
    writePaletteIndex(working, 0, 1, palette)

    clearIndexedRegion(working, createRegion(2, 2, 3, 3), 2, palette, 'reject')
    expect(readPaletteIndex(working, 2 + 2 * 8)).toBe(2)
    expect(readPaletteIndex(working, 4 + 4 * 8)).toBe(2)
    expect(readPaletteIndex(working, 0)).toBe(1)
    expect([...palette.colors]).toEqual(['#ffffff', '#000000', '#ff0000'])

    expect(() =>
      clearIndexedRegion(working, createRegion(0, 0, 1, 1), 3, palette, 'reject'),
    ).toThrow('Palette index out of range')
    expect(() =>
      clearIndexedRegion(
        working,
        createRegion(0, 0, 1, 1),
        1,
        indexedPalette('wrong-palette'),
        'reject',
      ),
    ).toThrow('does not match')
  })

  it('clears an RGBA8 region with exact channel values', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    clearRgbaRegion(
      working,
      createRegion(1, 1, 2, 2),
      { r: 10, g: 20, b: 30, a: 40 },
      'reject',
    )
    expect(readRgbaPixel(working, 1 + 1 * 8)).toEqual({
      r: 10,
      g: 20,
      b: 30,
      a: 40,
    })
    expect(readRgbaPixel(working, 0)).toEqual({ r: 0, g: 0, b: 0, a: 0 })

    expect(() =>
      clearRgbaRegion(
        working,
        createRegion(0, 0, 1, 1),
        { r: 0, g: 0, b: 0, a: 256 },
        'reject',
      ),
    ).toThrow('RGBA channel a')
    expect(() =>
      clearRgbaRegion(
        createWorkingPixelBuffer('indexed8', 8, 8, 'palette-clear-rgba'),
        createRegion(0, 0, 1, 1),
        { r: 0, g: 0, b: 0, a: 1 },
        'reject',
      ),
    ).toThrow('requires an rgba8')
  })

  it('clips clear regions and validates values even when empty', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    const effective = clearRgbaRegion(
      working,
      createRegion(7, 7, 3, 3),
      { r: 1, g: 2, b: 3, a: 4 },
      'clip',
    )
    expect(effective).toEqual({ x: 7, y: 7, width: 1, height: 1 })
    expect(readRgbaPixel(working, 7 + 7 * 8)).toEqual({
      r: 1,
      g: 2,
      b: 3,
      a: 4,
    })
    expect(() =>
      clearRgbaRegion(
        working,
        createRegion(20, 20, 1, 1),
        { r: 0, g: 0, b: 0, a: 300 },
        'clip',
      ),
    ).toThrow('RGBA channel a')
  })
})

describe('M1.3.3 ownership and transparency compatibility', () => {
  it('does not mutate an immutable snapshot when region operations run on a working copy', () => {
    const snapshot = createPixelBufferFromBytes('rgba8', 8, 8, new Uint8Array(8 * 8 * 4))
    const working = createWorkingFromImmutable(snapshot)
    const data = createRgba8RegionData(2, 2)
    data.pixels.fill(77)
    writeRegion(working, createRegion(0, 0, 2, 2), data, 'reject')

    expect(immutableReadRgbaPixel(snapshot, 0)).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    })
    expect(readRgbaPixel(working, 0)).toEqual({ r: 77, g: 77, b: 77, a: 77 })
  })

  it('keeps linked cels isolated after a region edit', () => {
    const doc = createDocument({ colorMode: 'rgba8', width: 8, height: 8 })
    const layerId = doc.rootLayerIds[0]
    const frameId = doc.frames[0]?.id ?? ''
    if (layerId === undefined) throw new Error('Missing root layer')
    const source = findCel(doc, layerId, frameId)
    if (source === null) throw new Error('Missing source cel')

    const linked = duplicateFrame(doc, frameId, { link: true })
    const linkedFrameId = linked.frames[1]?.id ?? ''
    const linkedCel = findCel(linked, layerId, linkedFrameId)
    if (linkedCel === null) throw new Error('Missing linked cel')

    const working = createWorkingFromImmutable(linkedCel.buffer)
    clearRgbaRegion(
      working,
      createRegion(0, 0, 2, 2),
      { r: 1, g: 2, b: 3, a: 4 },
      'reject',
    )
    const edited = setCelBuffer(linked, linkedCel.id, commitWorkingBuffer(working))
    const finalSource = findCel(edited, layerId, frameId)
    const finalCel = findCel(edited, layerId, linkedFrameId)
    if (finalSource === null || finalCel === null) throw new Error('Missing cel')

    expect(immutableReadRgbaPixel(finalSource.buffer, 0)).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    })
    expect(immutableReadRgbaPixel(finalCel.buffer, 0)).toEqual({
      r: 1,
      g: 2,
      b: 3,
      a: 4,
    })
  })

  it('preserves alpha exactly through region read, write, and copy', () => {
    const source = createWorkingPixelBuffer('rgba8', 8, 8)
    clearRgbaRegion(
      source,
      createRegion(0, 0, 1, 1),
      { r: 255, g: 1, b: 2, a: 1 },
      'reject',
    )
    const data = readRegionFromWorking(source, createRegion(0, 0, 1, 1), 'reject')
    const target = createWorkingPixelBuffer('rgba8', 8, 8)
    writeRegion(target, createRegion(3, 3, 1, 1), data, 'reject')

    expect(readRgbaPixel(target, 3 + 3 * 8)).toEqual({
      r: 255,
      g: 1,
      b: 2,
      a: 1,
    })
    expect(data.kind).toBe('rgba8')
  })
})
