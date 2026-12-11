import { useRef, useState } from 'react'
import { Icon } from '../icons'
import { useStudioText } from '../localeContext'
import { bringFloatingSurface, useFloatingLayer } from './floatingStack'
import {
  JOYSTICK_ACTION_META,
  clampJoystickPosition,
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
  readonly onOpenConfigure?: (() => void) | undefined
  readonly onClose: () => void
}

const RADIAL_STAGE_CENTER = 92
const RADIAL_RING_RADIUS = 66
const KNOB_MAX_OFFSET = 10
const AIM_ACTIVATION_RADIUS = 16

function slotCoordinates(index: number, count: number): { readonly x: number; readonly y: number; readonly angle: number } {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2
  return {
    x: RADIAL_STAGE_CENTER + Math.cos(angle) * RADIAL_RING_RADIUS,
    y: RADIAL_STAGE_CENTER + Math.sin(angle) * RADIAL_RING_RADIUS,
    angle,
  }
}

function nearestSlotIndex(dx: number, dy: number, count: number): number {
  const pointerAngle = Math.atan2(dy, dx)
  let bestIndex = 0
  let bestDiff = Infinity
  for (let i = 0; i < count; i += 1) {
    const slotAngle = -Math.PI / 2 + (i / count) * Math.PI * 2
    let diff = Math.abs(pointerAngle - slotAngle)
    if (diff > Math.PI) diff = Math.PI * 2 - diff
    if (diff < bestDiff) {
      bestDiff = diff
      bestIndex = i
    }
  }
  return bestIndex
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
  onOpenConfigure,
  onClose,
}: HandyJoystickProps) {
  const t = useStudioText()
  const [dragPos, setDragPos] = useState<JoystickPosition | null>(null)
  const [expanded, setExpanded] = useState(true)
  const [aimState, setAimState] = useState<{
    readonly knobX: number
    readonly knobY: number
    readonly slotIndex: number | null
  } | null>(null)
  const zIndex = useFloatingLayer('handy-joystick', open)
  const dragRef = useRef<{
    startX: number
    startY: number
    origX: number
    origY: number
    pointerId: number
    current: JoystickPosition
  } | null>(null)
  const aimRef = useRef<{
    startX: number
    startY: number
    pointerId: number
    moved: boolean
    slotIndex: number | null
  } | null>(null)

  if (!open) return null

  const quickActions = visibleJoystickSlots(slots, resetAfter)
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const shown = clampJoystickPosition(dragPos ?? position, viewport)

  const finishDrag = (commit: boolean) => {
    const session = dragRef.current
    dragRef.current = null
    if (session !== null && commit) onPositionCommit(session.current)
    setDragPos(null)
  }

  const aimedSlot =
    aimState !== null && aimState.slotIndex !== null
      ? quickActions[aimState.slotIndex] ?? null
      : null

  const renderDpad = (radial: boolean) => (
    <div
      className={`joystick-dpad ${radial ? 'radial' : ''}`}
      role="group"
      aria-label={t('joystick.extra.dpadAria')}
    >
      <span />
      <button
        type="button"
        data-testid="joystick-nudge-up"
        aria-label={t('joystick.nudgeUp')}
        onClick={() => onStep(0, -1)}
      >
        <Icon name="up" />
      </button>
      <span />
      <button
        type="button"
        data-testid="joystick-nudge-left"
        aria-label={t('joystick.nudgeLeft')}
        onClick={() => onStep(-1, 0)}
      >
        <Icon name="left" />
      </button>
      <button
        type="button"
        className={`joystick-center ${aimState !== null ? 'aiming' : ''}`}
        aria-label={t('joystick.fitView')}
        title={t('joystick.fitView')}
        style={
          aimState !== null
            ? { transform: `translate(${aimState.knobX.toFixed(1)}px, ${aimState.knobY.toFixed(1)}px)` }
            : undefined
        }
        onPointerDown={(e) => {
          e.stopPropagation()
          bringFloatingSurface('handy-joystick')
          aimRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            pointerId: e.pointerId,
            moved: false,
            slotIndex: null,
          }
          setAimState({ knobX: 0, knobY: 0, slotIndex: null })
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const session = aimRef.current
          if (session === null || session.pointerId !== e.pointerId) return
          const dx = e.clientX - session.startX
          const dy = e.clientY - session.startY
          const dist = Math.hypot(dx, dy)
          if (dist > 6) session.moved = true
          const scale = dist > KNOB_MAX_OFFSET && dist > 0 ? KNOB_MAX_OFFSET / dist : 1
          const nextSlotIndex =
            radial && dist >= AIM_ACTIVATION_RADIUS && quickActions.length > 0
              ? nearestSlotIndex(dx, dy, quickActions.length)
              : null
          session.slotIndex = nextSlotIndex
          setAimState({
            knobX: dx * scale,
            knobY: dy * scale,
            slotIndex: nextSlotIndex,
          })
        }}
        onPointerUp={(e) => {
          const session = aimRef.current
          if (session === null || session.pointerId !== e.pointerId) return
          aimRef.current = null
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
          const picked =
            session.slotIndex !== null ? quickActions[session.slotIndex] ?? null : null
          setAimState(null)
          if (picked !== null) {
            onPressAction(picked.action, false)
            onReleaseAction()
            return
          }
          if (!session.moved) {
            onPressAction('fit-view', false)
            onReleaseAction()
          }
        }}
        onPointerCancel={(e) => {
          if (aimRef.current?.pointerId === e.pointerId) {
            aimRef.current = null
            setAimState(null)
          }
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
        onClick={(e) => {
          if (e.detail !== 0) return
          onPressAction('fit-view', false)
          onReleaseAction()
        }}
      >
        <Icon name="fit-view" />
      </button>
      <button
        type="button"
        data-testid="joystick-nudge-right"
        aria-label={t('joystick.nudgeRight')}
        onClick={() => onStep(1, 0)}
      >
        <Icon name="right" />
      </button>
      <span />
      <button
        type="button"
        data-testid="joystick-nudge-down"
        aria-label={t('joystick.nudgeDown')}
        onClick={() => onStep(0, 1)}
      >
        <Icon name="down" />
      </button>
      <span />
    </div>
  )

  return (
    <section
      className={`handy-joystick bevel-panel ${expanded ? 'radial-open' : ''}`}
      data-testid="handy-joystick"
      data-floating-id="handy-joystick"
      style={{ left: `${shown.x}px`, top: `${shown.y}px`, zIndex }}
      onPointerDown={(e) => {
        e.stopPropagation()
        bringFloatingSurface('handy-joystick')
      }}
    >
      <header
        className="dock-head draggable-head"
        data-testid="joystick-drag-handle"
        title={t('joystick.dragTitle')}
        onPointerDown={(e) => {
          if (e.target instanceof Element && e.target.closest('button, input, select, a') !== null) {
            return
          }
          e.preventDefault()
          e.stopPropagation()
          bringFloatingSurface('handy-joystick')
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: shown.x,
            origY: shown.y,
            pointerId: e.pointerId,
            current: shown,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const session = dragRef.current
          if (session === null || session.pointerId !== e.pointerId) return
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
        <span>{t('joystick.title')}</span>
        <button
          type="button"
          className={`mini-button ${expanded ? 'active' : ''}`}
          aria-label={t('joystick.extra.toggleRadialAria')}
          aria-pressed={expanded}
          onClick={(e) => {
            e.stopPropagation()
            setAimState(null)
            aimRef.current = null
            setExpanded((v) => !v)
          }}
        >
          <Icon name="sliders" />
        </button>
        <button
          type="button"
          className="mini-button"
          aria-label={t('joystick.extra.closeAria')}
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
        >
          <Icon name="close" />
        </button>
      </header>

      {expanded ? (
        <div className="joystick-radial-stage">
          {renderDpad(true)}
          <div className={`joystick-actions radial-ring ${quickActions.length === 0 ? 'empty' : ''}`}>
            {quickActions.length > 0 ? (
              quickActions.map((slot, index) => {
                const pos = slotCoordinates(index, quickActions.length)
                const aimed = aimState?.slotIndex === index
                const label = JOYSTICK_ACTION_META[slot.action].label
                return (
                  <button
                    key={`${slot.slotIndex}-${slot.action}`}
                    type="button"
                    className={`joystick-slot-btn ${aimed ? 'aimed' : ''}`}
                    style={{ left: `${pos.x.toFixed(1)}px`, top: `${pos.y.toFixed(1)}px` }}
                    data-testid={`joystick-action-${index}`}
                    data-reset-after={slot.resetAfter ? 'true' : 'false'}
                    title={
                      slot.resetAfter
                        ? t('joystick.extra.resetsOnRelease', { label })
                        : label
                    }
                    aria-label={label}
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
                )
              })
            ) : onOpenConfigure !== undefined ? (
              <button
                type="button"
                className="mini-button joystick-empty-configure"
                aria-label={t('settings.features.handyJoystick')}
                onClick={onOpenConfigure}
              >
                <Icon name="gear" />
                <span>{t('hud.settings')}</span>
              </button>
            ) : null}
          </div>
          {aimedSlot !== null ? (
            <div className="joystick-aim-readout">{JOYSTICK_ACTION_META[aimedSlot.action].label}</div>
          ) : null}
        </div>
      ) : (
        renderDpad(false)
      )}
    </section>
  )
}

