import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VOLUMETRIC_RECONSTRUCTION_CONFIG,
  createDocument,
  createPixelBufferFromBytes,
  validateDocument,
  type VolumetricDimensions,
  type VolumetricFaceId,
} from '@pxlb/document'
import { voxelToFaceCoord } from '../coordinates/faceProjection'
import {
  attachVolumetricToDocument,
  createDefaultVolumetricProjectData,
  updateVolumetricFaceBuffer,
  updateVolumetricFaceMetadata,
  updateVolumetricReconstructionConfig,
} from '../document/volumetricDocument'
import {
  reconstructDocumentVolumetric,
  reconstructVoxelVolume,
} from './reconstructVolume'

function paintRgbaRect(
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgba: readonly [number, number, number, number],
  existing?: Uint8ClampedArray,
): Uint8ClampedArray {
  const out = existing ? new Uint8ClampedArray(existing) : new Uint8ClampedArray(width * height * 4)
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (x < 0 || x >= width || y < 0 || y >= height) continue
      const off = (y * width + x) * 4
      out[off] = rgba[0]
      out[off + 1] = rgba[1]
      out[off + 2] = rgba[2]
      out[off + 3] = rgba[3]
    }
  }
  return out
}

function projectBoxToSixFaces(
  dims: VolumetricDimensions,
  predicate: (vx: number, vy: number, vz: number) => boolean,
  colorFn: (faceId: VolumetricFaceId, vx: number, vy: number, vz: number) => readonly [number, number, number, number],
) {
  let vol = createDefaultVolumetricProjectData({ dimensions: dims, colorMode: 'rgba8' })
  const faces: VolumetricFaceId[] = ['front', 'back', 'right', 'left', 'top', 'bottom']

  for (const faceId of faces) {
    const buf = vol.faces[faceId].buffer
    const px = new Uint8ClampedArray(buf.width * buf.height * 4)
    const { width: W, height: H, depth: D } = dims

    // Project frontmost matching voxel along each face ray onto canvas (u, v)
    const bestD = new Int32Array(buf.width * buf.height).fill(0x7fffffff)
    for (let vz = 0; vz < D; vz += 1) {
      for (let vy = 0; vy < H; vy += 1) {
        for (let vx = 0; vx < W; vx += 1) {
          if (!predicate(vx, vy, vz)) continue
          const fc = voxelToFaceCoord(vx, vy, vz, faceId, dims)
          const pIdx = fc.v * buf.width + fc.u
          if (fc.d < bestD[pIdx]!) {
            bestD[pIdx] = fc.d
            const [r, g, b, a] = colorFn(faceId, vx, vy, vz)
            const off = pIdx * 4
            px[off] = r
            px[off + 1] = g
            px[off + 2] = b
            px[off + 3] = a
          }
        }
      }
    }
    vol = updateVolumetricFaceBuffer(
      vol,
      faceId,
      createPixelBufferFromBytes('rgba8', buf.width, buf.height, px),
    )
  }
  return vol
}

describe('six-view volumetric reconstruction engine', () => {
  it('reconstructs exact asymmetric L-bracket across all 6 orthographic views', () => {
    const dims: VolumetricDimensions = { width: 8, height: 8, depth: 8 }
    // L-bracket: vertical stem x in [1..2], y in [1..6], z in [2..5]
    //            horizontal foot x in [1..6], y in [1..2], z in [2..5]
    const isL = (vx: number, vy: number, vz: number) =>
      vz >= 2 &&
      vz <= 5 &&
      ((vx >= 1 && vx <= 2 && vy >= 1 && vy <= 6) ||
        (vx >= 1 && vx <= 6 && vy >= 1 && vy <= 2))

    let vol = projectBoxToSixFaces(dims, isL, () => [200, 120, 40, 255])
    vol = updateVolumetricReconstructionConfig(vol, { interiorFill: 'solid' })

    const res = reconstructVoxelVolume(dims, vol.faces, vol.reconstruction)
    let expectedCount = 0
    for (let vz = 0; vz < 8; vz += 1) {
      for (let vy = 0; vy < 8; vy += 1) {
        for (let vx = 0; vx < 8; vx += 1) {
          const expected = isL(vx, vy, vz)
          if (expected) expectedCount += 1
          expect(res.volume.isOccupied(vx, vy, vz)).toBe(expected)
        }
      }
    }
    expect(res.occupiedVoxelCount).toBe(expectedCount)
  })

  it('handles incomplete views via configurable opposite-face mirroring and unconstrained axes', () => {
    const dims: VolumetricDimensions = { width: 8, height: 8, depth: 8 }
    let vol = createDefaultVolumetricProjectData({
      dimensions: dims,
      colorMode: 'rgba8',
      reconstruction: {
        mirrorOmittedFaces: true,
        interiorFill: 'solid',
      },
    })

    // Paint ONLY Front (4x4 square at u in [2..5], v in [2..5]) and Right (2x4 at u in [3..4], v in [2..5])
    // Back mirrors Front horizontally (same [2..5] centered); Left mirrors Right horizontally; Top/Bottom omitted -> unconstrained along Y within [2..5]
    const frontPx = paintRgbaRect(8, 8, 2, 2, 5, 5, [255, 0, 0, 255])
    const rightPx = paintRgbaRect(8, 8, 3, 2, 4, 5, [0, 255, 0, 255])
    vol = updateVolumetricFaceBuffer(vol, 'front', createPixelBufferFromBytes('rgba8', 8, 8, frontPx))
    vol = updateVolumetricFaceBuffer(vol, 'right', createPixelBufferFromBytes('rgba8', 8, 8, rightPx))

    const res = reconstructVoxelVolume(dims, vol.faces, vol.reconstruction)
    expect(res.effectiveFaces.back.mirroredFromOpposite).toBe(true)
    expect(res.effectiveFaces.left.mirroredFromOpposite).toBe(true)
    expect(res.effectiveFaces.top.active).toBe(false)
    expect(res.effectiveFaces.bottom.active).toBe(false)
    expect(res.activeAxisPairCount).toBe(2)

    // vx in [2..5] (4), vy in [2..5] (4), vz in [3..4] (2) -> 4 * 4 * 2 = 32 voxels
    expect(res.occupiedVoxelCount).toBe(32)
    // Corner at (+Z, +X) = (vx=5, vy=5, vz=4): front d=3, right d=2 -> nearest-surface picks Right (green)!
    expect(res.volume.getVoxel(5, 5, 4)?.g).toBe(255)
    // Center front voxel (vx=3, vy=4, vz=4): unoccluded on front (d=3), occluded on right (d=4) -> Front (red)!
    expect(res.volume.getVoxel(3, 4, 4)?.r).toBe(255)

    // Disable mirrorOmittedFaces -> back/left inactive, still uses Front & Right cleanly
    const noMirrorCfg = { ...vol.reconstruction, mirrorOmittedFaces: false }
    const resNoMirror = reconstructVoxelVolume(dims, vol.faces, noMirrorCfg)
    expect(resNoMirror.effectiveFaces.back.active).toBe(false)
    expect(resNoMirror.occupiedVoxelCount).toBe(32)
  })

  it('respects visibility flags and resolves conflicting surface colors by unoccluded ray & conflict rule', () => {
    const dims: VolumetricDimensions = { width: 8, height: 8, depth: 8 }
    const fillSolid = (vx: number, vy: number, vz: number) =>
      vx >= 1 && vx <= 6 && vy >= 1 && vy <= 6 && vz >= 1 && vz <= 6

    const base = projectBoxToSixFaces(dims, fillSolid, (faceId) => {
      switch (faceId) {
        case 'front':
          return [255, 0, 0, 255]
        case 'right':
          return [0, 255, 0, 255]
        case 'top':
          return [0, 0, 255, 255]
        default:
          return [200, 200, 200, 255]
      }
    })

    // Corner voxel (6, 6, 6): unoccluded from Front (d=1), Right (d=1), Top (d=1) — exact tie in d!
    // priority-axis with default axisPriority [front, back, right, ...] -> Front (red) wins
    const resPriority = reconstructVoxelVolume(dims, base.faces, {
      ...base.reconstruction,
      colorConflictRule: 'priority-axis',
    })
    expect(resPriority.volume.getVoxel(6, 6, 6)).toMatchObject({ r: 255, g: 0, b: 0 })

    // priority-axis with ['top', ...] -> Top (blue) wins
    const resTopWins = reconstructVoxelVolume(dims, base.faces, {
      ...base.reconstruction,
      colorConflictRule: 'priority-axis',
      axisPriority: ['top', 'right', 'front', 'back', 'left', 'bottom'],
    })
    expect(resTopWins.volume.getVoxel(6, 6, 6)).toMatchObject({ r: 0, g: 0, b: 255 })

    // average-visible averages Front (255,0,0), Right (0,255,0), Top (0,0,255) -> (85, 85, 85)
    const resAvg = reconstructVoxelVolume(dims, base.faces, {
      ...base.reconstruction,
      colorConflictRule: 'average-visible',
    })
    expect(resAvg.volume.getVoxel(6, 6, 6)).toMatchObject({ r: 85, g: 85, b: 85 })

    // Interior-away voxel (6, 3, 3): Front is OCCLUDED at vz=3 (behind vz=6), while Right at vx=6 is UNOCCLUDED!
    // Even with 'front-priority', unoccluded Right (green) MUST NOT be overwritten by occluded Front!
    const resFrontPriority = reconstructVoxelVolume(dims, base.faces, {
      ...base.reconstruction,
      colorConflictRule: 'front-priority',
    })
    expect(resFrontPriority.volume.getVoxel(6, 3, 3)).toMatchObject({ r: 0, g: 255, b: 0 })

    // Notched side faces carve [vy=1, vy=6]; hiding both right and left removes that side constraint
    const notchRightPx = paintRgbaRect(8, 8, 1, 2, 6, 5, [0, 255, 0, 255])
    let notched = updateVolumetricFaceBuffer(
      base,
      'right',
      createPixelBufferFromBytes('rgba8', 8, 8, notchRightPx),
    )
    notched = updateVolumetricFaceBuffer(
      notched,
      'left',
      createPixelBufferFromBytes('rgba8', 8, 8, notchRightPx),
    )
    const resNotched = reconstructVoxelVolume(dims, notched.faces, {
      ...notched.reconstruction,
      interiorFill: 'solid',
    })
    expect(resNotched.volume.isOccupied(3, 6, 3)).toBe(false)

    notched = updateVolumetricFaceMetadata(notched, 'right', { visible: false })
    notched = updateVolumetricFaceMetadata(notched, 'left', { visible: false })
    const resHidden = reconstructVoxelVolume(dims, notched.faces, {
      ...notched.reconstruction,
      interiorFill: 'solid',
    })
    expect(resHidden.volume.isOccupied(3, 6, 3)).toBe(true)
  })

  it('preserves translucency and handles hollow, shell, and solid interior fill modes', () => {
    const dims: VolumetricDimensions = { width: 8, height: 8, depth: 8 }
    // 6x6x6 solid cube [1..6]^3 -> outer surface 6^3 - 4^3 = 216 - 64 = 152 voxels, inner core 4^3 = 64 voxels
    const isCube = (vx: number, vy: number, vz: number) =>
      vx >= 1 && vx <= 6 && vy >= 1 && vy <= 6 && vz >= 1 && vz <= 6

    const glassCube = projectBoxToSixFaces(dims, isCube, () => [100, 180, 255, 128])

    // Hollow mode: only exterior 152 voxels, core (3,3,3) is empty
    const resHollow = reconstructVoxelVolume(dims, glassCube.faces, {
      ...glassCube.reconstruction,
      interiorFill: 'hollow',
      preserveTranslucent: true,
    })
    expect(resHollow.occupiedVoxelCount).toBe(152)
    expect(resHollow.volume.isOccupied(3, 3, 3)).toBe(false)
    expect(resHollow.volume.getVoxel(1, 3, 3)?.a).toBe(128)

    // Solid mode: all 216 voxels occupied, interior inherited nearest exterior RGB
    const resSolid = reconstructVoxelVolume(dims, glassCube.faces, {
      ...glassCube.reconstruction,
      interiorFill: 'solid',
      preserveTranslucent: false,
    })
    expect(resSolid.occupiedVoxelCount).toBe(216)
    expect(resSolid.volume.getVoxel(3, 3, 3)).toMatchObject({
      r: 100,
      g: 180,
      b: 255,
      a: 255,
      origin: 'filled',
    })

    // Shell thickness 2: keeps distance 1 (152) + distance 2 (4^3 - 2^3 = 56) = 208 voxels; deepest 2^3 center empty!
    const resShell2 = reconstructVoxelVolume(dims, glassCube.faces, {
      ...glassCube.reconstruction,
      interiorFill: 'shell',
      shellThickness: 2,
    })
    expect(resShell2.occupiedVoxelCount).toBe(208)
    expect(resShell2.volume.isOccupied(2, 2, 2)).toBe(true)
    expect(resShell2.volume.isOccupied(3, 3, 3)).toBe(false)

    // Alpha threshold test: alpha=10 pixels inside [1..6] stay carved out when alphaThreshold=16
    // even when front has an active opaque pixel at (0, 0)
    const belowThresh = paintRgbaRect(8, 8, 1, 1, 6, 6, [255, 0, 0, 10])
    belowThresh[3] = 255 // pixel (0,0) makes front face active, outside [1..6] cube bounds
    const thresholdVol = updateVolumetricFaceBuffer(
      glassCube,
      'front',
      createPixelBufferFromBytes('rgba8', 8, 8, belowThresh),
    )
    const resThresh = reconstructVoxelVolume(dims, thresholdVol.faces, {
      ...thresholdVol.reconstruction,
      alphaThreshold: 16,
    })
    expect(resThresh.occupiedVoxelCount).toBe(0)
  })

  it('documents & verifies visual hull cavity limitation while carve-and-fill handles indexed8 documents', () => {
    // 1. Visual hull cavity limitation check: a solid 6x6x6 cube whose Front center pixel (3,3) is carved,
    //    while Back center pixel is opaque. A blind pocket from Front only CANNOT be hollowed unless Back is also transparent.
    const dims: VolumetricDimensions = { width: 8, height: 8, depth: 8 }
    const isCube = (vx: number, vy: number, vz: number) =>
      vx >= 1 && vx <= 6 && vy >= 1 && vy <= 6 && vz >= 1 && vz <= 6
    const base = projectBoxToSixFaces(dims, isCube, () => [180, 90, 90, 255])

    // Carve through-hole along Z by making Front(3,4) transparent AND disabling mirror (or carving Back too)
    // Case A: Only Front(vx=3, vy=3) is transparent AND Back(vx=3, vy=3) is ALSO transparent -> pierces cleanly!
    const frontHole = paintRgbaRect(
      8,
      8,
      3,
      4,
      3,
      4,
      [0, 0, 0, 0],
      new Uint8ClampedArray(base.faces.front.buffer.data.toUint8Array()),
    )
    const backHole = paintRgbaRect(
      8,
      8,
      4,
      4,
      4,
      4,
      [0, 0, 0, 0],
      new Uint8ClampedArray(base.faces.back.buffer.data.toUint8Array()),
    )
    let pierced = updateVolumetricFaceBuffer(base, 'front', createPixelBufferFromBytes('rgba8', 8, 8, frontHole))
    pierced = updateVolumetricFaceBuffer(pierced, 'back', createPixelBufferFromBytes('rgba8', 8, 8, backHole))

    const resPierced = reconstructVoxelVolume(dims, pierced.faces, {
      ...pierced.reconstruction,
      interiorFill: 'solid',
    })
    expect(resPierced.volume.isOccupied(3, 3, 6)).toBe(false)
    expect(resPierced.volume.isOccupied(3, 3, 1)).toBe(false)

    // 2. End-to-end indexed8 document reconstruction integration
    const docIdx = createDocument({
      width: 16,
      height: 16,
      colorMode: 'indexed8',
      paletteColors: ['#000000', '#ef4444', '#3b82f6'],
    })
    let volIdx = createDefaultVolumetricProjectData({
      dimensions: { width: 8, height: 8, depth: 8 },
      colorMode: 'indexed8',
      paletteId: docIdx.palette.id,
      reconstruction: {
        ...DEFAULT_VOLUMETRIC_RECONSTRUCTION_CONFIG,
        algorithm: 'carve-and-fill',
        interiorFill: 'hollow',
      },
    })
    const idxBytes = new Uint8Array(64)
    for (let y = 2; y <= 5; y += 1) {
      for (let x = 2; x <= 5; x += 1) {
        idxBytes[y * 8 + x] = 2
      }
    }
    volIdx = updateVolumetricFaceBuffer(
      volIdx,
      'front',
      createPixelBufferFromBytes('indexed8', 8, 8, docIdx.palette.id, idxBytes),
    )
    const attached = attachVolumetricToDocument(docIdx, volIdx)
    const reconstructedDoc = reconstructDocumentVolumetric(attached)
    expect(reconstructedDoc.volumetric?.sync.status).toBe('in-sync')
    expect(reconstructedDoc.volumetric?.voxelModel?.chunks['0,0,0']).toBeDefined()
    expect(validateDocument(reconstructedDoc)).toEqual([])
  })

  it('preserves asymmetric opposite-face details under carve-and-fill without cross-side erasure', () => {
    const dims: VolumetricDimensions = { width: 8, height: 8, depth: 8 }
    let vol = createDefaultVolumetricProjectData({
      dimensions: dims,
      colorMode: 'rgba8',
      reconstruction: {
        algorithm: 'carve-and-fill',
        interiorFill: 'solid',
        mirrorOmittedFaces: false,
        colorConflictRule: 'nearest-surface',
      },
    })

    // Front (+Z): center torso [2..5]x[1..5] + right-side raised arm (vx=6, vy=4..6)
    let frontPx = paintRgbaRect(8, 8, 2, 2, 5, 6, [220, 180, 60, 255])
    frontPx = paintRgbaRect(8, 8, 6, 1, 6, 3, [255, 80, 80, 255], frontPx)

    // Back (-Z): center torso + back-facing tail on left side in front-coords (vx=2..3, vy=0..1 -> back u=4..5, v=6..7)
    let backPx = paintRgbaRect(8, 8, 2, 2, 5, 6, [180, 140, 40, 255])
    backPx = paintRgbaRect(8, 8, 4, 6, 5, 7, [60, 140, 255, 255], backPx)

    // Right (+X, u=D-1-vz): raised sword in upper half (v=1..3 -> vy=4..6) across vz=2..5 (u=2..5)
    const rightPx = paintRgbaRect(8, 8, 2, 1, 5, 6, [255, 80, 80, 255])
    // Left (-X, u=vz): lower torso (v=2..6 -> vy=1..5) + back-facing tail (u=0..1, v=6..7 -> vz=0..1, vy=0..1)
    let leftPx = paintRgbaRect(8, 8, 2, 2, 5, 6, [80, 200, 120, 255])
    leftPx = paintRgbaRect(8, 8, 0, 6, 1, 7, [60, 140, 255, 255], leftPx)

    vol = updateVolumetricFaceBuffer(vol, 'front', createPixelBufferFromBytes('rgba8', 8, 8, frontPx))
    vol = updateVolumetricFaceBuffer(vol, 'back', createPixelBufferFromBytes('rgba8', 8, 8, backPx))
    vol = updateVolumetricFaceBuffer(vol, 'right', createPixelBufferFromBytes('rgba8', 8, 8, rightPx))
    vol = updateVolumetricFaceBuffer(vol, 'left', createPixelBufferFromBytes('rgba8', 8, 8, leftPx))

    const res = reconstructVoxelVolume(dims, vol.faces, vol.reconstruction)

    // Right-half raised sword at vx=6, vy=6, vz=5 must survive even though Left (-X) is empty at vy=6!
    expect(res.volume.isOccupied(6, 6, 5)).toBe(true)
    // Back-half tail at vx=2, vy=1, vz=1 must survive even though Front (+Z) is empty at vy=1!
    expect(res.volume.isOccupied(2, 1, 1)).toBe(true)
    // Front-half at vx=2, vy=1, vz=6 stays empty because Front is empty there
    expect(res.volume.isOccupied(2, 1, 6)).toBe(false)
    // Left-half at vx=1, vy=6, vz=4 stays empty because Left is empty at vy=6
    expect(res.volume.isOccupied(1, 6, 4)).toBe(false)
  })
})

