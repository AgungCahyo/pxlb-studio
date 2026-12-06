import type { VolumetricDimensions, VolumetricVoxelModel } from '@pxlb/document'
import { MutableVoxelVolume, readVoxelFromModel } from '../voxel/voxelVolume'
import {
  MeshPassBuilder,
  collectPaletteTextureIfNeeded,
  finalizeDualPassResult,
  getOriginOffsets,
  resolveVisibleFaceKey,
  type MeshAxisDirection,
} from './meshBuilder'
import type {
  ChunkedMeshResult,
  DualPassMeshResult,
  PaletteTextureData,
  VolumetricMeshOptions,
} from './types'

interface VoxelRegionSampler {
  readonly modelDimensions: VolumetricDimensions
  readonly startX: number
  readonly endX: number
  readonly startY: number
  readonly endY: number
  readonly startZ: number
  readonly endZ: number
  readRgba(vx: number, vy: number, vz: number): readonly [number, number, number, number]
}

interface AxisSliceSpec {
  readonly dir: MeshAxisDirection
  readonly dx: number
  readonly dy: number
  readonly dz: number
  readonly sStart: number
  readonly sEnd: number
  readonly uStart: number
  readonly uEnd: number
  readonly vStart: number
  readonly vEnd: number
  readonly slicePlaneOffset: number
  toVoxel(s: number, u: number, v: number): readonly [number, number, number]
}

function createSliceSpecs(sampler: VoxelRegionSampler): readonly AxisSliceSpec[] {
  return [
    {
      dir: '+Z',
      dx: 0,
      dy: 0,
      dz: 1,
      sStart: sampler.startZ,
      sEnd: sampler.endZ,
      uStart: sampler.startX,
      uEnd: sampler.endX,
      vStart: sampler.startY,
      vEnd: sampler.endY,
      slicePlaneOffset: 1,
      toVoxel: (s, u, v) => [u, v, s],
    },
    {
      dir: '-Z',
      dx: 0,
      dy: 0,
      dz: -1,
      sStart: sampler.startZ,
      sEnd: sampler.endZ,
      uStart: sampler.startX,
      uEnd: sampler.endX,
      vStart: sampler.startY,
      vEnd: sampler.endY,
      slicePlaneOffset: 0,
      toVoxel: (s, u, v) => [u, v, s],
    },
    {
      dir: '+X',
      dx: 1,
      dy: 0,
      dz: 0,
      sStart: sampler.startX,
      sEnd: sampler.endX,
      uStart: sampler.startZ,
      uEnd: sampler.endZ,
      vStart: sampler.startY,
      vEnd: sampler.endY,
      slicePlaneOffset: 1,
      toVoxel: (s, u, v) => [s, v, u],
    },
    {
      dir: '-X',
      dx: -1,
      dy: 0,
      dz: 0,
      sStart: sampler.startX,
      sEnd: sampler.endX,
      uStart: sampler.startZ,
      uEnd: sampler.endZ,
      vStart: sampler.startY,
      vEnd: sampler.endY,
      slicePlaneOffset: 0,
      toVoxel: (s, u, v) => [s, v, u],
    },
    {
      dir: '+Y',
      dx: 0,
      dy: 1,
      dz: 0,
      sStart: sampler.startY,
      sEnd: sampler.endY,
      uStart: sampler.startX,
      uEnd: sampler.endX,
      vStart: sampler.startZ,
      vEnd: sampler.endZ,
      slicePlaneOffset: 1,
      toVoxel: (s, u, v) => [u, s, v],
    },
    {
      dir: '-Y',
      dx: 0,
      dy: -1,
      dz: 0,
      sStart: sampler.startY,
      sEnd: sampler.endY,
      uStart: sampler.startX,
      uEnd: sampler.endX,
      vStart: sampler.startZ,
      vEnd: sampler.endZ,
      slicePlaneOffset: 0,
      toVoxel: (s, u, v) => [u, s, v],
    },
  ]
}

interface MergedSliceQuad {
  readonly dir: MeshAxisDirection
  readonly u0: number
  readonly v0: number
  readonly u1: number
  readonly v1: number
  readonly sliceCoord: number
  readonly key: number
  readonly isTranslucent: boolean
}

function greedyMeshSampler(
  sampler: VoxelRegionSampler,
  options: VolumetricMeshOptions,
): DualPassMeshResult {
  const voxelScale = options.voxelScale ?? 1
  const colorMode = options.colorMode ?? 'vertex'
  const pivotMode = options.pivotMode ?? 'center'
  const [originX, originY, originZ] = getOriginOffsets(
    sampler.modelDimensions,
    voxelScale,
    pivotMode,
  )

  const specs = createSliceSpecs(sampler)
  const visibleColorKeys = new Set<number>()
  const quads: MergedSliceQuad[] = []

  for (const spec of specs) {
    const uSpan = spec.uEnd - spec.uStart
    const vSpan = spec.vEnd - spec.vStart
    if (uSpan <= 0 || vSpan <= 0 || spec.sEnd <= spec.sStart) continue

    const opaqueMask = new Uint32Array(uSpan * vSpan)
    const transMask = new Uint32Array(uSpan * vSpan)

    for (let s = spec.sStart; s < spec.sEnd; s += 1) {
      opaqueMask.fill(0)
      transMask.fill(0)
      let anyOpaque = false
      let anyTrans = false

      // Pass 1: Build 2D visibility masks for this slice
      for (let lv = 0; lv < vSpan; lv += 1) {
        const v = spec.vStart + lv
        const rowOff = lv * uSpan
        for (let lu = 0; lu < uSpan; lu += 1) {
          const u = spec.uStart + lu
          const [vx, vy, vz] = spec.toVoxel(s, u, v)
          const [aR, aG, aB, aA] = sampler.readRgba(vx, vy, vz)
          if (aA <= 0) continue

          const [bR, bG, bB, bA] = sampler.readRgba(vx + spec.dx, vy + spec.dy, vz + spec.dz)
          const vis = resolveVisibleFaceKey(aR, aG, aB, aA, bR, bG, bB, bA)
          if (!vis) continue

          visibleColorKeys.add(vis.key)
          if (vis.isTranslucent) {
            transMask[rowOff + lu] = vis.key
            anyTrans = true
          } else {
            opaqueMask[rowOff + lu] = vis.key
            anyOpaque = true
          }
        }
      }

      const sliceCoord = s + spec.slicePlaneOffset

      // Pass 2: Greedy rectangular merge for opaque faces, then translucent faces
      const drainMask = (mask: Uint32Array, isTranslucent: boolean) => {
        for (let lv = 0; lv < vSpan; lv += 1) {
          const rowOff = lv * uSpan
          for (let lu = 0; lu < uSpan; ) {
            const key = mask[rowOff + lu]!
            if (key === 0) {
              lu += 1
              continue
            }

            let w = 1
            while (lu + w < uSpan && mask[rowOff + lu + w] === key) {
              w += 1
            }

            let h = 1
            outer: while (lv + h < vSpan) {
              const nextRow = (lv + h) * uSpan
              for (let k = 0; k < w; k += 1) {
                if (mask[nextRow + lu + k] !== key) break outer
              }
              h += 1
            }

            // Clear consumed rectangle
            for (let dy = 0; dy < h; dy += 1) {
              const clearRow = (lv + dy) * uSpan
              for (let dx = 0; dx < w; dx += 1) {
                mask[clearRow + lu + dx] = 0
              }
            }

            const u0 = spec.uStart + lu
            const v0 = spec.vStart + lv
            quads.push({
              dir: spec.dir,
              u0,
              v0,
              u1: u0 + w,
              v1: v0 + h,
              sliceCoord,
              key,
              isTranslucent,
            })

            lu += w
          }
        }
      }

      if (anyOpaque) drainMask(opaqueMask, false)
      if (anyTrans) drainMask(transMask, true)
    }
  }

  const paletteTexture = collectPaletteTextureIfNeeded(visibleColorKeys, options)
  const opaqueBuilder = new MeshPassBuilder(false)
  const translucentBuilder = new MeshPassBuilder(true)

  for (const q of quads) {
    const target = q.isTranslucent ? translucentBuilder : opaqueBuilder
    target.emitQuad(
      q.dir,
      q.u0,
      q.v0,
      q.u1,
      q.v1,
      q.sliceCoord,
      originX,
      originY,
      originZ,
      voxelScale,
      q.key,
      colorMode,
      paletteTexture,
    )
  }

  return finalizeDualPassResult(
    opaqueBuilder,
    translucentBuilder,
    paletteTexture,
    visibleColorKeys.size,
  )
}

/**
 * True 2D-slice 3D greedy mesher over a MutableVoxelVolume.
 */
export function meshVoxelVolumeGreedy(
  volume: MutableVoxelVolume,
  options: VolumetricMeshOptions = {},
): DualPassMeshResult {
  const { width: W, height: H, depth: D, rgba, origins } = volume
  const sampler: VoxelRegionSampler = {
    modelDimensions: volume.dimensions,
    startX: 0,
    endX: W,
    startY: 0,
    endY: H,
    startZ: 0,
    endZ: D,
    readRgba(vx, vy, vz) {
      if (vx < 0 || vx >= W || vy < 0 || vy >= H || vz < 0 || vz >= D) {
        return [0, 0, 0, 0]
      }
      const idx = vy * D * W + vz * W + vx
      if ((origins[idx] ?? 0) === 0) return [0, 0, 0, 0]
      const off = idx * 4
      return [rgba[off] ?? 0, rgba[off + 1] ?? 0, rgba[off + 2] ?? 0, rgba[off + 3] ?? 0]
    },
  }
  return greedyMeshSampler(sampler, options)
}

function createModelVoxelReader(model: VolumetricVoxelModel) {
  return (vx: number, vy: number, vz: number): readonly [number, number, number, number] => {
    const v = readVoxelFromModel(model, vx, vy, vz)
    if (!v) return [0, 0, 0, 0]
    return [v.r, v.g, v.b, v.a]
  }
}

/**
 * Greedy meshes a single 16^3 chunk inside a VolumetricVoxelModel while checking
 * 1-voxel neighbors across chunk borders so adjacent opaque chunks cull internal faces cleanly.
 */
export function meshVoxelModelChunkGreedy(
  model: VolumetricVoxelModel,
  chunkKey: string,
  options: VolumetricMeshOptions = {},
): DualPassMeshResult {
  const chunk = model.chunks[chunkKey]
  if (!chunk || chunk.nonEmptyCount === 0) {
    return {
      opaque: null,
      translucent: null,
      paletteTexture: null,
      stats: {
        opaqueQuadCount: 0,
        opaqueTriangleCount: 0,
        translucentQuadCount: 0,
        translucentTriangleCount: 0,
        totalQuadCount: 0,
        totalTriangleCount: 0,
        uniqueColorCount: 0,
      },
    }
  }

  const { chunkSize, dimensions } = model
  const startX = chunk.cx * chunkSize
  const startY = chunk.cy * chunkSize
  const startZ = chunk.cz * chunkSize
  const readRgba = createModelVoxelReader(model)

  const sampler: VoxelRegionSampler = {
    modelDimensions: dimensions,
    startX,
    endX: Math.min(dimensions.width, startX + chunkSize),
    startY,
    endY: Math.min(dimensions.height, startY + chunkSize),
    startZ,
    endZ: Math.min(dimensions.depth, startZ + chunkSize),
    readRgba,
  }
  return greedyMeshSampler(sampler, options)
}

/**
 * Greedy meshes an entire VolumetricVoxelModel as a single merged dual-pass mesh.
 */
export function meshVoxelModelGreedy(
  model: VolumetricVoxelModel,
  options: VolumetricMeshOptions = {},
): DualPassMeshResult {
  const volume = MutableVoxelVolume.fromVoxelModel(model)
  return meshVoxelVolumeGreedy(volume, options)
}

/**
 * Collects all unique voxel RGBA colors across a VolumetricVoxelModel (useful for building a
 * shared palette texture across chunked viewport updates).
 */
export function collectModelColorKeys(model: VolumetricVoxelModel): Set<number> {
  const keys = new Set<number>()
  for (const chunk of Object.values(model.chunks)) {
    if (chunk.uniformVoxel !== null) {
      const uv = chunk.uniformVoxel
      if (uv.a > 0) {
        keys.add(((uv.r << 24) | (uv.g << 16) | (uv.b << 8) | uv.a) >>> 0)
      }
      continue
    }
    if (!chunk.rgbaBytes) continue
    const bytes = chunk.rgbaBytes.toUint8Array()
    for (let off = 0; off < bytes.length; off += 4) {
      const a = bytes[off + 3] ?? 0
      if (a > 0) {
        keys.add(
          (((bytes[off] ?? 0) << 24) |
            ((bytes[off + 1] ?? 0) << 16) |
            ((bytes[off + 2] ?? 0) << 8) |
            a) >>>
            0,
        )
      }
    }
  }
  return keys
}

/**
 * Greedy meshes every non-empty chunk in a VolumetricVoxelModel independently, sharing one
 * palette swatch texture when `colorMode === 'palette-texture'` and culling cross-chunk seams.
 */
export function meshVoxelModelChunksGreedy(
  model: VolumetricVoxelModel,
  options: VolumetricMeshOptions = {},
): ChunkedMeshResult {
  let sharedPalette: PaletteTextureData | null = null
  if (options.colorMode === 'palette-texture') {
    const allKeys = collectModelColorKeys(model)
    sharedPalette = options.sharedPaletteTexture ?? null
    if (!sharedPalette) {
      // Lazily build once using collectPaletteTextureIfNeeded helper path
      sharedPalette = collectPaletteTextureIfNeeded(allKeys, options)
    }
  }

  const chunkOptions: VolumetricMeshOptions = {
    ...options,
    ...(sharedPalette ? { sharedPaletteTexture: sharedPalette } : {}),
  }

  const chunks = new Map<string, DualPassMeshResult>()
  let totalQuadCount = 0
  let totalTriangleCount = 0

  for (const chunkKey of Object.keys(model.chunks)) {
    const res = meshVoxelModelChunkGreedy(model, chunkKey, chunkOptions)
    chunks.set(chunkKey, res)
    totalQuadCount += res.stats.totalQuadCount
    totalTriangleCount += res.stats.totalTriangleCount
  }

  return {
    chunks,
    paletteTexture: sharedPalette,
    totalQuadCount,
    totalTriangleCount,
  }
}
