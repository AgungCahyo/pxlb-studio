import {
  addLayer,
  addPaletteColorToDocument,
  createDocument,
  findCel,
  renameLayer,
  setCelBuffer,
  type Id,
  type Palette,
  type ProjectDocument,
} from '@pxlb/document'
import {
  commitWorkingBuffer,
  convertIndexed8ToRgba8,
  createWorkingFromImmutable,
  isTransparentIndexedIndex,
  parsePaletteColor,
  writePaletteIndex,
  type IndexedTransparencyPolicy,
  type RgbaColor,
  type WorkingPixelBuffer,
} from '@pxlb/engine'

export type ToolId = 'brush' | 'eraser' | 'eyedropper' | 'pan' | 'fill' | 'line' | 'rect'

export interface Point {
  readonly x: number
  readonly y: number
}

export interface EditorSnapshot {
  readonly document: ProjectDocument
  readonly activeLayerId: Id
}

export const STUDIO_PALETTE: readonly string[] = [
  '#ffffff',
  '#000000',
  '#e5484d',
  '#f5a524',
  '#30a46c',
  '#3e63dd',
]

const EMPTY_INDEX_0: IndexedTransparencyPolicy = Object.freeze({ mode: 'empty-index-0' })
const PAPER_INDEX_0: IndexedTransparencyPolicy = Object.freeze({ mode: 'paper-index-0' })

export const MIN_ZOOM = 1
export const MAX_ZOOM = 16

export function clampZoom(zoom: number): number {
  const rounded = Math.round(zoom)
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded))
}

export function createEditorDocument(
  width = 32,
  height = 32,
  title = 'Untitled',
): EditorSnapshot {
  let document = createDocument({
    width,
    height,
    title,
    paletteColors: [...STUDIO_PALETTE],
  })
  const baseId = document.rootLayerIds[0]
  if (baseId === undefined) throw new Error('Document has no base layer')
  document = renameLayer(document, baseId, 'Base')
  document = addLayer(document, { name: 'Layer 2', kind: 'raster' })
  const upperId = document.rootLayerIds[document.rootLayerIds.length - 1]
  if (upperId === undefined) throw new Error('Document has no upper layer')
  return { document, activeLayerId: upperId }
}

/**
 * The document model has no base/upper field. The first root layer is the base
 * layer by convention; every layer above it is an upper layer. This mapping is
 * owned by the editor adapter and never written into the document.
 */
export function isBaseLayer(document: ProjectDocument, layerId: Id): boolean {
  return document.rootLayerIds[0] === layerId
}

export function transparencyPolicyFor(
  document: ProjectDocument,
  layerId: Id,
): IndexedTransparencyPolicy {
  return isBaseLayer(document, layerId) ? PAPER_INDEX_0 : EMPTY_INDEX_0
}

function requireActiveCel(document: ProjectDocument, layerId: Id) {
  const cel = findCel(document, layerId, document.activeFrameId)
  if (cel === null) throw new Error('Active layer has no cel in the active frame')
  if (cel.buffer.kind !== 'indexed8') {
    throw new Error('M2.0 editing supports indexed8 cels only')
  }
  return cel
}

export interface ColorResolution {
  readonly document: ProjectDocument
  readonly index: number
}

/** Resolve an active color to a palette index, appending it when there is room. */
export function resolveColorIndex(
  document: ProjectDocument,
  color: string,
): ColorResolution | null {
  const normalized = color.toLowerCase()
  const existing = document.palette.colors.findIndex((entry) => entry === normalized)
  if (existing >= 0) return { document, index: existing }
  if (document.palette.colors.length >= 256) return null
  const nextDocument = addPaletteColorToDocument(document, normalized)
  return { document: nextDocument, index: nextDocument.palette.colors.length - 1 }
}

/** Bresenham line in document pixel coordinates, including both endpoints. */
export function linePoints(from: Point, to: Point): Point[] {
  const points: Point[] = []
  let x0 = Math.round(from.x)
  let y0 = Math.round(from.y)
  const x1 = Math.round(to.x)
  const y1 = Math.round(to.y)
  const dx = Math.abs(x1 - x0)
  const dy = Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let error = dx - dy

  for (;;) {
    points.push({ x: x0, y: y0 })
    if (x0 === x1 && y0 === y1) break
    const doubled = 2 * error
    if (doubled > -dy) {
      error -= dy
      x0 += sx
    }
    if (doubled < dx) {
      error += dx
      y0 += sy
    }
  }
  return points
}

function paintPixels(
  snapshot: EditorSnapshot,
  from: Point,
  to: Point,
  paletteIndex: number,
): ProjectDocument {
  const { document, activeLayerId } = snapshot
  const cel = requireActiveCel(document, activeLayerId)
  const working = createWorkingFromImmutable(cel.buffer)
  let changed = false

  for (const point of linePoints(from, to)) {
    if (
      point.x < 0 ||
      point.y < 0 ||
      point.x >= document.canvas.width ||
      point.y >= document.canvas.height
    ) {
      continue
    }
    writePaletteIndex(working, point.y * document.canvas.width + point.x, paletteIndex, document.palette)
    changed = true
  }

  if (!changed) return document
  return setCelBuffer(document, cel.id, commitWorkingBuffer(working))
}

export function paintSegment(
  snapshot: EditorSnapshot,
  from: Point,
  to: Point,
  paletteIndex: number,
): ProjectDocument {
  return paintPixels(snapshot, from, to, paletteIndex)
}

/** Index 0 is Paper on the base layer and empty on every upper layer. */
export function eraseSegment(
  snapshot: EditorSnapshot,
  from: Point,
  to: Point,
): ProjectDocument {
  return paintPixels(snapshot, from, to, 0)
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/**
 * Composite visible raster cels into a single RGBA8 byte array using the
 * layer/cel opacity as source-over alpha. Blend modes other than `normal`
 * are not interpreted; all M2.0 cels use `normal`.
 */
export function compositeDocument(document: ProjectDocument): Uint8ClampedArray {
  const { width, height } = document.canvas
  const output = new Uint8ClampedArray(width * height * 4)

  for (const layerId of document.rootLayerIds) {
    const layer = document.layers[layerId]
    if (layer === undefined || !layer.visible || layer.kind !== 'raster') continue
    const cel = findCel(document, layerId, document.activeFrameId)
    if (cel === null) continue

    const policy = transparencyPolicyFor(document, layerId)
    const source =
      cel.buffer.kind === 'indexed8'
        ? convertIndexed8ToRgba8(cel.buffer, document.palette, policy)
        : cel.buffer
    const sourceBytes = source.data
    const layerAlpha = clampUnit(layer.opacity / 100) * clampUnit(cel.opacity / 100)
    if (layerAlpha === 0) continue

    for (let pixel = 0; pixel < width * height; pixel += 1) {
      const offset = pixel * 4
      const sourceAlpha = (sourceBytes.byteAt(offset + 3) / 255) * layerAlpha
      if (sourceAlpha === 0) continue
      const destinationAlpha = output[offset + 3]! / 255
      const outAlpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha)
      if (outAlpha === 0) continue

      for (let channel = 0; channel < 3; channel += 1) {
        const sourceValue = sourceBytes.byteAt(offset + channel)
        const destinationValue = output[offset + channel] ?? 0
        output[offset + channel] =
          (sourceValue * sourceAlpha +
            destinationValue * destinationAlpha * (1 - sourceAlpha)) /
          outAlpha
      }
      output[offset + 3] = outAlpha * 255
    }
  }

  return output
}

export interface StrokeCompositor {
  renderPreview(): Uint8ClampedArray
}

/**
 * Creates an efficient preview compositor for an in-progress stroke.
 * Pre-composites visible layers strictly below the active layer into a backdrop once,
 * avoiding expensive full-document re-compositing on every pointer event.
 */
export function createStrokeCompositor(
  document: ProjectDocument,
  activeLayerId: Id,
  working: WorkingPixelBuffer,
  palette: Palette,
): StrokeCompositor {
  const { width, height } = document.canvas
  const totalPixels = width * height
  const backdrop = new Uint8ClampedArray(totalPixels * 4)
  const activeIndex = document.rootLayerIds.indexOf(activeLayerId)

  const blendLayerBytes = (
    dest: Uint8ClampedArray,
    bytes: { byteAt(i: number): number },
    layerAlpha: number,
  ) => {
    if (layerAlpha === 0) return
    for (let pixel = 0; pixel < totalPixels; pixel += 1) {
      const offset = pixel * 4
      const sourceAlpha = (bytes.byteAt(offset + 3) / 255) * layerAlpha
      if (sourceAlpha === 0) continue
      const destinationAlpha = dest[offset + 3]! / 255
      const outAlpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha)
      if (outAlpha === 0) continue

      for (let ch = 0; ch < 3; ch += 1) {
        const sourceVal = bytes.byteAt(offset + ch)
        const destVal = dest[offset + ch] ?? 0
        dest[offset + ch] =
          (sourceVal * sourceAlpha + destVal * destinationAlpha * (1 - sourceAlpha)) / outAlpha
      }
      dest[offset + 3] = outAlpha * 255
    }
  }

  // Pre-composite layers strictly below active layer once
  for (let i = 0; i < activeIndex; i += 1) {
    const layerId = document.rootLayerIds[i]
    if (layerId === undefined) continue
    const layer = document.layers[layerId]
    if (layer === undefined || !layer.visible || layer.kind !== 'raster') continue
    const cel = findCel(document, layerId, document.activeFrameId)
    if (cel === null) continue
    const policy = transparencyPolicyFor(document, layerId)
    const source =
      cel.buffer.kind === 'indexed8'
        ? convertIndexed8ToRgba8(cel.buffer, document.palette, policy)
        : cel.buffer
    const layerAlpha = clampUnit(layer.opacity / 100) * clampUnit(cel.opacity / 100)
    blendLayerBytes(backdrop, source.data, layerAlpha)
  }

  // Pre-convert layers strictly above active layer (if any)
  const layersAbove: { bytes: { byteAt(i: number): number }; layerAlpha: number }[] = []
  for (let i = activeIndex + 1; i < document.rootLayerIds.length; i += 1) {
    const layerId = document.rootLayerIds[i]
    if (layerId === undefined) continue
    const layer = document.layers[layerId]
    if (layer === undefined || !layer.visible || layer.kind !== 'raster') continue
    const cel = findCel(document, layerId, document.activeFrameId)
    if (cel === null) continue
    const policy = transparencyPolicyFor(document, layerId)
    const source =
      cel.buffer.kind === 'indexed8'
        ? convertIndexed8ToRgba8(cel.buffer, document.palette, policy)
        : cel.buffer
    const layerAlpha = clampUnit(layer.opacity / 100) * clampUnit(cel.opacity / 100)
    if (layerAlpha > 0) {
      layersAbove.push({ bytes: source.data, layerAlpha })
    }
  }

  const activeLayer = document.layers[activeLayerId]
  const activeCel = findCel(document, activeLayerId, document.activeFrameId)
  const activeAlpha =
    activeLayer && activeCel && activeLayer.visible
      ? clampUnit(activeLayer.opacity / 100) * clampUnit(activeCel.opacity / 100)
      : 0
  const activePolicy = transparencyPolicyFor(document, activeLayerId)
  const paletteChannels = palette.colors.map(parsePaletteColor)
  const output = new Uint8ClampedArray(totalPixels * 4)

  return {
    renderPreview(): Uint8ClampedArray {
      output.set(backdrop)

      if (activeAlpha > 0) {
        for (let pixel = 0; pixel < totalPixels; pixel += 1) {
          const index = working.readByte(pixel)
          if (isTransparentIndexedIndex(index, activePolicy)) continue
          const channels = paletteChannels[index]
          if (channels === undefined) continue

          const offset = pixel * 4
          const sourceAlpha = activeAlpha
          const destinationAlpha = output[offset + 3]! / 255
          const outAlpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha)
          if (outAlpha === 0) continue

          output[offset] =
            (channels.r * sourceAlpha + (output[offset] ?? 0) * destinationAlpha * (1 - sourceAlpha)) /
            outAlpha
          output[offset + 1] =
            (channels.g * sourceAlpha + (output[offset + 1] ?? 0) * destinationAlpha * (1 - sourceAlpha)) /
            outAlpha
          output[offset + 2] =
            (channels.b * sourceAlpha + (output[offset + 2] ?? 0) * destinationAlpha * (1 - sourceAlpha)) /
            outAlpha
          output[offset + 3] = outAlpha * 255
        }
      }

      for (const above of layersAbove) {
        blendLayerBytes(output, above.bytes, above.layerAlpha)
      }

      return output
    },
  }
}

export function sampleComposite(
  document: ProjectDocument,
  x: number,
  y: number,
): RgbaColor | null {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= document.canvas.width ||
    y >= document.canvas.height
  ) {
    return null
  }
  const pixels = compositeDocument(document)
  const offset = (y * document.canvas.width + x) * 4
  return {
    r: pixels[offset] ?? 0,
    g: pixels[offset + 1] ?? 0,
    b: pixels[offset + 2] ?? 0,
    a: pixels[offset + 3] ?? 0,
  }
}

export function screenToPixel(
  localX: number,
  localY: number,
  zoom: number,
  pan: Point,
): Point {
  return {
    x: Math.floor((localX - pan.x) / zoom),
    y: Math.floor((localY - pan.y) / zoom),
  }
}

export function pixelInsideDocument(document: ProjectDocument, point: Point): boolean {
  return (
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < document.canvas.width &&
    point.y < document.canvas.height
  )
}

export function colorToHex(color: RgbaColor): string {
  const hex = (value: number): string =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0')
  return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`
}

/**
 * 4-connected scanline flood fill on an indexed8 working buffer.
 * Tolerance is fixed at 0 (exact palette index match).
 * Returns true if any pixel was changed.
 */
export function floodFill(
  working: WorkingPixelBuffer,
  startX: number,
  startY: number,
  fillIndex: number,
  width: number,
  height: number,
  palette: Palette,
): boolean {
  if (startX < 0 || startY < 0 || startX >= width || startY >= height) return false
  const targetIndex = working.readByte(startY * width + startX)
  if (targetIndex === fillIndex) return false

  const visited = new Uint8Array(width * height)
  const stack: number[] = [startX, startY]
  let changed = false

  while (stack.length > 0) {
    const y = stack.pop()!
    const x = stack.pop()!
    const offset = y * width + x
    if (visited[offset]) continue
    visited[offset] = 1

    if (working.readByte(offset) !== targetIndex) continue
    writePaletteIndex(working, offset, fillIndex, palette)
    changed = true

    if (x > 0) { stack.push(x - 1); stack.push(y) }
    if (x < width - 1) { stack.push(x + 1); stack.push(y) }
    if (y > 0) { stack.push(x); stack.push(y - 1) }
    if (y < height - 1) { stack.push(x); stack.push(y + 1) }
  }

  return changed
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** Indexed strokes have no partial alpha. Values under 100 keep a stable 4×4 dither. */
export function coversStrokeOpacity(x: number, y: number, opacity: number): boolean {
  if (opacity >= 100) return true
  if (opacity <= 0) return false
  const dither = BAYER4[((y & 3) << 2) + (x & 3)] ?? 0
  const threshold = ((dither + 0.5) / 16) * 100
  return opacity > threshold
}

/**
 * Stamp a square brush footprint of the given size centered on (cx, cy).
 * Returns true if any pixel was written.
 * Opacity defaults to 100, which writes every pixel in the footprint.
 */
export function stampBrush(
  working: WorkingPixelBuffer,
  cx: number,
  cy: number,
  size: number,
  paletteIndex: number,
  width: number,
  height: number,
  palette: Palette,
  opacity = 100,
): boolean {
  const half = Math.floor(size / 2)
  const x0 = Math.max(0, cx - half)
  const y0 = Math.max(0, cy - half)
  const x1 = Math.min(width - 1, cx - half + size - 1)
  const y1 = Math.min(height - 1, cy - half + size - 1)

  let painted = false
  for (let py = y0; py <= y1; py += 1) {
    for (let px = x0; px <= x1; px += 1) {
      if (!coversStrokeOpacity(px, py, opacity)) continue
      writePaletteIndex(working, py * width + px, paletteIndex, palette)
      painted = true
    }
  }
  return painted
}

/**
 * Returns the four outline segments of a pixel-perfect rectangle.
 * Points are inclusive endpoints suitable for Bresenham line drawing.
 */
export function rectOutlinePoints(from: Point, to: Point): Point[] {
  const x0 = Math.min(from.x, to.x)
  const y0 = Math.min(from.y, to.y)
  const x1 = Math.max(from.x, to.x)
  const y1 = Math.max(from.y, to.y)

  const points: Point[] = []
  // Top edge
  for (let x = x0; x <= x1; x += 1) points.push({ x, y: y0 })
  // Bottom edge
  if (y1 !== y0) {
    for (let x = x0; x <= x1; x += 1) points.push({ x, y: y1 })
  }
  // Left edge (excluding corners)
  for (let y = y0 + 1; y < y1; y += 1) points.push({ x: x0, y })
  // Right edge (excluding corners)
  if (x1 !== x0) {
    for (let y = y0 + 1; y < y1; y += 1) points.push({ x: x1, y })
  }
  return points
}
