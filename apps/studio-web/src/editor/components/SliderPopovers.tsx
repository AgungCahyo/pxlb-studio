import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Icon } from '../icons'
import { NumericInput } from '../input/NumericInput'
import { useStudioText } from '../localeContext'
import { usePopoverDismiss } from './usePopoverDismiss'

interface VerticalPixelSliderProps {
  readonly testId: string
  readonly ariaLabel: string
  readonly min: number
  readonly max: number
  readonly value: number
  readonly bookmarks: readonly number[]
  readonly disabled?: boolean
  readonly onChange: (value: number) => void
  readonly onCommit?: (value: number) => void
  readonly onHorizontalSwipe?: () => void
}

export function VerticalPixelSlider({
  testId,
  ariaLabel,
  min,
  max,
  value,
  bookmarks,
  disabled = false,
  onChange,
  onCommit,
  onHorizontalSwipe,
}: VerticalPixelSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const gestureRef = useRef<{
    startX: number
    startY: number
    swipeTriggered: boolean
    dragging: boolean
    lastValue: number
  } | null>(null)
  const [active, setActive] = useState(false)

  const span = Math.max(1, max - min)
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100))

  function valueFromClientY(clientY: number): number {
    const el = trackRef.current
    if (el === null) return value
    const rect = el.getBoundingClientRect()
    if (rect.height <= 0) return value
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
    return Math.round(min + ratio * span)
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    setActive(true)
    const nextVal = valueFromClientY(event.clientY)
    gestureRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      swipeTriggered: false,
      dragging: true,
      lastValue: nextVal,
    }
    onChange(nextVal)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const st = gestureRef.current
    if (st === null || !st.dragging) return
    const dx = event.clientX - st.startX
    const dy = event.clientY - st.startY
    if (
      onHorizontalSwipe !== undefined &&
      !st.swipeTriggered &&
      Math.abs(dx) > 18 &&
      Math.abs(dx) > Math.abs(dy)
    ) {
      st.swipeTriggered = true
      onHorizontalSwipe()
      return
    }
    if (!st.swipeTriggered) {
      const nextVal = valueFromClientY(event.clientY)
      st.lastValue = nextVal
      onChange(nextVal)
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    const st = gestureRef.current
    gestureRef.current = null
    setActive(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (st !== null && !st.swipeTriggered) {
      onCommit?.(st.lastValue)
    }
  }

  return (
    <div
      ref={trackRef}
      className={`px-vslider ${active ? 'dragging' : ''} ${disabled ? 'dimmed' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={(event) => {
        if (disabled || Math.abs(event.deltaY) < 0.01) return
        event.preventDefault()
        event.stopPropagation()
        const step = event.shiftKey ? Math.max(1, Math.round(span / 10)) : 1
        const dir = event.deltaY < 0 ? 1 : -1
        const nextVal = Math.max(min, Math.min(max, value + dir * step))
        if (nextVal !== value) {
          onChange(nextVal)
          onCommit?.(nextVal)
        }
      }}
    >
      <div className="px-vslider-rail" aria-hidden="true">
        <div className="px-vslider-fill" style={{ height: `${pct}%` }} />
        {bookmarks.map((bm) => {
          const bmPct = Math.max(0, Math.min(100, ((bm - min) / span) * 100))
          return (
            <span
              key={bm}
              className="px-vslider-tick"
              style={{ bottom: `${bmPct}%` }}
            />
          )
        })}
      </div>
      <div
        className="px-vslider-thumb"
        style={{ bottom: `${pct}%` }}
        aria-hidden="true"
      />
      <input
        data-testid={testId}
        className="px-vslider-sr"
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => {
          const nextVal = Number(e.target.value)
          onChange(nextVal)
          if (gestureRef.current === null) {
            onCommit?.(nextVal)
          }
        }}
      />
    </div>
  )
}

interface SliderBookmarkPopoverProps {
  readonly open: boolean
  readonly label: string
  readonly testIdKey?: string
  readonly unit: string
  readonly min?: number
  readonly max?: number
  readonly defaultValue?: number
  readonly currentValue: number
  readonly bookmarks: readonly number[]
  readonly topOffsetPx: number
  readonly onSelectValue: (value: number) => void
  readonly onAddBookmark: (value: number) => void
  readonly onRemoveBookmark: (value: number) => void
  readonly onClose: () => void
}

export function SliderBookmarkPopover({
  open,
  label,
  testIdKey,
  unit,
  min = 0,
  max = 100,
  defaultValue,
  currentValue,
  bookmarks,
  topOffsetPx,
  onSelectValue,
  onAddBookmark,
  onRemoveBookmark,
  onClose,
}: SliderBookmarkPopoverProps) {
  const t = useStudioText()
  const [armedForDelete, setArmedForDelete] = useState<number | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const resolvedTestIdKey = testIdKey ?? label.toLowerCase()

  usePopoverDismiss({
    open,
    popoverRef,
    triggerSelector: `[data-testid="brush-${resolvedTestIdKey}-value"]`,
    onClose,
    autoFocusContainer: true,
  })

  if (!open) return null

  const alreadyBookmarked = bookmarks.includes(currentValue)

  return (
    <div
      ref={popoverRef}
      className="slider-bookmark-popover bevel-panel"
      style={{ top: `min(${topOffsetPx}px, calc(100% - 140px))` }}
      role="dialog"
      aria-label={t('slider.extra.bookmarksAria', { label })}
      data-testid={`bookmark-popover-${resolvedTestIdKey}`}
      tabIndex={-1}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>{t('popover.bookmark.title', { label })}</span>
        <button
          type="button"
          className="mini-button"
          aria-label={t('slider.extra.closeBookmarksAria', { label })}
          title={t('slider.extra.closeBookmarksAria', { label })}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="bookmark-body">
        <div className="bookmark-direct-row">
          <NumericInput
            min={min}
            max={max}
            unit={unit}
            {...(defaultValue !== undefined ? { defaultValue } : {})}
            commitOnValidChange
            wheelOnHover
            className="bookmark-num-input"
            data-testid={`bookmark-num-${resolvedTestIdKey}`}
            aria-label={label}
            value={currentValue}
            onCommit={onSelectValue}
          />
          {defaultValue !== undefined ? (
            <button
              type="button"
              className="mini-button bookmark-reset-btn"
              data-testid={`bookmark-reset-${resolvedTestIdKey}`}
              disabled={currentValue === defaultValue}
              title={t('num.resetToDefault', { val: `${defaultValue}${unit}` })}
              aria-label={t('num.resetToDefault', { val: `${defaultValue}${unit}` })}
              onClick={() => onSelectValue(defaultValue)}
            >
              ↺
            </button>
          ) : null}
        </div>
        <div className="bookmark-chips">
          {bookmarks.map((val) => {
            const isCurrent = val === currentValue
            const isArmed = armedForDelete === val
            return (
              <button
                key={val}
                type="button"
                className={`bookmark-chip tabular ${isCurrent ? 'active' : ''} ${isArmed ? 'armed-remove' : ''}`}
                title={
                  isArmed
                    ? t('slider.extra.armedTitle')
                    : t('slider.extra.jumpTitle', { val, unit })
                }
                onClick={() => {
                  if (isCurrent) {
                    setArmedForDelete((prev) => (prev === val ? null : val))
                  } else {
                    onSelectValue(val)
                    setArmedForDelete(null)
                  }
                }}
              >
                {val}
                {unit}
              </button>
            )
          })}
        </div>
        <div className="bookmark-actions">
          <button
            type="button"
            className="mini-tool-btn"
            data-testid={`bookmark-add-${resolvedTestIdKey}`}
            disabled={alreadyBookmarked}
            title={t('slider.extra.addTitle', { val: currentValue, unit })}
            aria-label={t('slider.extra.addAria', { label })}
            onClick={() => {
              onAddBookmark(currentValue)
              setArmedForDelete(null)
            }}
          >
            <Icon name="plus" />
          </button>
          <button
            type="button"
            className="mini-tool-btn"
            data-testid={`bookmark-remove-${resolvedTestIdKey}`}
            disabled={armedForDelete === null && !alreadyBookmarked}
            title={t('slider.extra.removeTitle')}
            aria-label={t('slider.extra.removeAria', { label })}
            onClick={() => {
              const target = armedForDelete ?? (alreadyBookmarked ? currentValue : null)
              if (target !== null) {
                onRemoveBookmark(target)
                setArmedForDelete(null)
              }
            }}
          >
            <Icon name="minus" />
          </button>
        </div>
      </div>
    </div>
  )
}

interface BrushSizeBoardPopoverProps {
  readonly open: boolean
  readonly brushSize: number
  readonly bookmarks: readonly number[]
  readonly onSelectSize: (size: number) => void
  readonly onToggleBookmark: (size: number) => void
  readonly onClose: () => void
}

const ALL_BRUSH_SIZES = Array.from({ length: 32 }, (_, idx) => idx + 1)

export function BrushSizeBoardPopover({
  open,
  brushSize,
  bookmarks,
  onSelectSize,
  onToggleBookmark,
  onClose,
}: BrushSizeBoardPopoverProps) {
  const t = useStudioText()
  const boardRef = useRef<HTMLDivElement | null>(null)

  usePopoverDismiss({
    open,
    popoverRef: boardRef,
    triggerSelector: '[data-testid="brush-size-board-trigger"]',
    onClose,
    autoFocusContainer: true,
  })

  if (!open) return null

  return (
    <div
      ref={boardRef}
      className="brush-size-board bevel-panel"
      role="dialog"
      aria-label={t('popover.brushBoard.aria')}
      data-testid="brush-size-board"
      tabIndex={-1}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>{t('popover.brushBoard.title')}</span>
        <button
          type="button"
          className="mini-button"
          title={
            bookmarks.includes(brushSize)
              ? t('slider.extra.removeBoardTitle', { size: brushSize })
              : t('slider.extra.addBoardTitle', { size: brushSize })
          }
          aria-label={t('slider.extra.toggleBoardAria')}
          onClick={() => onToggleBookmark(brushSize)}
        >
          <Icon name={bookmarks.includes(brushSize) ? 'minus' : 'plus'} />
        </button>
        <button
          type="button"
          className="mini-button"
          aria-label={t('slider.extra.closeBoardAria')}
          title={t('slider.extra.closeBoardAria')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="size-board-grid">
        {ALL_BRUSH_SIZES.map((sz) => {
          const active = sz === brushSize
          const bookmarked = bookmarks.includes(sz)
          return (
            <button
              key={sz}
              type="button"
              className={`size-board-cell tabular ${active ? 'active' : ''} ${bookmarked ? 'bookmarked' : ''}`}
              data-testid={`size-board-${sz}`}
              title={t('popover.brushBoard.setTo', { size: sz })}
              onClick={() => {
                onSelectSize(sz)
                onClose()
              }}
            >
              <span
                className="size-dot"
                style={{
                  width: `${Math.max(2, Math.min(14, Math.round(sz * 0.45)))}px`,
                  height: `${Math.max(2, Math.min(14, Math.round(sz * 0.45)))}px`,
                }}
              />
              <span>{sz}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
