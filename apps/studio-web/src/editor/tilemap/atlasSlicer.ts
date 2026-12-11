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
  readonly alphaThreshold?: number
  readonly mergeGapPx?: number
  readonly minSize?: number
  readonly mergeOverlapping?: boolean
}

function buildOpaqueChecker(
  pixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  transparentColor?: string | null,
  alphaThreshold = 1,
): (x: number, y: number) => boolean {
  const keyRgb = transparentColor ? hexToRgb(transparentColor) : null
  const threshold = Math.max(1, Math.min(255, Math.round(alphaThreshold)))
  return (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= srcW || y >= srcH) return false
    const off = (y * srcW + x) * 4
    const a = pixels[off + 3] ?? 0
    if (a < threshold) return false
    if (
      keyRgb &&
      pixels[off] === keyRgb.r &&
      pixels[off + 1] === keyRgb.g &&
      pixels[off + 2] === keyRgb.b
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
  options: { readonly transparentColor?: string | null; readonly alphaThreshold?: number } = {},
): AtlasRect | null {
  const clamped = clampAtlasRect(rect, srcWidth, srcHeight)
  if (!clamped) return null
  const isOpaque = buildOpaqueChecker(
    pixels,
    srcWidth,
    srcHeight,
    options.transparentColor,
    options.alphaThreshold,
  )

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
        const overlapping = dx === 0 && dy === 0
        const withinGap = gap > 0 && dx <= gap && dy <= gap
        if ((mergeOverlapping && overlapping) || withinGap) {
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

  const isOpaque = buildOpaqueChecker(
    pixels,
    srcWidth,
    srcHeight,
    options.transparentColor,
    options.alphaThreshold,
  )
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

export function detectObjectBoundsAtPoint(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  clickX: number,
  clickY: number,
  options: {
    readonly transparentColor?: string | null
    readonly alphaThreshold?: number
    readonly mergeGapPx?: number
    readonly searchRadius?: number
  } = {},
): AtlasRect | null {
  if (srcWidth <= 0 || srcHeight <= 0) return null
  const isOpaque = buildOpaqueChecker(
    pixels,
    srcWidth,
    srcHeight,
    options.transparentColor,
    options.alphaThreshold,
  )

  const baseX = Math.max(0, Math.min(srcWidth - 1, Math.floor(clickX)))
  const baseY = Math.max(0, Math.min(srcHeight - 1, Math.floor(clickY)))

  let seedX = -1
  let seedY = -1
  if (isOpaque(baseX, baseY)) {
    seedX = baseX
    seedY = baseY
  } else {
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

  const mergeGapPx = Math.max(0, Math.round(options.mergeGapPx ?? 0))
  if (mergeGapPx > 0) {
    const allBoxes = detectOpaqueObjectBounds(pixels, srcWidth, srcHeight, {
      transparentColor: options.transparentColor,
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
