import * as THREE from 'three'
import type { ProjectDocument } from '@pxlb/document'
import { meshVoxelModelGreedy, reconstructVolumetricProject } from '@pxlb/volumetric'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  buildThreeGroupFromDualPass,
  disposeVolumetricThreeGroup,
} from '../volumetric/volumetricMeshAdapter'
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

function hashGeometrySignature(geom: THREE.BufferGeometry): string {
  const pos = geom.getAttribute('position')
  const col = geom.getAttribute('color')
  const idx = geom.getIndex()
  const pArr = pos?.array
  const cArr = col?.array
  let h = 2166136261
  const mixArr = (arr: ArrayLike<number> | undefined) => {
    if (!arr) return
    const step = Math.max(1, Math.floor(arr.length / 256))
    h ^= arr.length
    h = Math.imul(h, 16777619)
    for (let i = 0; i < arr.length; i += step) {
      h ^= Math.round((arr[i] ?? 0) * 1e4)
      h = Math.imul(h, 16777619)
    }
  }
  mixArr(pArr)
  mixArr(cArr)
  mixArr(idx?.array)
  return `${pos?.count ?? 0}:${idx?.count ?? 0}:${col?.itemSize ?? 0}:${h >>> 0}`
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
    const sharedGeometries = new Map<string, THREE.BufferGeometry>()
    const sharedMaterials = new Map<string, THREE.Material>()

    for (let i = 0; i < frames.length; i += 1) {
      const frame = frames[i]!
      const frameGroup = buildDocument3DModel(documentModel, frame.id, exportOpts)
      frameGroup.name = `PxlbFrame_${i}`

      // Deduplicate identical part/frame BufferGeometries & materials across animation frames
      frameGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const gSig = hashGeometrySignature(obj.geometry)
          const existingGeom = sharedGeometries.get(gSig)
          if (existingGeom) {
            if (existingGeom !== obj.geometry) {
              obj.geometry.dispose()
              obj.geometry = existingGeom
            }
          } else {
            sharedGeometries.set(gSig, obj.geometry)
          }

          if (!Array.isArray(obj.material)) {
            const std = obj.material as THREE.MeshStandardMaterial
            const hasMap = std.map ? 'tex' : 'nomap'
            const mSig = `${hasMap}:${std.transparent ? 1 : 0}:${std.roughness.toFixed(2)}:${std.metalness.toFixed(2)}`
            if (!std.map) {
              const existingMat = sharedMaterials.get(mSig)
              if (existingMat) {
                if (existingMat !== std) {
                  std.dispose()
                  obj.material = existingMat
                }
              } else {
                sharedMaterials.set(mSig, std)
              }
            }
          }
        }
      })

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
