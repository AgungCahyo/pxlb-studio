import { hexToRgb } from '../model'

export interface AtlasRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface AtlasDetectOptions {
  readonly region?: AtlasRect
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
    // Bucket slightly when tolerance > 0 so slight shading clusters together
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
  // Require the candidate border color to form a meaningful share of opaque perimeter pixels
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
        // At gap=0, only merge nested/contained pieces (e.g., eyes inside hollow outline)
        // so densely packed interlocking/diagonal sprites keep their separate bounds.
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

export function sortAtlasRectsReadingOrder(boxes: readonly AtlasRect[]): AtlasRect[] {
  if (boxes.length <= 1) return [...boxes]
  const byY = [...boxes].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x))
  const bands: AtlasRect[][] = []
  let currentBand: AtlasRect[] = []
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

  const out: AtlasRect[] = []
  for (const band of bands) {
    band.sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y))
    out.push(...band)
  }
  return out
}

export function detectOpaqueObjectBounds(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  options: AtlasDetectOptions = {},
): AtlasRect[] {
  const region = options.region
    ? clampAtlasRect(options.region, srcWidth, srcHeight)
    : clampAtlasRect({ x: 0, y: 0, width: srcWidth, height: srcHeight }, srcWidth, srcHeight)
  if (!region) return []

  const isOpaque = buildOpaqueChecker(pixels, srcWidth, srcHeight, {
    transparentColor: options.transparentColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    alphaThreshold: options.alphaThreshold,
    region,
  })
  const rw = region.width
  const rh = region.height
  const visited = new Uint8Array(rw * rh)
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

      visited[localIdx] = 1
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

  const mergeGapPx = Math.max(0, Math.round(options.mergeGapPx ?? 0))
  const merged = mergeNearbyAtlasBoxes(
    rawBoxes,
    mergeGapPx,
    options.mergeOverlapping ?? true,
  )
  const minSize = Math.max(1, Math.round(options.minSize ?? 1))
  const filtered =
    minSize > 1
      ? merged.filter((box) => box.width >= minSize || box.height >= minSize)
      : merged

  return sortAtlasRectsReadingOrder(filtered)
}

export type AtlasPointPickMode = 'island' | 'color-match'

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
  } = {},
): AtlasRect | null {
  if (srcWidth <= 0 || srcHeight <= 0) return null
  const pickMode = options.mode ?? 'island'
  const isOpaque = buildOpaqueChecker(pixels, srcWidth, srcHeight, {
    transparentColor: options.transparentColor,
    colorTolerance: options.colorTolerance,
    autoBgFromBorder: options.autoBgFromBorder,
    alphaThreshold: options.alphaThreshold,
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

    while (qHead < qTail) {
      const cx = queue[qHead++]!
      const cy = queue[qHead++]!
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

    return {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    }
  }

  const mergeGapPx = Math.max(0, Math.round(options.mergeGapPx ?? 0))
  if (mergeGapPx > 0 || options.autoBgFromBorder) {
    const allBoxes = detectOpaqueObjectBounds(pixels, srcWidth, srcHeight, {
      transparentColor: options.transparentColor,
      colorTolerance: options.colorTolerance,
      autoBgFromBorder: options.autoBgFromBorder,
      alphaThreshold: options.alphaThreshold,
      mergeGapPx,
      minSize: 1,
      mergeOverlapping: true,
    })
    const hit = allBoxes.find(
      (b) => seedX >= b.x && seedX < b.x + b.width && seedY >= b.y && seedY < b.y + b.height,
    )
    if (hit) return hit
  }

  // Fast local BFS for single island when mergeGapPx === 0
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

  while (qHead < qTail) {
    const cx = queue[qHead++]!
    const cy = queue[qHead++]!
    if (cx < minX) minX = cx
    if (cy < minY) minY = cy
    if (cx > maxX) maxX = cx
    if (cy > maxY) maxY = cy

    for (let oy = -1; oy <= 1; oy += 1) {
      const ny = cy + oy
      if (ny < 0 || ny >= srcHeight) continue
      for (let ox = -1; ox <= 1; ox += 1) {
        if (ox === 0 && oy === 0) continue
        const nx = cx + ox
        if (nx < 0 || nx >= srcWidth) continue
        const idx = ny * srcWidth + nx
        if (visited[idx] === 1) continue
        visited[idx] = 1
        if (isOpaque(nx, ny)) {
          queue[qTail++] = nx
          queue[qTail++] = ny
        }
      }
    }
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  }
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
