import {
  decodeTilePixelMask,
  encodeTilePixelMask,
  isFullTilePixelMask,
} from '@pxlb/document'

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

export function parseHexRgbColor(
  hex: string | null | undefined,
): { readonly r: number; readonly g: number; readonly b: number; readonly a: number } | null {
  if (typeof hex !== 'string') return null
  const clean = hex.trim().replace(/^#/, '')
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0]! + clean[0]!, 16)
    const g = Number.parseInt(clean[1]! + clean[1]!, 16)
    const b = Number.parseInt(clean[2]! + clean[2]!, 16)
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null
    return { r, g, b, a: 255 }
  }
  if (clean.length === 6 || clean.length === 8) {
    const r = Number.parseInt(clean.slice(0, 2), 16)
    const g = Number.parseInt(clean.slice(2, 4), 16)
    const b = Number.parseInt(clean.slice(4, 6), 16)
    const a = clean.length === 8 ? Number.parseInt(clean.slice(6, 8), 16) : 255
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) || Number.isNaN(a)) return null
    return { r, g, b, a }
  }
  return null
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
