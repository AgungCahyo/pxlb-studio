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

export interface PerspectiveGuidePoint {
  readonly id: string
  readonly x: number
  readonly y: number
}

export interface PerspectiveGuideOptions {
  readonly enabled: boolean
  readonly lineCount: number
  readonly color: string
  readonly points: readonly PerspectiveGuidePoint[]
}

export interface DrawCanvasOptions {
  readonly showPixelGrid?: boolean
  readonly gridThreshold?: number
  readonly tiledMode?: boolean
  readonly checkerLight?: boolean
  readonly tileGrid?: { readonly tileWidth: number; readonly tileHeight: number } | null
  readonly customGrid?: CustomGridOptions | null
  readonly isometricGrid?: IsometricGridOptions | null
  readonly perspectiveGuides?: PerspectiveGuideOptions | null
  readonly guides?: readonly { readonly orientation: 'horizontal' | 'vertical'; readonly position: number }[]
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
  canvas.style.width = `${displayWidth}px`
  canvas.style.height = `${displayHeight}px`

  const context = canvas.getContext('2d')
  if (context === null) throw new Error('Canvas 2D context is unavailable')
  context.setTransform(backing.scaleX, 0, 0, backing.scaleY, 0, 0)
  context.imageSmoothingEnabled = false
  context.clearRect(0, 0, displayWidth, displayHeight)

  const square = Math.max(4, Math.min(12, Math.round(zoom >= 6 ? zoom : 8)))
  const evenColor = options.checkerLight ? '#dcdde0' : '#22262e'
  const oddColor = options.checkerLight ? '#c5c7cc' : '#171a1f'
  const pattern = getCheckerPattern(context, square, evenColor, oddColor)
  if (pattern !== null) {
    context.fillStyle = pattern
    context.fillRect(0, 0, displayWidth, displayHeight)
  } else {
    for (let y = 0; y < displayHeight; y += square) {
      for (let x = 0; x < displayWidth; x += square) {
        const even = ((x / square) | 0) % 2 === ((y / square) | 0) % 2
        context.fillStyle = even ? evenColor : oddColor
        context.fillRect(x, y, Math.min(square, displayWidth - x), Math.min(square, displayHeight - y))
      }
    }
  }

  const { canvas: source, context: sourceContext } = getSourceCanvas(width, height)
  sourceContext.putImageData(toImageData(pixels, width, height), 0, 0)

  if (options.tiledMode) {
    const tileW = displayWidth / 3
    const tileH = displayHeight / 3
    for (let ty = 0; ty < 3; ty += 1) {
      for (let tx = 0; tx < 3; tx += 1) {
        context.globalAlpha = tx === 1 && ty === 1 ? 1 : 0.48
        context.drawImage(source, tx * tileW, ty * tileH, tileW, tileH)
      }
    }
    context.globalAlpha = 1
    context.strokeStyle = 'rgba(255, 107, 69, 0.7)'
    context.lineWidth = 1
    context.strokeRect(tileW + 0.5, tileH + 0.5, tileW - 1, tileH - 1)
  } else {
    context.drawImage(source, 0, 0, displayWidth, displayHeight)
  }

  const threshold = options.gridThreshold ?? 6
  if (options.showPixelGrid && !options.tiledMode && zoom >= threshold) {
    context.strokeStyle = 'rgba(130, 145, 165, 0.28)'
    context.lineWidth = 1
    context.beginPath()
    for (let x = 1; x < width; x += 1) {
      const px = x * zoom + 0.5
      context.moveTo(px, 0)
      context.lineTo(px, displayHeight)
    }
    for (let y = 1; y < height; y += 1) {
      const py = y * zoom + 0.5
      context.moveTo(0, py)
      context.lineTo(displayWidth, py)
    }
    context.stroke()
  }

  if (options.customGrid?.enabled && !options.tiledMode) {
    const gw = Math.max(1, Math.round(options.customGrid.width))
    const gh = Math.max(1, Math.round(options.customGrid.height))
    const ox = ((Math.round(options.customGrid.offsetX) % gw) + gw) % gw
    const oy = ((Math.round(options.customGrid.offsetY) % gh) + gh) % gh
    context.save()
    context.strokeStyle = options.customGrid.color || 'rgba(147, 197, 253, 0.45)'
    context.lineWidth = 1
    context.beginPath()
    for (let x = ox; x < width; x += gw) {
      const px = x * zoom + 0.5
      context.moveTo(px, 0)
      context.lineTo(px, displayHeight)
    }
    for (let y = oy; y < height; y += gh) {
      const py = y * zoom + 0.5
      context.moveTo(0, py)
      context.lineTo(displayWidth, py)
    }
    context.stroke()
    context.restore()
  }

  if (options.isometricGrid?.enabled && !options.tiledMode) {
    const step = Math.max(4, Math.round(options.isometricGrid.size)) * zoom
    context.save()
    context.strokeStyle = options.isometricGrid.color || 'rgba(167, 139, 250, 0.45)'
    context.lineWidth = 1
    context.beginPath()
    const span = displayWidth + displayHeight * 2
    for (let x = -displayHeight * 2; x <= span; x += step) {
      context.moveTo(x, 0)
      context.lineTo(x + displayHeight * 2, displayHeight)
      context.moveTo(x, displayHeight)
      context.lineTo(x + displayHeight * 2, 0)
    }
    context.stroke()
    context.restore()
  }

  if (options.perspectiveGuides?.enabled && !options.tiledMode) {
    const count = Math.max(4, Math.min(36, Math.round(options.perspectiveGuides.lineCount)))
    const maxLen = Math.hypot(displayWidth, displayHeight) * 2
    context.save()
    context.strokeStyle = options.perspectiveGuides.color || 'rgba(251, 191, 36, 0.55)'
    context.lineWidth = 1
    for (const pt of options.perspectiveGuides.points) {
      const cx = pt.x * zoom
      const cy = pt.y * zoom
      context.beginPath()
      for (let i = 0; i < count; i += 1) {
        const theta = (i * Math.PI * 2) / count
        context.moveTo(cx, cy)
        context.lineTo(cx + Math.cos(theta) * maxLen, cy + Math.sin(theta) * maxLen)
      }
      context.stroke()
      context.fillStyle = options.perspectiveGuides.color || '#fbbf24'
      context.fillRect(cx - 3, cy - 3, 6, 6)
    }
    context.restore()
  }

  if (options.guides && options.guides.length > 0 && !options.tiledMode) {
    context.save()
    context.strokeStyle = 'rgba(56, 189, 248, 0.85)'
    context.lineWidth = 1
    context.setLineDash([5, 3])
    context.beginPath()
    for (const g of options.guides) {
      if (g.orientation === 'vertical') {
        const px = g.position * zoom + 0.5
        context.moveTo(px, 0)
        context.lineTo(px, displayHeight)
      } else {
        const py = g.position * zoom + 0.5
        context.moveTo(0, py)
        context.lineTo(displayWidth, py)
      }
    }
    context.stroke()
    context.restore()
  }

  if (options.tileGrid != null && !options.tiledMode) {
    const tw = Math.max(1, options.tileGrid.tileWidth)
    const th = Math.max(1, options.tileGrid.tileHeight)
    context.save()
    context.strokeStyle = 'rgba(72, 187, 255, 0.65)'
    context.lineWidth = 1
    context.setLineDash([4, 3])
    context.beginPath()
    for (let x = tw; x < width; x += tw) {
      const px = x * zoom + 0.5
      context.moveTo(px, 0)
      context.lineTo(px, displayHeight)
    }
    for (let y = th; y < height; y += th) {
      const py = y * zoom + 0.5
      context.moveTo(0, py)
      context.lineTo(displayWidth, py)
    }
    context.stroke()
    context.restore()
  }
}
