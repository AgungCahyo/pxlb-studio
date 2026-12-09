import {
  VOLUMETRIC_FACE_IDS,
  assertValidDocument,
  type Palette,
  type PixelBuffer,
  type ProjectDocument,
  type VolumetricColorConflictRule,
  type VolumetricDimensions,
  type VolumetricFaceId,
  type VolumetricFaceState,
  type VolumetricProjectData,
  type VolumetricReconstructionConfig,
  type VolumetricVoxelModel,
} from '@pxlb/document'
import {
  getFaceDepthExtent,
  getFaceDimensions,
  getOppositeFaceId,
  mirrorPixelBuffer,
} from '../coordinates/faceProjection'
import {
  computeVolumetricSyncState,
  isPixelBufferEmpty,
} from '../document/volumetricDocument'
import { MutableVoxelVolume } from '../voxel/voxelVolume'

export interface EffectiveFaceData {
  readonly faceId: VolumetricFaceId
  readonly width: number
  readonly height: number
  readonly depthExtent: number
  /** Straight RGBA [R, G, B, A] flat Uint8ClampedArray of size width * height * 4 */
  readonly rgba: Uint8ClampedArray
  /** True when the face is visible & either painted directly or synthesized via mirror */
  readonly active: boolean
  /** True when this face was mirrored from its opposite face rather than drawn directly */
  readonly mirroredFromOpposite: boolean
}

export interface ReconstructionOptions {
  /** Required when face PixelBuffers use 'indexed8' colorMode */
  readonly palette?: Palette
  readonly voxelScale?: number
  readonly now?: string
}

export interface ReconstructionResult {
  readonly volume: MutableVoxelVolume
  readonly effectiveFaces: Readonly<Record<VolumetricFaceId, EffectiveFaceData>>
  readonly activeAxisPairCount: number
  readonly occupiedVoxelCount: number
  readonly filledInteriorVoxelCount: number
}

function parseHexColorRgb(hex: string): readonly [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  if (clean.length !== 6) {
    throw new Error(`Expected 6-digit hex palette color, received: ${hex}`)
  }
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  return [r, g, b] as const
}

function pixelBufferToStraightRgba(
  buffer: PixelBuffer,
  palette?: Palette,
  precomputedPaletteRgb?: readonly (readonly [number, number, number])[],
): Uint8ClampedArray {
  if (buffer.kind === 'rgba8') {
    const raw = buffer.data.toUint8Array()
    return new Uint8ClampedArray(raw)
  }
  if (!palette && !precomputedPaletteRgb) {
    throw new Error('Palette is required to resolve indexed8 volumetric face buffers')
  }
  const pixelCount = buffer.width * buffer.height
  const out = new Uint8ClampedArray(pixelCount * 4)
  const paletteRgb = precomputedPaletteRgb ?? palette!.colors.map((c) => parseHexColorRgb(c))

  for (let i = 0; i < pixelCount; i += 1) {
    const idx = buffer.data.byteAt(i)
    if (idx === 0) continue // PXLB indexed8 convention: index 0 is transparent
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

function hasOpaqueOrVisiblePixels(
  rgba: Uint8ClampedArray,
  alphaThreshold: number,
): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if ((rgba[i] ?? 0) >= alphaThreshold) return true
  }
  return false
}

export function resolveEffectiveFaces(
  dimensions: VolumetricDimensions,
  faces: Readonly<Record<VolumetricFaceId, VolumetricFaceState>>,
  config: VolumetricReconstructionConfig,
  palette?: Palette,
): Readonly<Record<VolumetricFaceId, EffectiveFaceData>> {
  const paletteRgb = palette ? palette.colors.map((c) => parseHexColorRgb(c)) : undefined
  const rawRgba = {} as Record<VolumetricFaceId, Uint8ClampedArray>
  const directlyActive = {} as Record<VolumetricFaceId, boolean>

  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const face = faces[faceId]
    const rgba = pixelBufferToStraightRgba(face.buffer, palette, paletteRgb)
    rawRgba[faceId] = rgba
    directlyActive[faceId] =
      face.visible &&
      !isPixelBufferEmpty(face.buffer) &&
      hasOpaqueOrVisiblePixels(rgba, config.alphaThreshold)
  }

  const resolved = {} as Record<VolumetricFaceId, EffectiveFaceData>
  for (const faceId of VOLUMETRIC_FACE_IDS) {
    const res = getFaceDimensions(dimensions, faceId)
    const depthExtent = getFaceDepthExtent(dimensions, faceId)
    const face = faces[faceId]

    if (directlyActive[faceId]) {
      resolved[faceId] = {
        faceId,
        width: res.width,
        height: res.height,
        depthExtent,
        rgba: rawRgba[faceId],
        active: true,
        mirroredFromOpposite: false,
      }
      continue
    }

    const oppositeId = getOppositeFaceId(faceId)
    const oppositeFace = faces[oppositeId]
    const canMirror =
      config.mirrorOmittedFaces &&
      face.visible &&
      directlyActive[oppositeId] &&
      oppositeFace.mirrorOpposite

    if (canMirror) {
      const mirroredBuf = mirrorPixelBuffer(oppositeFace.buffer, oppositeFace.mirrorAxis)
      const mirroredRgba = pixelBufferToStraightRgba(mirroredBuf, palette, paletteRgb)
      resolved[faceId] = {
        faceId,
        width: res.width,
        height: res.height,
        depthExtent,
        rgba: mirroredRgba,
        active: true,
        mirroredFromOpposite: true,
      }
    } else {
      resolved[faceId] = {
        faceId,
        width: res.width,
        height: res.height,
        depthExtent,
        rgba: rawRgba[faceId],
        active: false,
        mirroredFromOpposite: false,
      }
    }
  }

  return resolved
}

interface CandidateHit {
  readonly faceId: VolumetricFaceId
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
  readonly d: number
  readonly unoccluded: boolean
}

function resolveSurfaceColor(
  hits: readonly CandidateHit[],
  rule: VolumetricColorConflictRule,
  axisPriority: readonly VolumetricFaceId[],
  preserveTranslucent: boolean,
): readonly [number, number, number, number] {
  // Unoccluded rays (first voxel encountered from that orthographic view) strictly win over occluded rays.
  const unoccluded = hits.filter((h) => h.unoccluded)
  const pool = unoccluded.length > 0 ? unoccluded : hits

  let r = 0
  let g = 0
  let b = 0
  let a = 255

  if (pool.length === 1) {
    const h = pool[0]!
    r = h.r
    g = h.g
    b = h.b
    a = h.a
  } else if (rule === 'average-visible') {
    let sumR = 0
    let sumG = 0
    let sumB = 0
    let sumW = 0
    let maxA = 0
    for (const h of pool) {
      const w = Math.max(1, h.a)
      sumR += h.r * w
      sumG += h.g * w
      sumB += h.b * w
      sumW += w
      if (h.a > maxA) maxA = h.a
    }
    r = Math.round(sumR / sumW)
    g = Math.round(sumG / sumW)
    b = Math.round(sumB / sumW)
    a = maxA
  } else if (rule === 'priority-axis') {
    let best = pool[0]!
    let bestRank = axisPriority.indexOf(best.faceId)
    for (let i = 1; i < pool.length; i += 1) {
      const cand = pool[i]!
      const rank = axisPriority.indexOf(cand.faceId)
      if (rank !== -1 && (bestRank === -1 || rank < bestRank)) {
        best = cand
        bestRank = rank
      }
    }
    r = best.r
    g = best.g
    b = best.b
    a = best.a
  } else if (rule === 'front-priority') {
    const frontHit = pool.find((h) => h.faceId === 'front')
    if (frontHit) {
      r = frontHit.r
      g = frontHit.g
      b = frontHit.b
      a = frontHit.a
    } else {
      let best = pool[0]!
      let bestRank = axisPriority.indexOf(best.faceId)
      for (let i = 1; i < pool.length; i += 1) {
        const cand = pool[i]!
        if (cand.d < best.d) {
          best = cand
          bestRank = axisPriority.indexOf(cand.faceId)
        } else if (cand.d === best.d) {
          const rank = axisPriority.indexOf(cand.faceId)
          if (rank !== -1 && (bestRank === -1 || rank < bestRank)) {
            best = cand
            bestRank = rank
          }
        }
      }
      r = best.r
      g = best.g
      b = best.b
      a = best.a
    }
  } else {
    // 'nearest-surface' (default): closest unoccluded depth d wins; ties broken by axisPriority
    let best = pool[0]!
    let bestRank = axisPriority.indexOf(best.faceId)
    for (let i = 1; i < pool.length; i += 1) {
      const cand = pool[i]!
      if (cand.d < best.d) {
        best = cand
        bestRank = axisPriority.indexOf(cand.faceId)
      } else if (cand.d === best.d) {
        const rank = axisPriority.indexOf(cand.faceId)
        if (rank !== -1 && (bestRank === -1 || rank < bestRank)) {
          best = cand
          bestRank = rank
        }
      }
    }
    r = best.r
    g = best.g
    b = best.b
    a = best.a
  }

  return [r, g, b, preserveTranslucent ? a : 255] as const
}

/**
 * Deterministic 6-axis orthographic volumetric reconstruction engine.
 *
 * Documented mathematical limits of 6-axis orthographic visual hull reconstruction:
 * 1. Unobservable interior concavities/pockets hidden from all 6 cameras cannot be carved from 2D silhouettes alone.
 * 2. Overlapping silhouettes from disjoint parts can create ghost intersection blocks.
 * 3. Missing orthogonal axes without mirrored content extrude along unconstrained axes.
 */
export function reconstructVoxelVolume(
  dimensions: VolumetricDimensions,
  faces: Readonly<Record<VolumetricFaceId, VolumetricFaceState>>,
  config: VolumetricReconstructionConfig,
  options: ReconstructionOptions = {},
): ReconstructionResult {
  const effectiveFaces = resolveEffectiveFaces(
    dimensions,
    faces,
    config,
    options.palette,
  )

  const zAxisActive = effectiveFaces.front.active || effectiveFaces.back.active
  const xAxisActive = effectiveFaces.right.active || effectiveFaces.left.active
  const yAxisActive = effectiveFaces.top.active || effectiveFaces.bottom.active
  const activeAxisPairCount =
    (zAxisActive ? 1 : 0) + (xAxisActive ? 1 : 0) + (yAxisActive ? 1 : 0)

  const volume = new MutableVoxelVolume(dimensions)
  if (activeAxisPairCount === 0) {
    return {
      volume,
      effectiveFaces,
      activeAxisPairCount: 0,
      occupiedVoxelCount: 0,
      filledInteriorVoxelCount: 0,
    }
  }

  const { width: W, height: H, depth: D } = dimensions
  const totalVoxels = W * H * D
  const threshold = config.alphaThreshold

  // Pass 1: Silhouette occupancy mask
  // - 'visual-hull': strict intersection across EVERY active face.
  // - 'carve-and-fill': opposite-pair half-space reconciliation per axis (front/back, right/left,
  //   top/bottom) so asymmetric features drawn on one side are preserved in their half-space while
  //   single active faces constrain the full span and missing axis pairs stay unconstrained.
  const hullMask = new Uint8Array(totalVoxels)

  const front = effectiveFaces.front
  const back = effectiveFaces.back
  const right = effectiveFaces.right
  const left = effectiveFaces.left
  const top = effectiveFaces.top
  const bottom = effectiveFaces.bottom
  const useHalfSpacePairs = config.algorithm === 'carve-and-fill'

  let hullCount = 0
  for (let vy = 0; vy < H; vy += 1) {
    const vSide = H - 1 - vy
    const dTop = H - 1 - vy
    const dBottom = vy
    for (let vz = 0; vz < D; vz += 1) {
      const uRight = D - 1 - vz
      const uLeft = vz
      const vTop = vz
      const vBottom = D - 1 - vz
      const dFront = D - 1 - vz
      const dBack = vz
      const rowBase = vy * D * W + vz * W

      for (let vx = 0; vx < W; vx += 1) {
        const uFront = vx
        const uBack = W - 1 - vx
        const dRight = W - 1 - vx
        const dLeft = vx

        const frontOk = !front.active || (front.rgba[(vSide * W + uFront) * 4 + 3] ?? 0) >= threshold
        const backOk = !back.active || (back.rgba[(vSide * W + uBack) * 4 + 3] ?? 0) >= threshold
        const rightOk = !right.active || (right.rgba[(vSide * D + uRight) * 4 + 3] ?? 0) >= threshold
        const leftOk = !left.active || (left.rgba[(vSide * D + uLeft) * 4 + 3] ?? 0) >= threshold
        const topOk = !top.active || (top.rgba[(vTop * W + vx) * 4 + 3] ?? 0) >= threshold
        const bottomOk = !bottom.active || (bottom.rgba[(vBottom * W + vx) * 4 + 3] ?? 0) >= threshold

        if (useHalfSpacePairs) {
          if (front.active && back.active) {
            if (dFront < dBack ? !frontOk : dBack < dFront ? !backOk : !(frontOk && backOk)) continue
          } else if (!frontOk || !backOk) {
            continue
          }

          if (right.active && left.active) {
            if (dRight < dLeft ? !rightOk : dLeft < dRight ? !leftOk : !(rightOk && leftOk)) continue
          } else if (!rightOk || !leftOk) {
            continue
          }

          if (top.active && bottom.active) {
            if (dTop < dBottom ? !topOk : dBottom < dTop ? !bottomOk : !(topOk && bottomOk)) continue
          } else if (!topOk || !bottomOk) {
            continue
          }
        } else {
          if (!frontOk || !backOk || !rightOk || !leftOk || !topOk || !bottomOk) continue
        }

        hullMask[rowBase + vx] = 1
        hullCount += 1
      }
    }
  }

  if (hullCount === 0) {
    return {
      volume,
      effectiveFaces,
      activeAxisPairCount,
      occupiedVoxelCount: 0,
      filledInteriorVoxelCount: 0,
    }
  }

  // Pass 1b (carve-and-fill): 6-connected exterior air flood-fill from bounding box border
  // Identifies unreachable interior air pockets so hollow/shell/solid carving operates strictly
  // relative to true exterior air rather than accidentally puncturing sealed voids.
  const outsideAir = new Uint8Array(totalVoxels)
  if (config.algorithm === 'carve-and-fill') {
    const queue = new Int32Array(totalVoxels)
    let head = 0
    let tail = 0

    const tryEnqueueAir = (vx: number, vy: number, vz: number) => {
      const idx = vy * D * W + vz * W + vx
      if (hullMask[idx] === 0 && outsideAir[idx] === 0) {
        outsideAir[idx] = 1
        queue[tail++] = idx
      }
    }

    for (let vy = 0; vy < H; vy += 1) {
      for (let vz = 0; vz < D; vz += 1) {
        tryEnqueueAir(0, vy, vz)
        tryEnqueueAir(W - 1, vy, vz)
      }
    }
    for (let vx = 0; vx < W; vx += 1) {
      for (let vz = 0; vz < D; vz += 1) {
        tryEnqueueAir(vx, 0, vz)
        tryEnqueueAir(vx, H - 1, vz)
      }
    }
    for (let vx = 0; vx < W; vx += 1) {
      for (let vy = 0; vy < H; vy += 1) {
        tryEnqueueAir(vx, vy, 0)
        tryEnqueueAir(vx, vy, D - 1)
      }
    }

    while (head < tail) {
      const idx = queue[head++]!
      const vy = Math.floor(idx / (D * W))
      const rem = idx - vy * D * W
      const vz = Math.floor(rem / W)
      const vx = rem - vz * W

      if (vx + 1 < W) tryEnqueueAir(vx + 1, vy, vz)
      if (vx - 1 >= 0) tryEnqueueAir(vx - 1, vy, vz)
      if (vy + 1 < H) tryEnqueueAir(vx, vy + 1, vz)
      if (vy - 1 >= 0) tryEnqueueAir(vx, vy - 1, vz)
      if (vz + 1 < D) tryEnqueueAir(vx, vy, vz + 1)
      if (vz - 1 >= 0) tryEnqueueAir(vx, vy, vz - 1)
    }

    // In 'carve-and-fill' + 'solid' mode, fill any sealed enclosed air voids inside the hull
    if (config.interiorFill === 'solid') {
      for (let idx = 0; idx < totalVoxels; idx += 1) {
        if (hullMask[idx] === 0 && outsideAir[idx] === 0) {
          hullMask[idx] = 1
        }
      }
    }
  }

  // Pass 2: First-hit unoccluded depth buffer per active face
  const firstHitDepth: Record<VolumetricFaceId, Int32Array> = {
    front: new Int32Array(W * H).fill(-1),
    back: new Int32Array(W * H).fill(-1),
    right: new Int32Array(D * H).fill(-1),
    left: new Int32Array(D * H).fill(-1),
    top: new Int32Array(W * D).fill(-1),
    bottom: new Int32Array(W * D).fill(-1),
  }

  for (let vy = 0; vy < H; vy += 1) {
    const vSide = H - 1 - vy
    for (let vz = 0; vz < D; vz += 1) {
      const uRight = D - 1 - vz
      const uLeft = vz
      const vTop = vz
      const vBottom = D - 1 - vz
      const rowBase = vy * D * W + vz * W

      for (let vx = 0; vx < W; vx += 1) {
        if (hullMask[rowBase + vx] === 0) continue

        // front d = D - 1 - vz
        if (front.active) {
          const pIdx = vSide * W + vx
          const d = D - 1 - vz
          if (firstHitDepth.front[pIdx] === -1 || d < firstHitDepth.front[pIdx]!) {
            firstHitDepth.front[pIdx] = d
          }
        }
        // back d = vz
        if (back.active) {
          const pIdx = vSide * W + (W - 1 - vx)
          const d = vz
          if (firstHitDepth.back[pIdx] === -1 || d < firstHitDepth.back[pIdx]!) {
            firstHitDepth.back[pIdx] = d
          }
        }
        // right d = W - 1 - vx
        if (right.active) {
          const pIdx = vSide * D + uRight
          const d = W - 1 - vx
          if (firstHitDepth.right[pIdx] === -1 || d < firstHitDepth.right[pIdx]!) {
            firstHitDepth.right[pIdx] = d
          }
        }
        // left d = vx
        if (left.active) {
          const pIdx = vSide * D + uLeft
          const d = vx
          if (firstHitDepth.left[pIdx] === -1 || d < firstHitDepth.left[pIdx]!) {
            firstHitDepth.left[pIdx] = d
          }
        }
        // top d = H - 1 - vy
        if (top.active) {
          const pIdx = vTop * W + vx
          const d = H - 1 - vy
          if (firstHitDepth.top[pIdx] === -1 || d < firstHitDepth.top[pIdx]!) {
            firstHitDepth.top[pIdx] = d
          }
        }
        // bottom d = vy
        if (bottom.active) {
          const pIdx = vBottom * W + vx
          const d = vy
          if (firstHitDepth.bottom[pIdx] === -1 || d < firstHitDepth.bottom[pIdx]!) {
            firstHitDepth.bottom[pIdx] = d
          }
        }
      }
    }
  }

  // Pass 3: Distance-to-exterior BFS across occupied hull voxels
  // shellDist === 1 -> exterior surface voxel (touches at least one empty voxel / bbox boundary)
  // shellDist > 1   -> interior voxel
  const shellDist = new Int32Array(totalVoxels).fill(-1)
  const bfsQueue = new Int32Array(totalVoxels)
  let bfsHead = 0
  let bfsTail = 0

  const strideY = D * W
  const checkCarveAir = config.algorithm === 'carve-and-fill'
  for (let vy = 0; vy < H; vy += 1) {
    const yBase = vy * strideY
    for (let vz = 0; vz < D; vz += 1) {
      const rowBase = yBase + vz * W
      for (let vx = 0; vx < W; vx += 1) {
        const idx = rowBase + vx
        if (hullMask[idx] === 0) continue

        let touchesAir =
          vx === 0 ||
          vx === W - 1 ||
          vy === 0 ||
          vy === H - 1 ||
          vz === 0 ||
          vz === D - 1
        if (!touchesAir) {
          const nRight = idx + 1
          const nLeft = idx - 1
          const nUp = idx + strideY
          const nDown = idx - strideY
          const nFront = idx + W
          const nBack = idx - W
          touchesAir =
            (hullMask[nRight] === 0 && (!checkCarveAir || outsideAir[nRight] === 1)) ||
            (hullMask[nLeft] === 0 && (!checkCarveAir || outsideAir[nLeft] === 1)) ||
            (hullMask[nUp] === 0 && (!checkCarveAir || outsideAir[nUp] === 1)) ||
            (hullMask[nDown] === 0 && (!checkCarveAir || outsideAir[nDown] === 1)) ||
            (hullMask[nFront] === 0 && (!checkCarveAir || outsideAir[nFront] === 1)) ||
            (hullMask[nBack] === 0 && (!checkCarveAir || outsideAir[nBack] === 1))
        }

        if (touchesAir) {
          shellDist[idx] = 1
          bfsQueue[bfsTail++] = idx
        }
      }
    }
  }

  // Pass 4: Color exterior surface voxels (shellDist === 1) from active orthographic face rays
  const activeFacesList = VOLUMETRIC_FACE_IDS.filter((f) => effectiveFaces[f].active)
  const hitsScratch: CandidateHit[] = []

  for (let i = 0; i < bfsTail; i += 1) {
    const idx = bfsQueue[i]!
    const vy = Math.floor(idx / strideY)
    const rem = idx - vy * strideY
    const vz = Math.floor(rem / W)
    const vx = rem - vz * W
    const vSide = H - 1 - vy

    hitsScratch.length = 0
    for (let fi = 0; fi < activeFacesList.length; fi += 1) {
      const faceId = activeFacesList[fi]!
      const f = effectiveFaces[faceId]
      let u = 0
      let v = 0
      let d = 0
      if (faceId === 'front') {
        u = vx
        v = vSide
        d = D - 1 - vz
      } else if (faceId === 'back') {
        u = W - 1 - vx
        v = vSide
        d = vz
      } else if (faceId === 'right') {
        u = D - 1 - vz
        v = vSide
        d = W - 1 - vx
      } else if (faceId === 'left') {
        u = vz
        v = vSide
        d = vx
      } else if (faceId === 'top') {
        u = vx
        v = vz
        d = vSide
      } else {
        u = vx
        v = D - 1 - vz
        d = vy
      }
      const pIdx = v * f.width + u
      const pOff = pIdx * 4
      const a = f.rgba[pOff + 3] ?? 0
      if (a < threshold) continue
      const firstD = firstHitDepth[faceId][pIdx]
      hitsScratch.push({
        faceId,
        r: f.rgba[pOff] ?? 0,
        g: f.rgba[pOff + 1] ?? 0,
        b: f.rgba[pOff + 2] ?? 0,
        a,
        d,
        unoccluded: firstD === d,
      })
    }

    if (hitsScratch.length > 0) {
      const [r, g, b, a] = resolveSurfaceColor(
        hitsScratch,
        config.colorConflictRule,
        config.axisPriority,
        config.preserveTranslucent,
      )
      volume.setVoxel(vx, vy, vz, r, g, b, a, 'reconstructed')
    }
  }

  // Pass 5: Propagate nearest exterior color inward & apply interiorFill ('hollow' | 'shell' | 'solid')
  const maxKeepDist =
    config.interiorFill === 'hollow'
      ? 1
      : config.interiorFill === 'shell'
        ? Math.max(1, config.shellThickness)
        : Number.POSITIVE_INFINITY

  let filledInteriorVoxelCount = 0

  while (bfsHead < bfsTail) {
    const idx = bfsQueue[bfsHead++]!
    const dist = shellDist[idx]!
    if (dist >= maxKeepDist) continue

    const vy = Math.floor(idx / strideY)
    const rem = idx - vy * strideY
    const vz = Math.floor(rem / W)
    const vx = rem - vz * W
    const srcOff = idx * 4

    const r = volume.rgba[srcOff] ?? 0
    const g = volume.rgba[srcOff + 1] ?? 0
    const b = volume.rgba[srcOff + 2] ?? 0
    // Interior core voxels inherit RGB from nearest surface with solid alpha
    const a = config.preserveTranslucent ? (volume.rgba[srcOff + 3] ?? 255) : 255
    const nextDist = dist + 1

    if (vx + 1 < W) {
      const nIdx = idx + 1
      if (hullMask[nIdx] !== 0 && shellDist[nIdx] === -1) {
        shellDist[nIdx] = nextDist
        bfsQueue[bfsTail++] = nIdx
        if (a > 0) {
          volume.setVoxel(vx + 1, vy, vz, r, g, b, a, 'filled')
          filledInteriorVoxelCount += 1
        }
      }
    }
    if (vx - 1 >= 0) {
      const nIdx = idx - 1
      if (hullMask[nIdx] !== 0 && shellDist[nIdx] === -1) {
        shellDist[nIdx] = nextDist
        bfsQueue[bfsTail++] = nIdx
        if (a > 0) {
          volume.setVoxel(vx - 1, vy, vz, r, g, b, a, 'filled')
          filledInteriorVoxelCount += 1
        }
      }
    }
    if (vy + 1 < H) {
      const nIdx = idx + strideY
      if (hullMask[nIdx] !== 0 && shellDist[nIdx] === -1) {
        shellDist[nIdx] = nextDist
        bfsQueue[bfsTail++] = nIdx
        if (a > 0) {
          volume.setVoxel(vx, vy + 1, vz, r, g, b, a, 'filled')
          filledInteriorVoxelCount += 1
        }
      }
    }
    if (vy - 1 >= 0) {
      const nIdx = idx - strideY
      if (hullMask[nIdx] !== 0 && shellDist[nIdx] === -1) {
        shellDist[nIdx] = nextDist
        bfsQueue[bfsTail++] = nIdx
        if (a > 0) {
          volume.setVoxel(vx, vy - 1, vz, r, g, b, a, 'filled')
          filledInteriorVoxelCount += 1
        }
      }
    }
    if (vz + 1 < D) {
      const nIdx = idx + W
      if (hullMask[nIdx] !== 0 && shellDist[nIdx] === -1) {
        shellDist[nIdx] = nextDist
        bfsQueue[bfsTail++] = nIdx
        if (a > 0) {
          volume.setVoxel(vx, vy, vz + 1, r, g, b, a, 'filled')
          filledInteriorVoxelCount += 1
        }
      }
    }
    if (vz - 1 >= 0) {
      const nIdx = idx - W
      if (hullMask[nIdx] !== 0 && shellDist[nIdx] === -1) {
        shellDist[nIdx] = nextDist
        bfsQueue[bfsTail++] = nIdx
        if (a > 0) {
          volume.setVoxel(vx, vy, vz - 1, r, g, b, a, 'filled')
          filledInteriorVoxelCount += 1
        }
      }
    }
  }

  return {
    volume,
    effectiveFaces,
    activeAxisPairCount,
    occupiedVoxelCount: volume.countNonEmpty(),
    filledInteriorVoxelCount,
  }
}

/**
 * Runs deterministic 6-axis reconstruction on a VolumetricProjectData snapshot and returns
 * a new VolumetricProjectData with updated voxelModel and sync state ('in-sync' / 'clean-empty').
 */
export function reconstructVolumetricProject(
  volumetric: VolumetricProjectData,
  options: ReconstructionOptions = {},
): VolumetricProjectData {
  const now = options.now ?? new Date().toISOString()
  const result = reconstructVoxelVolume(
    volumetric.dimensions,
    volumetric.faces,
    volumetric.reconstruction,
    options,
  )

  const prevRev = volumetric.voxelModel?.modelRevision ?? 0
  const voxelModel: VolumetricVoxelModel = result.volume.toVoxelModel({
    modelRevision: prevRev + 1,
    voxelScale: options.voxelScale ?? volumetric.voxelModel?.voxelScale ?? 1,
    sourceFaceDigestAtReconstruction: volumetric.sync.sourceDigest,
    reconstructedAt: now,
  })

  const sync = computeVolumetricSyncState(
    volumetric.dimensions,
    volumetric.faces,
    volumetric.reconstruction,
    voxelModel,
    {
      ...volumetric.sync,
      reconstructedFromDigest: volumetric.sync.sourceDigest,
      hasManual3DEdits: false,
    },
  )

  return {
    ...volumetric,
    voxelModel,
    sync,
  }
}

export function reconstructDocumentVolumetric(
  doc: ProjectDocument,
  options: ReconstructionOptions = {},
): ProjectDocument {
  if (!doc.volumetric) {
    throw new Error('Document does not contain volumetric data')
  }
  const now = options.now ?? new Date().toISOString()
  const nextVolumetric = reconstructVolumetricProject(doc.volumetric, {
    ...options,
    palette: options.palette ?? doc.palette,
    now,
  })
  const nextDoc: ProjectDocument = {
    ...doc,
    meta: {
      ...doc.meta,
      updatedAt: now,
    },
    volumetric: nextVolumetric,
  }
  assertValidDocument(nextDoc)
  return nextDoc
}
