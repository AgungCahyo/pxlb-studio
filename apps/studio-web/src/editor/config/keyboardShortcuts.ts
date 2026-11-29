export type ShortcutCategory = 'tools' | 'edit' | 'view' | 'timeline'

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
  | 'edit-undo'
  | 'edit-redo'
  | 'edit-select-all'
  | 'edit-copy'
  | 'edit-cut'
  | 'edit-paste'
  | 'edit-transform'
  | 'brush-size-down'
  | 'brush-size-up'
  | 'view-quick-menu'
  | 'view-no-ui'
  | 'view-fit'
  | 'frame-prev'
  | 'frame-next'
  | 'playback-toggle'

export interface ShortcutDescriptor {
  readonly id: ShortcutActionId
  readonly label: string
  readonly category: ShortcutCategory
  readonly defaultBinding: string
}

export type KeyboardShortcutMap = Record<ShortcutActionId, string>

export const SHORTCUT_CATEGORY_LABELS: Record<ShortcutCategory, string> = {
  tools: 'Tools',
  edit: 'Edit & Selection',
  view: 'Brush & View',
  timeline: 'Timeline & Playback',
}

export const SHORTCUT_DESCRIPTORS: readonly ShortcutDescriptor[] = [
  { id: 'tool-brush', label: 'Brush tool', category: 'tools', defaultBinding: 'B' },
  { id: 'tool-eraser', label: 'Eraser tool', category: 'tools', defaultBinding: 'E' },
  { id: 'tool-line', label: 'Line tool', category: 'tools', defaultBinding: 'L' },
  { id: 'tool-rect', label: 'Shape tool', category: 'tools', defaultBinding: 'R' },
  { id: 'tool-selection', label: 'Selection tool', category: 'tools', defaultBinding: 'S' },
  { id: 'tool-fill', label: 'Color bucket tool', category: 'tools', defaultBinding: 'G' },
  { id: 'tool-eyedropper', label: 'Eyedropper tool', category: 'tools', defaultBinding: 'I' },
  { id: 'tool-move', label: 'Move tool', category: 'tools', defaultBinding: 'M' },
  { id: 'tool-pan', label: 'Hand / Pan tool', category: 'tools', defaultBinding: 'H' },

  { id: 'edit-undo', label: 'Undo', category: 'edit', defaultBinding: 'Mod+Z' },
  { id: 'edit-redo', label: 'Redo', category: 'edit', defaultBinding: 'Mod+Y' },
  { id: 'edit-select-all', label: 'Select all layer content', category: 'edit', defaultBinding: 'Mod+A' },
  { id: 'edit-copy', label: 'Copy selection', category: 'edit', defaultBinding: 'Mod+C' },
  { id: 'edit-cut', label: 'Cut selection', category: 'edit', defaultBinding: 'Mod+X' },
  { id: 'edit-paste', label: 'Paste selection', category: 'edit', defaultBinding: 'Mod+V' },
  { id: 'edit-transform', label: 'Free transform', category: 'edit', defaultBinding: 'Mod+T' },

  { id: 'brush-size-down', label: 'Decrease brush size', category: 'view', defaultBinding: '[' },
  { id: 'brush-size-up', label: 'Increase brush size', category: 'view', defaultBinding: ']' },
  { id: 'view-quick-menu', label: 'Toggle quick menu', category: 'view', defaultBinding: 'Q' },
  { id: 'view-no-ui', label: 'Toggle No-UI mode', category: 'view', defaultBinding: 'Tab' },
  { id: 'view-fit', label: 'Fit canvas to screen', category: 'view', defaultBinding: 'Mod+0' },

  { id: 'frame-prev', label: 'Previous frame', category: 'timeline', defaultBinding: ',' },
  { id: 'frame-next', label: 'Next frame', category: 'timeline', defaultBinding: '.' },
  { id: 'playback-toggle', label: 'Play / Pause animation', category: 'timeline', defaultBinding: 'P' },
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
  if (normalized === '') return 'Unassigned'
  return normalized
    .split('+')
    .map((token) => (token === 'Mod' ? 'Ctrl/⌘' : token === 'Plus' ? '+' : token))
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
