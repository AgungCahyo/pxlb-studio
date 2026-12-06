import * as THREE from 'three'
import type {
  BevelSettings,
  CharacterReconstructionConfig,
  Layer3DRoleConfig,
  ThreeDBackFaceMode,
  ThreeDGeneratorKind,
  ThreeDInflateCurve,
  ThreeDMaterialFinish,
  ThreeDOutputMode,
  ThreeDSurfaceMode,
  ThreeDWorkflowMode,
} from '@pxlb/document'
import {
  applySmoothCreaseNormals,
  compileBevelProfileSteps,
  computePixelLInfField,
  emitBeveledPixelCell,
  emitBeveledVoxelCube,
  type IndexedBufferSnapshot,
  type MutableMeshData,
} from './bevel'
import { buildCharacterPartSnapshots, type CharacterPartBuildInput } from './characterBuilder'
import { buildInflateGeometrySnapshot } from './inflate'
import { buildLatheGeometrySnapshot } from './lathe'
import { DEFAULT_3D_SETTINGS } from './settings'

export interface ThreeGenerationOptions {
  readonly extrusionDepth: number
  readonly mode: ThreeDOutputMode
  readonly generator?: ThreeDGeneratorKind
  readonly workflow?: ThreeDWorkflowMode
  readonly surfaceMode?: ThreeDSurfaceMode
  readonly layerSpacing?: number
  readonly finish?: ThreeDMaterialFinish
  readonly roughness: number
  readonly metalness: number
  readonly wireframe: boolean
  readonly bevel: boolean
  readonly bevelSettings?: BevelSettings
  readonly exportQuality?: boolean
  readonly excludePaperBackground?: boolean
  readonly alphaThreshold?: number
  readonly inflateCurve?: ThreeDInflateCurve
  readonly inflateBothSides?: boolean
  readonly inflateSmoothness?: number
  readonly latheSegments?: number
  readonly latheAxisX?: number | null
  readonly backFaceMode?: ThreeDBackFaceMode
  readonly layerRoles?: Readonly<Record<string, Layer3DRoleConfig>>
  readonly character?: CharacterReconstructionConfig
}

export interface BuiltLayerSpec {
  readonly id?: string
  readonly name: string
  readonly pixels: Uint8ClampedArray
  readonly frontPixels?: Uint8ClampedArray
  readonly backPixels?: Uint8ClampedArray
  readonly hasCustomBack?: boolean
  readonly zCenter: number
  readonly depthZ: number
  readonly depthScale: number
  readonly generator: ThreeDGeneratorKind
  readonly isVoxelGrid: boolean
  readonly offsetX?: number
  readonly offsetY?: number
  readonly tiltDeg?: number
  readonly mirrorX?: boolean
  readonly mirrorAxisX?: number
  readonly isPartGroup?: boolean
  readonly characterPart?: CharacterPartBuildInput
}

export interface SpecSnapshotResult {
  readonly specIndex: number
  readonly name: string
  readonly isPartGroup: boolean
  readonly pivotX: number
  readonly pivotY: number
  readonly pivotZ: number
  readonly offsetWorldX: number
  readonly offsetWorldY: number
  readonly tiltRad: number
  readonly opaque: IndexedBufferSnapshot | null
  readonly translucent: IndexedBufferSnapshot | null
  readonly mirrorOpaque: IndexedBufferSnapshot | null
  readonly mirrorTranslucent: IndexedBufferSnapshot | null
  readonly mirrorPivotX: number
  readonly mirrorShiftWorldX: number
  readonly hasCustomBack: boolean
  readonly surfaceMode: ThreeDSurfaceMode
  readonly frontPixels?: Uint8ClampedArray
  readonly backPixels?: Uint8ClampedArray
  readonly mirrorFrontPixels?: Uint8ClampedArray
  readonly mirrorBackPixels?: Uint8ClampedArray
}

const tmpColor = new THREE.Color()

function packRgbKey(r: number, g: number, b: number, a: number, tier: number): number {
  return (
    ((r & 0xff) * 0x10000000) +
    ((g & 0xff) * 0x100000) +
    ((b & 0xff) * 0x1000) +
    ((a & 0xff) * 0x10) +
    (tier & 0x0f)
  )
}

interface GreedySlabBuilder {
  positions: number[]
  normals: number[]
  uvs: number[]
  colors: number[]
  indices: number[]
  vertexCount: number
  hasAlpha: boolean
}

function createBuilder(hasAlpha: boolean): GreedySlabBuilder {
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
  builder: GreedySlabBuilder,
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
  const base = builder.vertexCount
  builder.positions.push(
    p0[0], p0[1], p0[2],
    p1[0], p1[1], p1[2],
    p2[0], p2[1], p2[2],
    p3[0], p3[1], p3[2],
  )
  builder.normals.push(
    normal[0], normal[1], normal[2],
    normal[0], normal[1], normal[2],
    normal[0], normal[1], normal[2],
    normal[0], normal[1], normal[2],
  )
  builder.uvs.push(
    0, 0,
    uSpan, 0,
    uSpan, vSpan,
    0, vSpan,
  )

  tmpColor.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
  const cr = tmpColor.r
  const cg = tmpColor.g
  const cb = tmpColor.b
  const ca = a / 255

  if (builder.hasAlpha) {
    for (let i = 0; i < 4; i += 1) {
      builder.colors.push(cr, cg, cb, ca)
    }
  } else {
    for (let i = 0; i < 4; i += 1) {
      builder.colors.push(cr, cg, cb)
    }
  }

  builder.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  builder.vertexCount += 4
}

const MAX_SNAPSHOT_CACHE_ENTRIES = 36
const snapshotLruCache = new Map<string, IndexedBufferSnapshot | null>()

export function hashActiveMaskAndColors(pixels: Uint8ClampedArray): number {
  let h = 2166136261
  const step = Math.max(4, Math.floor(pixels.length / 4096) * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3] ?? 0
    if (a === 0 && (i & (step - 1)) !== 0) continue
    h ^= (pixels[i]! << 24) | (pixels[i + 1]! << 16) | (pixels[i + 2]! << 8) | a
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function serializeBevelKey(
  bevel: boolean,
  bevelSettings: BevelSettings | undefined,
  exportQuality: boolean,
): string {
  if (!bevel) return 'off'
  if (!bevelSettings) return 'legacy'
  if (!bevelSettings.enabled) return 'off'
  const lvls = bevelSettings.levels
    .map((l) => `${l.width.toFixed(3)}:${l.depth.toFixed(3)}:${l.profile}:${l.transition}:${l.segments ?? ''}`)
    .join(',')
  const curve = (bevelSettings.customCurve ?? [])
    .map((p) => `${p.t.toFixed(3)}:${p.depth.toFixed(3)}`)
    .join(',')
  const q = exportQuality ? 'high' : bevelSettings.previewQuality
  return `${bevelSettings.mode}|${bevelSettings.levelPreset}|${bevelSettings.width.toFixed(3)}|${bevelSettings.depth.toFixed(3)}|${bevelSettings.segments}|${bevelSettings.profile}|${bevelSettings.transition}|${q}|[${lvls}]|[${curve}]`
}

export function snapshotToGeometry(snapshot: IndexedBufferSnapshot | null): THREE.BufferGeometry | null {
  if (snapshot === null || snapshot.vertexCount === 0 || snapshot.indices.length === 0) return null
  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(snapshot.positions), 3))
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(snapshot.normals), 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(snapshot.uvs), 2))
  geom.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(new Float32Array(snapshot.colors), snapshot.hasAlpha ? 4 : 3),
  )
  if (snapshot.indices instanceof Uint16Array) {
    geom.setIndex(new THREE.Uint16BufferAttribute(new Uint16Array(snapshot.indices), 1))
  } else {
    geom.setIndex(new THREE.Uint32BufferAttribute(new Uint32Array(snapshot.indices), 1))
  }
  geom.computeBoundingBox()
  geom.computeBoundingSphere()
  return geom
}

function finalizeGeometrySnapshot(
  builder: GreedySlabBuilder,
  smoothNormals = false,
): IndexedBufferSnapshot | null {
  if (builder.vertexCount === 0 || builder.indices.length === 0) return null
  const positions = new Float32Array(builder.positions)
  const normals = new Float32Array(builder.normals)
  if (smoothNormals) {
    applySmoothCreaseNormals(positions, normals)
  }
  const uvs = new Float32Array(builder.uvs)
  const colors = new Float32Array(builder.colors)
  const indices =
    builder.vertexCount <= 65535 ? new Uint16Array(builder.indices) : new Uint32Array(builder.indices)
  return {
    positions,
    normals,
    uvs,
    colors,
    indices,
    vertexCount: builder.vertexCount,
    hasAlpha: builder.hasAlpha,
  }
}

function serializeGeneratorKey(
  generator: ThreeDGeneratorKind,
  options: ThreeGenerationOptions,
  depthScale: number,
  hasCustomBack: boolean,
): string {
  const exportQ = Boolean(options.exportQuality)
  const surfMode = options.surfaceMode ?? 'vertex'
  if (generator === 'inflate') {
    return `inflate|${options.inflateCurve ?? 'sphere'}|${options.inflateBothSides !== false ? 1 : 0}|${(options.inflateSmoothness ?? 0.35).toFixed(2)}|${options.backFaceMode ?? 'mirror'}|${hasCustomBack ? 1 : 0}|${surfMode}|${depthScale.toFixed(3)}|${exportQ ? 1 : 0}`
  }
  if (generator === 'lathe') {
    return `lathe|${options.latheSegments ?? 24}|${options.latheAxisX ?? 'auto'}|${surfMode}|${depthScale.toFixed(3)}|${exportQ ? 1 : 0}`
  }
  const bevelKey = serializeBevelKey(options.bevel, options.bevelSettings, exportQ)
  return `${generator}|${bevelKey}|${hasCustomBack ? 1 : 0}`
}

export function buildPassGeometrySnapshot(
  pixels: Uint8ClampedArray,
  frontPixels: Uint8ClampedArray | undefined,
  backPixels: Uint8ClampedArray | undefined,
  hasCustomBack: boolean,
  width: number,
  height: number,
  voxelSize: number,
  zCenter: number,
  depthZ: number,
  depthScale: number,
  generator: ThreeDGeneratorKind,
  options: ThreeGenerationOptions,
  isVoxelGrid: boolean,
  includeAlpha: (a: number) => boolean,
  hasAlpha: boolean,
  alphaThreshold: number,
): IndexedBufferSnapshot | null {
  const exportQuality = Boolean(options.exportQuality)
  const surfaceMode: ThreeDSurfaceMode = options.surfaceMode ?? 'vertex'
  if (generator === 'inflate') {
    const smoothness = options.inflateSmoothness ?? 0.35
    return buildInflateGeometrySnapshot({
      pixels,
      ...(frontPixels !== undefined ? { frontPixels } : {}),
      ...(backPixels !== undefined ? { backPixels } : {}),
      hasCustomBack,
      surfaceMode,
      width,
      height,
      voxelSize,
      zCenter,
      depthScale,
      curve: options.inflateCurve ?? 'sphere',
      bothSides: options.inflateBothSides !== false,
      smoothness,
      backFaceMode: options.backFaceMode ?? 'mirror',
      smoothShading: smoothness > 0.05,
      includeAlpha,
      hasAlpha,
      alphaThreshold,
      exportQuality,
    })
  }
  if (generator === 'lathe') {
    return buildLatheGeometrySnapshot({
      pixels,
      ...(frontPixels !== undefined ? { frontPixels } : {}),
      ...(backPixels !== undefined ? { backPixels } : {}),
      surfaceMode,
      width,
      height,
      voxelSize,
      zCenter,
      depthRatioZ: depthScale,
      segments: options.latheSegments ?? 24,
      axisX: options.latheAxisX ?? null,
      includeAlpha,
      hasAlpha,
      alphaThreshold,
      exportQuality,
    })
  }

  const frontSrc = frontPixels ?? pixels
  const backSrc = backPixels ?? pixels
  const hasDistinctSides = Boolean(frontPixels || backPixels)
  const bevel = options.bevel
  const bevelSettings = options.bevelSettings
  const total = width * height
  const active = new Uint8Array(total)
  const rArr = new Uint8Array(total)
  const gArr = new Uint8Array(total)
  const bArr = new Uint8Array(total)
  const aArr = new Uint8Array(total)
  const frArr = hasDistinctSides ? new Uint8Array(total) : rArr
  const fgArr = hasDistinctSides ? new Uint8Array(total) : gArr
  const fbArr = hasDistinctSides ? new Uint8Array(total) : bArr
  const brArr = hasDistinctSides ? new Uint8Array(total) : rArr
  const bgArr = hasDistinctSides ? new Uint8Array(total) : gArr
  const bbArr = hasDistinctSides ? new Uint8Array(total) : bArr

  let activeCount = 0
  for (let i = 0; i < total; i += 1) {
    const off = i * 4
    const a = pixels[off + 3] ?? 0
    if (a < alphaThreshold || !includeAlpha(a)) continue
    active[i] = 1
    rArr[i] = pixels[off] ?? 0
    gArr[i] = pixels[off + 1] ?? 0
    bArr[i] = pixels[off + 2] ?? 0
    aArr[i] = hasAlpha ? a : 255
    if (hasDistinctSides) {
      frArr[i] = frontSrc[off] ?? rArr[i]!
      fgArr[i] = frontSrc[off + 1] ?? gArr[i]!
      fbArr[i] = frontSrc[off + 2] ?? bArr[i]!
      brArr[i] = backSrc[off] ?? rArr[i]!
      bgArr[i] = backSrc[off + 1] ?? gArr[i]!
      bbArr[i] = backSrc[off + 2] ?? bArr[i]!
    }
    activeCount += 1
  }

  if (activeCount === 0) return null

  const builder = createBuilder(hasAlpha)
  const halfW = width / 2
  const halfH = height / 2
  const bevelEnabled = bevel && (bevelSettings === undefined || bevelSettings.enabled)

  // Multi-Level Voxel Bevel
  if (isVoxelGrid && bevelEnabled && bevelSettings !== undefined) {
    const insetGap = voxelSize * 0.045
    const voxelSpan = Math.max(1e-5, voxelSize - insetGap * 2)
    const halfDepthFull = depthZ * 0.5
    const profile = compileBevelProfileSteps(bevelSettings, 0.5, exportQuality)
    const meshData: MutableMeshData = builder

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x
        if (active[idx] === 0) continue
        const x0 = (x - halfW) * voxelSize + insetGap
        const x1 = (x + 1 - halfW) * voxelSize - insetGap
        const y0 = (halfH - (y + 1)) * voxelSize + insetGap
        const y1 = (halfH - y) * voxelSize - insetGap
        tmpColor.setRGB(frArr[idx]! / 255, fgArr[idx]! / 255, fbArr[idx]! / 255, THREE.SRGBColorSpace)
        const fCr = tmpColor.r
        const fCg = tmpColor.g
        const fCb = tmpColor.b
        let bCr = fCr
        let bCg = fCg
        let bCb = fCb
        if (hasDistinctSides) {
          tmpColor.setRGB(brArr[idx]! / 255, bgArr[idx]! / 255, bbArr[idx]! / 255, THREE.SRGBColorSpace)
          bCr = tmpColor.r
          bCg = tmpColor.g
          bCb = tmpColor.b
        }
        emitBeveledVoxelCube(
          meshData,
          x0,
          x1,
          y0,
          y1,
          zCenter,
          halfDepthFull,
          voxelSpan,
          profile,
          fCr,
          fCg,
          fCb,
          aArr[idx]! / 255,
          bCr,
          bCg,
          bCb,
        )
      }
    }
    return finalizeGeometrySnapshot(builder, profile.smoothNormals)
  }

  // Legacy voxel mode
  if (isVoxelGrid && bevelEnabled) {
    const inset = voxelSize * 0.068
    const zMin = zCenter - depthZ * 0.5
    const zMax = zCenter + depthZ * 0.5
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x
        if (active[idx] === 0) continue
        const x0 = (x - halfW) * voxelSize + inset
        const x1 = (x + 1 - halfW) * voxelSize - inset
        const y0 = (halfH - (y + 1)) * voxelSize + inset
        const y1 = (halfH - y) * voxelSize - inset
        const r = rArr[idx]!
        const g = gArr[idx]!
        const b = bArr[idx]!
        const a = aArr[idx]!

        pushQuad(builder, [x0, y0, zMax], [x1, y0, zMax], [x1, y1, zMax], [x0, y1, zMax], [0, 0, 1], 1, 1, frArr[idx]!, fgArr[idx]!, fbArr[idx]!, a)
        pushQuad(builder, [x1, y0, zMin], [x0, y0, zMin], [x0, y1, zMin], [x1, y1, zMin], [0, 0, -1], 1, 1, brArr[idx]!, bgArr[idx]!, bbArr[idx]!, a)
        pushQuad(builder, [x1, y0, zMax], [x1, y0, zMin], [x1, y1, zMin], [x1, y1, zMax], [1, 0, 0], 1, 1, r, g, b, a)
        pushQuad(builder, [x0, y0, zMin], [x0, y0, zMax], [x0, y1, zMax], [x0, y1, zMin], [-1, 0, 0], 1, 1, r, g, b, a)
        pushQuad(builder, [x0, y1, zMax], [x1, y1, zMax], [x1, y1, zMin], [x0, y1, zMin], [0, 1, 0], 1, 1, r, g, b, a)
        pushQuad(builder, [x0, y0, zMin], [x1, y0, zMin], [x1, y0, zMax], [x0, y0, zMax], [0, -1, 0], 1, 1, r, g, b, a)
      }
    }
    return finalizeGeometrySnapshot(builder)
  }

  // Multi-Level Geometric Bevel Engine
  if (!isVoxelGrid && bevelEnabled && bevelSettings !== undefined) {
    const halfDepthFull = depthZ * 0.5
    const field = computePixelLInfField(
      active,
      width,
      height,
      Math.max(0.5, bevelSettings.width),
    )
    const profile = compileBevelProfileSteps(
      bevelSettings,
      field.maxSubPixelDist,
      exportQuality,
    )
    const totalW = profile.totalWidthPx
    const zBaseHalf = halfDepthFull * profile.baseZFraction
    const zTopHalf = halfDepthFull * profile.topZFraction

    const isFlatInterior = new Uint8Array(total)
    const frontFlatVisited = new Uint8Array(total)
    const backFlatVisited = new Uint8Array(total)
    const frontFlatKeys = new Float64Array(total)
    const backFlatKeys = new Float64Array(total)
    frontFlatKeys.fill(-1)
    backFlatKeys.fill(-1)

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x
        if (active[idx] === 0) continue
        const ring = field.rings[idx]!
        if (ring - 1 >= totalW - 1e-5) {
          isFlatInterior[idx] = 1
          frontFlatKeys[idx] = packRgbKey(frArr[idx]!, fgArr[idx]!, fbArr[idx]!, aArr[idx]!, 1)
          backFlatKeys[idx] = packRgbKey(brArr[idx]!, bgArr[idx]!, bbArr[idx]!, aArr[idx]!, 1)
        }
      }
    }

    const emitFlatCap = (
      visited: Uint8Array,
      keys: Float64Array,
      cR: Uint8Array,
      cG: Uint8Array,
      cB: Uint8Array,
      isFront: boolean,
    ) => {
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const startIdx = y * width + x
          if (isFlatInterior[startIdx] === 0 || visited[startIdx] === 1) continue

          const key = keys[startIdx]!
          let quadW = 1
          while (
            x + quadW < width &&
            visited[y * width + (x + quadW)] === 0 &&
            keys[y * width + (x + quadW)] === key
          ) {
            quadW += 1
          }

          let quadH = 1
          outerFlat: while (y + quadH < height) {
            for (let dx = 0; dx < quadW; dx += 1) {
              const checkIdx = (y + quadH) * width + (x + dx)
              if (visited[checkIdx] === 1 || keys[checkIdx] !== key) {
                break outerFlat
              }
            }
            quadH += 1
          }

          for (let dy = 0; dy < quadH; dy += 1) {
            for (let dx = 0; dx < quadW; dx += 1) {
              visited[(y + dy) * width + (x + dx)] = 1
            }
          }

          const x0 = (x - halfW) * voxelSize
          const x1 = (x + quadW - halfW) * voxelSize
          const y1 = (halfH - y) * voxelSize
          const y0 = (halfH - (y + quadH)) * voxelSize
          const z0 = zCenter - zTopHalf
          const z1 = zCenter + zTopHalf
          const r = cR[startIdx]!
          const g = cG[startIdx]!
          const b = cB[startIdx]!
          const a = aArr[startIdx]!

          if (isFront) {
            pushQuad(builder, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], quadW, quadH, r, g, b, a)
          } else {
            pushQuad(builder, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], quadW, quadH, r, g, b, a)
          }
        }
      }
    }

    emitFlatCap(frontFlatVisited, frontFlatKeys, frArr, fgArr, fbArr, true)
    emitFlatCap(backFlatVisited, backFlatKeys, brArr, bgArr, bbArr, false)

    // 2. Emit boundary-band bevel cells
    const meshData: MutableMeshData = builder
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x
        if (active[idx] === 0 || isFlatInterior[idx] === 1) continue
        tmpColor.setRGB(frArr[idx]! / 255, fgArr[idx]! / 255, fbArr[idx]! / 255, THREE.SRGBColorSpace)
        const fCr = tmpColor.r
        const fCg = tmpColor.g
        const fCb = tmpColor.b
        let bCr = fCr
        let bCg = fCg
        let bCb = fCb
        if (hasDistinctSides) {
          tmpColor.setRGB(brArr[idx]! / 255, bgArr[idx]! / 255, bbArr[idx]! / 255, THREE.SRGBColorSpace)
          bCr = tmpColor.r
          bCg = tmpColor.g
          bCb = tmpColor.b
        }
        emitBeveledPixelCell(
          meshData,
          x,
          y,
          halfW,
          halfH,
          voxelSize,
          zCenter,
          halfDepthFull,
          profile,
          field,
          fCr,
          fCg,
          fCb,
          aArr[idx]! / 255,
          bCr,
          bCg,
          bCb,
        )
      }
    }

    // 3. Emit greedy-merged outer silhouette skirts
    const skirtZLow = zCenter - zBaseHalf
    const skirtZHigh = zCenter + zBaseHalf
    const colorKeyOf = (idx: number) =>
      packRgbKey(rArr[idx]!, gArr[idx]!, bArr[idx]!, aArr[idx]!, 0)

    for (let x = 0; x < width; x += 1) {
      for (const dir of [-1, 1] as const) {
        const nx = x + dir
        const xCoord = (dir === 1 ? x + 1 - halfW : x - halfW) * voxelSize
        let runStart = -1
        let runKey = -1
        let runR = 0
        let runG = 0
        let runB = 0
        let runA = 0

        const flushRun = (endY: number) => {
          if (runStart < 0) return
          const spanLen = endY - runStart
          const yTop = (halfH - runStart) * voxelSize
          const yBot = (halfH - (runStart + spanLen)) * voxelSize
          if (dir === 1) {
            pushQuad(builder, [xCoord, yBot, skirtZHigh], [xCoord, yBot, skirtZLow], [xCoord, yTop, skirtZLow], [xCoord, yTop, skirtZHigh], [1, 0, 0], 1, spanLen, runR, runG, runB, runA)
          } else {
            pushQuad(builder, [xCoord, yBot, skirtZLow], [xCoord, yBot, skirtZHigh], [xCoord, yTop, skirtZHigh], [xCoord, yTop, skirtZLow], [-1, 0, 0], 1, spanLen, runR, runG, runB, runA)
          }
          runStart = -1
          runKey = -1
        }

        for (let y = 0; y < height; y += 1) {
          const idx = y * width + x
          const nIdx = nx >= 0 && nx < width ? y * width + nx : -1
          const exposed = active[idx] === 1 && (nIdx < 0 || active[nIdx] === 0)
          if (!exposed) {
            flushRun(y)
            continue
          }
          const ck = colorKeyOf(idx)
          if (runStart >= 0 && runKey === ck) continue
          flushRun(y)
          runStart = y
          runKey = ck
          runR = rArr[idx]!
          runG = gArr[idx]!
          runB = bArr[idx]!
          runA = aArr[idx]!
        }
        flushRun(height)
      }
    }

    for (let y = 0; y < height; y += 1) {
      for (const dir of [-1, 1] as const) {
        const ny = dir === 1 ? y - 1 : y + 1
        const yCoord = (dir === 1 ? halfH - y : halfH - (y + 1)) * voxelSize
        let runStart = -1
        let runKey = -1
        let runR = 0
        let runG = 0
        let runB = 0
        let runA = 0

        const flushRun = (endX: number) => {
          if (runStart < 0) return
          const spanLen = endX - runStart
          const xLeft = (runStart - halfW) * voxelSize
          const xRight = (runStart + spanLen - halfW) * voxelSize
          if (dir === 1) {
            pushQuad(builder, [xLeft, yCoord, skirtZHigh], [xRight, yCoord, skirtZHigh], [xRight, yCoord, skirtZLow], [xLeft, yCoord, skirtZLow], [0, 1, 0], spanLen, 1, runR, runG, runB, runA)
          } else {
            pushQuad(builder, [xLeft, yCoord, skirtZLow], [xRight, yCoord, skirtZLow], [xRight, yCoord, skirtZHigh], [xLeft, yCoord, skirtZHigh], [0, -1, 0], spanLen, 1, runR, runG, runB, runA)
          }
          runStart = -1
          runKey = -1
        }

        for (let x = 0; x < width; x += 1) {
          const idx = y * width + x
          const nIdx = ny >= 0 && ny < height ? ny * width + x : -1
          const exposed = active[idx] === 1 && (nIdx < 0 || active[nIdx] === 0)
          if (!exposed) {
            flushRun(x)
            continue
          }
          const ck = colorKeyOf(idx)
          if (runStart >= 0 && runKey === ck) continue
          flushRun(x)
          runStart = x
          runKey = ck
          runR = rArr[idx]!
          runG = gArr[idx]!
          runB = bArr[idx]!
          runA = aArr[idx]!
        }
        flushRun(width)
      }
    }

    return finalizeGeometrySnapshot(builder, profile.smoothNormals)
  }

  // Standard greedy-meshed slab (extruded without bevelSettings / layered / voxels without bevel)
  const tiers = new Uint8Array(total)
  const zMinArr = new Float32Array(total)
  const zMaxArr = new Float32Array(total)

  const halfDepthFull = depthZ * 0.5
  const halfDepthEdge = depthZ * (bevel && !isVoxelGrid ? 0.31 : 0.5)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x
      if (active[idx] === 0) continue
      let tier = 1
      if (bevel && !isVoxelGrid) {
        const up = y > 0 && active[(y - 1) * width + x] === 1
        const down = y + 1 < height && active[(y + 1) * width + x] === 1
        const left = x > 0 && active[y * width + (x - 1)] === 1
        const right = x + 1 < width && active[y * width + (x + 1)] === 1
        if (!up || !down || !left || !right) {
          tier = 0
        }
      }
      tiers[idx] = tier
      const hd = tier === 0 ? halfDepthEdge : halfDepthFull
      zMinArr[idx] = zCenter - hd
      zMaxArr[idx] = zCenter + hd
    }
  }

  const faceKeys = new Float64Array(total)
  const frontFaceKeys = hasDistinctSides ? new Float64Array(total) : faceKeys
  const backFaceKeys = hasDistinctSides ? new Float64Array(total) : faceKeys

  for (let i = 0; i < total; i += 1) {
    if (active[i] === 1) {
      faceKeys[i] = packRgbKey(rArr[i]!, gArr[i]!, bArr[i]!, aArr[i]!, tiers[i]!)
      if (hasDistinctSides) {
        frontFaceKeys[i] = packRgbKey(frArr[i]!, fgArr[i]!, fbArr[i]!, aArr[i]!, tiers[i]!)
        backFaceKeys[i] = packRgbKey(brArr[i]!, bgArr[i]!, bbArr[i]!, aArr[i]!, tiers[i]!)
      }
    } else {
      faceKeys[i] = -1
      if (hasDistinctSides) {
        frontFaceKeys[i] = -1
        backFaceKeys[i] = -1
      }
    }
  }

  const emitGreedyFaces = (
    keys: Float64Array,
    cR: Uint8Array,
    cG: Uint8Array,
    cB: Uint8Array,
    emitFront: boolean,
    emitBack: boolean,
  ) => {
    const faceVisited = new Uint8Array(total)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const startIdx = y * width + x
        if (active[startIdx] === 0 || faceVisited[startIdx] === 1) continue

        const key = keys[startIdx]!
        let quadW = 1
        while (
          x + quadW < width &&
          faceVisited[y * width + (x + quadW)] === 0 &&
          keys[y * width + (x + quadW)] === key
        ) {
          quadW += 1
        }

        let quadH = 1
        outer: while (y + quadH < height) {
          for (let dx = 0; dx < quadW; dx += 1) {
            const checkIdx = (y + quadH) * width + (x + dx)
            if (faceVisited[checkIdx] === 1 || keys[checkIdx] !== key) {
              break outer
            }
          }
          quadH += 1
        }

        for (let dy = 0; dy < quadH; dy += 1) {
          for (let dx = 0; dx < quadW; dx += 1) {
            faceVisited[(y + dy) * width + (x + dx)] = 1
          }
        }

        const x0 = (x - halfW) * voxelSize
        const x1 = (x + quadW - halfW) * voxelSize
        const y1 = (halfH - y) * voxelSize
        const y0 = (halfH - (y + quadH)) * voxelSize
        const z0 = zMinArr[startIdx]!
        const z1 = zMaxArr[startIdx]!
        const r = cR[startIdx]!
        const g = cG[startIdx]!
        const b = cB[startIdx]!
        const a = aArr[startIdx]!

        if (emitFront) {
          pushQuad(builder, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], quadW, quadH, r, g, b, a)
        }
        if (emitBack) {
          pushQuad(builder, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], quadW, quadH, r, g, b, a)
        }
      }
    }
  }

  if (hasDistinctSides) {
    emitGreedyFaces(frontFaceKeys, frArr, fgArr, fbArr, true, false)
    emitGreedyFaces(backFaceKeys, brArr, bgArr, bbArr, false, true)
  } else {
    emitGreedyFaces(faceKeys, rArr, gArr, bArr, true, true)
  }

  const emitVerticalSideSpan = (
    dir: 1 | -1,
    xCoord: number,
    yStart: number,
    spanLen: number,
    zLow: number,
    zHigh: number,
    r: number,
    g: number,
    b: number,
    a: number,
  ) => {
    const yTop = (halfH - yStart) * voxelSize
    const yBot = (halfH - (yStart + spanLen)) * voxelSize
    if (dir === 1) {
      pushQuad(builder, [xCoord, yBot, zHigh], [xCoord, yBot, zLow], [xCoord, yTop, zLow], [xCoord, yTop, zHigh], [1, 0, 0], 1, spanLen, r, g, b, a)
    } else {
      pushQuad(builder, [xCoord, yBot, zLow], [xCoord, yBot, zHigh], [xCoord, yTop, zHigh], [xCoord, yTop, zLow], [-1, 0, 0], 1, spanLen, r, g, b, a)
    }
  }

  for (let x = 0; x < width; x += 1) {
    for (const dir of [-1, 1] as const) {
      const nx = x + dir
      const xCoord = (dir === 1 ? x + 1 - halfW : x - halfW) * voxelSize
      let runStart = -1
      let runKey = -1
      let runZLow = 0
      let runZHigh = 0
      let runR = 0
      let runG = 0
      let runB = 0
      let runA = 0

      const flushRun = (endY: number) => {
        if (runStart < 0) return
        if (runZHigh - runZLow > 1e-6) {
          emitVerticalSideSpan(dir, xCoord, runStart, endY - runStart, runZLow, runZHigh, runR, runG, runB, runA)
        }
        runStart = -1
        runKey = -1
      }

      for (let y = 0; y < height; y += 1) {
        const idx = y * width + x
        if (active[idx] === 0) {
          flushRun(y)
          continue
        }
        const z0 = zMinArr[idx]!
        const z1 = zMaxArr[idx]!
        const nIdx = nx >= 0 && nx < width ? y * width + nx : -1
        const neighborActive = nIdx >= 0 && active[nIdx] === 1
        if (!neighborActive) {
          const key = faceKeys[idx]!
          if (runStart >= 0 && runKey === key && runZLow === z0 && runZHigh === z1) continue
          flushRun(y)
          runStart = y
          runKey = key
          runZLow = z0
          runZHigh = z1
          runR = rArr[idx]!
          runG = gArr[idx]!
          runB = bArr[idx]!
          runA = aArr[idx]!
        } else {
          const nz1 = zMaxArr[nIdx]!
          const nz0 = zMinArr[nIdx]!
          flushRun(y)
          if (z1 > nz1 + 1e-6) {
            emitVerticalSideSpan(dir, xCoord, y, 1, nz1, z1, rArr[idx]!, gArr[idx]!, bArr[idx]!, aArr[idx]!)
          }
          if (nz0 > z0 + 1e-6) {
            emitVerticalSideSpan(dir, xCoord, y, 1, z0, nz0, rArr[idx]!, gArr[idx]!, bArr[idx]!, aArr[idx]!)
          }
        }
      }
      flushRun(height)
    }
  }

  const emitHorizontalSideSpan = (
    dir: 1 | -1,
    yCoord: number,
    xStart: number,
    spanLen: number,
    zLow: number,
    zHigh: number,
    r: number,
    g: number,
    b: number,
    a: number,
  ) => {
    const xLeft = (xStart - halfW) * voxelSize
    const xRight = (xStart + spanLen - halfW) * voxelSize
    if (dir === 1) {
      pushQuad(builder, [xLeft, yCoord, zHigh], [xRight, yCoord, zHigh], [xRight, yCoord, zLow], [xLeft, yCoord, zLow], [0, 1, 0], spanLen, 1, r, g, b, a)
    } else {
      pushQuad(builder, [xLeft, yCoord, zLow], [xRight, yCoord, zLow], [xRight, yCoord, zHigh], [xLeft, yCoord, zHigh], [0, -1, 0], spanLen, 1, r, g, b, a)
    }
  }

  for (let y = 0; y < height; y += 1) {
    for (const dir of [-1, 1] as const) {
      const ny = dir === 1 ? y - 1 : y + 1
      const yCoord = (dir === 1 ? halfH - y : halfH - (y + 1)) * voxelSize
      let runStart = -1
      let runKey = -1
      let runZLow = 0
      let runZHigh = 0
      let runR = 0
      let runG = 0
      let runB = 0
      let runA = 0

      const flushRun = (endX: number) => {
        if (runStart < 0) return
        if (runZHigh - runZLow > 1e-6) {
          emitHorizontalSideSpan(dir, yCoord, runStart, endX - runStart, runZLow, runZHigh, runR, runG, runB, runA)
        }
        runStart = -1
        runKey = -1
      }

      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x
        if (active[idx] === 0) {
          flushRun(x)
          continue
        }
        const z0 = zMinArr[idx]!
        const z1 = zMaxArr[idx]!
        const nIdx = ny >= 0 && ny < height ? ny * width + x : -1
        const neighborActive = nIdx >= 0 && active[nIdx] === 1
        if (!neighborActive) {
          const key = faceKeys[idx]!
          if (runStart >= 0 && runKey === key && runZLow === z0 && runZHigh === z1) continue
          flushRun(x)
          runStart = x
          runKey = key
          runZLow = z0
          runZHigh = z1
          runR = rArr[idx]!
          runG = gArr[idx]!
          runB = bArr[idx]!
          runA = aArr[idx]!
        } else {
          const nz1 = zMaxArr[nIdx]!
          const nz0 = zMinArr[nIdx]!
          flushRun(x)
          if (z1 > nz1 + 1e-6) {
            emitHorizontalSideSpan(dir, yCoord, x, 1, nz1, z1, rArr[idx]!, gArr[idx]!, bArr[idx]!, aArr[idx]!)
          }
          if (nz0 > z0 + 1e-6) {
            emitHorizontalSideSpan(dir, yCoord, x, 1, z0, nz0, rArr[idx]!, gArr[idx]!, bArr[idx]!, aArr[idx]!)
          }
        }
      }
      flushRun(width)
    }
  }

  return finalizeGeometrySnapshot(builder)
}

export function greedyMeshLayerSnapshots(
  pixels: Uint8ClampedArray,
  frontPixels: Uint8ClampedArray | undefined,
  backPixels: Uint8ClampedArray | undefined,
  hasCustomBack: boolean,
  width: number,
  height: number,
  voxelSize: number,
  zCenter: number,
  depthZ: number,
  depthScale: number,
  generator: ThreeDGeneratorKind,
  options: ThreeGenerationOptions,
  isVoxelGrid: boolean,
  alphaThreshold: number,
  useCache = true,
): { readonly opaque: IndexedBufferSnapshot | null; readonly translucent: IndexedBufferSnapshot | null } {
  const total = width * height
  if (total === 0 || pixels.length < total * 4) {
    return { opaque: null, translucent: null }
  }

  const pxHash = hashActiveMaskAndColors(pixels)
  const frontHash = frontPixels ? hashActiveMaskAndColors(frontPixels) : pxHash
  const backHash = backPixels ? hashActiveMaskAndColors(backPixels) : pxHash
  const genKey = serializeGeneratorKey(generator, options, depthScale, hasCustomBack)
  const baseKey = `${pxHash}|${frontHash}|${backHash}|${pixels.byteLength}|${width}x${height}|${voxelSize.toFixed(5)}|${zCenter.toFixed(5)}|${depthZ.toFixed(5)}|${isVoxelGrid ? 1 : 0}|${alphaThreshold}|${genKey}`

  const runCachedPass = (passTag: 'op' | 'tr', includeAlpha: (a: number) => boolean, hasAlpha: boolean) => {
    const key = `${baseKey}|${passTag}`
    if (useCache && snapshotLruCache.has(key)) {
      const hit = snapshotLruCache.get(key) ?? null
      snapshotLruCache.delete(key)
      snapshotLruCache.set(key, hit)
      return hit
    }
    const built = buildPassGeometrySnapshot(
      pixels,
      frontPixels,
      backPixels,
      hasCustomBack,
      width,
      height,
      voxelSize,
      zCenter,
      depthZ,
      depthScale,
      generator,
      options,
      isVoxelGrid,
      includeAlpha,
      hasAlpha,
      alphaThreshold,
    )
    if (useCache) {
      if (snapshotLruCache.size >= MAX_SNAPSHOT_CACHE_ENTRIES) {
        const oldestKey = snapshotLruCache.keys().next().value
        if (oldestKey !== undefined) snapshotLruCache.delete(oldestKey)
      }
      snapshotLruCache.set(key, built)
    }
    return built
  }

  return {
    opaque: runCachedPass('op', (a) => a >= 250, false),
    translucent: runCachedPass('tr', (a) => a >= alphaThreshold && a < 250, true),
  }
}

export function mirrorPixelBufferAcrossAxisX(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  axisX: number,
): { readonly buffer: Uint8ClampedArray; readonly shiftPx: number } {
  const sumAxis = Math.round(2 * axisX)
  const shiftPx = 2 * axisX - sumAxis
  const out = new Uint8ClampedArray(pixels.length)
  for (let y = 0; y < height; y += 1) {
    for (let dstX = 0; dstX < width; dstX += 1) {
      const srcX = sumAxis - 1 - dstX
      if (srcX < 0 || srcX >= width) continue
      const sOff = (y * width + srcX) * 4
      const dOff = (y * width + dstX) * 4
      out[dOff] = pixels[sOff] ?? 0
      out[dOff + 1] = pixels[sOff + 1] ?? 0
      out[dOff + 2] = pixels[sOff + 2] ?? 0
      out[dOff + 3] = pixels[sOff + 3] ?? 0
    }
  }
  return { buffer: out, shiftPx }
}

function computePixelBBoxWorldCenter(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  voxelSize: number,
  alphaThreshold: number,
): readonly [number, number] {
  let minX = width
  let maxX = -1
  let minY = height
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const a = pixels[(y * width + x) * 4 + 3] ?? 0
      if (a < alphaThreshold) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < minX || maxY < minY) return [0, 0]
  const cxPx = (minX + maxX + 1) * 0.5
  const cyPx = (minY + maxY + 1) * 0.5
  return [(cxPx - width * 0.5) * voxelSize, (height * 0.5 - cyPx) * voxelSize]
}

export function buildSnapshotsForLayerSpecs(
  specs: readonly BuiltLayerSpec[],
  width: number,
  height: number,
  options: ThreeGenerationOptions,
  useCache = true,
): SpecSnapshotResult[] {
  const maxDim = Math.max(1, width, height)
  const voxelSize = 4.0 / maxDim
  const alphaThreshold = options.alphaThreshold ?? 1
  const surfaceMode: ThreeDSurfaceMode = options.surfaceMode ?? 'vertex'
  const out: SpecSnapshotResult[] = []

  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i]!
    const hasCustomBack = Boolean(spec.hasCustomBack)
    const { opaque, translucent } = spec.characterPart
      ? buildCharacterPartSnapshots(spec.characterPart, width, height, voxelSize, alphaThreshold)
      : greedyMeshLayerSnapshots(
          spec.pixels,
          spec.frontPixels,
          spec.backPixels,
          hasCustomBack,
          width,
          height,
          voxelSize,
          spec.zCenter,
          spec.depthZ,
          spec.depthScale,
          spec.generator,
          options,
          spec.isVoxelGrid,
          alphaThreshold,
          useCache,
        )

    let mirrorOpaque: IndexedBufferSnapshot | null = null
    let mirrorTranslucent: IndexedBufferSnapshot | null = null
    let mirrorShiftWorldX = 0
    let mirrorPivotX = 0
    let mirrorFrontPixels: Uint8ClampedArray | undefined
    let mirrorBackPixels: Uint8ClampedArray | undefined

    if (spec.mirrorX) {
      const axisX = spec.mirrorAxisX ?? options.latheAxisX ?? width * 0.5
      const mMain = mirrorPixelBufferAcrossAxisX(spec.pixels, width, height, axisX)
      const mFront = spec.frontPixels
        ? mirrorPixelBufferAcrossAxisX(spec.frontPixels, width, height, axisX).buffer
        : undefined
      const mBack = spec.backPixels
        ? mirrorPixelBufferAcrossAxisX(spec.backPixels, width, height, axisX).buffer
        : undefined
      mirrorFrontPixels = mFront ?? mMain.buffer
      mirrorBackPixels = mBack ?? mMain.buffer
      const mBuilt = greedyMeshLayerSnapshots(
        mMain.buffer,
        mFront,
        mBack,
        hasCustomBack,
        width,
        height,
        voxelSize,
        spec.zCenter,
        spec.depthZ,
        spec.depthScale,
        spec.generator,
        options,
        spec.isVoxelGrid,
        alphaThreshold,
        useCache,
      )
      mirrorOpaque = mBuilt.opaque
      mirrorTranslucent = mBuilt.translucent
      mirrorShiftWorldX = mMain.shiftPx * voxelSize
      const [mCx] = computePixelBBoxWorldCenter(mMain.buffer, width, height, voxelSize, alphaThreshold)
      mirrorPivotX = mCx + mirrorShiftWorldX
    }

    const [pivotX, pivotY] = computePixelBBoxWorldCenter(spec.pixels, width, height, voxelSize, alphaThreshold)
    const offsetWorldX = (spec.offsetX ?? 0) * voxelSize
    const offsetWorldY = (spec.offsetY ?? 0) * voxelSize
    const tiltRad = ((spec.tiltDeg ?? 0) * Math.PI) / 180
    const needsTextureData =
      surfaceMode === 'texture' &&
      (spec.generator === 'inflate' || spec.generator === 'lathe')

    out.push({
      specIndex: i,
      name: spec.name,
      isPartGroup: Boolean(spec.isPartGroup),
      pivotX,
      pivotY,
      pivotZ: spec.zCenter,
      offsetWorldX,
      offsetWorldY,
      tiltRad,
      opaque,
      translucent,
      mirrorOpaque,
      mirrorTranslucent,
      mirrorPivotX,
      mirrorShiftWorldX,
      hasCustomBack,
      surfaceMode,
      ...(needsTextureData
        ? {
            frontPixels: spec.frontPixels ?? spec.pixels,
            backPixels: spec.backPixels ?? spec.pixels,
            ...(mirrorFrontPixels ? { mirrorFrontPixels } : {}),
            ...(mirrorBackPixels ? { mirrorBackPixels } : {}),
          }
        : {}),
    })
  }

  return out
}

export function computePerceptualBaseDepth(voxelSize: number): number {
  return Math.max(voxelSize * 2.4, 0.36 + Math.min(0.3, voxelSize * 1.1))
}

export function collectTransferableBuffersFromResults(results: readonly SpecSnapshotResult[]): Transferable[] {
  const seen = new Set<ArrayBuffer>()
  const pushSnap = (s: IndexedBufferSnapshot | null) => {
    if (!s) return
    seen.add(s.positions.buffer as ArrayBuffer)
    seen.add(s.normals.buffer as ArrayBuffer)
    seen.add(s.uvs.buffer as ArrayBuffer)
    seen.add(s.colors.buffer as ArrayBuffer)
    seen.add(s.indices.buffer as ArrayBuffer)
  }
  for (const res of results) {
    pushSnap(res.opaque)
    pushSnap(res.translucent)
    pushSnap(res.mirrorOpaque)
    pushSnap(res.mirrorTranslucent)
    if (res.frontPixels) seen.add(res.frontPixels.buffer as ArrayBuffer)
    if (res.backPixels) seen.add(res.backPixels.buffer as ArrayBuffer)
    if (res.mirrorFrontPixels) seen.add(res.mirrorFrontPixels.buffer as ArrayBuffer)
    if (res.mirrorBackPixels) seen.add(res.mirrorBackPixels.buffer as ArrayBuffer)
  }
  return Array.from(seen)
}

export { DEFAULT_3D_SETTINGS }
