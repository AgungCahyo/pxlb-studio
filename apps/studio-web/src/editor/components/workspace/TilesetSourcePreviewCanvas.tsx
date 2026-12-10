import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import type {
  GridConfig,
  Id,
  TilesetAsset,
  TilesetSlicingRule,
  TilesetTileDefinition,
} from '@pxlb/document'
import { DEFAULT_GRID_CONFIG } from '@pxlb/document'
import { parseGridColorToRgba } from '../../grid/gridConfig'
import type { DecodedSourceRgba } from '../../tilemap/tileBitmapCache'
import { computeBackingStoreSize } from '../../render'
import { hexToRgb } from '../../model'
import {
  fitContentView,
  useContentZoomGestures,
  zoomContentTowardPointer,
} from '../../canvas/canvasZoom'
import { clampSlicingRule } from '../../tilemap/tilemapEngine'

export interface SourcePreviewViewportState {
  readonly zoom: number
  readonly pan: { readonly x: number; readonly y: number }
  readonly viewportRef: RefObject<HTMLDivElement | null>
  readonly applyZoomAt: (nextZoom: number, pointer?: { x: number; y: number }) => void
  readonly fitToViewport: () => void
  readonly ensureRectVisible: (rect: {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }) => void
  readonly setPan: (nextPan: { x: number; y: number }) => void
}

export function useTilesetSourceViewport(args: {
  readonly enabled: boolean
  readonly sourceWidth: number
  readonly sourceHeight: number
  readonly fitTriggerKey: string | null
  readonly padding?: number
}): SourcePreviewViewportState {
  const { enabled, sourceWidth, sourceHeight, fitTriggerKey, padding = 16 } = args
  const [zoom, setZoom] = useState(2)
  const [pan, setPan] = useState({ x: 12, y: 12 })
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const pinchingRef = useRef(false)

  const contentWidth = Math.max(1, sourceWidth)
  const contentHeight = Math.max(1, sourceHeight)

  const applyZoomAt = useCallback(
    (nextZoom: number, pointer?: { x: number; y: number }) => {
      const vp = viewportRef.current
      const rect = vp?.getBoundingClientRect()
      const next = zoomContentTowardPointer({
        zoom,
        pan,
        contentWidth,
        contentHeight,
        pointerX: pointer?.x ?? (rect ? rect.width / 2 : 0),
        pointerY: pointer?.y ?? (rect ? rect.height / 2 : 0),
        nextZoom,
      })
      setZoom(next.zoom)
      setPan(next.pan)
    },
    [contentHeight, contentWidth, pan, zoom],
  )

  const fitToViewport = useCallback(() => {
    const vp = viewportRef.current
    if (!vp || sourceWidth <= 0 || sourceHeight <= 0) return
    const rect = vp.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const fitted = fitContentView(rect.width, rect.height, sourceWidth, sourceHeight, padding)
    setZoom(fitted.zoom)
    setPan({ x: fitted.panX, y: fitted.panY })
  }, [padding, sourceHeight, sourceWidth])

  const ensureRectVisible = useCallback(
    (target: {
      readonly x: number
      readonly y: number
      readonly width: number
      readonly height: number
    }) => {
      const vp = viewportRef.current
      if (!vp || zoom <= 0) return
      const vpRect = vp.getBoundingClientRect()
      if (vpRect.width <= 0 || vpRect.height <= 0) return
      const rx1 = pan.x + target.x * zoom
      const ry1 = pan.y + target.y * zoom
      const rx2 = rx1 + target.width * zoom
      const ry2 = ry1 + target.height * zoom
      const margin = 6
      const intersects =
        rx2 >= margin &&
        rx1 <= vpRect.width - margin &&
        ry2 >= margin &&
        ry1 <= vpRect.height - margin
      if (intersects) return
      const cx = (target.x + target.width / 2) * zoom
      const cy = (target.y + target.height / 2) * zoom
      setPan({
        x: Math.round(vpRect.width / 2 - cx),
        y: Math.round(vpRect.height / 2 - cy),
      })
    },
    [pan.x, pan.y, zoom],
  )

  useContentZoomGestures({
    viewportRef,
    enabled,
    pinchingRef,
    getState: () => ({
      zoom,
      pan,
      contentWidth,
      contentHeight,
    }),
    onChange: (next) => {
      setZoom(next.zoom)
      setPan(next.pan)
    },
  })

  useEffect(() => {
    if (!enabled || sourceWidth <= 0 || sourceHeight <= 0) return
    const id = requestAnimationFrame(() => fitToViewport())
    return () => cancelAnimationFrame(id)
    // Auto-fit cleanly when activating or switching source image
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, fitTriggerKey, sourceWidth, sourceHeight])

  return {
    zoom,
    pan,
    viewportRef,
    applyZoomAt,
    fitToViewport,
    ensureRectVisible,
    setPan,
  }
}

export interface TilesetSourcePreviewCanvasProps {
  readonly viewport: SourcePreviewViewportState
  readonly decodedSource: DecodedSourceRgba | null
  readonly tileset: TilesetAsset | null
  readonly displayDefs: readonly TilesetTileDefinition[]
  readonly selectedTileIds: readonly Id[]
  readonly checkerLight: boolean
  readonly active?: boolean
  readonly gridConfig?: GridConfig
  readonly slicingOverride?: Partial<TilesetSlicingRule>
  readonly transparentColorOverride?: string | null | undefined
  readonly canvasTestId: string
  readonly viewportClassName?: string
  readonly emptyMessage: string
  readonly onSelectTileId?: (tileId: Id, shiftKey: boolean) => void
}

export function TilesetSourcePreviewCanvas({
  viewport,
  decodedSource,
  tileset,
  displayDefs,
  selectedTileIds,
  checkerLight,
  active = true,
  gridConfig,
  slicingOverride,
  transparentColorOverride,
  canvasTestId,
  viewportClassName = '',
  emptyMessage,
  onSelectTileId,
}: TilesetSourcePreviewCanvasProps) {
  const { zoom, pan, viewportRef, setPan } = viewport
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [hoverTileId, setHoverTileId] = useState<Id | null>(null)
  const [isPanning, setIsPanning] = useState(false)
  const dragRef = useRef<{
    readonly pointerId: number
    readonly startX: number
    readonly startY: number
    readonly basePanX: number
    readonly basePanY: number
    readonly forcePan: boolean
    readonly button: number
    moved: boolean
  } | null>(null)

  const resolvedTransparentColor =
    transparentColorOverride !== undefined
      ? transparentColorOverride
      : (tileset?.transparentColor ?? null)

  // Cache offscreen image canvas per decodedSource + transparentColor for crisp 60fps zoom/pan
  const offscreenSourceCanvas = useMemo(() => {
    if (!decodedSource || typeof document === 'undefined') return null
    const off = document.createElement('canvas')
    off.width = decodedSource.width
    off.height = decodedSource.height
    const offCtx = off.getContext('2d')
    if (!offCtx) return null
    const pixelsCopy = new Uint8ClampedArray(decodedSource.pixels)
    if (resolvedTransparentColor) {
      const rgb = hexToRgb(resolvedTransparentColor)
      for (let i = 0; i < pixelsCopy.length; i += 4) {
        if (
          pixelsCopy[i + 3]! > 0 &&
          pixelsCopy[i] === rgb.r &&
          pixelsCopy[i + 1] === rgb.g &&
          pixelsCopy[i + 2] === rgb.b
        ) {
          pixelsCopy[i + 3] = 0
        }
      }
    }
    const imgData = offCtx.createImageData(decodedSource.width, decodedSource.height)
    imgData.data.set(pixelsCopy)
    offCtx.putImageData(imgData, 0, 0)
    return off
  }, [decodedSource, resolvedTransparentColor])

  const effectiveRule = useMemo(() => {
    const base = clampSlicingRule(
      tileset?.slicing,
      tileset?.tileWidth ?? 16,
      tileset?.tileHeight ?? 16,
    )
    if (!slicingOverride) return base
    return clampSlicingRule(
      { ...base, ...slicingOverride },
      slicingOverride.tileWidth ?? base.tileWidth,
      slicingOverride.tileHeight ?? base.tileHeight,
    )
  }, [slicingOverride, tileset?.slicing, tileset?.tileHeight, tileset?.tileWidth])

  // Render original source image, checkerboard, slicing grid boundaries, hover, and active selection
  useEffect(() => {
    if (!active) return
    const vp = viewportRef.current
    const canvas = canvasRef.current
    if (!vp || !canvas) return

    const draw = () => {
      const rect = vp.getBoundingClientRect()
      const cssW = Math.max(1, Math.round(rect.width))
      const cssH = Math.max(1, Math.round(rect.height))
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
      const backing = computeBackingStoreSize(cssW, cssH, dpr)
      if (canvas.width !== backing.width) canvas.width = backing.width
      if (canvas.height !== backing.height) canvas.height = backing.height

      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.save()
      ctx.setTransform(backing.scaleX, 0, 0, backing.scaleY, 0, 0)
      ctx.clearRect(0, 0, cssW, cssH)
      ctx.imageSmoothingEnabled = false

      if (!decodedSource || !offscreenSourceCanvas) {
        ctx.restore()
        return
      }

      const drawW = decodedSource.width * zoom
      const drawH = decodedSource.height * zoom
      const sq = Math.max(6, Math.min(14, Math.round(zoom * 4)))
      const colsChk = Math.ceil(drawW / sq)
      const rowsChk = Math.ceil(drawH / sq)

      ctx.save()
      ctx.beginPath()
      ctx.rect(pan.x, pan.y, drawW, drawH)
      ctx.clip()
      for (let ry = 0; ry < rowsChk; ry += 1) {
        for (let cx = 0; cx < colsChk; cx += 1) {
          ctx.fillStyle =
            (cx + ry) % 2 === 0
              ? checkerLight
                ? '#ededed'
                : '#262933'
              : checkerLight
                ? '#dadada'
                : '#1f222c'
          ctx.fillRect(pan.x + cx * sq, pan.y + ry * sq, sq, sq)
        }
      }
      ctx.drawImage(offscreenSourceCanvas, pan.x, pan.y, drawW, drawH)
      ctx.restore()

      // Outer source image boundary frame (preserves aspect ratio clarity over transparent sheets)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
      ctx.lineWidth = 1
      ctx.strokeRect(
        Math.round(pan.x) + 0.5,
        Math.round(pan.y) + 0.5,
        Math.max(1, Math.round(drawW) - 1),
        Math.max(1, Math.round(drawH) - 1),
      )

      // Slicing grid boundaries (offset + spacing aware)
      const safeW = Math.max(1, effectiveRule.tileWidth)
      const safeH = Math.max(1, effectiveRule.tileHeight)
      const stepX = safeW + Math.max(0, effectiveRule.spacingX)
      const stepY = safeH + Math.max(0, effectiveRule.spacingY)

      const hasCustomSliceColor =
        gridConfig && gridConfig.color.toLowerCase() !== DEFAULT_GRID_CONFIG.color.toLowerCase()
      ctx.strokeStyle = hasCustomSliceColor
        ? parseGridColorToRgba(gridConfig.color, Math.max(24, Math.min(85, gridConfig.opacity)))
        : 'rgba(255, 255, 255, 0.28)'
      ctx.lineWidth = 1
      for (
        let y = Math.max(0, effectiveRule.offsetY);
        y + safeH <= decodedSource.height;
        y += stepY
      ) {
        for (
          let x = Math.max(0, effectiveRule.offsetX);
          x + safeW <= decodedSource.width;
          x += stepX
        ) {
          const cellW = Math.round(safeW * zoom)
          const cellH = Math.round(safeH * zoom)
          if (cellW < 3 || cellH < 3) continue
          ctx.strokeRect(
            Math.round(pan.x + x * zoom) + 0.5,
            Math.round(pan.y + y * zoom) + 0.5,
            cellW - 1,
            cellH - 1,
          )
        }
      }

      // Outline any extracted display definitions outside/matching slicing bounds softly
      if (hoverTileId) {
        const hoverDef = displayDefs.find((d) => d.id === hoverTileId)
        if (hoverDef && !selectedTileIds.includes(hoverDef.id)) {
          const hx = Math.round(pan.x + hoverDef.x * zoom)
          const hy = Math.round(pan.y + hoverDef.y * zoom)
          const hw = Math.max(2, Math.round(hoverDef.width * zoom))
          const hh = Math.max(2, Math.round(hoverDef.height * zoom))
          ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
          ctx.fillRect(hx, hy, hw, hh)
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)'
          ctx.lineWidth = 1
          ctx.strokeRect(hx + 0.5, hy + 0.5, Math.max(1, hw - 1), Math.max(1, hh - 1))
        }
      }

      // Highlight selected tile region(s)
      const selSet = new Set(selectedTileIds)
      for (const def of displayDefs) {
        if (!selSet.has(def.id)) continue
        const rx = Math.round(pan.x + def.x * zoom)
        const ry = Math.round(pan.y + def.y * zoom)
        const rw = Math.max(3, Math.round(def.width * zoom))
        const rh = Math.max(3, Math.round(def.height * zoom))
        ctx.fillStyle = 'rgba(56, 189, 248, 0.10)'
        ctx.fillRect(rx, ry, rw, rh)
        // Dark contrast inner border + bright cyan outer highlight
        if (rw >= 6 && rh >= 6) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)'
          ctx.lineWidth = 1
          ctx.strokeRect(rx + 2.5, ry + 2.5, rw - 5, rh - 5)
        }
        ctx.strokeStyle = '#38bdf8'
        ctx.lineWidth = 2
        ctx.strokeRect(rx + 1, ry + 1, Math.max(1, rw - 2), Math.max(1, rh - 2))
      }

      ctx.restore()
    }

    draw()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => draw())
    ro.observe(vp)
    return () => ro.disconnect()
  }, [
    active,
    checkerLight,
    decodedSource,
    displayDefs,
    effectiveRule.offsetX,
    effectiveRule.offsetY,
    effectiveRule.spacingX,
    effectiveRule.spacingY,
    effectiveRule.tileHeight,
    effectiveRule.tileWidth,
    hoverTileId,
    offscreenSourceCanvas,
    pan,
    selectedTileIds,
    viewportRef,
    zoom,
  ])

  const hitTestTileAtClient = useCallback(
    (clientX: number, clientY: number): TilesetTileDefinition | null => {
      const vp = viewportRef.current
      if (!vp || !decodedSource || zoom <= 0) return null
      const rect = vp.getBoundingClientRect()
      const sx = (clientX - rect.left - pan.x) / zoom
      const sy = (clientY - rect.top - pan.y) / zoom
      if (sx < 0 || sy < 0 || sx >= decodedSource.width || sy >= decodedSource.height) {
        return null
      }
      return (
        displayDefs.find(
          (def) =>
            sx >= def.x && sx < def.x + def.width && sy >= def.y && sy < def.y + def.height,
        ) ?? null
      )
    },
    [decodedSource, displayDefs, pan.x, pan.y, viewportRef, zoom],
  )

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const forcePan = e.button === 1 || (e.button === 0 && e.altKey)
    if (!forcePan && e.button !== 0) return
    if (forcePan) e.preventDefault()

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      basePanX: pan.x,
      basePanY: pan.y,
      forcePan,
      button: e.button,
      moved: false,
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic events in tests may not support pointer capture
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    if (drag && drag.pointerId === e.pointerId) {
      const dx = e.clientX - drag.startX
      const dy = e.clientY - drag.startY
      if (!drag.moved && (drag.forcePan || Math.hypot(dx, dy) > 4)) {
        drag.moved = true
        setIsPanning(true)
      }
      if (drag.moved) {
        setPan({
          x: Math.round(drag.basePanX + dx),
          y: Math.round(drag.basePanY + dy),
        })
        return
      }
    }

    const hit = hitTestTileAtClient(e.clientX, e.clientY)
    setHoverTileId(hit?.id ?? null)
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null
    setIsPanning(false)
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore capture errors
    }
    if (!cancelled && !drag.moved && !drag.forcePan && drag.button === 0 && onSelectTileId) {
      const hit = hitTestTileAtClient(e.clientX, e.clientY)
      if (hit) {
        onSelectTileId(hit.id, e.shiftKey)
      }
    }
  }

  return (
    <div
      ref={viewportRef}
      className={`tile-ws-sheet-viewport tile-ws-source-viewport ${viewportClassName} ${
        isPanning ? 'is-panning' : hoverTileId ? 'has-hover-tile' : ''
      }`}
    >
      {decodedSource ? (
        <canvas
          ref={canvasRef}
          className="tile-ws-sheet-canvas"
          data-testid={canvasTestId}
          data-source-w={decodedSource.width}
          data-source-h={decodedSource.height}
          data-zoom={zoom}
          data-pan-x={pan.x}
          data-pan-y={pan.y}
          data-selected-ids={selectedTileIds.join(',')}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => handlePointerUp(e, false)}
          onPointerCancel={(e) => handlePointerUp(e, true)}
          onPointerLeave={() => {
            setHoverTileId(null)
            setIsPanning(false)
          }}
        />
      ) : (
        <div className="tile-ws-empty-state" data-testid={`${canvasTestId}-empty`}>
          <p className="panel-note">{emptyMessage}</p>
        </div>
      )}
    </div>
  )
}
