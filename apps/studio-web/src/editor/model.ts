import {
  addLayer,
  addPaletteColorToDocument,
  createDocument,
  createPalette,
  findCel,
  removeLayer,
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

export type ToolId =
  | 'move'
  | 'brush'
  | 'eraser'
  | 'line'
  | 'rect'
  | 'selection'
  | 'fill'
  | 'eyedropper'
  | 'pan'

export type ShapeMode = 'rect-outline' | 'rect-filled' | 'ellipse-outline' | 'ellipse-filled'

export type BrushMode = 'square' | 'round' | 'dither' | 'spray' | 'jumble' | 'contour'

export type DitherPattern = 'bayer-4x4' | 'bayer-2x2' | 'checker-50' | 'diagonal'

export type ShadingMode = 'off' | 'lighten' | 'darken'

export type SelectionShapeType = 'box' | 'ellipse' | 'lasso' | 'polygon' | 'wand'

export type SelectionCombineMode = 'replace' | 'add' | 'subtract' | 'intersect' | 'xor'

export type SamplingMode = 'current-layer' | 'all-layers'

export type BucketFillMode = 'solid' | 'linear-gradient' | 'radial-gradient'

export interface BucketOptions {
  readonly contiguous: boolean
  readonly tolerance: number
  readonly fillMode: BucketFillMode
  readonly ditherPattern: 'none' | DitherPattern
  readonly samplingMode?: SamplingMode
}

export const LAYER_BLEND_MODES = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
] as const

export type LayerBlendMode = (typeof LAYER_BLEND_MODES)[number]

export interface Point {
  readonly x: number
  readonly y: number
}

export interface SelectionRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface EditorSelection {
  readonly rect: SelectionRect
  readonly mask: Uint8Array
  readonly docWidth: number
  readonly docHeight: number
}

export interface SymmetryGroup {
  readonly id: number
  enabled: boolean
  count: number
  mode: 'mirror' | 'rotate'
  angle: number
  centerX: number
  centerY: number
  color: string
}

export interface OnionSkinConfig {
  readonly enabled: boolean
  readonly backward: number
  readonly forward: number
  readonly opacity: number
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

export const PALETTE_PRESETS: Record<string, readonly string[]> = {
  'Studio Default': STUDIO_PALETTE,
  'PICO-8 (16)': [
    '#ffffff',
    '#000000',
    '#1d2b53',
    '#7e2553',
    '#008751',
    '#ab5236',
    '#5f574f',
    '#c2c3c7',
    '#fff1e8',
    '#ff004d',
    '#ffa300',
    '#ffec27',
    '#00e436',
    '#29adff',
    '#83769c',
    '#ff77a8',
  ],
  'Sweetie 16': [
    '#ffffff',
    '#1a1c2c',
    '#5d275d',
    '#b13e53',
    '#ef7d57',
    '#ffcd75',
    '#a7f070',
    '#38b764',
    '#257179',
    '#29366f',
    '#3b5dc9',
    '#41a6f6',
    '#73eff7',
    '#f4f4f4',
    '#94b0c2',
    '#566c86',
  ],
  'GameBoy Pocket': ['#ffffff', '#c4cfa1', '#8b956d', '#4d533c', '#1f1f1f'],
  'Endesga 32 (Lospec)': [
    '#ffffff',
    '#be4a2f',
    '#d77643',
    '#ead4aa',
    '#e4a672',
    '#b86f50',
    '#733e39',
    '#3e2731',
    '#a22633',
    '#e43b44',
    '#f77622',
    '#feae34',
    '#fee761',
    '#63c74d',
    '#3e8948',
    '#265c42',
    '#193c3e',
    '#124e89',
    '#0099db',
    '#2ce8f5',
    '#c0cbdc',
    '#8b9bb4',
    '#5a6988',
    '#3a4466',
    '#262b44',
    '#181425',
    '#ff0044',
    '#68386c',
    '#b55088',
    '#f6757a',
    '#e8b796',
    '#c28569',
  ],
  'Apollo (Lospec)': [
    '#ffffff',
    '#172038',
    '#253a5e',
    '#3c5e8b',
    '#4f8fba',
    '#73bed3',
    '#a4dddb',
    '#19332d',
    '#25562e',
    '#468232',
    '#75a743',
    '#a8ca58',
    '#d0da91',
    '#4d2b32',
    '#7a4841',
    '#ad7757',
    '#c09473',
    '#d7b594',
    '#e7d5b3',
    '#341c27',
    '#602c2c',
    '#884b2b',
    '#be772b',
    '#de9e41',
    '#e8c170',
    '#241527',
    '#411d31',
    '#752438',
    '#a53030',
    '#cf573c',
    '#da863e',
    '#ebede9',
  ],
}

const EMPTY_INDEX_0: IndexedTransparencyPolicy = Object.freeze({ mode: 'empty-index-0' })
const PAPER_INDEX_0: IndexedTransparencyPolicy = Object.freeze({ mode: 'paper-index-0' })

export const MIN_ZOOM = 1
export const MAX_ZOOM = 24

export function clampZoom(zoom: number): number {
  const rounded = Math.round(zoom)
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded))
}

export function createEditorDocument(
  width = 32,
  height = 32,
  title = 'Untitled',
  paletteColors: readonly string[] = STUDIO_PALETTE,
): EditorSnapshot {
  let document = createDocument({
    width,
    height,
    title,
    paletteColors: [...paletteColors],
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

/** Remove staircase L-corners on 1px strokes for crisp pixel-art linework. */
export function filterPixelPerfect(points: readonly Point[]): Point[] {
  if (points.length < 3) return [...points]
  const result: Point[] = []
  let index = 0
  while (index < points.length) {
    const current = points[index]!
    const prev = result[result.length - 1]
    const next = points[index + 1]
    if (
      prev !== undefined &&
      next !== undefined &&
      (prev.x === current.x || prev.y === current.y) &&
      (next.x === current.x || next.y === current.y) &&
      Math.abs(prev.x - next.x) === 1 &&
      Math.abs(prev.y - next.y) === 1
    ) {
      index += 1
      continue
    }
    result.push(current)
    index += 1
  }
  return result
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

function blendChannel(b: number, s: number, mode: string): number {
  switch (mode) {
    case 'multiply':
      return b * s
    case 'screen':
      return 1 - (1 - b) * (1 - s)
    case 'overlay':
      return b < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)
    case 'darken':
      return Math.min(b, s)
    case 'lighten':
      return Math.max(b, s)
    case 'color-dodge':
      return s >= 1 ? 1 : Math.min(1, b / Math.max(1e-4, 1 - s))
    case 'color-burn':
      return s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / Math.max(1e-4, s))
    case 'hard-light':
      return s < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)
    case 'soft-light':
      return s <= 0.5
        ? b - (1 - 2 * s) * b * (1 - b)
        : b + (2 * s - 1) * ((b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b)) - b)
    case 'difference':
      return Math.abs(b - s)
    case 'exclusion':
      return b + s - 2 * b * s
    default:
      return s
  }
}

function compositePixelWithBlend(
  output: Uint8ClampedArray,
  offset: number,
  sr: number,
  sg: number,
  sb: number,
  sourceAlpha: number,
  blendMode: string,
): void {
  const destinationAlpha = output[offset + 3]! / 255
  const outAlpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha)
  if (outAlpha === 0) return

  const br = (output[offset] ?? 0) / 255
  const bg = (output[offset + 1] ?? 0) / 255
  const bb = (output[offset + 2] ?? 0) / 255

  const snr = sr / 255
  const sng = sg / 255
  const snb = sb / 255

  const cr = destinationAlpha > 0 && blendMode !== 'normal' ? blendChannel(br, snr, blendMode) : snr
  const cg = destinationAlpha > 0 && blendMode !== 'normal' ? blendChannel(bg, sng, blendMode) : sng
  const cb = destinationAlpha > 0 && blendMode !== 'normal' ? blendChannel(bb, snb, blendMode) : snb

  const mixedR = ((1 - destinationAlpha) * snr + destinationAlpha * cr) * 255
  const mixedG = ((1 - destinationAlpha) * sng + destinationAlpha * cg) * 255
  const mixedB = ((1 - destinationAlpha) * snb + destinationAlpha * cb) * 255

  output[offset] =
    (mixedR * sourceAlpha + (output[offset] ?? 0) * destinationAlpha * (1 - sourceAlpha)) / outAlpha
  output[offset + 1] =
    (mixedG * sourceAlpha + (output[offset + 1] ?? 0) * destinationAlpha * (1 - sourceAlpha)) / outAlpha
  output[offset + 2] =
    (mixedB * sourceAlpha + (output[offset + 2] ?? 0) * destinationAlpha * (1 - sourceAlpha)) / outAlpha
  output[offset + 3] = outAlpha * 255
}

/**
 * Composite visible raster cels of a specific frame (defaults to activeFrameId)
 * into a single RGBA8 byte array using layer blend modes and source-over alpha.
 */
export function compositeDocument(
  document: ProjectDocument,
  frameId: Id = document.activeFrameId,
): Uint8ClampedArray {
  const { width, height } = document.canvas
  const output = new Uint8ClampedArray(width * height * 4)

  for (const layerId of document.rootLayerIds) {
    const layer = document.layers[layerId]
    if (layer === undefined || !layer.visible || layer.kind !== 'raster') continue
    const cel = findCel(document, layerId, frameId)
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
      compositePixelWithBlend(
        output,
        offset,
        sourceBytes.byteAt(offset),
        sourceBytes.byteAt(offset + 1),
        sourceBytes.byteAt(offset + 2),
        sourceAlpha,
        layer.blend,
      )
    }
  }

  return output
}

function tintAndBlendOverlay(
  dest: Uint8ClampedArray,
  source: Uint8ClampedArray,
  alphaScale: number,
  tint: readonly [number, number, number],
): void {
  if (alphaScale <= 0) return
  for (let i = 0; i < dest.length; i += 4) {
    const srcA = (source[i + 3]! / 255) * alphaScale
    if (srcA <= 0) continue
    // Skip pure white paper on base layer during onion skin so background stays clean.
    if (source[i] === 255 && source[i + 1] === 255 && source[i + 2] === 255) continue
    const r = Math.round(source[i]! * 0.45 + tint[0] * 0.55)
    const g = Math.round(source[i + 1]! * 0.45 + tint[1] * 0.55)
    const b = Math.round(source[i + 2]! * 0.45 + tint[2] * 0.55)
    const dstA = dest[i + 3]! / 255
    const outA = srcA + dstA * (1 - srcA)
    if (outA <= 0) continue
    dest[i] = (r * srcA + dest[i]! * dstA * (1 - srcA)) / outA
    dest[i + 1] = (g * srcA + dest[i + 1]! * dstA * (1 - srcA)) / outA
    dest[i + 2] = (b * srcA + dest[i + 2]! * dstA * (1 - srcA)) / outA
    dest[i + 3] = outA * 255
  }
}

/** Composite active frame with optional non-destructive onion skinning for adjacent frames. */
export function compositeWithOnionSkin(
  document: ProjectDocument,
  onion: OnionSkinConfig,
): Uint8ClampedArray {
  const current = compositeDocument(document, document.activeFrameId)
  if (!onion.enabled || document.frames.length <= 1) return current

  const activeIdx = document.frames.findIndex((f) => f.id === document.activeFrameId)
  if (activeIdx < 0) return current

  const output = new Uint8ClampedArray(current)
  const baseOpacity = clampUnit(onion.opacity / 100)

  // Blend backward frames (cool blue tint) and forward frames (warm coral/green tint) over transparent gaps.
  const ghostLayer = new Uint8ClampedArray(output.length)

  for (let step = 1; step <= onion.backward; step += 1) {
    const frame = document.frames[activeIdx - step]
    if (frame === undefined) continue
    const stepAlpha = baseOpacity / step
    tintAndBlendOverlay(ghostLayer, compositeDocument(document, frame.id), stepAlpha, [64, 156, 255])
  }

  for (let step = 1; step <= onion.forward; step += 1) {
    const frame = document.frames[activeIdx + step]
    if (frame === undefined) continue
    const stepAlpha = baseOpacity / step
    tintAndBlendOverlay(ghostLayer, compositeDocument(document, frame.id), stepAlpha, [72, 210, 140])
  }

  // Paint ghosts slightly behind/semi-transparent over white paper or empty areas.
  for (let i = 0; i < output.length; i += 4) {
    const ga = ghostLayer[i + 3]! / 255
    if (ga <= 0) continue
    const isPaperOnly = output[i] === 255 && output[i + 1] === 255 && output[i + 2] === 255 && output[i + 3] === 255
    if (output[i + 3] === 0 || isPaperOnly) {
      output[i] = Math.round(output[i]! * (1 - ga) + ghostLayer[i]! * ga)
      output[i + 1] = Math.round(output[i + 1]! * (1 - ga) + ghostLayer[i + 1]! * ga)
      output[i + 2] = Math.round(output[i + 2]! * (1 - ga) + ghostLayer[i + 2]! * ga)
      output[i + 3] = Math.max(output[i + 3]!, Math.round(ga * 255))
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
    blendMode: string,
  ) => {
    if (layerAlpha === 0) return
    for (let pixel = 0; pixel < totalPixels; pixel += 1) {
      const offset = pixel * 4
      const sourceAlpha = (bytes.byteAt(offset + 3) / 255) * layerAlpha
      if (sourceAlpha === 0) continue
      compositePixelWithBlend(
        dest,
        offset,
        bytes.byteAt(offset),
        bytes.byteAt(offset + 1),
        bytes.byteAt(offset + 2),
        sourceAlpha,
        blendMode,
      )
    }
  }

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
    blendLayerBytes(backdrop, source.data, layerAlpha, layer.blend)
  }

  const layersAbove: { bytes: { byteAt(i: number): number }; layerAlpha: number; blend: string }[] = []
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
      layersAbove.push({ bytes: source.data, layerAlpha, blend: layer.blend })
    }
  }

  const activeLayer = document.layers[activeLayerId]
  const activeBlend = activeLayer?.blend ?? 'normal'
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
          compositePixelWithBlend(
            output,
            pixel * 4,
            channels.r,
            channels.g,
            channels.b,
            activeAlpha,
            activeBlend,
          )
        }
      }

      for (const above of layersAbove) {
        blendLayerBytes(output, above.bytes, above.layerAlpha, above.blend)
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
const BAYER2 = [0, 2, 3, 1]

export function matchesDitherPattern(x: number, y: number, pattern: DitherPattern): boolean {
  if (pattern === 'checker-50') return ((x + y) & 1) === 0
  if (pattern === 'diagonal') return ((x + y) % 3) === 0
  if (pattern === 'bayer-2x2') {
    const val = BAYER2[((y & 1) << 1) + (x & 1)] ?? 0
    return val < 2
  }
  const val = BAYER4[((y & 3) << 2) + (x & 3)] ?? 0
  return val < 8
}

/** Indexed strokes have no partial alpha. Values under 100 keep a stable 4×4 dither. */
export function coversStrokeOpacity(x: number, y: number, opacity: number): boolean {
  if (opacity >= 100) return true
  if (opacity <= 0) return false
  const dither = BAYER4[((y & 3) << 2) + (x & 3)] ?? 0
  const threshold = ((dither + 0.5) / 16) * 100
  return opacity > threshold
}

export function shadePaletteIndex(
  currentIndex: number,
  palette: Palette,
  shading: ShadingMode,
): number {
  if (shading === 'off' || palette.colors.length <= 2) return currentIndex
  const entries = palette.colors.map((hex, index) => {
    const { r, g, b } = hexToRgb(hex)
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return { index, lum }
  })
  const nonEmpty = entries.filter((e) => e.index > 0).sort((a, b) => a.lum - b.lum)
  if (nonEmpty.length === 0) return currentIndex
  if (currentIndex === 0) {
    return shading === 'lighten' ? nonEmpty[nonEmpty.length - 1]!.index : nonEmpty[0]!.index
  }
  const pos = nonEmpty.findIndex((e) => e.index === currentIndex)
  if (pos < 0) return currentIndex
  const nextPos =
    shading === 'lighten'
      ? Math.min(nonEmpty.length - 1, pos + 1)
      : Math.max(0, pos - 1)
  return nonEmpty[nextPos]?.index ?? currentIndex
}

export interface BrushStampOptions {
  readonly shape?: BrushMode
  readonly ditherPattern?: DitherPattern
  readonly shading?: ShadingMode
  readonly selectionMask?: Uint8Array | null
}

/**
 * Stamp a brush footprint of the given size centered on (cx, cy).
 * Supports Square, Round, Dither, Spray, Jumble, Shading, and Selection Mask clipping.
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
  alphaLock = false,
  options?: BrushStampOptions,
): boolean {
  const half = Math.floor(size / 2)
  const x0 = Math.max(0, cx - half)
  const y0 = Math.max(0, cy - half)
  const x1 = Math.min(width - 1, cx - half + size - 1)
  const y1 = Math.min(height - 1, cy - half + size - 1)

  const shape = options?.shape ?? 'square'
  const ditherPattern = options?.ditherPattern ?? 'bayer-4x4'
  const shading = options?.shading ?? 'off'
  const mask = options?.selectionMask ?? null
  const radius = size / 2
  const centerExactX = x0 + (size - 1) / 2
  const centerExactY = y0 + (size - 1) / 2

  let painted = false

  if (shape === 'jumble') {
    for (let py = y0; py <= y1; py += 1) {
      for (let px = x0; px <= x1; px += 1) {
        const offset = py * width + px
        if (mask !== null && mask[offset] === 0) continue
        if (!coversStrokeOpacity(px, py, opacity)) continue
        const nx = Math.max(0, Math.min(width - 1, px + Math.floor(Math.random() * 3) - 1))
        const ny = Math.max(0, Math.min(height - 1, py + Math.floor(Math.random() * 3) - 1))
        const nOffset = ny * width + nx
        if (mask !== null && mask[nOffset] === 0) continue
        const a = working.readByte(offset)
        const b = working.readByte(nOffset)
        if (alphaLock && (a === 0 || b === 0)) continue
        if (a !== b) {
          writePaletteIndex(working, offset, b, palette)
          writePaletteIndex(working, nOffset, a, palette)
          painted = true
        }
      }
    }
    return painted
  }

  for (let py = y0; py <= y1; py += 1) {
    for (let px = x0; px <= x1; px += 1) {
      if (shape === 'round' || shape === 'spray') {
        const dx = px - (cx - half + (size - 1) / 2)
        const dy = py - (cy - half + (size - 1) / 2)
        if (size > 2 && dx * dx + dy * dy > radius * radius + 0.15) continue
        if (dx === 9999 && centerExactX === centerExactY) continue
      }
      if (shape === 'spray') {
        const density = Math.max(0.08, (opacity / 100) * 0.35)
        if (Math.random() > density) continue
      } else if (shape === 'dither') {
        if (!matchesDitherPattern(px, py, ditherPattern)) continue
        if (!coversStrokeOpacity(px, py, opacity)) continue
      } else {
        if (!coversStrokeOpacity(px, py, opacity)) continue
      }

      const offset = py * width + px
      if (mask !== null && mask[offset] === 0) continue
      const existing = working.readByte(offset)
      if (alphaLock && existing === 0) continue

      const targetIndex =
        shading !== 'off' && paletteIndex !== 0
          ? shadePaletteIndex(existing, palette, shading)
          : paletteIndex
      writePaletteIndex(working, offset, targetIndex, palette)
      painted = true
    }
  }
  return painted
}

/** Scanline polygon rasterizer for Pixquare Contour Brush. */
export function polygonFillPoints(polygon: readonly Point[]): Point[] {
  if (polygon.length < 3) return [...polygon]
  let minY = Infinity
  let maxY = -Infinity
  for (const p of polygon) {
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  const result: Point[] = []
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y += 1) {
    const nodes: number[] = []
    let j = polygon.length - 1
    for (let i = 0; i < polygon.length; i += 1) {
      const pi = polygon[i]!
      const pj = polygon[j]!
      if ((pi.y < y && pj.y >= y) || (pj.y < y && pi.y >= y)) {
        nodes.push(pi.x + ((y - pi.y) / (pj.y - pi.y)) * (pj.x - pi.x))
      }
      j = i
    }
    nodes.sort((a, b) => a - b)
    for (let i = 0; i < nodes.length - 1; i += 2) {
      const xStart = Math.round(nodes[i]!)
      const xEnd = Math.round(nodes[i + 1]!)
      for (let x = xStart; x <= xEnd; x += 1) {
        result.push({ x, y })
      }
    }
  }
  return result
}

/**
 * Returns the four outline segments of a pixel-perfect rectangle.
 */
export function rectOutlinePoints(from: Point, to: Point): Point[] {
  const x0 = Math.min(from.x, to.x)
  const y0 = Math.min(from.y, to.y)
  const x1 = Math.max(from.x, to.x)
  const y1 = Math.max(from.y, to.y)

  const points: Point[] = []
  for (let x = x0; x <= x1; x += 1) points.push({ x, y: y0 })
  if (y1 !== y0) {
    for (let x = x0; x <= x1; x += 1) points.push({ x, y: y1 })
  }
  for (let y = y0 + 1; y < y1; y += 1) points.push({ x: x0, y })
  if (x1 !== x0) {
    for (let y = y0 + 1; y < y1; y += 1) points.push({ x: x1, y })
  }
  return points
}

export function rectFilledPoints(from: Point, to: Point): Point[] {
  const x0 = Math.min(from.x, to.x)
  const y0 = Math.min(from.y, to.y)
  const x1 = Math.max(from.x, to.x)
  const y1 = Math.max(from.y, to.y)
  const points: Point[] = []
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      points.push({ x, y })
    }
  }
  return points
}

export function ellipsePoints(from: Point, to: Point, filled: boolean): Point[] {
  const x0 = Math.min(from.x, to.x)
  const y0 = Math.min(from.y, to.y)
  const x1 = Math.max(from.x, to.x)
  const y1 = Math.max(from.y, to.y)

  if (x0 === x1 || y0 === y1) return rectFilledPoints(from, to)

  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const rx = Math.max(0.5, (x1 - x0 + 1) / 2)
  const ry = Math.max(0.5, (y1 - y0 + 1) / 2)

  const inside = new Set<string>()
  const points: Point[] = []
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = (x + 0.5 - (cx + 0.5)) / rx
      const dy = (y + 0.5 - (cy + 0.5)) / ry
      if (dx * dx + dy * dy <= 1.02) {
        inside.add(`${x},${y}`)
        if (filled) points.push({ x, y })
      }
    }
  }

  if (filled) return points

  for (const key of inside) {
    const [xs, ys] = key.split(',')
    const x = Number(xs)
    const y = Number(ys)
    const isEdge =
      !inside.has(`${x - 1},${y}`) ||
      !inside.has(`${x + 1},${y}`) ||
      !inside.has(`${x},${y - 1}`) ||
      !inside.has(`${x},${y + 1}`)
    if (isEdge) points.push({ x, y })
  }
  return points
}

/**
 * Apply active Pixquare symmetry groups (mirror dihedral or N-fold rotate)
 * to a single pixel coordinate, returning deduplicated pixel coordinates.
 */
export function applySymmetryPoint(
  point: Point,
  groups: readonly SymmetryGroup[],
  enabledGlobal: boolean,
): Point[] {
  if (!enabledGlobal) return [point]
  const active = groups.filter((group) => group.enabled)
  if (active.length === 0) return [point]

  let current: Point[] = [point]

  for (const group of active) {
    const next: Point[] = []
    const seen = new Set<string>()
    const cx = group.centerX
    const cy = group.centerY
    const count = Math.max(1, group.count)
    const baseRad = (group.angle * Math.PI) / 180

    const pushUnique = (px: number, py: number) => {
      const rx = Math.round(px)
      const ry = Math.round(py)
      const key = `${rx},${ry}`
      if (!seen.has(key)) {
        seen.add(key)
        next.push({ x: rx, y: ry })
      }
    }

    for (const pt of current) {
      const dx = pt.x + 0.5 - cx
      const dy = pt.y + 0.5 - cy

      if (group.mode === 'rotate') {
        for (let k = 0; k < count; k += 1) {
          const theta = (2 * Math.PI * k) / count
          const cos = Math.cos(theta)
          const sin = Math.sin(theta)
          pushUnique(cx + dx * cos - dy * sin - 0.5, cy + dx * sin + dy * cos - 0.5)
        }
      } else {
        // Mirror mode with N lines generates dihedral D_N symmetry around (cx, cy).
        for (let k = 0; k < count; k += 1) {
          const rotTheta = (2 * Math.PI * k) / count
          const cosR = Math.cos(rotTheta)
          const sinR = Math.sin(rotTheta)
          pushUnique(cx + dx * cosR - dy * sinR - 0.5, cy + dx * sinR + dy * cosR - 0.5)

          const axisAngle = baseRad + (Math.PI * k) / count
          const cos2 = Math.cos(2 * axisAngle)
          const sin2 = Math.sin(2 * axisAngle)
          const mx = dx * cos2 + dy * sin2
          const my = dx * sin2 - dy * cos2
          pushUnique(cx + mx - 0.5, cy + my - 0.5)
        }
      }
    }
    current = next
  }

  return current
}

export function normalizeSelectionRect(from: Point, to: Point, width: number, height: number): SelectionRect {
  const x0 = Math.max(0, Math.min(width - 1, Math.min(from.x, to.x)))
  const y0 = Math.max(0, Math.min(height - 1, Math.min(from.y, to.y)))
  const x1 = Math.max(0, Math.min(width - 1, Math.max(from.x, to.x)))
  const y1 = Math.max(0, Math.min(height - 1, Math.max(from.y, to.y)))
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
}

export function buildEditorSelectionFromMask(
  mask: Uint8Array,
  docWidth: number,
  docHeight: number,
): EditorSelection | null {
  let minX = docWidth
  let minY = docHeight
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < docHeight; y += 1) {
    for (let x = 0; x < docWidth; x += 1) {
      if (mask[y * docWidth + x] === 1) {
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) return null
  return {
    rect: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
    mask,
    docWidth,
    docHeight,
  }
}

export function createSelectionMaskFromShape(
  shapeType: 'box' | 'ellipse' | 'lasso' | 'polygon',
  points: readonly Point[],
  docWidth: number,
  docHeight: number,
): Uint8Array | null {
  if (points.length === 0) return null
  const mask = new Uint8Array(docWidth * docHeight)
  let any = false
  if (shapeType === 'box') {
    const rect = normalizeSelectionRect(points[0]!, points[points.length - 1]!, docWidth, docHeight)
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      for (let x = rect.x; x < rect.x + rect.width; x += 1) {
        mask[y * docWidth + x] = 1
        any = true
      }
    }
    return any ? mask : null
  }
  if (shapeType === 'ellipse') {
    const pts = ellipsePoints(points[0]!, points[points.length - 1]!, true)
    for (const p of pts) {
      if (p.x >= 0 && p.y >= 0 && p.x < docWidth && p.y < docHeight) {
        mask[p.y * docWidth + p.x] = 1
        any = true
      }
    }
    return any ? mask : null
  }
  // Lasso freehand stroke or explicit corner Polygon selection
  if (points.length === 1) {
    const p = points[0]!
    if (p.x >= 0 && p.y >= 0 && p.x < docWidth && p.y < docHeight) {
      mask[p.y * docWidth + p.x] = 1
      return mask
    }
    return null
  }
  if (points.length === 2) {
    for (const p of linePoints(points[0]!, points[1]!)) {
      if (p.x >= 0 && p.y >= 0 && p.x < docWidth && p.y < docHeight) {
        mask[p.y * docWidth + p.x] = 1
        any = true
      }
    }
    return any ? mask : null
  }
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    for (const edgePt of linePoints(a, b)) {
      if (edgePt.x >= 0 && edgePt.y >= 0 && edgePt.x < docWidth && edgePt.y < docHeight) {
        mask[edgePt.y * docWidth + edgePt.x] = 1
        any = true
      }
    }
  }
  for (const p of polygonFillPoints(points)) {
    if (p.x >= 0 && p.y >= 0 && p.x < docWidth && p.y < docHeight) {
      mask[p.y * docWidth + p.x] = 1
      any = true
    }
  }
  return any ? mask : null
}

/** Select all drawn (non-transparent / non-zero) pixel content of the active layer. */
export function createLayerContentSelectionMask(
  working: WorkingPixelBuffer,
  docWidth: number,
  docHeight: number,
): Uint8Array | null {
  const mask = new Uint8Array(docWidth * docHeight)
  let any = false
  for (let i = 0; i < docWidth * docHeight; i += 1) {
    if (working.readByte(i) !== 0) {
      mask[i] = 1
      any = true
    }
  }
  return any ? mask : null
}

export function createMagicWandSelectionMask(
  working: WorkingPixelBuffer,
  startX: number,
  startY: number,
  docWidth: number,
  docHeight: number,
  palette: Palette,
  tolerance = 0,
  contiguous = true,
  compositeRgba?: Uint8ClampedArray | null,
): Uint8Array | null {
  if (compositeRgba !== undefined && compositeRgba !== null) {
    return computeCompositeFillRegionMask(
      compositeRgba,
      startX,
      startY,
      docWidth,
      docHeight,
      contiguous,
      tolerance,
    )
  }
  return computeFillRegionMask(working, startX, startY, docWidth, docHeight, palette, contiguous, tolerance)
}

export function combineEditorSelections(
  existing: EditorSelection | null,
  incomingMask: Uint8Array | null,
  mode: SelectionCombineMode,
  docWidth: number,
  docHeight: number,
): EditorSelection | null {
  if (incomingMask === null) return mode === 'replace' ? null : existing
  if (existing === null || mode === 'replace') {
    return buildEditorSelectionFromMask(incomingMask, docWidth, docHeight)
  }
  const result = new Uint8Array(docWidth * docHeight)
  for (let i = 0; i < docWidth * docHeight; i += 1) {
    const a = existing.mask[i] === 1
    const b = incomingMask[i] === 1
    let keep = false
    if (mode === 'add') keep = a || b
    else if (mode === 'subtract') keep = a && !b
    else if (mode === 'intersect') keep = a && b
    else if (mode === 'xor') keep = a !== b
    if (keep) result[i] = 1
  }
  return buildEditorSelectionFromMask(result, docWidth, docHeight)
}

export function invertEditorSelection(
  existing: EditorSelection | null,
  docWidth: number,
  docHeight: number,
): EditorSelection | null {
  const result = new Uint8Array(docWidth * docHeight)
  for (let i = 0; i < docWidth * docHeight; i += 1) {
    result[i] = existing !== null && existing.mask[i] === 1 ? 0 : 1
  }
  return buildEditorSelectionFromMask(result, docWidth, docHeight)
}

export function shiftEditorSelectionMask(
  existing: EditorSelection,
  dx: number,
  dy: number,
): EditorSelection | null {
  const { docWidth, docHeight, mask } = existing
  const next = new Uint8Array(docWidth * docHeight)
  for (let y = 0; y < docHeight; y += 1) {
    for (let x = 0; x < docWidth; x += 1) {
      if (mask[y * docWidth + x] !== 1) continue
      const nx = x + dx
      const ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < docWidth && ny < docHeight) {
        next[ny * docWidth + nx] = 1
      }
    }
  }
  return buildEditorSelectionFromMask(next, docWidth, docHeight)
}

/** Build a crisp perimeter SVG path for any arbitrary selection mask. */
export function selectionMaskToSvgPath(sel: EditorSelection): string {
  const { mask, docWidth, docHeight, rect } = sel
  const parts: string[] = []
  for (let y = rect.y; y < rect.y + rect.height; y += 1) {
    for (let x = rect.x; x < rect.x + rect.width; x += 1) {
      if (mask[y * docWidth + x] !== 1) continue
      if (y === 0 || mask[(y - 1) * docWidth + x] !== 1) parts.push(`M${x},${y}h1`)
      if (y === docHeight - 1 || mask[(y + 1) * docWidth + x] !== 1) parts.push(`M${x},${y + 1}h1`)
      if (x === 0 || mask[y * docWidth + (x - 1)] !== 1) parts.push(`M${x},${y}v1`)
      if (x === docWidth - 1 || mask[y * docWidth + (x + 1)] !== 1) parts.push(`M${x + 1},${y}v1`)
    }
  }
  return parts.join('')
}

export interface PixelClipboard {
  readonly width: number
  readonly height: number
  readonly indices: Uint8Array
}

export function copySelectionFromWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  rect: SelectionRect,
  mask?: Uint8Array | null,
): PixelClipboard {
  const indices = new Uint8Array(rect.width * rect.height)
  for (let row = 0; row < rect.height; row += 1) {
    for (let col = 0; col < rect.width; col += 1) {
      const offset = (rect.y + row) * docWidth + (rect.x + col)
      if (mask !== null && mask !== undefined && mask[offset] !== 1) continue
      indices[row * rect.width + col] = working.readByte(offset)
    }
  }
  return { width: rect.width, height: rect.height, indices }
}

export function clearSelectionInWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  rect: SelectionRect,
  palette: Palette,
  mask?: Uint8Array | null,
): void {
  for (let row = 0; row < rect.height; row += 1) {
    for (let col = 0; col < rect.width; col += 1) {
      const offset = (rect.y + row) * docWidth + (rect.x + col)
      if (mask !== null && mask !== undefined && mask[offset] !== 1) continue
      writePaletteIndex(working, offset, 0, palette)
    }
  }
}

export function pasteClipboardIntoWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  docHeight: number,
  clipboard: PixelClipboard,
  destX: number,
  destY: number,
  palette: Palette,
): void {
  for (let row = 0; row < clipboard.height; row += 1) {
    const py = destY + row
    if (py < 0 || py >= docHeight) continue
    for (let col = 0; col < clipboard.width; col += 1) {
      const px = destX + col
      if (px < 0 || px >= docWidth) continue
      const idx = clipboard.indices[row * clipboard.width + col] ?? 0
      if (idx === 0) continue
      writePaletteIndex(working, py * docWidth + px, idx, palette)
    }
  }
}

export function flipWorkingBuffer(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  direction: 'horizontal' | 'vertical',
  palette: Palette,
  region?: SelectionRect | null,
): void {
  const rx = region ? region.x : 0
  const ry = region ? region.y : 0
  const rw = region ? region.width : width
  const rh = region ? region.height : height
  const snapshot = new Uint8Array(rw * rh)
  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      snapshot[y * rw + x] = working.readByte((ry + y) * width + (rx + x))
    }
  }
  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      const sx = direction === 'horizontal' ? rw - 1 - x : x
      const sy = direction === 'vertical' ? rh - 1 - y : y
      writePaletteIndex(working, (ry + y) * width + (rx + x), snapshot[sy * rw + sx] ?? 0, palette)
    }
  }
}

function readWorkingBytes(working: WorkingPixelBuffer): Uint8Array {
  const bytes = new Uint8Array(working.byteLength)
  for (let i = 0; i < working.byteLength; i += 1) {
    bytes[i] = working.readByte(i)
  }
  return bytes
}

export function rotateWorkingBuffer90(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  palette: Palette,
): void {
  const copy = readWorkingBytes(working)
  const size = Math.min(width, height)
  const ox = Math.floor((width - size) / 2)
  const oy = Math.floor((height - size) / 2)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const val = copy[(oy + y) * width + (ox + x)] ?? 0
      const nx = size - 1 - y
      const ny = x
      writePaletteIndex(working, (oy + ny) * width + (ox + nx), val, palette)
    }
  }
}

export function shiftWorkingBuffer(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  dx: number,
  dy: number,
  palette: Palette,
): void {
  const copy = readWorkingBytes(working)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sx = x - dx
      const sy = y - dy
      const val =
        sx >= 0 && sy >= 0 && sx < width && sy < height ? (copy[sy * width + sx] ?? 0) : 0
      writePaletteIndex(working, y * width + x, val, palette)
    }
  }
}

export function shiftSelectionInWorkingBuffer(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  region: SelectionRect,
  dx: number,
  dy: number,
  palette: Palette,
  mask?: Uint8Array | null,
): void {
  const snapshot = new Uint8Array(region.width * region.height)
  for (let ry = 0; ry < region.height; ry += 1) {
    for (let rx = 0; rx < region.width; rx += 1) {
      const px = region.x + rx
      const py = region.y + ry
      if (px >= 0 && py >= 0 && px < width && py < height) {
        const offset = py * width + px
        if (mask !== null && mask !== undefined && mask[offset] !== 1) continue
        snapshot[ry * region.width + rx] = working.readByte(offset)
        writePaletteIndex(working, offset, 0, palette)
      }
    }
  }
  for (let ry = 0; ry < region.height; ry += 1) {
    for (let rx = 0; rx < region.width; rx += 1) {
      const val = snapshot[ry * region.width + rx] ?? 0
      if (val === 0) continue
      const tx = region.x + rx + dx
      const ty = region.y + ry + dy
      if (tx >= 0 && ty >= 0 && tx < width && ty < height) {
        writePaletteIndex(working, ty * width + tx, val, palette)
      }
    }
  }
}

/** Add a 1px pixel-art outline around non-transparent pixels in the active cel. */
export function applyOutlineToWorking(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  outlineIndex: number,
  palette: Palette,
): boolean {
  const copy = readWorkingBytes(working)
  let changed = false
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((copy[y * width + x] ?? 0) !== 0) continue
      const touchesSolid = dirs.some(([dx, dy]) => {
        const nx = x + dx
        const ny = y + dy
        return nx >= 0 && ny >= 0 && nx < width && ny < height && (copy[ny * width + nx] ?? 0) !== 0
      })
      if (touchesSolid) {
        writePaletteIndex(working, y * width + x, outlineIndex, palette)
        changed = true
      }
    }
  }
  return changed
}

/** Replace all pixels matching targetIndex with replacementIndex across the active cel. */
export function replaceColorInWorking(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  targetIndex: number,
  replacementIndex: number,
  palette: Palette,
): boolean {
  if (targetIndex === replacementIndex) return false
  let changed = false
  for (let i = 0; i < width * height; i += 1) {
    if (working.readByte(i) === targetIndex) {
      writePaletteIndex(working, i, replacementIndex, palette)
      changed = true
    }
  }
  return changed
}

/**
 * Advanced Pixquare Color Bucket: supports contiguous/global matching, RGB tolerance,
 * Solid / Linear Gradient / Radial Gradient fill, dithering, shading, and selection mask clipping.
 */
export function computeFillRegionMask(
  working: WorkingPixelBuffer,
  startX: number,
  startY: number,
  width: number,
  height: number,
  palette: Palette,
  contiguous: boolean,
  tolerance: number,
  selectionMask?: Uint8Array | null,
): Uint8Array | null {
  if (startX < 0 || startY < 0 || startX >= width || startY >= height) return null
  const startOffset = startY * width + startX
  if (selectionMask !== null && selectionMask !== undefined && selectionMask[startOffset] === 0) {
    return null
  }
  const targetIndex = working.readByte(startOffset)
  const targetRgb = hexToRgb(palette.colors[targetIndex] ?? '#000000')
  const maxDistSq = tolerance * tolerance * 3

  const matches = (offset: number): boolean => {
    if (selectionMask !== null && selectionMask !== undefined && selectionMask[offset] === 0) {
      return false
    }
    const idx = working.readByte(offset)
    if (tolerance <= 0) return idx === targetIndex
    if (idx === targetIndex) return true
    if ((idx === 0) !== (targetIndex === 0)) return false
    const rgb = hexToRgb(palette.colors[idx] ?? '#000000')
    const dr = rgb.r - targetRgb.r
    const dg = rgb.g - targetRgb.g
    const db = rgb.b - targetRgb.b
    return dr * dr + dg * dg + db * db <= maxDistSq
  }

  const mask = new Uint8Array(width * height)
  let count = 0

  if (!contiguous) {
    for (let i = 0; i < width * height; i += 1) {
      if (matches(i)) {
        mask[i] = 1
        count += 1
      }
    }
    return count > 0 ? mask : null
  }

  const stack: number[] = [startX, startY]
  while (stack.length > 0) {
    const y = stack.pop()!
    const x = stack.pop()!
    const offset = y * width + x
    if (mask[offset] === 1) continue
    if (!matches(offset)) continue
    mask[offset] = 1
    count += 1
    if (x > 0) { stack.push(x - 1); stack.push(y) }
    if (x < width - 1) { stack.push(x + 1); stack.push(y) }
    if (y > 0) { stack.push(x); stack.push(y - 1) }
    if (y < height - 1) { stack.push(x); stack.push(y + 1) }
  }
  return count > 0 ? mask : null
}

/**
 * Compute fill / Magic Wand region mask by sampling the flattened visible composite RGBA8 buffer
 * across all layers (Pixquare `samplingMode === 'all-layers'`).
 */
export function computeCompositeFillRegionMask(
  compositeRgba: Uint8ClampedArray,
  startX: number,
  startY: number,
  width: number,
  height: number,
  contiguous: boolean,
  tolerance: number,
  selectionMask?: Uint8Array | null,
): Uint8Array | null {
  if (startX < 0 || startY < 0 || startX >= width || startY >= height) return null
  const startOffset = startY * width + startX
  if (selectionMask !== null && selectionMask !== undefined && selectionMask[startOffset] === 0) {
    return null
  }
  const sIdx = startOffset * 4
  const tr = compositeRgba[sIdx] ?? 0
  const tg = compositeRgba[sIdx + 1] ?? 0
  const tb = compositeRgba[sIdx + 2] ?? 0
  const ta = compositeRgba[sIdx + 3] ?? 0
  const maxDistSq = tolerance * tolerance * 4

  const matches = (offset: number): boolean => {
    if (selectionMask !== null && selectionMask !== undefined && selectionMask[offset] === 0) {
      return false
    }
    const idx = offset * 4
    const r = compositeRgba[idx] ?? 0
    const g = compositeRgba[idx + 1] ?? 0
    const b = compositeRgba[idx + 2] ?? 0
    const a = compositeRgba[idx + 3] ?? 0
    if (tolerance <= 0) return r === tr && g === tg && b === tb && a === ta
    const dr = r - tr
    const dg = g - tg
    const db = b - tb
    const da = a - ta
    return dr * dr + dg * dg + db * db + da * da <= maxDistSq
  }

  const mask = new Uint8Array(width * height)
  let count = 0

  if (!contiguous) {
    for (let i = 0; i < width * height; i += 1) {
      if (matches(i)) {
        mask[i] = 1
        count += 1
      }
    }
    return count > 0 ? mask : null
  }

  const stack: number[] = [startX, startY]
  while (stack.length > 0) {
    const y = stack.pop()!
    const x = stack.pop()!
    const offset = y * width + x
    if (mask[offset] === 1) continue
    if (!matches(offset)) continue
    mask[offset] = 1
    count += 1
    if (x > 0) { stack.push(x - 1); stack.push(y) }
    if (x < width - 1) { stack.push(x + 1); stack.push(y) }
    if (y > 0) { stack.push(x); stack.push(y - 1) }
    if (y < height - 1) { stack.push(x); stack.push(y + 1) }
  }
  return count > 0 ? mask : null
}

function nearestPaletteIndexForRgb(palette: Palette, r: number, g: number, b: number): number {
  let bestIndex = 1
  let bestDist = Infinity
  for (let i = 1; i < palette.colors.length; i += 1) {
    const c = hexToRgb(palette.colors[i]!)
    const dist = (c.r - r) ** 2 + (c.g - g) ** 2 + (c.b - b) ** 2
    if (dist < bestDist) {
      bestDist = dist
      bestIndex = i
    }
  }
  return bestIndex
}

export function applyAdvancedBucketFill(
  working: WorkingPixelBuffer,
  doc: ProjectDocument,
  startPoint: Point,
  endPoint: Point,
  primaryHex: string,
  secondaryHex: string,
  options: BucketOptions,
  shading: ShadingMode = 'off',
  selectionMask?: Uint8Array | null,
): { document: ProjectDocument; changed: boolean } {
  const { width, height } = doc.canvas
  const mask =
    options.samplingMode === 'all-layers'
      ? computeCompositeFillRegionMask(
          compositeDocument(doc, doc.activeFrameId),
          startPoint.x,
          startPoint.y,
          width,
          height,
          options.contiguous,
          options.tolerance,
          selectionMask,
        )
      : computeFillRegionMask(
          working,
          startPoint.x,
          startPoint.y,
          width,
          height,
          doc.palette,
          options.contiguous,
          options.tolerance,
          selectionMask,
        )
  if (mask === null) return { document: doc, changed: false }

  let nextDoc = doc
  if (options.fillMode === 'solid') {
    const resolved = resolveColorIndex(nextDoc, primaryHex)
    if (resolved === null) return { document: doc, changed: false }
    nextDoc = resolved.document
    let changed = false
    for (let i = 0; i < width * height; i += 1) {
      if (mask[i] !== 1) continue
      const existing = working.readByte(i)
      const target =
        shading !== 'off' ? shadePaletteIndex(existing, nextDoc.palette, shading) : resolved.index
      if (existing !== target) {
        writePaletteIndex(working, i, target, nextDoc.palette)
        changed = true
      }
    }
    return { document: nextDoc, changed }
  }

  // Gradient fill: build a smooth/dithered ramp in palette if room, or match nearest.
  const steps = Math.min(8, Math.max(2, 256 - nextDoc.palette.colors.length))
  const rampHexes = generateColorRamp(primaryHex, secondaryHex, steps)
  for (const hex of rampHexes) {
    const res = resolveColorIndex(nextDoc, hex)
    if (res !== null) nextDoc = res.document
  }

  const c1 = hexToRgb(primaryHex)
  const c2 = hexToRgb(secondaryHex)
  const dx = endPoint.x - startPoint.x
  const dy = endPoint.y - startPoint.y
  const lenSq = Math.max(1, dx * dx + dy * dy)
  const radius = Math.max(1, Math.hypot(dx, dy))

  let changed = false
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = y * width + x
      if (mask[offset] !== 1) continue
      let t =
        options.fillMode === 'radial-gradient'
          ? Math.hypot(x - startPoint.x, y - startPoint.y) / radius
          : ((x - startPoint.x) * dx + (y - startPoint.y) * dy) / lenSq
      t = Math.min(1, Math.max(0, t))

      if (options.ditherPattern !== 'none') {
        const ditherBias = matchesDitherPattern(x, y, options.ditherPattern) ? -0.14 : 0.14
        t = Math.min(1, Math.max(0, t + ditherBias))
      }

      const r = c1.r + (c2.r - c1.r) * t
      const g = c1.g + (c2.g - c1.g) * t
      const b = c1.b + (c2.b - c1.b) * t
      const index = nearestPaletteIndexForRgb(nextDoc.palette, r, g, b)
      if (working.readByte(offset) !== index) {
        writePaletteIndex(working, offset, index, nextDoc.palette)
        changed = true
      }
    }
  }
  return { document: nextDoc, changed }
}

/** Merge an upper raster layer onto the raster layer directly below it across all frames. */
export function mergeLayerDown(
  doc: ProjectDocument,
  upperLayerId: Id,
): { document: ProjectDocument; nextActiveLayerId: Id } | null {
  const idx = doc.rootLayerIds.indexOf(upperLayerId)
  if (idx <= 0) return null
  const lowerLayerId = doc.rootLayerIds[idx - 1]
  if (lowerLayerId === undefined) return null
  const upperLayer = doc.layers[upperLayerId]
  const lowerLayer = doc.layers[lowerLayerId]
  if (
    upperLayer === undefined ||
    lowerLayer === undefined ||
    upperLayer.kind !== 'raster' ||
    lowerLayer.kind !== 'raster'
  ) {
    return null
  }

  let nextDoc = doc
  const { width, height } = doc.canvas
  const totalPixels = width * height
  const upperAlpha = clampUnit(upperLayer.opacity / 100)
  const lowerAlpha = clampUnit(lowerLayer.opacity / 100)
  const lowerIsBase = isBaseLayer(doc, lowerLayerId)

  for (const frame of doc.frames) {
    const upperCel = findCel(nextDoc, upperLayerId, frame.id)
    const lowerCel = findCel(nextDoc, lowerLayerId, frame.id)
    if (upperCel === null || lowerCel === null) continue
    if (upperCel.buffer.kind !== 'indexed8' || lowerCel.buffer.kind !== 'indexed8') continue

    const lowerWorking = createWorkingFromImmutable(lowerCel.buffer)
    const lowerRgba = convertIndexed8ToRgba8(
      lowerCel.buffer,
      nextDoc.palette,
      lowerIsBase ? PAPER_INDEX_0 : EMPTY_INDEX_0,
    )
    const upperRgba = convertIndexed8ToRgba8(upperCel.buffer, nextDoc.palette, EMPTY_INDEX_0)

    for (let p = 0; p < totalPixels; p += 1) {
      const uIdx = upperCel.buffer.data.byteAt(p)
      if (uIdx === 0 || upperAlpha === 0) continue
      const off = p * 4
      if (upperAlpha >= 1 && upperLayer.blend === 'normal') {
        writePaletteIndex(lowerWorking, p, uIdx, nextDoc.palette)
        continue
      }
      const scratch = new Uint8ClampedArray(4)
      scratch[0] = lowerRgba.data.byteAt(off)
      scratch[1] = lowerRgba.data.byteAt(off + 1)
      scratch[2] = lowerRgba.data.byteAt(off + 2)
      scratch[3] = Math.round(lowerRgba.data.byteAt(off + 3) * lowerAlpha)
      compositePixelWithBlend(
        scratch,
        0,
        upperRgba.data.byteAt(off),
        upperRgba.data.byteAt(off + 1),
        upperRgba.data.byteAt(off + 2),
        (upperRgba.data.byteAt(off + 3) / 255) * upperAlpha,
        upperLayer.blend,
      )
      const nearest = nearestPaletteIndexForRgb(
        nextDoc.palette,
        scratch[0]!,
        scratch[1]!,
        scratch[2]!,
      )
      writePaletteIndex(lowerWorking, p, nearest, nextDoc.palette)
    }
    nextDoc = setCelBuffer(nextDoc, lowerCel.id, commitWorkingBuffer(lowerWorking))
  }

  nextDoc = removeLayer(nextDoc, upperLayerId)
  return { document: nextDoc, nextActiveLayerId: lowerLayerId }
}

/** Update a layer's blend mode safely. */
export function setLayerBlendMode(
  doc: ProjectDocument,
  layerId: Id,
  blend: LayerBlendMode,
): ProjectDocument {
  const layer = doc.layers[layerId]
  if (layer === undefined || layer.blend === blend) return doc
  return {
    ...doc,
    layers: {
      ...doc.layers,
      [layerId]: { ...layer, blend },
    },
  }
}

/** Duplicate an existing layer (including its active cel buffer across all frames). */
export function duplicateLayerInDocument(
  document: ProjectDocument,
  sourceLayerId: Id,
): { document: ProjectDocument; newLayerId: Id } | null {
  const source = document.layers[sourceLayerId]
  if (source === undefined || source.kind !== 'raster') return null
  let next = addLayer(document, {
    name: `${source.name} copy`,
    kind: 'raster',
    opacity: source.opacity,
    blend: source.blend,
    visible: source.visible,
    alphaLock: source.alphaLock,
  })
  const newLayerId = next.rootLayerIds[next.rootLayerIds.length - 1]
  if (newLayerId === undefined) return null
  for (const frame of document.frames) {
    const srcCel = findCel(document, sourceLayerId, frame.id)
    const dstCel = findCel(next, newLayerId, frame.id)
    if (srcCel !== null && dstCel !== null) {
      next = setCelBuffer(next, dstCel.id, srcCel.buffer)
    }
  }
  return { document: next, newLayerId }
}

/** Replace the entire document palette (e.g. preset load or sort) while preserving bounds. */
export function replaceDocumentPalette(
  document: ProjectDocument,
  colors: readonly string[],
): ProjectDocument {
  const normalized = colors.map((c) => c.toLowerCase())
  if (normalized.length === 0) return document
  const nextPalette = createPalette(document.palette.id, normalized.slice(0, 256), document.palette.indexed)
  return { ...document, palette: nextPalette }
}

/** Reorder a palette color from `fromIndex` to `toIndex` and remap all indexed8 cels safely. */
export function reorderPaletteWithRemap(
  document: ProjectDocument,
  fromIndex: number,
  toIndex: number,
): ProjectDocument {
  const len = document.palette.colors.length
  if (
    fromIndex <= 0 ||
    toIndex <= 0 ||
    fromIndex >= len ||
    toIndex >= len ||
    fromIndex === toIndex
  ) {
    return document
  }
  const colors = [...document.palette.colors]
  const [moved] = colors.splice(fromIndex, 1)
  if (moved === undefined) return document
  colors.splice(toIndex, 0, moved)

  const remap = new Uint8Array(256)
  for (let i = 0; i < 256; i += 1) remap[i] = i
  // Build inverse mapping: oldColor -> newIndex
  for (let oldIdx = 0; oldIdx < len; oldIdx += 1) {
    const oldColor = document.palette.colors[oldIdx]
    const newIdx = colors.indexOf(oldColor!)
    if (newIdx >= 0) remap[oldIdx] = newIdx
  }

  const nextPalette = createPalette(document.palette.id, colors, document.palette.indexed)
  let nextDoc: ProjectDocument = { ...document, palette: nextPalette }

  for (const cel of Object.values(document.cels)) {
    if (cel.buffer.kind !== 'indexed8') continue
    const working = createWorkingFromImmutable(cel.buffer)
    const total = working.width * working.height
    for (let p = 0; p < total; p += 1) {
      const oldVal = working.readByte(p)
      const mapped = remap[oldVal] ?? oldVal
      if (mapped !== oldVal) working.writeByte(p, mapped)
    }
    nextDoc = setCelBuffer(nextDoc, cel.id, commitWorkingBuffer(working))
  }
  return nextDoc
}

// --- Color model math for Pixquare HSV / HSL / RGB Picker & Ramp Generator ---

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '')
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16)
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 }
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 }
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0')
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`
}

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
    else if (max === gn) h = ((bn - rn) / d + 2) / 6
    else h = ((rn - gn) / d + 4) / 6
  }
  const s = max === 0 ? 0 : d / max
  return { h: Math.round(h * 360), s: Math.round(s * 100), v: Math.round(max * 100) }
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hn = ((h % 360) + 360) % 360
  const sn = Math.min(100, Math.max(0, s)) / 100
  const vn = Math.min(100, Math.max(0, v)) / 100
  const c = vn * sn
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1))
  const m = vn - c
  let rn = 0
  let gn = 0
  let bn = 0
  if (hn < 60) [rn, gn, bn] = [c, x, 0]
  else if (hn < 120) [rn, gn, bn] = [x, c, 0]
  else if (hn < 180) [rn, gn, bn] = [0, c, x]
  else if (hn < 240) [rn, gn, bn] = [0, x, c]
  else if (hn < 300) [rn, gn, bn] = [x, 0, c]
  else [rn, gn, bn] = [c, 0, x]
  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  }
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h /= 6
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) }
}

export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hn = (((h % 360) + 360) % 360) / 360
  const sn = Math.min(100, Math.max(0, s)) / 100
  const ln = Math.min(100, Math.max(0, l)) / 100
  if (sn === 0) {
    const val = Math.round(ln * 255)
    return { r: val, g: val, b: val }
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn
  const p = 2 * ln - q
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  }
}

export function generateColorRamp(startHex: string, endHex: string, steps: number): string[] {
  const count = Math.max(2, Math.min(16, Math.round(steps)))
  const a = hexToRgb(startHex)
  const b = hexToRgb(endHex)
  const result: string[] = []
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1)
    result.push(
      rgbToHex(
        a.r + (b.r - a.r) * t,
        a.g + (b.g - a.g) * t,
        a.b + (b.b - a.b) * t,
      ),
    )
  }
  return result
}

export function sortPaletteColors(
  colors: readonly string[],
  mode: 'hue' | 'luminance',
): string[] {
  if (colors.length <= 2) return [...colors]
  const [paper, ...rest] = colors
  const sorted = [...rest].sort((a, b) => {
    const ra = hexToRgb(a)
    const rb = hexToRgb(b)
    if (mode === 'luminance') {
      const la = 0.2126 * ra.r + 0.7152 * ra.g + 0.0722 * ra.b
      const lb = 0.2126 * rb.r + 0.7152 * rb.g + 0.0722 * rb.b
      return la - lb
    }
    const ha = rgbToHsv(ra.r, ra.g, ra.b)
    const hb = rgbToHsv(rb.r, rb.g, rb.b)
    if (ha.h !== hb.h) return ha.h - hb.h
    return ha.v - hb.v
  })
  return paper !== undefined ? [paper, ...sorted] : sorted
}
