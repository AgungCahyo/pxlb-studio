import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BRUSH_DITHER_OPTIONS,
  BUCKET_FILL_MODE_OPTIONS,
  BUCKET_GRADIENT_DITHER_OPTIONS,
  BUCKET_SAMPLING_MODE_OPTIONS,
  BUCKET_TOLERANCE_OPTIONS,
  LIGHTING_BLEND_OPTIONS,
  LIGHTING_FALLOFF_OPTIONS,
  POLYGON_SIDE_OPTIONS,
  ROTSPRITE_ANGLE_OPTIONS,
  getOptionCycleKeyDelta,
  stepOptionCycle,
} from './ContextActionRail'
import { isArrowKeyBlockedTarget } from '../../hooks/useKeyboardShortcuts'

describe('ContextActionRail bidirectional option cycling', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('cycles forward and backward with wrap-around across all rail option sets', () => {
    expect(stepOptionCycle(POLYGON_SIDE_OPTIONS, 3, 1)).toBe(4)
    expect(stepOptionCycle(POLYGON_SIDE_OPTIONS, 10, 1)).toBe(3)
    expect(stepOptionCycle(POLYGON_SIDE_OPTIONS, 3, -1)).toBe(10)
    expect(stepOptionCycle(POLYGON_SIDE_OPTIONS, 6, -1)).toBe(5)

    expect(stepOptionCycle(ROTSPRITE_ANGLE_OPTIONS, 15, 1)).toBe(30)
    expect(stepOptionCycle(ROTSPRITE_ANGLE_OPTIONS, 15, -1)).toBe(-15)
    expect(stepOptionCycle(ROTSPRITE_ANGLE_OPTIONS, -15, -1)).toBe(45)

    expect(stepOptionCycle(BUCKET_TOLERANCE_OPTIONS, 0, 1)).toBe(16)
    expect(stepOptionCycle(BUCKET_TOLERANCE_OPTIONS, 0, -1)).toBe(48)

    expect(stepOptionCycle(BUCKET_FILL_MODE_OPTIONS, 'solid', -1)).toBe('radial-gradient')
    expect(stepOptionCycle(BUCKET_SAMPLING_MODE_OPTIONS, 'current-layer', -1)).toBe(
      'specific-layer',
    )
    expect(stepOptionCycle(BUCKET_GRADIENT_DITHER_OPTIONS, 'none', -1)).toBe('stripe-h')
    expect(stepOptionCycle(BRUSH_DITHER_OPTIONS, 'bayer-4x4', -1)).toBe('noise')
    expect(stepOptionCycle(LIGHTING_FALLOFF_OPTIONS, 'exponential', -1)).toBe('stepped')
    expect(stepOptionCycle(LIGHTING_BLEND_OPTIONS, 'add', -1)).toBe('normal')
  })

  it('handles missing values and empty option lists safely', () => {
    expect(stepOptionCycle(ROTSPRITE_ANGLE_OPTIONS, 999 as never, 1)).toBe(15)
    expect(stepOptionCycle(ROTSPRITE_ANGLE_OPTIONS, 999 as never, -1)).toBe(-15)
    expect(stepOptionCycle([], 'fallback', 1)).toBe('fallback')
  })

  it('maps arrow keys to bidirectional deltas and blocks global arrow nudge on cycle controls', () => {
    expect(getOptionCycleKeyDelta('ArrowRight')).toBe(1)
    expect(getOptionCycleKeyDelta('ArrowUp')).toBe(1)
    expect(getOptionCycleKeyDelta('ArrowLeft')).toBe(-1)
    expect(getOptionCycleKeyDelta('ArrowDown')).toBe(-1)
    expect(getOptionCycleKeyDelta('Enter')).toBe(0)

    class MockHTMLElement {
      tagName = 'BUTTON'
      isContentEditable = false
      closest(selector: string) {
        return selector.includes('[data-cycle-control="true"]') ? this : null
      }
    }
    vi.stubGlobal('HTMLElement', MockHTMLElement)
    const button = new MockHTMLElement() as unknown as EventTarget
    expect(isArrowKeyBlockedTarget(button)).toBe(true)
  })
})
