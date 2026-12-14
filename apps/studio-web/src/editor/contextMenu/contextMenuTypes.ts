import type { IconName } from '../icons'

export interface ContextMenuAnchor {
  readonly clientX: number
  readonly clientY: number
}

export interface ContextMenuActionItem {
  readonly kind: 'action'
  readonly id: string
  readonly label: string
  readonly icon?: IconName | undefined
  readonly shortcut?: string | undefined
  readonly disabled?: boolean | undefined
  readonly disabledReason?: string | undefined
  readonly danger?: boolean | undefined
  readonly checked?: boolean | undefined
  readonly testId?: string | undefined
  readonly onSelect: () => void
}

export interface ContextMenuSeparator {
  readonly kind: 'separator'
  readonly id: string
}

export type ContextMenuEntry = ContextMenuActionItem | ContextMenuSeparator

export interface ContextMenuRequest {
  readonly anchor: ContextMenuAnchor
  readonly title?: string | undefined
  readonly subtitle?: string | undefined
  readonly ariaLabel: string
  readonly items: readonly ContextMenuEntry[]
  readonly returnFocusTo?: HTMLElement | null | undefined
}

export interface ViewportSize {
  readonly width: number
  readonly height: number
}

export interface MenuDimensions {
  readonly width: number
  readonly height: number
}

export interface ContextMenuPlacement {
  readonly left: number
  readonly top: number
  readonly maxHeight: number
}

/**
 * Compute viewport-clamped fixed position for a contextual menu near pointer coordinates.
 * Prefers bottom-right of pointer; flips horizontally/vertically if overflowing viewport;
 * clamps strictly inside [margin, viewport - margin].
 */
export function computeContextMenuPosition(
  anchor: ContextMenuAnchor,
  menuSize: MenuDimensions,
  viewport: ViewportSize,
  margin = 8,
): ContextMenuPlacement {
  const safeVw = Math.max(margin * 2 + 120, Math.round(viewport.width))
  const safeVh = Math.max(margin * 2 + 120, Math.round(viewport.height))
  const maxHeight = Math.max(120, safeVh - margin * 2)
  const w = Math.min(Math.max(1, Math.round(menuSize.width)), safeVw - margin * 2)
  const h = Math.min(Math.max(1, Math.round(menuSize.height)), maxHeight)

  const gap = 2
  const maxLeft = Math.max(margin, safeVw - margin - w)
  const maxTop = Math.max(margin, safeVh - margin - h)

  let left = anchor.clientX + gap
  if (left + w > safeVw - margin) {
    const flippedLeft = anchor.clientX - w - gap
    left = flippedLeft >= margin ? flippedLeft : maxLeft
  }
  left = Math.min(Math.max(margin, Math.round(left)), maxLeft)

  let top = anchor.clientY + gap
  if (top + h > safeVh - margin) {
    const flippedTop = anchor.clientY - h - gap
    top = flippedTop >= margin ? flippedTop : maxTop
  }
  top = Math.min(Math.max(margin, Math.round(top)), maxTop)

  return { left, top, maxHeight }
}

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'url',
  'tel',
  'email',
  'password',
  'number',
  '',
])

/**
 * Returns true if the target is a text-editing control where browser-native
 * copy/paste/spellcheck context menu should be preserved.
 */
export function isEditableContextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest('[data-native-contextmenu="true"]') !== null) return true
  const htmlEl = target as HTMLElement
  if (htmlEl.isContentEditable) return true
  const editableAncestor = target.closest('textarea, input, [contenteditable="true"]')
  if (editableAncestor === null) return false
  if (editableAncestor.tagName === 'TEXTAREA') return true
  if ((editableAncestor as HTMLElement).isContentEditable) return true
  if (editableAncestor.tagName === 'INPUT') {
    const type = ((editableAncestor as HTMLInputElement).type || 'text').toLowerCase()
    return TEXT_INPUT_TYPES.has(type)
  }
  return false
}

/**
 * Returns a clean anchor point for keyboard-triggered context menus (Shift+F10 / ContextMenu key).
 */
export function getKeyboardContextAnchor(element: HTMLElement | null): ContextMenuAnchor {
  if (element !== null && typeof element.getBoundingClientRect === 'function') {
    const rect = element.getBoundingClientRect()
    return {
      clientX: Math.round(rect.left + Math.min(rect.width * 0.5, 40)),
      clientY: Math.round(rect.top + Math.min(rect.height * 0.6, 28)),
    }
  }
  if (typeof window !== 'undefined') {
    return {
      clientX: Math.round(window.innerWidth / 2),
      clientY: Math.round(window.innerHeight / 2),
    }
  }
  return { clientX: 16, clientY: 16 }
}

/**
 * Returns true if the keyboard event is a standard context menu invocation (ContextMenu key or Shift+F10).
 */
export function isContextMenuKeyEvent(event: {
  readonly key: string
  readonly shiftKey?: boolean
  readonly altKey?: boolean
  readonly ctrlKey?: boolean
  readonly metaKey?: boolean
}): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey) return false
  if (event.key === 'ContextMenu') return true
  if (event.key === 'F10' && Boolean(event.shiftKey)) return true
  return false
}
