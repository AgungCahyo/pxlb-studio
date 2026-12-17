import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../icons'
import { useStudioText } from '../localeContext'
import { clampPanelOffset, rememberPanelPosition, resolvePanelPosition } from './placeFloatingPanel'
import { getStudioPortalTarget, handleModalFocusTrapKeyDown } from './StudioModal'
import { handleTablistKeyDown } from './tablistKeyboard'
import { NumericInput } from '../input/NumericInput'
import { setColorDragData } from '../colorDrag'
import {
  hexToRgb,
  hslToRgb,
  hsvToRgb,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
} from '../model'

export type ColorPickerMode = 'hsv' | 'hsl' | 'wheel' | 'rgb'

type EyeDropperInstance = {
  open: () => Promise<{ sRGBHex: string }>
}

function getEyeDropperConstructor(): (new () => EyeDropperInstance) | null {
  if (typeof window === 'undefined') return null
  const candidate = (window as unknown as { EyeDropper?: unknown }).EyeDropper
  return typeof candidate === 'function' ? (candidate as new () => EyeDropperInstance) : null
}

const WHEEL_SIZE = 176
const WHEEL_CENTER = WHEEL_SIZE / 2
const WHEEL_OUTER_R = 84
const WHEEL_INNER_R = 64
const WHEEL_SV_HALF = Math.floor((WHEEL_INNER_R - 5) / Math.SQRT2) // 41px

interface ColorPickerModalProps {
  readonly open: boolean
  readonly color: string
  readonly activeAlpha?: number
  readonly supportsAlpha?: boolean
  readonly colorMode?: 'indexed8' | 'rgba8'
  readonly previousColor: string
  readonly recentColors: readonly string[]
  readonly paletteColors: readonly string[]
  readonly onChange: (hex: string) => void
  readonly onAlphaChange?: (alpha: number) => void
  readonly onClose: () => void
  readonly onSelectPresetPaletteMatch: (hex: string) => void
  readonly anchorSelector?: string
}

function nearestPaletteColor(hex: string, palette: readonly string[]): string {
  if (palette.length === 0) return hex
  const target = hexToRgb(hex)
  let best = palette[0]!
  let bestDist = Number.POSITIVE_INFINITY
  for (const candidate of palette) {
    const rgb = hexToRgb(candidate)
    const dist =
      (rgb.r - target.r) ** 2 + (rgb.g - target.g) ** 2 + (rgb.b - target.b) ** 2
    if (dist < bestDist) {
      bestDist = dist
      best = candidate
    }
  }
  return best
}

export function wheelPointToHueSv(
  x: number,
  y: number,
): { target: 'hue' | 'sv'; hue?: number; s?: number; v?: number } {
  const dx = x - WHEEL_CENTER
  const dy = y - WHEEL_CENTER
  const dist = Math.hypot(dx, dy)
  if (dist >= WHEEL_INNER_R - 2) {
    const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
    return { target: 'hue', hue: Math.round(deg) % 360 }
  }
  const sx = Math.max(-WHEEL_SV_HALF, Math.min(WHEEL_SV_HALF, dx))
  const sy = Math.max(-WHEEL_SV_HALF, Math.min(WHEEL_SV_HALF, dy))
  const s = Math.round(((sx + WHEEL_SV_HALF) / (WHEEL_SV_HALF * 2)) * 100)
  const v = Math.round((1 - (sy + WHEEL_SV_HALF) / (WHEEL_SV_HALF * 2)) * 100)
  return { target: 'sv', s, v }
}

export function ColorPickerModal({
  open,
  color,
  activeAlpha = 255,
  supportsAlpha = false,
  colorMode,
  previousColor,
  recentColors,
  paletteColors,
  onChange,
  onAlphaChange,
  onClose,
  onSelectPresetPaletteMatch,
  anchorSelector = '[data-testid="color-picker-toggle"]',
}: ColorPickerModalProps) {
  const t = useStudioText()
  const [mode, setMode] = useState<ColorPickerMode>('hsv')
  const [compact, setCompact] = useState(false)
  const [paletteMatch, setPaletteMatch] = useState(false)
  const [hexDraft, setHexDraft] = useState(color)
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const panelRef = useRef<HTMLElement | null>(null)
  const colorDragged = useRef(false)
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
  const [sheet, setSheet] = useState(false)
  const svCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const svDraggingRef = useRef(false)
  const wheelDragModeRef = useRef<'hue' | 'sv' | null>(null)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 620px)')
    const sync = (): void => setSheet(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (panel === null) return
    const place = (): void => {
      if (window.matchMedia('(max-width: 620px)').matches) return
      const anchor = document.querySelector(anchorSelector)
      const rect = anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : null
      const next = resolvePanelPosition(
        'color-picker',
        rect,
        { width: panel.offsetWidth, height: panel.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      )
      setPosition((current) => {
        if (current !== null && current.x === next.left && current.y === next.top) return current
        return { x: next.left, y: next.top }
      })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(panel)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [anchorSelector, open])

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const previouslyFocused =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    // Focus once per open. Parent renders pass a new onClose, and focusing again
    // would pull the caret out of the hex field and the nested controls.
    panelRef.current?.focus({ preventScroll: true })
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Tab') {
        handleModalFocusTrapKeyDown(event, panelRef.current)
        return
      }
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onCloseRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (
        previouslyFocused?.isConnected &&
        (!document.activeElement ||
          document.activeElement === document.body ||
          panelRef.current?.contains(document.activeElement))
      ) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [open])

  useEffect(() => {
    if (supportsAlpha && activeAlpha < 255) {
      setHexDraft(`${color}${activeAlpha.toString(16).padStart(2, '0')}`)
    } else {
      setHexDraft(color)
    }
  }, [color, activeAlpha, supportsAlpha])

  const rgb = hexToRgb(color)
  const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b)
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)

  useEffect(() => {
    if (!open || (mode !== 'hsv' && mode !== 'hsl')) return
    const canvas = svCanvasRef.current
    if (canvas === null) return
    const ctx = canvas.getContext('2d')
    if (ctx === null) return
    const w = canvas.width
    const h = canvas.height
    const hueRgb = hsvToRgb(hsv.h, 100, 100)
    ctx.fillStyle = `rgb(${hueRgb.r}, ${hueRgb.g}, ${hueRgb.b})`
    ctx.fillRect(0, 0, w, h)

    const whiteGrad = ctx.createLinearGradient(0, 0, w, 0)
    whiteGrad.addColorStop(0, '#ffffff')
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = whiteGrad
    ctx.fillRect(0, 0, w, h)

    const blackGrad = ctx.createLinearGradient(0, 0, 0, h)
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)')
    blackGrad.addColorStop(1, '#000000')
    ctx.fillStyle = blackGrad
    ctx.fillRect(0, 0, w, h)
  }, [open, mode, hsv.h])

  useEffect(() => {
    if (!open || mode !== 'wheel') return
    const canvas = wheelCanvasRef.current
    if (canvas === null) return
    const ctx = canvas.getContext('2d')
    if (ctx === null) return
    ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE)

    // Render 360-degree outer hue ring
    for (let deg = 0; deg < 360; deg += 1) {
      const a0 = ((deg - 0.6) * Math.PI) / 180
      const a1 = ((deg + 1.2) * Math.PI) / 180
      const c = hsvToRgb(deg, 100, 100)
      ctx.beginPath()
      ctx.arc(WHEEL_CENTER, WHEEL_CENTER, WHEEL_OUTER_R, a0, a1)
      ctx.arc(WHEEL_CENTER, WHEEL_CENTER, WHEEL_INNER_R, a1, a0, true)
      ctx.closePath()
      ctx.fillStyle = `rgb(${c.r}, ${c.g}, ${c.b})`
      ctx.fill()
    }

    // Inscribed SV square
    const sqLeft = WHEEL_CENTER - WHEEL_SV_HALF
    const sqTop = WHEEL_CENTER - WHEEL_SV_HALF
    const sqSize = WHEEL_SV_HALF * 2
    const hueRgb = hsvToRgb(hsv.h, 100, 100)
    ctx.fillStyle = `rgb(${hueRgb.r}, ${hueRgb.g}, ${hueRgb.b})`
    ctx.fillRect(sqLeft, sqTop, sqSize, sqSize)

    const wg = ctx.createLinearGradient(sqLeft, sqTop, sqLeft + sqSize, sqTop)
    wg.addColorStop(0, '#ffffff')
    wg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = wg
    ctx.fillRect(sqLeft, sqTop, sqSize, sqSize)

    const bg = ctx.createLinearGradient(sqLeft, sqTop, sqLeft, sqTop + sqSize)
    bg.addColorStop(0, 'rgba(0,0,0,0)')
    bg.addColorStop(1, '#000000')
    ctx.fillStyle = bg
    ctx.fillRect(sqLeft, sqTop, sqSize, sqSize)

    // Subtle square border
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'
    ctx.lineWidth = 1
    ctx.strokeRect(sqLeft + 0.5, sqTop + 0.5, sqSize - 1, sqSize - 1)

    // Active Hue ring indicator
    const hRad = (hsv.h * Math.PI) / 180
    const midR = (WHEEL_INNER_R + WHEEL_OUTER_R) / 2
    const hx = WHEEL_CENTER + Math.cos(hRad) * midR
    const hy = WHEEL_CENTER + Math.sin(hRad) * midR
    ctx.beginPath()
    ctx.arc(hx, hy, 5, 0, Math.PI * 2)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.stroke()

    // Active SV reticle
    const svX = sqLeft + (hsv.s / 100) * sqSize
    const svY = sqTop + (1 - hsv.v / 100) * sqSize
    ctx.beginPath()
    ctx.arc(svX, svY, 4.5, 0, Math.PI * 2)
    ctx.strokeStyle = hsv.v > 55 && hsv.s < 45 ? '#111111' : '#ffffff'
    ctx.lineWidth = 1.75
    ctx.stroke()
  }, [open, mode, hsv.h, hsv.s, hsv.v])

  if (!open) return null

  function emitColor(nextHex: string): void {
    const finalHex = paletteMatch ? nearestPaletteColor(nextHex, paletteColors) : nextHex
    onChange(finalHex)
  }

  function updateFromSvPointer(clientX: number, clientY: number, rect: DOMRect): void {
    const s = Math.round(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)))
    const v = Math.round(Math.min(100, Math.max(0, (1 - (clientY - rect.top) / rect.height) * 100)))
    const next = hsvToRgb(hsv.h, s, v)
    emitColor(rgbToHex(next.r, next.g, next.b))
  }

  function updateFromWheelPointer(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    lockedTarget?: 'hue' | 'sv',
  ): 'hue' | 'sv' {
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * WHEEL_SIZE
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * WHEEL_SIZE
    const res = wheelPointToHueSv(x, y)
    const target = lockedTarget ?? res.target
    if (target === 'hue') {
      const dx = x - WHEEL_CENTER
      const dy = y - WHEEL_CENTER
      const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
      const next = hsvToRgb(Math.round(deg) % 360, hsv.s, hsv.v)
      emitColor(rgbToHex(next.r, next.g, next.b))
      return 'hue'
    }
    const sx = Math.max(-WHEEL_SV_HALF, Math.min(WHEEL_SV_HALF, x - WHEEL_CENTER))
    const sy = Math.max(-WHEEL_SV_HALF, Math.min(WHEEL_SV_HALF, y - WHEEL_CENTER))
    const s = Math.round(((sx + WHEEL_SV_HALF) / (WHEEL_SV_HALF * 2)) * 100)
    const v = Math.round((1 - (sy + WHEEL_SV_HALF) / (WHEEL_SV_HALF * 2)) * 100)
    const next = hsvToRgb(hsv.h, s, v)
    emitColor(rgbToHex(next.r, next.g, next.b))
    return 'sv'
  }

  function startDrag(event: ReactPointerEvent<HTMLElement>): void {
    if (event.target instanceof Element && event.target.closest('button, input, select, a') !== null) {
      return
    }
    const panel = event.currentTarget.closest('.color-picker-modal')
    const rect = panel?.getBoundingClientRect()
    const origX = position?.x ?? (rect ? rect.left : 200)
    const origY = position?.y ?? (rect ? rect.top : 72)
    dragRef.current = { startX: event.clientX, startY: event.clientY, origX, origY }
    rememberPanelPosition('color-picker', origX, origY)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: ReactPointerEvent<HTMLElement>): void {
    const drag = dragRef.current
    if (drag === null) return
    const panel = panelRef.current?.getBoundingClientRect()
    const panelWidth = panel?.width ?? 248
    const panelHeight = panel?.height ?? 320
    const next = clampPanelOffset(
      drag.origX + event.clientX - drag.startX,
      drag.origY + event.clientY - drag.startY,
      panelWidth,
      panelHeight,
      window.innerWidth,
      window.innerHeight,
    )
    rememberPanelPosition('color-picker', next.x, next.y)
    setPosition({ x: next.x, y: next.y })
  }

  function endDrag(event: ReactPointerEvent<HTMLElement>): void {
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return createPortal(
    <>
    <div
      className="color-picker-backdrop"
      data-testid="color-picker-backdrop"
      onPointerDown={(event) => {
        event.stopPropagation()
        onClose()
      }}
    />
    <section
      ref={panelRef}
      className={`color-picker-modal ${compact ? 'compact' : ''} ${sheet ? 'sheet' : ''}`}
      data-testid="color-picker-modal"
      role="dialog"
      aria-modal="true"
      aria-label={t('colorPicker.title')}
      tabIndex={-1}
      style={
        sheet || position === null
          ? undefined
          : { left: `${position.x}px`, top: `${position.y}px`, right: 'auto' }
      }
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header
        className="dock-head draggable-head"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <Icon name="grip" />
        <span>{t('colorPicker.title')}</span>
        <div className="head-actions">
          <button
            type="button"
            className={`mini-button ${compact ? 'active' : ''}`}
            title={compact ? t('colorPicker.extra.expandTitle') : t('colorPicker.extra.compactTitle')}
            aria-label={t('colorPicker.extra.toggleCompactAria')}
            onClick={(event) => {
              event.stopPropagation()
              setCompact((c) => !c)
            }}
          >
            <Icon name="resize" />
          </button>
          <button
            type="button"
            className="mini-button"
            title={t('colorPicker.close')}
            aria-label={t('colorPicker.close')}
            onClick={(event) => {
              event.stopPropagation()
              onClose()
            }}
          >
            <Icon name="close" />
          </button>
        </div>
      </header>

      <div
        className="picker-tabs"
        role="tablist"
        aria-label={t('colorPicker.title')}
        onKeyDown={(event) =>
          handleTablistKeyDown(event, ['hsv', 'hsl', 'wheel', 'rgb'] as const, mode, setMode)
        }
      >
        {(['hsv', 'hsl', 'wheel', 'rgb'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mode === tab}
            tabIndex={mode === tab ? 0 : -1}
            className={`picker-tab ${mode === tab ? 'active' : ''}`}
            onClick={() => setMode(tab)}
          >
            {tab.toUpperCase()}
          </button>
        ))}
      </div>

      {mode === 'wheel' ? (
        <div className="wheel-wrap">
          <canvas
            ref={wheelCanvasRef}
            width={WHEEL_SIZE}
            height={WHEEL_SIZE}
            data-testid="color-wheel-canvas"
            className="wheel-canvas"
            style={{ touchAction: 'none' }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              const locked = updateFromWheelPointer(
                event.clientX,
                event.clientY,
                event.currentTarget.getBoundingClientRect(),
              )
              wheelDragModeRef.current = locked
            }}
            onPointerMove={(event) => {
              if (wheelDragModeRef.current === null) return
              updateFromWheelPointer(
                event.clientX,
                event.clientY,
                event.currentTarget.getBoundingClientRect(),
                wheelDragModeRef.current,
              )
            }}
            onPointerUp={(event) => {
              wheelDragModeRef.current = null
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId)
              }
            }}
            onPointerCancel={(event) => {
              wheelDragModeRef.current = null
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId)
              }
            }}
          />
        </div>
      ) : mode !== 'rgb' ? (
        <div className="sv-wrap">
          <canvas
            ref={svCanvasRef}
            width={220}
            height={132}
            className="sv-canvas"
            onPointerDown={(event) => {
              svDraggingRef.current = true
              event.currentTarget.setPointerCapture(event.pointerId)
              updateFromSvPointer(
                event.clientX,
                event.clientY,
                event.currentTarget.getBoundingClientRect(),
              )
            }}
            onPointerMove={(event) => {
              if (!svDraggingRef.current) return
              updateFromSvPointer(
                event.clientX,
                event.clientY,
                event.currentTarget.getBoundingClientRect(),
              )
            }}
            onPointerUp={(event) => {
              svDraggingRef.current = false
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId)
              }
            }}
            onPointerCancel={(event) => {
              svDraggingRef.current = false
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId)
              }
            }}
          />
          <span
            className="sv-cursor"
            style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%` }}
          />
        </div>
      ) : null}

      <div className="picker-sliders">
        {mode === 'hsv' || mode === 'wheel' ? (
          <>
            <label className="channel-row channel-row-editable">
              <span>H</span>
              <input
                type="range"
                min={0}
                max={359}
                value={hsv.h}
                className="hue-slider"
                onChange={(e) => {
                  const next = hsvToRgb(Number(e.target.value), hsv.s, hsv.v)
                  emitColor(rgbToHex(next.r, next.g, next.b))
                }}
              />
              <NumericInput
                commitOnValidChange
                className="channel-number-input tabular"
                aria-label="HSV Hue"
                data-testid="picker-hsv-h-num"
                min={0}
                max={359}
                value={hsv.h}
                onCommit={(val) => {
                  const next = hsvToRgb(val, hsv.s, hsv.v)
                  emitColor(rgbToHex(next.r, next.g, next.b))
                }}
              />
            </label>
            {!compact ? (
              <>
                <label className="channel-row channel-row-editable">
                  <span>S</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={hsv.s}
                    onChange={(e) => {
                      const next = hsvToRgb(hsv.h, Number(e.target.value), hsv.v)
                      emitColor(rgbToHex(next.r, next.g, next.b))
                    }}
                  />
                  <NumericInput
                    commitOnValidChange
                    className="channel-number-input tabular"
                    aria-label="HSV Saturation"
                    data-testid="picker-hsv-s-num"
                    min={0}
                    max={100}
                    value={hsv.s}
                    onCommit={(val) => {
                      const next = hsvToRgb(hsv.h, val, hsv.v)
                      emitColor(rgbToHex(next.r, next.g, next.b))
                    }}
                  />
                </label>
                <label className="channel-row channel-row-editable">
                  <span>V</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={hsv.v}
                    onChange={(e) => {
                      const next = hsvToRgb(hsv.h, hsv.s, Number(e.target.value))
                      emitColor(rgbToHex(next.r, next.g, next.b))
                    }}
                  />
                  <NumericInput
                    commitOnValidChange
                    className="channel-number-input tabular"
                    aria-label="HSV Value"
                    data-testid="picker-hsv-v-num"
                    min={0}
                    max={100}
                    value={hsv.v}
                    onCommit={(val) => {
                      const next = hsvToRgb(hsv.h, hsv.s, val)
                      emitColor(rgbToHex(next.r, next.g, next.b))
                    }}
                  />
                </label>
              </>
            ) : null}
          </>
        ) : null}

        {mode === 'hsl' ? (
          <>
            <label className="channel-row channel-row-editable">
              <span>H</span>
              <input
                type="range"
                min={0}
                max={359}
                value={hsl.h}
                className="hue-slider"
                onChange={(e) => {
                  const next = hslToRgb(Number(e.target.value), hsl.s, hsl.l)
                  emitColor(rgbToHex(next.r, next.g, next.b))
                }}
              />
              <NumericInput
                commitOnValidChange
                className="channel-number-input tabular"
                aria-label="HSL Hue"
                data-testid="picker-hsl-h-num"
                min={0}
                max={359}
                value={hsl.h}
                onCommit={(val) => {
                  const next = hslToRgb(val, hsl.s, hsl.l)
                  emitColor(rgbToHex(next.r, next.g, next.b))
                }}
              />
            </label>
            <label className="channel-row channel-row-editable">
              <span>S</span>
              <input
                type="range"
                min={0}
                max={100}
                value={hsl.s}
                onChange={(e) => {
                  const next = hslToRgb(hsl.h, Number(e.target.value), hsl.l)
                  emitColor(rgbToHex(next.r, next.g, next.b))
                }}
              />
              <NumericInput
                commitOnValidChange
                className="channel-number-input tabular"
                aria-label="HSL Saturation"
                data-testid="picker-hsl-s-num"
                min={0}
                max={100}
                value={hsl.s}
                onCommit={(val) => {
                  const next = hslToRgb(hsl.h, val, hsl.l)
                  emitColor(rgbToHex(next.r, next.g, next.b))
                }}
              />
            </label>
            <label className="channel-row channel-row-editable">
              <span>L</span>
              <input
                type="range"
                min={0}
                max={100}
                value={hsl.l}
                onChange={(e) => {
                  const next = hslToRgb(hsl.h, hsl.s, Number(e.target.value))
                  emitColor(rgbToHex(next.r, next.g, next.b))
                }}
              />
              <NumericInput
                commitOnValidChange
                className="channel-number-input tabular"
                aria-label="HSL Lightness"
                data-testid="picker-hsl-l-num"
                min={0}
                max={100}
                value={hsl.l}
                onCommit={(val) => {
                  const next = hslToRgb(hsl.h, hsl.s, val)
                  emitColor(rgbToHex(next.r, next.g, next.b))
                }}
              />
            </label>
          </>
        ) : null}

        {mode === 'rgb' ? (
          <>
            <label className="channel-row channel-row-editable">
              <span>R</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.r}
                onChange={(e) => emitColor(rgbToHex(Number(e.target.value), rgb.g, rgb.b))}
              />
              <NumericInput
                commitOnValidChange
                className="channel-number-input tabular"
                aria-label={t('colorPicker.red')}
                min={0}
                max={255}
                value={rgb.r}
                onCommit={(val) => emitColor(rgbToHex(val, rgb.g, rgb.b))}
              />
            </label>
            <label className="channel-row channel-row-editable">
              <span>G</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.g}
                onChange={(e) => emitColor(rgbToHex(rgb.r, Number(e.target.value), rgb.b))}
              />
              <NumericInput
                commitOnValidChange
                className="channel-number-input tabular"
                aria-label={t('colorPicker.green')}
                min={0}
                max={255}
                value={rgb.g}
                onCommit={(val) => emitColor(rgbToHex(rgb.r, val, rgb.b))}
              />
            </label>
            <label className="channel-row channel-row-editable">
              <span>B</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.b}
                onChange={(e) => emitColor(rgbToHex(rgb.r, rgb.g, Number(e.target.value)))}
              />
              <NumericInput
                commitOnValidChange
                className="channel-number-input tabular"
                aria-label={t('colorPicker.blue')}
                min={0}
                max={255}
                value={rgb.b}
                onCommit={(val) => emitColor(rgbToHex(rgb.r, rgb.g, val))}
              />
            </label>
          </>
        ) : null}

        {supportsAlpha && onAlphaChange !== undefined ? (
          <label className="channel-row channel-row-editable">
            <span>A</span>
            <input
              type="range"
              min={0}
              max={255}
              value={activeAlpha}
              data-testid="picker-alpha-slider"
              aria-label={t('colorPicker.extra.alphaAria')}
              onChange={(e) => onAlphaChange(Number(e.target.value))}
            />
            <NumericInput
              commitOnValidChange
              className="channel-number-input tabular"
              aria-label={t('colorPicker.extra.alphaAria')}
              data-testid="picker-alpha-num"
              min={0}
              max={255}
              value={activeAlpha}
              onCommit={(val) => onAlphaChange(val)}
            />
          </label>
        ) : null}
      </div>

      <div className="picker-footer">
        <div className="compare-swatches" title={t('colorPicker.extra.compareTitle')}>
          <span
            className="compare-box color-drag-source"
            draggable
            style={{ backgroundColor: color, opacity: supportsAlpha ? activeAlpha / 255 : 1 }}
            onDragStart={(event) => setColorDragData(event, color)}
          />
          <button
            type="button"
            className="compare-box color-drag-source"
            draggable
            style={{ backgroundColor: previousColor }}
            aria-label={t('colorPicker.extra.revertAria', { hex: previousColor })}
            onDragStart={(event) => {
              colorDragged.current = true
              setColorDragData(event, previousColor)
            }}
            onClick={() => {
              if (colorDragged.current) {
                colorDragged.current = false
                return
              }
              onChange(previousColor)
            }}
          />
        </div>
        <input
          type="text"
          className="hex-input"
          aria-label={t('colorPicker.extra.hexAria')}
          value={hexDraft}
          onChange={(e) => {
            const val = e.target.value
            setHexDraft(val)
            if (/^#[0-9a-fA-F]{6}$/.test(val)) {
              emitColor(val.toLowerCase())
            } else if (/^#[0-9a-fA-F]{8}$/.test(val)) {
              emitColor(val.slice(0, 7).toLowerCase())
              if (supportsAlpha && onAlphaChange) {
                onAlphaChange(parseInt(val.slice(7, 9), 16))
              }
            }
          }}
        />
        {getEyeDropperConstructor() !== null ? (
          <button
            type="button"
            className="mini-button"
            data-testid="color-picker-eyedropper"
            title={t('tool.eyedropper')}
            aria-label={t('tool.eyedropper')}
            onClick={() => {
              const EyeDropperApi = getEyeDropperConstructor()
              if (EyeDropperApi === null) return
              void new EyeDropperApi()
                .open()
                .then((picked) => {
                  if (/^#[0-9a-fA-F]{6}$/.test(picked.sRGBHex)) {
                    emitColor(picked.sRGBHex.toLowerCase())
                  }
                })
                .catch(() => {})
            }}
          >
            <Icon name="eyedropper" />
          </button>
        ) : null}
        <button
          type="button"
          className={`mini-toggle ${paletteMatch ? 'active' : ''}`}
          title={t('colorPicker.extra.snapTitle')}
          onClick={() => {
            const next = !paletteMatch
            setPaletteMatch(next)
            if (next) onSelectPresetPaletteMatch(nearestPaletteColor(color, paletteColors))
          }}
        >
          {t('colorPicker.matchLabel')}
        </button>
      </div>

      {!compact && recentColors.length > 0 ? (
        <div className="recent-colors">
          <span className="recent-label">{t('colorPicker.history')}</span>
          <div className="recent-strip">
            {recentColors.slice(0, 10).map((recent) => (
              <button
                key={recent}
                type="button"
                draggable
                className={`recent-chip color-drag-source ${recent.toLowerCase() === color.toLowerCase() ? 'active' : ''}`}
                style={{ backgroundColor: recent }}
                aria-label={t('colorPicker.extra.recentAria', { hex: recent })}
                onDragStart={(event) => {
                  colorDragged.current = true
                  setColorDragData(event, recent)
                }}
                onClick={() => {
                  if (colorDragged.current) {
                    colorDragged.current = false
                    return
                  }
                  onChange(recent)
                }}
              />
            ))}
          </div>
        </div>
      ) : null}

      {!compact && (paletteColors.length > 0 || colorMode === 'indexed8') ? (() => {
        const deduped: string[] = []
        const seen = new Set<string>()
        for (const candidate of paletteColors) {
          const norm = candidate.toLowerCase()
          if (seen.has(norm)) continue
          seen.add(norm)
          deduped.push(candidate)
        }
        const activeLower = color.toLowerCase()
        const exactPaletteIdx = paletteColors.findIndex((c) => c.toLowerCase() === activeLower)
        return (
          <div className="recent-colors">
            <div className="picker-palette-head">
              <span className="recent-label">{t('palettePanel.title')}</span>
              {colorMode === 'indexed8' ? (
                <span
                  className={`picker-indexed-badge ${exactPaletteIdx >= 0 ? 'matched' : 'quantized'}`}
                  data-testid="color-picker-indexed-indicator"
                  title={
                    exactPaletteIdx >= 0
                      ? `Indexed 8-bit · Palette #${exactPaletteIdx + 1}`
                      : 'Indexed 8-bit · Off-palette colors snap to nearest palette slot when painting'
                  }
                >
                  {exactPaletteIdx >= 0
                    ? `Indexed ${deduped.length}/256 · #${exactPaletteIdx + 1}`
                    : `Indexed ${deduped.length}/256 · Auto-snap`}
                </span>
              ) : null}
            </div>
            {deduped.length > 0 ? (
              <div className="recent-strip palette-strip-scrollable">
                {deduped.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    draggable
                    className={`recent-chip color-drag-source ${swatch.toLowerCase() === activeLower ? 'active' : ''}`}
                    style={{ backgroundColor: swatch }}
                    aria-label={t('colorPicker.extra.recentAria', { hex: swatch })}
                    onDragStart={(event) => {
                      colorDragged.current = true
                      setColorDragData(event, swatch)
                    }}
                    onClick={() => {
                      if (colorDragged.current) {
                        colorDragged.current = false
                        return
                      }
                      onChange(swatch)
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )
      })() : null}
    </section>
    </>,
    getStudioPortalTarget(),
  )
}
