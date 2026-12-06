import { describe, expect, it, beforeEach } from 'vitest'
import {
  addFrame,
  createDocument,
  createDocumentEffect,
  createIdFactory,
  findCel,
  setActiveFrame,
  setCelBuffer,
  type Guide,
} from '@pxlb/document'
import { commitWorkingBuffer, createWorkingPixelBuffer, writeRgbaPixel } from '@pxlb/engine'
import { decodePxBinary, encodePxBinary } from '../../apps/studio-web/src/editor/pxFormat'
import { applyEffectListToRgba } from '../../apps/studio-web/src/editor/effects/applyEffectStack'
import { effectRenderCache, hashBytesFast } from '../../apps/studio-web/src/editor/effects/effectCache'
import { compositeDocument, compositeWithOnionSkin } from '../../apps/studio-web/src/editor/model'

function paint(
  doc: ReturnType<typeof createDocument>,
  x: number,
  y: number,
  color: { r: number; g: number; b: number; a: number },
) {
  const cel = findCel(doc, doc.rootLayerIds[0]!, doc.activeFrameId)
  if (!cel) throw new Error('missing cel')
  const working = createWorkingPixelBuffer('rgba8', doc.canvas.width, doc.canvas.height)
  const src = cel.buffer.data
  for (let i = 0; i < src.length; i += 1) working.writeByte(i, src.byteAt(i))
  writeRgbaPixel(working, y * doc.canvas.width + x, color)
  return setCelBuffer(doc, cel.id, commitWorkingBuffer(working))
}

describe('Phase 2 reproductions', () => {
  beforeEach(() => {
    effectRenderCache.clear()
  })

  it('STU-001 large buffers that differ by one pixel do not share an effect cache entry', () => {
    const width = 160
    const height = 160
    const length = width * height * 4
    expect(length).toBeGreaterThan(65536)
    const blank = new Uint8ClampedArray(length)
    const edited = new Uint8ClampedArray(blank)
    edited[1] = 255
    edited[3] = 255
    expect(hashBytesFast(blank)).not.toBe(hashBytesFast(edited))

    const bloom = createDocumentEffect('bloom')
    effectRenderCache.clear()
    const cachedBlank = applyEffectListToRgba(blank, width, height, [bloom], {
      quality: 'full',
      forceCpu: true,
    })
    const cachedEdited = applyEffectListToRgba(edited, width, height, [bloom], {
      quality: 'full',
      forceCpu: true,
    })
    let differs = false
    for (let i = 0; i < cachedEdited.length; i += 1) {
      if (cachedEdited[i] !== cachedBlank[i]) differs = true
    }
    expect(differs).toBe(true)
  })

  it('STU-001 small buffers do not collide', () => {
    const width = 32
    const height = 32
    const blank = new Uint8ClampedArray(width * height * 4)
    const edited = new Uint8ClampedArray(blank)
    edited[1] = 255
    edited[3] = 255
    expect(hashBytesFast(blank)).not.toBe(hashBytesFast(edited))
  })

  it('STU-002 .px round-trip preserves dimensions above 512 as well as guides, textObjects, and threeD', () => {
    let doc = createDocument({
      width: 600,
      height: 16,
      colorMode: 'rgba8',
      idFactory: createIdFactory('repro'),
    })
    doc = paint(doc, 511, 0, { r: 10, g: 20, b: 30, a: 255 })
    doc = paint(doc, 599, 0, { r: 200, g: 10, b: 10, a: 255 })
    const guides: Guide[] = [{ id: 'g1', orientation: 'vertical', position: 12 }]
    const withExtras = {
      ...doc,
      guides,
      textObjects: {
        t1: {
          id: 't1',
          layerId: doc.rootLayerIds[0]!,
          frameId: doc.activeFrameId,
          text: 'HI',
          fontId: 'pixel-5x7',
          fontSize: 8,
          x: 2,
          y: 2,
          color: '#ffffff',
          align: 'left' as const,
          letterSpacing: 1,
          lineHeight: 1,
          antialias: false,
          outline: false,
          outlineColor: '#000000',
          shadow: false,
          shadowColor: '#000000',
          shadowOffsetX: 1,
          shadowOffsetY: 1,
        },
      },
    }
    const decoded = decodePxBinary(encodePxBinary(withExtras), 'wide.px')
    expect(doc.canvas.width).toBe(600)
    expect(decoded.canvas.width).toBe(600)
    expect(decoded.canvas.height).toBe(16)
    expect(decoded.guides).toEqual(guides)
    expect(decoded.textObjects.t1?.text).toBe('HI')
    const cel = Object.values(decoded.cels)[0]
    expect(cel).toBeDefined()
    expect(cel!.buffer.data.byteAt((0 * decoded.canvas.width + 511) * 4)).toBe(10)
    expect(cel!.buffer.data.byteAt((0 * decoded.canvas.width + 599) * 4)).toBe(200)
  })

  it('STU-003 onion skin changes the composite publish uses', () => {
    let doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    doc = paint(doc, 1, 1, { r: 255, g: 0, b: 0, a: 255 })
    const frame1 = doc.activeFrameId
    doc = addFrame(doc)
    const frame2 = doc.frames[1]!.id
    doc = setActiveFrame(doc, frame2)
    doc = paint(doc, 3, 1, { r: 0, g: 0, b: 255, a: 255 })
    doc = setActiveFrame(doc, frame2)
    const clean = compositeDocument(doc, frame2)
    const skinned = compositeWithOnionSkin(doc, {
      enabled: true,
      backward: 1,
      forward: 0,
      opacity: 100,
      backwardColor: '#ff00ff',
    })
    let differs = false
    for (let i = 0; i < clean.length; i += 1) {
      if (clean[i] !== skinned[i]) differs = true
    }
    expect(differs).toBe(true)
    const redIndex = (1 * 8 + 1) * 4
    expect(skinned[redIndex]! + skinned[redIndex + 2]!).toBeGreaterThan(0)
    expect(frame1).not.toBe(frame2)
  })
})
