import { describe, expect, it } from 'vitest'
import { cubicBezierPoints } from './pixquareTools'
import { buildDefaultBezierControlPoints } from './interaction/useOverlaySessions'

describe('Cubic Bezier Curve mode in Line tool', () => {
  it('builds separated default control points for normal lines', () => {
    const controls = buildDefaultBezierControlPoints({ x: 0, y: 0 }, { x: 20, y: 0 })
    expect(controls.c1).toEqual({ x: 7, y: 5 })
    expect(controls.c2).toEqual({ x: 13, y: 5 })
    // Handles should not be identical
    expect(controls.c1).not.toEqual(controls.c2)
  })

  it('builds separated default control points for zero-length and 1px lines without overlapping', () => {
    const p0 = { x: 16, y: 16 }
    const controls = buildDefaultBezierControlPoints(p0, p0)
    // Both handles must be separated and not overlap on the single pixel
    expect(controls.c1).not.toEqual(controls.c2)
    expect(controls.c1).not.toEqual(p0)
    expect(controls.c2).not.toEqual(p0)

    const shortControls = buildDefaultBezierControlPoints({ x: 10, y: 10 }, { x: 11, y: 10 })
    expect(shortControls.c1).not.toEqual(shortControls.c2)
  })

  it('builds separated default control points for vertical and diagonal lines', () => {
    const vertical = buildDefaultBezierControlPoints({ x: 10, y: 0 }, { x: 10, y: 30 })
    expect(vertical.c1).not.toEqual(vertical.c2)
    expect(vertical.c1.y).not.toBe(vertical.c2.y)

    const diagonal = buildDefaultBezierControlPoints({ x: 0, y: 0 }, { x: 30, y: 30 })
    expect(diagonal.c1).not.toEqual(diagonal.c2)
  })

  it('generates continuous rasterized pixel points from cubic bezier curves', () => {
    const p0 = { x: 0, y: 10 }
    const c1 = { x: 10, y: 0 }
    const c2 = { x: 20, y: 20 }
    const p3 = { x: 30, y: 10 }

    const pts = cubicBezierPoints(p0, c1, c2, p3)
    expect(pts.length).toBeGreaterThan(0)
    // Starts at p0 and ends at p3
    expect(pts[0]).toEqual(p0)
    expect(pts[pts.length - 1]).toEqual(p3)

    // Verify raster continuity: adjacent points must be 8-connected (step <= 1 in x and y)
    for (let i = 1; i < pts.length; i += 1) {
      const prev = pts[i - 1]!
      const curr = pts[i]!
      const dx = Math.abs(curr.x - prev.x)
      const dy = Math.abs(curr.y - prev.y)
      expect(Math.max(dx, dy)).toBeLessThanOrEqual(1)
    }
  })

  it('handles degenerate zero-length curves without error or NaN', () => {
    const pt = { x: 5, y: 5 }
    const pts = cubicBezierPoints(pt, pt, pt, pt)
    expect(pts).toEqual([pt])
  })
})
