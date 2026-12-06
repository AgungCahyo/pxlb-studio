import { describe, expect, it } from 'vitest'
import { MutableVoxelVolume } from '../voxel/voxelVolume'
import { meshVoxelVolumeCulled } from './culledMesher'
import {
  meshVoxelModelChunksGreedy,
  meshVoxelModelGreedy,
  meshVoxelVolumeGreedy,
} from './greedyMesher'
import type { VolumetricMeshSnapshot } from './types'

function assertValidNormalsAndWinding(snapshot: VolumetricMeshSnapshot): void {
  const { positions, normals, indices } = snapshot
  expect(indices.length % 3).toBe(0)
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i]!
    const i1 = indices[i + 1]!
    const i2 = indices[i + 2]!

    const p0x = positions[i0 * 3]!, p0y = positions[i0 * 3 + 1]!, p0z = positions[i0 * 3 + 2]!
    const p1x = positions[i1 * 3]!, p1y = positions[i1 * 3 + 1]!, p1z = positions[i1 * 3 + 2]!
    const p2x = positions[i2 * 3]!, p2y = positions[i2 * 3 + 1]!, p2z = positions[i2 * 3 + 2]!

    const e1x = p1x - p0x, e1y = p1y - p0y, e1z = p1z - p0z
    const e2x = p2x - p0x, e2y = p2y - p0y, e2z = p2z - p0z

    const cx = e1y * e2z - e1z * e2y
    const cy = e1z * e2x - e1x * e2z
    const cz = e1x * e2y - e1y * e2x
    const areaLen = Math.hypot(cx, cy, cz)
    expect(areaLen).toBeGreaterThan(0)

    const nx = normals[i0 * 3]!
    const ny = normals[i0 * 3 + 1]!
    const nz = normals[i0 * 3 + 2]!
    expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 5)

    // Outward CCW winding: cross product aligns strictly with vertex normal
    const dot = (cx / areaLen) * nx + (cy / areaLen) * ny + (cz / areaLen) * nz
    expect(dot).toBeCloseTo(1, 5)
  }
}

describe('3D surface culling, greedy meshing, winding, and palette UVs', () => {
  it('reduces a solid 4x4x4 uniform cube to exact 6 quads (12 triangles) vs 96 culled quads', () => {
    const vol = new MutableVoxelVolume({ width: 8, height: 8, depth: 8 })
    for (let y = 2; y <= 5; y += 1) {
      for (let z = 2; z <= 5; z += 1) {
        for (let x = 2; x <= 5; x += 1) {
          vol.setVoxel(x, y, z, 200, 100, 50, 255, 'reconstructed')
        }
      }
    }

    const culled = meshVoxelVolumeCulled(vol)
    const greedy = meshVoxelVolumeGreedy(vol)

    // 4x4x4 exterior surface = 6 sides * 16 faces = 96 quads (192 triangles) when unmerged
    expect(culled.stats.opaqueQuadCount).toBe(96)
    expect(culled.stats.opaqueTriangleCount).toBe(192)

    // Greedy merges each side into 1 single quad -> exact 6 quads (12 triangles)!
    expect(greedy.stats.opaqueQuadCount).toBe(6)
    expect(greedy.stats.opaqueTriangleCount).toBe(12)
    expect(greedy.translucent).toBeNull()

    assertValidNormalsAndWinding(greedy.opaque!)
    assertValidNormalsAndWinding(culled.opaque!)
  })

  it('prevents Z-fighting by omitting translucent faces adjacent to opaque voxels', () => {
    const vol = new MutableVoxelVolume({ width: 8, height: 8, depth: 8 })
    // Solid opaque voxel at (3,3,3) adjacent to two identical translucent voxels at (4,3,3) & (4,3,4)
    vol.setVoxel(3, 3, 3, 255, 0, 0, 255, 'reconstructed')
    vol.setVoxel(4, 3, 3, 0, 180, 255, 128, 'reconstructed')
    vol.setVoxel(4, 3, 4, 0, 180, 255, 128, 'reconstructed')

    const res = meshVoxelVolumeGreedy(vol)
    // Opaque cube has all 6 faces visible (translucent neighbor does NOT hide opaque face)
    expect(res.stats.opaqueQuadCount).toBe(6)

    // Translucent 1x1x2 prism has:
    // -X face at (x=4, y=3, z=3) touching opaque (3,3,3): MUST BE CULLED (0 internal -X face at z=3!)
    // -X face at (x=4, y=3, z=4) touching empty (3,3,4): visible (1 quad)
    // +X: merged 1x2 (1 quad), +Y: merged 1x2 (1 quad), -Y: merged 1x2 (1 quad)
    // +Z at z=5 (1 quad), -Z at z=3 (1 quad) -> Total translucent quads = 6!
    expect(res.stats.translucentQuadCount).toBe(6)
    assertValidNormalsAndWinding(res.opaque!)
    assertValidNormalsAndWinding(res.translucent!)
  })

  it('generates crisp padded palette swatch textures and maps greedy quad UVs to texel centers', () => {
    const vol = new MutableVoxelVolume({ width: 8, height: 8, depth: 8 })
    for (let x = 0; x < 4; x += 1) {
      vol.setVoxel(x, 2, 2, 12, 34, 56, 255, 'reconstructed')
    }
    for (let x = 4; x < 8; x += 1) {
      vol.setVoxel(x, 2, 2, 210, 180, 40, 255, 'reconstructed')
    }

    const vertexRes = meshVoxelVolumeGreedy(vol, { colorMode: 'vertex' })
    const texRes = meshVoxelVolumeGreedy(vol, { colorMode: 'palette-texture' })

    // Palette texture mode MUST preserve identical greedy quad compression!
    expect(texRes.stats.totalQuadCount).toBe(vertexRes.stats.totalQuadCount)
    expect(texRes.paletteTexture).not.toBeNull()
    const tex = texRes.paletteTexture!
    expect(tex.colorCount).toBe(2)

    // Verify every UV coordinate samples cleanly to its exact RGBA color center inside tex.rgbaBytes
    const uvs = texRes.opaque!.uvs
    const sampledColors = new Set<string>()
    for (let i = 0; i < texRes.opaque!.vertexCount; i += 1) {
      const u = uvs[i * 2]!
      const v = uvs[i * 2 + 1]!
      const px = Math.floor(u * tex.width)
      const py = Math.floor(v * tex.height)
      const off = (py * tex.width + px) * 4
      sampledColors.add(`${tex.rgbaBytes[off]},${tex.rgbaBytes[off + 1]},${tex.rgbaBytes[off + 2]}`)
    }
    expect(sampledColors).toEqual(new Set(['12,34,56', '210,180,40']))
    assertValidNormalsAndWinding(texRes.opaque!)
  })

  it('culls cross-chunk seams across 16^3 chunk boundaries and supports grounded pivot', () => {
    const vol = new MutableVoxelVolume({ width: 32, height: 16, depth: 16 })
    // Two adjacent opaque voxels spanning chunk boundary x=15 (chunk 0,0,0) and x=16 (chunk 1,0,0)
    vol.setVoxel(15, 4, 4, 255, 255, 255, 255, 'reconstructed')
    vol.setVoxel(16, 4, 4, 255, 255, 255, 255, 'reconstructed')

    const model = vol.toVoxelModel({
      modelRevision: 1,
      sourceFaceDigestAtReconstruction: 'd',
    })

    const chunked = meshVoxelModelChunksGreedy(model, { pivotMode: 'bottom-center' })
    expect(chunked.chunks.size).toBe(2)
    // Each voxel only emits 5 faces (shared X=16 seam face culled cleanly) -> 5 + 5 = 10 quads total!
    expect(chunked.chunks.get('0,0,0')?.stats.opaqueQuadCount).toBe(5)
    expect(chunked.chunks.get('1,0,0')?.stats.opaqueQuadCount).toBe(5)
    expect(chunked.totalQuadCount).toBe(10)

    // Verify bottom-center pivot sets minY >= 0
    const wholeGrounded = meshVoxelModelGreedy(model, { pivotMode: 'bottom-center' })
    const pos = wholeGrounded.opaque!.positions
    let minY = Infinity
    for (let i = 1; i < pos.length; i += 3) {
      if (pos[i]! < minY) minY = pos[i]!
    }
    expect(minY).toBe(4) // y=4 voxel bottom sits at 4, >= 0 (vs -4 when centered)
  })
})
