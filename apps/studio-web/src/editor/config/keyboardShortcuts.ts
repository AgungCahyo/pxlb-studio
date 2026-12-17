import { translateActive } from '../locale'

export type ShortcutCategory = 'tools' | 'edit' | 'layers' | 'view' | 'timeline'

export type ShortcutActionId =
  | 'tool-brush'
  | 'tool-eraser'
  | 'tool-line'
  | 'tool-rect'
  | 'tool-selection'
  | 'tool-fill'
  | 'tool-eyedropper'
  | 'tool-move'
  | 'tool-pan'
  | 'tool-liquify'
  | 'tool-light-brush'
  | 'tool-light-beam'
  | 'tool-light-streak'
  | 'tool-light-trail'
  | 'tool-neon-pen'
  | 'tool-swap-colors'
  | 'tool-text'
  | 'edit-undo'
  | 'edit-redo'
  | 'edit-select-all'
  | 'edit-deselect'
  | 'edit-invert-selection'
  | 'edit-copy'
  | 'edit-cut'
  | 'edit-paste'
  | 'edit-duplicate'
  | 'edit-transform'
  | 'layer-new'
  | 'layer-duplicate'
  | 'layer-merge-down'
  | 'layer-toggle-visibility'
  | 'layer-up'
  | 'layer-down'
  | 'brush-size-down'
  | 'brush-size-up'
  | 'view-quick-menu'
  | 'view-no-ui'
  | 'view-fit'
  | 'view-zoom-in'
  | 'view-zoom-out'
  | 'view-toggle-properties'
  | 'view-help-shortcuts'
  | 'frame-prev'
  | 'frame-next'
  | 'playback-toggle'

export type ShortcutProfileId = 'pxlb-default' | 'aseprite' | 'photoshop' | 'custom'
export type HoldSpaceOverride = 'pan' | 'eyedropper' | 'zoom-drag' | 'none'
export type HoldAltOverride = 'eyedropper' | 'erase' | 'swap-color' | 'none'
export type MouseMiddleAction = 'pan' | 'eyedropper' | 'reset-zoom' | 'none'
export type MouseRightAction = 'context-menu' | 'eyedropper' | 'erase' | 'swap-color'
export type MouseWheelAction = 'zoom' | 'brush-size' | 'frame-scrub' | 'layer-cycle'
export type StylusBarrelPrimaryAction = 'quick-menu' | 'eyedropper' | 'eraser' | 'pan' | 'undo' | 'none'
export type StylusBarrelSecondaryAction = 'double-tap-pref' | 'eyedropper' | 'eraser' | 'pan' | 'undo' | 'none'

export interface ShortcutDescriptor {
  readonly id: ShortcutActionId
  readonly label: string
  readonly category: ShortcutCategory
  readonly defaultBinding: string
}

export interface StructuralShortcutDescriptor {
  readonly id: string
  readonly label: string
  readonly keys: string
  readonly scope: string
}

export type KeyboardShortcutMap = Record<ShortcutActionId, string>

export const SHORTCUT_CATEGORY_ORDER: readonly ShortcutCategory[] = [
  'tools',
  'edit',
  'layers',
  'view',
  'timeline',
]

export function getShortcutCategoryLabel(cat: ShortcutCategory): string {
  switch (cat) {
    case 'tools':
      return translateActive('shortcuts.cat.tools')
    case 'edit':
      return translateActive('shortcuts.cat.edit')
    case 'layers':
      return translateActive('shortcuts.cat.layers')
    case 'view':
      return translateActive('shortcuts.cat.view')
    case 'timeline':
      return translateActive('shortcuts.cat.timeline')
  }
}

export function getShortcutActionLabel(id: ShortcutActionId): string {
  switch (id) {
    case 'tool-brush':
      return translateActive('shortcuts.action.tool-brush')
    case 'tool-eraser':
      return translateActive('shortcuts.action.tool-eraser')
    case 'tool-line':
      return translateActive('shortcuts.action.tool-line')
    case 'tool-rect':
      return translateActive('shortcuts.action.tool-rect')
    case 'tool-selection':
      return translateActive('shortcuts.action.tool-selection')
    case 'tool-fill':
      return translateActive('shortcuts.action.tool-fill')
    case 'tool-eyedropper':
      return translateActive('shortcuts.action.tool-eyedropper')
    case 'tool-move':
      return translateActive('shortcuts.action.tool-move')
    case 'tool-pan':
      return translateActive('shortcuts.action.tool-pan')
    case 'tool-liquify':
      return translateActive('shortcuts.action.tool-liquify')
    case 'tool-light-brush':
      return translateActive('shortcuts.action.tool-light-brush')
    case 'tool-light-beam':
      return translateActive('shortcuts.action.tool-light-beam')
    case 'tool-light-streak':
      return translateActive('shortcuts.action.tool-light-streak')
    case 'tool-light-trail':
      return translateActive('shortcuts.action.tool-light-trail')
    case 'tool-neon-pen':
      return translateActive('shortcuts.action.tool-neon-pen')
    case 'tool-swap-colors':
      return translateActive('shortcuts.action.tool-swap-colors')
    case 'tool-text':
      return translateActive('shortcuts.action.tool-text')
    case 'edit-undo':
      return translateActive('shortcuts.action.edit-undo')
    case 'edit-redo':
      return translateActive('shortcuts.action.edit-redo')
    case 'edit-select-all':
      return translateActive('shortcuts.action.edit-select-all')
    case 'edit-deselect':
      return translateActive('shortcuts.action.edit-deselect')
    case 'edit-invert-selection':
      return translateActive('shortcuts.action.edit-invert-selection')
    case 'edit-copy':
      return translateActive('shortcuts.action.edit-copy')
    case 'edit-cut':
      return translateActive('shortcuts.action.edit-cut')
    case 'edit-paste':
      return translateActive('shortcuts.action.edit-paste')
    case 'edit-duplicate':
      return translateActive('shortcuts.action.edit-duplicate')
    case 'edit-transform':
      return translateActive('shortcuts.action.edit-transform')
    case 'layer-new':
      return translateActive('shortcuts.action.layer-new')
    case 'layer-duplicate':
      return translateActive('shortcuts.action.layer-duplicate')
    case 'layer-merge-down':
      return translateActive('shortcuts.action.layer-merge-down')
    case 'layer-toggle-visibility':
      return translateActive('shortcuts.action.layer-toggle-visibility')
    case 'layer-up':
      return translateActive('shortcuts.action.layer-up')
    case 'layer-down':
      return translateActive('shortcuts.action.layer-down')
    case 'brush-size-down':
      return translateActive('shortcuts.action.brush-size-down')
    case 'brush-size-up':
      return translateActive('shortcuts.action.brush-size-up')
    case 'view-quick-menu':
      return translateActive('shortcuts.action.view-quick-menu')
    case 'view-no-ui':
      return translateActive('shortcuts.action.view-no-ui')
    case 'view-fit':
      return translateActive('shortcuts.action.view-fit')
    case 'view-zoom-in':
      return translateActive('shortcuts.action.view-zoom-in')
    case 'view-zoom-out':
      return translateActive('shortcuts.action.view-zoom-out')
    case 'view-toggle-properties':
      return translateActive('shortcuts.action.view-toggle-properties')
    case 'view-help-shortcuts':
      return translateActive('shortcuts.action.view-help-shortcuts')
    case 'frame-prev':
      return translateActive('shortcuts.action.frame-prev')
    case 'frame-next':
      return translateActive('shortcuts.action.frame-next')
    case 'playback-toggle':
      return translateActive('shortcuts.action.playback-toggle')
  }
}

export const SHORTCUT_CATEGORY_LABELS: Record<ShortcutCategory, string> = {
  get tools() {
    return getShortcutCategoryLabel('tools')
  },
  get edit() {
    return getShortcutCategoryLabel('edit')
  },
  get layers() {
    return getShortcutCategoryLabel('layers')
  },
  get view() {
    return getShortcutCategoryLabel('view')
  },
  get timeline() {
    return getShortcutCategoryLabel('timeline')
  },
}

export const SHORTCUT_DESCRIPTORS: readonly ShortcutDescriptor[] = [
  { id: 'tool-brush', get label() { return getShortcutActionLabel('tool-brush') }, category: 'tools', defaultBinding: 'B' },
  { id: 'tool-eraser', get label() { return getShortcutActionLabel('tool-eraser') }, category: 'tools', defaultBinding: 'E' },
  { id: 'tool-line', get label() { return getShortcutActionLabel('tool-line') }, category: 'tools', defaultBinding: 'L' },
  { id: 'tool-rect', get label() { return getShortcutActionLabel('tool-rect') }, category: 'tools', defaultBinding: 'R' },
  { id: 'tool-selection', get label() { return getShortcutActionLabel('tool-selection') }, category: 'tools', defaultBinding: 'S' },
  { id: 'tool-fill', get label() { return getShortcutActionLabel('tool-fill') }, category: 'tools', defaultBinding: 'G' },
  { id: 'tool-eyedropper', get label() { return getShortcutActionLabel('tool-eyedropper') }, category: 'tools', defaultBinding: 'I' },
  { id: 'tool-move', get label() { return getShortcutActionLabel('tool-move') }, category: 'tools', defaultBinding: 'M' },
  { id: 'tool-pan', get label() { return getShortcutActionLabel('tool-pan') }, category: 'tools', defaultBinding: 'H' },
  { id: 'tool-liquify', get label() { return getShortcutActionLabel('tool-liquify') }, category: 'tools', defaultBinding: 'J' },
  { id: 'tool-light-brush', get label() { return getShortcutActionLabel('tool-light-brush') }, category: 'tools', defaultBinding: 'F' },
  { id: 'tool-light-beam', get label() { return getShortcutActionLabel('tool-light-beam') }, category: 'tools', defaultBinding: 'N' },
  { id: 'tool-light-streak', get label() { return getShortcutActionLabel('tool-light-streak') }, category: 'tools', defaultBinding: 'O' },
  { id: 'tool-light-trail', get label() { return getShortcutActionLabel('tool-light-trail') }, category: 'tools', defaultBinding: 'U' },
  { id: 'tool-neon-pen', get label() { return getShortcutActionLabel('tool-neon-pen') }, category: 'tools', defaultBinding: 'W' },
  { id: 'tool-swap-colors', get label() { return getShortcutActionLabel('tool-swap-colors') }, category: 'tools', defaultBinding: 'X' },
  { id: 'tool-text', get label() { return getShortcutActionLabel('tool-text') }, category: 'tools', defaultBinding: 'T' },

  { id: 'edit-undo', get label() { return getShortcutActionLabel('edit-undo') }, category: 'edit', defaultBinding: 'Mod+Z' },
  { id: 'edit-redo', get label() { return getShortcutActionLabel('edit-redo') }, category: 'edit', defaultBinding: 'Mod+Y' },
  { id: 'edit-select-all', get label() { return getShortcutActionLabel('edit-select-all') }, category: 'edit', defaultBinding: 'Mod+A' },
  { id: 'edit-deselect', get label() { return getShortcutActionLabel('edit-deselect') }, category: 'edit', defaultBinding: 'Mod+D' },
  { id: 'edit-invert-selection', get label() { return getShortcutActionLabel('edit-invert-selection') }, category: 'edit', defaultBinding: 'Shift+I' },
  { id: 'edit-copy', get label() { return getShortcutActionLabel('edit-copy') }, category: 'edit', defaultBinding: 'Mod+C' },
  { id: 'edit-cut', get label() { return getShortcutActionLabel('edit-cut') }, category: 'edit', defaultBinding: 'Mod+X' },
  { id: 'edit-paste', get label() { return getShortcutActionLabel('edit-paste') }, category: 'edit', defaultBinding: 'Mod+V' },
  { id: 'edit-duplicate', get label() { return getShortcutActionLabel('edit-duplicate') }, category: 'edit', defaultBinding: 'Mod+J' },
  { id: 'edit-transform', get label() { return getShortcutActionLabel('edit-transform') }, category: 'edit', defaultBinding: 'Mod+T' },

  { id: 'layer-new', get label() { return getShortcutActionLabel('layer-new') }, category: 'layers', defaultBinding: 'Shift+N' },
  { id: 'layer-duplicate', get label() { return getShortcutActionLabel('layer-duplicate') }, category: 'layers', defaultBinding: 'Shift+D' },
  { id: 'layer-merge-down', get label() { return getShortcutActionLabel('layer-merge-down') }, category: 'layers', defaultBinding: 'Shift+M' },
  { id: 'layer-toggle-visibility', get label() { return getShortcutActionLabel('layer-toggle-visibility') }, category: 'layers', defaultBinding: 'Shift+V' },
  { id: 'layer-up', get label() { return getShortcutActionLabel('layer-up') }, category: 'layers', defaultBinding: 'Alt+ArrowUp' },
  { id: 'layer-down', get label() { return getShortcutActionLabel('layer-down') }, category: 'layers', defaultBinding: 'Alt+ArrowDown' },

  { id: 'brush-size-down', get label() { return getShortcutActionLabel('brush-size-down') }, category: 'view', defaultBinding: '[' },
  { id: 'brush-size-up', get label() { return getShortcutActionLabel('brush-size-up') }, category: 'view', defaultBinding: ']' },
  { id: 'view-quick-menu', get label() { return getShortcutActionLabel('view-quick-menu') }, category: 'view', defaultBinding: 'Q' },
  { id: 'view-no-ui', get label() { return getShortcutActionLabel('view-no-ui') }, category: 'view', defaultBinding: 'Tab' },
  { id: 'view-fit', get label() { return getShortcutActionLabel('view-fit') }, category: 'view', defaultBinding: 'Mod+0' },
  { id: 'view-zoom-in', get label() { return getShortcutActionLabel('view-zoom-in') }, category: 'view', defaultBinding: 'Mod+Plus' },
  { id: 'view-zoom-out', get label() { return getShortcutActionLabel('view-zoom-out') }, category: 'view', defaultBinding: 'Mod+-' },
  { id: 'view-toggle-properties', get label() { return getShortcutActionLabel('view-toggle-properties') }, category: 'view', defaultBinding: 'F4' },
  { id: 'view-help-shortcuts', get label() { return getShortcutActionLabel('view-help-shortcuts') }, category: 'view', defaultBinding: '?' },

  { id: 'frame-prev', get label() { return getShortcutActionLabel('frame-prev') }, category: 'timeline', defaultBinding: ',' },
  { id: 'frame-next', get label() { return getShortcutActionLabel('frame-next') }, category: 'timeline', defaultBinding: '.' },
  { id: 'playback-toggle', get label() { return getShortcutActionLabel('playback-toggle') }, category: 'timeline', defaultBinding: 'P' },
]

export const STRUCTURAL_SHORTCUTS: readonly StructuralShortcutDescriptor[] = [
  {
    id: 'struct-space-pan',
    get label() { return translateActive('shortcuts.struct.spacePanLabel') },
    keys: 'Space',
    get scope() { return translateActive('shortcuts.scope.canvas') },
  },
  {
    id: 'struct-shift-constrain',
    get label() { return translateActive('shortcuts.struct.shiftConstrainLabel') },
    keys: 'Shift',
    get scope() { return translateActive('shortcuts.scope.drawing') },
  },
  {
    id: 'struct-alt-rotate',
    get label() { return translateActive('shortcuts.struct.altRotateLabel') },
    keys: 'Alt',
    get scope() { return translateActive('shortcuts.scope.shapeTool') },
  },
  {
    id: 'struct-alt-eyedropper',
    get label() { return translateActive('shortcuts.struct.altEyedropperLabel') },
    keys: 'Alt',
    get scope() { return translateActive('shortcuts.scope.drawing') },
  },
  {
    id: 'struct-swap-colors',
    get label() { return translateActive('shortcuts.struct.swapColorsLabel') },
    keys: 'X',
    get scope() { return translateActive('shortcuts.scope.tools') },
  },
  {
    id: 'struct-text-tool',
    get label() { return translateActive('shortcuts.struct.textToolLabel') },
    keys: 'T',
    get scope() { return translateActive('shortcuts.scope.tools') },
  },
  {
    id: 'struct-zoom-inout',
    get label() { return translateActive('shortcuts.struct.zoomInOutLabel') },
    keys: 'Ctrl/⌘ + / -',
    get scope() { return translateActive('shortcuts.scope.canvas') },
  },
  {
    id: 'struct-deselect',
    get label() { return translateActive('shortcuts.struct.deselectLabel') },
    keys: 'Ctrl/⌘ + D',
    get scope() { return translateActive('shortcuts.scope.selection') },
  },
  {
    id: 'struct-invert-sel',
    get label() { return translateActive('shortcuts.struct.invertSelLabel') },
    keys: 'Shift + I',
    get scope() { return translateActive('shortcuts.scope.selection') },
  },
  {
    id: 'struct-enter-commit',
    get label() { return translateActive('shortcuts.struct.enterCommitLabel') },
    keys: 'Enter',
    get scope() { return translateActive('shortcuts.scope.overlay') },
  },
  {
    id: 'struct-escape-cancel',
    get label() { return translateActive('shortcuts.struct.escapeCancelLabel') },
    keys: 'Escape',
    get scope() { return translateActive('shortcuts.scope.global') },
  },
  {
    id: 'struct-delete-clear',
    get label() { return translateActive('shortcuts.struct.deleteClearLabel') },
    get keys() { return translateActive('shortcuts.keys.deleteBackspace') },
    get scope() { return translateActive('shortcuts.scope.selection') },
  },
  {
    id: 'struct-move-alt',
    get label() { return translateActive('shortcuts.struct.moveAltLabel') },
    keys: 'V',
    get scope() { return translateActive('shortcuts.scope.tools') },
  },
  {
    id: 'struct-redo-alt',
    get label() { return translateActive('shortcuts.struct.redoAltLabel') },
    keys: 'Ctrl/⌘ + Shift + Z',
    get scope() { return translateActive('shortcuts.scope.edit') },
  },
  {
    id: 'struct-ref-help',
    get label() { return translateActive('shortcuts.struct.refHelpLabel') },
    keys: '?',
    get scope() { return translateActive('shortcuts.scope.help') },
  },
]

export const DEFAULT_KEYBOARD_SHORTCUTS: KeyboardShortcutMap = SHORTCUT_DESCRIPTORS.reduce(
  (acc, item) => {
    acc[item.id] = item.defaultBinding
    return acc
  },
  {} as KeyboardShortcutMap,
)

const NAMED_KEY_MAP: Record<string, string> = {
  tab: 'Tab',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  insert: 'Insert',
  f1: 'F1',
  f2: 'F2',
  f3: 'F3',
  f4: 'F4',
  f5: 'F5',
  f6: 'F6',
  f7: 'F7',
  f8: 'F8',
  f9: 'F9',
  f10: 'F10',
  f11: 'F11',
  f12: 'F12',
}

const RESERVED_BARE_KEYS = new Set([
  'Escape',
  'Enter',
  ' ',
  'Spacebar',
  'Backspace',
  'Delete',
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'AltGraph',
  'CapsLock',
  'Dead',
  'Unidentified',
])

function canonicalizeBaseKey(rawKey: string): string | null {
  const trimmed = rawKey.trim()
  if (trimmed === '' || trimmed === ' ') return null
  if (RESERVED_BARE_KEYS.has(trimmed)) return null
  if (trimmed === '+' || trimmed.toLowerCase() === 'plus') return 'Plus'
  const named = NAMED_KEY_MAP[trimmed.toLowerCase()]
  if (named !== undefined) return named
  if (trimmed.length === 1) {
    return /^[a-z]$/i.test(trimmed) ? trimmed.toUpperCase() : trimmed
  }
  return null
}

export function normalizeShortcutBinding(value: unknown): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (trimmed === '') return ''
  if (trimmed === '+') return 'Plus'
  const rawNormalized = trimmed.endsWith('++') ? `${trimmed.slice(0, -1)}Plus` : trimmed
  const parts = rawNormalized
    .split('+')
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
  if (parts.length === 0) return ''

  let hasMod = false
  let hasAlt = false
  let hasShift = false
  let baseKeyRaw: string | null = null

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!
    const lower = part.toLowerCase()
    const isLast = i === parts.length - 1
    if (!isLast && (lower === 'mod' || lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'meta')) {
      hasMod = true
    } else if (!isLast && lower === 'alt') {
      hasAlt = true
    } else if (!isLast && lower === 'shift') {
      hasShift = true
    } else if (isLast) {
      baseKeyRaw = part
    } else {
      return ''
    }
  }

  if (baseKeyRaw === null) return ''
  const baseKey = canonicalizeBaseKey(baseKeyRaw)
  if (baseKey === null) return ''

  const tokens: string[] = []
  if (hasMod) tokens.push('Mod')
  if (hasAlt) tokens.push('Alt')
  if (hasShift) tokens.push('Shift')
  tokens.push(baseKey)
  return tokens.join('+')
}

export function shortcutFromKeyboardEvent(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
): string | null {
  if (
    event.key === 'Shift' ||
    event.key === 'Control' ||
    event.key === 'Alt' ||
    event.key === 'Meta' ||
    event.key === 'AltGraph' ||
    event.key === 'CapsLock' ||
    event.key === 'Escape' ||
    event.key === 'Dead' ||
    event.key === 'Unidentified'
  ) {
    return null
  }
  const hasMod = event.ctrlKey || event.metaKey
  const hasAlt = event.altKey
  const isBareReserved =
    !hasMod &&
    !hasAlt &&
    (event.key === 'Enter' ||
      event.key === ' ' ||
      event.key === 'Spacebar' ||
      event.key === 'Backspace' ||
      event.key === 'Delete')
  if (isBareReserved) return null

  const baseKey = canonicalizeBaseKey(event.key)
  if (baseKey === null) return null

  const isLetter = /^[A-Z]$/.test(baseKey)
  const isNamed = NAMED_KEY_MAP[baseKey.toLowerCase()] !== undefined
  const includeShift = event.shiftKey && (isLetter || isNamed || hasMod || hasAlt)

  const tokens: string[] = []
  if (hasMod) tokens.push('Mod')
  if (hasAlt) tokens.push('Alt')
  if (includeShift) tokens.push('Shift')
  tokens.push(baseKey)
  return tokens.join('+')
}

export function formatShortcutForDisplay(binding: string): string {
  const normalized = normalizeShortcutBinding(binding)
  if (normalized === '') return translateActive('shortcuts.unassigned')
  return normalized
    .split('+')
    .map((token) => {
      if (token === 'Mod') return 'Ctrl/⌘'
      if (token === 'Plus') return '+'
      if (token === 'ArrowUp') return '↑'
      if (token === 'ArrowDown') return '↓'
      if (token === 'ArrowLeft') return '←'
      if (token === 'ArrowRight') return '→'
      return token
    })
    .join(' + ')
}

export function resolveKeyboardShortcuts(
  overrides?: Partial<Record<string, unknown>> | null,
): KeyboardShortcutMap {
  const resolved: KeyboardShortcutMap = { ...DEFAULT_KEYBOARD_SHORTCUTS }
  if (overrides == null || typeof overrides !== 'object') return resolved
  for (const desc of SHORTCUT_DESCRIPTORS) {
    if (!Object.prototype.hasOwnProperty.call(overrides, desc.id)) continue
    const raw = overrides[desc.id]
    if (typeof raw !== 'string') continue
    if (raw.trim() === '') {
      resolved[desc.id] = ''
    } else {
      const normalized = normalizeShortcutBinding(raw)
      if (normalized !== '') {
        resolved[desc.id] = normalized
      }
    }
  }
  return resolved
}

export function extractShortcutOverrides(
  map: KeyboardShortcutMap,
): Partial<Record<ShortcutActionId, string>> {
  const overrides: Partial<Record<ShortcutActionId, string>> = {}
  for (const desc of SHORTCUT_DESCRIPTORS) {
    const val = map[desc.id]
    const normalized = val.trim() === '' ? '' : normalizeShortcutBinding(val)
    if (normalized !== desc.defaultBinding && (normalized !== '' || val.trim() === '')) {
      overrides[desc.id] = normalized
    }
  }
  return overrides
}

export function normalizeKeyboardShortcutsPref(
  value: unknown,
): Partial<Record<ShortcutActionId, string>> {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return {}
  const record = value as Record<string, unknown>
  const out: Partial<Record<ShortcutActionId, string>> = {}
  for (const desc of SHORTCUT_DESCRIPTORS) {
    if (!Object.prototype.hasOwnProperty.call(record, desc.id)) continue
    const raw = record[desc.id]
    if (typeof raw !== 'string') continue
    if (raw.trim() === '') {
      if (desc.defaultBinding !== '') out[desc.id] = ''
      continue
    }
    const normalized = normalizeShortcutBinding(raw)
    if (normalized !== '' && normalized !== desc.defaultBinding) {
      out[desc.id] = normalized
    }
  }
  return out
}

export function findShortcutAction(
  map: KeyboardShortcutMap,
  binding: string,
): ShortcutActionId | null {
  if (binding === '') return null
  for (const desc of SHORTCUT_DESCRIPTORS) {
    if (map[desc.id] === binding) return desc.id
  }
  return null
}

export function assignShortcutBinding(
  map: KeyboardShortcutMap,
  actionId: ShortcutActionId,
  rawBinding: string,
): { readonly nextMap: KeyboardShortcutMap; readonly clearedActionId: ShortcutActionId | null } {
  const nextBinding = rawBinding.trim() === '' ? '' : normalizeShortcutBinding(rawBinding)
  if (rawBinding.trim() !== '' && nextBinding === '') {
    return { nextMap: map, clearedActionId: null }
  }
  const nextMap: KeyboardShortcutMap = { ...map }
  let clearedActionId: ShortcutActionId | null = null
  if (nextBinding !== '') {
    for (const desc of SHORTCUT_DESCRIPTORS) {
      if (desc.id !== actionId && nextMap[desc.id] === nextBinding) {
        nextMap[desc.id] = ''
        clearedActionId = desc.id
      }
    }
  }
  nextMap[actionId] = nextBinding
  return { nextMap, clearedActionId }
}

export interface StructuralShortcutConflict {
  readonly combo: string
  readonly label: string
}

export function findStructuralShortcutConflict(
  rawBinding: string,
  actionId?: ShortcutActionId,
): StructuralShortcutConflict | null {
  const normalized = normalizeShortcutBinding(rawBinding)
  if (normalized === '') return null
  const matchId = (() => {
    switch (normalized) {
      case 'X':
        return actionId === 'tool-swap-colors' ? null : 'struct-swap-colors'
      case 'T':
        return actionId === 'tool-text' ? null : 'struct-text-tool'
      case 'V':
        return actionId === 'tool-move' ? null : 'struct-move-alt'
      case 'Mod+D':
        return actionId === 'edit-deselect' ? null : 'struct-deselect'
      case 'Shift+I':
        return actionId === 'edit-invert-selection' ? null : 'struct-invert-sel'
      case 'Mod+Plus':
        return actionId === 'view-zoom-in' ? null : 'struct-zoom-inout'
      case 'Mod+-':
        return actionId === 'view-zoom-out' ? null : 'struct-zoom-inout'
      case 'Mod+Shift+Z':
        return actionId === 'edit-redo' ? null : 'struct-redo-alt'
      case '?':
        return actionId === 'view-help-shortcuts' ? null : 'struct-ref-help'
      default:
        return null
    }
  })()
  if (matchId === null) return null
  const descriptor = STRUCTURAL_SHORTCUTS.find((s) => s.id === matchId)
  return {
    combo: formatShortcutForDisplay(normalized),
    label: descriptor?.label ?? matchId,
  }
}

export const SHORTCUT_PROFILES: Record<
  Exclude<ShortcutProfileId, 'custom'>,
  Partial<Record<ShortcutActionId, string>>
> = {
  'pxlb-default': {},
  aseprite: {
    'tool-move': 'V',
    'tool-selection': 'M',
    'tool-rect': 'U',
    'tool-light-trail': 'K',
  },
  photoshop: {
    'tool-move': 'V',
    'tool-selection': 'M',
    'tool-rect': 'U',
    'tool-light-trail': 'K',
    'edit-redo': 'Mod+Shift+Z',
  },
}

export function getShortcutProfileOverrides(
  profileId: Exclude<ShortcutProfileId, 'custom'>,
): Partial<Record<ShortcutActionId, string>> {
  return normalizeKeyboardShortcutsPref(SHORTCUT_PROFILES[profileId])
}

export function detectShortcutProfile(
  overrides?: Partial<Record<string, unknown>> | null,
): ShortcutProfileId {
  const normalizedCurrent = normalizeKeyboardShortcutsPref(overrides)
  const keysA = Object.keys(normalizedCurrent) as ShortcutActionId[]
  for (const profileId of ['pxlb-default', 'aseprite', 'photoshop'] as const) {
    const profileMap = getShortcutProfileOverrides(profileId)
    const keysB = Object.keys(profileMap) as ShortcutActionId[]
    if (
      keysA.length === keysB.length &&
      keysA.every((k) => normalizedCurrent[k] === profileMap[k])
    ) {
      return profileId
    }
  }
  return 'custom'
}

export function swapShortcutBindings(
  map: KeyboardShortcutMap,
  actionA: ShortcutActionId,
  actionB: ShortcutActionId,
): KeyboardShortcutMap {
  if (actionA === actionB) return map
  return {
    ...map,
    [actionA]: map[actionB],
    [actionB]: map[actionA],
  }
}

export function exportShortcutsJson(
  overrides: Partial<Record<ShortcutActionId, string>>,
): string {
  return JSON.stringify(
    {
      format: 'pxlb-shortcuts',
      version: 1,
      shortcuts: normalizeKeyboardShortcutsPref(overrides),
    },
    null,
    2,
  )
}

export function importShortcutsJson(
  rawJson: string,
): Partial<Record<ShortcutActionId, string>> | null {
  try {
    const parsed = JSON.parse(rawJson) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const rawMap =
      typeof (parsed as { shortcuts?: unknown }).shortcuts === 'object' &&
      (parsed as { shortcuts?: unknown }).shortcuts !== null
        ? (parsed as { shortcuts: unknown }).shortcuts
        : parsed
    return normalizeKeyboardShortcutsPref(rawMap)
  } catch {
    return null
  }
}
