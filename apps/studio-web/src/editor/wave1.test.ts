import { describe, expect, it } from 'vitest'
import { findCel } from '@pxlb/document'
import { createWorkingFromImmutable, readRgbaPixel, writeRgbaPixel } from '@pxlb/engine'
import {
  DEFAULT_JOYSTICK_POSITION,
  DEFAULT_JOYSTICK_RESET_AFTER,
  DEFAULT_JOYSTICK_SLOTS,
  JOYSTICK_REPOSITION_HOLD_MS,
  JOYSTICK_SLOT_COUNT,
  activeJoystickActions,
  clampJoystickPosition,
  joystickRepositionGesture,
  normalizeJoystickPosition,
  normalizeJoystickResetAfter,
  normalizeJoystickSlots,
  visibleJoystickSlots,
} from './config/joystickSlots'
import {
  DEFAULT_PREFS,
  formatDisplayIndex,
  normalizeExpandedWidthTimeline,
  normalizeIndicesStartAtZero,
  normalizeLayerOnlyPanel,
  normalizeLayerPanelPosition,
  normalizeQuickShapeHoldLine,
  normalizeWorkspacePrefs,
  resolveEffectiveLayerDockPosition,
  resolveExpandedWidthTimeline,
} from './config/workspaceDefaults'
import { computeNextPlaybackStep } from './hooks/usePlaybackEngine'
import { createEditorDocument } from './model'
import { angleBetween, computeSymmetrySegments, distance, fitZoom, midpoint } from './utils/geometry'
import {
  applyRgbaOutlineToWorking,
  buildDrawCanvasOptions,
  replaceRgbaColorInWorking,
} from './utils/pixelOps'

describe('Wave 1 extracted geometry utilities', () => {
  it('computes fitZoom, distance, angleBetween, and midpoint accurately', () => {
    expect(fitZoom(32)).toBe(12)
    expect(fitZoom(512)).toBe(0.5)
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5)
    expect(angleBetween({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(Math.PI / 2, 6)
    expect(midpoint({ x: 2, y: 4 }, { x: 6, y: 10 })).toEqual({ x: 4, y: 7 })
  })

  it('computes mirror and rotate symmetry segments', () => {
    const mirror = computeSymmetrySegments(
      { id: 1, enabled: true, count: 2, mode: 'mirror', angle: 0, centerX: 16, centerY: 16, color: '#fff' },
      32,
      32,
    )
    expect(mirror).toHaveLength(2)
    expect(mirror[0]?.x1).toBeLessThan(16)
    expect(mirror[0]?.x2).toBeGreaterThan(16)

    const rotate = computeSymmetrySegments(
      { id: 2, enabled: true, count: 3, mode: 'rotate', angle: 0, centerX: 10, centerY: 12, color: '#fff' },
      32,
      32,
    )
    expect(rotate).toHaveLength(3)
    expect(rotate[0]?.x1).toBe(10)
    expect(rotate[0]?.y1).toBe(12)
  })
})

describe('Wave 1 extracted pixelOps utilities', () => {
  it('applies 1px rgba8 outline around solid pixels', () => {
    const snap = createEditorDocument(8, 8, 'OutlineTest', undefined, 'rgba8')
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)
    expect(cel).not.toBeNull()
    const working = createWorkingFromImmutable(cel!.buffer)
    writeRgbaPixel(working, 2 * 8 + 2, { r: 255, g: 0, b: 0, a: 255 })

    const changed = applyRgbaOutlineToWorking(working, 8, 8, { r: 0, g: 0, b: 0 }, 200)
    expect(changed).toBe(true)
    expect(readRgbaPixel(working, 1 * 8 + 2)).toEqual({ r: 0, g: 0, b: 0, a: 200 })
    expect(readRgbaPixel(working, 2 * 8 + 1)).toEqual({ r: 0, g: 0, b: 0, a: 200 })
    expect(readRgbaPixel(working, 2 * 8 + 2)).toEqual({ r: 255, g: 0, b: 0, a: 255 })
    expect(readRgbaPixel(working, 0)).toEqual({ r: 0, g: 0, b: 0, a: 0 })
  })

  it('replaces matching rgba8 RGB pixels while keeping non-matching and transparent intact', () => {
    const snap = createEditorDocument(8, 8, 'ReplaceTest', undefined, 'rgba8')
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)
    const working = createWorkingFromImmutable(cel!.buffer)
    writeRgbaPixel(working, 0, { r: 10, g: 20, b: 30, a: 255 })
    writeRgbaPixel(working, 1, { r: 99, g: 99, b: 99, a: 255 })

    const changed = replaceRgbaColorInWorking(
      working,
      8,
      8,
      { r: 10, g: 20, b: 30 },
      { r: 200, g: 150, b: 100 },
      180,
    )
    expect(changed).toBe(true)
    expect(readRgbaPixel(working, 0)).toEqual({ r: 200, g: 150, b: 100, a: 180 })
    expect(readRgbaPixel(working, 1)).toEqual({ r: 99, g: 99, b: 99, a: 255 })
    expect(readRgbaPixel(working, 2).a).toBe(0)
  })

  it('builds DrawCanvasOptions from document, active layer, and workspace preferences', () => {
    const snap = createEditorDocument(16, 16, 'RenderOpts')
    const opts = buildDrawCanvasOptions({
      documentModel: snap.document,
      activeLayerId: snap.activeLayerId,
      prefs: { ...DEFAULT_PREFS, theme: 'pixquare-classic', tiledMode: true },
      customGrid: { enabled: false, width: 8, height: 8, offsetX: 0, offsetY: 0, color: '#38bdf8' },
      isometricGrid: { enabled: false, size: 16, color: '#a855f7' },
      perspectiveGuides: { enabled: false, lineCount: 12, color: '#f59e0b', points: [] },
    })
    expect(opts.checkerLight).toBe(true)
    expect(opts.tiledMode).toBe(true)
    expect(opts.tileGrid).toBeNull()
    expect(opts.guides).toEqual(snap.document.guides)
  })
})

describe('Wave 1 playback stepper', () => {
  it('steps forward, reverse, ping-pong, and stops after maxLoops', () => {
    expect(
      computeNextPlaybackStep({
        frameCount: 4,
        currentIndex: 1,
        loopStart: 0,
        loopEnd: 3,
        direction: 'forward',
        maxLoops: 0,
        currentDirection: 1,
        currentLoopCount: 0,
      }),
    ).toEqual({ nextIndex: 2, nextDirection: 1, nextLoopCount: 0, shouldStop: false })

    expect(
      computeNextPlaybackStep({
        frameCount: 4,
        currentIndex: 3,
        loopStart: 0,
        loopEnd: 3,
        direction: 'forward',
        maxLoops: 1,
        currentDirection: 1,
        currentLoopCount: 0,
      }),
    ).toEqual({ nextIndex: 0, nextDirection: 1, nextLoopCount: 1, shouldStop: true })

    expect(
      computeNextPlaybackStep({
        frameCount: 4,
        currentIndex: 0,
        loopStart: 0,
        loopEnd: 3,
        direction: 'reverse',
        maxLoops: 0,
        currentDirection: 1,
        currentLoopCount: 0,
      }),
    ).toEqual({ nextIndex: 3, nextDirection: 1, nextLoopCount: 1, shouldStop: false })

    const bounceBack = computeNextPlaybackStep({
      frameCount: 4,
      currentIndex: 3,
      loopStart: 0,
      loopEnd: 3,
      direction: 'ping-pong',
      maxLoops: 0,
      currentDirection: 1,
      currentLoopCount: 0,
    })
    expect(bounceBack).toEqual({ nextIndex: 2, nextDirection: -1, nextLoopCount: 0, shouldStop: false })
  })
})

describe('Workspace layer panel dock position preferences (UIW-LAY-009)', () => {
  it('defaults layerPanelPosition to bottom and normalizes valid/invalid values', () => {
    expect(DEFAULT_PREFS.layerPanelPosition).toBe('bottom')
    expect(normalizeLayerPanelPosition('bottom')).toBe('bottom')
    expect(normalizeLayerPanelPosition('left')).toBe('left')
    expect(normalizeLayerPanelPosition('right')).toBe('right')
    expect(normalizeLayerPanelPosition(undefined)).toBe('bottom')
    expect(normalizeLayerPanelPosition('top')).toBe('bottom')
    expect(normalizeLayerPanelPosition(42)).toBe('bottom')

    const leftPrefs = normalizeWorkspacePrefs({ ...DEFAULT_PREFS, layerPanelPosition: 'left' })
    expect(leftPrefs.layerPanelPosition).toBe('left')

    const invalidPrefs = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      layerPanelPosition: 'floating' as unknown as 'bottom',
    })
    expect(invalidPrefs.layerPanelPosition).toBe('bottom')
  })
})

describe('Workspace Layer-only panel mode preferences (UIW-LAY-010)', () => {
  it('defaults layerOnlyPanel to false, normalizes invalid values, and resolves side-dock placement', () => {
    expect(DEFAULT_PREFS.layerOnlyPanel).toBe(false)
    expect(normalizeLayerOnlyPanel(true)).toBe(true)
    expect(normalizeLayerOnlyPanel(false)).toBe(false)
    expect(normalizeLayerOnlyPanel(undefined)).toBe(false)
    expect(normalizeLayerOnlyPanel('yes')).toBe(false)

    const normalizedInvalid = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      layerOnlyPanel: 'true' as unknown as boolean,
    })
    expect(normalizedInvalid.layerOnlyPanel).toBe(false)

    // When Layer-only mode is OFF, effective position matches layerPanelPosition
    expect(
      resolveEffectiveLayerDockPosition({
        layerPanelPosition: 'bottom',
        layerOnlyPanel: false,
        leftHanded: false,
      }),
    ).toBe('bottom')

    // When Layer-only mode is ON and position is bottom, auto-docks to right (or left in left-handed mode)
    expect(
      resolveEffectiveLayerDockPosition({
        layerPanelPosition: 'bottom',
        layerOnlyPanel: true,
        leftHanded: false,
      }),
    ).toBe('right')
    expect(
      resolveEffectiveLayerDockPosition({
        layerPanelPosition: 'bottom',
        layerOnlyPanel: true,
        leftHanded: true,
      }),
    ).toBe('left')

    // Explicit Left/Right dock choice is preserved in Layer-only mode
    expect(
      resolveEffectiveLayerDockPosition({
        layerPanelPosition: 'left',
        layerOnlyPanel: true,
        leftHanded: false,
      }),
    ).toBe('left')
    expect(
      resolveEffectiveLayerDockPosition({
        layerPanelPosition: 'right',
        layerOnlyPanel: true,
        leftHanded: true,
      }),
    ).toBe('right')
  })
})

describe('Quick Shape Hold preference for Poly-line (DRW-LIN-003)', () => {
  it('defaults quickShapeHoldLine to true and normalizes valid/invalid values', () => {
    expect(DEFAULT_PREFS.quickShapeHoldLine).toBe(true)
    expect(normalizeQuickShapeHoldLine(true)).toBe(true)
    expect(normalizeQuickShapeHoldLine(false)).toBe(false)
    expect(normalizeQuickShapeHoldLine(undefined)).toBe(true)
    expect(normalizeQuickShapeHoldLine('no')).toBe(true)

    const disabledPrefs = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      quickShapeHoldLine: false,
    })
    expect(disabledPrefs.quickShapeHoldLine).toBe(false)

    const invalidPrefs = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      quickShapeHoldLine: 'invalid' as unknown as boolean,
    })
    expect(invalidPrefs.quickShapeHoldLine).toBe(true)
  })
})

describe('Workspace Expanded width timeline mode preferences (UIW-LAY-011)', () => {
  it('defaults expandedWidthTimeline to false, normalizes invalid values, and restricts activation to Bottom dock', () => {
    expect(DEFAULT_PREFS.expandedWidthTimeline).toBe(false)
    expect(normalizeExpandedWidthTimeline(true)).toBe(true)
    expect(normalizeExpandedWidthTimeline(false)).toBe(false)
    expect(normalizeExpandedWidthTimeline(undefined)).toBe(false)
    expect(normalizeExpandedWidthTimeline('yes')).toBe(false)

    const validPrefs = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      expandedWidthTimeline: true,
    })
    expect(validPrefs.expandedWidthTimeline).toBe(true)

    const invalidPrefs = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      expandedWidthTimeline: 'true' as unknown as boolean,
    })
    expect(invalidPrefs.expandedWidthTimeline).toBe(false)

    expect(
      resolveExpandedWidthTimeline({
        expandedWidthTimeline: false,
        layerPanelPosition: 'bottom',
        layerOnlyPanel: false,
        leftHanded: false,
      }),
    ).toBe(false)

    expect(
      resolveExpandedWidthTimeline({
        expandedWidthTimeline: true,
        layerPanelPosition: 'bottom',
        layerOnlyPanel: false,
        leftHanded: false,
      }),
    ).toBe(true)

    expect(
      resolveExpandedWidthTimeline({
        expandedWidthTimeline: true,
        layerPanelPosition: 'left',
        layerOnlyPanel: false,
        leftHanded: false,
      }),
    ).toBe(false)

    expect(
      resolveExpandedWidthTimeline({
        expandedWidthTimeline: true,
        layerPanelPosition: 'right',
        layerOnlyPanel: false,
        leftHanded: true,
      }),
    ).toBe(false)

    expect(
      resolveExpandedWidthTimeline({
        expandedWidthTimeline: true,
        layerPanelPosition: 'bottom',
        layerOnlyPanel: true,
        leftHanded: false,
      }),
    ).toBe(false)
  })
})

describe('Handy joystick quick-action slots (INP-ACC-002)', () => {
  it('defaults to six factory actions and drops unknown or extra entries', () => {
    expect(JOYSTICK_SLOT_COUNT).toBe(6)
    expect(DEFAULT_PREFS.joystickSlots).toEqual(DEFAULT_JOYSTICK_SLOTS)
    expect(normalizeJoystickSlots(undefined)).toEqual([
      'undo',
      'redo',
      'eyedropper',
      'eraser',
      'flip-h',
      'fit-view',
    ])
    expect(normalizeJoystickSlots('undo')).toEqual(DEFAULT_JOYSTICK_SLOTS)

    const custom = normalizeJoystickSlots(['brush', 'nope', null, 'flip-v', 'undo', 'redo', 'extra'])
    expect(custom).toEqual(['brush', null, null, 'flip-v', 'undo', 'redo'])
    expect(activeJoystickActions(custom)).toEqual(['brush', 'flip-v', 'undo', 'redo'])

    const cleared = normalizeJoystickSlots([])
    expect(cleared).toHaveLength(6)
    expect(activeJoystickActions(cleared)).toEqual([])

    const normalized = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      joystickSlots: ['line', 'bogus' as 'undo'],
    })
    expect(normalized.joystickSlots).toEqual(['line', null, null, null, null, null])

    const unchanged = normalizeWorkspacePrefs(DEFAULT_PREFS)
    expect(unchanged).toBe(DEFAULT_PREFS)
  })
})

describe('Handy joystick reset-after and reposition (INP-ACC-003)', () => {
  it('defaults reset-after off, keeps a position, and arms a drag only after the hold', () => {
    expect(DEFAULT_PREFS.joystickResetAfter).toEqual(DEFAULT_JOYSTICK_RESET_AFTER)
    expect(DEFAULT_PREFS.joystickPosition).toEqual(DEFAULT_JOYSTICK_POSITION)
    expect(normalizeJoystickResetAfter(undefined)).toEqual([false, false, false, false, false, false])
    expect(normalizeJoystickResetAfter([true, 'yes', 1, false])).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ])
    expect(normalizeJoystickPosition(undefined)).toEqual(DEFAULT_JOYSTICK_POSITION)
    expect(normalizeJoystickPosition({ x: 12, y: Number.NaN })).toEqual(DEFAULT_JOYSTICK_POSITION)
    expect(normalizeJoystickPosition({ x: 240, y: 80 })).toEqual({ x: 240, y: 80 })
    expect(clampJoystickPosition({ x: -20, y: 4000 }, { width: 800, height: 600 })).toEqual({
      x: 8,
      y: 420,
    })

    expect(joystickRepositionGesture(0, 0)).toBe('pending')
    expect(joystickRepositionGesture(JOYSTICK_REPOSITION_HOLD_MS - 1, 20)).toBe('cancel')
    expect(joystickRepositionGesture(JOYSTICK_REPOSITION_HOLD_MS, 0)).toBe('reposition')

    const visible = visibleJoystickSlots(
      ['eraser', null, 'undo', null, null, null],
      [true, true, false, false, false, false],
    )
    expect(visible).toEqual([
      { slotIndex: 0, action: 'eraser', resetAfter: true },
      { slotIndex: 2, action: 'undo', resetAfter: false },
    ])

    const normalized = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      joystickResetAfter: [true],
      joystickPosition: { x: 10, y: 70 },
    })
    expect(normalized.joystickResetAfter).toEqual([true, false, false, false, false, false])
    expect(normalized.joystickPosition).toEqual({ x: 10, y: 70 })
    expect(normalizeWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)
  })
})

describe('Workspace 0-based vs 1-based Frame & Tile indices preference (ANI-FRM-008)', () => {
  it('defaults indicesStartAtZero to false, normalizes invalid values, and formats display indices cleanly', () => {
    expect(DEFAULT_PREFS.indicesStartAtZero).toBe(false)
    expect(normalizeIndicesStartAtZero(true)).toBe(true)
    expect(normalizeIndicesStartAtZero(false)).toBe(false)
    expect(normalizeIndicesStartAtZero(undefined)).toBe(false)
    expect(normalizeIndicesStartAtZero('yes')).toBe(false)

    const enabledPrefs = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      indicesStartAtZero: true,
    })
    expect(enabledPrefs.indicesStartAtZero).toBe(true)

    const invalidPrefs = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      indicesStartAtZero: 'true' as unknown as boolean,
    })
    expect(invalidPrefs.indicesStartAtZero).toBe(false)

    expect(formatDisplayIndex(0, false)).toBe(1)
    expect(formatDisplayIndex(1, false)).toBe(2)
    expect(formatDisplayIndex(9, false)).toBe(10)

    expect(formatDisplayIndex(0, true)).toBe(0)
    expect(formatDisplayIndex(1, true)).toBe(1)
    expect(formatDisplayIndex(9, true)).toBe(9)

    // Clamps negative or non-finite inputs safely
    expect(formatDisplayIndex(-3, false)).toBe(1)
    expect(formatDisplayIndex(-3, true)).toBe(0)
    expect(formatDisplayIndex(Number.NaN, true)).toBe(0)
    expect(formatDisplayIndex(2.8, true)).toBe(2)
  })
})

