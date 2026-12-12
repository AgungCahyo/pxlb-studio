import {
  decodeTilePixelMask,
  encodeTilePixelMask,
  isFullTilePixelMask,
} from '@pxlb/document'
import { hexToRgb } from '../model'

export interface AtlasRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface AtlasDetectedObject extends AtlasRect {
  readonly maskBase64?: string
}

export type AtlasSelectionCombineMode = 'replace' | 'add' | 'subtract'

export interface AtlasDetectOptions {
  readonly region?: AtlasRect
  readonly mask?: Uint8Array | null
  readonly transparentColor?: string | null
  readonly colorTolerance?: number
  readonly autoBgFromBorder?: boolean
  readonly alphaThreshold?: number
  readonly mergeGapPx?: number
  readonly minSize?: number
  readonly mergeOverlapping?: boolean
}

function colorWithinTolerance(
  r: number,
  g: number,
  b: number,
  tr: number,
  tg: number,
  tb: number,
  tolerance: number,
): boolean {
  if (tolerance <= 0) return r === tr && g === tg && b === tb
  return (
    Math.abs(r - tr) <= tolerance &&
    Math.abs(g - tg) <= tolerance &&
    Math.abs(b - tb) <= tolerance
  )
}

function detectBorderBackgroundRgb(
  pixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  region: AtlasRect,
  threshold: number,
  tolerance: number,
): { readonly r: number; readonly g: number; readonly b: number } | null {
  const counts = new Map<number, { r: number; g: number; b: number; count: number }>()
  let totalOpaque = 0

  const sample = (x: number, y: number) => {
    const off = (y * srcW + x) * 4
    const a = pixels[off + 3] ?? 0
    if (a < threshold) return
    totalOpaque += 1
    const r = pixels[off] ?? 0
    const g = pixels[off + 1] ?? 0
    const b = pixels[off + 2] ?? 0
    const qShift = tolerance >= 12 ? 3 : tolerance >= 4 ? 2 : 0
    const key = ((r >> qShift) << 16) | ((g >> qShift) << 8) | (b >> qShift)
    const entry = counts.get(key)
    if (entry) {
      entry.count += 1
    } else {
      counts.set(key, { r, g, b, count: 1 })
    }
  }

  const x0 = region.x
  const y0 = region.y
  const x1 = region.x + region.width - 1
  const y1 = region.y + region.height - 1

  for (let x = x0; x <= x1; x += 1) {
    sample(x, y0)
    if (y1 > y0) sample(x, y1)
  }
  for (let y = y0 + 1; y < y1; y += 1) {
    sample(x0, y)
    if (x1 > x0) sample(x1, y)
  }

  if (totalOpaque === 0) return null
  let best: { r: number; g: number; b: number; count: number } | null = null
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) best = entry
  }
  if (!best) return null
  if (best.count / totalOpaque < 0.25) return null
  return { r: best.r, g: best.g, b: best.b }
}

function buildOpaqueChecker(
  pixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  options: {
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
    readonly alphaThreshold?: number
    readonly region?: AtlasRect
  } = {},
): (x: number, y: number) => boolean {
  const keyRgb = options.transparentColor ? hexToRgb(options.transparentColor) : null
  const threshold = Math.max(1, Math.min(255, Math.round(options.alphaThreshold ?? 1)))
  const tolerance = Math.max(0, Math.min(64, Math.round(options.colorTolerance ?? 0)))

  if (options.autoBgFromBorder) {
    const fullSheet: AtlasRect = { x: 0, y: 0, width: srcW, height: srcH }
    const requestedRegion = options.region ?? fullSheet
    const bgRgb =
      keyRgb ?? detectBorderBackgroundRgb(pixels, srcW, srcH, fullSheet, threshold, tolerance)

    if (bgRgb) {
      const useFullSheet = !options.region || srcW * srcH <= 1024 * 1024
      const floodRegion: AtlasRect = useFullSheet
        ? fullSheet
        : {
            x: Math.max(0, requestedRegion.x - 32),
            y: Math.max(0, requestedRegion.y - 32),
            width:
              Math.min(srcW, requestedRegion.x + requestedRegion.width + 32) -
              Math.max(0, requestedRegion.x - 32),
            height:
              Math.min(srcH, requestedRegion.y + requestedRegion.height + 32) -
              Math.max(0, requestedRegion.y - 32),
          }

      const rw = floodRegion.width
      const rh = floodRegion.height
      const bgMask = new Uint8Array(rw * rh)
      const queue = new Int32Array(rw * rh)
      let qHead = 0
      let qTail = 0

      const isBgCandidate = (gx: number, gy: number): boolean => {
        const off = (gy * srcW + gx) * 4
        const a = pixels[off + 3] ?? 0
        if (a < threshold) return true
        return colorWithinTolerance(
          pixels[off] ?? 0,
          pixels[off + 1] ?? 0,
          pixels[off + 2] ?? 0,
          bgRgb.r,
          bgRgb.g,
          bgRgb.b,
          tolerance,
        )
      }

      const trySeed = (lx: number, ly: number) => {
        const idx = ly * rw + lx
        if (bgMask[idx] === 1) return
        if (!isBgCandidate(floodRegion.x + lx, floodRegion.y + ly)) return
        bgMask[idx] = 1
        queue[qTail++] = idx
      }

      for (let lx = 0; lx < rw; lx += 1) {
        trySeed(lx, 0)
        if (rh > 1) trySeed(lx, rh - 1)
      }
      for (let ly = 1; ly < rh - 1; ly += 1) {
        trySeed(0, ly)
        if (rw > 1) trySeed(rw - 1, ly)
      }

      while (qHead < qTail) {
        const idx = queue[qHead++]!
        const cx = idx % rw
        const cy = (idx - cx) / rw
        if (cx + 1 < rw) trySeed(cx + 1, cy)
        if (cx - 1 >= 0) trySeed(cx - 1, cy)
        if (cy + 1 < rh) trySeed(cx, cy + 1)
        if (cy - 1 >= 0) trySeed(cx, cy - 1)
      }

      return (x: number, y: number): boolean => {
        if (x < 0 || y < 0 || x >= srcW || y >= srcH) return false
        const off = (y * srcW + x) * 4
        const a = pixels[off + 3] ?? 0
        if (a < threshold) return false
        const lx = x - floodRegion.x
        const ly = y - floodRegion.y
        if (lx >= 0 && ly >= 0 && lx < rw && ly < rh) {
          return bgMask[ly * rw + lx] !== 1
        }
        return true
      }
    }
  }

  return (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= srcW || y >= srcH) return false
    const off = (y * srcW + x) * 4
    const a = pixels[off + 3] ?? 0
    if (a < threshold) return false
    if (
      keyRgb &&
      colorWithinTolerance(
        pixels[off] ?? 0,
        pixels[off + 1] ?? 0,
        pixels[off + 2] ?? 0,
        keyRgb.r,
        keyRgb.g,
        keyRgb.b,
        tolerance,
      )
    ) {
      return false
    }
    return true
  }
}

export function clampAtlasRect(
  rect: AtlasRect,
  srcWidth: number,
  srcHeight: number,
): AtlasRect | null {
  if (srcWidth <= 0 || srcHeight <= 0) return null
  const x0 = Math.max(0, Math.min(srcWidth - 1, Math.floor(rect.x)))
  const y0 = Math.max(0, Math.min(srcHeight - 1, Math.floor(rect.y)))
  const x1 = Math.max(x0 + 1, Math.min(srcWidth, Math.ceil(rect.x + rect.width)))
  const y1 = Math.max(y0 + 1, Math.min(srcHeight, Math.ceil(rect.y + rect.height)))
  const width = x1 - x0
  const height = y1 - y0
  if (width <= 0 || height <= 0) return null
  return { x: x0, y: y0, width, height }
}

export function trimRectToOpaquePixels(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  rect: AtlasRect,
  options: {
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
    readonly alphaThreshold?: number
  } = {},
): AtlasRect | null {
  const clamped = clampAtlasRect(rect, srcWidth, srcHeight)
  if (!clamped) return null
  const isOpaque = buildOpaqueChecker(pixels, srcWidth, srcHeight, {
    transparentColor: options.transparentColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    alphaThreshold: options.alphaThreshold,
    region: clamped,
  })

  let minX = clamped.x + clamped.width
  let minY = clamped.y + clamped.height
  let maxX = -1
  let maxY = -1

  for (let y = clamped.y; y < clamped.y + clamped.height; y += 1) {
    for (let x = clamped.x; x < clamped.x + clamped.width; x += 1) {
      if (!isOpaque(x, y)) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }

  if (maxX < minX || maxY < minY) return null
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  }
}

export function trimAtlasObjectToOpaquePixels(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  obj: AtlasDetectedObject,
  options: {
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
    readonly alphaThreshold?: number
  } = {},
): AtlasDetectedObject | null {
  const clamped = clampAtlasRect(obj, srcWidth, srcHeight)
  if (!clamped) return null
  const existingMask = extractSelectionMaskFromDefinition({
    width: obj.width,
    height: obj.height,
    ...(obj.maskBase64 ? { maskBase64: obj.maskBase64 } : {}),
  })
  const isOpaque = buildOpaqueChecker(pixels, srcWidth, srcHeight, {
    transparentColor: options.transparentColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    alphaThreshold: options.alphaThreshold,
    region: clamped,
  })

  let minX = clamped.x + clamped.width
  let minY = clamped.y + clamped.height
  let maxX = -1
  let maxY = -1

  for (let y = clamped.y; y < clamped.y + clamped.height; y += 1) {
    const oy = y - obj.y
    for (let x = clamped.x; x < clamped.x + clamped.width; x += 1) {
      const ox = x - obj.x
      if ((existingMask[oy * obj.width + ox] ?? 0) === 0) continue
      if (!isOpaque(x, y)) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }

  if (maxX < minX || maxY < minY) return null
  const nw = maxX - minX + 1
  const nh = maxY - minY + 1
  const outRect: AtlasRect = { x: minX, y: minY, width: nw, height: nh }
  if (!obj.maskBase64) return outRect

  const outMask = new Uint8Array(nw * nh)
  for (let dy = 0; dy < nh; dy += 1) {
    const oy = minY + dy - obj.y
    for (let dx = 0; dx < nw; dx += 1) {
      const ox = minX + dx - obj.x
      outMask[dy * nw + dx] = existingMask[oy * obj.width + ox] ? 1 : 0
    }
  }
  const full = isFullTilePixelMask(outMask, nw, nh)
  return {
    ...outRect,
    ...(full ? {} : { maskBase64: encodeTilePixelMask(outMask, nw, nh) }),
  }
}

export function mergeAtlasRects(rects: readonly AtlasRect[]): AtlasRect | null {
  if (rects.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const r of rects) {
    if (r.width <= 0 || r.height <= 0) continue
    if (r.x < minX) minX = r.x
    if (r.y < minY) minY = r.y
    if (r.x + r.width > maxX) maxX = r.x + r.width
    if (r.y + r.height > maxY) maxY = r.y + r.height
  }
  if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return null
  return {
    x: Math.max(0, Math.round(minX)),
    y: Math.max(0, Math.round(minY)),
    width: Math.max(1, Math.round(maxX - minX)),
    height: Math.max(1, Math.round(maxY - minY)),
  }
}

function boxDistance(a: AtlasRect, b: AtlasRect): { readonly dx: number; readonly dy: number } {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width))
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height))
  return { dx, dy }
}

function isRectContained(inner: AtlasRect, outer: AtlasRect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  )
}

export function mergeNearbyAtlasBoxes(
  boxes: readonly AtlasRect[],
  mergeGapPx = 0,
  mergeOverlapping = true,
): AtlasRect[] {
  if (boxes.length <= 1) return [...boxes]
  const gap = Math.max(0, Math.round(mergeGapPx))
  const working: AtlasRect[] = boxes.map((b) => ({ ...b }))

  let mergedAny = true
  while (mergedAny) {
    mergedAny = false
    for (let i = 0; i < working.length; i += 1) {
      const a = working[i]
      if (!a) continue
      for (let j = i + 1; j < working.length; j += 1) {
        const b = working[j]
        if (!b) continue
        const { dx, dy } = boxDistance(a, b)
        const contained = isRectContained(a, b) || isRectContained(b, a)
        const overlapping = dx === 0 && dy === 0
        const withinGap = gap > 0 && dx <= gap && dy <= gap
        const shouldMerge =
          withinGap ||
          (mergeOverlapping && (gap > 0 ? overlapping : contained))
        if (shouldMerge) {
          const minX = Math.min(a.x, b.x)
          const minY = Math.min(a.y, b.y)
          const maxX = Math.max(a.x + a.width, b.x + b.width)
          const maxY = Math.max(a.y + a.height, b.y + b.height)
          working[i] = {
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY,
          }
          working.splice(j, 1)
          j -= 1
          mergedAny = true
        }
      }
    }
  }
  return working
}

export function sortAtlasRectsReadingOrder<T extends AtlasRect>(boxes: readonly T[]): T[] {
  if (boxes.length <= 1) return [...boxes]
  const byY = [...boxes].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x))
  const bands: T[][] = []
  let currentBand: T[] = []
  let bandMaxY = -Infinity

  for (const box of byY) {
    if (currentBand.length === 0) {
      currentBand.push(box)
      bandMaxY = box.y + box.height
      continue
    }
    if (box.y < bandMaxY) {
      currentBand.push(box)
      if (box.y + box.height > bandMaxY) bandMaxY = box.y + box.height
    } else {
      bands.push(currentBand)
      currentBand = [box]
      bandMaxY = box.y + box.height
    }
  }
  if (currentBand.length > 0) bands.push(currentBand)

  const out: T[] = []
  for (const band of bands) {
    band.sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y))
    out.push(...band)
  }
  return out
}

function finalizeGroupObject(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  region: AtlasRect,
  compGrid: Int32Array,
  compToGroup: Int32Array,
  groupId: number,
  rect: AtlasRect,
  alphaThreshold: number,
): AtlasDetectedObject {
  const rw = region.width
  const gw = rect.width
  const gh = rect.height
  const mask = new Uint8Array(gw * gh)
  let needsMask = false

  for (let dy = 0; dy < gh; dy += 1) {
    const sy = rect.y + dy
    const ly = sy - region.y
    for (let dx = 0; dx < gw; dx += 1) {
      const sx = rect.x + dx
      const lx = sx - region.x
      const cid = compGrid[ly * rw + lx] ?? 0
      const gid = cid > 0 ? (compToGroup[cid] ?? 0) : 0
      if (gid === groupId) {
        mask[dy * gw + dx] = 1
      } else {
        // Check if this excluded pixel actually has visible pixels in the raw image (foreign object or opaque BG)
        const off = (sy * srcWidth + sx) * 4
        if ((pixels[off + 3] ?? 0) >= alphaThreshold) {
          needsMask = true
        }
      }
    }
  }

  if (needsMask && !isFullTilePixelMask(mask, gw, gh)) {
    return {
      ...rect,
      maskBase64: encodeTilePixelMask(mask, gw, gh),
    }
  }
  return rect
}

/**
 * Auto-detects foreground objects and attaches compact pixel masks (`maskBase64`) whenever
 * bounding boxes overlap or share raw non-transparent background pixels, guaranteeing zero
 * foreign-pixel bleed across adjacent/interlocking sprites.
 */
export function detectOpaqueObjectsWithMasks(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  options: AtlasDetectOptions = {},
): AtlasDetectedObject[] {
  const region = options.region
    ? clampAtlasRect(options.region, srcWidth, srcHeight)
    : clampAtlasRect({ x: 0, y: 0, width: srcWidth, height: srcHeight }, srcWidth, srcHeight)
  if (!region) return []

  const alphaThreshold = Math.max(1, Math.min(255, Math.round(options.alphaThreshold ?? 1)))
  const rawIsOpaque = buildOpaqueChecker(pixels, srcWidth, srcHeight, {
    transparentColor: options.transparentColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    alphaThreshold,
    region,
  })
  const regionMask = options.mask
  const isOpaque =
    regionMask && regionMask.length >= region.width * region.height
      ? (x: number, y: number): boolean => {
          const lx = x - region.x
          const ly = y - region.y
          if (lx < 0 || ly < 0 || lx >= region.width || ly >= region.height) return false
          if ((regionMask[ly * region.width + lx] ?? 0) === 0) return false
          return rawIsOpaque(x, y)
        }
      : rawIsOpaque
  const rw = region.width
  const rh = region.height
  const visited = new Uint8Array(rw * rh)
  const compGrid = new Int32Array(rw * rh)
  const rawBoxes: AtlasRect[] = []
  const queue = new Int32Array(rw * rh * 2)

  for (let ly = 0; ly < rh; ly += 1) {
    const sy = region.y + ly
    for (let lx = 0; lx < rw; lx += 1) {
      const localIdx = ly * rw + lx
      if (visited[localIdx] === 1) continue
      const sx = region.x + lx
      if (!isOpaque(sx, sy)) {
        visited[localIdx] = 1
        continue
      }

      const compId = rawBoxes.length + 1
      visited[localIdx] = 1
      compGrid[localIdx] = compId
      let qHead = 0
      let qTail = 0
      queue[qTail++] = lx
      queue[qTail++] = ly

      let minX = sx
      let minY = sy
      let maxX = sx
      let maxY = sy

      while (qHead < qTail) {
        const cx = queue[qHead++]!
        const cy = queue[qHead++]!
        const gx = region.x + cx
        const gy = region.y + cy
        if (gx < minX) minX = gx
        if (gy < minY) minY = gy
        if (gx > maxX) maxX = gx
        if (gy > maxY) maxY = gy

        for (let oy = -1; oy <= 1; oy += 1) {
          const ny = cy + oy
          if (ny < 0 || ny >= rh) continue
          const ngy = region.y + ny
          for (let ox = -1; ox <= 1; ox += 1) {
            if (ox === 0 && oy === 0) continue
            const nx = cx + ox
            if (nx < 0 || nx >= rw) continue
            const nIdx = ny * rw + nx
            if (visited[nIdx] === 1) continue
            visited[nIdx] = 1
            if (isOpaque(region.x + nx, ngy)) {
              compGrid[nIdx] = compId
              queue[qTail++] = nx
              queue[qTail++] = ny
            }
          }
        }
      }

      rawBoxes.push({
        x: minX,
        y: minY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
      })
    }
  }

  if (rawBoxes.length === 0) return []

  const mergeGapPx = Math.max(0, Math.round(options.mergeGapPx ?? 0))
  const mergeOverlapping = options.mergeOverlapping ?? true
  const groups: Array<{ groupId: number; rect: AtlasRect; members: number[] }> = rawBoxes.map(
    (box, idx) => ({
      groupId: idx + 1,
      rect: { ...box },
      members: [idx + 1],
    }),
  )

  let mergedAny = true
  while (mergedAny) {
    mergedAny = false
    for (let i = 0; i < groups.length; i += 1) {
      const a = groups[i]
      if (!a) continue
      for (let j = i + 1; j < groups.length; j += 1) {
        const b = groups[j]
        if (!b) continue
        const { dx, dy } = boxDistance(a.rect, b.rect)
        const contained = isRectContained(a.rect, b.rect) || isRectContained(b.rect, a.rect)
        const overlapping = dx === 0 && dy === 0
        const withinGap = mergeGapPx > 0 && dx <= mergeGapPx && dy <= mergeGapPx
        const shouldMerge =
          withinGap ||
          (mergeOverlapping && (mergeGapPx > 0 ? overlapping : contained))
        if (shouldMerge) {
          const minX = Math.min(a.rect.x, b.rect.x)
          const minY = Math.min(a.rect.y, b.rect.y)
          const maxX = Math.max(a.rect.x + a.rect.width, b.rect.x + b.rect.width)
          const maxY = Math.max(a.rect.y + a.rect.height, b.rect.y + b.rect.height)
          a.rect = {
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY,
          }
          a.members.push(...b.members)
          groups.splice(j, 1)
          j -= 1
          mergedAny = true
        }
      }
    }
  }

  const compToGroup = new Int32Array(rawBoxes.length + 1)
  for (const g of groups) {
    for (const cid of g.members) {
      compToGroup[cid] = g.groupId
    }
  }

  const minSize = Math.max(1, Math.round(options.minSize ?? 1))
  const filteredGroups =
    minSize > 1
      ? groups.filter((g) => g.rect.width >= minSize || g.rect.height >= minSize)
      : groups

  const objs = filteredGroups.map((g) =>
    finalizeGroupObject(
      pixels,
      srcWidth,
      region,
      compGrid,
      compToGroup,
      g.groupId,
      g.rect,
      alphaThreshold,
    ),
  )

  return sortAtlasRectsReadingOrder(objs)
}

export function detectOpaqueObjectBounds(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  options: AtlasDetectOptions = {},
): AtlasRect[] {
  return detectOpaqueObjectsWithMasks(pixels, srcWidth, srcHeight, options).map((obj) => ({
    x: obj.x,
    y: obj.y,
    width: obj.width,
    height: obj.height,
  }))
}

export type AtlasPointPickMode = 'island' | 'color-match' | 'color-global'

function buildMaskedObjectFromSelectedCoords(
  coordsX: number[],
  coordsY: number[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): AtlasDetectedObject {
  const width = maxX - minX + 1
  const height = maxY - minY + 1
  const mask = new Uint8Array(width * height)
  for (let i = 0; i < coordsX.length; i += 1) {
    const lx = coordsX[i]! - minX
    const ly = coordsY[i]! - minY
    mask[ly * width + lx] = 1
  }
  const full = isFullTilePixelMask(mask, width, height)
  return {
    x: minX,
    y: minY,
    width,
    height,
    ...(full ? {} : { maskBase64: encodeTilePixelMask(mask, width, height) }),
  }
}

export function detectObjectSelectionAtPoint(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  clickX: number,
  clickY: number,
  options: {
    readonly mode?: AtlasPointPickMode
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
    readonly alphaThreshold?: number
    readonly mergeGapPx?: number
    readonly searchRadius?: number
    readonly region?: AtlasRect
  } = {},
): AtlasDetectedObject | null {
  if (srcWidth <= 0 || srcHeight <= 0) return null
  const pickMode = options.mode ?? 'island'
  const alphaThreshold = Math.max(1, Math.min(255, Math.round(options.alphaThreshold ?? 1)))
  const isOpaque = buildOpaqueChecker(pixels, srcWidth, srcHeight, {
    transparentColor: options.transparentColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    alphaThreshold,
    region: options.region,
  })

  const baseX = Math.max(0, Math.min(srcWidth - 1, Math.floor(clickX)))
  const baseY = Math.max(0, Math.min(srcHeight - 1, Math.floor(clickY)))

  let seedX = -1
  let seedY = -1
  if (isOpaque(baseX, baseY)) {
    seedX = baseX
    seedY = baseY
  } else if (pickMode === 'island') {
    const radius = Math.max(0, Math.min(8, Math.round(options.searchRadius ?? 2)))
    let bestDist = Infinity
    for (let dy = -radius; dy <= radius; dy += 1) {
      const py = baseY + dy
      if (py < 0 || py >= srcHeight) continue
      for (let dx = -radius; dx <= radius; dx += 1) {
        const px = baseX + dx
        if (px < 0 || px >= srcWidth) continue
        if (!isOpaque(px, py)) continue
        const dist = dx * dx + dy * dy
        if (dist < bestDist) {
          bestDist = dist
          seedX = px
          seedY = py
        }
      }
    }
  }

  if (seedX < 0 || seedY < 0) return null

  if (pickMode === 'color-match') {
    const seedOff = (seedY * srcWidth + seedX) * 4
    const sr = pixels[seedOff] ?? 0
    const sg = pixels[seedOff + 1] ?? 0
    const sb = pixels[seedOff + 2] ?? 0
    const tol = Math.max(0, Math.min(64, Math.round(options.colorTolerance ?? 16)))

    const visited = new Uint8Array(srcWidth * srcHeight)
    const queue = new Int32Array(srcWidth * srcHeight * 2)
    let qHead = 0
    let qTail = 0
    visited[seedY * srcWidth + seedX] = 1
    queue[qTail++] = seedX
    queue[qTail++] = seedY

    let minX = seedX
    let minY = seedY
    let maxX = seedX
    let maxY = seedY
    const hitX: number[] = []
    const hitY: number[] = []

    while (qHead < qTail) {
      const cx = queue[qHead++]!
      const cy = queue[qHead++]!
      hitX.push(cx)
      hitY.push(cy)
      if (cx < minX) minX = cx
      if (cy < minY) minY = cy
      if (cx > maxX) maxX = cx
      if (cy > maxY) maxY = cy

      const neighbors = [
        [cx + 1, cy],
        [cx - 1, cy],
        [cx, cy + 1],
        [cx, cy - 1],
      ]
      for (const [nx, ny] of neighbors) {
        if (nx! < 0 || ny! < 0 || nx! >= srcWidth || ny! >= srcHeight) continue
        const idx = ny! * srcWidth + nx!
        if (visited[idx] === 1) continue
        visited[idx] = 1
        if (!isOpaque(nx!, ny!)) continue
        const nOff = idx * 4
        if (
          colorWithinTolerance(
            pixels[nOff] ?? 0,
            pixels[nOff + 1] ?? 0,
            pixels[nOff + 2] ?? 0,
            sr,
            sg,
            sb,
            tol,
          )
        ) {
          queue[qTail++] = nx!
          queue[qTail++] = ny!
        }
      }
    }

    return buildMaskedObjectFromSelectedCoords(hitX, hitY, minX, minY, maxX, maxY)
  }

  if (pickMode === 'color-global') {
    const seedOff = (seedY * srcWidth + seedX) * 4
    const sr = pixels[seedOff] ?? 0
    const sg = pixels[seedOff + 1] ?? 0
    const sb = pixels[seedOff + 2] ?? 0
    const tol = Math.max(0, Math.min(64, Math.round(options.colorTolerance ?? 16)))
    const scope = options.region
      ? clampAtlasRect(options.region, srcWidth, srcHeight)
      : { x: 0, y: 0, width: srcWidth, height: srcHeight }
    if (!scope) return null

    let minX = scope.x + scope.width
    let minY = scope.y + scope.height
    let maxX = -1
    let maxY = -1
    const hitX: number[] = []
    const hitY: number[] = []

    for (let y = scope.y; y < scope.y + scope.height; y += 1) {
      for (let x = scope.x; x < scope.x + scope.width; x += 1) {
        if (!isOpaque(x, y)) continue
        const off = (y * srcWidth + x) * 4
        if (
          colorWithinTolerance(
            pixels[off] ?? 0,
            pixels[off + 1] ?? 0,
            pixels[off + 2] ?? 0,
            sr,
            sg,
            sb,
            tol,
          )
        ) {
          hitX.push(x)
          hitY.push(y)
          if (x < minX) minX = x
          if (y < minY) minY = y
          if (x > maxX) maxX = x
          if (y > maxY) maxY = y
        }
      }
    }

    if (maxX < minX || maxY < minY) return null
    return buildMaskedObjectFromSelectedCoords(hitX, hitY, minX, minY, maxX, maxY)
  }

  const mergeGapPx = Math.max(0, Math.round(options.mergeGapPx ?? 0))
  const allObjects = detectOpaqueObjectsWithMasks(pixels, srcWidth, srcHeight, {
    transparentColor: options.transparentColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    alphaThreshold,
    mergeGapPx,
    minSize: 1,
    mergeOverlapping: true,
  })
  // Prefer the object whose mask or opaque pixels actually contain (seedX, seedY)
  for (const obj of allObjects) {
    if (
      seedX < obj.x ||
      seedY < obj.y ||
      seedX >= obj.x + obj.width ||
      seedY >= obj.y + obj.height
    ) {
      continue
    }
    if (obj.maskBase64) {
      const m = decodeTilePixelMask(obj.maskBase64, obj.width, obj.height)
      if (m && (m[(seedY - obj.y) * obj.width + (seedX - obj.x)] ?? 0) === 1) {
        return obj
      }
    } else {
      return obj
    }
  }
  return (
    allObjects.find(
      (b) => seedX >= b.x && seedX < b.x + b.width && seedY >= b.y && seedY < b.y + b.height,
    ) ?? null
  )
}

export function detectObjectBoundsAtPoint(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  clickX: number,
  clickY: number,
  options: {
    readonly mode?: AtlasPointPickMode
    readonly transparentColor?: string | null
    readonly colorTolerance?: number
    readonly autoBgFromBorder?: boolean
    readonly alphaThreshold?: number
    readonly mergeGapPx?: number
    readonly searchRadius?: number
    readonly region?: AtlasRect
  } = {},
): AtlasRect | null {
  const res = detectObjectSelectionAtPoint(pixels, srcWidth, srcHeight, clickX, clickY, options)
  if (!res) return null
  return { x: res.x, y: res.y, width: res.width, height: res.height }
}

export function extractSelectionMaskFromDefinition(def: {
  readonly width: number
  readonly height: number
  readonly maskBase64?: string
}): Uint8Array {
  if (def.maskBase64) {
    const decoded = decodeTilePixelMask(def.maskBase64, def.width, def.height)
    if (decoded) return decoded
  }
  return new Uint8Array(Math.max(1, def.width * def.height)).fill(1)
}

export function trimMaskToNonZeroPixels(
  rect: AtlasRect,
  mask: Uint8Array,
): { readonly rect: AtlasRect; readonly mask: Uint8Array; readonly object: AtlasDetectedObject } | null {
  let minX = rect.width
  let minY = rect.height
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < rect.height; y += 1) {
    for (let x = 0; x < rect.width; x += 1) {
      if ((mask[y * rect.width + x] ?? 0) === 0) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }

  if (maxX < minX || maxY < minY) return null
  const nw = maxX - minX + 1
  const nh = maxY - minY + 1
  const cropped = new Uint8Array(nw * nh)
  for (let y = 0; y < nh; y += 1) {
    for (let x = 0; x < nw; x += 1) {
      cropped[y * nw + x] = (mask[(minY + y) * rect.width + (minX + x)] ?? 0) ? 1 : 0
    }
  }
  const outRect: AtlasRect = {
    x: rect.x + minX,
    y: rect.y + minY,
    width: nw,
    height: nh,
  }
  const full = isFullTilePixelMask(cropped, nw, nh)
  return {
    rect: outRect,
    mask: cropped,
    object: {
      ...outRect,
      ...(full ? {} : { maskBase64: encodeTilePixelMask(cropped, nw, nh) }),
    },
  }
}

export function buildRectSelectionMask(
  rect: AtlasRect,
  srcWidth: number,
  srcHeight: number,
): { readonly rect: AtlasRect; readonly mask: Uint8Array; readonly object: AtlasDetectedObject } | null {
  const clamped = clampAtlasRect(rect, srcWidth, srcHeight)
  if (!clamped) return null
  const mask = new Uint8Array(clamped.width * clamped.height).fill(1)
  return {
    rect: clamped,
    mask,
    object: clamped,
  }
}

/**
 * Rasterizes an irregular closed polygon (freehand lasso) into a pixel-accurate binary selection mask
 * using both boundary stroke rasterization and even-odd pixel-center containment.
 */
export function buildLassoSelectionMask(
  points: readonly { readonly x: number; readonly y: number }[],
  srcWidth: number,
  srcHeight: number,
): { readonly rect: AtlasRect; readonly mask: Uint8Array; readonly object: AtlasDetectedObject } | null {
  if (points.length === 0 || srcWidth <= 0 || srcHeight <= 0) return null

  const clampedPts = points.map((p) => ({
    x: Math.max(0, Math.min(srcWidth - 1, Math.floor(p.x))),
    y: Math.max(0, Math.min(srcHeight - 1, Math.floor(p.y))),
  }))

  let minX = srcWidth
  let minY = srcHeight
  let maxX = -1
  let maxY = -1
  for (const pt of clampedPts) {
    if (pt.x < minX) minX = pt.x
    if (pt.y < minY) minY = pt.y
    if (pt.x > maxX) maxX = pt.x
    if (pt.y > maxY) maxY = pt.y
  }
  if (maxX < minX || maxY < minY) return null

  const width = maxX - minX + 1
  const height = maxY - minY + 1
  const mask = new Uint8Array(width * height)

  // Always rasterize closed polygon perimeter via Bresenham so thin 1px strokes remain selected
  const count = clampedPts.length
  for (let i = 0; i < count; i += 1) {
    const a = clampedPts[i]!
    const b = clampedPts[(i + 1) % count]!
    let x0 = a.x
    let y0 = a.y
    const x1 = b.x
    const y1 = b.y
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let err = dx + dy
    while (true) {
      mask[(y0 - minY) * width + (x0 - minX)] = 1
      if (x0 === x1 && y0 === y1) break
      const e2 = 2 * err
      if (e2 >= dy) {
        err += dy
        x0 += sx
      }
      if (e2 <= dx) {
        err += dx
        y0 += sy
      }
    }
  }

  // Even-odd ray casting at pixel centers (x + 0.5, y + 0.5) using sub-pixel polygon vertices
  if (points.length >= 3) {
    for (let ly = 0; ly < height; ly += 1) {
      const py = minY + ly + 0.5
      for (let lx = 0; lx < width; lx += 1) {
        if (mask[ly * width + lx] === 1) continue
        const px = minX + lx + 0.5
        let inside = false
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const xi = points[i]!.x + 0.5
          const yi = points[i]!.y + 0.5
          const xj = points[j]!.x + 0.5
          const yj = points[j]!.y + 0.5
          const intersect =
            yi > py !== yj > py &&
            px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi
          if (intersect) inside = !inside
        }
        if (inside) {
          mask[ly * width + lx] = 1
        }
      }
    }
  }

  return trimMaskToNonZeroPixels({ x: minX, y: minY, width, height }, mask)
}

export function combineAtlasSelectionObjects(
  existing: AtlasDetectedObject | null,
  incoming: AtlasDetectedObject,
  mode: AtlasSelectionCombineMode,
): AtlasDetectedObject | null {
  const incomingMask = extractSelectionMaskFromDefinition(incoming)

  if (mode === 'replace' || existing === null) {
    if (mode === 'subtract' && existing === null) return null
    const trimmed = trimMaskToNonZeroPixels(incoming, incomingMask)
    return trimmed ? trimmed.object : null
  }

  const existingMask = extractSelectionMaskFromDefinition(existing)
  if (mode === 'add') {
    const minX = Math.min(existing.x, incoming.x)
    const minY = Math.min(existing.y, incoming.y)
    const maxX = Math.max(existing.x + existing.width, incoming.x + incoming.width)
    const maxY = Math.max(existing.y + existing.height, incoming.y + incoming.height)
    const uw = maxX - minX
    const uh = maxY - minY
    const unionMask = new Uint8Array(uw * uh)

    for (let y = 0; y < existing.height; y += 1) {
      const dy = existing.y + y - minY
      for (let x = 0; x < existing.width; x += 1) {
        if (existingMask[y * existing.width + x]) {
          unionMask[dy * uw + (existing.x + x - minX)] = 1
        }
      }
    }
    for (let y = 0; y < incoming.height; y += 1) {
      const dy = incoming.y + y - minY
      for (let x = 0; x < incoming.width; x += 1) {
        if (incomingMask[y * incoming.width + x]) {
          unionMask[dy * uw + (incoming.x + x - minX)] = 1
        }
      }
    }
    const trimmed = trimMaskToNonZeroPixels({ x: minX, y: minY, width: uw, height: uh }, unionMask)
    return trimmed ? trimmed.object : null
  }

  // Subtract incoming from existing
  const outMask = new Uint8Array(existingMask)
  const ix0 = Math.max(existing.x, incoming.x)
  const iy0 = Math.max(existing.y, incoming.y)
  const ix1 = Math.min(existing.x + existing.width, incoming.x + incoming.width)
  const iy1 = Math.min(existing.y + existing.height, incoming.y + incoming.height)

  for (let gy = iy0; gy < iy1; gy += 1) {
    const ey = gy - existing.y
    const sy = gy - incoming.y
    for (let gx = ix0; gx < ix1; gx += 1) {
      const ex = gx - existing.x
      const sx = gx - incoming.x
      if (incomingMask[sy * incoming.width + sx]) {
        outMask[ey * existing.width + ex] = 0
      }
    }
  }

  const trimmed = trimMaskToNonZeroPixels(existing, outMask)
  return trimmed ? trimmed.object : null
}

export function splitAtlasRectAtAxis(
  rect: AtlasRect,
  axis: 'x' | 'y',
  splitAt?: number,
): readonly [AtlasRect, AtlasRect] | null {
  if (axis === 'x') {
    if (rect.width < 2) return null
    const rawCut =
      splitAt !== undefined ? Math.round(splitAt) - rect.x : Math.floor(rect.width / 2)
    const leftW = Math.max(1, Math.min(rect.width - 1, rawCut))
    return [
      { x: rect.x, y: rect.y, width: leftW, height: rect.height },
      { x: rect.x + leftW, y: rect.y, width: rect.width - leftW, height: rect.height },
    ]
  }
  if (rect.height < 2) return null
  const rawCut =
    splitAt !== undefined ? Math.round(splitAt) - rect.y : Math.floor(rect.height / 2)
  const topH = Math.max(1, Math.min(rect.height - 1, rawCut))
  return [
    { x: rect.x, y: rect.y, width: rect.width, height: topH },
    { x: rect.x, y: rect.y + topH, width: rect.width, height: rect.height - topH },
  ]
}

export function subdivideAtlasRectGrid(
  rect: AtlasRect,
  cols: number,
  rows: number,
): readonly AtlasRect[] {
  const safeCols = Math.max(1, Math.min(rect.width, Math.round(cols)))
  const safeRows = Math.max(1, Math.min(rect.height, Math.round(rows)))
  const out: AtlasRect[] = []
  for (let r = 0; r < safeRows; r += 1) {
    const y0 = rect.y + Math.floor((r * rect.height) / safeRows)
    const y1 = rect.y + Math.floor(((r + 1) * rect.height) / safeRows)
    const h = Math.max(1, y1 - y0)
    for (let c = 0; c < safeCols; c += 1) {
      const x0 = rect.x + Math.floor((c * rect.width) / safeCols)
      const x1 = rect.x + Math.floor(((c + 1) * rect.width) / safeCols)
      const w = Math.max(1, x1 - x0)
      out.push({ x: x0, y: y0, width: w, height: h })
    }
  }
  return out
}
