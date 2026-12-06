import { describe, expect, it } from 'vitest'
import {
  createDocument,
  createPixelBufferFromBytes,
  findCel,
  setCelBuffer,
  type VolumetricFaceId,
} from '@pxlb/document'
import {
  MutableVoxelVolume,
  computeVolumetricSyncState,
  updateVolumetricFaceMetadata,
} from '@pxlb/volumetric'
import { isBaseLayer } from '../model'
import {
  VOLUMETRIC_BACKDROP_LAYER_ID,
  applySurfaceEditToVolumetricDocument,
  buildVolumetricFaceSurfaceDocument,
  buildVolumetricSurfaceSnapshot,
  clearVolumetricFaceBuffer,
  disableVolumetricModeOnDocument,
  enableVolumetricModeOnDocument,
  extractVolumetricFacePreviewRgba,
  getVolumetricFaceLayerId,
  getVolumetricFaceProvenance,
  getVolumetricSurfaceResolution,
  isValidVolumetricFaceId,
  isVolumetricDocument,
  materializeOppositeMirrorOnFace,
  rayNormalToVolumetricFaceId,
} from './faceCanvasBridge'

describe('faceCanvasBridge — Classic 2D isolation, 6-face mapping & sync rules', () => {
  it('leaves classic 2D documents untouched and seeds front foreground cleanly on opt-in', () => {
    const baseDoc = createDocument({
      title: 'Knight',
      width: 12,
      height: 10,
      colorMode: 'rgba8',
      now: '2026-12-01T00:00:00.000Z',
    })
    expect(isVolumetricDocument(baseDoc)).toBe(false)
    expect(getVolumetricSurfaceResolution(baseDoc, 'front')).toEqual({ width: 12, height: 10 })

    // Paint uniform opaque paper on the base layer + 1 foreground pixel on Layer 2
    const baseLayerId = baseDoc.rootLayerIds[0]!
    const artLayerId = baseDoc.rootLayerIds[1] ?? baseLayerId
    const baseCel = findCel(baseDoc, baseLayerId, baseDoc.activeFrameId)!
    const paperBytes = new Uint8ClampedArray(12 * 10 * 4)
    for (let i = 0; i < paperBytes.length; i += 4) {
      paperBytes[i] = 250
      paperBytes[i + 1] = 248
      paperBytes[i + 2] = 240
      paperBytes[i + 3] = 255
    }
    let seeded = setCelBuffer(
      baseDoc,
      baseCel.id,
      createPixelBufferFromBytes('rgba8', 12, 10, paperBytes),
    )

    if (artLayerId !== baseLayerId) {
      const artCel = findCel(seeded, artLayerId, seeded.activeFrameId)!
      const artBytes = new Uint8ClampedArray(12 * 10 * 4)
      const off = (3 * 12 + 5) * 4
      artBytes[off] = 255
      artBytes[off + 1] = 80
      artBytes[off + 2] = 40
      artBytes[off + 3] = 255
      seeded = setCelBuffer(
        seeded,
        artCel.id,
        createPixelBufferFromBytes('rgba8', 12, 10, artBytes),
      )
    }

    const enabled = enableVolumetricModeOnDocument(seeded, 8, '2026-12-01T00:01:00.000Z')
    expect(isVolumetricDocument(enabled)).toBe(true)
    expect(enabled.volumetric?.dimensions).toEqual({ width: 12, height: 10, depth: 8 })
    expect(enabled.volumetric?.reconstruction.algorithm).toBe('carve-and-fill')
    expect(enabled.volumetric?.reconstruction.interiorFill).toBe('solid')
    expect(enabled.rootLayerIds).toEqual(seeded.rootLayerIds)
    expect(enabled.frames).toEqual(seeded.frames)
    // Uniform paper base layer was excluded when seeding front if an upper layer existed
    if (artLayerId !== baseLayerId) {
      const frontRaw = enabled.volumetric!.faces.front.buffer.data.toUint8Array()
      expect(frontRaw[3]).toBe(0)
      const pixelOff = (3 * 12 + 5) * 4
      expect(frontRaw[pixelOff]).toBe(255)
      expect(frontRaw[pixelOff + 1]).toBe(80)
      expect(frontRaw[pixelOff + 2]).toBe(40)
      expect(frontRaw[pixelOff + 3]).toBe(255)
    }
    expect(enabled.volumetric?.voxelModel).not.toBeNull()
    expect(enabled.volumetric?.sync.status).toBe('in-sync')

    const disabled = disableVolumetricModeOnDocument(enabled, '2026-12-01T00:02:00.000Z')
    expect(isVolumetricDocument(disabled)).toBe(false)
    expect(disabled.volumetric).toBeUndefined()
    expect(disabled.rootLayerIds).toEqual(seeded.rootLayerIds)
  })

  it('builds synthetic surface documents with exact W×H / D×H / W×D dimensions and non-base editable face layers', () => {
    const indexedDoc = createDocument({
      title: 'Cube',
      width: 10,
      height: 12,
      colorMode: 'indexed8',
      now: '2026-12-01T00:00:00.000Z',
    })
    const volDoc = enableVolumetricModeOnDocument(indexedDoc, 9, '2026-12-01T00:01:00.000Z')

    const expectedRes: Record<VolumetricFaceId, { width: number; height: number }> = {
      front: { width: 10, height: 12 },
      back: { width: 10, height: 12 },
      right: { width: 9, height: 12 },
      left: { width: 9, height: 12 },
      top: { width: 10, height: 9 },
      bottom: { width: 10, height: 9 },
    }

    for (const faceId of Object.keys(expectedRes) as VolumetricFaceId[]) {
      const surface = buildVolumetricFaceSurfaceDocument(volDoc, faceId)
      const faceLayerId = getVolumetricFaceLayerId(faceId)
      expect(surface.canvas.width).toBe(expectedRes[faceId].width)
      expect(surface.canvas.height).toBe(expectedRes[faceId].height)
      expect(surface.rootLayerIds).toEqual([VOLUMETRIC_BACKDROP_LAYER_ID, faceLayerId])
      expect(isBaseLayer(surface, faceLayerId)).toBe(false)

      const snap = buildVolumetricSurfaceSnapshot(
        { document: volDoc, activeLayerId: volDoc.rootLayerIds[0]! },
        faceId,
      )
      expect(snap.activeLayerId).toBe(faceLayerId)
      expect(snap.document.canvas.width).toBe(expectedRes[faceId].width)
      expect(snap.document.canvas.height).toBe(expectedRes[faceId].height)
    }
  })

  it('auto-reconstructs on 2D edit when clean, and preserves manual 3D edits with diverged status', () => {
    const base = createDocument({
      title: 'SyncTest',
      width: 8,
      height: 8,
      colorMode: 'rgba8',
      now: '2026-12-01T00:00:00.000Z',
    })
    let doc = enableVolumetricModeOnDocument(base, 8, '2026-12-01T00:01:00.000Z')

    // Edit right face in 2D (no manual 3D edits yet) -> auto-reconstructs cleanly
    const rightSurface = buildVolumetricFaceSurfaceDocument(doc, 'right')
    const rightCel = findCel(rightSurface, getVolumetricFaceLayerId('right'), rightSurface.activeFrameId)!
    const rightPx = new Uint8ClampedArray(8 * 8 * 4)
    rightPx[(2 * 8 + 3) * 4] = 30
    rightPx[(2 * 8 + 3) * 4 + 1] = 200
    rightPx[(2 * 8 + 3) * 4 + 2] = 90
    rightPx[(2 * 8 + 3) * 4 + 3] = 255
    const editedRightSurface = setCelBuffer(
      rightSurface,
      rightCel.id,
      createPixelBufferFromBytes('rgba8', 8, 8, rightPx),
    )

    doc = applySurfaceEditToVolumetricDocument(doc, editedRightSurface, 'right', {
      now: '2026-12-01T00:02:00.000Z',
    })
    expect(doc.volumetric!.sync.status).toBe('in-sync')
    expect(doc.volumetric!.faces.right.revision).toBeGreaterThan(0)

    // Introduce a manual 3D voxel edit at (1, 4, 1)
    const mutable = MutableVoxelVolume.fromVoxelModel(doc.volumetric!.voxelModel!)
    mutable.setVoxel(1, 4, 1, 255, 220, 40, 255, 'manual')
    const manualModel = mutable.toVoxelModel({
      modelRevision: doc.volumetric!.voxelModel!.modelRevision + 1,
      sourceFaceDigestAtReconstruction: doc.volumetric!.sync.sourceDigest,
    })
    const volWithManual = {
      ...doc.volumetric!,
      voxelModel: manualModel,
      sync: computeVolumetricSyncState(
        doc.volumetric!.dimensions,
        doc.volumetric!.faces,
        doc.volumetric!.reconstruction,
        manualModel,
        {
          ...doc.volumetric!.sync,
          last3DEditAt: '2026-12-01T00:03:00.000Z',
        },
      ),
    }
    doc = { ...doc, volumetric: volWithManual }
    expect(doc.volumetric!.sync.status).toBe('3d-ahead')
    expect(doc.volumetric!.sync.hasManual3DEdits).toBe(true)

    // Now edit top face in 2D: must preserve the manual voxel at (1, 4, 1) and mark 'diverged'
    const topSurface = buildVolumetricFaceSurfaceDocument(doc, 'top')
    const topCel = findCel(topSurface, getVolumetricFaceLayerId('top'), topSurface.activeFrameId)!
    const topPx = new Uint8ClampedArray(8 * 8 * 4)
    topPx[0] = 90
    topPx[1] = 140
    topPx[2] = 255
    topPx[3] = 255
    const editedTopSurface = setCelBuffer(
      topSurface,
      topCel.id,
      createPixelBufferFromBytes('rgba8', 8, 8, topPx),
    )

    const divergedDoc = applySurfaceEditToVolumetricDocument(doc, editedTopSurface, 'top', {
      now: '2026-12-01T00:04:00.000Z',
    })
    expect(divergedDoc.volumetric!.sync.status).toBe('diverged')
    expect(divergedDoc.volumetric!.sync.hasManual3DEdits).toBe(true)
    const checkManual = MutableVoxelVolume.fromVoxelModel(divergedDoc.volumetric!.voxelModel!)
    expect(checkManual.getVoxel(1, 4, 1)).toEqual({
      r: 255,
      g: 220,
      b: 40,
      a: 255,
      origin: 'manual',
    })

    // Face visibility metadata helper check
    const hiddenFront = updateVolumetricFaceMetadata(divergedDoc.volumetric!, 'front', {
      visible: false,
    })
    expect(hiddenFront.faces.front.visible).toBe(false)
  })

  it('tracks face provenance (drawn, auto-mirrored, empty), materializes mirrored pixels & clears faces safely', () => {
    const base = createDocument({
      title: 'Provenance',
      width: 8,
      height: 8,
      colorMode: 'rgba8',
      now: '2026-12-01T00:00:00.000Z',
    })
    let doc = enableVolumetricModeOnDocument(base, 8, '2026-12-01T00:01:00.000Z')

    // Paint an asymmetric pixel on Front at (x=1, y=2)
    const frontSurface = buildVolumetricFaceSurfaceDocument(doc, 'front')
    const frontCel = findCel(frontSurface, getVolumetricFaceLayerId('front'), frontSurface.activeFrameId)!
    const px = new Uint8ClampedArray(8 * 8 * 4)
    const off = (2 * 8 + 1) * 4
    px[off] = 210
    px[off + 1] = 60
    px[off + 2] = 90
    px[off + 3] = 255
    const editedFront = setCelBuffer(frontSurface, frontCel.id, createPixelBufferFromBytes('rgba8', 8, 8, px))
    doc = applySurfaceEditToVolumetricDocument(doc, editedFront, 'front')

    expect(getVolumetricFaceProvenance(doc.volumetric!, 'front')).toBe('drawn')
    expect(getVolumetricFaceProvenance(doc.volumetric!, 'back')).toBe('auto-mirrored')
    expect(getVolumetricFaceProvenance(doc.volumetric!, 'left')).toBe('empty')

    // Preview on Back should horizontally mirror Front(x=1, y=2) -> Back(x=6, y=2) while paintedCount stays 0
    const backPreview = extractVolumetricFacePreviewRgba(doc.volumetric!, 'back', doc.palette)
    expect(backPreview.provenance).toBe('auto-mirrored')
    expect(backPreview.paintedCount).toBe(0)
    const backOff = (2 * 8 + 6) * 4
    expect(backPreview.rgba[backOff]).toBe(210)
    expect(backPreview.rgba[backOff + 3]).toBe(255)

    // Materialize Back into real editable pixels -> becomes 'drawn' with paintedCount 1
    doc = materializeOppositeMirrorOnFace(doc, 'back')
    expect(getVolumetricFaceProvenance(doc.volumetric!, 'back')).toBe('drawn')
    const materializedPreview = extractVolumetricFacePreviewRgba(doc.volumetric!, 'back', doc.palette)
    expect(materializedPreview.paintedCount).toBe(1)
    expect(materializedPreview.rgba[backOff]).toBe(210)

    // Clear Back -> reverts to 'auto-mirrored' because Front still mirrors to Back, and Front stays intact
    doc = clearVolumetricFaceBuffer(doc, 'back')
    expect(getVolumetricFaceProvenance(doc.volumetric!, 'front')).toBe('drawn')
    expect(getVolumetricFaceProvenance(doc.volumetric!, 'back')).toBe('auto-mirrored')
  })

  it('maps raycast surface normals and validates canonical face IDs', () => {
    expect(rayNormalToVolumetricFaceId({ x: 0, y: 0, z: 1 })).toBe('front')
    expect(rayNormalToVolumetricFaceId({ x: 0.1, y: -0.2, z: -0.95 })).toBe('back')
    expect(rayNormalToVolumetricFaceId({ x: 0.9, y: 0.1, z: 0.2 })).toBe('right')
    expect(rayNormalToVolumetricFaceId({ x: -1, y: 0, z: 0 })).toBe('left')
    expect(rayNormalToVolumetricFaceId({ x: 0, y: 1, z: 0 })).toBe('top')
    expect(rayNormalToVolumetricFaceId({ x: 0, y: -0.8, z: 0.2 })).toBe('bottom')
    expect(rayNormalToVolumetricFaceId({ x: 0, y: 0, z: 0 })).toBeNull()

    expect(isValidVolumetricFaceId('front')).toBe(true)
    expect(isValidVolumetricFaceId('bottom')).toBe(true)
    expect(isValidVolumetricFaceId('diagonal')).toBe(false)
  })
})
