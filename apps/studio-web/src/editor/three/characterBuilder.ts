import * as THREE from 'three'
import type {
  CharacterMaskCellPatch,
  CharacterPartForm,
  CharacterPartKind,
  CharacterPartRole,
  CharacterPartSpec,
  CharacterReconstructionPreset,
  Rect,
} from '@pxlb/document'
import type { IndexedBufferSnapshot } from './bevel'
import { hexToRgb } from './characterAnalysis'

export interface CharacterPartBuildInput {
  readonly part: CharacterPartSpec
  readonly pixels: Uint8ClampedArray
  readonly sidePixels?: Uint8ClampedArray
  readonly backPixels?: Uint8ClampedArray
  readonly hasCustomBack: boolean
  readonly preset: CharacterReconstructionPreset
  readonly zMin: number
  readonly zMax: number
  readonly headFrontZ: number
  readonly headDepthZ: number
  readonly brimForwardExtraZ: number
  readonly shoeToeForwardExtraZ: number
  readonly excludeSubRects: readonly Rect[]
  readonly overrideOwnerMask?: Uint8Array
  readonly allPatches?: readonly CharacterMaskCellPatch[]
  readonly partIndex: number
  readonly partIdList: readonly string[]
}

interface MeshAccumulator {
  positions: number[]
  normals: number[]
  uvs: number[]
  colors: number[]
  indices: number[]
  vertexCount: number
  hasAlpha: boolean
}

const _tmpColor = new THREE.Color()

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

function luma(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

function colorDist(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function createAccumulator(hasAlpha: boolean): MeshAccumulator {
  return {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    indices: [],
    vertexCount: 0,
    hasAlpha,
  }
}

function pushQuad(
  acc: MeshAccumulator,
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  p3: readonly [number, number, number],
  normal: readonly [number, number, number],
  uSpan: number,
  vSpan: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
  const base = acc.vertexCount
  acc.positions.push(
    p0[0], p0[1], p0[2],
    p1[0], p1[1], p1[2],
    p2[0], p2[1], p2[2],
    p3[0], p3[1], p3[2],
  )
  acc.normals.push(
    normal[0], normal[1], normal[2],
    normal[0], normal[1], normal[2],
    normal[0], normal[1], normal[2],
    normal[0], normal[1], normal[2],
  )
  acc.uvs.push(
    0, 0,
    uSpan, 0,
    uSpan, vSpan,
    0, vSpan,
  )

  _tmpColor.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
  const cr = _tmpColor.r
  const cg = _tmpColor.g
  const cb = _tmpColor.b
  const ca = a / 255

  if (acc.hasAlpha) {
    for (let i = 0; i < 4; i += 1) {
      acc.colors.push(cr, cg, cb, ca)
    }
  } else {
    for (let i = 0; i < 4; i += 1) {
      acc.colors.push(cr, cg, cb)
    }
  }

  acc.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  acc.vertexCount += 4
}

function finalizeAccumulator(acc: MeshAccumulator): IndexedBufferSnapshot | null {
  if (acc.vertexCount === 0 || acc.indices.length === 0) return null
  return {
    positions: new Float32Array(acc.positions),
    normals: new Float32Array(acc.normals),
    uvs: new Float32Array(acc.uvs),
    colors: new Float32Array(acc.colors),
    indices:
      acc.vertexCount <= 65535 ? new Uint16Array(acc.indices) : new Uint32Array(acc.indices),
    vertexCount: acc.vertexCount,
    hasAlpha: acc.hasAlpha,
  }
}

export interface PartZExtent {
  readonly zMin: number
  readonly zMax: number
  readonly headFrontZ: number
  readonly headDepthZ: number
  readonly brimForwardExtraZ: number
  readonly shoeToeForwardExtraZ: number
}

export function computeCharacterLayoutZ(
  parts: readonly CharacterPartSpec[],
  width: number,
  height: number,
  extrusionDepth: number,
): Map<string, PartZExtent> {
  const voxelSize = 4.0 / Math.max(1, width, height)
  const enabled = parts.filter((p) => p.enabled !== false && p.kind !== 'exclude')
  const headPart =
    enabled.find((p) => p.kind === 'head') ??
    enabled.find((p) => p.kind === 'hat') ??
    enabled.find((p) => p.kind === 'torso')
  const headW = headPart ? headPart.bounds.width : Math.max(6, Math.round(width * 0.32))
  const globalScale = clamp(extrusionDepth / 1.5, 0.35, 2.2)
  const headUnitDepth = Math.max(voxelSize * 4.4, headW * voxelSize * globalScale)

  const headRatio = headPart?.kind === 'head' ? (headPart.depthRatio ?? 0.9) : 0.9
  const headCenterZ = (headPart?.kind === 'head' ? (headPart.protrudeZ ?? 0) : 0) * headUnitDepth
  const headDepthZ = Math.max(voxelSize * 2.5, headRatio * headUnitDepth)
  const headBackZ = headCenterZ - headDepthZ * 0.5
  const headFrontZ = headCenterZ + headDepthZ * 0.5

  const legRef = enabled.find((p) => p.kind === 'leftLeg' || p.kind === 'rightLeg')
  const legDepthZ = Math.max(voxelSize * 1.8, (legRef?.depthRatio ?? 0.58) * headUnitDepth)
  const legCenterZ = (legRef?.protrudeZ ?? 0) * headUnitDepth
  const legBackZ = legCenterZ - legDepthZ * 0.5
  const legFrontZ = legCenterZ + legDepthZ * 0.5

  const out = new Map<string, PartZExtent>()

  for (const part of enabled) {
    const ratio = part.depthRatio ?? 0.7
    const protrude = part.protrudeZ ?? 0
    let zMin = -ratio * headUnitDepth * 0.5
    let zMax = ratio * headUnitDepth * 0.5
    let brimForwardExtraZ = 0
    let shoeToeForwardExtraZ = 0

    if (part.role === 'surface' || part.kind === 'eyes' || part.kind === 'mouth') {
      // Crisp wafer-thin front facial feature anchored directly onto Head front (+Z only)
      const thick = Math.max(voxelSize * 0.08, Math.min(voxelSize * 0.35, ratio * headUnitDepth * 0.2))
      const fwd = Math.max(voxelSize * 0.04, protrude * headUnitDepth * 0.5)
      zMin = headFrontZ - Math.min(voxelSize * 0.52, headDepthZ * 0.22)
      zMax = headFrontZ + fwd + thick * 0.6
    } else if (part.role === 'protrusion' || part.kind === 'nose' || part.kind === 'mustache') {
      // Embedded into head front for zero air gap, jutting cleanly forward (+Z)
      const noseMin = part.kind === 'nose' ? voxelSize * 0.95 : voxelSize * 0.5
      const forwardDist = Math.max(noseMin, (protrude > 0 ? protrude : ratio) * headUnitDepth)
      const overlap = Math.min(voxelSize * 0.45, headDepthZ * 0.16)
      zMin = headFrontZ - overlap
      zMax = headFrontZ + forwardDist
    } else if (part.kind === 'head') {
      zMin = headBackZ
      zMax = headFrontZ
    } else if (part.kind === 'hat') {
      const hatDepth = Math.max(headDepthZ * 1.04, ratio * headUnitDepth)
      const hatCenter = protrude * headUnitDepth
      zMin = hatCenter - hatDepth * 0.5
      zMax = hatCenter + hatDepth * 0.5
      brimForwardExtraZ = Math.max(voxelSize * 1.0, headUnitDepth * 0.14)
    } else if (part.kind === 'leftShoe' || part.kind === 'rightShoe') {
      const shoeDepth = Math.max(legDepthZ * 1.15, ratio * headUnitDepth)
      // Align shoe heel cleanly under leg back and push toe forward (+Z)
      zMin = legBackZ - voxelSize * 0.15
      zMax = Math.max(legFrontZ + voxelSize * 0.95, zMin + shoeDepth) + protrude * headUnitDepth * 0.35
      shoeToeForwardExtraZ = Math.max(voxelSize * 0.45, headUnitDepth * 0.06)
    } else {
      const pDepth = Math.max(voxelSize * 1.4, ratio * headUnitDepth)
      const pCenter = protrude * headUnitDepth
      zMin = pCenter - pDepth * 0.5
      zMax = pCenter + pDepth * 0.5
    }

    out.set(part.id, {
      zMin,
      zMax,
      headFrontZ,
      headDepthZ,
      brimForwardExtraZ,
      shoeToeForwardExtraZ,
    })
  }

  return out
}

function insideRect(x: number, y: number, r: Rect): boolean {
  return x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height
}

function sampleDominantExcludingSubRects(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  bounds: Rect,
  excludeRects: readonly Rect[],
  fallbackHex: string | undefined,
): [number, number, number] {
  const counts = new Map<number, { count: number; r: number; g: number; b: number }>()
  const x0 = clamp(bounds.x, 0, width - 1)
  const y0 = clamp(bounds.y, 0, height - 1)
  const x1 = clamp(bounds.x + bounds.width - 1, 0, width - 1)
  const y1 = clamp(bounds.y + bounds.height - 1, 0, height - 1)

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (excludeRects.some((r) => insideRect(x, y, r))) continue
      const off = (y * width + x) * 4
      if ((pixels[off + 3] ?? 0) < 16) continue
      const r = pixels[off] ?? 0
      const g = pixels[off + 1] ?? 0
      const b = pixels[off + 2] ?? 0
      if (luma(r, g, b) < 0.14) continue
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
      const cur = counts.get(key)
      if (cur) {
        cur.count += 1
        cur.r += r
        cur.g += g
        cur.b += b
      } else {
        counts.set(key, { count: 1, r, g, b })
      }
    }
  }
  let best: { count: number; r: number; g: number; b: number } | null = null
  for (const c of counts.values()) {
    if (!best || c.count > best.count) best = c
  }
  if (best && best.count > 0) {
    return [Math.round(best.r / best.count), Math.round(best.g / best.count), Math.round(best.b / best.count)]
  }
  return hexToRgb(fallbackHex, [235, 195, 160])
}

function shadeRgb(rgb: readonly [number, number, number], factor: number): [number, number, number] {
  return [
    clamp(Math.round(rgb[0] * factor), 0, 255),
    clamp(Math.round(rgb[1] * factor), 0, 255),
    clamp(Math.round(rgb[2] * factor), 0, 255),
  ]
}

interface VoxelSlabBox {
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
  readonly z0: number
  readonly z1: number
  readonly frontRgb: readonly [number, number, number]
  readonly sideLeftRgb: readonly [number, number, number]
  readonly sideRightRgb: readonly [number, number, number]
  readonly topRgb: readonly [number, number, number]
  readonly bottomRgb: readonly [number, number, number]
  readonly backRgb: readonly [number, number, number]
  readonly a: number
}

function computePartMasks(
  input: CharacterPartBuildInput,
  width: number,
  height: number,
  alphaThreshold: number,
): {
  readonly active: Uint8Array
  readonly rArr: Uint8ClampedArray
  readonly gArr: Uint8ClampedArray
  readonly bArr: Uint8ClampedArray
  readonly aArr: Uint8ClampedArray
  readonly rowMinX: Int32Array
  readonly rowMaxX: Int32Array
  readonly rowCount: Int32Array
} {
  const { part, pixels, allPatches, partIdList, excludeSubRects } = input
  const total = width * height
  const active = new Uint8Array(total)
  const rArr = new Uint8ClampedArray(total)
  const gArr = new Uint8ClampedArray(total)
  const bArr = new Uint8ClampedArray(total)
  const aArr = new Uint8ClampedArray(total)
  const rowMinX = new Int32Array(height).fill(width)
  const rowMaxX = new Int32Array(height).fill(-1)
  const rowCount = new Int32Array(height)

  const bx0 = clamp(part.bounds.x, 0, width - 1)
  const by0 = clamp(part.bounds.y, 0, height - 1)
  const bx1 = clamp(part.bounds.x + part.bounds.width - 1, 0, width - 1)
  const by1 = clamp(part.bounds.y + part.bounds.height - 1, 0, height - 1)

  const patchOwner = (x: number, y: number): string | null => {
    if (!allPatches || allPatches.length === 0) return null
    for (let i = allPatches.length - 1; i >= 0; i -= 1) {
      const p = allPatches[i]!
      if (insideRect(x, y, p.rect)) return p.partId
    }
    return null
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const off = (y * width + x) * 4
      const a = pixels[off + 3] ?? 0
      if (a < alphaThreshold) continue

      const pOwner = patchOwner(x, y)
      const inOwnBounds = x >= bx0 && x <= bx1 && y >= by0 && y <= by1
      if (pOwner !== null) {
        if (pOwner !== part.id) continue
      } else if (!inOwnBounds) {
        continue
      }

      const idx = y * width + x
      active[idx] = 1
      rArr[idx] = pixels[off] ?? 0
      gArr[idx] = pixels[off + 1] ?? 0
      bArr[idx] = pixels[off + 2] ?? 0
      aArr[idx] = a
      rowCount[y]! += 1
      if (x < rowMinX[y]!) rowMinX[y] = x
      if (x > rowMaxX[y]!) rowMaxX[y] = x
    }
  }

  // On Head: paint clean cheek/skin fill under active protruding Eyes/Nose/Mustache
  // so no dark feature ink peeks around or stains cheeks when seen from an angle
  if (part.kind === 'head' && excludeSubRects.length > 0 && partIdList.length >= 0) {
    const fillRgb = sampleDominantExcludingSubRects(
      pixels,
      width,
      height,
      part.bounds,
      excludeSubRects,
      part.sideColor,
    )
    for (const sub of excludeSubRects) {
      const sx0 = clamp(sub.x, 0, width - 1)
      const sy0 = clamp(sub.y, 0, height - 1)
      const sx1 = clamp(sub.x + sub.width - 1, 0, width - 1)
      const sy1 = clamp(sub.y + sub.height - 1, 0, height - 1)
      for (let y = sy0; y <= sy1; y += 1) {
        for (let x = sx0; x <= sx1; x += 1) {
          const idx = y * width + x
          if (active[idx] === 1) {
            rArr[idx] = fillRgb[0]
            gArr[idx] = fillRgb[1]
            bArr[idx] = fillRgb[2]
          }
        }
      }
    }
  }

  return { active, rArr, gArr, bArr, aArr, rowMinX, rowMaxX, rowCount }
}

function buildSynthesizedSideBackColors(
  input: CharacterPartBuildInput,
  width: number,
  height: number,
  active: Uint8Array,
  rArr: Uint8ClampedArray,
  gArr: Uint8ClampedArray,
  bArr: Uint8ClampedArray,
  rowMinX: Int32Array,
  rowMaxX: Int32Array,
): {
  readonly rowSideLeft: Array<readonly [number, number, number]>
  readonly rowSideRight: Array<readonly [number, number, number]>
  readonly rowBack: Array<readonly [number, number, number]>
  readonly brimRows: Uint8Array
} {
  const { part, backPixels, sidePixels, hasCustomBack, excludeSubRects } = input
  const baseSideRgb = hexToRgb(part.sideColor, [160, 168, 180])
  const baseBackRgb = hexToRgb(part.backColor, baseSideRgb)
  const primaryDominantRgb = sampleDominantExcludingSubRects(
    input.pixels,
    width,
    height,
    part.bounds,
    excludeSubRects,
    part.sideColor,
  )

  const userCustomizedSide = colorDist(baseSideRgb, primaryDominantRgb) > 38
  const userCustomizedBack =
    part.kind !== 'head' && colorDist(baseBackRgb, primaryDominantRgb) > 38 && colorDist(baseBackRgb, baseSideRgb) > 38

  const rowSideLeft: Array<readonly [number, number, number]> = Array.from(
    { length: height },
    () => baseSideRgb,
  )
  const rowSideRight: Array<readonly [number, number, number]> = Array.from(
    { length: height },
    () => baseSideRgb,
  )
  const rowBack: Array<readonly [number, number, number]> = Array.from(
    { length: height },
    () => baseBackRgb,
  )
  const brimRows = new Uint8Array(height)

  // Detect brim rows for Hat (bottom rows wider than crown median width)
  if (part.kind === 'hat') {
    const widths: number[] = []
    for (let y = part.bounds.y; y < part.bounds.y + part.bounds.height; y += 1) {
      if (y >= 0 && y < height && rowMaxX[y]! >= rowMinX[y]!) {
        widths.push(rowMaxX[y]! - rowMinX[y]! + 1)
      }
    }
    if (widths.length >= 3) {
      const sorted = [...widths].sort((a, b) => a - b)
      const medianW = sorted[Math.floor(sorted.length / 2)]!
      const midY = part.bounds.y + Math.floor(part.bounds.height * 0.45)
      for (let y = midY; y < part.bounds.y + part.bounds.height; y += 1) {
        if (y >= 0 && y < height && rowMaxX[y]! >= rowMinX[y]!) {
          const wSpan = rowMaxX[y]! - rowMinX[y]! + 1
          if (wSpan >= medianW + 2) {
            brimRows[y] = 1
          }
        }
      }
    }
  }

  for (let y = 0; y < height; y += 1) {
    const minX = rowMinX[y]!
    const maxX = rowMaxX[y]!
    if (maxX < minX) continue

    const leftIdx = y * width + minX
    const rightIdx = y * width + maxX
    const edgeLeft: [number, number, number] = [rArr[leftIdx]!, gArr[leftIdx]!, bArr[leftIdx]!]
    const edgeRight: [number, number, number] = [rArr[rightIdx]!, gArr[rightIdx]!, bArr[rightIdx]!]

    if (!userCustomizedSide && !sidePixels) {
      rowSideLeft[y] = edgeLeft
      rowSideRight[y] = edgeRight
    }

    if (hasCustomBack && backPixels) {
      // Per-pixel back sampling will override rowBack directly when emitting back quads
      rowBack[y] = baseBackRgb
      continue
    }

    if (part.kind === 'head') {
      // Never wrap front Eyes/Nose/Mustache colors onto Head back — stay clean hair/headBackRgb
      rowBack[y] = baseBackRgb
      continue
    }

    if (userCustomizedBack) {
      rowBack[y] = baseBackRgb
      continue
    }

    // For Hat / Torso / Limbs / Shoes: preserve crisp horizontal bands (gold band, belt, cuffs, shoe sole)
    // across the back when both sides agree or row majority forms a clear trim band!
    const bandCounts = new Map<number, { count: number; r: number; g: number; b: number }>()
    let rowTotal = 0
    for (let x = minX; x <= maxX; x += 1) {
      const idx = y * width + x
      if (active[idx] !== 1) continue
      rowTotal += 1
      const key = ((rArr[idx]! >> 4) << 8) | ((gArr[idx]! >> 4) << 4) | (bArr[idx]! >> 4)
      const cur = bandCounts.get(key)
      if (cur) {
        cur.count += 1
        cur.r += rArr[idx]!
        cur.g += gArr[idx]!
        cur.b += bArr[idx]!
      } else {
        bandCounts.set(key, { count: 1, r: rArr[idx]!, g: gArr[idx]!, b: bArr[idx]! })
      }
    }
    let rowBest: { count: number; r: number; g: number; b: number } | null = null
    for (const bc of bandCounts.values()) {
      if (!rowBest || bc.count > rowBest.count) rowBest = bc
    }
    if (
      colorDist(edgeLeft, edgeRight) < 32 &&
      rowBest &&
      rowTotal > 0 &&
      rowBest.count >= Math.ceil(rowTotal * 0.4)
    ) {
      const bandRgb: [number, number, number] = [
        Math.round(rowBest.r / rowBest.count),
        Math.round(rowBest.g / rowBest.count),
        Math.round(rowBest.b / rowBest.count),
      ]
      rowBack[y] = shadeRgb(bandRgb, 0.96)
    } else {
      rowBack[y] = baseBackRgb
    }
  }

  return { rowSideLeft, rowSideRight, rowBack, brimRows }
}

function buildPartBoxMap(
  input: CharacterPartBuildInput,
  width: number,
  height: number,
  voxelSize: number,
  alphaThreshold: number,
): {
  readonly active: Uint8Array
  readonly boxes: Array<VoxelSlabBox | null>
  readonly aArr: Uint8ClampedArray
} {
  const {
    part,
    preset,
    zMin,
    zMax,
    brimForwardExtraZ,
    shoeToeForwardExtraZ,
    sidePixels,
    backPixels,
    hasCustomBack,
  } = input
  const form: CharacterPartForm =
    preset === 'voxel-hero' || preset === 'toy-block'
      ? 'block'
      : part.form ?? 'rounded'

  const {
    active,
    rArr,
    gArr,
    bArr,
    aArr,
    rowMinX,
    rowMaxX,
  } = computePartMasks(input, width, height, alphaThreshold)

  const {
    rowSideLeft,
    rowSideRight,
    rowBack,
    brimRows,
  } = buildSynthesizedSideBackColors(
    input,
    width,
    height,
    active,
    rArr,
    gArr,
    bArr,
    rowMinX,
    rowMaxX,
  )

  const halfW = width * 0.5
  const halfH = height * 0.5
  const partDepth = Math.max(voxelSize * 0.06, zMax - zMin)
  const isSurface = part.role === 'surface' || part.kind === 'eyes' || part.kind === 'mouth'
  const partW = part.bounds.width
  const partH = part.bounds.height

  // Seam inset on touching shoulder/limb boundaries so adjacent volumes never z-fight or fuse flat
  const armLeftSeam = part.kind === 'rightArm' ? voxelSize * 0.06 : 0
  const armRightSeam = part.kind === 'leftArm' ? voxelSize * 0.06 : 0

  const boxes: Array<VoxelSlabBox | null> = new Array(width * height).fill(null)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x
      if (active[idx] !== 1) continue

      const hasL = x > 0 && active[idx - 1] === 1
      const hasR = x < width - 1 && active[idx + 1] === 1
      const hasT = y > 0 && active[idx - width] === 1
      const hasB = y < height - 1 && active[idx + width] === 1
      const missingCount = (hasL ? 0 : 1) + (hasR ? 0 : 1) + (hasT ? 0 : 1) + (hasB ? 0 : 1)

      let px0 = (x - halfW) * voxelSize
      let px1 = (x + 1 - halfW) * voxelSize
      let py0 = (halfH - (y + 1)) * voxelSize
      let py1 = (halfH - y) * voxelSize
      let pz0 = zMin
      let pz1 = zMax

      // Brim extension on bottom wide rows of Hat
      if (part.kind === 'hat' && brimRows[y] === 1) {
        pz1 += brimForwardExtraZ
      }

      // Shoe forward toe step on lower shoe rows
      if ((part.kind === 'leftShoe' || part.kind === 'rightShoe') && partH >= 2) {
        const relY = y - part.bounds.y
        if (relY >= Math.floor(partH * 0.45)) {
          pz1 += shoeToeForwardExtraZ
        }
      }

      // Inner shoulder joint inset for clean arm-to-torso articulation
      if (!hasL && armLeftSeam > 0) px0 += armLeftSeam
      if (!hasR && armRightSeam > 0) px1 -= armRightSeam

      // Toy-rounded silhouette sculpt: step perimeter Z & subtly round convex outer corners
      if (form === 'rounded' && !isSurface) {
        const capInset = Math.min(partDepth * 0.2, voxelSize * 0.44)
        const cornerExtra = missingCount >= 2 ? Math.min(partDepth * 0.14, voxelSize * 0.28) : 0

        if (part.role === 'protrusion') {
          // Protrusions keep full anchor back into head and round their front tip!
          if (missingCount > 0 && (partW >= 2 || partH >= 2)) {
            pz1 -= capInset * 0.65 + cornerExtra * 0.45
          }
          if (!hasL && partW >= 3) px0 += voxelSize * 0.12
          if (!hasR && partW >= 3) px1 -= voxelSize * 0.12
          if (!hasT && partH >= 2) py1 -= voxelSize * 0.08
        } else if (part.kind === 'hat' && brimRows[y] === 1) {
          // Hat brim stays crisp in Z forward, slightly rounded at outer brim corners
          if (missingCount >= 2) {
            pz1 -= capInset * 0.55
            pz0 += capInset * 0.55
          }
        } else {
          if (missingCount > 0) {
            const zStep = capInset + cornerExtra
            if (pz1 - pz0 > zStep * 2.4) {
              pz1 -= zStep
              pz0 += zStep
            }
          }
          if (missingCount >= 2 && partW >= 3 && partH >= 3) {
            const xyChamfer = voxelSize * 0.14
            if (!hasL) px0 += xyChamfer
            if (!hasR) px1 -= xyChamfer
            if (!hasT) py1 -= xyChamfer
            if (!hasB) py0 += xyChamfer
          }
        }
      }

      const frontRgb: [number, number, number] = [rArr[idx]!, gArr[idx]!, bArr[idx]!]

      let sideLeftRgb = rowSideLeft[y]!
      let sideRightRgb = rowSideRight[y]!
      if (sidePixels) {
        const sOff = idx * 4
        if ((sidePixels[sOff + 3] ?? 0) >= alphaThreshold) {
          sideLeftRgb = [sidePixels[sOff] ?? 0, sidePixels[sOff + 1] ?? 0, sidePixels[sOff + 2] ?? 0]
          sideRightRgb = sideLeftRgb
        }
      }

      let backRgb = rowBack[y]!
      if (hasCustomBack && backPixels) {
        const bOff = idx * 4
        if ((backPixels[bOff + 3] ?? 0) >= alphaThreshold) {
          backRgb = [backPixels[bOff] ?? 0, backPixels[bOff + 1] ?? 0, backPixels[bOff + 2] ?? 0]
        }
      }
      if (isSurface) {
        // Surface details never emit dark back face opposite eyes
        backRgb = frontRgb
      }

      const topRgb = part.kind === 'head'
        ? shadeRgb(hexToRgb(part.backColor, sideLeftRgb), 0.98)
        : shadeRgb(frontRgb, 1.03)
      const bottomRgb = part.kind === 'hat' || part.kind === 'torso'
        ? shadeRgb(sideLeftRgb, 0.85)
        : shadeRgb(frontRgb, 0.84)

      boxes[idx] = {
        x0: px0,
        x1: px1,
        y0: py0,
        y1: py1,
        z0: pz0,
        z1: pz1,
        frontRgb,
        sideLeftRgb,
        sideRightRgb,
        topRgb,
        bottomRgb,
        backRgb,
        a: aArr[idx]!,
      }
    }
  }

  return { active, boxes, aArr }
}

function emitVoxelVolumeQuads(
  acc: MeshAccumulator,
  active: Uint8Array,
  boxes: readonly (VoxelSlabBox | null)[],
  width: number,
  height: number,
  includeAlpha: (a: number) => boolean,
  isSurfacePart: boolean,
): void {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x
      if (active[idx] !== 1) continue
      const box = boxes[idx]
      if (!box || !includeAlpha(box.a)) continue

      const { x0, x1, y0, y1, z0, z1, frontRgb, sideLeftRgb, sideRightRgb, topRgb, bottomRgb, backRgb, a } = box

      // 1. +Z Front face (exact crisp pixel color)
      pushQuad(
        acc,
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
        [0, 0, 1],
        1,
        1,
        frontRgb[0],
        frontRgb[1],
        frontRgb[2],
        a,
      )

      // 2. -Z Back face (NEVER emit contrasting eyes/facial detail back face for surface layers)
      if (!isSurfacePart) {
        pushQuad(
          acc,
          [x1, y0, z0],
          [x0, y0, z0],
          [x0, y1, z0],
          [x1, y1, z0],
          [0, 0, -1],
          1,
          1,
          backRgb[0],
          backRgb[1],
          backRgb[2],
          a,
        )
      } else {
        // Minimal back cap matching front hue tucked behind protrusion thickness
        pushQuad(
          acc,
          [x1, y0, z0],
          [x0, y0, z0],
          [x0, y1, z0],
          [x1, y1, z0],
          [0, 0, -1],
          1,
          1,
          frontRgb[0],
          frontRgb[1],
          frontRgb[2],
          a,
        )
      }

      // Split X/Y side walls into front-rim strip (carries front color or side color cleanly) + body + back strip
      const emitSideWallX = (
        dir: -1 | 1,
        wx: number,
        wy0: number,
        wy1: number,
        wz0: number,
        wz1: number,
        sideRgb: readonly [number, number, number],
      ) => {
        if (wz1 - wz0 <= 1e-6 || wy1 - wy0 <= 1e-6) return
        const totalD = wz1 - wz0
        const frontBand = Math.min(totalD * 0.22, (x1 - x0) * 0.25)
        const backBand = Math.min(totalD * 0.22, (x1 - x0) * 0.25)

        const emitSegment = (segZ0: number, segZ1: number, rgb: readonly [number, number, number]) => {
          if (segZ1 - segZ0 <= 1e-6) return
          if (dir === -1) {
            pushQuad(
              acc,
              [wx, wy0, segZ0],
              [wx, wy0, segZ1],
              [wx, wy1, segZ1],
              [wx, wy1, segZ0],
              [-1, 0, 0],
              1,
              1,
              rgb[0],
              rgb[1],
              rgb[2],
              a,
            )
          } else {
            pushQuad(
              acc,
              [wx, wy0, segZ1],
              [wx, wy0, segZ0],
              [wx, wy1, segZ0],
              [wx, wy1, segZ1],
              [1, 0, 0],
              1,
              1,
              rgb[0],
              rgb[1],
              rgb[2],
              a,
            )
          }
        }

        if (isSurfacePart || totalD < (x1 - x0) * 0.5) {
          emitSegment(wz0, wz1, frontRgb)
          return
        }

        const midZ0 = wz0 + backBand
        const midZ1 = wz1 - frontBand
        emitSegment(wz0, midZ0, backRgb)
        emitSegment(midZ0, midZ1, sideRgb)
        emitSegment(midZ1, wz1, shadeRgb(frontRgb, 0.96))
      }

      const emitSideWallY = (
        dir: -1 | 1,
        wy: number,
        wx0: number,
        wx1: number,
        wz0: number,
        wz1: number,
        capRgb: readonly [number, number, number],
      ) => {
        if (wz1 - wz0 <= 1e-6 || wx1 - wx0 <= 1e-6) return
        const totalD = wz1 - wz0
        const frontBand = Math.min(totalD * 0.22, (wx1 - wx0) * 0.25)
        const backBand = Math.min(totalD * 0.22, (wx1 - wx0) * 0.25)

        const emitSegment = (segZ0: number, segZ1: number, rgb: readonly [number, number, number]) => {
          if (segZ1 - segZ0 <= 1e-6) return
          if (dir === 1) {
            pushQuad(
              acc,
              [wx0, wy, segZ1],
              [wx1, wy, segZ1],
              [wx1, wy, segZ0],
              [wx0, wy, segZ0],
              [0, 1, 0],
              1,
              1,
              rgb[0],
              rgb[1],
              rgb[2],
              a,
            )
          } else {
            pushQuad(
              acc,
              [wx0, wy, segZ0],
              [wx1, wy, segZ0],
              [wx1, wy, segZ1],
              [wx0, wy, segZ1],
              [0, -1, 0],
              1,
              1,
              rgb[0],
              rgb[1],
              rgb[2],
              a,
            )
          }
        }

        if (isSurfacePart || totalD < (wx1 - wx0) * 0.5) {
          emitSegment(wz0, wz1, frontRgb)
          return
        }

        const midZ0 = wz0 + backBand
        const midZ1 = wz1 - frontBand
        emitSegment(wz0, midZ0, backRgb)
        emitSegment(midZ0, midZ1, capRgb)
        emitSegment(midZ1, wz1, frontRgb)
      }

      // 3. Left neighbor (-X wall & step walls)
      const nL = x > 0 ? boxes[idx - 1] : null
      if (!nL || !includeAlpha(nL.a)) {
        emitSideWallX(-1, x0, y0, y1, z0, z1, sideLeftRgb)
      } else {
        if (z1 > nL.z1 + 1e-6) emitSideWallX(-1, x0, y0, y1, nL.z1, z1, frontRgb)
        if (nL.z0 > z0 + 1e-6) emitSideWallX(-1, x0, y0, y1, z0, nL.z0, backRgb)
        if (y1 > nL.y1 + 1e-6) emitSideWallX(-1, x0, nL.y1, y1, z0, z1, topRgb)
        if (nL.y0 > y0 + 1e-6) emitSideWallX(-1, x0, y0, nL.y0, z0, z1, bottomRgb)
      }

      // 4. Right neighbor (+X wall & step walls)
      const nR = x < width - 1 ? boxes[idx + 1] : null
      if (!nR || !includeAlpha(nR.a)) {
        emitSideWallX(1, x1, y0, y1, z0, z1, sideRightRgb)
      } else {
        if (z1 > nR.z1 + 1e-6) emitSideWallX(1, x1, y0, y1, nR.z1, z1, frontRgb)
        if (nR.z0 > z0 + 1e-6) emitSideWallX(1, x1, y0, y1, z0, nR.z0, backRgb)
        if (y1 > nR.y1 + 1e-6) emitSideWallX(1, x1, nR.y1, y1, z0, z1, topRgb)
        if (nR.y0 > y0 + 1e-6) emitSideWallX(1, x1, y0, nR.y0, z0, z1, bottomRgb)
      }

      // 5. Top neighbor (+Y wall)
      const nT = y > 0 ? boxes[idx - width] : null
      if (!nT || !includeAlpha(nT.a)) {
        emitSideWallY(1, y1, x0, x1, z0, z1, topRgb)
      } else {
        if (z1 > nT.z1 + 1e-6) emitSideWallY(1, y1, x0, x1, nT.z1, z1, frontRgb)
        if (nT.z0 > z0 + 1e-6) emitSideWallY(1, y1, x0, x1, z0, nT.z0, backRgb)
        if (x0 < nT.x0 - 1e-6) emitSideWallY(1, y1, x0, nT.x0, z0, z1, topRgb)
        if (x1 > nT.x1 + 1e-6) emitSideWallY(1, y1, nT.x1, x1, z0, z1, topRgb)
      }

      // 6. Bottom neighbor (-Y wall)
      const nB = y < height - 1 ? boxes[idx + width] : null
      if (!nB || !includeAlpha(nB.a)) {
        emitSideWallY(-1, y0, x0, x1, z0, z1, bottomRgb)
      } else {
        if (z1 > nB.z1 + 1e-6) emitSideWallY(-1, y0, x0, x1, nB.z1, z1, frontRgb)
        if (nB.z0 > z0 + 1e-6) emitSideWallY(-1, y0, x0, x1, z0, nB.z0, backRgb)
        if (x0 < nB.x0 - 1e-6) emitSideWallY(-1, y0, x0, nB.x0, z0, z1, bottomRgb)
        if (x1 > nB.x1 + 1e-6) emitSideWallY(-1, y0, nB.x1, x1, z0, z1, bottomRgb)
      }
    }
  }
}

export function buildCharacterPartSnapshots(
  input: CharacterPartBuildInput,
  width: number,
  height: number,
  voxelSize: number,
  alphaThreshold = 1,
): { readonly opaque: IndexedBufferSnapshot | null; readonly translucent: IndexedBufferSnapshot | null } {
  const { active, boxes } = buildPartBoxMap(input, width, height, voxelSize, alphaThreshold)
  const isSurfacePart =
    input.part.role === 'surface' ||
    input.part.kind === 'eyes' ||
    input.part.kind === 'mouth'

  const opAcc = createAccumulator(false)
  emitVoxelVolumeQuads(opAcc, active, boxes, width, height, (a) => a >= 250, isSurfacePart)

  const trAcc = createAccumulator(true)
  emitVoxelVolumeQuads(
    trAcc,
    active,
    boxes,
    width,
    height,
    (a) => a >= alphaThreshold && a < 250,
    isSurfacePart,
  )

  return {
    opaque: finalizeAccumulator(opAcc),
    translucent: finalizeAccumulator(trAcc),
  }
}

export function formatCharacterMeshName(kind: CharacterPartKind, label = '', index = 0): string {
  const clean = label.trim().replace(/\s+/g, '_')
  if (clean.length > 0) return `Char_${clean}`
  return `Char_${kind}_${index}`
}

export function inferCharacterPartDisplayRole(role: CharacterPartRole): string {
  return role
}
