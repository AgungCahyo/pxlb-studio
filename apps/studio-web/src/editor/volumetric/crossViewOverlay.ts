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

export interface VolumetricOnionSkinSettings {
  readonly enabled: boolean
  readonly opacity: number
  readonly showAlignmentGuides: boolean
  readonly visibleFaces: Readonly<Record<VolumetricFaceId, boolean>>
}

export interface VolumetricReferenceFaceProjection {
  readonly faceId: VolumetricFaceId
  readonly relation: VolumetricReferenceRelation
  readonly enabledInSettings: boolean
  readonly faceVisibleInDoc: boolean
  readonly paintedCount: number
  readonly projectedPixelCount: number
  readonly hasProjectedPixels: boolean
  /** Straight RGBA [R, G, B, A] aligned to the active face's (width x height) grid */
  readonly rgba: Uint8ClampedArray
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
  /** Composited RGBA [R, G, B, A] across all currently enabled reference views */
  readonly projectedRgba: Uint8ClampedArray
  readonly hasProjectedPixels: boolean
  /** 1 where active face has an opaque painted pixel (used to keep active strokes visually dominant) */
  readonly activeOpaqueMask: Uint8Array
  /** Per-face projection breakdown for each of the 5 non-active orthographic views */
  readonly perFaceProjections: Readonly<Record<VolumetricFaceId, VolumetricReferenceFaceProjection | undefined>>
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

function compositePixelOver(
  dst: Uint8ClampedArray,
  dOff: number,
  r: number,
  g: number,
  b: number,
  a: number,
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
  dst[dOff + 3] = Math.round(outA * 255)
}

function projectOppositeFaceToActiveGrid(
  activeFaceId: VolumetricFaceId,
  refFaceId: VolumetricFaceId,
  width: number,
  height: number,
  dims: VolumetricDimensions,
  refRgba: Uint8ClampedArray,
  alphaThreshold: number,
): { readonly rgba: Uint8ClampedArray; readonly projectedPixelCount: number } {
  const rgba = new Uint8ClampedArray(width * height * 4)
  const { width: refW } = getVolumetricFaceResolution(dims, refFaceId)
  let projectedPixelCount = 0

  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const voxel = faceCoordToVoxel(activeFaceId, u, v, 0, dims)
      const refCoord = voxelToFaceCoord(voxel.vx, voxel.vy, voxel.vz, refFaceId, dims)
      const sOff = (refCoord.v * refW + refCoord.u) * 4
      const a = refRgba[sOff + 3] ?? 0
      if (a < thresholdOrOne(alphaThreshold)) continue
      const dOff = (v * width + u) * 4
      rgba[dOff] = refRgba[sOff] ?? 0
      rgba[dOff + 1] = refRgba[sOff + 1] ?? 0
      rgba[dOff + 2] = refRgba[sOff + 2] ?? 0
      rgba[dOff + 3] = a
      projectedPixelCount += 1
    }
  }

  return { rgba, projectedPixelCount }
}

function thresholdOrOne(alphaThreshold: number): number {
  return Math.max(1, alphaThreshold)
}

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
  readonly projectedPixelCount: number
  readonly guideCoords: readonly number[]
} {
  const rgba = new Uint8ClampedArray(width * height * 4)
  const { depthExtent } = getFaceAxisBasis(activeFaceId, dims)
  const { width: refW } = getVolumetricFaceResolution(dims, refFaceId)
  const threshold = thresholdOrOne(alphaThreshold)
  const guideCoords: number[] = []
  let projectedPixelCount = 0

  const isRowNeighbor = relation === 'left' || relation === 'right'
  const spanCount = isRowNeighbor ? height : width
  const orthoSpan = isRowNeighbor ? width : height
  const fringeDepth = Math.min(3, Math.max(1, Math.floor(orthoSpan / 5)))
  const stepFactors = [1, 0.56, 0.28]

  for (let coord = 0; coord < spanCount; coord += 1) {
    let nearestR = 0
    let nearestG = 0
    let nearestB = 0
    let nearestA = 0
    let found = false

    for (let d = 0; d < depthExtent; d += 1) {
      const sampleU = relation === 'left' ? 0 : relation === 'right' ? width - 1 : coord
      const sampleV = relation === 'top' ? 0 : relation === 'bottom' ? height - 1 : coord
      const voxel = faceCoordToVoxel(activeFaceId, sampleU, sampleV, d, dims)
      const refCoord = voxelToFaceCoord(voxel.vx, voxel.vy, voxel.vz, refFaceId, dims)
      const sOff = (refCoord.v * refW + refCoord.u) * 4
      const a = refRgba[sOff + 3] ?? 0
      if (a >= threshold) {
        nearestR = refRgba[sOff] ?? 0
        nearestG = refRgba[sOff + 1] ?? 0
        nearestB = refRgba[sOff + 2] ?? 0
        nearestA = a
        found = true
        break
      }
    }

    if (!found) continue
    guideCoords.push(coord)

    for (let step = 0; step < fringeDepth; step += 1) {
      const factor = stepFactors[step] ?? 0.25
      const outA = Math.max(1, Math.round(nearestA * factor))
      const u =
        relation === 'left'
          ? step
          : relation === 'right'
            ? width - 1 - step
            : coord
      const v =
        relation === 'top'
          ? step
          : relation === 'bottom'
            ? height - 1 - step
            : coord
      if (u < 0 || u >= width || v < 0 || v >= height) continue
      const dOff = (v * width + u) * 4
      rgba[dOff] = nearestR
      rgba[dOff + 1] = nearestG
      rgba[dOff + 2] = nearestB
      rgba[dOff + 3] = outA
      projectedPixelCount += 1
    }
  }

  return { rgba, projectedPixelCount, guideCoords }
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
    const enabledInSettings = options.visibleFaces?.[refFaceId] ?? true
    const faceVisibleInDoc = refFace.visible
    const paintedCount = facePaintCounts[refFaceId]
    const shouldProject = enabledInSettings && faceVisibleInDoc && paintedCount > 0

    if (!shouldProject) {
      perFaceProjections[refFaceId] = {
        faceId: refFaceId,
        relation,
        enabledInSettings,
        faceVisibleInDoc,
        paintedCount,
        projectedPixelCount: 0,
        hasProjectedPixels: false,
        rgba: new Uint8ClampedArray(width * height * 4),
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
        enabledInSettings,
        faceVisibleInDoc,
        paintedCount,
        projectedPixelCount: opp.projectedPixelCount,
        hasProjectedPixels: opp.projectedPixelCount > 0,
        rgba: opp.rgba,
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
        enabledInSettings,
        faceVisibleInDoc,
        paintedCount,
        projectedPixelCount: ortho.projectedPixelCount,
        hasProjectedPixels: ortho.projectedPixelCount > 0,
        rgba: ortho.rgba,
      }
    }
  }

  // Composite in clean layer order: opposite face base first, then orthogonal edge projections on top
  const oppProj = perFaceProjections[oppositeFaceId]
  if (oppProj?.hasProjectedPixels) {
    projectedRgba.set(oppProj.rgba)
    hasProjectedPixels = true
  }
  for (const refFaceId of referenceOrder) {
    if (refFaceId === oppositeFaceId) continue
    const proj = perFaceProjections[refFaceId]
    if (!proj?.hasProjectedPixels) continue
    const src = proj.rgba
    for (let i = 0; i < width * height; i += 1) {
      const off = i * 4
      const a = src[off + 3] ?? 0
      if (a <= 0) continue
      compositePixelOver(projectedRgba, off, src[off] ?? 0, src[off + 1] ?? 0, src[off + 2] ?? 0, a)
      hasProjectedPixels = true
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
