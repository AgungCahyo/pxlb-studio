import {
  applyDocumentColorMode,
  addFrame,
  addLayer,
  addPaletteColorToDocument,
  createDocument,
  createEmptyPixelBuffer,
  createPalette,
  createPixelBufferFromBytes,
  findCel,
  linkCel,
  moveLayer,
  removeDocumentEffect,
  removeFrame,
  removeLayer,
  renameLayer,
  setCelBuffer,
  setCelCustomData,
  setCelOffset,
  setCelOpacity,
  setCelZIndexOverride,
  setLayerCollapsed,
  setLayerColorTag,
  setLayerClippingMask,
  setLayerFxOutline,
  setLayerLocked,
  setLayerMetadata,
  setLayerOpacity,
  setLayerVisibility,
  unlinkCel,
  UNASSIGNED_TILE_INDEX,
  type AddLayerOptions,
  type Cel,
  type CelBufferStateOptions,
  type Id,
  type LayerKind,
  type LayerNode,
  type MagicLayerConfig,
  type OffCanvasPixel,
  type Palette,
  type PaletteArrangement,
  type PixelBuffer,
  type PixelColorMode,
  type ProjectDocument,
  type GridConfig,
  type ReferenceFrameData,
  type TilemapContent,
  type TilemapLayerConfig,
} from '@pxlb/document'
import { snapPointToUnifiedGrid } from './grid/gridSnapping'
import { snapPointToPixelGrid } from './grid/perspectiveGuides'
import {
  clampPaletteColumns,
  resolvePaletteArrangement,
  syncPaletteLayoutSlots,
} from './palettePlacement'
import {
  commitWorkingBuffer,
  convertIndexed8ToRgba8,
  createWorkingFromImmutable,
  isTransparentIndexedIndex,
  parsePaletteColor,
  readRgbaPixel,
  writePaletteIndex,
  writeRgbaPixel,
  type IndexedTransparencyPolicy,
  type RgbaColor,
  type WorkingPixelBuffer,
} from '@pxlb/engine'

import {
  applyDocumentEffectStack,
  applyEffectListToRgba,
  applyLayerScopedEffects,
  hasActiveDocumentEffects,
} from './effects/applyEffectStack'

export type ToolId =
  | 'move'
  | 'brush'
  | 'eraser'
  | 'line'
  | 'rect'
  | 'selection'
  | 'fill'
  | 'eyedropper'
  | 'liquify'
  | 'pan'
  | 'light-brush'
  | 'light-beam'
  | 'light-streak'
  | 'light-trail'
  | 'neon-pen'

export type ShapeMode =
  | 'rect-outline'
  | 'rect-filled'
  | 'ellipse-outline'
  | 'ellipse-filled'
  | 'polygon-outline'
  | 'polygon-filled'

export type BrushMode =
  | 'square'
  | 'round'
  | 'dither'
  | 'spray'
  | 'spray-opacity'
  | 'jumble'
  | 'contour'
  | 'blur'
  | 'custom'

export type DitherPattern =
  | 'bayer-4x4'
  | 'bayer-2x2'
  | 'checker-50'
  | 'diagonal'
  | 'stripe-h'
  | 'stripe-v'
  | 'noise'

export type ShadingMode = 'off' | 'lighten' | 'darken'

export type SelectionShapeType = 'box' | 'ellipse' | 'lasso' | 'polygon' | 'wand'

export type SelectionCombineMode = 'replace' | 'add' | 'subtract' | 'intersect' | 'xor'

export type SamplingMode = 'current-layer' | 'all-layers' | 'specific-layer'

export type BucketFillMode = 'solid' | 'linear-gradient' | 'radial-gradient'

export interface BucketOptions {
  readonly contiguous: boolean
  readonly tolerance: number
  readonly fillMode: BucketFillMode
  readonly ditherPattern: 'none' | DitherPattern
  readonly samplingMode?: SamplingMode
  readonly samplingLayerId?: Id | null
  readonly diagonal?: boolean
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
  'hue',
  'saturation',
  'color',
  'luminosity',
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
  readonly offCanvasCoords?: readonly Point[]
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
  readonly backwardColor?: string
  readonly forwardColor?: string
  readonly loopWrap?: boolean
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

export function resolveCommunityPalettePreset(
  hint: string | null | undefined,
): { readonly presetKey: string; readonly colors: readonly string[] } | null {
  if (!hint) return null
  const norm = hint
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, '')
  if (norm === '') return null
  for (const [key, colors] of Object.entries(PALETTE_PRESETS)) {
    const keyNorm = key
      .toLowerCase()
      .replace(/\([^)]*\)/g, '')
      .replace(/[^a-z0-9]+/g, '')
    if (keyNorm === norm || keyNorm.includes(norm) || norm.includes(keyNorm)) {
      return { presetKey: key, colors }
    }
  }
  return null
}

const EMPTY_INDEX_0: IndexedTransparencyPolicy = Object.freeze({ mode: 'empty-index-0' })
const PAPER_INDEX_0: IndexedTransparencyPolicy = Object.freeze({ mode: 'paper-index-0' })

export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 24

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return MIN_ZOOM
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
  return Math.round(clamped * 1000) / 1000
}

export type NewDocumentBackground =
  | { readonly kind: 'solid'; readonly color: string }
  | { readonly kind: 'transparent' }

export function createEditorDocument(
  width = 32,
  height = 32,
  title = 'Untitled',
  paletteColors: readonly string[] = STUDIO_PALETTE,
  colorMode: PixelColorMode = 'indexed8',
  background?: NewDocumentBackground,
  id?: string,
): EditorSnapshot {
  const effectivePalette =
    colorMode === 'indexed8' && background?.kind === 'solid'
      ? [background.color, ...paletteColors.slice(1)]
      : [...paletteColors]
  let document = createDocument({
    ...(id ? { id } : {}),
    width,
    height,
    title,
    colorMode,
    paletteColors: effectivePalette,
  })
  const baseId = document.rootLayerIds[0]
  if (baseId === undefined) throw new Error('Document has no base layer')
  document = renameLayer(document, baseId, 'Base')
  if (background?.kind === 'transparent') {
    if (colorMode === 'indexed8') {
      document = setLayerVisibility(document, baseId, false)
    }
  } else if (colorMode === 'rgba8') {
    const baseCel = findCel(document, baseId, document.activeFrameId)
    if (baseCel !== null) {
      const paperHex =
        background?.kind === 'solid' ? background.color : (document.palette.colors[0] ?? '#ffffff')
      const paper = hexToRgb(paperHex)
      const working = createWorkingFromImmutable(baseCel.buffer)
      for (let p = 0; p < width * height; p += 1) {
        writeRgbaPixel(working, p, { r: paper.r, g: paper.g, b: paper.b, a: 255 })
      }
      document = setCelBuffer(document, baseCel.id, commitWorkingBuffer(working))
    }
  }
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

export function isLayerEffectivelyLocked(document: ProjectDocument, layerId: Id): boolean {
  let current: LayerNode | undefined = document.layers[layerId]
  if (current === undefined) return true
  const seen = new Set<Id>()
  while (current !== undefined) {
    if (seen.has(current.id)) return true
    seen.add(current.id)
    if (current.locked) return true
    current = current.parentId !== null ? document.layers[current.parentId] : undefined
  }
  return false
}

export function isLayerEffectivelyVisible(document: ProjectDocument, layerId: Id): boolean {
  let current: LayerNode | undefined = document.layers[layerId]
  if (current === undefined) return false
  const seen = new Set<Id>()
  while (current !== undefined) {
    if (seen.has(current.id)) return false
    seen.add(current.id)
    if (!current.visible) return false
    current = current.parentId !== null ? document.layers[current.parentId] : undefined
  }
  return true
}

export interface FlattenedLayerRow {
  readonly layerId: Id
  readonly parentId: Id | null
  readonly depth: number
}

/**
 * Returns layers in visual top-to-bottom order matching the Timeline/Layers panel,
 * recursively expanding non-collapsed nested groups.
 */
export function flattenVisibleLayerTree(document: ProjectDocument): FlattenedLayerRow[] {
  const rows: FlattenedLayerRow[] = []
  const visited = new Set<Id>()
  const visit = (layerId: Id, parentId: Id | null, depth: number): void => {
    if (visited.has(layerId)) return
    const layer = document.layers[layerId]
    if (layer === undefined) return
    visited.add(layerId)
    rows.push({ layerId, parentId, depth })
    if (layer.kind === 'group' && layer.collapsed !== true) {
      const children = [...layer.children].reverse()
      for (const childId of children) {
        visit(childId, layerId, depth + 1)
      }
    }
  }
  const roots = [...document.rootLayerIds].reverse()
  for (const rootId of roots) {
    visit(rootId, null, 0)
  }
  return rows
}

/** Collect all layer IDs in bottom-to-top order, recursively traversing nested groups. */
export function getAllLayerIdsBottomToTop(document: ProjectDocument): Id[] {
  const ids: Id[] = []
  const visited = new Set<Id>()
  const visit = (layerId: Id): void => {
    if (visited.has(layerId)) return
    const layer = document.layers[layerId]
    if (layer === undefined) return
    visited.add(layerId)
    if (layer.kind === 'group') {
      for (const childId of layer.children) {
        visit(childId)
      }
    }
    ids.push(layerId)
  }
  for (const rootId of document.rootLayerIds) {
    visit(rootId)
  }
  return ids
}

export function getEditableLayerCel(
  document: ProjectDocument,
  layerId: Id,
  frameId: Id = document.activeFrameId,
) {
  const layer = document.layers[layerId]
  if (layer === undefined) return null
  if (layer.kind === 'group' || layer.kind === 'reference') return null
  if (layer.kind === 'magic') {
    const sourceFrameId = document.frames[0]?.id ?? frameId
    return findCel(document, layerId, sourceFrameId) ?? findCel(document, layerId, frameId)
  }
  return findCel(document, layerId, frameId)
}

export function transparencyPolicyFor(
  document: ProjectDocument,
  layerId: Id,
): IndexedTransparencyPolicy {
  return isBaseLayer(document, layerId) ? PAPER_INDEX_0 : EMPTY_INDEX_0
}

function requireActiveCel(document: ProjectDocument, layerId: Id) {
  const cel = getEditableLayerCel(document, layerId, document.activeFrameId)
  if (cel === null) throw new Error('Active layer has no cel in the active frame')
  return cel
}

export function packRgbaU32(r: number, g: number, b: number, a: number): number {
  return (((r & 0xff) << 24) | ((g & 0xff) << 16) | ((b & 0xff) << 8) | (a & 0xff)) >>> 0
}

export function unpackRgbaU32(value: number): RgbaColor {
  return {
    r: (value >>> 24) & 0xff,
    g: (value >>> 16) & 0xff,
    b: (value >>> 8) & 0xff,
    a: value & 0xff,
  }
}

export function readWorkingPixelValue(working: WorkingPixelBuffer, pixelIndex: number): number {
  if (working.kind === 'indexed8') return working.readByte(pixelIndex)
  const c = readRgbaPixel(working, pixelIndex)
  return packRgbaU32(c.r, c.g, c.b, c.a)
}

export function writeWorkingPixelValue(
  working: WorkingPixelBuffer,
  pixelIndex: number,
  value: number,
  palette: Palette,
): void {
  if (working.kind === 'indexed8') {
    writePaletteIndex(working, pixelIndex, value & 0xff, palette)
  } else {
    writeRgbaPixel(working, pixelIndex, unpackRgbaU32(value))
  }
}

export function isWorkingPixelZero(working: WorkingPixelBuffer, pixelIndex: number): boolean {
  if (working.kind === 'indexed8') return working.readByte(pixelIndex) === 0
  return working.readByte(pixelIndex * 4 + 3) === 0
}

export function clearWorkingPixel(
  working: WorkingPixelBuffer,
  pixelIndex: number,
  palette: Palette,
): void {
  if (working.kind === 'indexed8') {
    writePaletteIndex(working, pixelIndex, 0, palette)
  } else {
    writeRgbaPixel(working, pixelIndex, { r: 0, g: 0, b: 0, a: 0 })
  }
}

export interface ColorResolution {
  readonly document: ProjectDocument
  readonly index: number
}

/**
 * Resolve an active color to a palette index (optionally starting at `minIndex`, e.g. `1` on
 * non-base `EMPTY_INDEX_0` layers so drawing with the base/paper color does not write transparent `0`),
 * appending it when there is room.
 */
export function resolveColorIndex(
  document: ProjectDocument,
  color: string,
  minIndex = 0,
): ColorResolution | null {
  const normalized = color.toLowerCase()
  const existing = document.palette.colors.findIndex(
    (entry, index) => index >= minIndex && entry === normalized,
  )
  if (existing >= minIndex) return { document, index: existing }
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

/** Chain Bresenham line segments across ordered vertices, deduplicating shared junction pixels. */
export function polylinePoints(vertices: readonly Point[]): Point[] {
  if (vertices.length === 0) return []
  if (vertices.length === 1) {
    const only = vertices[0]!
    return [{ x: Math.round(only.x), y: Math.round(only.y) }]
  }
  const points: Point[] = []
  for (let i = 1; i < vertices.length; i += 1) {
    const segment = linePoints(vertices[i - 1]!, vertices[i]!)
    for (let j = i === 1 ? 0 : 1; j < segment.length; j += 1) {
      points.push(segment[j]!)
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
  const { working, preservedOffCanvas } = materializeCelForCanvasEdit(document, cel)
  const isRgba = working.kind === 'rgba8'
  const isBase = isBaseLayer(document, activeLayerId)
  const rgbaColor: RgbaColor =
    paletteIndex === 0 && !isBase
      ? { r: 0, g: 0, b: 0, a: 0 }
      : { ...hexToRgb(document.palette.colors[paletteIndex] ?? '#000000'), a: 255 }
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
    const off = point.y * document.canvas.width + point.x
    if (isRgba) {
      writeRgbaPixel(working, off, rgbaColor)
    } else {
      writePaletteIndex(working, off, paletteIndex, document.palette)
    }
    changed = true
  }

  if (!changed) return document
  return syncLinkedCelBuffer(document, cel.id, commitWorkingBuffer(working), {
    offsetX: 0,
    offsetY: 0,
    offCanvasPixels: preservedOffCanvas,
  })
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

function hslLum(r: number, g: number, b: number): number {
  return 0.3 * r + 0.59 * g + 0.11 * b
}

function hslSat(r: number, g: number, b: number): number {
  return Math.max(r, g, b) - Math.min(r, g, b)
}

function clipColor(r: number, g: number, b: number): [number, number, number] {
  const l = hslLum(r, g, b)
  const n = Math.min(r, g, b)
  const x = Math.max(r, g, b)
  let rn = r
  let gn = g
  let bn = b
  if (n < 0) {
    const d = Math.max(1e-5, l - n)
    rn = l + ((rn - l) * l) / d
    gn = l + ((gn - l) * l) / d
    bn = l + ((bn - l) * l) / d
  }
  if (x > 1) {
    const d = Math.max(1e-5, x - l)
    rn = l + ((rn - l) * (1 - l)) / d
    gn = l + ((gn - l) * (1 - l)) / d
    bn = l + ((bn - l) * (1 - l)) / d
  }
  return [clampUnit(rn), clampUnit(gn), clampUnit(bn)]
}

function setLum(r: number, g: number, b: number, l: number): [number, number, number] {
  const d = l - hslLum(r, g, b)
  return clipColor(r + d, g + d, b + d)
}

function setSat(r: number, g: number, b: number, s: number): [number, number, number] {
  const arr: [number, number][] = [
    [0, r],
    [1, g],
    [2, b],
  ]
  arr.sort((a, b) => a[1] - b[1])
  const minItem = arr[0]!
  const midItem = arr[1]!
  const maxItem = arr[2]!
  const minVal = minItem[1]
  const midVal = midItem[1]
  const maxVal = maxItem[1]
  const out = [0, 0, 0]
  if (maxVal > minVal) {
    out[midItem[0]] = ((midVal - minVal) * s) / (maxVal - minVal)
    out[maxItem[0]] = s
  }
  return [out[0]!, out[1]!, out[2]!]
}

function blendRgbHsl(
  br: number,
  bg: number,
  bb: number,
  sr: number,
  sg: number,
  sb: number,
  mode: string,
): [number, number, number] {
  switch (mode) {
    case 'hue': {
      const [r1, g1, b1] = setSat(sr, sg, sb, hslSat(br, bg, bb))
      return setLum(r1, g1, b1, hslLum(br, bg, bb))
    }
    case 'saturation': {
      const [r1, g1, b1] = setSat(br, bg, bb, hslSat(sr, sg, sb))
      return setLum(r1, g1, b1, hslLum(br, bg, bb))
    }
    case 'color':
      return setLum(sr, sg, sb, hslLum(br, bg, bb))
    case 'luminosity':
      return setLum(br, bg, bb, hslLum(sr, sg, sb))
    default:
      return [sr, sg, sb]
  }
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

  let cr = snr
  let cg = sng
  let cb = snb
  if (destinationAlpha > 0 && blendMode !== 'normal') {
    if (
      blendMode === 'hue' ||
      blendMode === 'saturation' ||
      blendMode === 'color' ||
      blendMode === 'luminosity'
    ) {
      ;[cr, cg, cb] = blendRgbHsl(br, bg, bb, snr, sng, snb, blendMode)
    } else {
      cr = blendChannel(br, snr, blendMode)
      cg = blendChannel(bg, sng, blendMode)
      cb = blendChannel(bb, snb, blendMode)
    }
  }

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

export function encodeRgbaToBase64(bytes: Uint8Array | Uint8ClampedArray): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

export function decodeBase64ToRgba(base64: string): Uint8ClampedArray {
  const binary = atob(base64)
  const bytes = new Uint8ClampedArray(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

const decodedReferenceCache = new Map<string, Uint8ClampedArray>()

function getDecodedReferenceBytes(frame: ReferenceFrameData): Uint8ClampedArray | null {
  if (!frame.rgbaBase64) return null
  let cached = decodedReferenceCache.get(frame.rgbaBase64)
  if (cached === undefined) {
    try {
      cached = decodeBase64ToRgba(frame.rgbaBase64)
      decodedReferenceCache.set(frame.rgbaBase64, cached)
    } catch {
      return null
    }
  }
  return cached
}

function evaluateMagicEasing(
  t: number,
  easing: MagicLayerConfig['easing'] = 'linear',
): number {
  const u = clampUnit(t)
  if (easing === 'ease-in') return u * u
  if (easing === 'ease-out') return 1 - (1 - u) * (1 - u)
  if (easing === 'ease-in-out') {
    return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
  }
  return u
}

export function computeMagicFrameOffset(
  config: MagicLayerConfig | undefined,
  frameIndex: number,
  totalFrames = 8,
): { readonly dx: number; readonly dy: number; readonly opacityScale: number; readonly wrap: boolean } {
  const effect = config?.effect ?? 'static'
  const speed = config?.speed ?? 1
  const amplitude = config?.amplitude ?? 2
  if (frameIndex <= 0 || effect === 'static') return { dx: 0, dy: 0, opacityScale: 1, wrap: false }
  if (effect === 'scroll-x') {
    return { dx: Math.round(frameIndex * speed), dy: 0, opacityScale: 1, wrap: true }
  }
  if (effect === 'scroll-y') {
    return { dx: 0, dy: Math.round(frameIndex * speed), opacityScale: 1, wrap: true }
  }
  if (effect === 'float') {
    const dy = Math.round(Math.sin((frameIndex * speed * Math.PI) / 4) * amplitude)
    return { dx: 0, dy, opacityScale: 1, wrap: false }
  }
  if (effect === 'bounce') {
    const dy = Math.round(-Math.abs(Math.sin((frameIndex * speed * Math.PI) / 4)) * amplitude)
    return { dx: 0, dy, opacityScale: 1, wrap: false }
  }
  if (effect === 'tween') {
    const rawProgress = totalFrames > 1 ? frameIndex / (totalFrames - 1) : 0
    const eased = evaluateMagicEasing(rawProgress, config?.easing ?? 'linear')
    const dx = Math.round(eased * amplitude * speed * 2)
    const dy = Math.round(eased * (config?.tweenY ?? 0))
    const targetOpacity = config?.tweenOpacity !== undefined ? clampUnit(config.tweenOpacity / 100) : 1
    const opacityScale = 1 + (targetOpacity - 1) * eased
    return { dx, dy, opacityScale, wrap: false }
  }
  if (effect === 'wave' || effect === 'skew') {
    return { dx: 0, dy: 0, opacityScale: 1, wrap: false }
  }
  // 'shake' deterministic per frame index
  const hashX = Math.sin(frameIndex * 12.9898 * speed) * 43758.5453
  const hashY = Math.sin(frameIndex * 78.233 * speed) * 43758.5453
  const dx = Math.round(((hashX - Math.floor(hashX)) * 2 - 1) * amplitude)
  const dy = Math.round(((hashY - Math.floor(hashY)) * 2 - 1) * amplitude)
  return { dx, dy, opacityScale: 1, wrap: false }
}

function applyFxOutlineToRgba(
  layerRgba: Uint8ClampedArray,
  width: number,
  height: number,
  outlineHex: string,
): Uint8ClampedArray {
  const rgb = hexToRgb(outlineHex)
  const out = new Uint8ClampedArray(layerRgba)
  const dirs = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
  ] as const
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const off = (y * width + x) * 4
      if ((layerRgba[off + 3] ?? 0) > 0) continue
      const touches = dirs.some(([dx, dy]) => {
        const nx = x + dx
        const ny = y + dy
        return nx >= 0 && ny >= 0 && nx < width && ny < height && (layerRgba[(ny * width + nx) * 4 + 3] ?? 0) > 0
      })
      if (touches) {
        out[off] = rgb.r
        out[off + 1] = rgb.g
        out[off + 2] = rgb.b
        out[off + 3] = 255
      }
    }
  }
  return out
}

export function hasActiveLayerFx(layer: LayerNode): boolean {
  return Boolean(
    layer.fxOutline ||
      layer.fxColorOverlay ||
      layer.fxPattern ||
      layer.fxAntiAlias,
  )
}

export function applyLayerFxToRgba(
  layerRgba: Uint8ClampedArray,
  width: number,
  height: number,
  layer: LayerNode,
  document?: ProjectDocument,
  forExport = false,
): Uint8ClampedArray {
  const hasScopedEffects = Boolean(
    document?.effects?.some(
      (fx) =>
        fx.enabled &&
        (!forExport || fx.includeInExport !== false) &&
        fx.scope === 'layer' &&
        fx.targetLayerId === layer.id,
    ),
  )
  if (!hasActiveLayerFx(layer) && !hasScopedEffects) return layerRgba
  let current = hasActiveLayerFx(layer) ? new Uint8ClampedArray(layerRgba) : layerRgba

  if (layer.fxColorOverlay) {
    const rgb = hexToRgb(layer.fxColorOverlay)
    for (let p = 0; p < width * height; p += 1) {
      const off = p * 4
      if ((current[off + 3] ?? 0) === 0) continue
      current[off] = rgb.r
      current[off + 1] = rgb.g
      current[off + 2] = rgb.b
    }
  }

  if (layer.fxPattern) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const off = (y * width + x) * 4
        if ((current[off + 3] ?? 0) === 0) continue
        let tint = 0
        if (layer.fxPattern === 'checker') {
          tint = ((x + y) & 1) === 0 ? 18 : -18
        } else if (layer.fxPattern === 'stripes') {
          tint = (x + y) % 3 === 0 ? 22 : -10
        } else if (layer.fxPattern === 'dots') {
          tint = (x & 1) === 0 && (y & 1) === 0 ? 26 : -8
        }
        current[off] = Math.max(0, Math.min(255, (current[off] ?? 0) + tint))
        current[off + 1] = Math.max(0, Math.min(255, (current[off + 1] ?? 0) + tint))
        current[off + 2] = Math.max(0, Math.min(255, (current[off + 2] ?? 0) + tint))
      }
    }
  }

  if (layer.fxAntiAlias) {
    const aaOut = new Uint8ClampedArray(current)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const off = (y * width + x) * 4
        const a = current[off + 3] ?? 0
        if (a > 0) continue
        let sumR = 0
        let sumG = 0
        let sumB = 0
        let count = 0
        const cardinals = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ] as const
        for (const [dx, dy] of cardinals) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
          const nOff = (ny * width + nx) * 4
          if ((current[nOff + 3] ?? 0) >= 128) {
            sumR += current[nOff] ?? 0
            sumG += current[nOff + 1] ?? 0
            sumB += current[nOff + 2] ?? 0
            count += 1
          }
        }
        if (count >= 2) {
          aaOut[off] = Math.round(sumR / count)
          aaOut[off + 1] = Math.round(sumG / count)
          aaOut[off + 2] = Math.round(sumB / count)
          aaOut[off + 3] = Math.min(180, count * 52)
        }
      }
    }
    current = aaOut
  }

  if (layer.fxOutline) {
    current = new Uint8ClampedArray(applyFxOutlineToRgba(current, width, height, layer.fxOutline))
  }
  if (hasScopedEffects && document !== undefined) {
    current = new Uint8ClampedArray(
      applyLayerScopedEffects(current, width, height, layer.id, document, { forExport }),
    )
  }
  return current
}

interface CachedCelRgbaEntry {
  readonly dataRef: unknown
  readonly offsetX: number
  readonly offsetY: number
  readonly offCanvasCount: number
  readonly rgba: Uint8ClampedArray
}

const celRgbaCache = new WeakMap<Cel, WeakMap<Palette, Map<string, CachedCelRgbaEntry>>>()
const leafLayerRgbaCache = new WeakMap<
  LayerNode,
  WeakMap<Cel, WeakMap<Palette, Map<string, { readonly dataRef: unknown; readonly rgba: Uint8ClampedArray }>>>
>()
const docFrameCompositeCache = new WeakMap<ProjectDocument, Map<string, Uint8ClampedArray>>()

function getCachedCelRgba(
  cel: Cel,
  width: number,
  height: number,
  palette: Palette,
  policy: IndexedTransparencyPolicy,
): Uint8ClampedArray | null {
  const byPal = celRgbaCache.get(cel)
  const byKey = byPal?.get(palette)
  const key = `${width}x${height}|${policy}`
  const hit = byKey?.get(key)
  if (
    hit !== undefined &&
    hit.dataRef === cel.buffer.data &&
    hit.offsetX === (cel.offsetX ?? 0) &&
    hit.offsetY === (cel.offsetY ?? 0) &&
    hit.offCanvasCount === (cel.offCanvasPixels?.length ?? 0)
  ) {
    return hit.rgba
  }
  return null
}

function setCachedCelRgba(
  cel: Cel,
  width: number,
  height: number,
  palette: Palette,
  policy: IndexedTransparencyPolicy,
  rgba: Uint8ClampedArray,
): void {
  let byPal = celRgbaCache.get(cel)
  if (byPal === undefined) {
    byPal = new WeakMap()
    celRgbaCache.set(cel, byPal)
  }
  let byKey = byPal.get(palette)
  if (byKey === undefined) {
    byKey = new Map()
    byPal.set(palette, byKey)
  }
  byKey.set(`${width}x${height}|${policy}`, {
    dataRef: cel.buffer.data,
    offsetX: cel.offsetX ?? 0,
    offsetY: cel.offsetY ?? 0,
    offCanvasCount: cel.offCanvasPixels?.length ?? 0,
    rgba,
  })
}

function renderCelToRgbaBytes(
  cel: Cel,
  width: number,
  height: number,
  palette: Palette,
  policy: IndexedTransparencyPolicy,
): Uint8ClampedArray {
  const cached = getCachedCelRgba(cel, width, height, palette, policy)
  if (cached !== null) return cached
  const ox = cel.offsetX ?? 0
  const oy = cel.offsetY ?? 0
  const hasOffCanvas = cel.offCanvasPixels !== undefined && cel.offCanvasPixels.length > 0

  if (cel.buffer.kind === 'indexed8') {
    if (ox === 0 && oy === 0 && !hasOffCanvas) {
      const converted = convertIndexed8ToRgba8(cel.buffer, palette, policy)
      const result = new Uint8ClampedArray(converted.data.toUint8Array())
      setCachedCelRgba(cel, width, height, palette, policy, result)
      return result
    }
    const grid = new Uint8Array(width * height)
    const minCy = Math.max(0, -oy)
    const maxCy = Math.min(height, height - oy)
    const minCx = Math.max(0, -ox)
    const maxCx = Math.min(width, width - ox)
    for (let cy = minCy; cy < maxCy; cy += 1) {
      const dy = cy + oy
      const srcRow = cy * width
      const dstRow = dy * width
      for (let cx = minCx; cx < maxCx; cx += 1) {
        grid[dstRow + cx + ox] = cel.buffer.data.byteAt(srcRow + cx)
      }
    }
    if (cel.offCanvasPixels) {
      for (const pixel of cel.offCanvasPixels) {
        const dx = pixel.x + ox
        const dy = pixel.y + oy
        if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
          grid[dy * width + dx] = pixel.value & 0xff
        }
      }
    }
    const paletteChannels = palette.colors.map(parsePaletteColor)
    const out = new Uint8ClampedArray(width * height * 4)
    for (let i = 0; i < grid.length; i += 1) {
      const idx = grid[i] ?? 0
      if (isTransparentIndexedIndex(idx, policy)) continue
      const ch = paletteChannels[idx]
      if (ch === undefined) continue
      const off = i * 4
      out[off] = ch.r
      out[off + 1] = ch.g
      out[off + 2] = ch.b
      out[off + 3] = 255
    }
    setCachedCelRgba(cel, width, height, palette, policy, out)
    return out
  }

  if (ox === 0 && oy === 0 && !hasOffCanvas) {
    const result = new Uint8ClampedArray(cel.buffer.data.toUint8Array())
    setCachedCelRgba(cel, width, height, palette, policy, result)
    return result
  }
  const out = new Uint8ClampedArray(width * height * 4)
  const minCy = Math.max(0, -oy)
  const maxCy = Math.min(height, height - oy)
  const minCx = Math.max(0, -ox)
  const maxCx = Math.min(width, width - ox)
  for (let cy = minCy; cy < maxCy; cy += 1) {
    const dy = cy + oy
    for (let cx = minCx; cx < maxCx; cx += 1) {
      const sOff = (cy * width + cx) * 4
      const dOff = (dy * width + (cx + ox)) * 4
      out[dOff] = cel.buffer.data.byteAt(sOff)
      out[dOff + 1] = cel.buffer.data.byteAt(sOff + 1)
      out[dOff + 2] = cel.buffer.data.byteAt(sOff + 2)
      out[dOff + 3] = cel.buffer.data.byteAt(sOff + 3)
    }
  }
  if (cel.offCanvasPixels) {
    for (const pixel of cel.offCanvasPixels) {
      const dx = pixel.x + ox
      const dy = pixel.y + oy
      if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
        const dOff = (dy * width + dx) * 4
        out[dOff] = (pixel.value >>> 24) & 0xff
        out[dOff + 1] = (pixel.value >>> 16) & 0xff
        out[dOff + 2] = (pixel.value >>> 8) & 0xff
        out[dOff + 3] = pixel.value & 0xff
      }
    }
  }
  setCachedCelRgba(cel, width, height, palette, policy, out)
  return out
}

function renderLeafLayerRgba(
  document: ProjectDocument,
  layer: LayerNode,
  frameId: Id,
  frameIndex: number,
  forExport = false,
): Uint8ClampedArray | null {
  if (!layer.visible || layer.opacity <= 0) return null
  const { width, height } = document.canvas
  const leafOut = new Uint8ClampedArray(width * height * 4)

  if (layer.kind === 'reference') {
    const refCfg = layer.referenceConfig
    if (refCfg === undefined || refCfg.frames.length === 0) return null
    const refFrame = refCfg.frames[frameIndex % refCfg.frames.length]
    if (refFrame === undefined) return null
    const srcBytes = getDecodedReferenceBytes(refFrame)
    if (srcBytes === null) return null
    const layerAlpha = clampUnit(layer.opacity / 100)
    const ox = Math.round(refCfg.offsetX)
    const oy = Math.round(refCfg.offsetY)
    const scale = Math.max(0.05, refCfg.scale || 1)
    const rotRad = ((refCfg.rotation ?? 0) * Math.PI) / 180
    const cos = Math.cos(-rotRad)
    const sin = Math.sin(-rotRad)
    const flipX = refCfg.flipX === true
    const flipY = refCfg.flipY === true
    const refCx = refFrame.width / 2
    const refCy = refFrame.height / 2
    const dstCx = ox + (refFrame.width * scale) / 2
    const dstCy = oy + (refFrame.height * scale) / 2
    for (let dy = 0; dy < height; dy += 1) {
      for (let dx = 0; dx < width; dx += 1) {
        const rx = (dx + 0.5 - dstCx) / scale
        const ry = (dy + 0.5 - dstCy) / scale
        let sx = Math.floor(rx * cos - ry * sin + refCx)
        let sy = Math.floor(rx * sin + ry * cos + refCy)
        if (flipX) sx = refFrame.width - 1 - sx
        if (flipY) sy = refFrame.height - 1 - sy
        if (sx < 0 || sy < 0 || sx >= refFrame.width || sy >= refFrame.height) continue
        const sOff = (sy * refFrame.width + sx) * 4
        const a = Math.round((srcBytes[sOff + 3] ?? 0) * layerAlpha)
        if (a <= 0) continue
        const dOff = (dy * width + dx) * 4
        leafOut[dOff] = srcBytes[sOff] ?? 0
        leafOut[dOff + 1] = srcBytes[sOff + 1] ?? 0
        leafOut[dOff + 2] = srcBytes[sOff + 2] ?? 0
        leafOut[dOff + 3] = a
      }
    }
    return applyLayerFxToRgba(leafOut, width, height, layer, document, forExport)
  }

  if (layer.kind === 'magic') {
    const sourceFrameId = document.frames[0]?.id ?? frameId
    const cel = findCel(document, layer.id, sourceFrameId) ?? findCel(document, layer.id, frameId)
    if (cel === null) return null
    const policy = transparencyPolicyFor(document, layer.id)
    const sourceBytes = renderCelToRgbaBytes(cel, width, height, document.palette, policy)
    const magicMotion = computeMagicFrameOffset(layer.magicConfig, frameIndex, document.frames.length)
    const layerAlpha =
      clampUnit(layer.opacity / 100) *
      clampUnit(cel.opacity / 100) *
      magicMotion.opacityScale
    if (layerAlpha <= 0) return null
    const effect = layer.magicConfig?.effect ?? 'static'
    const speed = layer.magicConfig?.speed ?? 1
    const amplitude = layer.magicConfig?.amplitude ?? 2
    const { dx, dy, wrap } = magicMotion

    for (let y = 0; y < height; y += 1) {
      let rowDx = dx
      if (frameIndex > 0 && effect === 'wave') {
        rowDx = Math.round(Math.sin(y * 0.35 + frameIndex * speed * 0.9) * amplitude)
      } else if (frameIndex > 0 && effect === 'skew') {
        const normY = y / Math.max(1, height - 1) - 0.5
        rowDx = Math.round(Math.sin((frameIndex * speed * Math.PI) / 4) * amplitude * normY * 2)
      }
      for (let x = 0; x < width; x += 1) {
        let sx = x - rowDx
        let sy = y - dy
        if (wrap) {
          sx = ((sx % width) + width) % width
          sy = ((sy % height) + height) % height
        } else if (sx < 0 || sy < 0 || sx >= width || sy >= height) {
          continue
        }
        const sOff = (sy * width + sx) * 4
        const a = Math.round((sourceBytes[sOff + 3] ?? 0) * layerAlpha)
        if (a <= 0) continue
        const dOff = (y * width + x) * 4
        leafOut[dOff] = sourceBytes[sOff] ?? 0
        leafOut[dOff + 1] = sourceBytes[sOff + 1] ?? 0
        leafOut[dOff + 2] = sourceBytes[sOff + 2] ?? 0
        leafOut[dOff + 3] = a
      }
    }
    return applyLayerFxToRgba(leafOut, width, height, layer, document, forExport)
  }

  if (layer.kind !== 'raster' && layer.kind !== 'tilemap') return null
  const cel = findCel(document, layer.id, frameId)
  if (cel === null) return null

  const policy = transparencyPolicyFor(document, layer.id)
  const hasDocScopedFx =
    document.effects?.some(
      (fx) =>
        fx.enabled &&
        (!forExport || fx.includeInExport !== false) &&
        fx.scope === 'layer' &&
        fx.targetLayerId === layer.id,
    ) ?? false
  const cacheKey = `${width}x${height}|${policy}|${forExport ? 1 : 0}`
  if (!hasDocScopedFx) {
    const leafHit = leafLayerRgbaCache.get(layer)?.get(cel)?.get(document.palette)?.get(cacheKey)
    if (leafHit !== undefined && leafHit.dataRef === cel.buffer.data) {
      return leafHit.rgba
    }
  }

  const sourceBytes = renderCelToRgbaBytes(cel, width, height, document.palette, policy)
  const layerAlpha = clampUnit(layer.opacity / 100) * clampUnit(cel.opacity / 100)
  if (layerAlpha === 0) return null

  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const offset = pixel * 4
    const a = Math.round((sourceBytes[offset + 3] ?? 0) * layerAlpha)
    if (a === 0) continue
    leafOut[offset] = sourceBytes[offset] ?? 0
    leafOut[offset + 1] = sourceBytes[offset + 1] ?? 0
    leafOut[offset + 2] = sourceBytes[offset + 2] ?? 0
    leafOut[offset + 3] = a
  }
  const finalized = applyLayerFxToRgba(leafOut, width, height, layer, document, forExport)
  if (!hasDocScopedFx) {
    let byCel = leafLayerRgbaCache.get(layer)
    if (byCel === undefined) {
      byCel = new WeakMap()
      leafLayerRgbaCache.set(layer, byCel)
    }
    let byPal = byCel.get(cel)
    if (byPal === undefined) {
      byPal = new WeakMap()
      byCel.set(cel, byPal)
    }
    let byKey = byPal.get(document.palette)
    if (byKey === undefined) {
      byKey = new Map()
      byPal.set(document.palette, byKey)
    }
    byKey.set(cacheKey, { dataRef: cel.buffer.data, rgba: finalized })
  }
  return finalized
}

function blendRgbaBufferInto(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  blend: string,
  output: Uint8ClampedArray,
  clipMaskAlpha?: Uint8Array | null,
): Uint8Array {
  const ownMask = new Uint8Array(width * height)
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const offset = pixel * 4
    let alphaByte = rgba[offset + 3] ?? 0
    ownMask[pixel] = alphaByte
    if (clipMaskAlpha !== null && clipMaskAlpha !== undefined) {
      alphaByte = Math.round(alphaByte * ((clipMaskAlpha[pixel] ?? 0) / 255))
    }
    const sourceAlpha = alphaByte / 255
    if (sourceAlpha <= 0) continue
    compositePixelWithBlend(
      output,
      offset,
      rgba[offset] ?? 0,
      rgba[offset + 1] ?? 0,
      rgba[offset + 2] ?? 0,
      sourceAlpha,
      blend,
    )
  }
  return ownMask
}

function applyCroppingMaskAlpha(
  baseRgba: Uint8ClampedArray,
  cropMaskRgba: Uint8ClampedArray,
  totalPixels: number,
): void {
  for (let pixel = 0; pixel < totalPixels; pixel += 1) {
    const offset = pixel * 4
    const baseAlpha = baseRgba[offset + 3] ?? 0
    if (baseAlpha === 0) continue
    const maskAlpha = cropMaskRgba[offset + 3] ?? 0
    baseRgba[offset + 3] = Math.round((baseAlpha * maskAlpha) / 255)
  }
}

function renderNodeRgba(
  document: ProjectDocument,
  layerId: Id,
  frameId: Id,
  frameIndex: number,
  forExport = false,
): Uint8ClampedArray | null {
  const layer = document.layers[layerId]
  if (layer === undefined || !layer.visible || layer.opacity <= 0) return null
  if (layer.kind !== 'group') {
    return renderLeafLayerRgba(document, layer, frameId, frameIndex, forExport)
  }
  const { width, height } = document.canvas
  const groupBuffer = new Uint8ClampedArray(width * height * 4)
  compositeSiblingListInto(
    document,
    layer.children,
    frameId,
    frameIndex,
    groupBuffer,
    layer.groupMask === true,
    forExport,
  )
  const groupAlpha = clampUnit(layer.opacity / 100)
  if (groupAlpha < 1) {
    for (let pixel = 0; pixel < width * height; pixel += 1) {
      const offset = pixel * 4
      groupBuffer[offset + 3] = Math.round((groupBuffer[offset + 3] ?? 0) * groupAlpha)
    }
  }
  return groupBuffer
}

function compositeSiblingListInto(
  document: ProjectDocument,
  nodeIds: readonly Id[],
  frameId: Id,
  frameIndex: number,
  output: Uint8ClampedArray,
  isGroupMask = false,
  forExport = false,
): void {
  const { width, height } = document.canvas
  const totalPixels = width * height

  if (isGroupMask) {
    let groupMask: Uint8Array | null = null
    let baseMaskForGroup: Uint8Array | null = null
    for (let i = 0; i < nodeIds.length; i += 1) {
      const childId = nodeIds[i]!
      const child = document.layers[childId]
      if (child === undefined || !child.visible || child.opacity <= 0) continue
      const activeMask =
        baseMaskForGroup !== null
          ? baseMaskForGroup
          : child.clippingMask === true
            ? groupMask
            : null
      const childRgba = renderNodeRgba(document, childId, frameId, frameIndex, forExport)
      if (childRgba === null) continue
      const nextMask = blendRgbaBufferInto(
        childRgba,
        width,
        height,
        child.blend,
        output,
        activeMask,
      )
      if (baseMaskForGroup === null) {
        baseMaskForGroup = nextMask
      }
      if (child.clippingMask !== true) {
        groupMask = nextMask
      }
    }
    return
  }

  let i = 0
  let lastMask: Uint8Array | null = null
  while (i < nodeIds.length) {
    const baseId = nodeIds[i]!
    const baseLayer = document.layers[baseId]

    // Collect consecutive mask siblings (cropping or clipping) attached above this node
    let j = i + 1
    while (j < nodeIds.length) {
      const sibling = document.layers[nodeIds[j]!]
      if (sibling === undefined || (sibling.croppingMask !== true && sibling.clippingMask !== true)) {
        break
      }
      j += 1
    }

    const baseRgba =
      baseLayer !== undefined && baseLayer.visible && baseLayer.opacity > 0
        ? renderNodeRgba(document, baseId, frameId, frameIndex, forExport)
        : null

    if (baseRgba === null) {
      for (let k = i + 1; k < j; k += 1) {
        const maskId = nodeIds[k]!
        const maskLayer = document.layers[maskId]
        if (maskLayer?.clippingMask === true && lastMask !== null) {
          const clipRgba = renderNodeRgba(document, maskId, frameId, frameIndex, forExport)
          if (clipRgba !== null) {
            blendRgbaBufferInto(clipRgba, width, height, maskLayer.blend, output, lastMask)
          }
        }
      }
      i = j
      continue
    }

    // Cropping masks ignore their own RGB and multiply base node alpha prior to blending onto output
    let effectiveBaseRgba = baseRgba
    let clonedBaseForCrop = false
    for (let k = i + 1; k < j; k += 1) {
      const maskId = nodeIds[k]!
      const maskLayer = document.layers[maskId]
      if (maskLayer === undefined || maskLayer.croppingMask !== true) continue
      const cropRgba = renderNodeRgba(document, maskId, frameId, frameIndex, forExport)
      if (cropRgba !== null) {
        if (!clonedBaseForCrop) {
          effectiveBaseRgba = new Uint8ClampedArray(baseRgba)
          clonedBaseForCrop = true
        }
        applyCroppingMaskAlpha(effectiveBaseRgba, cropRgba, totalPixels)
      }
    }

    const effectiveBaseClip = baseLayer!.clippingMask === true ? lastMask : null
    const baseAlphaMask = blendRgbaBufferInto(
      effectiveBaseRgba,
      width,
      height,
      baseLayer!.blend,
      output,
      effectiveBaseClip,
    )
    if (baseLayer!.clippingMask !== true) {
      lastMask = baseAlphaMask
    }

    for (let k = i + 1; k < j; k += 1) {
      const maskId = nodeIds[k]!
      const maskLayer = document.layers[maskId]
      if (maskLayer === undefined || maskLayer.clippingMask !== true) continue
      const clipRgba = renderNodeRgba(document, maskId, frameId, frameIndex, forExport)
      if (clipRgba !== null) {
        blendRgbaBufferInto(clipRgba, width, height, maskLayer.blend, output, baseAlphaMask)
      }
    }

    i = j
  }
}

function compositeLeafLayerInto(
  document: ProjectDocument,
  layer: LayerNode,
  frameId: Id,
  frameIndex: number,
  output: Uint8ClampedArray,
  clipMaskAlpha?: Uint8Array | null,
  forExport = false,
): Uint8Array | null {
  const leafRgba = renderLeafLayerRgba(document, layer, frameId, frameIndex, forExport)
  if (leafRgba === null) return null
  const { width, height } = document.canvas
  return blendRgbaBufferInto(
    leafRgba,
    width,
    height,
    layer.blend,
    output,
    layer.clippingMask === true ? clipMaskAlpha : null,
  )
}

/**
 * Composite all visible layers (raster, tilemap, magic, reference, and nested groups) of a specific frame
 * into a single RGBA8 byte array using layer blend modes and source-over alpha.
 */
export function compositeDocument(
  document: ProjectDocument,
  frameId: Id = document.activeFrameId,
  options?: { readonly forExport?: boolean },
): Uint8ClampedArray {
  const forExport = options?.forExport === true
  const cacheKey = `${frameId}|${forExport ? 1 : 0}`
  const frameMap = docFrameCompositeCache.get(document)
  const frameHit = frameMap?.get(cacheKey)
  if (frameHit !== undefined) {
    return new Uint8ClampedArray(frameHit)
  }

  const { width, height } = document.canvas
  const output = new Uint8ClampedArray(width * height * 4)
  const frameIndex = Math.max(
    0,
    document.frames.findIndex((f) => f.id === frameId),
  )

  const orderedLeaves: { readonly layer: LayerNode; readonly groupAlpha: number; readonly zIndex: number; readonly naturalIndex: number }[] = []
  let hasZOverride = false
  let naturalCounter = 0

  const collectLeaves = (layerId: Id, accAlpha: number, visited = new Set<Id>()): void => {
    if (visited.has(layerId)) return
    const node = document.layers[layerId]
    if (node === undefined || !node.visible || node.opacity <= 0) return
    visited.add(layerId)
    if (node.kind === 'group') {
      const nextAlpha = accAlpha * clampUnit(node.opacity / 100)
      for (const childId of node.children) {
        collectLeaves(childId, nextAlpha, visited)
      }
      return
    }
    const cel =
      node.kind === 'magic'
        ? (findCel(document, node.id, document.frames[0]?.id ?? frameId) ??
          findCel(document, node.id, frameId))
        : findCel(document, node.id, frameId)
    const zOverride = cel?.zIndexOverride ?? null
    if (zOverride !== null) hasZOverride = true
    orderedLeaves.push({
      layer: node,
      groupAlpha: accAlpha,
      zIndex: zOverride ?? naturalCounter,
      naturalIndex: naturalCounter,
    })
    naturalCounter += 1
  }

  for (const rootId of document.rootLayerIds) {
    collectLeaves(rootId, 1)
  }

  if (!hasZOverride) {
    compositeSiblingListInto(document, document.rootLayerIds, frameId, frameIndex, output, false, forExport)
  } else {
    orderedLeaves.sort((a, b) =>
      a.zIndex !== b.zIndex ? a.zIndex - b.zIndex : a.naturalIndex - b.naturalIndex,
    )
    for (const entry of orderedLeaves) {
      const effectiveLayer: LayerNode =
        entry.groupAlpha < 1
          ? { ...entry.layer, opacity: entry.layer.opacity * entry.groupAlpha }
          : entry.layer
      compositeLeafLayerInto(document, effectiveLayer, frameId, frameIndex, output, undefined, forExport)
    }
  }

  let nextMap = frameMap
  if (nextMap === undefined) {
    nextMap = new Map()
    docFrameCompositeCache.set(document, nextMap)
  }
  nextMap.set(cacheKey, new Uint8ClampedArray(output))
  return output
}

/**
 * Renders a single layer (or group) into an RGBA8 buffer at full visibility/opacity
 * for Layer-only panel preview thumbnails.
 */
export function renderLayerThumbnailRgba(
  document: ProjectDocument,
  layerId: Id,
  frameId: Id = document.activeFrameId,
): Uint8ClampedArray {
  const { width, height } = document.canvas
  const empty = new Uint8ClampedArray(width * height * 4)
  const layer = document.layers[layerId]
  if (layer === undefined) return empty
  const frameIndex = Math.max(
    0,
    document.frames.findIndex((f) => f.id === frameId),
  )
  if (layer.kind !== 'group') {
    const leaf = renderLeafLayerRgba(
      document,
      { ...layer, visible: true, opacity: 100, blend: 'normal' },
      frameId,
      frameIndex,
    )
    return leaf ?? empty
  }
  compositeSiblingListInto(
    document,
    layer.children,
    frameId,
    frameIndex,
    empty,
    layer.groupMask === true,
  )
  return empty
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

/** Composite active frame with optional non-destructive onion skinning (custom tints & loop wrap). */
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
  const backRgb = onion.backwardColor ? hexToRgb(onion.backwardColor) : { r: 64, g: 156, b: 255 }
  const fwdRgb = onion.forwardColor ? hexToRgb(onion.forwardColor) : { r: 72, g: 210, b: 140 }
  const backTint: readonly [number, number, number] = [backRgb.r, backRgb.g, backRgb.b]
  const fwdTint: readonly [number, number, number] = [fwdRgb.r, fwdRgb.g, fwdRgb.b]
  const totalFrames = document.frames.length
  const wrap = onion.loopWrap === true

  const ghostLayer = new Uint8ClampedArray(output.length)
  const visitedIndices = new Set<number>([activeIdx])

  for (let step = 1; step <= onion.backward; step += 1) {
    const idx = wrap
      ? ((activeIdx - step) % totalFrames + totalFrames) % totalFrames
      : activeIdx - step
    if (idx < 0 || idx >= totalFrames || visitedIndices.has(idx)) continue
    visitedIndices.add(idx)
    const frame = document.frames[idx]
    if (frame === undefined) continue
    const stepAlpha = baseOpacity / step
    tintAndBlendOverlay(ghostLayer, compositeDocument(document, frame.id), stepAlpha, backTint)
  }

  for (let step = 1; step <= onion.forward; step += 1) {
    const idx = wrap ? (activeIdx + step) % totalFrames : activeIdx + step
    if (idx < 0 || idx >= totalFrames || visitedIndices.has(idx)) continue
    visitedIndices.add(idx)
    const frame = document.frames[idx]
    if (frame === undefined) continue
    const stepAlpha = baseOpacity / step
    tintAndBlendOverlay(ghostLayer, compositeDocument(document, frame.id), stepAlpha, fwdTint)
  }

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

/**
 * Pixels for publish, gallery thumbnails, and flattened export.
 * The on-canvas preview may include onion skin. This buffer never does.
 * Enabled document effects and legacy post effects are applied. Cel bytes are not written.
 */
export function buildExportComposite(
  document: ProjectDocument,
  legacyPostProcessing: Parameters<typeof hasActiveDocumentEffects>[1] = [],
  selectionMask: Uint8Array | null = null,
  applyOptions: { readonly forceCpu?: boolean } = {},
): Uint8ClampedArray {
  const clean = compositeDocument(document, document.activeFrameId, { forExport: true })
  if (!hasActiveDocumentEffects(document, legacyPostProcessing, true)) return clean
  return applyDocumentEffectStack(
    clean,
    document.canvas.width,
    document.canvas.height,
    document,
    legacyPostProcessing,
    {
      selectionMask,
      quality: 'full',
      forExport: true,
      ...applyOptions,
    },
  )
}

export interface StrokeCompositor {
  renderPreview(): Uint8ClampedArray
  getBackdrop(): Uint8ClampedArray
  setPalette(palette: Palette): void
  setWorkingTransform(
    offsetX: number,
    offsetY: number,
    offCanvasPixels?: readonly OffCanvasPixel[],
  ): void
}

interface BakedAboveStep {
  readonly rgba: Uint8ClampedArray
  readonly blend: string
  readonly clipMask: Uint8Array | null
  readonly activeOffsets: Int32Array
}

function compositePixelWithBlendFast(
  output: Uint8ClampedArray,
  offset: number,
  sr: number,
  sg: number,
  sb: number,
  sourceAlpha: number,
  blendMode: string,
): void {
  if (sourceAlpha <= 0) return
  if (blendMode === 'normal') {
    if (sourceAlpha >= 1) {
      output[offset] = sr
      output[offset + 1] = sg
      output[offset + 2] = sb
      output[offset + 3] = 255
      return
    }
    const dstAlphaByte = output[offset + 3] ?? 0
    if (dstAlphaByte === 0) {
      output[offset] = sr
      output[offset + 1] = sg
      output[offset + 2] = sb
      output[offset + 3] = sourceAlpha * 255
      return
    }
    const dstA = dstAlphaByte / 255
    const outA = sourceAlpha + dstA * (1 - sourceAlpha)
    if (outA === 0) return
    const inv = dstA * (1 - sourceAlpha)
    output[offset] = (sr * sourceAlpha + (output[offset] ?? 0) * inv) / outA
    output[offset + 1] = (sg * sourceAlpha + (output[offset + 1] ?? 0) * inv) / outA
    output[offset + 2] = (sb * sourceAlpha + (output[offset + 2] ?? 0) * inv) / outA
    output[offset + 3] = outA * 255
    return
  }
  compositePixelWithBlend(output, offset, sr, sg, sb, sourceAlpha, blendMode)
}

function buildBakedAboveStep(
  rgba: Uint8ClampedArray,
  blend: string,
  clipMask: Uint8Array | null,
  totalPixels: number,
): { readonly step: BakedAboveStep | null; readonly ownMask: Uint8Array } {
  const ownMask = new Uint8Array(totalPixels)
  let activeCount = 0
  for (let p = 0; p < totalPixels; p += 1) {
    const off = p * 4
    const aByte = rgba[off + 3] ?? 0
    ownMask[p] = aByte
    const effA = clipMask !== null ? Math.round(aByte * ((clipMask[p] ?? 0) / 255)) : aByte
    if (effA > 0) activeCount += 1
  }
  if (activeCount === 0) {
    return { step: null, ownMask }
  }
  const activeOffsets = new Int32Array(activeCount)
  let idx = 0
  for (let p = 0; p < totalPixels; p += 1) {
    const off = p * 4
    const aByte = rgba[off + 3] ?? 0
    const effA = clipMask !== null ? Math.round(aByte * ((clipMask[p] ?? 0) / 255)) : aByte
    if (effA > 0) {
      activeOffsets[idx] = off
      idx += 1
    }
  }
  return {
    step: { rgba, blend, clipMask, activeOffsets },
    ownMask,
  }
}

function compileImmutableSiblingSteps(
  document: ProjectDocument,
  nodeIds: readonly Id[],
  frameId: Id,
  frameIndex: number,
  isGroupMask: boolean,
): BakedAboveStep[] {
  if (nodeIds.length === 0) return []
  const { width, height } = document.canvas
  const totalPixels = width * height
  const steps: BakedAboveStep[] = []

  if (isGroupMask) {
    let groupMask: Uint8Array | null = null
    let baseMaskForGroup: Uint8Array | null = null
    for (let i = 0; i < nodeIds.length; i += 1) {
      const childId = nodeIds[i]!
      const child = document.layers[childId]
      if (child === undefined || !child.visible || child.opacity <= 0) continue
      const activeMask =
        baseMaskForGroup !== null
          ? baseMaskForGroup
          : child.clippingMask === true
            ? groupMask
            : null
      const childRgba = renderNodeRgba(document, childId, frameId, frameIndex, false)
      if (childRgba === null) continue
      const { step, ownMask } = buildBakedAboveStep(childRgba, child.blend, activeMask, totalPixels)
      if (step !== null) steps.push(step)
      if (baseMaskForGroup === null) {
        baseMaskForGroup = ownMask
      }
      if (child.clippingMask !== true) {
        groupMask = ownMask
      }
    }
    return steps
  }

  let i = 0
  let lastMask: Uint8Array | null = null
  while (i < nodeIds.length) {
    const baseId = nodeIds[i]!
    const baseLayer = document.layers[baseId]

    let j = i + 1
    while (j < nodeIds.length) {
      const sibling = document.layers[nodeIds[j]!]
      if (sibling === undefined || (sibling.croppingMask !== true && sibling.clippingMask !== true)) {
        break
      }
      j += 1
    }

    const baseRgba =
      baseLayer !== undefined && baseLayer.visible && baseLayer.opacity > 0
        ? renderNodeRgba(document, baseId, frameId, frameIndex, false)
        : null

    if (baseRgba === null) {
      for (let k = i + 1; k < j; k += 1) {
        const maskId = nodeIds[k]!
        const maskLayer = document.layers[maskId]
        if (maskLayer?.clippingMask === true && lastMask !== null) {
          const clipRgba = renderNodeRgba(document, maskId, frameId, frameIndex, false)
          if (clipRgba !== null) {
            const { step } = buildBakedAboveStep(clipRgba, maskLayer.blend, lastMask, totalPixels)
            if (step !== null) steps.push(step)
          }
        }
      }
      i = j
      continue
    }

    for (let k = i + 1; k < j; k += 1) {
      const maskId = nodeIds[k]!
      const maskLayer = document.layers[maskId]
      if (maskLayer === undefined || maskLayer.croppingMask !== true) continue
      const cropRgba = renderNodeRgba(document, maskId, frameId, frameIndex, false)
      if (cropRgba !== null) {
        applyCroppingMaskAlpha(baseRgba, cropRgba, totalPixels)
      }
    }

    const effectiveBaseClip = baseLayer!.clippingMask === true ? lastMask : null
    const { step: baseStep, ownMask: baseAlphaMask } = buildBakedAboveStep(
      baseRgba,
      baseLayer!.blend,
      effectiveBaseClip,
      totalPixels,
    )
    if (baseStep !== null) steps.push(baseStep)
    if (baseLayer!.clippingMask !== true) {
      lastMask = baseAlphaMask
    }

    for (let k = i + 1; k < j; k += 1) {
      const maskId = nodeIds[k]!
      const maskLayer = document.layers[maskId]
      if (maskLayer === undefined || maskLayer.clippingMask !== true) continue
      const clipRgba = renderNodeRgba(document, maskId, frameId, frameIndex, false)
      if (clipRgba !== null) {
        const { step } = buildBakedAboveStep(clipRgba, maskLayer.blend, baseAlphaMask, totalPixels)
        if (step !== null) steps.push(step)
      }
    }

    i = j
  }

  return steps
}

function compositeBakedStepsInto(steps: readonly BakedAboveStep[], output: Uint8ClampedArray): void {
  for (let s = 0; s < steps.length; s += 1) {
    const step = steps[s]!
    const { rgba, blend, clipMask, activeOffsets } = step
    const n = activeOffsets.length
    if (clipMask === null) {
      for (let i = 0; i < n; i += 1) {
        const off = activeOffsets[i]!
        compositePixelWithBlendFast(
          output,
          off,
          rgba[off] ?? 0,
          rgba[off + 1] ?? 0,
          rgba[off + 2] ?? 0,
          (rgba[off + 3] ?? 0) / 255,
          blend,
        )
      }
    } else {
      for (let i = 0; i < n; i += 1) {
        const off = activeOffsets[i]!
        const alphaByte = Math.round((rgba[off + 3] ?? 0) * ((clipMask[off >>> 2] ?? 0) / 255))
        if (alphaByte <= 0) continue
        compositePixelWithBlendFast(
          output,
          off,
          rgba[off] ?? 0,
          rgba[off + 1] ?? 0,
          rgba[off + 2] ?? 0,
          alphaByte / 255,
          blend,
        )
      }
    }
  }
}

function compositeBakedStepsAtOffset(
  steps: readonly BakedAboveStep[],
  output: Uint8ClampedArray,
  off: number,
  pixelIndex: number,
): void {
  for (let s = 0; s < steps.length; s += 1) {
    const step = steps[s]!
    let alphaByte = step.rgba[off + 3] ?? 0
    if (alphaByte === 0) continue
    if (step.clipMask !== null) {
      alphaByte = Math.round(alphaByte * ((step.clipMask[pixelIndex] ?? 0) / 255))
      if (alphaByte <= 0) continue
    }
    compositePixelWithBlendFast(
      output,
      off,
      step.rgba[off] ?? 0,
      step.rgba[off + 1] ?? 0,
      step.rgba[off + 2] ?? 0,
      alphaByte / 255,
      step.blend,
    )
  }
}

function copyWorkingBufferBytes(
  working: WorkingPixelBuffer,
  dest: Uint8Array | Uint8ClampedArray,
): void {
  if (working.copyBytesTo !== undefined) {
    working.copyBytesTo(dest)
    return
  }
  const len = working.byteLength
  for (let i = 0; i < len; i += 1) {
    dest[i] = working.readByte(i)
  }
}

/**
 * Creates an efficient preview compositor for an in-progress stroke or move preview.
 * Handles root layers, grouped layers (with group opacity/blend), magic, tilemap, and reference layers.
 */
export function createStrokeCompositor(
  document: ProjectDocument,
  activeLayerId: Id,
  working: WorkingPixelBuffer,
  palette: Palette,
  initialTransform?: {
    readonly offsetX?: number
    readonly offsetY?: number
    readonly offCanvasPixels?: readonly OffCanvasPixel[]
  },
): StrokeCompositor {
  const { width, height } = document.canvas
  const totalPixels = width * height
  const frameId = document.activeFrameId
  const frameIndex = Math.max(
    0,
    document.frames.findIndex((f) => f.id === frameId),
  )

  const activeLayer = document.layers[activeLayerId]
  // Build ancestor chain from root-most group down to immediate parent group
  const ancestorChain: LayerNode[] = []
  {
    let cur = activeLayer
    const seen = new Set<Id>()
    while (cur !== undefined && cur.parentId !== null && !seen.has(cur.id)) {
      seen.add(cur.id)
      const p = document.layers[cur.parentId]
      if (p === undefined) break
      ancestorChain.unshift(p)
      cur = p
    }
  }
  const activeRootId = ancestorChain[0]?.id ?? activeLayerId
  const activeRootIndex = document.rootLayerIds.indexOf(activeRootId)

  // When editing a mask or a node with attached masks directly at root level, split backdrop before the chain base
  let rootChainBaseIdx = Math.max(0, activeRootIndex)
  if (ancestorChain.length === 0 && activeRootIndex >= 0) {
    while (
      rootChainBaseIdx > 0 &&
      (document.layers[document.rootLayerIds[rootChainBaseIdx]!]?.croppingMask === true ||
        document.layers[document.rootLayerIds[rootChainBaseIdx]!]?.clippingMask === true)
    ) {
      rootChainBaseIdx -= 1
    }
  }
  const backdrop = new Uint8ClampedArray(totalPixels * 4)
  if (rootChainBaseIdx > 0) {
    compositeSiblingListInto(
      document,
      document.rootLayerIds.slice(0, rootChainBaseIdx),
      frameId,
      frameIndex,
      backdrop,
      false,
    )
  }

  // For arbitrary nested ancestor levels, precompute siblings below & pre-bake siblings above at each level
  const groupLevels = ancestorChain.map((group, levelIdx) => {
    const childTargetId =
      levelIdx + 1 < ancestorChain.length ? ancestorChain[levelIdx + 1]!.id : activeLayerId
    const childIdx = group.children.indexOf(childTargetId)
    const belowBuffer = new Uint8ClampedArray(totalPixels * 4)
    if (childIdx > 0) {
      compositeSiblingListInto(
        document,
        group.children.slice(0, childIdx),
        frameId,
        frameIndex,
        belowBuffer,
        group.groupMask === true,
      )
    }
    const aboveIds: Id[] = []
    for (let i = childIdx + 1; i < group.children.length; i += 1) {
      const cId = group.children[i]
      if (cId !== undefined) aboveIds.push(cId)
    }
    return {
      group,
      belowBuffer,
      aboveIds,
      bakedAbove: null as BakedAboveStep[] | null,
      scratch: new Uint8ClampedArray(totalPixels * 4),
    }
  })

  const rootAboveIds: Id[] = []
  for (let i = activeRootIndex + 1; i < document.rootLayerIds.length; i += 1) {
    const rId = document.rootLayerIds[i]
    if (rId !== undefined) rootAboveIds.push(rId)
  }

  const activeBlend = activeLayer?.blend ?? 'normal'
  const activeCel = getEditableLayerCel(document, activeLayerId, frameId)
  const activeAlpha =
    activeLayer && activeCel && activeLayer.visible
      ? clampUnit(activeLayer.opacity / 100) * clampUnit(activeCel.opacity / 100)
      : 0
  const activePolicy = transparencyPolicyFor(document, activeLayerId)
  let currentPalette = palette
  let paletteChannels = palette.colors.map(parsePaletteColor)
  let workingOffsetX = Math.round(initialTransform?.offsetX ?? activeCel?.offsetX ?? 0)
  let workingOffsetY = Math.round(initialTransform?.offsetY ?? activeCel?.offsetY ?? 0)
  let workingOffCanvasPixels: readonly OffCanvasPixel[] =
    initialTransform?.offCanvasPixels ?? activeCel?.offCanvasPixels ?? []
  let transformedGrid: Uint8Array | null = null
  let transformedRgbaGrid: Uint8ClampedArray | null = null
  const output = new Uint8ClampedArray(totalPixels * 4)

  const currWorkingBytes =
    working.kind === 'rgba8'
      ? new Uint8ClampedArray(working.byteLength)
      : new Uint8Array(working.byteLength)
  const prevWorkingBytes =
    working.kind === 'rgba8'
      ? new Uint8ClampedArray(working.byteLength)
      : new Uint8Array(working.byteLength)
  const wordDiffSupported =
    working.byteLength >= 4 &&
    working.byteLength % 4 === 0 &&
    currWorkingBytes.byteOffset % 4 === 0 &&
    prevWorkingBytes.byteOffset % 4 === 0
  const currWorkingWords = wordDiffSupported
    ? new Uint32Array(currWorkingBytes.buffer, currWorkingBytes.byteOffset, working.byteLength >>> 2)
    : null
  const prevWorkingWords = wordDiffSupported
    ? new Uint32Array(prevWorkingBytes.buffer, prevWorkingBytes.byteOffset, working.byteLength >>> 2)
    : null
  const maxIncrementalDirty = Math.min(totalPixels, 16384)
  const dirtyPixelList = new Int32Array(maxIncrementalDirty)
  let hasBaselineFrame = false

  let bakedRootAbove: BakedAboveStep[] | null = null
  let bakedMaskTailAbove: BakedAboveStep[] | null = null
  let cachedMaskSiblings: Map<Id, Uint8ClampedArray | null> | null = null

  const invalidateBakedAbove = (): void => {
    bakedRootAbove = null
    bakedMaskTailAbove = null
    cachedMaskSiblings = null
    for (const lvl of groupLevels) {
      lvl.bakedAbove = null
    }
    hasBaselineFrame = false
  }

  const paletteDoc = (): ProjectDocument =>
    currentPalette === document.palette ? document : { ...document, palette: currentPalette }

  const getBakedRootAbove = (): readonly BakedAboveStep[] => {
    if (bakedRootAbove === null) {
      bakedRootAbove = compileImmutableSiblingSteps(
        paletteDoc(),
        rootAboveIds,
        frameId,
        frameIndex,
        false,
      )
    }
    return bakedRootAbove
  }

  let workingFxScratch: Uint8ClampedArray | null = null
  const activeLayerHasScopedEffects = Boolean(
    document.effects?.some(
      (fx) => fx.enabled && fx.scope === 'layer' && fx.targetLayerId === activeLayerId,
    ),
  )

  const firstAboveLayer = rootAboveIds[0] !== undefined ? document.layers[rootAboveIds[0]] : undefined
  const hasMaskChain =
    groupLevels.length === 0 &&
    (rootChainBaseIdx < activeRootIndex ||
      firstAboveLayer?.croppingMask === true ||
      firstAboveLayer?.clippingMask === true)

  const renderWorkingFromBytesInto = (
    target: Uint8ClampedArray,
    bytes: Uint8Array | Uint8ClampedArray,
  ) => {
    if (activeAlpha <= 0 || activeLayer === undefined) return
    const magicShift =
      activeLayer.kind === 'magic'
        ? computeMagicFrameOffset(activeLayer.magicConfig, frameIndex, document.frames.length)
        : { dx: 0, dy: 0, opacityScale: 1, wrap: false }

    const hasTransform =
      workingOffsetX !== 0 || workingOffsetY !== 0 || workingOffCanvasPixels.length > 0

    let directTarget = target
    let directAlpha = activeAlpha * magicShift.opacityScale
    let directBlend = activeBlend
    if (activeLayerHasScopedEffects) {
      if (workingFxScratch === null) {
        workingFxScratch = new Uint8ClampedArray(totalPixels * 4)
      } else {
        workingFxScratch.fill(0)
      }
      directTarget = workingFxScratch
      directAlpha = 1
      directBlend = 'normal'
    }

    if (working.kind === 'rgba8') {
      let sourceRgba: Uint8Array | Uint8ClampedArray = bytes
      if (hasTransform) {
        if (transformedRgbaGrid === null) transformedRgbaGrid = new Uint8ClampedArray(totalPixels * 4)
        else transformedRgbaGrid.fill(0)
        const minCy = Math.max(0, -workingOffsetY)
        const maxCy = Math.min(height, height - workingOffsetY)
        const minCx = Math.max(0, -workingOffsetX)
        const maxCx = Math.min(width, width - workingOffsetX)
        for (let cy = minCy; cy < maxCy; cy += 1) {
          const dy = cy + workingOffsetY
          const srcRowOff = (cy * width + minCx) * 4
          const dstRowOff = (dy * width + minCx + workingOffsetX) * 4
          const rowBytes = (maxCx - minCx) * 4
          if (rowBytes > 0) {
            transformedRgbaGrid.set(bytes.subarray(srcRowOff, srcRowOff + rowBytes), dstRowOff)
          }
        }
        for (const pixel of workingOffCanvasPixels) {
          const dx = pixel.x + workingOffsetX
          const dy = pixel.y + workingOffsetY
          if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
            const c = unpackRgbaU32(pixel.value)
            const dOff = (dy * width + dx) * 4
            transformedRgbaGrid[dOff] = c.r
            transformedRgbaGrid[dOff + 1] = c.g
            transformedRgbaGrid[dOff + 2] = c.b
            transformedRgbaGrid[dOff + 3] = c.a
          }
        }
        sourceRgba = transformedRgbaGrid
      }

      if (magicShift.dx === 0 && magicShift.dy === 0 && !magicShift.wrap) {
        for (let p = 0; p < totalPixels; p += 1) {
          const off = p * 4
          const aByte = sourceRgba[off + 3] ?? 0
          if (aByte === 0) continue
          compositePixelWithBlendFast(
            directTarget,
            off,
            sourceRgba[off] ?? 0,
            sourceRgba[off + 1] ?? 0,
            sourceRgba[off + 2] ?? 0,
            (aByte / 255) * directAlpha,
            directBlend,
          )
        }
      } else {
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            let sx = x - magicShift.dx
            let sy = y - magicShift.dy
            if (magicShift.wrap) {
              sx = ((sx % width) + width) % width
              sy = ((sy % height) + height) % height
            } else if (sx < 0 || sy < 0 || sx >= width || sy >= height) {
              continue
            }
            const sOff = (sy * width + sx) * 4
            const aByte = sourceRgba[sOff + 3] ?? 0
            if (aByte === 0) continue
            compositePixelWithBlendFast(
              directTarget,
              (y * width + x) * 4,
              sourceRgba[sOff] ?? 0,
              sourceRgba[sOff + 1] ?? 0,
              sourceRgba[sOff + 2] ?? 0,
              (aByte / 255) * directAlpha,
              directBlend,
            )
          }
        }
      }

      if (activeLayerHasScopedEffects && workingFxScratch !== null) {
        const fxOut = applyLayerScopedEffects(workingFxScratch, width, height, activeLayerId, document, {
          quality: 'draft',
          useCache: false,
        })
        const layerAlpha = activeAlpha * magicShift.opacityScale
        for (let pixel = 0; pixel < totalPixels; pixel += 1) {
          const offset = pixel * 4
          const srcA = ((fxOut[offset + 3] ?? 0) / 255) * layerAlpha
          if (srcA <= 0) continue
          compositePixelWithBlendFast(
            target,
            offset,
            fxOut[offset] ?? 0,
            fxOut[offset + 1] ?? 0,
            fxOut[offset + 2] ?? 0,
            srcA,
            activeBlend,
          )
        }
      }
      return
    }

    let sourceGrid: Uint8Array | Uint8ClampedArray = bytes
    if (hasTransform) {
      if (transformedGrid === null) transformedGrid = new Uint8Array(totalPixels)
      else transformedGrid.fill(0)
      const minCy = Math.max(0, -workingOffsetY)
      const maxCy = Math.min(height, height - workingOffsetY)
      const minCx = Math.max(0, -workingOffsetX)
      const maxCx = Math.min(width, width - workingOffsetX)
      for (let cy = minCy; cy < maxCy; cy += 1) {
        const dy = cy + workingOffsetY
        const srcRowStart = cy * width + minCx
        const dstRowStart = dy * width + minCx + workingOffsetX
        const rowLen = maxCx - minCx
        if (rowLen > 0) {
          transformedGrid.set(bytes.subarray(srcRowStart, srcRowStart + rowLen), dstRowStart)
        }
      }
      for (const pixel of workingOffCanvasPixels) {
        const dx = pixel.x + workingOffsetX
        const dy = pixel.y + workingOffsetY
        if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
          transformedGrid[dy * width + dx] = pixel.value & 0xff
        }
      }
      sourceGrid = transformedGrid
    }

    if (magicShift.dx === 0 && magicShift.dy === 0 && !magicShift.wrap) {
      for (let p = 0; p < totalPixels; p += 1) {
        const index = sourceGrid[p] ?? 0
        if (isTransparentIndexedIndex(index, activePolicy)) continue
        const channels = paletteChannels[index]
        if (channels === undefined) continue
        compositePixelWithBlendFast(
          directTarget,
          p * 4,
          channels.r,
          channels.g,
          channels.b,
          directAlpha,
          directBlend,
        )
      }
    } else {
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          let sx = x - magicShift.dx
          let sy = y - magicShift.dy
          if (magicShift.wrap) {
            sx = ((sx % width) + width) % width
            sy = ((sy % height) + height) % height
          } else if (sx < 0 || sy < 0 || sx >= width || sy >= height) {
            continue
          }
          const index = sourceGrid[sy * width + sx] ?? 0
          if (isTransparentIndexedIndex(index, activePolicy)) continue
          const channels = paletteChannels[index]
          if (channels === undefined) continue
          compositePixelWithBlendFast(
            directTarget,
            (y * width + x) * 4,
            channels.r,
            channels.g,
            channels.b,
            directAlpha,
            directBlend,
          )
        }
      }
    }

    if (activeLayerHasScopedEffects && workingFxScratch !== null) {
      const fxOut = applyLayerScopedEffects(workingFxScratch, width, height, activeLayerId, document, {
        quality: 'draft',
        useCache: false,
      })
      const layerAlpha = activeAlpha * magicShift.opacityScale
      for (let pixel = 0; pixel < totalPixels; pixel += 1) {
        const offset = pixel * 4
        const srcA = ((fxOut[offset + 3] ?? 0) / 255) * layerAlpha
        if (srcA <= 0) continue
        compositePixelWithBlendFast(
          target,
          offset,
          fxOut[offset] ?? 0,
          fxOut[offset + 1] ?? 0,
          fxOut[offset + 2] ?? 0,
          srcA,
          activeBlend,
        )
      }
    }
  }

  const blendScratchInto = (dest: Uint8ClampedArray, src: Uint8ClampedArray, group: LayerNode) => {
    const gAlpha = group.visible ? clampUnit(group.opacity / 100) : 0
    if (gAlpha <= 0) return
    const blend = group.blend
    for (let pixel = 0; pixel < totalPixels; pixel += 1) {
      const offset = pixel * 4
      const alphaByte = src[offset + 3] ?? 0
      if (alphaByte === 0) continue
      const srcA = (alphaByte / 255) * gAlpha
      compositePixelWithBlendFast(
        dest,
        offset,
        src[offset] ?? 0,
        src[offset + 1] ?? 0,
        src[offset + 2] ?? 0,
        srcA,
        blend,
      )
    }
  }

  const collectChangedPixels = (): number => {
    let dirtyCount = 0
    if (working.kind === 'rgba8') {
      if (currWorkingWords !== null && prevWorkingWords !== null) {
        const len = currWorkingWords.length
        for (let p = 0; p < len; p += 1) {
          if (currWorkingWords[p] !== prevWorkingWords[p]) {
            if (dirtyCount >= maxIncrementalDirty) return -1
            dirtyPixelList[dirtyCount] = p
            dirtyCount += 1
          }
        }
      } else {
        for (let p = 0; p < totalPixels; p += 1) {
          const off = p * 4
          if (
            currWorkingBytes[off] !== prevWorkingBytes[off] ||
            currWorkingBytes[off + 1] !== prevWorkingBytes[off + 1] ||
            currWorkingBytes[off + 2] !== prevWorkingBytes[off + 2] ||
            currWorkingBytes[off + 3] !== prevWorkingBytes[off + 3]
          ) {
            if (dirtyCount >= maxIncrementalDirty) return -1
            dirtyPixelList[dirtyCount] = p
            dirtyCount += 1
          }
        }
      }
      return dirtyCount
    }

    if (currWorkingWords !== null && prevWorkingWords !== null) {
      const len = currWorkingWords.length
      for (let w = 0; w < len; w += 1) {
        if (currWorkingWords[w] === prevWorkingWords[w]) continue
        const baseP = w * 4
        for (let k = 0; k < 4; k += 1) {
          const p = baseP + k
          if (currWorkingBytes[p] !== prevWorkingBytes[p]) {
            if (dirtyCount >= maxIncrementalDirty) return -1
            dirtyPixelList[dirtyCount] = p
            dirtyCount += 1
          }
        }
      }
      return dirtyCount
    }

    for (let p = 0; p < totalPixels; p += 1) {
      if (currWorkingBytes[p] !== prevWorkingBytes[p]) {
        if (dirtyCount >= maxIncrementalDirty) return -1
        dirtyPixelList[dirtyCount] = p
        dirtyCount += 1
      }
    }
    return dirtyCount
  }

  return {
    getBackdrop(): Uint8ClampedArray {
      if (groupLevels.length === 0) return backdrop
      const combined = new Uint8ClampedArray(backdrop)
      for (const lvl of groupLevels) {
        blendScratchInto(combined, lvl.belowBuffer, lvl.group)
      }
      return combined
    },
    setPalette(nextPalette: Palette): void {
      if (nextPalette !== currentPalette) {
        const oldColors = currentPalette.colors
        const newColors = nextPalette.colors
        let existingColorsChanged = newColors.length < oldColors.length
        if (!existingColorsChanged) {
          for (let i = 0; i < oldColors.length; i += 1) {
            if (oldColors[i] !== newColors[i]) {
              existingColorsChanged = true
              break
            }
          }
        }
        currentPalette = nextPalette
        paletteChannels = nextPalette.colors.map(parsePaletteColor)
        if (existingColorsChanged) {
          invalidateBakedAbove()
        }
      }
    },
    setWorkingTransform(
      offsetX: number,
      offsetY: number,
      offCanvasPixels: readonly OffCanvasPixel[] = [],
    ): void {
      workingOffsetX = Math.round(offsetX)
      workingOffsetY = Math.round(offsetY)
      workingOffCanvasPixels = offCanvasPixels
      hasBaselineFrame = false
    },
    renderPreview(): Uint8ClampedArray {
      copyWorkingBufferBytes(working, currWorkingBytes)

      const canIncremental =
        groupLevels.length === 0 &&
        !hasMaskChain &&
        !activeLayerHasScopedEffects &&
        activeLayer?.kind !== 'magic' &&
        workingOffsetX === 0 &&
        workingOffsetY === 0 &&
        workingOffCanvasPixels.length === 0

      if (canIncremental) {
        const rootSteps = getBakedRootAbove()
        if (hasBaselineFrame) {
          const dirtyCount = collectChangedPixels()
          if (dirtyCount === 0) {
            return output
          }
          if (dirtyCount > 0) {
            for (let i = 0; i < dirtyCount; i += 1) {
              const p = dirtyPixelList[i]!
              const off = p * 4
              output[off] = backdrop[off] ?? 0
              output[off + 1] = backdrop[off + 1] ?? 0
              output[off + 2] = backdrop[off + 2] ?? 0
              output[off + 3] = backdrop[off + 3] ?? 0

              if (activeAlpha > 0 && activeLayer !== undefined) {
                if (working.kind === 'rgba8') {
                  const aByte = currWorkingBytes[off + 3] ?? 0
                  if (aByte > 0) {
                    compositePixelWithBlendFast(
                      output,
                      off,
                      currWorkingBytes[off] ?? 0,
                      currWorkingBytes[off + 1] ?? 0,
                      currWorkingBytes[off + 2] ?? 0,
                      (aByte / 255) * activeAlpha,
                      activeBlend,
                    )
                  }
                  prevWorkingBytes[off] = currWorkingBytes[off] ?? 0
                  prevWorkingBytes[off + 1] = currWorkingBytes[off + 1] ?? 0
                  prevWorkingBytes[off + 2] = currWorkingBytes[off + 2] ?? 0
                  prevWorkingBytes[off + 3] = currWorkingBytes[off + 3] ?? 0
                } else {
                  const idx = currWorkingBytes[p] ?? 0
                  if (!isTransparentIndexedIndex(idx, activePolicy)) {
                    const ch = paletteChannels[idx]
                    if (ch !== undefined) {
                      compositePixelWithBlendFast(
                        output,
                        off,
                        ch.r,
                        ch.g,
                        ch.b,
                        activeAlpha,
                        activeBlend,
                      )
                    }
                  }
                  prevWorkingBytes[p] = idx
                }
              } else if (working.kind === 'rgba8') {
                prevWorkingBytes[off] = currWorkingBytes[off] ?? 0
                prevWorkingBytes[off + 1] = currWorkingBytes[off + 1] ?? 0
                prevWorkingBytes[off + 2] = currWorkingBytes[off + 2] ?? 0
                prevWorkingBytes[off + 3] = currWorkingBytes[off + 3] ?? 0
              } else {
                prevWorkingBytes[p] = currWorkingBytes[p] ?? 0
              }

              if (rootSteps.length > 0) {
                compositeBakedStepsAtOffset(rootSteps, output, off, p)
              }
            }
            return output
          }
        }

        output.set(backdrop)
        renderWorkingFromBytesInto(output, currWorkingBytes)
        if (rootSteps.length > 0) {
          compositeBakedStepsInto(rootSteps, output)
        }
        prevWorkingBytes.set(currWorkingBytes)
        hasBaselineFrame = true
        return output
      }

      hasBaselineFrame = false
      output.set(backdrop)

      if (groupLevels.length > 0) {
        const doc = paletteDoc()
        const inner = groupLevels[groupLevels.length - 1]!
        inner.scratch.set(inner.belowBuffer)
        renderWorkingFromBytesInto(inner.scratch, currWorkingBytes)
        if (inner.aboveIds.length > 0) {
          if (inner.bakedAbove === null) {
            inner.bakedAbove = compileImmutableSiblingSteps(
              doc,
              inner.aboveIds,
              frameId,
              frameIndex,
              inner.group.groupMask === true,
            )
          }
          compositeBakedStepsInto(inner.bakedAbove, inner.scratch)
        }
        for (let lvlIdx = groupLevels.length - 1; lvlIdx > 0; lvlIdx -= 1) {
          const curLvl = groupLevels[lvlIdx]!
          const parentLvl = groupLevels[lvlIdx - 1]!
          parentLvl.scratch.set(parentLvl.belowBuffer)
          blendScratchInto(parentLvl.scratch, curLvl.scratch, curLvl.group)
          if (parentLvl.aboveIds.length > 0) {
            if (parentLvl.bakedAbove === null) {
              parentLvl.bakedAbove = compileImmutableSiblingSteps(
                doc,
                parentLvl.aboveIds,
                frameId,
                frameIndex,
                parentLvl.group.groupMask === true,
              )
            }
            compositeBakedStepsInto(parentLvl.bakedAbove, parentLvl.scratch)
          }
        }
        const topLvl = groupLevels[0]!
        blendScratchInto(output, topLvl.scratch, topLvl.group)
        const rootSteps = getBakedRootAbove()
        if (rootSteps.length > 0) {
          compositeBakedStepsInto(rootSteps, output)
        }
      } else if (hasMaskChain) {
        const doc = paletteDoc()
        if (cachedMaskSiblings === null) cachedMaskSiblings = new Map()
        const getSiblingRgba = (sibId: Id): Uint8ClampedArray | null => {
          if (cachedMaskSiblings!.has(sibId)) {
            return cachedMaskSiblings!.get(sibId) ?? null
          }
          const rendered = renderNodeRgba(doc, sibId, frameId, frameIndex)
          cachedMaskSiblings!.set(sibId, rendered)
          return rendered
        }
        const chainEndIdx = (() => {
          let k = activeRootIndex + 1
          while (k < document.rootLayerIds.length) {
            const sib = document.layers[document.rootLayerIds[k]!]
            if (sib === undefined || (sib.croppingMask !== true && sib.clippingMask !== true)) break
            k += 1
          }
          return k
        })()
        const baseId = document.rootLayerIds[rootChainBaseIdx]!
        const baseNode = document.layers[baseId]
        let baseRgba: Uint8ClampedArray | null = null
        if (baseId === activeLayerId) {
          const tmp = new Uint8ClampedArray(totalPixels * 4)
          renderWorkingFromBytesInto(tmp, currWorkingBytes)
          baseRgba = activeLayer && activeLayer.visible && activeLayer.opacity > 0 ? tmp : null
        } else {
          const cached = getSiblingRgba(baseId)
          baseRgba = cached !== null ? new Uint8ClampedArray(cached) : null
        }
        if (baseRgba !== null && baseNode !== undefined) {
          for (let k = rootChainBaseIdx + 1; k < chainEndIdx; k += 1) {
            const mId = document.rootLayerIds[k]!
            const mLayer = document.layers[mId]
            if (mLayer === undefined || mLayer.croppingMask !== true) continue
            let cropRgba: Uint8ClampedArray | null = null
            if (mId === activeLayerId) {
              if (activeLayer && activeLayer.visible && activeLayer.opacity > 0) {
                cropRgba = new Uint8ClampedArray(totalPixels * 4)
                renderWorkingFromBytesInto(cropRgba, currWorkingBytes)
              }
            } else {
              cropRgba = getSiblingRgba(mId)
            }
            if (cropRgba !== null) applyCroppingMaskAlpha(baseRgba, cropRgba, totalPixels)
          }
          const baseMask = blendRgbaBufferInto(baseRgba, width, height, baseNode.blend, output, null)
          for (let k = rootChainBaseIdx + 1; k < chainEndIdx; k += 1) {
            const mId = document.rootLayerIds[k]!
            const mLayer = document.layers[mId]
            if (mLayer === undefined || mLayer.clippingMask !== true) continue
            let clipRgba: Uint8ClampedArray | null = null
            if (mId === activeLayerId) {
              if (activeLayer && activeLayer.visible && activeLayer.opacity > 0) {
                clipRgba = new Uint8ClampedArray(totalPixels * 4)
                renderWorkingFromBytesInto(clipRgba, currWorkingBytes)
              }
            } else {
              clipRgba = getSiblingRgba(mId)
            }
            if (clipRgba !== null) {
              blendRgbaBufferInto(clipRgba, width, height, mLayer.blend, output, baseMask)
            }
          }
        }
        if (chainEndIdx < document.rootLayerIds.length) {
          if (bakedMaskTailAbove === null) {
            bakedMaskTailAbove = compileImmutableSiblingSteps(
              doc,
              document.rootLayerIds.slice(chainEndIdx),
              frameId,
              frameIndex,
              false,
            )
          }
          compositeBakedStepsInto(bakedMaskTailAbove, output)
        }
      } else {
        renderWorkingFromBytesInto(output, currWorkingBytes)
        const rootSteps = getBakedRootAbove()
        if (rootSteps.length > 0) {
          compositeBakedStepsInto(rootSteps, output)
        }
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

/**
 * Computes the next pan translation when zooming from `currentZoom` to `nextZoom`
 * so the point under `anchorLocal` stays visually fixed relative to the viewport.
 */
export function computeAnchoredZoomPan(
  anchorLocal: Point,
  surfaceCenterLocal: Point,
  currentZoom: number,
  currentPan: Point,
  nextZoom: number,
): Point {
  if (!Number.isFinite(currentZoom) || currentZoom <= 0) return currentPan
  const factor = 1 - nextZoom / currentZoom
  return {
    x: currentPan.x + factor * (anchorLocal.x - surfaceCenterLocal.x),
    y: currentPan.y + factor * (anchorLocal.y - surfaceCenterLocal.y),
  }
}

export function clientToDocumentPosition(
  clientX: number,
  clientY: number,
  canvasBounds: { readonly left: number; readonly top: number; readonly width: number; readonly height: number },
  docWidth: number,
  docHeight: number,
  zoom: number,
  rotationDeg = 0,
): { x: number; y: number } {
  if (canvasBounds.width <= 0 || canvasBounds.height <= 0 || zoom <= 0) {
    return { x: 0, y: 0 }
  }
  if (rotationDeg === 0) {
    return {
      x: ((clientX - canvasBounds.left) / canvasBounds.width) * docWidth,
      y: ((clientY - canvasBounds.top) / canvasBounds.height) * docHeight,
    }
  }
  const cx = canvasBounds.left + canvasBounds.width / 2
  const cy = canvasBounds.top + canvasBounds.height / 2
  const dx = clientX - cx
  const dy = clientY - cy
  const rad = (-rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const unrotatedX = dx * cos - dy * sin + (docWidth * zoom) / 2
  const unrotatedY = dx * sin + dy * cos + (docHeight * zoom) / 2
  return { x: unrotatedX / zoom, y: unrotatedY / zoom }
}

export function clientToDocumentPixel(
  clientX: number,
  clientY: number,
  canvasBounds: { readonly left: number; readonly top: number; readonly width: number; readonly height: number },
  docWidth: number,
  docHeight: number,
  zoom: number,
  rotationDeg = 0,
): Point {
  const pos = clientToDocumentPosition(clientX, clientY, canvasBounds, docWidth, docHeight, zoom, rotationDeg)
  return { x: Math.floor(pos.x), y: Math.floor(pos.y) }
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
 * 4-connected (or 8-connected diagonal) scanline flood fill on indexed8 or rgba8 working buffers.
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
  options?: {
    readonly diagonal?: boolean
    readonly activeHex?: string
    readonly activeAlpha?: number
  },
): boolean {
  if (startX < 0 || startY < 0 || startX >= width || startY >= height) return false
  const startOffset = startY * width + startX
  const isRgba = working.kind === 'rgba8'
  const diagonal = options?.diagonal ?? false

  const targetVal = readWorkingPixelValue(working, startOffset)
  let fillVal = fillIndex & 0xff
  if (isRgba) {
    if (fillIndex === 0 && options?.activeHex === undefined) {
      fillVal = 0
    } else {
      const rgb = hexToRgb(options?.activeHex ?? palette.colors[fillIndex] ?? '#000000')
      const a = options?.activeAlpha !== undefined ? Math.max(0, Math.min(255, Math.round(options.activeAlpha))) : 255
      fillVal = a === 0 ? 0 : packRgbaU32(rgb.r, rgb.g, rgb.b, a)
    }
  }
  if (targetVal === fillVal) return false

  const visited = new Uint8Array(width * height)
  const stack: number[] = [startX, startY]
  let changed = false

  while (stack.length > 0) {
    const y = stack.pop()!
    const x = stack.pop()!
    const offset = y * width + x
    if (visited[offset]) continue
    visited[offset] = 1

    if (readWorkingPixelValue(working, offset) !== targetVal) continue
    writeWorkingPixelValue(working, offset, fillVal, palette)
    changed = true

    if (x > 0) { stack.push(x - 1); stack.push(y) }
    if (x < width - 1) { stack.push(x + 1); stack.push(y) }
    if (y > 0) { stack.push(x); stack.push(y - 1) }
    if (y < height - 1) { stack.push(x); stack.push(y + 1) }
    if (diagonal) {
      if (x > 0 && y > 0) { stack.push(x - 1); stack.push(y - 1) }
      if (x < width - 1 && y > 0) { stack.push(x + 1); stack.push(y - 1) }
      if (x > 0 && y < height - 1) { stack.push(x - 1); stack.push(y + 1) }
      if (x < width - 1 && y < height - 1) { stack.push(x + 1); stack.push(y + 1) }
    }
  }

  return changed
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const BAYER2 = [0, 2, 3, 1]

export function matchesDitherPattern(x: number, y: number, pattern: DitherPattern): boolean {
  if (pattern === 'checker-50') return ((x + y) & 1) === 0
  if (pattern === 'diagonal') return (((x + y) % 3) + 3) % 3 === 0
  if (pattern === 'stripe-h') return (y & 1) === 0
  if (pattern === 'stripe-v') return (x & 1) === 0
  if (pattern === 'noise') {
    const h = (Math.imul(x * 374761393 + y * 668265263, 1274126177) >>> 0) % 256
    return h < 128
  }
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

/**
 * Pixquare behavior: when a drawing tool (brush, line, shape) is used at 0% opacity,
 * it acts as an eraser (writing palette index 0 with full footprint coverage).
 */
export function resolveStrokeOpacityParams(
  tool: ToolId,
  opacity: number,
  paletteIndex: number,
): { readonly paletteIndex: number; readonly opacity: number; readonly actingAsEraser: boolean } {
  if (tool === 'eraser') {
    return { paletteIndex: 0, opacity, actingAsEraser: true }
  }
  if (opacity <= 0 && (tool === 'brush' || tool === 'line' || tool === 'rect')) {
    return { paletteIndex: 0, opacity: 100, actingAsEraser: true }
  }
  return { paletteIndex, opacity, actingAsEraser: false }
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

function createSeededRng(seed: number): () => number {
  let t = seed >>> 0 || 0x6d2b79f5
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface StrokeOpacityBlendContext {
  readonly baseWorking: WorkingPixelBuffer
  readonly backdropRgba: Uint8ClampedArray | null
  readonly isBaseLayer: boolean
  readonly touchedMask: Uint8Array
  readonly colorCache: Map<string, number>
  readonly paletteLocked?: boolean
  readonly activeHex?: string
  readonly activeAlpha?: number
  readonly watercolor?: boolean
  document: ProjectDocument
}

export function createStrokeOpacityBlendContext(
  baseWorking: WorkingPixelBuffer,
  backdropRgba: Uint8ClampedArray | null,
  document: ProjectDocument,
  isBase: boolean,
  paletteLocked = false,
  options?: {
    readonly activeHex?: string
    readonly activeAlpha?: number
    readonly watercolor?: boolean
  },
): StrokeOpacityBlendContext {
  return {
    baseWorking,
    backdropRgba,
    isBaseLayer: isBase,
    touchedMask: new Uint8Array(document.canvas.width * document.canvas.height),
    colorCache: new Map<string, number>(),
    paletteLocked,
    ...(options?.activeHex !== undefined ? { activeHex: options.activeHex } : {}),
    ...(options?.activeAlpha !== undefined ? { activeAlpha: options.activeAlpha } : {}),
    ...(options?.watercolor !== undefined ? { watercolor: options.watercolor } : {}),
    document,
  }
}

const MAX_AUTO_BLEND_PALETTE_COLORS = 240
const MAX_BLEND_FALLBACK_RGB_DIST_SQ = 300

function findNearestPaletteColorWithDist(
  palette: Palette,
  r: number,
  g: number,
  b: number,
  includeIndexZero: boolean,
): { readonly index: number; readonly distSq: number } {
  let bestIndex = includeIndexZero ? 0 : 1
  let bestDist = Infinity
  const start = includeIndexZero ? 0 : 1
  for (let i = start; i < palette.colors.length; i += 1) {
    const c = hexToRgb(palette.colors[i]!)
    const dist = (c.r - r) ** 2 + (c.g - g) ** 2 + (c.b - b) ** 2
    if (dist < bestDist) {
      bestDist = dist
      bestIndex = i
    }
  }
  return { index: bestIndex, distSq: bestDist }
}

function resolveBlendedIndexedIndex(
  blendCtx: StrokeOpacityBlendContext,
  r: number,
  g: number,
  b: number,
): number | undefined {
  const hex = rgbToHex(r, g, b)
  const cached = blendCtx.colorCache.get(hex)
  if (cached !== undefined) return cached

  const minIdx = blendCtx.isBaseLayer ? 0 : 1
  const existingIdx = blendCtx.document.palette.colors.findIndex(
    (entry, idx) => idx >= minIdx && entry === hex,
  )
  if (existingIdx >= minIdx) {
    blendCtx.colorCache.set(hex, existingIdx)
    return existingIdx
  }

  if (
    !blendCtx.paletteLocked &&
    blendCtx.document.palette.colors.length < MAX_AUTO_BLEND_PALETTE_COLORS
  ) {
    const res = resolveColorIndex(blendCtx.document, hex, minIdx)
    if (res !== null) {
      blendCtx.document = res.document
      blendCtx.colorCache.set(hex, res.index)
      return res.index
    }
  }

  const nearest = findNearestPaletteColorWithDist(
    blendCtx.document.palette,
    r,
    g,
    b,
    blendCtx.isBaseLayer,
  )
  if (nearest.distSq <= MAX_BLEND_FALLBACK_RGB_DIST_SQ) {
    blendCtx.colorCache.set(hex, nearest.index)
    return nearest.index
  }
  return undefined
}

export function paintPixelWithOpacity(
  working: WorkingPixelBuffer,
  offset: number,
  targetIndex: number,
  palette: Palette,
  opacity: number,
  alphaLock: boolean,
  actingAsEraser: boolean,
  blendCtx?: StrokeOpacityBlendContext,
  activeHexOverride?: string,
  activeAlphaOverride?: number,
): boolean {
  if (working.kind === 'rgba8') {
    const cur = readRgbaPixel(working, offset)
    if (alphaLock && cur.a === 0) return false
    const isBase = blendCtx?.isBaseLayer ?? false
    const watercolor = blendCtx?.watercolor ?? false
    const alphaPct = Math.max(0, Math.min(1, opacity / 100))

    if (actingAsEraser || opacity <= 0) {
      if (!actingAsEraser && opacity <= 0) return false
      const basePx = blendCtx !== undefined ? readRgbaPixel(blendCtx.baseWorking, offset) : cur
      if (alphaLock && basePx.a === 0) return false
      if (!watercolor && blendCtx !== undefined) {
        if (blendCtx.touchedMask[offset] === 1) return false
        blendCtx.touchedMask[offset] = 1
      }
      if (isBase) {
        const paper = hexToRgb((blendCtx?.document.palette ?? palette).colors[0] ?? '#ffffff')
        const outR = Math.round(basePx.r + (paper.r - basePx.r) * alphaPct)
        const outG = Math.round(basePx.g + (paper.g - basePx.g) * alphaPct)
        const outB = Math.round(basePx.b + (paper.b - basePx.b) * alphaPct)
        writeRgbaPixel(working, offset, { r: outR, g: outG, b: outB, a: 255 })
        return true
      }
      const nextA = opacity >= 100 ? 0 : Math.max(0, Math.round(basePx.a * (1 - alphaPct)))
      writeRgbaPixel(
        working,
        offset,
        nextA === 0 ? { r: 0, g: 0, b: 0, a: 0 } : { r: basePx.r, g: basePx.g, b: basePx.b, a: nextA },
      )
      return true
    }

    const colorHex = activeHexOverride ?? blendCtx?.activeHex ?? palette.colors[targetIndex] ?? '#000000'
    const srcRgb = hexToRgb(colorHex)
    const colorAlphaByte = Math.max(0, Math.min(255, Math.round(activeAlphaOverride ?? blendCtx?.activeAlpha ?? 255)))
    const effAlpha = clampUnit((colorAlphaByte / 255) * alphaPct)
    if (effAlpha <= 0) return false

    if (effAlpha >= 1) {
      if (blendCtx !== undefined && !watercolor && blendCtx.touchedMask[offset] === 1) return false
      if (blendCtx !== undefined) blendCtx.touchedMask[offset] = 1
      writeRgbaPixel(working, offset, { r: srcRgb.r, g: srcRgb.g, b: srcRgb.b, a: 255 })
      return true
    }

    if (!watercolor && blendCtx !== undefined) {
      if (blendCtx.touchedMask[offset] === 1) return false
      blendCtx.touchedMask[offset] = 1
    }

    const basePx =
      !watercolor && blendCtx !== undefined ? readRgbaPixel(blendCtx.baseWorking, offset) : cur
    const dstA = basePx.a / 255
    const outA = effAlpha + dstA * (1 - effAlpha)
    if (outA <= 0) return false
    const outR = Math.round((srcRgb.r * effAlpha + basePx.r * dstA * (1 - effAlpha)) / outA)
    const outG = Math.round((srcRgb.g * effAlpha + basePx.g * dstA * (1 - effAlpha)) / outA)
    const outB = Math.round((srcRgb.b * effAlpha + basePx.b * dstA * (1 - effAlpha)) / outA)
    writeRgbaPixel(working, offset, { r: outR, g: outG, b: outB, a: Math.round(outA * 255) })
    return true
  }

  if (opacity >= 100 || blendCtx === undefined) {
    if (blendCtx !== undefined && !blendCtx.watercolor && blendCtx.touchedMask[offset] === 1) {
      return false
    }
    const existing = working.readByte(offset)
    if (alphaLock && existing === 0) return false
    writePaletteIndex(working, offset, targetIndex, palette)
    if (blendCtx !== undefined) blendCtx.touchedMask[offset] = 1
    return true
  }

  if (opacity <= 0) {
    if (actingAsEraser) {
      const existing = working.readByte(offset)
      if (alphaLock && existing === 0) return false
      writePaletteIndex(working, offset, 0, blendCtx.document.palette)
      return true
    }
    return false
  }

  if (!blendCtx.watercolor && blendCtx.touchedMask[offset] === 1) return false

  const baseIdx = blendCtx.watercolor ? working.readByte(offset) : blendCtx.baseWorking.readByte(offset)
  if (alphaLock && baseIdx === 0) return false

  const activePalette = blendCtx.document.palette
  const alpha = Math.max(0, Math.min(1, opacity / 100))

  let dst: { r: number; g: number; b: number } | null = null
  if (baseIdx !== 0) {
    dst = hexToRgb(activePalette.colors[baseIdx] ?? '#000000')
  } else if (blendCtx.isBaseLayer) {
    dst = hexToRgb(activePalette.colors[0] ?? '#ffffff')
  } else if (blendCtx.backdropRgba !== null && (blendCtx.backdropRgba[offset * 4 + 3] ?? 0) > 0) {
    dst = {
      r: blendCtx.backdropRgba[offset * 4] ?? 255,
      g: blendCtx.backdropRgba[offset * 4 + 1] ?? 255,
      b: blendCtx.backdropRgba[offset * 4 + 2] ?? 255,
    }
  }

  if (actingAsEraser) {
    if (baseIdx === 0) {
      blendCtx.touchedMask[offset] = 1
      return false
    }
    if (dst === null) {
      blendCtx.touchedMask[offset] = 1
      return false
    }
    let eraseTarget: { r: number; g: number; b: number } | null = null
    if (blendCtx.isBaseLayer) {
      eraseTarget = hexToRgb(activePalette.colors[0] ?? '#ffffff')
    } else if (blendCtx.backdropRgba !== null && (blendCtx.backdropRgba[offset * 4 + 3] ?? 0) > 0) {
      eraseTarget = {
        r: blendCtx.backdropRgba[offset * 4] ?? 255,
        g: blendCtx.backdropRgba[offset * 4 + 1] ?? 255,
        b: blendCtx.backdropRgba[offset * 4 + 2] ?? 255,
      }
    }
    if (eraseTarget === null) {
      if (opacity >= 50) {
        writePaletteIndex(working, offset, 0, activePalette)
        blendCtx.touchedMask[offset] = 1
        return true
      }
      blendCtx.touchedMask[offset] = 1
      return false
    }
    const r = Math.round(eraseTarget.r * alpha + dst.r * (1 - alpha))
    const g = Math.round(eraseTarget.g * alpha + dst.g * (1 - alpha))
    const b = Math.round(eraseTarget.b * alpha + dst.b * (1 - alpha))
    const resolved = resolveBlendedIndexedIndex(blendCtx, r, g, b)
    blendCtx.touchedMask[offset] = 1
    if (resolved !== undefined) {
      writePaletteIndex(working, offset, resolved, blendCtx.document.palette)
      return true
    }
    const docWidth = Math.max(1, blendCtx.document.canvas.width)
    const px = offset % docWidth
    const py = Math.floor(offset / docWidth)
    if (coversStrokeOpacity(px, py, opacity)) {
      writePaletteIndex(working, offset, 0, blendCtx.document.palette)
      return true
    }
    return false
  }

  if (dst === null) {
    writePaletteIndex(working, offset, targetIndex, activePalette)
    blendCtx.touchedMask[offset] = 1
    return true
  }

  const src = hexToRgb(activePalette.colors[targetIndex] ?? '#000000')
  const r = Math.round(src.r * alpha + dst.r * (1 - alpha))
  const g = Math.round(src.g * alpha + dst.g * (1 - alpha))
  const b = Math.round(src.b * alpha + dst.b * (1 - alpha))

  const resolved = resolveBlendedIndexedIndex(blendCtx, r, g, b)
  blendCtx.touchedMask[offset] = 1
  if (resolved !== undefined) {
    writePaletteIndex(working, offset, resolved, blendCtx.document.palette)
    return true
  }
  const docWidth = Math.max(1, blendCtx.document.canvas.width)
  const px = offset % docWidth
  const py = Math.floor(offset / docWidth)
  if (coversStrokeOpacity(px, py, opacity)) {
    writePaletteIndex(working, offset, targetIndex, blendCtx.document.palette)
    return true
  }
  return false
}

export interface BrushStampOptions {
  readonly shape?: BrushMode
  readonly ditherPattern?: DitherPattern
  readonly shading?: ShadingMode
  readonly selectionMask?: Uint8Array | null
  readonly blendCtx?: StrokeOpacityBlendContext | undefined
  readonly actingAsEraser?: boolean
  readonly tileWrap?: { readonly tileWidth: number; readonly tileHeight: number } | null
  readonly sprayMode?: 'size' | 'opacity'
  readonly sprayIntensity?: number
  readonly rngSeed?: number
  readonly activeHex?: string
  readonly activeAlpha?: number
  readonly watercolor?: boolean
}

/**
 * Stamp a brush footprint of the given size centered on (cx, cy).
 * Supports Square, Round, Dither, Spray (Size/Opacity), Jumble, Shading, Real Opacity/Watercolor Blending, Tile Wrap, RGBA8, and Selection Mask clipping.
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
  const rawX0 = cx - half
  const rawY0 = cy - half
  const rawX1 = rawX0 + size - 1
  const rawY1 = rawY0 + size - 1

  const tileWrap = options?.tileWrap ?? null
  const x0 = tileWrap !== null ? rawX0 : Math.max(0, rawX0)
  const y0 = tileWrap !== null ? rawY0 : Math.max(0, rawY0)
  const x1 = tileWrap !== null ? rawX1 : Math.min(width - 1, rawX1)
  const y1 = tileWrap !== null ? rawY1 : Math.min(height - 1, rawY1)

  const shape = options?.shape ?? 'square'
  const ditherPattern = options?.ditherPattern ?? 'bayer-4x4'
  const shading = options?.shading ?? 'off'
  const mask = options?.selectionMask ?? null
  const blendCtx = options?.blendCtx
  const actingAsEraser = options?.actingAsEraser ?? false
  const sprayMode = options?.sprayMode ?? 'size'
  const sprayIntensity = options?.sprayIntensity ?? opacity
  const baseSeed =
    options?.rngSeed ?? (((cx + 17) * 73856093) ^ ((cy + 31) * 19349663) ^ (size * 83492791))
  const rng = createSeededRng(baseSeed)
  const opacityRng = createSeededRng((baseSeed ^ 0x9e3779b9) >>> 0)
  const isSpray = shape === 'spray' || shape === 'spray-opacity'
  const isSprayOpacity = shape === 'spray-opacity' || (shape === 'spray' && sprayMode === 'opacity')
  const radius = size / 2
  const centerExactX = rawX0 + (size - 1) / 2
  const centerExactY = rawY0 + (size - 1) / 2
  const isRgba = working.kind === 'rgba8'

  let painted = false

  if (shape === 'jumble') {
    const wrapCoord = (px: number, py: number): { tx: number; ty: number } => {
      if (tileWrap === null) return { tx: px, ty: py }
      const tw = Math.max(1, tileWrap.tileWidth)
      const th = Math.max(1, tileWrap.tileHeight)
      const ox = Math.floor(cx / tw) * tw
      const oy = Math.floor(cy / th) * th
      return {
        tx: ox + ((((px - ox) % tw) + tw) % tw),
        ty: oy + ((((py - oy) % th) + th) % th),
      }
    }
    for (let py = y0; py <= y1; py += 1) {
      for (let px = x0; px <= x1; px += 1) {
        const { tx, ty } = wrapCoord(px, py)
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue
        const offset = ty * width + tx
        if (mask !== null && mask[offset] === 0) continue
        if (blendCtx === undefined && !coversStrokeOpacity(tx, ty, opacity)) continue
        const stepDx = Math.floor(rng() * 3) - 1
        const stepDy = Math.floor(rng() * 3) - 1
        const neighbor = wrapCoord(px + stepDx, py + stepDy)
        const nx = Math.max(0, Math.min(width - 1, neighbor.tx))
        const ny = Math.max(0, Math.min(height - 1, neighbor.ty))
        const nOffset = ny * width + nx
        if (mask !== null && mask[nOffset] === 0) continue
        if (alphaLock && (isWorkingPixelZero(working, offset) || isWorkingPixelZero(working, nOffset))) continue
        const a = readWorkingPixelValue(working, offset)
        const b = readWorkingPixelValue(working, nOffset)
        if (a !== b) {
          writeWorkingPixelValue(working, offset, b, palette)
          writeWorkingPixelValue(working, nOffset, a, palette)
          painted = true
        }
      }
    }
    return painted
  }

  for (let py = y0; py <= y1; py += 1) {
    for (let px = x0; px <= x1; px += 1) {
      if (shape === 'round' || isSpray) {
        const dx = px - centerExactX
        const dy = py - centerExactY
        if (size > 2 && dx * dx + dy * dy > radius * radius + 0.15) continue
      }

      let tx = px
      let ty = py
      if (tileWrap !== null) {
        const tw = Math.max(1, tileWrap.tileWidth)
        const th = Math.max(1, tileWrap.tileHeight)
        const tileOriginX = Math.floor(cx / tw) * tw
        const tileOriginY = Math.floor(cy / th) * th
        tx = tileOriginX + ((((px - tileOriginX) % tw) + tw) % tw)
        ty = tileOriginY + ((((py - tileOriginY) % th) + th) % th)
      }
      if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue

      let localOpacity = opacity
      if (isSpray) {
        const density = Math.max(0.08, (sprayIntensity / 100) * 0.35)
        if (rng() > density) continue
        if (isSprayOpacity) {
          const distRatio =
            size > 1
              ? Math.min(1, Math.hypot(px - centerExactX, py - centerExactY) / Math.max(0.5, radius))
              : 0
          const falloff = Math.max(0.35, 1 - distRatio * 0.45)
          const randomWeight = 0.15 + 0.85 * opacityRng()
          const rawRatio = Math.max(0.05, Math.min(1, falloff * randomWeight))
          if (isRgba) {
            localOpacity = Math.max(5, Math.min(100, Math.round(opacity * rawRatio)))
          } else {
            const bandPct = Math.max(1, Math.min(4, Math.ceil(rawRatio * 4))) * 25
            localOpacity = Math.max(5, Math.min(100, Math.round((opacity * bandPct) / 100)))
          }
          if (!isRgba && blendCtx === undefined && !coversStrokeOpacity(tx, ty, localOpacity)) continue
        }
      } else if (shape === 'dither') {
        if (!matchesDitherPattern(tx, ty, ditherPattern)) continue
        if (!isRgba && blendCtx === undefined && !coversStrokeOpacity(tx, ty, opacity)) continue
      } else if (!isRgba && blendCtx === undefined) {
        if (!coversStrokeOpacity(tx, ty, opacity)) continue
      }

      const offset = ty * width + tx
      if (mask !== null && mask[offset] === 0) continue
      if (alphaLock && isWorkingPixelZero(working, offset)) continue

      let targetHex = options?.activeHex ?? blendCtx?.activeHex
      if (isRgba && shading !== 'off') {
        const curRgba = readRgbaPixel(working, offset)
        if (curRgba.a > 0) {
          const delta = shading === 'lighten' ? 24 : -24
          targetHex = rgbToHex(
            Math.max(0, Math.min(255, curRgba.r + delta)),
            Math.max(0, Math.min(255, curRgba.g + delta)),
            Math.max(0, Math.min(255, curRgba.b + delta)),
          )
        }
      }

      const existingIdx = isRgba ? 1 : working.readByte(offset)
      const targetIndex =
        !isRgba && shading !== 'off' && paletteIndex !== 0
          ? shadePaletteIndex(existingIdx, blendCtx?.document.palette ?? palette, shading)
          : paletteIndex

      if (
        paintPixelWithOpacity(
          working,
          offset,
          targetIndex,
          blendCtx?.document.palette ?? palette,
          localOpacity,
          alphaLock,
          actingAsEraser,
          blendCtx,
          targetHex,
          options?.activeAlpha,
        )
      ) {
        painted = true
      }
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

export function roundedRectPoints(
  from: Point,
  to: Point,
  cornerRadius: number,
  filled: boolean,
): Point[] {
  const x0 = Math.min(from.x, to.x)
  const y0 = Math.min(from.y, to.y)
  const x1 = Math.max(from.x, to.x)
  const y1 = Math.max(from.y, to.y)
  const width = x1 - x0 + 1
  const height = y1 - y0 + 1
  const r = Math.min(
    Math.max(0, Math.round(cornerRadius)),
    Math.floor((width - 1) / 2),
    Math.floor((height - 1) / 2),
  )
  if (r <= 0 || width < 3 || height < 3) {
    return filled ? rectFilledPoints(from, to) : rectOutlinePoints(from, to)
  }

  const limitSq = (r + 0.2) * (r + 0.2)
  const inside = new Set<string>()
  const filledPoints: Point[] = []

  for (let y = y0; y <= y1; y += 1) {
    const dy = y < y0 + r ? y0 + r - y : y > y1 - r ? y - (y1 - r) : 0
    for (let x = x0; x <= x1; x += 1) {
      const dx = x < x0 + r ? x0 + r - x : x > x1 - r ? x - (x1 - r) : 0
      if (dx * dx + dy * dy <= limitSq) {
        inside.add(`${x},${y}`)
        if (filled) filledPoints.push({ x, y })
      }
    }
  }

  if (filled) return filledPoints

  const outline: Point[] = []
  for (const key of inside) {
    const [xs, ys] = key.split(',')
    const x = Number(xs)
    const y = Number(ys)
    if (
      !inside.has(`${x - 1},${y}`) ||
      !inside.has(`${x + 1},${y}`) ||
      !inside.has(`${x},${y - 1}`) ||
      !inside.has(`${x},${y + 1}`)
    ) {
      outline.push({ x, y })
    }
  }
  return outline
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
    if (!isWorkingPixelZero(working, i)) {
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
  const { docWidth, docHeight, mask, offCanvasCoords } = existing
  const next = new Uint8Array(docWidth * docHeight)
  const nextOffCanvas: Point[] = []
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  const addPoint = (nx: number, ny: number): void => {
    if (nx < minX) minX = nx
    if (ny < minY) minY = ny
    if (nx > maxX) maxX = nx
    if (ny > maxY) maxY = ny
    if (nx >= 0 && ny >= 0 && nx < docWidth && ny < docHeight) {
      next[ny * docWidth + nx] = 1
    } else {
      nextOffCanvas.push({ x: nx, y: ny })
    }
  }

  for (let y = 0; y < docHeight; y += 1) {
    for (let x = 0; x < docWidth; x += 1) {
      if (mask[y * docWidth + x] !== 1) continue
      addPoint(x + dx, y + dy)
    }
  }
  if (offCanvasCoords) {
    for (const p of offCanvasCoords) {
      addPoint(p.x + dx, p.y + dy)
    }
  }
  if (maxX < minX || maxY < minY) return null
  return {
    rect: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
    mask: next,
    docWidth,
    docHeight,
    ...(nextOffCanvas.length > 0 ? { offCanvasCoords: nextOffCanvas } : {}),
  }
}

export function isPointInEditorSelection(
  selection: EditorSelection | null,
  point: Point | null,
): boolean {
  if (selection === null || point === null) return false
  const px = Math.floor(point.x)
  const py = Math.floor(point.y)
  if (px >= 0 && py >= 0 && px < selection.docWidth && py < selection.docHeight) {
    return selection.mask[py * selection.docWidth + px] === 1
  }
  if (selection.offCanvasCoords !== undefined) {
    for (const pt of selection.offCanvasCoords) {
      if (pt.x === px && pt.y === py) return true
    }
  }
  return false
}

/** Build a crisp perimeter SVG path for any arbitrary selection mask, including off-canvas points. */
export function selectionMaskToSvgPath(sel: EditorSelection): string {
  const { mask, docWidth, docHeight, rect, offCanvasCoords } = sel
  const parts: string[] = []

  if (!offCanvasCoords || offCanvasCoords.length === 0) {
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

  const offSet = new Set<string>()
  for (const p of offCanvasCoords) {
    offSet.add(`${p.x},${p.y}`)
  }
  const hasPoint = (x: number, y: number): boolean => {
    if (x >= 0 && y >= 0 && x < docWidth && y < docHeight) {
      return mask[y * docWidth + x] === 1
    }
    return offSet.has(`${x},${y}`)
  }

  const emitCell = (x: number, y: number): void => {
    if (!hasPoint(x, y - 1)) parts.push(`M${x},${y}h1`)
    if (!hasPoint(x, y + 1)) parts.push(`M${x},${y + 1}h1`)
    if (!hasPoint(x - 1, y)) parts.push(`M${x},${y}v1`)
    if (!hasPoint(x + 1, y)) parts.push(`M${x + 1},${y}v1`)
  }

  for (let y = 0; y < docHeight; y += 1) {
    for (let x = 0; x < docWidth; x += 1) {
      if (mask[y * docWidth + x] === 1) emitCell(x, y)
    }
  }
  for (const p of offCanvasCoords) {
    emitCell(p.x, p.y)
  }
  return parts.join('')
}

export interface PixelClipboardOffCanvasPixel {
  readonly dx: number
  readonly dy: number
  readonly paletteIndex: number
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

export interface PixelClipboard {
  readonly width: number
  readonly height: number
  readonly originX?: number
  readonly originY?: number
  readonly colorMode?: PixelColorMode
  readonly paletteId?: string
  readonly indices: Uint8Array
  readonly rgbaData?: Uint8ClampedArray
  readonly mask?: Uint8Array
  readonly offCanvasPixels?: readonly PixelClipboardOffCanvasPixel[]
  readonly offCanvasCoords?: readonly Point[]
}

export function copySelectionFromWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  rect: SelectionRect,
  mask?: Uint8Array | null,
  palette?: Palette,
  preservedOffCanvas?: readonly OffCanvasPixel[],
  offCanvasCoords?: readonly Point[],
): PixelClipboard {
  const docHeight = working.height
  const indices = new Uint8Array(rect.width * rect.height)
  const rgbaData = new Uint8ClampedArray(rect.width * rect.height * 4)
  const clipMask = mask !== null && mask !== undefined ? new Uint8Array(rect.width * rect.height) : undefined
  const isRgba = working.kind === 'rgba8'

  for (let row = 0; row < rect.height; row += 1) {
    const py = rect.y + row
    if (py < 0 || py >= docHeight) continue
    for (let col = 0; col < rect.width; col += 1) {
      const px = rect.x + col
      if (px < 0 || px >= docWidth) continue
      const offset = py * docWidth + px
      if (mask !== null && mask !== undefined && mask[offset] !== 1) continue
      const dst = row * rect.width + col
      if (clipMask !== undefined) clipMask[dst] = 1
      if (isRgba) {
        const c = readRgbaPixel(working, offset)
        rgbaData[dst * 4] = c.r
        rgbaData[dst * 4 + 1] = c.g
        rgbaData[dst * 4 + 2] = c.b
        rgbaData[dst * 4 + 3] = c.a
        if (c.a > 0) {
          indices[dst] = palette ? nearestPaletteIndexForRgb(palette, c.r, c.g, c.b) : 1
        }
      } else {
        const idx = working.readByte(offset)
        indices[dst] = idx
        if (idx !== 0) {
          const rgb = hexToRgb(palette?.colors[idx] ?? '#000000')
          rgbaData[dst * 4] = rgb.r
          rgbaData[dst * 4 + 1] = rgb.g
          rgbaData[dst * 4 + 2] = rgb.b
          rgbaData[dst * 4 + 3] = 255
        }
      }
    }
  }

  const offCanvasMap = new Map<string, OffCanvasPixel>()
  if (preservedOffCanvas !== undefined) {
    for (const pixel of preservedOffCanvas) {
      if (pixel.value !== 0) {
        offCanvasMap.set(`${pixel.x},${pixel.y}`, pixel)
      }
    }
  }

  const relOffCoords: Point[] = []
  const seenOffKeys = new Set<string>()
  const copiedOffPixels: PixelClipboardOffCanvasPixel[] = []

  const recordOffCoord = (absX: number, absY: number): void => {
    if (absX >= 0 && absX < docWidth && absY >= 0 && absY < docHeight) return
    const key = `${absX},${absY}`
    if (seenOffKeys.has(key)) return
    seenOffKeys.add(key)
    const dx = absX - rect.x
    const dy = absY - rect.y
    relOffCoords.push({ x: dx, y: dy })
    const found = offCanvasMap.get(key)
    if (found === undefined || found.value === 0) return
    if (isRgba) {
      const c = unpackRgbaU32(found.value)
      if (c.a === 0) return
      copiedOffPixels.push({
        dx,
        dy,
        paletteIndex: palette ? nearestPaletteIndexForRgb(palette, c.r, c.g, c.b) : 1,
        r: c.r,
        g: c.g,
        b: c.b,
        a: c.a,
      })
    } else {
      const idx = found.value & 0xff
      if (idx === 0) return
      const rgb = hexToRgb(palette?.colors[idx] ?? '#000000')
      copiedOffPixels.push({
        dx,
        dy,
        paletteIndex: idx,
        r: rgb.r,
        g: rgb.g,
        b: rgb.b,
        a: 255,
      })
    }
  }

  if (offCanvasCoords !== undefined && offCanvasCoords.length > 0) {
    for (const pt of offCanvasCoords) {
      recordOffCoord(pt.x, pt.y)
    }
  } else if (preservedOffCanvas !== undefined && (mask === null || mask === undefined)) {
    for (const pixel of preservedOffCanvas) {
      if (
        pixel.x >= rect.x &&
        pixel.x < rect.x + rect.width &&
        pixel.y >= rect.y &&
        pixel.y < rect.y + rect.height
      ) {
        recordOffCoord(pixel.x, pixel.y)
      }
    }
  }

  return {
    width: rect.width,
    height: rect.height,
    originX: rect.x,
    originY: rect.y,
    colorMode: working.kind,
    ...(palette?.id !== undefined ? { paletteId: palette.id } : {}),
    indices,
    rgbaData,
    ...(clipMask !== undefined ? { mask: clipMask } : {}),
    ...(copiedOffPixels.length > 0 ? { offCanvasPixels: copiedOffPixels } : {}),
    ...(relOffCoords.length > 0 ? { offCanvasCoords: relOffCoords } : {}),
  }
}

export function clearSelectionInWorking(
  working: WorkingPixelBuffer,
  docWidth: number,
  rect: SelectionRect,
  palette: Palette,
  mask?: Uint8Array | null,
): void {
  const docHeight = working.height
  for (let row = 0; row < rect.height; row += 1) {
    const py = rect.y + row
    if (py < 0 || py >= docHeight) continue
    for (let col = 0; col < rect.width; col += 1) {
      const px = rect.x + col
      if (px < 0 || px >= docWidth) continue
      const offset = py * docWidth + px
      if (mask !== null && mask !== undefined && mask[offset] !== 1) continue
      clearWorkingPixel(working, offset, palette)
    }
  }
}

function resolveClipboardIndexedTargetIndex(
  clipboard: PixelClipboard,
  cell: number,
  palette: Palette,
): number {
  const idx = clipboard.indices[cell] ?? 0
  const sameIndexedMode =
    (clipboard.colorMode === undefined || clipboard.colorMode === 'indexed8') &&
    idx > 0 &&
    idx < palette.colors.length
  if (sameIndexedMode && (clipboard.paletteId === undefined || clipboard.paletteId === palette.id)) {
    return idx
  }
  if (clipboard.rgbaData !== undefined) {
    const rOff = cell * 4
    const a = clipboard.rgbaData[rOff + 3] ?? 0
    if (a < 128) return 0
    return nearestPaletteIndexForRgb(
      palette,
      clipboard.rgbaData[rOff] ?? 0,
      clipboard.rgbaData[rOff + 1] ?? 0,
      clipboard.rgbaData[rOff + 2] ?? 0,
    )
  }
  return idx > 0 && idx < palette.colors.length ? idx : 0
}

function resolveClipboardOffCanvasIndexedTargetIndex(
  clipboard: PixelClipboard,
  px: PixelClipboardOffCanvasPixel,
  palette: Palette,
): number {
  const sameIndexedMode =
    (clipboard.colorMode === undefined || clipboard.colorMode === 'indexed8') &&
    px.paletteIndex > 0 &&
    px.paletteIndex < palette.colors.length
  if (sameIndexedMode && (clipboard.paletteId === undefined || clipboard.paletteId === palette.id)) {
    return px.paletteIndex
  }
  if (px.a < 128) return 0
  return nearestPaletteIndexForRgb(palette, px.r, px.g, px.b)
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
  const isRgba = working.kind === 'rgba8'
  const clipMask = clipboard.mask
  for (let row = 0; row < clipboard.height; row += 1) {
    const py = destY + row
    if (py < 0 || py >= docHeight) continue
    for (let col = 0; col < clipboard.width; col += 1) {
      const px = destX + col
      if (px < 0 || px >= docWidth) continue
      const cell = row * clipboard.width + col
      if (clipMask !== undefined && clipMask[cell] !== 1) continue
      const off = py * docWidth + px
      if (isRgba) {
        if (clipboard.rgbaData !== undefined) {
          const rOff = cell * 4
          const a = clipboard.rgbaData[rOff + 3] ?? 0
          if (a === 0) continue
          writeRgbaPixel(working, off, {
            r: clipboard.rgbaData[rOff] ?? 0,
            g: clipboard.rgbaData[rOff + 1] ?? 0,
            b: clipboard.rgbaData[rOff + 2] ?? 0,
            a,
          })
          continue
        }
        const idx = clipboard.indices[cell] ?? 0
        if (idx === 0) continue
        const rgb = hexToRgb(palette.colors[idx] ?? '#000000')
        writeRgbaPixel(working, off, { r: rgb.r, g: rgb.g, b: rgb.b, a: 255 })
      } else {
        const targetIdx = resolveClipboardIndexedTargetIndex(clipboard, cell, palette)
        if (targetIdx !== 0) {
          writePaletteIndex(working, off, targetIdx, palette)
        }
      }
    }
  }
  if (clipboard.offCanvasPixels !== undefined) {
    for (const op of clipboard.offCanvasPixels) {
      const px = destX + op.dx
      const py = destY + op.dy
      if (px < 0 || px >= docWidth || py < 0 || py >= docHeight) continue
      const off = py * docWidth + px
      if (isRgba) {
        if (op.a === 0) continue
        writeRgbaPixel(working, off, { r: op.r, g: op.g, b: op.b, a: op.a })
      } else {
        const targetIdx = resolveClipboardOffCanvasIndexedTargetIndex(clipboard, op, palette)
        if (targetIdx !== 0) {
          writePaletteIndex(working, off, targetIdx, palette)
        }
      }
    }
  }
}

export function buildSelectionFromClipboard(
  clipboard: PixelClipboard,
  destX: number,
  destY: number,
  docWidth: number,
  docHeight: number,
): EditorSelection | null {
  const rx = Math.round(destX)
  const ry = Math.round(destY)
  const mask = new Uint8Array(docWidth * docHeight)
  const offCoords: Point[] = []
  const offSeen = new Set<string>()
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  const addCell = (px: number, py: number): void => {
    if (px < minX) minX = px
    if (py < minY) minY = py
    if (px > maxX) maxX = px
    if (py > maxY) maxY = py
    if (px >= 0 && px < docWidth && py >= 0 && py < docHeight) {
      mask[py * docWidth + px] = 1
    } else {
      const key = `${px},${py}`
      if (!offSeen.has(key)) {
        offSeen.add(key)
        offCoords.push({ x: px, y: py })
      }
    }
  }

  const clipMask = clipboard.mask
  for (let row = 0; row < clipboard.height; row += 1) {
    for (let col = 0; col < clipboard.width; col += 1) {
      const cell = row * clipboard.width + col
      if (clipMask !== undefined && clipMask[cell] !== 1) continue
      addCell(rx + col, ry + row)
    }
  }
  if (clipboard.offCanvasCoords !== undefined) {
    for (const rel of clipboard.offCanvasCoords) {
      addCell(rx + rel.x, ry + rel.y)
    }
  }
  if (clipboard.offCanvasPixels !== undefined) {
    for (const op of clipboard.offCanvasPixels) {
      addCell(rx + op.dx, ry + op.dy)
    }
  }

  if (maxX < minX || maxY < minY) return null
  return {
    rect: {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    },
    mask,
    docWidth,
    docHeight,
    ...(offCoords.length > 0 ? { offCanvasCoords: offCoords } : {}),
  }
}

export function applyClipboardToMaterializedCel(
  baseWorking: WorkingPixelBuffer,
  baseOffCanvas: readonly OffCanvasPixel[],
  docWidth: number,
  docHeight: number,
  clipboard: PixelClipboard,
  destX: number,
  destY: number,
  palette: Palette,
): {
  working: WorkingPixelBuffer
  offCanvasPixels: OffCanvasPixel[]
  pastedSelection: EditorSelection | null
} {
  const rx = Math.round(destX)
  const ry = Math.round(destY)
  const outWorking = createWorkingFromImmutable(commitWorkingBuffer(baseWorking))
  const isRgba = outWorking.kind === 'rgba8'
  const offCanvasMap = new Map<string, OffCanvasPixel>()
  for (const pixel of baseOffCanvas) {
    if (pixel.value !== 0) {
      offCanvasMap.set(`${pixel.x},${pixel.y}`, { x: pixel.x, y: pixel.y, value: pixel.value })
    }
  }

  const writeCoordRgba = (px: number, py: number, r: number, g: number, b: number, a: number): void => {
    if (a === 0) return
    if (px >= 0 && px < docWidth && py >= 0 && py < docHeight) {
      writeRgbaPixel(outWorking, py * docWidth + px, { r, g, b, a })
    } else {
      offCanvasMap.set(`${px},${py}`, { x: px, y: py, value: packRgbaU32(r, g, b, a) })
    }
  }

  const writeCoordIndexed = (px: number, py: number, targetIdx: number): void => {
    if (targetIdx === 0) return
    if (px >= 0 && px < docWidth && py >= 0 && py < docHeight) {
      writePaletteIndex(outWorking, py * docWidth + px, targetIdx, palette)
    } else {
      offCanvasMap.set(`${px},${py}`, { x: px, y: py, value: targetIdx & 0xff })
    }
  }

  const clipMask = clipboard.mask
  for (let row = 0; row < clipboard.height; row += 1) {
    for (let col = 0; col < clipboard.width; col += 1) {
      const cell = row * clipboard.width + col
      if (clipMask !== undefined && clipMask[cell] !== 1) continue
      const px = rx + col
      const py = ry + row
      if (isRgba) {
        if (clipboard.rgbaData !== undefined) {
          const rOff = cell * 4
          writeCoordRgba(
            px,
            py,
            clipboard.rgbaData[rOff] ?? 0,
            clipboard.rgbaData[rOff + 1] ?? 0,
            clipboard.rgbaData[rOff + 2] ?? 0,
            clipboard.rgbaData[rOff + 3] ?? 0,
          )
        } else {
          const idx = clipboard.indices[cell] ?? 0
          if (idx !== 0) {
            const rgb = hexToRgb(palette.colors[idx] ?? '#000000')
            writeCoordRgba(px, py, rgb.r, rgb.g, rgb.b, 255)
          }
        }
      } else {
        const targetIdx = resolveClipboardIndexedTargetIndex(clipboard, cell, palette)
        writeCoordIndexed(px, py, targetIdx)
      }
    }
  }

  if (clipboard.offCanvasPixels !== undefined) {
    for (const op of clipboard.offCanvasPixels) {
      const px = rx + op.dx
      const py = ry + op.dy
      if (isRgba) {
        writeCoordRgba(px, py, op.r, op.g, op.b, op.a)
      } else {
        const targetIdx = resolveClipboardOffCanvasIndexedTargetIndex(clipboard, op, palette)
        writeCoordIndexed(px, py, targetIdx)
      }
    }
  }

  return {
    working: outWorking,
    offCanvasPixels: Array.from(offCanvasMap.values()),
    pastedSelection: buildSelectionFromClipboard(clipboard, rx, ry, docWidth, docHeight),
  }
}

export function flipWorkingBuffer(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  direction: 'horizontal' | 'vertical',
  palette: Palette,
  region?: SelectionRect | null,
  mask?: Uint8Array | null,
): void {
  const rx = region ? region.x : 0
  const ry = region ? region.y : 0
  const rw = region ? region.width : width
  const rh = region ? region.height : height
  if (rw <= 0 || rh <= 0) return
  const snapshot = new Uint32Array(rw * rh)
  const maskSlice = mask ? new Uint8Array(rw * rh) : null
  for (let y = 0; y < rh; y += 1) {
    const py = ry + y
    if (py < 0 || py >= height) continue
    for (let x = 0; x < rw; x += 1) {
      const px = rx + x
      if (px < 0 || px >= width) continue
      const off = py * width + px
      if (mask !== null && mask !== undefined) {
        if (mask[off] !== 1) continue
        maskSlice![y * rw + x] = 1
        snapshot[y * rw + x] = readWorkingPixelValue(working, off)
        clearWorkingPixel(working, off, palette)
      } else {
        snapshot[y * rw + x] = readWorkingPixelValue(working, off)
      }
    }
  }
  for (let y = 0; y < rh; y += 1) {
    const py = ry + y
    if (py < 0 || py >= height) continue
    for (let x = 0; x < rw; x += 1) {
      const px = rx + x
      if (px < 0 || px >= width) continue
      const sx = direction === 'horizontal' ? rw - 1 - x : x
      const sy = direction === 'vertical' ? rh - 1 - y : y
      const val = snapshot[sy * rw + sx] ?? 0
      const off = py * width + px
      if (maskSlice !== null) {
        if (maskSlice[sy * rw + sx] !== 1) continue
        if (maskSlice[y * rw + x] === 1 || val !== 0) {
          writeWorkingPixelValue(working, off, val, palette)
        }
      } else {
        writeWorkingPixelValue(working, off, val, palette)
      }
    }
  }
}

function readWorkingPixelSnapshot(working: WorkingPixelBuffer): Uint32Array {
  const count = working.width * working.height
  const values = new Uint32Array(count)
  for (let i = 0; i < count; i += 1) {
    values[i] = readWorkingPixelValue(working, i)
  }
  return values
}

export function rotateWorkingBuffer90(
  working: WorkingPixelBuffer,
  width: number,
  height: number,
  palette: Palette,
  region?: SelectionRect | null,
  mask?: Uint8Array | null,
): void {
  const rx = region ? region.x : 0
  const ry = region ? region.y : 0
  const rw = region ? region.width : width
  const rh = region ? region.height : height
  if (rw <= 0 || rh <= 0) return

  const snapshot = new Uint32Array(rw * rh)
  const maskSlice = mask ? new Uint8Array(rw * rh) : null
  for (let y = 0; y < rh; y += 1) {
    const py = ry + y
    if (py < 0 || py >= height) continue
    for (let x = 0; x < rw; x += 1) {
      const px = rx + x
      if (px < 0 || px >= width) continue
      const off = py * width + px
      if (mask !== null && mask !== undefined) {
        if (mask[off] !== 1) continue
        maskSlice![y * rw + x] = 1
      }
      snapshot[y * rw + x] = readWorkingPixelValue(working, off)
      clearWorkingPixel(working, off, palette)
    }
  }

  const cx = (rw - 1) / 2
  const cy = (rh - 1) / 2
  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      if (maskSlice !== null && maskSlice[y * rw + x] !== 1) continue
      const val = snapshot[y * rw + x] ?? 0
      const nx = Math.round(cx - (y - cy))
      const ny = Math.round(cy + (x - cx))
      const dx = rx + nx
      const dy = ry + ny
      if (dx < 0 || dy < 0 || dx >= width || dy >= height) continue
      if (maskSlice !== null && val === 0) continue
      writeWorkingPixelValue(working, dy * width + dx, val, palette)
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
  const copy = readWorkingPixelSnapshot(working)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sx = x - dx
      const sy = y - dy
      const val =
        sx >= 0 && sy >= 0 && sx < width && sy < height ? (copy[sy * width + sx] ?? 0) : 0
      writeWorkingPixelValue(working, y * width + x, val, palette)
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
  const snapshot = new Uint32Array(region.width * region.height)
  for (let ry = 0; ry < region.height; ry += 1) {
    for (let rx = 0; rx < region.width; rx += 1) {
      const px = region.x + rx
      const py = region.y + ry
      if (px >= 0 && py >= 0 && px < width && py < height) {
        const offset = py * width + px
        if (mask !== null && mask !== undefined && mask[offset] !== 1) continue
        snapshot[ry * region.width + rx] = readWorkingPixelValue(working, offset)
        clearWorkingPixel(working, offset, palette)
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
        writeWorkingPixelValue(working, ty * width + tx, val, palette)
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
  const copy = readWorkingPixelSnapshot(working)
  let changed = false
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const
  const outlineRgb = hexToRgb(palette.colors[outlineIndex] ?? '#000000')
  const outlineVal =
    working.kind === 'rgba8'
      ? packRgbaU32(outlineRgb.r, outlineRgb.g, outlineRgb.b, 255)
      : outlineIndex

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((copy[y * width + x] ?? 0) !== 0) continue
      const touchesSolid = dirs.some(([dx, dy]) => {
        const nx = x + dx
        const ny = y + dy
        return nx >= 0 && ny >= 0 && nx < width && ny < height && (copy[ny * width + nx] ?? 0) !== 0
      })
      if (touchesSolid) {
        writeWorkingPixelValue(working, y * width + x, outlineVal, palette)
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
  if (working.kind === 'rgba8') {
    const tRgb = hexToRgb(palette.colors[targetIndex] ?? '#000000')
    const rRgb = hexToRgb(palette.colors[replacementIndex] ?? '#000000')
    const tVal = targetIndex === 0 ? 0 : packRgbaU32(tRgb.r, tRgb.g, tRgb.b, 255)
    const rVal = replacementIndex === 0 ? 0 : packRgbaU32(rRgb.r, rRgb.g, rRgb.b, 255)
    for (let i = 0; i < width * height; i += 1) {
      if (readWorkingPixelValue(working, i) === tVal) {
        writeWorkingPixelValue(working, i, rVal, palette)
        changed = true
      }
    }
    return changed
  }
  for (let i = 0; i < width * height; i += 1) {
    if (working.readByte(i) === targetIndex) {
      writePaletteIndex(working, i, replacementIndex, palette)
      changed = true
    }
  }
  return changed
}

/**
 * Advanced Pixquare Color Bucket: supports contiguous/global matching, 4-way/8-way diagonal connectivity,
 * tileWrap containment, RGB tolerance, Solid / Linear Gradient / Radial Gradient fill, dithering,
 * shading, RGBA8 alpha, and selection mask clipping.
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
  diagonal = false,
  tileWrap?: { readonly tileWidth: number; readonly tileHeight: number } | null,
): Uint8Array | null {
  if (startX < 0 || startY < 0 || startX >= width || startY >= height) return null
  const startOffset = startY * width + startX
  if (selectionMask !== null && selectionMask !== undefined && selectionMask[startOffset] === 0) {
    return null
  }
  const isRgba = working.kind === 'rgba8'
  const targetVal = readWorkingPixelValue(working, startOffset)
  const targetRgba = isRgba
    ? unpackRgbaU32(targetVal)
    : { ...hexToRgb(palette.colors[targetVal] ?? '#000000'), a: targetVal === 0 ? 0 : 255 }
  const maxDistSq = tolerance * tolerance * (isRgba ? 4 : 3)

  const tileOriginX = tileWrap ? Math.floor(startX / Math.max(1, tileWrap.tileWidth)) * Math.max(1, tileWrap.tileWidth) : 0
  const tileOriginY = tileWrap ? Math.floor(startY / Math.max(1, tileWrap.tileHeight)) * Math.max(1, tileWrap.tileHeight) : 0
  const tileEndX = tileWrap ? Math.min(width, tileOriginX + Math.max(1, tileWrap.tileWidth)) : width
  const tileEndY = tileWrap ? Math.min(height, tileOriginY + Math.max(1, tileWrap.tileHeight)) : height

  const matches = (offset: number): boolean => {
    if (selectionMask !== null && selectionMask !== undefined && selectionMask[offset] === 0) {
      return false
    }
    const val = readWorkingPixelValue(working, offset)
    if (tolerance <= 0) return val === targetVal
    if (val === targetVal) return true
    if (isRgba) {
      const c = unpackRgbaU32(val)
      if ((c.a === 0) !== (targetRgba.a === 0)) return false
      const dr = c.r - targetRgba.r
      const dg = c.g - targetRgba.g
      const db = c.b - targetRgba.b
      const da = c.a - targetRgba.a
      return dr * dr + dg * dg + db * db + da * da <= maxDistSq
    }
    if ((val === 0) !== (targetVal === 0)) return false
    const rgb = hexToRgb(palette.colors[val] ?? '#000000')
    const dr = rgb.r - targetRgba.r
    const dg = rgb.g - targetRgba.g
    const db = rgb.b - targetRgba.b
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

  const minX = tileWrap ? Math.max(0, tileOriginX) : 0
  const minY = tileWrap ? Math.max(0, tileOriginY) : 0
  const maxX = Math.max(minX, tileEndX - 1)
  const maxY = Math.max(minY, tileEndY - 1)

  const stack: number[] = [startX, startY]
  while (stack.length > 0) {
    const y = stack.pop()!
    const x = stack.pop()!
    const offset = y * width + x
    if (mask[offset] === 1) continue
    if (!matches(offset)) continue
    mask[offset] = 1
    count += 1
    if (x > minX) { stack.push(x - 1); stack.push(y) }
    if (x < maxX) { stack.push(x + 1); stack.push(y) }
    if (y > minY) { stack.push(x); stack.push(y - 1) }
    if (y < maxY) { stack.push(x); stack.push(y + 1) }
    if (diagonal) {
      if (x > minX && y > minY) { stack.push(x - 1); stack.push(y - 1) }
      if (x < maxX && y > minY) { stack.push(x + 1); stack.push(y - 1) }
      if (x > minX && y < maxY) { stack.push(x - 1); stack.push(y + 1) }
      if (x < maxX && y < maxY) { stack.push(x + 1); stack.push(y + 1) }
    }
  }
  return count > 0 ? mask : null
}

/**
 * Compute fill / Magic Wand region mask by sampling an RGBA8 buffer
 * (e.g. flattened visible composite for `'all-layers'` or a single layer for `'specific-layer'`).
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
  diagonal = false,
  tileWrap?: { readonly tileWidth: number; readonly tileHeight: number } | null,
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

  const tileOriginX = tileWrap ? Math.floor(startX / Math.max(1, tileWrap.tileWidth)) * Math.max(1, tileWrap.tileWidth) : 0
  const tileOriginY = tileWrap ? Math.floor(startY / Math.max(1, tileWrap.tileHeight)) * Math.max(1, tileWrap.tileHeight) : 0
  const tileEndX = tileWrap ? Math.min(width, tileOriginX + Math.max(1, tileWrap.tileWidth)) : width
  const tileEndY = tileWrap ? Math.min(height, tileOriginY + Math.max(1, tileWrap.tileHeight)) : height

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

  const minX = tileWrap ? Math.max(0, tileOriginX) : 0
  const minY = tileWrap ? Math.max(0, tileOriginY) : 0
  const maxX = Math.max(minX, tileEndX - 1)
  const maxY = Math.max(minY, tileEndY - 1)

  const stack: number[] = [startX, startY]
  while (stack.length > 0) {
    const y = stack.pop()!
    const x = stack.pop()!
    const offset = y * width + x
    if (mask[offset] === 1) continue
    if (!matches(offset)) continue
    mask[offset] = 1
    count += 1
    if (x > minX) { stack.push(x - 1); stack.push(y) }
    if (x < maxX) { stack.push(x + 1); stack.push(y) }
    if (y > minY) { stack.push(x); stack.push(y - 1) }
    if (y < maxY) { stack.push(x); stack.push(y + 1) }
    if (diagonal) {
      if (x > minX && y > minY) { stack.push(x - 1); stack.push(y - 1) }
      if (x < maxX && y > minY) { stack.push(x + 1); stack.push(y - 1) }
      if (x > minX && y < maxY) { stack.push(x - 1); stack.push(y + 1) }
      if (x < maxX && y < maxY) { stack.push(x + 1); stack.push(y + 1) }
    }
  }
  return count > 0 ? mask : null
}

export function nearestPaletteIndexForRgb(palette: Palette, r: number, g: number, b: number): number {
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
  opacity = 100,
  backdropRgba: Uint8ClampedArray | null = null,
  isBase = false,
  activeAlpha = 255,
  watercolor = false,
  tileWrap?: { readonly tileWidth: number; readonly tileHeight: number } | null,
): { document: ProjectDocument; changed: boolean } {
  const { width, height } = doc.canvas
  const diagonal = options.diagonal ?? false
  const frameIndex = Math.max(0, doc.frames.findIndex((f) => f.id === doc.activeFrameId))

  let samplingRgba: Uint8ClampedArray | null = null
  if (options.samplingMode === 'all-layers') {
    samplingRgba = compositeDocument(doc, doc.activeFrameId)
  } else if (options.samplingMode === 'specific-layer' && options.samplingLayerId) {
    const targetLayer = doc.layers[options.samplingLayerId]
    if (targetLayer !== undefined) {
      samplingRgba =
        renderLeafLayerRgba(doc, { ...targetLayer, visible: true, opacity: 100, blend: 'normal' }, doc.activeFrameId, frameIndex) ??
        new Uint8ClampedArray(width * height * 4)
    }
  }

  const mask =
    samplingRgba !== null
      ? computeCompositeFillRegionMask(
          samplingRgba,
          startPoint.x,
          startPoint.y,
          width,
          height,
          options.contiguous,
          options.tolerance,
          selectionMask,
          diagonal,
          tileWrap,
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
          diagonal,
          tileWrap,
        )
  if (mask === null) return { document: doc, changed: false }

  const isRgba = working.kind === 'rgba8'
  let nextDoc = doc
  const needBlend = opacity < 100 || (isRgba && activeAlpha < 255) || watercolor
  const blendCtx = needBlend
    ? createStrokeOpacityBlendContext(
        createWorkingFromImmutable(commitWorkingBuffer(working)),
        backdropRgba,
        doc,
        isBase,
        false,
        { activeHex: primaryHex, activeAlpha, watercolor },
      )
    : undefined

  if (options.fillMode === 'solid') {
    if (opacity <= 0) {
      let changed = false
      for (let i = 0; i < width * height; i += 1) {
        if (mask[i] !== 1) continue
        if (!isWorkingPixelZero(working, i)) {
          clearWorkingPixel(working, i, nextDoc.palette)
          changed = true
        }
      }
      return { document: nextDoc, changed }
    }

    if (isRgba) {
      const pRgb = hexToRgb(primaryHex)
      let changed = false
      for (let i = 0; i < width * height; i += 1) {
        if (mask[i] !== 1) continue
        let targetHex = primaryHex
        if (shading !== 'off') {
          const cur = readRgbaPixel(working, i)
          if (cur.a > 0) {
            const delta = shading === 'lighten' ? 24 : -24
            targetHex = rgbToHex(
              Math.max(0, Math.min(255, cur.r + delta)),
              Math.max(0, Math.min(255, cur.g + delta)),
              Math.max(0, Math.min(255, cur.b + delta)),
            )
          }
        }
        if (blendCtx !== undefined) {
          if (
            paintPixelWithOpacity(
              working,
              i,
              1,
              nextDoc.palette,
              opacity,
              false,
              false,
              blendCtx,
              targetHex,
              activeAlpha,
            )
          ) {
            changed = true
          }
        } else {
          const rgb = targetHex === primaryHex ? pRgb : hexToRgb(targetHex)
          const nextVal = packRgbaU32(rgb.r, rgb.g, rgb.b, activeAlpha)
          if (readWorkingPixelValue(working, i) !== nextVal) {
            writeRgbaPixel(working, i, { r: rgb.r, g: rgb.g, b: rgb.b, a: activeAlpha })
            changed = true
          }
        }
      }
      return { document: nextDoc, changed }
    }

    const minPaletteIndex = isBase ? 0 : 1
    const resolved = resolveColorIndex(nextDoc, primaryHex, minPaletteIndex)
    if (resolved === null) return { document: doc, changed: false }
    nextDoc = resolved.document
    if (blendCtx !== undefined) blendCtx.document = nextDoc
    let changed = false
    for (let i = 0; i < width * height; i += 1) {
      if (mask[i] !== 1) continue
      const existing = working.readByte(i)
      const target =
        shading !== 'off' ? shadePaletteIndex(existing, nextDoc.palette, shading) : resolved.index
      if (blendCtx !== undefined) {
        if (
          paintPixelWithOpacity(
            working,
            i,
            target,
            blendCtx.document.palette,
            opacity,
            false,
            false,
            blendCtx,
          )
        ) {
          changed = true
          nextDoc = blendCtx.document
        }
      } else if (existing !== target) {
        writePaletteIndex(working, i, target, nextDoc.palette)
        changed = true
      }
    }
    return { document: nextDoc, changed }
  }

  // Gradient fill: RGBA8 uses true interpolated colors directly; Indexed8 builds/matches palette ramp.
  if (!isRgba) {
    const minPaletteIndex = isBase ? 0 : 1
    const steps = Math.min(8, Math.max(2, 256 - nextDoc.palette.colors.length))
    const rampHexes = generateColorRamp(primaryHex, secondaryHex, steps)
    for (const hex of rampHexes) {
      const res = resolveColorIndex(nextDoc, hex, minPaletteIndex)
      if (res !== null) nextDoc = res.document
    }
  }
  if (blendCtx !== undefined) blendCtx.document = nextDoc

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

      const r = Math.round(c1.r + (c2.r - c1.r) * t)
      const g = Math.round(c1.g + (c2.g - c1.g) * t)
      const b = Math.round(c1.b + (c2.b - c1.b) * t)

      if (isRgba) {
        const hex = rgbToHex(r, g, b)
        if (blendCtx !== undefined) {
          if (
            paintPixelWithOpacity(
              working,
              offset,
              1,
              nextDoc.palette,
              opacity,
              false,
              false,
              blendCtx,
              hex,
              activeAlpha,
            )
          ) {
            changed = true
          }
        } else {
          const val = packRgbaU32(r, g, b, activeAlpha)
          if (readWorkingPixelValue(working, offset) !== val) {
            writeRgbaPixel(working, offset, { r, g, b, a: activeAlpha })
            changed = true
          }
        }
        continue
      }

      const index = nearestPaletteIndexForRgb(nextDoc.palette, r, g, b)
      if (blendCtx !== undefined) {
        if (
          paintPixelWithOpacity(
            working,
            offset,
            index,
            blendCtx.document.palette,
            opacity,
            false,
            false,
            blendCtx,
          )
        ) {
          changed = true
          nextDoc = blendCtx.document
        }
      } else if (working.readByte(offset) !== index) {
        writePaletteIndex(working, offset, index, nextDoc.palette)
        changed = true
      }
    }
  }
  return { document: nextDoc, changed }
}

/** Returns true if the cel holds any non-zero pixel inside its buffer or off-canvas storage. */
export function celHasStoredContent(cel: Cel): boolean {
  if (cel.offCanvasPixels !== undefined && cel.offCanvasPixels.some((p) => p.value !== 0)) {
    return true
  }
  if (cel.buffer.kind === 'indexed8') {
    for (let i = 0; i < cel.buffer.data.length; i += 1) {
      if (cel.buffer.data.byteAt(i) !== 0) return true
    }
    return false
  }
  for (let i = 3; i < cel.buffer.data.length; i += 4) {
    if (cel.buffer.data.byteAt(i) !== 0) return true
  }
  return false
}

/**
 * Materialize an indexed8 or rgba8 cel into a canvas-aligned WorkingPixelBuffer at offset (0, 0)
 * plus a list of preserved off-canvas pixels in document coordinates.
 */
export function materializeCelForCanvasEdit(
  doc: ProjectDocument,
  cel: Cel,
): { working: WorkingPixelBuffer; preservedOffCanvas: OffCanvasPixel[] } {
  const ox = cel.offsetX ?? 0
  const oy = cel.offsetY ?? 0
  if (ox === 0 && oy === 0) {
    return {
      working: createWorkingFromImmutable(cel.buffer),
      preservedOffCanvas: cel.offCanvasPixels
        ? cel.offCanvasPixels.filter((p) => p.value !== 0).map((p) => ({ ...p }))
        : [],
    }
  }

  const { width, height } = doc.canvas
  const empty =
    cel.buffer.kind === 'rgba8'
      ? createEmptyPixelBuffer('rgba8', width, height)
      : createEmptyPixelBuffer('indexed8', width, height, doc.palette.id)
  const working = createWorkingFromImmutable(empty)
  const preservedOffCanvas: OffCanvasPixel[] = []

  if (cel.buffer.kind === 'rgba8') {
    for (let cy = 0; cy < height; cy += 1) {
      for (let cx = 0; cx < width; cx += 1) {
        const sOff = (cy * width + cx) * 4
        const a = cel.buffer.data.byteAt(sOff + 3)
        if (a === 0) continue
        const r = cel.buffer.data.byteAt(sOff)
        const g = cel.buffer.data.byteAt(sOff + 1)
        const b = cel.buffer.data.byteAt(sOff + 2)
        const dx = cx + ox
        const dy = cy + oy
        if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
          writeRgbaPixel(working, dy * width + dx, { r, g, b, a })
        } else {
          preservedOffCanvas.push({ x: dx, y: dy, value: packRgbaU32(r, g, b, a) })
        }
      }
    }
    if (cel.offCanvasPixels) {
      for (const pixel of cel.offCanvasPixels) {
        if (pixel.value === 0) continue
        const dx = pixel.x + ox
        const dy = pixel.y + oy
        if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
          writeRgbaPixel(working, dy * width + dx, unpackRgbaU32(pixel.value))
        } else {
          preservedOffCanvas.push({ x: dx, y: dy, value: pixel.value >>> 0 })
        }
      }
    }
    return { working, preservedOffCanvas }
  }

  for (let cy = 0; cy < height; cy += 1) {
    const srcRow = cy * width
    for (let cx = 0; cx < width; cx += 1) {
      const val = cel.buffer.data.byteAt(srcRow + cx)
      if (val === 0) continue
      const dx = cx + ox
      const dy = cy + oy
      if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
        working.writeByte(dy * width + dx, val)
      } else {
        preservedOffCanvas.push({ x: dx, y: dy, value: val })
      }
    }
  }
  if (cel.offCanvasPixels) {
    for (const pixel of cel.offCanvasPixels) {
      if (pixel.value === 0) continue
      const dx = pixel.x + ox
      const dy = pixel.y + oy
      if (dx >= 0 && dx < width && dy >= 0 && dy < height) {
        working.writeByte(dy * width + dx, pixel.value & 0xff)
      } else {
        preservedOffCanvas.push({ x: dx, y: dy, value: pixel.value })
      }
    }
  }
  return { working, preservedOffCanvas }
}

function getConnectedLinkedCelIds(doc: ProjectDocument, celId: Id): Set<Id> {
  const groupIds = new Set<Id>([celId])
  let expanded = true
  while (expanded) {
    expanded = false
    for (const candidate of Object.values(doc.cels)) {
      if (groupIds.has(candidate.id)) {
        if (
          candidate.linkedFrom !== null &&
          !groupIds.has(candidate.linkedFrom) &&
          doc.cels[candidate.linkedFrom] !== undefined
        ) {
          groupIds.add(candidate.linkedFrom)
          expanded = true
        }
      } else if (candidate.linkedFrom !== null && groupIds.has(candidate.linkedFrom)) {
        groupIds.add(candidate.id)
        expanded = true
      }
    }
  }
  return groupIds
}

/** Move a cel (and all linked cels in its connected group) by (dx, dy) non-destructively via offsetX/offsetY. */
export function moveCelBy(
  doc: ProjectDocument,
  celId: Id,
  dx: number,
  dy: number,
): ProjectDocument {
  const rx = Math.round(dx)
  const ry = Math.round(dy)
  if (rx === 0 && ry === 0) return doc
  const target = doc.cels[celId]
  if (target === undefined) return doc
  const groupIds = getConnectedLinkedCelIds(doc, celId)
  let next = doc
  for (const id of groupIds) {
    const member = next.cels[id]
    if (member === undefined) continue
    next = setCelOffset(next, id, (member.offsetX ?? 0) + rx, (member.offsetY ?? 0) + ry)
  }
  return next
}

/**
 * Non-destructive selection pixel move relative to a canvas-materialized cel state.
 * Moves selected pixels from both canvas and off-canvas storage without clipping overflow pixels.
 */
export function applySelectionMoveToMaterializedCel(
  baseWorking: WorkingPixelBuffer,
  baseOffCanvas: readonly OffCanvasPixel[],
  width: number,
  height: number,
  selection: EditorSelection,
  dx: number,
  dy: number,
  palette: Palette,
  options?: { readonly clone?: boolean },
): { working: WorkingPixelBuffer; offCanvasPixels: OffCanvasPixel[] } {
  const rx = Math.round(dx)
  const ry = Math.round(dy)
  const clone = options?.clone === true
  const outWorking = createWorkingFromImmutable(commitWorkingBuffer(baseWorking))
  const isRgba = outWorking.kind === 'rgba8'
  const offCanvasMap = new Map<string, OffCanvasPixel>()
  for (const pixel of baseOffCanvas) {
    const nonZero = isRgba ? (pixel.value & 0xff) !== 0 : (pixel.value & 0xff) !== 0
    if (nonZero) {
      offCanvasMap.set(`${pixel.x},${pixel.y}`, { x: pixel.x, y: pixel.y, value: pixel.value })
    }
  }

  const lifted: { readonly tx: number; readonly ty: number; readonly val: number }[] = []

  const liftAt = (sx: number, sy: number): void => {
    let val = 0
    let hasPixel = false
    if (sx >= 0 && sy >= 0 && sx < width && sy < height) {
      const off = sy * width + sx
      val = readWorkingPixelValue(outWorking, off)
      hasPixel = isRgba ? (val & 0xff) !== 0 : val !== 0
      if (hasPixel && !clone) clearWorkingPixel(outWorking, off, palette)
    } else {
      const key = `${sx},${sy}`
      const found = offCanvasMap.get(key)
      if (found !== undefined) {
        val = isRgba ? (found.value >>> 0) : (found.value & 0xff)
        hasPixel = isRgba ? (val & 0xff) !== 0 : val !== 0
        if (!clone) offCanvasMap.delete(key)
      }
    }
    if (hasPixel) {
      lifted.push({ tx: sx + rx, ty: sy + ry, val })
    }
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (selection.mask[y * width + x] === 1) {
        liftAt(x, y)
      }
    }
  }
  if (selection.offCanvasCoords) {
    for (const pt of selection.offCanvasCoords) {
      liftAt(pt.x, pt.y)
    }
  }

  for (const item of lifted) {
    if (item.tx >= 0 && item.ty >= 0 && item.tx < width && item.ty < height) {
      writeWorkingPixelValue(outWorking, item.ty * width + item.tx, item.val, palette)
    } else {
      offCanvasMap.set(`${item.tx},${item.ty}`, { x: item.tx, y: item.ty, value: item.val })
    }
  }

  return { working: outWorking, offCanvasPixels: Array.from(offCanvasMap.values()) }
}

/** Remap and preserve 3D layer role configs and targets when merging layers into a surviving target layer. */
function remapAndPreserveLayerRolesOnMerge(
  doc: ProjectDocument,
  removedIds: readonly Id[],
  targetLayerId: Id,
  options?: { readonly preservePartFromRemoved?: boolean },
): ProjectDocument {
  const existingRoles = doc.threeD?.layerRoles
  if (!existingRoles || removedIds.length === 0) return doc
  const removedSet = new Set(removedIds)
  let changed = false
  const nextRoles: Record<Id, (typeof existingRoles)[Id]> = {}

  for (const [id, cfg] of Object.entries(existingRoles)) {
    let nextCfg = cfg
    if (cfg.targetLayerId && removedSet.has(cfg.targetLayerId)) {
      if (id === targetLayerId) {
        const { targetLayerId: _t, ...rest } = nextCfg
        nextCfg = rest
      } else {
        nextCfg = { ...nextCfg, targetLayerId }
      }
      changed = true
    }
    if (nextCfg.backSourceLayerId && removedSet.has(nextCfg.backSourceLayerId)) {
      if (id === targetLayerId) {
        const { backSourceLayerId: _b, ...rest } = nextCfg
        nextCfg = rest
      } else {
        nextCfg = { ...nextCfg, backSourceLayerId: targetLayerId }
      }
      changed = true
    }
    nextRoles[id] = nextCfg
  }

  // If the target layer had no explicit non-inherit role, inherit explicit 'part' config from removed layer when appropriate
  const targetCfg = nextRoles[targetLayerId]
  if (
    options?.preservePartFromRemoved !== false &&
    (!targetCfg || targetCfg.role === 'inherit') &&
    !isBaseLayer(doc, targetLayerId)
  ) {
    for (const rId of removedIds) {
      const rCfg = nextRoles[rId]
      if (rCfg && rCfg.role === 'part') {
        nextRoles[targetLayerId] = { ...rCfg }
        changed = true
        break
      }
    }
  }

  if (!changed) return doc
  return {
    ...doc,
    threeD: {
      ...doc.threeD!,
      layerRoles: nextRoles,
    },
  }
}

/** Merge an upper raster layer onto the raster layer directly below it (root or inside a group) across all frames. */
export function mergeLayerDown(
  doc: ProjectDocument,
  upperLayerId: Id,
): { document: ProjectDocument; nextActiveLayerId: Id } | null {
  const upperLayer = doc.layers[upperLayerId]
  if (upperLayer === undefined || upperLayer.kind !== 'raster') return null
  const siblings =
    upperLayer.parentId === null
      ? doc.rootLayerIds
      : (doc.layers[upperLayer.parentId]?.children ?? [])
  const idx = siblings.indexOf(upperLayerId)
  if (idx <= 0) return null
  const lowerLayerId = siblings[idx - 1]
  if (lowerLayerId === undefined) return null
  const lowerLayer = doc.layers[lowerLayerId]
  if (lowerLayer === undefined || lowerLayer.kind !== 'raster') {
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

    const { working: lowerWorking, preservedOffCanvas: lowerOffCanvas } =
      materializeCelForCanvasEdit(nextDoc, lowerCel)
    const lowerRgbaBytes = renderCelToRgbaBytes(
      lowerCel,
      width,
      height,
      nextDoc.palette,
      lowerIsBase ? PAPER_INDEX_0 : EMPTY_INDEX_0,
    )
    const upperRgbaBytes = renderCelToRgbaBytes(
      upperCel,
      width,
      height,
      nextDoc.palette,
      EMPTY_INDEX_0,
    )

    if (upperLayer.croppingMask === true) {
      if (upperLayer.visible && upperAlpha > 0) {
        if (lowerWorking.kind === 'rgba8') {
          for (let p = 0; p < totalPixels; p += 1) {
            const off = p * 4
            const cur = readRgbaPixel(lowerWorking, p)
            if (cur.a === 0) continue
            const maskAlpha = Math.round((upperRgbaBytes[off + 3] ?? 0) * upperAlpha)
            const croppedAlpha = Math.round((cur.a * maskAlpha) / 255)
            writeRgbaPixel(lowerWorking, p, {
              r: cur.r,
              g: cur.g,
              b: cur.b,
              a: croppedAlpha,
            })
          }
        } else {
          for (let p = 0; p < totalPixels; p += 1) {
            const off = p * 4
            const maskAlpha = Math.round((upperRgbaBytes[off + 3] ?? 0) * upperAlpha)
            if (maskAlpha < 16) {
              writePaletteIndex(lowerWorking, p, 0, nextDoc.palette)
            }
          }
        }
        nextDoc = setCelBuffer(nextDoc, lowerCel.id, commitWorkingBuffer(lowerWorking), {
          offCanvasPixels: lowerOffCanvas,
        })
      }
      continue
    }

    if (lowerWorking.kind === 'rgba8') {
      for (let p = 0; p < totalPixels; p += 1) {
        const off = p * 4
        let srcA = ((upperRgbaBytes[off + 3] ?? 0) / 255) * upperAlpha
        if (upperLayer.clippingMask === true) {
          srcA *= ((lowerRgbaBytes[off + 3] ?? 0) / 255) * lowerAlpha
        }
        if (srcA <= 0) continue
        const scratch = new Uint8ClampedArray(4)
        scratch[0] = lowerRgbaBytes[off] ?? 0
        scratch[1] = lowerRgbaBytes[off + 1] ?? 0
        scratch[2] = lowerRgbaBytes[off + 2] ?? 0
        scratch[3] = Math.round((lowerRgbaBytes[off + 3] ?? 0) * lowerAlpha)
        compositePixelWithBlend(
          scratch,
          0,
          upperRgbaBytes[off] ?? 0,
          upperRgbaBytes[off + 1] ?? 0,
          upperRgbaBytes[off + 2] ?? 0,
          srcA,
          upperLayer.blend,
        )
        writeRgbaPixel(lowerWorking, p, {
          r: scratch[0] ?? 0,
          g: scratch[1] ?? 0,
          b: scratch[2] ?? 0,
          a: scratch[3] ?? 0,
        })
      }
      nextDoc = setCelBuffer(nextDoc, lowerCel.id, commitWorkingBuffer(lowerWorking), {
        offCanvasPixels: lowerOffCanvas,
      })
      continue
    }

    const { working: upperWorking } = materializeCelForCanvasEdit(nextDoc, upperCel)
    const upperImmutable = commitWorkingBuffer(upperWorking)

    for (let p = 0; p < totalPixels; p += 1) {
      const uIdx = upperImmutable.data.byteAt(p)
      if (uIdx === 0 || upperAlpha === 0) continue
      const off = p * 4
      const lowerClipAlpha = ((lowerRgbaBytes[off + 3] ?? 0) / 255) * lowerAlpha
      if (upperLayer.clippingMask === true && lowerClipAlpha <= 0) continue
      if (upperAlpha >= 1 && upperLayer.blend === 'normal' && upperLayer.clippingMask !== true) {
        writePaletteIndex(lowerWorking, p, uIdx, nextDoc.palette)
        continue
      }
      const scratch = new Uint8ClampedArray(4)
      scratch[0] = lowerRgbaBytes[off] ?? 0
      scratch[1] = lowerRgbaBytes[off + 1] ?? 0
      scratch[2] = lowerRgbaBytes[off + 2] ?? 0
      scratch[3] = Math.round((lowerRgbaBytes[off + 3] ?? 0) * lowerAlpha)
      compositePixelWithBlend(
        scratch,
        0,
        upperRgbaBytes[off] ?? 0,
        upperRgbaBytes[off + 1] ?? 0,
        upperRgbaBytes[off + 2] ?? 0,
        ((upperRgbaBytes[off + 3] ?? 0) / 255) * upperAlpha * (upperLayer.clippingMask === true ? lowerClipAlpha : 1),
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
    nextDoc = setCelBuffer(nextDoc, lowerCel.id, commitWorkingBuffer(lowerWorking), {
      offCanvasPixels: lowerOffCanvas,
    })
  }

  nextDoc = remapAndPreserveLayerRolesOnMerge(nextDoc, [upperLayerId], lowerLayerId)
  nextDoc = removeLayer(nextDoc, upperLayerId)
  return { document: nextDoc, nextActiveLayerId: lowerLayerId }
}

/** Merge two or more selected raster/tilemap layers bottom-to-top onto the lowest selected layer. */
export function mergeSelectedLayers(
  doc: ProjectDocument,
  layerIds: readonly Id[],
): { document: ProjectDocument; nextActiveLayerId: Id } | null {
  const idSet = new Set(layerIds)
  const ordered = getAllLayerIdsBottomToTop(doc).filter((id) => {
    if (!idSet.has(id)) return false
    const layer = doc.layers[id]
    return layer !== undefined && (layer.kind === 'raster' || layer.kind === 'tilemap')
  })
  if (ordered.length < 2) return null

  const targetLayerId = ordered[0]!
  const targetLayer = doc.layers[targetLayerId]
  if (targetLayer === undefined) return null
  const upperIds = ordered.slice(1)
  const hasMaskSelection = upperIds.some((id) => {
    const l = doc.layers[id]
    return l?.croppingMask === true || l?.clippingMask === true
  })

  let nextDoc = doc
  const { width, height } = doc.canvas
  const totalPixels = width * height
  const targetIsBase = isBaseLayer(doc, targetLayerId)

  for (let frameIndex = 0; frameIndex < doc.frames.length; frameIndex += 1) {
    const frame = doc.frames[frameIndex]!
    const targetCel = findCel(nextDoc, targetLayerId, frame.id)
    if (targetCel === null) continue
    const { working: targetWorking, preservedOffCanvas: targetOffCanvas } =
      materializeCelForCanvasEdit(nextDoc, targetCel)

    if (hasMaskSelection) {
      const mergedBuffer = new Uint8ClampedArray(totalPixels * 4)
      compositeSiblingListInto(nextDoc, ordered, frame.id, frameIndex, mergedBuffer, false)
      if (targetWorking.kind === 'rgba8') {
        for (let p = 0; p < totalPixels; p += 1) {
          const off = p * 4
          writeRgbaPixel(targetWorking, p, {
            r: mergedBuffer[off] ?? 0,
            g: mergedBuffer[off + 1] ?? 0,
            b: mergedBuffer[off + 2] ?? 0,
            a: mergedBuffer[off + 3] ?? 0,
          })
        }
      } else {
        const colorMap = new Map<string, number>()
        for (let p = 0; p < totalPixels; p += 1) {
          const off = p * 4
          const a = mergedBuffer[off + 3] ?? 0
          if (a < 16) {
            writePaletteIndex(targetWorking, p, 0, nextDoc.palette)
            continue
          }
          const r = mergedBuffer[off] ?? 0
          const g = mergedBuffer[off + 1] ?? 0
          const b = mergedBuffer[off + 2] ?? 0
          const key = `${r},${g},${b}`
          let idx = colorMap.get(key)
          if (idx === undefined) {
            idx = nearestPaletteIndexForRgb(nextDoc.palette, r, g, b)
            colorMap.set(key, idx)
          }
          writePaletteIndex(targetWorking, p, idx, nextDoc.palette)
        }
      }
      nextDoc = setCelBuffer(nextDoc, targetCel.id, commitWorkingBuffer(targetWorking), {
        offCanvasPixels: targetOffCanvas,
      })
      continue
    }

    for (const upperId of upperIds) {
      const upperLayer = nextDoc.layers[upperId]
      const upperCel = findCel(nextDoc, upperId, frame.id)
      if (upperLayer === undefined || upperCel === null) continue
      const upperAlpha = clampUnit(upperLayer.opacity / 100)
      if (!upperLayer.visible || upperAlpha <= 0) continue

      const lowerAlpha = clampUnit(targetLayer.opacity / 100)
      const upperRgbaBytes = renderCelToRgbaBytes(
        upperCel,
        width,
        height,
        nextDoc.palette,
        EMPTY_INDEX_0,
      )

      if (targetWorking.kind === 'rgba8') {
        const scratch = new Uint8ClampedArray(4)
        for (let p = 0; p < totalPixels; p += 1) {
          const off = p * 4
          const srcA = ((upperRgbaBytes[off + 3] ?? 0) / 255) * upperAlpha
          if (srcA <= 0) continue
          const cur = readRgbaPixel(targetWorking, p)
          scratch[0] = cur.r
          scratch[1] = cur.g
          scratch[2] = cur.b
          scratch[3] = Math.round(cur.a * lowerAlpha)
          compositePixelWithBlend(
            scratch,
            0,
            upperRgbaBytes[off] ?? 0,
            upperRgbaBytes[off + 1] ?? 0,
            upperRgbaBytes[off + 2] ?? 0,
            srcA,
            upperLayer.blend,
          )
          writeRgbaPixel(targetWorking, p, {
            r: scratch[0] ?? 0,
            g: scratch[1] ?? 0,
            b: scratch[2] ?? 0,
            a: scratch[3] ?? 0,
          })
        }
        continue
      }

      if (upperCel.buffer.kind !== 'indexed8') continue
      const { working: upperWorking } = materializeCelForCanvasEdit(nextDoc, upperCel)
      const upperImmutable = commitWorkingBuffer(upperWorking)

      const lowerRgba = convertIndexed8ToRgba8(
        commitWorkingBuffer(targetWorking),
        nextDoc.palette,
        targetIsBase ? PAPER_INDEX_0 : EMPTY_INDEX_0,
      )

      for (let p = 0; p < totalPixels; p += 1) {
        const uIdx = upperImmutable.data.byteAt(p)
        if (uIdx === 0) continue
        if (upperAlpha >= 1 && upperLayer.blend === 'normal') {
          writePaletteIndex(targetWorking, p, uIdx, nextDoc.palette)
          continue
        }
        const off = p * 4
        const scratch = new Uint8ClampedArray(4)
        scratch[0] = lowerRgba.data.byteAt(off)
        scratch[1] = lowerRgba.data.byteAt(off + 1)
        scratch[2] = lowerRgba.data.byteAt(off + 2)
        scratch[3] = Math.round(lowerRgba.data.byteAt(off + 3) * lowerAlpha)
        compositePixelWithBlend(
          scratch,
          0,
          upperRgbaBytes[off] ?? 0,
          upperRgbaBytes[off + 1] ?? 0,
          upperRgbaBytes[off + 2] ?? 0,
          ((upperRgbaBytes[off + 3] ?? 0) / 255) * upperAlpha,
          upperLayer.blend,
        )
        const nearest = nearestPaletteIndexForRgb(
          nextDoc.palette,
          scratch[0]!,
          scratch[1]!,
          scratch[2]!,
        )
        writePaletteIndex(targetWorking, p, nearest, nextDoc.palette)
      }
    }

    nextDoc = setCelBuffer(nextDoc, targetCel.id, commitWorkingBuffer(targetWorking), {
      offCanvasPixels: targetOffCanvas,
    })
  }

  nextDoc = remapAndPreserveLayerRolesOnMerge(nextDoc, upperIds, targetLayerId)
  for (const upperId of upperIds) {
    if (nextDoc.layers[upperId] !== undefined) {
      nextDoc = removeLayer(nextDoc, upperId)
    }
  }
  return { document: nextDoc, nextActiveLayerId: targetLayerId }
}

/**
 * Merge all children of a group (> 1 child) into a single raster layer kept inside the group,
 * preserving the group container and its own opacity, blend mode, visibility, and lock state.
 */
export function mergeGroupInDocument(
  doc: ProjectDocument,
  groupId: Id,
): { document: ProjectDocument; nextActiveLayerId: Id } | null {
  const group = doc.layers[groupId]
  if (group === undefined || group.kind !== 'group' || group.children.length < 2) {
    return null
  }

  const oldChildIds = [...group.children]
  const firstChild = doc.layers[oldChildIds[0]!]
  const mergedName =
    oldChildIds
      .map((id) => doc.layers[id])
      .find((l) => l !== undefined && l.visible)?.name ??
    firstChild?.name ??
    `${group.name} Merged`

  const hasReferenceChild = oldChildIds.some((id) => doc.layers[id]?.kind === 'reference')
  const { width, height } = doc.canvas
  const totalPixels = width * height

  let nextDoc = addLayer(doc, {
    name: mergedName,
    kind: 'raster',
    parentId: groupId,
    opacity: 100,
    blend: 'normal',
    visible: true,
    locked: false,
    alphaLock: false,
  })
  const updatedGroup = nextDoc.layers[groupId]
  const mergedChildId = updatedGroup?.children[updatedGroup.children.length - 1]
  if (mergedChildId === undefined) return null

  for (let frameIndex = 0; frameIndex < doc.frames.length; frameIndex += 1) {
    const frame = doc.frames[frameIndex]!
    const dstCel = findCel(nextDoc, mergedChildId, frame.id)
    if (dstCel === null) continue

    const working = createWorkingFromImmutable(dstCel.buffer)

    if (dstCel.buffer.kind === 'rgba8') {
      const groupBuffer = new Uint8ClampedArray(totalPixels * 4)
      compositeSiblingListInto(doc, oldChildIds, frame.id, frameIndex, groupBuffer, group.groupMask === true)
      for (let p = 0; p < totalPixels; p += 1) {
        const off = p * 4
        const a = groupBuffer[off + 3] ?? 0
        if (a > 0) {
          writeRgbaPixel(working, p, {
            r: groupBuffer[off] ?? 0,
            g: groupBuffer[off + 1] ?? 0,
            b: groupBuffer[off + 2] ?? 0,
            a,
          })
        }
      }
      nextDoc = setCelBuffer(nextDoc, dstCel.id, commitWorkingBuffer(working))
      continue
    }

    const visibleChildren = oldChildIds
      .map((id) => doc.layers[id])
      .filter((l): l is LayerNode => l !== undefined && l.visible && l.opacity > 0)

    const canDirectIndexedMerge = visibleChildren.every((child) => {
      if (child.kind !== 'raster' && child.kind !== 'tilemap') return false
      if (child.opacity < 100 || child.blend !== 'normal') return false
      if (child.clippingMask === true || child.croppingMask === true || Boolean(child.fxOutline)) return false
      const c = findCel(doc, child.id, frame.id)
      if (c === null || c.buffer.kind !== 'indexed8') return false
      return (
        c.opacity >= 100 &&
        (c.offsetX ?? 0) === 0 &&
        (c.offsetY ?? 0) === 0 &&
        (c.offCanvasPixels?.length ?? 0) === 0
      )
    })

    if (canDirectIndexedMerge) {
      for (const child of visibleChildren) {
        const srcCel = findCel(doc, child.id, frame.id)
        if (srcCel === null) continue
        for (let p = 0; p < totalPixels; p += 1) {
          const idx = srcCel.buffer.data.byteAt(p)
          if (idx !== 0) {
            writePaletteIndex(working, p, idx, nextDoc.palette)
          }
        }
      }
      nextDoc = setCelBuffer(nextDoc, dstCel.id, commitWorkingBuffer(working))
      continue
    }

    const groupBuffer = new Uint8ClampedArray(totalPixels * 4)
    compositeSiblingListInto(doc, oldChildIds, frame.id, frameIndex, groupBuffer, group.groupMask === true)

    const colorMap = new Map<string, number>()
    for (let p = 0; p < totalPixels; p += 1) {
      const off = p * 4
      const a = groupBuffer[off + 3] ?? 0
      if (a < 16) continue
      const r = groupBuffer[off] ?? 0
      const g = groupBuffer[off + 1] ?? 0
      const b = groupBuffer[off + 2] ?? 0
      const key = `${r},${g},${b}`
      let idx = colorMap.get(key)
      if (idx === undefined) {
        if (hasReferenceChild) {
          const res = resolveColorIndex(nextDoc, rgbToHex(r, g, b), 1)
          if (res !== null) {
            nextDoc = res.document
            idx = res.index
          } else {
            idx = nearestPaletteIndexForRgb(nextDoc.palette, r, g, b)
          }
        } else {
          idx = nearestPaletteIndexForRgb(nextDoc.palette, r, g, b)
        }
        colorMap.set(key, idx)
      }
      writePaletteIndex(working, p, idx, nextDoc.palette)
    }
    nextDoc = setCelBuffer(nextDoc, dstCel.id, commitWorkingBuffer(working))
  }

  nextDoc = remapAndPreserveLayerRolesOnMerge(nextDoc, oldChildIds, mergedChildId, {
    preservePartFromRemoved: false,
  })
  for (const oldChildId of oldChildIds) {
    if (nextDoc.layers[oldChildId] !== undefined) {
      nextDoc = removeLayer(nextDoc, oldChildId)
    }
  }
  return { document: nextDoc, nextActiveLayerId: groupId }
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

export const LAYER_COLOR_TAGS: readonly { readonly id: string; readonly label: string; readonly hex: string | null }[] = [
  { id: 'none', label: 'None', hex: null },
  { id: 'coral', label: 'Coral', hex: '#e5484d' },
  { id: 'amber', label: 'Amber', hex: '#f5a524' },
  { id: 'emerald', label: 'Emerald', hex: '#30a46c' },
  { id: 'sky', label: 'Sky', hex: '#3e63dd' },
  { id: 'violet', label: 'Violet', hex: '#8e4ec6' },
  { id: 'pink', label: 'Pink', hex: '#e93d82' },
]

function copyCelStateToDuplicate(
  document: ProjectDocument,
  nextDoc: ProjectDocument,
  srcLayerId: Id,
  dstLayerId: Id,
): ProjectDocument {
  let updated = nextDoc
  for (const frame of document.frames) {
    const srcCel = findCel(document, srcLayerId, frame.id)
    const dstCel = findCel(updated, dstLayerId, frame.id)
    if (srcCel !== null && dstCel !== null) {
      updated = setCelBuffer(updated, dstCel.id, srcCel.buffer, {
        offsetX: srcCel.offsetX,
        offsetY: srcCel.offsetY,
        offCanvasPixels: srcCel.offCanvasPixels,
      })
      if (srcCel.opacity !== 100) {
        updated = setCelOpacity(updated, dstCel.id, srcCel.opacity)
      }
      if (srcCel.zIndexOverride !== null) {
        updated = setCelZIndexOverride(updated, dstCel.id, srcCel.zIndexOverride)
      }
      if (srcCel.customData !== undefined && srcCel.customData !== null) {
        updated = setCelCustomData(updated, dstCel.id, srcCel.customData)
      }
    }
  }
  return updated
}

/** Duplicate an existing layer (including nested groups recursively) directly above the source. */
export function duplicateLayerInDocument(
  document: ProjectDocument,
  sourceLayerId: Id,
  overrideParentId?: Id | null,
): { document: ProjectDocument; newLayerId: Id } | null {
  const source = document.layers[sourceLayerId]
  if (source === undefined) return null

  const targetParentId = overrideParentId !== undefined ? overrideParentId : source.parentId
  const sourceSiblings =
    targetParentId === null
      ? document.rootLayerIds
      : (document.layers[targetParentId]?.children ?? [])
  const sourceIdx = sourceSiblings.indexOf(sourceLayerId)

  let next = addLayer(document, {
    name: overrideParentId === undefined ? `${source.name} copy` : source.name,
    kind: source.kind,
    parentId: targetParentId,
    opacity: source.opacity,
    blend: source.blend,
    visible: source.visible,
    locked: source.locked,
    alphaLock: source.alphaLock,
    colorTag: source.colorTag ?? null,
    collapsed: source.collapsed ?? false,
    ...(source.linkOnDuplicate !== undefined ? { linkOnDuplicate: source.linkOnDuplicate } : {}),
    ...(source.clippingMask !== undefined ? { clippingMask: source.clippingMask } : {}),
    ...(source.croppingMask !== undefined ? { croppingMask: source.croppingMask } : {}),
    ...(source.groupMask !== undefined ? { groupMask: source.groupMask } : {}),
    ...(source.fxOutline !== undefined ? { fxOutline: source.fxOutline } : {}),
    ...(source.fxColorOverlay !== undefined ? { fxColorOverlay: source.fxColorOverlay } : {}),
    ...(source.fxPattern !== undefined ? { fxPattern: source.fxPattern } : {}),
    ...(source.fxAntiAlias !== undefined ? { fxAntiAlias: source.fxAntiAlias } : {}),
    ...(source.tilemapConfig !== undefined ? { tilemapConfig: source.tilemapConfig } : {}),
    ...(source.magicConfig !== undefined ? { magicConfig: source.magicConfig } : {}),
    ...(source.referenceConfig !== undefined ? { referenceConfig: source.referenceConfig } : {}),
  })

  const siblingsAfter =
    targetParentId === null
      ? next.rootLayerIds
      : (next.layers[targetParentId]?.children ?? [])
  const newLayerId = siblingsAfter[siblingsAfter.length - 1]
  if (newLayerId === undefined) return null

  if (source.kind === 'group') {
    for (const childId of source.children) {
      const childDup = duplicateLayerInDocument(next, childId, newLayerId)
      if (childDup !== null) next = childDup.document
    }
  } else {
    next = copyCelStateToDuplicate(document, next, sourceLayerId, newLayerId)
  }

  if (overrideParentId === undefined && sourceIdx >= 0 && sourceIdx + 1 < siblingsAfter.length - 1) {
    next = moveLayer(next, newLayerId, { parentId: targetParentId, index: sourceIdx + 1 })
  }
  return { document: next, newLayerId }
}

/**
 * Convert a Reference, Tilemap, or Magic layer into a standard editable Raster layer.
 * Reference RGBA pixels are quantized into the document palette across frames;
 * Magic frames are baked with their animated transforms.
 */
export function rasterizeLayerInDocument(
  document: ProjectDocument,
  layerId: Id,
): { document: ProjectDocument; newLayerId: Id } | null {
  const layer = document.layers[layerId]
  if (layer === undefined || (layer.kind !== 'reference' && layer.kind !== 'magic' && layer.kind !== 'tilemap')) {
    return null
  }

  const parentId = layer.parentId
  const siblings =
    parentId === null ? document.rootLayerIds : (document.layers[parentId]?.children ?? [])
  const origIndex = Math.max(0, siblings.indexOf(layerId))

  // Pre-render each frame's contribution of this single layer
  const { width, height } = document.canvas
  const frameBuffers: Uint8ClampedArray[] = document.frames.map((frame, frameIndex) => {
    const buf = new Uint8ClampedArray(width * height * 4)
    const tempLayer: LayerNode = { ...layer, visible: true, opacity: 100, blend: 'normal' }
    compositeLeafLayerInto(document, tempLayer, frame.id, frameIndex, buf)
    return buf
  })

  let next = removeLayer(document, layerId)
  next = addLayer(next, {
    name: layer.name,
    kind: 'raster',
    parentId,
    opacity: layer.opacity,
    blend: layer.blend,
    visible: layer.visible,
    locked: layer.locked,
    alphaLock: layer.alphaLock,
    colorTag: layer.colorTag ?? null,
  })

  const afterSiblings =
    parentId === null ? next.rootLayerIds : (next.layers[parentId]?.children ?? [])
  const newLayerId = afterSiblings[afterSiblings.length - 1]
  if (newLayerId === undefined) return null

  const clampedIndex = Math.min(origIndex, Math.max(0, afterSiblings.length - 1))
  next = moveLayer(next, newLayerId, { parentId, index: clampedIndex })

  for (let fIdx = 0; fIdx < next.frames.length; fIdx += 1) {
    const frame = next.frames[fIdx]!
    const dstCel = findCel(next, newLayerId, frame.id)
    if (dstCel === null) continue

    if (layer.kind === 'tilemap' && !hasActiveLayerFx(layer)) {
      const srcCel = findCel(document, layerId, frame.id)
      if (srcCel !== null) {
        next = setCelBuffer(next, dstCel.id, srcCel.buffer)
      }
      continue
    }

    const rgba = frameBuffers[fIdx]!
    const working = createWorkingFromImmutable(dstCel.buffer)

    if (dstCel.buffer.kind === 'rgba8') {
      for (let p = 0; p < width * height; p += 1) {
        const off = p * 4
        const a = rgba[off + 3] ?? 0
        if (a === 0) continue
        writeRgbaPixel(working, p, {
          r: rgba[off] ?? 0,
          g: rgba[off + 1] ?? 0,
          b: rgba[off + 2] ?? 0,
          a,
        })
      }
      next = setCelBuffer(next, dstCel.id, commitWorkingBuffer(working))
      continue
    }

    const colorMap = new Map<string, number>()

    for (let p = 0; p < width * height; p += 1) {
      const off = p * 4
      const a = rgba[off + 3] ?? 0
      if (a < 128) continue
      const r = rgba[off] ?? 0
      const g = rgba[off + 1] ?? 0
      const b = rgba[off + 2] ?? 0
      const hex = rgbToHex(r, g, b)
      let idx = colorMap.get(hex)
      if (idx === undefined) {
        const res = resolveColorIndex(next, hex, isBaseLayer(next, newLayerId) ? 0 : 1)
        if (res !== null) {
          next = res.document
          idx = res.index
        } else {
          idx = nearestPaletteIndexForRgb(next.palette, r, g, b)
        }
        colorMap.set(hex, idx)
      }
      writePaletteIndex(working, p, idx, next.palette)
    }
    next = setCelBuffer(next, dstCel.id, commitWorkingBuffer(working))
  }

  return { document: next, newLayerId }
}

/** Bake active Layer FX (outline, color overlay, pattern, AA) permanently into a raster layer's pixels. */
export function rasterizeLayerFxInDocument(
  document: ProjectDocument,
  layerId: Id,
): ProjectDocument | null {
  const layer = document.layers[layerId]
  if (layer === undefined || !hasActiveLayerFx(layer)) return null
  if (layer.kind === 'reference' || layer.kind === 'magic' || layer.kind === 'tilemap') {
    const res = rasterizeLayerInDocument(document, layerId)
    return res ? res.document : null
  }
  if (layer.kind !== 'raster') return null

  const { width, height } = document.canvas
  let next = document
  for (let fIdx = 0; fIdx < document.frames.length; fIdx += 1) {
    const frame = document.frames[fIdx]!
    const cel = findCel(next, layerId, frame.id)
    if (cel === null) continue
    const buf = new Uint8ClampedArray(width * height * 4)
    const tempLayer: LayerNode = { ...layer, visible: true, opacity: 100, blend: 'normal' }
    compositeLeafLayerInto(document, tempLayer, frame.id, fIdx, buf)
    const working = createWorkingFromImmutable(cel.buffer)
    if (working.kind === 'rgba8') {
      for (let p = 0; p < width * height; p += 1) {
        const off = p * 4
        const a = buf[off + 3] ?? 0
        if (a === 0) {
          clearWorkingPixel(working, p, next.palette)
        } else {
          writeRgbaPixel(working, p, {
            r: buf[off] ?? 0,
            g: buf[off + 1] ?? 0,
            b: buf[off + 2] ?? 0,
            a,
          })
        }
      }
    } else {
      for (let p = 0; p < width * height; p += 1) {
        const off = p * 4
        const a = buf[off + 3] ?? 0
        if (a < 64) {
          if (!isBaseLayer(next, layerId)) writePaletteIndex(working, p, 0, next.palette)
          continue
        }
        const r = buf[off] ?? 0
        const g = buf[off + 1] ?? 0
        const b = buf[off + 2] ?? 0
        const hex = rgbToHex(r, g, b)
        const res = resolveColorIndex(next, hex, isBaseLayer(next, layerId) ? 0 : 1)
        let idx: number
        if (res !== null) {
          next = res.document
          idx = res.index
        } else {
          idx = nearestPaletteIndexForRgb(next.palette, r, g, b)
        }
        writePaletteIndex(working, p, idx, next.palette)
      }
    }
    next = setCelBuffer(next, cel.id, commitWorkingBuffer(working))
  }
  next = setLayerMetadata(next, layerId, {
    fxOutline: null,
    fxColorOverlay: null,
    fxPattern: null,
    fxAntiAlias: false,
  })
  return next
}

/**
 * Bake a single DocumentEffect into pixels across all frames of its target layer
 * and remove that effect from `document.effects`.
 */
export function bakeDocumentEffectInDocument(
  document: ProjectDocument,
  effectId: Id,
  fallbackTargetLayerId?: Id,
  selectionMask: Uint8Array | null = null,
): ProjectDocument | null {
  const effect = document.effects?.find((fx) => fx.id === effectId)
  if (effect === undefined) return null

  let targetLayerId: Id | null =
    effect.scope === 'layer'
      ? (effect.targetLayerId ?? fallbackTargetLayerId ?? null)
      : (fallbackTargetLayerId ?? null)

  if (targetLayerId === null || document.layers[targetLayerId]?.kind !== 'raster') {
    const firstRaster = Object.values(document.layers).find(
      (layer) => layer.kind === 'raster' && !isBaseLayer(document, layer.id),
    ) ?? Object.values(document.layers).find((layer) => layer.kind === 'raster')
    targetLayerId = firstRaster?.id ?? null
  }
  if (targetLayerId === null) return null

  const { width, height } = document.canvas
  const policy = transparencyPolicyFor(document, targetLayerId)
  const bakedCelIds = new Set<Id>()
  let next = document

  for (const frame of document.frames) {
    const cel = findCel(next, targetLayerId, frame.id)
    if (cel === null || bakedCelIds.has(cel.id)) continue
    bakedCelIds.add(cel.id)

    const sourceRgba = renderCelToRgbaBytes(cel, width, height, next.palette, policy)
    const bakedRgba = applyEffectListToRgba(
      sourceRgba,
      width,
      height,
      [{ ...effect, enabled: true }],
      {
        forceCpu: true,
        useCache: false,
        quality: 'full',
        selectionMask: effect.selectionOnly ? selectionMask : null,
      },
    )

    const working = createWorkingFromImmutable(cel.buffer)
    if (working.kind === 'rgba8') {
      for (let p = 0; p < width * height; p += 1) {
        const off = p * 4
        const a = bakedRgba[off + 3] ?? 0
        if (a === 0) {
          clearWorkingPixel(working, p, next.palette)
        } else {
          writeRgbaPixel(working, p, {
            r: bakedRgba[off] ?? 0,
            g: bakedRgba[off + 1] ?? 0,
            b: bakedRgba[off + 2] ?? 0,
            a,
          })
        }
      }
    } else {
      for (let p = 0; p < width * height; p += 1) {
        const off = p * 4
        const a = bakedRgba[off + 3] ?? 0
        if (a < 64) {
          if (!isBaseLayer(next, targetLayerId)) writePaletteIndex(working, p, 0, next.palette)
          continue
        }
        const r = bakedRgba[off] ?? 0
        const g = bakedRgba[off + 1] ?? 0
        const b = bakedRgba[off + 2] ?? 0
        const hex = rgbToHex(r, g, b)
        const res = resolveColorIndex(next, hex, isBaseLayer(next, targetLayerId) ? 0 : 1)
        let idx: number
        if (res !== null) {
          next = res.document
          idx = res.index
        } else {
          idx = nearestPaletteIndexForRgb(next.palette, r, g, b)
        }
        writePaletteIndex(working, p, idx, next.palette)
      }
    }
    next = setCelBuffer(next, cel.id, commitWorkingBuffer(working))
  }

  return removeDocumentEffect(next, effectId)
}

function isDescendantOrSelf(doc: ProjectDocument, candidateId: Id, ancestorId: Id): boolean {
  let cur: LayerNode | undefined = doc.layers[candidateId]
  const seen = new Set<Id>()
  while (cur !== undefined && !seen.has(cur.id)) {
    if (cur.id === ancestorId) return true
    seen.add(cur.id)
    cur = cur.parentId !== null ? doc.layers[cur.parentId] : undefined
  }
  return false
}

/**
 * Reorder one or multiple selected layers (including nested groups) into targetParentId at targetIndex,
 * clustering non-consecutive selections together while preserving relative z-order and guarding cycles.
 */
export function reorderLayersInDocument(
  doc: ProjectDocument,
  layerIds: readonly Id[],
  targetParentId: Id | null,
  targetIndex: number,
): ProjectDocument {
  const baseId = doc.rootLayerIds[0]
  const movableSet = new Set(
    layerIds.filter((id) => {
      if (id === baseId) return false
      const layer = doc.layers[id]
      if (layer === undefined) return false
      if (targetParentId !== null && isDescendantOrSelf(doc, targetParentId, id)) return false
      return true
    }),
  )
  if (movableSet.size === 0) return doc

  const orderedAll = getAllLayerIdsBottomToTop(doc)
  // Avoid moving children separately if an ancestor is also being moved
  const orderedMoved = orderedAll.filter((id) => {
    if (!movableSet.has(id)) return false
    let p = doc.layers[id]?.parentId ?? null
    while (p !== null) {
      if (movableSet.has(p)) return false
      p = doc.layers[p]?.parentId ?? null
    }
    return true
  })

  const targetSiblingsBefore =
    targetParentId === null
      ? doc.rootLayerIds
      : (doc.layers[targetParentId]?.children ?? [])
  const clampedBefore = Math.max(
    targetParentId === null ? 1 : 0,
    Math.min(targetSiblingsBefore.length, targetIndex),
  )
  const anchorBeforeCount = targetSiblingsBefore
    .slice(0, clampedBefore)
    .filter((id) => !movableSet.has(id)).length

  let next = doc
  for (let i = 0; i < orderedMoved.length; i += 1) {
    const id = orderedMoved[i]!
    const destSiblings =
      targetParentId === null
        ? next.rootLayerIds
        : (next.layers[targetParentId]?.children ?? [])
    const insertIdx = Math.min(destSiblings.length, anchorBeforeCount + i)
    try {
      next = moveLayer(next, id, { parentId: targetParentId, index: insertIdx })
    } catch {
      // Ignore invalid depth moves safely
    }
  }
  return next
}

/** Group selected non-base layers or sub-groups into a new folder group (supports nesting!). */
export function groupLayersInDocument(
  doc: ProjectDocument,
  layerIds: readonly Id[],
  groupName = 'Group',
): { document: ProjectDocument; groupId: Id } | null {
  const baseId = doc.rootLayerIds[0]
  const ordered = getAllLayerIdsBottomToTop(doc).filter((id) => {
    if (id === baseId || !layerIds.includes(id)) return false
    return doc.layers[id] !== undefined
  })
  if (ordered.length === 0) return null

  const topLayer = doc.layers[ordered[ordered.length - 1]!]
  const targetParentId = topLayer?.parentId ?? null
  const parentSiblings =
    targetParentId === null ? doc.rootLayerIds : (doc.layers[targetParentId]?.children ?? [])
  const topIdx = Math.max(targetParentId === null ? 1 : 0, parentSiblings.indexOf(ordered[ordered.length - 1]!))

  let next = addLayer(doc, {
    name: groupName,
    kind: 'group',
    parentId: targetParentId,
    collapsed: false,
  })
  const afterSiblings =
    targetParentId === null ? next.rootLayerIds : (next.layers[targetParentId]?.children ?? [])
  const groupId = afterSiblings[afterSiblings.length - 1]
  if (groupId === undefined) return null

  for (let i = 0; i < ordered.length; i += 1) {
    const targetId = ordered[i]!
    if (targetId !== groupId && !isDescendantOrSelf(next, groupId, targetId)) {
      next = moveLayer(next, targetId, { parentId: groupId, index: i })
    }
  }

  const curSiblings =
    targetParentId === null ? next.rootLayerIds : (next.layers[targetParentId]?.children ?? [])
  const finalIdx = Math.min(curSiblings.length - 1, topIdx)
  next = moveLayer(next, groupId, { parentId: targetParentId, index: Math.max(targetParentId === null ? 1 : 0, finalIdx) })
  return { document: next, groupId }
}

/** Dissolve a group, moving all its children up into the group's parent at the group's position. */
export function ungroupLayerInDocument(
  doc: ProjectDocument,
  groupId: Id,
): { document: ProjectDocument; nextActiveLayerId: Id } | null {
  const group = doc.layers[groupId]
  if (group === undefined || group.kind !== 'group') return null
  const parentId = group.parentId
  const parentSiblings =
    parentId === null ? doc.rootLayerIds : (doc.layers[parentId]?.children ?? [])
  const groupIdx = Math.max(parentId === null ? 1 : 0, parentSiblings.indexOf(groupId))
  const children = [...group.children]
  let next = doc
  for (let i = 0; i < children.length; i += 1) {
    next = moveLayer(next, children[i]!, { parentId, index: groupIdx + i })
  }
  next = removeLayer(next, groupId)
  const fallbackSiblings =
    parentId === null ? next.rootLayerIds : (next.layers[parentId]?.children ?? [])
  const fallback =
    children[children.length - 1] ?? fallbackSiblings[fallbackSiblings.length - 1] ?? next.rootLayerIds[0]
  if (fallback === undefined) return null
  return { document: next, nextActiveLayerId: fallback }
}

export interface LayerClipboardEntry {
  readonly layer: LayerNode
  readonly children: readonly LayerClipboardEntry[]
  readonly celBuffers: readonly {
    readonly frameId: Id
    readonly buffer: PixelBuffer
    readonly offsetX?: number
    readonly offsetY?: number
    readonly offCanvasPixels?: readonly OffCanvasPixel[]
  }[]
}

function captureLayerEntry(doc: ProjectDocument, layerId: Id): LayerClipboardEntry | null {
  const layer = doc.layers[layerId]
  if (layer === undefined) return null
  const children: LayerClipboardEntry[] = []
  if (layer.kind === 'group') {
    for (const childId of layer.children) {
      const childEntry = captureLayerEntry(doc, childId)
      if (childEntry !== null) children.push(childEntry)
    }
  }
  const celBuffers: {
    frameId: Id
    buffer: PixelBuffer
    offsetX?: number
    offsetY?: number
    offCanvasPixels?: readonly OffCanvasPixel[]
  }[] = []
  for (const frame of doc.frames) {
    const cel = findCel(doc, layerId, frame.id)
    if (cel !== null) {
      celBuffers.push({
        frameId: frame.id,
        buffer: cel.buffer,
        ...(cel.offsetX !== undefined ? { offsetX: cel.offsetX } : {}),
        ...(cel.offsetY !== undefined ? { offsetY: cel.offsetY } : {}),
        ...(cel.offCanvasPixels !== undefined ? { offCanvasPixels: cel.offCanvasPixels } : {}),
      })
    }
  }
  return { layer, children, celBuffers }
}

export function copyLayersToClipboard(
  doc: ProjectDocument,
  layerIds: readonly Id[],
): LayerClipboardEntry[] {
  const selectedSet = new Set(layerIds)
  const hasSelectedAncestor = (id: Id): boolean => {
    let curr = doc.layers[id]?.parentId ?? null
    const seen = new Set<Id>([id])
    while (curr !== null && !seen.has(curr)) {
      if (selectedSet.has(curr)) return true
      seen.add(curr)
      curr = doc.layers[curr]?.parentId ?? null
    }
    return false
  }
  const orderedIds = getAllLayerIdsBottomToTop(doc).filter(
    (id) => selectedSet.has(id) && !hasSelectedAncestor(id),
  )
  const entries: LayerClipboardEntry[] = []
  for (const id of orderedIds) {
    const entry = captureLayerEntry(doc, id)
    if (entry !== null) entries.push(entry)
  }
  return entries
}

export function pasteLayersFromClipboard(
  doc: ProjectDocument,
  entries: readonly LayerClipboardEntry[],
  insertAboveLayerId?: Id,
): { document: ProjectDocument; pastedLayerIds: Id[] } {
  if (entries.length === 0) return { document: doc, pastedLayerIds: [] }
  let next = doc
  const pastedLayerIds: Id[] = []

  const insertEntry = (entry: LayerClipboardEntry, parentId: Id | null): Id | null => {
    const src = entry.layer
    next = addLayer(next, {
      name: parentId === null ? `${src.name} copy` : src.name,
      kind: src.kind,
      parentId,
      opacity: src.opacity,
      blend: src.blend,
      visible: src.visible,
      locked: src.locked,
      alphaLock: src.alphaLock,
      colorTag: src.colorTag ?? null,
      collapsed: src.collapsed ?? false,
      ...(src.clippingMask !== undefined ? { clippingMask: src.clippingMask } : {}),
      ...(src.croppingMask !== undefined ? { croppingMask: src.croppingMask } : {}),
      ...(src.groupMask !== undefined ? { groupMask: src.groupMask } : {}),
      ...(src.fxOutline !== undefined ? { fxOutline: src.fxOutline } : {}),
      ...(src.fxColorOverlay !== undefined ? { fxColorOverlay: src.fxColorOverlay } : {}),
      ...(src.fxPattern !== undefined ? { fxPattern: src.fxPattern } : {}),
      ...(src.fxAntiAlias !== undefined ? { fxAntiAlias: src.fxAntiAlias } : {}),
      ...(src.tilemapConfig !== undefined ? { tilemapConfig: src.tilemapConfig } : {}),
      ...(src.magicConfig !== undefined ? { magicConfig: src.magicConfig } : {}),
      ...(src.referenceConfig !== undefined ? { referenceConfig: src.referenceConfig } : {}),
    })
    const siblings =
      parentId === null ? next.rootLayerIds : (next.layers[parentId]?.children ?? [])
    const createdId = siblings[siblings.length - 1]
    if (createdId === undefined) return null

    for (const cb of entry.celBuffers) {
      const dstCel = findCel(next, createdId, cb.frameId)
      if (
        dstCel !== null &&
        cb.buffer.width === next.canvas.width &&
        cb.buffer.height === next.canvas.height &&
        cb.buffer.kind === next.colorMode
      ) {
        next = setCelBuffer(next, dstCel.id, cb.buffer, {
          offsetX: cb.offsetX,
          offsetY: cb.offsetY,
          offCanvasPixels: cb.offCanvasPixels,
        })
      }
    }
    for (const child of entry.children) {
      insertEntry(child, createdId)
    }
    return createdId
  }

  for (const entry of entries) {
    const created = insertEntry(entry, null)
    if (created !== null) pastedLayerIds.push(created)
  }

  if (insertAboveLayerId !== undefined && pastedLayerIds.length > 0) {
    const anchorLayer = doc.layers[insertAboveLayerId]
    const rootAnchor =
      anchorLayer?.parentId !== null && anchorLayer?.parentId !== undefined
        ? anchorLayer.parentId
        : insertAboveLayerId
    const anchorIdx = doc.rootLayerIds.indexOf(rootAnchor)
    if (anchorIdx >= 0) {
      next = reorderLayersInDocument(next, pastedLayerIds, null, anchorIdx + 1)
    }
  }

  return { document: next, pastedLayerIds }
}

/** Delete multiple selected layers/groups while protecting the bottom Base layer. */
export function deleteLayersInDocument(
  doc: ProjectDocument,
  layerIds: readonly Id[],
): { document: ProjectDocument; nextActiveLayerId: Id; deletedCount: number; skippedBase: boolean } {
  const baseId = doc.rootLayerIds[0]
  let skippedBase = false
  const toDelete = layerIds.filter((id) => {
    if (id === baseId) {
      skippedBase = true
      return false
    }
    return doc.layers[id] !== undefined
  })
  let next = doc
  for (const id of toDelete) {
    if (next.layers[id] !== undefined) {
      next = removeLayer(next, id)
    }
  }
  const fallback = next.rootLayerIds[next.rootLayerIds.length - 1] ?? baseId!
  return {
    document: next,
    nextActiveLayerId: fallback,
    deletedCount: toDelete.length,
    skippedBase,
  }
}

/**
 * Tilemap sync helper (P0-3): scans all tile cells modified vs baseWorking and propagates
 * the modified pixel offsets onto matching cells (by tileId when present, or identical prior
 * non-empty cell pixel pattern).
 */
export function syncMatchingTilemapCells(
  working: WorkingPixelBuffer,
  baseWorking: WorkingPixelBuffer,
  width: number,
  height: number,
  palette: Palette,
  config: TilemapLayerConfig,
  originPoint?: Point | null,
  tilemapContent?: TilemapContent | null,
): void {
  if (!config.syncMatchingTiles) return
  const tw = Math.max(1, config.tileWidth)
  const th = Math.max(1, config.tileHeight)
  const cols = Math.floor(width / tw)
  const rows = Math.floor(height / th)
  if (cols <= 0 || rows <= 0) return

  const modifiedCells: { readonly tx: number; readonly ty: number }[] = []
  for (let ty = 0; ty < rows; ty += 1) {
    for (let tx = 0; tx < cols; tx += 1) {
      const ox = tx * tw
      const oy = ty * th
      let diff = false
      for (let ly = 0; ly < th && !diff; ly += 1) {
        for (let lx = 0; lx < tw; lx += 1) {
          const p = (oy + ly) * width + (ox + lx)
          if (readWorkingPixelValue(working, p) !== readWorkingPixelValue(baseWorking, p)) {
            diff = true
            break
          }
        }
      }
      if (diff) modifiedCells.push({ tx, ty })
    }
  }

  if (modifiedCells.length === 0 && originPoint != null) {
    const otx = Math.floor(originPoint.x / tw)
    const oty = Math.floor(originPoint.y / th)
    if (otx >= 0 && oty >= 0 && otx < cols && oty < rows) {
      modifiedCells.push({ tx: otx, ty: oty })
    }
  }
  if (modifiedCells.length === 0) return

  const syncedTargets = new Set<number>()
  for (const srcCell of modifiedCells) {
    const srcCellIdx = srcCell.ty * cols + srcCell.tx
    if (syncedTargets.has(srcCellIdx)) continue
    const ox = srcCell.tx * tw
    const oy = srcCell.ty * th

    const assignedId = tilemapContent?.tileIndices[srcCellIdx]
    const hasAssignedTile = assignedId !== undefined && assignedId !== UNASSIGNED_TILE_INDEX

    let baseNonEmpty = false
    for (let ly = 0; ly < th && !baseNonEmpty; ly += 1) {
      for (let lx = 0; lx < tw; lx += 1) {
        if (!isWorkingPixelZero(baseWorking, (oy + ly) * width + (ox + lx))) {
          baseNonEmpty = true
          break
        }
      }
    }

    if (!hasAssignedTile && !baseNonEmpty) {
      continue
    }

    for (let ty = 0; ty < rows; ty += 1) {
      for (let tx = 0; tx < cols; tx += 1) {
        const targetIdx = ty * cols + tx
        if (tx === srcCell.tx && ty === srcCell.ty) continue
        if (syncedTargets.has(targetIdx)) continue

        if (hasAssignedTile && tilemapContent != null) {
          if (tilemapContent.tileIndices[targetIdx] !== assignedId) continue
        } else {
          const bx = tx * tw
          const by = ty * th
          let matches = true
          for (let ly = 0; ly < th && matches; ly += 1) {
            for (let lx = 0; lx < tw; lx += 1) {
              if (
                readWorkingPixelValue(baseWorking, (oy + ly) * width + (ox + lx)) !==
                readWorkingPixelValue(baseWorking, (by + ly) * width + (bx + lx))
              ) {
                matches = false
                break
              }
            }
          }
          if (!matches) continue
        }

        const bx = tx * tw
        const by = ty * th
        for (let ly = 0; ly < th; ly += 1) {
          for (let lx = 0; lx < tw; lx += 1) {
            const pSrc = (oy + ly) * width + (ox + lx)
            const curVal = readWorkingPixelValue(working, pSrc)
            const baseVal = readWorkingPixelValue(baseWorking, pSrc)
            if (curVal !== baseVal) {
              writeWorkingPixelValue(working, (by + ly) * width + (bx + lx), curVal, palette)
            }
          }
        }
        syncedTargets.add(targetIdx)
      }
    }
  }
}

/**
 * Update a cel buffer (and optional spatial state) while keeping all linked cels in the same connected link group synchronized.
 */
export function syncLinkedCelBuffer(
  doc: ProjectDocument,
  celId: Id,
  buffer: PixelBuffer,
  options?: CelBufferStateOptions,
): ProjectDocument {
  const target = doc.cels[celId]
  if (target === undefined) return doc

  const groupIds = getConnectedLinkedCelIds(doc, celId)
  if (groupIds.size <= 1) {
    return setCelBuffer(doc, celId, buffer, options)
  }

  // Pick root cel (the one with linkedFrom === null or not inside groupIds)
  const members = doc.frames
    .map((f) => Object.values(doc.cels).find((c) => groupIds.has(c.id) && c.frameId === f.id))
    .filter((c): c is NonNullable<typeof c> => c !== undefined)
  const rootCel = members.find((c) => c.linkedFrom === null || !groupIds.has(c.linkedFrom)) ?? members[0]
  if (rootCel === undefined) return setCelBuffer(doc, celId, buffer, options)

  let next = setCelBuffer(doc, rootCel.id, buffer, options)
  for (const member of members) {
    if (member.id === rootCel.id) continue
    next = linkCel(next, member.id, { sourceCelId: rootCel.id, confirmReplace: true })
  }
  return next
}

/** Add a new layer directly above the active layer (or inside active group at top). */
export function addLayerAboveActive(
  doc: ProjectDocument,
  activeLayerId: Id,
  kind: LayerKind = 'raster',
  options: Omit<AddLayerOptions, 'kind'> = {},
): { document: ProjectDocument; newLayerId: Id } {
  const labelPrefix =
    kind === 'group'
      ? 'Group'
      : kind === 'reference'
        ? 'Reference'
        : kind === 'tilemap'
          ? 'Tilemap'
          : kind === 'magic'
            ? 'Magic'
            : 'Layer'
  const nextNumber = Math.max(doc.rootLayerIds.length, Object.keys(doc.layers).length) + 1
  const active = doc.layers[activeLayerId]

  let targetParentId: Id | null = null
  let insertIndex = doc.rootLayerIds.length

  if (active !== undefined) {
    if (active.kind === 'group' && kind !== 'group') {
      targetParentId = active.id
      insertIndex = active.children.length
    } else if (active.parentId !== null && kind !== 'group') {
      targetParentId = active.parentId
      const parent = doc.layers[active.parentId]
      const idx = parent?.children.indexOf(active.id) ?? -1
      insertIndex = idx >= 0 ? idx + 1 : (parent?.children.length ?? 0)
    } else {
      const rootAnchor = active.parentId !== null ? active.parentId : active.id
      const idx = doc.rootLayerIds.indexOf(rootAnchor)
      insertIndex = idx >= 0 ? idx + 1 : doc.rootLayerIds.length
    }
  }

  let next = addLayer(doc, {
    ...options,
    kind,
    parentId: targetParentId,
    name: options.name ?? `${labelPrefix} ${nextNumber}`,
    ...(kind === 'tilemap' && options.tilemapConfig === undefined
      ? {
          tilemapConfig: {
            tileWidth: 8,
            tileHeight: 8,
            wrapEdges: true,
            syncMatchingTiles: false,
          },
        }
      : {}),
  })
  const siblings =
    targetParentId === null
      ? next.rootLayerIds
      : (next.layers[targetParentId]?.children ?? [])
  const newLayerId = siblings[siblings.length - 1]
  if (newLayerId === undefined) {
    throw new Error('Failed to create new layer')
  }
  if (insertIndex < siblings.length - 1) {
    next = moveLayer(next, newLayerId, {
      parentId: targetParentId,
      index: Math.max(targetParentId === null ? 1 : 0, insertIndex),
    })
  }
  return { document: next, newLayerId }
}

export interface FrameClipboardCelEntry {
  readonly layerId: Id
  readonly buffer: PixelBuffer
  readonly opacity: number
  readonly zIndexOverride: number | null
  readonly customData: string | null
  readonly offsetX?: number
  readonly offsetY?: number
  readonly offCanvasPixels?: readonly OffCanvasPixel[]
}

export interface FrameClipboardEntry {
  readonly name: string
  readonly durationMs: number
  readonly cels: readonly FrameClipboardCelEntry[]
}

export function copyFramesToClipboard(
  doc: ProjectDocument,
  frameIds: readonly Id[],
): FrameClipboardEntry[] {
  const idSet = new Set(frameIds)
  const orderedFrames = doc.frames.filter((f) => idSet.has(f.id))
  return orderedFrames.map((frame) => {
    const cels: FrameClipboardCelEntry[] = []
    for (const cel of Object.values(doc.cels)) {
      if (cel.frameId !== frame.id) continue
      cels.push({
        layerId: cel.layerId,
        buffer: cel.buffer,
        opacity: cel.opacity,
        zIndexOverride: cel.zIndexOverride,
        customData: cel.customData ?? null,
        ...(cel.offsetX !== undefined ? { offsetX: cel.offsetX } : {}),
        ...(cel.offsetY !== undefined ? { offsetY: cel.offsetY } : {}),
        ...(cel.offCanvasPixels !== undefined ? { offCanvasPixels: cel.offCanvasPixels } : {}),
      })
    }
    return {
      name: frame.name,
      durationMs: frame.durationMs,
      cels,
    }
  })
}

export function pasteFramesFromClipboard(
  doc: ProjectDocument,
  entries: readonly FrameClipboardEntry[],
  afterFrameId?: Id,
): { document: ProjectDocument; pastedFrameIds: Id[] } {
  if (entries.length === 0) return { document: doc, pastedFrameIds: [] }
  let next = doc
  const anchorIdx =
    afterFrameId !== undefined
      ? doc.frames.findIndex((f) => f.id === afterFrameId)
      : doc.frames.length - 1
  let insertAt = anchorIdx >= 0 ? anchorIdx + 1 : doc.frames.length
  const pastedFrameIds: Id[] = []

  for (const entry of entries) {
    next = addFrame(next, {
      name: `${entry.name} copy`,
      durationMs: entry.durationMs,
      insertAt,
      activate: true,
    })
    const createdFrame = next.frames[insertAt]
    if (createdFrame !== undefined) {
      pastedFrameIds.push(createdFrame.id)
      for (const srcCel of entry.cels) {
        const dstCel = findCel(next, srcCel.layerId, createdFrame.id)
        if (
          dstCel !== null &&
          srcCel.buffer.width === next.canvas.width &&
          srcCel.buffer.height === next.canvas.height &&
          srcCel.buffer.kind === next.colorMode
        ) {
          next = setCelBuffer(next, dstCel.id, srcCel.buffer, {
            offsetX: srcCel.offsetX,
            offsetY: srcCel.offsetY,
            offCanvasPixels: srcCel.offCanvasPixels,
          })
          if (srcCel.opacity !== 100) next = setCelOpacity(next, dstCel.id, srcCel.opacity)
          if (srcCel.zIndexOverride !== null) {
            next = setCelZIndexOverride(next, dstCel.id, srcCel.zIndexOverride)
          }
          if (srcCel.customData !== null) {
            next = setCelCustomData(next, dstCel.id, srcCel.customData)
          }
        }
      }
    }
    insertAt += 1
  }

  return { document: next, pastedFrameIds }
}

export function deleteFramesInDocument(
  doc: ProjectDocument,
  frameIds: readonly Id[],
): ProjectDocument {
  if (doc.frames.length <= 1 || frameIds.length === 0) return doc
  const toDelete = new Set(frameIds)
  let next = doc
  for (const frame of doc.frames) {
    if (!toDelete.has(frame.id)) continue
    if (next.frames.length <= 1) break
    next = removeFrame(next, frame.id)
  }
  return next
}

export interface CelCoord {
  readonly layerId: Id
  readonly frameId: Id
}

export interface CelClipboardEntry {
  readonly layerIndexOffset: number
  readonly frameIndexOffset: number
  readonly buffer: PixelBuffer
  readonly opacity: number
  readonly zIndexOverride: number | null
  readonly customData: string | null
  readonly offsetX?: number
  readonly offsetY?: number
  readonly offCanvasPixels?: readonly OffCanvasPixel[]
}

export function copyCelsToClipboard(
  doc: ProjectDocument,
  coords: readonly CelCoord[],
): CelClipboardEntry[] {
  const orderedLayers = flattenVisibleLayerTree(doc).map((r) => r.layerId)
  const resolved = coords
    .map((c) => {
      const layerIdx = orderedLayers.indexOf(c.layerId)
      const frameIdx = doc.frames.findIndex((f) => f.id === c.frameId)
      const cel = findCel(doc, c.layerId, c.frameId)
      if (layerIdx < 0 || frameIdx < 0 || cel === null) return null
      return { layerIdx, frameIdx, cel }
    })
    .filter((v): v is NonNullable<typeof v> => v !== null)
  if (resolved.length === 0) return []
  const minLayer = Math.min(...resolved.map((r) => r.layerIdx))
  const minFrame = Math.min(...resolved.map((r) => r.frameIdx))
  return resolved.map((r) => ({
    layerIndexOffset: r.layerIdx - minLayer,
    frameIndexOffset: r.frameIdx - minFrame,
    buffer: r.cel.buffer,
    opacity: r.cel.opacity,
    zIndexOverride: r.cel.zIndexOverride,
    customData: r.cel.customData ?? null,
    ...(r.cel.offsetX !== undefined ? { offsetX: r.cel.offsetX } : {}),
    ...(r.cel.offsetY !== undefined ? { offsetY: r.cel.offsetY } : {}),
    ...(r.cel.offCanvasPixels !== undefined ? { offCanvasPixels: r.cel.offCanvasPixels } : {}),
  }))
}

export function pasteCelsFromClipboard(
  doc: ProjectDocument,
  entries: readonly CelClipboardEntry[],
  targets: readonly CelCoord[],
): ProjectDocument {
  if (entries.length === 0 || targets.length === 0) return doc
  const orderedLayers = flattenVisibleLayerTree(doc).map((r) => r.layerId)
  let next = doc

  const applyEntryToCel = (layerId: Id, frameId: Id, entry: CelClipboardEntry) => {
    const dst = findCel(next, layerId, frameId)
    if (
      dst === null ||
      entry.buffer.width !== next.canvas.width ||
      entry.buffer.height !== next.canvas.height ||
      entry.buffer.kind !== next.colorMode
    ) {
      return
    }
    next = syncLinkedCelBuffer(next, dst.id, entry.buffer, {
      offsetX: entry.offsetX,
      offsetY: entry.offsetY,
      offCanvasPixels: entry.offCanvasPixels,
    })
    next = setCelOpacity(next, dst.id, entry.opacity)
    next = setCelZIndexOverride(next, dst.id, entry.zIndexOverride)
    next = setCelCustomData(next, dst.id, entry.customData)
  }

  if (entries.length === 1) {
    const single = entries[0]!
    for (const target of targets) {
      applyEntryToCel(target.layerId, target.frameId, single)
    }
    return next
  }

  const anchor = targets[0]!
  const anchorLayerIdx = orderedLayers.indexOf(anchor.layerId)
  const anchorFrameIdx = doc.frames.findIndex((f) => f.id === anchor.frameId)
  if (anchorLayerIdx < 0 || anchorFrameIdx < 0) return doc

  for (const entry of entries) {
    const targetLayerId = orderedLayers[anchorLayerIdx + entry.layerIndexOffset]
    const targetFrame = next.frames[anchorFrameIdx + entry.frameIndexOffset]
    if (targetLayerId !== undefined && targetFrame !== undefined) {
      applyEntryToCel(targetLayerId, targetFrame.id, entry)
    }
  }
  return next
}

function makeEmptyBufferLike(doc: ProjectDocument): PixelBuffer {
  return doc.colorMode === 'indexed8'
    ? createEmptyPixelBuffer('indexed8', doc.canvas.width, doc.canvas.height, doc.palette.id)
    : createEmptyPixelBuffer('rgba8', doc.canvas.width, doc.canvas.height)
}

export function shiftCelsInDocument(
  doc: ProjectDocument,
  coords: readonly CelCoord[],
  delta: -1 | 1,
  swapping: boolean,
): ProjectDocument {
  if (coords.length === 0 || doc.frames.length <= 1) return doc
  const byLayer = new Map<Id, number[]>()
  for (const coord of coords) {
    const layer = doc.layers[coord.layerId]
    if (layer === undefined || layer.kind === 'group' || layer.kind === 'reference') continue
    const fIdx = doc.frames.findIndex((f) => f.id === coord.frameId)
    if (fIdx < 0) continue
    const arr = byLayer.get(coord.layerId) ?? []
    if (!arr.includes(fIdx)) arr.push(fIdx)
    byLayer.set(coord.layerId, arr)
  }

  let next = doc
  for (const [layerId, indices] of byLayer.entries()) {
    indices.sort((a, b) => a - b)
    const minIdx = indices[0]!
    const maxIdx = indices[indices.length - 1]!
    if (minIdx + delta < 0 || maxIdx + delta >= next.frames.length) continue

    const snapshots = next.frames.map((frame) => {
      const cel = findCel(next, layerId, frame.id)
      return {
        buffer: cel?.buffer ?? makeEmptyBufferLike(next),
        opacity: cel?.opacity ?? 100,
        zIndexOverride: cel?.zIndexOverride ?? null,
        customData: cel?.customData ?? null,
        offsetX: cel?.offsetX,
        offsetY: cel?.offsetY,
        offCanvasPixels: cel?.offCanvasPixels,
      }
    })

    const nextSnapshots = snapshots.map((s) => ({ ...s }))
    if (swapping) {
      const ordered = delta === -1 ? [...indices] : [...indices].reverse()
      for (const idx of ordered) {
        const destIdx = idx + delta
        const temp = nextSnapshots[idx]!
        nextSnapshots[idx] = nextSnapshots[destIdx]!
        nextSnapshots[destIdx] = temp
      }
    } else {
      const emptyState = {
        buffer: makeEmptyBufferLike(next),
        opacity: 100,
        zIndexOverride: null,
        customData: null,
        offsetX: undefined,
        offsetY: undefined,
        offCanvasPixels: undefined,
      }
      for (const idx of indices) {
        nextSnapshots[idx] = emptyState
      }
      for (const idx of indices) {
        nextSnapshots[idx + delta] = snapshots[idx]!
      }
    }

    for (let fIdx = 0; fIdx < next.frames.length; fIdx += 1) {
      const frame = next.frames[fIdx]!
      const cel = findCel(next, layerId, frame.id)
      const targetState = nextSnapshots[fIdx]
      if (cel === null || targetState === undefined) continue
      next = setCelBuffer(next, cel.id, targetState.buffer, {
        offsetX: targetState.offsetX,
        offsetY: targetState.offsetY,
        offCanvasPixels: targetState.offCanvasPixels,
      })
      next = setCelOpacity(next, cel.id, targetState.opacity)
      next = setCelZIndexOverride(next, cel.id, targetState.zIndexOverride)
      next = setCelCustomData(next, cel.id, targetState.customData)
    }
  }
  return next
}

export function deleteCelsAndShiftLeft(
  doc: ProjectDocument,
  coords: readonly CelCoord[],
): ProjectDocument {
  if (coords.length === 0) return doc
  const byLayer = new Map<Id, Set<number>>()
  for (const coord of coords) {
    const layer = doc.layers[coord.layerId]
    if (layer === undefined || layer.kind === 'group' || layer.kind === 'reference') continue
    const fIdx = doc.frames.findIndex((f) => f.id === coord.frameId)
    if (fIdx < 0) continue
    const set = byLayer.get(coord.layerId) ?? new Set<number>()
    set.add(fIdx)
    byLayer.set(coord.layerId, set)
  }

  let next = doc
  for (const [layerId, delIndices] of byLayer.entries()) {
    const kept = next.frames
      .map((frame, idx) => {
        if (delIndices.has(idx)) return null
        const cel = findCel(next, layerId, frame.id)
        return {
          buffer: cel?.buffer ?? makeEmptyBufferLike(next),
          opacity: cel?.opacity ?? 100,
          zIndexOverride: cel?.zIndexOverride ?? null,
          customData: cel?.customData ?? null,
          offsetX: cel?.offsetX,
          offsetY: cel?.offsetY,
          offCanvasPixels: cel?.offCanvasPixels,
        }
      })
      .filter((v): v is NonNullable<typeof v> => v !== null)

    while (kept.length < next.frames.length) {
      kept.push({
        buffer: makeEmptyBufferLike(next),
        opacity: 100,
        zIndexOverride: null,
        customData: null,
        offsetX: undefined,
        offsetY: undefined,
        offCanvasPixels: undefined,
      })
    }

    for (let fIdx = 0; fIdx < next.frames.length; fIdx += 1) {
      const frame = next.frames[fIdx]!
      const cel = findCel(next, layerId, frame.id)
      const state = kept[fIdx]
      if (cel === null || state === undefined) continue
      next = setCelBuffer(next, cel.id, state.buffer, {
        offsetX: state.offsetX,
        offsetY: state.offsetY,
        offCanvasPixels: state.offCanvasPixels,
      })
      next = setCelOpacity(next, cel.id, state.opacity)
      next = setCelZIndexOverride(next, cel.id, state.zIndexOverride)
      next = setCelCustomData(next, cel.id, state.customData)
    }
  }
  return next
}

export function linkSelectedCels(
  doc: ProjectDocument,
  coords: readonly CelCoord[],
): ProjectDocument {
  if (doc.frames.length < 2 || coords.length === 0) return doc
  const byLayer = new Map<Id, number[]>()
  for (const coord of coords) {
    const fIdx = doc.frames.findIndex((f) => f.id === coord.frameId)
    if (fIdx < 0) continue
    const arr = byLayer.get(coord.layerId) ?? []
    if (!arr.includes(fIdx)) arr.push(fIdx)
    byLayer.set(coord.layerId, arr)
  }

  let next = doc
  for (const [layerId, indices] of byLayer.entries()) {
    indices.sort((a, b) => a - b)
    if (indices.length === 1) {
      const fIdx = indices[0]!
      const targetFrame = next.frames[fIdx]
      const neighborFrame = next.frames[fIdx > 0 ? fIdx - 1 : 1]
      if (targetFrame === undefined || neighborFrame === undefined) continue
      const targetCel = findCel(next, layerId, targetFrame.id)
      const sourceCel = findCel(next, layerId, neighborFrame.id)
      if (targetCel !== null && sourceCel !== null && targetCel.id !== sourceCel.id) {
        next = linkCel(next, targetCel.id, { sourceCelId: sourceCel.id, confirmReplace: true })
      }
      continue
    }
    const sourceFrame = next.frames[indices[0]!]
    if (sourceFrame === undefined) continue
    let sourceCel = findCel(next, layerId, sourceFrame.id)
    if (sourceCel === null) continue
    if (sourceCel.linkedFrom !== null) {
      next = unlinkCel(next, sourceCel.id)
      sourceCel = findCel(next, layerId, sourceFrame.id)!
    }
    for (let i = 1; i < indices.length; i += 1) {
      const frame = next.frames[indices[i]!]
      if (frame === undefined) continue
      const cel = findCel(next, layerId, frame.id)
      if (cel !== null && cel.id !== sourceCel.id && cel.linkedFrom !== sourceCel.id) {
        if (cel.linkedFrom !== null) next = unlinkCel(next, cel.id)
        next = linkCel(next, cel.id, { sourceCelId: sourceCel.id, confirmReplace: true })
      }
    }
  }
  return next
}

export function unlinkSelectedCels(
  doc: ProjectDocument,
  coords: readonly CelCoord[],
): ProjectDocument {
  let next = doc
  for (const coord of coords) {
    const cel = findCel(next, coord.layerId, coord.frameId)
    if (cel !== null && cel.linkedFrom !== null) {
      next = unlinkCel(next, cel.id)
    }
  }
  return next
}

export {
  setLayerClippingMask,
  setLayerCollapsed,
  setLayerColorTag,
  setLayerFxOutline,
  setLayerLocked,
  setLayerMetadata,
  setLayerOpacity,
  setLayerVisibility,
}

/** Replace the entire document palette (e.g. preset load or sort) while preserving bounds. */
export function replaceDocumentPalette(
  document: ProjectDocument,
  colors: readonly string[],
  options?: { readonly preservePlacement?: boolean },
): ProjectDocument {
  const normalized = colors.map((c) => c.toLowerCase()).slice(0, 256)
  if (normalized.length === 0) return document
  const preservePlacement = options?.preservePlacement ?? true
  const prevArrangement = resolvePaletteArrangement(document.palette.arrangement)
  const layout =
    preservePlacement && prevArrangement === 'anywhere'
      ? {
          arrangement: 'anywhere' as const,
          columns: clampPaletteColumns(document.palette.columns),
          layoutSlots: syncPaletteLayoutSlots(normalized, document.palette.layoutSlots),
        }
      : {
          arrangement: 'packed' as const,
          ...(document.palette.columns !== undefined
            ? { columns: clampPaletteColumns(document.palette.columns) }
            : {}),
        }
  const nextPalette = createPalette(document.palette.id, normalized, document.palette.indexed, layout)
  return { ...document, palette: nextPalette }
}

function remapDocumentIndexedCelsForPaletteOrder(
  document: ProjectDocument,
  previousColors: readonly string[],
  nextColors: readonly string[],
  nextPalette: Palette,
): ProjectDocument {
  const remap = new Uint8Array(256)
  for (let i = 0; i < 256; i += 1) remap[i] = i
  for (let oldIdx = 0; oldIdx < previousColors.length; oldIdx += 1) {
    const oldColor = previousColors[oldIdx]
    if (oldColor === undefined) continue
    const newIdx = nextColors.findIndex((c) => c.toLowerCase() === oldColor.toLowerCase())
    if (newIdx >= 0) remap[oldIdx] = newIdx
  }

  let nextDoc: ProjectDocument = { ...document, palette: nextPalette }
  let orderChanged = false
  for (let i = 0; i < previousColors.length; i += 1) {
    if (remap[i] !== i) {
      orderChanged = true
      break
    }
  }
  if (!orderChanged) return nextDoc

  for (const cel of Object.values(document.cels)) {
    if (cel.buffer.kind !== 'indexed8') continue
    const working = createWorkingFromImmutable(cel.buffer)
    const total = working.width * working.height
    for (let p = 0; p < total; p += 1) {
      const oldVal = working.readByte(p)
      const mapped = remap[oldVal] ?? oldVal
      if (mapped !== oldVal) working.writeByte(p, mapped)
    }
    const remappedOffCanvas = cel.offCanvasPixels?.map((pixel) => ({
      x: pixel.x,
      y: pixel.y,
      value: remap[pixel.value] ?? pixel.value,
    }))
    nextDoc = setCelBuffer(nextDoc, cel.id, commitWorkingBuffer(working), {
      offsetX: cel.offsetX,
      offsetY: cel.offsetY,
      offCanvasPixels: remappedOffCanvas,
    })
  }
  return nextDoc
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

  const layout =
    document.palette.arrangement === 'anywhere'
      ? {
          arrangement: 'anywhere' as const,
          columns: clampPaletteColumns(document.palette.columns),
          layoutSlots: syncPaletteLayoutSlots(colors, document.palette.layoutSlots),
        }
      : {
          ...(document.palette.arrangement !== undefined
            ? { arrangement: document.palette.arrangement }
            : {}),
          ...(document.palette.columns !== undefined
            ? { columns: clampPaletteColumns(document.palette.columns) }
            : {}),
        }

  const nextPalette = createPalette(document.palette.id, colors, document.palette.indexed, layout)
  return remapDocumentIndexedCelsForPaletteOrder(
    document,
    document.palette.colors,
    colors,
    nextPalette,
  )
}

export interface ApplyPalettePlacementOptions {
  readonly arrangement: PaletteArrangement
  readonly columns?: number | undefined
  readonly layoutSlots?: readonly (string | null)[] | undefined
}

/** Apply Packed vs Anywhere palette color placement, keeping indexed8 pixel references safe. */
export function applyPalettePlacementToDocument(
  document: ProjectDocument,
  options: ApplyPalettePlacementOptions,
): ProjectDocument {
  const arrangement = resolvePaletteArrangement(options.arrangement)
  const columns = clampPaletteColumns(options.columns ?? document.palette.columns)
  if (arrangement === 'packed') {
    const nextPalette = createPalette(
      document.palette.id,
      document.palette.colors,
      document.palette.indexed,
      { arrangement: 'packed', columns },
    )
    return { ...document, palette: nextPalette }
  }

  const syncedSlots = syncPaletteLayoutSlots(
    document.palette.colors,
    options.layoutSlots ?? document.palette.layoutSlots,
  )

  // Reorder palette.colors[1..N] to match visual non-null board order (keeping index 0 intact for indexed8).
  const baseColor = document.palette.colors[0]
  const visualTailColors: string[] = []
  const placedTail = new Set<string>()
  const baseLower = baseColor?.toLowerCase() ?? ''
  const allowedLower = new Set(document.palette.colors.map((c) => c.toLowerCase()))

  for (const slot of syncedSlots) {
    if (slot === null) continue
    const lower = slot.toLowerCase()
    if (lower === baseLower || !allowedLower.has(lower) || placedTail.has(lower)) continue
    placedTail.add(lower)
    visualTailColors.push(lower)
  }
  for (let i = 1; i < document.palette.colors.length; i += 1) {
    const lower = document.palette.colors[i]!.toLowerCase()
    if (!placedTail.has(lower)) {
      placedTail.add(lower)
      visualTailColors.push(lower)
    }
  }

  const nextColors =
    baseColor !== undefined ? [baseColor.toLowerCase(), ...visualTailColors] : visualTailColors

  const nextPalette = createPalette(
    document.palette.id,
    nextColors,
    document.palette.indexed,
    {
      arrangement: 'anywhere',
      columns,
      layoutSlots: syncedSlots,
    },
  )

  return remapDocumentIndexedCelsForPaletteOrder(
    document,
    document.palette.colors,
    nextColors,
    nextPalette,
  )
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
  mode: 'hue' | 'luminance' | 'chroma',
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
    if (mode === 'chroma') {
      const ca = Math.max(ra.r, ra.g, ra.b) - Math.min(ra.r, ra.g, ra.b)
      const cb = Math.max(rb.r, rb.g, rb.b) - Math.min(rb.r, rb.g, rb.b)
      if (cb !== ca) return cb - ca
      return rgbToHsv(ra.r, ra.g, ra.b).h - rgbToHsv(rb.r, rb.g, rb.b).h
    }
    const ha = rgbToHsv(ra.r, ra.g, ra.b)
    const hb = rgbToHsv(rb.r, rb.g, rb.b)
    if (ha.h !== hb.h) return ha.h - hb.h
    return ha.v - hb.v
  })
  return paper !== undefined ? [paper, ...sorted] : sorted
}

export function computeLayerContentBounds(
  doc: ProjectDocument,
  layerId: Id,
  frameId: Id = doc.activeFrameId,
): SelectionRect | null {
  const layer = doc.layers[layerId]
  if (layer === undefined) return null
  if (layer.kind === 'group') {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const childId of layer.children) {
      const b = computeLayerContentBounds(doc, childId, frameId)
      if (b !== null) {
        minX = Math.min(minX, b.x)
        minY = Math.min(minY, b.y)
        maxX = Math.max(maxX, b.x + b.width - 1)
        maxY = Math.max(maxY, b.y + b.height - 1)
      }
    }
    if (!Number.isFinite(minX)) return null
    return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
  }
  const cel = findCel(doc, layerId, frameId)
  if (cel === null) return null
  const { width, height } = doc.canvas
  const policy = transparencyPolicyFor(doc, layerId)
  const rgba = renderCelToRgbaBytes(cel, width, height, doc.palette, policy)
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const off = (y * width + x) * 4
      if ((rgba[off + 3] ?? 0) === 0) continue
      if (policy.mode === 'paper-index-0' && rgba[off] === 255 && rgba[off + 1] === 255 && rgba[off + 2] === 255) {
        continue
      }
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  if (maxX < minX || maxY < minY) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

/** P2-5: Cross-layer content boundary snap for Move tool (aligns edges & centers within threshold). */
export function findCrossLayerSnapDelta(
  doc: ProjectDocument,
  excludeLayerIds: ReadonlySet<Id>,
  movingBounds: SelectionRect,
  threshold = 2,
): Point {
  const baseId = doc.rootLayerIds[0]
  const mLeft = movingBounds.x
  const mRight = movingBounds.x + movingBounds.width
  const mCx = movingBounds.x + movingBounds.width / 2
  const mTop = movingBounds.y
  const mBottom = movingBounds.y + movingBounds.height
  const mCy = movingBounds.y + movingBounds.height / 2

  let bestDx = 0
  let bestDy = 0
  let bestDistX = threshold + 1e-6
  let bestDistY = threshold + 1e-6

  for (const layerId of getAllLayerIdsBottomToTop(doc)) {
    if (layerId === baseId || excludeLayerIds.has(layerId)) continue
    const layer = doc.layers[layerId]
    if (layer === undefined || layer.kind === 'group' || !isLayerEffectivelyVisible(doc, layerId)) {
      continue
    }
    const b = computeLayerContentBounds(doc, layerId, doc.activeFrameId)
    if (b === null) continue
    const tXs = [b.x, b.x + b.width, b.x + b.width / 2]
    const sXs = [mLeft, mRight, mCx]
    for (const sx of sXs) {
      for (const tx of tXs) {
        const d = Math.abs(tx - sx)
        if (d <= bestDistX) {
          bestDistX = d
          bestDx = Math.round(tx - sx)
        }
      }
    }
    const tYs = [b.y, b.y + b.height, b.y + b.height / 2]
    const sYs = [mTop, mBottom, mCy]
    for (const sy of sYs) {
      for (const ty of tYs) {
        const d = Math.abs(ty - sy)
        if (d <= bestDistY) {
          bestDistY = d
          bestDy = Math.round(ty - sy)
        }
      }
    }
  }
  return { x: bestDx, y: bestDy }
}

/** Move multiple layers and/or frames cleanly in one undoable batch. */
export function moveDocumentCelsBy(
  doc: ProjectDocument,
  layerIds: readonly Id[],
  frameIds: readonly Id[],
  dx: number,
  dy: number,
): ProjectDocument {
  const rx = Math.round(dx)
  const ry = Math.round(dy)
  if (rx === 0 && ry === 0) return doc
  let next = doc
  const handled = new Set<Id>()
  for (const layerId of layerIds) {
    for (const frameId of frameIds) {
      const cel = findCel(next, layerId, frameId)
      if (cel === null || handled.has(cel.id)) continue
      const groupIds = getConnectedLinkedCelIds(next, cel.id)
      groupIds.forEach((id) => handled.add(id))
      next = moveCelBy(next, cel.id, rx, ry)
    }
  }
  return next
}

// ============================================================================
// P1-3 Color Mode Conversion & Diagnostics + P0-7 Guide Snapping
// ============================================================================

export function countUniqueColorsInDocument(doc: ProjectDocument): number {
  const unique = new Set<string>()
  for (const cel of Object.values(doc.cels)) {
    const isBase = doc.rootLayerIds[0] === cel.layerId
    if (cel.buffer.kind === 'indexed8') {
      for (let i = 0; i < cel.buffer.data.length; i += 1) {
        const idx = cel.buffer.data.byteAt(i)
        if (!isBase && idx === 0) continue
        const hex = (doc.palette.colors[idx] ?? '#000000').toLowerCase()
        unique.add(hex)
      }
      continue
    }
    const count = Math.floor(cel.buffer.data.length / 4)
    for (let i = 0; i < count; i += 1) {
      const off = i * 4
      const a = cel.buffer.data.byteAt(off + 3)
      if (a === 0) continue
      const r = cel.buffer.data.byteAt(off)
      const g = cel.buffer.data.byteAt(off + 1)
      const b = cel.buffer.data.byteAt(off + 2)
      unique.add(`${rgbToHex(r, g, b)}@${a}`)
    }
  }
  return unique.size
}

export function convertDocumentColorMode(
  doc: ProjectDocument,
  targetMode: PixelColorMode,
): ProjectDocument {
  if (doc.colorMode === targetMode) return doc
  const nextCels: Record<Id, PixelBuffer> = {}
  const nextOffCanvas: Record<Id, readonly OffCanvasPixel[]> = {}
  let nextPalette = doc.palette

  if (targetMode === 'rgba8') {
    for (const [celId, cel] of Object.entries(doc.cels)) {
      if (cel.buffer.kind === 'rgba8') {
        nextCels[celId] = cel.buffer
        if (cel.offCanvasPixels !== undefined) nextOffCanvas[celId] = cel.offCanvasPixels
        continue
      }
      const policy = transparencyPolicyFor(doc, cel.layerId)
      const converted = convertIndexed8ToRgba8(cel.buffer, doc.palette, policy)
      nextCels[celId] = converted
      if (cel.offCanvasPixels !== undefined) {
        nextOffCanvas[celId] = cel.offCanvasPixels.map((px) => {
          if (px.value === 0 && policy.mode === 'empty-index-0') {
            return { x: px.x, y: px.y, value: 0 }
          }
          const rgb = hexToRgb(doc.palette.colors[px.value] ?? '#000000')
          return { x: px.x, y: px.y, value: packRgbaU32(rgb.r, rgb.g, rgb.b, 255) }
        })
      }
    }
    return applyDocumentColorMode(doc, {
      colorMode: 'rgba8',
      palette: nextPalette,
      cels: nextCels,
      offCanvasPixels: nextOffCanvas,
    })
  }

  // Converting RGBA8 -> Indexed8: gather unique opaque colors into palette (up to 256)
  const paletteColors: string[] = [doc.palette.colors[0] ?? '#ffffff']
  const colorToIndex = new Map<string, number>([[paletteColors[0]!.toLowerCase(), 0]])
  for (const hex of doc.palette.colors.slice(1)) {
    const low = hex.toLowerCase()
    if (!colorToIndex.has(low) && paletteColors.length < 256) {
      colorToIndex.set(low, paletteColors.length)
      paletteColors.push(low)
    }
  }

  for (const cel of Object.values(doc.cels)) {
    if (cel.buffer.kind !== 'rgba8') continue
    const count = Math.floor(cel.buffer.data.length / 4)
    for (let i = 0; i < count && paletteColors.length < 256; i += 1) {
      const off = i * 4
      const a = cel.buffer.data.byteAt(off + 3)
      if (a < 128) continue
      const hex = rgbToHex(
        cel.buffer.data.byteAt(off),
        cel.buffer.data.byteAt(off + 1),
        cel.buffer.data.byteAt(off + 2),
      )
      if (!colorToIndex.has(hex)) {
        colorToIndex.set(hex, paletteColors.length)
        paletteColors.push(hex)
      }
    }
  }
  nextPalette = createPalette(doc.palette.id, paletteColors, true)

  for (const [celId, cel] of Object.entries(doc.cels)) {
    if (cel.buffer.kind === 'indexed8') {
      nextCels[celId] = cel.buffer
      if (cel.offCanvasPixels !== undefined) nextOffCanvas[celId] = cel.offCanvasPixels
      continue
    }
    const pixelCount = cel.buffer.width * cel.buffer.height
    const idxBytes = new Uint8Array(pixelCount)
    for (let i = 0; i < pixelCount; i += 1) {
      const off = i * 4
      const a = cel.buffer.data.byteAt(off + 3)
      if (a < 128) continue
      const r = cel.buffer.data.byteAt(off)
      const g = cel.buffer.data.byteAt(off + 1)
      const b = cel.buffer.data.byteAt(off + 2)
      const hex = rgbToHex(r, g, b)
      const exact = colorToIndex.get(hex)
      idxBytes[i] = exact !== undefined ? exact : nearestPaletteIndexForRgb(nextPalette, r, g, b)
    }
    nextCels[celId] = createPixelBufferFromBytes(
      'indexed8',
      cel.buffer.width,
      cel.buffer.height,
      nextPalette.id,
      idxBytes,
    )
    if (cel.offCanvasPixels !== undefined) {
      nextOffCanvas[celId] = cel.offCanvasPixels.map((px) => {
        const c = unpackRgbaU32(px.value)
        if (c.a < 128) return { x: px.x, y: px.y, value: 0 }
        const hex = rgbToHex(c.r, c.g, c.b)
        const exact = colorToIndex.get(hex)
        return {
          x: px.x,
          y: px.y,
          value: exact !== undefined ? exact : nearestPaletteIndexForRgb(nextPalette, c.r, c.g, c.b),
        }
      })
    }
  }
  return applyDocumentColorMode(doc, {
    colorMode: 'indexed8',
    palette: nextPalette,
    cels: nextCels,
    offCanvasPixels: nextOffCanvas,
  })
}

export interface GuideSnapContext {
  readonly snapEnabled: boolean
  readonly guides: readonly { readonly orientation: 'horizontal' | 'vertical'; readonly position: number }[]
  readonly customGrid?: {
    readonly enabled: boolean
    readonly width: number
    readonly height: number
    readonly offsetX: number
    readonly offsetY: number
  } | null
  readonly isometricGrid?: { readonly enabled: boolean; readonly size: number } | null
  readonly gridConfig?: GridConfig | null
  readonly gridSnapThreshold?: number
  readonly perspectiveGuides?: {
    readonly enabled: boolean
    readonly lineCount: number
    readonly points: readonly { readonly x: number; readonly y: number }[]
    readonly horizonY?: number
    readonly showHorizon?: boolean
    readonly snapEnabled?: boolean
  } | null
  readonly canvasHeight: number
  readonly threshold?: number
  readonly pixelSnap?: boolean
}

/**
 * Unified snapping onto Guide Lines (H/V), Unified Grid System (Square, Iso, Hex, Diamond, Dot, Triangular, Custom),
 * legacy grid descriptors, Perspective horizon & rays, and 1x1 document pixel grid.
 */
const perspectiveRayVectorCache = new Map<number, Float64Array>()

function getPerspectiveRayVectors(count: number): Float64Array {
  let cached = perspectiveRayVectorCache.get(count)
  if (cached === undefined) {
    cached = new Float64Array(count * 2)
    for (let i = 0; i < count; i += 1) {
      const theta = (i * Math.PI * 2) / count
      cached[i * 2] = Math.cos(theta)
      cached[i * 2 + 1] = Math.sin(theta)
    }
    perspectiveRayVectorCache.set(count, cached)
  }
  return cached
}

export function snapPointToActiveGuides(pt: Point, ctx: GuideSnapContext): Point {
  const unifiedActive = Boolean(ctx.gridConfig?.snapEnabled)
  const perspActive = Boolean(ctx.perspectiveGuides?.enabled && ctx.perspectiveGuides?.snapEnabled)
  if (!ctx.snapEnabled && !unifiedActive && !perspActive) {
    if (ctx.pixelSnap) {
      return snapPointToPixelGrid(pt)
    }
    return pt
  }
  const threshold = ctx.threshold ?? 2
  let snappedX = pt.x
  let snappedY = pt.y
  let bestGuideXDist = threshold + 1e-6
  let bestGuideYDist = threshold + 1e-6

  if (ctx.snapEnabled) {
    for (const guide of ctx.guides) {
      if (guide.orientation === 'vertical') {
        const dist = Math.abs(pt.x - guide.position)
        if (dist <= bestGuideXDist) {
          bestGuideXDist = dist
          snappedX = guide.position
        }
      } else {
        const dist = Math.abs(pt.y - guide.position)
        if (dist <= bestGuideYDist) {
          bestGuideYDist = dist
          snappedY = guide.position
        }
      }
    }

    if (
      ctx.gridConfig === undefined &&
      ctx.customGrid?.enabled &&
      ctx.customGrid.width > 0 &&
      ctx.customGrid.height > 0
    ) {
      const gw = Math.max(1, Math.round(ctx.customGrid.width))
      const gh = Math.max(1, Math.round(ctx.customGrid.height))
      const ox = ((Math.round(ctx.customGrid.offsetX) % gw) + gw) % gw
      const oy = ((Math.round(ctx.customGrid.offsetY) % gh) + gh) % gh
      const nearestGridX = Math.round((pt.x - ox) / gw) * gw + ox
      const nearestGridY = Math.round((pt.y - oy) / gh) * gh + oy
      const distX = Math.abs(pt.x - nearestGridX)
      const distY = Math.abs(pt.y - nearestGridY)
      if (distX <= bestGuideXDist) {
        bestGuideXDist = distX
        snappedX = nearestGridX
      }
      if (distY <= bestGuideYDist) {
        bestGuideYDist = distY
        snappedY = nearestGridY
      }
    }
  }

  let bestCandidate: Point = { x: snappedX, y: snappedY }
  let bestCandidateDist = Math.hypot(bestCandidate.x - pt.x, bestCandidate.y - pt.y)
  const hasOrthogonalSnap =
    ctx.snapEnabled && (bestGuideXDist <= threshold || bestGuideYDist <= threshold)

  if (ctx.gridConfig !== undefined && ctx.gridConfig !== null && ctx.gridConfig.snapEnabled) {
    const res = snapPointToUnifiedGrid(pt, ctx.gridConfig, {
      ...(ctx.gridSnapThreshold !== undefined ? { threshold: ctx.gridSnapThreshold } : {}),
      roundToPixel: true,
    })
    if (res.snapped) {
      const dist = Math.hypot(res.point.x - pt.x, res.point.y - pt.y)
      if (!hasOrthogonalSnap || dist < bestCandidateDist) {
        bestCandidateDist = dist
        bestCandidate = res.point
      }
    }
  } else if (
    ctx.snapEnabled &&
    ctx.gridConfig === undefined &&
    ctx.isometricGrid?.enabled &&
    ctx.isometricGrid.size > 0
  ) {
    // Legacy isometric snapping fallback for callers without gridConfig
    const step = Math.max(4, Math.round(ctx.isometricGrid.size))
    const c0Exact = pt.x - 2 * pt.y
    const c1Exact = pt.x + 2 * (pt.y - ctx.canvasHeight)
    const c0Candidates = [Math.floor(c0Exact / step) * step, Math.ceil(c0Exact / step) * step]
    const c1Candidates = [Math.floor(c1Exact / step) * step, Math.ceil(c1Exact / step) * step]

    for (const c0 of c0Candidates) {
      for (const c1 of c1Candidates) {
        const vx = Math.round(0.5 * (c0 + c1) + ctx.canvasHeight)
        const vy = Math.round(0.5 * (vx - c0))
        const dist = Math.hypot(vx - pt.x, vy - pt.y)
        if (dist <= threshold * 1.5 && (!hasOrthogonalSnap || dist < bestCandidateDist)) {
          bestCandidateDist = dist
          bestCandidate = { x: vx, y: vy }
        }
      }
    }

    for (const c0 of c0Candidates) {
      const signed = (pt.x - c0 - 2 * pt.y) / 5
      const projX = Math.round(pt.x - signed)
      const projY = Math.round(pt.y + 2 * signed)
      const dist = Math.hypot(projX - pt.x, projY - pt.y)
      if (dist <= threshold && (!hasOrthogonalSnap || dist < bestCandidateDist)) {
        bestCandidateDist = dist
        bestCandidate = { x: projX, y: projY }
      }
    }
    for (const c1 of c1Candidates) {
      const signed = (pt.x - c1 + 2 * (pt.y - ctx.canvasHeight)) / 5
      const projX = Math.round(pt.x - signed)
      const projY = Math.round(pt.y - 2 * signed)
      const dist = Math.hypot(projX - pt.x, projY - pt.y)
      if (dist <= threshold && (!hasOrthogonalSnap || dist < bestCandidateDist)) {
        bestCandidateDist = dist
        bestCandidate = { x: projX, y: projY }
      }
    }
  }

  if (perspActive && ctx.perspectiveGuides) {
    if (ctx.perspectiveGuides.horizonY !== undefined && ctx.perspectiveGuides.showHorizon !== false) {
      const distY = Math.abs(pt.y - ctx.perspectiveGuides.horizonY)
      if (distY <= threshold) {
        const candidate: Point = { x: bestCandidate.x, y: ctx.perspectiveGuides.horizonY }
        const dist = Math.hypot(candidate.x - pt.x, candidate.y - pt.y)
        if (!hasOrthogonalSnap || dist <= bestCandidateDist) {
          bestCandidateDist = dist
          bestCandidate = candidate
        }
      }
    }
    if (ctx.perspectiveGuides.points.length > 0) {
      const count = Math.max(4, Math.min(36, Math.round(ctx.perspectiveGuides.lineCount)))
      const rayVecs = getPerspectiveRayVectors(count)
      for (const vp of ctx.perspectiveGuides.points) {
        const dx = pt.x - vp.x
        const dy = pt.y - vp.y
        const r = Math.hypot(dx, dy)
        if (r < 0.5) continue
        for (let i = 0; i < count; i += 1) {
          const ux = rayVecs[i * 2]!
          const uy = rayVecs[i * 2 + 1]!
          const dot = dx * ux + dy * uy
          if (dot <= 0) continue
          const projX = Math.round(vp.x + ux * dot)
          const projY = Math.round(vp.y + uy * dot)
          const dist = Math.hypot(projX - pt.x, projY - pt.y)
          if (dist <= threshold && (!hasOrthogonalSnap || dist < bestCandidateDist)) {
            bestCandidateDist = dist
            bestCandidate = { x: projX, y: projY }
          }
        }
      }
    }
  }

  if (ctx.pixelSnap && !unifiedActive) {
    return snapPointToPixelGrid(bestCandidate)
  }

  return bestCandidate
}
