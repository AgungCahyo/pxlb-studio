import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type MutableRefObject,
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
import { DEFAULT_GRID_CONFIG, decodeTilePixelMask } from '@pxlb/document'
import { parseGridColorToRgba } from '../../grid/gridConfig'
import type { DecodedSourceRgba } from '../../tilemap/tileBitmapCache'
import type { AtlasRect } from '../../tilemap/atlasSlicer'
import { computeBackingStoreSize } from '../../render'
import { hexToRgb } from '../../model'
import {
  fitContentView,
  useContentZoomGestures,
  zoomContentTowardPointer,
} from '../../canvas/canvasZoom'
import { clampSlicingRule } from '../../tilemap/tilemapEngine'
import { isContextMenuKeyEvent } from '../../contextMenu/contextMenuTypes'

export type SourceCanvasInteractionMode =
  | 'select'
  | 'region-edit'
  | 'draw-rect'
  | 'lasso'
  | 'magic-pick'
  | 'eyedropper'

type ResizeHandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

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
  readonly pinchingRef: { readonly current: boolean }
  readonly gestureStartHandlerRef: MutableRefObject<(() => void) | null>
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
  const gestureStartHandlerRef = useRef<(() => void) | null>(null)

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
    onGestureStart: () => {
      gestureStartHandlerRef.current?.()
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
    pinchingRef,
    gestureStartHandlerRef,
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
  readonly showSlicingGrid?: boolean
  readonly interactionMode?: SourceCanvasInteractionMode
  readonly transparentColorOverride?: string | null | undefined
  readonly colorTolerance?: number
  readonly canvasTestId: string
  readonly viewportClassName?: string
  readonly emptyMessage: string
  readonly onSelectTileId?: (tileId: Id, shiftKey: boolean) => void
  readonly onUpdateTileRect?: (tileId: Id, rect: AtlasRect) => void
  readonly onCreateTileRect?: (rect: AtlasRect) => void
  readonly onCreateLasso?: (points: readonly { readonly x: number; readonly y: number }[]) => void
  readonly onMagicPickAtPoint?: (sourceX: number, sourceY: number) => void
  readonly onPickColorAtPoint?: (sourceX: number, sourceY: number) => void
  readonly onDeleteSelectedTiles?: () => void
  readonly onCanvasContextMenu?: (
    event: ReactMouseEvent<HTMLCanvasElement>,
    hitTile: TilesetTileDefinition | null,
  ) => void
  readonly onCanvasContextKey?: (
    event: ReactKeyboardEvent<HTMLDivElement>,
    hitTile: TilesetTileDefinition | null,
  ) => void
}

function fillHorizontalMaskRuns(
  ctx: CanvasRenderingContext2D,
  mask: Uint8Array,
  w: number,
  h: number,
  ox: number,
  oy: number,
  zoom: number,
): void {
  for (let y = 0; y < h; y += 1) {
    let runStart = -1
    for (let x = 0; x <= w; x += 1) {
      const active = x < w && (mask[y * w + x] ?? 0) === 1
      if (active && runStart < 0) {
        runStart = x
      } else if (!active && runStart >= 0) {
        const px = Math.round(ox + runStart * zoom)
        const py = Math.round(oy + y * zoom)
        const px2 = Math.round(ox + x * zoom)
        const py2 = Math.round(oy + (y + 1) * zoom)
        ctx.fillRect(px, py, Math.max(1, px2 - px), Math.max(1, py2 - py))
        runStart = -1
      }
    }
  }
}

function traceMaskContourEdges(
  ctx: CanvasRenderingContext2D,
  mask: Uint8Array,
  w: number,
  h: number,
  ox: number,
  oy: number,
  zoom: number,
): void {
  ctx.beginPath()
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if ((mask[y * w + x] ?? 0) !== 1) continue
      const x0 = Math.round(ox + x * zoom) + 0.5
      const y0 = Math.round(oy + y * zoom) + 0.5
      const x1 = Math.round(ox + (x + 1) * zoom) + 0.5
      const y1 = Math.round(oy + (y + 1) * zoom) + 0.5
      if (y === 0 || (mask[(y - 1) * w + x] ?? 0) !== 1) {
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y0)
      }
      if (y === h - 1 || (mask[(y + 1) * w + x] ?? 0) !== 1) {
        ctx.moveTo(x0, y1)
        ctx.lineTo(x1, y1)
      }
      if (x === 0 || (mask[y * w + (x - 1)] ?? 0) !== 1) {
        ctx.moveTo(x0, y0)
        ctx.lineTo(x0, y1)
      }
      if (x === w - 1 || (mask[y * w + (x + 1)] ?? 0) !== 1) {
        ctx.moveTo(x1, y0)
        ctx.lineTo(x1, y1)
      }
    }
  }
  ctx.stroke()
}

function getHandlePositions(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): ReadonlyArray<{ readonly id: ResizeHandleId; readonly cx: number; readonly cy: number }> {
  const mx = rx + rw / 2
  const my = ry + rh / 2
  return [
    { id: 'nw', cx: rx, cy: ry },
    { id: 'n', cx: mx, cy: ry },
    { id: 'ne', cx: rx + rw, cy: ry },
    { id: 'e', cx: rx + rw, cy: my },
    { id: 'se', cx: rx + rw, cy: ry + rh },
    { id: 's', cx: mx, cy: ry + rh },
    { id: 'sw', cx: rx, cy: ry + rh },
    { id: 'w', cx: rx, cy: my },
  ]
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
  showSlicingGrid,
  interactionMode = 'select',
  transparentColorOverride,
  colorTolerance = 0,
  canvasTestId,
  viewportClassName = '',
  emptyMessage,
  onSelectTileId,
  onUpdateTileRect,
  onCreateTileRect,
  onCreateLasso,
  onMagicPickAtPoint,
  onPickColorAtPoint,
  onDeleteSelectedTiles,
  onCanvasContextMenu,
  onCanvasContextKey,
}: TilesetSourcePreviewCanvasProps) {
  const { zoom, pan, viewportRef, setPan, pinchingRef, gestureStartHandlerRef } = viewport
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const spaceDownRef = useRef(false)
  const [hoverTileId, setHoverTileId] = useState<Id | null>(null)
  const [hoverHandle, setHoverHandle] = useState<ResizeHandleId | null>(null)
  const [hoverPixel, setHoverPixel] = useState<{ readonly x: number; readonly y: number } | null>(null)
  const [isPanning, setIsPanning] = useState(false)
  const [draftEditRect, setDraftEditRect] = useState<{
    readonly tileId: Id
    readonly rect: AtlasRect
  } | null>(null)
  const [draftCreateRect, setDraftCreateRect] = useState<AtlasRect | null>(null)
  const [draftLassoPoints, setDraftLassoPoints] = useState<
    readonly { readonly x: number; readonly y: number }[] | null
  >(null)

  const dragRef = useRef<
    | {
        readonly kind: 'pan'
        readonly pointerId: number
        readonly startX: number
        readonly startY: number
        readonly basePanX: number
        readonly basePanY: number
        readonly forcePan: boolean
        readonly button: number
        moved: boolean
      }
    | {
        readonly kind: 'move-rect'
        readonly pointerId: number
        readonly tileId: Id
        readonly startSrcX: number
        readonly startSrcY: number
        readonly startClientX: number
        readonly startClientY: number
        readonly baseRect: AtlasRect
        moved: boolean
      }
    | {
        readonly kind: 'resize-rect'
        readonly pointerId: number
        readonly tileId: Id
        readonly handle: ResizeHandleId
        readonly startSrcX: number
        readonly startSrcY: number
        readonly baseRect: AtlasRect
        moved: boolean
      }
    | {
        readonly kind: 'draw-rect'
        readonly pointerId: number
        readonly anchorSrcX: number
        readonly anchorSrcY: number
        readonly startClientX: number
        readonly startClientY: number
        moved: boolean
      }
    | {
        readonly kind: 'draw-lasso'
        readonly pointerId: number
        readonly points: Array<{ readonly x: number; readonly y: number }>
        readonly startClientX: number
        readonly startClientY: number
        moved: boolean
      }
    | null
  >(null)

  const resolvedTransparentColor =
    transparentColorOverride !== undefined
      ? transparentColorOverride
      : (tileset?.transparentColor ?? null)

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
      const tol = Math.max(0, Math.min(64, Math.round(colorTolerance)))
      for (let i = 0; i < pixelsCopy.length; i += 4) {
        if (pixelsCopy[i + 3]! === 0) continue
        if (
          Math.abs(pixelsCopy[i]! - rgb.r) <= tol &&
          Math.abs(pixelsCopy[i + 1]! - rgb.g) <= tol &&
          Math.abs(pixelsCopy[i + 2]! - rgb.b) <= tol
        ) {
          pixelsCopy[i + 3] = 0
        }
      }
    }
    const imgData = offCtx.createImageData(decodedSource.width, decodedSource.height)
    imgData.data.set(pixelsCopy)
    offCtx.putImageData(imgData, 0, 0)
    return off
  }, [colorTolerance, decodedSource, resolvedTransparentColor])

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

  const effectiveShowGrid =
    showSlicingGrid !== undefined ? showSlicingGrid : (tileset?.slicingMode ?? 'grid') === 'grid'

  const primarySelectedDef = useMemo(() => {
    if (selectedTileIds.length !== 1) return null
    return displayDefs.find((d) => d.id === selectedTileIds[0]) ?? null
  }, [displayDefs, selectedTileIds])

  const clientToSourceCoords = useCallback(
    (clientX: number, clientY: number): { readonly sx: number; readonly sy: number } | null => {
      const vp = viewportRef.current
      if (!vp || !decodedSource || zoom <= 0) return null
      const rect = vp.getBoundingClientRect()
      const sx = (clientX - rect.left - pan.x) / zoom
      const sy = (clientY - rect.top - pan.y) / zoom
      return { sx, sy }
    },
    [decodedSource, pan.x, pan.y, viewportRef, zoom],
  )

  const hitTestMatchingTilesAtClient = useCallback(
    (clientX: number, clientY: number): readonly TilesetTileDefinition[] => {
      const coords = clientToSourceCoords(clientX, clientY)
      if (!coords || !decodedSource) return []
      const { sx, sy } = coords
      if (sx < 0 || sy < 0 || sx >= decodedSource.width || sy >= decodedSource.height) {
        return []
      }
      const px = Math.floor(sx)
      const py = Math.floor(sy)
      const matches: Array<{ readonly def: TilesetTileDefinition; readonly maskHit: boolean }> = []
      for (const def of displayDefs) {
        if (sx >= def.x && sx < def.x + def.width && sy >= def.y && sy < def.y + def.height) {
          let maskHit = true
          if (def.maskBase64) {
            const mask = decodeTilePixelMask(def.maskBase64, def.width, def.height)
            if (mask) {
              maskHit = (mask[(py - def.y) * def.width + (px - def.x)] ?? 0) === 1
            }
          }
          matches.push({ def, maskHit })
        }
      }
      matches.sort((a, b) => {
        if (a.maskHit !== b.maskHit) return a.maskHit ? -1 : 1
        return a.def.width * a.def.height - b.def.width * b.def.height
      })
      return matches.map((m) => m.def)
    },
    [clientToSourceCoords, decodedSource, displayDefs],
  )

  const hitTestTileAtClient = useCallback(
    (clientX: number, clientY: number): TilesetTileDefinition | null => {
      return hitTestMatchingTilesAtClient(clientX, clientY)[0] ?? null
    },
    [hitTestMatchingTilesAtClient],
  )

  const resolveClickTileWithCycle = useCallback(
    (clientX: number, clientY: number, shiftKey: boolean): TilesetTileDefinition | null => {
      const matches = hitTestMatchingTilesAtClient(clientX, clientY)
      if (matches.length === 0) return null
      if (!shiftKey && selectedTileIds.length === 1 && matches.length > 1) {
        const curIdx = matches.findIndex((m) => m.id === selectedTileIds[0])
        if (curIdx >= 0) {
          return matches[(curIdx + 1) % matches.length] ?? matches[0] ?? null
        }
      }
      return matches[0] ?? null
    },
    [hitTestMatchingTilesAtClient, selectedTileIds],
  )

  const hitTestSelectedHandle = useCallback(
    (clientX: number, clientY: number): ResizeHandleId | null => {
      if (interactionMode !== 'region-edit' || !primarySelectedDef) return null
      const vp = viewportRef.current
      if (!vp) return null
      const vpRect = vp.getBoundingClientRect()
      const cxClient = clientX - vpRect.left
      const cyClient = clientY - vpRect.top
      const activeRect =
        draftEditRect && draftEditRect.tileId === primarySelectedDef.id
          ? draftEditRect.rect
          : primarySelectedDef
      const rx = Math.round(pan.x + activeRect.x * zoom)
      const ry = Math.round(pan.y + activeRect.y * zoom)
      const rw = Math.max(4, Math.round(activeRect.width * zoom))
      const rh = Math.max(4, Math.round(activeRect.height * zoom))
      const handles = getHandlePositions(rx, ry, rw, rh)
      const hitRadius = 7
      for (const h of handles) {
        if (Math.abs(cxClient - h.cx) <= hitRadius && Math.abs(cyClient - h.cy) <= hitRadius) {
          return h.id
        }
      }
      return null
    },
    [draftEditRect, interactionMode, pan.x, pan.y, primarySelectedDef, viewportRef, zoom],
  )

  // Render original source image, checkerboard, grid or atlas boundaries, hover, selection, crosshair HUD, and active drafts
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

      // Outer source image boundary frame
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
      ctx.lineWidth = 1
      ctx.strokeRect(
        Math.round(pan.x) + 0.5,
        Math.round(pan.y) + 0.5,
        Math.max(1, Math.round(drawW) - 1),
        Math.max(1, Math.round(drawH) - 1),
      )

      const hasCustomSliceColor =
        gridConfig && gridConfig.color.toLowerCase() !== DEFAULT_GRID_CONFIG.color.toLowerCase()

      if (effectiveShowGrid) {
        const safeW = Math.max(1, effectiveRule.tileWidth)
        const safeH = Math.max(1, effectiveRule.tileHeight)
        const stepX = safeW + Math.max(0, effectiveRule.spacingX)
        const stepY = safeH + Math.max(0, effectiveRule.spacingY)
        const marginTop = Math.max(0, effectiveRule.marginTop ?? 0)
        const marginBottom = Math.max(0, effectiveRule.marginBottom ?? 0)
        const marginLeft = Math.max(0, effectiveRule.marginLeft ?? 0)
        const marginRight = Math.max(0, effectiveRule.marginRight ?? 0)
        const startX = marginLeft + Math.max(0, effectiveRule.offsetX)
        const startY = marginTop + Math.max(0, effectiveRule.offsetY)
        const limitX = decodedSource.width - marginRight
        const limitY = decodedSource.height - marginBottom

        if (marginTop > 0 || marginBottom > 0 || marginLeft > 0 || marginRight > 0) {
          ctx.save()
          ctx.fillStyle = 'rgba(15, 23, 42, 0.42)'
          const topH = Math.min(decodedSource.height, marginTop) * zoom
          const botH = Math.min(decodedSource.height - Math.min(decodedSource.height, marginTop), marginBottom) * zoom
          const midY = pan.y + topH
          const midH = Math.max(0, drawH - topH - botH)
          if (topH > 0) ctx.fillRect(pan.x, pan.y, drawW, topH)
          if (botH > 0) ctx.fillRect(pan.x, pan.y + drawH - botH, drawW, botH)
          if (midH > 0) {
            const leftW = Math.min(decodedSource.width, marginLeft) * zoom
            const rightW = Math.min(decodedSource.width - Math.min(decodedSource.width, marginLeft), marginRight) * zoom
            if (leftW > 0) ctx.fillRect(pan.x, midY, leftW, midH)
            if (rightW > 0) ctx.fillRect(pan.x + drawW - rightW, midY, rightW, midH)
          }
          ctx.restore()
        }

        ctx.strokeStyle = hasCustomSliceColor
          ? parseGridColorToRgba(gridConfig.color, Math.max(24, Math.min(85, gridConfig.opacity)))
          : 'rgba(255, 255, 255, 0.28)'
        ctx.lineWidth = 1
        for (let y = startY; y + safeH <= limitY; y += stepY) {
          for (let x = startX; x + safeW <= limitX; x += stepX) {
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
      } else {
        // Atlas mode: outline all defined object regions + pixel-mask contours where present
        ctx.save()
        const outlineStroke = hasCustomSliceColor
          ? parseGridColorToRgba(gridConfig.color, Math.max(35, Math.min(85, gridConfig.opacity)))
          : 'rgba(148, 163, 184, 0.72)'
        ctx.lineWidth = 1
        for (const def of displayDefs) {
          if (selectedTileIds.includes(def.id)) continue
          const rx = Math.round(pan.x + def.x * zoom)
          const ry = Math.round(pan.y + def.y * zoom)
          const rw = Math.max(2, Math.round(def.width * zoom))
          const rh = Math.max(2, Math.round(def.height * zoom))
          const mask = def.maskBase64
            ? decodeTilePixelMask(def.maskBase64, def.width, def.height)
            : null
          ctx.strokeStyle = mask ? 'rgba(148, 163, 184, 0.36)' : outlineStroke
          ctx.setLineDash([3, 2])
          ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1))
          if (mask) {
            ctx.setLineDash([])
            ctx.strokeStyle = outlineStroke
            traceMaskContourEdges(
              ctx,
              mask,
              def.width,
              def.height,
              pan.x + def.x * zoom,
              pan.y + def.y * zoom,
              zoom,
            )
          }
        }
        ctx.restore()
      }

      // Hover highlight
      if (hoverTileId) {
        const hoverDef = displayDefs.find((d) => d.id === hoverTileId)
        if (hoverDef && !selectedTileIds.includes(hoverDef.id)) {
          const hx = Math.round(pan.x + hoverDef.x * zoom)
          const hy = Math.round(pan.y + hoverDef.y * zoom)
          const hw = Math.max(2, Math.round(hoverDef.width * zoom))
          const hh = Math.max(2, Math.round(hoverDef.height * zoom))
          const hoverMask = hoverDef.maskBase64
            ? decodeTilePixelMask(hoverDef.maskBase64, hoverDef.width, hoverDef.height)
            : null
          if (hoverMask) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
            fillHorizontalMaskRuns(
              ctx,
              hoverMask,
              hoverDef.width,
              hoverDef.height,
              pan.x + hoverDef.x * zoom,
              pan.y + hoverDef.y * zoom,
              zoom,
            )
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
            ctx.lineWidth = 1
            traceMaskContourEdges(
              ctx,
              hoverMask,
              hoverDef.width,
              hoverDef.height,
              pan.x + hoverDef.x * zoom,
              pan.y + hoverDef.y * zoom,
              zoom,
            )
          } else {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
            ctx.fillRect(hx, hy, hw, hh)
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)'
            ctx.lineWidth = 1
            ctx.strokeRect(hx + 0.5, hy + 0.5, Math.max(1, hw - 1), Math.max(1, hh - 1))
          }
        }
      }

      // Highlight selected tile region(s) (or active resize/move draft)
      const selSet = new Set(selectedTileIds)
      for (const def of displayDefs) {
        if (!selSet.has(def.id)) continue
        const isDraggingBox = draftEditRect && draftEditRect.tileId === def.id
        const box = isDraggingBox ? draftEditRect.rect : def
        const rx = Math.round(pan.x + box.x * zoom)
        const ry = Math.round(pan.y + box.y * zoom)
        const rw = Math.max(3, Math.round(box.width * zoom))
        const rh = Math.max(3, Math.round(box.height * zoom))
        const mask =
          !isDraggingBox && def.maskBase64
            ? decodeTilePixelMask(def.maskBase64, def.width, def.height)
            : null

        if (mask) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.20)'
          fillHorizontalMaskRuns(
            ctx,
            mask,
            def.width,
            def.height,
            pan.x + box.x * zoom,
            pan.y + box.y * zoom,
            zoom,
          )
          ctx.save()
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)'
          ctx.lineWidth = 3
          traceMaskContourEdges(
            ctx,
            mask,
            def.width,
            def.height,
            pan.x + box.x * zoom,
            pan.y + box.y * zoom,
            zoom,
          )
          ctx.strokeStyle = '#38bdf8'
          ctx.lineWidth = 1.5
          traceMaskContourEdges(
            ctx,
            mask,
            def.width,
            def.height,
            pan.x + box.x * zoom,
            pan.y + box.y * zoom,
            zoom,
          )
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)'
          ctx.lineWidth = 1
          ctx.setLineDash([4, 3])
          ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1))
          ctx.restore()
        } else {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.10)'
          ctx.fillRect(rx, ry, rw, rh)
          if (rw >= 6 && rh >= 6) {
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)'
            ctx.lineWidth = 1
            ctx.strokeRect(rx + 2.5, ry + 2.5, rw - 5, rh - 5)
          }
          ctx.strokeStyle = '#38bdf8'
          ctx.lineWidth = 2
          ctx.strokeRect(rx + 1, ry + 1, Math.max(1, rw - 2), Math.max(1, rh - 2))
        }

        // Draw 8 resize handles + compact size tag in region-edit mode
        if (interactionMode === 'region-edit' && selectedTileIds.length === 1) {
          const handles = getHandlePositions(rx, ry, rw, rh)
          for (const h of handles) {
            ctx.fillStyle = hoverHandle === h.id ? '#f59e0b' : '#ffffff'
            ctx.strokeStyle = '#0f172a'
            ctx.lineWidth = 1
            ctx.fillRect(Math.round(h.cx - 3), Math.round(h.cy - 3), 6, 6)
            ctx.strokeRect(Math.round(h.cx - 3) + 0.5, Math.round(h.cy - 3) + 0.5, 5, 5)
          }
          if (rw >= 24) {
            const label = `${box.width}×${box.height}`
            ctx.font = '600 10px ui-monospace, monospace'
            const tw = ctx.measureText(label).width + 6
            const lx = Math.max(2, Math.min(cssW - tw - 2, rx))
            const ly = ry > 16 ? ry - 15 : ry + rh + 3
            ctx.fillStyle = 'rgba(15, 23, 42, 0.86)'
            ctx.fillRect(lx, ly, tw, 13)
            ctx.fillStyle = '#e2e8f0'
            ctx.fillText(label, lx + 3, ly + 10)
          }
        }
      }

      // Live Draw Box draft preview
      if (draftCreateRect) {
        const dx = Math.round(pan.x + draftCreateRect.x * zoom)
        const dy = Math.round(pan.y + draftCreateRect.y * zoom)
        const dw = Math.max(2, Math.round(draftCreateRect.width * zoom))
        const dh = Math.max(2, Math.round(draftCreateRect.height * zoom))
        ctx.save()
        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)'
        ctx.fillRect(dx, dy, dw, dh)
        ctx.strokeStyle = '#f59e0b'
        ctx.lineWidth = 1.5
        ctx.setLineDash([4, 3])
        ctx.strokeRect(dx + 0.5, dy + 0.5, Math.max(1, dw - 1), Math.max(1, dh - 1))
        ctx.setLineDash([])
        const label = `${draftCreateRect.x},${draftCreateRect.y} · ${draftCreateRect.width}×${draftCreateRect.height}`
        ctx.font = '600 10px ui-monospace, monospace'
        const tw = ctx.measureText(label).width + 6
        const lx = Math.max(2, Math.min(cssW - tw - 2, dx))
        const ly = dy > 16 ? dy - 15 : dy + dh + 3
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'
        ctx.fillRect(lx, ly, tw, 13)
        ctx.fillStyle = '#fde68a'
        ctx.fillText(label, lx + 3, ly + 10)
        ctx.restore()
      }

      // Live Lasso polygon preview
      if (draftLassoPoints && draftLassoPoints.length > 0) {
        ctx.save()
        ctx.beginPath()
        for (let i = 0; i < draftLassoPoints.length; i += 1) {
          const pt = draftLassoPoints[i]!
          const px = pan.x + (pt.x + 0.5) * zoom
          const py = pan.y + (pt.y + 0.5) * zoom
          if (i === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        if (draftLassoPoints.length >= 3) {
          ctx.closePath()
          ctx.fillStyle = 'rgba(245, 158, 11, 0.18)'
          ctx.fill('evenodd')
        }
        ctx.strokeStyle = '#f59e0b'
        ctx.lineWidth = 1.5
        ctx.setLineDash([4, 3])
        ctx.stroke()
        ctx.restore()
      }

      // Pixel crosshair guide & coordinate readout for dense/touching placement accuracy
      if (
        hoverPixel &&
        !isPanning &&
        (interactionMode === 'draw-rect' ||
          interactionMode === 'lasso' ||
          interactionMode === 'magic-pick' ||
          interactionMode === 'eyedropper')
      ) {
        const pxScreenX = Math.round(pan.x + (hoverPixel.x + 0.5) * zoom)
        const pxScreenY = Math.round(pan.y + (hoverPixel.y + 0.5) * zoom)
        ctx.save()
        ctx.strokeStyle =
          interactionMode === 'eyedropper'
            ? 'rgba(56, 189, 248, 0.65)'
            : 'rgba(245, 158, 11, 0.45)'
        ctx.lineWidth = 1
        ctx.setLineDash([2, 2])
        ctx.beginPath()
        ctx.moveTo(Math.round(pan.x), pxScreenY + 0.5)
        ctx.lineTo(Math.round(pan.x + drawW), pxScreenY + 0.5)
        ctx.moveTo(pxScreenX + 0.5, Math.round(pan.y))
        ctx.lineTo(pxScreenX + 0.5, Math.round(pan.y + drawH))
        ctx.stroke()
        ctx.setLineDash([])

        if (!draftCreateRect && !draftLassoPoints) {
          const coordText = `${hoverPixel.x}, ${hoverPixel.y}`
          ctx.font = '600 10px ui-monospace, monospace'
          const tw = ctx.measureText(coordText).width + 8
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'
          ctx.fillRect(6, Math.max(4, cssH - 19), tw, 14)
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)'
          ctx.strokeRect(6.5, Math.max(4, cssH - 19) + 0.5, tw - 1, 13)
          ctx.fillStyle = '#e2e8f0'
          ctx.fillText(coordText, 10, Math.max(14, cssH - 9))
        }
        ctx.restore()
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
    draftCreateRect,
    draftEditRect,
    draftLassoPoints,
    effectiveRule.marginBottom,
    effectiveRule.marginLeft,
    effectiveRule.marginRight,
    effectiveRule.marginTop,
    effectiveRule.offsetX,
    effectiveRule.offsetY,
    effectiveRule.spacingX,
    effectiveRule.spacingY,
    effectiveRule.tileHeight,
    effectiveRule.tileWidth,
    effectiveShowGrid,
    gridConfig,
    hoverHandle,
    hoverPixel,
    hoverTileId,
    interactionMode,
    isPanning,
    offscreenSourceCanvas,
    pan,
    selectedTileIds,
    viewportRef,
    zoom,
  ])

  useEffect(() => {
    gestureStartHandlerRef.current = () => {
      dragRef.current = null
      setIsPanning(false)
      setDraftEditRect(null)
      setDraftCreateRect(null)
      setDraftLassoPoints(null)
      setHoverPixel(null)
      setHoverTileId(null)
      setHoverHandle(null)
    }
    return () => {
      gestureStartHandlerRef.current = null
    }
  }, [gestureStartHandlerRef])

  useEffect(() => {
    if (!active) {
      spaceDownRef.current = false
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      spaceDownRef.current = true
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') spaceDownRef.current = false
    }
    const onBlur = () => {
      spaceDownRef.current = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      spaceDownRef.current = false
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [active])

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pinchingRef.current) return
    viewportRef.current?.focus({ preventScroll: true })
    const forcePan = e.button === 1 || (e.button === 0 && (e.altKey || spaceDownRef.current))
    if (!forcePan && e.button !== 0) return
    if (forcePan) e.preventDefault()

    const capturePointer = () => {
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Synthetic events in tests may not support pointer capture
      }
    }

    if (!forcePan && decodedSource) {
      if (interactionMode === 'draw-rect') {
        const coords = clientToSourceCoords(e.clientX, e.clientY)
        if (coords) {
          const ax = Math.max(0, Math.min(decodedSource.width - 1, Math.floor(coords.sx)))
          const ay = Math.max(0, Math.min(decodedSource.height - 1, Math.floor(coords.sy)))
          dragRef.current = {
            kind: 'draw-rect',
            pointerId: e.pointerId,
            anchorSrcX: ax,
            anchorSrcY: ay,
            startClientX: e.clientX,
            startClientY: e.clientY,
            moved: false,
          }
          setDraftCreateRect({ x: ax, y: ay, width: 1, height: 1 })
          capturePointer()
          return
        }
      }

      if (interactionMode === 'lasso') {
        const coords = clientToSourceCoords(e.clientX, e.clientY)
        if (coords) {
          const ax = Math.max(0, Math.min(decodedSource.width - 1, Math.floor(coords.sx)))
          const ay = Math.max(0, Math.min(decodedSource.height - 1, Math.floor(coords.sy)))
          const initialPts = [{ x: ax, y: ay }]
          dragRef.current = {
            kind: 'draw-lasso',
            pointerId: e.pointerId,
            points: initialPts,
            startClientX: e.clientX,
            startClientY: e.clientY,
            moved: false,
          }
          setDraftLassoPoints(initialPts)
          capturePointer()
          return
        }
      }

      if (interactionMode === 'region-edit' && primarySelectedDef && onUpdateTileRect) {
        const handle = hitTestSelectedHandle(e.clientX, e.clientY)
        const coords = clientToSourceCoords(e.clientX, e.clientY)
        if (handle && coords) {
          dragRef.current = {
            kind: 'resize-rect',
            pointerId: e.pointerId,
            tileId: primarySelectedDef.id,
            handle,
            startSrcX: coords.sx,
            startSrcY: coords.sy,
            baseRect: {
              x: primarySelectedDef.x,
              y: primarySelectedDef.y,
              width: primarySelectedDef.width,
              height: primarySelectedDef.height,
            },
            moved: false,
          }
          capturePointer()
          return
        }
        const hit = hitTestTileAtClient(e.clientX, e.clientY)
        if (hit && hit.id === primarySelectedDef.id && coords && !e.shiftKey) {
          dragRef.current = {
            kind: 'move-rect',
            pointerId: e.pointerId,
            tileId: primarySelectedDef.id,
            startSrcX: coords.sx,
            startSrcY: coords.sy,
            startClientX: e.clientX,
            startClientY: e.clientY,
            baseRect: {
              x: primarySelectedDef.x,
              y: primarySelectedDef.y,
              width: primarySelectedDef.width,
              height: primarySelectedDef.height,
            },
            moved: false,
          }
          capturePointer()
          return
        }
      }
    }

    dragRef.current = {
      kind: 'pan',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      basePanX: pan.x,
      basePanY: pan.y,
      forcePan,
      button: e.button,
      moved: false,
    }
    capturePointer()
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pinchingRef.current) return
    if (decodedSource && e.pointerType !== 'touch') {
      const coords = clientToSourceCoords(e.clientX, e.clientY)
      if (
        coords &&
        coords.sx >= 0 &&
        coords.sy >= 0 &&
        coords.sx < decodedSource.width &&
        coords.sy < decodedSource.height
      ) {
        setHoverPixel({ x: Math.floor(coords.sx), y: Math.floor(coords.sy) })
      } else {
        setHoverPixel(null)
      }
    }

    const drag = dragRef.current
    if (drag && drag.pointerId === e.pointerId) {
      if (drag.kind === 'draw-rect' && decodedSource) {
        const coords = clientToSourceCoords(e.clientX, e.clientY)
        if (!coords) return
        if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 2) {
          drag.moved = true
        }
        const cx = Math.max(0, Math.min(decodedSource.width - 1, Math.floor(coords.sx)))
        const cy = Math.max(0, Math.min(decodedSource.height - 1, Math.floor(coords.sy)))
        const x0 = Math.min(drag.anchorSrcX, cx)
        const y0 = Math.min(drag.anchorSrcY, cy)
        const x1 = Math.max(drag.anchorSrcX, cx)
        const y1 = Math.max(drag.anchorSrcY, cy)
        setDraftCreateRect({
          x: x0,
          y: y0,
          width: Math.max(1, x1 - x0 + 1),
          height: Math.max(1, y1 - y0 + 1),
        })
        return
      }

      if (drag.kind === 'draw-lasso' && decodedSource) {
        const coords = clientToSourceCoords(e.clientX, e.clientY)
        if (!coords) return
        if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 2) {
          drag.moved = true
        }
        const cx = Math.max(0, Math.min(decodedSource.width - 1, Math.floor(coords.sx)))
        const cy = Math.max(0, Math.min(decodedSource.height - 1, Math.floor(coords.sy)))
        const last = drag.points[drag.points.length - 1]
        if (!last || last.x !== cx || last.y !== cy) {
          drag.points.push({ x: cx, y: cy })
          setDraftLassoPoints([...drag.points])
        }
        return
      }

      if (drag.kind === 'move-rect' && decodedSource) {
        const coords = clientToSourceCoords(e.clientX, e.clientY)
        if (!coords) return
        if (
          !drag.moved &&
          Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 3
        ) {
          drag.moved = true
        }
        if (drag.moved) {
          const dx = Math.round(coords.sx - drag.startSrcX)
          const dy = Math.round(coords.sy - drag.startSrcY)
          const maxX = Math.max(0, decodedSource.width - drag.baseRect.width)
          const maxY = Math.max(0, decodedSource.height - drag.baseRect.height)
          const nx = Math.max(0, Math.min(maxX, drag.baseRect.x + dx))
          const ny = Math.max(0, Math.min(maxY, drag.baseRect.y + dy))
          setDraftEditRect({
            tileId: drag.tileId,
            rect: {
              x: nx,
              y: ny,
              width: drag.baseRect.width,
              height: drag.baseRect.height,
            },
          })
        }
        return
      }

      if (drag.kind === 'resize-rect' && decodedSource) {
        const coords = clientToSourceCoords(e.clientX, e.clientY)
        if (!coords) return
        drag.moved = true
        const dx = Math.round(coords.sx - drag.startSrcX)
        const dy = Math.round(coords.sy - drag.startSrcY)
        let left = drag.baseRect.x
        let top = drag.baseRect.y
        let right = drag.baseRect.x + drag.baseRect.width
        let bottom = drag.baseRect.y + drag.baseRect.height

        if (drag.handle.includes('w')) {
          left = Math.max(0, Math.min(right - 1, drag.baseRect.x + dx))
        }
        if (drag.handle.includes('e')) {
          right = Math.min(
            decodedSource.width,
            Math.max(left + 1, drag.baseRect.x + drag.baseRect.width + dx),
          )
        }
        if (drag.handle.includes('n')) {
          top = Math.max(0, Math.min(bottom - 1, drag.baseRect.y + dy))
        }
        if (drag.handle.includes('s')) {
          bottom = Math.min(
            decodedSource.height,
            Math.max(top + 1, drag.baseRect.y + drag.baseRect.height + dy),
          )
        }
        setDraftEditRect({
          tileId: drag.tileId,
          rect: {
            x: left,
            y: top,
            width: Math.max(1, right - left),
            height: Math.max(1, bottom - top),
          },
        })
        return
      }

      if (drag.kind === 'pan') {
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
    }

    const handle = hitTestSelectedHandle(e.clientX, e.clientY)
    setHoverHandle(handle)
    const hit = hitTestTileAtClient(e.clientX, e.clientY)
    setHoverTileId(hit?.id ?? null)
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    if (e.pointerType === 'touch') {
      setHoverPixel(null)
      setHoverTileId(null)
      setHoverHandle(null)
    }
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

    if (drag.kind === 'draw-rect') {
      const committedRect = draftCreateRect
      setDraftCreateRect(null)
      if (
        !cancelled &&
        !pinchingRef.current &&
        committedRect &&
        (drag.moved || committedRect.width > 1 || committedRect.height > 1) &&
        onCreateTileRect
      ) {
        onCreateTileRect(committedRect)
      }
      return
    }

    if (drag.kind === 'draw-lasso') {
      const pts = [...drag.points]
      setDraftLassoPoints(null)
      if (!cancelled && !pinchingRef.current && (drag.moved || pts.length >= 2) && onCreateLasso) {
        onCreateLasso(pts)
      }
      return
    }

    if (drag.kind === 'move-rect' || drag.kind === 'resize-rect') {
      const committed = draftEditRect
      setDraftEditRect(null)
      if (!cancelled && !pinchingRef.current && drag.moved && committed && onUpdateTileRect) {
        onUpdateTileRect(committed.tileId, committed.rect)
      } else if (!cancelled && !pinchingRef.current && !drag.moved && drag.kind === 'move-rect' && onSelectTileId) {
        const nextHit = resolveClickTileWithCycle(e.clientX, e.clientY, e.shiftKey)
        onSelectTileId(nextHit?.id ?? drag.tileId, e.shiftKey)
      }
      return
    }

    if (!cancelled && !pinchingRef.current && !drag.moved && !drag.forcePan && drag.button === 0) {
      const coords = clientToSourceCoords(e.clientX, e.clientY)
      if (interactionMode === 'eyedropper' && onPickColorAtPoint && coords && decodedSource) {
        const sx = Math.floor(coords.sx)
        const sy = Math.floor(coords.sy)
        if (sx >= 0 && sy >= 0 && sx < decodedSource.width && sy < decodedSource.height) {
          onPickColorAtPoint(sx, sy)
          return
        }
      }
      if (interactionMode === 'magic-pick' && onMagicPickAtPoint && coords && decodedSource) {
        const sx = Math.floor(coords.sx)
        const sy = Math.floor(coords.sy)
        if (sx >= 0 && sy >= 0 && sx < decodedSource.width && sy < decodedSource.height) {
          onMagicPickAtPoint(sx, sy)
          return
        }
      }
      if (onSelectTileId) {
        const hit = resolveClickTileWithCycle(e.clientX, e.clientY, e.shiftKey)
        if (hit) {
          onSelectTileId(hit.id, e.shiftKey)
        }
      }
    }
  }

  const handleViewportKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (active && onCanvasContextKey && isContextMenuKeyEvent(e)) {
      e.preventDefault()
      e.stopPropagation()
      onCanvasContextKey(e, primarySelectedDef)
      return
    }
    if (!active || !decodedSource || interactionMode === 'select') return
    if (e.key === 'Escape') {
      if (draftCreateRect || draftEditRect || draftLassoPoints || dragRef.current) {
        e.preventDefault()
        dragRef.current = null
        setDraftCreateRect(null)
        setDraftEditRect(null)
        setDraftLassoPoints(null)
      }
      return
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedTileIds.length > 0 && onDeleteSelectedTiles) {
      e.preventDefault()
      onDeleteSelectedTiles()
      return
    }
    if (!primarySelectedDef || !onUpdateTileRect) return
    let dx = 0
    let dy = 0
    if (e.key === 'ArrowLeft') dx = -1
    else if (e.key === 'ArrowRight') dx = 1
    else if (e.key === 'ArrowUp') dy = -1
    else if (e.key === 'ArrowDown') dy = 1
    else return

    e.preventDefault()
    const step = e.shiftKey ? 8 : 1
    if (e.altKey) {
      const nextW = Math.max(
        1,
        Math.min(decodedSource.width - primarySelectedDef.x, primarySelectedDef.width + dx * step),
      )
      const nextH = Math.max(
        1,
        Math.min(decodedSource.height - primarySelectedDef.y, primarySelectedDef.height + dy * step),
      )
      if (nextW !== primarySelectedDef.width || nextH !== primarySelectedDef.height) {
        onUpdateTileRect(primarySelectedDef.id, {
          x: primarySelectedDef.x,
          y: primarySelectedDef.y,
          width: nextW,
          height: nextH,
        })
      }
      return
    }
    const maxX = Math.max(0, decodedSource.width - primarySelectedDef.width)
    const maxY = Math.max(0, decodedSource.height - primarySelectedDef.height)
    const nextX = Math.max(0, Math.min(maxX, primarySelectedDef.x + dx * step))
    const nextY = Math.max(0, Math.min(maxY, primarySelectedDef.y + dy * step))
    if (nextX !== primarySelectedDef.x || nextY !== primarySelectedDef.y) {
      onUpdateTileRect(primarySelectedDef.id, {
        x: nextX,
        y: nextY,
        width: primarySelectedDef.width,
        height: primarySelectedDef.height,
      })
    }
  }

  const cursorClass =
    isPanning
      ? 'is-panning'
      : hoverHandle
        ? `has-handle-${hoverHandle}`
        : interactionMode === 'draw-rect' ||
            interactionMode === 'lasso' ||
            interactionMode === 'magic-pick' ||
            interactionMode === 'eyedropper'
          ? 'is-crosshair'
          : hoverTileId
            ? 'has-hover-tile'
            : ''

  return (
    <div
      ref={viewportRef}
      tabIndex={0}
      className={`tile-ws-sheet-viewport tile-ws-source-viewport ${viewportClassName} ${cursorClass}`}
      onKeyDown={handleViewportKeyDown}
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
          data-interaction-mode={interactionMode}
          data-selected-ids={selectedTileIds.join(',')}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => handlePointerUp(e, false)}
          onPointerCancel={(e) => handlePointerUp(e, true)}
          onPointerLeave={() => {
            setHoverTileId(null)
            setHoverHandle(null)
            setHoverPixel(null)
            setIsPanning(false)
          }}
          onContextMenu={(e) => {
            if (!onCanvasContextMenu) return
            e.preventDefault()
            e.stopPropagation()
            const hitTile = hitTestTileAtClient(e.clientX, e.clientY)
            onCanvasContextMenu(e, hitTile)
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
