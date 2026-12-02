import * as THREE from 'three'
import type { ProjectDocument } from '@pxlb/document'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  buildDocument3DModel,
  buildPixelArt3DModel,
  disposeObject3D,
  type ThreeGenerationOptions,
} from './geometryBuilder'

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

export async function exportSceneToGlb(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options: ThreeGenerationOptions,
): Promise<Blob> {
  const exportOpts: ThreeGenerationOptions = { ...options, exportQuality: true, wireframe: false }
  const modelGroup = buildPixelArt3DModel(pixels, width, height, exportOpts)
  try {
    return await exportGroupToGlb(modelGroup)
  } finally {
    disposeObject3D(modelGroup)
  }
}

export async function exportDocumentToGlb(
  documentModel: ProjectDocument,
  frameId: string,
  options: ThreeGenerationOptions,
  compositeOverride?: Uint8ClampedArray,
): Promise<Blob> {
  const exportOpts: ThreeGenerationOptions = { ...options, exportQuality: true, wireframe: false }
  const modelGroup = buildDocument3DModel(documentModel, frameId, exportOpts, compositeOverride)
  try {
    return await exportGroupToGlb(modelGroup)
  } finally {
    disposeObject3D(modelGroup)
  }
}

export async function exportAnimatedDocumentToGlb(
  documentModel: ProjectDocument,
  options: ThreeGenerationOptions,
): Promise<Blob> {
  const frames = documentModel.frames
  if (frames.length <= 1) {
    return exportDocumentToGlb(documentModel, documentModel.activeFrameId, options)
  }

  const exportOpts: ThreeGenerationOptions = { ...options, exportQuality: true, wireframe: false }
  const rootGroup = new THREE.Group()
  rootGroup.name = 'PxlbAnimatedArtwork'

  try {
    const times: number[] = [0]
    let totalSec = 0
    for (let i = 0; i < frames.length; i += 1) {
      const frame = frames[i]!
      const frameGroup = buildDocument3DModel(documentModel, frame.id, exportOpts)
      frameGroup.name = `PxlbFrame_${i}`
      if (i === 0) {
        frameGroup.scale.set(1, 1, 1)
      } else {
        frameGroup.scale.set(0, 0, 0)
      }
      rootGroup.add(frameGroup)
      totalSec += Math.max(0.04, (frame.durationMs || 120) / 1000)
      times.push(totalSec)
    }

    const tracks: THREE.KeyframeTrack[] = []
    for (let i = 0; i < frames.length; i += 1) {
      const values: number[] = []
      for (let tIdx = 0; tIdx < frames.length; tIdx += 1) {
        if (tIdx === i) {
          values.push(1, 1, 1)
        } else {
          values.push(0, 0, 0)
        }
      }
      // Loop back to frame 0 cleanly at totalSec
      if (i === 0) {
        values.push(1, 1, 1)
      } else {
        values.push(0, 0, 0)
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

    const clip = new THREE.AnimationClip('PixelAnimation', totalSec, tracks)
    return await exportGroupToGlb(rootGroup, [clip])
  } finally {
    disposeObject3D(rootGroup)
  }
}
