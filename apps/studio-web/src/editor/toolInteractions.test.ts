import { describe, expect, it } from 'vitest'
import { addFrame, findCel, setActiveFrame, setCelBuffer } from '@pxlb/document'
import { commitWorkingBuffer, createWorkingFromImmutable, immutableReadPaletteIndex } from '@pxlb/engine'
import { commitHistory, createHistory, redoHistory, undoHistory } from './history'
import { deserializeDocument, serializeDocument } from './persistence'
import { decodePxBinary, encodePxBinary } from './pxFormat'
import {
  buildEditorSelectionFromMask,
  compositeDocument,
  createEditorDocument,
  createSelectionMaskFromShape,
  eraseSegment,
  flipWorkingBuffer,
  paintSegment,
  rotateWorkingBuffer90,
  syncLinkedCelBuffer,
} from './model'

function pixelAt(buf: Uint8ClampedArray, width: number, x: number, y: number) {
  const off = (y * width + x) * 4
  return { r: buf[off] ?? 0, g: buf[off + 1] ?? 0, b: buf[off + 2] ?? 0, a: buf[off + 3] ?? 0 }
}

describe('Phase 5 cross-tool interaction & .pxlb compatibility regression suite', () => {
  it('supports Drawing -> Undo -> Redo cleanly', () => {
    const base = createEditorDocument(8, 8, 'DrawUndoRedo')
    let history = createHistory(base)

    const drawnDoc = paintSegment(base, { x: 1, y: 1 }, { x: 4, y: 1 }, 2)
    history = commitHistory(history, { document: drawnDoc, activeLayerId: base.activeLayerId }, 'Brush')

    const celDrawn = findCel(history.present.document, base.activeLayerId, drawnDoc.activeFrameId)!
    expect(immutableReadPaletteIndex(celDrawn.buffer, 1 * 8 + 2)).toBe(2)

    history = undoHistory(history)
    const celUndone = findCel(history.present.document, base.activeLayerId, history.present.document.activeFrameId)!
    expect(immutableReadPaletteIndex(celUndone.buffer, 1 * 8 + 2)).toBe(0)

    history = redoHistory(history)
    const celRedone = findCel(history.present.document, base.activeLayerId, history.present.document.activeFrameId)!
    expect(immutableReadPaletteIndex(celRedone.buffer, 1 * 8 + 2)).toBe(2)
  })

  it('supports Drawing -> Change layer -> Continue drawing without disturbing original layer', () => {
    const base = createEditorDocument(8, 8, 'LayerSwitch')
    const upperId = base.activeLayerId
    const baseId = base.document.rootLayerIds[0]!

    const step1 = paintSegment(base, { x: 2, y: 2 }, { x: 2, y: 2 }, 2)
    const step2 = paintSegment({ document: step1, activeLayerId: baseId }, { x: 5, y: 5 }, { x: 5, y: 5 }, 3)

    const upperCel = findCel(step2, upperId, step2.activeFrameId)!
    const baseCel = findCel(step2, baseId, step2.activeFrameId)!
    expect(immutableReadPaletteIndex(upperCel.buffer, 2 * 8 + 2)).toBe(2)
    expect(immutableReadPaletteIndex(upperCel.buffer, 5 * 8 + 5)).toBe(0)
    expect(immutableReadPaletteIndex(baseCel.buffer, 5 * 8 + 5)).toBe(3)
    expect(immutableReadPaletteIndex(baseCel.buffer, 2 * 8 + 2)).toBe(0)
  })

  it('supports Selection -> Transform -> Undo cleanly with mask isolation', () => {
    const base = createEditorDocument(8, 8, 'SelTransformUndo')
    let history = createHistory(base)

    let paintedDoc = paintSegment(base, { x: 2, y: 2 }, { x: 2, y: 2 }, 2)
    paintedDoc = paintSegment({ document: paintedDoc, activeLayerId: base.activeLayerId }, { x: 1, y: 1 }, { x: 1, y: 1 }, 4)
    history = commitHistory(history, { document: paintedDoc, activeLayerId: base.activeLayerId }, 'Paint')

    const mask = createSelectionMaskFromShape(
      'ellipse',
      [
        { x: 2, y: 2 },
        { x: 4, y: 4 },
      ],
      8,
      8,
    )!
    const sel = buildEditorSelectionFromMask(mask, 8, 8)!
    const cel = findCel(history.present.document, base.activeLayerId, history.present.document.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    flipWorkingBuffer(working, 8, 8, 'horizontal', history.present.document.palette, sel.rect, sel.mask)
    rotateWorkingBuffer90(working, 8, 8, history.present.document.palette, sel.rect, sel.mask)
    const transformedDoc = syncLinkedCelBuffer(
      history.present.document,
      cel.id,
      commitWorkingBuffer(working),
      { offsetX: 0, offsetY: 0 },
    )
    history = commitHistory(history, { document: transformedDoc, activeLayerId: base.activeLayerId }, 'Transform')

    // Unselected pixel (1,1) stays intact; (2,2) moved
    const afterCel = findCel(history.present.document, base.activeLayerId, history.present.document.activeFrameId)!
    expect(immutableReadPaletteIndex(afterCel.buffer, 1 * 8 + 1)).toBe(4)
    expect(immutableReadPaletteIndex(afterCel.buffer, 2 * 8 + 2)).toBe(0)

    // Undo restores original (2,2)
    history = undoHistory(history)
    const undoneCel = findCel(history.present.document, base.activeLayerId, history.present.document.activeFrameId)!
    expect(immutableReadPaletteIndex(undoneCel.buffer, 2 * 8 + 2)).toBe(2)
    expect(undoneCel.buffer).not.toBeNull()
  })

  it('supports Eraser -> Undo -> Redo cleanly', () => {
    const base = createEditorDocument(8, 8, 'EraseUndoRedo')
    let history = createHistory(base)

    const paintedDoc = paintSegment(base, { x: 3, y: 3 }, { x: 3, y: 3 }, 2)
    history = commitHistory(history, { document: paintedDoc, activeLayerId: base.activeLayerId }, 'Paint')

    const erasedDoc = eraseSegment({ document: paintedDoc, activeLayerId: base.activeLayerId }, { x: 3, y: 3 }, { x: 3, y: 3 })
    history = commitHistory(history, { document: erasedDoc, activeLayerId: base.activeLayerId }, 'Erase')
    expect(
      immutableReadPaletteIndex(
        findCel(history.present.document, base.activeLayerId, history.present.document.activeFrameId)!.buffer,
        3 * 8 + 3,
      ),
    ).toBe(0)

    history = undoHistory(history)
    expect(
      immutableReadPaletteIndex(
        findCel(history.present.document, base.activeLayerId, history.present.document.activeFrameId)!.buffer,
        3 * 8 + 3,
      ),
    ).toBe(2)

    history = redoHistory(history)
    expect(
      immutableReadPaletteIndex(
        findCel(history.present.document, base.activeLayerId, history.present.document.activeFrameId)!.buffer,
        3 * 8 + 3,
      ),
    ).toBe(0)
  })

  it('supports Create frame -> Edit frame -> Frame compositing / playback step', () => {
    const base = createEditorDocument(8, 8, 'AnimWorkflow')
    const f1Doc = paintSegment(base, { x: 1, y: 1 }, { x: 1, y: 1 }, 2)
    let f2Doc = addFrame(f1Doc, { activate: true })
    f2Doc = paintSegment({ document: f2Doc, activeLayerId: base.activeLayerId }, { x: 6, y: 6 }, { x: 6, y: 6 }, 3)

    const f1Comp = compositeDocument(setActiveFrame(f2Doc, f2Doc.frames[0]!.id))
    const f2Comp = compositeDocument(f2Doc)

    expect(pixelAt(f1Comp, 8, 1, 1).r).not.toBe(255)
    expect(pixelAt(f1Comp, 8, 6, 6)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    expect(pixelAt(f2Comp, 8, 1, 1)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    expect(pixelAt(f2Comp, 8, 6, 6).b).not.toBe(255)
  })

  it('preserves existing .pxlb JSON serialization and .px binary round-trip compatibility', () => {
    const base = createEditorDocument(12, 8, 'PxlbCompat')
    let doc = paintSegment(base, { x: 2, y: 3 }, { x: 7, y: 3 }, 2)
    doc = addFrame(doc, { activate: true })
    const cel2 = findCel(doc, base.activeLayerId, doc.activeFrameId)!
    const working2 = createWorkingFromImmutable(cel2.buffer)
    working2.writeByte(4 * 12 + 9, 3)
    doc = setCelBuffer(doc, cel2.id, commitWorkingBuffer(working2))

    // .pxlb JSON serialization round-trip
    const pxlbJson = serializeDocument(doc)
    const restoredPxlb = deserializeDocument(pxlbJson)
    expect(restoredPxlb).not.toBeNull()
    expect(restoredPxlb!.canvas).toEqual(doc.canvas)
    expect(restoredPxlb!.frames.length).toBe(2)
    expect(
      immutableReadPaletteIndex(
        findCel(restoredPxlb!, base.activeLayerId, restoredPxlb!.frames[0]!.id)!.buffer,
        3 * 12 + 4,
      ),
    ).toBe(2)
    expect(
      immutableReadPaletteIndex(
        findCel(restoredPxlb!, base.activeLayerId, restoredPxlb!.frames[1]!.id)!.buffer,
        4 * 12 + 9,
      ),
    ).toBe(3)

    // .px binary round-trip compatibility
    const pxBytes = encodePxBinary(doc)
    const decodedPx = decodePxBinary(pxBytes, 'PxlbCompat.px')
    expect(decodedPx.canvas).toMatchObject({ width: 12, height: 8 })
    expect(decodedPx.frames.length).toBe(2)
  })
})
