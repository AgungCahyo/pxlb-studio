import { describe, expect, it } from 'vitest'
import { findCel, setLayerOpacity } from '@pxlb/document'
import { readRgbaPixel, writeRgbaPixel } from '@pxlb/engine'
import {
  compositeDocument,
  createEditorDocument,
  hexToRgb,
  materializeCelForCanvasEdit,
} from './model'
import {
  applyTextCoverageToWorking,
  canvasFontShorthand,
  computeTextLineOffsets,
  indexedTextSample,
  rasterizeTextCoverage,
  renderTextStampPreview,
  type TextToolParams,
} from './pixquareTools'

describe('canvasFontShorthand', () => {
  it('leaves generic families unquoted and quotes imported names', () => {
    expect(canvasFontShorthand(10.4, 'monospace')).toBe('10px monospace')
    expect(canvasFontShorthand(12, 'sans-serif')).toBe('12px sans-serif')
    expect(canvasFontShorthand(8, 'Pixel Font')).toBe('8px "Pixel Font"')
    expect(canvasFontShorthand(8, 'Quote "Mark"')).toBe('8px "Quote \\"Mark\\""')
  })

  it('falls back when the family is blank and clamps the size to 4px', () => {
    expect(canvasFontShorthand(1, '  ')).toBe('4px sans-serif')
  })
})

describe('computeTextLineOffsets & spacing', () => {
  it('aligns lines left, center, or right relative to widest line', () => {
    expect(computeTextLineOffsets([20, 10, 6], 'left')).toEqual({
      blockWidth: 20,
      offsets: [0, 0, 0],
    })
    expect(computeTextLineOffsets([20, 10, 6], 'center')).toEqual({
      blockWidth: 20,
      offsets: [0, 5, 7],
    })
    expect(computeTextLineOffsets([20, 10, 6], 'right')).toEqual({
      blockWidth: 20,
      offsets: [0, 10, 14],
    })
  })

  it('expands blockHeight when positive lineSpacing is supplied on multi-line text', () => {
    const base = rasterizeTextCoverage(
      {
        text: 'AA\nBB',
        fontFamily: 'monospace',
        fontSize: 8,
        color: '#ffffff',
        antiAlias: false,
        threshold: 128,
        x: 1,
        y: 1,
      },
      32,
      32,
    )
    const spaced = rasterizeTextCoverage(
      {
        text: 'AA\nBB',
        fontFamily: 'monospace',
        fontSize: 8,
        color: '#ffffff',
        antiAlias: false,
        threshold: 128,
        x: 1,
        y: 1,
        lineSpacing: 6,
      },
      32,
      32,
    )
    expect(spaced.blockHeight - base.blockHeight).toBe(6)
  })
})

describe('indexedTextSample', () => {
  const text = { r: 255, g: 0, b: 0 }
  const dest = { r: 0, g: 0, b: 255 }

  it('drops coverage below the threshold when anti-aliasing is off', () => {
    expect(indexedTextSample(100, false, 128, text, dest)).toBeNull()
    expect(indexedTextSample(128, false, 128, text, dest)).toEqual(text)
  })

  it('blends anti-aliased coverage into the destination pixel', () => {
    expect(indexedTextSample(128, true, 128, text, dest)).toEqual({ r: 128, g: 0, b: 127 })
  })

  it('keeps a transparent destination empty until coverage is strong', () => {
    expect(indexedTextSample(40, true, 128, text, null)).toBeNull()
    expect(indexedTextSample(96, true, 128, text, null)).toEqual(text)
  })
})

describe('applyTextCoverageToWorking preview-to-commit parity', () => {
  const params: TextToolParams = {
    text: 'HI',
    fontFamily: 'monospace',
    fontSize: 8,
    color: '#e5484d',
    antiAlias: true,
    threshold: 128,
    x: 2,
    y: 2,
  }

  function buildSampleCoverage(width: number, height: number): Uint8ClampedArray {
    const cov = new Uint8ClampedArray(width * height)
    cov[1 * width + 1] = 255 // full interior glyph pixel
    cov[1 * width + 2] = 140 // anti-aliased edge >= 96
    cov[1 * width + 3] = 50 // faint fringe < 96
    cov[2 * width + 1] = 128 // threshold boundary
    return cov
  }

  it('produces identical RGBA preview and committed cel pixels on indexed8 transparent and base layers with selection mask', () => {
    const { document: indexedDoc } = createEditorDocument(8, 8, 'Indexed', undefined, 'indexed8')
    const baseLayerId = indexedDoc.rootLayerIds[0]!
    const upperLayerId = indexedDoc.rootLayerIds[1]!
    const coverage = buildSampleCoverage(8, 8)
    const mask = new Uint8Array(64).fill(1)
    mask[2 * 8 + 1] = 0 // mask out threshold boundary pixel

    for (const layerId of [baseLayerId, upperLayerId]) {
      const cel = findCel(indexedDoc, layerId, indexedDoc.activeFrameId)!
      const { working } = materializeCelForCanvasEdit(indexedDoc, cel)
      const previewRgba = new Uint8ClampedArray(8 * 8 * 4)
      const isBase = layerId === baseLayerId

      const res = applyTextCoverageToWorking(
        working,
        indexedDoc,
        params,
        isBase,
        coverage,
        mask,
        previewRgba,
      )
      expect(res.changed).toBe(true)

      for (let i = 0; i < 64; i += 1) {
        const previewA = previewRgba[i * 4 + 3] ?? 0
        const idx = working.readByte(i)
        if (previewA > 0) {
          const hex = res.document.palette.colors[idx]!
          const rgb = hexToRgb(hex)
          expect(previewRgba[i * 4]).toBe(rgb.r)
          expect(previewRgba[i * 4 + 1]).toBe(rgb.g)
          expect(previewRgba[i * 4 + 2]).toBe(rgb.b)
          expect(previewA).toBe(255)
        } else if (!isBase) {
          expect(idx).toBe(0)
        }
      }
      // Masked pixel must remain untouched in preview
      expect(previewRgba[(2 * 8 + 1) * 4 + 3]).toBe(0)
      // Fringe < 96 on empty upper layer must be dropped in both preview and commit
      if (!isBase) {
        expect(previewRgba[(1 * 8 + 3) * 4 + 3]).toBe(0)
        expect(working.readByte(1 * 8 + 3)).toBe(0)
      }
    }
  })

  it('produces identical RGBA preview and committed cel pixels on rgba8 canvas with AA on/off', () => {
    const { document: rgbaDoc } = createEditorDocument(8, 8, 'RGBA', undefined, 'rgba8')
    const upperLayerId = rgbaDoc.rootLayerIds[1]!
    const coverage = buildSampleCoverage(8, 8)

    for (const antiAlias of [false, true]) {
      const cel = findCel(rgbaDoc, upperLayerId, rgbaDoc.activeFrameId)!
      const { working } = materializeCelForCanvasEdit(rgbaDoc, cel)
      writeRgbaPixel(working, 1 * 8 + 1, { r: 17, g: 34, b: 51, a: 255 })
      const previewRgba = new Uint8ClampedArray(8 * 8 * 4)
      const res = applyTextCoverageToWorking(
        working,
        rgbaDoc,
        { ...params, antiAlias },
        false,
        coverage,
        null,
        previewRgba,
      )
      expect(res.changed).toBe(true)

      // Empty destination pixel (1, 2) must match working buffer byte-for-byte
      const pxEmpty = readRgbaPixel(working, 1 * 8 + 2)
      expect([
        previewRgba[(1 * 8 + 2) * 4],
        previewRgba[(1 * 8 + 2) * 4 + 1],
        previewRgba[(1 * 8 + 2) * 4 + 2],
        previewRgba[(1 * 8 + 2) * 4 + 3],
      ]).toEqual([pxEmpty.r, pxEmpty.g, pxEmpty.b, pxEmpty.a])

      // Non-empty opaque destination pixel (1, 1) receives source alpha for associative canvas composite
      if (!antiAlias) {
        const pxOpaque = readRgbaPixel(working, 1 * 8 + 1)
        expect([
          previewRgba[(1 * 8 + 1) * 4],
          previewRgba[(1 * 8 + 1) * 4 + 1],
          previewRgba[(1 * 8 + 1) * 4 + 2],
          previewRgba[(1 * 8 + 1) * 4 + 3],
        ]).toEqual([pxOpaque.r, pxOpaque.g, pxOpaque.b, pxOpaque.a])
      } else {
        expect(previewRgba[(1 * 8 + 1) * 4 + 3]).toBe(255)
      }
    }
  })

  it('renderTextStampPreview does not mutate the ProjectDocument or palette and scales layer opacity to 0..1', () => {
    const { document: doc } = createEditorDocument(16, 16, 'Immutable', undefined, 'indexed8')
    const layerId = doc.rootLayerIds[0]!
    const paletteBefore = [...doc.palette.colors]
    const compositeBefore = compositeDocument(doc, doc.activeFrameId)

    const previewFull = renderTextStampPreview(doc, layerId, params)
    expect(previewFull.width).toBe(16)
    expect(previewFull.height).toBe(16)
    expect(previewFull.originX).toBe(2)
    expect(previewFull.originY).toBe(2)
    expect(previewFull.layerOpacity).toBe(1)
    expect(doc.palette.colors).toEqual(paletteBefore)
    expect(compositeDocument(doc, doc.activeFrameId)).toEqual(compositeBefore)

    const halfOpacityDoc = setLayerOpacity(doc, layerId, 50)
    expect(renderTextStampPreview(halfOpacityDoc, layerId, params).layerOpacity).toBe(0.5)

    const zeroOpacityDoc = setLayerOpacity(doc, layerId, 0)
    expect(renderTextStampPreview(zeroOpacityDoc, layerId, params).layerOpacity).toBe(0)
  })
})
