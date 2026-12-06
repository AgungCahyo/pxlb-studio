import * as THREE from 'three'
import type {
  ChunkedMeshResult,
  DualPassMeshResult,
  PaletteTextureData,
  VolumetricMeshSnapshot,
} from '@pxlb/volumetric'

export interface VolumetricMaterialOptions {
  readonly roughness?: number
  readonly metalness?: number
  readonly wireframe?: boolean
  readonly flatShading?: boolean
}

export function volumetricSnapshotToGeometry(
  snapshot: VolumetricMeshSnapshot | null,
): THREE.BufferGeometry | null {
  if (snapshot === null || snapshot.vertexCount === 0 || snapshot.indices.length === 0) {
    return null
  }
  const geom = new THREE.BufferGeometry()
  geom.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(new Float32Array(snapshot.positions), 3),
  )
  geom.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(new Float32Array(snapshot.normals), 3),
  )
  geom.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Float32Array(snapshot.uvs), 2),
  )
  geom.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      new Float32Array(snapshot.colors),
      snapshot.hasAlpha ? 4 : 3,
    ),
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

export function paletteDataToThreeTexture(
  data: PaletteTextureData | null,
): THREE.DataTexture | null {
  if (data === null || data.colorCount === 0) return null
  const tex = new THREE.DataTexture(
    new Uint8Array(data.rgbaBytes),
    data.width,
    data.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  )
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}

export function buildThreeGroupFromDualPass(
  result: DualPassMeshResult,
  options: VolumetricMaterialOptions = {},
): THREE.Group {
  const group = new THREE.Group()
  group.name = 'VolumetricVoxelModel'

  const map = paletteDataToThreeTexture(result.paletteTexture)
  const roughness = options.roughness ?? 0.65
  const metalness = options.metalness ?? 0.05
  const wireframe = options.wireframe ?? false
  const flatShading = options.flatShading ?? false

  const opGeom = volumetricSnapshotToGeometry(result.opaque)
  if (opGeom) {
    const opMat = new THREE.MeshStandardMaterial({
      map: map ?? null,
      vertexColors: true,
      roughness,
      metalness,
      wireframe,
      flatShading,
    })
    const opMesh = new THREE.Mesh(opGeom, opMat)
    opMesh.name = 'VolumetricOpaque'
    opMesh.castShadow = true
    opMesh.receiveShadow = true
    group.add(opMesh)
  }

  const trGeom = volumetricSnapshotToGeometry(result.translucent)
  if (trGeom) {
    const trMat = new THREE.MeshStandardMaterial({
      map: map ?? null,
      vertexColors: true,
      roughness,
      metalness,
      wireframe,
      flatShading,
      transparent: true,
      depthWrite: false,
    })
    const trMesh = new THREE.Mesh(trGeom, trMat)
    trMesh.name = 'VolumetricTranslucent'
    trMesh.renderOrder = 1
    group.add(trMesh)
  }

  return group
}

export function buildThreeGroupFromChunks(
  chunked: ChunkedMeshResult,
  options: VolumetricMaterialOptions = {},
): THREE.Group {
  const group = new THREE.Group()
  group.name = 'VolumetricChunkedModel'

  const sharedMap = paletteDataToThreeTexture(chunked.paletteTexture)
  const roughness = options.roughness ?? 0.65
  const metalness = options.metalness ?? 0.05
  const wireframe = options.wireframe ?? false

  const sharedOpaqueMat = new THREE.MeshStandardMaterial({
    map: sharedMap ?? null,
    vertexColors: true,
    roughness,
    metalness,
    wireframe,
  })
  const sharedTransMat = new THREE.MeshStandardMaterial({
    map: sharedMap ?? null,
    vertexColors: true,
    roughness,
    metalness,
    wireframe,
    transparent: true,
    depthWrite: false,
  })

  for (const [chunkKey, res] of chunked.chunks.entries()) {
    const opGeom = volumetricSnapshotToGeometry(res.opaque)
    if (opGeom) {
      const mesh = new THREE.Mesh(opGeom, sharedOpaqueMat)
      mesh.name = `Chunk_${chunkKey}_Opaque`
      mesh.userData = { chunkKey, pass: 'opaque' }
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }
    const trGeom = volumetricSnapshotToGeometry(res.translucent)
    if (trGeom) {
      const mesh = new THREE.Mesh(trGeom, sharedTransMat)
      mesh.name = `Chunk_${chunkKey}_Translucent`
      mesh.userData = { chunkKey, pass: 'translucent' }
      mesh.renderOrder = 1
      group.add(mesh)
    }
  }

  return group
}

export function disposeVolumetricThreeGroup(root: THREE.Object3D): void {
  const disposedMaterials = new Set<THREE.Material>()
  const disposedTextures = new Set<THREE.Texture>()

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose()
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of mats) {
        if (!m || disposedMaterials.has(m)) continue
        disposedMaterials.add(m)
        if ('map' in m && m.map instanceof THREE.Texture && !disposedTextures.has(m.map)) {
          disposedTextures.add(m.map)
          m.map.dispose()
        }
        m.dispose()
      }
    }
  })
}
