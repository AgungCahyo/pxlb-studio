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
