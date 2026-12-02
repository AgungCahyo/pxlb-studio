import * as THREE from 'three'
import type { ProjectDocument } from '@pxlb/document'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  buildDocument3DModel,
  buildPixelArt3DModel,
  disposeObject3D,
  type ThreeGenerationOptions,
} from './geometryBuilder'

export async function exportGroupToGlb(modelGroup: THREE.Group): Promise<Blob> {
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
      { binary: true },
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
