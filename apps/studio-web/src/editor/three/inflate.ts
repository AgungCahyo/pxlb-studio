import * as THREE from 'three'
import type { ThreeDBackFaceMode, ThreeDInflateCurve, ThreeDSurfaceMode } from '@pxlb/document'
import { applySmoothCreaseNormals, type IndexedBufferSnapshot } from './bevel'

const INF_DIST = 1e12

/**
 * Exact linear-time 1D squared Euclidean distance transform (Felzenszwalb & Huttenlocher).
 */
function edt1d(
  f: Float64Array,
  d: Float64Array,
  v: Int32Array,
  z: Float64Array,
  n: number,
): void {
  let k = 0
  v[0] = 0
  z[0] = -INF_DIST
  z[1] = INF_DIST

  for (let q = 1; q < n; q += 1) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
    while (s <= z[k]!) {
      k -= 1
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
    }
    k += 1
    v[k] = q
    z[k] = s
    z[k + 1] = INF_DIST
  }

  k = 0
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1]! < q) {
      k += 1
    }
    const dx = q - v[k]!
    d[q] = dx * dx + f[v[k]!]!
  }
}

/**
 * Computes exact Euclidean (L2) distance from every active pixel center to the nearest
 * inactive pixel edge (clamped with a 1px virtual transparent border around canvas bounds).
 */
export function computeEuclideanDistanceField(
  active: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const pw = width + 2
  const ph = height + 2
  const totalPadded = pw * ph
  const grid = new Float64Array(totalPadded)

  for (let py = 0; py < ph; py += 1) {
    for (let px = 0; px < pw; px += 1) {
      const idxP = py * pw + px
      if (px === 0 || py === 0 || px === pw - 1 || py === ph - 1) {
        grid[idxP] = 0
      } else {
        const isActive = active[(py - 1) * width + (px - 1)] === 1
        grid[idxP] = isActive ? INF_DIST : 0
      }
    }
  }

  const maxLen = Math.max(pw, ph)
  const f = new Float64Array(maxLen)
  const d = new Float64Array(maxLen)
  const v = new Int32Array(maxLen)
  const z = new Float64Array(maxLen + 1)

  // Transform columns first
  for (let x = 0; x < pw; x += 1) {
    for (let y = 0; y < ph; y += 1) {
      f[y] = grid[y * pw + x]!
    }
    edt1d(f, d, v, z, ph)
    for (let y = 0; y < ph; y += 1) {
      grid[y * pw + x] = d[y]!
    }
  }

  // Transform rows second
  for (let y = 0; y < ph; y += 1) {
    const rowOff = y * pw
    for (let x = 0; x < pw; x += 1) {
      f[x] = grid[rowOff + x]!
    }
    edt1d(f, d, v, z, pw)
    for (let x = 0; x < pw; x += 1) {
      grid[rowOff + x] = d[x]!
    }
  }

  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x
      if (active[idx] !== 1) continue
      const centerDist = Math.sqrt(grid[(y + 1) * pw + (x + 1)]!)
      // Distance from pixel center to outer boundary edge of nearest inactive cell
      out[idx] = Math.max(0.28, centerDist - 0.5)
    }
  }
  return out
}

function evaluateInflateCurveHeight(
  dist: number,
  maxDist: number,
  curve: ThreeDInflateCurve,
): number {
  const safeMax = Math.max(0.5, maxDist)
  const clampedDist = Math.min(safeMax, Math.max(0, dist))
  const u = clampedDist / safeMax
  if (curve === 'sphere') {
    const dr = safeMax - clampedDist
    return Math.sqrt(Math.max(0, safeMax * safeMax - dr * dr))
  }
  if (curve === 'dome') {
    const domeU = 1 - u
    return safeMax * Math.sqrt(Math.max(0, 1 - domeU * domeU)) * 0.92
  }
  // 'pillow': soft organic cushion with gentle rounded belly
  return safeMax * Math.pow(Math.sin(u * Math.PI * 0.5), 0.72) * 0.78
}

export interface BuildInflateSnapshotParams {
  readonly pixels: Uint8ClampedArray
  readonly frontPixels?: Uint8ClampedArray
  readonly backPixels?: Uint8ClampedArray
  readonly hasCustomBack?: boolean
  readonly surfaceMode?: ThreeDSurfaceMode
  readonly width: number
  readonly height: number
  readonly voxelSize: number
  readonly zCenter: number
  readonly depthScale: number
  readonly curve: ThreeDInflateCurve
  readonly bothSides: boolean
  readonly smoothness: number
  readonly backFaceMode: ThreeDBackFaceMode
  readonly smoothShading: boolean
  readonly includeAlpha: (a: number) => boolean
  readonly hasAlpha: boolean
  readonly alphaThreshold: number
  readonly exportQuality: boolean
}

export function buildInflateGeometrySnapshot({
  pixels,
  frontPixels,
  backPixels,
  hasCustomBack = false,
  surfaceMode = 'vertex',
  width,
  height,
  voxelSize,
  zCenter,
  depthScale,
  curve,
  bothSides,
  smoothness,
  backFaceMode,
  smoothShading,
  includeAlpha,
  hasAlpha,
  alphaThreshold,
  exportQuality,
}: BuildInflateSnapshotParams): IndexedBufferSnapshot | null {
  const frontSrc = frontPixels ?? pixels
  const backSrc = backPixels ?? pixels
  const useTextureUvs = surfaceMode === 'texture'
  // Guardrail for huge canvases (> 128px): downsample onto a deterministic proxy grid
  const maxProxyEdge = exportQuality ? 160 : 128
  const stride = Math.max(1, Math.ceil(Math.max(width, height) / maxProxyEdge))
  const gw = Math.max(1, Math.ceil(width / stride))
  const gh = Math.max(1, Math.ceil(height / stride))
  const gVoxel = voxelSize * stride
  const gTotal = gw * gh

  const active = new Uint8Array(gTotal)
  const frArr = new Uint8Array(gTotal)
  const fgArr = new Uint8Array(gTotal)
  const fbArr = new Uint8Array(gTotal)
  const faArr = new Uint8Array(gTotal)
  const brArr = new Uint8Array(gTotal)
  const bgArr = new Uint8Array(gTotal)
  const bbArr = new Uint8Array(gTotal)
  const baArr = new Uint8Array(gTotal)

  let activeCount = 0
  for (let gy = 0; gy < gh; gy += 1) {
    const sy = Math.min(height - 1, Math.floor(gy * stride + stride * 0.5))
    for (let gx = 0; gx < gw; gx += 1) {
      const sx = Math.min(width - 1, Math.floor(gx * stride + stride * 0.5))
      const srcOff = (sy * width + sx) * 4
      const a = pixels[srcOff + 3] ?? 0
      if (a < alphaThreshold || !includeAlpha(a)) continue
      const gIdx = gy * gw + gx
      active[gIdx] = 1
      frArr[gIdx] = frontSrc[srcOff] ?? pixels[srcOff] ?? 0
      fgArr[gIdx] = frontSrc[srcOff + 1] ?? pixels[srcOff + 1] ?? 0
      fbArr[gIdx] = frontSrc[srcOff + 2] ?? pixels[srcOff + 2] ?? 0
      faArr[gIdx] = hasAlpha ? a : 255

      brArr[gIdx] = backSrc[srcOff] ?? pixels[srcOff] ?? 0
      bgArr[gIdx] = backSrc[srcOff + 1] ?? pixels[srcOff + 1] ?? 0
      bbArr[gIdx] = backSrc[srcOff + 2] ?? pixels[srcOff + 2] ?? 0
      baArr[gIdx] = hasAlpha ? a : 255
      activeCount += 1
    }
  }

  if (activeCount === 0) return null

  // Label 8-connected components so distinct islands inflate using their own local radii
  const compId = new Int32Array(gTotal)
  compId.fill(-1)
  const compMaxDist: number[] = []
  const distField = computeEuclideanDistanceField(active, gw, gh)
  const queue = new Int32Array(gTotal)

  for (let startIdx = 0; startIdx < gTotal; startIdx += 1) {
    if (active[startIdx] !== 1 || compId[startIdx] !== -1) continue
    const cid = compMaxDist.length
    let qHead = 0
    let qTail = 0
    queue[qTail++] = startIdx
    compId[startIdx] = cid
    let maxD = distField[startIdx]!

    while (qHead < qTail) {
      const cur = queue[qHead++]!
      const d = distField[cur]!
      if (d > maxD) maxD = d
      const cy = Math.floor(cur / gw)
      const cx = cur - cy * gw
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = cy + dy
        if (ny < 0 || ny >= gh) continue
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue
          const nx = cx + dx
          if (nx < 0 || nx >= gw) continue
          const nIdx = ny * gw + nx
          if (active[nIdx] === 1 && compId[nIdx] === -1) {
            compId[nIdx] = cid
            queue[qTail++] = nIdx
          }
        }
      }
    }

    // Account for actual circular outer radius (max center dist + 0.5px center thickness)
    compMaxDist.push(Math.max(0.55, maxD + 0.5))
  }

  // Raw per-pixel height in grid-pixel units
  let heightArr = new Float32Array(gTotal)
  for (let i = 0; i < gTotal; i += 1) {
    if (active[i] !== 1) continue
    const maxD = compMaxDist[compId[i]!] ?? 1
    heightArr[i] = evaluateInflateCurveHeight(distField[i]!, maxD, curve)
  }

  // Optional mild interior smoothing to soften sharp medial-axis ridges on complex sprites
  const smoothPasses = Math.round(Math.max(0, Math.min(1, smoothness)) * 3)
  if (smoothPasses > 0) {
    const scratch = new Float32Array(gTotal)
    for (let pass = 0; pass < smoothPasses; pass += 1) {
      scratch.set(heightArr)
      for (let y = 1; y < gh - 1; y += 1) {
        for (let x = 1; x < gw - 1; x += 1) {
          const idx = y * gw + x
          if (active[idx] !== 1) continue
          const up = active[(y - 1) * gw + x] === 1
          const dn = active[(y + 1) * gw + x] === 1
          const lf = active[y * gw + (x - 1)] === 1
          const rt = active[y * gw + (x + 1)] === 1
          if (!up || !dn || !lf || !rt) continue
          const avg =
            (heightArr[(y - 1) * gw + x]! +
              heightArr[(y + 1) * gw + x]! +
              heightArr[y * gw + (x - 1)]! +
              heightArr[y * gw + (x + 1)]!) *
            0.25
          scratch[idx] = heightArr[idx]! * 0.55 + avg * 0.45
        }
      }
      heightArr.set(scratch)
    }
  }

  // Evaluate continuous half-grid corner heights so adjacent pixels share identical Z along seams
  // Any corner touching an inactive cell clamps strictly to 0 -> watertight equator seal at zCenter!
  const cornerW = gw + 1
  const cornerH = gh + 1
  const cornerZ = new Float32Array(cornerW * cornerH)
  const cornerNormX = new Float32Array(cornerW * cornerH)
  const cornerNormY = new Float32Array(cornerW * cornerH)
  const cornerNormZ = new Float32Array(cornerW * cornerH)

  const worldZScale = gVoxel * Math.max(0.15, depthScale)

  for (let cy = 0; cy < cornerH; cy += 1) {
    for (let cx = 0; cx < cornerW; cx += 1) {
      let sumH = 0
      let touchingEmpty = false
      let anyActive = false
      for (let oy = -1; oy <= 0; oy += 1) {
        const py = cy + oy
        for (let ox = -1; ox <= 0; ox += 1) {
          const px = cx + ox
          if (px < 0 || py < 0 || px >= gw || py >= gh) {
            touchingEmpty = true
            continue
          }
          const pIdx = py * gw + px
          if (active[pIdx] !== 1) {
            touchingEmpty = true
          } else {
            anyActive = true
            sumH += heightArr[pIdx]!
          }
        }
      }
      const cIdx = cy * cornerW + cx
      if (!anyActive || touchingEmpty) {
        cornerZ[cIdx] = 0
      } else {
        cornerZ[cIdx] = (sumH * 0.25) * worldZScale
      }
    }
  }

  // Precompute outward continuous vertex normals across corner lattice
  const inv2Step = 1 / (2 * gVoxel)
  for (let cy = 0; cy < cornerH; cy += 1) {
    for (let cx = 0; cx < cornerW; cx += 1) {
      const cIdx = cy * cornerW + cx
      const zL = cx > 0 ? cornerZ[cy * cornerW + (cx - 1)]! : 0
      const zR = cx + 1 < cornerW ? cornerZ[cy * cornerW + (cx + 1)]! : 0
      const zU = cy > 0 ? cornerZ[(cy - 1) * cornerW + cx]! : 0
      const zD = cy + 1 < cornerH ? cornerZ[(cy + 1) * cornerW + cx]! : 0
      const dzdx = (zR - zL) * inv2Step
      // Note: cy grows downward while worldY grows upward, so dz/dyWorld = -(zD - zU)/(2*gVoxel)
      const dzdyWorld = -(zD - zU) * inv2Step
      let nx = -dzdx
      let ny = -dzdyWorld
      let nz = 1
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len
      ny /= len
      nz /= len
      cornerNormX[cIdx] = nx
      cornerNormY[cIdx] = ny
      cornerNormZ[cIdx] = nz
    }
  }

  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  let vertexCount = 0

  const tmpColor = new THREE.Color()
  const halfW = (width / stride) * 0.5
  const halfH = (height / stride) * 0.5

  const emitQuad = (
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

  // Side-by-side 2-panel texture atlas width with 2px gutter to prevent any seam bleed
  const atlasW = width * 2 + 2
  const backShade = backFaceMode === 'solid-edge' && !hasCustomBack ? 0.72 : 1.0

  for (let gy = 0; gy < gh; gy += 1) {
    const yTop = (halfH - gy) * gVoxel
    const yBot = (halfH - (gy + 1)) * gVoxel
    const pxY0 = Math.min(height, gy * stride)
    const pxY1 = Math.min(height, (gy + 1) * stride)
    const vTop = 1 - pxY0 / height
    const vBot = 1 - pxY1 / height

    for (let gx = 0; gx < gw; gx += 1) {
      const idx = gy * gw + gx
      if (active[idx] !== 1) continue
      const xLeft = (gx - halfW) * gVoxel
      const xRight = (gx + 1 - halfW) * gVoxel

      const pxX0 = Math.min(width, gx * stride)
      const pxX1 = Math.min(width, (gx + 1) * stride)
      const fu0 = pxX0 / atlasW
      const fu1 = pxX1 / atlasW
      const bu0 = (width + 2 + pxX0) / atlasW
      const bu1 = (width + 2 + pxX1) / atlasW

      const c01 = gy * cornerW + gx // top-left
      const c11 = gy * cornerW + (gx + 1) // top-right
      const c00 = (gy + 1) * cornerW + gx // bottom-left
      const c10 = (gy + 1) * cornerW + (gx + 1) // bottom-right

      const z00 = cornerZ[c00]!
      const z10 = cornerZ[c10]!
      const z11 = cornerZ[c11]!
      const z01 = cornerZ[c01]!

      let fcr = 1
      let fcg = 1
      let fcb = 1
      const fca = faArr[idx]! / 255
      if (!useTextureUvs) {
        tmpColor.setRGB(frArr[idx]! / 255, fgArr[idx]! / 255, fbArr[idx]! / 255, THREE.SRGBColorSpace)
        fcr = tmpColor.r
        fcg = tmpColor.g
        fcb = tmpColor.b
      }

      let bcr = backShade
      let bcg = backShade
      let bcb = backShade
      const bca = baArr[idx]! / 255
      if (!useTextureUvs) {
        tmpColor.setRGB(brArr[idx]! / 255, bgArr[idx]! / 255, bbArr[idx]! / 255, THREE.SRGBColorSpace)
        bcr = tmpColor.r * backShade
        bcg = tmpColor.g * backShade
        bcb = tmpColor.b * backShade
      }

      const n00: [number, number, number] = [cornerNormX[c00]!, cornerNormY[c00]!, cornerNormZ[c00]!]
      const n10: [number, number, number] = [cornerNormX[c10]!, cornerNormY[c10]!, cornerNormZ[c10]!]
      const n11: [number, number, number] = [cornerNormX[c11]!, cornerNormY[c11]!, cornerNormZ[c11]!]
      const n01: [number, number, number] = [cornerNormX[c01]!, cornerNormY[c01]!, cornerNormZ[c01]!]

      const fuv0: [number, number] = useTextureUvs ? [fu0, vBot] : [0, 0]
      const fuv1: [number, number] = useTextureUvs ? [fu1, vBot] : [1, 0]
      const fuv2: [number, number] = useTextureUvs ? [fu1, vTop] : [1, 1]
      const fuv3: [number, number] = useTextureUvs ? [fu0, vTop] : [0, 1]

      const buv0: [number, number] = useTextureUvs ? [bu1, vBot] : [0, 0]
      const buv1: [number, number] = useTextureUvs ? [bu0, vBot] : [1, 0]
      const buv2: [number, number] = useTextureUvs ? [bu0, vTop] : [1, 1]
      const buv3: [number, number] = useTextureUvs ? [bu1, vTop] : [0, 1]

      // Front face (+Z dome)
      if (smoothShading) {
        emitQuad(
          [xLeft, yBot, zCenter + z00],
          [xRight, yBot, zCenter + z10],
          [xRight, yTop, zCenter + z11],
          [xLeft, yTop, zCenter + z01],
          n00,
          n10,
          n11,
          n01,
          fcr,
          fcg,
          fcb,
          fca,
          fuv0,
          fuv1,
          fuv2,
          fuv3,
        )
      } else {
        const ux = xRight - xLeft
        const uy = 0
        const uz = z10 - z00
        const vx = xRight - xLeft
        const vy = yTop - yBot
        const vz = z11 - z00
        let fnx = uy * vz - uz * vy
        let fny = uz * vx - ux * vz
        let fnz = ux * vy - uy * vx
        const fl = Math.hypot(fnx, fny, fnz) || 1
        fnx /= fl
        fny /= fl
        fnz /= fl
        const fn: [number, number, number] = [fnx, fny, fnz]
        emitQuad(
          [xLeft, yBot, zCenter + z00],
          [xRight, yBot, zCenter + z10],
          [xRight, yTop, zCenter + z11],
          [xLeft, yTop, zCenter + z01],
          fn,
          fn,
          fn,
          fn,
          fcr,
          fcg,
          fcb,
          fca,
          fuv0,
          fuv1,
          fuv2,
          fuv3,
        )
      }

      // Back face (-Z dome or flat back cap)
      if (bothSides) {
        if (smoothShading) {
          emitQuad(
            [xRight, yBot, zCenter - z10],
            [xLeft, yBot, zCenter - z00],
            [xLeft, yTop, zCenter - z01],
            [xRight, yTop, zCenter - z11],
            [n10[0], n10[1], -n10[2]],
            [n00[0], n00[1], -n00[2]],
            [n01[0], n01[1], -n01[2]],
            [n11[0], n11[1], -n11[2]],
            bcr,
            bcg,
            bcb,
            bca,
            buv0,
            buv1,
            buv2,
            buv3,
          )
        } else {
          const fnB: [number, number, number] = [n00[0], n00[1], -n00[2]]
          emitQuad(
            [xRight, yBot, zCenter - z10],
            [xLeft, yBot, zCenter - z00],
            [xLeft, yTop, zCenter - z01],
            [xRight, yTop, zCenter - z11],
            fnB,
            fnB,
            fnB,
            fnB,
            bcr,
            bcg,
            bcb,
            bca,
            buv0,
            buv1,
            buv2,
            buv3,
          )
        }
      } else {
        const flatN: [number, number, number] = [0, 0, -1]
        emitQuad(
          [xRight, yBot, zCenter],
          [xLeft, yBot, zCenter],
          [xLeft, yTop, zCenter],
          [xRight, yTop, zCenter],
          flatN,
          flatN,
          flatN,
          flatN,
          bcr,
          bcg,
          bcb,
          bca,
          buv0,
          buv1,
          buv2,
          buv3,
        )
      }
    }
  }

  if (vertexCount === 0 || indices.length === 0) return null

  const posArr = new Float32Array(positions)
  const normArr = new Float32Array(normals)
  if (!smoothShading) {
    applySmoothCreaseNormals(posArr, normArr, 24)
  }

  return {
    positions: posArr,
    normals: normArr,
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: vertexCount <= 65535 ? new Uint16Array(indices) : new Uint32Array(indices),
    vertexCount,
    hasAlpha,
  }
}
