import * as THREE from 'three'
import type {
  BevelSettings,
  Id,
  Layer3DRoleConfig,
  Project3DSettings,
  ProjectDocument,
  ThreeDBackFaceMode,
  ThreeDGeneratorKind,
  ThreeDInflateCurve,
  ThreeDLayerRole,
  ThreeDMaterialFinish,
  ThreeDOutputMode,
} from '@pxlb/document'
import { compositeDocument, getAllLayerIdsBottomToTop, isLayerEffectivelyVisible } from '../model'
import {
  applySmoothCreaseNormals,
  compileBevelProfileSteps,
  computePixelLInfField,
  emitBeveledPixelCell,
  emitBeveledVoxelCube,
  type IndexedBufferSnapshot,
  type MutableMeshData,
} from './bevel'
import { buildInflateGeometrySnapshot } from './inflate'
import { buildLatheGeometrySnapshot } from './lathe'
import {
  DEFAULT_3D_SETTINGS,
  normalizeBevelSettings,
  normalizeLayerRoles,
  resolveEffectiveGenerator,
} from './settings'

export interface ThreeGenerationOptions {
  readonly extrusionDepth: number
  readonly mode: ThreeDOutputMode
  readonly generator?: ThreeDGeneratorKind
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
}

export interface ThreeGeometryStats {
  readonly meshCount: number
  readonly vertexCount: number
  readonly triangleCount: number
  readonly solidPixelCount: number
  readonly distinctColorCount: number
}

export interface ExtractedLayerPixels {
  readonly layerId: Id
  readonly name: string
  readonly pixels: Uint8ClampedArray
}

interface BuiltLayerSpec {
  readonly name: string
  readonly pixels: Uint8ClampedArray
  readonly zCenter: number
  readonly depthZ: number
  readonly depthScale: number
  readonly generator: ThreeDGeneratorKind
  readonly isVoxelGrid: boolean
}

const tmpColor = new THREE.Color()

function packRgbKey(r: number, g: number, b: number, a: number, tier: number): number {
  // Pack into a JS safe integer key (<= 53 bits):
  // r(8) | g(8) | b(8) | a(8) | tier(4) = 36 bits (exact in IEEE-754 double)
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

const MAX_SNAPSHOT_CACHE_ENTRIES = 28
const snapshotLruCache = new Map<string, IndexedBufferSnapshot | null>()

function hashActiveMaskAndColors(pixels: Uint8ClampedArray): number {
  let h = 2166136261
  const step = Math.max(4, Math.floor(pixels.length / 4096) * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    // Mix every pixel fast (FNV-1a style over 32-bit RGBA)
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

function snapshotToGeometry(snapshot: IndexedBufferSnapshot | null): THREE.BufferGeometry | null {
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
): string {
  const exportQ = Boolean(options.exportQuality)
  if (generator === 'inflate') {
    return `inflate|${options.inflateCurve ?? 'sphere'}|${options.inflateBothSides !== false ? 1 : 0}|${(options.inflateSmoothness ?? 0.35).toFixed(2)}|${options.backFaceMode ?? 'mirror'}|${depthScale.toFixed(3)}|${exportQ ? 1 : 0}`
  }
  if (generator === 'lathe') {
    return `lathe|${options.latheSegments ?? 24}|${options.latheAxisX ?? 'auto'}|${depthScale.toFixed(3)}|${exportQ ? 1 : 0}`
  }
  const bevelKey = serializeBevelKey(options.bevel, options.bevelSettings, exportQ)
  return `${generator}|${bevelKey}`
}

function greedyMeshLayerPixels(
  pixels: Uint8ClampedArray,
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
): { readonly opaque: THREE.BufferGeometry | null; readonly translucent: THREE.BufferGeometry | null } {
  const total = width * height
  if (total === 0 || pixels.length < total * 4) {
    return { opaque: null, translucent: null }
  }

  const pxHash = hashActiveMaskAndColors(pixels)
  const genKey = serializeGeneratorKey(generator, options, depthScale)
  const baseKey = `${pxHash}|${pixels.byteLength}|${width}x${height}|${voxelSize.toFixed(5)}|${zCenter.toFixed(5)}|${depthZ.toFixed(5)}|${isVoxelGrid ? 1 : 0}|${alphaThreshold}|${genKey}`

  const runCachedPass = (passTag: 'op' | 'tr', includeAlpha: (a: number) => boolean, hasAlpha: boolean) => {
    const key = `${baseKey}|${passTag}`
    if (snapshotLruCache.has(key)) {
      const hit = snapshotLruCache.get(key) ?? null
      snapshotLruCache.delete(key)
      snapshotLruCache.set(key, hit)
      return snapshotToGeometry(hit)
    }
    const built = buildPassGeometrySnapshot(
      pixels,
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
    if (snapshotLruCache.size >= MAX_SNAPSHOT_CACHE_ENTRIES) {
      const oldestKey = snapshotLruCache.keys().next().value
      if (oldestKey !== undefined) snapshotLruCache.delete(oldestKey)
    }
    snapshotLruCache.set(key, built)
    return snapshotToGeometry(built)
  }

  const opaqueResult = runCachedPass('op', (a) => a >= 250, false)
  const translucentResult = runCachedPass('tr', (a) => a >= alphaThreshold && a < 250, true)

  return { opaque: opaqueResult, translucent: translucentResult }
}

function buildPassGeometrySnapshot(
  pixels: Uint8ClampedArray,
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
  if (generator === 'inflate') {
    const smoothness = options.inflateSmoothness ?? 0.35
    return buildInflateGeometrySnapshot({
      pixels,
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

  const bevel = options.bevel
  const bevelSettings = options.bevelSettings
  const total = width * height
  const active = new Uint8Array(total)
  const rArr = new Uint8Array(total)
  const gArr = new Uint8Array(total)
  const bArr = new Uint8Array(total)
  const aArr = new Uint8Array(total)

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
    activeCount += 1
  }

  if (activeCount === 0) return null

  const builder = createBuilder(hasAlpha)
  const halfW = width / 2
  const halfH = height / 2
  const bevelEnabled = bevel && (bevelSettings === undefined || bevelSettings.enabled)

  // Multi-Level Voxel Bevel when structured bevelSettings is present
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
        const r = rArr[idx]!
        const g = gArr[idx]!
        const b = bArr[idx]!
        const a = aArr[idx]!
        tmpColor.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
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
          tmpColor.r,
          tmpColor.g,
          tmpColor.b,
          a / 255,
        )
      }
    }
    return finalizeGeometrySnapshot(builder, profile.smoothNormals)
  }

  // Legacy voxel mode with bevel: true (no bevelSettings) preserves classic inset voxel cubes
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

        pushQuad(builder, [x0, y0, zMax], [x1, y0, zMax], [x1, y1, zMax], [x0, y1, zMax], [0, 0, 1], 1, 1, r, g, b, a)
        pushQuad(builder, [x1, y0, zMin], [x0, y0, zMin], [x0, y1, zMin], [x1, y1, zMin], [0, 0, -1], 1, 1, r, g, b, a)
        pushQuad(builder, [x1, y0, zMax], [x1, y0, zMin], [x1, y1, zMin], [x1, y1, zMax], [1, 0, 0], 1, 1, r, g, b, a)
        pushQuad(builder, [x0, y0, zMin], [x0, y0, zMax], [x0, y1, zMax], [x0, y1, zMin], [-1, 0, 0], 1, 1, r, g, b, a)
        pushQuad(builder, [x0, y1, zMax], [x1, y1, zMax], [x1, y1, zMin], [x0, y1, zMin], [0, 1, 0], 1, 1, r, g, b, a)
        pushQuad(builder, [x0, y0, zMin], [x1, y0, zMin], [x1, y0, zMax], [x0, y0, zMax], [0, -1, 0], 1, 1, r, g, b, a)
      }
    }
    return finalizeGeometrySnapshot(builder)
  }

  // Multi-Level Geometric Bevel Engine for Extruded and Layered topologies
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

    // Mark flat interior cells (where min corner distance >= totalWidthPx) for greedy merging
    const isFlatInterior = new Uint8Array(total)
    const faceVisited = new Uint8Array(total)
    const faceKeys = new Float64Array(total)
    faceKeys.fill(-1)

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x
        if (active[idx] === 0) continue
        const ring = field.rings[idx]!
        if (ring - 1 >= totalW - 1e-5) {
          isFlatInterior[idx] = 1
          faceKeys[idx] = packRgbKey(rArr[idx]!, gArr[idx]!, bArr[idx]!, aArr[idx]!, 1)
        }
      }
    }

    // 1. Greedy-merge +Z and -Z faces across completely flat interior regions
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const startIdx = y * width + x
        if (isFlatInterior[startIdx] === 0 || faceVisited[startIdx] === 1) continue

        const key = faceKeys[startIdx]!
        let quadW = 1
        while (
          x + quadW < width &&
          faceVisited[y * width + (x + quadW)] === 0 &&
          faceKeys[y * width + (x + quadW)] === key
        ) {
          quadW += 1
        }

        let quadH = 1
        outerFlat: while (y + quadH < height) {
          for (let dx = 0; dx < quadW; dx += 1) {
            const checkIdx = (y + quadH) * width + (x + dx)
            if (faceVisited[checkIdx] === 1 || faceKeys[checkIdx] !== key) {
              break outerFlat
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
        const z0 = zCenter - zTopHalf
        const z1 = zCenter + zTopHalf
        const r = rArr[startIdx]!
        const g = gArr[startIdx]!
        const b = bArr[startIdx]!
        const a = aArr[startIdx]!

        pushQuad(builder, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], quadW, quadH, r, g, b, a)
        pushQuad(builder, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], quadW, quadH, r, g, b, a)
      }
    }

    // 2. Emit exact sliced multi-level bevel triangles for all boundary-band cells
    const meshData: MutableMeshData = builder
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x
        if (active[idx] === 0 || isFlatInterior[idx] === 1) continue
        const r = rArr[idx]!
        const g = gArr[idx]!
        const b = bArr[idx]!
        const a = aArr[idx]!
        tmpColor.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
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
          tmpColor.r,
          tmpColor.g,
          tmpColor.b,
          a / 255,
        )
      }
    }

    // 3. Emit greedy-merged outer vertical silhouette skirts spanning [-zBaseHalf, +zBaseHalf]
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

  // Compute Z slab extent per pixel. When bevel is enabled (in extruded/layered mode),
  // outer silhouette pixels exposed to transparency step down to 62% Z-thickness,
  // creating crisp watertight sculpted 3D bevel relief while interior areas greedy-merge.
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

  // 1. Greedy +Z and -Z faces across (width x height) grouped by (rgba, tier)
  const faceVisited = new Uint8Array(total)
  const faceKeys = new Float64Array(total)
  for (let i = 0; i < total; i += 1) {
    faceKeys[i] =
      active[i] === 1
        ? packRgbKey(rArr[i]!, gArr[i]!, bArr[i]!, aArr[i]!, tiers[i]!)
        : -1
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const startIdx = y * width + x
      if (active[startIdx] === 0 || faceVisited[startIdx] === 1) continue

      const key = faceKeys[startIdx]!
      let quadW = 1
      while (
        x + quadW < width &&
        faceVisited[y * width + (x + quadW)] === 0 &&
        faceKeys[y * width + (x + quadW)] === key
      ) {
        quadW += 1
      }

      let quadH = 1
      outer: while (y + quadH < height) {
        for (let dx = 0; dx < quadW; dx += 1) {
          const checkIdx = (y + quadH) * width + (x + dx)
          if (faceVisited[checkIdx] === 1 || faceKeys[checkIdx] !== key) {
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
      const r = rArr[startIdx]!
      const g = gArr[startIdx]!
      const b = bArr[startIdx]!
      const a = aArr[startIdx]!

      // +Z front face
      pushQuad(
        builder,
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
        [0, 0, 1],
        quadW,
        quadH,
        r,
        g,
        b,
        a,
      )
      // -Z back face
      pushQuad(
        builder,
        [x1, y0, z0],
        [x0, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
        [0, 0, -1],
        quadW,
        quadH,
        r,
        g,
        b,
        a,
      )
    }
  }

  // Helper to emit exposed side faces (+X, -X) merged vertically along Y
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
      pushQuad(
        builder,
        [xCoord, yBot, zHigh],
        [xCoord, yBot, zLow],
        [xCoord, yTop, zLow],
        [xCoord, yTop, zHigh],
        [1, 0, 0],
        1,
        spanLen,
        r,
        g,
        b,
        a,
      )
    } else {
      pushQuad(
        builder,
        [xCoord, yBot, zLow],
        [xCoord, yBot, zHigh],
        [xCoord, yTop, zHigh],
        [xCoord, yTop, zLow],
        [-1, 0, 0],
        1,
        spanLen,
        r,
        g,
        b,
        a,
      )
    }
  }

  // 2. Exposed +X and -X side faces (including bevel step walls when neighbor has smaller Z)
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
          if (runStart >= 0 && runKey === key && runZLow === z0 && runZHigh === z1) {
            continue
          }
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
          // If bevel steps down on neighbor, emit top & bottom step strips cleanly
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

  // Helper to emit exposed horizontal faces (+Y top, -Y bottom) merged along X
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
      // +Y top (y corresponds to row y, world y = (halfH - y)*voxelSize)
      pushQuad(
        builder,
        [xLeft, yCoord, zHigh],
        [xRight, yCoord, zHigh],
        [xRight, yCoord, zLow],
        [xLeft, yCoord, zLow],
        [0, 1, 0],
        spanLen,
        1,
        r,
        g,
        b,
        a,
      )
    } else {
      // -Y bottom
      pushQuad(
        builder,
        [xLeft, yCoord, zLow],
        [xRight, yCoord, zLow],
        [xRight, yCoord, zHigh],
        [xLeft, yCoord, zHigh],
        [0, -1, 0],
        spanLen,
        1,
        r,
        g,
        b,
        a,
      )
    }
  }

  // 3. Exposed +Y (row - 1 empty) and -Y (row + 1 empty) side faces
  for (let y = 0; y < height; y += 1) {
    for (const dir of [-1, 1] as const) {
      // canvas y grows downward, so +Y world neighbor is y - 1, -Y world neighbor is y + 1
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
          if (runStart >= 0 && runKey === key && runZLow === z0 && runZHigh === z1) {
            continue
          }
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

function resolveEffectiveLayerRoleConfig(
  documentModel: ProjectDocument,
  layerId: Id,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>> | undefined,
  excludePaperBackground: boolean,
): Layer3DRoleConfig {
  const baseLayerId = documentModel.rootLayerIds[0]
  if (excludePaperBackground && layerId === baseLayerId) {
    return { role: 'exclude' }
  }
  if (!layerRoles) return { role: 'inherit' }
  const direct = layerRoles[layerId]
  if (direct !== undefined && direct.role !== 'inherit') {
    return direct
  }
  let cursor = documentModel.layers[layerId]
  while (cursor && cursor.parentId !== null) {
    const pCfg = layerRoles[cursor.parentId]
    if (pCfg !== undefined && pCfg.role !== 'inherit') {
      return pCfg
    }
    cursor = documentModel.layers[cursor.parentId]
  }
  return direct ?? { role: 'inherit' }
}

function isLayerRoleExcluded(
  documentModel: ProjectDocument,
  layerId: Id,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>> | undefined,
  excludePaperBackground: boolean,
): boolean {
  return (
    resolveEffectiveLayerRoleConfig(
      documentModel,
      layerId,
      layerRoles,
      excludePaperBackground,
    ).role === 'exclude'
  )
}

function buildIsolatedSingleLayerDoc(
  documentModel: ProjectDocument,
  targetLayerId: Id,
  layerRoles?: Readonly<Record<string, Layer3DRoleConfig>>,
  excludePaperBackground = false,
): ProjectDocument | null {
  const targetLayer = documentModel.layers[targetLayerId]
  if (targetLayer === undefined) return null
  const keepVisible = new Set<Id>([targetLayerId])
  let cursor = targetLayer
  while (cursor.parentId !== null) {
    keepVisible.add(cursor.parentId)
    const parent = documentModel.layers[cursor.parentId]
    if (parent === undefined) break
    cursor = parent
  }

  // Include consecutive attached mask siblings (cropping or clipping) immediately above targetLayerId
  const siblingIds =
    targetLayer.parentId === null
      ? documentModel.rootLayerIds
      : (documentModel.layers[targetLayer.parentId]?.children ?? [])
  const targetIdx = siblingIds.indexOf(targetLayerId)
  if (targetIdx >= 0 && targetLayer.croppingMask !== true && targetLayer.clippingMask !== true) {
    for (let k = targetIdx + 1; k < siblingIds.length; k += 1) {
      const sibId = siblingIds[k]!
      const sib = documentModel.layers[sibId]
      if (sib === undefined || (sib.croppingMask !== true && sib.clippingMask !== true)) break
      if (!sib.visible || sib.opacity <= 0) continue
      if (isLayerRoleExcluded(documentModel, sibId, layerRoles, excludePaperBackground)) continue
      keepVisible.add(sibId)
    }
  }

  const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = {
    ...documentModel.layers,
  }
  for (const [id, layer] of Object.entries(documentModel.layers)) {
    nextLayers[id] = { ...layer, visible: keepVisible.has(id) }
  }
  return { ...documentModel, layers: nextLayers }
}

function buildIsolatedGroupDoc(
  documentModel: ProjectDocument,
  groupId: Id,
  layerRoles?: Readonly<Record<string, Layer3DRoleConfig>>,
  excludePaperBackground = false,
): ProjectDocument | null {
  const groupLayer = documentModel.layers[groupId]
  if (groupLayer === undefined || !isLayerEffectivelyVisible(documentModel, groupId)) return null
  const keepVisible = new Set<Id>([groupId])

  let cursor = groupLayer
  while (cursor.parentId !== null) {
    keepVisible.add(cursor.parentId)
    const parent = documentModel.layers[cursor.parentId]
    if (parent === undefined) break
    cursor = parent
  }

  const visitDesc = (id: Id) => {
    const node = documentModel.layers[id]
    if (node === undefined || !node.visible || node.opacity <= 0) return
    if (isLayerRoleExcluded(documentModel, id, layerRoles, excludePaperBackground)) return
    keepVisible.add(id)
    if (node.kind === 'group') {
      for (const childId of node.children) {
        visitDesc(childId)
      }
    }
  }
  for (const childId of groupLayer.children) {
    visitDesc(childId)
  }

  const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = {
    ...documentModel.layers,
  }
  for (const [id, layer] of Object.entries(documentModel.layers)) {
    nextLayers[id] = { ...layer, visible: keepVisible.has(id) }
  }
  return { ...documentModel, layers: nextLayers }
}

function isLayerMaskOnly(documentModel: ProjectDocument, layerId: Id): boolean {
  const layer = documentModel.layers[layerId]
  if (!layer) return false
  if (layer.croppingMask === true) return true
  if (layer.clippingMask === true) {
    // Only omit clippingMask as an independent slice if a visible base sibling exists below it
    const siblingIds =
      layer.parentId === null
        ? documentModel.rootLayerIds
        : (documentModel.layers[layer.parentId]?.children ?? [])
    const idx = siblingIds.indexOf(layerId)
    for (let i = idx - 1; i >= 0; i -= 1) {
      const prev = documentModel.layers[siblingIds[i]!]
      if (prev && prev.visible && prev.opacity > 0 && prev.croppingMask !== true && prev.clippingMask !== true) {
        return true
      }
    }
  }
  return false
}

function hasVisiblePixelInBuffer(pixels: Uint8ClampedArray, alphaThreshold = 1): boolean {
  for (let i = 3; i < pixels.length; i += 4) {
    if ((pixels[i] ?? 0) >= alphaThreshold) return true
  }
  return false
}

export function extractVisibleLayersFor3D(
  documentModel: ProjectDocument,
  frameId: Id = documentModel.activeFrameId,
  options?: {
    readonly excludePaperBackground?: boolean
    readonly layerRoles?: Readonly<Record<string, Layer3DRoleConfig>>
  },
): ExtractedLayerPixels[] {
  const excludeBase = Boolean(options?.excludePaperBackground)
  const layerRoles = options?.layerRoles
  const orderedIds = getAllLayerIdsBottomToTop(documentModel)
  const out: ExtractedLayerPixels[] = []

  for (const layerId of orderedIds) {
    const layer = documentModel.layers[layerId]
    if (layer === undefined || layer.kind === 'group') continue
    if (!isLayerEffectivelyVisible(documentModel, layerId) || layer.opacity <= 0) continue
    if (isLayerMaskOnly(documentModel, layerId)) continue
    if (isLayerRoleExcluded(documentModel, layerId, layerRoles, excludeBase)) continue

    const isolated = buildIsolatedSingleLayerDoc(documentModel, layerId, layerRoles, excludeBase)
    if (isolated === null) continue
    const pixels = compositeDocument(isolated, frameId)
    if (!hasVisiblePixelInBuffer(pixels, 1)) continue
    out.push({
      layerId,
      name: layer.name,
      pixels,
    })
  }
  return out
}

function buildGroupFromSpecs(
  specs: readonly BuiltLayerSpec[],
  width: number,
  height: number,
  options: ThreeGenerationOptions,
): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Pxlb3DArtwork'

  const maxDim = Math.max(1, width, height)
  const voxelSize = 4.0 / maxDim
  const alphaThreshold = options.alphaThreshold ?? 1

  const opaqueMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: options.roughness,
    metalness: options.metalness,
    wireframe: options.wireframe,
  })

  let translucentMat: THREE.MeshStandardMaterial | null = null

  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i]!
    const { opaque, translucent } = greedyMeshLayerPixels(
      spec.pixels,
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
    )

    if (opaque !== null) {
      const mesh = new THREE.Mesh(opaque, opaqueMat)
      mesh.name = spec.name
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }

    if (translucent !== null) {
      if (translucentMat === null) {
        translucentMat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: options.roughness,
          metalness: options.metalness,
          wireframe: options.wireframe,
          transparent: true,
          depthWrite: false,
        })
      }
      const mesh = new THREE.Mesh(translucent, translucentMat)
      mesh.name = `${spec.name}_Translucent`
      mesh.castShadow = false
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }

  // If no meshes were added, dispose unused material immediately
  if (group.children.length === 0) {
    opaqueMat.dispose()
  }

  return group
}

function computePerceptualBaseDepth(voxelSize: number): number {
  // Maintain strong, readable 3D slab volume across both low-res (16x16) and higher-res (64x64+) pixel art
  return Math.max(voxelSize * 2.4, 0.36 + Math.min(0.3, voxelSize * 1.1))
}

export function buildPixelArt3DModel(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options: ThreeGenerationOptions = projectSettingsToGenerationOptions(DEFAULT_3D_SETTINGS),
): THREE.Group {
  const maxDim = Math.max(1, width, height)
  const voxelSize = 4.0 / maxDim
  const generator: ThreeDGeneratorKind = options.generator ?? options.mode
  const depthMultiplier = Math.max(0.1, options.extrusionDepth)
  const depthScale = depthMultiplier / DEFAULT_3D_SETTINGS.extrusionDepth
  const baseDepth = computePerceptualBaseDepth(voxelSize)
  const depthZ =
    generator === 'voxels'
      ? Math.max(voxelSize * 2.1, baseDepth * 0.92) * depthScale
      : baseDepth * depthScale

  const specs: BuiltLayerSpec[] = [
    {
      name: 'PxlbArtwork',
      pixels,
      zCenter: 0,
      depthZ,
      depthScale,
      generator,
      isVoxelGrid: generator === 'voxels',
    },
  ]

  return buildGroupFromSpecs(specs, width, height, options)
}

function buildFilteredVisibilityDoc(
  documentModel: ProjectDocument,
  shouldIncludeNode: (layerId: Id, role: ThreeDLayerRole) => boolean,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>> | undefined,
  excludeBase: boolean,
): ProjectDocument {
  const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = {
    ...documentModel.layers,
  }
  for (const [id, layer] of Object.entries(documentModel.layers)) {
    if (!layer.visible) continue
    const cfg = resolveEffectiveLayerRoleConfig(documentModel, id, layerRoles, excludeBase)
    if (layer.kind === 'group') {
      // Keep parent groups visible unless explicitly excluded or detached as a whole part when not needed
      if (cfg.role === 'exclude') {
        nextLayers[id] = { ...layer, visible: false }
      }
      continue
    }
    if (!shouldIncludeNode(id, cfg.role)) {
      nextLayers[id] = { ...layer, visible: false }
    }
  }
  return { ...documentModel, layers: nextLayers }
}

function clipSurfaceDetailsToBodyAlpha(
  bodyPixels: Uint8ClampedArray,
  mergedPixels: Uint8ClampedArray,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(mergedPixels.length)
  for (let i = 0; i < bodyPixels.length; i += 4) {
    const bodyA = bodyPixels[i + 3] ?? 0
    if (bodyA === 0) continue
    out[i] = mergedPixels[i] ?? 0
    out[i + 1] = mergedPixels[i + 1] ?? 0
    out[i + 2] = mergedPixels[i + 2] ?? 0
    out[i + 3] = bodyA
  }
  return out
}

export function buildDocument3DModel(
  documentModel: ProjectDocument,
  frameId: Id = documentModel.activeFrameId,
  options: ThreeGenerationOptions = projectSettingsToGenerationOptions(DEFAULT_3D_SETTINGS),
  compositeOverride?: Uint8ClampedArray,
): THREE.Group {
  const { width, height } = documentModel.canvas
  const maxDim = Math.max(1, width, height)
  const voxelSize = 4.0 / maxDim
  const depthMultiplier = Math.max(0.1, options.extrusionDepth)
  const depthScale = depthMultiplier / DEFAULT_3D_SETTINGS.extrusionDepth
  const generator: ThreeDGeneratorKind = options.generator ?? options.mode
  const excludeBase = Boolean(options.excludePaperBackground) && documentModel.rootLayerIds.length > 1
  const layerRoles = options.layerRoles
  const hasLayerRoles = layerRoles !== undefined && Object.keys(layerRoles).length > 0

  if (generator === 'layered' && !hasLayerRoles) {
    const layers = extractVisibleLayersFor3D(documentModel, frameId, {
      excludePaperBackground: Boolean(options.excludePaperBackground),
    })
    if (layers.length > 0) {
      const baseDepth = computePerceptualBaseDepth(voxelSize)
      const layerDepthZ = Math.max(voxelSize * 1.4, baseDepth * 0.48) * depthScale
      const spacing =
        Math.max(0.08, options.layerSpacing ?? DEFAULT_3D_SETTINGS.layerSpacing) *
        Math.max(voxelSize * 3.2, 0.36)
      const totalSpan = (layers.length - 1) * (layerDepthZ + spacing)
      const specs: BuiltLayerSpec[] = layers.map((layer, idx) => ({
        name: layer.name.trim() || `Layer ${idx + 1}`,
        pixels: layer.pixels,
        zCenter: -totalSpan / 2 + idx * (layerDepthZ + spacing),
        depthZ: layerDepthZ,
        depthScale,
        generator: 'layered',
        isVoxelGrid: false,
      }))
      return buildGroupFromSpecs(specs, width, height, options)
    }
  }

  if (hasLayerRoles) {
    const baseDepth = computePerceptualBaseDepth(voxelSize)
    const partZUnit = Math.max(voxelSize * 4, 0.55)
    const specs: BuiltLayerSpec[] = []

    // 1. Collect explicit 'part' nodes (root-to-child traversal stops at group 'part' roots so a folder becomes 1 part)
    const partNodeIds: { readonly id: Id; readonly isGroup: boolean; readonly cfg: Layer3DRoleConfig }[] = []
    const collectPartNodes = (ids: readonly Id[]) => {
      for (const id of ids) {
        const node = documentModel.layers[id]
        if (node === undefined || !isLayerEffectivelyVisible(documentModel, id) || node.opacity <= 0) continue
        const cfg = resolveEffectiveLayerRoleConfig(documentModel, id, layerRoles, excludeBase)
        if (cfg.role === 'exclude') continue
        const explicit = layerRoles[id]
        if (explicit?.role === 'part') {
          partNodeIds.push({ id, isGroup: node.kind === 'group', cfg: explicit })
          continue
        }
        if (node.kind === 'group') {
          collectPartNodes(node.children)
        }
      }
    }
    collectPartNodes(documentModel.rootLayerIds)

    if (generator === 'layered') {
      const layers = extractVisibleLayersFor3D(documentModel, frameId, {
        excludePaperBackground: excludeBase,
        layerRoles,
      })
      const baseSlices: { name: string; pixels: Uint8ClampedArray; zOffset: number; partScale: number }[] = []
      const emittedGroups = new Set<Id>()

      // Emit grouped 'part' containers cleanly in order when present, plus non-part layered slices
      for (const part of partNodeIds) {
        if (part.isGroup) emittedGroups.add(part.id)
      }

      for (const layer of layers) {
        const cfg = resolveEffectiveLayerRoleConfig(documentModel, layer.layerId, layerRoles, excludeBase)
        if (cfg.role === 'surface-detail' && baseSlices.length > 0) {
          // Composite surface-detail onto the preceding body slice strictly within its alpha
          const target = baseSlices[baseSlices.length - 1]!
          const clipped = clipSurfaceDetailsToBodyAlpha(target.pixels, layer.pixels)
          for (let i = 0; i < target.pixels.length; i += 4) {
            if ((clipped[i + 3] ?? 0) > 0) {
              target.pixels[i] = clipped[i]!
              target.pixels[i + 1] = clipped[i + 1]!
              target.pixels[i + 2] = clipped[i + 2]!
            }
          }
          continue
        }
        if (cfg.role === 'part') {
          const parentId = documentModel.layers[layer.layerId]?.parentId
          if (parentId !== null && parentId !== undefined && emittedGroups.has(parentId)) {
            continue
          }
        }
        baseSlices.push({
          name: layer.name.trim() || 'Layer',
          pixels: layer.pixels,
          zOffset: cfg.role === 'part' ? (cfg.zOffset ?? 0) : 0,
          partScale: cfg.role === 'part' ? (cfg.depthScale ?? 1) : 1,
        })
      }

      for (const part of partNodeIds) {
        if (!part.isGroup) continue
        const isoGroup = buildIsolatedGroupDoc(documentModel, part.id, layerRoles, excludeBase)
        if (!isoGroup) continue
        const px = compositeDocument(isoGroup, frameId)
        if (!hasVisiblePixelInBuffer(px, 1)) continue
        baseSlices.push({
          name: documentModel.layers[part.id]?.name.trim() || 'Part',
          pixels: px,
          zOffset: part.cfg.zOffset ?? 0,
          partScale: part.cfg.depthScale ?? 1,
        })
      }

      if (baseSlices.length > 0) {
        const layerDepthZ = Math.max(voxelSize * 1.4, baseDepth * 0.48) * depthScale
        const spacing =
          Math.max(0.08, options.layerSpacing ?? DEFAULT_3D_SETTINGS.layerSpacing) *
          Math.max(voxelSize * 3.2, 0.36)
        const totalSpan = (baseSlices.length - 1) * (layerDepthZ + spacing)
        baseSlices.forEach((slice, idx) => {
          specs.push({
            name: slice.name,
            pixels: slice.pixels,
            zCenter: -totalSpan / 2 + idx * (layerDepthZ + spacing) + slice.zOffset * partZUnit,
            depthZ: layerDepthZ * slice.partScale,
            depthScale: depthScale * slice.partScale,
            generator: 'layered',
            isVoxelGrid: false,
          })
        })
        return buildGroupFromSpecs(specs, width, height, options)
      }
    } else {
      // Unified main body ('inherit' + clipped 'surface-detail') + independent 'part' sub-meshes
      const inheritDoc = buildFilteredVisibilityDoc(
        documentModel,
        (_id, role) => role === 'inherit',
        layerRoles,
        excludeBase,
      )
      const inheritPixels = compositeDocument(inheritDoc, frameId)
      const hasBody = hasVisiblePixelInBuffer(inheritPixels, options.alphaThreshold ?? 1)

      let hasSurfaceDetail = false
      for (const id of Object.keys(documentModel.layers)) {
        const layer = documentModel.layers[id]
        if (layer === undefined || layer.kind === 'group' || !isLayerEffectivelyVisible(documentModel, id)) {
          continue
        }
        if (resolveEffectiveLayerRoleConfig(documentModel, id, layerRoles, excludeBase).role === 'surface-detail') {
          hasSurfaceDetail = true
          break
        }
      }

      if (hasBody) {
        let finalBodyPixels = inheritPixels
        if (hasSurfaceDetail) {
          const combinedDoc = buildFilteredVisibilityDoc(
            documentModel,
            (_id, role) => role === 'inherit' || role === 'surface-detail',
            layerRoles,
            excludeBase,
          )
          const merged = compositeDocument(combinedDoc, frameId)
          finalBodyPixels = clipSurfaceDetailsToBodyAlpha(inheritPixels, merged)
        }
        const depthZ =
          generator === 'voxels'
            ? Math.max(voxelSize * 2.1, baseDepth * 0.92) * depthScale
            : baseDepth * depthScale
        specs.push({
          name: 'PxlbMainBody',
          pixels: finalBodyPixels,
          zCenter: 0,
          depthZ,
          depthScale,
          generator,
          isVoxelGrid: generator === 'voxels',
        })
      }

      for (const part of partNodeIds) {
        const iso = part.isGroup
          ? buildIsolatedGroupDoc(documentModel, part.id, layerRoles, excludeBase)
          : buildIsolatedSingleLayerDoc(documentModel, part.id, layerRoles, excludeBase)
        if (!iso) continue
        const px = compositeDocument(iso, frameId)
        if (!hasVisiblePixelInBuffer(px, options.alphaThreshold ?? 1)) continue
        const pScale = part.cfg.depthScale ?? 1
        const partDepthScale = depthScale * pScale
        const partDepthZ =
          generator === 'voxels'
            ? Math.max(voxelSize * 2.1, baseDepth * 0.92) * partDepthScale
            : baseDepth * partDepthScale
        specs.push({
          name: documentModel.layers[part.id]?.name.trim() || 'Part',
          pixels: px,
          zCenter: (part.cfg.zOffset ?? 0) * partZUnit,
          depthZ: partDepthZ,
          depthScale: partDepthScale,
          generator,
          isVoxelGrid: generator === 'voxels',
        })
      }

      if (specs.length > 0) {
        return buildGroupFromSpecs(specs, width, height, options)
      }
    }
  }

  let pixels =
    excludeBase
      ? undefined
      : compositeOverride
  if (pixels === undefined) {
    if (excludeBase) {
      const baseId = documentModel.rootLayerIds[0]!
      const nextLayers = { ...documentModel.layers }
      const baseLayer = nextLayers[baseId]
      if (baseLayer !== undefined) {
        nextLayers[baseId] = { ...baseLayer, visible: false }
      }
      pixels = compositeDocument({ ...documentModel, layers: nextLayers }, frameId)
    } else {
      pixels = compositeDocument(documentModel, frameId)
    }
  }

  return buildPixelArt3DModel(pixels, width, height, options)
}

export function inspectModelGeometryStats(
  group: THREE.Object3D,
  pixels?: Uint8ClampedArray,
  alphaThreshold = 1,
): ThreeGeometryStats {
  let meshCount = 0
  let vertexCount = 0
  let triangleCount = 0

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshCount += 1
      const geom = obj.geometry
      const posAttr = geom.getAttribute('position')
      if (posAttr) {
        vertexCount += posAttr.count
      }
      const index = geom.getIndex()
      if (index) {
        triangleCount += Math.floor(index.count / 3)
      } else if (posAttr) {
        triangleCount += Math.floor(posAttr.count / 3)
      }
    }
  })

  let solidPixelCount = 0
  const distinct = new Set<number>()
  if (pixels !== undefined) {
    for (let i = 0; i + 3 < pixels.length; i += 4) {
      const a = pixels[i + 3] ?? 0
      if (a < alphaThreshold) continue
      solidPixelCount += 1
      distinct.add(
        ((pixels[i] ?? 0) << 16) | ((pixels[i + 1] ?? 0) << 8) | (pixels[i + 2] ?? 0),
      )
    }
  }

  return {
    meshCount,
    vertexCount,
    triangleCount,
    solidPixelCount,
    distinctColorCount: distinct.size,
  }
}

export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) geometries.add(obj.geometry)
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) materials.add(m)
      } else if (obj.material) {
        materials.add(obj.material)
      }
    }
  })

  for (const geom of geometries) {
    geom.dispose()
  }
  for (const mat of materials) {
    const std = mat as THREE.MeshStandardMaterial
    std.map?.dispose()
    std.normalMap?.dispose()
    std.roughnessMap?.dispose()
    std.metalnessMap?.dispose()
    mat.dispose()
  }
}

export function projectSettingsToGenerationOptions(
  settings: Project3DSettings | undefined,
  extra?: { readonly exportQuality?: boolean; readonly wireframe?: boolean },
): ThreeGenerationOptions {
  const s = settings ?? DEFAULT_3D_SETTINGS
  const bevelSettings = s.bevelSettings ?? normalizeBevelSettings(undefined, s.bevel)
  const generator = resolveEffectiveGenerator(s)
  const layerRoles = normalizeLayerRoles(s.layerRoles)
  return {
    mode: s.mode,
    generator,
    extrusionDepth: s.extrusionDepth,
    layerSpacing: s.layerSpacing,
    bevel: s.bevel && bevelSettings.enabled,
    bevelSettings,
    exportQuality: Boolean(extra?.exportQuality),
    finish: s.finish,
    roughness: s.roughness,
    metalness: s.metalness,
    wireframe: Boolean(extra?.wireframe),
    excludePaperBackground: s.excludePaperBackground ?? false,
    inflateCurve: s.inflateCurve ?? 'sphere',
    inflateBothSides: s.inflateBothSides !== false,
    inflateSmoothness: s.inflateSmoothness ?? 0.35,
    latheSegments: s.latheSegments ?? 24,
    latheAxisX: s.latheAxisX ?? null,
    backFaceMode: s.backFaceMode ?? 'mirror',
    ...(layerRoles !== undefined ? { layerRoles } : {}),
  }
}
