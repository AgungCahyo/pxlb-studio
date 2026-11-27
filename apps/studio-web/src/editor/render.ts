let cachedSourceCanvas: HTMLCanvasElement | null = null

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

export interface DrawCanvasOptions {
  readonly showPixelGrid?: boolean
  readonly gridThreshold?: number
  readonly tiledMode?: boolean
  readonly checkerLight?: boolean
  readonly tileGrid?: { readonly tileWidth: number; readonly tileHeight: number } | null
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
  const ratio = Math.max(1, Math.round(window.devicePixelRatio || 1))
  const displayWidth = Math.max(1, Math.round(width * zoom))
  const displayHeight = Math.max(1, Math.round(height * zoom))
  const backingWidth = Math.max(1, Math.round(displayWidth * ratio))
  const backingHeight = Math.max(1, Math.round(displayHeight * ratio))
  if (canvas.width !== backingWidth) canvas.width = backingWidth
  if (canvas.height !== backingHeight) canvas.height = backingHeight
  canvas.style.width = `${displayWidth}px`
  canvas.style.height = `${displayHeight}px`

  const context = canvas.getContext('2d')
  if (context === null) throw new Error('Canvas 2D context is unavailable')
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.imageSmoothingEnabled = false
  context.clearRect(0, 0, displayWidth, displayHeight)

  const square = Math.max(4, Math.min(12, zoom >= 6 ? zoom : 8))
  const evenColor = options.checkerLight ? '#dcdde0' : '#22262e'
  const oddColor = options.checkerLight ? '#c5c7cc' : '#171a1f'
  for (let y = 0; y < displayHeight; y += square) {
    for (let x = 0; x < displayWidth; x += square) {
      const even = ((x / square) | 0) % 2 === ((y / square) | 0) % 2
      context.fillStyle = even ? evenColor : oddColor
      context.fillRect(x, y, Math.min(square, displayWidth - x), Math.min(square, displayHeight - y))
    }
  }

  const { canvas: source, context: sourceContext } = getSourceCanvas(width, height)
  sourceContext.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)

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
