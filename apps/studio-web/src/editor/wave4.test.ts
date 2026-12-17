import { describe, expect, it, vi } from 'vitest'
import {
  classifyWheelGesture,
  computeFocusPixelPan,
  computeViewportFittedZoom,
  computeWheelZoomFactor,
  createWheelGestureTracker,
} from './hooks/useViewportZoomPan'
import {
  dedupePolygonPoints,
  filterOutSelectedOffCanvasPixels,
} from './controllers/useSelectionClipboard'
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  SHORTCUT_CATEGORY_ORDER,
  SHORTCUT_DESCRIPTORS,
  STRUCTURAL_SHORTCUTS,
  assignShortcutBinding,
  extractShortcutOverrides,
  findStructuralShortcutConflict,
  formatShortcutForDisplay,
  normalizeShortcutBinding,
  resolveKeyboardShortcuts,
  shortcutFromKeyboardEvent,
} from './config/keyboardShortcuts'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import {
  dispatchGestureAction,
  isEditableInputTag,
  matchCustomShortcutAction,
} from './hooks/useKeyboardShortcuts'

describe('Wave 4 extracted pure helpers', () => {
  it('computes wheel zoom factors for pixel, line, and page delta modes', () => {
    expect(computeWheelZoomFactor(0, 0)).toBeNull()
    const zoomIn = computeWheelZoomFactor(-100, 0)
    const zoomOut = computeWheelZoomFactor(100, 0)
    expect(zoomIn).not.toBeNull()
    expect(zoomOut).not.toBeNull()
    expect(zoomIn!).toBeGreaterThan(1)
    expect(zoomOut!).toBeLessThan(1)
    expect(computeWheelZoomFactor(-1000, 0)).toBeCloseTo(Math.exp(240 * 0.00186), 8)
    expect(computeWheelZoomFactor(10, 1)).toBeCloseTo(Math.exp(-240 * 0.00186), 8)
    expect(computeWheelZoomFactor(1, 2)).toBeCloseTo(Math.exp(-240 * 0.00186), 8)
  })

  it('classifies wheel events across mouse wheel, touchpad pinch, two-finger scroll pan, and Shift+Wheel', () => {
    const tracker = createWheelGestureTracker()

    // Discrete physical mouse wheel zooms anchored at cursor
    const mouseZoom = classifyWheelGesture(
      { deltaX: 0, deltaY: -120, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false },
      tracker,
      1000,
    )
    expect(mouseZoom?.kind).toBe('zoom')
    if (mouseZoom?.kind === 'zoom') expect(mouseZoom.factor).toBeGreaterThan(1)

    // Ctrl+Wheel / trackpad pinch-to-zoom scales small pinch deltas and zooms
    const pinchZoom = classifyWheelGesture(
      { deltaX: 0, deltaY: -8, deltaMode: 0, ctrlKey: true, metaKey: false, shiftKey: false },
      tracker,
      1100,
    )
    expect(pinchZoom?.kind).toBe('zoom')
    if (pinchZoom?.kind === 'zoom') {
      expect(pinchZoom.factor).toBeCloseTo(computeWheelZoomFactor(-8 * 2.2, 0)!, 6)
    }

    // Touchpad 2-finger pan (diagonal / small pixel / non-integer delta) pans cleanly
    const tpPan = classifyWheelGesture(
      { deltaX: 12, deltaY: -18, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false },
      tracker,
      2000,
    )
    expect(tpPan).toEqual({ kind: 'pan', dx: -12, dy: 18 })

    // Touchpad momentum continuation hitting integer -40/-100 within 180ms stays pan
    const momentumPan = classifyWheelGesture(
      { deltaX: 0, deltaY: -40, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false },
      tracker,
      2050,
    )
    expect(momentumPan).toEqual({ kind: 'pan', dx: -0, dy: 40 })

    // Shift+Wheel pans horizontally
    const shiftPan = classifyWheelGesture(
      { deltaX: 0, deltaY: 100, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: true },
      tracker,
      3000,
    )
    expect(shiftPan).toEqual({ kind: 'pan', dx: -100, dy: -0 })
  })

  it('computes viewport fitted zoom and focus pixel pan offsets', () => {
    expect(computeViewportFittedZoom(0, 0, 0, 0, 32, 32)).toBe(12)
    expect(computeViewportFittedZoom(180, 180, 20, 20, 32, 32)).toBe(4)
    expect(computeViewportFittedZoom(150, 150, 20, 20, 32, 32)).toBe(3.5)
    expect(computeViewportFittedZoom(2000, 1200, 0, 0, 32, 32)).toBe(12)

    expect(computeFocusPixelPan(15, 15, 32, 32, 8)).toEqual({ x: 4, y: 4 })
    expect(computeFocusPixelPan(0, 31, 32, 32, 4)).toEqual({ x: 62, y: -62 })
  })

  it('deduplicates consecutive polygon points and filters cleared off-canvas pixels', () => {
    expect(
      dedupePolygonPoints([
        { x: 1, y: 2 },
        { x: 1, y: 2 },
        { x: 5, y: 2 },
        { x: 5, y: 6 },
        { x: 5, y: 6 },
        { x: 1, y: 2 },
      ]),
    ).toEqual([
      { x: 1, y: 2 },
      { x: 5, y: 2 },
      { x: 5, y: 6 },
      { x: 1, y: 2 },
    ])

    const off = [
      { x: -1, y: 0, value: 1 },
      { x: 35, y: 4, value: 2 },
    ]
    expect(filterOutSelectedOffCanvasPixels(off, [{ x: -1, y: 0 }])).toEqual([off[1]])
    expect(filterOutSelectedOffCanvasPixels(off, undefined)).toBe(off)
  })

  it('guards editable input elements and dispatches gesture actions', () => {
    expect(isEditableInputTag('TEXTAREA', undefined, false)).toBe(true)
    expect(isEditableInputTag('SELECT', undefined, false)).toBe(true)
    expect(isEditableInputTag('DIV', undefined, true)).toBe(true)
    expect(isEditableInputTag('INPUT', 'text', false)).toBe(true)
    expect(isEditableInputTag('INPUT', 'range', false)).toBe(false)
    expect(isEditableInputTag('INPUT', 'color', false)).toBe(false)
    expect(isEditableInputTag('CANVAS', undefined, false)).toBe(false)

    const handlers = {
      undo: vi.fn(),
      redo: vi.fn(),
      selectTool: vi.fn(),
      stepFrame: vi.fn(),
      fitView: vi.fn(),
    }
    dispatchGestureAction('undo', handlers)
    dispatchGestureAction('redo', handlers)
    dispatchGestureAction('eyedropper', handlers)
    dispatchGestureAction('next-frame', handlers)
    dispatchGestureAction('prev-frame', handlers)
    dispatchGestureAction('fit-view', handlers)

    expect(handlers.undo).toHaveBeenCalledTimes(1)
    expect(handlers.redo).toHaveBeenCalledTimes(1)
    expect(handlers.selectTool).toHaveBeenCalledWith('eyedropper')
    expect(handlers.stepFrame).toHaveBeenNthCalledWith(1, 1)
    expect(handlers.stepFrame).toHaveBeenNthCalledWith(2, -1)
    expect(handlers.fitView).toHaveBeenCalledTimes(1)
  })
})

describe('Customizable hardware keyboard shortcuts (INP-QAK-013)', () => {
  it('defines unique defaults and normalizes/formats bindings across modifier forms', () => {
    const defaultValues = SHORTCUT_DESCRIPTORS.map((d) => DEFAULT_KEYBOARD_SHORTCUTS[d.id])
    expect(new Set(defaultValues).size).toBe(SHORTCUT_DESCRIPTORS.length)

    expect(normalizeShortcutBinding('ctrl+z')).toBe('Mod+Z')
    expect(normalizeShortcutBinding('Cmd+Shift+z')).toBe('Mod+Shift+Z')
    expect(normalizeShortcutBinding('alt+k')).toBe('Alt+K')
    expect(normalizeShortcutBinding('+')).toBe('Plus')
    expect(normalizeShortcutBinding('escape')).toBe('')

    expect(formatShortcutForDisplay('Mod+Shift+Z')).toBe('Ctrl/⌘ + Shift + Z')
    expect(formatShortcutForDisplay('Plus')).toBe('+')
    expect(formatShortcutForDisplay('')).toBe('Unassigned')
  })

  it('parses KeyboardEvent combos and rejects reserved structural/modifier-only keys', () => {
    const keyEvt = (overrides: Partial<KeyboardEvent>): KeyboardEvent =>
      ({
        key: '',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        ...overrides,
      }) as KeyboardEvent

    expect(shortcutFromKeyboardEvent(keyEvt({ key: 'b' }))).toBe('B')
    expect(shortcutFromKeyboardEvent(keyEvt({ key: 'Z', ctrlKey: true, shiftKey: true }))).toBe(
      'Mod+Shift+Z',
    )
    expect(shortcutFromKeyboardEvent(keyEvt({ key: 'z', altKey: true }))).toBe('Alt+Z')
    expect(shortcutFromKeyboardEvent(keyEvt({ key: 'Tab' }))).toBe('Tab')
    expect(shortcutFromKeyboardEvent(keyEvt({ key: '+' }))).toBe('Plus')

    expect(shortcutFromKeyboardEvent(keyEvt({ key: 'Shift', shiftKey: true }))).toBeNull()
    expect(shortcutFromKeyboardEvent(keyEvt({ key: 'Escape' }))).toBeNull()
    expect(shortcutFromKeyboardEvent(keyEvt({ key: 'Enter' }))).toBeNull()
    expect(shortcutFromKeyboardEvent(keyEvt({ key: ' ' }))).toBeNull()
    expect(shortcutFromKeyboardEvent(keyEvt({ key: 'Backspace' }))).toBeNull()
  })

  it('resolves conflicts, extracts minimal overrides, normalizes prefs, and dispatches custom bindings', () => {
    // Reassigning Brush to 'E' clears Eraser without leaving duplicate bindings
    const reassigned = assignShortcutBinding(DEFAULT_KEYBOARD_SHORTCUTS, 'tool-brush', 'e')
    expect(reassigned.clearedActionId).toBe('tool-eraser')
    expect(reassigned.nextMap['tool-brush']).toBe('E')
    expect(reassigned.nextMap['tool-eraser']).toBe('')

    const overrides = extractShortcutOverrides(reassigned.nextMap)
    expect(overrides).toEqual({
      'tool-brush': 'E',
      'tool-eraser': '',
    })

    // Invalid overrides are sanitized during workspace prefs normalization
    const prefs = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      keyboardShortcuts: {
        ...overrides,
        'tool-line': 'Escape',
      },
    })
    expect(prefs.keyboardShortcuts).toEqual(overrides)

    const runtimeMap = resolveKeyboardShortcuts(prefs.keyboardShortcuts)
    expect(
      matchCustomShortcutAction(
        { key: 'e', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        runtimeMap,
      ),
    ).toBe('tool-brush')
    expect(
      matchCustomShortcutAction(
        { key: 'b', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        runtimeMap,
      ),
    ).toBeNull()

    // Legacy V / Mod+Shift+Z fallbacks respect explicit rebinds on tool-move / edit-redo
    expect(
      matchCustomShortcutAction(
        { key: 'v', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        runtimeMap,
      ),
    ).toBe('tool-move')
    const reboundMove = assignShortcutBinding(runtimeMap, 'tool-move', 'k').nextMap
    expect(
      matchCustomShortcutAction(
        { key: 'v', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        reboundMove,
      ),
    ).toBeNull()
    expect(
      matchCustomShortcutAction(
        { key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        reboundMove,
      ),
    ).toBe('tool-move')
  })
})

describe('Default keyboard shortcut key-binding list (INP-QAK-014)', () => {
  it('covers tools, edit, layers, view, and timeline categories with 45 unique out-of-the-box bindings', () => {
    expect(SHORTCUT_CATEGORY_ORDER).toEqual(['tools', 'edit', 'layers', 'view', 'timeline'])
    expect(SHORTCUT_DESCRIPTORS.length).toBe(45)

    const categoriesPresent = new Set(SHORTCUT_DESCRIPTORS.map((d) => d.category))
    expect(categoriesPresent).toEqual(new Set(SHORTCUT_CATEGORY_ORDER))

    const defaultValues = SHORTCUT_DESCRIPTORS.map((d) => DEFAULT_KEYBOARD_SHORTCUTS[d.id])
    expect(defaultValues.every((v) => v.length > 0)).toBe(true)
    expect(new Set(defaultValues).size).toBe(SHORTCUT_DESCRIPTORS.length)
  })

  it('includes default layer action and specialty tool shortcuts and formats arrow bindings clearly', () => {
    expect(DEFAULT_KEYBOARD_SHORTCUTS['edit-duplicate']).toBe('Mod+J')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['layer-new']).toBe('Shift+N')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['layer-duplicate']).toBe('Shift+D')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['layer-merge-down']).toBe('Shift+M')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['layer-toggle-visibility']).toBe('Shift+V')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['layer-up']).toBe('Alt+ArrowUp')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['layer-down']).toBe('Alt+ArrowDown')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['tool-liquify']).toBe('J')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['tool-light-brush']).toBe('F')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['tool-light-beam']).toBe('N')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['tool-light-streak']).toBe('O')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['tool-light-trail']).toBe('U')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['tool-neon-pen']).toBe('W')

    expect(formatShortcutForDisplay('Alt+ArrowUp')).toBe('Alt + ↑')
    expect(formatShortcutForDisplay('Alt+ArrowDown')).toBe('Alt + ↓')
    expect(
      matchCustomShortcutAction(
        { key: 'ArrowUp', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false },
        DEFAULT_KEYBOARD_SHORTCUTS,
      ),
    ).toBe('layer-up')
    expect(
      matchCustomShortcutAction(
        { key: 'N', ctrlKey: false, metaKey: false, altKey: false, shiftKey: true },
        DEFAULT_KEYBOARD_SHORTCUTS,
      ),
    ).toBe('layer-new')
    expect(
      matchCustomShortcutAction(
        { key: 'j', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        DEFAULT_KEYBOARD_SHORTCUTS,
      ),
    ).toBe('tool-liquify')
    expect(
      matchCustomShortcutAction(
        { key: 'w', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        DEFAULT_KEYBOARD_SHORTCUTS,
      ),
    ).toBe('tool-neon-pen')
  })

  it('exposes built-in structural and modifier shortcut metadata for reference display', () => {
    expect(STRUCTURAL_SHORTCUTS.length).toBeGreaterThanOrEqual(8)
    const keys = STRUCTURAL_SHORTCUTS.map((item) => item.keys)
    expect(keys).toContain('Space')
    expect(keys).toContain('Escape')
    expect(keys).toContain('Enter')
    expect(keys).toContain('?')

    expect(findStructuralShortcutConflict('x')).toMatchObject({ combo: 'X' })
    expect(findStructuralShortcutConflict('Mod+D')).toMatchObject({ combo: 'Ctrl/⌘ + D' })
    expect(findStructuralShortcutConflict('K')).toBeNull()
  })

  it('supports shortcut profiles, conflict swapping, Properties toggle shortcut, and JSON export/import', async () => {
    const shortcutsMod = await import('./config/keyboardShortcuts')
    expect(DEFAULT_KEYBOARD_SHORTCUTS['view-toggle-properties']).toBe('F4')

    const asepriteOverrides = shortcutsMod.getShortcutProfileOverrides('aseprite')
    expect(asepriteOverrides['tool-move']).toBe('V')
    expect(asepriteOverrides['tool-selection']).toBe('M')
    expect(shortcutsMod.detectShortcutProfile(asepriteOverrides)).toBe('aseprite')
    expect(shortcutsMod.detectShortcutProfile({})).toBe('pxlb-default')
    expect(shortcutsMod.detectShortcutProfile({ 'tool-brush': 'K' })).toBe('custom')

    const swapped = shortcutsMod.swapShortcutBindings(
      DEFAULT_KEYBOARD_SHORTCUTS,
      'tool-brush',
      'tool-eraser',
    )
    expect(swapped['tool-brush']).toBe('E')
    expect(swapped['tool-eraser']).toBe('B')

    const exported = shortcutsMod.exportShortcutsJson(asepriteOverrides)
    const imported = shortcutsMod.importShortcutsJson(exported)
    expect(imported).toEqual(asepriteOverrides)
    expect(shortcutsMod.importShortcutsJson('not valid json')).toBeNull()
  })
})


