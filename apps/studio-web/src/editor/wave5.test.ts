import { describe, expect, it } from 'vitest'
import {
  buildDefaultBezierControlPoints,
  buildInitialTransformCorners,
  computeRotatedCanvasPoint,
} from './interaction/useOverlaySessions'
import {
  computeEffectiveBrushSize,
  resolveStrokeActionLabel,
} from './interaction/useStrokeEngine'

describe('Wave 5 extracted overlay and stroke pure helpers', () => {
  it('computes rotated canvas coordinates cleanly for 0 and 90 degree canvas rotations', () => {
    const bounds = { left: 100, top: 50, width: 320, height: 320 }
    expect(computeRotatedCanvasPoint(260, 210, bounds, 32, 32, 10, 0)).toEqual({
      x: 160,
      y: 160,
    })

    const rotated90 = computeRotatedCanvasPoint(260, 50, bounds, 32, 32, 10, 90)
    expect(rotated90.x).toBeCloseTo(0, 6)
    expect(rotated90.y).toBeCloseTo(160, 6)

    const rotatedBottom90 = computeRotatedCanvasPoint(260, 370, bounds, 32, 32, 10, 90)
    expect(rotatedBottom90.x).toBeCloseTo(320, 6)
    expect(rotatedBottom90.y).toBeCloseTo(160, 6)

    expect(
      computeRotatedCanvasPoint(0, 0, { left: 0, top: 0, width: 0, height: 0 }, 32, 32, 10, 0),
    ).toEqual({ x: 0, y: 0 })
  })

  it('builds initial transform corners and default bezier control points', () => {
    expect(buildInitialTransformCorners({ x: 4, y: 6, width: 10, height: 12 })).toEqual({
      tl: { x: 4, y: 6 },
      tr: { x: 14, y: 6 },
      br: { x: 14, y: 18 },
      bl: { x: 4, y: 18 },
    })

    expect(buildDefaultBezierControlPoints({ x: 0, y: 0 }, { x: 20, y: 0 })).toEqual({
      c1: { x: 7, y: 5 },
      c2: { x: 13, y: 5 },
    })
  })

  it('resolves stroke action labels and effective pressure-adjusted brush size', () => {
    expect(
      resolveStrokeActionLabel({
        erasing: true,
        zeroOpacityErase: true,
        activeObjectName: null,
        activeTool: 'brush',
        liquifyMode: 'push',
        lineCurveMode: false,
        shapeMode: 'rect-outline',
        activeBrushMode: 'square',
        isContour: false,
        activeShading: 'off',
      }),
    ).toBe('Erase (0% opacity)')

    expect(
      resolveStrokeActionLabel({
        erasing: false,
        zeroOpacityErase: false,
        activeObjectName: 'Tree',
        activeTool: 'brush',
        liquifyMode: 'push',
        lineCurveMode: false,
        shapeMode: 'rect-outline',
        activeBrushMode: 'square',
        isContour: false,
        activeShading: 'off',
      }),
    ).toBe('Stamp Tree')

    expect(
      resolveStrokeActionLabel({
        erasing: false,
        zeroOpacityErase: false,
        activeObjectName: null,
        activeTool: 'line',
        liquifyMode: 'push',
        lineCurveMode: true,
        shapeMode: 'rect-outline',
        activeBrushMode: 'square',
        isContour: false,
        activeShading: 'off',
      }),
    ).toBe('Bezier Curve')

    expect(
      resolveStrokeActionLabel({
        erasing: false,
        zeroOpacityErase: false,
        activeObjectName: null,
        activeTool: 'rect',
        liquifyMode: 'push',
        lineCurveMode: false,
        shapeMode: 'polygon-filled',
        activeBrushMode: 'square',
        isContour: false,
        activeShading: 'off',
      }),
    ).toBe('Polygon')

    expect(
      computeEffectiveBrushSize({
        baseSize: 10,
        pressure: 0.5,
        curve: 'linear',
        gamma: 1,
        pressureSizeEnabled: true,
        activeTool: 'brush',
      }),
    ).toBe(5)

    expect(
      computeEffectiveBrushSize({
        baseSize: 10,
        pressure: 0.5,
        curve: 'linear',
        gamma: 1,
        pressureSizeEnabled: true,
        activeTool: 'line',
      }),
    ).toBe(10)
  })
})
