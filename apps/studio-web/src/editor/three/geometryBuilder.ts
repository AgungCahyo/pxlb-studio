import * as THREE from 'three'
import type {
  Id,
  Layer3DRoleConfig,
  Project3DSettings,
  ProjectDocument,
  ThreeDGeneratorKind,
  ThreeDLayerRole,
  ThreeDProjectionSide,
} from '@pxlb/document'
import { compositeDocument, getAllLayerIdsBottomToTop, isLayerEffectivelyVisible } from '../model'
import type { IndexedBufferSnapshot } from './bevel'
import {
  buildSnapshotsForLayerSpecs,
  computePerceptualBaseDepth,
  type BuiltLayerSpec,
  type SpecSnapshotResult,
  type ThreeGenerationOptions,
} from './snapshotBuilder'
import {
  DEFAULT_3D_SETTINGS,
  normalizeBevelSettings,
  normalizeCharacterReconstruction,
  normalizeLayerRoles,
  resolveEffectiveGenerator,
} from './settings'
import {
  extractCharacterForegroundPixels,
  isUniformFullCanvasBaseLayer,
} from './characterAnalysis'
import { computeCharacterLayoutZ, formatCharacterMeshName } from './characterBuilder'

export type { BuiltLayerSpec, SpecSnapshotResult, ThreeGenerationOptions }
export { buildSnapshotsForLayerSpecs }

export function snapshotToGeometry(snapshot: IndexedBufferSnapshot | null): THREE.BufferGeometry | null {
  if (snapshot === null || snapshot.vertexCount === 0 || snapshot.indices.length === 0) return null
  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(snapshot.positions), 3))
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(snapshot.normals), 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(snapshot.uvs), 2))
  geom.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(new Float32Array(snapshot.colors), snapshot.hasAlpha ? 4 : 3),
  )
  if (snapshot.indices instanceof Uint16Array) {
    geom.setIndex(new THREE.Uint16BufferAttribute(new Uint16Array(snapshot.indices), 1))
  } else {
    geom.setIndex(new THREE.Uint32BufferAttribute(new Uint32Array(snapshot.indices), 1))
  }
  geom.computeBoundingBox()
  geom.computeBoundingSphere()
  return geom
}

export interface ThreeGeometryStats {
  readonly meshCount: number
  readonly vertexCount: number
  readonly triangleCount: number
  readonly solidPixelCount: number
  readonly distinctColorCount: number
}

export interface ExtractedLayerPixels {
  readonly layerId: Id
  readonly name: string
  readonly pixels: Uint8ClampedArray
}

function createPixelAtlasTexture(
  frontPixels: Uint8ClampedArray,
  backPixels: Uint8ClampedArray,
  width: number,
  height: number,
): THREE.Texture {
  const atlasW = width * 2 + 2
  const atlasRgba = new Uint8ClampedArray(atlasW * height * 4)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const srcOff = (y * width + x) * 4
      const fOff = (y * atlasW + x) * 4
      atlasRgba[fOff] = frontPixels[srcOff] ?? 0
      atlasRgba[fOff + 1] = frontPixels[srcOff + 1] ?? 0
      atlasRgba[fOff + 2] = frontPixels[srcOff + 2] ?? 0
      atlasRgba[fOff + 3] = frontPixels[srcOff + 3] ?? 0

      // 2px center gutter repeats edge columns so nearest filtering never hits transparent gutter
      if (x === width - 1) {
        const g0 = (y * atlasW + width) * 4
        atlasRgba[g0] = atlasRgba[fOff]!
        atlasRgba[g0 + 1] = atlasRgba[fOff + 1]!
        atlasRgba[g0 + 2] = atlasRgba[fOff + 2]!
        atlasRgba[g0 + 3] = atlasRgba[fOff + 3]!
      }
      if (x === 0) {
        const g1 = (y * atlasW + width + 1) * 4
        atlasRgba[g1] = backPixels[srcOff] ?? 0
        atlasRgba[g1 + 1] = backPixels[srcOff + 1] ?? 0
        atlasRgba[g1 + 2] = backPixels[srcOff + 2] ?? 0
        atlasRgba[g1 + 3] = backPixels[srcOff + 3] ?? 0
      }

      const bOff = (y * atlasW + (width + 2 + x)) * 4
      atlasRgba[bOff] = backPixels[srcOff] ?? 0
      atlasRgba[bOff + 1] = backPixels[srcOff + 1] ?? 0
      atlasRgba[bOff + 2] = backPixels[srcOff + 2] ?? 0
      atlasRgba[bOff + 3] = backPixels[srcOff + 3] ?? 0
    }
  }

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = atlasW
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const imgData = new ImageData(atlasRgba, atlasW, height)
      ctx.putImageData(imgData, 0, 0)
      const tex = new THREE.CanvasTexture(canvas)
      tex.magFilter = THREE.NearestFilter
      tex.minFilter = THREE.NearestFilter
      tex.generateMipmaps = false
      tex.colorSpace = THREE.SRGBColorSpace
      tex.needsUpdate = true
      return tex
    }
  }

  // Headless / Vitest fallback
  const dataTex = new THREE.DataTexture(atlasRgba, atlasW, height, THREE.RGBAFormat)
  dataTex.magFilter = THREE.NearestFilter
  dataTex.minFilter = THREE.NearestFilter
  dataTex.generateMipmaps = false
  dataTex.colorSpace = THREE.SRGBColorSpace
  dataTex.flipY = true
  dataTex.needsUpdate = true
  return dataTex
}

export function assembleGroupFromSnapshotResults(
  results: readonly SpecSnapshotResult[],
  specs: readonly BuiltLayerSpec[],
  width: number,
  height: number,
  options: ThreeGenerationOptions,
): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Pxlb3DArtwork'

  const sharedOpaqueMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: options.roughness,
    metalness: options.metalness,
    wireframe: options.wireframe,
  })
  let sharedTranslucentMat: THREE.MeshStandardMaterial | null = null
  let usedSharedOpaque = false

  const attachMeshTransform = (
    mesh: THREE.Mesh,
    pivotX: number,
    pivotY: number,
    pivotZ: number,
    offsetWorldX: number,
    offsetWorldY: number,
    tiltRad: number,
    shiftX = 0,
  ): THREE.Object3D => {
    const needsGroup =
      Math.abs(offsetWorldX) > 1e-5 ||
      Math.abs(offsetWorldY) > 1e-5 ||
      Math.abs(tiltRad) > 1e-5 ||
      Math.abs(shiftX) > 1e-5
    if (!needsGroup) return mesh
    const wrapper = new THREE.Group()
    wrapper.name = `${mesh.name}_Pivot`
    wrapper.position.set(pivotX + offsetWorldX + shiftX, pivotY + offsetWorldY, pivotZ)
    wrapper.rotation.z = tiltRad
    mesh.position.set(-pivotX, -pivotY, -pivotZ)
    wrapper.add(mesh)
    return wrapper
  }

  for (let i = 0; i < results.length; i += 1) {
    const res = results[i]!
    const spec = specs[res.specIndex]
    const useAtlasTexture =
      res.surfaceMode === 'texture' &&
      spec !== undefined &&
      (spec.generator === 'inflate' || spec.generator === 'lathe')

    let opMat = sharedOpaqueMat
    let trMat: THREE.MeshStandardMaterial | null = null

    if (useAtlasTexture && spec) {
      const fPx = res.frontPixels ?? spec.frontPixels ?? spec.pixels
      const bPx = res.backPixels ?? spec.backPixels ?? spec.pixels
      const atlas = createPixelAtlasTexture(fPx, bPx, width, height)
      opMat = new THREE.MeshStandardMaterial({
        map: atlas,
        vertexColors: true,
        roughness: options.roughness,
        metalness: options.metalness,
        wireframe: options.wireframe,
      })
      if (res.translucent) {
        trMat = new THREE.MeshStandardMaterial({
          map: atlas,
          vertexColors: true,
          roughness: options.roughness,
          metalness: options.metalness,
          wireframe: options.wireframe,
          transparent: true,
          depthWrite: false,
        })
      }
    }

    const opGeom = snapshotToGeometry(res.opaque)
    const trGeom = snapshotToGeometry(res.translucent)
    const mOpGeom = snapshotToGeometry(res.mirrorOpaque)
    const mTrGeom = snapshotToGeometry(res.mirrorTranslucent)

    const hasPrimary = opGeom !== null || trGeom !== null
    const hasMirror = mOpGeom !== null || mTrGeom !== null
    const hasCustomTransform =
      Math.abs(res.offsetWorldX) > 1e-5 ||
      Math.abs(res.offsetWorldY) > 1e-5 ||
      Math.abs(res.tiltRad) > 1e-5

    const addPrimaryMeshesTo = (target: THREE.Group, suffix = '') => {
      if (opGeom) {
        if (!useAtlasTexture) usedSharedOpaque = true
        const mesh = new THREE.Mesh(opGeom, opMat)
        mesh.name = `${res.name}${suffix}`
        mesh.castShadow = true
        mesh.receiveShadow = true
        if (hasCustomTransform) {
          target.add(
            attachMeshTransform(
              mesh,
              res.pivotX,
              res.pivotY,
              res.pivotZ,
              res.offsetWorldX,
              res.offsetWorldY,
              res.tiltRad,
            ),
          )
        } else {
          target.add(mesh)
        }
      }
      if (trGeom) {
        if (trMat === null) {
          if (sharedTranslucentMat === null) {
            sharedTranslucentMat = new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: options.roughness,
              metalness: options.metalness,
              wireframe: options.wireframe,
              transparent: true,
              depthWrite: false,
            })
          }
          trMat = sharedTranslucentMat
        }
        const mesh = new THREE.Mesh(trGeom, trMat)
        mesh.name = `${res.name}${suffix}_Translucent`
        mesh.castShadow = false
        mesh.receiveShadow = true
        if (hasCustomTransform) {
          target.add(
            attachMeshTransform(
              mesh,
              res.pivotX,
              res.pivotY,
              res.pivotZ,
              res.offsetWorldX,
              res.offsetWorldY,
              res.tiltRad,
            ),
          )
        } else {
          target.add(mesh)
        }
      }
    }

    if (hasMirror) {
      const pairGroup = new THREE.Group()
      pairGroup.name = res.name
      if (hasPrimary) addPrimaryMeshesTo(pairGroup)

      let mOpMat = opMat
      let mTrMat = trMat
      if (useAtlasTexture && spec) {
        const mfPx = res.mirrorFrontPixels ?? spec.frontPixels ?? spec.pixels
        const mbPx = res.mirrorBackPixels ?? spec.backPixels ?? spec.pixels
        const mAtlas = createPixelAtlasTexture(mfPx, mbPx, width, height)
        mOpMat = new THREE.MeshStandardMaterial({
          map: mAtlas,
          vertexColors: true,
          roughness: options.roughness,
          metalness: options.metalness,
          wireframe: options.wireframe,
        })
        if (mTrGeom) {
          mTrMat = new THREE.MeshStandardMaterial({
            map: mAtlas,
            vertexColors: true,
            roughness: options.roughness,
            metalness: options.metalness,
            wireframe: options.wireframe,
            transparent: true,
            depthWrite: false,
          })
        }
      }

      if (mOpGeom) {
        if (!useAtlasTexture) usedSharedOpaque = true
        const mesh = new THREE.Mesh(mOpGeom, mOpMat)
        mesh.name = `${res.name}_Mirror`
        mesh.castShadow = true
        mesh.receiveShadow = true
        pairGroup.add(
          attachMeshTransform(
            mesh,
            res.mirrorPivotX,
            res.pivotY,
            res.pivotZ,
            -res.offsetWorldX,
            res.offsetWorldY,
            -res.tiltRad,
            res.mirrorShiftWorldX,
          ),
        )
      }
      if (mTrGeom) {
        if (mTrMat === null) {
          if (sharedTranslucentMat === null) {
            sharedTranslucentMat = new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: options.roughness,
              metalness: options.metalness,
              wireframe: options.wireframe,
              transparent: true,
              depthWrite: false,
            })
          }
          mTrMat = sharedTranslucentMat
        }
        const mesh = new THREE.Mesh(mTrGeom, mTrMat)
        mesh.name = `${res.name}_Mirror_Translucent`
        mesh.castShadow = false
        mesh.receiveShadow = true
        pairGroup.add(
          attachMeshTransform(
            mesh,
            res.mirrorPivotX,
            res.pivotY,
            res.pivotZ,
            -res.offsetWorldX,
            res.offsetWorldY,
            -res.tiltRad,
            res.mirrorShiftWorldX,
          ),
        )
      }

      group.add(pairGroup)
    } else if (hasCustomTransform && (opGeom || trGeom)) {
      const partGroup = new THREE.Group()
      partGroup.name = res.name
      addPrimaryMeshesTo(partGroup)
      group.add(partGroup)
    } else {
      addPrimaryMeshesTo(group)
    }
  }

  if (!usedSharedOpaque) {
    sharedOpaqueMat.dispose()
  }

  return group
}

export function buildGroupFromSpecs(
  specs: readonly BuiltLayerSpec[],
  width: number,
  height: number,
  options: ThreeGenerationOptions,
): THREE.Group {
  const results = buildSnapshotsForLayerSpecs(specs, width, height, options, true)
  return assembleGroupFromSnapshotResults(results, specs, width, height, options)
}

export function buildPixelArt3DModel(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options: ThreeGenerationOptions = projectSettingsToGenerationOptions(DEFAULT_3D_SETTINGS),
): THREE.Group {
  const maxDim = Math.max(1, width, height)
  const voxelSize = 4.0 / maxDim
  const generator: ThreeDGeneratorKind = options.generator ?? options.mode
  const depthMultiplier = Math.max(0.1, options.extrusionDepth)
  const depthScale = depthMultiplier / DEFAULT_3D_SETTINGS.extrusionDepth
  const baseDepth = computePerceptualBaseDepth(voxelSize)
  const depthZ =
    generator === 'voxels'
      ? Math.max(voxelSize * 2.1, baseDepth * 0.92) * depthScale
      : baseDepth * depthScale

  const specs: BuiltLayerSpec[] = [
    {
      name: 'PxlbArtwork',
      pixels,
      zCenter: 0,
      depthZ,
      depthScale,
      generator,
      isVoxelGrid: generator === 'voxels',
    },
  ]

  return buildGroupFromSpecs(specs, width, height, options)
}

function resolveEffectiveLayerRoleConfig(
  documentModel: ProjectDocument,
  layerId: Id,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>> | undefined,
  excludePaperBackground: boolean,
): Layer3DRoleConfig {
  const baseLayerId = documentModel.rootLayerIds[0]
  if (excludePaperBackground && layerId === baseLayerId) {
    return { role: 'exclude' }
  }
  if (!layerRoles) return { role: 'inherit' }
  const direct = layerRoles[layerId]
  if (direct !== undefined && direct.role !== 'inherit') {
    return direct
  }
  let cursor = documentModel.layers[layerId]
  while (cursor && cursor.parentId !== null) {
    const pCfg = layerRoles[cursor.parentId]
    if (pCfg !== undefined && pCfg.role !== 'inherit') {
      return pCfg
    }
    cursor = documentModel.layers[cursor.parentId]
  }
  return direct ?? { role: 'inherit' }
}

function isLayerRoleExcluded(
  documentModel: ProjectDocument,
  layerId: Id,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>> | undefined,
  excludePaperBackground: boolean,
): boolean {
  return (
    resolveEffectiveLayerRoleConfig(
      documentModel,
      layerId,
      layerRoles,
      excludePaperBackground,
    ).role === 'exclude'
  )
}

function isLayerMaskOnly(documentModel: ProjectDocument, layerId: Id): boolean {
  const layer = documentModel.layers[layerId]
  if (!layer) return false
  if (layer.croppingMask === true) return true
  if (layer.clippingMask === true) {
    const siblingIds =
      layer.parentId === null
        ? documentModel.rootLayerIds
        : (documentModel.layers[layer.parentId]?.children ?? [])
    const idx = siblingIds.indexOf(layerId)
    for (let i = idx - 1; i >= 0; i -= 1) {
      const prev = documentModel.layers[siblingIds[i]!]
      if (prev && prev.visible && prev.opacity > 0 && prev.croppingMask !== true && prev.clippingMask !== true) {
        return true
      }
    }
  }
  return false
}

function hasVisiblePixelInBuffer(pixels: Uint8ClampedArray, alphaThreshold = 1): boolean {
  for (let i = 3; i < pixels.length; i += 4) {
    if ((pixels[i] ?? 0) >= alphaThreshold) return true
  }
  return false
}

function buildIsolatedSingleLayerDoc(
  documentModel: ProjectDocument,
  targetLayerId: Id,
  layerRoles?: Readonly<Record<string, Layer3DRoleConfig>>,
  excludePaperBackground = false,
  forceVisible = false,
): ProjectDocument | null {
  const targetLayer = documentModel.layers[targetLayerId]
  if (targetLayer === undefined) return null
  const keepVisible = new Set<Id>([targetLayerId])
  let cursor = targetLayer
  while (cursor.parentId !== null) {
    keepVisible.add(cursor.parentId)
    const parent = documentModel.layers[cursor.parentId]
    if (parent === undefined) break
    cursor = parent
  }

  const siblingIds =
    targetLayer.parentId === null
      ? documentModel.rootLayerIds
      : (documentModel.layers[targetLayer.parentId]?.children ?? [])
  const targetIdx = siblingIds.indexOf(targetLayerId)
  if (targetIdx >= 0 && targetLayer.croppingMask !== true && targetLayer.clippingMask !== true) {
    for (let k = targetIdx + 1; k < siblingIds.length; k += 1) {
      const sibId = siblingIds[k]!
      const sib = documentModel.layers[sibId]
      if (sib === undefined || (sib.croppingMask !== true && sib.clippingMask !== true)) break
      if (!forceVisible && (!sib.visible || sib.opacity <= 0)) continue
      if (!forceVisible && isLayerRoleExcluded(documentModel, sibId, layerRoles, excludePaperBackground)) continue
      keepVisible.add(sibId)
    }
  }

  const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = {
    ...documentModel.layers,
  }
  for (const [id, layer] of Object.entries(documentModel.layers)) {
    nextLayers[id] = {
      ...layer,
      visible: keepVisible.has(id),
      ...(forceVisible && keepVisible.has(id) && layer.opacity <= 0 ? { opacity: 1 } : {}),
    }
  }
  return { ...documentModel, layers: nextLayers }
}

function buildIsolatedGroupDoc(
  documentModel: ProjectDocument,
  groupId: Id,
  layerRoles?: Readonly<Record<string, Layer3DRoleConfig>>,
  excludePaperBackground = false,
  options?: { readonly excludeSurfaceDetails?: boolean; readonly forceVisible?: boolean },
): ProjectDocument | null {
  const groupLayer = documentModel.layers[groupId]
  const forceVisible = Boolean(options?.forceVisible)
  if (groupLayer === undefined || (!forceVisible && !isLayerEffectivelyVisible(documentModel, groupId))) {
    return null
  }
  const keepVisible = new Set<Id>([groupId])

  let cursor = groupLayer
  while (cursor.parentId !== null) {
    keepVisible.add(cursor.parentId)
    const parent = documentModel.layers[cursor.parentId]
    if (parent === undefined) break
    cursor = parent
  }

  const visitDesc = (id: Id) => {
    const node = documentModel.layers[id]
    if (node === undefined) return
    if (!forceVisible && (!node.visible || node.opacity <= 0)) return
    if (!forceVisible && isLayerRoleExcluded(documentModel, id, layerRoles, excludePaperBackground)) return
    const explicit = layerRoles?.[id]
    if (options?.excludeSurfaceDetails && explicit?.role === 'surface-detail') return
    keepVisible.add(id)
    if (node.kind === 'group') {
      for (const childId of node.children) {
        visitDesc(childId)
      }
    }
  }
  for (const childId of groupLayer.children) {
    visitDesc(childId)
  }

  const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = {
    ...documentModel.layers,
  }
  for (const [id, layer] of Object.entries(documentModel.layers)) {
    nextLayers[id] = {
      ...layer,
      visible: keepVisible.has(id),
      ...(forceVisible && keepVisible.has(id) && layer.opacity <= 0 ? { opacity: 1 } : {}),
    }
  }
  return { ...documentModel, layers: nextLayers }
}

export function extractVisibleLayersFor3D(
  documentModel: ProjectDocument,
  frameId: Id = documentModel.activeFrameId,
  options?: {
    readonly excludePaperBackground?: boolean
    readonly layerRoles?: Readonly<Record<string, Layer3DRoleConfig>>
  },
): ExtractedLayerPixels[] {
  const excludeBase = Boolean(options?.excludePaperBackground)
  const layerRoles = options?.layerRoles
  const orderedIds = getAllLayerIdsBottomToTop(documentModel)
  const out: ExtractedLayerPixels[] = []

  for (const layerId of orderedIds) {
    const layer = documentModel.layers[layerId]
    if (layer === undefined || layer.kind === 'group') continue
    if (!isLayerEffectivelyVisible(documentModel, layerId) || layer.opacity <= 0) continue
    if (isLayerMaskOnly(documentModel, layerId)) continue
    if (isLayerRoleExcluded(documentModel, layerId, layerRoles, excludeBase)) continue

    const isolated = buildIsolatedSingleLayerDoc(documentModel, layerId, layerRoles, excludeBase)
    if (isolated === null) continue
    const pixels = compositeDocument(isolated, frameId)
    if (!hasVisiblePixelInBuffer(pixels, 1)) continue
    out.push({
      layerId,
      name: layer.name,
      pixels,
    })
  }
  return out
}

function buildFilteredVisibilityDoc(
  documentModel: ProjectDocument,
  shouldIncludeNode: (layerId: Id, role: ThreeDLayerRole) => boolean,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>> | undefined,
  excludeBase: boolean,
): ProjectDocument {
  const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = {
    ...documentModel.layers,
  }
  for (const [id, layer] of Object.entries(documentModel.layers)) {
    if (!layer.visible) continue
    const cfg = resolveEffectiveLayerRoleConfig(documentModel, id, layerRoles, excludeBase)
    if (layer.kind === 'group') {
      if (cfg.role === 'exclude') {
        nextLayers[id] = { ...layer, visible: false }
      }
      continue
    }
    if (!shouldIncludeNode(id, cfg.role)) {
      nextLayers[id] = { ...layer, visible: false }
    }
  }
  return { ...documentModel, layers: nextLayers }
}

function clipSurfaceDetailsToBodyAlpha(
  bodyPixels: Uint8ClampedArray,
  mergedPixels: Uint8ClampedArray,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(mergedPixels.length)
  for (let i = 0; i < bodyPixels.length; i += 4) {
    const bodyA = bodyPixels[i + 3] ?? 0
    if (bodyA === 0) continue
    out[i] = mergedPixels[i] ?? 0
    out[i + 1] = mergedPixels[i + 1] ?? 0
    out[i + 2] = mergedPixels[i + 2] ?? 0
    out[i + 3] = bodyA
  }
  return out
}

function overlayClippedPixels(
  basePixels: Uint8ClampedArray,
  overlayPixels: Uint8ClampedArray,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(basePixels)
  for (let i = 0; i < basePixels.length; i += 4) {
    const baseA = basePixels[i + 3] ?? 0
    const ovA = overlayPixels[i + 3] ?? 0
    if (baseA === 0 || ovA === 0) continue
    const a = ovA / 255
    const invA = 1 - a
    out[i] = Math.round((overlayPixels[i] ?? 0) * a + (basePixels[i] ?? 0) * invA)
    out[i + 1] = Math.round((overlayPixels[i + 1] ?? 0) * a + (basePixels[i + 1] ?? 0) * invA)
    out[i + 2] = Math.round((overlayPixels[i + 2] ?? 0) * a + (basePixels[i + 2] ?? 0) * invA)
    out[i + 3] = baseA
  }
  return out
}

function resolveSurfaceDetailTargetKey(
  documentModel: ProjectDocument,
  detailLayerId: Id,
  cfg: Layer3DRoleConfig,
  partIdSet: ReadonlySet<Id>,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>>,
  excludeBase: boolean,
): Id | '__main__' {
  if (cfg.targetLayerId && documentModel.layers[cfg.targetLayerId]) {
    if (partIdSet.has(cfg.targetLayerId)) return cfg.targetLayerId
    const tCfg = resolveEffectiveLayerRoleConfig(documentModel, cfg.targetLayerId, layerRoles, excludeBase)
    if (tCfg.role === 'inherit') return '__main__'
    let cur = documentModel.layers[cfg.targetLayerId]
    while (cur && cur.parentId !== null) {
      if (partIdSet.has(cur.parentId)) return cur.parentId
      cur = documentModel.layers[cur.parentId]
    }
  }
  let cur = documentModel.layers[detailLayerId]
  while (cur && cur.parentId !== null) {
    if (partIdSet.has(cur.parentId)) return cur.parentId
    cur = documentModel.layers[cur.parentId]
  }
  return '__main__'
}

function compositeSurfaceDetailsForTarget(
  documentModel: ProjectDocument,
  frameId: Id,
  shapePixels: Uint8ClampedArray,
  detailIds: readonly Id[],
  targetBaseIds: ReadonlySet<Id>,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>>,
  excludeBase: boolean,
): Uint8ClampedArray {
  if (detailIds.length === 0) return shapePixels
  const detailSet = new Set(detailIds)
  const keepSet = new Set<Id>([...targetBaseIds, ...detailIds])
  // Keep ancestors of all included nodes visible in the isolated visibility pass
  for (const id of Array.from(keepSet)) {
    let cur = documentModel.layers[id]
    while (cur && cur.parentId !== null) {
      keepSet.add(cur.parentId)
      cur = documentModel.layers[cur.parentId]
    }
  }
  const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = {
    ...documentModel.layers,
  }
  for (const [id, layer] of Object.entries(documentModel.layers)) {
    if (!layer.visible) continue
    if (layer.kind === 'group') {
      nextLayers[id] = { ...layer, visible: keepSet.has(id) }
      continue
    }
    const isIncluded =
      targetBaseIds.has(id) ||
      detailSet.has(id) ||
      (!isLayerRoleExcluded(documentModel, id, layerRoles, excludeBase) &&
        detailIds.some((dId) => {
          const dLayer = documentModel.layers[dId]
          return dLayer && (dLayer.croppingMask || dLayer.clippingMask) && id === dId
        }))
    nextLayers[id] = { ...layer, visible: isIncluded }
  }
  const merged = compositeDocument({ ...documentModel, layers: nextLayers }, frameId)
  return clipSurfaceDetailsToBodyAlpha(shapePixels, merged)
}

function compositeBackSourceLayerPixels(
  documentModel: ProjectDocument,
  frameId: Id,
  backSourceLayerId: Id,
  shapePixels: Uint8ClampedArray,
  layerRoles: Readonly<Record<string, Layer3DRoleConfig>>,
  excludeBase: boolean,
): Uint8ClampedArray | null {
  const node = documentModel.layers[backSourceLayerId]
  if (!node) return null
  const iso =
    node.kind === 'group'
      ? buildIsolatedGroupDoc(documentModel, backSourceLayerId, layerRoles, excludeBase, {
          forceVisible: true,
        })
      : buildIsolatedSingleLayerDoc(documentModel, backSourceLayerId, layerRoles, excludeBase, true)
  if (!iso) return null
  const backRaw = compositeDocument(iso, frameId)
  if (!hasVisiblePixelInBuffer(backRaw, 1)) return null
  return overlayClippedPixels(shapePixels, backRaw)
}

export function prepareDocumentLayerSpecs(
  documentModel: ProjectDocument,
  frameId: Id = documentModel.activeFrameId,
  options: ThreeGenerationOptions = projectSettingsToGenerationOptions(DEFAULT_3D_SETTINGS),
  compositeOverride?: Uint8ClampedArray,
): { readonly specs: BuiltLayerSpec[]; readonly compositePixels: Uint8ClampedArray } {
  const { width, height } = documentModel.canvas
  const maxDim = Math.max(1, width, height)
  const voxelSize = 4.0 / maxDim
  const depthMultiplier = Math.max(0.1, options.extrusionDepth)
  const depthScale = depthMultiplier / DEFAULT_3D_SETTINGS.extrusionDepth
  const generator: ThreeDGeneratorKind = options.generator ?? options.mode
  const excludeBase = Boolean(options.excludePaperBackground) && documentModel.rootLayerIds.length > 1
  const layerRoles = options.layerRoles
  const hasLayerRoles = layerRoles !== undefined && Object.keys(layerRoles).length > 0
  const alphaThreshold = options.alphaThreshold ?? 1
  const symmetryVerticalAxis =
    documentModel.symmetry.x && typeof documentModel.symmetry.axes[0] === 'number'
      ? documentModel.symmetry.axes[0]
      : null
  const defaultMirrorAxis = options.latheAxisX ?? symmetryVerticalAxis ?? width * 0.5

  // Volumetric 2D-to-3D Character Reconstruction path
  if (
    options.workflow === 'character' &&
    options.character?.enabled &&
    options.character.parts.length > 0
  ) {
    const hasUniformBase = isUniformFullCanvasBaseLayer(documentModel, frameId)
    const excludeUniformBaseLayer = excludeBase && hasUniformBase
    const extractionOpts = {
      baseColorHint: documentModel.palette.colors[0] ?? null,
      excludeIfUniform: Boolean(options.excludePaperBackground),
      ...(options.character.patches ? { patches: options.character.patches } : {}),
    }

    let baseComposited: Uint8ClampedArray
    if (excludeUniformBaseLayer) {
      const baseId = documentModel.rootLayerIds[0]!
      const nextLayers = { ...documentModel.layers }
      const baseLayer = nextLayers[baseId]
      if (baseLayer !== undefined) {
        nextLayers[baseId] = { ...baseLayer, visible: false }
      }
      baseComposited = compositeDocument({ ...documentModel, layers: nextLayers }, frameId)
    } else {
      const rawComposite = compositeOverride ?? compositeDocument(documentModel, frameId)
      baseComposited = extractCharacterForegroundPixels(
        rawComposite,
        width,
        height,
        extractionOpts,
      )
    }

    const enabledParts = options.character.parts.filter(
      (p) => p.enabled !== false && p.kind !== 'exclude',
    )
    if (enabledParts.length > 0) {
      const layoutZ = computeCharacterLayoutZ(
        enabledParts,
        width,
        height,
        options.extrusionDepth,
      )
      const faceSubRects = enabledParts
        .filter(
          (p) =>
            p.role === 'surface' ||
            p.role === 'protrusion' ||
            p.kind === 'eyes' ||
            p.kind === 'nose' ||
            p.kind === 'mustache' ||
            p.kind === 'mouth',
        )
        .map((p) => p.bounds)

      const layerBufferCache = new Map<Id, Uint8ClampedArray | null>()
      const getLayerBuffer = (layerId: Id | undefined, forceVisible: boolean): Uint8ClampedArray | undefined => {
        if (!layerId) return undefined
        const cacheKey = `${layerId}:${forceVisible ? 1 : 0}`
        if (layerBufferCache.has(cacheKey)) {
          return layerBufferCache.get(cacheKey) ?? undefined
        }
        const node = documentModel.layers[layerId]
        if (!node) {
          layerBufferCache.set(cacheKey, null)
          return undefined
        }
        const iso =
          node.kind === 'group'
            ? buildIsolatedGroupDoc(documentModel, layerId, layerRoles, excludeUniformBaseLayer, {
                forceVisible,
              })
            : buildIsolatedSingleLayerDoc(
                documentModel,
                layerId,
                layerRoles,
                excludeUniformBaseLayer,
                forceVisible,
              )
        if (!iso) {
          layerBufferCache.set(cacheKey, null)
          return undefined
        }
        const buf = compositeDocument(iso, frameId)
        layerBufferCache.set(cacheKey, buf)
        return buf
      }

      const preset = options.character.preset ?? 'toy-rounded'
      const partIdList = enabledParts.map((p) => p.id)
      const charSpecs: BuiltLayerSpec[] = []

      enabledParts.forEach((part, idx) => {
        const zExt = layoutZ.get(part.id)
        if (!zExt) return
        let srcPx = getLayerBuffer(part.sourceLayerId, false) ?? baseComposited
        if (
          part.sourceLayerId &&
          part.sourceLayerId === documentModel.rootLayerIds[0] &&
          !hasUniformBase
        ) {
          srcPx = extractCharacterForegroundPixels(srcPx, width, height, extractionOpts)
        }
        const sidePx = getLayerBuffer(part.sideSourceLayerId, true)
        const backPx = getLayerBuffer(part.backSourceLayerId, true)

        charSpecs.push({
          id: part.id,
          name: formatCharacterMeshName(part.kind, part.label, idx),
          pixels: srcPx,
          ...(backPx ? { backPixels: backPx, hasCustomBack: true } : {}),
          zCenter: (zExt.zMin + zExt.zMax) * 0.5,
          depthZ: Math.max(voxelSize * 0.08, zExt.zMax - zExt.zMin),
          depthScale,
          generator: 'extruded',
          isVoxelGrid: false,
          isPartGroup: true,
          characterPart: {
            part,
            pixels: srcPx,
            ...(sidePx ? { sidePixels: sidePx } : {}),
            ...(backPx ? { backPixels: backPx } : {}),
            hasCustomBack: Boolean(backPx),
            preset,
            zMin: zExt.zMin,
            zMax: zExt.zMax,
            headFrontZ: zExt.headFrontZ,
            headDepthZ: zExt.headDepthZ,
            brimForwardExtraZ: zExt.brimForwardExtraZ,
            shoeToeForwardExtraZ: zExt.shoeToeForwardExtraZ,
            excludeSubRects: part.kind === 'head' ? faceSubRects : [],
            ...(options.character?.patches ? { allPatches: options.character.patches } : {}),
            partIndex: idx,
            partIdList,
          },
        })
      })

      if (charSpecs.length > 0) {
        return { specs: charSpecs, compositePixels: baseComposited }
      }
    }
  }

  if (generator === 'layered' && !hasLayerRoles) {
    const layers = extractVisibleLayersFor3D(documentModel, frameId, {
      excludePaperBackground: Boolean(options.excludePaperBackground),
    })
    if (layers.length > 0) {
      const baseDepth = computePerceptualBaseDepth(voxelSize)
      const layerDepthZ = Math.max(voxelSize * 1.4, baseDepth * 0.48) * depthScale
      const spacing =
        Math.max(0.08, options.layerSpacing ?? DEFAULT_3D_SETTINGS.layerSpacing) *
        Math.max(voxelSize * 3.2, 0.36)
      const totalSpan = (layers.length - 1) * (layerDepthZ + spacing)
      const specs: BuiltLayerSpec[] = layers.map((layer, idx) => ({
        id: layer.layerId,
        name: layer.name.trim() || `Layer ${idx + 1}`,
        pixels: layer.pixels,
        zCenter: -totalSpan / 2 + idx * (layerDepthZ + spacing),
        depthZ: layerDepthZ,
        depthScale,
        generator: 'layered',
        isVoxelGrid: false,
      }))
      const fallbackComposite = compositeOverride ?? compositeDocument(documentModel, frameId)
      return { specs, compositePixels: fallbackComposite }
    }
  }

  if (hasLayerRoles && layerRoles) {
    const baseDepth = computePerceptualBaseDepth(voxelSize)
    const partZUnit = Math.max(voxelSize * 4, 0.55)
    const specs: BuiltLayerSpec[] = []

    const partNodeIds: { readonly id: Id; readonly isGroup: boolean; readonly cfg: Layer3DRoleConfig }[] = []
    const partIdSet = new Set<Id>()
    const collectPartNodes = (ids: readonly Id[]) => {
      for (const id of ids) {
        const node = documentModel.layers[id]
        if (node === undefined || !isLayerEffectivelyVisible(documentModel, id) || node.opacity <= 0) continue
        const cfg = resolveEffectiveLayerRoleConfig(documentModel, id, layerRoles, excludeBase)
        if (cfg.role === 'exclude') continue
        const explicit = layerRoles[id]
        if (explicit?.role === 'part') {
          partNodeIds.push({ id, isGroup: node.kind === 'group', cfg: explicit })
          partIdSet.add(id)
          continue
        }
        if (node.kind === 'group') {
          collectPartNodes(node.children)
        }
      }
    }
    collectPartNodes(documentModel.rootLayerIds)

    // Index all visible surface-detail layers by target ('__main__' or partId)
    const frontDetailsByTarget = new Map<Id | '__main__', Id[]>()
    const backDetailsByTarget = new Map<Id | '__main__', Id[]>()
    for (const id of getAllLayerIdsBottomToTop(documentModel)) {
      const layer = documentModel.layers[id]
      if (!layer || layer.kind === 'group') continue
      if (!isLayerEffectivelyVisible(documentModel, id) || layer.opacity <= 0) continue
      const directCfg = layerRoles[id]
      const effCfg = resolveEffectiveLayerRoleConfig(documentModel, id, layerRoles, excludeBase)
      if (effCfg.role !== 'surface-detail') continue
      const cfg = directCfg?.role === 'surface-detail' ? directCfg : effCfg
      const targetKey = resolveSurfaceDetailTargetKey(
        documentModel,
        id,
        cfg,
        partIdSet,
        layerRoles,
        excludeBase,
      )
      const side: ThreeDProjectionSide = cfg.projectionSide ?? 'front-only'
      if (side === 'front-only' || side === 'both') {
        const list = frontDetailsByTarget.get(targetKey) ?? []
        list.push(id)
        frontDetailsByTarget.set(targetKey, list)
      }
      if (side === 'back-only' || side === 'both') {
        const list = backDetailsByTarget.get(targetKey) ?? []
        list.push(id)
        backDetailsByTarget.set(targetKey, list)
      }
    }

    if (generator === 'layered') {
      const layers = extractVisibleLayersFor3D(documentModel, frameId, {
        excludePaperBackground: excludeBase,
        layerRoles,
      })
      const baseSlices: {
        id: Id
        name: string
        pixels: Uint8ClampedArray
        frontPixels?: Uint8ClampedArray
        backPixels?: Uint8ClampedArray
        hasCustomBack: boolean
        zOffset: number
        partScale: number
        cfg?: Layer3DRoleConfig
      }[] = []
      const emittedGroups = new Set<Id>()

      for (const part of partNodeIds) {
        if (part.isGroup) emittedGroups.add(part.id)
      }

      for (const layer of layers) {
        const cfg = resolveEffectiveLayerRoleConfig(documentModel, layer.layerId, layerRoles, excludeBase)
        if (cfg.role === 'surface-detail') {
          const directCfg = layerRoles[layer.layerId] ?? cfg
          const targetKey = resolveSurfaceDetailTargetKey(
            documentModel,
            layer.layerId,
            directCfg,
            partIdSet,
            layerRoles,
            excludeBase,
          )
          const targetSlice =
            (targetKey !== '__main__'
              ? baseSlices.find((s) => s.id === targetKey)
              : undefined) ?? baseSlices[baseSlices.length - 1]
          if (targetSlice) {
            const side: ThreeDProjectionSide = directCfg.projectionSide ?? 'front-only'
            const clipped = clipSurfaceDetailsToBodyAlpha(targetSlice.pixels, layer.pixels)
            if (side === 'front-only' || side === 'both') {
              targetSlice.frontPixels = overlayClippedPixels(
                targetSlice.frontPixels ?? targetSlice.pixels,
                clipped,
              )
            }
            if (side === 'back-only' || side === 'both') {
              targetSlice.backPixels = overlayClippedPixels(
                targetSlice.backPixels ?? targetSlice.pixels,
                clipped,
              )
              targetSlice.hasCustomBack = true
            }
          }
          continue
        }
        if (cfg.role === 'part') {
          const parentId = documentModel.layers[layer.layerId]?.parentId
          if (parentId !== null && parentId !== undefined && emittedGroups.has(parentId)) {
            continue
          }
        }
        baseSlices.push({
          id: layer.layerId,
          name: layer.name.trim() || 'Layer',
          pixels: layer.pixels,
          hasCustomBack: false,
          zOffset: cfg.role === 'part' ? (cfg.zOffset ?? 0) : 0,
          partScale: cfg.role === 'part' ? (cfg.depthScale ?? 1) : 1,
          ...(cfg.role === 'part' ? { cfg } : {}),
        })
      }

      for (const part of partNodeIds) {
        if (!part.isGroup) continue
        const isoGroup = buildIsolatedGroupDoc(documentModel, part.id, layerRoles, excludeBase, {
          excludeSurfaceDetails: true,
        })
        if (!isoGroup) continue
        const px = compositeDocument(isoGroup, frameId)
        if (!hasVisiblePixelInBuffer(px, 1)) continue
        baseSlices.push({
          id: part.id,
          name: documentModel.layers[part.id]?.name.trim() || 'Part',
          pixels: px,
          hasCustomBack: false,
          zOffset: part.cfg.zOffset ?? 0,
          partScale: part.cfg.depthScale ?? 1,
          cfg: part.cfg,
        })
      }

      if (baseSlices.length > 0) {
        const layerDepthZ = Math.max(voxelSize * 1.4, baseDepth * 0.48) * depthScale
        const spacing =
          Math.max(0.08, options.layerSpacing ?? DEFAULT_3D_SETTINGS.layerSpacing) *
          Math.max(voxelSize * 3.2, 0.36)
        const totalSpan = (baseSlices.length - 1) * (layerDepthZ + spacing)
        baseSlices.forEach((slice, idx) => {
          specs.push({
            id: slice.id,
            name: slice.name,
            pixels: slice.pixels,
            ...(slice.frontPixels ? { frontPixels: slice.frontPixels } : {}),
            ...(slice.backPixels ? { backPixels: slice.backPixels } : {}),
            hasCustomBack: slice.hasCustomBack,
            zCenter: -totalSpan / 2 + idx * (layerDepthZ + spacing) + slice.zOffset * partZUnit,
            depthZ: layerDepthZ * slice.partScale,
            depthScale: depthScale * slice.partScale,
            generator: 'layered',
            isVoxelGrid: false,
            ...(slice.cfg?.offsetX ? { offsetX: slice.cfg.offsetX } : {}),
            ...(slice.cfg?.offsetY ? { offsetY: slice.cfg.offsetY } : {}),
            ...(slice.cfg?.tiltDeg ? { tiltDeg: slice.cfg.tiltDeg } : {}),
            ...(slice.cfg?.mirrorX ? { mirrorX: true, mirrorAxisX: defaultMirrorAxis } : {}),
          })
        })
        const fallbackComposite = compositeOverride ?? compositeDocument(documentModel, frameId)
        return { specs, compositePixels: fallbackComposite }
      }
    } else {
      // Unified main body ('inherit') + independent 'part' sub-meshes
      const mainBaseIds = new Set<Id>()
      for (const id of Object.keys(documentModel.layers)) {
        const layer = documentModel.layers[id]
        if (!layer || layer.kind === 'group' || !isLayerEffectivelyVisible(documentModel, id)) continue
        const cfg = resolveEffectiveLayerRoleConfig(documentModel, id, layerRoles, excludeBase)
        if (cfg.role === 'inherit') mainBaseIds.add(id)
      }

      const inheritDoc = buildFilteredVisibilityDoc(
        documentModel,
        (_id, role) => role === 'inherit',
        layerRoles,
        excludeBase,
      )
      const inheritPixels = compositeDocument(inheritDoc, frameId)
      const hasBody = hasVisiblePixelInBuffer(inheritPixels, alphaThreshold)

      if (hasBody) {
        const mainFrontIds = frontDetailsByTarget.get('__main__') ?? []
        const mainBackIds = backDetailsByTarget.get('__main__') ?? []
        const frontPixels =
          mainFrontIds.length > 0
            ? compositeSurfaceDetailsForTarget(
                documentModel,
                frameId,
                inheritPixels,
                mainFrontIds,
                mainBaseIds,
                layerRoles,
                excludeBase,
              )
            : undefined
        const backPixels =
          mainBackIds.length > 0
            ? compositeSurfaceDetailsForTarget(
                documentModel,
                frameId,
                inheritPixels,
                mainBackIds,
                mainBaseIds,
                layerRoles,
                excludeBase,
              )
            : undefined
        const depthZ =
          generator === 'voxels'
            ? Math.max(voxelSize * 2.1, baseDepth * 0.92) * depthScale
            : baseDepth * depthScale
        specs.push({
          id: '__main__',
          name: 'PxlbMainBody',
          pixels: inheritPixels,
          ...(frontPixels ? { frontPixels } : {}),
          ...(backPixels ? { backPixels, hasCustomBack: true } : {}),
          zCenter: 0,
          depthZ,
          depthScale,
          generator,
          isVoxelGrid: generator === 'voxels',
        })
      }

      for (const part of partNodeIds) {
        const iso = part.isGroup
          ? buildIsolatedGroupDoc(documentModel, part.id, layerRoles, excludeBase, {
              excludeSurfaceDetails: true,
            })
          : buildIsolatedSingleLayerDoc(documentModel, part.id, layerRoles, excludeBase)
        if (!iso) continue
        const shapePixels = compositeDocument(iso, frameId)
        if (!hasVisiblePixelInBuffer(shapePixels, alphaThreshold)) continue

        const partBaseIds = new Set<Id>()
        for (const [id, l] of Object.entries(iso.layers)) {
          if (l.kind !== 'group' && l.visible) partBaseIds.add(id)
        }

        const pFrontIds = frontDetailsByTarget.get(part.id) ?? []
        const pBackIds = backDetailsByTarget.get(part.id) ?? []

        const frontPixels =
          pFrontIds.length > 0
            ? compositeSurfaceDetailsForTarget(
                documentModel,
                frameId,
                shapePixels,
                pFrontIds,
                partBaseIds,
                layerRoles,
                excludeBase,
              )
            : undefined

        let backPixels: Uint8ClampedArray | undefined
        let hasCustomBack = false
        if (part.cfg.backSourceLayerId) {
          const fromBackLayer = compositeBackSourceLayerPixels(
            documentModel,
            frameId,
            part.cfg.backSourceLayerId,
            shapePixels,
            layerRoles,
            excludeBase,
          )
          if (fromBackLayer) {
            backPixels = fromBackLayer
            hasCustomBack = true
          }
        }
        if (pBackIds.length > 0) {
          const backDetailComp = compositeSurfaceDetailsForTarget(
            documentModel,
            frameId,
            backPixels ?? shapePixels,
            pBackIds,
            partBaseIds,
            layerRoles,
            excludeBase,
          )
          backPixels = overlayClippedPixels(backPixels ?? shapePixels, backDetailComp)
          hasCustomBack = true
        }

        const partGen: ThreeDGeneratorKind = part.cfg.generator ?? generator
        const pScale = part.cfg.depthScale ?? 1
        const partDepthScale = depthScale * pScale
        const partDepthZ =
          partGen === 'voxels'
            ? Math.max(voxelSize * 2.1, baseDepth * 0.92) * partDepthScale
            : baseDepth * partDepthScale

        specs.push({
          id: part.id,
          name: documentModel.layers[part.id]?.name.trim() || 'Part',
          pixels: shapePixels,
          ...(frontPixels ? { frontPixels } : {}),
          ...(backPixels ? { backPixels } : {}),
          hasCustomBack,
          zCenter: (part.cfg.zOffset ?? 0) * partZUnit,
          depthZ: partDepthZ,
          depthScale: partDepthScale,
          generator: partGen,
          isVoxelGrid: partGen === 'voxels',
          isPartGroup: true,
          ...(part.cfg.offsetX ? { offsetX: part.cfg.offsetX } : {}),
          ...(part.cfg.offsetY ? { offsetY: part.cfg.offsetY } : {}),
          ...(part.cfg.tiltDeg ? { tiltDeg: part.cfg.tiltDeg } : {}),
          ...(part.cfg.mirrorX ? { mirrorX: true, mirrorAxisX: defaultMirrorAxis } : {}),
        })
      }

      if (specs.length > 0) {
        const fallbackComposite = compositeOverride ?? compositeDocument(documentModel, frameId)
        return { specs, compositePixels: fallbackComposite }
      }
    }
  }

  let pixels = excludeBase ? undefined : compositeOverride
  if (pixels === undefined) {
    if (excludeBase) {
      const baseId = documentModel.rootLayerIds[0]!
      const nextLayers = { ...documentModel.layers }
      const baseLayer = nextLayers[baseId]
      if (baseLayer !== undefined) {
        nextLayers[baseId] = { ...baseLayer, visible: false }
      }
      pixels = compositeDocument({ ...documentModel, layers: nextLayers }, frameId)
    } else {
      pixels = compositeDocument(documentModel, frameId)
    }
  }

  const baseDepth = computePerceptualBaseDepth(voxelSize)
  const depthZ =
    generator === 'voxels'
      ? Math.max(voxelSize * 2.1, baseDepth * 0.92) * depthScale
      : baseDepth * depthScale

  return {
    specs: [
      {
        name: 'PxlbArtwork',
        pixels,
        zCenter: 0,
        depthZ,
        depthScale,
        generator,
        isVoxelGrid: generator === 'voxels',
      },
    ],
    compositePixels: pixels,
  }
}

export function buildDocument3DModel(
  documentModel: ProjectDocument,
  frameId: Id = documentModel.activeFrameId,
  options: ThreeGenerationOptions = projectSettingsToGenerationOptions(DEFAULT_3D_SETTINGS),
  compositeOverride?: Uint8ClampedArray,
): THREE.Group {
  const { width, height } = documentModel.canvas
  const { specs } = prepareDocumentLayerSpecs(documentModel, frameId, options, compositeOverride)
  return buildGroupFromSpecs(specs, width, height, options)
}

export function inspectModelGeometryStats(
  group: THREE.Object3D,
  pixels?: Uint8ClampedArray,
  alphaThreshold = 1,
): ThreeGeometryStats {
  let meshCount = 0
  let vertexCount = 0
  let triangleCount = 0

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshCount += 1
      const geom = obj.geometry
      const posAttr = geom.getAttribute('position')
      if (posAttr) {
        vertexCount += posAttr.count
      }
      const index = geom.getIndex()
      if (index) {
        triangleCount += Math.floor(index.count / 3)
      } else if (posAttr) {
        triangleCount += Math.floor(posAttr.count / 3)
      }
    }
  })

  let solidPixelCount = 0
  const distinct = new Set<number>()
  if (pixels !== undefined) {
    for (let i = 0; i + 3 < pixels.length; i += 4) {
      const a = pixels[i + 3] ?? 0
      if (a < alphaThreshold) continue
      solidPixelCount += 1
      distinct.add(
        ((pixels[i] ?? 0) << 16) | ((pixels[i + 1] ?? 0) << 8) | (pixels[i + 2] ?? 0),
      )
    }
  }

  return {
    meshCount,
    vertexCount,
    triangleCount,
    solidPixelCount,
    distinctColorCount: distinct.size,
  }
}

export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) geometries.add(obj.geometry)
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) materials.add(m)
      } else if (obj.material) {
        materials.add(obj.material)
      }
    }
  })

  for (const geom of geometries) {
    geom.dispose()
  }
  for (const mat of materials) {
    const std = mat as THREE.MeshStandardMaterial
    std.map?.dispose()
    std.normalMap?.dispose()
    std.roughnessMap?.dispose()
    std.metalnessMap?.dispose()
    mat.dispose()
  }
}

export function projectSettingsToGenerationOptions(
  settings: Project3DSettings | undefined,
  extra?: { readonly exportQuality?: boolean; readonly wireframe?: boolean },
): ThreeGenerationOptions {
  const s = settings ?? DEFAULT_3D_SETTINGS
  const bevelSettings = s.bevelSettings ?? normalizeBevelSettings(undefined, s.bevel)
  const generator = resolveEffectiveGenerator(s)
  const layerRoles = normalizeLayerRoles(s.layerRoles)
  const character = normalizeCharacterReconstruction(s.character)
  return {
    mode: s.mode,
    generator,
    workflow: s.workflow ?? 'object',
    surfaceMode: s.surfaceMode ?? 'vertex',
    extrusionDepth: s.extrusionDepth,
    layerSpacing: s.layerSpacing,
    bevel: s.bevel && bevelSettings.enabled,
    bevelSettings,
    exportQuality: Boolean(extra?.exportQuality),
    finish: s.finish,
    roughness: s.roughness,
    metalness: s.metalness,
    wireframe: Boolean(extra?.wireframe),
    excludePaperBackground: s.excludePaperBackground ?? false,
    inflateCurve: s.inflateCurve ?? 'sphere',
    inflateBothSides: s.inflateBothSides !== false,
    inflateSmoothness: s.inflateSmoothness ?? 0.35,
    latheSegments: s.latheSegments ?? 24,
    latheAxisX: s.latheAxisX ?? null,
    backFaceMode: s.backFaceMode ?? 'mirror',
    ...(layerRoles !== undefined ? { layerRoles } : {}),
    ...(character !== undefined ? { character } : {}),
  }
}
