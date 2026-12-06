import {
  VOLUMETRIC_FACE_IDS,
  getVolumetricFaceResolution,
  type Palette,
  type PixelBuffer,
  type ProjectDocument,
  type VolumetricDimensions,
  type VolumetricFaceId,
} from '@pxlb/document'
import { getOppositeFaceId } from '@pxlb/volumetric'

export interface VolumetricCrossViewOverlay {
  readonly activeFaceId: VolumetricFaceId
  readonly oppositeFaceId: VolumetricFaceId
  readonly width: number
  readonly height: number
  /** Straight RGBA [R, G, B, A] of opposite face aligned to activeFaceId's (u, v) grid */
  readonly oppositeRgba: Uint8ClampedArray
  readonly hasOppositePixels: boolean
  /** Y coordinates (0..height-1) that have painted pixels in orthogonal row-sharing faces */
  readonly rowGuideLines: readonly number[]
  /** X coordinates (0..width-1) that have painted pixels in orthogonal column-sharing faces */
  readonly colGuideLines: readonly number[]
  /** Number of non-transparent pixels currently painted on each of the 6 orthographic faces */
  readonly facePaintCounts: Readonly<Record<VolumetricFaceId, number>>
}

function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  if (clean.length !== 6) return [0, 0, 0] as const
  return [
    Number.parseInt(clean.slice(0, 2), 16) || 0,
    Number.parseInt(clean.slice(2, 4), 16) || 0,
    Number.parseInt(clean.slice(4, 6), 16) || 0,
  ] as const
}

function resolveBufferRgba(buffer: PixelBuffer, palette: Palette): Uint8ClampedArray {
  const raw = buffer.data.toUint8Array()
  if (buffer.kind === 'rgba8') {
    return new Uint8ClampedArray(raw.buffer, raw.byteOffset, raw.byteLength)
  }
  const pixelCount = buffer.width * buffer.height
  const out = new Uint8ClampedArray(pixelCount * 4)
  const paletteRgb = palette.colors.map(parseHexRgb)
  for (let i = 0; i < pixelCount; i += 1) {
    const idx = raw[i] ?? 0
    if (idx === 0) continue
    const rgb = paletteRgb[idx]
    if (!rgb) continue
    const off = i * 4
    out[off] = rgb[0]
    out[off + 1] = rgb[1]
    out[off + 2] = rgb[2]
    out[off + 3] = 255
  }
  return out
}

export function countVolumetricFacePaintedPixels(
  buffer: PixelBuffer,
  alphaThreshold = 16,
): number {
  const raw = buffer.data.toUint8Array()
  let count = 0
  if (buffer.kind === 'indexed8') {
    for (let i = 0; i < raw.length; i += 1) {
      if ((raw[i] ?? 0) !== 0) count += 1
    }
    return count
  }
  for (let i = 3; i < raw.length; i += 4) {
    if ((raw[i] ?? 0) >= alphaThreshold) count += 1
  }
  return count
}

function mapOppositePixelCoord(
  faceId: VolumetricFaceId,
  u: number,
  v: number,
  faceW: number,
  faceH: number,
): readonly [number, number] {
  if (faceId === 'top' || faceId === 'bottom') {
    return [u, faceH - 1 - v]
  }
  return [faceW - 1 - u, v]
}

function isOrthogonalRowPainted(
  faceId: VolumetricFaceId,
  v: number,
  dims: VolumetricDimensions,
  rgbaMap: Readonly<Record<VolumetricFaceId, Uint8ClampedArray>>,
  alphaThreshold: number,
): boolean {
  const { width: W, height: H, depth: D } = dims
  switch (faceId) {
    case 'front':
    case 'back': {
      // Orthogonal row faces: right (D x H), left (D x H) sharing v = H - 1 - vy
      const rowOff = v * D
      for (const orthoId of ['right', 'left'] as const) {
        const buf = rgbaMap[orthoId]
        for (let x = 0; x < D; x += 1) {
          if ((buf[(rowOff + x) * 4 + 3] ?? 0) >= alphaThreshold) return true
        }
      }
      return false
    }
    case 'right':
    case 'left': {
      // Orthogonal row faces: front (W x H), back (W x H) sharing v = H - 1 - vy
      const rowOff = v * W
      for (const orthoId of ['front', 'back'] as const) {
        const buf = rgbaMap[orthoId]
        for (let x = 0; x < W; x += 1) {
          if ((buf[(rowOff + x) * 4 + 3] ?? 0) >= alphaThreshold) return true
        }
      }
      return false
    }
    case 'top': {
      // Orthogonal row faces: right (u = D - 1 - vz), left (u = vz) for vz = v
      const rightBuf = rgbaMap.right
      const leftBuf = rgbaMap.left
      const uRight = D - 1 - v
      const uLeft = v
      for (let vy = 0; vy < H; vy += 1) {
        if ((rightBuf[(vy * D + uRight) * 4 + 3] ?? 0) >= alphaThreshold) return true
        if ((leftBuf[(vy * D + uLeft) * 4 + 3] ?? 0) >= alphaThreshold) return true
      }
      return false
    }
    case 'bottom': {
      // vz = D - 1 - v -> right (u = v), left (u = D - 1 - v)
      const rightBuf = rgbaMap.right
      const leftBuf = rgbaMap.left
      const uRight = v
      const uLeft = D - 1 - v
      for (let vy = 0; vy < H; vy += 1) {
        if ((rightBuf[(vy * D + uRight) * 4 + 3] ?? 0) >= alphaThreshold) return true
        if ((leftBuf[(vy * D + uLeft) * 4 + 3] ?? 0) >= alphaThreshold) return true
      }
      return false
    }
  }
}

function isOrthogonalColPainted(
  faceId: VolumetricFaceId,
  u: number,
  dims: VolumetricDimensions,
  rgbaMap: Readonly<Record<VolumetricFaceId, Uint8ClampedArray>>,
  alphaThreshold: number,
): boolean {
  const { width: W, height: H, depth: D } = dims
  switch (faceId) {
    case 'front':
    case 'back': {
      // vx = u (front) or W - 1 - u (back); top & bottom share u = vx
      const vx = faceId === 'front' ? u : W - 1 - u
      const topBuf = rgbaMap.top
      const bottomBuf = rgbaMap.bottom
      for (let y = 0; y < D; y += 1) {
        if ((topBuf[(y * W + vx) * 4 + 3] ?? 0) >= alphaThreshold) return true
        if ((bottomBuf[(y * W + vx) * 4 + 3] ?? 0) >= alphaThreshold) return true
      }
      return false
    }
    case 'right':
    case 'left': {
      // vz = D - 1 - u (right) or u (left); top uses vTop = vz, bottom uses vBottom = D - 1 - vz
      const vz = faceId === 'right' ? D - 1 - u : u
      const vTopOff = vz * W
      const vBottomOff = (D - 1 - vz) * W
      const topBuf = rgbaMap.top
      const bottomBuf = rgbaMap.bottom
      for (let vx = 0; vx < W; vx += 1) {
        if ((topBuf[(vTopOff + vx) * 4 + 3] ?? 0) >= alphaThreshold) return true
        if ((bottomBuf[(vBottomOff + vx) * 4 + 3] ?? 0) >= alphaThreshold) return true
      }
      return false
    }
    case 'top':
    case 'bottom': {
      // vx = u -> front uses uFront = u, back uses uBack = W - 1 - u
      const uFront = u
      const uBack = W - 1 - u
      const frontBuf = rgbaMap.front
      const backBuf = rgbaMap.back
      for (let vSide = 0; vSide < H; vSide += 1) {
        if ((frontBuf[(vSide * W + uFront) * 4 + 3] ?? 0) >= alphaThreshold) return true
        if ((backBuf[(vSide * W + uBack) * 4 + 3] ?? 0) >= alphaThreshold) return true
      }
      return false
    }
  }
}

/**
 * Computes non-destructive cross-view alignment reference data for the active volumetric
 * orthographic face:
 * - `oppositeRgba`: pixel-aligned ghost projection of the opposite face in canonical 3D voxel space
 * - `rowGuideLines` / `colGuideLines`: shared world-axis rows/columns occupied in orthogonal views
 * - `facePaintCounts`: pixel counts per face for switcher status indicators
 */
export function computeVolumetricCrossViewOverlay(
  doc: ProjectDocument,
  activeFaceId: VolumetricFaceId,
): VolumetricCrossViewOverlay | null {
  if (!doc.volumetric) return null
  const vol = doc.volumetric
  const threshold = vol.reconstruction.alphaThreshold
  const oppositeFaceId = getOppositeFaceId(activeFaceId)
  const { width, height } = getVolumetricFaceResolution(vol.dimensions, activeFaceId)

  const rgbaMap = {} as Record<VolumetricFaceId, Uint8ClampedArray>
  const facePaintCounts = {} as Record<VolumetricFaceId, number>

  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const face = vol.faces[faceId]
    rgbaMap[faceId] = resolveBufferRgba(face.buffer, doc.palette)
    facePaintCounts[faceId] = countVolumetricFacePaintedPixels(face.buffer, threshold)
  }

  const oppositeFace = vol.faces[oppositeFaceId]
  const oppositeSrc = rgbaMap[oppositeFaceId]
  const oppositeRgba = new Uint8ClampedArray(width * height * 4)
  let hasOppositePixels = false

  if (oppositeFace.visible && facePaintCounts[oppositeFaceId] > 0) {
    for (let v = 0; v < height; v += 1) {
      for (let u = 0; u < width; u += 1) {
        const [ou, ov] = mapOppositePixelCoord(activeFaceId, u, v, width, height)
        const sOff = (ov * width + ou) * 4
        const a = oppositeSrc[sOff + 3] ?? 0
        if (a < threshold) continue
        const dOff = (v * width + u) * 4
        oppositeRgba[dOff] = oppositeSrc[sOff] ?? 0
        oppositeRgba[dOff + 1] = oppositeSrc[sOff + 1] ?? 0
        oppositeRgba[dOff + 2] = oppositeSrc[sOff + 2] ?? 0
        oppositeRgba[dOff + 3] = a
        hasOppositePixels = true
      }
    }
  }

  const rowGuideLines: number[] = []
  for (let v = 0; v < height; v += 1) {
    if (isOrthogonalRowPainted(activeFaceId, v, vol.dimensions, rgbaMap, threshold)) {
      rowGuideLines.push(v)
    }
  }

  const colGuideLines: number[] = []
  for (let u = 0; u < width; u += 1) {
    if (isOrthogonalColPainted(activeFaceId, u, vol.dimensions, rgbaMap, threshold)) {
      colGuideLines.push(u)
    }
  }

  return {
    activeFaceId,
    oppositeFaceId,
    width,
    height,
    oppositeRgba,
    hasOppositePixels,
    rowGuideLines,
    colGuideLines,
    facePaintCounts,
  }
}
