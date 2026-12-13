import { describe, expect, it } from 'vitest'
import {
  computeTwoFingerPinchPanZoom,
  fitContentView,
  fitContentZoom,
  nextZoomStep,
  zoomContentTowardPointer,
} from './canvasZoom'

describe('canvasZoom', () => {
  it('keeps the point under the pointer when zoom changes', () => {
    const zoom = 2
    const pan = { x: 10, y: 20 }
    const pointerX = 40
    const pointerY = 50
    const beforeX = (pointerX - pan.x) / zoom
    const beforeY = (pointerY - pan.y) / zoom
    const next = zoomContentTowardPointer({
      zoom,
      pan,
      contentWidth: 32,
      contentHeight: 32,
      pointerX,
      pointerY,
      nextZoom: 4,
    })
    expect((pointerX - next.pan.x) / next.zoom).toBeCloseTo(beforeX, 2)
    expect((pointerY - next.pan.y) / next.zoom).toBeCloseTo(beforeY, 2)
    expect(next.zoom).toBe(4)

    // Incremental zoom with non-integer pan preserves subpixel focus without integer drift
    const step1 = zoomContentTowardPointer({
      zoom: 2,
      pan: { x: 10, y: 20 },
      contentWidth: 32,
      contentHeight: 32,
      pointerX: 43,
      pointerY: 57,
      nextZoom: 2.35,
    })
    expect((43 - step1.pan.x) / step1.zoom).toBeCloseTo((43 - 10) / 2, 2)
    expect((57 - step1.pan.y) / step1.zoom).toBeCloseTo((57 - 20) / 2, 2)
  })

  it('supports pure two-finger pan, pure pinch zoom, and simultaneous pinch+pan with focus preservation', () => {
    // Pure two-finger pan (same spread, shifted midpoint)
    const panned = computeTwoFingerPinchPanZoom({
      startDist: 100,
      startMidX: 120,
      startMidY: 140,
      startZoom: 2,
      startPan: { x: 20, y: 30 },
      currentDist: 100,
      currentMidX: 185,
      currentMidY: 95,
    })
    expect(panned.zoom).toBe(2)
    expect(panned.pan).toEqual({ x: 85, y: -15 })

    // Pure two-finger pinch zoom (double spread, stationary midpoint)
    const zoomed = computeTwoFingerPinchPanZoom({
      startDist: 100,
      startMidX: 120,
      startMidY: 140,
      startZoom: 2,
      startPan: { x: 20, y: 30 },
      currentDist: 200,
      currentMidX: 120,
      currentMidY: 140,
    })
    expect(zoomed.zoom).toBe(4)
    expect((120 - zoomed.pan.x) / zoomed.zoom).toBeCloseTo((120 - 20) / 2, 2)
    expect((140 - zoomed.pan.y) / zoomed.zoom).toBeCloseTo((140 - 30) / 2, 2)

    // Simultaneous pinch+pan preserves content point from start midpoint under moving midpoint
    const combo = computeTwoFingerPinchPanZoom({
      startDist: 100,
      startMidX: 120,
      startMidY: 140,
      startZoom: 2,
      startPan: { x: 20, y: 30 },
      currentDist: 150,
      currentMidX: 170,
      currentMidY: 110,
    })
    expect(combo.zoom).toBe(3)
    expect((170 - combo.pan.x) / combo.zoom).toBeCloseTo((120 - 20) / 2, 2)
    expect((110 - combo.pan.y) / combo.zoom).toBeCloseTo((140 - 30) / 2, 2)
  })

  it('fits content that is larger than the viewport below 100%', () => {
    const zoom = fitContentZoom(200, 200, 800, 800, 40)
    expect(zoom).toBeLessThan(1)
    expect(zoom).toBeGreaterThanOrEqual(0.25)
  })

  it('centers the fitted content', () => {
    const view = fitContentView(400, 300, 100, 100, 40)
    expect(view.zoom).toBeGreaterThanOrEqual(1)
    expect(view.panX).toBe(Math.round((400 - 100 * view.zoom) / 2))
    expect(view.panY).toBe(Math.round((300 - 100 * view.zoom) / 2))
  })

  it('walks the zoom ladder without passing the ends', () => {
    expect(nextZoomStep(1, 1)).toBeGreaterThan(1)
    expect(nextZoomStep(1, -1)).toBeLessThan(1)
    expect(nextZoomStep(0.25, -1)).toBe(0.25)
    expect(nextZoomStep(24, 1)).toBe(24)
  })
})

