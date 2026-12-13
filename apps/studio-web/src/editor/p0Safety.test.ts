import { afterEach, describe, expect, it, vi } from 'vitest'
import { addFrame, addLayer, createDocument, findCel, setCelBuffer } from '@pxlb/document'
import { commitWorkingBuffer, createWorkingFromImmutable, writePaletteIndex, writeRgbaPixel } from '@pxlb/engine'
import { currentMaxCanvasEdge } from './canvasLimits'
import { celHasNonEmptyPixels } from './controllers/useLayerController'
import { createDocumentFromImageFile } from './imageDrop'

describe('Fase 1 P0 safety regressions', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('detects non-empty vs empty cels accurately before destructive link-cel replace', () => {
    let doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    doc = addLayer(doc, { name: 'Top', kind: 'raster' })
    const topLayerId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = addFrame(doc, { activate: true })
    const frame2Id = doc.frames[1]!.id

    const emptyCel = findCel(doc, topLayerId, frame2Id)!
    expect(celHasNonEmptyPixels(emptyCel)).toBe(false)

    const workingRgba = createWorkingFromImmutable(emptyCel.buffer)
    writeRgbaPixel(workingRgba, 3, { r: 255, g: 10, b: 10, a: 255 })
    const paintedDoc = setCelBuffer(doc, emptyCel.id, commitWorkingBuffer(workingRgba))
    const paintedCel = findCel(paintedDoc, topLayerId, frame2Id)!
    expect(celHasNonEmptyPixels(paintedCel)).toBe(true)

    const offCanvasDoc = setCelBuffer(doc, emptyCel.id, emptyCel.buffer, {
      offCanvasPixels: [{ x: -1, y: 0, value: 0xff0000ff }],
    })
    expect(celHasNonEmptyPixels(findCel(offCanvasDoc, topLayerId, frame2Id)!)).toBe(true)

    let idxDoc = createDocument({ width: 8, height: 8, colorMode: 'indexed8' })
    idxDoc = addLayer(idxDoc, { name: 'IdxTop', kind: 'raster' })
    const idxLayerId = idxDoc.rootLayerIds[idxDoc.rootLayerIds.length - 1]!
    const blankIdxCel = findCel(idxDoc, idxLayerId, idxDoc.activeFrameId)!
    expect(celHasNonEmptyPixels(blankIdxCel)).toBe(false)

    const workingIdx = createWorkingFromImmutable(blankIdxCel.buffer)
    writePaletteIndex(workingIdx, 0, 1, idxDoc.palette)
    const paintedIdxDoc = setCelBuffer(idxDoc, blankIdxCel.id, commitWorkingBuffer(workingIdx))
    expect(celHasNonEmptyPixels(findCel(paintedIdxDoc, idxLayerId, idxDoc.activeFrameId)!)).toBe(
      true,
    )
  })

  it('preserves dropped image dimensions above 128px up to device max edge without silent downscaling', async () => {
    const natW = 320
    const natH = 240
    class FakeImage {
      naturalWidth = natW
      naturalHeight = natH
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    const drawImage = vi.fn()
    const fakeCtx = {
      imageSmoothingEnabled: true,
      drawImage,
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
    }
    vi.stubGlobal('Image', FakeImage)
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:mock-image',
      revokeObjectURL: () => {},
    })
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => fakeCtx,
      }),
    })

    const file = new File([new Uint8Array([1, 2, 3])], 'sprite-sheet.png', { type: 'image/png' })
    const snapshot = await createDocumentFromImageFile(file)
    expect(snapshot).not.toBeNull()
    expect(snapshot!.document.canvas.width).toBe(natW)
    expect(snapshot!.document.canvas.height).toBe(natH)
    expect(drawImage).toHaveBeenCalledWith(expect.any(FakeImage), 0, 0, natW, natH)

    // Still respects device RAM ceiling for oversized drops
    const oversizedW = currentMaxCanvasEdge() * 2
    const oversizedH = currentMaxCanvasEdge()
    class OversizedImage {
      naturalWidth = oversizedW
      naturalHeight = oversizedH
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    vi.stubGlobal('Image', OversizedImage)
    const clampedSnap = await createDocumentFromImageFile(file)
    expect(clampedSnap).not.toBeNull()
    expect(clampedSnap!.document.canvas.width).toBe(currentMaxCanvasEdge())
    expect(clampedSnap!.document.canvas.height).toBe(Math.round(currentMaxCanvasEdge() / 2))
  })
})
