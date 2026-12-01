import type { IconName } from '../icons'
import { translateActive } from '../locale'

/** Pixquare Handy joystick holds at most six quick actions. */
export const JOYSTICK_SLOT_COUNT = 6

export const JOYSTICK_ACTIONS = [
  'undo',
  'redo',
  'brush',
  'eraser',
  'eyedropper',
  'line',
  'fill',
  'selection',
  'move',
  'pan',
  'flip-h',
  'flip-v',
  'fit-view',
] as const

export type JoystickQuickAction = (typeof JOYSTICK_ACTIONS)[number]

export type JoystickSlot = JoystickQuickAction | null

export function getJoystickActionLabel(action: JoystickQuickAction): string {
  const key = `joystickActionLabel.${action}` as const
  return translateActive(key as any)
}

export const JOYSTICK_ACTION_META: Record<JoystickQuickAction, { readonly label: string; readonly icon: IconName }> = {
  undo: { get label() { return getJoystickActionLabel('undo') }, icon: 'undo' },
  redo: { get label() { return getJoystickActionLabel('redo') }, icon: 'redo' },
  brush: { get label() { return getJoystickActionLabel('brush') }, icon: 'brush' },
  eraser: { get label() { return getJoystickActionLabel('eraser') }, icon: 'eraser' },
  eyedropper: { get label() { return getJoystickActionLabel('eyedropper') }, icon: 'eyedropper' },
  line: { get label() { return getJoystickActionLabel('line') }, icon: 'line' },
  fill: { get label() { return getJoystickActionLabel('fill') }, icon: 'fill' },
  selection: { get label() { return getJoystickActionLabel('selection') }, icon: 'selection' },
  move: { get label() { return getJoystickActionLabel('move') }, icon: 'move' },
  pan: { get label() { return getJoystickActionLabel('pan') }, icon: 'hand' },
  'flip-h': { get label() { return getJoystickActionLabel('flip-h') }, icon: 'flip-h' },
  'flip-v': { get label() { return getJoystickActionLabel('flip-v') }, icon: 'flip-v' },
  'fit-view': { get label() { return getJoystickActionLabel('fit-view') }, icon: 'fit-view' },
}

export const DEFAULT_JOYSTICK_SLOTS: readonly JoystickSlot[] = [
  'undo',
  'redo',
  'eyedropper',
  'eraser',
  'flip-h',
  'fit-view',
]

const ACTION_SET = new Set<string>(JOYSTICK_ACTIONS)

export function isJoystickQuickAction(value: unknown): value is JoystickQuickAction {
  return typeof value === 'string' && ACTION_SET.has(value)
}

/**
 * Missing or non-array prefs fall back to the factory six actions.
 * An explicit array is padded or trimmed to six slots; unknown entries become empty.
 */
export function normalizeJoystickSlots(value: unknown): readonly JoystickSlot[] {
  if (!Array.isArray(value)) return [...DEFAULT_JOYSTICK_SLOTS]
  const slots: JoystickSlot[] = []
  for (let i = 0; i < JOYSTICK_SLOT_COUNT; i += 1) {
    const item = value[i]
    slots.push(isJoystickQuickAction(item) ? item : null)
  }
  return slots
}

export function joystickSlotsEqual(
  current: readonly JoystickSlot[] | undefined,
  normalized: readonly JoystickSlot[],
): boolean {
  if (current === undefined || current.length !== normalized.length) return false
  return normalized.every((slot, index) => current[index] === slot)
}

export function activeJoystickActions(slots: readonly JoystickSlot[]): JoystickQuickAction[] {
  return slots.filter((slot): slot is JoystickQuickAction => slot !== null)
}

/** Per-slot "Reset after": releasing the control reverts that action. */
export const DEFAULT_JOYSTICK_RESET_AFTER: readonly boolean[] = [false, false, false, false, false, false]

export function normalizeJoystickResetAfter(value: unknown): readonly boolean[] {
  const source = Array.isArray(value) ? value : []
  const flags: boolean[] = []
  for (let i = 0; i < JOYSTICK_SLOT_COUNT; i += 1) {
    flags.push(source[i] === true)
  }
  return flags
}

export function joystickResetAfterEqual(
  current: readonly boolean[] | undefined,
  normalized: readonly boolean[],
): boolean {
  if (current === undefined || current.length !== normalized.length) return false
  return normalized.every((flag, index) => current[index] === flag)
}

export interface JoystickPosition {
  readonly x: number
  readonly y: number
}

export const DEFAULT_JOYSTICK_POSITION: JoystickPosition = { x: 88, y: 128 }

/** Hold this long, then drag, before the joystick repositions. */
export const JOYSTICK_REPOSITION_HOLD_MS = 450
export const JOYSTICK_REPOSITION_SLOP_PX = 6

export function normalizeJoystickPosition(value: unknown): JoystickPosition {
  if (typeof value === 'object' && value !== null) {
    const record = value as { x?: unknown; y?: unknown }
    if (
      typeof record.x === 'number' &&
      typeof record.y === 'number' &&
      Number.isFinite(record.x) &&
      Number.isFinite(record.y)
    ) {
      return { x: record.x, y: record.y }
    }
  }
  return { ...DEFAULT_JOYSTICK_POSITION }
}

export function joystickPositionEqual(
  current: JoystickPosition | undefined,
  normalized: JoystickPosition,
): boolean {
  return current !== undefined && current.x === normalized.x && current.y === normalized.y
}

export function clampJoystickPosition(
  position: JoystickPosition,
  viewport: { readonly width: number; readonly height: number },
): JoystickPosition {
  const maxX = Math.max(8, viewport.width - 160)
  const maxY = Math.max(56, viewport.height - 180)
  return {
    x: Math.max(8, Math.min(maxX, position.x)),
    y: Math.max(56, Math.min(maxY, position.y)),
  }
}

export function joystickRepositionGesture(
  elapsedMs: number,
  distancePx: number,
): 'pending' | 'reposition' | 'cancel' {
  if (elapsedMs >= JOYSTICK_REPOSITION_HOLD_MS) return 'reposition'
  if (distancePx > JOYSTICK_REPOSITION_SLOP_PX) return 'cancel'
  return 'pending'
}

const TOOL_ACTIONS = [
  'brush',
  'eraser',
  'eyedropper',
  'line',
  'fill',
  'selection',
  'move',
  'pan',
] as const

export type JoystickToolAction = (typeof TOOL_ACTIONS)[number]

const TOOL_ACTION_SET = new Set<string>(TOOL_ACTIONS)

export function isJoystickToolAction(action: JoystickQuickAction): action is JoystickToolAction {
  return TOOL_ACTION_SET.has(action)
}

export interface VisibleJoystickSlot {
  readonly slotIndex: number
  readonly action: JoystickQuickAction
  readonly resetAfter: boolean
}

export function visibleJoystickSlots(
  slots: readonly JoystickSlot[],
  resetAfter: readonly boolean[] | undefined,
): VisibleJoystickSlot[] {
  const normalizedSlots = normalizeJoystickSlots(slots)
  const flags = normalizeJoystickResetAfter(resetAfter)
  const visible: VisibleJoystickSlot[] = []
  normalizedSlots.forEach((action, slotIndex) => {
    if (action !== null) {
      visible.push({ slotIndex, action, resetAfter: flags[slotIndex] === true })
    }
  })
  return visible
}
