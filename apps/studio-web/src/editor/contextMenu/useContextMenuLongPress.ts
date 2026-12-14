import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'

export const CONTEXT_LONG_PRESS_DELAY_MS = 480
export const CONTEXT_LONG_PRESS_MOVE_PX = 8
export const CONTEXT_CLICK_SUPPRESS_MS = 380

export interface LongPressHandlers {
  readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  readonly onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void
  readonly onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void
  readonly onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void
}

/**
 * Reusable touch long-press helper for workspace items (layers, frames, cels, tiles, cards, swatches).
 * - Only activates for `pointerType === 'touch'`.
 * - Cancels cleanly if finger moves more than 8px or another pointer touches down.
 * - Exposes `consumeSuppressedClick()` so finger lift does not double-trigger a left-click action.
 */
export function useContextMenuLongPress() {
  const timerRef = useRef<number | null>(null)
  const activeTouchRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    clientX: number
    clientY: number
  } | null>(null)
  const activeTouchIdsRef = useRef(new Set<number>())
  const suppressUntilRef = useRef(0)

  const cancel = useCallback(() => {
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerRef.current)
    }
    timerRef.current = null
    activeTouchRef.current = null
  }, [])

  useEffect(() => cancel, [cancel])

  const consumeSuppressedClick = useCallback((): boolean => {
    if (typeof performance === 'undefined') return false
    if (performance.now() <= suppressUntilRef.current) {
      suppressUntilRef.current = 0
      return true
    }
    return false
  }, [])

  const bindTouchLongPress = useCallback(
    (
      onTrigger: (clientX: number, clientY: number, target: HTMLElement) => void,
    ): LongPressHandlers => ({
      onPointerDown: (event) => {
        if (event.pointerType !== 'touch') return
        activeTouchIdsRef.current.add(event.pointerId)
        if (activeTouchIdsRef.current.size > 1) {
          cancel()
          return
        }
        cancel()
        const target = event.currentTarget
        const startX = event.clientX
        const startY = event.clientY
        activeTouchRef.current = {
          pointerId: event.pointerId,
          startX,
          startY,
          clientX: startX,
          clientY: startY,
        }
        if (typeof window !== 'undefined') {
          timerRef.current = window.setTimeout(() => {
            const st = activeTouchRef.current
            timerRef.current = null
            if (!st || st.pointerId !== event.pointerId) return
            activeTouchRef.current = null
            if (typeof performance !== 'undefined') {
              suppressUntilRef.current = performance.now() + CONTEXT_CLICK_SUPPRESS_MS
            }
            onTrigger(st.clientX, st.clientY, target)
          }, CONTEXT_LONG_PRESS_DELAY_MS)
        }
      },
      onPointerMove: (event) => {
        if (event.pointerType !== 'touch') return
        const st = activeTouchRef.current
        if (!st || st.pointerId !== event.pointerId) return
        st.clientX = event.clientX
        st.clientY = event.clientY
        if (Math.hypot(event.clientX - st.startX, event.clientY - st.startY) > CONTEXT_LONG_PRESS_MOVE_PX) {
          cancel()
        }
      },
      onPointerUp: (event) => {
        if (event.pointerType !== 'touch') return
        activeTouchIdsRef.current.delete(event.pointerId)
        if (activeTouchRef.current?.pointerId === event.pointerId) {
          cancel()
        }
      },
      onPointerCancel: (event) => {
        if (event.pointerType !== 'touch') return
        activeTouchIdsRef.current.delete(event.pointerId)
        if (activeTouchRef.current?.pointerId === event.pointerId) {
          cancel()
        }
      },
    }),
    [cancel],
  )

  return {
    bindTouchLongPress,
    consumeSuppressedClick,
    cancelLongPress: cancel,
  }
}
