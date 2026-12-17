import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { PaletteArrangement } from '@pxlb/document'
import { Icon } from '../icons'
import type { MessageId } from '../locale'
import { useStudioLocale, useStudioText } from '../localeContext'
import { StudioColorField } from './StudioColorField'
import { StudioModal } from './StudioModal'
import { usePopoverDismiss } from './usePopoverDismiss'
import { StudioContextMenu } from '../contextMenu/StudioContextMenu'
import {
  buildPaletteSwatchContextMenu,
  buildReferenceContextMenu,
} from '../contextMenu/contextMenuProviders'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  type ContextMenuAnchor,
  type ContextMenuRequest,
} from '../contextMenu/contextMenuTypes'
import { useContextMenuLongPress } from '../contextMenu/useContextMenuLongPress'
import { NumericInput } from '../input/NumericInput'
import {
  DEFAULT_GESTURE_WIDTH,
  DEFAULT_PALETTE_WIDTH,
  clampBottomDockWidth,
  clampSideDockHeight,
} from '../config/bottomDockLayout'
import type { FloatingPanelBounds } from '../config/workspaceLayouts'
import {
  PALETTE_PRESETS,
  generateColorRamp,
  rgbToHex,
  type Point,
  type ShadingMode,
  type SymmetryGroup,
} from '../model'
import {
  MAX_PALETTE_COLUMNS,
  MIN_PALETTE_COLUMNS,
  buildAnywhereBoardCells,
  clampPaletteColumns,
  movePalettePlacementSlot,
  resolvePaletteArrangement,
  syncPaletteLayoutSlots,
  togglePalettePlacementBox,
  type PaletteDragMode,
} from '../palettePlacement'
import { drawEditorCanvas } from '../render'
import { extractDroppedImageFiles } from '../imageDrop'
import {
  CURATED_LOSPEC_PALETTES,
  fetchLospecPalette,
  parsePaletteFileText,
} from '../pixquareTools'

export type ReferenceSampling = 'nearest' | 'bilinear'

export interface ReferenceImage {
  readonly id: string
  readonly name: string
  readonly url: string
  pinned: boolean
  x: number
  y: number
  width: number
  /** Display scaling only. The stored image is the original file. */
  sampling: ReferenceSampling
}

// ==========================================
// 1. Draggable & Resizable Preview Window
// ==========================================

interface PreviewWindowProps {
  readonly open: boolean
  readonly className?: string | undefined
  readonly composite: Uint8ClampedArray
  readonly docWidth: number
  readonly docHeight: number
  readonly isPlaying: boolean
  readonly resetTick: number
  readonly pan?: Point
  readonly zoom?: number
  readonly viewportWidth?: number
  readonly viewportHeight?: number
  readonly persistedBounds?: FloatingPanelBounds | undefined
  readonly onChangeBounds?: ((bounds: FloatingPanelBounds | null) => void) | undefined
  readonly onClose: () => void
  readonly onFocusPixel: (x: number, y: number) => void
  readonly onTogglePlay: () => void
}

export function PreviewWindow({
  open,
  className,
  composite,
  docWidth,
  docHeight,
  isPlaying,
  resetTick,
  pan,
  zoom = 1,
  viewportWidth = 0,
  viewportHeight = 0,
  persistedBounds,
  onChangeBounds,
  onClose,
  onFocusPixel,
  onTogglePlay,
}: PreviewWindowProps) {
  const t = useStudioText()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  // Offscreen copy of the composite, re-uploaded only when the composite itself changes
  // (not on every pan/zoom/viewport-frame redraw).
  const offscreenRef = useRef<{ canvas: HTMLCanvasElement; source: Uint8ClampedArray } | null>(null)
  const [size, setSize] = useState(() => persistedBounds?.width ?? 176)
  const [zoomScale, setZoomScale] = useState(1)
  const [syncCenter, setSyncCenter] = useState(true)
  const [panOffset, setPanOffset] = useState<Point>({ x: 0, y: 0 })
  const [position, setPosition] = useState<{ x: number; y: number } | null>(() =>
    persistedBounds ? { x: persistedBounds.x, y: persistedBounds.y } : null,
  )
  const prevResetTickRef = useRef(resetTick)
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
  const previewPanDragRef = useRef<{
    startX: number
    startY: number
    origOffset: Point
    moved: boolean
  } | null>(null)
  const resizeRef = useRef<{ startX: number; origSize: number } | null>(null)

  useEffect(() => {
    if (prevResetTickRef.current === resetTick) return
    prevResetTickRef.current = resetTick
    setPosition(null)
    setSize(176)
    setZoomScale(1)
    setPanOffset({ x: 0, y: 0 })
    onChangeBounds?.(null)
  }, [onChangeBounds, resetTick])

  useEffect(() => {
    if (zoomScale === 1) {
      setPanOffset({ x: 0, y: 0 })
    }
  }, [zoomScale])

  // Compute view window in document pixel coordinates
  const viewBox = (() => {
    const viewW = docWidth / zoomScale
    const viewH = docHeight / zoomScale
    if (zoomScale <= 1) {
      return { x: 0, y: 0, w: docWidth, h: docHeight }
    }
    let cx = docWidth / 2
    let cy = docHeight / 2
    if (syncCenter && pan !== undefined && viewportWidth > 0 && viewportHeight > 0 && zoom > 0) {
      cx = (viewportWidth / 2 - pan.x) / zoom
      cy = (viewportHeight / 2 - pan.y) / zoom
    } else if (!syncCenter) {
      cx = docWidth / 2 + panOffset.x
      cy = docHeight / 2 + panOffset.y
    }
    const clampedX = Math.max(0, Math.min(docWidth - viewW, cx - viewW / 2))
    const clampedY = Math.max(0, Math.min(docHeight - viewH, cy - viewH / 2))
    return { x: clampedX, y: clampedY, w: viewW, h: viewH }
  })()

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null || !open) return
    const targetPx = Math.max(96, size - 20)
    const displayW = Math.max(1, Math.round(targetPx))
    const displayH = Math.max(1, Math.round((targetPx * docHeight) / Math.max(1, docWidth)))
    canvas.width = displayW
    canvas.height = displayH
    const ctx = canvas.getContext('2d')
    if (ctx === null) return

    let cached = offscreenRef.current
    if (cached === null) {
      cached = { canvas: document.createElement('canvas'), source: new Uint8ClampedArray(0) }
      offscreenRef.current = cached
    }
    const offscreen = cached.canvas
    const resized = offscreen.width !== docWidth || offscreen.height !== docHeight
    if (resized) {
      offscreen.width = docWidth
      offscreen.height = docHeight
    }
    const offCtx = offscreen.getContext('2d')
    if (offCtx === null) {
      drawEditorCanvas(canvas, composite, docWidth, docHeight, 1)
      return
    }
    if (resized || cached.source !== composite) {
      offCtx.putImageData(
        composite.buffer instanceof ArrayBuffer && composite.length === docWidth * docHeight * 4
          ? new ImageData(composite as Uint8ClampedArray<ArrayBuffer>, docWidth, docHeight)
          : new ImageData(new Uint8ClampedArray(composite), docWidth, docHeight),
        0,
        0,
      )
      cached.source = composite
    }

    ctx.clearRect(0, 0, displayW, displayH)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(
      offscreen,
      viewBox.x,
      viewBox.y,
      viewBox.w,
      viewBox.h,
      0,
      0,
      displayW,
      displayH,
    )

    // When SyncCenter is active and main canvas is zoomed in, render subtle viewport frame
    if (syncCenter && pan !== undefined && viewportWidth > 0 && viewportHeight > 0 && zoom > 0) {
      const vpDocX = -pan.x / zoom
      const vpDocY = -pan.y / zoom
      const vpDocW = viewportWidth / zoom
      const vpDocH = viewportHeight / zoom
      if (vpDocW < docWidth || vpDocH < docHeight) {
        const rx = ((vpDocX - viewBox.x) / viewBox.w) * displayW
        const ry = ((vpDocY - viewBox.y) / viewBox.h) * displayH
        const rw = (vpDocW / viewBox.w) * displayW
        const rh = (vpDocH / viewBox.h) * displayH
        ctx.save()
        ctx.strokeStyle = 'rgba(62, 99, 221, 0.9)'
        ctx.lineWidth = 1.5
        ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(4, rw), Math.max(4, rh))
        ctx.restore()
      }
    }
  }, [
    composite,
    docWidth,
    docHeight,
    open,
    size,
    zoomScale,
    syncCenter,
    viewBox.x,
    viewBox.y,
    viewBox.w,
    viewBox.h,
    pan,
    viewportWidth,
    viewportHeight,
    zoom,
  ])

  if (!open) return null

  return (
    <section
      className={className ? `preview-window ${className}` : 'preview-window'}
      data-testid="preview-panel"
      style={
        {
          '--preview-width': `${size}px`,
          ...(position !== null ? { left: `${position.x}px`, top: `${position.y}px`, right: 'auto' } : {}),
        } as CSSProperties
      }
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header
        className="dock-head draggable-head"
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return
          if (event.target instanceof Element && event.target.closest('button, input, select, a') !== null) {
            return
          }
          const panel = event.currentTarget.closest('.preview-window')
          const rect = panel?.getBoundingClientRect()
          const parentRect = panel?.parentElement?.getBoundingClientRect()
          const origX = position?.x ?? (rect && parentRect ? rect.left - parentRect.left : 200)
          const origY = position?.y ?? (rect && parentRect ? rect.top - parentRect.top : 78)
          dragRef.current = { startX: event.clientX, startY: event.clientY, origX, origY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current
          if (drag === null) return
          const panel = event.currentTarget.closest('.preview-window')
          const rect = panel?.getBoundingClientRect()
          const panelW = rect?.width ?? size
          const panelH = rect?.height ?? 160
          setPosition({
            x: Math.max(8, Math.min(Math.max(8, window.innerWidth - panelW - 8), drag.origX + event.clientX - drag.startX)),
            y: Math.max(56, Math.min(Math.max(56, window.innerHeight - panelH - 36), drag.origY + event.clientY - drag.startY)),
          })
        }}
        onPointerUp={(event) => {
          dragRef.current = null
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
          if (position !== null) {
            onChangeBounds?.({ x: position.x, y: position.y, width: size })
          }
        }}
        onPointerCancel={(event) => {
          dragRef.current = null
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        }}
      >
        <Icon name="grip" />
        <span>{t('previewPanel.title')}</span>
        <div className="head-actions">
          <button
            type="button"
            className={`mini-button ${isPlaying ? 'active' : ''}`}
            title={t('floating.extra.playPreviewAria')}
            aria-label={t('previewPanel.playAria')}
            onClick={(e) => {
              e.stopPropagation()
              onTogglePlay()
            }}
          >
            <Icon name={isPlaying ? 'pause' : 'play'} />
          </button>
          <button
            type="button"
            className="mini-button"
            title={t('previewPanel.collapseAria')}
            aria-label={t('previewPanel.collapseAria')}
            onClick={(e) => {
              e.stopPropagation()
              onClose()
            }}
          >
            <Icon name="close" />
          </button>
        </div>
      </header>
      <div className="preview-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="preview-canvas"
          aria-label={t('floating.extra.artworkPreviewAria')}
          style={{
            cursor: !syncCenter && zoomScale > 1 ? 'grab' : 'crosshair',
            touchAction: 'none',
          }}
          onPointerDown={(event) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return
            if (!syncCenter && zoomScale > 1) {
              event.currentTarget.setPointerCapture(event.pointerId)
              previewPanDragRef.current = {
                startX: event.clientX,
                startY: event.clientY,
                origOffset: panOffset,
                moved: false,
              }
            }
          }}
          onPointerMove={(event) => {
            const st = previewPanDragRef.current
            if (st === null) return
            const dx = event.clientX - st.startX
            const dy = event.clientY - st.startY
            if (Math.hypot(dx, dy) >= 4) st.moved = true
            const bounds = event.currentTarget.getBoundingClientRect()
            if (bounds.width <= 0 || bounds.height <= 0) return
            const docDx = (-dx / bounds.width) * viewBox.w
            const docDy = (-dy / bounds.height) * viewBox.h
            const maxOffX = Math.max(0, (docWidth - viewBox.w) / 2)
            const maxOffY = Math.max(0, (docHeight - viewBox.h) / 2)
            setPanOffset({
              x: Math.max(-maxOffX, Math.min(maxOffX, st.origOffset.x + docDx)),
              y: Math.max(-maxOffY, Math.min(maxOffY, st.origOffset.y + docDy)),
            })
          }}
          onPointerUp={(event) => {
            const st = previewPanDragRef.current
            previewPanDragRef.current = null
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
            if (event.pointerType === 'mouse' && event.button !== 0) return
            if (st !== null && st.moved) return
            const bounds = event.currentTarget.getBoundingClientRect()
            const relX = (event.clientX - bounds.left) / Math.max(1, bounds.width)
            const relY = (event.clientY - bounds.top) / Math.max(1, bounds.height)
            const pixelX = Math.min(docWidth - 1, Math.max(0, Math.floor(viewBox.x + relX * viewBox.w)))
            const pixelY = Math.min(docHeight - 1, Math.max(0, Math.floor(viewBox.y + relY * viewBox.h)))
            onFocusPixel(pixelX, pixelY)
          }}
          onPointerCancel={(event) => {
            previewPanDragRef.current = null
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
          }}
        />
      </div>
      <div className="preview-footer">
        <button
          type="button"
          className="mini-button"
          title={t('previewPanel.zoomOutAria')}
          aria-label={t('previewPanel.zoomOutAria')}
          onClick={() => setZoomScale((z) => Math.max(1, z - 1))}
        >
          <Icon name="minus" />
        </button>
        <span className="tabular">{zoomScale}×</span>
        <button
          type="button"
          className="mini-button"
          title={t('previewPanel.zoomInAria')}
          aria-label={t('previewPanel.zoomInAria')}
          onClick={() => setZoomScale((z) => Math.min(4, z + 1))}
        >
          <Icon name="plus" />
        </button>
        <button
          type="button"
          className={`mini-button ${syncCenter ? 'active' : ''}`}
          data-testid="preview-sync-center"
          title={syncCenter ? t('floating.extra.syncCenterTitle') : t('floating.extra.syncFreeTitle')}
          aria-label={t('previewPanel.syncAria')}
          aria-pressed={syncCenter}
          onClick={() => setSyncCenter((s) => !s)}
        >
          <Icon name="sync" />
        </button>
        <span
          className="resize-corner"
          title={t('floating.extra.dragResizePreviewTitle')}
          onDoubleClick={(e) => {
            e.stopPropagation()
            setSize(176)
            if (position !== null) {
              onChangeBounds?.({ x: position.x, y: position.y, width: 176 })
            }
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            e.stopPropagation()
            resizeRef.current = { startX: e.clientX, origSize: size }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (resizeRef.current === null) return
            const delta = e.clientX - resizeRef.current.startX
            setSize(Math.max(140, Math.min(340, resizeRef.current.origSize + delta)))
          }}
          onPointerUp={(e) => {
            resizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
            if (position !== null) {
              onChangeBounds?.({ x: position.x, y: position.y, width: size })
            } else {
              onChangeBounds?.({ x: 16, y: 72, width: size })
            }
          }}
          onPointerCancel={(e) => {
            resizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
        >
          <Icon name="resize" />
        </span>
      </div>
    </section>
  )
}

// ==========================================
// 2. Multi-window Reference Images + Color Sample
// ==========================================

interface ReferenceBoardProps {
  readonly open: boolean
  readonly references: readonly ReferenceImage[]
  readonly activeReferenceId: string | null
  readonly onSelectActive: (id: string) => void
  readonly onTogglePin: (id: string) => void
  readonly onMovePinned: (id: string, x: number, y: number) => void
  readonly onResizePinned: (id: string, width: number) => void
  readonly onSetSampling: (id: string, sampling: ReferenceSampling) => void
  readonly onRemove: (id: string) => void
  readonly onTriggerAdd: () => void
  readonly onDropFiles?: (files: readonly File[]) => void
  readonly onSampleColor: (hex: string) => void
  readonly onClose: () => void
}

function sampleImageAtClientPoint(
  img: HTMLImageElement,
  clientX: number,
  clientY: number,
): string | null {
  const rect = img.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0 || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return null
  }
  const relX = (clientX - rect.left) / rect.width
  const relY = (clientY - rect.top) / rect.height
  if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')
  if (ctx === null) return null
  ctx.drawImage(img, 0, 0)
  const px = Math.min(img.naturalWidth - 1, Math.max(0, Math.floor(relX * img.naturalWidth)))
  const py = Math.min(img.naturalHeight - 1, Math.max(0, Math.floor(relY * img.naturalHeight)))
  const data = ctx.getImageData(px, py, 1, 1).data
  return rgbToHex(data[0] ?? 0, data[1] ?? 0, data[2] ?? 0)
}

export function ReferenceBoard({
  open,
  references,
  activeReferenceId,
  onSelectActive,
  onTogglePin,
  onMovePinned,
  onResizePinned,
  onSetSampling,
  onRemove,
  onTriggerAdd,
  onDropFiles,
  onSampleColor,
  onClose,
}: ReferenceBoardProps) {
  const t = useStudioText()
  const locale = useStudioLocale()
  const [editing, setEditing] = useState(false)
  const [panelWidth, setPanelWidth] = useState(236)
  const [dropActive, setDropActive] = useState(false)
  const [contextMenu, setContextMenu] = useState<ContextMenuRequest | null>(null)
  const { bindTouchLongPress, consumeSuppressedClick } = useContextMenuLongPress()
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null)
  const resizeRef = useRef<{ id: string; startX: number; origWidth: number } | null>(null)
  const managerResizeRef = useRef<{ startX: number; origWidth: number } | null>(null)

  const activeReference = references.find((img) => img.id === activeReferenceId) ?? references[0]
  const pinnedRefs = references.filter((img) => img.pinned)

  useEffect(() => {
    if (!open && pinnedRefs.length === 0) {
      setContextMenu(null)
    }
  }, [open, pinnedRefs.length])

  const openReferenceContextMenu = (
    refImg: ReferenceImage,
    anchor: ContextMenuAnchor,
    returnFocusTo: HTMLElement | null,
    sampleImgEl: HTMLImageElement | null,
  ) => {
    const sampledHex =
      sampleImgEl !== null
        ? sampleImageAtClientPoint(sampleImgEl, anchor.clientX, anchor.clientY)
        : null
    setContextMenu(
      buildReferenceContextMenu({
        locale,
        anchor,
        referenceName: refImg.name,
        pinned: refImg.pinned,
        sampling: refImg.sampling === 'nearest' ? 'pixelated' : 'smooth',
        canSampleAtPoint: sampledHex !== null,
        returnFocusTo,
        actions: {
          onSampleAtPoint: sampledHex !== null ? () => onSampleColor(sampledHex) : undefined,
          onTogglePin: () => onTogglePin(refImg.id),
          onToggleSampling: () =>
            onSetSampling(refImg.id, refImg.sampling === 'nearest' ? 'bilinear' : 'nearest'),
          onAddReference: onTriggerAdd,
          onRemoveReference: () => onRemove(refImg.id),
        },
      }),
    )
  }

  return (
    <>
      {open ? (
        <section
          className={`reference-window ${dropActive ? 'drop-target-active' : ''}`}
          data-testid="reference-window"
          style={{ '--ref-panel-width': `${panelWidth}px` } as CSSProperties}
          onPointerDown={(event) => event.stopPropagation()}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('Files')) {
              event.preventDefault()
              setDropActive(true)
            }
          }}
          onDragLeave={() => setDropActive(false)}
          onDrop={(event) => {
            const files = extractDroppedImageFiles(event.dataTransfer)
            setDropActive(false)
            if (files.length > 0 && onDropFiles !== undefined) {
              event.preventDefault()
              event.stopPropagation()
              onDropFiles(files)
            }
          }}
        >
          <header className="dock-head">
            <span>{t('refPanel.title')}</span>
            <button
              type="button"
              className="mini-button"
              title={t('refPanel.hideAria')}
              aria-label={t('refPanel.hideAria')}
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          </header>
          {activeReference !== undefined ? (
            <>
              <img
                src={activeReference.url}
                alt={activeReference.name}
                data-testid="reference-preview"
                data-sampling={activeReference.sampling}
                className={activeReference.sampling === 'nearest' ? 'reference-nearest' : undefined}
                title={t('floating.extra.sampleColorHint')}
                tabIndex={0}
                {...bindTouchLongPress((clientX, clientY, target) =>
                  openReferenceContextMenu(
                    activeReference,
                    { clientX, clientY },
                    target,
                    target as HTMLImageElement,
                  ),
                )}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  openReferenceContextMenu(
                    activeReference,
                    { clientX: e.clientX, clientY: e.clientY },
                    e.currentTarget,
                    e.currentTarget,
                  )
                }}
                onKeyDown={(e) => {
                  if (!isContextMenuKeyEvent(e)) return
                  e.preventDefault()
                  e.stopPropagation()
                  openReferenceContextMenu(
                    activeReference,
                    getKeyboardContextAnchor(e.currentTarget),
                    e.currentTarget,
                    null,
                  )
                }}
                onClick={(e) => {
                  if (consumeSuppressedClick()) return
                  const hex = sampleImageAtClientPoint(e.currentTarget, e.clientX, e.clientY)
                  if (hex !== null) onSampleColor(hex)
                }}
              />
              <div className="reference-film">
                {references.map((image) => (
                  <button
                    key={image.id}
                    type="button"
                    className={`reference-thumb ${image.id === activeReference.id ? 'active' : ''}`}
                    aria-label={t('floating.extra.showRefAria', { name: image.name })}
                    {...bindTouchLongPress((clientX, clientY, target) =>
                      openReferenceContextMenu(image, { clientX, clientY }, target, null),
                    )}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      openReferenceContextMenu(
                        image,
                        { clientX: e.clientX, clientY: e.clientY },
                        e.currentTarget,
                        null,
                      )
                    }}
                    onKeyDown={(e) => {
                      if (!isContextMenuKeyEvent(e)) return
                      e.preventDefault()
                      e.stopPropagation()
                      openReferenceContextMenu(
                        image,
                        getKeyboardContextAnchor(e.currentTarget),
                        e.currentTarget,
                        null,
                      )
                    }}
                    onClick={() => {
                      if (consumeSuppressedClick()) return
                      onSelectActive(image.id)
                    }}
                  >
                    <img
                      src={image.url}
                      alt=""
                      data-sampling={image.sampling}
                      className={image.sampling === 'nearest' ? 'reference-nearest' : undefined}
                    />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="reference-empty">{t('refPanel.empty')}</p>
          )}
          <div className="reference-actions">
            <button
              type="button"
              disabled={activeReference === undefined}
              onClick={() => setEditing((value) => !value)}
            >
              {t('refPanel.edit')}
            </button>
            {activeReference !== undefined ? (
              <button
                type="button"
                className={activeReference.pinned ? 'active' : ''}
                onClick={() => onTogglePin(activeReference.id)}
              >
                {activeReference.pinned ? t('refPanel.unpin') : t('refPanel.float')}
              </button>
            ) : null}
            {activeReference !== undefined ? (
              <button
                type="button"
                data-testid="reference-sampling"
                aria-pressed={activeReference.sampling === 'nearest'}
                title={t('floating.extra.samplingSharpTitle')}
                onClick={() =>
                  onSetSampling(
                    activeReference.id,
                    activeReference.sampling === 'nearest' ? 'bilinear' : 'nearest',
                  )
                }
              >
                {activeReference.sampling === 'nearest' ? t('refPanel.sharp') : t('refPanel.smooth')}
              </button>
            ) : null}
            <button type="button" onClick={onTriggerAdd}>
              {t('refPanel.add')}
            </button>
            <span
              className="resize-corner"
              title={t('floating.extra.dragResizeRefPanelTitle')}
              onDoubleClick={(e) => {
                e.stopPropagation()
                setPanelWidth(236)
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                e.stopPropagation()
                managerResizeRef.current = { startX: e.clientX, origWidth: panelWidth }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                if (managerResizeRef.current === null) return
                setPanelWidth(
                  Math.max(200, Math.min(420, managerResizeRef.current.origWidth + e.clientX - managerResizeRef.current.startX)),
                )
              }}
              onPointerUp={(e) => {
                managerResizeRef.current = null
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
              }}
              onPointerCancel={(e) => {
                managerResizeRef.current = null
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
              }}
            >
              <Icon name="resize" />
            </span>
          </div>
          {editing && activeReference !== undefined ? (
            <div className="reference-edit">
              {references.map((image) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => onRemove(image.id)}
                >
                  {t('refPanel.removeItem', { name: image.name })}
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {pinnedRefs.map((refImg) => (
        <section
          key={refImg.id}
          className="reference-floating-board"
          style={{ left: `${refImg.x}px`, top: `${refImg.y}px`, '--ref-board-width': `${refImg.width}px` } as CSSProperties}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <header
            className="dock-head draggable-head"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return
              if (e.target instanceof Element && e.target.closest('button, input, select, a') !== null) {
                return
              }
              dragRef.current = {
                id: refImg.id,
                startX: e.clientX,
                startY: e.clientY,
                origX: refImg.x,
                origY: refImg.y,
              }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (dragRef.current === null || dragRef.current.id !== refImg.id) return
              const boardW = Math.min(refImg.width, window.innerWidth - 16)
              onMovePinned(
                refImg.id,
                Math.max(8, Math.min(Math.max(8, window.innerWidth - boardW - 8), dragRef.current.origX + e.clientX - dragRef.current.startX)),
                Math.max(56, Math.min(Math.max(56, window.innerHeight - 120), dragRef.current.origY + e.clientY - dragRef.current.startY)),
              )
            }}
            onPointerUp={(e) => {
              dragRef.current = null
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId)
              }
            }}
            onPointerCancel={(e) => {
              dragRef.current = null
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId)
              }
            }}
          >
            <Icon name="grip" />
            <span className="truncate">{refImg.name}</span>
            <button
              type="button"
              className="mini-button"
              title={t('floating.extra.unpinAria', { name: refImg.name })}
              aria-label={t('floating.extra.unpinAria', { name: refImg.name })}
              onClick={(e) => {
                e.stopPropagation()
                onTogglePin(refImg.id)
              }}
            >
              <Icon name="close" />
            </button>
          </header>
          <img
            src={refImg.url}
            alt={refImg.name}
            data-testid="reference-board-image"
            data-sampling={refImg.sampling}
            className={refImg.sampling === 'nearest' ? 'reference-nearest' : undefined}
            title={t('floating.extra.sampleRefAria')}
            tabIndex={0}
            {...bindTouchLongPress((clientX, clientY, target) =>
              openReferenceContextMenu(
                refImg,
                { clientX, clientY },
                target,
                target as HTMLImageElement,
              ),
            )}
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
              openReferenceContextMenu(
                refImg,
                { clientX: e.clientX, clientY: e.clientY },
                e.currentTarget,
                e.currentTarget,
              )
            }}
            onKeyDown={(e) => {
              if (!isContextMenuKeyEvent(e)) return
              e.preventDefault()
              e.stopPropagation()
              openReferenceContextMenu(
                refImg,
                getKeyboardContextAnchor(e.currentTarget),
                e.currentTarget,
                null,
              )
            }}
            onClick={(e) => {
              if (consumeSuppressedClick()) return
              const hex = sampleImageAtClientPoint(e.currentTarget, e.clientX, e.clientY)
              if (hex !== null) onSampleColor(hex)
            }}
          />
          <span
            className="floating-resize-knob"
            title={t('floating.extra.dragResizeRefTitle')}
            onDoubleClick={(e) => {
              e.stopPropagation()
              onResizePinned(refImg.id, 220)
            }}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return
              e.stopPropagation()
              resizeRef.current = { id: refImg.id, startX: e.clientX, origWidth: refImg.width }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (resizeRef.current === null || resizeRef.current.id !== refImg.id) return
              onResizePinned(
                refImg.id,
                Math.max(120, Math.min(420, resizeRef.current.origWidth + e.clientX - resizeRef.current.startX)),
              )
            }}
            onPointerUp={(e) => {
              resizeRef.current = null
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId)
              }
            }}
            onPointerCancel={(e) => {
              resizeRef.current = null
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId)
              }
            }}
          >
            <Icon name="resize" />
          </span>
        </section>
      ))}
      <StudioContextMenu request={contextMenu} onClose={() => setContextMenu(null)} />
    </>
  )
}

// ==========================================
// 3. Pixquare Palette Panel
// ==========================================

interface PalettePanelProps {
  readonly open: boolean
  readonly colors: readonly string[]
  readonly activeColor: string
  readonly shadingMode: ShadingMode
  readonly paletteLocked?: boolean
  readonly arrangement?: PaletteArrangement | undefined
  readonly gridColumns?: number | undefined
  readonly layoutSlots?: readonly (string | null)[] | undefined
  readonly width?: number
  readonly resizeHandleSide?: 'left' | 'right' | null
  readonly height?: number | null
  readonly isDockDragging?: boolean
  readonly dockDropEdge?: 'before' | 'after' | null
  readonly onDockHeaderPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void
  readonly onResizeWidth?: (width: number) => void
  readonly onCommitResizeWidth?: (width: number) => void
  readonly onResizeHeight?: (height: number | null) => void
  readonly onCommitResizeHeight?: (height: number | null) => void
  readonly onChangeShadingMode: (mode: ShadingMode) => void
  readonly onToggleOpen: () => void
  readonly onSelectColor: (hex: string) => void
  readonly onAddActiveColor: () => void
  readonly onRemoveColor: (index: number) => void
  readonly onLoadPreset: (colors: readonly string[], label: string) => void
  readonly onSortPalette: (mode: 'hue' | 'luminance' | 'chroma') => void
  readonly onAppendColors: (colors: readonly string[], label: string) => void
  readonly onExportHex: () => void
  readonly onExportPalette?: (format: 'hex' | 'gpl' | 'pal' | 'png') => void
  readonly onImportPaletteFile?: (file: File) => void
  readonly onBatchRemoveColors?: (indices: readonly number[]) => void
  readonly onDragSwatchStart: (hex: string) => void
  readonly onTogglePaletteLock?: () => void
  readonly onReduceColors?: (targetCount: number) => void
  readonly onRemoveUnusedColors?: () => void
  readonly onClearPalette?: () => void
  readonly embedded?: boolean | undefined
  readonly onApplyPlacement?: (
    next: {
      readonly arrangement: PaletteArrangement
      readonly columns: number
      readonly layoutSlots?: readonly (string | null)[] | undefined
    },
    label?: string,
  ) => void
}

export function PalettePanel({
  open,
  colors,
  activeColor,
  shadingMode,
  paletteLocked = false,
  arrangement,
  gridColumns,
  layoutSlots,
  width = 248,
  resizeHandleSide = 'right',
  height = null,
  isDockDragging = false,
  dockDropEdge = null,
  onDockHeaderPointerDown,
  onResizeWidth,
  onCommitResizeWidth,
  onResizeHeight,
  onCommitResizeHeight,
  onChangeShadingMode,
  onToggleOpen,
  onSelectColor,
  onAddActiveColor,
  onRemoveColor,
  onLoadPreset,
  onSortPalette,
  onAppendColors,
  onExportHex,
  onExportPalette,
  onImportPaletteFile,
  onBatchRemoveColors,
  onDragSwatchStart,
  onTogglePaletteLock,
  onReduceColors,
  onRemoveUnusedColors,
  onClearPalette,
  embedded = false,
  onApplyPlacement,
}: PalettePanelProps) {
  const t = useStudioText()
  const locale = useStudioLocale()
  const [menuMode, setMenuMode] = useState<'none' | 'presets' | 'more'>('none')
  const [editMode, setEditMode] = useState(false)
  const [placementModalOpen, setPlacementModalOpen] = useState(false)
  const [draftArrangement, setDraftArrangement] = useState<PaletteArrangement>('packed')
  const [draftColumns, setDraftColumns] = useState(8)
  const [draftSlots, setDraftSlots] = useState<(string | null)[]>([])
  const [draftMinRows, setDraftMinRows] = useState(0)
  const [placementDragMode, setPlacementDragMode] = useState<PaletteDragMode>('reorder')
  const [placementDragState, setPlacementDragState] = useState<{
    readonly startSlot: number
    readonly hoverSlot: number | null
  } | null>(null)
  const [multiSwatchMode, setMultiSwatchMode] = useState(false)
  const [selectedSwatchIndices, setSelectedSwatchIndices] = useState<number[]>([])
  const [rampEnd, setRampEnd] = useState('#ffffff')
  const [rampSteps, setRampSteps] = useState(5)
  const [lospecSlug, setLospecSlug] = useState('sweetie-16')
  const [lospecLoading, setLospecLoading] = useState(false)
  const [lospecError, setLospecError] = useState<string | null>(null)
  const [reduceTarget, setReduceTarget] = useState(16)
  const [contextMenu, setContextMenu] = useState<ContextMenuRequest | null>(null)
  const { bindTouchLongPress, consumeSuppressedClick } = useContextMenuLongPress()
  const hexInputRef = useRef<HTMLInputElement | null>(null)
  const submenuRef = useRef<HTMLDivElement | null>(null)
  const widthResizeRef = useRef<{ startX: number; origWidth: number; lastWidth: number } | null>(null)
  const heightResizeRef = useRef<{ startY: number; origHeight: number; lastHeight: number } | null>(null)
  const boardGridRef = useRef<HTMLDivElement | null>(null)
  const suppressBoardClickRef = useRef(false)
  const boardDragRef = useRef<{
    readonly pointerId: number
    readonly startSlot: number
    readonly startX: number
    readonly startY: number
    active: boolean
    hoverSlot: number | null
  } | null>(null)
  const boardDragCleanupRef = useRef<(() => void) | null>(null)
  const latestDragModeRef = useRef(placementDragMode)
  latestDragModeRef.current = placementDragMode

  usePopoverDismiss({
    open: open && menuMode !== 'none',
    popoverRef: submenuRef,
    triggerSelector: '[data-testid="palette-panel"] .head-actions',
    onClose: () => setMenuMode('none'),
  })

  useEffect(() => {
    return () => {
      boardDragCleanupRef.current?.()
    }
  }, [])

  const resolvedArrangement = resolvePaletteArrangement(arrangement)
  const resolvedColumns = clampPaletteColumns(gridColumns)
  const grid2dMode = resolvedArrangement === 'anywhere'
  const effectiveSlots: readonly (string | null)[] = grid2dMode
    ? syncPaletteLayoutSlots(colors, layoutSlots)
    : colors

  function openPlacementModal(initialArrangement?: PaletteArrangement) {
    const nextArrangement = initialArrangement ?? resolvedArrangement
    setDraftArrangement(nextArrangement)
    setDraftColumns(resolvedColumns)
    setDraftSlots(syncPaletteLayoutSlots(colors, layoutSlots))
    setDraftMinRows(0)
    setPlacementModalOpen(true)
    setMenuMode('none')
  }

  function findPlacementSlotAtPoint(clientX: number, clientY: number): number | null {
    const gridEl = boardGridRef.current
    if (gridEl === null) return null
    const slotEls = gridEl.querySelectorAll<HTMLElement>('[data-placement-slot]')
    for (const el of slotEls) {
      const rect = el.getBoundingClientRect()
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        const raw = el.dataset.placementSlot
        if (raw !== undefined && /^\d+$/.test(raw)) {
          return Number(raw)
        }
      }
    }
    return null
  }

  function handlePlacementPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    slotIndex: number,
  ): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    suppressBoardClickRef.current = false
    boardDragCleanupRef.current?.()

    boardDragRef.current = {
      pointerId: event.pointerId,
      startSlot: slotIndex,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      hoverSlot: slotIndex,
    }

    const onWindowPointerMove = (moveEvent: PointerEvent) => {
      const st = boardDragRef.current
      if (st === null || st.pointerId !== moveEvent.pointerId) return
      if (!st.active) {
        if (Math.hypot(moveEvent.clientX - st.startX, moveEvent.clientY - st.startY) < 5) return
        st.active = true
      }
      const nextHover = findPlacementSlotAtPoint(moveEvent.clientX, moveEvent.clientY)
      st.hoverSlot = nextHover
      setPlacementDragState({ startSlot: st.startSlot, hoverSlot: nextHover })
    }

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointercancel', onWindowPointerCancel)
      boardDragCleanupRef.current = null
    }

    const onWindowPointerUp = (upEvent: PointerEvent) => {
      const st = boardDragRef.current
      if (st !== null && st.pointerId !== upEvent.pointerId) return
      cleanupListeners()
      boardDragRef.current = null
      setPlacementDragState(null)
      if (st === null || !st.active) return

      suppressBoardClickRef.current = true
      window.setTimeout(() => {
        suppressBoardClickRef.current = false
      }, 0)

      const targetSlot = findPlacementSlotAtPoint(upEvent.clientX, upEvent.clientY) ?? st.hoverSlot
      if (targetSlot !== null && targetSlot !== st.startSlot) {
        setDraftSlots((prev) =>
          movePalettePlacementSlot(prev, st.startSlot, targetSlot, latestDragModeRef.current),
        )
      }
    }

    const onWindowPointerCancel = (cancelEvent: PointerEvent) => {
      const st = boardDragRef.current
      if (st !== null && st.pointerId !== cancelEvent.pointerId) return
      cleanupListeners()
      boardDragRef.current = null
      setPlacementDragState(null)
    }

    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', onWindowPointerUp)
    window.addEventListener('pointercancel', onWindowPointerCancel)
    boardDragCleanupRef.current = cleanupListeners
  }

  const handleLoadLospec = async (slug: string) => {
    const clean = slug.trim()
    if (!clean) return
    setLospecLoading(true)
    setLospecError(null)
    try {
      const res = await fetchLospecPalette(clean)
      if (res.colors.length > 0) {
        onLoadPreset(res.colors, `Lospec: ${res.name}`)
        setMenuMode('none')
      } else {
        setLospecError(t('floating.extra.emptyPalette'))
      }
    } catch {
      setLospecError(t('floating.extra.lospecFetchError'))
    } finally {
      setLospecLoading(false)
    }
  }

  const effectiveOpen = embedded ? true : open

  useEffect(() => {
    if (!effectiveOpen) {
      setContextMenu(null)
    }
  }, [effectiveOpen])

  const openSwatchContextMenu = (
    slotColor: string,
    swatchIndex: number,
    anchor: ContextMenuAnchor,
    returnFocusTo: HTMLElement | null,
  ) => {
    setContextMenu(
      buildPaletteSwatchContextMenu({
        locale,
        anchor,
        hex: slotColor,
        swatchIndex,
        canRemove: !paletteLocked && swatchIndex > 0 && colors.length > 1,
        canAddActive:
          !paletteLocked &&
          colors.length < 256 &&
          !colors.some((c) => c.toLowerCase() === activeColor.toLowerCase()),
        returnFocusTo,
        actions: {
          onSelectColor: () => onSelectColor(slotColor),
          onCopyHex: () => {
            void navigator.clipboard?.writeText(slotColor.toUpperCase()).catch(() => {})
          },
          onAddActiveColor,
          onRemoveSwatch: () => onRemoveColor(swatchIndex),
        },
      }),
    )
  }

  return (
    <div
      className={`palette-section ${embedded ? 'palette-embedded open' : 'dock-panel'} ${!embedded && effectiveOpen ? 'open' : ''} ${!embedded && isDockDragging ? 'dock-dragging' : ''} ${!embedded && dockDropEdge === 'before' ? 'dock-drop-before' : ''} ${!embedded && dockDropEdge === 'after' ? 'dock-drop-after' : ''}`}
      data-testid="palette-panel"
      data-dock-panel={embedded ? undefined : 'palette'}
      data-custom-height={!embedded && height !== null ? String(height) : undefined}
    >
      {!embedded && effectiveOpen && onResizeHeight !== undefined ? (
        <div
          className="panel-height-handle"
          data-testid="palette-height-handle"
          title={t('bottomDock.dragResizePanelHeight')}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            e.stopPropagation()
            const rectH =
              e.currentTarget.closest('.dock-panel')?.getBoundingClientRect().height ?? 148
            const baseH = height ?? Math.round(rectH)
            heightResizeRef.current = { startY: e.clientY, origHeight: baseH, lastHeight: baseH }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (heightResizeRef.current === null) return
            const nextH = clampSideDockHeight(
              heightResizeRef.current.origHeight + (heightResizeRef.current.startY - e.clientY),
            )
            heightResizeRef.current.lastHeight = nextH
            onResizeHeight(nextH)
          }}
          onPointerUp={(e) => {
            if (heightResizeRef.current !== null) {
              onCommitResizeHeight?.(heightResizeRef.current.lastHeight)
              heightResizeRef.current = null
            }
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={(e) => {
            heightResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onDoubleClick={(e) => {
            e.stopPropagation()
            onResizeHeight(null)
            onCommitResizeHeight?.(null)
          }}
        />
      ) : null}
      <header
        className={`dock-head ${!effectiveOpen ? 'dock-head-collapsed' : ''} ${!embedded && onDockHeaderPointerDown ? 'dock-reorder-head' : ''}`}
        title={!embedded && onDockHeaderPointerDown ? t('bottomDock.dragReorderHint') : undefined}
        onPointerDown={!embedded ? onDockHeaderPointerDown : undefined}
        onClick={() => {
          if (!embedded && !effectiveOpen) onToggleOpen()
        }}
      >
        {!embedded && onDockHeaderPointerDown ? (
          <span className="dock-drag-grip" aria-hidden="true">
            <Icon name="grip" />
          </span>
        ) : null}
        <span className="dock-head-title">{t('palettePanel.title')}</span>
        <span className="panel-count" data-testid="palette-count">
          {colors.length}/256
        </span>
        {open ? (
          <div className="head-actions">
            <button
              type="button"
              className={`mini-button ${shadingMode !== 'off' ? 'active' : ''}`}
              title={t('floating.extra.shadingCycleTitle', {
                mode:
                  shadingMode === 'off'
                    ? t('common.off')
                    : shadingMode === 'lighten'
                      ? t('floating.extra.shadePlus')
                      : t('floating.extra.shadeMinus'),
              })}
              aria-label={t('floating.extra.toggleShadingAria')}
              onClick={() => {
                const next: ShadingMode =
                  shadingMode === 'off' ? 'lighten' : shadingMode === 'lighten' ? 'darken' : 'off'
                onChangeShadingMode(next)
              }}
            >
              <Icon name="shade" />
            </button>
            <button
              type="button"
              className={`mini-button ${menuMode === 'presets' ? 'active' : ''}`}
              title={t('floating.extra.loadPaletteTitle')}
              aria-label={t('palettePanel.loadAria')}
              aria-haspopup="true"
              aria-expanded={menuMode === 'presets'}
              onClick={() => setMenuMode((m) => (m === 'presets' ? 'none' : 'presets'))}
            >
              <Icon name="palette-load" />
            </button>
            <button
              type="button"
              className="mini-button"
              title={t('floating.extra.exportPaletteTitle')}
              aria-label={t('palettePanel.exportAria')}
              onClick={onExportHex}
            >
              <Icon name="save" />
            </button>
            <button
              type="button"
              className={`mini-button ${menuMode === 'more' ? 'active' : ''}`}
              title={t('floating.extra.paletteToolsTitle')}
              aria-label={t('palettePanel.toolsAria')}
              aria-haspopup="true"
              aria-expanded={menuMode === 'more'}
              onClick={() => setMenuMode((m) => (m === 'more' ? 'none' : 'more'))}
            >
              <Icon name="more" />
            </button>
            <button
              type="button"
              className={`mini-button ${editMode ? 'active' : ''}`}
              title={t('floating.extra.toggleEditPaletteTitle')}
              aria-label={t('palettePanel.editAria')}
              onClick={() => setEditMode((e) => !e)}
            >
              <Icon name={editMode ? 'unlock' : 'lock'} />
            </button>
          </div>
        ) : null}
        {!embedded ? (
          <button
            type="button"
            className="mini-button"
            aria-label={t('palettePanel.collapseAria')}
            aria-expanded={effectiveOpen}
            title={t('palettePanel.collapseAria')}
            onClick={(e) => {
              e.stopPropagation()
              onToggleOpen()
            }}
          >
            <Icon name="chevron" />
          </button>
        ) : null}
      </header>

      {effectiveOpen && menuMode === 'presets' ? (
        <div ref={submenuRef} tabIndex={-1} className="palette-submenu">
          {Object.entries(PALETTE_PRESETS).map(([name, preset]) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                onLoadPreset(preset, name)
                setMenuMode('none')
              }}
            >
              {name}
            </button>
          ))}
          <div className="lospec-chips">
            {CURATED_LOSPEC_PALETTES.map((p) => (
              <button
                key={p.slug}
                type="button"
                title={t('floating.extra.loadLospecCommit', { name: p.name, author: p.author })}
                onClick={() => {
                  onLoadPreset(p.colors, p.name)
                  setMenuMode('none')
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="lospec-row">
            <input
              type="text"
              aria-label={t('floating.extra.lospecSlugAria')}
              placeholder={t('floating.extra.lospecSlugPlaceholder')}
              value={lospecSlug}
              onChange={(e) => setLospecSlug(e.target.value)}
            />
            <button
              type="button"
              disabled={lospecLoading}
              onClick={() => void handleLoadLospec(lospecSlug)}
            >
              {lospecLoading ? '...' : t('palettePanel.fetch')}
            </button>
          </div>
          {lospecError !== null ? <span className="panel-note">{lospecError}</span> : null}
          <button type="button" onClick={() => hexInputRef.current?.click()}>
            {t('palettePanel.importFile')}
          </button>
          <input
            ref={hexInputRef}
            className="hidden-input"
            type="file"
            accept=".hex,.gpl,.pal,.txt,.png,.jpg,.jpeg,.webp,.px,.ase,.aseprite"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file === undefined) return
              if (onImportPaletteFile !== undefined) {
                onImportPaletteFile(file)
                setMenuMode('none')
              } else {
                void file.text().then((txt) => {
                  const parsed = parsePaletteFileText(txt, file.name)
                  if (parsed.length > 0) {
                    onLoadPreset(parsed, file.name.replace(/\.[^.]+$/, ''))
                  }
                  setMenuMode('none')
                })
              }
              e.target.value = ''
            }}
          />
        </div>
      ) : null}

      {effectiveOpen && menuMode === 'more' ? (
        <div ref={submenuRef} tabIndex={-1} className="palette-submenu">
          <div className="shading-row">
            <span>{t('floating.extra.shadingLabel')}</span>
            {(['off', 'lighten', 'darken'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={shadingMode === mode ? 'active' : ''}
                onClick={() => onChangeShadingMode(mode)}
              >
                {mode === 'off'
                  ? t('common.off')
                  : mode === 'lighten'
                    ? t('floating.extra.shadePlus')
                    : t('floating.extra.shadeMinus')}
              </button>
            ))}
          </div>
          <div className="palette-action-row">
            <button
              type="button"
              onClick={() => {
                onSortPalette('hue')
                setMenuMode('none')
              }}
            >
              {t('palettePanel.sortHue')}
            </button>
            <button
              type="button"
              onClick={() => {
                onSortPalette('luminance')
                setMenuMode('none')
              }}
            >
              {t('palettePanel.sortLuma')}
            </button>
            <button
              type="button"
              data-testid="palette-sort-chroma"
              onClick={() => {
                onSortPalette('chroma')
                setMenuMode('none')
              }}
            >
              {t('palettePanel.sortChroma')}
            </button>
          </div>
          <div className="palette-action-row" data-testid="palette-placement-controls">
            <button
              type="button"
              data-testid="palette-placement-packed"
              className={!grid2dMode ? 'active' : ''}
              aria-pressed={!grid2dMode}
              onClick={() =>
                onApplyPlacement?.({
                  arrangement: 'packed',
                  columns: resolvedColumns,
                })
              }
            >
              {t('palettePanel.packed')}
            </button>
            <button
              type="button"
              data-testid="palette-placement-anywhere"
              className={grid2dMode ? 'active' : ''}
              aria-pressed={grid2dMode}
              onClick={() =>
                onApplyPlacement?.({
                  arrangement: 'anywhere',
                  columns: resolvedColumns,
                  layoutSlots: syncPaletteLayoutSlots(colors, layoutSlots),
                })
              }
            >
              {t('palettePanel.anywhere')}
            </button>
            <button
              type="button"
              data-testid="palette-2d-grid-toggle"
              className={grid2dMode ? 'active' : ''}
              aria-pressed={grid2dMode}
              onClick={() => {
                const nextArrangement: PaletteArrangement = grid2dMode ? 'packed' : 'anywhere'
                onApplyPlacement?.({
                  arrangement: nextArrangement,
                  columns: resolvedColumns,
                  layoutSlots:
                    nextArrangement === 'anywhere'
                      ? syncPaletteLayoutSlots(colors, layoutSlots)
                      : undefined,
                })
              }}
            >
              {grid2dMode ? t('palettePanel.grid2dOn') : t('palettePanel.grid2d')}
            </button>
            <button
              type="button"
              data-testid="palette-placement-modal-btn"
              onClick={() => openPlacementModal()}
            >
              {t('palettePanel.placementBtn')}
            </button>
            {grid2dMode ? (
              <>
                <label className="ctx-num-pair">
                  <span>{t('palettePanel.cols')}</span>
                  <NumericInput
                    data-testid="palette-grid-cols"
                    min={MIN_PALETTE_COLUMNS}
                    max={MAX_PALETTE_COLUMNS}
                    aria-label={t('paletteModal.colCount')}
                    value={resolvedColumns}
                    onCommit={(columns) =>
                      onApplyPlacement?.({
                        arrangement: 'anywhere',
                        columns,
                        layoutSlots: effectiveSlots,
                      })
                    }
                  />
                </label>
                <button
                  type="button"
                  data-testid="palette-add-gap"
                  onClick={() =>
                    onApplyPlacement?.(
                      {
                        arrangement: 'anywhere',
                        columns: resolvedColumns,
                        layoutSlots: [...effectiveSlots, null],
                      },
                      t('floating.extra.emptySlotCommit'),
                    )
                  }
                >
                  {t('palettePanel.addGap')}
                </button>
              </>
            ) : null}
            <button
              type="button"
              data-testid="palette-multiswatch-toggle"
              className={multiSwatchMode ? 'active' : ''}
              onClick={() => {
                setMultiSwatchMode((v) => !v)
                setSelectedSwatchIndices([])
              }}
            >
              {t('palettePanel.multiCount', { count: selectedSwatchIndices.length })}
            </button>
          </div>
          {multiSwatchMode && selectedSwatchIndices.length > 0 ? (
            <div className="palette-action-row">
              {selectedSwatchIndices.length === 2 ? (
                <button
                  type="button"
                  data-testid="palette-ramp-selected"
                  onClick={() => {
                    const cA = colors[selectedSwatchIndices[0]!] ?? activeColor
                    const cB = colors[selectedSwatchIndices[1]!] ?? rampEnd
                    const ramp = generateColorRamp(cA, cB, rampSteps)
                    onAppendColors(
                      ramp,
                      t('floating.extra.rampBetweenCommit', { count: ramp.length }),
                    )
                    setSelectedSwatchIndices([])
                  }}
                >
                  {t('palettePanel.rampBetween2')}
                </button>
              ) : null}
              {onBatchRemoveColors !== undefined ? (
                <button
                  type="button"
                  data-testid="palette-delete-selected"
                  onClick={() => {
                    onBatchRemoveColors(selectedSwatchIndices)
                    setSelectedSwatchIndices([])
                  }}
                >
                  {t('palettePanel.deleteSelected', { count: selectedSwatchIndices.length })}
                </button>
              ) : null}
            </div>
          ) : null}
          {onExportPalette !== undefined ? (
            <div className="palette-action-row">
              <button type="button" onClick={() => onExportPalette('hex')}>
                .HEX
              </button>
              <button type="button" data-testid="palette-export-gpl" onClick={() => onExportPalette('gpl')}>
                .GPL
              </button>
              <button type="button" data-testid="palette-export-pal" onClick={() => onExportPalette('pal')}>
                .PAL
              </button>
              <button type="button" data-testid="palette-export-png" onClick={() => onExportPalette('png')}>
                PNG
              </button>
            </div>
          ) : null}
          <div className="ramp-row">
            <span>{t('palettePanel.ramp')}</span>
            <StudioColorField
              label={t('floating.extra.rampTargetAria')}
              value={rampEnd}
              paletteColors={colors}
              onChange={setRampEnd}
            />
            <NumericInput
              min={3}
              max={10}
              aria-label={t('floating.extra.rampStepsAria')}
              value={rampSteps}
              onCommit={setRampSteps}
            />
            <button
              type="button"
              onClick={() => {
                const ramp = generateColorRamp(activeColor, rampEnd, rampSteps)
                onAppendColors(ramp, t('floating.extra.rampGradientCommit', { count: ramp.length }))
                setMenuMode('none')
              }}
            >
              {t('palettePanel.add')}
            </button>
          </div>
          {onReduceColors !== undefined ? (
            <div className="ramp-row">
              <span>{t('palettePanel.reduce')}</span>
              <NumericInput
                min={2}
                max={128}
                aria-label={t('floating.extra.reduceTargetAria')}
                value={reduceTarget}
                onCommit={setReduceTarget}
              />
              <button
                type="button"
                onClick={() => {
                  onReduceColors(reduceTarget)
                  setMenuMode('none')
                }}
              >
                {t('common.apply')}
              </button>
            </div>
          ) : null}
          <div className="palette-action-row">
            {onTogglePaletteLock !== undefined ? (
              <button
                type="button"
                className={paletteLocked ? 'active' : ''}
                onClick={onTogglePaletteLock}
              >
                {paletteLocked ? t('palettePanel.unlockPalette') : t('palettePanel.lockPalette')}
              </button>
            ) : null}
            {onRemoveUnusedColors !== undefined ? (
              <button
                type="button"
                onClick={() => {
                  onRemoveUnusedColors()
                  setMenuMode('none')
                }}
              >
                {t('palettePanel.removeUnused')}
              </button>
            ) : null}
            {onClearPalette !== undefined ? (
              <button
                type="button"
                onClick={() => {
                  onClearPalette()
                  setMenuMode('none')
                }}
              >
                {t('palettePanel.clear')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {effectiveOpen ? (
        <div
          className={`palette-grid ${grid2dMode ? 'palette-grid-2d' : ''}`}
          data-testid="palette-grid"
          data-arrangement={resolvedArrangement}
          data-columns={grid2dMode ? String(resolvedColumns) : undefined}
          style={
            grid2dMode
              ? ({ gridTemplateColumns: `repeat(${resolvedColumns}, minmax(0, 1fr))` } as CSSProperties)
              : undefined
          }
        >
          {effectiveSlots.map((slotColor, slotIdx) => {
            if (slotColor === null) {
              return (
                <button
                  key={`gap-${slotIdx}`}
                  type="button"
                  className="palette-swatch palette-gap-slot"
                  data-testid={`palette-gap-${slotIdx}`}
                  title={t('floating.extra.gapCellTitle')}
                  aria-label={t('floating.extra.emptySlotAria', { slot: slotIdx })}
                  onClick={() => openPlacementModal('anywhere')}
                >
                  ×
                </button>
              )
            }
            const colorIdx = colors.findIndex((c) => c.toLowerCase() === slotColor.toLowerCase())
            const swatchIndex = colorIdx >= 0 ? colorIdx : slotIdx
            const isMulti = selectedSwatchIndices.includes(swatchIndex)
            return (
              <button
                key={`${slotIdx}-${slotColor}`}
                type="button"
                draggable={!editMode && !multiSwatchMode}
                className={`palette-swatch color-drag-source ${activeColor.toLowerCase() === slotColor.toLowerCase() ? 'active' : ''} ${isMulti ? 'multi-selected' : ''} ${editMode && swatchIndex > 0 ? 'editable' : ''}`}
                data-testid={`palette-swatch-${swatchIndex}`}
                style={{ backgroundColor: slotColor }}
                aria-label={t('floating.extra.selectSwatchAria', { hex: slotColor })}
                title={
                  editMode && swatchIndex > 0
                    ? t('floating.extra.removeSwatchAria', { hex: slotColor.toUpperCase() })
                    : slotColor.toUpperCase()
                }
                {...bindTouchLongPress((clientX, clientY, target) =>
                  openSwatchContextMenu(slotColor, swatchIndex, { clientX, clientY }, target),
                )}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  openSwatchContextMenu(
                    slotColor,
                    swatchIndex,
                    { clientX: e.clientX, clientY: e.clientY },
                    e.currentTarget,
                  )
                }}
                onKeyDown={(e) => {
                  if (!isContextMenuKeyEvent(e)) return
                  e.preventDefault()
                  e.stopPropagation()
                  openSwatchContextMenu(
                    slotColor,
                    swatchIndex,
                    getKeyboardContextAnchor(e.currentTarget),
                    e.currentTarget,
                  )
                }}
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', slotColor)
                  event.dataTransfer.effectAllowed = 'copy'
                  onDragSwatchStart(slotColor)
                }}
                onClick={() => {
                  if (consumeSuppressedClick()) return
                  if (multiSwatchMode) {
                    setSelectedSwatchIndices((prev) =>
                      prev.includes(swatchIndex)
                        ? prev.filter((i) => i !== swatchIndex)
                        : [...prev, swatchIndex],
                    )
                    return
                  }
                  if (editMode && swatchIndex > 0) {
                    onRemoveColor(swatchIndex)
                  } else {
                    onSelectColor(slotColor)
                  }
                }}
              />
            )
          })}
          <button
            type="button"
            className="palette-swatch palette-add"
            title={t('palettePanel.addActiveAria')}
            aria-label={t('palettePanel.addActiveAria')}
            onClick={onAddActiveColor}
          >
            +
          </button>
        </div>
      ) : null}
      {!embedded && effectiveOpen && onResizeWidth !== undefined && resizeHandleSide !== null ? (
        <div
          className={`panel-width-handle ${resizeHandleSide === 'left' ? 'panel-width-handle-left' : ''}`}
          data-testid="palette-width-handle"
          title={t('floating.extra.dragResizePaletteTitle')}
          onDoubleClick={(e) => {
            e.stopPropagation()
            onResizeWidth(DEFAULT_PALETTE_WIDTH)
            onCommitResizeWidth?.(DEFAULT_PALETTE_WIDTH)
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            e.stopPropagation()
            widthResizeRef.current = { startX: e.clientX, origWidth: width, lastWidth: width }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (widthResizeRef.current === null) return
            const delta =
              resizeHandleSide === 'left'
                ? widthResizeRef.current.startX - e.clientX
                : e.clientX - widthResizeRef.current.startX
            const nextWidth = clampBottomDockWidth('palette', widthResizeRef.current.origWidth + delta)
            widthResizeRef.current.lastWidth = nextWidth
            onResizeWidth(nextWidth)
          }}
          onPointerUp={(e) => {
            if (widthResizeRef.current !== null) {
              onCommitResizeWidth?.(widthResizeRef.current.lastWidth)
              widthResizeRef.current = null
            }
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={(e) => {
            widthResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
        />
      ) : null}
      <StudioModal
        open={placementModalOpen}
        onClose={() => setPlacementModalOpen(false)}
        backdropClassName="modal-backdrop"
        role="dialog"
        ariaLabel={t('paletteModal.title')}
      >
        <div
          className="modal-dialog bevel-panel palette-placement-dialog"
          data-testid="palette-placement-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <header className="dock-head">
            <span>{t('paletteModal.title')}</span>
            <button
              type="button"
              className="mini-button"
              title={t('floating.extra.closePlacementAria')}
              aria-label={t('floating.extra.closePlacementAria')}
              onClick={() => setPlacementModalOpen(false)}
            >
              <Icon name="close" />
            </button>
          </header>

            <div className="palette-placement-body">
              <div className="palette-placement-mode-row">
                <span>{t('paletteModal.placementLabel')}</span>
                <div className="palette-placement-mode-tabs">
                  <button
                    type="button"
                    data-testid="palette-modal-packed"
                    className={draftArrangement === 'packed' ? 'active' : ''}
                    aria-pressed={draftArrangement === 'packed'}
                    onClick={() => setDraftArrangement('packed')}
                  >
                    {t('palettePanel.packed')}
                  </button>
                  <button
                    type="button"
                    data-testid="palette-modal-anywhere"
                    className={draftArrangement === 'anywhere' ? 'active' : ''}
                    aria-pressed={draftArrangement === 'anywhere'}
                    onClick={() => setDraftArrangement('anywhere')}
                  >
                    {t('palettePanel.anywhere')}
                  </button>
                </div>
              </div>

              {draftArrangement === 'packed' ? (
                <p className="palette-placement-summary">
                  {t('paletteModal.packedSummary')}
                </p>
              ) : (
                <>
                  <div className="palette-placement-toolbar">
                    <div className="palette-placement-cols-control">
                      <span>{t('paletteModal.colCount')}</span>
                      <div className="tileset-export-stepper">
                        <button
                          type="button"
                          data-testid="palette-placement-cols-dec"
                          aria-label={t('floating.extra.decColsAria')}
                          onClick={() =>
                            setDraftColumns((c) => clampPaletteColumns(c - 1))
                          }
                        >
                          -
                        </button>
                        <NumericInput
                          commitOnValidChange
                          data-testid="palette-placement-cols-input"
                          aria-label={t('paletteModal.colCount')}
                          min={MIN_PALETTE_COLUMNS}
                          max={MAX_PALETTE_COLUMNS}
                          value={draftColumns}
                          onCommit={setDraftColumns}
                        />
                        <button
                          type="button"
                          data-testid="palette-placement-cols-inc"
                          aria-label={t('floating.extra.incColsAria')}
                          onClick={() =>
                            setDraftColumns((c) => clampPaletteColumns(c + 1))
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="palette-placement-tools-right">
                      <button
                        type="button"
                        data-testid="palette-placement-drag-mode"
                        className={placementDragMode === 'swap' ? 'active' : ''}
                        title={t('floating.extra.togglePlacementDragTitle')}
                        onClick={() =>
                          setPlacementDragMode((m) => (m === 'reorder' ? 'swap' : 'reorder'))
                        }
                      >
                        {t('paletteModal.dragMode', {
                          mode:
                            placementDragMode === 'reorder'
                              ? t('paletteModal.reorder')
                              : t('paletteModal.swap'),
                        })}
                      </button>
                      <button
                        type="button"
                        data-testid="palette-placement-add-row"
                        onClick={() =>
                          setDraftMinRows((r) =>
                            Math.max(
                              r,
                              Math.ceil(Math.max(1, draftSlots.length) / draftColumns),
                            ) + 1,
                          )
                        }
                      >
                        {t('paletteModal.addRow')}
                      </button>
                    </div>
                  </div>

                  <p className="palette-placement-hint">
                    {t('paletteModal.hint')}
                  </p>

                  <div
                    ref={boardGridRef}
                    className="palette-placement-board"
                    data-testid="palette-placement-board"
                    data-columns={draftColumns}
                    style={{
                      gridTemplateColumns: `repeat(${draftColumns}, minmax(0, 1fr))`,
                    }}
                  >
                    {buildAnywhereBoardCells(draftSlots, draftColumns, draftMinRows).map((cell) => {
                      const isDragOrigin = placementDragState?.startSlot === cell.slotIndex
                      const isDragTarget =
                        placementDragState !== null &&
                        placementDragState.hoverSlot === cell.slotIndex &&
                        placementDragState.startSlot !== cell.slotIndex

                      if (cell.kind === 'color') {
                        return (
                          <button
                            key={`board-${cell.slotIndex}-${cell.color}`}
                            type="button"
                            data-placement-slot={cell.slotIndex}
                            data-testid={`palette-placement-slot-${cell.slotIndex}`}
                            data-color={cell.color}
                            className={`palette-board-cell color ${isDragOrigin ? 'dragging' : ''} ${isDragTarget ? 'drop-target' : ''}`}
                            style={{ backgroundColor: cell.color }}
                            title={t('floating.extra.placementColorTitle', { hex: cell.color.toUpperCase() })}
                            aria-label={t('floating.extra.placementSlotAria', {
                              slot: cell.slotIndex,
                              hex: cell.color,
                            })}
                            onPointerDown={(e) => handlePlacementPointerDown(e, cell.slotIndex)}
                            onClick={() => {
                              if (suppressBoardClickRef.current) return
                              setDraftSlots((prev) =>
                                togglePalettePlacementBox(prev, cell.slotIndex),
                              )
                            }}
                          />
                        )
                      }

                      if (cell.kind === 'gap') {
                        return (
                          <button
                            key={`board-gap-${cell.slotIndex}`}
                            type="button"
                            data-placement-slot={cell.slotIndex}
                            data-testid={`palette-placement-slot-${cell.slotIndex}`}
                            data-empty="true"
                            className={`palette-board-cell gap ${isDragTarget ? 'drop-target' : ''}`}
                            title={t('floating.extra.placementEmptyTitle', { slot: cell.slotIndex })}
                            aria-label={t('floating.extra.placementEmptyAria', { slot: cell.slotIndex })}
                            onClick={() => {
                              if (suppressBoardClickRef.current) return
                              setDraftSlots((prev) =>
                                togglePalettePlacementBox(prev, cell.slotIndex),
                              )
                            }}
                          >
                            ×
                          </button>
                        )
                      }

                      return (
                        <button
                          key={`board-pad-${cell.slotIndex}`}
                          type="button"
                          data-placement-slot={cell.slotIndex}
                          data-testid={`palette-placement-slot-${cell.slotIndex}`}
                          data-pad="true"
                          className={`palette-board-cell pad ${isDragTarget ? 'drop-target' : ''}`}
                          title={t('floating.extra.placementOpenTitle', { slot: cell.slotIndex })}
                          aria-label={t('floating.extra.placementOpenAria', { slot: cell.slotIndex })}
                          onClick={() => {
                            if (suppressBoardClickRef.current) return
                            setDraftSlots((prev) => togglePalettePlacementBox(prev, cell.slotIndex))
                          }}
                        />
                      )
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="recovery-modal-actions">
              <button
                type="button"
                className="button"
                data-testid="palette-placement-cancel"
                onClick={() => setPlacementModalOpen(false)}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="button button-accent"
                data-testid="palette-placement-apply"
                onClick={() => {
                  onApplyPlacement?.({
                    arrangement: draftArrangement,
                    columns: draftColumns,
                    layoutSlots: draftArrangement === 'anywhere' ? draftSlots : undefined,
                  })
                  setPlacementModalOpen(false)
                }}
              >
                {t('common.apply')}
              </button>
            </div>
          </div>
      </StudioModal>
      <StudioContextMenu request={contextMenu} onClose={() => setContextMenu(null)} />
    </div>
  )
}

// ==========================================
// 4. Configurable Pixquare Gesture Pad
// ==========================================

export type GestureAction =
  | 'undo'
  | 'redo'
  | 'brush'
  | 'eraser'
  | 'eyedropper'
  | 'next-frame'
  | 'prev-frame'
  | 'fit-view'

export interface GestureConfig {
  readonly left: GestureAction
  readonly right: GestureAction
  readonly up: GestureAction
  readonly down: GestureAction
}

const GESTURE_OPTIONS: Array<{ value: GestureAction; labelKey: MessageId }> = [
  { value: 'undo', labelKey: 'gesturePanel.action.undo' },
  { value: 'redo', labelKey: 'gesturePanel.action.redo' },
  { value: 'brush', labelKey: 'gesturePanel.action.brush' },
  { value: 'eraser', labelKey: 'gesturePanel.action.eraser' },
  { value: 'eyedropper', labelKey: 'gesturePanel.action.eyedropper' },
  { value: 'next-frame', labelKey: 'gesturePanel.action.nextFrame' },
  { value: 'prev-frame', labelKey: 'gesturePanel.action.prevFrame' },
  { value: 'fit-view', labelKey: 'gesturePanel.action.fitView' },
]

interface GesturePadPanelProps {
  readonly open: boolean
  readonly config: GestureConfig
  readonly width?: number
  readonly resizeHandleSide?: 'left' | 'right' | null
  readonly height?: number | null
  readonly isDockDragging?: boolean
  readonly dockDropEdge?: 'before' | 'after' | null
  readonly onDockHeaderPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void
  readonly onResizeWidth?: (width: number) => void
  readonly onCommitResizeWidth?: (width: number) => void
  readonly onResizeHeight?: (height: number | null) => void
  readonly onCommitResizeHeight?: (height: number | null) => void
  readonly onUpdateConfig: (next: GestureConfig) => void
  readonly onToggleOpen: () => void
  readonly onTriggerAction: (action: GestureAction) => void
}

export function GesturePadPanel({
  open,
  config,
  width = 148,
  resizeHandleSide = 'right',
  height = null,
  isDockDragging = false,
  dockDropEdge = null,
  onDockHeaderPointerDown,
  onResizeWidth,
  onCommitResizeWidth,
  onResizeHeight,
  onCommitResizeHeight,
  onUpdateConfig,
  onToggleOpen,
  onTriggerAction,
}: GesturePadPanelProps) {
  const t = useStudioText()
  const [infoOpen, setInfoOpen] = useState(false)
  const swipeOriginRef = useRef<Point | null>(null)
  const widthResizeRef = useRef<{ startX: number; origWidth: number; lastWidth: number } | null>(null)
  const heightResizeRef = useRef<{ startY: number; origHeight: number; lastHeight: number } | null>(null)

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    const origin = swipeOriginRef.current
    swipeOriginRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (origin === null) return
    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    if (Math.hypot(dx, dy) < 28) return
    if (Math.abs(dx) >= Math.abs(dy)) {
      onTriggerAction(dx < 0 ? config.left : config.right)
    } else {
      onTriggerAction(dy < 0 ? config.up : config.down)
    }
  }

  return (
    <div
      className={`dock-panel ${open ? 'open' : ''} ${isDockDragging ? 'dock-dragging' : ''} ${dockDropEdge === 'before' ? 'dock-drop-before' : ''} ${dockDropEdge === 'after' ? 'dock-drop-after' : ''}`}
      data-testid="gesture-pad"
      data-dock-panel="gesture"
      data-custom-height={height !== null ? String(height) : undefined}
    >
      {open && onResizeHeight !== undefined ? (
        <div
          className="panel-height-handle"
          data-testid="gesture-height-handle"
          title={t('bottomDock.dragResizePanelHeight')}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            e.stopPropagation()
            const rectH =
              e.currentTarget.closest('.dock-panel')?.getBoundingClientRect().height ?? 148
            const baseH = height ?? Math.round(rectH)
            heightResizeRef.current = { startY: e.clientY, origHeight: baseH, lastHeight: baseH }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (heightResizeRef.current === null) return
            const nextH = clampSideDockHeight(
              heightResizeRef.current.origHeight + (heightResizeRef.current.startY - e.clientY),
            )
            heightResizeRef.current.lastHeight = nextH
            onResizeHeight(nextH)
          }}
          onPointerUp={(e) => {
            if (heightResizeRef.current !== null) {
              onCommitResizeHeight?.(heightResizeRef.current.lastHeight)
              heightResizeRef.current = null
            }
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={(e) => {
            heightResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onDoubleClick={(e) => {
            e.stopPropagation()
            onResizeHeight(null)
            onCommitResizeHeight?.(null)
          }}
        />
      ) : null}
      <header
        className={`dock-head ${!open ? 'dock-head-collapsed' : ''} ${onDockHeaderPointerDown ? 'dock-reorder-head' : ''}`}
        title={onDockHeaderPointerDown ? t('bottomDock.dragReorderHint') : undefined}
        onPointerDown={onDockHeaderPointerDown}
        onClick={() => {
          if (!open) onToggleOpen()
        }}
      >
        {onDockHeaderPointerDown ? (
          <span className="dock-drag-grip" aria-hidden="true">
            <Icon name="grip" />
          </span>
        ) : null}
        <span className="dock-head-title">{t('gesturePanel.title')}</span>
        {open ? (
          <button
            type="button"
            className={`mini-button ${infoOpen ? 'active' : ''}`}
            aria-label={t('gesturePanel.configAria')}
            title={t('floating.extra.configSwipeTitle')}
            onClick={(e) => {
              e.stopPropagation()
              setInfoOpen((v) => !v)
            }}
          >
            <Icon name="info" />
          </button>
        ) : null}
        <button
          type="button"
          className="mini-button"
          aria-label={t('gesturePanel.collapseAria')}
          aria-expanded={open}
          title={open ? t('gesturePanel.collapseAria') : t('floating.extra.expandGestureTitle')}
          onClick={(e) => {
            e.stopPropagation()
            onToggleOpen()
          }}
        >
          <Icon name="chevron" />
        </button>
      </header>
      {open ? (
        infoOpen ? (
          <div className="gesture-config">
            {(['left', 'right', 'up', 'down'] as const).map((dir) => (
              <label key={dir}>
                <span>{t(`gesturePanel.${dir}` as MessageId)}</span>
                <select
                  value={config[dir]}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, [dir]: e.target.value as GestureAction })
                  }
                >
                  {GESTURE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {t(opt.labelKey)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        ) : (
          <div
            className="gesture-surface"
            onPointerDown={(event) => {
              if (event.pointerType === 'mouse' && event.button !== 0) return
              swipeOriginRef.current = { x: event.clientX, y: event.clientY }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerUp={handlePointerUp}
            onPointerCancel={(event) => {
              swipeOriginRef.current = null
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId)
              }
            }}
          >
            {t('gesturePanel.swipeMe')}
          </div>
        )
      ) : null}
      {open && onResizeWidth !== undefined && resizeHandleSide !== null ? (
        <div
          className={`panel-width-handle ${resizeHandleSide === 'left' ? 'panel-width-handle-left' : ''}`}
          title={t('floating.extra.dragResizeGestureTitle')}
          onDoubleClick={(e) => {
            e.stopPropagation()
            onResizeWidth(DEFAULT_GESTURE_WIDTH)
            onCommitResizeWidth?.(DEFAULT_GESTURE_WIDTH)
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            e.stopPropagation()
            widthResizeRef.current = { startX: e.clientX, origWidth: width, lastWidth: width }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (widthResizeRef.current === null) return
            const delta =
              resizeHandleSide === 'left'
                ? widthResizeRef.current.startX - e.clientX
                : e.clientX - widthResizeRef.current.startX
            const nextWidth = clampBottomDockWidth('gesture', widthResizeRef.current.origWidth + delta)
            widthResizeRef.current.lastWidth = nextWidth
            onResizeWidth(nextWidth)
          }}
          onPointerUp={(e) => {
            if (widthResizeRef.current !== null) {
              onCommitResizeWidth?.(widthResizeRef.current.lastWidth)
              widthResizeRef.current = null
            }
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={(e) => {
            widthResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
        />
      ) : null}
    </div>
  )
}

// ==========================================
// 5. Pixquare Symmetry Panel (matches symetrytool.webp)
// ==========================================

interface SymmetryPanelProps {
  readonly open: boolean
  readonly groups: readonly SymmetryGroup[]
  readonly selectedGroupId: number
  readonly canvasWidth: number
  readonly canvasHeight: number
  readonly onSelectGroup: (id: number) => void
  readonly onUpdateGroup: (id: number, patch: Partial<SymmetryGroup>) => void
  readonly onAddGroup: () => void
  readonly onRemoveGroup: (id: number) => void
  readonly onClose: () => void
}

export function SymmetryPanel({
  open,
  groups,
  selectedGroupId,
  canvasWidth,
  canvasHeight,
  onSelectGroup,
  onUpdateGroup,
  onAddGroup,
  onRemoveGroup,
  onClose,
}: SymmetryPanelProps) {
  const t = useStudioText()
  const [panelWidth, setPanelWidth] = useState(268)
  const symResizeRef = useRef<{ startX: number; origWidth: number } | null>(null)
  if (!open) return null
  const selected = groups.find((g) => g.id === selectedGroupId) ?? groups[0]
  if (selected === undefined) return null

  return (
    <section
      className="symmetry-panel"
      data-testid="symmetry-panel"
      style={{ '--sym-panel-width': `${panelWidth}px` } as CSSProperties}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>{t('symmetryPanel.title')}</span>
        <button
          type="button"
          className="mini-button"
          title={t('symmetryPanel.hideAria')}
          aria-label={t('symmetryPanel.hideAria')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <ul className="symmetry-list">
        {groups.map((group) => (
          <li key={group.id}>
            <div
              className={`symmetry-card ${group.id === selected.id ? 'active' : ''}`}
              onClick={() => onSelectGroup(group.id)}
            >
              <div className="symmetry-card-top">
                <input
                  type="checkbox"
                  checked={group.enabled}
                  aria-label={t('floating.extra.enableSymAria', { id: group.id })}
                  onChange={(event) =>
                    onUpdateGroup(group.id, { enabled: event.target.checked })
                  }
                />
                <span className="symmetry-coords tabular">
                  (x: {group.centerX.toFixed(1)}, y: {group.centerY.toFixed(1)}) | {group.angle}°
                </span>
                <StudioColorField
                  label={t('floating.extra.symColorAria', { id: group.id })}
                  value={group.color}
                  onChange={(color) => onUpdateGroup(group.id, { color })}
                />
              </div>
              <div className="symmetry-card-bottom">
                <div className="stepper">
                  <button
                    type="button"
                    title={t('floating.extra.decSymLinesAria')}
                    aria-label={t('floating.extra.decSymLinesAria')}
                    onClick={() =>
                      onUpdateGroup(group.id, { count: Math.max(1, group.count - 1) })
                    }
                  >
                    -
                  </button>
                  <span className="tabular">{group.count}</span>
                  <button
                    type="button"
                    title={t('floating.extra.incSymLinesAria')}
                    aria-label={t('floating.extra.incSymLinesAria')}
                    onClick={() =>
                      onUpdateGroup(group.id, { count: Math.min(16, group.count + 1) })
                    }
                  >
                    +
                  </button>
                </div>
                <select
                  aria-label={t('floating.extra.symModeAria')}
                  value={group.mode}
                  onChange={(e) =>
                    onUpdateGroup(group.id, {
                      mode: e.target.value === 'rotate' ? 'rotate' : 'mirror',
                    })
                  }
                >
                  <option value="mirror">{t('symmetryPanel.mirror')}</option>
                  <option value="rotate">{t('symmetryPanel.rotate')}</option>
                </select>
                <NumericInput
                  className="angle-input"
                  integer={false}
                  aria-label={t('floating.extra.symAngleAria')}
                  value={group.angle}
                  onCommit={(angle) => onUpdateGroup(group.id, { angle })}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="layer-actions">
        <button
          type="button"
          className="button button-subtle"
          onClick={() =>
            onUpdateGroup(selected.id, {
              angle: 0,
              centerX: canvasWidth / 2,
              centerY: canvasHeight / 2,
            })
          }
        >
          {t('common.reset')}
        </button>
        <button type="button" className="button" onClick={() => onRemoveGroup(selected.id)}>
          {t('symmetryPanel.removeBtn')}
        </button>
        <button type="button" className="button button-accent" onClick={onAddGroup}>
          {t('refPanel.add')}
        </button>
        <span
          className="resize-corner"
          title={t('floating.extra.dragResizeSymTitle')}
          onDoubleClick={(e) => {
            e.stopPropagation()
            setPanelWidth(268)
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            e.stopPropagation()
            symResizeRef.current = { startX: e.clientX, origWidth: panelWidth }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (symResizeRef.current === null) return
            setPanelWidth(
              Math.max(220, Math.min(400, symResizeRef.current.origWidth + e.clientX - symResizeRef.current.startX)),
            )
          }}
          onPointerUp={(e) => {
            symResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={(e) => {
            symResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
        >
          <Icon name="resize" />
        </span>
      </div>
    </section>
  )
}
