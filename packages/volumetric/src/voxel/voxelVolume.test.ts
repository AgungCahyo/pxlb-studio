import { describe, expect, it } from 'vitest'
import { VOXEL_CHUNK_SIZE } from '@pxlb/document'
import {
  MutableVoxelVolume,
  readVoxelFromModel,
  writeVoxelToModel,
} from './voxelVolume'

describe('MutableVoxelVolume and 16^3 chunk adapters', () => {
  it('stores voxels across chunk boundaries and round-trips cleanly', () => {
    const dims = { width: 20, height: 18, depth: 20 }
    const vol = new MutableVoxelVolume(dims)

    // Chunk (0,0,0) edge (15,15,15) and chunk (1,1,1) start (16,16,16)
    vol.setVoxel(15, 15, 15, 255, 10, 20, 255, 'reconstructed')
    vol.setVoxel(16, 16, 16, 30, 200, 90, 128, 'manual')
    vol.setVoxel(19, 17, 19, 12, 34, 56, 255, 'filled')

    expect(vol.countNonEmpty()).toBe(3)
    expect(vol.isOccupied(15, 15, 15)).toBe(true)
    expect(vol.isOccupied(0, 0, 0)).toBe(false)

    const model = vol.toVoxelModel({
      modelRevision: 1,
      voxelScale: 0.5,
      sourceFaceDigestAtReconstruction: 'digest_1',
    })

    expect(model.chunkSize).toBe(VOXEL_CHUNK_SIZE)
    expect(Object.keys(model.chunks).sort()).toEqual(['0,0,0', '1,1,1'])
    expect(model.editedVoxelCount).toBe(1)

    expect(readVoxelFromModel(model, 15, 15, 15)).toEqual({
      r: 255,
      g: 10,
      b: 20,
      a: 255,
      origin: 'reconstructed',
    })
    expect(readVoxelFromModel(model, 16, 16, 16)).toEqual({
      r: 30,
      g: 200,
      b: 90,
      a: 128,
      origin: 'manual',
    })

    const restored = MutableVoxelVolume.fromVoxelModel(model)
    expect(restored.countNonEmpty()).toBe(3)
    expect(restored.getVoxel(19, 17, 19)).toEqual({
      r: 12,
      g: 34,
      b: 56,
      a: 255,
      origin: 'filled',
    })
  })

  it('compresses completely uniform 16^3 chunks and updates editedVoxelCount on copy-on-write', () => {
    const dims = { width: 32, height: 16, depth: 16 }
    const vol = new MutableVoxelVolume(dims)
    for (let y = 0; y < 16; y += 1) {
      for (let z = 0; z < 16; z += 1) {
        for (let x = 0; x < 16; x += 1) {
          vol.setVoxel(x, y, z, 80, 90, 100, 255, 'reconstructed')
        }
      }
    }
    const model = vol.toVoxelModel({
      modelRevision: 1,
      sourceFaceDigestAtReconstruction: 'digest_u',
    })
    const chunk0 = model.chunks['0,0,0']
    expect(chunk0?.uniformVoxel).toEqual({
      r: 80,
      g: 90,
      b: 100,
      a: 255,
      origin: 'reconstructed',
    })
    expect(chunk0?.rgbaBytes).toBeNull()
    expect(model.chunks['1,0,0']).toBeUndefined()

    // Copy-on-write single voxel manual edit in untouched chunk (1,0,0) preserves chunk (0,0,0) reference
    const edited = writeVoxelToModel(model, 17, 4, 4, {
      r: 255,
      g: 0,
      b: 0,
      a: 255,
      origin: 'manual',
    })
    expect(edited.modelRevision).toBe(2)
    expect(edited.editedVoxelCount).toBe(1)
    expect(edited.chunks['0,0,0']).toBe(chunk0) // structural sharing preserved!
    expect(readVoxelFromModel(edited, 17, 4, 4)?.r).toBe(255)

    // Erase the manual voxel -> prunes empty chunk and decrements editedVoxelCount
    const erased = writeVoxelToModel(edited, 17, 4, 4, null)
    expect(erased.editedVoxelCount).toBe(0)
    expect(erased.chunks['1,0,0']).toBeUndefined()
  })
})
