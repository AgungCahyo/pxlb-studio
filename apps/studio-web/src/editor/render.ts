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

/** Browser-only display adapter. Pixel data stays owned by @pxlb/document. */
export function drawEditorCanvas(
  canvas: HTMLCanvasElement,
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  zoom: number,
): void {
  const ratio = Math.max(1, Math.round(window.devicePixelRatio || 1))
  const backingWidth = width * zoom * ratio
  const backingHeight = height * zoom * ratio
  if (canvas.width !== backingWidth) canvas.width = backingWidth
  if (canvas.height !== backingHeight) canvas.height = backingHeight
  canvas.style.width = `${width * zoom}px`
  canvas.style.height = `${height * zoom}px`

  const context = canvas.getContext('2d')
  if (context === null) throw new Error('Canvas 2D context is unavailable')
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.imageSmoothingEnabled = false
  context.clearRect(0, 0, width * zoom, height * zoom)

  const square = 8
  for (let y = 0; y < height * zoom; y += square) {
    for (let x = 0; x < width * zoom; x += square) {
      const even = ((x / square) | 0) % 2 === ((y / square) | 0) % 2
      context.fillStyle = even ? '#20242a' : '#171a1f'
      context.fillRect(x, y, Math.min(square, width * zoom - x), Math.min(square, height * zoom - y))
    }
  }

  const { canvas: source, context: sourceContext } = getSourceCanvas(width, height)
  sourceContext.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  context.drawImage(source, 0, 0, width * zoom, height * zoom)
}
