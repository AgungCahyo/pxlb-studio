import { describe, expect, it } from 'vitest'
import {
  VOLUMETRIC_ORIGIN_FILLED,
  VOLUMETRIC_ORIGIN_MANUAL,
  VOLUMETRIC_ORIGIN_RECONSTRUCTED,
  createDocument,
  createPixelBufferFromBytes,
  createUniformVoxelChunk,
  createVoxelChunkFromArrays,
  validateDocument,
  type VolumetricVoxelModel,
} from '@pxlb/document'
import {
  attachVolumetricToDocument,
  createDefaultVolumetricProjectData,
  updateVolumetricFaceBuffer,
} from '../document/volumetricDocument'
import {
  deserializeVolumetricProjectData,
  serializeVolumetricProjectData,
} from './volumetricJson'
import { decodeVolumetricBinary, encodeVolumetricBinary } from './volumetricBinary'

function buildSampleVolumetricRgba() {
  const base = createDefaultVolumetricProjectData({
    dimensions: { width: 20, height: 16, depth: 12 },
    colorMode: 'rgba8',
    reconstruction: {
      algorithm: 'carve-and-fill',
      interiorFill: 'shell',
      shellThickness: 2,
      colorConflictRule: 'priority-axis',
      alphaThreshold: 64,
    },
  })

  const frontBytes = new Uint8ClampedArray(20 * 16 * 4)
  frontBytes[0] = 120
  frontBytes[1] = 45
  frontBytes[2] = 200
  frontBytes[3] = 128 // straight alpha translucency!
  let vol = updateVolumetricFaceBuffer(
    base,
    'front',
    createPixelBufferFromBytes('rgba8', 20, 16, frontBytes),
  )

  const cap = 16 * 16 * 16
  // Chunk 0,0,0: sparse (2 voxels)
  const sparseRgba = new Uint8ClampedArray(cap * 4)
  const sparseOrig = new Uint8Array(cap)
  sparseRgba[0] = 120
  sparseRgba[1] = 45
  sparseRgba[2] = 200
  sparseRgba[3] = 128
  sparseOrig[0] = VOLUMETRIC_ORIGIN_RECONSTRUCTED
  sparseRgba[20 * 4] = 255
  sparseRgba[20 * 4 + 3] = 255
  sparseOrig[20] = VOLUMETRIC_ORIGIN_MANUAL

  // Chunk 1,0,0: dense (> 2048 voxels)
  const denseRgba = new Uint8ClampedArray(cap * 4)
  const denseOrig = new Uint8Array(cap)
  for (let i = 0; i < 2500; i += 1) {
    denseRgba[i * 4] = i % 256
    denseRgba[i * 4 + 1] = 90
    denseRgba[i * 4 + 2] = 180
    denseRgba[i * 4 + 3] = 255
    denseOrig[i] = i % 2 === 0 ? VOLUMETRIC_ORIGIN_FILLED : VOLUMETRIC_ORIGIN_MANUAL
  }

  const voxelModel: VolumetricVoxelModel = {
    modelRevision: 3,
    voxelScale: 0.5,
    chunkSize: 16,
    dimensions: { width: 20, height: 16, depth: 12 },
    chunks: {
      '0,0,0': createVoxelChunkFromArrays(0, 0, 0, sparseRgba, sparseOrig, 16),
      '1,0,0': createVoxelChunkFromArrays(1, 0, 0, denseRgba, denseOrig, 16),
    },
    sourceFaceDigestAtReconstruction: vol.sync.sourceDigest,
    editedVoxelCount: 1251,
    reconstructedAt: '2026-12-06T00:00:00.000Z',
  }

  return {
    ...vol,
    voxelModel,
    sync: {
      ...vol.sync,
      status: '3d-ahead' as const,
      reconstructedFromDigest: vol.sync.sourceDigest,
      hasManual3DEdits: true,
      last3DEditAt: '2026-12-06T00:01:00.000Z',
    },
  }
}

describe('volumetric JSON and binary serialization', () => {
  it('round-trips complex rgba8 volumetric data via JSON cleanly', () => {
    const vol = buildSampleVolumetricRgba()
    const doc = attachVolumetricToDocument(
      createDocument({ width: 20, height: 16, colorMode: 'rgba8' }),
      vol,
    )
    const json = JSON.stringify(serializeVolumetricProjectData(vol))
    const restored = deserializeVolumetricProjectData(JSON.parse(json))
    expect(restored).not.toBeNull()
    expect(restored?.dimensions).toEqual(vol.dimensions)
    expect(restored?.reconstruction).toEqual(vol.reconstruction)
    expect(restored?.sync).toEqual(vol.sync)
    expect(restored?.faces.front.buffer.data.toUint8Array()).toEqual(
      vol.faces.front.buffer.data.toUint8Array(),
    )
    expect(restored?.voxelModel?.chunks['0,0,0']?.nonEmptyCount).toBe(2)
    expect(restored?.voxelModel?.chunks['1,0,0']?.nonEmptyCount).toBe(2500)
    expect(restored?.voxelModel?.chunks['1,0,0']?.rgbaBytes?.toUint8Array()).toEqual(
      vol.voxelModel?.chunks['1,0,0']?.rgbaBytes?.toUint8Array(),
    )
    expect(validateDocument({ ...doc, volumetric: restored! })).toEqual([])
  })

  it('round-trips rgba8 and indexed8 volumetric data via compact PXVL binary codec', () => {
    const vol = buildSampleVolumetricRgba()
    const bin = encodeVolumetricBinary(vol)
    const decoded = decodeVolumetricBinary(bin)
    expect(decoded).not.toBeNull()
    expect(decoded?.dimensions).toEqual(vol.dimensions)
    expect(decoded?.reconstruction).toEqual(vol.reconstruction)
    expect(decoded?.sync).toEqual(vol.sync)
    expect(decoded?.faces.front.buffer.data.toUint8Array()).toEqual(
      vol.faces.front.buffer.data.toUint8Array(),
    )
    expect(decoded?.voxelModel?.chunks['0,0,0']?.rgbaBytes?.toUint8Array()).toEqual(
      vol.voxelModel?.chunks['0,0,0']?.rgbaBytes?.toUint8Array(),
    )
    expect(decoded?.voxelModel?.chunks['1,0,0']?.originBytes?.toUint8Array()).toEqual(
      vol.voxelModel?.chunks['1,0,0']?.originBytes?.toUint8Array(),
    )

    // Indexed8 + uniform chunk compression test
    const docIdx = createDocument({
      width: 16,
      height: 16,
      colorMode: 'indexed8',
      paletteColors: ['#000000', '#112233', '#445566'],
    })
    const baseIdx = createDefaultVolumetricProjectData({
      dimensions: { width: 16, height: 16, depth: 16 },
      colorMode: 'indexed8',
      paletteId: docIdx.palette.id,
    })
    const topIdxBytes = new Uint8Array(16 * 16)
    topIdxBytes[5] = 2
    const paintedIdx = updateVolumetricFaceBuffer(
      baseIdx,
      'top',
      createPixelBufferFromBytes('indexed8', 16, 16, docIdx.palette.id, topIdxBytes),
    )
    const uniformVol = {
      ...paintedIdx,
      voxelModel: {
        modelRevision: 1,
        voxelScale: 1,
        chunkSize: 16,
        dimensions: { width: 16, height: 16, depth: 16 },
        chunks: {
          '0,0,0': createUniformVoxelChunk(0, 0, 0, {
            r: 0x44,
            g: 0x55,
            b: 0x66,
            a: 255,
            origin: 'reconstructed',
          }),
        },
        sourceFaceDigestAtReconstruction: paintedIdx.sync.sourceDigest,
        editedVoxelCount: 0,
        reconstructedAt: '2026-12-06T00:00:00.000Z',
      },
    }
    const uniformBin = encodeVolumetricBinary(uniformVol)
    // A single uniform 16x16x16 chunk + six 16x16 indexed faces should encode way under 3KB
    expect(uniformBin.length).toBeLessThan(3000)

    const decodedIdx = decodeVolumetricBinary(uniformBin, {
      colorMode: 'indexed8',
      paletteId: docIdx.palette.id,
    })
    expect(decodedIdx).not.toBeNull()
    expect(decodedIdx?.faces.top.buffer.kind).toBe('indexed8')
    expect(decodedIdx?.faces.top.buffer.data.byteAt(5)).toBe(2)
    expect(decodedIdx?.voxelModel?.chunks['0,0,0']?.uniformVoxel).toEqual({
      r: 0x44,
      g: 0x55,
      b: 0x66,
      a: 255,
      origin: 'reconstructed',
    })
    expect(validateDocument(attachVolumetricToDocument(docIdx, decodedIdx!))).toEqual([])
  })

  it('returns null safely on malformed JSON or corrupted binary payloads', () => {
    expect(deserializeVolumetricProjectData(null)).toBeNull()
    expect(deserializeVolumetricProjectData({ version: 999 })).toBeNull()
    expect(decodeVolumetricBinary(new Uint8Array([0, 1, 2, 3]))).toBeNull()
    const valid = encodeVolumetricBinary(
      createDefaultVolumetricProjectData({
        dimensions: { width: 8, height: 8, depth: 8 },
        colorMode: 'rgba8',
      }),
    )
    expect(decodeVolumetricBinary(valid.subarray(0, 20))).toBeNull()
  })
})
