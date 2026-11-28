import { describe, expect, it } from 'vitest'
import { createEditorDocument } from './model'
import {
  composeSpriteSheetRgba,
  computeTrimBounds,
  cropRgba,
  encodeAnimatedGif,
  scaleRgbaNearest,
  buildSpriteSheetMetadataFormatted,
} from './export'
import {
  decodeAsepriteDocument,
  decodeAsepritePalette,
  decodePsdDocument,
  decodePxbrBytes,
  decodePxpcBytes,
  encodeAsepriteBytes,
  encodeIndexedPngBytes,
  encodePsdBytes,
  encodePxbrBytes,
  encodePxpcBytes,
  exportGplPalette,
  exportPalPalette,
  extractPaletteFromRgba,
} from './formats'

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

  it('composes sprite sheets in horizontal, vertical, grid, and packed layouts with formatted metadata', () => {
    const f1 = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255])
    const f2 = new Uint8ClampedArray([0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255])
    const f3 = new Uint8ClampedArray([0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255])

    const horiz = composeSpriteSheetRgba([f1, f2, f3], 2, 2, 'horizontal', 2, 1, 2)
    expect(horiz.width).toBe(1 * 2 + 3 * 2 + 2 * 2)
    expect(horiz.height).toBe(1 * 2 + 2)

    const grid = composeSpriteSheetRgba([f1, f2, f3], 2, 2, 'grid', 2, 0, 1)
    expect(grid.width).toBe(2 * 2 + 1)
    expect(grid.height).toBe(2 * 2 + 1)

    const sparse = new Uint8ClampedArray(4 * 4 * 4)
    sparse[(1 * 4 + 2) * 4] = 255
    sparse[(1 * 4 + 2) * 4 + 3] = 255
    const packed = composeSpriteSheetRgba([sparse], 4, 4, 'packed', 4, 0, 0, [120])
    expect(packed.entries[0]).toMatchObject({ w: 1, h: 1, trimX: 2, trimY: 1, sourceW: 4, sourceH: 4, durationMs: 120 })

    const aseJson = JSON.parse(buildSpriteSheetMetadataFormatted('aseprite', 'Hero', packed.width, packed.height, packed.entries, 2))
    expect(aseJson.meta.app).toBe('PXLB Studio')
    expect(aseJson.frames['Hero 0.aseprite'].duration).toBe(120)

    const unityJson = JSON.parse(buildSpriteSheetMetadataFormatted('unity', 'Hero', packed.width, packed.height, packed.entries, 1))
    expect(unityJson.spriteSheet.sprites[0].rect.width).toBe(1)

    const godotJson = JSON.parse(buildSpriteSheetMetadataFormatted('godot', 'Hero', packed.width, packed.height, packed.entries, 1))
    expect(godotJson.animations[0].frames).toHaveLength(1)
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

  it('encodes Indexed PNG (PLTE+tRNS), GPL/PAL/RGBA palettes, .pxbr/.pxpc, .aseprite, and .psd round-trips', () => {
    const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0, 0, 255, 0, 255, 0, 0, 255, 255])
    const pngBytes = encodeIndexedPngBytes(rgba, 2, 2, ['#ffffff', '#ff0000', '#00ff00', '#0000ff'])
    expect(Array.from(pngBytes.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    const pngText = String.fromCharCode(...pngBytes)
    expect(pngText).toContain('PLTE')
    expect(pngText).toContain('tRNS')

    const extracted = extractPaletteFromRgba(rgba, 2, 2, 16)
    expect(extracted).toEqual(['#ff0000', '#00ff00', '#0000ff'])
    expect(exportGplPalette(extracted, 'Sample')).toContain('GIMP Palette')
    expect(exportPalPalette(extracted)).toContain('JASC-PAL')

    const pxbr = encodePxbrBytes([{ id: 'b1', name: 'Leaf', width: 2, height: 2, pixels: ['#ff0000', null, null, '#00ff00'], collection: 'Nature', spacingMode: 'aligned', spacingPx: 6 }])
    const decodedBr = decodePxbrBytes(pxbr)
    expect(decodedBr).toHaveLength(1)
    expect(decodedBr[0]).toMatchObject({ name: 'Leaf', collection: 'Nature', spacingMode: 'aligned', spacingPx: 6 })

    const pxpc = encodePxpcBytes([{ id: 'o1', name: 'Crate', collection: 'Props', width: 2, height: 2, pixels: ['#00ff00', '#00ff00', null, null] }])
    const decodedObj = decodePxpcBytes(pxpc)
    expect(decodedObj[0]).toMatchObject({ name: 'Crate', collection: 'Props', width: 2, height: 2 })

    const snap = createEditorDocument(8, 8, 'CodecTest')
    const aseBytes = encodeAsepriteBytes(snap.document)
    expect(decodeAsepritePalette(aseBytes).length).toBeGreaterThanOrEqual(2)
    const aseDoc = decodeAsepriteDocument(aseBytes, 'CodecTest')
    expect(aseDoc.canvas.width).toBe(8)
    expect(aseDoc.canvas.height).toBe(8)
    expect(aseDoc.frames.length).toBe(1)

    const psdBytes = encodePsdBytes(snap.document)
    const psdDoc = decodePsdDocument(psdBytes, 'PsdTest')
    expect(psdDoc.canvas.width).toBe(8)
    expect(psdDoc.canvas.height).toBe(8)
    expect(psdDoc.rootLayerIds.length).toBeGreaterThanOrEqual(1)
  })
})
