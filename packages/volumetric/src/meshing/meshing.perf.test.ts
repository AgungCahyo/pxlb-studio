import { describe, expect, it } from 'vitest'
import { MutableVoxelVolume } from '../voxel/voxelVolume'
import { meshVoxelVolumeCulled } from './culledMesher'
import { meshVoxelVolumeGreedy } from './greedyMesher'

function fillBlockyCharacterProxy(size: number): MutableVoxelVolume {
  const vol = new MutableVoxelVolume({ width: size, height: size, depth: size })
  const margin = Math.max(1, Math.floor(size / 8))
  for (let y = margin; y < size - margin; y += 1) {
    const band = Math.floor((y * 4) / size)
    const r = (band * 55 + 40) & 0xff
    const g = (band * 80 + 60) & 0xff
    const b = 180
    for (let z = margin; z < size - margin; z += 1) {
      for (let x = margin; x < size - margin; x += 1) {
        vol.setVoxel(x, y, z, r, g, b, 255, 'reconstructed')
      }
    }
  }
  return vol
}

function fillWorstCaseCheckerboard(size: number): MutableVoxelVolume {
  const vol = new MutableVoxelVolume({ width: size, height: size, depth: size })
  for (let y = 0; y < size; y += 1) {
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        if (((x + y + z) & 1) === 0) {
          vol.setVoxel(x, y, z, 220, 90, 90, 255, 'reconstructed')
        }
      }
    }
  }
  return vol
}

describe('Phase 4 meshing benchmark: greedy vs culled', () => {
  it('measures greedy quad/triangle reduction and build time across 16^3 .. 128^3', () => {
    const rows: Array<{
      readonly size: string
      readonly culledTris: number
      readonly greedyTris: number
      readonly reductionPct: number
      readonly culledMs: number
      readonly greedyMs: number
    }> = []

    for (const n of [16, 32, 64, 128] as const) {
      const vol = fillBlockyCharacterProxy(n)

      const tC0 = performance.now()
      const culled = meshVoxelVolumeCulled(vol)
      const culledMs = performance.now() - tC0

      const tG0 = performance.now()
      const greedy = meshVoxelVolumeGreedy(vol)
      const greedyMs = performance.now() - tG0

      const reductionPct =
        ((culled.stats.totalTriangleCount - greedy.stats.totalTriangleCount) /
          culled.stats.totalTriangleCount) *
        100

      rows.push({
        size: `${n}^3`,
        culledTris: culled.stats.totalTriangleCount,
        greedyTris: greedy.stats.totalTriangleCount,
        reductionPct: Number(reductionPct.toFixed(2)),
        culledMs: Number(culledMs.toFixed(2)),
        greedyMs: Number(greedyMs.toFixed(2)),
      })

      expect(greedy.stats.totalTriangleCount).toBeLessThan(culled.stats.totalTriangleCount)
      expect(reductionPct).toBeGreaterThan(85)
    }

    // Worst-case 3D checkerboard (no mergeable adjacent runs): greedy must handle cleanly without overhead spikes
    const checker = fillWorstCaseCheckerboard(16)
    const checkerCulled = meshVoxelVolumeCulled(checker)
    const checkerGreedy = meshVoxelVolumeGreedy(checker)
    expect(checkerGreedy.stats.totalTriangleCount).toBe(checkerCulled.stats.totalTriangleCount)

    console.info('[benchmark] volumetric meshing (greedy vs culled):', JSON.stringify(rows))
  }, 15_000)
})
