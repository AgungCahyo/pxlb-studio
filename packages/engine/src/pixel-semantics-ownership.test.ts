import { describe, expect, it } from 'vitest'
import {
  createDocument,
  createPalette,
  duplicateFrame,
  findCel,
  linkCel,
  setCelBuffer,
  unlinkCel,
  type Palette,
} from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  createWorkingPixelBuffer,
  writeByte,
} from './working-buffer'
import {
  immutableReadPaletteIndex,
  lookupPaletteColor,
  readPaletteIndex,
  resolveIndexedPixel,
  writePaletteIndex,
} from './indexed8'
import { immutableReadRgbaPixel, writeRgbaPixel } from './rgba8'

function indexedPalette(id: string): Palette {
  return createPalette(id, ['#ffffff', '#000000', '#ff0000'], true)
}

describe('M1.3.2 memory ownership', () => {
  it('keeps a committed snapshot unchanged when the working buffer is modified', () => {
    const palette = indexedPalette('palette-own')
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)
    writePaletteIndex(working, 0, 2, palette)
    const snapshot = commitWorkingBuffer(working)

    writePaletteIndex(working, 0, 1, palette)
    writeByte(working, 1, 2)

    expect(immutableReadPaletteIndex(snapshot, 0)).toBe(2)
    expect(immutableReadPaletteIndex(snapshot, 1)).toBe(0)
  })

  it('keeps a working buffer unchanged when a snapshot is read', () => {
    const palette = indexedPalette('palette-read')
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)
    writePaletteIndex(working, 3, 2, palette)
    const snapshot = commitWorkingBuffer(working)

    expect(immutableReadPaletteIndex(snapshot, 3)).toBe(2)
    expect(lookupPaletteColor(palette, 2)).toBe('#ff0000')
    expect(readPaletteIndex(working, 3)).toBe(2)
  })

  it('keeps linked cels isolated from working-buffer writes', () => {
    const doc = createDocument({
      colorMode: 'rgba8',
      width: 8,
      height: 8,
    })
    const layerId = doc.rootLayerIds[0]
    if (layerId === undefined) throw new Error('Missing root layer')
    const source = findCel(doc, layerId, doc.frames[0]?.id ?? '')
    if (source === null) throw new Error('Missing source cel')

    const linkedDoc = duplicateFrame(doc, doc.frames[0]?.id ?? '', { link: true })
    const targetFrameId = linkedDoc.frames[1]?.id
    if (targetFrameId === undefined) throw new Error('Missing duplicated frame')
    const linked = findCel(linkedDoc, layerId, targetFrameId)
    if (linked === null) throw new Error('Missing linked cel')
    expect(linked.linkedFrom).toBe(source.id)

    const working = createWorkingFromImmutable(linked.buffer)
    writeRgbaPixel(working, 0, { r: 9, g: 8, b: 7, a: 6 })
    const committed = commitWorkingBuffer(working)
    const isolatedDoc = setCelBuffer(linkedDoc, linked.id, committed)

    const untouchedSource = findCel(isolatedDoc, layerId, doc.frames[0]?.id ?? '')
    const isolatedCel = findCel(isolatedDoc, layerId, targetFrameId)
    if (untouchedSource === null || isolatedCel === null) {
      throw new Error('Missing cel after isolation')
    }
    expect(untouchedSource.buffer).toBe(linked.buffer)
    expect(isolatedCel.linkedFrom).toBeNull()
    expect(immutableReadRgbaPixel(untouchedSource.buffer, 0)).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    })
    expect(immutableReadRgbaPixel(isolatedCel.buffer, 0)).toEqual({
      r: 9,
      g: 8,
      b: 7,
      a: 6,
    })
  })

  it('does not change shared pixels when a linked cel is unlinked', () => {
    const doc = createDocument({ colorMode: 'rgba8', width: 8, height: 8 })
    const layerId = doc.rootLayerIds[0]
    if (layerId === undefined) throw new Error('Missing root layer')
    const frameId = doc.frames[0]?.id ?? ''
    const source = findCel(doc, layerId, frameId)
    if (source === null) throw new Error('Missing source cel')

    const withLink = duplicateFrame(doc, frameId, { link: true })
    const secondFrameId = withLink.frames[1]?.id
    if (secondFrameId === undefined) throw new Error('Missing duplicated frame')
    const sibling = findCel(withLink, layerId, secondFrameId)
    if (sibling === null) throw new Error('Missing linked cel')

    const manuallyLinked = linkCel(withLink, sibling.id, {
      sourceCelId: source.id,
      confirmReplace: true,
    })
    const linkedCel = findCel(manuallyLinked, layerId, secondFrameId)
    if (linkedCel === null) throw new Error('Missing linked cel')
    expect(linkedCel.buffer).toBe(source.buffer)

    const unlinkedDoc = unlinkCel(manuallyLinked, linkedCel.id)
    const unlinked = findCel(unlinkedDoc, layerId, secondFrameId)
    if (unlinked === null) throw new Error('Missing unlinked cel')
    expect(unlinked.buffer).not.toBe(source.buffer)
    expect(unlinked.linkedFrom).toBeNull()

    const working = createWorkingFromImmutable(unlinked.buffer)
    writeRgbaPixel(working, 4, { r: 1, g: 2, b: 3, a: 4 })
    const committed = commitWorkingBuffer(working)
    const finalDoc = setCelBuffer(unlinkedDoc, unlinked.id, committed)
    const finalSource = findCel(finalDoc, layerId, frameId)
    const finalCel = findCel(finalDoc, layerId, secondFrameId)
    if (finalSource === null || finalCel === null) throw new Error('Missing cel')
    expect(immutableReadRgbaPixel(finalSource.buffer, 4)).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    })
    expect(immutableReadRgbaPixel(finalCel.buffer, 4)).toEqual({
      r: 1,
      g: 2,
      b: 3,
      a: 4,
    })
  })

  it('does not expose a typed array through the working-buffer API', () => {
    const indexed = createWorkingPixelBuffer('indexed8', 8, 8, 'palette-leak')
    const rgba = createWorkingPixelBuffer('rgba8', 8, 8)

    for (const working of [indexed, rgba]) {
      const values = Object.values(working)
      expect(values.some((value) => value instanceof Uint8Array)).toBe(false)
      expect(values.some((value) => value instanceof Uint8ClampedArray)).toBe(false)
      expect(Object.keys(working)).not.toContain('bytes')
    }
  })

  it('resolves indexed transparency without changing the palette', () => {
    const palette = indexedPalette('palette-policy')
    const originalColors = [...palette.colors]
    const working = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)

    writePaletteIndex(working, 0, 0, palette)
    writePaletteIndex(working, 1, 1, palette)

    expect(resolveIndexedPixel(working, 0, palette)).toEqual({
      index: 0,
      color: '#ffffff',
      transparent: true,
    })
    expect(
      resolveIndexedPixel(working, 0, palette, { mode: 'paper-index-0' }),
    ).toEqual({
      index: 0,
      color: '#ffffff',
      transparent: false,
    })
    expect(resolveIndexedPixel(working, 1, palette).transparent).toBe(false)
    expect(palette.colors).toEqual(originalColors)
  })
})
