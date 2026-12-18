import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Id, ProjectDocument } from '@pxlb/document'
import { clientToDocumentPosition } from '../model'
import { renderTextStampPreview, type TextToolParams } from '../pixquareTools'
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
import { computeRotatedResizeCursor } from '../tools/toolSystem'

const HANDLES: readonly TextHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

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
  documentModel,
  activeLayerId,
  selectionMask = null,
  width,
  height,
  zoom,
  renderedZoom = zoom,
  rotation,
  onPlacement,
}: {
  readonly params: TextToolParams | null
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly selectionMask?: Uint8Array | null
  readonly width: number
  readonly height: number
  readonly zoom: number
  readonly renderedZoom?: number
  readonly rotation: number
  readonly onPlacement?: TextPlacementHandler
}) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null)
  const [block, setBlock] = useState({ width: 8, height: 12, originX: 0, originY: 0, layerOpacity: 1 })
  const [selected, setSelected] = useState(true)
  const [fontTick, setFontTick] = useState(0)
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
    if (params === null || typeof document === 'undefined' || !('fonts' in document)) return
    let active = true
    const bump = (): void => {
      if (active) setFontTick((n) => n + 1)
    }
    const fontSet = document.fonts
    void fontSet.ready.then(bump).catch(() => {})
    fontSet.addEventListener?.('loadingdone', bump)
    return () => {
      active = false
      fontSet.removeEventListener?.('loadingdone', bump)
    }
  }, [params?.fontFamily, params !== null])

  useEffect(() => {
    if (preview === null || params === null) return
    const result = renderTextStampPreview(documentModel, activeLayerId, params, selectionMask)
    preview.width = result.width
    preview.height = result.height
    const ctx = preview.getContext('2d')
    if (ctx !== null) {
      const imageData = ctx.createImageData(result.width, result.height)
      imageData.data.set(result.rgba)
      ctx.putImageData(imageData, 0, 0)
    }
    setBlock({
      width: result.blockWidth,
      height: result.blockHeight,
      originX: result.originX,
      originY: result.originY,
      layerOpacity: result.layerOpacity,
    })
  }, [preview, params, documentModel, activeLayerId, selectionMask, width, height, fontTick])

  useEffect(() => {
    if (!selected || params === null) return
    const onDown = (event: Event): void => {
      if (!(event instanceof PointerEvent)) return
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('.viewport') === null) return
      if (target.closest('.text-selection, .tool-panel, .more-tools-popover, .properties-panel, .mobile-bottom-sheet') !== null) return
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
  const effectiveRenderedZoom = Math.max(0.01, renderedZoom)
  const displayWidth = Math.max(1, Math.round(width * effectiveRenderedZoom))
  const displayHeight = Math.max(1, Math.round(height * effectiveRenderedZoom))
  const surfaceScale = Math.max(0.01, zoom / effectiveRenderedZoom)
  const handleSize = Math.max(8, Math.min(12, 28 / Math.max(0.01, zoom))) / surfaceScale
  const snappedX = Math.round(params.x)
  const snappedY = Math.round(params.y)
  const fallbackLineH = textLineHeight(params.fontSize)
  const boxWidth = Math.max(1, block.width)
  const boxHeight = Math.max(fallbackLineH, block.height)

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
      startWidth: boxWidth,
      startHeight: boxHeight,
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
        style={{
          width: displayWidth,
          height: displayHeight,
          ...(block.layerOpacity < 1 ? { opacity: block.layerOpacity } : {}),
        }}
      />
      <div
        className={`text-selection${selected ? ' selected' : ''}`}
        data-testid="text-selection"
        aria-label={selected ? t('textOverlay.extra.selectedAria') : t('textOverlay.extra.idleAria')}
        style={{
          left: (snappedX / width) * displayWidth,
          top: (snappedY / height) * displayHeight,
          width: (boxWidth / width) * displayWidth,
          height: (boxHeight / height) * displayHeight,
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
            style={
              snappedY <= 2
                ? {
                    top: '100%',
                    transformOrigin: 'left top',
                    transform: `translateY(6px) scale(${1 / surfaceScale})`,
                  }
                : {
                    transform: `translateY(calc(-100% - 6px)) scale(${1 / surfaceScale})`,
                  }
            }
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
                style={{
                  width: handleSize,
                  height: handleSize,
                  cursor: computeRotatedResizeCursor(handle, rotation),
                }}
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
