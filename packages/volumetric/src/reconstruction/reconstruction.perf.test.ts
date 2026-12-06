import { describe, expect, it } from 'vitest'
import { createPixelBufferFromBytes, type VolumetricDimensions } from '@pxlb/document'
import {
  createDefaultVolumetricProjectData,
  updateVolumetricFaceBuffer,
} from '../document/volumetricDocument'
import { reconstructVolumetricProject } from './reconstructVolume'

function createFilledFaceRgba(width: number, height: number, inset = 1): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4)
  for (let y = inset; y < height - inset; y += 1) {
    for (let x = inset; x < width - inset; x += 1) {
      const off = (y * width + x) * 4
      out[off] = (x * 7) & 0xff
      out[off + 1] = (y * 11) & 0xff
      out[off + 2] = 180
      out[off + 3] = 255
    }
  }
  return out
}

describe('Phase 3 reconstruction performance benchmark (16^3 .. 128^3)', () => {
  const sizes = [16, 32, 64, 128] as const

  it('benchmarks deterministic 6-axis reconstruction across 16^3, 32^3, 64^3, and 128^3', () => {
    const report: Array<{
      readonly size: string
      readonly voxels: number
      readonly elapsedMs: number
      readonly chunks: number
    }> = []

    for (const n of sizes) {
      const dims: VolumetricDimensions = { width: n, height: n, depth: n }
      let vol = createDefaultVolumetricProjectData({
        dimensions: dims,
        colorMode: 'rgba8',
        reconstruction: {
          algorithm: 'visual-hull',
          interiorFill: 'hollow',
        },
      })
      const px = createFilledFaceRgba(n, n, 1)
      vol = updateVolumetricFaceBuffer(vol, 'front', createPixelBufferFromBytes('rgba8', n, n, px))
      vol = updateVolumetricFaceBuffer(vol, 'right', createPixelBufferFromBytes('rgba8', n, n, px))
      vol = updateVolumetricFaceBuffer(vol, 'top', createPixelBufferFromBytes('rgba8', n, n, px))

      const t0 = performance.now()
      const reconstructed = reconstructVolumetricProject(vol)
      const elapsedMs = performance.now() - t0
      const chunkCount = Object.keys(reconstructed.voxelModel?.chunks ?? {}).length

      report.push({
        size: `${n}^3`,
        voxels: n * n * n,
        elapsedMs: Number(elapsedMs.toFixed(2)),
        chunks: chunkCount,
      })

      expect(reconstructed.sync.status).toBe('in-sync')
      expect(chunkCount).toBeGreaterThan(0)
    }

    console.info('[benchmark] volumetric reconstruction:', JSON.stringify(report))
    // Sanity guard so CI flags catastrophic regressions while permitting CPU variance
    expect(report[3]!.elapsedMs).toBeLessThan(15000)
  })
})
