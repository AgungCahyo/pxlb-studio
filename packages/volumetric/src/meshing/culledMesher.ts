import { MutableVoxelVolume } from '../voxel/voxelVolume'
import {
  MeshPassBuilder,
  collectPaletteTextureIfNeeded,
  finalizeDualPassResult,
  getOriginOffsets,
  resolveVisibleFaceKey,
  type MeshAxisDirection,
} from './meshBuilder'
import type { DualPassMeshResult, VolumetricMeshOptions } from './types'

const CULLED_DIRS: readonly {
  readonly dir: MeshAxisDirection
  readonly dx: number
  readonly dy: number
  readonly dz: number
}[] = [
  { dir: '+Z', dx: 0, dy: 0, dz: 1 },
  { dir: '-Z', dx: 0, dy: 0, dz: -1 },
  { dir: '+X', dx: 1, dy: 0, dz: 0 },
  { dir: '-X', dx: -1, dy: 0, dz: 0 },
  { dir: '+Y', dx: 0, dy: 1, dz: 0 },
  { dir: '-Y', dx: 0, dy: -1, dz: 0 },
]

/**
 * Ordinary 6-neighbor culled-face voxel mesher (1 quad per visible voxel face, no greedy merging).
 * Used as the verified correctness & performance comparison baseline against greedy meshing.
 */
export function meshVoxelVolumeCulled(
  volume: MutableVoxelVolume,
  options: VolumetricMeshOptions = {},
): DualPassMeshResult {
  const voxelScale = options.voxelScale ?? 1
  const colorMode = options.colorMode ?? 'vertex'
  const pivotMode = options.pivotMode ?? 'center'
  const [originX, originY, originZ] = getOriginOffsets(volume.dimensions, voxelScale, pivotMode)

  const { width: W, height: H, depth: D, rgba, origins } = volume
  const visibleColorKeys = new Set<number>()

  interface PendingFace {
    readonly dir: MeshAxisDirection
    readonly u: number
    readonly v: number
    readonly slice: number
    readonly key: number
    readonly isTranslucent: boolean
  }

  const pending: PendingFace[] = []

  for (let vy = 0; vy < H; vy += 1) {
    for (let vz = 0; vz < D; vz += 1) {
      const rowBase = vy * D * W + vz * W
      for (let vx = 0; vx < W; vx += 1) {
        const idx = rowBase + vx
        if ((origins[idx] ?? 0) === 0) continue
        const off = idx * 4
        const aA = rgba[off + 3] ?? 0
        if (aA <= 0) continue
        const aR = rgba[off] ?? 0
        const aG = rgba[off + 1] ?? 0
        const aB = rgba[off + 2] ?? 0

        for (const d of CULLED_DIRS) {
          const nx = vx + d.dx
          const ny = vy + d.dy
          const nz = vz + d.dz

          let bR = 0, bG = 0, bB = 0, bA = 0
          if (nx >= 0 && nx < W && ny >= 0 && ny < H && nz >= 0 && nz < D) {
            const nIdx = ny * D * W + nz * W + nx
            if ((origins[nIdx] ?? 0) !== 0) {
              const nOff = nIdx * 4
              bR = rgba[nOff] ?? 0
              bG = rgba[nOff + 1] ?? 0
              bB = rgba[nOff + 2] ?? 0
              bA = rgba[nOff + 3] ?? 0
            }
          }

          const face = resolveVisibleFaceKey(aR, aG, aB, aA, bR, bG, bB, bA)
          if (!face) continue

          visibleColorKeys.add(face.key)
          let u = 0
          let v = 0
          let slice = 0
          if (d.dir === '+Z') {
            u = vx; v = vy; slice = vz + 1
          } else if (d.dir === '-Z') {
            u = vx; v = vy; slice = vz
          } else if (d.dir === '+X') {
            u = vz; v = vy; slice = vx + 1
          } else if (d.dir === '-X') {
            u = vz; v = vy; slice = vx
          } else if (d.dir === '+Y') {
            u = vx; v = vz; slice = vy + 1
          } else {
            u = vx; v = vz; slice = vy
          }

          pending.push({
            dir: d.dir,
            u,
            v,
            slice,
            key: face.key,
            isTranslucent: face.isTranslucent,
          })
        }
      }
    }
  }

  const paletteTexture = collectPaletteTextureIfNeeded(visibleColorKeys, options)
  const opaqueBuilder = new MeshPassBuilder(false)
  const translucentBuilder = new MeshPassBuilder(true)

  for (const f of pending) {
    const target = f.isTranslucent ? translucentBuilder : opaqueBuilder
    target.emitQuad(
      f.dir,
      f.u,
      f.v,
      f.u + 1,
      f.v + 1,
      f.slice,
      originX,
      originY,
      originZ,
      voxelScale,
      f.key,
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
