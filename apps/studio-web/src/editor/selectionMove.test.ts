import { describe, expect, it } from 'vitest'
import { createWorkingPixelBuffer } from '@pxlb/engine'
import {
  applySelectionMoveToMaterializedCel,
  buildEditorSelectionFromMask,
  createEditorDocument,
  createSelectionMaskFromShape,
  isPointInEditorSelection,
  shiftEditorSelectionMask,
  type EditorSelection,
} from './model'
import { isArrowKeyBlockedTarget } from './hooks/useKeyboardShortcuts'

function makeSelection(
  width: number,
  height: number,
  coords: readonly { readonly x: number; readonly y: number }[],
  offCanvasCoords?: readonly { readonly x: number; readonly y: number }[],
): EditorSelection {
  const mask = new Uint8Array(width * height)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const pt of coords) {
    if (pt.x >= 0 && pt.y >= 0 && pt.x < width && pt.y < height) {
      mask[pt.y * width + pt.x] = 1
    }
    minX = Math.min(minX, pt.x)
    minY = Math.min(minY, pt.y)
    maxX = Math.max(maxX, pt.x)
    maxY = Math.max(maxY, pt.y)
  }
  if (offCanvasCoords) {
    for (const pt of offCanvasCoords) {
      minX = Math.min(minX, pt.x)
      minY = Math.min(minY, pt.y)
      maxX = Math.max(maxX, pt.x)
      maxY = Math.max(maxY, pt.y)
    }
  }
  return {
    rect: {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    },
    mask,
    docWidth: width,
    docHeight: height,
    ...(offCanvasCoords && offCanvasCoords.length > 0 ? { offCanvasCoords } : {}),
  }
}

function readRgbaTuple(working: ReturnType<typeof createWorkingPixelBuffer>, x: number, y: number, w: number): [number, number, number, number] {
  const base = (y * w + x) * 4
  return [
    working.readByte(base),
    working.readByte(base + 1),
    working.readByte(base + 2),
    working.readByte(base + 3),
  ]
}

function writeRgbaTuple(
  working: ReturnType<typeof createWorkingPixelBuffer>,
  x: number,
  y: number,
  w: number,
  rgba: readonly [number, number, number, number],
): void {
  const base = (y * w + x) * 4
  working.writeByte(base, rgba[0])
  working.writeByte(base + 1, rgba[1])
  working.writeByte(base + 2, rgba[2])
  working.writeByte(base + 3, rgba[3])
}

describe('Selection hit-test, move, clone-drag, and arrow guard helpers', () => {
  it('checks mask pixels and off-canvas coords accurately in isPointInEditorSelection', () => {
    expect(isPointInEditorSelection(null, { x: 2, y: 2 })).toBe(false)

    // Ellipse 7x7 inside 16x16 leaves bounding-box corners (2,2) unselected
    const rawMask = createSelectionMaskFromShape(
      'ellipse',
      [
        { x: 2, y: 2 },
        { x: 8, y: 8 },
      ],
      16,
      16,
    )!
    const ellipseSel = buildEditorSelectionFromMask(rawMask, 16, 16)
    expect(ellipseSel).not.toBeNull()
    expect(isPointInEditorSelection(ellipseSel, { x: 5, y: 5 })).toBe(true)
    expect(isPointInEditorSelection(ellipseSel, { x: 2, y: 2 })).toBe(false)

    const shifted = shiftEditorSelectionMask(ellipseSel!, -5, 0)
    expect(shifted).not.toBeNull()
    expect(shifted!.offCanvasCoords?.length ?? 0).toBeGreaterThan(0)
    // Center moved from x=5 to x=0, left edge moved off-canvas to negative x
    expect(isPointInEditorSelection(shifted, { x: 0, y: 5 })).toBe(true)
    expect(isPointInEditorSelection(shifted, { x: -1, y: 5 })).toBe(true)
    expect(isPointInEditorSelection(shifted, { x: -10, y: 5 })).toBe(false)
  })

  it('supports indexed8 standard move and Alt+Drag clone-drag with off-canvas retention', () => {
    const palette = createEditorDocument(8, 8, 'Test').document.palette
    const baseWorking = createWorkingPixelBuffer('indexed8', 8, 8, palette.id)
    // Paint pixel 2 at (1,1) and (2,1), plus marker pixel 3 at (6,6)
    baseWorking.writeByte(1 * 8 + 1, 2)
    baseWorking.writeByte(1 * 8 + 2, 2)
    baseWorking.writeByte(6 * 8 + 6, 3)

    const sel = makeSelection(8, 8, [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 2 }, // empty pixel in selection
    ])

    // Standard move (+3, +2)
    const moved = applySelectionMoveToMaterializedCel(baseWorking, [], 8, 8, sel, 3, 2, palette, {
      clone: false,
    })
    expect(moved.working.readByte(1 * 8 + 1)).toBe(0)
    expect(moved.working.readByte(1 * 8 + 2)).toBe(0)
    expect(moved.working.readByte(3 * 8 + 4)).toBe(2)
    expect(moved.working.readByte(3 * 8 + 5)).toBe(2)
    expect(moved.working.readByte(6 * 8 + 6)).toBe(3)

    // Clone move (+3, +2) keeps original pixels intact
    const cloned = applySelectionMoveToMaterializedCel(baseWorking, [], 8, 8, sel, 3, 2, palette, {
      clone: true,
    })
    expect(cloned.working.readByte(1 * 8 + 1)).toBe(2)
    expect(cloned.working.readByte(1 * 8 + 2)).toBe(2)
    expect(cloned.working.readByte(3 * 8 + 4)).toBe(2)
    expect(cloned.working.readByte(3 * 8 + 5)).toBe(2)

    // Push off-canvas (+7, 0) then bring back (-7, 0) without clipping
    const offRes = applySelectionMoveToMaterializedCel(baseWorking, [], 8, 8, sel, 7, 0, palette)
    expect(offRes.working.readByte(1 * 8 + 1)).toBe(0)
    expect(offRes.offCanvasPixels).toEqual([
      { x: 8, y: 1, value: 2 },
      { x: 9, y: 1, value: 2 },
    ])
    const shiftedSel = shiftEditorSelectionMask(sel, 7, 0)!
    const backRes = applySelectionMoveToMaterializedCel(
      offRes.working,
      offRes.offCanvasPixels,
      8,
      8,
      shiftedSel,
      -7,
      0,
      palette,
    )
    expect(backRes.working.readByte(1 * 8 + 1)).toBe(2)
    expect(backRes.working.readByte(1 * 8 + 2)).toBe(2)
    expect(backRes.offCanvasPixels).toEqual([])
  })

  it('preserves semi-transparent rgba8 alpha and does not overwrite with transparent selected cells', () => {
    const palette = createEditorDocument(8, 8, 'TestRgba', undefined, 'rgba8').document.palette
    const baseWorking = createWorkingPixelBuffer('rgba8', 8, 8)
    const semiRed = [220, 40, 50, 128] as const
    const opaqueBlue = [40, 90, 240, 255] as const
    writeRgbaTuple(baseWorking, 2, 2, 8, semiRed)
    writeRgbaTuple(baseWorking, 4, 2, 8, opaqueBlue) // Destination has blue; (3,2) is transparent inside selection

    const sel = makeSelection(8, 8, [
      { x: 2, y: 2 },
      { x: 3, y: 2 }, // alpha === 0 inside selection
    ])

    const cloned = applySelectionMoveToMaterializedCel(baseWorking, [], 8, 8, sel, 1, 0, palette, {
      clone: true,
    })
    expect(readRgbaTuple(cloned.working, 2, 2, 8)).toEqual([...semiRed])
    expect(readRgbaTuple(cloned.working, 3, 2, 8)).toEqual([...semiRed])
    expect(readRgbaTuple(cloned.working, 4, 2, 8)).toEqual([...opaqueBlue])
  })

  it('blocks arrow nudge when focus is in inputs, range sliders, dialogs, or tablists', () => {
    expect(isArrowKeyBlockedTarget(null)).toBe(false)

    const fakeClosest = (matchesSelector: string | null) => ({
      closest: (selector: string) =>
        matchesSelector !== null && selector.includes(matchesSelector) ? {} : null,
    })

    const origHtmlElement = (globalThis as { HTMLElement?: unknown }).HTMLElement
    class FakeHtmlElement {
      tagName: string
      isContentEditable: boolean
      private matchRole: string | null
      constructor(tagName: string, isContentEditable = false, matchRole: string | null = null) {
        this.tagName = tagName
        this.isContentEditable = isContentEditable
        this.matchRole = matchRole
      }
      closest(selector: string) {
        return fakeClosest(this.matchRole).closest(selector)
      }
    }
    ;(globalThis as { HTMLElement?: unknown }).HTMLElement = FakeHtmlElement

    try {
      expect(isArrowKeyBlockedTarget(new FakeHtmlElement('INPUT') as unknown as EventTarget)).toBe(true)
      expect(isArrowKeyBlockedTarget(new FakeHtmlElement('TEXTAREA') as unknown as EventTarget)).toBe(true)
      expect(isArrowKeyBlockedTarget(new FakeHtmlElement('SELECT') as unknown as EventTarget)).toBe(true)
      expect(isArrowKeyBlockedTarget(new FakeHtmlElement('DIV', true) as unknown as EventTarget)).toBe(true)
      expect(
        isArrowKeyBlockedTarget(
          new FakeHtmlElement('BUTTON', false, 'role="tablist"') as unknown as EventTarget,
        ),
      ).toBe(true)
      expect(
        isArrowKeyBlockedTarget(
          new FakeHtmlElement('DIV', false, 'role="dialog"') as unknown as EventTarget,
        ),
      ).toBe(true)
      expect(
        isArrowKeyBlockedTarget(new FakeHtmlElement('BUTTON', false, null) as unknown as EventTarget),
      ).toBe(false)
      expect(
        isArrowKeyBlockedTarget(new FakeHtmlElement('CANVAS', false, null) as unknown as EventTarget),
      ).toBe(false)
    } finally {
      ;(globalThis as { HTMLElement?: unknown }).HTMLElement = origHtmlElement
    }
  })
})
