import { describe, expect, it } from 'vitest'
import {
  VOLUMETRIC_ORIGIN_MANUAL,
  createDocument,
  createPixelBufferFromBytes,
  createVoxelChunkFromArrays,
  validateDocument,
} from '@pxlb/document'
import {
  attachVolumetricToDocument,
  createDefaultVolumetricProjectData,
  updateVolumetricFaceBuffer,
} from '@pxlb/volumetric'
import { deserializeDocument, serializeDocument } from './persistence'
import { decodePxBinary, encodePxBinary } from './pxFormat'

describe('studio-web volumetric persistence & .px integration', () => {
  it('keeps pure 2D JSON and .px round-trips unaffected without volumetric data', () => {
    const doc2d = createDocument({ width: 16, height: 16, colorMode: 'rgba8' })
    const json = serializeDocument(doc2d)
    expect(json.includes('"volumetric"')).toBe(false)
    const parsedJson = deserializeDocument(json)
    expect(parsedJson?.volumetric).toBeUndefined()
    expect(validateDocument(parsedJson!)).toEqual([])

    const pxBytes = encodePxBinary(doc2d)
    const pxDecoded = decodePxBinary(pxBytes, 'classic2d.px')
    expect(pxDecoded.volumetric).toBeUndefined()
    expect(validateDocument(pxDecoded)).toEqual([])
  })

  it('round-trips volumetric six-view data via persistence JSON and .px binary for rgba8 and indexed8', () => {
    // 1. RGBA8 document
    const baseDoc = createDocument({ width: 16, height: 16, colorMode: 'rgba8' })
    let vol = createDefaultVolumetricProjectData({
      dimensions: { width: 12, height: 16, depth: 8 },
      colorMode: 'rgba8',
    })
    const frontPx = new Uint8ClampedArray(12 * 16 * 4)
    frontPx[4] = 240
    frontPx[5] = 80
    frontPx[6] = 30
    frontPx[7] = 200
    vol = updateVolumetricFaceBuffer(
      vol,
      'front',
      createPixelBufferFromBytes('rgba8', 12, 16, frontPx),
    )

    const cap = 16 * 16 * 16
    const cRgba = new Uint8ClampedArray(cap * 4)
    const cOrig = new Uint8Array(cap)
    cRgba[0] = 240
    cRgba[1] = 80
    cRgba[2] = 30
    cRgba[3] = 200
    cOrig[0] = VOLUMETRIC_ORIGIN_MANUAL
    vol = {
      ...vol,
      voxelModel: {
        modelRevision: 1,
        voxelScale: 1,
        chunkSize: 16,
        dimensions: { width: 12, height: 16, depth: 8 },
        chunks: {
          '0,0,0': createVoxelChunkFromArrays(0, 0, 0, cRgba, cOrig, 16),
        },
        sourceFaceDigestAtReconstruction: vol.sync.sourceDigest,
        editedVoxelCount: 1,
        reconstructedAt: '2026-12-06T00:00:00.000Z',
      },
      sync: {
        ...vol.sync,
        status: '3d-ahead',
        reconstructedFromDigest: vol.sync.sourceDigest,
        hasManual3DEdits: true,
      },
    }

    const docWithVol = attachVolumetricToDocument(baseDoc, vol)

    // JSON persistence round-trip
    const json = serializeDocument(docWithVol)
    const restoredJson = deserializeDocument(json)
    expect(restoredJson).not.toBeNull()
    expect(restoredJson?.volumetric?.dimensions).toEqual({ width: 12, height: 16, depth: 8 })
    expect(restoredJson?.volumetric?.faces.front.buffer.data.byteAt(4)).toBe(240)
    expect(restoredJson?.volumetric?.voxelModel?.chunks['0,0,0']?.nonEmptyCount).toBe(1)

    // Binary .px round-trip
    const pxBytes = encodePxBinary(docWithVol)
    const restoredPx = decodePxBinary(pxBytes, 'hero.px')
    expect(restoredPx.volumetric).toBeDefined()
    expect(restoredPx.volumetric?.dimensions).toEqual({ width: 12, height: 16, depth: 8 })
    expect(restoredPx.volumetric?.faces.front.buffer.data.toUint8Array()).toEqual(
      vol.faces.front.buffer.data.toUint8Array(),
    )
    expect(restoredPx.volumetric?.voxelModel?.editedVoxelCount).toBe(1)
    expect(restoredPx.volumetric?.sync.status).toBe('3d-ahead')

    // 2. Indexed8 document (.px generates fresh paletteId on decode; volumetric must rebind cleanly)
    const idxDoc = createDocument({
      width: 16,
      height: 16,
      colorMode: 'indexed8',
      paletteColors: ['#000000', '#e11d48', '#2563eb'],
    })
    let idxVol = createDefaultVolumetricProjectData({
      dimensions: { width: 8, height: 8, depth: 8 },
      colorMode: 'indexed8',
      paletteId: idxDoc.palette.id,
    })
    const leftBytes = new Uint8Array(8 * 8)
    leftBytes[10] = 2
    idxVol = updateVolumetricFaceBuffer(
      idxVol,
      'left',
      createPixelBufferFromBytes('indexed8', 8, 8, idxDoc.palette.id, leftBytes),
    )
    const idxAttached = attachVolumetricToDocument(idxDoc, idxVol)
    const idxPxBytes = encodePxBinary(idxAttached)
    const idxRestored = decodePxBinary(idxPxBytes, 'indexed-hero.px')
    expect(idxRestored.volumetric).toBeDefined()
    expect(idxRestored.volumetric?.faces.left.buffer.kind).toBe('indexed8')
    expect(idxRestored.volumetric?.faces.left.buffer.data.byteAt(10)).toBe(2)
    expect(validateDocument(idxRestored)).toEqual([])
  })
})
