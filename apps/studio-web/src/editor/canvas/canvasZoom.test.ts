import { describe, expect, it } from 'vitest'
import {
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
    expect((pointerX - next.pan.x) / next.zoom).toBeCloseTo(beforeX, 0)
    expect((pointerY - next.pan.y) / next.zoom).toBeCloseTo(beforeY, 0)
    expect(next.zoom).toBe(4)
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
