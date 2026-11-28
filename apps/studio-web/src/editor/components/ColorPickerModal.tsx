import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Icon } from '../icons'
import {
  hexToRgb,
  hslToRgb,
  hsvToRgb,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
} from '../model'

export type ColorPickerMode = 'hsv' | 'hsl' | 'wheel' | 'rgb'

interface ColorPickerModalProps {
  readonly open: boolean
  readonly color: string
  readonly previousColor: string
  readonly recentColors: readonly string[]
  readonly paletteColors: readonly string[]
  readonly onChange: (hex: string) => void
  readonly onClose: () => void
  readonly onSelectPresetPaletteMatch: (hex: string) => void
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

export function ColorPickerModal({
  open,
  color,
  previousColor,
  recentColors,
  paletteColors,
  onChange,
  onClose,
  onSelectPresetPaletteMatch,
}: ColorPickerModalProps) {
  const [mode, setMode] = useState<ColorPickerMode>('hsv')
  const [compact, setCompact] = useState(false)
  const [paletteMatch, setPaletteMatch] = useState(false)
  const [hexDraft, setHexDraft] = useState(color)
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
  const svCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const svDraggingRef = useRef(false)

  useEffect(() => {
    setHexDraft(color)
  }, [color])

  const rgb = hexToRgb(color)
  const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b)
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)

  useEffect(() => {
    if (!open || (mode !== 'hsv' && mode !== 'hsl' && mode !== 'wheel')) return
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

  function startDrag(event: ReactPointerEvent<HTMLElement>): void {
    const panel = event.currentTarget.closest('.color-picker-modal')
    const rect = panel?.getBoundingClientRect()
    const origX = position?.x ?? (rect ? rect.left : 200)
    const origY = position?.y ?? (rect ? rect.top : 72)
    dragRef.current = { startX: event.clientX, startY: event.clientY, origX, origY }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: ReactPointerEvent<HTMLElement>): void {
    const drag = dragRef.current
    if (drag === null) return
    const maxX = Math.max(8, window.innerWidth - Math.min(248, window.innerWidth - 16) - 8)
    const maxY = Math.max(8, window.innerHeight - 160)
    setPosition({
      x: Math.max(8, Math.min(maxX, drag.origX + event.clientX - drag.startX)),
      y: Math.max(8, Math.min(maxY, drag.origY + event.clientY - drag.startY)),
    })
  }

  function endDrag(event: ReactPointerEvent<HTMLElement>): void {
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <section
      className={`color-picker-modal ${compact ? 'compact' : ''}`}
      data-testid="color-picker-modal"
      role="dialog"
      aria-label="Color Picker"
      style={position !== null ? { left: `${position.x}px`, top: `${position.y}px`, right: 'auto' } : undefined}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header
        className="dock-head draggable-head"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
      >
        <Icon name="grip" />
        <span>Color Picker</span>
        <div className="head-actions">
          <button
            type="button"
            className={`mini-button ${compact ? 'active' : ''}`}
            title={compact ? 'Expand Color Picker' : 'Compact Sticky Mode'}
            aria-label="Toggle compact color picker"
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
            aria-label="Close color picker"
            onClick={(event) => {
              event.stopPropagation()
              onClose()
            }}
          >
            <Icon name="chevron" />
          </button>
        </div>
      </header>

      <div className="picker-tabs" role="tablist">
        {(['hsv', 'hsl', 'wheel', 'rgb'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mode === tab}
            className={`picker-tab ${mode === tab ? 'active' : ''}`}
            onClick={() => setMode(tab)}
          >
            {tab.toUpperCase()}
          </button>
        ))}
      </div>

      {mode !== 'rgb' ? (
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
            <label className="channel-row">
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
              <span className="tabular">{hsv.h}°</span>
            </label>
            {!compact ? (
              <>
                <label className="channel-row">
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
                  <span className="tabular">{hsv.s}%</span>
                </label>
                <label className="channel-row">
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
                  <span className="tabular">{hsv.v}%</span>
                </label>
              </>
            ) : null}
          </>
        ) : null}

        {mode === 'hsl' ? (
          <>
            <label className="channel-row">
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
              <span className="tabular">{hsl.h}°</span>
            </label>
            <label className="channel-row">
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
              <span className="tabular">{hsl.s}%</span>
            </label>
            <label className="channel-row">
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
              <span className="tabular">{hsl.l}%</span>
            </label>
          </>
        ) : null}

        {mode === 'rgb' ? (
          <>
            <label className="channel-row">
              <span>R</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.r}
                onChange={(e) => emitColor(rgbToHex(Number(e.target.value), rgb.g, rgb.b))}
              />
              <span className="tabular">{rgb.r}</span>
            </label>
            <label className="channel-row">
              <span>G</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.g}
                onChange={(e) => emitColor(rgbToHex(rgb.r, Number(e.target.value), rgb.b))}
              />
              <span className="tabular">{rgb.g}</span>
            </label>
            <label className="channel-row">
              <span>B</span>
              <input
                type="range"
                min={0}
                max={255}
                value={rgb.b}
                onChange={(e) => emitColor(rgbToHex(rgb.r, rgb.g, Number(e.target.value)))}
              />
              <span className="tabular">{rgb.b}</span>
            </label>
          </>
        ) : null}
      </div>

      <div className="picker-footer">
        <div className="compare-swatches" title="Current / Previous color">
          <span className="compare-box" style={{ backgroundColor: color }} />
          <button
            type="button"
            className="compare-box"
            style={{ backgroundColor: previousColor }}
            aria-label={`Revert to previous color ${previousColor}`}
            onClick={() => onChange(previousColor)}
          />
        </div>
        <input
          type="text"
          className="hex-input"
          aria-label="Hex color"
          value={hexDraft}
          onChange={(e) => {
            const val = e.target.value
            setHexDraft(val)
            if (/^#[0-9a-fA-F]{6}$/.test(val)) emitColor(val.toLowerCase())
          }}
        />
        <button
          type="button"
          className={`mini-toggle ${paletteMatch ? 'active' : ''}`}
          title="Snap picked colors to nearest palette swatch"
          onClick={() => {
            const next = !paletteMatch
            setPaletteMatch(next)
            if (next) onSelectPresetPaletteMatch(nearestPaletteColor(color, paletteColors))
          }}
        >
          Match
        </button>
      </div>

      {!compact && recentColors.length > 0 ? (
        <div className="recent-colors">
          <span className="recent-label">History</span>
          <div className="recent-strip">
            {recentColors.slice(0, 10).map((recent) => (
              <button
                key={recent}
                type="button"
                className={`recent-chip ${recent.toLowerCase() === color.toLowerCase() ? 'active' : ''}`}
                style={{ backgroundColor: recent }}
                aria-label={`Recent color ${recent}`}
                onClick={() => onChange(recent)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}
