import { describe, expect, it } from 'vitest'
import {
  VOLUMETRIC_FACE_IDS,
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
  computeVolumetricSyncState,
  createDefaultVolumetricProjectData,
  detachVolumetricFromDocument,
  resizeVolumetricDimensions,
  updateVolumetricFaceBuffer,
  updateVolumetricFaceMetadata,
} from './volumetricDocument'

describe('volumetric six-view document model', () => {
  it('preserves existing 2D documents without volumetric data', () => {
    const doc2d = createDocument({ width: 16, height: 16, colorMode: 'rgba8' })
    expect(doc2d.volumetric).toBeUndefined()
    expect(validateDocument(doc2d)).toEqual([])
  })

  it('creates and validates rgba8 and indexed8 six-view volumetric documents', () => {
    const docRgba = createDocument({ width: 16, height: 16, colorMode: 'rgba8' })
    const volRgba = createDefaultVolumetricProjectData({
      dimensions: { width: 12, height: 16, depth: 8 },
      colorMode: 'rgba8',
    })
    const attachedRgba = attachVolumetricToDocument(docRgba, volRgba)
    expect(validateDocument(attachedRgba)).toEqual([])
    expect(attachedRgba.volumetric?.sync.status).toBe('clean-empty')
    expect(attachedRgba.volumetric?.faces.front.buffer.width).toBe(12)
    expect(attachedRgba.volumetric?.faces.front.buffer.height).toBe(16)
    expect(attachedRgba.volumetric?.faces.right.buffer.width).toBe(8)
    expect(attachedRgba.volumetric?.faces.top.buffer.height).toBe(8)

    const docIdx = createDocument({
      width: 16,
      height: 16,
      colorMode: 'indexed8',
      paletteColors: ['#000000', '#ff0000', '#00ff00'],
    })
    const volIdx = createDefaultVolumetricProjectData({
      dimensions: { width: 10, height: 12, depth: 8 },
      colorMode: 'indexed8',
      paletteId: docIdx.palette.id,
    })
    const attachedIdx = attachVolumetricToDocument(docIdx, volIdx)
    expect(validateDocument(attachedIdx)).toEqual([])

    const detached = detachVolumetricFromDocument(attachedIdx)
    expect(detached.volumetric).toBeUndefined()
    expect(validateDocument(detached)).toEqual([])
  })

  it('catches invalid volumetric buffers, palette mismatches, and chunk errors in validateDocument', () => {
    const docIdx = createDocument({
      width: 16,
      height: 16,
      colorMode: 'indexed8',
      paletteColors: ['#000000', '#ffffff'],
    })
    const volIdx = createDefaultVolumetricProjectData({
      dimensions: { width: 8, height: 8, depth: 8 },
      colorMode: 'indexed8',
      paletteId: docIdx.palette.id,
    })
    const outOfRangeBytes = new Uint8Array(64)
    outOfRangeBytes[0] = 9 // palette only has 2 colors
    const brokenVol = {
      ...volIdx,
      faces: {
        ...volIdx.faces,
        front: {
          ...volIdx.faces.front,
          buffer: createPixelBufferFromBytes('indexed8', 8, 8, docIdx.palette.id, outOfRangeBytes),
        },
      },
    }
    const issues = validateDocument({ ...docIdx, volumetric: brokenVol })
    expect(issues.some((i) => i.code === 'VOLUMETRIC_FACE_PALETTE_INDEX')).toBe(true)
  })

  it('synchronizes dimension resizes strictly along coupled faces', () => {
    const base = createDefaultVolumetricProjectData({
      dimensions: { width: 12, height: 14, depth: 8 },
      colorMode: 'rgba8',
    })
    // Paint front (12x14), right (8x14), and top (12x8)
    const frontBytes = new Uint8ClampedArray(12 * 14 * 4)
    frontBytes[3] = 255
    const rightBytes = new Uint8ClampedArray(8 * 14 * 4)
    rightBytes[0] = 42
    rightBytes[3] = 255
    const topBytes = new Uint8ClampedArray(12 * 8 * 4)
    topBytes[1] = 99
    topBytes[3] = 255

    let vol = updateVolumetricFaceBuffer(
      base,
      'front',
      createPixelBufferFromBytes('rgba8', 12, 14, frontBytes),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'right',
      createPixelBufferFromBytes('rgba8', 8, 14, rightBytes),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'top',
      createPixelBufferFromBytes('rgba8', 12, 8, topBytes),
    )

    // 1. Change width 12 -> 16: front/back/top/bottom resize; right/left MUST remain untouched
    const prevRightRef = vol.faces.right
    const prevLeftRef = vol.faces.left
    const wider = resizeVolumetricDimensions(vol, { width: 16, height: 14, depth: 8 })
    expect(wider.faces.right).toBe(prevRightRef)
    expect(wider.faces.left).toBe(prevLeftRef)
    expect(wider.faces.front.buffer.width).toBe(16)
    expect(wider.faces.front.buffer.data.byteAt(3)).toBe(255)
    expect(wider.faces.top.buffer.width).toBe(16)
    expect(wider.faces.top.buffer.data.byteAt(1)).toBe(99)

    // 2. Change height 14 -> 10: top/bottom MUST remain untouched
    const prevTopRef = wider.faces.top
    const prevBottomRef = wider.faces.bottom
    const shorter = resizeVolumetricDimensions(wider, { width: 16, height: 10, depth: 8 })
    expect(shorter.faces.top).toBe(prevTopRef)
    expect(shorter.faces.bottom).toBe(prevBottomRef)
    expect(shorter.faces.right.buffer.height).toBe(10)
    expect(shorter.faces.right.buffer.data.byteAt(0)).toBe(42)

    // 3. Change depth 8 -> 12: front/back MUST remain untouched
    const prevFrontRef = shorter.faces.front
    const prevBackRef = shorter.faces.back
    const deeper = resizeVolumetricDimensions(shorter, { width: 16, height: 10, depth: 12 })
    expect(deeper.faces.front).toBe(prevFrontRef)
    expect(deeper.faces.back).toBe(prevBackRef)
    expect(deeper.faces.right.buffer.width).toBe(12)
    expect(deeper.faces.top.buffer.height).toBe(12)
  })

  it('tracks 2D vs 3D divergence explicitly without overwriting source 2D views', () => {
    const empty = createDefaultVolumetricProjectData({
      dimensions: { width: 8, height: 8, depth: 8 },
      colorMode: 'rgba8',
    })
    expect(empty.sync.status).toBe('clean-empty')

    const frontPx = new Uint8ClampedArray(8 * 8 * 4)
    frontPx[0] = 200
    frontPx[3] = 255
    const after2D = updateVolumetricFaceBuffer(
      empty,
      'front',
      createPixelBufferFromBytes('rgba8', 8, 8, frontPx),
    )
    expect(after2D.sync.status).toBe('2d-ahead')
    expect(after2D.faces.front.revision).toBe(1)

    // Simulate reconstructed 3D model matching current digest
    const cap = 16 * 16 * 16
    const rgba = new Uint8ClampedArray(cap * 4)
    const origins = new Uint8Array(cap)
    rgba[0] = 200
    rgba[3] = 255
    origins[0] = VOLUMETRIC_ORIGIN_RECONSTRUCTED

    const modelInSync: VolumetricVoxelModel = {
      modelRevision: 1,
      voxelScale: 1,
      chunkSize: 16,
      dimensions: { width: 8, height: 8, depth: 8 },
      chunks: {
        '0,0,0': createVoxelChunkFromArrays(0, 0, 0, rgba, origins, 16),
      },
      sourceFaceDigestAtReconstruction: after2D.sync.sourceDigest,
      editedVoxelCount: 0,
      reconstructedAt: '2026-01-01T00:00:00.000Z',
    }
    const syncedState = computeVolumetricSyncState(
      after2D.dimensions,
      after2D.faces,
      after2D.reconstruction,
      modelInSync,
      after2D.sync,
    )
    expect(syncedState.status).toBe('in-sync')

    // Simulate manual 3D edit while 2D stays unchanged -> '3d-ahead'
    rgba[4] = 10
    rgba[7] = 255
    origins[1] = VOLUMETRIC_ORIGIN_MANUAL
    const modelEdited: VolumetricVoxelModel = {
      ...modelInSync,
      modelRevision: 2,
      chunks: {
        '0,0,0': createVoxelChunkFromArrays(0, 0, 0, rgba, origins, 16),
      },
      editedVoxelCount: 1,
    }
    const vol3DAhead = {
      ...after2D,
      voxelModel: modelEdited,
      sync: computeVolumetricSyncState(
        after2D.dimensions,
        after2D.faces,
        after2D.reconstruction,
        modelEdited,
        syncedState,
      ),
    }
    expect(vol3DAhead.sync.status).toBe('3d-ahead')

    // Edit face metadata -> triggers divergence while preserving 3D voxelModel intact
    const diverged = updateVolumetricFaceMetadata(vol3DAhead, 'back', { visible: false })
    expect(diverged.sync.status).toBe('diverged')
    expect(diverged.voxelModel).toBe(vol3DAhead.voxelModel)
    expect(diverged.voxelModel?.editedVoxelCount).toBe(1)

    // Ensure resize preserves valid chunks and drops out-of-bounds voxels
    const uniformVol = {
      ...diverged,
      dimensions: { width: 20, height: 20, depth: 20 },
      faces: createDefaultVolumetricProjectData({
        dimensions: { width: 20, height: 20, depth: 20 },
        colorMode: 'rgba8',
      }).faces,
      voxelModel: {
        modelRevision: 1,
        voxelScale: 1,
        chunkSize: 16,
        dimensions: { width: 20, height: 20, depth: 20 },
        chunks: {
          '0,0,0': createUniformVoxelChunk(0, 0, 0, {
            r: 50,
            g: 100,
            b: 150,
            a: 255,
            origin: 'manual',
          }),
          '1,0,0': createUniformVoxelChunk(1, 0, 0, {
            r: 50,
            g: 100,
            b: 150,
            a: 255,
            origin: 'manual',
          }),
        },
        sourceFaceDigestAtReconstruction: diverged.sync.sourceDigest,
        editedVoxelCount: 4096 * 2,
        reconstructedAt: '2026-01-01T00:00:00.000Z',
      },
    }
    const shrunk = resizeVolumetricDimensions(uniformVol, { width: 16, height: 16, depth: 16 })
    expect(Object.keys(shrunk.voxelModel?.chunks ?? {})).toEqual(['0,0,0'])
    expect(VOLUMETRIC_FACE_IDS).toHaveLength(6)
  })

  it('keeps all 6 orthographic faces aligned in 3D when resizing with bottom-center anchor', () => {
    let vol = createDefaultVolumetricProjectData({
      dimensions: { width: 8, height: 8, depth: 8 },
      colorMode: 'rgba8',
    })
    // Place a grounded landmark on voxel (vx=2, vy=0, vz=5) across front, back, right, left, top, bottom:
    // front(u=2,v=7), back(u=5,v=7), right(u=2,v=7), left(u=5,v=7), top(u=2,v=5), bottom(u=2,v=2)
    const setPx = (bufWidth: number, bufHeight: number, u: number, v: number, r: number) => {
      const px = new Uint8ClampedArray(bufWidth * bufHeight * 4)
      const off = (v * bufWidth + u) * 4
      px[off] = r
      px[off + 3] = 255
      return createPixelBufferFromBytes('rgba8', bufWidth, bufHeight, px)
    }
    vol = updateVolumetricFaceBuffer(vol, 'front', setPx(8, 8, 2, 7, 10))
    vol = updateVolumetricFaceBuffer(vol, 'back', setPx(8, 8, 5, 7, 20))
    vol = updateVolumetricFaceBuffer(vol, 'right', setPx(8, 8, 2, 7, 30))
    vol = updateVolumetricFaceBuffer(vol, 'left', setPx(8, 8, 5, 7, 40))
    vol = updateVolumetricFaceBuffer(vol, 'top', setPx(8, 8, 2, 5, 50))
    vol = updateVolumetricFaceBuffer(vol, 'bottom', setPx(8, 8, 2, 2, 60))

    // Resize to uneven dimensions 11x12x10 with bottom-center anchor:
    // shiftX = floor((11 - 8)/2) = 1 -> vx' = 3
    // shiftY = 0 -> vy' = 0
    // shiftZ = floor((10 - 8)/2) = 1 -> vz' = 6
    const resized = resizeVolumetricDimensions(
      vol,
      { width: 11, height: 12, depth: 10 },
      undefined,
      '2026-12-06T00:00:00.000Z',
      'bottom-center',
    )

    const at = (faceId: (typeof VOLUMETRIC_FACE_IDS)[number], u: number, v: number) => {
      const buf = resized.faces[faceId].buffer
      return buf.data.byteAt((v * buf.width + u) * 4)
    }

    // Check expected coordinates of (vx'=3, vy'=0, vz'=6) in 11x12x10:
    expect(at('front', 3, 11)).toBe(10)
    expect(at('back', 11 - 1 - 3, 11)).toBe(20)
    expect(at('right', 10 - 1 - 6, 11)).toBe(30)
    expect(at('left', 6, 11)).toBe(40)
    expect(at('top', 3, 6)).toBe(50)
    expect(at('bottom', 3, 10 - 1 - 6)).toBe(60)
  })
})

