import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../icons'
import { useStudioText } from '../localeContext'
import { bringFloatingSurface, useFloatingLayer } from './floatingStack'
import { clampPanelOffset, rememberPanelPosition, resolvePanelPosition } from './placeFloatingPanel'

const SHEET_QUERY = '(max-width: 620px)'

export function FloatingToolPanel({
  open,
  title,
  note,
  anchorSelector,
  positionKey,
  testId = 'tool-panel',
  cascade = 0,
  closeOnEscape = true,
  autoFocus = true,
  nonModalToolInspector = false,
  preferLeftLane = false,
  onActivate,
  onClose,
  children,
}: {
  readonly open: boolean
  readonly title: string
  readonly note?: string
  readonly anchorSelector: string
  readonly positionKey: string
  readonly testId?: string
  readonly cascade?: number
  readonly closeOnEscape?: boolean
  readonly autoFocus?: boolean
  readonly nonModalToolInspector?: boolean
  readonly preferLeftLane?: boolean
  readonly onActivate?: () => void
  readonly onClose: () => void
  readonly children: ReactNode
}) {
  const t = useStudioText()
  const panelRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{
    startX: number
    startY: number
    origX: number
    origY: number
  } | null>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [sheet, setSheet] = useState(() => window.matchMedia(SHEET_QUERY).matches)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  const zIndex = useFloatingLayer(positionKey, open)

  useEffect(() => {
    setHost(document.querySelector('.studio') ?? document.body)
  }, [open])

  useEffect(() => {
    const media = window.matchMedia(SHEET_QUERY)
    const sync = (): void => setSheet(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (panel === null) return
    const update = (): void => {
      if (window.matchMedia(SHEET_QUERY).matches) {
        setPosition(null)
        return
      }
      const anchor = document.querySelector(anchorSelector)
      const rect = anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : null
      const size = { width: panel.offsetWidth, height: panel.offsetHeight }
      const viewport = { width: window.innerWidth, height: window.innerHeight }
      const toolboxEl = document.querySelector('.toolbox')
      const toolboxRect = toolboxEl instanceof HTMLElement ? toolboxEl.getBoundingClientRect() : null
      const leftLaneStart =
        toolboxRect !== null && toolboxRect.right < viewport.width * 0.5
          ? Math.max(60, Math.round(toolboxRect.right + 12))
          : 60
      const next = resolvePanelPosition(positionKey, rect, size, viewport, cascade, {
        avoidRightHalfAnchor: true,
        preferLeftLane,
        leftLaneStart,
      })
      setPosition((current) => {
        if (current !== null && current.left === next.left && current.top === next.top) return current
        return next
      })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(panel)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [anchorSelector, cascade, host, open, positionKey, preferLeftLane])

  function activate(): void {
    bringFloatingSurface(positionKey)
    onActivate?.()
  }

  function startDrag(event: ReactPointerEvent<HTMLElement>): void {
    activate()
    if (sheet) return
    if (event.target instanceof Element && event.target.closest('button, input, select, textarea, a') !== null) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const rect = panelRef.current?.getBoundingClientRect()
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      origX: position?.left ?? rect?.left ?? 8,
      origY: position?.top ?? rect?.top ?? 8,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    rememberPanelPosition(positionKey, dragRef.current.origX, dragRef.current.origY)
  }

  function moveDrag(event: ReactPointerEvent<HTMLElement>): void {
    const drag = dragRef.current
    if (drag === null || sheet) return
    const rect = panelRef.current?.getBoundingClientRect()
    const next = clampPanelOffset(
      drag.origX + event.clientX - drag.startX,
      drag.origY + event.clientY - drag.startY,
      rect?.width ?? 360,
      rect?.height ?? 240,
      window.innerWidth,
      window.innerHeight,
    )
    rememberPanelPosition(positionKey, next.x, next.y)
    setPosition({ left: next.x, top: next.y })
  }

  function endDrag(event: ReactPointerEvent<HTMLElement>): void {
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    // Focus once when the panel opens unless configured as a non-stealing tool inspector.
    if (autoFocus) {
      panelRef.current?.focus()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (!closeOnEscape) return
      if (event.defaultPrevented || event.key !== 'Escape') return
      if (
        document.querySelector(
          '.color-picker-modal, .studio-modal-backdrop, .modal-backdrop, .gallery-backdrop:not(.gallery-embedded), [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]',
        )
      ) {
        return
      }
      event.preventDefault()
      onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [autoFocus, closeOnEscape, open])

  const effectiveZIndex = sheet ? Math.min(59, zIndex + 18) : zIndex
  if (!open || host === null) return null
  return createPortal(
    <div
      ref={panelRef}
      className={`tool-panel bevel-panel${sheet ? ' sheet' : ''}`}
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      data-testid={testId}
      data-tool={title}
      data-floating-id={positionKey}
      data-non-modal-tool-panel={nonModalToolInspector ? 'true' : undefined}
      style={
        sheet || position === null
          ? { zIndex: effectiveZIndex }
          : { left: position.left, top: position.top, zIndex: effectiveZIndex }
      }
      onPointerDown={(event) => {
        event.stopPropagation()
        activate()
      }}
    >
      <header
        className="dock-head draggable-head"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <Icon name="grip" />
        <span>{title}</span>
        {note ? <span className="layer-kind-label">{note}</span> : null}
        <button
          type="button"
          className="mini-button tool-panel-close"
          title={t('panel.closeSpecific', { title })}
          aria-label={t('panel.closeSpecific', { title })}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="tool-panel-body">{children}</div>
    </div>,
    host,
  )
}
