import { describe, expect, it } from 'vitest'
import { clampPanelOffset, clearRememberedPanelPositions, placeFloatingPanel, recallPanelPosition, rememberPanelPosition, resolvePanelPosition } from './placeFloatingPanel'

const viewport = { width: 1280, height: 720 }
const panel = { width: 360, height: 420 }

describe('placeFloatingPanel', () => {
  it('opens below the anchor and stays inside the viewport', () => {
    const placed = placeFloatingPanel(
      { left: 900, right: 940, top: 8, bottom: 40 },
      panel,
      viewport,
    )
    expect(placed.left + panel.width).toBeLessThanOrEqual(viewport.width - 8)
    expect(placed.left).toBeGreaterThanOrEqual(8)
    expect(placed.top).toBe(48)
  })

  it('flips above the anchor when the panel would pass the bottom edge', () => {
    const placed = placeFloatingPanel(
      { left: 40, right: 80, top: 600, bottom: 640 },
      panel,
      viewport,
    )
    expect(placed.top).toBe(600 - 8 - panel.height)
    expect(placed.top).toBeGreaterThanOrEqual(8)
  })

  it('offsets a cascaded panel from the same trigger', () => {
    const anchor = { left: 40, right: 80, top: 8, bottom: 40 }
    const first = placeFloatingPanel(anchor, panel, viewport)
    const second = placeFloatingPanel(anchor, panel, viewport, 8, 8, 1)
    expect(second.left).toBe(first.left + 28)
    expect(second.top).toBe(first.top + 28)
  })

  it('clamps a panel that is taller than the viewport', () => {
    const placed = placeFloatingPanel(
      { left: 40, right: 80, top: 8, bottom: 40 },
      { width: 360, height: 900 },
      viewport,
    )
    expect(placed.top).toBe(8)
    expect(placed.top + 900).toBeGreaterThan(viewport.height)
  })

  it('places wide desktop right-half HUD triggers in the clear left workspace lane', () => {
    const placed = placeFloatingPanel(
      { left: 1120, right: 1160, top: 8, bottom: 40 },
      { width: 276, height: 340 },
      viewport,
      8,
      8,
      0,
      { avoidRightHalfAnchor: true, leftLaneStart: 60 },
    )
    expect(placed.left).toBe(60)
    expect(placed.top).toBe(48)
  })

  it('places panels with preferLeftLane in the left workspace lane even for center-left HUD anchors', () => {
    const placed = placeFloatingPanel(
      { left: 520, right: 556, top: 8, bottom: 40 },
      { width: 304, height: 280 },
      viewport,
      8,
      8,
      0,
      { preferLeftLane: true, leftLaneStart: 60 },
    )
    expect(placed.left).toBe(60)
    expect(placed.top).toBe(48)
  })
})

describe('clampPanelOffset', () => {
  it('keeps a dragged panel inside the same 8px margin as the color picker', () => {
    expect(clampPanelOffset(-40, -20, 360, 420, 1280, 720)).toEqual({ x: 8, y: 8 })
    expect(clampPanelOffset(2000, 2000, 360, 420, 1280, 720)).toEqual({
      x: 1280 - 360 - 8,
      y: 720 - 420 - 8,
    })
    expect(clampPanelOffset(120, 80, 360, 420, 1280, 720)).toEqual({ x: 120, y: 80 })
  })
})

describe('remembered panel positions', () => {
  it('keeps a separate clamped position for each panel', () => {
    clearRememberedPanelPositions()
    rememberPanelPosition('text', 40, 80)
    rememberPanelPosition('color-picker', 500, 120)
    expect(recallPanelPosition('outline')).toBeNull()
    expect(resolvePanelPosition('text', null, panel, viewport)).toEqual({ left: 40, top: 80 })
    expect(resolvePanelPosition('color-picker', null, { width: 248, height: 320 }, viewport)).toEqual({
      left: 500,
      top: 120,
    })
    rememberPanelPosition('text', -20, 4000)
    expect(resolvePanelPosition('text', null, panel, viewport)).toEqual({
      left: 8,
      top: 720 - panel.height - 8,
    })
    expect(recallPanelPosition('color-picker')).toEqual({ x: 500, y: 120 })
  })
})
