import { describe, expect, it } from 'vitest'
import { findCel, setLayerVisibility } from '@pxlb/document'
import { createWorkingFromImmutable, immutableReadPaletteIndex } from '@pxlb/engine'
import {
  colorToHex,
  compositeDocument,
  createEditorDocument,
  eraseSegment,
  floodFill,
  isBaseLayer,
  linePoints,
  paintSegment,
  pixelInsideDocument,
  rectOutlinePoints,
  resolveColorIndex,
  sampleComposite,
  screenToPixel,
  stampBrush,
  transparencyPolicyFor,
} from './model'

function pixelAt(pixels: Uint8ClampedArray, width: number, x: number, y: number) {
  const offset = (y * width + x) * 4
  return {
    r: pixels[offset],
    g: pixels[offset + 1],
    b: pixels[offset + 2],
    a: pixels[offset + 3],
  }
}

describe('M2.0 editor document adapter', () => {
  it('creates a document with a base layer and an upper layer', () => {
    const snapshot = createEditorDocument(16, 16, 'Test')
    const baseId = snapshot.document.rootLayerIds[0]
    expect(baseId).toBeDefined()
    if (baseId === undefined) return

    expect(snapshot.document.rootLayerIds).toHaveLength(2)
    expect(isBaseLayer(snapshot.document, baseId)).toBe(true)
    expect(isBaseLayer(snapshot.document, snapshot.activeLayerId)).toBe(false)
    expect(transparencyPolicyFor(snapshot.document, baseId)).toEqual({ mode: 'paper-index-0' })
    expect(transparencyPolicyFor(snapshot.document, snapshot.activeLayerId)).toEqual({
      mode: 'empty-index-0',
    })
    expect(snapshot.document.meta.title).toBe('Test')
    expect(snapshot.document.canvas.width).toBe(16)
  })

  it('draws a pixel only on the active upper layer', () => {
    const snapshot = createEditorDocument(16, 16)
    const resolved = resolveColorIndex(snapshot.document, '#e5484d')
    expect(resolved).not.toBeNull()
    if (resolved === null) return

    const next = paintSegment(snapshot, { x: 2, y: 3 }, { x: 2, y: 3 }, resolved.index)
    const upperCel = findCel(next, snapshot.activeLayerId, next.activeFrameId)
    const baseId = next.rootLayerIds[0]
    const baseCel = baseId === undefined ? null : findCel(next, baseId, next.activeFrameId)
    expect(upperCel).not.toBeNull()
    expect(baseCel).not.toBeNull()
    if (upperCel === null || baseCel === null) return

    expect(immutableReadPaletteIndex(upperCel.buffer, 3 * 16 + 2)).toBe(resolved.index)
    expect(immutableReadPaletteIndex(baseCel.buffer, 3 * 16 + 2)).toBe(0)
    expect(pixelAt(compositeDocument(next), 16, 2, 3)).toEqual({
      r: 229,
      g: 72,
      b: 77,
      a: 255,
    })
    expect(sampleComposite(next, 2, 3)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
  })

  it('erases upper-layer pixels to transparency and base-layer pixels to Paper', () => {
    const initial = createEditorDocument(16, 16)
    const resolved = resolveColorIndex(initial.document, '#3e63dd')
    expect(resolved).not.toBeNull()
    if (resolved === null) return

    const paintedUpper = paintSegment(initial, { x: 4, y: 4 }, { x: 4, y: 4 }, resolved.index)
    expect(pixelAt(compositeDocument(paintedUpper), 16, 4, 4).a).toBe(255)

    const erasedUpper = eraseSegment(
      { ...initial, document: paintedUpper },
      { x: 4, y: 4 },
      { x: 4, y: 4 },
    )
    expect(pixelAt(compositeDocument(erasedUpper), 16, 4, 4)).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 255,
    })

    const baseId = initial.document.rootLayerIds[0]
    expect(baseId).toBeDefined()
    if (baseId === undefined) return
    const baseSnapshot = { document: initial.document, activeLayerId: baseId }
    const paintedBase = paintSegment(baseSnapshot, { x: 5, y: 5 }, { x: 5, y: 5 }, resolved.index)
    expect(pixelAt(compositeDocument(paintedBase), 16, 5, 5)).toEqual({
      r: 62,
      g: 99,
      b: 221,
      a: 255,
    })
    const erasedBase = eraseSegment(
      { document: paintedBase, activeLayerId: baseId },
      { x: 5, y: 5 },
      { x: 5, y: 5 },
    )
    expect(pixelAt(compositeDocument(erasedBase), 16, 5, 5)).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 255,
    })
  })

  it('produces contiguous lines and ignores out-of-bounds input', () => {
    const points = linePoints({ x: 0, y: 0 }, { x: 5, y: 2 })
    expect(points).toHaveLength(6)
    expect(points[0]).toEqual({ x: 0, y: 0 })
    expect(points[points.length - 1]).toEqual({ x: 5, y: 2 })
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1]!
      const current = points[index]!
      expect(Math.max(Math.abs(current.x - previous.x), Math.abs(current.y - previous.y))).toBe(1)
    }

    const snapshot = createEditorDocument(8, 8)
    const unchanged = paintSegment(snapshot, { x: -4, y: 0 }, { x: -1, y: 0 }, 1)
    expect(unchanged).toBe(snapshot.document)
  })

  it('hides upper layers in the composite without changing their pixels', () => {
    const snapshot = createEditorDocument(16, 16)
    const resolved = resolveColorIndex(snapshot.document, '#30a46c')
    expect(resolved).not.toBeNull()
    if (resolved === null) return
    const painted = paintSegment(snapshot, { x: 1, y: 1 }, { x: 1, y: 1 }, resolved.index)
    expect(pixelAt(compositeDocument(painted), 16, 1, 1).g).toBeGreaterThan(100)

    const hidden = setLayerVisibility(painted, snapshot.activeLayerId, false)
    expect(pixelAt(compositeDocument(hidden), 16, 1, 1)).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 255,
    })
  })

  it('maps screen coordinates with zoom and pan', () => {
    expect(screenToPixel(10, 10, 4, { x: 2, y: 2 })).toEqual({ x: 2, y: 2 })
    expect(screenToPixel(1, 1, 8, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 })
    const documentModel = createEditorDocument(8, 8).document
    expect(pixelInsideDocument(documentModel, { x: 0, y: 0 })).toBe(true)
    expect(pixelInsideDocument(documentModel, { x: 8, y: 0 })).toBe(false)
    expect(pixelInsideDocument(documentModel, { x: -1, y: 0 })).toBe(false)
  })

  it('encodes sampled colors as hex', () => {
    expect(colorToHex({ r: 229, g: 72, b: 77, a: 255 })).toBe('#e5484d')
  })

  it('flood fills contiguous pixels and stops at boundaries', () => {
    const snapshot = createEditorDocument(10, 10)
    const cel = findCel(snapshot.document, snapshot.activeLayerId, snapshot.document.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    // Draw an outline from (2,2) to (6,6) on a 10x10 canvas using index 1
    for (const p of rectOutlinePoints({ x: 2, y: 2 }, { x: 6, y: 6 })) {
      working.writeByte(p.y * 10 + p.x, 1)
    }
    const changed = floodFill(working, 4, 4, 2, 10, 10, snapshot.document.palette)
    expect(changed).toBe(true)
    expect(working.readByte(4 * 10 + 4)).toBe(2)   // interior filled
    expect(working.readByte(3 * 10 + 3)).toBe(2)   // interior filled
    expect(working.readByte(2 * 10 + 2)).toBe(1)   // border untouched
    expect(working.readByte(0)).toBe(0)             // outside untouched
  })

  it('stamps square brush footprints clipped to canvas bounds', () => {
    const snapshot = createEditorDocument(8, 8)
    const cel = findCel(snapshot.document, snapshot.activeLayerId, snapshot.document.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    stampBrush(working, 2, 2, 3, 2, 8, 8, snapshot.document.palette)
    for (let y = 1; y <= 3; y += 1) {
      for (let x = 1; x <= 3; x += 1) {
        expect(working.readByte(y * 8 + x)).toBe(2)
      }
    }
    expect(working.readByte(0)).toBe(0)
  })
})
