import { describe, expect, it } from 'vitest'
import {
  assertPointShape,
  assertRegionDataShape,
  assertRegionFits,
  assertRegionShape,
  clipRegion,
  containsRegion,
  createIndexedRegionData,
  createRegion,
  createRgba8RegionData,
  EMPTY_REGION,
  intersectRegions,
  isRegionEmpty,
  regionByteLength,
  regionPixelCount,
} from './region'

describe('M1.3.3 region model', () => {
  it('uses top-left origin, integer pixel coordinates, and half-open bounds', () => {
    const region = createRegion(2, 3, 4, 5)
    expect(region).toEqual({ x: 2, y: 3, width: 4, height: 5 })
    expect(() => createRegion(1.5, 0, 1, 1)).toThrow('Region x')
    expect(() => createRegion(0, -1, 1, 1)).toThrow('Region y')
    expect(() => createRegion(0, 0, 1.5, 1)).toThrow('Region width')
    expect(() => createRegion(0, 0, 1, -1)).toThrow('Region height')
  })

  it('validates region shape and point shape', () => {
    expect(() => assertRegionShape({ x: 0, y: 0, width: 1, height: 1 })).not.toThrow()
    expect(() => assertRegionShape({ x: 0, y: 0, width: 1.2, height: 1 })).toThrow()
    expect(() => assertPointShape({ x: 1, y: 1 })).not.toThrow()
    expect(() => assertPointShape({ x: -1, y: 1 })).toThrow('Point x')
  })

  it('treats zero width or height as an empty region', () => {
    expect(isRegionEmpty(createRegion(3, 3, 0, 4))).toBe(true)
    expect(isRegionEmpty(createRegion(3, 3, 4, 0))).toBe(true)
    expect(isRegionEmpty(createRegion(3, 3, 1, 1))).toBe(false)
    expect(regionPixelCount(createRegion(0, 0, 4, 5))).toBe(20)
    expect(regionPixelCount(createRegion(0, 0, 0, 5))).toBe(0)
  })

  it('rejects out-of-bounds regions in strict mode and accepts empty origins', () => {
    expect(() => assertRegionFits(createRegion(6, 6, 2, 2), 8, 8)).not.toThrow()
    expect(() => assertRegionFits(createRegion(7, 7, 2, 2), 8, 8)).toThrow(
      'outside buffer bounds',
    )
    expect(() => assertRegionFits(createRegion(8, 0, 0, 1), 8, 8)).not.toThrow()
    expect(() => assertRegionFits(createRegion(9, 0, 0, 1), 8, 8)).toThrow(
      'origin is outside',
    )
  })

  it('clips to bounds with explicit empty result', () => {
    expect(clipRegion(createRegion(2, 2, 4, 4), 8, 8)).toEqual({
      x: 2,
      y: 2,
      width: 4,
      height: 4,
    })
    expect(clipRegion(createRegion(6, 6, 4, 4), 8, 8)).toEqual({
      x: 6,
      y: 6,
      width: 2,
      height: 2,
    })
    expect(clipRegion(createRegion(9, 9, 2, 2), 8, 8)).toEqual(EMPTY_REGION)
    expect(clipRegion(createRegion(3, 3, 0, 2), 8, 8)).toEqual(EMPTY_REGION)
  })

  it('computes intersection and containment', () => {
    const outer = createRegion(0, 0, 8, 8)
    const left = createRegion(0, 0, 4, 4)
    const right = createRegion(2, 2, 4, 4)
    const disjoint = createRegion(6, 6, 2, 2)

    expect(intersectRegions(left, right)).toEqual({
      x: 2,
      y: 2,
      width: 2,
      height: 2,
    })
    expect(intersectRegions(left, disjoint)).toEqual(EMPTY_REGION)
    expect(intersectRegions(left, EMPTY_REGION)).toEqual(EMPTY_REGION)
    expect(containsRegion(outer, left)).toBe(true)
    expect(containsRegion(left, outer)).toBe(false)
    expect(containsRegion(outer, EMPTY_REGION)).toBe(true)
    expect(containsRegion(EMPTY_REGION, left)).toBe(false)
  })

  it('computes byte lengths for Indexed8 and RGBA8', () => {
    const region = createRegion(0, 0, 4, 4)
    expect(regionByteLength('indexed8', region)).toBe(16)
    expect(regionByteLength('rgba8', region)).toBe(64)
  })

  it('creates detached region data and validates its shape', () => {
    const indexed = createIndexedRegionData(2, 3, 'palette-a', 5)
    expect(indexed.indexes).toEqual(new Uint8Array([5, 5, 5, 5, 5, 5]))
    expect(() => assertRegionDataShape(indexed, createRegion(0, 0, 2, 3))).not.toThrow()
    expect(() => assertRegionDataShape(indexed, createRegion(0, 0, 3, 2))).toThrow(
      'dimensions do not match',
    )

    const rgba = createRgba8RegionData(2, 2)
    expect(rgba.pixels).toEqual(new Uint8ClampedArray(16))
    expect(() => assertRegionDataShape(rgba, createRegion(1, 1, 2, 2))).not.toThrow()

    const malformed = { ...indexed, indexes: new Uint8Array(2) }
    expect(() => assertRegionDataShape(malformed, createRegion(0, 0, 2, 3))).toThrow(
      'Expected 6 region bytes',
    )
  })
})
