import { describe, expect, it } from 'vitest'
import { createPalette } from '@pxlb/document'
import { createWorkingPixelBuffer, readRgbaPixel, writeRgbaPixel } from '@pxlb/engine'
import {
  DEFAULT_LIGHTING_TOOL_OPTIONS,
  isLightingTool,
  paintLightBeamDrag,
  paintLightBrushSegment,
  paintLightStreakDrag,
  paintLightTrailPath,
  paintNeonPenPath,
  type LightingToolOptions,
} from './lightingTools'

const TEST_PALETTE = createPalette(
  'pal_test',
  ['#000000', '#ffffff', '#ff36ab', '#66f2ff', '#ffe066', '#202640'],
  true,
)

function countLitPixels(working: ReturnType<typeof createWorkingPixelBuffer>): number {
  let count = 0
  if (working.kind === 'rgba8') {
    for (let i = 0; i < working.width * working.height; i += 1) {
      if (readRgbaPixel(working, i).a > 0) count += 1
    }
  } else {
    for (let i = 0; i < working.width * working.height; i += 1) {
      if (working.readByte(i) !== 0) count += 1
    }
  }
  return count
}

describe('Interactive Lighting Tools', () => {
  it('recognizes all 5 interactive lighting tools', () => {
    expect(isLightingTool('light-brush')).toBe(true)
    expect(isLightingTool('light-beam')).toBe(true)
    expect(isLightingTool('light-streak')).toBe(true)
    expect(isLightingTool('light-trail')).toBe(true)
    expect(isLightingTool('neon-pen')).toBe(true)
    expect(isLightingTool('brush')).toBe(false)
  })

  it('paints Light Brush strokes cleanly and prevents runaway self-overdraw via stampTrack', () => {
    const bufA = createWorkingPixelBuffer('rgba8', 32, 32)
    const stampTrack = new Float32Array(32 * 32)
    paintLightBrushSegment(
      bufA,
      32,
      32,
      { x: 16, y: 16 },
      { x: 16, y: 16 },
      2,
      100,
      '#ffe066',
      false,
      TEST_PALETTE,
      DEFAULT_LIGHTING_TOOL_OPTIONS,
      null,
      stampTrack,
    )
    const firstCenter = readRgbaPixel(bufA, 16 * 32 + 16)
    expect(firstCenter.a).toBeGreaterThan(200)
    expect(countLitPixels(bufA)).toBeGreaterThan(10)

    // Re-stamping exact same coordinate with stampTrack must not double-brighten halo
    const beforeNeighbor = readRgbaPixel(bufA, 16 * 32 + 19)
    paintLightBrushSegment(
      bufA,
      32,
      32,
      { x: 16, y: 16 },
      { x: 16, y: 16 },
      2,
      100,
      '#ffe066',
      false,
      TEST_PALETTE,
      DEFAULT_LIGHTING_TOOL_OPTIONS,
      null,
      stampTrack,
    )
    const afterNeighbor = readRgbaPixel(bufA, 16 * 32 + 19)
    expect(afterNeighbor).toEqual(beforeNeighbor)
  })

  it('controls Light Beam and Light Streak orientation from drag gestures', () => {
    const beamRight = createWorkingPixelBuffer('rgba8', 40, 40)
    paintLightBeamDrag(
      beamRight,
      40,
      40,
      { x: 20, y: 20 },
      { x: 35, y: 20 },
      3,
      90,
      '#fff1a8',
      false,
      TEST_PALETTE,
      DEFAULT_LIGHTING_TOOL_OPTIONS,
    )
    expect(readRgbaPixel(beamRight, 20 * 40 + 30).a).toBeGreaterThan(0)
    expect(readRgbaPixel(beamRight, 34 * 40 + 20).a).toBe(0)

    const beamDown = createWorkingPixelBuffer('rgba8', 40, 40)
    paintLightBeamDrag(
      beamDown,
      40,
      40,
      { x: 20, y: 20 },
      { x: 20, y: 35 },
      3,
      90,
      '#fff1a8',
      false,
      TEST_PALETTE,
      DEFAULT_LIGHTING_TOOL_OPTIONS,
    )
    expect(readRgbaPixel(beamDown, 30 * 40 + 20).a).toBeGreaterThan(0)
    expect(readRgbaPixel(beamDown, 20 * 40 + 34).a).toBe(0)

    const streakRight = createWorkingPixelBuffer('rgba8', 40, 40)
    paintLightStreakDrag(
      streakRight,
      40,
      40,
      { x: 8, y: 20 },
      { x: 32, y: 20 },
      2,
      100,
      '#66f2ff',
      false,
      TEST_PALETTE,
      DEFAULT_LIGHTING_TOOL_OPTIONS,
    )
    expect(readRgbaPixel(streakRight, 20 * 40 + 20).a).toBeGreaterThan(0)
    expect(readRgbaPixel(streakRight, 8 * 40 + 20).a).toBe(0)
  })

  it('renders continuous tapered Light Trail and distinct core+halo Neon Pen paths', () => {
    const trailBuf = createWorkingPixelBuffer('rgba8', 40, 40)
    paintLightTrailPath(
      trailBuf,
      40,
      40,
      [
        { x: 6, y: 20 },
        { x: 18, y: 20 },
        { x: 34, y: 20 },
      ],
      3,
      100,
      '#ffe066',
      false,
      TEST_PALETTE,
      { ...DEFAULT_LIGHTING_TOOL_OPTIONS, glowColor: '#ff36ab' },
    )
    const tailAlpha = readRgbaPixel(trailBuf, 20 * 40 + 7).a
    const headAlpha = readRgbaPixel(trailBuf, 20 * 40 + 33).a
    expect(tailAlpha).toBeGreaterThan(0)
    expect(headAlpha).toBeGreaterThan(tailAlpha)

    const neonBuf = createWorkingPixelBuffer('rgba8', 40, 40)
    const neonOpts: LightingToolOptions = {
      ...DEFAULT_LIGHTING_TOOL_OPTIONS,
      lightingMode: 'smooth',
      glowRadius: 5,
      glowColor: '#3355ff',
    }
    paintNeonPenPath(
      neonBuf,
      40,
      40,
      [
        { x: 10, y: 20 },
        { x: 30, y: 20 },
      ],
      2,
      100,
      '#ff44aa',
      false,
      TEST_PALETTE,
      neonOpts,
    )
    const corePx = readRgbaPixel(neonBuf, 20 * 40 + 20)
    const haloPx = readRgbaPixel(neonBuf, 24 * 40 + 20)
    // Hot core should be brighter/pinker than blue outer halo
    expect(corePx.r).toBeGreaterThan(haloPx.r)
    expect(haloPx.b).toBeGreaterThan(haloPx.r)
    expect(haloPx.a).toBeGreaterThan(0)
  })

  it('respects alphaLock, selectionMask boundaries, indexed8 mode, and Pixelated vs Smooth modes', () => {
    // alphaLock preserves transparent pixels and modifies opaque pixels
    const alphaBuf = createWorkingPixelBuffer('rgba8', 24, 24)
    writeRgbaPixel(alphaBuf, 12 * 24 + 12, { r: 60, g: 60, b: 80, a: 255 })
    paintLightBrushSegment(
      alphaBuf,
      24,
      24,
      { x: 12, y: 12 },
      { x: 12, y: 12 },
      3,
      100,
      '#ffe066',
      true,
      TEST_PALETTE,
      DEFAULT_LIGHTING_TOOL_OPTIONS,
    )
    expect(readRgbaPixel(alphaBuf, 12 * 24 + 13).a).toBe(0)
    expect(readRgbaPixel(alphaBuf, 12 * 24 + 12).r).toBeGreaterThan(100)

    // selectionMask prevents drawing outside active selection
    const maskedBuf = createWorkingPixelBuffer('rgba8', 24, 24)
    const mask = new Uint8Array(24 * 24)
    for (let y = 0; y < 24; y += 1) {
      for (let x = 0; x < 12; x += 1) {
        mask[y * 24 + x] = 1
      }
    }
    paintNeonPenPath(
      maskedBuf,
      24,
      24,
      [
        { x: 6, y: 12 },
        { x: 18, y: 12 },
      ],
      2,
      100,
      '#ffffff',
      false,
      TEST_PALETTE,
      DEFAULT_LIGHTING_TOOL_OPTIONS,
      mask,
    )
    expect(readRgbaPixel(maskedBuf, 12 * 24 + 8).a).toBeGreaterThan(0)
    expect(readRgbaPixel(maskedBuf, 12 * 24 + 16).a).toBe(0)

    // indexed8 working buffer stays cleanly quantized within palette indices
    const idxBuf = createWorkingPixelBuffer('indexed8', 24, 24, TEST_PALETTE.id)
    paintLightBrushSegment(
      idxBuf,
      24,
      24,
      { x: 12, y: 12 },
      { x: 12, y: 12 },
      2,
      100,
      '#ff36ab',
      false,
      TEST_PALETTE,
      DEFAULT_LIGHTING_TOOL_OPTIONS,
    )
    expect(countLitPixels(idxBuf)).toBeGreaterThan(0)
    for (let i = 0; i < 24 * 24; i += 1) {
      expect(idxBuf.readByte(i)).toBeLessThan(TEST_PALETTE.colors.length)
    }
  })

  it('honors custom glowColor on Light Brush halo, Light Beam cone, and Light Streak wings', () => {
    const customOpts: LightingToolOptions = {
      ...DEFAULT_LIGHTING_TOOL_OPTIONS,
      lightingMode: 'smooth',
      glowRadius: 5,
      glowColor: '#0044ff',
    }

    const brushBuf = createWorkingPixelBuffer('rgba8', 32, 32)
    paintLightBrushSegment(
      brushBuf,
      32,
      32,
      { x: 16, y: 16 },
      { x: 16, y: 16 },
      2,
      100,
      '#ff2200',
      false,
      TEST_PALETTE,
      customOpts,
    )
    const brushCore = readRgbaPixel(brushBuf, 16 * 32 + 16)
    const brushHalo = readRgbaPixel(brushBuf, 16 * 32 + 20)
    expect(brushCore.r).toBeGreaterThan(brushCore.b)
    expect(brushHalo.b).toBeGreaterThan(brushHalo.r)

    const beamBuf = createWorkingPixelBuffer('rgba8', 32, 32)
    paintLightBeamDrag(
      beamBuf,
      32,
      32,
      { x: 6, y: 16 },
      { x: 26, y: 16 },
      3,
      100,
      '#ff2200',
      false,
      TEST_PALETTE,
      customOpts,
    )
    const beamPx = readRgbaPixel(beamBuf, 16 * 32 + 14)
    expect(beamPx.b).toBeGreaterThan(beamPx.r)

    const streakBuf = createWorkingPixelBuffer('rgba8', 32, 32)
    paintLightStreakDrag(
      streakBuf,
      32,
      32,
      { x: 6, y: 16 },
      { x: 26, y: 16 },
      2,
      100,
      '#ff2200',
      false,
      TEST_PALETTE,
      customOpts,
    )
    const streakSpine = readRgbaPixel(streakBuf, 16 * 32 + 16)
    const streakWing = readRgbaPixel(streakBuf, 18 * 32 + 16)
    expect(streakSpine.r).toBeGreaterThan(streakWing.r)
    expect(streakWing.b).toBeGreaterThan(streakWing.r)
  })
})

