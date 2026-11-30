import { useRef, useState } from 'react'
import { Icon } from '../icons'
import {
  JOYSTICK_ACTION_META,
  clampJoystickPosition,
  joystickRepositionGesture,
  visibleJoystickSlots,
  type JoystickPosition,
  type JoystickQuickAction,
  type JoystickSlot,
} from '../config/joystickSlots'

export type { JoystickQuickAction, JoystickSlot }

interface HandyJoystickProps {
  readonly open: boolean
  readonly slots: readonly JoystickSlot[]
  readonly resetAfter: readonly boolean[]
  readonly position: JoystickPosition
  readonly onStep: (dx: number, dy: number) => void
  readonly onPressAction: (action: JoystickQuickAction, resetAfter: boolean) => void
  readonly onReleaseAction: () => void
  readonly onPositionCommit: (position: JoystickPosition) => void
  readonly onClose: () => void
}

export function HandyJoystick({
  open,
  slots,
  resetAfter,
  position,
  onStep,
  onPressAction,
  onReleaseAction,
  onPositionCommit,
  onClose,
}: HandyJoystickProps) {
  const [dragPos, setDragPos] = useState<JoystickPosition | null>(null)
  const [expanded, setExpanded] = useState(true)
  const dragRef = useRef<{
    startX: number
    startY: number
    origX: number
    origY: number
    startedAt: number
    armed: boolean
    pointerId: number
    current: JoystickPosition
  } | null>(null)

  if (!open) return null

  const quickActions = visibleJoystickSlots(slots, resetAfter)
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const shown = clampJoystickPosition(dragPos ?? position, viewport)

  const finishDrag = (commit: boolean) => {
    const session = dragRef.current
    dragRef.current = null
    if (session?.armed && commit) onPositionCommit(session.current)
    setDragPos(null)
  }

  return (
    <section
      className="handy-joystick bevel-panel"
      data-testid="handy-joystick"
      style={{ left: `${shown.x}px`, top: `${shown.y}px` }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header
        className="dock-head draggable-head"
        data-testid="joystick-drag-handle"
        onPointerDown={(e) => {
          if (e.target instanceof Element && e.target.closest('button, input, select, a') !== null) {
            return
          }
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: shown.x,
            origY: shown.y,
            startedAt: performance.now(),
            armed: false,
            pointerId: e.pointerId,
            current: shown,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const session = dragRef.current
          if (session === null || session.pointerId !== e.pointerId) return
          const distance = Math.hypot(e.clientX - session.startX, e.clientY - session.startY)
          const gesture = joystickRepositionGesture(performance.now() - session.startedAt, distance)
          if (gesture === 'cancel' && !session.armed) {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
            dragRef.current = null
            return
          }
          if (gesture !== 'reposition') return
          session.armed = true
          const next = clampJoystickPosition(
            {
              x: session.origX + e.clientX - session.startX,
              y: session.origY + e.clientY - session.startY,
            },
            { width: window.innerWidth, height: window.innerHeight },
          )
          session.current = next
          setDragPos(next)
        }}
        onPointerUp={(e) => {
          if (dragRef.current?.pointerId === e.pointerId) finishDrag(true)
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
        onPointerCancel={(e) => {
          if (dragRef.current?.pointerId === e.pointerId) finishDrag(false)
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
      >
        <Icon name="joystick" />
        <span>Joystick</span>
        <button
          type="button"
          className="mini-button"
          aria-label="Toggle joystick radial"
          onClick={(e) => {
            e.stopPropagation()
            setExpanded((v) => !v)
          }}
        >
          <Icon name="sliders" />
        </button>
        <button
          type="button"
          className="mini-button"
          aria-label="Close joystick"
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
        >
          <Icon name="chevron" />
        </button>
      </header>

      <div className="joystick-dpad" role="group" aria-label="Pixel nudge and navigation">
        <span />
        <button type="button" aria-label="Nudge Up" onClick={() => onStep(0, -1)}>
          <Icon name="up" />
        </button>
        <span />
        <button type="button" aria-label="Nudge Left" onClick={() => onStep(-1, 0)}>
          <Icon name="left" />
        </button>
        <button
          type="button"
          className="joystick-center"
          aria-label="Fit View"
          onClick={() => {
            onPressAction('fit-view', false)
            onReleaseAction()
          }}
        >
          <Icon name="fit-view" />
        </button>
        <button type="button" aria-label="Nudge Right" onClick={() => onStep(1, 0)}>
          <Icon name="right" />
        </button>
        <span />
        <button type="button" aria-label="Nudge Down" onClick={() => onStep(0, 1)}>
          <Icon name="down" />
        </button>
        <span />
      </div>

      {expanded && quickActions.length > 0 ? (
        <div className="joystick-actions">
          {quickActions.map((slot, index) => (
            <button
              key={`${slot.slotIndex}-${slot.action}`}
              type="button"
              className="mini-button"
              data-testid={`joystick-action-${index}`}
              data-reset-after={slot.resetAfter ? 'true' : 'false'}
              title={
                slot.resetAfter
                  ? `${JOYSTICK_ACTION_META[slot.action].label} (resets on release)`
                  : JOYSTICK_ACTION_META[slot.action].label
              }
              aria-label={JOYSTICK_ACTION_META[slot.action].label}
              onPointerDown={(e) => {
                e.stopPropagation()
                e.currentTarget.setPointerCapture(e.pointerId)
                onPressAction(slot.action, slot.resetAfter)
              }}
              onPointerUp={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
                onReleaseAction()
              }}
              onPointerCancel={() => onReleaseAction()}
              onClick={(e) => {
                if (e.detail !== 0) return
                onPressAction(slot.action, false)
                onReleaseAction()
              }}
            >
              <Icon name={JOYSTICK_ACTION_META[slot.action].icon} />
            </button>
          ))}
        </div>
      ) : null}
    </section>
  )
}
