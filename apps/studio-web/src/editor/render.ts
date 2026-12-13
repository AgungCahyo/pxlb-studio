import type {
  GridConfig,
  PerspectiveGuideConfig,
  PerspectiveGuideMode,
  PerspectiveGuidePoint,
} from '@pxlb/document'
import { gridConfigFromLegacy } from './grid/gridConfig'
import { drawUnifiedGridOverlay } from './grid/gridRenderer'
import type { GridBounds } from './grid/gridGeometry'

let cachedSourceCanvas: HTMLCanvasElement | null = null
const checkerPatternCache = new Map<string, HTMLCanvasElement>()

function getCheckerPattern(
  context: CanvasRenderingContext2D,
  square: number,
  evenColor: string,
  oddColor: string,
): CanvasPattern | null {
  const key = `${square}:${evenColor}:${oddColor}`
  let tile = checkerPatternCache.get(key)
  if (tile === undefined) {
    tile = document.createElement('canvas')
    tile.width = square * 2
    tile.height = square * 2
    const tCtx = tile.getContext('2d')
    if (tCtx === null) return null
    tCtx.fillStyle = evenColor
    tCtx.fillRect(0, 0, square, square)
    tCtx.fillRect(square, square, square, square)
    tCtx.fillStyle = oddColor
    tCtx.fillRect(square, 0, square, square)
    tCtx.fillRect(0, square, square, square)
    checkerPatternCache.set(key, tile)
    if (checkerPatternCache.size > 16) {
      const oldest = checkerPatternCache.keys().next().value
      if (oldest !== undefined) checkerPatternCache.delete(oldest)
    }
  }
  return context.createPattern(tile, 'repeat')
}

function getSourceCanvas(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  if (cachedSourceCanvas === null) {
    cachedSourceCanvas = document.createElement('canvas')
  }
  if (cachedSourceCanvas.width !== width) cachedSourceCanvas.width = width
  if (cachedSourceCanvas.height !== height) cachedSourceCanvas.height = height
  const context = cachedSourceCanvas.getContext('2d')
  if (context === null) throw new Error('Canvas 2D context is unavailable')
  return { canvas: cachedSourceCanvas, context }
}

export interface CustomGridOptions {
  readonly enabled: boolean
  readonly width: number
  readonly height: number
  readonly offsetX: number
  readonly offsetY: number
  readonly color: string
}

export interface IsometricGridOptions {
  readonly enabled: boolean
  readonly size: number
  readonly color: string
}

export type { PerspectiveGuideMode, PerspectiveGuidePoint }
export type PerspectiveGuideOptions = PerspectiveGuideConfig

export interface DrawCanvasOptions {
  readonly showPixelGrid?: boolean
  readonly gridThreshold?: number
  readonly tiledMode?: boolean
  readonly checkerLight?: boolean
  readonly tileGrid?: { readonly tileWidth: number; readonly tileHeight: number } | null
  readonly gridConfig?: GridConfig | null
  readonly visibleBounds?: GridBounds | null
  readonly customGrid?: CustomGridOptions | null
  readonly isometricGrid?: IsometricGridOptions | null
  readonly perspectiveGuides?: PerspectiveGuideOptions | null
  readonly guides?: readonly { readonly orientation: 'horizontal' | 'vertical'; readonly position: number }[]
}

/**
 * Computes exact rendered display coordinates (0.5px crisp stroke centers) for
 * 1x1 document pixel grid boundaries so lines never drift on fractional zoom.
 */
export function computePixelGridLinePositions(
  docLength: number,
  displayLength: number,
  minCoord = 1,
  maxCoord = docLength - 1,
): number[] {
  if (docLength <= 1 || displayLength <= 0) return []
  const pxScale = displayLength / docLength
  const start = Math.max(1, Math.floor(minCoord))
  const end = Math.min(docLength - 1, Math.ceil(maxCoord))
  const positions: number[] = []
  for (let i = start; i <= end; i += 1) {
    positions.push(Math.round(i * pxScale) + 0.5)
  }
  return positions
}

/** Upper bounds for the canvas backing store (device pixels). */
export const MAX_BACKING_DIMENSION = 8192
export const MAX_BACKING_AREA = 4_194_304

export interface BackingStoreSize {
  readonly width: number
  readonly height: number
  readonly scaleX: number
  readonly scaleY: number
}

/**
 * Backing-store size for a canvas displayed at displayWidth x displayHeight CSS px.
 * Uses the integer device pixel ratio, but never exceeds MAX_BACKING_DIMENSION per side
 * or MAX_BACKING_AREA in total: at high zoom (doc * zoom * DPR) the uncapped size reaches
 * hundreds of MB and is re-allocated on every zoom settle / stroke redraw.
 * When capped, CSS `image-rendering: pixelated` keeps pixels crisp.
 */
export function computeBackingStoreSize(
  displayWidth: number,
  displayHeight: number,
  devicePixelRatio: number,
): BackingStoreSize {
  const dw = Math.max(1, displayWidth)
  const dh = Math.max(1, displayHeight)
  const ratio = Math.max(1, Math.round(devicePixelRatio || 1))
  const cap = Math.min(
    MAX_BACKING_DIMENSION / dw,
    MAX_BACKING_DIMENSION / dh,
    Math.sqrt(MAX_BACKING_AREA / (dw * dh)),
  )
  if (ratio <= cap) {
    const width = Math.max(1, Math.round(dw * ratio))
    const height = Math.max(1, Math.round(dh * ratio))
    return { width, height, scaleX: width / dw, scaleY: height / dh }
  }
  const width = Math.max(1, Math.floor(dw * cap))
  const height = Math.max(1, Math.floor(dh * cap))
  return { width, height, scaleX: width / dw, scaleY: height / dh }
}

function toImageData(pixels: Uint8ClampedArray, width: number, height: number): ImageData {
  if (pixels.length === width * height * 4 && pixels.buffer instanceof ArrayBuffer) {
    // Zero-copy view: putImageData only reads it, synchronously.
    return new ImageData(pixels as Uint8ClampedArray<ArrayBuffer>, width, height)
  }
  return new ImageData(new Uint8ClampedArray(pixels), width, height)
}

const renderPerspectiveRayVectorCache = new Map<number, Float64Array>()

function getRenderPerspectiveRayVectors(count: number): Float64Array {
  let cached = renderPerspectiveRayVectorCache.get(count)
  if (cached === undefined) {
    cached = new Float64Array(count * 2)
    for (let i = 0; i < count; i += 1) {
      const theta = (i * Math.PI * 2) / count
      cached[i * 2] = Math.cos(theta)
      cached[i * 2 + 1] = Math.sin(theta)
    }
    renderPerspectiveRayVectorCache.set(count, cached)
  }
  return cached
}

let cachedCheckerCanvas: HTMLCanvasElement | null = null
let cachedCheckerKey = ''

function getCachedCheckerCanvas(
  displayWidth: number,
  displayHeight: number,
  backingWidth: number,
  backingHeight: number,
  scaleX: number,
  scaleY: number,
  square: number,
  evenColor: string,
  oddColor: string,
): HTMLCanvasElement | null {
  const key = `${displayWidth}x${displayHeight}:${backingWidth}x${backingHeight}:${square}:${evenColor}:${oddColor}`
  if (cachedCheckerCanvas !== null && cachedCheckerKey === key) {
    return cachedCheckerCanvas
  }
  const canvas = cachedCheckerCanvas ?? document.createElement('canvas')
  if (canvas.width !== backingWidth) canvas.width = backingWidth
  if (canvas.height !== backingHeight) canvas.height = backingHeight
  const ctx = canvas.getContext('2d')
  if (ctx === null) return null
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0)
  ctx.clearRect(0, 0, displayWidth, displayHeight)
  const pattern = getCheckerPattern(ctx, square, evenColor, oddColor)
  if (pattern !== null) {
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, displayWidth, displayHeight)
  } else {
    for (let y = 0; y < displayHeight; y += square) {
      for (let x = 0; x < displayWidth; x += square) {
        const even = ((x / square) | 0) % 2 === ((y / square) | 0) % 2
        ctx.fillStyle = even ? evenColor : oddColor
        ctx.fillRect(x, y, Math.min(square, displayWidth - x), Math.min(square, displayHeight - y))
      }
    }
  }
  cachedCheckerCanvas = canvas
  cachedCheckerKey = key
  return canvas
}

let cachedOverlayCanvas: HTMLCanvasElement | null = null
let cachedOverlayKey = ''

function buildOverlayCacheKey(
  displayWidth: number,
  displayHeight: number,
  backingWidth: number,
  backingHeight: number,
  width: number,
  height: number,
  showPixelGridActive: boolean,
  threshold: number,
  resolvedGrid: GridConfig | null,
  options: DrawCanvasOptions,
): string {
  const bounds = options.visibleBounds
  const bKey = bounds
    ? `${bounds.minX.toFixed(2)},${bounds.minY.toFixed(2)},${bounds.maxX.toFixed(2)},${bounds.maxY.toFixed(2)}`
    : 'full'
  const g = resolvedGrid !== null && resolvedGrid.visible ? resolvedGrid : null
  const uKey = g
    ? `${g.type}|${g.cellWidth}|${g.cellHeight}|${g.spacingX}|${g.spacingY}|${g.originX}|${g.originY}|${g.offsetX}|${g.offsetY}|${g.rotationDeg}|${g.color}|${g.opacity}|${g.lineThickness}|${g.hexOrientation}|${g.triangleOrientation}|${g.isoRatio}|${g.isoShowGuides ? 1 : 0}|${g.dotSize}`
    : '0'
  const p = options.perspectiveGuides?.enabled ? options.perspectiveGuides : null
  const pKey = p
    ? `${p.mode ?? ''}|${p.lineCount}|${p.color}|${p.horizonY ?? ''}|${p.showHorizon ?? ''}|${p.points.map((pt) => `${pt.x},${pt.y}`).join(';')}`
    : '0'
  const guidesKey =
    options.guides && options.guides.length > 0
      ? options.guides.map((gd) => `${gd.orientation[0]}:${gd.position}`).join(';')
      : '0'
  const tgKey = options.tileGrid ? `${options.tileGrid.tileWidth}x${options.tileGrid.tileHeight}` : '0'
  return `${displayWidth}x${displayHeight}:${backingWidth}x${backingHeight}:${width}x${height}:${bKey}:${showPixelGridActive ? threshold : 0}:${uKey}:${pKey}:${guidesKey}:${tgKey}`
}

function drawStaticOverlays(
  context: CanvasRenderingContext2D,
  displayWidth: number,
  displayHeight: number,
  width: number,
  height: number,
  showPixelGridActive: boolean,
  threshold: number,
  resolvedGrid: GridConfig | null,
  options: DrawCanvasOptions,
): void {
  const pxScaleX = displayWidth / Math.max(1, width)
  const pxScaleY = displayHeight / Math.max(1, height)

  if (showPixelGridActive) {
    const cull = options.visibleBounds
    const xStart = Math.max(1, cull ? Math.floor(cull.minX) : 1)
    const xEnd = Math.min(width - 1, cull ? Math.ceil(cull.maxX) : width - 1)
    const yStart = Math.max(1, cull ? Math.floor(cull.minY) : 1)
    const yEnd = Math.min(height - 1, cull ? Math.ceil(cull.maxY) : height - 1)
    const xLines = computePixelGridLinePositions(width, displayWidth, xStart, xEnd)
    const yLines = computePixelGridLinePositions(height, displayHeight, yStart, yEnd)
    const spanY0 = Math.round(Math.max(0, yStart - 1) * pxScaleY)
    const spanY1 = Math.min(displayHeight, Math.round(Math.min(height, yEnd + 1) * pxScaleY))
    const spanX0 = Math.round(Math.max(0, xStart - 1) * pxScaleX)
    const spanX1 = Math.min(displayWidth, Math.round(Math.min(width, xEnd + 1) * pxScaleX))
    const pixelAlpha = Math.min(
      0.34,
      0.2 + ((Math.min(pxScaleX, pxScaleY) - threshold) / (threshold * 2)) * 0.14,
    )
    context.save()
    context.strokeStyle = `rgba(130, 145, 165, ${pixelAlpha.toFixed(3)})`
    context.lineWidth = 1
    context.beginPath()
    for (const px of xLines) {
      context.moveTo(px, spanY0)
      context.lineTo(px, spanY1)
    }
    for (const py of yLines) {
      context.moveTo(spanX0, py)
      context.lineTo(spanX1, py)
    }
    context.stroke()
    context.restore()
  }

  if (resolvedGrid !== null && resolvedGrid.visible) {
    drawUnifiedGridOverlay(context, resolvedGrid, {
      docWidth: width,
      docHeight: height,
      zoom: pxScaleX,
      originScreenX: 0,
      originScreenY: 0,
      ...(options.visibleBounds ? { visibleBounds: options.visibleBounds } : {}),
      clipToDocument: true,
      showOriginMarker: true,
    })
  }

  if (options.perspectiveGuides?.enabled) {
    const persp = options.perspectiveGuides
    const count = Math.max(4, Math.min(36, Math.round(persp.lineCount)))
    const maxLen = Math.hypot(displayWidth, displayHeight) * 2
    const baseColor = persp.color || '#f59e0b'
    const mode =
      persp.mode ??
      (persp.points.length <= 1 ? '1-point' : persp.points.length === 2 ? '2-point' : 'custom')
    const horizonY = persp.horizonY ?? height / 2
    const showHorizon = persp.showHorizon ?? mode !== 'custom'
    const rayVecs = getRenderPerspectiveRayVectors(count)

    context.save()
    context.beginPath()
    context.rect(0, 0, displayWidth, displayHeight)
    context.clip()

    if (showHorizon) {
      const hy = Math.round(horizonY * pxScaleY) + 0.5
      context.save()
      context.strokeStyle = baseColor
      context.globalAlpha = 0.78
      context.lineWidth = 1.25
      context.setLineDash([6, 4])
      context.beginPath()
      context.moveTo(0, hy)
      context.lineTo(displayWidth, hy)
      context.stroke()
      context.restore()
    }

    context.strokeStyle = baseColor
    context.globalAlpha = 0.52
    context.lineWidth = 1
    for (const pt of persp.points) {
      const cx = pt.x * pxScaleX
      const cy = pt.y * pxScaleY
      context.beginPath()
      for (let i = 0; i < count; i += 1) {
        context.moveTo(cx, cy)
        context.lineTo(cx + rayVecs[i * 2]! * maxLen, cy + rayVecs[i * 2 + 1]! * maxLen)
      }
      context.stroke()
      context.save()
      context.globalAlpha = 0.9
      context.fillStyle = baseColor
      context.fillRect(cx - 3, cy - 3, 6, 6)
      context.restore()
    }
    context.restore()
  }

  if (options.guides && options.guides.length > 0) {
    context.save()
    context.strokeStyle = 'rgba(56, 189, 248, 0.85)'
    context.lineWidth = 1
    context.setLineDash([5, 3])
    context.beginPath()
    for (const g of options.guides) {
      if (g.orientation === 'vertical') {
        const px = Math.round(g.position * pxScaleX) + 0.5
        context.moveTo(px, 0)
        context.lineTo(px, displayHeight)
      } else {
        const py = Math.round(g.position * pxScaleY) + 0.5
        context.moveTo(0, py)
        context.lineTo(displayWidth, py)
      }
    }
    context.stroke()
    context.restore()
  }

  if (options.tileGrid != null) {
    const tw = Math.max(1, options.tileGrid.tileWidth)
    const th = Math.max(1, options.tileGrid.tileHeight)
    context.save()
    context.strokeStyle = 'rgba(72, 187, 255, 0.65)'
    context.lineWidth = 1
    context.setLineDash([4, 3])
    context.beginPath()
    for (let x = tw; x < width; x += tw) {
      const px = Math.round(x * pxScaleX) + 0.5
      context.moveTo(px, 0)
      context.lineTo(px, displayHeight)
    }
    for (let y = th; y < height; y += th) {
      const py = Math.round(y * pxScaleY) + 0.5
      context.moveTo(0, py)
      context.lineTo(displayWidth, py)
    }
    context.stroke()
    context.restore()
  }
}

/** Browser-only display adapter. Pixel data stays owned by @pxlb/document. */
export function drawEditorCanvas(
  canvas: HTMLCanvasElement,
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  zoom: number,
  options: DrawCanvasOptions = {},
): void {
  const displayWidth = Math.max(1, Math.round(width * zoom))
  const displayHeight = Math.max(1, Math.round(height * zoom))
  const backing = computeBackingStoreSize(displayWidth, displayHeight, window.devicePixelRatio)
  const backingWidth = backing.width
  const backingHeight = backing.height
  if (canvas.width !== backingWidth) canvas.width = backingWidth
  if (canvas.height !== backingHeight) canvas.height = backingHeight
  const nextStyleW = `${displayWidth}px`
  const nextStyleH = `${displayHeight}px`
  if (canvas.style.width !== nextStyleW) canvas.style.width = nextStyleW
  if (canvas.style.height !== nextStyleH) canvas.style.height = nextStyleH

  const context = canvas.getContext('2d')
  if (context === null) throw new Error('Canvas 2D context is unavailable')
  context.setTransform(backing.scaleX, 0, 0, backing.scaleY, 0, 0)
  context.imageSmoothingEnabled = false

  const square = Math.max(4, Math.min(12, Math.round(zoom >= 6 ? zoom : 8)))
  const evenColor = options.checkerLight ? '#dcdde0' : '#22262e'
  const oddColor = options.checkerLight ? '#c5c7cc' : '#171a1f'
  const checkerCanvas = getCachedCheckerCanvas(
    displayWidth,
    displayHeight,
    backingWidth,
    backingHeight,
    backing.scaleX,
    backing.scaleY,
    square,
    evenColor,
    oddColor,
  )
  if (checkerCanvas !== null) {
    context.drawImage(checkerCanvas, 0, 0, displayWidth, displayHeight)
  } else {
    context.clearRect(0, 0, displayWidth, displayHeight)
    const pattern = getCheckerPattern(context, square, evenColor, oddColor)
    if (pattern !== null) {
      context.fillStyle = pattern
      context.fillRect(0, 0, displayWidth, displayHeight)
    }
  }

  const { canvas: source, context: sourceContext } = getSourceCanvas(width, height)
  sourceContext.putImageData(toImageData(pixels, width, height), 0, 0)

  const isTiled = Boolean(options.tiledMode)
  const overlayOffsetX = isTiled ? displayWidth / 3 : 0
  const overlayOffsetY = isTiled ? displayHeight / 3 : 0
  const overlayTargetW = isTiled ? displayWidth / 3 : displayWidth
  const overlayTargetH = isTiled ? displayHeight / 3 : displayHeight
  const overlayCanvasW = isTiled ? Math.max(1, Math.round(overlayTargetW)) : displayWidth
  const overlayCanvasH = isTiled ? Math.max(1, Math.round(overlayTargetH)) : displayHeight
  const overlayBacking = isTiled
    ? computeBackingStoreSize(overlayCanvasW, overlayCanvasH, window.devicePixelRatio)
    : backing
  const overlayOptions: DrawCanvasOptions = isTiled
    ? { ...options, visibleBounds: null }
    : options

  if (isTiled) {
    const tileW = overlayTargetW
    const tileH = overlayTargetH
    for (let ty = 0; ty < 3; ty += 1) {
      for (let tx = 0; tx < 3; tx += 1) {
        context.globalAlpha = tx === 1 && ty === 1 ? 1 : 0.48
        context.drawImage(source, tx * tileW, ty * tileH, tileW, tileH)
      }
    }
    context.globalAlpha = 1
  } else {
    context.drawImage(source, 0, 0, displayWidth, displayHeight)
  }

  const pxScaleX = overlayTargetW / Math.max(1, width)
  const pxScaleY = overlayTargetH / Math.max(1, height)
  const threshold = Math.max(3, options.gridThreshold ?? 8)
  const showPixelGridActive = Boolean(
    options.showPixelGrid && Math.min(pxScaleX, pxScaleY) >= threshold,
  )
  const resolvedGrid =
    options.gridConfig ??
    (options.customGrid?.enabled || options.isometricGrid?.enabled
      ? gridConfigFromLegacy(options.customGrid, options.isometricGrid)
      : null)
  const hasOverlay =
    showPixelGridActive ||
    Boolean(resolvedGrid !== null && resolvedGrid.visible && resolvedGrid.opacity > 0) ||
    Boolean(options.perspectiveGuides?.enabled) ||
    Boolean(options.guides && options.guides.length > 0) ||
    options.tileGrid != null

  if (hasOverlay) {
    const overlayKey = `${isTiled ? 'tiled' : 'single'}:${buildOverlayCacheKey(
      overlayCanvasW,
      overlayCanvasH,
      overlayBacking.width,
      overlayBacking.height,
      width,
      height,
      showPixelGridActive,
      threshold,
      resolvedGrid,
      overlayOptions,
    )}`
    if (cachedOverlayCanvas === null) {
      cachedOverlayCanvas = document.createElement('canvas')
    }
    const oCtx = cachedOverlayCanvas.getContext('2d')
    if (oCtx === null) {
      context.save()
      if (isTiled) {
        context.translate(overlayOffsetX, overlayOffsetY)
      }
      drawStaticOverlays(
        context,
        overlayTargetW,
        overlayTargetH,
        width,
        height,
        showPixelGridActive,
        threshold,
        resolvedGrid,
        overlayOptions,
      )
      context.restore()
    } else {
      if (cachedOverlayKey !== overlayKey) {
        if (cachedOverlayCanvas.width !== overlayBacking.width) {
          cachedOverlayCanvas.width = overlayBacking.width
        }
        if (cachedOverlayCanvas.height !== overlayBacking.height) {
          cachedOverlayCanvas.height = overlayBacking.height
        }
        oCtx.setTransform(overlayBacking.scaleX, 0, 0, overlayBacking.scaleY, 0, 0)
        oCtx.clearRect(0, 0, overlayCanvasW, overlayCanvasH)
        drawStaticOverlays(
          oCtx,
          overlayCanvasW,
          overlayCanvasH,
          width,
          height,
          showPixelGridActive,
          threshold,
          resolvedGrid,
          overlayOptions,
        )
        cachedOverlayKey = overlayKey
      }

      context.drawImage(
        cachedOverlayCanvas,
        overlayOffsetX,
        overlayOffsetY,
        overlayTargetW,
        overlayTargetH,
      )
    }
  }

  if (isTiled) {
    context.strokeStyle = 'rgba(255, 107, 69, 0.7)'
    context.lineWidth = 1
    context.strokeRect(
      overlayOffsetX + 0.5,
      overlayOffsetY + 0.5,
      overlayTargetW - 1,
      overlayTargetH - 1,
    )
  }
}
