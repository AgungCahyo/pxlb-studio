import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../icons'
import {
  computeContextMenuPosition,
  type ContextMenuPlacement,
  type ContextMenuRequest,
} from './contextMenuTypes'

interface StudioContextMenuProps {
  readonly request: ContextMenuRequest | null
  readonly onClose: () => void
}

export function StudioContextMenu({ request, onClose }: StudioContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const [placement, setPlacement] = useState<ContextMenuPlacement>(() =>
    request
      ? computeContextMenuPosition(
          request.anchor,
          { width: 230, height: Math.max(96, request.items.length * 30 + 36) },
          {
            width: typeof window !== 'undefined' ? window.innerWidth : 1280,
            height: typeof window !== 'undefined' ? window.innerHeight : 800,
          },
        )
      : { left: 8, top: 8, maxHeight: 400 },
  )

  useLayoutEffect(() => {
    if (!request || typeof window === 'undefined') return
    const updatePosition = () => {
      const el = menuRef.current
      const measuredW = el ? el.offsetWidth : 230
      const measuredH = el ? el.offsetHeight : Math.max(96, request.items.length * 30 + 36)
      setPlacement(
        computeContextMenuPosition(
          request.anchor,
          { width: Math.max(160, measuredW), height: Math.max(48, measuredH) },
          { width: window.innerWidth, height: window.innerHeight },
        ),
      )
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    return () => window.removeEventListener('resize', updatePosition)
  }, [request])

  useEffect(() => {
    if (!request || typeof document === 'undefined') return
    const menuEl = menuRef.current
    const fallbackFocus =
      request.returnFocusTo && request.returnFocusTo.isConnected
        ? request.returnFocusTo
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null

    let closedByOutsidePointer = false

    if (menuEl) {
      const firstEnabled = menuEl.querySelector<HTMLButtonElement>(
        'button[role^="menuitem"]:not(:disabled)',
      )
      if (firstEnabled) {
        firstEnabled.focus({ preventScroll: true })
      } else {
        menuEl.focus({ preventScroll: true })
      }
    }

    const handleWindowPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      const currentMenu = menuRef.current ?? menuEl
      if (currentMenu?.contains(target)) return
      closedByOutsidePointer = true
      onCloseRef.current()
    }

    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
      }
    }

    const handleWindowScrollOrBlur = () => {
      // Dismiss if window loses focus
      onCloseRef.current()
    }

    window.addEventListener('pointerdown', handleWindowPointerDown, true)
    window.addEventListener('keydown', handleWindowKeyDown, true)
    window.addEventListener('blur', handleWindowScrollOrBlur)

    return () => {
      window.removeEventListener('pointerdown', handleWindowPointerDown, true)
      window.removeEventListener('keydown', handleWindowKeyDown, true)
      window.removeEventListener('blur', handleWindowScrollOrBlur)
      if (!closedByOutsidePointer && fallbackFocus && fallbackFocus.isConnected) {
        const active = document.activeElement
        if (!active || active === document.body || menuEl?.contains(active)) {
          fallbackFocus.focus({ preventScroll: true })
        }
      }
    }
  }, [request])

  if (!request || request.items.length === 0) return null

  const getEnabledButtons = (): HTMLButtonElement[] => {
    const el = menuRef.current
    if (!el) return []
    return Array.from(
      el.querySelectorAll<HTMLButtonElement>('button[role^="menuitem"]:not(:disabled)'),
    )
  }

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      onClose()
      return
    }
    const buttons = getEnabledButtons()
    if (buttons.length === 0) return
    const activeIdx = buttons.findIndex((btn) => btn === document.activeElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      const next = buttons[(activeIdx + 1) % buttons.length]
      next?.focus({ preventScroll: true })
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      const prevIdx = activeIdx <= 0 ? buttons.length - 1 : activeIdx - 1
      buttons[prevIdx]?.focus({ preventScroll: true })
    } else if (event.key === 'Home') {
      event.preventDefault()
      buttons[0]?.focus({ preventScroll: true })
    } else if (event.key === 'End') {
      event.preventDefault()
      buttons[buttons.length - 1]?.focus({ preventScroll: true })
    }
  }

  const portalRoot =
    typeof document !== 'undefined'
      ? document.querySelector('.studio') ?? document.body
      : null
  if (!portalRoot) return null

  return createPortal(
    <div
      ref={menuRef}
      tabIndex={-1}
      role="menu"
      aria-label={request.ariaLabel}
      data-testid="studio-context-menu"
      className="studio-context-menu bevel-panel"
      style={{
        left: `${placement.left}px`,
        top: `${placement.top}px`,
        maxHeight: `${placement.maxHeight}px`,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onKeyDown={handleMenuKeyDown}
    >
      {request.title ? (
        <div className="studio-ctx-header" data-testid="studio-context-menu-header">
          <span className="studio-ctx-title">{request.title}</span>
          {request.subtitle ? <span className="studio-ctx-subtitle">{request.subtitle}</span> : null}
        </div>
      ) : null}
      <div className="studio-ctx-list">
        {request.items.map((entry) => {
          if (entry.kind === 'separator') {
            return <div key={entry.id} className="studio-ctx-divider" role="separator" />
          }
          const role = entry.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'
          return (
            <button
              key={entry.id}
              type="button"
              role={role}
              aria-checked={entry.checked}
              aria-disabled={entry.disabled ? true : undefined}
              disabled={entry.disabled}
              title={entry.disabled && entry.disabledReason ? entry.disabledReason : undefined}
              data-testid={entry.testId ?? `ctx-action-${entry.id}`}
              className={`studio-ctx-item ${entry.danger ? 'danger' : ''} ${entry.checked ? 'checked' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                if (entry.disabled) return
                onClose()
                entry.onSelect()
              }}
            >
              <span className="studio-ctx-item-icon" aria-hidden="true">
                {entry.checked ? (
                  <Icon name="check" />
                ) : entry.icon ? (
                  <Icon name={entry.icon} />
                ) : null}
              </span>
              <span className="studio-ctx-item-body">
                <span className="studio-ctx-item-label">{entry.label}</span>
                {entry.disabled && entry.disabledReason ? (
                  <span className="studio-ctx-item-reason">{entry.disabledReason}</span>
                ) : null}
              </span>
              {entry.shortcut ? (
                <span className="studio-ctx-item-shortcut tabular">{entry.shortcut}</span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>,
    portalRoot,
  )
}
