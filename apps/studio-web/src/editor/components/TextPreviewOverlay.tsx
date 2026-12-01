import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { clientToDocumentPosition, hexToRgb } from '../model'
import { canvasFontShorthand, type TextToolParams } from '../pixquareTools'
import {
  moveTextBox,
  scaleTextBox,
  textLineHeight,
  type TextHandle,
  type TextPlacement,
  type TextPlacementHandler,
  type TextPlacementPhase,
} from './textPlacement'
import { useStudioText } from '../localeContext'

const HANDLES: readonly TextHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

function paintTextPreview(
  canvas: HTMLCanvasElement,
  params: TextToolParams,
  width: number,
  height: number,
): { readonly width: number; readonly height: number } {
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const lineH = textLineHeight(params.fontSize)
  const lines = params.text.split(/\r?\n/)
  if (ctx === null) return { width: Math.max(4, params.fontSize), height: lineH }
  ctx.clearRect(0, 0, width, height)
  ctx.font = canvasFontShorthand(params.fontSize, params.fontFamily)
  let measured = 4
  if (params.text.trim()) {
    ctx.fillStyle = params.color
    ctx.textBaseline = 'top'
    lines.forEach((line, idx) => {
      measured = Math.max(measured, Math.ceil(ctx.measureText(line).width))
      ctx.fillText(line, Math.round(params.x), Math.round(params.y + idx * lineH))
    })
  }
  if (!params.antiAlias && params.text.trim()) {
    const image = ctx.getImageData(0, 0, width, height)
    const rgb = hexToRgb(params.color)
    const data = image.data
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] ?? 0
      if (alpha === 0) continue
      if (alpha < params.threshold) {
        data[i] = 0
        data[i + 1] = 0
        data[i + 2] = 0
        data[i + 3] = 0
      } else {
        data[i] = rgb.r
        data[i + 1] = rgb.g
        data[i + 2] = rgb.b
        data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  }
  return {
    width: Math.max(1, Math.round(measured)),
    height: Math.max(lineH, lines.length * lineH),
  }
}

function clientToDocument(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  docWidth: number,
  docHeight: number,
  zoom: number,
  rotation: number,
): { readonly x: number; readonly y: number } {
  const bounds = canvas.getBoundingClientRect()
  return clientToDocumentPosition(clientX, clientY, bounds, docWidth, docHeight, zoom, rotation)
}

export function TextPreviewOverlay({
  params,
  width,
  height,
  zoom,
  rotation,
  onPlacement,
}: {
  readonly params: TextToolParams | null
  readonly width: number
  readonly height: number
  readonly zoom: number
  readonly rotation: number
  readonly onPlacement?: TextPlacementHandler
}) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null)
  const [block, setBlock] = useState({ width: 8, height: 12 })
  const [selected, setSelected] = useState(true)
  const dragRef = useRef<{
    mode: 'move' | TextHandle
    startDocX: number
    startDocY: number
    startX: number
    startY: number
    startSize: number
    startWidth: number
    startHeight: number
  } | null>(null)
  const latestRef = useRef<TextPlacement>({ x: 0, y: 0, fontSize: 5 })

  useEffect(() => {
    const surface = document.querySelector('.canvas-surface')
    setHost(surface instanceof HTMLElement ? surface : null)
  }, [params])

  useEffect(() => {
    setSelected(true)
  }, [params?.text, params?.fontFamily])

  useEffect(() => {
    if (preview === null || params === null) return
    setBlock(paintTextPreview(preview, params, width, height))
  }, [preview, params, width, height])

  useEffect(() => {
    if (!selected || params === null) return
    const onDown = (event: Event): void => {
      if (!(event instanceof PointerEvent)) return
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('.viewport') === null) return
      if (target.closest('.text-selection, .tool-panel, .more-tools-popover') !== null) return
      setSelected(false)
      event.stopPropagation()
      event.preventDefault()
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [params, selected])

  const t = useStudioText()

  if (params === null || host === null) return null
  latestRef.current = { x: params.x, y: params.y, fontSize: params.fontSize }
  const displayWidth = Math.max(1, Math.round(width * zoom))
  const displayHeight = Math.max(1, Math.round(height * zoom))
  const handleSize = 28 / Math.max(0.01, zoom)

  function emit(next: TextPlacement, phase: TextPlacementPhase): void {
    latestRef.current = next
    onPlacement?.(next, phase)
  }

  function begin(event: ReactPointerEvent<HTMLElement>, mode: 'move' | TextHandle): void {
    if (preview === null) return
    event.stopPropagation()
    event.preventDefault()
    setSelected(true)
    const doc = clientToDocument(preview, event.clientX, event.clientY, width, height, zoom, rotation)
    dragRef.current = {
      mode,
      startDocX: doc.x,
      startDocY: doc.y,
      startX: params!.x,
      startY: params!.y,
      startSize: params!.fontSize,
      startWidth: block.width,
      startHeight: block.height,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    emit({ x: params!.x, y: params!.y, fontSize: params!.fontSize }, 'start')
  }

  function move(event: ReactPointerEvent<HTMLElement>): void {
    const drag = dragRef.current
    if (drag === null || preview === null || params === null) return
    const doc = clientToDocument(preview, event.clientX, event.clientY, width, height, zoom, rotation)
    if (drag.mode === 'move') {
      const next = moveTextBox(
        drag.startX,
        drag.startY,
        doc.x - drag.startDocX,
        doc.y - drag.startDocY,
        width,
        height,
      )
      emit({ ...next, fontSize: drag.startSize }, 'move')
      return
    }
    emit(
      scaleTextBox(
        {
          x: drag.startX,
          y: drag.startY,
          width: drag.startWidth,
          height: drag.startHeight,
          fontSize: drag.startSize,
        },
        drag.mode,
        doc.x,
        doc.y,
        width,
        height,
        drag.startDocX,
        drag.startDocY,
      ),
      'move',
    )
  }

  function end(event: ReactPointerEvent<HTMLElement>): void {
    if (dragRef.current === null) return
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    emit(latestRef.current, 'end')
  }

  return createPortal(
    <>
      <canvas
        ref={setPreview}
        data-testid="text-preview"
        className="text-preview-overlay"
        style={{ width: displayWidth, height: displayHeight }}
      />
      <div
        className={`text-selection${selected ? ' selected' : ''}`}
        data-testid="text-selection"
        aria-label={selected ? t('textOverlay.extra.selectedAria') : t('textOverlay.extra.idleAria')}
        style={{
          left: (params.x / width) * displayWidth,
          top: (params.y / height) * displayHeight,
          width: (block.width / width) * displayWidth,
          height: (block.height / height) * displayHeight,
        }}
        onPointerDown={(event) => begin(event, 'move')}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {selected ? (
          <span
            className="text-preview-badge"
            data-testid="text-preview-status"
            style={{ transform: `translateY(-100%) scale(${1 / Math.max(zoom, 0.01)})` }}
          >
            {t('textOverlay.previewHint')}
          </span>
        ) : null}
        {selected
          ? HANDLES.map((handle) => (
              <button
                key={handle}
                type="button"
                className={`text-selection-handle handle-${handle}`}
                data-testid={`text-handle-${handle}`}
                aria-label={t('textOverlay.resizeHandle', { handle })}
                style={{ width: handleSize, height: handleSize }}
                onPointerDown={(event) => begin(event, handle)}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
              />
            ))
          : null}
      </div>
    </>,
    host,
  )
}
