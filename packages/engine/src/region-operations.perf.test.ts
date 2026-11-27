import { describe, expect, it } from 'vitest'
import {
  copyRegionWithinWorking,
  readRegionFromWorking,
  writeRegion,
} from './region-operations'
import { createRegion, createRgba8RegionData } from './region'
import { createWorkingPixelBuffer } from './working-buffer'

const CANVAS = 256
const REGION = 64
const LARGE_REGION = 256
const BYTES_PER_PIXEL = 4

const working = createWorkingPixelBuffer('rgba8', CANVAS, CANVAS)
const smallRegion = createRegion(32, 32, REGION, REGION)
const overlapRegion = createRegion(48, 48, REGION, REGION)
const largeRegion = createRegion(0, 0, LARGE_REGION, LARGE_REGION)
const smallData = createRgba8RegionData(REGION, REGION)
const largeData = createRgba8RegionData(LARGE_REGION, LARGE_REGION)

interface Measurement {
  readonly label: string
  readonly iterations: number
  readonly elapsedMs: number
}

function measure(label: string, iterations: number, operation: () => void): Measurement {
  const started = performance.now()
  for (let index = 0; index < iterations; index += 1) operation()
  return { label, iterations, elapsedMs: performance.now() - started }
}

function report(measurement: Measurement): void {
  const nsPerOp = (measurement.elapsedMs * 1_000_000) / measurement.iterations
  console.log(
    `[benchmark] ${measurement.label}: ${measurement.elapsedMs.toFixed(2)} ms / ` +
      `${measurement.iterations} ops = ${nsPerOp.toFixed(0)} ns/op`,
  )
}

describe('M1.3.3 initial region benchmark', () => {
  it('measures region read, write, copy, overlap, and large-region allocation', () => {
    report(
      measure('read 64x64 rgba region', 100, () => {
        readRegionFromWorking(working, smallRegion, 'reject')
      }),
    )
    report(
      measure('write 64x64 rgba region', 100, () => {
        writeRegion(working, smallRegion, smallData, 'reject')
      }),
    )
    report(
      measure('copy 64x64 rgba region', 100, () => {
        copyRegionWithinWorking(working, smallRegion, { x: 64, y: 64 }, 'reject')
      }),
    )
    report(
      measure('overlapping 64x64 copy (shift 16)', 100, () => {
        copyRegionWithinWorking(working, smallRegion, { x: 48, y: 48 }, 'reject')
      }),
    )
    expect(overlapRegion).toEqual({ x: 48, y: 48, width: 64, height: 64 })
    report(
      measure('read 256x256 rgba region', 5, () => {
        readRegionFromWorking(working, largeRegion, 'reject')
      }),
    )
    report(
      measure('write 256x256 rgba region', 5, () => {
        writeRegion(working, largeRegion, largeData, 'reject')
      }),
    )

    const heapBefore = process.memoryUsage().heapUsed
    const allocations = createRgba8RegionData(LARGE_REGION, LARGE_REGION)
    const heapDelta = process.memoryUsage().heapUsed - heapBefore
    expect(allocations.pixels.length).toBe(
      LARGE_REGION * LARGE_REGION * BYTES_PER_PIXEL,
    )
    console.log(
      `[benchmark] allocate 256x256 detached region data: ` +
        `${allocations.pixels.length} bytes; heap delta ${heapDelta} bytes`,
    )
    console.log(
      `[benchmark] canvas ${CANVAS * CANVAS * BYTES_PER_PIXEL} bytes; ` +
        `small region ${REGION * REGION * BYTES_PER_PIXEL} bytes; ` +
        `large region ${LARGE_REGION * LARGE_REGION * BYTES_PER_PIXEL} bytes`,
    )
  }, 30_000)
})
