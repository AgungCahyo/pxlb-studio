import { useEffect, useRef, type RefObject } from 'react'

export interface UsePopoverDismissOptions {
  readonly open: boolean
  readonly popoverRef: RefObject<HTMLElement | null>
  readonly triggerSelector?: string | undefined
  readonly onClose: () => void
  readonly closeOnOutsidePointerDown?: boolean | undefined
  readonly closeOnEscape?: boolean | undefined
  readonly autoFocusContainer?: boolean | undefined
  readonly restoreFocus?: boolean | undefined
}

/**
 * Shared behavioral contract for studio popovers and floating menus:
 * - Closes cleanly on Escape (unless a nested color picker or higher modal handles it first)
 * - Optionally closes on outside pointerdown while ignoring clicks inside trigger or color picker portals
 * - Restores focus to the invoking trigger on keyboard/button close without stealing focus on outside clicks
 */
export function usePopoverDismiss({
  open,
  popoverRef,
  triggerSelector,
  onClose,
  closeOnOutsidePointerDown = true,
  closeOnEscape = true,
  autoFocusContainer = false,
  restoreFocus = true,
}: UsePopoverDismissOptions): void {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open || typeof document === 'undefined') return

    const panelNode = popoverRef.current
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    let closedByOutsidePointer = false

    if (autoFocusContainer && panelNode && !panelNode.contains(document.activeElement)) {
      panelNode.focus({ preventScroll: true })
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!closeOnEscape || event.defaultPrevented || event.key !== 'Escape') return
      const currentPanel = popoverRef.current ?? panelNode
      const target = event.target
      if (
        target instanceof Element &&
        target.closest('.color-picker-modal, .studio-modal-backdrop, .modal-backdrop') !== null &&
        !(currentPanel && currentPanel.contains(target))
      ) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      onCloseRef.current()
    }

    const handlePointerDown = (event: PointerEvent): void => {
      if (!closeOnOutsidePointerDown) return
      const target = event.target
      if (!(target instanceof Node)) return
      const currentPanel = popoverRef.current ?? panelNode
      if (currentPanel?.contains(target)) return
      if (target instanceof Element) {
        if (triggerSelector && target.closest(triggerSelector) !== null) return
        if (
          target.closest(
            '.color-picker-modal, .color-picker-backdrop, .studio-modal-backdrop, .modal-backdrop',
          ) !== null
        ) {
          return
        }
      }
      closedByOutsidePointer = true
      onCloseRef.current()
    }

    window.addEventListener('keydown', handleKeyDown)
    if (closeOnOutsidePointerDown) {
      window.addEventListener('pointerdown', handlePointerDown, true)
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      if (closeOnOutsidePointerDown) {
        window.removeEventListener('pointerdown', handlePointerDown, true)
      }
      if (!restoreFocus || closedByOutsidePointer) return
      const currentPanel = popoverRef.current ?? panelNode
      const focusTarget =
        previouslyFocused && previouslyFocused.isConnected
          ? previouslyFocused
          : triggerSelector
            ? document.querySelector<HTMLElement>(triggerSelector)
            : null
      if (
        focusTarget?.isConnected &&
        (!document.activeElement ||
          document.activeElement === document.body ||
          currentPanel?.contains(document.activeElement))
      ) {
        focusTarget.focus({ preventScroll: true })
      }
    }
  }, [
    open,
    popoverRef,
    triggerSelector,
    closeOnOutsidePointerDown,
    closeOnEscape,
    autoFocusContainer,
    restoreFocus,
  ])
}
