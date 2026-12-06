import type {
  BevelCurvePoint,
  BevelProfile,
  BevelSettings,
  BevelTransitionShape,
} from '@pxlb/document'

export interface BevelProfileStep {
  readonly rPx: number
  readonly zFraction: number
}

export interface CompiledBevelProfile {
  readonly steps: readonly BevelProfileStep[]
  readonly totalWidthPx: number
  readonly baseZFraction: number
  readonly topZFraction: number
  readonly smoothNormals: boolean
}

export interface IndexedBufferSnapshot {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly colors: Float32Array
  readonly indices: Uint16Array | Uint32Array
  readonly vertexCount: number
  readonly hasAlpha: boolean
}

export interface MutableMeshData {
  positions: number[]
  normals: number[]
  uvs: number[]
  colors: number[]
  indices: number[]
  vertexCount: number
  hasAlpha: boolean
}

const MIN_RIM_Z_FRACTION = 0.1
const MAX_BEVEL_WIDTH_PX = 2.25

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

export function applyBevelTransition(t: number, shape: BevelTransitionShape): number {
  const u = clamp01(t)
  switch (shape) {
    case 'linear':
      return u
    case 'ease-in':
      return u * u
    case 'ease-out':
      return 1 - (1 - u) * (1 - u)
    case 'ease-in-out':
      return u * u * (3 - 2 * u)
    case 'step':
      return u
  }
}

export function evaluateCustomCurveDepth(
  curve: readonly BevelCurvePoint[] | undefined,
  u: number,
): number {
  const t = clamp01(u)
  if (!curve || curve.length < 2) return t
  if (t <= curve[0]!.t) return clamp01(curve[0]!.depth)
  const last = curve[curve.length - 1]!
  if (t >= last.t) return clamp01(last.depth)
  for (let i = 0; i < curve.length - 1; i += 1) {
    const a = curve[i]!
    const b = curve[i + 1]!
    if (t <= b.t) {
      const span = b.t - a.t
      if (span <= 1e-6) return clamp01(b.depth)
      const local = (t - a.t) / span
      return clamp01(a.depth + (b.depth - a.depth) * local)
    }
  }
  return clamp01(last.depth)
}

function evaluateProfilePoint(
  profile: BevelProfile,
  transition: BevelTransitionShape,
  t: number,
  customCurve: readonly BevelCurvePoint[] | undefined,
): { readonly uR: number; readonly uZ: number } {
  const u = applyBevelTransition(t, transition)
  switch (profile) {
    case 'chamfer':
      return { uR: u, uZ: u }
    case 'rounded':
      // Exact circular quarter-arc tangent-aligned with flat cap at u = 1
      return {
        uR: 1 - Math.cos(u * Math.PI * 0.5),
        uZ: Math.sin(u * Math.PI * 0.5),
      }
    case 'convex':
      // Pronounced outward ovolo crown above chamfer slope
      return {
        uR: u,
        uZ: 1 - Math.pow(1 - u, 2.4),
      }
    case 'concave':
      // Inward cove scoop below chamfer slope
      return {
        uR: u,
        uZ: 1 - Math.cos(u * Math.PI * 0.5),
      }
    case 'custom':
      return {
        uR: u,
        uZ: evaluateCustomCurveDepth(customCurve, u),
      }
  }
}

export function compileBevelProfileSteps(
  settings: BevelSettings,
  maxSpriteRadiusPx: number,
  forceHighQuality = false,
): CompiledBevelProfile {
  const qualityCap =
    forceHighQuality || settings.previewQuality === 'high'
      ? 12
      : settings.previewQuality === 'balanced'
        ? 6
        : 2

  const requestedWidth = Math.max(0.05, Math.min(2.0, settings.width))
  const safeMaxWidth =
    maxSpriteRadiusPx <= 1.05
      ? Math.max(0.12, maxSpriteRadiusPx * 0.84)
      : Math.min(MAX_BEVEL_WIDTH_PX, Math.max(0.42, maxSpriteRadiusPx * 0.88))
  const totalWidthPx = Math.min(requestedWidth, safeMaxWidth)

  const totalDepthDrop = Math.max(0.04, Math.min(0.88, settings.depth))
  const baseZFraction = Math.max(MIN_RIM_Z_FRACTION, 1.0 - totalDepthDrop)
  const topZFraction = 1.0

  const levels = settings.levels.length > 0
    ? settings.levels
    : [{ width: 1, depth: 1, profile: settings.profile, transition: settings.transition, segments: settings.segments }]

  let widthWeightSum = 0
  let depthWeightSum = 0
  for (const lvl of levels) {
    widthWeightSum += Math.max(0.05, lvl.width)
    depthWeightSum += Math.max(0.05, lvl.depth)
  }

  const steps: BevelProfileStep[] = [{ rPx: 0, zFraction: baseZFraction }]
  let accR = 0
  let accZ = baseZFraction
  const isSmooth = settings.mode === 'smooth'

  for (let i = 0; i < levels.length; i += 1) {
    const lvl = levels[i]!
    const wFrac = Math.max(0.05, lvl.width) / widthWeightSum
    const dFrac = Math.max(0.05, lvl.depth) / depthWeightSum
    const rStart = accR
    const rEnd = i === levels.length - 1 ? totalWidthPx : accR + totalWidthPx * wFrac
    const zStart = accZ
    const zEnd = i === levels.length - 1 ? topZFraction : accZ + totalDepthDrop * dFrac

    const rawSegs = lvl.segments ?? settings.segments
    let segCount = Math.max(1, Math.min(qualityCap, Math.round(rawSegs)))
    if (!isSmooth) {
      if (lvl.profile === 'chamfer' && lvl.transition !== 'step') {
        segCount = 1
      } else {
        segCount = Math.max(2, Math.min(4, segCount))
      }
    } else if (lvl.profile !== 'chamfer') {
      segCount = Math.max(3, Math.min(qualityCap, Math.max(segCount, 4)))
    }

    if (lvl.transition === 'step') {
      // Crisp orthogonal terrace step(s): vertical riser followed by flat horizontal tread
      const stairCount = Math.max(1, Math.min(4, isSmooth ? Math.min(segCount, 2) : segCount))
      let prevR = rStart
      let prevZ = zStart
      for (let s = 1; s <= stairCount; s += 1) {
        const frac = s / stairCount
        const { uR, uZ } = evaluateProfilePoint(lvl.profile, 'linear', frac, settings.customCurve)
        const nextR = rStart + (rEnd - rStart) * uR
        const nextZ = zStart + (zEnd - zStart) * uZ
        if (Math.abs(nextZ - prevZ) > 1e-5) {
          steps.push({ rPx: prevR, zFraction: nextZ })
        }
        if (nextR > prevR + 1e-5) {
          steps.push({ rPx: nextR, zFraction: nextZ })
        }
        prevR = nextR
        prevZ = nextZ
      }
    } else {
      for (let s = 1; s <= segCount; s += 1) {
        const frac = s / segCount
        const { uR, uZ } = evaluateProfilePoint(
          lvl.profile,
          lvl.transition,
          frac,
          settings.customCurve,
        )
        const prev = steps[steps.length - 1]!
        const nextR = Math.max(prev.rPx, rStart + (rEnd - rStart) * uR)
        const nextZ =
          lvl.profile === 'custom'
            ? Math.max(MIN_RIM_Z_FRACTION, Math.min(1.0, zStart + (zEnd - zStart) * uZ))
            : Math.max(MIN_RIM_Z_FRACTION, Math.min(1.0, zStart + (zEnd - zStart) * uZ))

        if (nextR - prev.rPx > 1e-5 || Math.abs(nextZ - prev.zFraction) > 1e-5) {
          steps.push({ rPx: nextR, zFraction: nextZ })
        }
      }
    }

    accR = rEnd
    accZ = zEnd
  }

  // Ensure exact endpoint
  const last = steps[steps.length - 1]!
  if (Math.abs(last.rPx - totalWidthPx) > 1e-5 || Math.abs(last.zFraction - topZFraction) > 1e-5) {
    steps.push({
      rPx: Math.max(last.rPx, totalWidthPx),
      zFraction: topZFraction,
    })
  }

  return {
    steps,
    totalWidthPx,
    baseZFraction,
    topZFraction,
    smoothNormals: isSmooth,
  }
}

export interface LInfDistanceData {
  readonly rings: Uint16Array
  readonly maxRing: number
  readonly maxSubPixelDist: number
  readonly halfGridW: number
  readonly halfGridH: number
  readonly halfDist: Float32Array
}

const distanceFieldCache = new WeakMap<Uint8Array, Map<string, LInfDistanceData>>()

/**
 * Computes exact continuous L_infinity distance to inactive pixels at half-pixel resolution
 * so shared vertices between adjacent pixel cells always read identical distances.
 */
export function computePixelLInfField(
  active: Uint8Array,
  width: number,
  height: number,
  maxBevelSearchPx: number,
  cacheKey?: string,
): LInfDistanceData {
  const searchRadius = Math.max(1, Math.ceil(maxBevelSearchPx) + 1)
  if (cacheKey !== undefined) {
    const byMask = distanceFieldCache.get(active)
    const hit = byMask?.get(`${width}x${height}:${searchRadius}`)
    if (hit) return hit
  }

  const total = width * height
  const rings = new Uint16Array(total)
  const infVal = width + height + 2

  // Forward pass (top-left -> bottom-right)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x
      if (active[idx] === 0) {
        rings[idx] = 0
        continue
      }
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        rings[idx] = 1
        continue
      }
      const n1 = rings[(y - 1) * width + x]!
      const n2 = rings[y * width + (x - 1)]!
      const n3 = rings[(y - 1) * width + (x - 1)]!
      const n4 = rings[(y - 1) * width + (x + 1)]!
      rings[idx] = Math.min(infVal, Math.min(n1, n2, n3, n4) + 1)
    }
  }

  // Backward pass (bottom-right -> top-left)
  let maxRing = 0
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const idx = y * width + x
      if (active[idx] === 0) continue
      let best = rings[idx]!
      if (x + 1 < width) best = Math.min(best, rings[y * width + (x + 1)]! + 1)
      if (y + 1 < height) {
        best = Math.min(best, rings[(y + 1) * width + x]! + 1)
        if (x > 0) best = Math.min(best, rings[(y + 1) * width + (x - 1)]! + 1)
        if (x + 1 < width) best = Math.min(best, rings[(y + 1) * width + (x + 1)]! + 1)
      }
      rings[idx] = best
      if (best > maxRing) maxRing = best
    }
  }

  const halfGridW = width * 2 + 1
  const halfGridH = height * 2 + 1
  const halfDist = new Float32Array(halfGridW * halfGridH)
  halfDist.fill(searchRadius + 1)

  // Only evaluate exact half-grid distances on/around boundary-band pixels
  const visitedVert = new Uint8Array(halfGridW * halfGridH)
  let maxSubPixelDist = 0

  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      const ring = rings[py * width + px]!
      if (ring === 0 || ring > searchRadius) continue

      for (let oy = 0; oy <= 2; oy += 1) {
        const hy = py * 2 + oy
        for (let ox = 0; ox <= 2; ox += 1) {
          const hx = px * 2 + ox
          const hIdx = hy * halfGridW + hx
          if (visitedVert[hIdx] === 1) continue
          visitedVert[hIdx] = 1

          const gxPos = hx * 0.5
          const gyPos = hy * 0.5
          let minD = searchRadius + 1

          const minX = Math.floor(gxPos - searchRadius)
          const maxX = Math.ceil(gxPos + searchRadius) - 1
          const minY = Math.floor(gyPos - searchRadius)
          const maxY = Math.ceil(gyPos + searchRadius) - 1

          for (let sy = minY; sy <= maxY; sy += 1) {
            const dy =
              gyPos < sy ? sy - gyPos : gyPos > sy + 1 ? gyPos - (sy + 1) : 0
            if (dy >= minD) continue
            for (let sx = minX; sx <= maxX; sx += 1) {
              const isEmpty =
                sx < 0 ||
                sx >= width ||
                sy < 0 ||
                sy >= height ||
                active[sy * width + sx] === 0
              if (!isEmpty) continue
              const dx =
                gxPos < sx ? sx - gxPos : gxPos > sx + 1 ? gxPos - (sx + 1) : 0
              const dist = dx > dy ? dx : dy
              if (dist < minD) minD = dist
            }
          }

          halfDist[hIdx] = minD
          if (minD > maxSubPixelDist) maxSubPixelDist = minD
        }
      }
    }
  }

  // Fallback maxSubPixelDist when maxRing > searchRadius
  const effectiveMaxRadius = Math.max(maxSubPixelDist, maxRing > 0 ? maxRing - 0.5 : 0)

  const result: LInfDistanceData = {
    rings,
    maxRing,
    maxSubPixelDist: effectiveMaxRadius,
    halfGridW,
    halfGridH,
    halfDist,
  }

  if (cacheKey !== undefined) {
    let map = distanceFieldCache.get(active)
    if (!map) {
      map = new Map()
      distanceFieldCache.set(active, map)
    }
    map.set(`${width}x${height}:${searchRadius}`, result)
  }

  return result
}

interface PolyVertex2D {
  readonly x: number
  readonly y: number
  readonly d: number
}

function clipPolyMinD(poly: readonly PolyVertex2D[], minD: number): PolyVertex2D[] {
  const n = poly.length
  if (n === 0) return []
  const out: PolyVertex2D[] = []
  const eps = 1e-7
  for (let i = 0; i < n; i += 1) {
    const cur = poly[i]!
    const prev = poly[(i + n - 1) % n]!
    const curIn = cur.d >= minD - eps
    const prevIn = prev.d >= minD - eps
    if (curIn !== prevIn) {
      const denom = cur.d - prev.d
      const t = Math.abs(denom) > 1e-9 ? clamp01((minD - prev.d) / denom) : 0.5
      out.push({
        x: prev.x + (cur.x - prev.x) * t,
        y: prev.y + (cur.y - prev.y) * t,
        d: minD,
      })
    }
    if (curIn) {
      out.push(cur)
    }
  }
  return out
}

function clipPolyMaxD(poly: readonly PolyVertex2D[], maxD: number): PolyVertex2D[] {
  const n = poly.length
  if (n === 0) return []
  const out: PolyVertex2D[] = []
  const eps = 1e-7
  for (let i = 0; i < n; i += 1) {
    const cur = poly[i]!
    const prev = poly[(i + n - 1) % n]!
    const curIn = cur.d <= maxD + eps
    const prevIn = prev.d <= maxD + eps
    if (curIn !== prevIn) {
      const denom = cur.d - prev.d
      const t = Math.abs(denom) > 1e-9 ? clamp01((maxD - prev.d) / denom) : 0.5
      out.push({
        x: prev.x + (cur.x - prev.x) * t,
        y: prev.y + (cur.y - prev.y) * t,
        d: maxD,
      })
    }
    if (curIn) {
      out.push(cur)
    }
  }
  return out
}

function extractIsoSegment(
  tri: readonly [PolyVertex2D, PolyVertex2D, PolyVertex2D],
  isoD: number,
): readonly [PolyVertex2D, PolyVertex2D] | null {
  const pts: PolyVertex2D[] = []
  for (let i = 0; i < 3; i += 1) {
    const a = tri[i]!
    const b = tri[(i + 1) % 3]!
    const da = a.d - isoD
    const db = b.d - isoD
    if ((da <= 0 && db >= 0) || (da >= 0 && db <= 0)) {
      if (Math.abs(da) < 1e-7 && Math.abs(db) < 1e-7) {
        pts.push(a, b)
      } else if (Math.abs(db - da) > 1e-9) {
        const t = clamp01(-da / (db - da))
        const candidate: PolyVertex2D = {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          d: isoD,
        }
        if (
          pts.every(
            (p) => Math.hypot(p.x - candidate.x, p.y - candidate.y) > 1e-6,
          )
        ) {
          pts.push(candidate)
        }
      }
    }
  }
  if (pts.length < 2) return null
  const p0 = pts[0]!
  let p1 = pts[1]!
  for (let i = 2; i < pts.length; i += 1) {
    if (Math.hypot(pts[i]!.x - p0.x, pts[i]!.y - p0.y) > Math.hypot(p1.x - p0.x, p1.y - p0.y)) {
      p1 = pts[i]!
    }
  }
  if (Math.hypot(p1.x - p0.x, p1.y - p0.y) <= 1e-6) return null
  return [p0, p1]
}

function pushTriangle(
  mesh: MutableMeshData,
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  expectedOutward: readonly [number, number, number],
  uvScaleX: number,
  uvOriginX: number,
  uvOriginY: number,
  cr: number,
  cg: number,
  cb: number,
  ca: number,
): void {
  const ux = p1[0] - p0[0]
  const uy = p1[1] - p0[1]
  const uz = p1[2] - p0[2]
  const vx = p2[0] - p0[0]
  const vy = p2[1] - p0[1]
  const vz = p2[2] - p0[2]

  let nx = uy * vz - uz * vy
  let ny = uz * vx - ux * vz
  let nz = ux * vy - uy * vx
  const nLen = Math.hypot(nx, ny, nz)
  if (nLen <= 1e-10) return

  nx /= nLen
  ny /= nLen
  nz /= nLen

  const dot = nx * expectedOutward[0] + ny * expectedOutward[1] + nz * expectedOutward[2]
  let a = p0
  let b = p1
  let c = p2
  if (dot < 0) {
    b = p2
    c = p1
    nx = -nx
    ny = -ny
    nz = -nz
  }

  const base = mesh.vertexCount
  mesh.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
  mesh.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz)
  mesh.uvs.push(
    (a[0] - uvOriginX) * uvScaleX,
    (a[1] - uvOriginY) * uvScaleX,
    (b[0] - uvOriginX) * uvScaleX,
    (b[1] - uvOriginY) * uvScaleX,
    (c[0] - uvOriginX) * uvScaleX,
    (c[1] - uvOriginY) * uvScaleX,
  )
  if (mesh.hasAlpha) {
    mesh.colors.push(cr, cg, cb, ca, cr, cg, cb, ca, cr, cg, cb, ca)
  } else {
    mesh.colors.push(cr, cg, cb, cr, cg, cb, cr, cg, cb)
  }
  mesh.indices.push(base, base + 1, base + 2)
  mesh.vertexCount += 3
}

/**
 * Emits all multi-level bevel and inner-cap triangles for a single boundary-band pixel
 * on both +Z front and -Z back surfaces using the 8 exact affine sub-triangles of the cell.
 */
export function emitBeveledPixelCell(
  mesh: MutableMeshData,
  px: number,
  py: number,
  halfW: number,
  halfH: number,
  voxelSize: number,
  zCenter: number,
  halfDepthFull: number,
  profile: CompiledBevelProfile,
  field: LInfDistanceData,
  cr: number,
  cg: number,
  cb: number,
  ca: number,
  backCr = cr,
  backCg = cg,
  backCb = cb,
): void {
  const { halfGridW, halfDist } = field
  const hx0 = px * 2
  const hy0 = py * 2

  const vx = (ox: number) => (px + ox * 0.5 - halfW) * voxelSize
  const vy = (oy: number) => (halfH - (py + oy * 0.5)) * voxelSize
  const vd = (ox: number, oy: number) => halfDist[(hy0 + oy) * halfGridW + (hx0 + ox)]!

  const vC: PolyVertex2D = { x: vx(1), y: vy(1), d: vd(1, 1) }
  const ringPts: readonly PolyVertex2D[] = [
    { x: vx(0), y: vy(0), d: vd(0, 0) }, // TL
    { x: vx(1), y: vy(0), d: vd(1, 0) }, // T
    { x: vx(2), y: vy(0), d: vd(2, 0) }, // TR
    { x: vx(2), y: vy(1), d: vd(2, 1) }, // R
    { x: vx(2), y: vy(2), d: vd(2, 2) }, // BR
    { x: vx(1), y: vy(2), d: vd(1, 2) }, // B
    { x: vx(0), y: vy(2), d: vd(0, 2) }, // BL
    { x: vx(0), y: vy(1), d: vd(0, 1) }, // L
  ]

  const uvScale = 1 / Math.max(1e-6, voxelSize)
  const cellOriginX = (px - halfW) * voxelSize
  const cellOriginY = (halfH - (py + 1)) * voxelSize
  const steps = profile.steps
  const totalW = profile.totalWidthPx

  for (let sIdx = 0; sIdx < 8; sIdx += 1) {
    const pA = ringPts[sIdx]!
    const pB = ringPts[(sIdx + 1) % 8]!
    const tri: readonly [PolyVertex2D, PolyVertex2D, PolyVertex2D] = [vC, pB, pA]

    const minD = Math.min(tri[0].d, tri[1].d, tri[2].d)
    const maxD = Math.max(tri[0].d, tri[1].d, tri[2].d)

    // Outward 2D gradient direction (-grad(d)) for vertical riser orientation
    const ax = tri[1].x - tri[0].x
    const ay = tri[1].y - tri[0].y
    const ad = tri[1].d - tri[0].d
    const bx = tri[2].x - tri[0].x
    const by = tri[2].y - tri[0].y
    const bd = tri[2].d - tri[0].d
    const det = ax * by - ay * bx
    let outDirX = 0
    let outDirY = 0
    if (Math.abs(det) > 1e-12) {
      const gradX = (ad * by - bd * ay) / det
      const gradY = (ax * bd - bx * ad) / det
      const gLen = Math.hypot(gradX, gradY)
      if (gLen > 1e-8) {
        outDirX = -gradX / gLen
        outDirY = -gradY / gLen
      }
    }

    // Slice bevel bands
    for (let k = 0; k < steps.length - 1; k += 1) {
      const s0 = steps[k]!
      const s1 = steps[k + 1]!
      const rLo = s0.rPx
      const rHi = s1.rPx
      const zLo = s0.zFraction
      const zHi = s1.zFraction

      if (rHi <= rLo + 1e-7) {
        // Vertical step riser along iso-line d = rLo
        if (Math.abs(zHi - zLo) > 1e-6 && minD <= rLo + 1e-6 && maxD >= rLo - 1e-6) {
          const seg = extractIsoSegment(tri, rLo)
          if (seg && (outDirX !== 0 || outDirY !== 0)) {
            const [q0, q1] = seg
            const fz0 = zCenter + halfDepthFull * zLo
            const fz1 = zCenter + halfDepthFull * zHi
            const bz0 = zCenter - halfDepthFull * zLo
            const bz1 = zCenter - halfDepthFull * zHi
            const nOut: readonly [number, number, number] = [outDirX, outDirY, 0]

            // Front riser
            pushTriangle(mesh, [q0.x, q0.y, fz0], [q1.x, q1.y, fz0], [q1.x, q1.y, fz1], nOut, uvScale, cellOriginX, cellOriginY, cr, cg, cb, ca)
            pushTriangle(mesh, [q0.x, q0.y, fz0], [q1.x, q1.y, fz1], [q0.x, q0.y, fz1], nOut, uvScale, cellOriginX, cellOriginY, cr, cg, cb, ca)
            // Back riser
            pushTriangle(mesh, [q0.x, q0.y, bz1], [q1.x, q1.y, bz1], [q1.x, q1.y, bz0], nOut, uvScale, cellOriginX, cellOriginY, backCr, backCg, backCb, ca)
            pushTriangle(mesh, [q0.x, q0.y, bz1], [q1.x, q1.y, bz0], [q0.x, q0.y, bz0], nOut, uvScale, cellOriginX, cellOriginY, backCr, backCg, backCb, ca)
          }
        }
        continue
      }

      if (maxD <= rLo + 1e-7 || minD >= rHi - 1e-7) continue

      let clipped = clipPolyMinD(tri, rLo)
      if (clipped.length < 3) continue
      clipped = clipPolyMaxD(clipped, rHi)
      if (clipped.length < 3) continue

      const span = rHi - rLo
      const frontPts: Array<readonly [number, number, number]> = []
      const backPts: Array<readonly [number, number, number]> = []
      for (const pt of clipped) {
        const frac = clamp01((pt.d - rLo) / span)
        const zOff = halfDepthFull * (zLo + (zHi - zLo) * frac)
        frontPts.push([pt.x, pt.y, zCenter + zOff])
        backPts.push([pt.x, pt.y, zCenter - zOff])
      }

      for (let i = 1; i < frontPts.length - 1; i += 1) {
        pushTriangle(
          mesh,
          frontPts[0]!,
          frontPts[i]!,
          frontPts[i + 1]!,
          [0, 0, 1],
          uvScale,
          cellOriginX,
          cellOriginY,
          cr,
          cg,
          cb,
          ca,
        )
        pushTriangle(
          mesh,
          backPts[0]!,
          backPts[i + 1]!,
          backPts[i]!,
          [0, 0, -1],
          uvScale,
          cellOriginX,
          cellOriginY,
          backCr,
          backCg,
          backCb,
          ca,
        )
      }
    }

    // Flat inner plateau inside boundary cell where d >= totalWidthPx
    if (maxD > totalW + 1e-7) {
      const capPoly = clipPolyMinD(tri, totalW)
      if (capPoly.length >= 3) {
        const zTop = zCenter + halfDepthFull * profile.topZFraction
        const zBot = zCenter - halfDepthFull * profile.topZFraction
        for (let i = 1; i < capPoly.length - 1; i += 1) {
          const p0 = capPoly[0]!
          const p1 = capPoly[i]!
          const p2 = capPoly[i + 1]!
          pushTriangle(
            mesh,
            [p0.x, p0.y, zTop],
            [p1.x, p1.y, zTop],
            [p2.x, p2.y, zTop],
            [0, 0, 1],
            uvScale,
            cellOriginX,
            cellOriginY,
            cr,
            cg,
            cb,
            ca,
          )
          pushTriangle(
            mesh,
            [p0.x, p0.y, zBot],
            [p2.x, p2.y, zBot],
            [p1.x, p1.y, zBot],
            [0, 0, -1],
            uvScale,
            cellOriginX,
            cellOriginY,
            backCr,
            backCg,
            backCb,
            ca,
          )
        }
      }
    }
  }
}

/**
 * Emits a watertight multi-level beveled voxel block for `voxels` mode.
 */
export function emitBeveledVoxelCube(
  mesh: MutableMeshData,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  zCenter: number,
  halfDepthFull: number,
  voxelSpan: number,
  profile: CompiledBevelProfile,
  cr: number,
  cg: number,
  cb: number,
  ca: number,
  backCr = cr,
  backCg = cg,
  backCb = cb,
): void {
  const halfCell = voxelSpan * 0.5
  const uvScale = 1 / Math.max(1e-6, voxelSpan)
  const steps = profile.steps
  const totalW = Math.max(0.05, profile.totalWidthPx)
  const voxelInsetFraction = Math.min(0.86, Math.max(0.18, (totalW / 0.5) * 0.54))
  const baseHalfZ = halfDepthFull * profile.baseZFraction

  const emitQuad = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    d: readonly [number, number, number],
    outDir: readonly [number, number, number],
    useBack = false,
  ) => {
    const r = useBack ? backCr : cr
    const g = useBack ? backCg : cg
    const bl = useBack ? backCb : cb
    pushTriangle(mesh, a, b, c, outDir, uvScale, x0, y0, r, g, bl, ca)
    pushTriangle(mesh, a, c, d, outDir, uvScale, x0, y0, r, g, bl, ca)
  }

  // Side walls spanning [-baseHalfZ, +baseHalfZ]
  const zMin = zCenter - baseHalfZ
  const zMax = zCenter + baseHalfZ
  emitQuad([x1, y0, zMax], [x1, y0, zMin], [x1, y1, zMin], [x1, y1, zMax], [1, 0, 0])
  emitQuad([x0, y0, zMin], [x0, y0, zMax], [x0, y1, zMax], [x0, y1, zMin], [-1, 0, 0])
  emitQuad([x0, y1, zMax], [x1, y1, zMax], [x1, y1, zMin], [x0, y1, zMin], [0, 1, 0])
  emitQuad([x0, y0, zMin], [x1, y0, zMin], [x1, y0, zMax], [x0, y0, zMax], [0, -1, 0])

  // Bevel rings for front (+Z) and back (-Z)
  for (let k = 0; k < steps.length - 1; k += 1) {
    const s0 = steps[k]!
    const s1 = steps[k + 1]!
    const in0 = (s0.rPx / totalW) * halfCell * voxelInsetFraction
    const in1 = (s1.rPx / totalW) * halfCell * voxelInsetFraction

    const ax0 = x0 + in0
    const ax1 = x1 - in0
    const ay0 = y0 + in0
    const ay1 = y1 - in0

    const bx0 = x0 + in1
    const bx1 = x1 - in1
    const by0 = y0 + in1
    const by1 = y1 - in1

    const fz0 = zCenter + halfDepthFull * s0.zFraction
    const fz1 = zCenter + halfDepthFull * s1.zFraction
    const bz0 = zCenter - halfDepthFull * s0.zFraction
    const bz1 = zCenter - halfDepthFull * s1.zFraction

    // Bottom edge
    emitQuad([ax0, ay0, fz0], [ax1, ay0, fz0], [bx1, by0, fz1], [bx0, by0, fz1], [0, -0.5, 1])
    emitQuad([ax1, ay0, bz0], [ax0, ay0, bz0], [bx0, by0, bz1], [bx1, by0, bz1], [0, -0.5, -1], true)
    // Right edge
    emitQuad([ax1, ay0, fz0], [ax1, ay1, fz0], [bx1, by1, fz1], [bx1, by0, fz1], [0.5, 0, 1])
    emitQuad([ax1, ay1, bz0], [ax1, ay0, bz0], [bx1, by0, bz1], [bx1, by1, bz1], [0.5, 0, -1], true)
    // Top edge
    emitQuad([ax1, ay1, fz0], [ax0, ay1, fz0], [bx0, by1, fz1], [bx1, by1, fz1], [0, 0.5, 1])
    emitQuad([ax0, ay1, bz0], [ax1, ay1, bz0], [bx1, by1, bz1], [bx0, by1, bz1], [0, 0.5, -1], true)
    // Left edge
    emitQuad([ax0, ay1, fz0], [ax0, ay0, fz0], [bx0, by0, fz1], [bx0, by1, fz1], [-0.5, 0, 1])
    emitQuad([ax0, ay0, bz0], [ax0, ay1, bz0], [bx0, by1, bz1], [bx0, by0, bz1], [-0.5, 0, -1], true)
  }

  // Final inner top & bottom caps
  const last = steps[steps.length - 1]!
  const inEnd = (last.rPx / totalW) * halfCell * voxelInsetFraction
  const cx0 = x0 + inEnd
  const cx1 = x1 - inEnd
  const cy0 = y0 + inEnd
  const cy1 = y1 - inEnd
  const fzTop = zCenter + halfDepthFull * last.zFraction
  const bzBot = zCenter - halfDepthFull * last.zFraction
  if (cx1 - cx0 > 1e-6 && cy1 - cy0 > 1e-6) {
    emitQuad([cx0, cy0, fzTop], [cx1, cy0, fzTop], [cx1, cy1, fzTop], [cx0, cy1, fzTop], [0, 0, 1])
    emitQuad([cx1, cy0, bzBot], [cx0, cy0, bzBot], [cx0, cy1, bzBot], [cx1, cy1, bzBot], [0, 0, -1], true)
  }
}

/**
 * Computes crease-angle-aware smooth vertex normals without blending vertex colors across pixels.
 * Preserves sharp 90-degree silhouette rims and terrace edges while smoothing curved bevel transitions.
 */
export function applySmoothCreaseNormals(
  positions: Float32Array,
  normals: Float32Array,
  creaseCosThreshold = 0.74, // ~42 degrees
): void {
  const vertexCount = Math.floor(positions.length / 3)
  if (vertexCount === 0) return

  const buckets = new Map<string, number[]>()
  for (let i = 0; i < vertexCount; i += 1) {
    const off = i * 3
    const qx = Math.round(positions[off]! * 2e4)
    const qy = Math.round(positions[off + 1]! * 2e4)
    const qz = Math.round(positions[off + 2]! * 2e4)
    const key = `${qx},${qy},${qz}`
    let list = buckets.get(key)
    if (!list) {
      list = [i]
      buckets.set(key, list)
    } else {
      list.push(i)
    }
  }

  const out = new Float32Array(normals.length)
  out.set(normals)

  for (const list of buckets.values()) {
    if (list.length <= 1) continue
    for (let a = 0; a < list.length; a += 1) {
      const idxA = list[a]! * 3
      const ax = normals[idxA]!
      const ay = normals[idxA + 1]!
      const az = normals[idxA + 2]!
      let sx = ax
      let sy = ay
      let sz = az
      for (let b = 0; b < list.length; b += 1) {
        if (a === b) continue
        const idxB = list[b]! * 3
        const bx = normals[idxB]!
        const by = normals[idxB + 1]!
        const bz = normals[idxB + 2]!
        if ((Math.abs(az) < 0.05) !== (Math.abs(bz) < 0.05)) continue
        const dot = ax * bx + ay * by + az * bz
        if (dot >= creaseCosThreshold) {
          sx += bx
          sy += by
          sz += bz
        }
      }
      const len = Math.hypot(sx, sy, sz)
      if (len > 1e-8) {
        out[idxA] = sx / len
        out[idxA + 1] = sy / len
        out[idxA + 2] = sz / len
      }
    }
  }

  normals.set(out)
}
