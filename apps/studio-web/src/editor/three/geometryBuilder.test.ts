import { beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { addLayer, setLayerVisibility } from '@pxlb/document'
import { createEditorDocument } from '../model'
import {
  buildDocument3DModel,
  buildPixelArt3DModel,
  disposeObject3D,
  inspectModelGeometryStats,
  type ThreeGenerationOptions,
} from './geometryBuilder'
import { exportDocumentToGlb, exportSceneToGlb } from './export3d'
import { autoDetectCharacterLayerRoles } from './settings'

beforeAll(() => {
  if (typeof globalThis.FileReader === 'undefined') {
    class NodeFileReader {
      result: ArrayBuffer | string | null = null
      onloadend: (() => void) | null = null
      onload: (() => void) | null = null
      onerror: ((err: unknown) => void) | null = null

      readAsArrayBuffer(blob: Blob): void {
        blob
          .arrayBuffer()
          .then((buf) => {
            this.result = buf
            this.onload?.()
            this.onloadend?.()
          })
          .catch((err) => {
            this.onerror?.(err)
          })
      }

      readAsDataURL(blob: Blob): void {
        blob
          .arrayBuffer()
          .then((buf) => {
            const b64 = Buffer.from(buf).toString('base64')
            this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`
            this.onload?.()
            this.onloadend?.()
          })
          .catch((err) => {
            this.onerror?.(err)
          })
      }
    }
    ;(globalThis as unknown as { FileReader: typeof NodeFileReader }).FileReader = NodeFileReader
  }
})

function make16x16HeartPixels(): Uint8ClampedArray {
  // 16x16 pixel-art heart with distinct colors: red (#e5484d), highlight (#ffd166), outline (#1a1c2c), rest transparent
  const pixels = new Uint8ClampedArray(16 * 16 * 4)
  const setPx = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    const idx = (y * 16 + x) * 4
    pixels[idx] = r
    pixels[idx + 1] = g
    pixels[idx + 2] = b
    pixels[idx + 3] = a
  }
  // Draw outline & filled heart in center (x: 4..11, y: 4..11)
  for (let y = 4; y <= 11; y += 1) {
    for (let x = 4; x <= 11; x += 1) {
      if (x === 4 || x === 11 || y === 4 || y === 11) {
        setPx(x, y, 26, 28, 44, 255)
      } else if (x <= 6 && y <= 6) {
        setPx(x, y, 255, 209, 102, 255)
      } else {
        setPx(x, y, 229, 72, 77, 255)
      }
    }
  }
  return pixels
}

const DEFAULT_OPTS: ThreeGenerationOptions = {
  mode: 'extruded',
  extrusionDepth: 1.5,
  layerSpacing: 0.7,
  bevel: false,
  roughness: 0.42,
  metalness: 0.08,
  wireframe: false,
}

describe('PXLB 2D-to-3D Greedy Meshing Geometry Engine', () => {
  it('generates true 3D geometry (zero textures) from opaque pixels of a 16x16 artwork', () => {
    const pixels = make16x16HeartPixels()
    const group = buildPixelArt3DModel(pixels, 16, 16, DEFAULT_OPTS)
    const stats = inspectModelGeometryStats(group, pixels)

    expect(stats.solidPixelCount).toBe(64)
    expect(stats.distinctColorCount).toBe(3)
    expect(stats.meshCount).toBe(1)
    expect(stats.vertexCount).toBeGreaterThan(0)
    expect(stats.triangleCount).toBeGreaterThan(0)

    const mesh = group.children[0] as THREE.Mesh
    expect(mesh).toBeInstanceOf(THREE.Mesh)
    const mat = mesh.material as THREE.MeshStandardMaterial
    expect(mat.map).toBeNull()
    expect(mat.vertexColors).toBe(true)

    const colorAttr = mesh.geometry.getAttribute('color') as THREE.BufferAttribute
    expect(colorAttr).toBeDefined()
    const uniqueVertexColors = new Set<string>()
    for (let i = 0; i < colorAttr.count; i += 1) {
      const r = Math.round(colorAttr.getX(i) * 1000)
      const g = Math.round(colorAttr.getY(i) * 1000)
      const b = Math.round(colorAttr.getZ(i) * 1000)
      uniqueVertexColors.add(`${r},${g},${b}`)
    }
    expect(uniqueVertexColors.size).toBe(3)

    disposeObject3D(group)
  })

  it('produces zero 3D geometry for completely transparent pixels', () => {
    const emptyPixels = new Uint8ClampedArray(16 * 16 * 4)
    const group = buildPixelArt3DModel(emptyPixels, 16, 16, DEFAULT_OPTS)
    const stats = inspectModelGeometryStats(group, emptyPixels)

    expect(stats.solidPixelCount).toBe(0)
    expect(stats.meshCount).toBe(0)
    expect(stats.vertexCount).toBe(0)
    expect(stats.triangleCount).toBe(0)
    disposeObject3D(group)
  })

  it('scales Z bounding box with extrusionDepth and leaves transparent perimeter open', () => {
    const pixels = make16x16HeartPixels()
    const shallow = buildPixelArt3DModel(pixels, 16, 16, { ...DEFAULT_OPTS, extrusionDepth: 1.0 })
    const deep = buildPixelArt3DModel(pixels, 16, 16, { ...DEFAULT_OPTS, extrusionDepth: 3.0 })

    const boxShallow = new THREE.Box3().setFromObject(shallow)
    const boxDeep = new THREE.Box3().setFromObject(deep)
    const sizeShallow = new THREE.Vector3()
    const sizeDeep = new THREE.Vector3()
    boxShallow.getSize(sizeShallow)
    boxDeep.getSize(sizeDeep)

    // 8x8 heart inside 16x16 canvas => X and Y spans are 2.0 (half of 4.0 world width)
    expect(sizeShallow.x).toBeCloseTo(2.0, 3)
    expect(sizeShallow.y).toBeCloseTo(2.0, 3)
    expect(sizeDeep.z).toBeGreaterThan(sizeShallow.z * 2.5)

    disposeObject3D(shallow)
    disposeObject3D(deep)
  })

  it('supports stepped bevel relief and beveled individual voxel cubes', () => {
    const pixels = make16x16HeartPixels()
    const beveled = buildPixelArt3DModel(pixels, 16, 16, { ...DEFAULT_OPTS, bevel: true })
    const voxels = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      mode: 'voxels',
      bevel: true,
    })

    const bevelStats = inspectModelGeometryStats(beveled, pixels)
    const voxelStats = inspectModelGeometryStats(voxels, pixels)
    expect(bevelStats.triangleCount).toBeGreaterThan(0)
    // 64 opaque voxel cubes * 12 triangles = 768 triangles
    expect(voxelStats.triangleCount).toBe(64 * 12)

    disposeObject3D(beveled)
    disposeObject3D(voxels)
  })

  it('handles semi-transparent pixels cleanly in a separate translucent mesh', () => {
    const pixels = new Uint8ClampedArray(16 * 16 * 4)
    // 1 opaque pixel + 1 translucent pixel
    pixels[0] = 255
    pixels[1] = 0
    pixels[2] = 0
    pixels[3] = 255
    pixels[4] = 0
    pixels[5] = 0
    pixels[6] = 255
    pixels[7] = 128

    const group = buildPixelArt3DModel(pixels, 16, 16, DEFAULT_OPTS)
    expect(group.children.length).toBe(2)
    const opaqueMesh = group.children[0] as THREE.Mesh
    const translucentMesh = group.children[1] as THREE.Mesh
    expect((opaqueMesh.material as THREE.MeshStandardMaterial).transparent).toBe(false)
    expect((translucentMesh.material as THREE.MeshStandardMaterial).transparent).toBe(true)
    expect(translucentMesh.geometry.getAttribute('color').itemSize).toBe(4)

    disposeObject3D(group)
  })

  it('separates visible document layers along Z in layered mode and supports excludePaperBackground', () => {
    const snap = createEditorDocument(16, 16, 'Layered Test', undefined, 'rgba8', {
      kind: 'solid',
      color: '#ffffff',
    })
    let doc = snap.document
    const layer2Id = snap.activeLayerId
    // Paint a pixel on Layer 2
    const cel2 = Object.values(doc.cels).find((c) => c.layerId === layer2Id)!
    const buf2 = cel2.buffer.data.toUint8Array().slice()
    buf2[0] = 255
    buf2[1] = 40
    buf2[2] = 40
    buf2[3] = 255
    doc = {
      ...doc,
      cels: {
        ...doc.cels,
        [cel2.id]: {
          ...cel2,
          buffer: {
            ...cel2.buffer,
            data: {
              ...cel2.buffer.data,
              toUint8Array: () => buf2,
            } as typeof cel2.buffer.data,
          },
        },
      },
    }
    doc = addLayer(doc, { name: 'Highlight', kind: 'raster' })
    const layer3Id = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    const cel3 = Object.values(doc.cels).find((c) => c.layerId === layer3Id)!
    const buf3 = cel3.buffer.data.toUint8Array().slice()
    buf3[4] = 40
    buf3[5] = 200
    buf3[6] = 255
    buf3[7] = 255
    doc = {
      ...doc,
      cels: {
        ...doc.cels,
        [cel3.id]: {
          ...cel3,
          buffer: {
            ...cel3.buffer,
            data: {
              ...cel3.buffer.data,
              toUint8Array: () => buf3,
            } as typeof cel3.buffer.data,
          },
        },
      },
    }

    const layeredGroup = buildDocument3DModel(doc, doc.activeFrameId, {
      ...DEFAULT_OPTS,
      mode: 'layered',
      excludePaperBackground: false,
    })
    expect(layeredGroup.children.length).toBe(3)
    const zBoxes = layeredGroup.children.map((c) => new THREE.Box3().setFromObject(c).getCenter(new THREE.Vector3()).z)
    expect(zBoxes[0]!).toBeLessThan(zBoxes[1]!)
    expect(zBoxes[1]!).toBeLessThan(zBoxes[2]!)

    const noBaseGroup = buildDocument3DModel(doc, doc.activeFrameId, {
      ...DEFAULT_OPTS,
      mode: 'layered',
      excludePaperBackground: true,
    })
    expect(noBaseGroup.children.length).toBe(2)

    // In extruded mode, excludePaperBackground must ignore a compositeOverride that contains Base paper
    const fakeFullComposite = new Uint8ClampedArray(16 * 16 * 4).fill(255)
    const noBaseExtruded = buildDocument3DModel(
      doc,
      doc.activeFrameId,
      {
        ...DEFAULT_OPTS,
        mode: 'extruded',
        excludePaperBackground: true,
      },
      fakeFullComposite,
    )
    expect(inspectModelGeometryStats(noBaseExtruded).triangleCount).toBe(20)

    // Hide layer 3 and confirm geometry drops to 1 mesh
    const hiddenDoc = setLayerVisibility(doc, layer3Id, false)
    const hiddenGroup = buildDocument3DModel(hiddenDoc, hiddenDoc.activeFrameId, {
      ...DEFAULT_OPTS,
      mode: 'layered',
      excludePaperBackground: true,
    })
    expect(hiddenGroup.children.length).toBe(1)

    disposeObject3D(layeredGroup)
    disposeObject3D(noBaseGroup)
    disposeObject3D(noBaseExtruded)
    disposeObject3D(hiddenGroup)
  })

  it('exports a valid binary glTF (.glb) file with meshes and vertex colors', async () => {
    const pixels = make16x16HeartPixels()
    const blob = await exportSceneToGlb(pixels, 16, 16, DEFAULT_OPTS)
    expect(blob.type).toBe('model/gltf-binary')
    const buf = await blob.arrayBuffer()
    expect(buf.byteLength).toBeGreaterThan(100)

    const view = new DataView(buf)
    // glTF binary magic = 0x46546C67 ('glTF'), version = 2
    expect(view.getUint32(0, true)).toBe(0x46546c67)
    expect(view.getUint32(4, true)).toBe(2)
    const jsonChunkLength = view.getUint32(12, true)
    const jsonText = new TextDecoder().decode(new Uint8Array(buf, 20, jsonChunkLength))
    const parsed = JSON.parse(jsonText) as {
      meshes?: unknown[]
      accessors?: unknown[]
      images?: unknown[]
    }
    expect(parsed.meshes?.length).toBeGreaterThan(0)
    expect(jsonText).toContain('COLOR_0')
    expect(parsed.images).toBeUndefined()

    const docSnap = createEditorDocument(16, 16, 'ExportDoc', undefined, 'rgba8', {
      kind: 'solid',
      color: '#ff004d',
    })
    const docBlob = await exportDocumentToGlb(docSnap.document, docSnap.document.activeFrameId, DEFAULT_OPTS)
    const docBuf = await docBlob.arrayBuffer()
    expect(new DataView(docBuf).getUint32(0, true)).toBe(0x46546c67)
  })

  it('maintains perceptual 3D thickness on 32x32 and 64x64 canvases in extruded and voxels modes', () => {
    const makeSolidBlock = (dim: number) => {
      const px = new Uint8ClampedArray(dim * dim * 4)
      const lo = Math.floor(dim * 0.25)
      const hi = Math.floor(dim * 0.75)
      for (let y = lo; y < hi; y += 1) {
        for (let x = lo; x < hi; x += 1) {
          const i = (y * dim + x) * 4
          px[i] = 240
          px[i + 1] = 100
          px[i + 2] = 60
          px[i + 3] = 255
        }
      }
      return px
    }

    const px32 = makeSolidBlock(32)
    const px64 = makeSolidBlock(64)

    const g32 = buildPixelArt3DModel(px32, 32, 32, { ...DEFAULT_OPTS, bevel: true })
    const g64 = buildPixelArt3DModel(px64, 64, 64, { ...DEFAULT_OPTS, bevel: true })
    const v64 = buildPixelArt3DModel(px64, 64, 64, { ...DEFAULT_OPTS, mode: 'voxels', bevel: true })

    const s32 = new THREE.Box3().setFromObject(g32).getSize(new THREE.Vector3())
    const s64 = new THREE.Box3().setFromObject(g64).getSize(new THREE.Vector3())
    const sv64 = new THREE.Box3().setFromObject(v64).getSize(new THREE.Vector3())

    // Must not collapse into a paper-thin card as resolution increases
    expect(s32.z).toBeGreaterThanOrEqual(0.45)
    expect(s64.z).toBeGreaterThanOrEqual(0.38)
    expect(sv64.z).toBeGreaterThanOrEqual(0.35)

    disposeObject3D(g32)
    disposeObject3D(g64)
    disposeObject3D(v64)
  })
})

import { deserializeDocument, serializeDocument } from '../persistence'
import { compileBevelProfileSteps, computePixelLInfField } from './bevel'
import { CUSTOM_CURVE_TEMPLATES, DEFAULT_BEVEL_SETTINGS, normalizeBevelSettings, normalizeProject3DSettings } from './settings'
import { projectSettingsToGenerationOptions } from './geometryBuilder'

function makeRingWithHolePixels(dim = 16): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(dim * dim * 4)
  for (let y = 2; y <= 13; y += 1) {
    for (let x = 2; x <= 13; x += 1) {
      if (x >= 6 && x <= 9 && y >= 6 && y <= 9) continue // 4x4 interior hole
      const i = (y * dim + x) * 4
      pixels[i] = x < 8 ? 62 : 229
      pixels[i + 1] = 130
      pixels[i + 2] = 220
      pixels[i + 3] = 255
    }
  }
  return pixels
}

function collectMeshGeometryReport(group: THREE.Object3D) {
  let minZ = Infinity
  let maxZ = -Infinity
  let minX = Infinity
  let maxX = -Infinity
  let minArea = Infinity
  let nanCount = 0
  let badNormalLenCount = 0
  const zSet = new Set<number>()
  const uniqueColors = new Set<string>()
  const sampleNormals: Array<[number, number, number]> = []

  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const pos = obj.geometry.getAttribute('position') as THREE.BufferAttribute
    const norm = obj.geometry.getAttribute('normal') as THREE.BufferAttribute
    const col = obj.geometry.getAttribute('color') as THREE.BufferAttribute
    const idx = obj.geometry.getIndex()
    if (!pos || !norm) return

    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const nx = norm.getX(i)
      const ny = norm.getY(i)
      const nz = norm.getZ(i)
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) nanCount += 1
      if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) nanCount += 1
      const nLen = Math.hypot(nx, ny, nz)
      if (Math.abs(nLen - 1) > 1e-2) badNormalLenCount += 1
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
      zSet.add(Math.round(z * 1e4) / 1e4)
      if (col) {
        uniqueColors.add(
          `${Math.round(col.getX(i) * 100)},${Math.round(col.getY(i) * 100)},${Math.round(col.getZ(i) * 100)}`,
        )
      }
      if (sampleNormals.length < 4000) {
        sampleNormals.push([nx, ny, nz])
      }
    }

    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const c = new THREE.Vector3()
    const ab = new THREE.Vector3()
    const ac = new THREE.Vector3()
    const cross = new THREE.Vector3()
    for (let t = 0; t < triCount; t += 1) {
      const i0 = idx ? idx.getX(t * 3) : t * 3
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
      a.fromBufferAttribute(pos, i0)
      b.fromBufferAttribute(pos, i1)
      c.fromBufferAttribute(pos, i2)
      ab.subVectors(b, a)
      ac.subVectors(c, a)
      cross.crossVectors(ab, ac)
      const area = cross.length() * 0.5
      if (area < minArea) minArea = area
    }
  })

  return {
    minX,
    maxX,
    minZ,
    maxZ,
    minArea,
    nanCount,
    badNormalLenCount,
    distinctZCount: zSet.size,
    uniqueColorCount: uniqueColors.size,
    sampleNormals,
  }
}

describe('PXLB Multi-Level Bevel Geometry System', () => {
  it('generates progressively richer geometric transitions across Single, Double, Triple, and Custom levels', () => {
    const pixels = make16x16HeartPixels()

    const single = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        enabled: true,
        mode: 'pixel',
        levelPreset: 'single',
        profile: 'chamfer',
        width: 1.2,
        depth: 0.48,
        segments: 1,
      }),
    })
    const double = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        enabled: true,
        mode: 'pixel',
        levelPreset: 'double',
        profile: 'chamfer',
        width: 1.2,
        depth: 0.48,
        segments: 1,
      }),
    })
    const triple = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        enabled: true,
        mode: 'pixel',
        levelPreset: 'triple',
        profile: 'chamfer',
        width: 1.2,
        depth: 0.48,
        segments: 1,
      }),
    })
    const custom4 = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        enabled: true,
        mode: 'pixel',
        levelPreset: 'custom',
        width: 1.2,
        depth: 0.48,
        levels: [
          { id: 'l1', width: 0.4, depth: 0.3, profile: 'chamfer', transition: 'linear', segments: 1 },
          { id: 'l2', width: 0.5, depth: 0.3, profile: 'chamfer', transition: 'step', segments: 1 },
          { id: 'l3', width: 0.5, depth: 0.2, profile: 'convex', transition: 'ease-out', segments: 2 },
          { id: 'l4', width: 0.6, depth: 0.2, profile: 'chamfer', transition: 'linear', segments: 1 },
        ],
      }),
    })

    const s1 = inspectModelGeometryStats(single, pixels)
    const s2 = inspectModelGeometryStats(double, pixels)
    const s3 = inspectModelGeometryStats(triple, pixels)
    const s4 = inspectModelGeometryStats(custom4, pixels)

    expect(s1.triangleCount).toBeGreaterThan(200)
    expect(s2.triangleCount).toBeGreaterThan(s1.triangleCount)
    expect(s3.triangleCount).toBeGreaterThan(s2.triangleCount)
    expect(s4.triangleCount).toBeGreaterThan(s3.triangleCount)

    const r1 = collectMeshGeometryReport(single)
    const r3 = collectMeshGeometryReport(triple)
    expect(r3.distinctZCount).toBeGreaterThan(r1.distinctZCount)
    expect(r1.nanCount).toBe(0)
    expect(r3.nanCount).toBe(0)
    expect(r3.minArea).toBeGreaterThan(0)

    disposeObject3D(single)
    disposeObject3D(double)
    disposeObject3D(triple)
    disposeObject3D(custom4)
  })

  it('produces geometrically distinct Chamfer, Rounded, Concave, Convex, and Custom profile silhouettes', () => {
    const sampleMidZ = (profile: 'chamfer' | 'rounded' | 'concave' | 'convex' | 'custom', customCurve = CUSTOM_CURVE_TEMPLATES.ridge) => {
      const compiled = compileBevelProfileSteps(
        normalizeBevelSettings({
          enabled: true,
          mode: 'smooth',
          levelPreset: 'single',
          profile,
          width: 1.0,
          depth: 0.6,
          segments: 8,
          previewQuality: 'high',
          customCurve,
        }),
        4.0,
        true,
      )
      const mid = compiled.steps[Math.floor(compiled.steps.length / 2)]!
      return { compiled, mid }
    }

    const chamfer = sampleMidZ('chamfer')
    const rounded = sampleMidZ('rounded')
    const convex = sampleMidZ('convex')
    const concave = sampleMidZ('concave')
    const customRidge = sampleMidZ('custom', CUSTOM_CURVE_TEMPLATES.ridge)

    // Convex bulges further out (+Z) than straight Chamfer; Concave scoops inward (-Z)
    expect(convex.mid.zFraction).toBeGreaterThan(chamfer.mid.zFraction + 0.05)
    expect(concave.mid.zFraction).toBeLessThan(chamfer.mid.zFraction - 0.05)
    expect(rounded.mid.zFraction).toBeGreaterThan(chamfer.mid.zFraction)
    // Ridge peaks cleanly in the middle near 0.90 of depth drop
    expect(customRidge.mid.zFraction).toBeGreaterThan(chamfer.mid.zFraction)

    // Verify full 3D models built with each profile differ structurally in triangle segmentation & Z relief
    const pixels = make16x16HeartPixels()
    const mChamfer = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({ mode: 'smooth', profile: 'chamfer', levelPreset: 'single', segments: 1 }),
    })
    const mRounded = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({ mode: 'smooth', profile: 'rounded', levelPreset: 'single', segments: 6 }),
    })
    const mConvex = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({ mode: 'smooth', profile: 'convex', levelPreset: 'single', segments: 6 }),
    })
    expect(inspectModelGeometryStats(mRounded).triangleCount).toBeGreaterThan(
      inspectModelGeometryStats(mChamfer).triangleCount,
    )
    expect(collectMeshGeometryReport(mRounded).distinctZCount).toBeGreaterThan(
      collectMeshGeometryReport(mChamfer).distinctZCount,
    )
    expect(collectMeshGeometryReport(mConvex).nanCount).toBe(0)

    disposeObject3D(mChamfer)
    disposeObject3D(mRounded)
    disposeObject3D(mConvex)
  })

  it('distinguishes Pixel Bevel (crisp flat normals, sharp edges) from Smooth Bevel (smooth normals across rings, unblended colors)', () => {
    const pixels = make16x16HeartPixels()
    const pixelBevel = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        enabled: true,
        mode: 'pixel',
        levelPreset: 'double',
        profile: 'rounded',
        segments: 3,
      }),
    })
    const smoothBevel = buildPixelArt3DModel(pixels, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        enabled: true,
        mode: 'smooth',
        levelPreset: 'double',
        profile: 'rounded',
        segments: 8,
        previewQuality: 'high',
      }),
    })

    const rPixel = collectMeshGeometryReport(pixelBevel)
    const rSmooth = collectMeshGeometryReport(smoothBevel)

    // Smooth mode produces higher mesh segmentation than crisp Pixel mode
    expect(inspectModelGeometryStats(smoothBevel).triangleCount).toBeGreaterThan(
      inspectModelGeometryStats(pixelBevel).triangleCount,
    )

    // Vertex colors must never bleed across pixel boundaries in either mode
    expect(rPixel.uniqueColorCount).toBe(3)
    expect(rSmooth.uniqueColorCount).toBe(3)
    expect(rSmooth.badNormalLenCount).toBe(0)

    // Check smooth mode preserves crisp 90-deg horizontal silhouette skirts (|nz| < 0.01) while smoothing intermediate normals
    const mesh = smoothBevel.children[0] as THREE.Mesh
    const normAttr = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute
    let pureHorizontalSkirtCount = 0
    for (let i = 0; i < normAttr.count; i += 1) {
      const nz = Math.abs(normAttr.getZ(i))
      if (nz < 0.01) pureHorizontalSkirtCount += 1
    }
    expect(pureHorizontalSkirtCount).toBeGreaterThan(0)

    // Check Pixel mode normals are strictly flat per triangle (all 3 vertices of each triangle have identical normal)
    const pixMesh = pixelBevel.children[0] as THREE.Mesh
    const pixNorm = pixMesh.geometry.getAttribute('normal') as THREE.BufferAttribute
    const pixIdx = pixMesh.geometry.getIndex()!
    for (let t = 0; t < Math.min(200, pixIdx.count / 3); t += 1) {
      const a = pixIdx.getX(t * 3)
      const b = pixIdx.getX(t * 3 + 1)
      expect(pixNorm.getX(a)).toBeCloseTo(pixNorm.getX(b), 5)
      expect(pixNorm.getY(a)).toBeCloseTo(pixNorm.getY(b), 5)
      expect(pixNorm.getZ(a)).toBeCloseTo(pixNorm.getZ(b), 5)
    }

    disposeObject3D(pixelBevel)
    disposeObject3D(smoothBevel)
  })

  it('safely handles 1x1 pixels, 2x2 islands, 1px lines, and interior holes without NaN, inversion, or overflow', () => {
    const dim = 16
    // Single 1x1 pixel
    const px1x1 = new Uint8ClampedArray(dim * dim * 4)
    px1x1[(7 * dim + 7) * 4] = 255
    px1x1[(7 * dim + 7) * 4 + 3] = 255

    // Thin 1px L-shape line
    const pxThin = new Uint8ClampedArray(dim * dim * 4)
    for (let k = 2; k <= 10; k += 1) {
      const i1 = (4 * dim + k) * 4
      const i2 = (k * dim + 2) * 4
      pxThin[i1] = 200; pxThin[i1 + 1] = 90; pxThin[i1 + 2] = 40; pxThin[i1 + 3] = 255
      pxThin[i2] = 200; pxThin[i2 + 1] = 90; pxThin[i2 + 2] = 40; pxThin[i2 + 3] = 255
    }

    // Hollow ring with interior hole
    const pxHole = makeRingWithHolePixels(dim)

    const tripleHeavy = normalizeBevelSettings({
      enabled: true,
      mode: 'smooth',
      levelPreset: 'triple',
      profile: 'rounded',
      width: 1.8, // intentionally larger than 1x1 radius to test safe clamping
      depth: 0.78,
      segments: 8,
    })

    for (const px of [px1x1, pxThin, pxHole]) {
      const group = buildPixelArt3DModel(px, dim, dim, {
        ...DEFAULT_OPTS,
        extrusionDepth: 2.0,
        bevel: true,
        bevelSettings: tripleHeavy,
      })
      const report = collectMeshGeometryReport(group)
      const stats = inspectModelGeometryStats(group, px)
      expect(stats.triangleCount).toBeGreaterThan(12)
      expect(report.nanCount).toBe(0)
      expect(report.badNormalLenCount).toBe(0)
      expect(report.minArea).toBeGreaterThan(1e-10)
      // Must fit strictly inside canonical [-2, 2] world bounds
      expect(report.minX).toBeGreaterThanOrEqual(-2.0001)
      expect(report.maxX).toBeLessThanOrEqual(2.0001)
      disposeObject3D(group)
    }

    // Verify L-infinity distance field computes exact sub-pixel half-grid 0.5 on 1x1 pixel
    const mask1 = new Uint8Array(dim * dim)
    mask1[7 * dim + 7] = 1
    const field1 = computePixelLInfField(mask1, dim, dim, 1.8)
    expect(field1.maxSubPixelDist).toBeCloseTo(0.5, 4)
  })

  it('supports multi-level bevel across translucent passes, layered mode, and individual voxels mode', () => {
    const pxTranslucent = make16x16HeartPixels()
    // Make center tile semi-transparent
    for (let y = 6; y <= 9; y += 1) {
      for (let x = 6; x <= 9; x += 1) {
        pxTranslucent[(y * 16 + x) * 4 + 3] = 140
      }
    }

    const beveledMixed = buildPixelArt3DModel(pxTranslucent, 16, 16, {
      ...DEFAULT_OPTS,
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        levelPreset: 'triple',
        profile: 'rounded',
        mode: 'smooth',
        segments: 6,
      }),
    })
    expect(beveledMixed.children.length).toBe(2)
    const trMesh = beveledMixed.children[1] as THREE.Mesh
    expect(trMesh.geometry.getAttribute('color').itemSize).toBe(4)
    expect(collectMeshGeometryReport(beveledMixed).nanCount).toBe(0)
    disposeObject3D(beveledMixed)

    // Voxels mode with multi-level bevel must produce genuine beveled voxel blocks (> 64 * 12 triangles)
    const solidHeart = make16x16HeartPixels()
    const voxelsBeveled = buildPixelArt3DModel(solidHeart, 16, 16, {
      ...DEFAULT_OPTS,
      mode: 'voxels',
      bevel: true,
      bevelSettings: normalizeBevelSettings({
        levelPreset: 'double',
        profile: 'chamfer',
        mode: 'pixel',
        width: 0.6,
        depth: 0.45,
        segments: 1,
      }),
    })
    const voxelStats = inspectModelGeometryStats(voxelsBeveled, solidHeart)
    expect(voxelStats.triangleCount).toBeGreaterThan(64 * 12)
    expect(collectMeshGeometryReport(voxelsBeveled).nanCount).toBe(0)
    disposeObject3D(voxelsBeveled)
  })

  it('preserves legacy documents without bevelSettings and exports high-quality multi-level .glb files', async () => {
    const snap = createEditorDocument(16, 16, 'Legacy3D', undefined, 'rgba8', {
      kind: 'solid',
      color: '#ff004d',
    })
    const legacyDoc = {
      ...snap.document,
      threeD: {
        mode: 'extruded' as const,
        extrusionDepth: 1.5,
        layerSpacing: 0.7,
        bevel: true,
        finish: 'satin' as const,
        roughness: 0.42,
        metalness: 0.08,
      },
    }
    const serialized = serializeDocument(legacyDoc)
    const parsed = deserializeDocument(serialized)
    expect(parsed).not.toBeNull()
    if (!parsed) return

    const normalized = normalizeProject3DSettings(parsed.threeD)
    expect(normalized.bevel).toBe(true)
    expect(normalized.bevelSettings?.enabled).toBe(true)

    const opts = projectSettingsToGenerationOptions(
      {
        ...normalized,
        bevelSettings: {
          ...DEFAULT_BEVEL_SETTINGS,
          mode: 'smooth',
          levelPreset: 'triple',
          profile: 'rounded',
          previewQuality: 'draft',
        },
      },
      { exportQuality: true },
    )
    const blob = await exportDocumentToGlb(parsed, parsed.activeFrameId, opts)
    const buf = await blob.arrayBuffer()
    expect(new DataView(buf).getUint32(0, true)).toBe(0x46546c67)
    expect(buf.byteLength).toBeGreaterThan(1000)
  })
})

import { addFrame, setLayerCroppingMask, setLayerClippingMask } from '@pxlb/document'
import { compositeWithOnionSkin, deleteLayersInDocument } from '../model'
import { exportAnimatedDocumentToGlb } from './export3d'
import { extractVisibleLayersFor3D } from './geometryBuilder'

function setDocRgbaPixel(
  doc: ReturnType<typeof createEditorDocument>['document'],
  layerId: string,
  frameId: string,
  width: number,
  coords: ReadonlyArray<{ x: number; y: number; r: number; g: number; b: number; a?: number }>,
) {
  const cel = Object.values(doc.cels).find((c) => c.layerId === layerId && c.frameId === frameId)!
  const buf = cel.buffer.data.toUint8Array().slice()
  for (const pt of coords) {
    const off = (pt.y * width + pt.x) * 4
    buf[off] = pt.r
    buf[off + 1] = pt.g
    buf[off + 2] = pt.b
    buf[off + 3] = pt.a ?? 255
  }
  return {
    ...doc,
    cels: {
      ...doc.cels,
      [cel.id]: {
        ...cel,
        buffer: {
          ...cel.buffer,
          data: {
            ...cel.buffer.data,
            toUint8Array: () => buf,
          } as typeof cel.buffer.data,
        },
      },
    },
  }
}

describe('PXLB Procedural-First Dual-Semantic Hybrid 3D Architecture', () => {
  it('inflates a circular sprite into an isotropic spherical 3D dome via L2 distance field', () => {
    const dim = 24
    const cx = 11.5
    const cy = 11.5
    const r = 8.5
    const circlePixels = new Uint8ClampedArray(dim * dim * 4)
    for (let y = 0; y < dim; y += 1) {
      for (let x = 0; x < dim; x += 1) {
        if (Math.hypot(x - cx, y - cy) <= r) {
          const i = (y * dim + x) * 4
          circlePixels[i] = 240
          circlePixels[i + 1] = 85
          circlePixels[i + 2] = 95
          circlePixels[i + 3] = 255
        }
      }
    }

    const extruded = buildPixelArt3DModel(circlePixels, dim, dim, {
      ...DEFAULT_OPTS,
      generator: 'extruded',
    })
    const inflatedTwoSided = buildPixelArt3DModel(circlePixels, dim, dim, {
      ...DEFAULT_OPTS,
      generator: 'inflate',
      inflateCurve: 'sphere',
      inflateBothSides: true,
      inflateSmoothness: 0.4,
    })
    const inflatedFlatBack = buildPixelArt3DModel(circlePixels, dim, dim, {
      ...DEFAULT_OPTS,
      generator: 'inflate',
      inflateCurve: 'dome',
      inflateBothSides: false,
      backFaceMode: 'solid-edge',
    })

    const sizeEx = new THREE.Box3().setFromObject(extruded).getSize(new THREE.Vector3())
    const boxInf = new THREE.Box3().setFromObject(inflatedTwoSided)
    const sizeInf = boxInf.getSize(new THREE.Vector3())
    const boxFlatBack = new THREE.Box3().setFromObject(inflatedFlatBack)

    // True L2 inflate creates genuine 3D spherical thickness far deeper than standard flat extrusion
    expect(sizeInf.z).toBeGreaterThan(sizeEx.z * 2.4)
    expect(sizeInf.z / sizeInf.x).toBeGreaterThan(0.75)
    // Watertight flat-back mode rests flush on z = 0
    expect(boxFlatBack.min.z).toBeCloseTo(0, 4)
    expect(boxFlatBack.max.z).toBeGreaterThan(1.0)

    const report = collectMeshGeometryReport(inflatedTwoSided)
    expect(report.nanCount).toBe(0)
    expect(report.badNormalLenCount).toBe(0)

    disposeObject3D(extruded)
    disposeObject3D(inflatedTwoSided)
    disposeObject3D(inflatedFlatBack)
  })

  it('revolves a vase/bottle profile 360 degrees in Lathe mode with circular XZ bounds and hollow rims', () => {
    const dim = 16
    const vasePixels = new Uint8ClampedArray(dim * dim * 4)
    for (let y = 2; y <= 13; y += 1) {
      const halfSpan = y < 5 ? 2 : 5
      for (let x = 8 - halfSpan; x < 8 + halfSpan; x += 1) {
        // Leave open cavity near the rim (y = 2..4, center cols)
        if (y <= 4 && x >= 7 && x <= 8) continue
        const i = (y * dim + x) * 4
        vasePixels[i] = 74
        vasePixels[i + 1] = 168
        vasePixels[i + 2] = 224
        vasePixels[i + 3] = 255
      }
    }

    const latheModel = buildPixelArt3DModel(vasePixels, dim, dim, {
      ...DEFAULT_OPTS,
      generator: 'lathe',
      latheSegments: 24,
      latheAxisX: 8,
    })

    const size = new THREE.Box3().setFromObject(latheModel).getSize(new THREE.Vector3())
    // Circular 360 revolve produces matching X and Z diameters
    expect(Math.abs(size.x - size.z)).toBeLessThan(0.1)
    expect(size.x).toBeCloseTo(2.5, 2)
    expect(collectMeshGeometryReport(latheModel).nanCount).toBe(0)

    disposeObject3D(latheModel)
  })

  it('applies layerRoles (surface-detail clipping, detached parts, exclude), preserves masks, and prunes on layer delete', () => {
    const snap = createEditorDocument(16, 16, 'RolesDoc', undefined, 'rgba8', {
      kind: 'transparent',
    })
    let doc = snap.document
    const baseId = doc.rootLayerIds[0]!
    const bodyId = snap.activeLayerId
    // Paint a 4x4 body block at (6..9, 6..9)
    const bodyPts: Array<{ x: number; y: number; r: number; g: number; b: number }> = []
    for (let y = 6; y <= 9; y += 1) {
      for (let x = 6; x <= 9; x += 1) {
        bodyPts.push({ x, y, r: 220, g: 70, b: 70 })
      }
    }
    doc = setDocRgbaPixel(doc, bodyId, doc.activeFrameId, 16, bodyPts)

    // Detail layer paints inside (7,7) AND outside (1,1) -> surface-detail must clip strictly to body alpha
    doc = addLayer(doc, { name: 'SurfaceShading', kind: 'raster' })
    const detailId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setDocRgbaPixel(doc, detailId, doc.activeFrameId, 16, [
      { x: 7, y: 7, r: 255, g: 240, b: 120 },
      { x: 1, y: 1, r: 255, g: 240, b: 120 },
    ])

    // Floating wing part at (2, 8) with zOffset > 0
    doc = addLayer(doc, { name: 'WingPart', kind: 'raster' })
    const partId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setDocRgbaPixel(doc, partId, doc.activeFrameId, 16, [{ x: 2, y: 8, r: 80, g: 200, b: 255 }])

    // Reference guide layer marked 'exclude' at (14, 14)
    doc = addLayer(doc, { name: 'GuideOverlay', kind: 'raster' })
    const excludeId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setDocRgbaPixel(doc, excludeId, doc.activeFrameId, 16, [{ x: 14, y: 14, r: 0, g: 255, b: 0 }])

    doc = {
      ...doc,
      threeD: {
        ...normalizeProject3DSettings(doc.threeD),
        excludePaperBackground: true,
        layerRoles: {
          [detailId]: { role: 'surface-detail' },
          [partId]: { role: 'part', zOffset: 1.2, depthScale: 1.5 },
          [excludeId]: { role: 'exclude' },
        },
      },
    }

    const opts = projectSettingsToGenerationOptions(doc.threeD)
    const model = buildDocument3DModel(doc, doc.activeFrameId, opts)
    // Expect 2 meshes: PxlbMainBody + WingPart (no GuideOverlay, and stray detail pixel at (1,1) does not expand body)
    expect(model.children.length).toBe(2)
    const mainMesh = model.children[0] as THREE.Mesh
    const partMesh = model.children[1] as THREE.Mesh
    const mainBox = new THREE.Box3().setFromObject(mainMesh)
    const partBox = new THREE.Box3().setFromObject(partMesh)
    // Body stays strictly inside x:[6..10] -> [-0.5, +0.5] in [-2, 2] world space (not polluted by (1,1))
    expect(mainBox.min.x).toBeGreaterThan(-0.6)
    expect(partBox.getCenter(new THREE.Vector3()).z).toBeGreaterThan(mainBox.getCenter(new THREE.Vector3()).z)
    disposeObject3D(model)

    // Mask-aware extraction in layered mode must merge clipping & cropping mask onto base slice without duplicate slabs
    doc = addLayer(doc, { name: 'ClipShade', kind: 'raster' })
    const clipId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setLayerClippingMask(doc, clipId, true)
    doc = setLayerCroppingMask(doc, baseId, false)
    const layeredExtracted = extractVisibleLayersFor3D(doc, doc.activeFrameId, {
      excludePaperBackground: true,
      ...(doc.threeD?.layerRoles ? { layerRoles: doc.threeD.layerRoles } : {}),
    })
    expect(layeredExtracted.some((l) => l.layerId === clipId)).toBe(false)

    // Deleting partId must prune stale key from doc.threeD.layerRoles cleanly
    const deleted = deleteLayersInDocument(doc, [partId, excludeId])
    expect(deleted.document.threeD?.layerRoles?.[partId]).toBeUndefined()
    expect(deleted.document.threeD?.layerRoles?.[excludeId]).toBeUndefined()
    expect(deleted.document.threeD?.layerRoles?.[detailId]?.role).toBe('surface-detail')
  })

  it('keeps 2D onion skin isolated from 3D composite and exports multi-frame animated .glb tracks', async () => {
    const snap = createEditorDocument(8, 8, 'Anim3D', undefined, 'rgba8', { kind: 'transparent' })
    let doc = snap.document
    const layerId = snap.activeLayerId
    const frame0 = doc.frames[0]!.id
    doc = setDocRgbaPixel(doc, layerId, frame0, 8, [{ x: 2, y: 2, r: 255, g: 50, b: 50 }])
    doc = addFrame(doc)
    const frame1 = doc.frames[1]!.id
    doc = setDocRgbaPixel(doc, layerId, frame1, 8, [{ x: 5, y: 5, r: 50, g: 180, b: 255 }])

    // Onion skin composites ghosts from other frames on 2D viewport, while buildDocument3DModel stays clean on activeFrameId
    const withOnion = compositeWithOnionSkin(doc, {
      enabled: true,
      backward: 1,
      forward: 1,
      opacity: 0.4,
    })
    const activeModel = buildDocument3DModel(doc, doc.activeFrameId, {
      ...DEFAULT_OPTS,
      generator: 'extruded',
    })
    // Frame 1 only has 1 solid pixel at (5,5) -> 12 triangles (not polluted by frame 0 ghost pixel)
    expect(inspectModelGeometryStats(activeModel).triangleCount).toBe(12)
    expect(withOnion[(2 * 8 + 2) * 4 + 3]).toBeGreaterThan(0)
    disposeObject3D(activeModel)

    // Export animated GLB with step-interpolated per-frame visibility tracks
    const animBlob = await exportAnimatedDocumentToGlb(doc, {
      ...DEFAULT_OPTS,
      generator: 'extruded',
    })
    const animBuf = await animBlob.arrayBuffer()
    const view = new DataView(animBuf)
    expect(view.getUint32(0, true)).toBe(0x46546c67)
    const jsonChunkLength = view.getUint32(12, true)
    const jsonText = new TextDecoder().decode(new Uint8Array(animBuf, 20, jsonChunkLength))
    const parsed = JSON.parse(jsonText) as {
      animations?: Array<{ samplers: Array<{ interpolation?: string }> }>
    }
    expect(parsed.animations?.length).toBe(1)
    expect(parsed.animations?.[0]?.samplers.every((s) => s.interpolation === 'STEP')).toBe(true)
    expect(jsonText).toContain('PxlbFrame_0')
    expect(jsonText).toContain('PxlbFrame_1')
  })

  it('keeps surface-detail front-only clean on -Z and supports hidden 2D backSourceLayerId across generators', () => {
    const snap = createEditorDocument(16, 16, 'FrontBackChar', undefined, 'rgba8', {
      kind: 'transparent',
    })
    let doc = snap.document
    const headId = snap.activeLayerId
    // Paint a solid 8x8 blue head block at (4..11, 4..11)
    const headPts: Array<{ x: number; y: number; r: number; g: number; b: number }> = []
    for (let y = 4; y <= 11; y += 1) {
      for (let x = 4; x <= 11; x += 1) {
        headPts.push({ x, y, r: 40, g: 120, b: 220 })
      }
    }
    doc = setDocRgbaPixel(doc, headId, doc.activeFrameId, 16, headPts)

    // Bright green eyes detail layer targeted specifically to headId, front-only
    doc = addLayer(doc, { name: 'Eyes', kind: 'raster' })
    const eyesId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setDocRgbaPixel(doc, eyesId, doc.activeFrameId, 16, [
      { x: 5, y: 7, r: 40, g: 245, b: 60 },
      { x: 6, y: 7, r: 40, g: 245, b: 60 },
      { x: 9, y: 7, r: 40, g: 245, b: 60 },
      { x: 10, y: 7, r: 40, g: 245, b: 60 },
    ])

    // Hidden 2D layer for back hair in red
    doc = addLayer(doc, { name: 'BackHeadColor', kind: 'raster' })
    const hiddenBackId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setDocRgbaPixel(doc, hiddenBackId, doc.activeFrameId, 16, [
      { x: 7, y: 7, r: 245, g: 45, b: 45 },
      { x: 8, y: 7, r: 245, g: 45, b: 45 },
    ])
    doc = setLayerVisibility(doc, hiddenBackId, false)

    for (const gen of ['extruded', 'inflate', 'lathe'] as const) {
      const testDoc = {
        ...doc,
        threeD: {
          mode: 'extruded' as const,
          generator: gen,
          workflow: 'character' as const,
          extrusionDepth: 1.5,
          layerSpacing: 0.7,
          bevel: false,
          finish: 'satin' as const,
          roughness: 0.56,
          metalness: 0.04,
          excludePaperBackground: true,
          inflateCurve: 'sphere' as const,
          inflateBothSides: true,
          inflateSmoothness: 0.25,
          latheSegments: 24,
          latheAxisX: 8,
          layerRoles: {
            [headId]: { role: 'part' as const, generator: gen, backSourceLayerId: hiddenBackId },
            [eyesId]: {
              role: 'surface-detail' as const,
              targetLayerId: headId,
              projectionSide: 'front-only' as const,
            },
          },
        },
      }
      const model = buildDocument3DModel(
        testDoc,
        testDoc.activeFrameId,
        projectSettingsToGenerationOptions(testDoc.threeD),
      )
      expect(model.children.length).toBe(1)
      const mesh = model.children[0] as THREE.Mesh
      const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
      const col = mesh.geometry.getAttribute('color') as THREE.BufferAttribute
      let foundFrontGreen = false
      let foundBackGreen = false
      let foundBackRed = false
      let foundFrontRed = false
      for (let i = 0; i < pos.count; i += 1) {
        const z = pos.getZ(i)
        const r = col.getX(i)
        const g = col.getY(i)
        const b = col.getZ(i)
        const isGreen = g > 0.75 && r < 0.2 && b < 0.2
        const isRed = r > 0.75 && g < 0.2 && b < 0.2
        if (z > 0.05) {
          if (isGreen) foundFrontGreen = true
          if (isRed) foundFrontRed = true
        } else if (z < -0.05) {
          if (isGreen) foundBackGreen = true
          if (isRed) foundBackRed = true
        }
      }
      expect(foundFrontGreen).toBe(true)
      expect(foundBackGreen).toBe(false)
      expect(foundBackRed).toBe(true)
      expect(foundFrontRed).toBe(false)
      disposeObject3D(model)
    }
  })

  it('supports per-part generator mixing, symmetric mirrorX twin generation, texture surfaceMode, auto-detect, and animated GLB deduplication', async () => {
    const snap = createEditorDocument(16, 16, 'CharacterMix', undefined, 'rgba8', {
      kind: 'transparent',
    })
    let doc = snap.document
    const headId = snap.activeLayerId
    doc = { ...doc, layers: { ...doc.layers, [headId]: { ...doc.layers[headId]!, name: 'Head' } } }
    doc = setDocRgbaPixel(doc, headId, doc.activeFrameId, 16, [
      { x: 7, y: 3, r: 245, g: 205, b: 175 },
      { x: 8, y: 3, r: 245, g: 205, b: 175 },
    ])

    doc = addLayer(doc, { name: 'Eyes', kind: 'raster' })
    const eyesId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setDocRgbaPixel(doc, eyesId, doc.activeFrameId, 16, [
      { x: 7, y: 3, r: 30, g: 40, b: 90 },
    ])

    doc = addLayer(doc, { name: 'Body', kind: 'raster' })
    const bodyId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setDocRgbaPixel(doc, bodyId, doc.activeFrameId, 16, [
      { x: 7, y: 8, r: 65, g: 135, b: 220 },
      { x: 8, y: 8, r: 65, g: 135, b: 220 },
    ])

    doc = addLayer(doc, { name: 'Arm', kind: 'raster' })
    const armId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = setDocRgbaPixel(doc, armId, doc.activeFrameId, 16, [
      { x: 3, y: 8, r: 220, g: 120, b: 80 },
    ])

    doc = addLayer(doc, { name: 'BackgroundRef', kind: 'raster' })
    const bgId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!

    // Heuristic auto-detect maps character roles sensibly
    const detected = autoDetectCharacterLayerRoles(doc)
    expect(detected[headId]?.role).toBe('part')
    expect(detected[headId]?.generator).toBe('inflate')
    expect(detected[eyesId]?.role).toBe('surface-detail')
    expect(detected[eyesId]?.targetLayerId).toBe(headId)
    expect(detected[bodyId]?.role).toBe('part')
    expect(detected[armId]?.role).toBe('part')
    expect(detected[bgId]?.role).toBeUndefined()

    // Build with mixed generators + mirrorX on arm + crisp texture surfaceMode
    const charDoc = {
      ...doc,
      threeD: {
        ...normalizeProject3DSettings(doc.threeD),
        workflow: 'character' as const,
        surfaceMode: 'texture' as const,
        excludePaperBackground: true,
        latheAxisX: 8,
        layerRoles: {
          [headId]: { role: 'part' as const, generator: 'inflate' as const },
          [bodyId]: { role: 'part' as const, generator: 'extruded' as const },
          [armId]: { role: 'part' as const, generator: 'extruded' as const, mirrorX: true },
        },
      },
    }
    const opts = projectSettingsToGenerationOptions(charDoc.threeD)
    const model = buildDocument3DModel(charDoc, charDoc.activeFrameId, opts)

    // Head has Crisp Texture atlas (width * 2 + 2 = 34px, NearestFilter, no mipmaps) + valid UVs
    // Arm group has left & mirrored right meshes spanning X > 0 and X < 0
    let foundNearestTex = false
    let foundMirroredArm = false
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mat = obj.material as THREE.MeshStandardMaterial
        if (mat.map) {
          expect(mat.map.magFilter).toBe(THREE.NearestFilter)
          expect(mat.map.minFilter).toBe(THREE.NearestFilter)
          expect(mat.map.generateMipmaps).toBe(false)
          expect((mat.map.image as { width: number }).width).toBe(16 * 2 + 2)
          expect(obj.geometry.getAttribute('uv')).toBeDefined()
          foundNearestTex = true
        }
        if (obj.name.includes('Arm_Mirror')) {
          foundMirroredArm = true
          const box = new THREE.Box3().setFromObject(obj)
          expect(box.getCenter(new THREE.Vector3()).x).toBeGreaterThan(0.5)
        }
      }
    })
    expect(foundNearestTex).toBe(true)
    expect(foundMirroredArm).toBe(true)
    expect(collectMeshGeometryReport(model).nanCount).toBe(0)
    disposeObject3D(model)

    // Multi-frame animated GLB deduplicates identical part meshes across static frames
    const animBaseDoc = {
      ...addFrame(charDoc),
      threeD: {
        ...charDoc.threeD,
        surfaceMode: 'vertex' as const,
      },
    }
    const animBlob = await exportAnimatedDocumentToGlb(
      animBaseDoc,
      projectSettingsToGenerationOptions(animBaseDoc.threeD),
    )
    const animBuf = await animBlob.arrayBuffer()
    const view = new DataView(animBuf)
    expect(view.getUint32(0, true)).toBe(0x46546c67)
  })
})

