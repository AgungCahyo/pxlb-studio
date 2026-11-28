import { useRef, useState } from 'react'
import { Icon, type IconName } from '../icons'

export type JoystickQuickAction =
  | 'undo'
  | 'redo'
  | 'eyedropper'
  | 'eraser'
  | 'flip-h'
  | 'fit-view'

const ACTION_META: Record<JoystickQuickAction, { label: string; icon: IconName }> = {
  undo: { label: 'Undo', icon: 'undo' },
  redo: { label: 'Redo', icon: 'redo' },
  eyedropper: { label: 'Eyedropper', icon: 'eyedropper' },
  eraser: { label: 'Eraser', icon: 'eraser' },
  'flip-h': { label: 'Flip H', icon: 'flip-h' },
  'fit-view': { label: 'Fit View', icon: 'fit-view' },
}

interface HandyJoystickProps {
  readonly open: boolean
  readonly onStep: (dx: number, dy: number) => void
  readonly onTriggerAction: (action: JoystickQuickAction) => void
  readonly onClose: () => void
}

export function HandyJoystick({
  open,
  onStep,
  onTriggerAction,
  onClose,
}: HandyJoystickProps) {
  const [pos, setPos] = useState({ x: 88, y: 128 })
  const [expanded, setExpanded] = useState(true)
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)

  if (!open) return null

  const quickActions: JoystickQuickAction[] = ['undo', 'redo', 'eyedropper', 'eraser', 'flip-h', 'fit-view']

  const clampedX = Math.max(8, Math.min(Math.max(8, window.innerWidth - 160), pos.x))
  const clampedY = Math.max(56, Math.min(Math.max(56, window.innerHeight - 180), pos.y))

  return (
    <section
      className="handy-joystick bevel-panel"
      data-testid="handy-joystick"
      style={{ left: `${clampedX}px`, top: `${clampedY}px` }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header
        className="dock-head draggable-head"
        onPointerDown={(e) => {
          if (e.target instanceof Element && e.target.closest('button, input, select, a') !== null) {
            return
          }
          dragRef.current = { startX: e.clientX, startY: e.clientY, origX: clampedX, origY: clampedY }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = dragRef.current
          if (!d) return
          setPos({
            x: Math.max(8, Math.min(Math.max(8, window.innerWidth - 160), d.origX + e.clientX - d.startX)),
            y: Math.max(56, Math.min(Math.max(56, window.innerHeight - 180), d.origY + e.clientY - d.startY)),
          })
        }}
        onPointerUp={(e) => {
          dragRef.current = null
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
          onClick={() => onTriggerAction('fit-view')}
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

      {expanded ? (
        <div className="joystick-actions">
          {quickActions.map((act) => (
            <button
              key={act}
              type="button"
              className="mini-button"
              title={ACTION_META[act].label}
              aria-label={ACTION_META[act].label}
              onClick={() => onTriggerAction(act)}
            >
              <Icon name={ACTION_META[act].icon} />
            </button>
          ))}
        </div>
      ) : null}
    </section>
  )
}
