import * as THREE from 'three'
import type { ThreeDSurfaceMode } from '@pxlb/document'
import type { IndexedBufferSnapshot } from './bevel'

export interface BuildLatheSnapshotParams {
  readonly pixels: Uint8ClampedArray
  readonly frontPixels?: Uint8ClampedArray
  readonly backPixels?: Uint8ClampedArray
  readonly surfaceMode?: ThreeDSurfaceMode
  readonly width: number
  readonly height: number
  readonly voxelSize: number
  readonly zCenter: number
  readonly depthRatioZ: number
  readonly segments: number
  readonly axisX: number | null
  readonly includeAlpha: (a: number) => boolean
  readonly hasAlpha: boolean
  readonly alphaThreshold: number
  readonly exportQuality: boolean
}

interface RowProfile {
  readonly active: boolean
  readonly outerRadiusPx: number
  readonly innerRadiusPx: number
  readonly rightHasPixels: boolean
  readonly leftHasPixels: boolean
  readonly outerRightX: number
  readonly outerLeftX: number
}

function readRowPixel(
  pixels: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
): readonly [number, number, number, number] {
  const cx = Math.max(0, Math.min(width - 1, x))
  const off = (y * width + cx) * 4
  return [pixels[off] ?? 0, pixels[off + 1] ?? 0, pixels[off + 2] ?? 0, pixels[off + 3] ?? 0]
}

export function buildLatheGeometrySnapshot({
  pixels,
  frontPixels,
  backPixels,
  surfaceMode = 'vertex',
  width,
  height,
  voxelSize,
  zCenter,
  depthRatioZ,
  segments,
  axisX,
  includeAlpha,
  hasAlpha,
  alphaThreshold,
  exportQuality,
}: BuildLatheSnapshotParams): IndexedBufferSnapshot | null {
  const frontSrc = frontPixels ?? pixels
  const backSrc = backPixels ?? pixels
  const useTextureUvs = surfaceMode === 'texture'
  const maxProxyEdge = exportQuality ? 160 : 128
  const stride = Math.max(1, Math.ceil(Math.max(width, height) / maxProxyEdge))
  const gw = Math.max(1, Math.ceil(width / stride))
  const gh = Math.max(1, Math.ceil(height / stride))
  const gVoxel = voxelSize * stride

  const sampleFrontGrid = new Uint8ClampedArray(gw * gh * 4)
  const sampleBackGrid = new Uint8ClampedArray(gw * gh * 4)
  const activeMask = new Uint8Array(gw * gh)
  let anyActive = false

  for (let gy = 0; gy < gh; gy += 1) {
    const sy = Math.min(height - 1, Math.floor(gy * stride + stride * 0.5))
    for (let gx = 0; gx < gw; gx += 1) {
      const sx = Math.min(width - 1, Math.floor(gx * stride + stride * 0.5))
      const [, , , a] = readRowPixel(pixels, width, sx, sy)
      if (a < alphaThreshold || !includeAlpha(a)) continue
      const idx = gy * gw + gx
      activeMask[idx] = 1
      const off = idx * 4
      const [fr, fg, fb] = readRowPixel(frontSrc, width, sx, sy)
      sampleFrontGrid[off] = fr
      sampleFrontGrid[off + 1] = fg
      sampleFrontGrid[off + 2] = fb
      sampleFrontGrid[off + 3] = hasAlpha ? a : 255
      const [br, bg, bb] = readRowPixel(backSrc, width, sx, sy)
      sampleBackGrid[off] = br
      sampleBackGrid[off + 1] = bg
      sampleBackGrid[off + 2] = bb
      sampleBackGrid[off + 3] = hasAlpha ? a : 255
      anyActive = true
    }
  }

  if (!anyActive) return null

  const centerGridX =
    axisX !== null && Number.isFinite(axisX)
      ? Math.max(0.5, Math.min(gw - 0.5, axisX / stride))
      : gw * 0.5
  const segCount = Math.max(6, Math.min(48, Math.round(segments)))
  const zScale = Math.max(0.25, Math.min(2.5, depthRatioZ))

  // Build row-by-row outer & inner revolve radii relative to centerGridX
  const profiles: RowProfile[] = []
  for (let gy = 0; gy < gh; gy += 1) {
    let minRightR = Infinity
    let maxRightR = 0
    let minLeftR = Infinity
    let maxLeftR = 0
    let outerRightX = Math.floor(centerGridX)
    let outerLeftX = Math.floor(centerGridX)
    let rightHas = false
    let leftHas = false

    for (let gx = 0; gx < gw; gx += 1) {
      if (activeMask[gy * gw + gx] !== 1) continue
      const pxCenter = gx + 0.5
      if (pxCenter >= centerGridX) {
        const dist = pxCenter - centerGridX
        const outerEdge = dist + 0.5
        const innerEdge = Math.max(0, dist - 0.5)
        rightHas = true
        if (outerEdge > maxRightR) {
          maxRightR = outerEdge
          outerRightX = gx
        }
        if (innerEdge < minRightR) minRightR = innerEdge
      } else {
        const dist = centerGridX - pxCenter
        const outerEdge = dist + 0.5
        const innerEdge = Math.max(0, dist - 0.5)
        leftHas = true
        if (outerEdge > maxLeftR) {
          maxLeftR = outerEdge
          outerLeftX = gx
        }
        if (innerEdge < minLeftR) minLeftR = innerEdge
      }
    }

    if (!rightHas && !leftHas) {
      profiles.push({
        active: false,
        outerRadiusPx: 0,
        innerRadiusPx: 0,
        rightHasPixels: false,
        leftHasPixels: false,
        outerRightX: 0,
        outerLeftX: 0,
      })
      continue
    }

    const outerRadiusPx = Math.max(maxRightR, maxLeftR, 0.5)
    // Only hollow out center when pixels near the center axis are explicitly open on BOTH painted sides
    const minInner =
      rightHas && leftHas
        ? Math.min(minRightR, minLeftR)
        : rightHas
          ? minRightR
          : minLeftR
    const innerRadiusPx = minInner > 0.75 ? minInner : 0

    profiles.push({
      active: true,
      outerRadiusPx,
      innerRadiusPx,
      rightHasPixels: rightHas,
      leftHasPixels: leftHas,
      outerRightX,
      outerLeftX,
    })
  }

  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  let vertexCount = 0
  const tmpColor = new THREE.Color()

  const halfH = (height / stride) * 0.5
  const worldCenterX = (centerGridX - gw * 0.5) * gVoxel

  const pushTriQuad = (
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    p3: readonly [number, number, number],
    n0: readonly [number, number, number],
    n1: readonly [number, number, number],
    n2: readonly [number, number, number],
    n3: readonly [number, number, number],
    cr: number,
    cg: number,
    cb: number,
    ca: number,
    uv0: readonly [number, number] = [0, 0],
    uv1: readonly [number, number] = [1, 0],
    uv2: readonly [number, number] = [1, 1],
    uv3: readonly [number, number] = [0, 1],
  ) => {
    const base = vertexCount
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2],
    )
    normals.push(
      n0[0], n0[1], n0[2],
      n1[0], n1[1], n1[2],
      n2[0], n2[1], n2[2],
      n3[0], n3[1], n3[2],
    )
    uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1], uv3[0], uv3[1])
    if (hasAlpha) {
      colors.push(cr, cg, cb, ca, cr, cg, cb, ca, cr, cg, cb, ca, cr, cg, cb, ca)
    } else {
      colors.push(cr, cg, cb, cr, cg, cb, cr, cg, cb, cr, cg, cb)
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    vertexCount += 4
  }

  // Sample nearest active pixel color along row gy projected horizontally from angle
  const resolveTargetGx = (gy: number, prof: RowProfile, cosMid: number): number => {
    const desiredOffsetPx = cosMid * prof.outerRadiusPx
    let targetGx = Math.round(centerGridX + desiredOffsetPx - 0.5)
    targetGx = Math.max(0, Math.min(gw - 1, targetGx))
    if (activeMask[gy * gw + targetGx] !== 1) {
      const mirroredGx = Math.round(centerGridX - desiredOffsetPx - 0.5)
      if (mirroredGx >= 0 && mirroredGx < gw && activeMask[gy * gw + mirroredGx] === 1) {
        targetGx = mirroredGx
      } else if (cosMid >= 0 && prof.rightHasPixels) {
        targetGx = prof.outerRightX
      } else if (prof.leftHasPixels) {
        targetGx = prof.outerLeftX
      } else {
        targetGx = prof.rightHasPixels ? prof.outerRightX : prof.outerLeftX
      }
    }
    return targetGx
  }

  const sampleRowColorAtTheta = (
    gy: number,
    prof: RowProfile,
    cosMid: number,
    sinMid: number,
  ): readonly [number, number, number, number, number] => {
    const targetGx = resolveTargetGx(gy, prof, cosMid)
    const grid = sinMid >= 0 ? sampleFrontGrid : sampleBackGrid
    const off = (gy * gw + targetGx) * 4
    const a = grid[off + 3]! / 255
    if (useTextureUvs) {
      return [1, 1, 1, a, targetGx]
    }
    tmpColor.setRGB(
      grid[off]! / 255,
      grid[off + 1]! / 255,
      grid[off + 2]! / 255,
      THREE.SRGBColorSpace,
    )
    return [tmpColor.r, tmpColor.g, tmpColor.b, a, targetGx]
  }

  // Sample outermost edge color for flat annular caps (top/bottom steps & rims)
  const sampleOuterEdgeColor = (
    gy: number,
    prof: RowProfile,
    sinMid: number,
  ): readonly [number, number, number, number, number] => {
    const gx = prof.rightHasPixels ? prof.outerRightX : prof.outerLeftX
    const grid = sinMid >= 0 ? sampleFrontGrid : sampleBackGrid
    const off = (gy * gw + gx) * 4
    const a = grid[off + 3]! / 255
    if (useTextureUvs) {
      return [1, 1, 1, a, gx]
    }
    tmpColor.setRGB(
      grid[off]! / 255,
      grid[off + 1]! / 255,
      grid[off + 2]! / 255,
      THREE.SRGBColorSpace,
    )
    return [tmpColor.r, tmpColor.g, tmpColor.b, a, gx]
  }

  const atlasW = width * 2 + 2
  const makeAtlasUv = (
    gx: number,
    gy: number,
    isFront: boolean,
  ): readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]] => {
    if (!useTextureUvs) {
      return [[0, 0], [1, 0], [1, 1], [0, 1]]
    }
    const pxX = Math.min(width - 1, Math.floor(gx * stride + stride * 0.5))
    const pxY = Math.min(height - 1, Math.floor(gy * stride + stride * 0.5))
    const baseCol = isFront ? pxX : width + 2 + pxX
    const u0 = (baseCol + 0.1) / atlasW
    const u1 = (baseCol + 0.9) / atlasW
    const vTop = 1 - (pxY + 0.1) / height
    const vBot = 1 - (pxY + 0.9) / height
    return [
      [u0, vBot],
      [u0, vTop],
      [u1, vTop],
      [u1, vBot],
    ]
  }

  const circlePts: { readonly cos: number; readonly sin: number }[] = []
  for (let s = 0; s <= segCount; s += 1) {
    const theta = (s / segCount) * Math.PI * 2
    circlePts.push({ cos: Math.cos(theta), sin: Math.sin(theta) })
  }

  for (let gy = 0; gy < gh; gy += 1) {
    const prof = profiles[gy]!
    if (!prof.active) continue

    const yTop = (halfH - gy) * gVoxel
    const yBot = (halfH - (gy + 1)) * gVoxel
    const rOutWorld = prof.outerRadiusPx * gVoxel
    const rInWorld = prof.innerRadiusPx * gVoxel

    const prevProf = gy > 0 ? profiles[gy - 1]! : null
    const nextProf = gy + 1 < gh ? profiles[gy + 1]! : null
    const prevOutR = prevProf?.active ? prevProf.outerRadiusPx * gVoxel : 0
    const nextOutR = nextProf?.active ? nextProf.outerRadiusPx * gVoxel : 0
    const prevInR = prevProf?.active ? prevProf.innerRadiusPx * gVoxel : 0
    const nextInR = nextProf?.active ? nextProf.innerRadiusPx * gVoxel : 0

    for (let s = 0; s < segCount; s += 1) {
      const a0 = circlePts[s]!
      const a1 = circlePts[s + 1]!
      const thetaMid = ((s + 0.5) / segCount) * Math.PI * 2
      const cosMid = Math.cos(thetaMid)
      const sinMid = Math.sin(thetaMid)
      const isFrontSide = sinMid >= 0
      const [cr, cg, cb, ca, sampledGx] = sampleRowColorAtTheta(gy, prof, cosMid, sinMid)
      const [u0, u1, u2, u3] = makeAtlasUv(sampledGx, gy, isFrontSide)

      // Outer cylindrical band for pixel row gy
      const x0 = worldCenterX + rOutWorld * a0.cos
      const z0 = zCenter + rOutWorld * zScale * a0.sin
      const x1 = worldCenterX + rOutWorld * a1.cos
      const z1 = zCenter + rOutWorld * zScale * a1.sin

      // Radial outward normals in XZ scaled cleanly for any Z aspect ratio
      const n0Len = Math.hypot(a0.cos, a0.sin / zScale) || 1
      const n1Len = Math.hypot(a1.cos, a1.sin / zScale) || 1
      const n0: [number, number, number] = [a0.cos / n0Len, 0, (a0.sin / zScale) / n0Len]
      const n1: [number, number, number] = [a1.cos / n1Len, 0, (a1.sin / zScale) / n1Len]

      pushTriQuad(
        [x0, yBot, z0],
        [x0, yTop, z0],
        [x1, yTop, z1],
        [x1, yBot, z1],
        n0,
        n0,
        n1,
        n1,
        cr,
        cg,
        cb,
        ca,
        u0,
        u1,
        u2,
        u3,
      )

      // Inner hollow cavity wall if artist left an open center (e.g. hollow goblet / ring / donut)
      if (rInWorld > 1e-5) {
        const ix0 = worldCenterX + rInWorld * a0.cos
        const iz0 = zCenter + rInWorld * zScale * a0.sin
        const ix1 = worldCenterX + rInWorld * a1.cos
        const iz1 = zCenter + rInWorld * zScale * a1.sin
        const inN0: [number, number, number] = [-n0[0], 0, -n0[2]]
        const inN1: [number, number, number] = [-n1[0], 0, -n1[2]]
        pushTriQuad(
          [ix1, yBot, iz1],
          [ix1, yTop, iz1],
          [ix0, yTop, iz0],
          [ix0, yBot, iz0],
          inN1,
          inN1,
          inN0,
          inN0,
          cr,
          cg,
          cb,
          ca,
          u0,
          u1,
          u2,
          u3,
        )
      }

      const [capR, capG, capB, capA, capGx] = sampleOuterEdgeColor(gy, prof, sinMid)
      const [cu0, cu1, cu2, cu3] = makeAtlasUv(capGx, gy, isFrontSide)

      // Top annular step/cap (+Y) closing outward/inward radius jumps vs row above
      const topOuterSpan = rOutWorld > prevOutR + 1e-5 || !prevProf?.active
      const topOuterEnd = !prevProf?.active ? rInWorld : Math.max(rInWorld, Math.min(rOutWorld, prevOutR))
      if (topOuterSpan && rOutWorld > topOuterEnd + 1e-5) {
        const tx0 = worldCenterX + topOuterEnd * a0.cos
        const tz0 = zCenter + topOuterEnd * zScale * a0.sin
        const tx1 = worldCenterX + topOuterEnd * a1.cos
        const tz1 = zCenter + topOuterEnd * zScale * a1.sin
        const topN: [number, number, number] = [0, 1, 0]
        pushTriQuad(
          [x0, yTop, z0],
          [tx0, yTop, tz0],
          [tx1, yTop, tz1],
          [x1, yTop, z1],
          topN,
          topN,
          topN,
          topN,
          capR,
          capG,
          capB,
          capA,
          cu0,
          cu1,
          cu2,
          cu3,
        )
      }
      // Also close top step if inner hole grew compared to previous row
      if (prevProf?.active && prevInR > rInWorld + 1e-5) {
        const outerBand = Math.min(rOutWorld, prevInR)
        if (outerBand > rInWorld + 1e-5) {
          const bx0 = worldCenterX + outerBand * a0.cos
          const bz0 = zCenter + outerBand * zScale * a0.sin
          const bx1 = worldCenterX + outerBand * a1.cos
          const bz1 = zCenter + outerBand * zScale * a1.sin
          const ix0 = worldCenterX + rInWorld * a0.cos
          const iz0 = zCenter + rInWorld * zScale * a0.sin
          const ix1 = worldCenterX + rInWorld * a1.cos
          const iz1 = zCenter + rInWorld * zScale * a1.sin
          const topN: [number, number, number] = [0, 1, 0]
          pushTriQuad(
            [bx0, yTop, bz0],
            [ix0, yTop, iz0],
            [ix1, yTop, iz1],
            [bx1, yTop, bz1],
            topN,
            topN,
            topN,
            topN,
            cr,
            cg,
            cb,
            ca,
            u0,
            u1,
            u2,
            u3,
          )
        }
      }

      // Bottom annular step/cap (-Y) closing outward/inward radius jumps vs row below
      const botOuterSpan = rOutWorld > nextOutR + 1e-5 || !nextProf?.active
      const botOuterEnd = !nextProf?.active ? rInWorld : Math.max(rInWorld, Math.min(rOutWorld, nextOutR))
      if (botOuterSpan && rOutWorld > botOuterEnd + 1e-5) {
        const bx0 = worldCenterX + botOuterEnd * a0.cos
        const bz0 = zCenter + botOuterEnd * zScale * a0.sin
        const bx1 = worldCenterX + botOuterEnd * a1.cos
        const bz1 = zCenter + botOuterEnd * zScale * a1.sin
        const botN: [number, number, number] = [0, -1, 0]
        pushTriQuad(
          [bx0, yBot, bz0],
          [x0, yBot, z0],
          [x1, yBot, z1],
          [bx1, yBot, bz1],
          botN,
          botN,
          botN,
          botN,
          capR,
          capG,
          capB,
          capA,
          cu0,
          cu1,
          cu2,
          cu3,
        )
      }
      if (nextProf?.active && nextInR > rInWorld + 1e-5) {
        const outerBand = Math.min(rOutWorld, nextInR)
        if (outerBand > rInWorld + 1e-5) {
          const ox0 = worldCenterX + outerBand * a0.cos
          const oz0 = zCenter + outerBand * zScale * a0.sin
          const ox1 = worldCenterX + outerBand * a1.cos
          const oz1 = zCenter + outerBand * zScale * a1.sin
          const ix0 = worldCenterX + rInWorld * a0.cos
          const iz0 = zCenter + rInWorld * zScale * a0.sin
          const ix1 = worldCenterX + rInWorld * a1.cos
          const iz1 = zCenter + rInWorld * zScale * a1.sin
          const botN: [number, number, number] = [0, -1, 0]
          pushTriQuad(
            [ix0, yBot, iz0],
            [ox0, yBot, oz0],
            [ox1, yBot, oz1],
            [ix1, yBot, iz1],
            botN,
            botN,
            botN,
            botN,
            cr,
            cg,
            cb,
            ca,
            u0,
            u1,
            u2,
            u3,
          )
        }
      }
    }
  }

  if (vertexCount === 0 || indices.length === 0) return null

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: vertexCount <= 65535 ? new Uint16Array(indices) : new Uint32Array(indices),
    vertexCount,
    hasAlpha,
  }
}
