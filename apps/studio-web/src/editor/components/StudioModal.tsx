import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const modalStack: string[] = []

export function getStudioPortalTarget(): HTMLElement {
  if (typeof document === 'undefined') {
    throw new Error('getStudioPortalTarget requires a DOM environment')
  }
  return (document.querySelector('.studio') as HTMLElement | null) ?? document.body
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  'input:not([type="hidden"]):not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function isElementVisibleForFocus(el: HTMLElement, root: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.closest('[hidden], [inert]')) return false
  let cur: HTMLElement | null = el
  while (cur !== null && cur !== root) {
    if (cur.getAttribute('aria-hidden') === 'true') return false
    if (typeof getComputedStyle === 'function') {
      const style = getComputedStyle(cur)
      if (style.display === 'none' || style.visibility === 'hidden') return false
    }
    cur = cur.parentElement
  }
  return true
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
  return candidates.filter((el) => isElementVisibleForFocus(el, container))
}

export function handleModalFocusTrapKeyDown(
  event: KeyboardEvent,
  container: HTMLElement | null,
): boolean {
  if (event.key !== 'Tab' || container === null) return false
  const focusables = getFocusableElements(container)
  event.preventDefault()
  event.stopPropagation()
  if (focusables.length === 0) {
    container.focus({ preventScroll: true })
    return true
  }
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const currentIdx = active !== null ? focusables.indexOf(active) : -1
  if (event.shiftKey) {
    const prevIdx = currentIdx <= 0 ? focusables.length - 1 : currentIdx - 1
    focusables[prevIdx]!.focus({ preventScroll: true })
  } else {
    const nextIdx = currentIdx === -1 || currentIdx >= focusables.length - 1 ? 0 : currentIdx + 1
    focusables[nextIdx]!.focus({ preventScroll: true })
  }
  return true
}

export interface StudioModalProps {
  readonly open: boolean
  readonly onClose?: (() => void) | undefined
  readonly dismissOnBackdrop?: boolean | undefined
  readonly dismissOnEscape?: boolean | undefined
  readonly restoreFocus?: boolean | undefined
  readonly backdropClassName?: string | undefined
  readonly backdropTestId?: string | undefined
  readonly role?: 'dialog' | 'alertdialog' | undefined
  readonly ariaLabel?: string | undefined
  readonly ariaModal?: boolean | undefined
  readonly children: ReactNode
}

export function StudioModal({
  open,
  onClose,
  dismissOnBackdrop = true,
  dismissOnEscape = true,
  restoreFocus = true,
  backdropClassName = 'studio-modal-backdrop',
  backdropTestId,
  role,
  ariaLabel,
  ariaModal = true,
  children,
}: StudioModalProps) {
  const modalId = useId()
  const backdropRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    modalStack.push(modalId)

    const previouslyFocused =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null

    const container = backdropRef.current
    if (container && !container.contains(document.activeElement)) {
      const autofocus =
        container.querySelector<HTMLElement>('[data-autofocus]') ??
        getFocusableElements(container)[0] ??
        null
      if (autofocus) {
        autofocus.focus({ preventScroll: true })
      } else {
        container.focus({ preventScroll: true })
      }
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (modalStack[modalStack.length - 1] !== modalId) return
      if (event.key === 'Tab') {
        handleModalFocusTrapKeyDown(event, backdropRef.current)
        return
      }
      if (!dismissOnEscape || event.defaultPrevented || event.key !== 'Escape') return
      if (!onCloseRef.current) return
      event.preventDefault()
      event.stopPropagation()
      onCloseRef.current()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      const idx = modalStack.lastIndexOf(modalId)
      if (idx !== -1) modalStack.splice(idx, 1)
      window.removeEventListener('keydown', handleKeyDown)
      if (restoreFocus && previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [open, modalId, dismissOnEscape, restoreFocus])

  if (!open) return null

  return createPortal(
    <div
      ref={backdropRef}
      className={backdropClassName}
      tabIndex={-1}
      {...(role !== undefined ? { role } : {})}
      {...(ariaModal && role !== undefined ? { 'aria-modal': true } : {})}
      {...(ariaLabel !== undefined ? { 'aria-label': ariaLabel } : {})}
      {...(backdropTestId !== undefined ? { 'data-testid': backdropTestId } : {})}
      onClick={() => {
        if (dismissOnBackdrop) onClose?.()
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>,
    getStudioPortalTarget(),
  )
}
