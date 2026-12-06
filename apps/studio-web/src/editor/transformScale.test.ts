import { describe, expect, it } from 'vitest'
import { pointHitsTransformedSelection, scaleFromTransformHandle } from './pixquareTools'

describe('selection transform handles', () => {
  it('scales the east handle along a 90 degree rotation instead of document X', () => {
    const upright = scaleFromTransformHandle({
      kind: 'e',
      dxDoc: 8,
      dyDoc: 0,
      rotationDeg: 0,
      width: 16,
      height: 16,
      startScaleX: 1,
      startScaleY: 1,
      shiftLock: false,
    })
    expect(upright.scaleX).toBe(2)
    expect(upright.scaleY).toBe(1)

    const turned = scaleFromTransformHandle({
      kind: 'e',
      dxDoc: 8,
      dyDoc: 0,
      rotationDeg: 90,
      width: 16,
      height: 16,
      startScaleX: 1,
      startScaleY: 1,
      shiftLock: false,
    })
    expect(turned.scaleX).toBe(1)
    expect(turned.scaleY).toBe(1)
  })

  it('lets a handle drag through the center and flip the scale', () => {
    const flipped = scaleFromTransformHandle({
      kind: 'e',
      dxDoc: -16,
      dyDoc: 0,
      rotationDeg: 0,
      width: 16,
      height: 16,
      startScaleX: 1,
      startScaleY: 1,
      shiftLock: false,
    })
    expect(flipped.scaleX).toBeLessThan(0)
    expect(flipped.scaleY).toBe(1)
  })

  it('hits the rotated selection and misses the old axis-aligned box', () => {
    const rect = { x: 0, y: 0, width: 10, height: 4 }
    expect(
      pointHitsTransformedSelection({ x: 5, y: -4 }, rect, 0, 0, 1, 1, 90),
    ).toBe(true)
    expect(
      pointHitsTransformedSelection({ x: 20, y: 2 }, rect, 0, 0, 1, 1, 90),
    ).toBe(false)
  })
})
