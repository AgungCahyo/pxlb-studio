import * as THREE from 'three'
import type { ProjectDocument } from '@pxlb/document'
import { meshVoxelModelGreedy, reconstructVolumetricProject } from '@pxlb/volumetric'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  buildThreeGroupFromDualPass,
  disposeVolumetricThreeGroup,
} from '../volumetric/volumetricMeshAdapter'

export async function exportGroupToGlb(
  modelGroup: THREE.Group,
  animations?: readonly THREE.AnimationClip[],
): Promise<Blob> {
  const scene = new THREE.Scene()
  scene.name = 'Pxlb3DScene'
  scene.add(modelGroup)

  const exporter = new GLTFExporter()
  return new Promise<Blob>((resolve, reject) => {
    exporter.parse(
      scene,
      (gltf) => {
        if (gltf instanceof ArrayBuffer) {
          resolve(new Blob([gltf], { type: 'model/gltf-binary' }))
        } else {
          const jsonString = JSON.stringify(gltf, null, 2)
          resolve(new Blob([jsonString], { type: 'model/gltf+json' }))
        }
      },
      (error) => {
        reject(error)
      },
      {
        binary: true,
        ...(animations && animations.length > 0 ? { animations: [...animations] } : {}),
      },
    )
  })
}

export async function exportVolumetricDocumentToGlb(
  documentModel: ProjectDocument,
  options: { readonly roughness?: number; readonly metalness?: number } = {},
): Promise<Blob> {
  const vol = documentModel.volumetric
  if (!vol) {
    throw new Error('Document does not contain volumetric data')
  }
  const effectiveVol =
    vol.voxelModel !== null && vol.sync.status !== '2d-ahead'
      ? vol
      : !vol.sync.hasManual3DEdits
        ? reconstructVolumetricProject(vol, { palette: documentModel.palette })
        : vol

  const voxelModel = effectiveVol.voxelModel
  const hasVoxels =
    voxelModel !== null &&
    Object.values(voxelModel.chunks).some((chunk) => chunk.nonEmptyCount > 0)
  if (!voxelModel || !hasVoxels) {
    throw new Error('Paint one or more orthographic views before exporting a 3D GLB model.')
  }

  const maxDim = Math.max(
    effectiveVol.dimensions.width,
    effectiveVol.dimensions.height,
    effectiveVol.dimensions.depth,
    1,
  )
  const meshResult = meshVoxelModelGreedy(voxelModel, {
    voxelScale: 4 / maxDim,
    colorMode: 'vertex',
    pivotMode: 'center',
  })
  const exportGroup = buildThreeGroupFromDualPass(meshResult, {
    roughness: options.roughness ?? 0.65,
    metalness: options.metalness ?? 0.05,
    wireframe: false,
  })
  try {
    return await exportGroupToGlb(exportGroup)
  } finally {
    disposeVolumetricThreeGroup(exportGroup)
  }
}
