import { describe, expect, it } from 'vitest'
import {
  CANVAS_MAX_EDGE_CEILING,
  canAddCelFrame,
  canAddCelLayer,
  canvasLimitMessage,
  canvasSizeWithinLimit,
  celMemoryBytes,
  celMemoryWithinBudget,
  countCelBearingLayers,
  currentMaxCanvasEdge,
  deviceRamBytes,
  maxCanvasEdgeForRamGb,
} from './canvasLimits'

describe('RAM-tiered maximum canvas dimension (FIO-FMT-003)', () => {
  it('maps device RAM to the Pixquare canvas edge and rejects sizes outside it', () => {
    expect(maxCanvasEdgeForRamGb(1)).toBe(800)
    expect(maxCanvasEdgeForRamGb(1.49)).toBe(800)
    expect(maxCanvasEdgeForRamGb(1.5)).toBe(1200)
    expect(maxCanvasEdgeForRamGb(2.5)).toBe(1500)
    expect(maxCanvasEdgeForRamGb(3.5)).toBe(1800)
    expect(maxCanvasEdgeForRamGb(4.5)).toBe(2000)
    expect(maxCanvasEdgeForRamGb(6.5)).toBe(2500)
    expect(maxCanvasEdgeForRamGb(8.5)).toBe(CANVAS_MAX_EDGE_CEILING)
    expect(maxCanvasEdgeForRamGb(16)).toBe(3000)
    expect(maxCanvasEdgeForRamGb(Number.NaN)).toBe(1800)

    expect(currentMaxCanvasEdge(0.5)).toBe(800)
    expect(currentMaxCanvasEdge(8)).toBe(2500)
    expect(canvasSizeWithinLimit(800, 800, 800)).toBe(true)
    expect(canvasSizeWithinLimit(801, 32, 800)).toBe(false)
    expect(canvasSizeWithinLimit(7, 32, 800)).toBe(false)
    expect(canvasSizeWithinLimit(16.5, 16, 800)).toBe(false)
    expect(canvasLimitMessage(1800)).toBe('Canvas size must be two integers from 8 to 1800')
  })
})

describe('Dynamic cel memory guard (FIO-FMT-004)', () => {
  it('keeps width * height * 4 * layers * frames under 10% of RAM', () => {
    const ramGb = 0.0001
    const budget = deviceRamBytes(ramGb) * 0.1
    expect(celMemoryBytes(32, 32, 2, 1)).toBe(8192)
    expect(celMemoryBytes(32, 32, 2, 1)).toBeLessThan(budget)
    expect(celMemoryWithinBudget(32, 32, 2, 1, ramGb)).toBe(true)
    expect(canAddCelLayer(32, 32, 2, 1, ramGb)).toBe(false)
    expect(canAddCelFrame(32, 32, 2, 1, ramGb)).toBe(false)
    expect(canAddCelLayer(32, 32, 2, 1, 4)).toBe(true)
    expect(canAddCelFrame(32, 32, 2, 1, 4)).toBe(true)
    expect(celMemoryBytes(10, 10, Number.NaN, 1)).toBe(Number.POSITIVE_INFINITY)
    expect(countCelBearingLayers([{ kind: 'raster' }, { kind: 'group' }, { kind: 'tilemap' }])).toBe(2)
  })
})
