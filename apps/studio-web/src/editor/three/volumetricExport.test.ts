import { beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  createDocument,
  createPixelBufferFromBytes,
  findCel,
  setCelBuffer,
  type VolumetricFaceId,
} from '@pxlb/document'
import {
  applySurfaceEditToVolumetricDocument,
  buildVolumetricFaceSurfaceDocument,
  enableVolumetricModeOnDocument,
  getVolumetricFaceLayerId,
} from '../volumetric/faceCanvasBridge'
import { exportVolumetricDocumentToGlb } from './export3d'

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

function paintRect(
  bytes: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgba: readonly [number, number, number, number],
): void {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const off = (y * w + x) * 4
      bytes[off] = rgba[0]
      bytes[off + 1] = rgba[1]
      bytes[off + 2] = rgba[2]
      bytes[off + 3] = rgba[3]
    }
  }
}

function editFace(
  doc: ReturnType<typeof createDocument>,
  faceId: VolumetricFaceId,
  painter: (bytes: Uint8ClampedArray, w: number, h: number) => void,
) {
  const surface = buildVolumetricFaceSurfaceDocument(doc, faceId)
  const cel = findCel(surface, getVolumetricFaceLayerId(faceId), surface.activeFrameId)!
  const w = surface.canvas.width
  const h = surface.canvas.height
  const bytes = new Uint8ClampedArray(w * h * 4)
  painter(bytes, w, h)
  const nextSurface = setCelBuffer(surface, cel.id, createPixelBufferFromBytes('rgba8', w, h, bytes))
  return applySurfaceEditToVolumetricDocument(doc, nextSurface, faceId, {
    now: '2026-12-06T00:00:00.000Z',
  })
}

describe('volumetric GLB export + GLTFLoader round-trip verification', () => {
  it('exports a multi-view volumetric character to binary GLB and parses cleanly via GLTFLoader', async () => {
    const base = createDocument({
      title: 'KnightVolumetric',
      width: 8,
      height: 10,
      colorMode: 'rgba8',
      now: '2026-12-06T00:00:00.000Z',
    })
    let doc = enableVolumetricModeOnDocument(base, 6, '2026-12-06T00:00:00.000Z')

    // Front (+Z): head + torso + asymmetric raised sword on right side of character (u=1)
    doc = editFace(doc, 'front', (px, w) => {
      paintRect(px, w, 2, 1, 5, 3, [245, 200, 155, 255]) // head
      paintRect(px, w, 2, 4, 5, 8, [60, 110, 210, 255]) // torso/legs
      paintRect(px, w, 0, 2, 1, 5, [220, 230, 245, 255]) // raised weapon on +X side
    })

    // Back (-Z): head/torso without weapon, plus red cape stripe
    doc = editFace(doc, 'back', (px, w) => {
      paintRect(px, w, 2, 1, 5, 8, [175, 45, 55, 255])
    })

    // Right (+X): thicker center + raised blade silhouette
    doc = editFace(doc, 'right', (px, w) => {
      paintRect(px, w, 1, 1, 4, 8, [185, 195, 215, 255])
    })

    // Top (+Y): crown/crest footprint
    doc = editFace(doc, 'top', (px, w) => {
      paintRect(px, w, 2, 1, 5, 4, [245, 200, 155, 255])
    })

    // Also include translucent glass visor pixel to verify dual-pass translucent export works
    doc = editFace(doc, 'left', (px, w) => {
      paintRect(px, w, 2, 2, 3, 2, [90, 220, 255, 140])
      paintRect(px, w, 1, 4, 4, 8, [60, 110, 210, 255])
    })

    const blob = await exportVolumetricDocumentToGlb(doc, { roughness: 0.7, metalness: 0.05 })
    expect(blob.size).toBeGreaterThan(256)

    const buf = await blob.arrayBuffer()
    const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4))
    expect(magic).toBe('glTF')

    const loader = new GLTFLoader()
    const parsed = await new Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTF>(
      (resolve, reject) => {
        loader.parse(buf, '', resolve, reject)
      },
    )

    let meshCount = 0
    let totalVertices = 0
    let totalTriangles = 0
    let hasVertexColors = false
    const box = new THREE.Box3()

    parsed.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshCount += 1
        const geom = obj.geometry
        const pos = geom.getAttribute('position')
        const norm = geom.getAttribute('normal')
        const col = geom.getAttribute('color')
        expect(pos).toBeDefined()
        expect(norm).toBeDefined()
        if (col) hasVertexColors = true
        totalVertices += pos.count
        const idx = geom.getIndex()
        totalTriangles += idx ? idx.count / 3 : pos.count / 3
        geom.computeBoundingBox()
        if (geom.boundingBox) box.union(geom.boundingBox)
      }
    })

    expect(meshCount).toBeGreaterThanOrEqual(1)
    expect(hasVertexColors).toBe(true)
    expect(totalVertices).toBeGreaterThan(24)
    expect(totalTriangles).toBeGreaterThan(12)

    const size = new THREE.Vector3()
    box.getSize(size)
    expect(size.x).toBeGreaterThan(0.5)
    expect(size.y).toBeGreaterThan(0.5)
    expect(size.z).toBeGreaterThan(0.5)
  })

  it('rejects empty volumetric documents cleanly before exporting empty GLB', async () => {
    const base = createDocument({
      title: 'EmptyVol',
      width: 8,
      height: 8,
      colorMode: 'rgba8',
      now: '2026-12-06T00:00:00.000Z',
    })
    const emptyVol = enableVolumetricModeOnDocument(base, 8, '2026-12-06T00:00:00.000Z')
    await expect(exportVolumetricDocumentToGlb(emptyVol)).rejects.toThrow(/Paint one or more/i)
  })
})
