import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  MutableVoxelVolume,
  meshVoxelModelChunksGreedy,
  meshVoxelVolumeGreedy,
} from '@pxlb/volumetric'
import {
  buildThreeGroupFromChunks,
  buildThreeGroupFromDualPass,
  disposeVolumetricThreeGroup,
  paletteDataToThreeTexture,
  volumetricSnapshotToGeometry,
} from './volumetricMeshAdapter'

describe('volumetricMeshAdapter (Three.js bridge)', () => {
  it('converts dual-pass snapshots and crisp NearestFilter palette texture into Three.js meshes and disposes cleanly', () => {
    const vol = new MutableVoxelVolume({ width: 8, height: 8, depth: 8 })
    vol.setVoxel(2, 2, 2, 255, 60, 40, 255, 'reconstructed')
    vol.setVoxel(4, 2, 2, 40, 180, 255, 140, 'reconstructed')

    const meshRes = meshVoxelVolumeGreedy(vol, { colorMode: 'palette-texture' })
    const tex = paletteDataToThreeTexture(meshRes.paletteTexture)
    expect(tex).not.toBeNull()
    expect(tex?.magFilter).toBe(THREE.NearestFilter)
    expect(tex?.minFilter).toBe(THREE.NearestFilter)
    expect(tex?.generateMipmaps).toBe(false)
    expect(tex?.colorSpace).toBe(THREE.SRGBColorSpace)
    expect(tex?.flipY).toBe(false)
    tex?.dispose()

    const geom = volumetricSnapshotToGeometry(meshRes.opaque)
    expect(geom).not.toBeNull()
    expect(geom?.getAttribute('position').count).toBe(24)
    expect(geom?.getAttribute('color').itemSize).toBe(3)
    geom?.dispose()

    const group = buildThreeGroupFromDualPass(meshRes)
    expect(group.children).toHaveLength(2)
    const opMesh = group.getObjectByName('VolumetricOpaque') as THREE.Mesh
    const trMesh = group.getObjectByName('VolumetricTranslucent') as THREE.Mesh
    expect(opMesh).toBeInstanceOf(THREE.Mesh)
    expect(trMesh).toBeInstanceOf(THREE.Mesh)
    expect((trMesh.material as THREE.MeshStandardMaterial).transparent).toBe(true)

    const model = vol.toVoxelModel({
      modelRevision: 1,
      sourceFaceDigestAtReconstruction: 'd',
    })
    const chunked = meshVoxelModelChunksGreedy(model, { colorMode: 'vertex' })
    const chunkGroup = buildThreeGroupFromChunks(chunked)
    expect(chunkGroup.children.length).toBe(2)

    disposeVolumetricThreeGroup(group)
    disposeVolumetricThreeGroup(chunkGroup)
  })
})
