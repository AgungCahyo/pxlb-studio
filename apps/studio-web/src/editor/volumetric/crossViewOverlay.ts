import {
  VOLUMETRIC_FACE_IDS,
  getVolumetricFaceResolution,
  type Palette,
  type PixelBuffer,
  type ProjectDocument,
  type VolumetricDimensions,
  type VolumetricFaceId,
} from '@pxlb/document'
import {
  faceCoordToVoxel,
  getFaceAxisBasis,
  getOppositeFaceId,
  voxelToFaceCoord,
  type Vec3,
} from '@pxlb/volumetric'

export const DEFAULT_VOLUMETRIC_ONION_SKIN_OPACITY = 0.35
export const MIN_VOLUMETRIC_ONION_SKIN_OPACITY = 0.1
export const MAX_VOLUMETRIC_ONION_SKIN_OPACITY = 0.75

export type VolumetricReferenceRelation = 'opposite' | 'left' | 'right' | 'top' | 'bottom'

export const VOLUMETRIC_REFERENCE_COLORS: Readonly<Record<VolumetricFaceId, string>> = {
  front: '#38bdf8',
  back: '#fb923c',
  right: '#f472b6',
  left: '#34d399',
  top: '#facc15',
  bottom: '#a78bfa',
}

export interface VolumetricOnionSkinSettings {
  readonly enabled: boolean
  readonly opacity: number
  readonly showAlignmentGuides: boolean
  readonly visibleFaces: Readonly<Record<VolumetricFaceId, boolean>>
}

export interface VolumetricProjectionBounds {
  readonly minU: number
  readonly maxU: number
  readonly minV: number
  readonly maxV: number
}

export interface VolumetricReferenceFaceProjection {
  readonly faceId: VolumetricFaceId
  readonly relation: VolumetricReferenceRelation
  readonly colorHex: string
  readonly enabledInSettings: boolean
  readonly faceVisibleInDoc: boolean
  readonly paintedCount: number
  readonly projectedPixelCount: number
  readonly hasProjectedPixels: boolean
  /** Straight RGBA [R, G, B, A] of spatially projected pixels aligned to active face (width x height) */
  readonly rgba: Uint8ClampedArray
  /** 1 where this reference face projects onto (u, v), 0 otherwise */
  readonly silhouetteMask: Uint8Array
  /** SVG contour path in document coordinates [0..width, 0..height] around projected silhouette */
  readonly outlinePath: string
  /** Shared-axis guide lines (row indices for left/right, col indices for top/bottom) */
  readonly guideCoords: readonly number[]
  /** Bounding box of projected silhouette in active face coordinates */
  readonly bounds: VolumetricProjectionBounds | null
}

export interface VolumetricCrossViewOverlay {
  readonly activeFaceId: VolumetricFaceId
  readonly oppositeFaceId: VolumetricFaceId
  readonly referenceOrder: readonly VolumetricFaceId[]
  readonly width: number
  readonly height: number
  /** Straight RGBA [R, G, B, A] of opposite face aligned to activeFaceId's (u, v) grid */
  readonly oppositeRgba: Uint8ClampedArray
  readonly hasOppositePixels: boolean
  /** Tinted, contour-emphasized composited RGBA [R, G, B, A] across enabled reference views */
  readonly projectedRgba: Uint8ClampedArray
  readonly hasProjectedPixels: boolean
  /** 1 where active face has an opaque painted pixel (used to keep active strokes visually dominant) */
  readonly activeOpaqueMask: Uint8Array
  /** Per-face projection breakdown for each of the 5 non-active orthographic views */
  readonly perFaceProjections: Readonly<
    Record<VolumetricFaceId, VolumetricReferenceFaceProjection | undefined>
  >
  /** Y coordinates (0..height-1) that have painted pixels in enabled orthogonal row-sharing faces */
  readonly rowGuideLines: readonly number[]
  /** X coordinates (0..width-1) that have painted pixels in enabled orthogonal column-sharing faces */
  readonly colGuideLines: readonly number[]
  /** Number of non-transparent pixels currently painted on each of the 6 orthographic faces */
  readonly facePaintCounts: Readonly<Record<VolumetricFaceId, number>>
}

export interface ComputeVolumetricCrossViewOverlayOptions {
  readonly visibleFaces?: Partial<Readonly<Record<VolumetricFaceId, boolean>>> | undefined
}

export function getVolumetricReferenceColor(faceId: VolumetricFaceId): string {
  return VOLUMETRIC_REFERENCE_COLORS[faceId]
}

export function createDefaultVolumetricOnionSkinSettings(): VolumetricOnionSkinSettings {
  return {
    enabled: true,
    opacity: DEFAULT_VOLUMETRIC_ONION_SKIN_OPACITY,
    showAlignmentGuides: true,
    visibleFaces: {
      front: true,
      back: true,
      right: true,
      left: true,
      top: true,
      bottom: true,
    },
  }
}

export function clampVolumetricOnionSkinOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOLUMETRIC_ONION_SKIN_OPACITY
  return Math.max(
    MIN_VOLUMETRIC_ONION_SKIN_OPACITY,
    Math.min(MAX_VOLUMETRIC_ONION_SKIN_OPACITY, Number(value.toFixed(2))),
  )
}

export type VolumetricOnionSkinPreset = 'off' | 'adjacent' | 'opposite' | 'all' | 'custom'

export function resolveOnionSkinPreset(
  settings: VolumetricOnionSkinSettings,
  activeFaceId: VolumetricFaceId,
): VolumetricOnionSkinPreset {
  if (!settings.enabled) return 'off'
  const oppId = getOppositeFaceId(activeFaceId)
  const otherFaces = VOLUMETRIC_FACE_IDS.filter((f) => f !== activeFaceId)
  const adjacentFaces = otherFaces.filter((f) => f !== oppId)
  const oppOn = settings.visibleFaces[oppId] !== false
  const allAdjOn = adjacentFaces.every((f) => settings.visibleFaces[f] !== false)
  const allAdjOff = adjacentFaces.every((f) => settings.visibleFaces[f] === false)
  if (oppOn && allAdjOn) return 'all'
  if (!oppOn && allAdjOn) return 'adjacent'
  if (oppOn && allAdjOff) return 'opposite'
  return 'custom'
}

export function applyOnionSkinPreset(
  preset: Exclude<VolumetricOnionSkinPreset, 'custom'>,
  activeFaceId: VolumetricFaceId,
  current: VolumetricOnionSkinSettings,
): VolumetricOnionSkinSettings {
  if (preset === 'off') {
    return { ...current, enabled: false }
  }
  const oppId = getOppositeFaceId(activeFaceId)
  if (preset === 'all') {
    return {
      ...current,
      enabled: true,
      visibleFaces: {
        front: true,
        back: true,
        right: true,
        left: true,
        top: true,
        bottom: true,
      },
    }
  }
  if (preset === 'opposite') {
    return {
      ...current,
      enabled: true,
      visibleFaces: {
        front: oppId === 'front' || activeFaceId === 'front',
        back: oppId === 'back' || activeFaceId === 'back',
        right: oppId === 'right' || activeFaceId === 'right',
        left: oppId === 'left' || activeFaceId === 'left',
        top: oppId === 'top' || activeFaceId === 'top',
        bottom: oppId === 'bottom' || activeFaceId === 'bottom',
      },
    }
  }
  return {
    ...current,
    enabled: true,
    visibleFaces: {
      front: oppId !== 'front',
      back: oppId !== 'back',
      right: oppId !== 'right',
      left: oppId !== 'left',
      top: oppId !== 'top',
      bottom: oppId !== 'bottom',
    },
  }
}

function dotVec3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

export function getVolumetricReferenceRelation(
  activeFaceId: VolumetricFaceId,
  refFaceId: VolumetricFaceId,
  dimensions: VolumetricDimensions,
): VolumetricReferenceRelation | null {
  if (activeFaceId === refFaceId) return null
  const basisA = getFaceAxisBasis(activeFaceId, dimensions)
  const basisR = getFaceAxisBasis(refFaceId, dimensions)
  if (dotVec3(basisA.outwardNormal, basisR.outwardNormal) === -1) {
    return 'opposite'
  }
  const dotU = dotVec3(basisR.outwardNormal, basisA.tangentU)
  const dotV = dotVec3(basisR.outwardNormal, basisA.tangentV)
  if (dotU > 0.5) return 'right'
  if (dotU < -0.5) return 'left'
  if (dotV > 0.5) return 'bottom'
  return 'top'
}

export function getOrderedReferenceFaceIds(
  activeFaceId: VolumetricFaceId,
  dimensions: VolumetricDimensions = { width: 16, height: 16, depth: 16 },
): readonly VolumetricFaceId[] {
  const rank: Record<VolumetricReferenceRelation, number> = {
    opposite: 0,
    top: 1,
    bottom: 2,
    left: 3,
    right: 4,
  }
  return VOLUMETRIC_FACE_IDS.filter((id) => id !== activeFaceId).sort((a, b) => {
    const relA = getVolumetricReferenceRelation(activeFaceId, a, dimensions) ?? 'right'
    const relB = getVolumetricReferenceRelation(activeFaceId, b, dimensions) ?? 'right'
    return rank[relA] - rank[relB]
  })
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

function thresholdOrOne(alphaThreshold: number): number {
  return Math.max(1, alphaThreshold)
}

function buildSilhouetteOutlinePath(
  mask: Uint8Array,
  width: number,
  height: number,
): string {
  const segments: string[] = []
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * width
    for (let x = 0; x < width; x += 1) {
      if (mask[rowOff + x] !== 1) continue
      if (y === 0 || mask[(y - 1) * width + x] !== 1) {
        segments.push(`M${x} ${y}H${x + 1}`)
      }
      if (y === height - 1 || mask[(y + 1) * width + x] !== 1) {
        segments.push(`M${x} ${y + 1}H${x + 1}`)
      }
      if (x === 0 || mask[rowOff + x - 1] !== 1) {
        segments.push(`M${x} ${y}V${y + 1}`)
      }
      if (x === width - 1 || mask[rowOff + x + 1] !== 1) {
        segments.push(`M${x + 1} ${y}V${y + 1}`)
      }
    }
  }
  return segments.join('')
}

function computeMaskBounds(
  mask: Uint8Array,
  width: number,
  height: number,
): VolumetricProjectionBounds | null {
  let minU = width
  let maxU = -1
  let minV = height
  let maxV = -1
  for (let v = 0; v < height; v += 1) {
    const rowOff = v * width
    for (let u = 0; u < width; u += 1) {
      if (mask[rowOff + u] !== 1) continue
      if (u < minU) minU = u
      if (u > maxU) maxU = u
      if (v < minV) minV = v
      if (v > maxV) maxV = v
    }
  }
  if (maxU < minU || maxV < minV) return null
  return { minU, maxU, minV, maxV }
}

function isBoundaryPixel(mask: Uint8Array, u: number, v: number, width: number, height: number): boolean {
  if (u === 0 || u === width - 1 || v === 0 || v === height - 1) return true
  const idx = v * width + u
  return (
    mask[idx - 1] !== 1 ||
    mask[idx + 1] !== 1 ||
    mask[idx - width] !== 1 ||
    mask[idx + width] !== 1
  )
}

function compositeBoundedPixelOver(
  dst: Uint8ClampedArray,
  dOff: number,
  r: number,
  g: number,
  b: number,
  a: number,
  maxAlpha: number,
): void {
  if (a <= 0) return
  const srcA = a / 255
  const dstA = (dst[dOff + 3] ?? 0) / 255
  const outA = srcA + dstA * (1 - srcA)
  if (outA <= 0) return
  const sr = dst[dOff] ?? 0
  const sg = dst[dOff + 1] ?? 0
  const sb = dst[dOff + 2] ?? 0
  dst[dOff] = Math.round((r * srcA + sr * dstA * (1 - srcA)) / outA)
  dst[dOff + 1] = Math.round((g * srcA + sg * dstA * (1 - srcA)) / outA)
  dst[dOff + 2] = Math.round((b * srcA + sb * dstA * (1 - srcA)) / outA)
  dst[dOff + 3] = Math.min(maxAlpha, Math.round(outA * 255))
}

function projectOppositeFaceToActiveGrid(
  activeFaceId: VolumetricFaceId,
  refFaceId: VolumetricFaceId,
  width: number,
  height: number,
  dims: VolumetricDimensions,
  refRgba: Uint8ClampedArray,
  alphaThreshold: number,
): {
  readonly rgba: Uint8ClampedArray
  readonly silhouetteMask: Uint8Array
  readonly projectedPixelCount: number
} {
  const rgba = new Uint8ClampedArray(width * height * 4)
  const silhouetteMask = new Uint8Array(width * height)
  const { width: refW } = getVolumetricFaceResolution(dims, refFaceId)
  const threshold = thresholdOrOne(alphaThreshold)
  let projectedPixelCount = 0

  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const voxel = faceCoordToVoxel(activeFaceId, u, v, 0, dims)
      const refCoord = voxelToFaceCoord(voxel.vx, voxel.vy, voxel.vz, refFaceId, dims)
      const sOff = (refCoord.v * refW + refCoord.u) * 4
      const a = refRgba[sOff + 3] ?? 0
      if (a < threshold) continue
      const idx = v * width + u
      const dOff = idx * 4
      rgba[dOff] = refRgba[sOff] ?? 0
      rgba[dOff + 1] = refRgba[sOff + 1] ?? 0
      rgba[dOff + 2] = refRgba[sOff + 2] ?? 0
      rgba[dOff + 3] = a
      silhouetteMask[idx] = 1
      projectedPixelCount += 1
    }
  }

  return { rgba, silhouetteMask, projectedPixelCount }
}

/**
 * Projects an orthogonal face across the active canvas using canonical 3D voxel
 * coordinates (`faceCoordToVoxel` -> `voxelToFaceCoord`).
 *
 * - The shared spatial axis maps 1:1 to exact pixel rows (`left`/`right`) or columns (`top`/`bottom`).
 * - The perpendicular depth axis (`0..depthExtent-1` starting from the touching face edge)
 *   unfolds across the full orthogonal canvas span (`0..width-1` or `0..height-1`) using
 *   interval coverage so non-square dimensions never clip or drop thin 1px silhouettes.
 */
function projectOrthogonalFaceToActiveGrid(
  activeFaceId: VolumetricFaceId,
  refFaceId: VolumetricFaceId,
  relation: Exclude<VolumetricReferenceRelation, 'opposite'>,
  width: number,
  height: number,
  dims: VolumetricDimensions,
  refRgba: Uint8ClampedArray,
  alphaThreshold: number,
): {
  readonly rgba: Uint8ClampedArray
  readonly silhouetteMask: Uint8Array
  readonly projectedPixelCount: number
  readonly guideCoords: readonly number[]
} {
  const rgba = new Uint8ClampedArray(width * height * 4)
  const silhouetteMask = new Uint8Array(width * height)
  const { depthExtent } = getFaceAxisBasis(activeFaceId, dims)
  const { width: refW } = getVolumetricFaceResolution(dims, refFaceId)
  const threshold = thresholdOrOne(alphaThreshold)
  const guideSet = new Set<number>()
  let projectedPixelCount = 0

  const isRowNeighbor = relation === 'left' || relation === 'right'
  const spanLen = isRowNeighbor ? width : height

  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const posFromEdge =
        relation === 'left'
          ? u
          : relation === 'right'
            ? width - 1 - u
            : relation === 'top'
              ? v
              : height - 1 - v

      const dStart = Math.min(
        depthExtent - 1,
        Math.max(0, Math.floor((posFromEdge / spanLen) * depthExtent)),
      )
      const dEnd = Math.min(
        depthExtent - 1,
        Math.max(dStart, Math.ceil(((posFromEdge + 1) / spanLen) * depthExtent) - 1),
      )

      const sampleU = relation === 'left' ? 0 : relation === 'right' ? width - 1 : u
      const sampleV = relation === 'top' ? 0 : relation === 'bottom' ? height - 1 : v

      let bestR = 0
      let bestG = 0
      let bestB = 0
      let bestA = 0

      for (let d = dStart; d <= dEnd; d += 1) {
        const voxel = faceCoordToVoxel(activeFaceId, sampleU, sampleV, d, dims)
        const refCoord = voxelToFaceCoord(voxel.vx, voxel.vy, voxel.vz, refFaceId, dims)
        const sOff = (refCoord.v * refW + refCoord.u) * 4
        const a = refRgba[sOff + 3] ?? 0
        if (a >= threshold && a > bestA) {
          bestR = refRgba[sOff] ?? 0
          bestG = refRgba[sOff + 1] ?? 0
          bestB = refRgba[sOff + 2] ?? 0
          bestA = a
        }
      }

      if (bestA < threshold) continue

      const idx = v * width + u
      const dOff = idx * 4
      rgba[dOff] = bestR
      rgba[dOff + 1] = bestG
      rgba[dOff + 2] = bestB
      rgba[dOff + 3] = bestA
      silhouetteMask[idx] = 1
      projectedPixelCount += 1
      guideSet.add(isRowNeighbor ? v : u)
    }
  }

  const guideCoords = Array.from(guideSet).sort((a, b) => a - b)
  return { rgba, silhouetteMask, projectedPixelCount, guideCoords }
}

/**
 * Computes non-destructive cross-view Onion Skin projections and alignment guides
 * across all 5 other orthographic faces in canonical 3D voxel space (`W x H x D`).
 */
export function computeVolumetricCrossViewOverlay(
  doc: ProjectDocument,
  activeFaceId: VolumetricFaceId,
  options: ComputeVolumetricCrossViewOverlayOptions = {},
): VolumetricCrossViewOverlay | null {
  if (!doc.volumetric) return null
  const vol = doc.volumetric
  const threshold = vol.reconstruction.alphaThreshold
  const oppositeFaceId = getOppositeFaceId(activeFaceId)
  const { width, height } = getVolumetricFaceResolution(vol.dimensions, activeFaceId)
  const referenceOrder = getOrderedReferenceFaceIds(activeFaceId, vol.dimensions)

  const rgbaMap = {} as Record<VolumetricFaceId, Uint8ClampedArray>
  const facePaintCounts = {} as Record<VolumetricFaceId, number>

  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const face = vol.faces[faceId]
    rgbaMap[faceId] = resolveBufferRgba(face.buffer, doc.palette)
    facePaintCounts[faceId] = countVolumetricFacePaintedPixels(face.buffer, threshold)
  }

  const activeRgba = rgbaMap[activeFaceId]
  const activeOpaqueMask = new Uint8Array(width * height)
  const minThreshold = thresholdOrOne(threshold)
  for (let i = 0; i < width * height; i += 1) {
    if ((activeRgba[i * 4 + 3] ?? 0) >= minThreshold) {
      activeOpaqueMask[i] = 1
    }
  }

  const oppositeRgba = new Uint8ClampedArray(width * height * 4)
  let hasOppositePixels = false
  const projectedRgba = new Uint8ClampedArray(width * height * 4)
  let hasProjectedPixels = false
  const perFaceProjections = {} as Record<
    VolumetricFaceId,
    VolumetricReferenceFaceProjection | undefined
  >
  const rowSet = new Set<number>()
  const colSet = new Set<number>()

  for (const refFaceId of referenceOrder) {
    const refFace = vol.faces[refFaceId]
    const relation = getVolumetricReferenceRelation(activeFaceId, refFaceId, vol.dimensions)
    if (relation === null) continue
    const colorHex = getVolumetricReferenceColor(refFaceId)
    const enabledInSettings = options.visibleFaces?.[refFaceId] ?? true
    const faceVisibleInDoc = refFace.visible
    const paintedCount = facePaintCounts[refFaceId]
    const shouldProject = enabledInSettings && faceVisibleInDoc && paintedCount > 0

    if (!shouldProject) {
      perFaceProjections[refFaceId] = {
        faceId: refFaceId,
        relation,
        colorHex,
        enabledInSettings,
        faceVisibleInDoc,
        paintedCount,
        projectedPixelCount: 0,
        hasProjectedPixels: false,
        rgba: new Uint8ClampedArray(width * height * 4),
        silhouetteMask: new Uint8Array(width * height),
        outlinePath: '',
        guideCoords: [],
        bounds: null,
      }
      continue
    }

    if (relation === 'opposite') {
      const opp = projectOppositeFaceToActiveGrid(
        activeFaceId,
        refFaceId,
        width,
        height,
        vol.dimensions,
        rgbaMap[refFaceId],
        threshold,
      )
      oppositeRgba.set(opp.rgba)
      hasOppositePixels = opp.projectedPixelCount > 0
      perFaceProjections[refFaceId] = {
        faceId: refFaceId,
        relation,
        colorHex,
        enabledInSettings,
        faceVisibleInDoc,
        paintedCount,
        projectedPixelCount: opp.projectedPixelCount,
        hasProjectedPixels: opp.projectedPixelCount > 0,
        rgba: opp.rgba,
        silhouetteMask: opp.silhouetteMask,
        outlinePath:
          opp.projectedPixelCount > 0
            ? buildSilhouetteOutlinePath(opp.silhouetteMask, width, height)
            : '',
        guideCoords: [],
        bounds:
          opp.projectedPixelCount > 0
            ? computeMaskBounds(opp.silhouetteMask, width, height)
            : null,
      }
    } else {
      const ortho = projectOrthogonalFaceToActiveGrid(
        activeFaceId,
        refFaceId,
        relation,
        width,
        height,
        vol.dimensions,
        rgbaMap[refFaceId],
        threshold,
      )
      if (relation === 'left' || relation === 'right') {
        for (const r of ortho.guideCoords) rowSet.add(r)
      } else {
        for (const c of ortho.guideCoords) colSet.add(c)
      }
      perFaceProjections[refFaceId] = {
        faceId: refFaceId,
        relation,
        colorHex,
        enabledInSettings,
        faceVisibleInDoc,
        paintedCount,
        projectedPixelCount: ortho.projectedPixelCount,
        hasProjectedPixels: ortho.projectedPixelCount > 0,
        rgba: ortho.rgba,
        silhouetteMask: ortho.silhouetteMask,
        outlinePath:
          ortho.projectedPixelCount > 0
            ? buildSilhouetteOutlinePath(ortho.silhouetteMask, width, height)
            : '',
        guideCoords: ortho.guideCoords,
        bounds:
          ortho.projectedPixelCount > 0
            ? computeMaskBounds(ortho.silhouetteMask, width, height)
            : null,
      }
    }
  }

  // Composite tinted, contour-emphasized layers so silhouettes remain distinct & checkerboard stays legible
  const compositeLayerOrder = [
    oppositeFaceId,
    ...referenceOrder.filter((id) => id !== oppositeFaceId),
  ]

  for (const refFaceId of compositeLayerOrder) {
    const proj = perFaceProjections[refFaceId]
    if (!proj?.hasProjectedPixels) continue
    const [tintR, tintG, tintB] = parseHexRgb(proj.colorHex)
    const src = proj.rgba
    const mask = proj.silhouetteMask

    for (let v = 0; v < height; v += 1) {
      for (let u = 0; u < width; u += 1) {
        const idx = v * width + u
        if (mask[idx] !== 1) continue
        const off = idx * 4
        const srcA = src[off + 3] ?? 0
        if (srcA <= 0) continue

        // Blend source color (38%) with distinguishable per-face reference color (62%)
        const sr = src[off] ?? 0
        const sg = src[off + 1] ?? 0
        const sb = src[off + 2] ?? 0
        const r = Math.round(sr * 0.38 + tintR * 0.62)
        const g = Math.round(sg * 0.38 + tintG * 0.62)
        const b = Math.round(sb * 0.38 + tintB * 0.62)

        // Emphasize silhouette contours while keeping interior fill light over the checkerboard
        const isEdge = isBoundaryPixel(mask, u, v, width, height)
        const layerAlpha = Math.round(srcA * (isEdge ? 0.92 : 0.38))
        const maxAccumAlpha = isEdge ? 245 : 148
        compositeBoundedPixelOver(projectedRgba, off, r, g, b, layerAlpha, maxAccumAlpha)
        hasProjectedPixels = true
      }
    }
  }

  const rowGuideLines = Array.from(rowSet).sort((a, b) => a - b)
  const colGuideLines = Array.from(colSet).sort((a, b) => a - b)

  return {
    activeFaceId,
    oppositeFaceId,
    referenceOrder,
    width,
    height,
    oppositeRgba,
    hasOppositePixels,
    projectedRgba,
    hasProjectedPixels,
    activeOpaqueMask,
    perFaceProjections,
    rowGuideLines,
    colGuideLines,
    facePaintCounts,
  }
}
