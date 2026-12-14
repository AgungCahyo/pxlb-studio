import {
  resizeDocument,
  type Palette,
  type ProjectDocument,
} from '@pxlb/document'
import {
  readRgbaPixel,
  type RgbaColor,
  type WorkingPixelBuffer,
} from '@pxlb/engine'
import { hexToRgb } from '../colorUtils'

export type SelectionShapeType =
  | 'box'
  | 'ellipse'
  | 'lasso'
  | 'polygon'
  | 'wand'
  | 'color-range'

export type SelectionCombineMode = 'replace' | 'add' | 'subtract' | 'intersect' | 'xor'

export type SamplingMode = 'current-layer' | 'all-layers' | 'specific-layer'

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

export interface ColorRangeSelectionOptions {
  readonly tolerance: number
  readonly alphaSensitivity: number
  readonly contiguous: boolean
  readonly samplingMode: SamplingMode
  readonly samplingLayerId?: string | null
  readonly diagonal?: boolean
  readonly sampledHex?: string | null
  readonly sampledAlpha?: number
}

function packRgba(r: number, g: number, b: number, a: number): number {
  return (((r & 0xff) << 24) | ((g & 0xff) << 16) | ((b & 0xff) << 8) | (a & 0xff)) >>> 0
}

function unpackRgba(value: number): RgbaColor {
  return {
    r: (value >>> 24) & 0xff,
    g: (value >>> 16) & 0xff,
    b: (value >>> 8) & 0xff,
    a: value & 0xff,
  }
}

function readWorkingValue(working: WorkingPixelBuffer, pixelIndex: number): number {
  if (working.kind === 'indexed8') return working.readByte(pixelIndex)
  const c = readRgbaPixel(working, pixelIndex)
  return packRgba(c.r, c.g, c.b, c.a)
}

function bresenhamSegment(from: Point, to: Point): Point[] {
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

function filledRectPoints(from: Point, to: Point): Point[] {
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

/**
 * Pixel-center scanline polygon rasterizer (even-odd winding rule).
 * Evaluates crossings at half-integer pixel centers `y + 0.5` against
 * pixel-centered vertices `(p.x + 0.5, p.y + 0.5)` so horizontal edges and
 * self-intersecting loops fill symmetrically without vertex-parity glitches.
 */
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
    const scanY = y + 0.5
    const nodes: number[] = []
    let j = polygon.length - 1
    for (let i = 0; i < polygon.length; i += 1) {
      const pi = polygon[i]!
      const pj = polygon[j]!
      const ay = pi.y + 0.5
      const by = pj.y + 0.5
      if ((ay <= scanY && by > scanY) || (by <= scanY && ay > scanY)) {
        const ax = pi.x + 0.5
        const bx = pj.x + 0.5
        nodes.push(ax + ((scanY - ay) / (by - ay)) * (bx - ax))
      }
      j = i
    }
    nodes.sort((a, b) => a - b)
    for (let i = 0; i < nodes.length - 1; i += 2) {
      const xStart = Math.round(nodes[i]! - 0.5)
      const xEnd = Math.round(nodes[i + 1]! - 0.5)
      for (let x = xStart; x <= xEnd; x += 1) {
        result.push({ x, y })
      }
    }
  }
  return result
}

/**
 * Symmetric pixel-art ellipse points (outline or filled) within bounding box `[from..to]`.
 * Uses exact `<= 1.0` radius check and tunes 3px spans cleanly to avoid square corners at small sizes.
 */
export function ellipsePoints(from: Point, to: Point, filled: boolean): Point[] {
  const x0 = Math.min(from.x, to.x)
  const y0 = Math.min(from.y, to.y)
  const x1 = Math.max(from.x, to.x)
  const y1 = Math.max(from.y, to.y)

  if (x0 === x1 || y0 === y1) return filledRectPoints(from, to)

  const rw = x1 - x0 + 1
  const rh = y1 - y0 + 1
  const centerX = x0 + rw / 2
  const centerY = y0 + rh / 2
  const rx = rw === 3 ? 1.25 : Math.max(0.5, rw / 2)
  const ry = rh === 3 ? 1.25 : Math.max(0.5, rh / 2)

  const inside = new Uint8Array(rw * rh)
  const points: Point[] = []
  for (let y = y0; y <= y1; y += 1) {
    const dy = (y + 0.5 - centerY) / ry
    const dySq = dy * dy
    for (let x = x0; x <= x1; x += 1) {
      const dx = (x + 0.5 - centerX) / rx
      if (dx * dx + dySq <= 1.0) {
        inside[(y - y0) * rw + (x - x0)] = 1
        if (filled) points.push({ x, y })
      }
    }
  }

  if (filled) return points

  for (let ly = 0; ly < rh; ly += 1) {
    for (let lx = 0; lx < rw; lx += 1) {
      if (inside[ly * rw + lx] !== 1) continue
      const isEdge =
        lx === 0 ||
        lx === rw - 1 ||
        ly === 0 ||
        ly === rh - 1 ||
        inside[ly * rw + (lx - 1)] === 0 ||
        inside[ly * rw + (lx + 1)] === 0 ||
        inside[(ly - 1) * rw + lx] === 0 ||
        inside[(ly + 1) * rw + lx] === 0
      if (isEdge) {
        points.push({ x: x0 + lx, y: y0 + ly })
      }
    }
  }
  return points
}

export function normalizeSelectionRect(
  from: Point,
  to: Point,
  width: number,
  height: number,
): SelectionRect {
  const x0 = Math.max(0, Math.min(width - 1, Math.min(from.x, to.x)))
  const y0 = Math.max(0, Math.min(height - 1, Math.min(from.y, to.y)))
  const x1 = Math.max(0, Math.min(width - 1, Math.max(from.x, to.x)))
  const y1 = Math.max(0, Math.min(height - 1, Math.max(from.y, to.y)))
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
}

/**
 * Constrain marquee endpoint by `Shift` (1:1 aspect ratio) and/or `Alt` (center-origin).
 */
export function resolveConstrainedMarqueeBounds(
  origin: Point,
  current: Point,
  squareRatio: boolean,
  centerOrigin: boolean,
): { readonly start: Point; readonly end: Point } {
  let dx = current.x - origin.x
  let dy = current.y - origin.y
  if (squareRatio) {
    const size = Math.max(Math.abs(dx), Math.abs(dy))
    dx = (dx < 0 ? -1 : 1) * size
    dy = (dy < 0 ? -1 : 1) * size
  }
  const end = { x: origin.x + dx, y: origin.y + dy }
  if (!centerOrigin) {
    return { start: origin, end }
  }
  return {
    start: { x: origin.x - dx, y: origin.y - dy },
    end,
  }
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
    const rowOff = y * docWidth
    for (let x = 0; x < docWidth; x += 1) {
      if (mask[rowOff + x] === 1) {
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
  if (points.length === 0 || docWidth <= 0 || docHeight <= 0) return null
  const mask = new Uint8Array(docWidth * docHeight)
  let any = false
  if (shapeType === 'box') {
    const a = points[0]!
    const b = points[points.length - 1]!
    // Reject drags completely outside the canvas on the same side
    if (
      (a.x < 0 && b.x < 0) ||
      (a.x >= docWidth && b.x >= docWidth) ||
      (a.y < 0 && b.y < 0) ||
      (a.y >= docHeight && b.y >= docHeight)
    ) {
      return null
    }
    const rect = normalizeSelectionRect(a, b, docWidth, docHeight)
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      for (let x = rect.x; x < rect.x + rect.width; x += 1) {
        mask[y * docWidth + x] = 1
        any = true
      }
    }
    return any ? mask : null
  }
  if (shapeType === 'ellipse') {
    const a = points[0]!
    const b = points[points.length - 1]!
    if (
      (a.x < 0 && b.x < 0) ||
      (a.x >= docWidth && b.x >= docWidth) ||
      (a.y < 0 && b.y < 0) ||
      (a.y >= docHeight && b.y >= docHeight)
    ) {
      return null
    }
    const pts = ellipsePoints(a, b, true)
    for (const p of pts) {
      if (p.x >= 0 && p.y >= 0 && p.x < docWidth && p.y < docHeight) {
        mask[p.y * docWidth + p.x] = 1
        any = true
      }
    }
    return any ? mask : null
  }
  if (points.length === 1) {
    const p = points[0]!
    if (p.x >= 0 && p.y >= 0 && p.x < docWidth && p.y < docHeight) {
      mask[p.y * docWidth + p.x] = 1
      return mask
    }
    return null
  }
  if (points.length === 2) {
    for (const p of bresenhamSegment(points[0]!, points[1]!)) {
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
    for (const edgePt of bresenhamSegment(a, b)) {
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

function scanlineFloodFillMask(
  width: number,
  height: number,
  startX: number,
  startY: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  diagonal: boolean,
  matches: (offset: number) => boolean,
): Uint8Array | null {
  const startOff = startY * width + startX
  if (!matches(startOff)) return null

  const mask = new Uint8Array(width * height)
  let count = 0
  let cap = 2048
  let stack = new Int32Array(cap)
  let sp = 0

  const pushPt = (x: number, y: number): void => {
    if (sp + 2 > cap) {
      cap *= 2
      const next = new Int32Array(cap)
      next.set(stack)
      stack = next
    }
    stack[sp++] = x
    stack[sp++] = y
  }

  pushPt(startX, startY)

  while (sp > 0) {
    const y = stack[--sp]!
    const seedX = stack[--sp]!
    const rowBase = y * width
    if (mask[rowBase + seedX] === 1 || !matches(rowBase + seedX)) continue

    let lx = seedX
    while (lx > minX && mask[rowBase + (lx - 1)] === 0 && matches(rowBase + (lx - 1))) {
      lx -= 1
    }
    let rx = seedX
    while (rx < maxX && mask[rowBase + (rx + 1)] === 0 && matches(rowBase + (rx + 1))) {
      rx += 1
    }

    for (let x = lx; x <= rx; x += 1) {
      mask[rowBase + x] = 1
      count += 1
    }

    const scanMinX = diagonal ? Math.max(minX, lx - 1) : lx
    const scanMaxX = diagonal ? Math.min(maxX, rx + 1) : rx
    for (let dir = -1; dir <= 1; dir += 2) {
      const ny = y + dir
      if (ny < minY || ny > maxY) continue
      const nRow = ny * width
      let inSpan = false
      for (let x = scanMinX; x <= scanMaxX; x += 1) {
        const off = nRow + x
        const hit = mask[off] === 0 && matches(off)
        if (hit && !inSpan) {
          pushPt(x, ny)
          inSpan = true
        } else if (!hit) {
          inSpan = false
        }
      }
    }
  }

  return count > 0 ? mask : null
}

/**
 * Scanline span flood fill / global match on a WorkingPixelBuffer (indexed8 or rgba8).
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
  const targetVal = readWorkingValue(working, startOffset)
  const targetRgba = isRgba
    ? unpackRgba(targetVal)
    : { ...hexToRgb(palette.colors[targetVal] ?? '#000000'), a: targetVal === 0 ? 0 : 255 }
  const maxDistSq = tolerance * tolerance * (isRgba ? 4 : 3)

  const tileOriginX = tileWrap
    ? Math.floor(startX / Math.max(1, tileWrap.tileWidth)) * Math.max(1, tileWrap.tileWidth)
    : 0
  const tileOriginY = tileWrap
    ? Math.floor(startY / Math.max(1, tileWrap.tileHeight)) * Math.max(1, tileWrap.tileHeight)
    : 0
  const tileEndX = tileWrap ? Math.min(width, tileOriginX + Math.max(1, tileWrap.tileWidth)) : width
  const tileEndY = tileWrap ? Math.min(height, tileOriginY + Math.max(1, tileWrap.tileHeight)) : height

  const matches = (offset: number): boolean => {
    if (selectionMask !== null && selectionMask !== undefined && selectionMask[offset] === 0) {
      return false
    }
    const val = readWorkingValue(working, offset)
    if (tolerance <= 0) {
      if (isRgba) {
        const c = unpackRgba(val)
        if (targetRgba.a === 0 && c.a === 0) return true
      }
      return val === targetVal
    }
    if (val === targetVal) return true
    if (isRgba) {
      const c = unpackRgba(val)
      if (targetRgba.a === 0 && c.a === 0) return true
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

  if (!contiguous) {
    const mask = new Uint8Array(width * height)
    let count = 0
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
  return scanlineFloodFillMask(width, height, startX, startY, minX, minY, maxX, maxY, diagonal, matches)
}

/**
 * Scanline span flood fill / global match by sampling an RGBA8 buffer
 * (e.g. flattened composite for `'all-layers'` or a single materialized layer for `'specific-layer'`).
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

  const tileOriginX = tileWrap
    ? Math.floor(startX / Math.max(1, tileWrap.tileWidth)) * Math.max(1, tileWrap.tileWidth)
    : 0
  const tileOriginY = tileWrap
    ? Math.floor(startY / Math.max(1, tileWrap.tileHeight)) * Math.max(1, tileWrap.tileHeight)
    : 0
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
    if (tolerance <= 0) {
      if (ta === 0 && a === 0) return true
      return r === tr && g === tg && b === tb && a === ta
    }
    if (ta === 0 && a === 0) return true
    const dr = r - tr
    const dg = g - tg
    const db = b - tb
    const da = a - ta
    return dr * dr + dg * dg + db * db + da * da <= maxDistSq
  }

  if (!contiguous) {
    const mask = new Uint8Array(width * height)
    let count = 0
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
  return scanlineFloodFillMask(width, height, startX, startY, minX, minY, maxX, maxY, diagonal, matches)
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
  diagonal = false,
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
      null,
      diagonal,
    )
  }
  return computeFillRegionMask(
    working,
    startX,
    startY,
    docWidth,
    docHeight,
    palette,
    contiguous,
    tolerance,
    null,
    diagonal,
  )
}

/**
 * Select all pixels matching a target RGBA color across an RGBA8 buffer with configurable
 * color tolerance, alpha sensitivity (0..100%), and optional contiguous flood mode.
 */
export function createColorRangeMaskFromRgba(input: {
  readonly rgba: Uint8ClampedArray
  readonly width: number
  readonly height: number
  readonly targetRgba: RgbaColor
  readonly tolerance: number
  readonly alphaSensitivity: number
  readonly contiguous?: boolean
  readonly startPoint?: Point | null
  readonly diagonal?: boolean
  readonly selectionMask?: Uint8Array | null
}): Uint8Array | null {
  const {
    rgba,
    width,
    height,
    targetRgba,
    tolerance,
    alphaSensitivity,
    contiguous = false,
    startPoint = null,
    diagonal = false,
    selectionMask = null,
  } = input
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) return null
  const tol = Math.max(0, Math.min(255, tolerance))
  const alphaWeight = Math.max(0, Math.min(1, alphaSensitivity / 100))
  const maxDistSq = tol * tol * (3 + alphaWeight * alphaWeight)
  const tr = targetRgba.r
  const tg = targetRgba.g
  const tb = targetRgba.b
  const ta = targetRgba.a

  const matches = (offset: number): boolean => {
    if (selectionMask !== null && selectionMask[offset] === 0) return false
    const idx = offset * 4
    const r = rgba[idx] ?? 0
    const g = rgba[idx + 1] ?? 0
    const b = rgba[idx + 2] ?? 0
    const a = rgba[idx + 3] ?? 0

    if (ta === 0) {
      if (a === 0) return true
      if (tol <= 0) return false
      const effDa = a * Math.max(0.25, alphaWeight)
      return effDa <= tol
    }
    if (a === 0) {
      if (alphaWeight === 0 || tol <= 0) return false
    }
    if (tol <= 0) {
      if (alphaWeight === 0) {
        return r === tr && g === tg && b === tb && a > 0
      }
      return r === tr && g === tg && b === tb && a === ta
    }
    const dr = r - tr
    const dg = g - tg
    const db = b - tb
    const da = (a - ta) * alphaWeight
    return dr * dr + dg * dg + db * db + da * da <= maxDistSq
  }

  if (
    contiguous &&
    startPoint !== null &&
    startPoint.x >= 0 &&
    startPoint.y >= 0 &&
    startPoint.x < width &&
    startPoint.y < height
  ) {
    return scanlineFloodFillMask(
      width,
      height,
      startPoint.x,
      startPoint.y,
      0,
      0,
      width - 1,
      height - 1,
      diagonal,
      matches,
    )
  }

  const mask = new Uint8Array(width * height)
  let count = 0
  for (let i = 0; i < width * height; i += 1) {
    if (matches(i)) {
      mask[i] = 1
      count += 1
    }
  }
  return count > 0 ? mask : null
}

/**
 * Convert a WorkingPixelBuffer (materialized cel) directly to tightly packed RGBA8 bytes
 * respecting indexed transparency (`isEmptyZero`).
 */
export function workingBufferToRgbaBytes(
  working: WorkingPixelBuffer,
  palette: Palette,
  isBase: boolean,
): Uint8ClampedArray {
  const { width, height } = working
  const out = new Uint8ClampedArray(width * height * 4)
  if (working.kind === 'rgba8') {
    for (let i = 0; i < width * height; i += 1) {
      const c = readRgbaPixel(working, i)
      const o = i * 4
      out[o] = c.r
      out[o + 1] = c.g
      out[o + 2] = c.b
      out[o + 3] = c.a
    }
    return out
  }
  const cache = palette.colors.map((hex) => hexToRgb(hex))
  for (let i = 0; i < width * height; i += 1) {
    const idx = working.readByte(i)
    const o = i * 4
    if (idx === 0 && !isBase) {
      out[o] = 0
      out[o + 1] = 0
      out[o + 2] = 0
      out[o + 3] = 0
      continue
    }
    const rgb = cache[idx] ?? { r: 0, g: 0, b: 0 }
    out[o] = rgb.r
    out[o + 1] = rgb.g
    out[o + 2] = rgb.b
    out[o + 3] = 255
  }
  return out
}

/**
 * Expand (`deltaPx > 0`) or contract (`deltaPx < 0`) a binary selection mask by `|deltaPx|`
 * pixels using 8-connected Chebyshev BFS distance transform (`O(W * H)`).
 */
export function morphSelectionMask(
  mask: Uint8Array,
  width: number,
  height: number,
  deltaPx: number,
): Uint8Array | null {
  const steps = Math.round(deltaPx)
  if (steps === 0) return new Uint8Array(mask)
  const total = width * height
  if (total <= 0) return null

  const dist = new Int32Array(total)
  dist.fill(-1)
  const queue = new Int32Array(total * 2)
  let head = 0
  let tail = 0

  if (steps > 0) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const off = y * width + x
        if (mask[off] === 1) {
          dist[off] = 0
          queue[tail++] = x
          queue[tail++] = y
        }
      }
    }
    if (tail === 0) return null
    while (head < tail) {
      const cx = queue[head++]!
      const cy = queue[head++]!
      const d = dist[cy * width + cx]!
      if (d >= steps) continue
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = cy + dy
        if (ny < 0 || ny >= height) continue
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue
          const nx = cx + dx
          if (nx < 0 || nx >= width) continue
          const noff = ny * width + nx
          if (dist[noff] === -1) {
            dist[noff] = d + 1
            queue[tail++] = nx
            queue[tail++] = ny
          }
        }
      }
    }
    const next = new Uint8Array(total)
    for (let i = 0; i < total; i += 1) {
      if (dist[i]! >= 0 && dist[i]! <= steps) next[i] = 1
    }
    return next
  }

  // Contract: pixels adjacent to unselected space OR outside the canvas edge start at distance 1
  const radius = -steps
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const off = y * width + x
      if (mask[off] !== 1) {
        dist[off] = 0
        queue[tail++] = x
        queue[tail++] = y
        continue
      }
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        dist[off] = 1
        queue[tail++] = x
        queue[tail++] = y
      }
    }
  }
  while (head < tail) {
    const cx = queue[head++]!
    const cy = queue[head++]!
    const d = dist[cy * width + cx]!
    if (d >= radius) continue
    for (let dy = -1; dy <= 1; dy += 1) {
      const ny = cy + dy
      if (ny < 0 || ny >= height) continue
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue
        const nx = cx + dx
        if (nx < 0 || nx >= width) continue
        const noff = ny * width + nx
        if (dist[noff] === -1) {
          dist[noff] = d + 1
          queue[tail++] = nx
          queue[tail++] = ny
        }
      }
    }
  }
  const next = new Uint8Array(total)
  let count = 0
  for (let i = 0; i < total; i += 1) {
    if (mask[i] === 1 && (dist[i] === -1 || dist[i]! > radius)) {
      next[i] = 1
      count += 1
    }
  }
  return count > 0 ? next : null
}

export function morphEditorSelection(
  selection: EditorSelection | null,
  deltaPx: number,
): EditorSelection | null {
  if (selection === null) return null
  if (Math.round(deltaPx) === 0) return selection
  const morphed = morphSelectionMask(
    selection.mask,
    selection.docWidth,
    selection.docHeight,
    deltaPx,
  )
  return morphed !== null
    ? buildEditorSelectionFromMask(morphed, selection.docWidth, selection.docHeight)
    : null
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

export function flipEditorSelectionMask(
  existing: EditorSelection,
  direction: 'horizontal' | 'vertical',
): EditorSelection {
  const { rect, docWidth, docHeight, mask } = existing
  const next = new Uint8Array(mask)
  for (let y = 0; y < rect.height; y += 1) {
    const py = rect.y + y
    if (py < 0 || py >= docHeight) continue
    for (let x = 0; x < rect.width; x += 1) {
      const px = rect.x + x
      if (px < 0 || px >= docWidth) continue
      const sx = direction === 'horizontal' ? rect.width - 1 - x : x
      const sy = direction === 'vertical' ? rect.height - 1 - y : y
      const srcY = rect.y + sy
      const srcX = rect.x + sx
      next[py * docWidth + px] =
        srcX >= 0 && srcY >= 0 && srcX < docWidth && srcY < docHeight
          ? (mask[srcY * docWidth + srcX] ?? 0)
          : 0
    }
  }
  return buildEditorSelectionFromMask(next, docWidth, docHeight) ?? existing
}

export function rotateEditorSelectionMask90(existing: EditorSelection): EditorSelection {
  const { rect, docWidth, docHeight, mask } = existing
  const rw = rect.width
  const rh = rect.height
  if (rw <= 0 || rh <= 0) return existing
  const next = new Uint8Array(docWidth * docHeight)
  const offCoords: Point[] = []
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  // Clear original on-canvas region first
  for (let i = 0; i < docWidth * docHeight; i += 1) {
    if (mask[i] === 1) next[i] = 0
  }

  const cx = (rw - 1) / 2
  const cy = (rh - 1) / 2
  for (let y = 0; y < rh; y += 1) {
    const py = rect.y + y
    for (let x = 0; x < rw; x += 1) {
      const px = rect.x + x
      if (px < 0 || py < 0 || px >= docWidth || py >= docHeight) continue
      if (mask[py * docWidth + px] !== 1) continue
      const nx = Math.round(cx - (y - cy))
      const ny = Math.round(cy + (x - cx))
      const dx = rect.x + nx
      const dy = rect.y + ny
      if (dx < minX) minX = dx
      if (dy < minY) minY = dy
      if (dx > maxX) maxX = dx
      if (dy > maxY) maxY = dy
      if (dx >= 0 && dy >= 0 && dx < docWidth && dy < docHeight) {
        next[dy * docWidth + dx] = 1
      } else {
        offCoords.push({ x: dx, y: dy })
      }
    }
  }
  if (maxX < minX || maxY < minY) return existing
  return {
    rect: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
    mask: next,
    docWidth,
    docHeight,
    ...(offCoords.length > 0 ? { offCanvasCoords: offCoords } : {}),
  }
}

export function remapEditorSelectionOnResize(
  selection: EditorSelection | null,
  nextWidth: number,
  nextHeight: number,
  options?: { readonly offsetX?: number; readonly offsetY?: number; readonly rescale?: boolean },
): EditorSelection | null {
  if (selection === null || nextWidth <= 0 || nextHeight <= 0) return null
  const rescale = options?.rescale === true
  const ox = Math.round(options?.offsetX ?? 0)
  const oy = Math.round(options?.offsetY ?? 0)
  const nextMask = new Uint8Array(nextWidth * nextHeight)

  if (rescale) {
    for (let ny = 0; ny < nextHeight; ny += 1) {
      const sy = Math.min(
        selection.docHeight - 1,
        Math.max(0, Math.floor((ny * selection.docHeight) / nextHeight)),
      )
      for (let nx = 0; nx < nextWidth; nx += 1) {
        const sx = Math.min(
          selection.docWidth - 1,
          Math.max(0, Math.floor((nx * selection.docWidth) / nextWidth)),
        )
        if (selection.mask[sy * selection.docWidth + sx] === 1) {
          nextMask[ny * nextWidth + nx] = 1
        }
      }
    }
    return buildEditorSelectionFromMask(nextMask, nextWidth, nextHeight)
  }

  for (let y = 0; y < selection.docHeight; y += 1) {
    const ny = y + oy
    if (ny < 0 || ny >= nextHeight) continue
    for (let x = 0; x < selection.docWidth; x += 1) {
      if (selection.mask[y * selection.docWidth + x] !== 1) continue
      const nx = x + ox
      if (nx < 0 || nx >= nextWidth) continue
      nextMask[ny * nextWidth + nx] = 1
    }
  }
  if (selection.offCanvasCoords) {
    for (const p of selection.offCanvasCoords) {
      const nx = p.x + ox
      const ny = p.y + oy
      if (nx >= 0 && ny >= 0 && nx < nextWidth && ny < nextHeight) {
        nextMask[ny * nextWidth + nx] = 1
      }
    }
  }
  return buildEditorSelectionFromMask(nextMask, nextWidth, nextHeight)
}

export function cropDocumentToSelection(
  document: ProjectDocument,
  selection: EditorSelection,
): { readonly document: ProjectDocument; readonly croppedSelection: EditorSelection | null } {
  const x0 = Math.max(0, selection.rect.x)
  const y0 = Math.max(0, selection.rect.y)
  const x1 = Math.min(document.canvas.width - 1, selection.rect.x + selection.rect.width - 1)
  const y1 = Math.min(document.canvas.height - 1, selection.rect.y + selection.rect.height - 1)
  if (x1 < x0 || y1 < y0) {
    return { document, croppedSelection: selection }
  }
  const cropW = x1 - x0 + 1
  const cropH = y1 - y0 + 1
  const nextDoc = resizeDocument(document, {
    width: cropW,
    height: cropH,
    anchor: 'top-left',
    offsetX: -x0,
    offsetY: -y0,
    rescale: false,
  })
  const croppedSelection = remapEditorSelectionOnResize(selection, cropW, cropH, {
    offsetX: -x0,
    offsetY: -y0,
    rescale: false,
  })
  return { document: nextDoc, croppedSelection }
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

/**
 * Build a crisp perimeter SVG path for any arbitrary selection mask, including off-canvas points.
 * Merges collinear horizontal and vertical boundary spans (`hN`, `vN`) so large selections render
 * as compact paths with minimal SVG DOM overhead.
 */
export function selectionMaskToSvgPath(sel: EditorSelection): string {
  const { mask, docWidth, docHeight, rect, offCanvasCoords } = sel
  const parts: string[] = []

  if (!offCanvasCoords || offCanvasCoords.length === 0) {
    const xStart = Math.max(0, rect.x)
    const yStart = Math.max(0, rect.y)
    const xEnd = Math.min(docWidth - 1, rect.x + rect.width - 1)
    const yEnd = Math.min(docHeight - 1, rect.y + rect.height - 1)

    // Horizontal perimeter spans (top & bottom edges per row)
    for (let y = yStart; y <= yEnd; y += 1) {
      const rowOff = y * docWidth
      const prevRowOff = (y - 1) * docWidth
      const nextRowOff = (y + 1) * docWidth
      let topRunStart = -1
      let botRunStart = -1
      for (let x = xStart; x <= xEnd + 1; x += 1) {
        const active = x <= xEnd && mask[rowOff + x] === 1
        const topEdge = active && (y === 0 || mask[prevRowOff + x] !== 1)
        const botEdge = active && (y === docHeight - 1 || mask[nextRowOff + x] !== 1)
        if (topEdge) {
          if (topRunStart === -1) topRunStart = x
        } else if (topRunStart !== -1) {
          parts.push(`M${topRunStart},${y}h${x - topRunStart}`)
          topRunStart = -1
        }
        if (botEdge) {
          if (botRunStart === -1) botRunStart = x
        } else if (botRunStart !== -1) {
          parts.push(`M${botRunStart},${y + 1}h${x - botRunStart}`)
          botRunStart = -1
        }
      }
    }

    // Vertical perimeter spans (left & right edges per column)
    for (let x = xStart; x <= xEnd; x += 1) {
      let leftRunStart = -1
      let rightRunStart = -1
      for (let y = yStart; y <= yEnd + 1; y += 1) {
        const rowOff = y * docWidth
        const active = y <= yEnd && mask[rowOff + x] === 1
        const leftEdge = active && (x === 0 || mask[rowOff + (x - 1)] !== 1)
        const rightEdge = active && (x === docWidth - 1 || mask[rowOff + (x + 1)] !== 1)
        if (leftEdge) {
          if (leftRunStart === -1) leftRunStart = y
        } else if (leftRunStart !== -1) {
          parts.push(`M${x},${leftRunStart}v${y - leftRunStart}`)
          leftRunStart = -1
        }
        if (rightEdge) {
          if (rightRunStart === -1) rightRunStart = y
        } else if (rightRunStart !== -1) {
          parts.push(`M${x + 1},${rightRunStart}v${y - rightRunStart}`)
          rightRunStart = -1
        }
      }
    }
    return parts.join('')
  }

  const offSet = new Set<string>()
  let minX = rect.x
  let minY = rect.y
  let maxX = rect.x + rect.width - 1
  let maxY = rect.y + rect.height - 1
  for (const p of offCanvasCoords) {
    offSet.add(`${p.x},${p.y}`)
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }

  const hasPoint = (x: number, y: number): boolean => {
    if (x >= 0 && y >= 0 && x < docWidth && y < docHeight) {
      return mask[y * docWidth + x] === 1
    }
    return offSet.has(`${x},${y}`)
  }

  for (let y = minY; y <= maxY; y += 1) {
    let topRunStart = -1
    let botRunStart = -1
    let hasTopRun = false
    let hasBotRun = false
    for (let x = minX; x <= maxX + 1; x += 1) {
      const active = x <= maxX && hasPoint(x, y)
      const topEdge = active && !hasPoint(x, y - 1)
      const botEdge = active && !hasPoint(x, y + 1)
      if (topEdge) {
        if (!hasTopRun) {
          topRunStart = x
          hasTopRun = true
        }
      } else if (hasTopRun) {
        parts.push(`M${topRunStart},${y}h${x - topRunStart}`)
        hasTopRun = false
      }
      if (botEdge) {
        if (!hasBotRun) {
          botRunStart = x
          hasBotRun = true
        }
      } else if (hasBotRun) {
        parts.push(`M${botRunStart},${y + 1}h${x - botRunStart}`)
        hasBotRun = false
      }
    }
  }

  for (let x = minX; x <= maxX; x += 1) {
    let leftRunStart = -1
    let rightRunStart = -1
    let hasLeftRun = false
    let hasRightRun = false
    for (let y = minY; y <= maxY + 1; y += 1) {
      const active = y <= maxY && hasPoint(x, y)
      const leftEdge = active && !hasPoint(x - 1, y)
      const rightEdge = active && !hasPoint(x + 1, y)
      if (leftEdge) {
        if (!hasLeftRun) {
          leftRunStart = y
          hasLeftRun = true
        }
      } else if (hasLeftRun) {
        parts.push(`M${x},${leftRunStart}v${y - leftRunStart}`)
        hasLeftRun = false
      }
      if (rightEdge) {
        if (!hasRightRun) {
          rightRunStart = y
          hasRightRun = true
        }
      } else if (hasRightRun) {
        parts.push(`M${x + 1},${rightRunStart}v${y - rightRunStart}`)
        hasRightRun = false
      }
    }
  }
  return parts.join('')
}
