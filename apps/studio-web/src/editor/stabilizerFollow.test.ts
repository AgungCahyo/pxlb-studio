import { findCel } from '@pxlb/document'
import { createWorkingFromImmutable } from '@pxlb/engine'
import { describe, expect, it } from 'vitest'
import { createEditorDocument, stampBrush } from './model'
import { advanceStabilizer, stabilizePoint } from './pixquareTools'

const LEVELS = [0, 25, 50, 75, 100] as const

function followMovingCursor(level: number, samples: number): {
  paints: number
  skipped: number
  endX: number
  mathMs: number
} {
  let x = 0
  let y = 0
  let pixelX = 0
  let pixelY = 0
  let paints = 0
  let skipped = 0
  const started = performance.now()
  for (let cursor = 1; cursor <= samples; cursor += 1) {
    const next = advanceStabilizer(x, y, cursor, 0, level)
    x = next.x
    y = next.y
    const roundedX = Math.round(x)
    const roundedY = Math.round(y)
    if (roundedX === pixelX && roundedY === pixelY) skipped += 1
    else {
      paints += 1
      pixelX = roundedX
      pixelY = roundedY
    }
  }
  return { paints, skipped, endX: pixelX, mathMs: performance.now() - started }
}

describe('stabilizer follow', () => {
  it('keeps the one-step 50% result used by the existing stabilizer check', () => {
    expect(stabilizePoint({ x: 0, y: 0 }, { x: 10, y: 10 }, 50)).toEqual({ x: 5, y: 5 })
    const stepped = advanceStabilizer(0, 0, 10, 10, 50)
    expect(Math.round(stepped.x)).toBe(5)
    expect(Math.round(stepped.y)).toBe(5)
  })

  it('reaches a nearby target when the fractional remainder is kept', () => {
    let rounded = { x: 0, y: 0 }
    for (let step = 0; step < 40; step += 1) {
      rounded = stabilizePoint(rounded, { x: 8, y: 0 }, 100)
    }
    expect(rounded).toEqual({ x: 0, y: 0 })

    let x = 0
    let y = 0
    let steps = 0
    while (Math.abs(8 - x) >= 0.5 && steps < 400) {
      const next = advanceStabilizer(x, y, 8, 0, 100)
      x = next.x
      y = next.y
      steps += 1
    }
    expect(Math.round(x)).toBe(8)
    expect(steps).toBeGreaterThan(10)
    expect(steps).toBeLessThan(400)
  })

  it('skips unchanged pixels and records the filter cost at each level', () => {
    const moving = LEVELS.map((level) => {
      const followed = followMovingCursor(level, 200)
      let x = 0
      let catchUpSteps = 0
      while (Math.abs(40 - x) >= 0.5 && catchUpSteps < 500) {
        x = advanceStabilizer(x, 0, 40, 0, level).x
        catchUpSteps += 1
      }
      return { level, ...followed, catchUpStepsFrom40px: catchUpSteps }
    })
    const byLevel = Object.fromEntries(moving.map((row) => [row.level, row]))
    expect(byLevel[0]?.paints).toBe(200)
    expect(byLevel[0]?.skipped).toBe(0)
    expect(byLevel[75]!.paints).toBeLessThan(byLevel[50]!.paints)
    expect(byLevel[100]!.paints).toBeLessThan(byLevel[75]!.paints)
    expect(byLevel[100]!.skipped).toBeGreaterThan(0)
    expect(byLevel[100]!.catchUpStepsFrom40px).toBeGreaterThan(byLevel[25]!.catchUpStepsFrom40px)
    expect(byLevel[0]!.catchUpStepsFrom40px).toBe(1)
    for (const row of moving) expect(row.mathMs).toBeLessThan(50)

    const snap = createEditorDocument(32, 32)
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)
    expect(cel).not.toBeNull()
    const working = createWorkingFromImmutable(cel!.buffer)
    const repeats = byLevel[100]!.skipped
    const stampStarted = performance.now()
    for (let i = 0; i < repeats; i += 1) {
      stampBrush(working, 8, 8, 8, 1, 32, 32, snap.document.palette, 100, false, { shape: 'square' })
    }
    const stampMs = performance.now() - stampStarted
    const skipMs = byLevel[100]!.mathMs
    console.info(
      JSON.stringify({
        moving,
        unchangedPixelStampMs: Number(stampMs.toFixed(3)),
        unchangedPixelMathMs: Number(skipMs.toFixed(3)),
        note: 'mathMs is the follow step only. stampMs is the stamp work skipped when the rounded pixel does not change. Catch-up frames after the pointer stops are the filter, one step per frame.',
      }),
    )
    expect(stampMs).toBeGreaterThan(skipMs)
  })
})
