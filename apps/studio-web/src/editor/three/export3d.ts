import * as THREE from 'three'
import type { Id, ProjectDocument } from '@pxlb/document'
import { meshVoxelModelGreedy, reconstructVolumetricProject } from '@pxlb/volumetric'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  buildDocument3DModel,
  buildPixelArt3DModel,
  disposeObject3D,
  type ThreeGenerationOptions,
} from './geometryBuilder'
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

export async function exportSceneToGlb(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options?: ThreeGenerationOptions,
): Promise<Blob> {
  const group = buildPixelArt3DModel(pixels, width, height, options)
  try {
    return await exportGroupToGlb(group)
  } finally {
    disposeObject3D(group)
  }
}

export async function exportDocumentToGlb(
  documentModel: ProjectDocument,
  frameId: Id = documentModel.activeFrameId,
  options?: ThreeGenerationOptions,
): Promise<Blob> {
  const group = buildDocument3DModel(documentModel, frameId, options)
  try {
    return await exportGroupToGlb(group)
  } finally {
    disposeObject3D(group)
  }
}

export async function exportAnimatedDocumentToGlb(
  documentModel: ProjectDocument,
  options?: ThreeGenerationOptions,
): Promise<Blob> {
  const rootGroup = new THREE.Group()
  rootGroup.name = 'PxlbAnimatedRoot'

  const frames = documentModel.frames
  if (frames.length === 0) {
    return exportGroupToGlb(rootGroup)
  }

  const times: number[] = []
  let cursor = 0
  for (let i = 0; i < frames.length; i += 1) {
    times.push(cursor)
    const durationSec = Math.max(0.01, (frames[i]!.durationMs || 100) / 1000)
    cursor += durationSec
  }
  times.push(cursor)

  const tracks: THREE.KeyframeTrack[] = []
  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i]!
    const frameGroup = buildDocument3DModel(documentModel, frame.id, options)
    frameGroup.name = `PxlbFrame_${i}`
    rootGroup.add(frameGroup)

    const values: number[] = []
    for (let k = 0; k < times.length; k += 1) {
      const activeIndex = k < frames.length ? k : frames.length - 1
      const visible = activeIndex === i ? 1 : 0
      values.push(visible, visible, visible)
    }
    tracks.push(
      new THREE.VectorKeyframeTrack(
        `PxlbFrame_${i}.scale`,
        times,
        values,
        THREE.InterpolateDiscrete,
      ),
    )
  }

  const clip = new THREE.AnimationClip('PxlbFrameAnimation', cursor, tracks)
  try {
    return await exportGroupToGlb(rootGroup, [clip])
  } finally {
    disposeObject3D(rootGroup)
  }
}

