import { describe, expect, it } from 'vitest'
import {
  ALL_BRUSH_MODES,
  DEFAULT_PERSISTED_TOOL_OPTIONS,
  DEFAULT_TEXT_TOOL_CONFIG,
  TEXT_FONT_PRESETS,
  TEXT_TOOL_BOUNDS,
  TEXT_TOOL_CONFIG_STORAGE_KEY,
  TOOL_CAPABILITIES,
  TOOL_OPTIONS_STORAGE_KEY,
  TOOL_PARAM_BOUNDS,
  computeRotatedResizeCursor,
  isToolOptionsModified,
  loadPersistedTextToolConfig,
  loadPersistedToolOptions,
  normalizePersistedTextToolConfig,
  normalizePersistedToolOptions,
  resetToolOptionsToDefault,
  resolveViewportCursorState,
  savePersistedTextToolConfig,
  savePersistedToolOptions,
  toolShowsBrushCursor,
  toolSupportsAltEyedropper,
  toolSupportsOpacity,
  toolUsesBrushSize,
} from './toolSystem'
import { TOOL_ICON_MAP } from '../config/workspaceDefaults'
import type { ToolId } from '../model'

describe('toolSystem capabilities registry', () => {
  it('defines capabilities for every tool id in TOOL_ICON_MAP', () => {
    for (const id of Object.keys(TOOL_ICON_MAP) as ToolId[]) {
      expect(TOOL_CAPABILITIES[id]).toBeDefined()
      expect(typeof TOOL_CAPABILITIES[id].cursorKind).toBe('string')
    }
  })

  it('classifies size, opacity, brush cursor, and alt-eyedropper support accurately', () => {
    expect(toolUsesBrushSize('brush')).toBe(true)
    expect(toolUsesBrushSize('eraser')).toBe(true)
    expect(toolUsesBrushSize('line')).toBe(true)
    expect(toolUsesBrushSize('rect')).toBe(true)
    expect(toolUsesBrushSize('pan')).toBe(false)
    expect(toolUsesBrushSize('selection')).toBe(false)
    expect(toolUsesBrushSize('eyedropper')).toBe(false)

    expect(toolSupportsOpacity('brush')).toBe(true)
    expect(toolSupportsOpacity('fill')).toBe(true)
    expect(toolSupportsOpacity('eraser')).toBe(true)
    expect(toolSupportsOpacity('pan')).toBe(false)
    expect(toolSupportsOpacity('selection')).toBe(false)

    expect(toolShowsBrushCursor('brush')).toBe(true)
    expect(toolShowsBrushCursor('eraser')).toBe(true)
    expect(toolShowsBrushCursor('selection')).toBe(false)
    expect(toolShowsBrushCursor('eyedropper')).toBe(false)

    expect(toolSupportsAltEyedropper('brush')).toBe(true)
    expect(toolSupportsAltEyedropper('fill')).toBe(true)
    expect(toolSupportsAltEyedropper('selection')).toBe(false)
    expect(toolSupportsAltEyedropper('pan')).toBe(false)
  })
})

describe('computeRotatedResizeCursor', () => {
  it('maps unrotated box handles to canonical CSS resize cursors', () => {
    expect(computeRotatedResizeCursor('n', 0)).toBe('ns-resize')
    expect(computeRotatedResizeCursor('s', 0)).toBe('ns-resize')
    expect(computeRotatedResizeCursor('e', 0)).toBe('ew-resize')
    expect(computeRotatedResizeCursor('w', 0)).toBe('ew-resize')
    expect(computeRotatedResizeCursor('nw', 0)).toBe('nwse-resize')
    expect(computeRotatedResizeCursor('se', 0)).toBe('nwse-resize')
    expect(computeRotatedResizeCursor('ne', 0)).toBe('nesw-resize')
    expect(computeRotatedResizeCursor('sw', 0)).toBe('nesw-resize')
  })

  it('rotates resize cursors smoothly when transform or canvas is rotated', () => {
    expect(computeRotatedResizeCursor('n', 90)).toBe('ew-resize')
    expect(computeRotatedResizeCursor('e', 90)).toBe('ns-resize')
    expect(computeRotatedResizeCursor('n', 45)).toBe('nesw-resize')
    expect(computeRotatedResizeCursor('nw', 45)).toBe('ns-resize')
    expect(computeRotatedResizeCursor('n', -90)).toBe('ew-resize')
  })
})

describe('resolveViewportCursorState', () => {
  it('prioritizes space pan and alt eyedropper without clobbering active overlays', () => {
    expect(
      resolveViewportCursorState({
        tool: 'brush',
        panning: false,
        spaceHeld: true,
        altHeld: true,
        hasOverlaySession: false,
        selectionMoveHover: false,
        activeLayerLocked: true,
      }),
    ).toEqual({
      panning: false,
      spacePanReady: true,
      altEyedropperActive: false,
      selectionMoveHover: false,
      layerLocked: false,
    })

    expect(
      resolveViewportCursorState({
        tool: 'brush',
        panning: false,
        spaceHeld: false,
        altHeld: true,
        hasOverlaySession: false,
        selectionMoveHover: false,
        activeLayerLocked: true,
      }),
    ).toEqual({
      panning: false,
      spacePanReady: false,
      altEyedropperActive: true,
      selectionMoveHover: false,
      layerLocked: false,
    })

    expect(
      resolveViewportCursorState({
        tool: 'selection',
        panning: false,
        spaceHeld: false,
        altHeld: true,
        hasOverlaySession: false,
        selectionMoveHover: true,
        activeLayerLocked: true,
      }),
    ).toEqual({
      panning: false,
      spacePanReady: false,
      altEyedropperActive: false,
      selectionMoveHover: true,
      layerLocked: false,
    })
  })

  it('flags layerLocked for destructive tools on locked layers only', () => {
    expect(
      resolveViewportCursorState({
        tool: 'brush',
        panning: false,
        spaceHeld: false,
        altHeld: false,
        hasOverlaySession: false,
        selectionMoveHover: false,
        activeLayerLocked: true,
      }).layerLocked,
    ).toBe(true)

    expect(
      resolveViewportCursorState({
        tool: 'eyedropper',
        panning: false,
        spaceHeld: false,
        altHeld: false,
        hasOverlaySession: false,
        selectionMoveHover: false,
        activeLayerLocked: true,
      }).layerLocked,
    ).toBe(false)
  })
})

describe('persisted tool options', () => {
  it('normalizes invalid or out-of-range values safely', () => {
    const normalized = normalizePersistedToolOptions({
      brushSize: 999,
      brushOpacity: -5,
      brushMode: 'bogus',
      eyedropperSamplingMode: 'current-layer',
      selectionType: 'color-range',
      stabilizer: 75,
      wandOptions: { tolerance: 300, diagonal: true, samplingMode: 'all-layers', contiguous: false },
      colorRangeOptions: { tolerance: 42, alphaSensitivity: 55, sampledHex: '#FF00AA' },
    })

    expect(normalized.brushSize).toBe(64)
    expect(normalized.brushOpacity).toBe(1)
    expect(normalized.brushMode).toBe(DEFAULT_PERSISTED_TOOL_OPTIONS.brushMode)
    expect(normalized.eyedropperSamplingMode).toBe('current-layer')
    expect(normalized.selectionType).toBe('color-range')
    expect(normalized.stabilizer).toBe(75)
    expect(normalized.wandOptions.tolerance).toBe(255)
    expect(normalized.wandOptions.diagonal).toBe(true)
    expect(normalized.wandOptions.samplingMode).toBe('all-layers')
    expect(normalized.colorRangeOptions.tolerance).toBe(42)
    expect(normalized.colorRangeOptions.alphaSensitivity).toBe(55)
    expect(normalized.colorRangeOptions.sampledHex).toBe('#ff00aa')
  })

  it('round-trips persisted options via Storage', () => {
    const map = new Map<string, string>()
    const fakeStorage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, val: string) => {
        map.set(key, val)
      },
      removeItem: (key: string) => {
        map.delete(key)
      },
      clear: () => map.clear(),
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      get length() {
        return map.size
      },
    } as Storage

    savePersistedToolOptions(
      {
        ...DEFAULT_PERSISTED_TOOL_OPTIONS,
        brushSize: 9,
        shadingMode: 'lighten',
        eyedropperSamplingMode: 'current-layer',
      },
      fakeStorage,
    )

    expect(map.has(TOOL_OPTIONS_STORAGE_KEY)).toBe(true)
    const loaded = loadPersistedToolOptions(fakeStorage)
    expect(loaded.brushSize).toBe(9)
    expect(loaded.shadingMode).toBe('lighten')
    expect(loaded.eyedropperSamplingMode).toBe('current-layer')
  })

  it('normalizes and round-trips persisted Text Tool configuration', () => {
    const normalized = normalizePersistedTextToolConfig({
      fontFamily: '  sans-serif  ',
      fontSize: 999,
      align: 'center',
      lineSpacing: -10,
      letterSpacing: 3,
      antiAlias: true,
      threshold: 250,
    })
    expect(normalized).toEqual({
      fontFamily: 'sans-serif',
      fontSize: 256,
      align: 'center',
      lineSpacing: -4,
      letterSpacing: 3,
      antiAlias: true,
      threshold: 240,
    })

    const map = new Map<string, string>()
    const fakeStorage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, val: string) => {
        map.set(key, val)
      },
      removeItem: (key: string) => {
        map.delete(key)
      },
      clear: () => map.clear(),
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      get length() {
        return map.size
      },
    } as Storage

    savePersistedTextToolConfig(
      {
        ...DEFAULT_TEXT_TOOL_CONFIG,
        fontFamily: 'serif',
        fontSize: 14,
        align: 'right',
        lineSpacing: 5,
        letterSpacing: 2,
      },
      fakeStorage,
    )
    expect(map.has(TEXT_TOOL_CONFIG_STORAGE_KEY)).toBe(true)
    expect(loadPersistedTextToolConfig(fakeStorage)).toEqual({
      ...DEFAULT_TEXT_TOOL_CONFIG,
      fontFamily: 'serif',
      fontSize: 14,
      align: 'right',
      lineSpacing: 5,
      letterSpacing: 2,
    })
  })
})

describe('per-tool reset and modification detection', () => {
  it('detects modified state per tool without cross-contaminating other tools', () => {
    expect(isToolOptionsModified('brush', DEFAULT_PERSISTED_TOOL_OPTIONS)).toBe(false)
    expect(isToolOptionsModified('fill', DEFAULT_PERSISTED_TOOL_OPTIONS)).toBe(false)
    expect(isToolOptionsModified('pan', DEFAULT_PERSISTED_TOOL_OPTIONS)).toBe(false)

    const customizedBrush = {
      ...DEFAULT_PERSISTED_TOOL_OPTIONS,
      brushSize: 8,
      stabilizer: 40,
      bucketOptions: {
        ...DEFAULT_PERSISTED_TOOL_OPTIONS.bucketOptions,
        tolerance: 32,
      },
    }
    expect(isToolOptionsModified('brush', customizedBrush)).toBe(true)
    expect(isToolOptionsModified('fill', customizedBrush)).toBe(true)
    expect(isToolOptionsModified('eyedropper', customizedBrush)).toBe(false)

    // Resetting brush clears brush settings while preserving bucketOptions
    const afterBrushReset = resetToolOptionsToDefault('brush', customizedBrush)
    expect(isToolOptionsModified('brush', afterBrushReset)).toBe(false)
    expect(afterBrushReset.brushSize).toBe(DEFAULT_PERSISTED_TOOL_OPTIONS.brushSize)
    expect(afterBrushReset.stabilizer).toBe(DEFAULT_PERSISTED_TOOL_OPTIONS.stabilizer)
    expect(afterBrushReset.bucketOptions.tolerance).toBe(32)
    expect(isToolOptionsModified('fill', afterBrushReset)).toBe(true)

    // Resetting fill clears bucketOptions back to default
    const afterFillReset = resetToolOptionsToDefault('fill', afterBrushReset)
    expect(isToolOptionsModified('fill', afterFillReset)).toBe(false)
    expect(afterFillReset.bucketOptions.tolerance).toBe(
      DEFAULT_PERSISTED_TOOL_OPTIONS.bucketOptions.tolerance,
    )
  })
})

describe('canonical tool and text parameter bounds', () => {
  it('exposes consistent canonical ranges and clamps out-of-range inputs', () => {
    expect(ALL_BRUSH_MODES).toContain('spray-opacity')
    expect(ALL_BRUSH_MODES.length).toBe(9)
    expect(TEXT_FONT_PRESETS).toContain('monospace')

    const clamped = normalizePersistedToolOptions({
      brushSize: 0,
      brushOpacity: 150,
      sprayIntensity: 1,
      stabilizer: 200,
      polygonSides: 1,
      polygonCornerRadius: 99,
      lightingToolOptions: {
        intensity: 999,
        glowRadius: 0,
        spread: 999,
        color: '#ffffff',
        blendMode: 'screen',
      },
    })

    expect(clamped.brushSize).toBe(TOOL_PARAM_BOUNDS.brushSize.min)
    expect(clamped.brushOpacity).toBe(TOOL_PARAM_BOUNDS.brushOpacity.max)
    expect(clamped.sprayIntensity).toBe(TOOL_PARAM_BOUNDS.sprayIntensity.min)
    expect(clamped.stabilizer).toBe(TOOL_PARAM_BOUNDS.stabilizer.max)
    expect(clamped.polygonSides).toBe(TOOL_PARAM_BOUNDS.polygonSides.min)
    expect(clamped.polygonCornerRadius).toBe(TOOL_PARAM_BOUNDS.polygonCornerRadius.max)
    expect(clamped.lightingToolOptions.intensity).toBe(TOOL_PARAM_BOUNDS.lightingIntensity.max)
    expect(clamped.lightingToolOptions.glowRadius).toBe(TOOL_PARAM_BOUNDS.lightingGlowRadius.min)
    expect(clamped.lightingToolOptions.spread).toBe(TOOL_PARAM_BOUNDS.lightingSpread.max)

    const clampedText = normalizePersistedTextToolConfig({
      fontSize: 1,
      lineSpacing: 99,
      letterSpacing: -99,
      threshold: -10,
    })
    expect(clampedText.fontSize).toBe(TEXT_TOOL_BOUNDS.fontSize.min)
    expect(clampedText.lineSpacing).toBe(TEXT_TOOL_BOUNDS.lineSpacing.max)
    expect(clampedText.letterSpacing).toBe(TEXT_TOOL_BOUNDS.letterSpacing.min)
    expect(clampedText.threshold).toBe(TEXT_TOOL_BOUNDS.threshold.min)
  })
})

