import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BOTTOM_DOCK_ORDER,
  DEFAULT_GESTURE_WIDTH,
  DEFAULT_PALETTE_WIDTH,
  DEFAULT_TIMELINE_HEIGHT,
  DEFAULT_TIMELINE_WIDTH,
  applyBottomDockPreset,
  bottomDockOrdersEqual,
  clampBottomDockWidth,
  clampSideDockHeight,
  clampTimelineDockHeight,
  detectBottomDockPreset,
  moveBottomDockPanelByStep,
  normalizeBottomDockAlignment,
  normalizeBottomDockGap,
  normalizeBottomDockOrder,
  normalizeTimelineRowPlacement,
  reorderBottomDockPanels,
  resolveBottomDockGridColumns,
  resolveMobileDockOrders,
  resolveWidthResizeHandleSide,
} from './bottomDockLayout'

describe('bottomDockLayout', () => {
  it('normalizes invalid or partial bottom dock orders while preserving valid permutations', () => {
    expect(normalizeBottomDockOrder(undefined)).toEqual([...DEFAULT_BOTTOM_DOCK_ORDER])
    expect(normalizeBottomDockOrder(['timeline', 'gesture', 'palette'])).toEqual([
      'timeline',
      'gesture',
      'palette',
    ])
    expect(normalizeBottomDockOrder(['palette', 'palette', 'invalid'])).toEqual([
      'palette',
      'gesture',
      'timeline',
    ])
    expect(bottomDockOrdersEqual(['gesture', 'palette', 'timeline'], ['gesture', 'palette', 'timeline'])).toBe(true)
    expect(bottomDockOrdersEqual(['timeline', 'palette', 'gesture'], ['gesture', 'palette', 'timeline'])).toBe(false)
  })

  it('normalizes alignment, gap, row placement, and clamps panel dimensions', () => {
    expect(normalizeBottomDockAlignment('full-width')).toBe('full-width')
    expect(normalizeBottomDockAlignment('centered')).toBe('centered')
    expect(normalizeBottomDockAlignment('unknown')).toBe('between-rails')

    expect(normalizeBottomDockGap(4)).toBe(4)
    expect(normalizeBottomDockGap(10)).toBe(10)
    expect(normalizeBottomDockGap(7)).toBe(6)

    expect(normalizeTimelineRowPlacement('top-row')).toBe('top-row')
    expect(normalizeTimelineRowPlacement('middle')).toBe('bottom-row')

    expect(clampBottomDockWidth('gesture', 40)).toBe(110)
    expect(clampBottomDockWidth('gesture', 400)).toBe(280)
    expect(clampBottomDockWidth('palette', 900)).toBe(420)
    expect(clampBottomDockWidth('timeline', 100)).toBe(260)
    expect(clampSideDockHeight(20)).toBe(96)
    expect(clampSideDockHeight(999)).toBe(360)
    expect(clampTimelineDockHeight(50)).toBe(130)
    expect(clampTimelineDockHeight(800)).toBe(440)
  })

  it('reorders panels cleanly across all drag-drop edges and step moves', () => {
    expect(reorderBottomDockPanels(['gesture', 'palette', 'timeline'], 'timeline', 'gesture', 'before')).toEqual([
      'timeline',
      'gesture',
      'palette',
    ])
    expect(reorderBottomDockPanels(['gesture', 'palette', 'timeline'], 'gesture', 'timeline', 'after')).toEqual([
      'palette',
      'timeline',
      'gesture',
    ])
    expect(reorderBottomDockPanels(['gesture', 'palette', 'timeline'], 'palette', 'palette', 'before')).toEqual([
      'gesture',
      'palette',
      'timeline',
    ])

    expect(moveBottomDockPanelByStep(['gesture', 'palette', 'timeline'], 'timeline', -1)).toEqual([
      'gesture',
      'timeline',
      'palette',
    ])
    expect(moveBottomDockPanelByStep(['gesture', 'palette', 'timeline'], 'gesture', -1)).toEqual([
      'gesture',
      'palette',
      'timeline',
    ])
    expect(moveBottomDockPanelByStep(['gesture', 'palette', 'timeline'], 'gesture', 1)).toEqual([
      'palette',
      'gesture',
      'timeline',
    ])
  })

  it('computes desktop grid columns and responsive resize handle sides for any panel order and handedness', () => {
    expect(
      resolveBottomDockGridColumns({
        order: ['timeline', 'gesture', 'palette'],
        layerDockPosition: 'bottom',
        expandedWidthTimeline: false,
        alignment: 'between-rails',
      }),
    ).toBe('minmax(0, 1fr) minmax(0, var(--gesture-width, 148px)) minmax(0, var(--palette-width, 248px))')

    expect(
      resolveBottomDockGridColumns({
        order: ['gesture', 'timeline', 'palette'],
        layerDockPosition: 'bottom',
        expandedWidthTimeline: false,
        alignment: 'centered',
      }),
    ).toBe(
      'minmax(0, var(--gesture-width, 148px)) minmax(0, var(--timeline-width, 460px)) minmax(0, var(--palette-width, 248px))',
    )

    expect(
      resolveWidthResizeHandleSide(
        ['gesture', 'palette', 'timeline'],
        'palette',
        'bottom',
        false,
        false,
      ),
    ).toBe('right')

    expect(
      resolveWidthResizeHandleSide(
        ['timeline', 'palette', 'gesture'],
        'palette',
        'bottom',
        false,
        false,
      ),
    ).toBe('left')

    expect(
      resolveWidthResizeHandleSide(
        ['timeline', 'palette', 'gesture'],
        'palette',
        'bottom',
        true,
        false,
      ),
    ).toBe('right')

    expect(
      resolveWidthResizeHandleSide(
        ['gesture', 'timeline', 'palette'],
        'timeline',
        'bottom',
        false,
        false,
        'centered',
      ),
    ).toBe('right')
  })

  it('computes mobile CSS flex/grid order and detects presets accurately', () => {
    expect(resolveMobileDockOrders(['palette', 'gesture', 'timeline'], false, 'bottom-row')).toEqual({
      palette: 1,
      gesture: 2,
      timeline: 3,
    })
    expect(resolveMobileDockOrders(['timeline', 'palette', 'gesture'], false, 'bottom-row')).toEqual({
      timeline: 0,
      palette: 2,
      gesture: 3,
    })

    for (const preset of ['default', 'timeline-first', 'wide-timeline', 'compact', 'centered'] as const) {
      const applied = applyBottomDockPreset(preset)
      expect(detectBottomDockPreset(applied)).toBe(preset)
    }

    expect(
      detectBottomDockPreset({
        bottomDockOrder: ['palette', 'timeline', 'gesture'],
        gestureDockWidth: DEFAULT_GESTURE_WIDTH,
        paletteDockWidth: DEFAULT_PALETTE_WIDTH,
        timelineDockWidth: DEFAULT_TIMELINE_WIDTH,
        timelineDockHeight: DEFAULT_TIMELINE_HEIGHT,
      }),
    ).toBe('custom')
  })
})
