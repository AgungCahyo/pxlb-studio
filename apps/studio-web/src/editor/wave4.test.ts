import { describe, expect, it, vi } from 'vitest'
import {
  computeFocusPixelPan,
  computeViewportFittedZoom,
  computeWheelZoomFactor,
} from './hooks/useViewportZoomPan'
import {
  dedupePolygonPoints,
  filterOutSelectedOffCanvasPixels,
} from './controllers/useSelectionClipboard'
import {
  dispatchGestureAction,
  isEditableInputTag,
} from './hooks/useKeyboardShortcuts'

describe('Wave 4 extracted pure helpers', () => {
  it('computes wheel zoom factors for pixel, line, and page delta modes', () => {
    expect(computeWheelZoomFactor(0, 0)).toBeNull()
    const zoomIn = computeWheelZoomFactor(-100, 0)
    const zoomOut = computeWheelZoomFactor(100, 0)
    expect(zoomIn).not.toBeNull()
    expect(zoomOut).not.toBeNull()
    expect(zoomIn!).toBeGreaterThan(1)
    expect(zoomOut!).toBeLessThan(1)
    expect(computeWheelZoomFactor(-1000, 0)).toBeCloseTo(Math.exp(240 * 0.00186), 8)
    expect(computeWheelZoomFactor(10, 1)).toBeCloseTo(Math.exp(-240 * 0.00186), 8)
    expect(computeWheelZoomFactor(1, 2)).toBeCloseTo(Math.exp(-240 * 0.00186), 8)
  })

  it('computes viewport fitted zoom and focus pixel pan offsets', () => {
    expect(computeViewportFittedZoom(0, 0, 0, 0, 32, 32)).toBe(12)
    expect(computeViewportFittedZoom(180, 180, 20, 20, 32, 32)).toBe(4)
    expect(computeViewportFittedZoom(150, 150, 20, 20, 32, 32)).toBe(3.5)
    expect(computeViewportFittedZoom(2000, 1200, 0, 0, 32, 32)).toBe(12)

    expect(computeFocusPixelPan(15, 15, 32, 32, 8)).toEqual({ x: 4, y: 4 })
    expect(computeFocusPixelPan(0, 31, 32, 32, 4)).toEqual({ x: 62, y: -62 })
  })

  it('deduplicates consecutive polygon points and filters cleared off-canvas pixels', () => {
    expect(
      dedupePolygonPoints([
        { x: 1, y: 2 },
        { x: 1, y: 2 },
        { x: 5, y: 2 },
        { x: 5, y: 6 },
        { x: 5, y: 6 },
        { x: 1, y: 2 },
      ]),
    ).toEqual([
      { x: 1, y: 2 },
      { x: 5, y: 2 },
      { x: 5, y: 6 },
      { x: 1, y: 2 },
    ])

    const off = [
      { x: -1, y: 0, value: 1 },
      { x: 35, y: 4, value: 2 },
    ]
    expect(filterOutSelectedOffCanvasPixels(off, [{ x: -1, y: 0 }])).toEqual([off[1]])
    expect(filterOutSelectedOffCanvasPixels(off, undefined)).toBe(off)
  })

  it('guards editable input elements and dispatches gesture actions', () => {
    expect(isEditableInputTag('TEXTAREA', undefined, false)).toBe(true)
    expect(isEditableInputTag('SELECT', undefined, false)).toBe(true)
    expect(isEditableInputTag('DIV', undefined, true)).toBe(true)
    expect(isEditableInputTag('INPUT', 'text', false)).toBe(true)
    expect(isEditableInputTag('INPUT', 'range', false)).toBe(false)
    expect(isEditableInputTag('INPUT', 'color', false)).toBe(false)
    expect(isEditableInputTag('CANVAS', undefined, false)).toBe(false)

    const handlers = {
      undo: vi.fn(),
      redo: vi.fn(),
      selectTool: vi.fn(),
      stepFrame: vi.fn(),
      fitView: vi.fn(),
    }
    dispatchGestureAction('undo', handlers)
    dispatchGestureAction('redo', handlers)
    dispatchGestureAction('eyedropper', handlers)
    dispatchGestureAction('next-frame', handlers)
    dispatchGestureAction('prev-frame', handlers)
    dispatchGestureAction('fit-view', handlers)

    expect(handlers.undo).toHaveBeenCalledTimes(1)
    expect(handlers.redo).toHaveBeenCalledTimes(1)
    expect(handlers.selectTool).toHaveBeenCalledWith('eyedropper')
    expect(handlers.stepFrame).toHaveBeenNthCalledWith(1, 1)
    expect(handlers.stepFrame).toHaveBeenNthCalledWith(2, -1)
    expect(handlers.fitView).toHaveBeenCalledTimes(1)
  })
})
