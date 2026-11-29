import { describe, expect, it } from 'vitest'
import { findCel } from '@pxlb/document'
import { createWorkingFromImmutable, readRgbaPixel, writeRgbaPixel } from '@pxlb/engine'
import {
  DEFAULT_PREFS,
  normalizeLayerOnlyPanel,
  normalizeLayerPanelPosition,
  normalizeQuickShapeHoldLine,
  normalizeWorkspacePrefs,
  resolveEffectiveLayerDockPosition,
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


