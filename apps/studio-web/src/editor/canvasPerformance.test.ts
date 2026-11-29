import { describe, expect, it } from 'vitest'
import {
  clientToDocumentPixel,
  clientToDocumentPosition,
  filterPixelPerfect,
  linePoints,
  type Point,
} from './model'
import {
  MAX_BACKING_AREA,
  MAX_BACKING_DIMENSION,
  computeBackingStoreSize,
} from './render'
import { buildSurfaceTransform } from './hooks/useViewportZoomPan'
import { resolveStateAction } from './state/useSyncedState'
import {
  STROKE_CURVE_MIN_CHORD,
  createStrokePath,
  extendStrokePath,
  type FloatPoint,
} from './utils/strokePath'

/** Rasterise like the stroke engine: Bresenham between consecutive pixel targets. */
function rasterise(start: Point, targets: readonly Point[]): Point[] {
  const out: Point[] = []
  let last = start
  for (const t of targets) {
    out.push(...linePoints(last, t))
    last = t
  }
  return out
}

function circleSamples(radius: number, count: number, cx = 100, cy = 100): FloatPoint[] {
  const out: FloatPoint[] = []
  for (let i = 0; i <= count; i += 1) {
    const a = (i / count) * Math.PI * 2
    out.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius })
  }
  return out
}

function legacyPath(samples: readonly FloatPoint[]): Point[] {
  const px = samples.map((s) => ({ x: Math.floor(s.x), y: Math.floor(s.y) }))
  return rasterise(px[0] as Point, px.slice(1))
}

function smoothPath(samples: readonly FloatPoint[]): Point[] {
  const first = samples[0] as FloatPoint
  const state = createStrokePath(first)
  const targets: Point[] = []
  for (const s of samples.slice(1)) targets.push(...extendStrokePath(state, s))
  return rasterise({ x: Math.floor(first.x), y: Math.floor(first.y) }, targets)
}

function meanDeviation(points: readonly Point[], radius: number, c = 100): number {
  let sum = 0
  for (const p of points) sum += Math.abs(Math.hypot(p.x + 0.5 - c, p.y + 0.5 - c) - radius)
  return sum / points.length
}

describe('stroke path interpolation', () => {
  it('is gap-free (8-connected) even for very sparse samples', () => {
    for (const count of [5, 6, 8, 12]) {
      const raster = smoothPath(circleSamples(40, count))
      for (let i = 1; i < raster.length; i += 1) {
        const a = raster[i - 1] as Point
        const b = raster[i] as Point
        expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeLessThanOrEqual(1)
      }
    }
  })

  it('follows a curved stroke closer than straight Bresenham chords when samples are sparse', () => {
    for (const [count, factor] of [
      [12, 0.8],
      [8, 0.7],
      [6, 0.6],
    ] as const) {
      const samples = circleSamples(40, count)
      const smooth = meanDeviation(smoothPath(samples), 40)
      const legacy = meanDeviation(legacyPath(samples), 40)
      expect(smooth).toBeLessThan(legacy * factor)
    }
  })

  it('keeps legacy output for dense samples (short chords) so slow strokes are unchanged', () => {
    const samples = circleSamples(40, 120) // chord ~2px < STROKE_CURVE_MIN_CHORD
    expect(STROKE_CURVE_MIN_CHORD).toBeGreaterThan(2.1)
    expect(smoothPath(samples)).toEqual(legacyPath(samples))
  })

  it('passes through every sample: the last target is exactly the cursor pixel', () => {
    const samples = circleSamples(30, 7)
    const state = createStrokePath(samples[0] as FloatPoint)
    for (const s of samples.slice(1)) {
      const targets = extendStrokePath(state, s)
      expect(targets[targets.length - 1]).toEqual({ x: Math.floor(s.x), y: Math.floor(s.y) })
    }
  })

  it('does not bend straight lines or sharp corners', () => {
    const state = createStrokePath({ x: 10, y: 10 })
    const along = extendStrokePath(state, { x: 40, y: 10 })
    expect(along.every((p) => p.y === 10)).toBe(true)
    const corner = extendStrokePath(state, { x: 40, y: 40 }) // 90 degree turn
    const raster = rasterise({ x: 40, y: 10 }, corner)
    expect(raster.every((p) => p.x === 40)).toBe(true)
  })

  it('survives pixel-perfect filtering without L-corners and stays connected', () => {
    const raw = smoothPath(circleSamples(40, 8))
    const dedup = raw.filter((p, i) => i === 0 || p.x !== (raw[i - 1] as Point).x || p.y !== (raw[i - 1] as Point).y)
    const filtered = filterPixelPerfect(dedup)
    expect(filtered.length).toBeLessThanOrEqual(dedup.length)
    for (let i = 2; i < filtered.length; i += 1) {
      const a = filtered[i - 2] as Point
      const b = filtered[i - 1] as Point
      const c = filtered[i] as Point
      const isL = (a.x === b.x || a.y === b.y) && (b.x === c.x || b.y === c.y) && a.x !== c.x && a.y !== c.y && Math.abs(a.x - c.x) === 1 && Math.abs(a.y - c.y) === 1
      expect(isL).toBe(false)
    }
    for (let i = 1; i < filtered.length; i += 1) {
      const a = filtered[i - 1] as Point
      const b = filtered[i] as Point
      expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeLessThanOrEqual(1)
    }
  })

  it('ignores non-finite samples without throwing', () => {
    const state = createStrokePath({ x: 5, y: 5 })
    expect(() => extendStrokePath(state, { x: Number.NaN, y: 3 })).not.toThrow()
  })

  it('is cheap per pointer event (performance budget)', () => {
    const samples = circleSamples(200, 4000, 300, 300)
    const state = createStrokePath(samples[0] as FloatPoint)
    const start = performance.now()
    let emitted = 0
    for (const s of samples.slice(1)) emitted += extendStrokePath(state, s).length
    const perEvent = (performance.now() - start) / samples.length
    expect(emitted).toBeGreaterThan(0)
    expect(perEvent).toBeLessThan(0.05) // ms per sample; budget is generous
  })
})

describe('client -> document coordinates', () => {
  const bounds = { left: 100, top: 50, width: 640, height: 320 }
  it('floor(position) equals the legacy pixel conversion (no rotation and rotated)', () => {
    for (const rot of [0, 90, 37]) {
      for (let i = 0; i < 40; i += 1) {
        const cx = 90 + i * 17.3
        const cy = 40 + i * 9.1
        const pos = clientToDocumentPosition(cx, cy, bounds, 64, 32, 10, rot)
        const px = clientToDocumentPixel(cx, cy, bounds, 64, 32, 10, rot)
        expect(px).toEqual({ x: Math.floor(pos.x), y: Math.floor(pos.y) })
      }
    }
  })
  it('keeps sub-pixel precision', () => {
    const pos = clientToDocumentPosition(100 + 15, 50 + 25, bounds, 64, 32, 10)
    expect(pos.x).toBeCloseTo(1.5)
    expect(pos.y).toBeCloseTo(2.5)
  })
})

describe('canvas backing store sizing', () => {
  it('keeps the integer device pixel ratio when it fits', () => {
    expect(computeBackingStoreSize(800, 600, 2)).toMatchObject({ width: 1600, height: 1200, scaleX: 2, scaleY: 2 })
    expect(computeBackingStoreSize(800, 600, 1.5)).toMatchObject({ width: 1600, height: 1200 }) // rounds like before
    expect(computeBackingStoreSize(33, 17, 3)).toMatchObject({ width: 99, height: 51 })
  })
  it('caps area and dimension at extreme zoom (256px doc * 24x * DPR 2)', () => {
    const size = computeBackingStoreSize(6144, 6144, 2)
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_BACKING_AREA)
    expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(MAX_BACKING_DIMENSION)
    expect(size.scaleX).toBeLessThan(1)
  })
  it('caps thin, very wide canvases by dimension', () => {
    const size = computeBackingStoreSize(24000, 24, 2)
    expect(size.width).toBeLessThanOrEqual(MAX_BACKING_DIMENSION)
    expect(size.width).toBeGreaterThan(0)
    expect(size.height).toBeGreaterThan(0)
  })
  it('never returns a zero-sized store and never grows with zoom past the cap', () => {
    expect(computeBackingStoreSize(0, 0, 0)).toMatchObject({ width: 1, height: 1 })
    const a = computeBackingStoreSize(5000, 5000, 2)
    const b = computeBackingStoreSize(9000, 9000, 2)
    expect(b.width * b.height).toBeLessThanOrEqual(MAX_BACKING_AREA)
    expect(a.width * a.height).toBeLessThanOrEqual(MAX_BACKING_AREA)
  })
})

describe('viewport transform + immediate ref state', () => {
  it('builds the same transform string the DOM and React render share', () => {
    expect(buildSurfaceTransform({ x: 3, y: -4 }, 8, 8, 0)).toBe('translate(3px, -4px) rotate(0deg)')
    expect(buildSurfaceTransform({ x: 0, y: 0 }, 12, 8, 90)).toBe('translate(0px, 0px) rotate(90deg) scale(1.5)')
  })
  it('resolves functional updates against the latest value', () => {
    expect(resolveStateAction((n: number) => n + 1, 4)).toBe(5)
    expect(resolveStateAction(9, 4)).toBe(9)
  })
})
