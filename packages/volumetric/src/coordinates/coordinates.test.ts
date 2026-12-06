import { describe, expect, it } from 'vitest'
import {
  VOLUMETRIC_FACE_IDS,
  createPixelBufferFromBytes,
  type VolumetricDimensions,
} from '@pxlb/document'
import {
  faceCoordToVoxel,
  getFaceAxisBasis,
  getFaceDepthExtent,
  getFaceDimensions,
  getOppositeFaceId,
  getOppositeFaceMirrorAxis,
  mirrorFacePixelCoord,
  mirrorPixelBuffer,
  voxelToFaceCoord,
  voxelToWorldBounds,
  voxelToWorldCenter,
  worldToVoxelCoord,
} from './faceProjection'

describe('volumetric coordinate projections', () => {
  const nonCubicDims: VolumetricDimensions = { width: 12, height: 20, depth: 8 }

  it('computes exact face resolutions and depth extents for non-cubic (W, H, D)', () => {
    expect(getFaceDimensions(nonCubicDims, 'front')).toEqual({ width: 12, height: 20 })
    expect(getFaceDimensions(nonCubicDims, 'back')).toEqual({ width: 12, height: 20 })
    expect(getFaceDimensions(nonCubicDims, 'right')).toEqual({ width: 8, height: 20 })
    expect(getFaceDimensions(nonCubicDims, 'left')).toEqual({ width: 8, height: 20 })
    expect(getFaceDimensions(nonCubicDims, 'top')).toEqual({ width: 12, height: 8 })
    expect(getFaceDimensions(nonCubicDims, 'bottom')).toEqual({ width: 12, height: 8 })

    expect(getFaceDepthExtent(nonCubicDims, 'front')).toBe(8)
    expect(getFaceDepthExtent(nonCubicDims, 'back')).toBe(8)
    expect(getFaceDepthExtent(nonCubicDims, 'right')).toBe(12)
    expect(getFaceDepthExtent(nonCubicDims, 'left')).toBe(12)
    expect(getFaceDepthExtent(nonCubicDims, 'top')).toBe(20)
    expect(getFaceDepthExtent(nonCubicDims, 'bottom')).toBe(20)
  })

  it('bijects every voxel (vx, vy, vz) <-> (face, u, v, d) across all 6 faces', () => {
    const { width: W, height: H, depth: D } = nonCubicDims
    for (const faceId of VOLUMETRIC_FACE_IDS) {
      const seenFaceCoords = new Set<string>()
      const res = getFaceDimensions(nonCubicDims, faceId)
      const depthExtent = getFaceDepthExtent(nonCubicDims, faceId)

      for (let vz = 0; vz < D; vz += 1) {
        for (let vy = 0; vy < H; vy += 1) {
          for (let vx = 0; vx < W; vx += 1) {
            const fc = voxelToFaceCoord(vx, vy, vz, faceId, nonCubicDims)
            expect(fc.u).toBeGreaterThanOrEqual(0)
            expect(fc.u).toBeLessThan(res.width)
            expect(fc.v).toBeGreaterThanOrEqual(0)
            expect(fc.v).toBeLessThan(res.height)
            expect(fc.d).toBeGreaterThanOrEqual(0)
            expect(fc.d).toBeLessThan(depthExtent)

            const key = `${fc.u},${fc.v},${fc.d}`
            expect(seenFaceCoords.has(key)).toBe(false)
            seenFaceCoords.add(key)

            const roundTrip = faceCoordToVoxel(faceId, fc.u, fc.v, fc.d, nonCubicDims)
            expect(roundTrip).toEqual({ vx, vy, vz })
          }
        }
      }
      expect(seenFaceCoords.size).toBe(W * H * D)
    }
  })

  it('maintains exact seam continuity at shared cube corners and edges', () => {
    const { width: W, height: H, depth: D } = nonCubicDims

    // Top-Front-Right corner (W-1, H-1, D-1)
    expect(voxelToFaceCoord(W - 1, H - 1, D - 1, 'front', nonCubicDims)).toEqual({
      faceId: 'front',
      u: W - 1,
      v: 0,
      d: 0,
    })
    expect(voxelToFaceCoord(W - 1, H - 1, D - 1, 'right', nonCubicDims)).toEqual({
      faceId: 'right',
      u: 0,
      v: 0,
      d: 0,
    })
    expect(voxelToFaceCoord(W - 1, H - 1, D - 1, 'top', nonCubicDims)).toEqual({
      faceId: 'top',
      u: W - 1,
      v: D - 1,
      d: 0,
    })

    // Bottom-Front-Left corner (0, 0, D-1)
    expect(voxelToFaceCoord(0, 0, D - 1, 'front', nonCubicDims)).toEqual({
      faceId: 'front',
      u: 0,
      v: H - 1,
      d: 0,
    })
    expect(voxelToFaceCoord(0, 0, D - 1, 'left', nonCubicDims)).toEqual({
      faceId: 'left',
      u: D - 1,
      v: H - 1,
      d: 0,
    })
    expect(voxelToFaceCoord(0, 0, D - 1, 'bottom', nonCubicDims)).toEqual({
      faceId: 'bottom',
      u: 0,
      v: 0,
      d: 0,
    })

    // Top-Back-Left corner (0, H-1, 0)
    expect(voxelToFaceCoord(0, H - 1, 0, 'back', nonCubicDims)).toEqual({
      faceId: 'back',
      u: W - 1,
      v: 0,
      d: 0,
    })
    expect(voxelToFaceCoord(0, H - 1, 0, 'left', nonCubicDims)).toEqual({
      faceId: 'left',
      u: 0,
      v: 0,
      d: 0,
    })
    expect(voxelToFaceCoord(0, H - 1, 0, 'top', nonCubicDims)).toEqual({
      faceId: 'top',
      u: 0,
      v: 0,
      d: 0,
    })
  })

  it('aligns opposite faces accurately via mirror axis transforms', () => {
    const { width: W, height: H, depth: D } = nonCubicDims
    // Pick an asymmetric interior point (vx=2, vy=5, vz=1)
    const f = voxelToFaceCoord(2, 5, 1, 'front', nonCubicDims)
    const b = voxelToFaceCoord(2, 5, 1, 'back', nonCubicDims)
    expect(mirrorFacePixelCoord(f.u, f.v, W, H, getOppositeFaceMirrorAxis('front'))).toEqual({
      u: b.u,
      v: b.v,
    })

    const r = voxelToFaceCoord(2, 5, 1, 'right', nonCubicDims)
    const l = voxelToFaceCoord(2, 5, 1, 'left', nonCubicDims)
    expect(mirrorFacePixelCoord(r.u, r.v, D, H, getOppositeFaceMirrorAxis('right'))).toEqual({
      u: l.u,
      v: l.v,
    })

    const t = voxelToFaceCoord(2, 5, 1, 'top', nonCubicDims)
    const bt = voxelToFaceCoord(2, 5, 1, 'bottom', nonCubicDims)
    expect(mirrorFacePixelCoord(t.u, t.v, W, D, getOppositeFaceMirrorAxis('top'))).toEqual({
      u: bt.u,
      v: bt.v,
    })

    expect(getOppositeFaceId('front')).toBe('back')
    expect(getOppositeFaceId('right')).toBe('left')
    expect(getOppositeFaceId('top')).toBe('bottom')
  })

  it('satisfies pixel buffer mirror identity (double mirror === original) for rgba8 and indexed8', () => {
    const rgba = new Uint8ClampedArray(8 * 8 * 4)
    rgba[0] = 255
    rgba[3] = 255
    rgba[(1 * 8 + 3) * 4 + 1] = 180
    rgba[(1 * 8 + 3) * 4 + 3] = 200
    const rgbaBuf = createPixelBufferFromBytes('rgba8', 8, 8, rgba)

    const flippedH = mirrorPixelBuffer(rgbaBuf, 'horizontal')
    expect(flippedH.data.byteAt((0 * 8 + 7) * 4)).toBe(255)
    expect(mirrorPixelBuffer(flippedH, 'horizontal').data.toUint8Array()).toEqual(
      rgbaBuf.data.toUint8Array(),
    )

    const idx = new Uint8Array(8 * 8)
    idx[2 * 8 + 5] = 7
    const idxBuf = createPixelBufferFromBytes('indexed8', 8, 8, 'pal_1', idx)
    const flippedV = mirrorPixelBuffer(idxBuf, 'vertical')
    expect(flippedV.data.byteAt(5 * 8 + 5)).toBe(7)
    expect(mirrorPixelBuffer(flippedV, 'vertical').data.toUint8Array()).toEqual(
      idxBuf.data.toUint8Array(),
    )
  })

  it('converts voxel <-> world space coordinates cleanly including non-unit voxelScale', () => {
    const scale = 0.25
    const bounds = voxelToWorldBounds(0, 0, 0, nonCubicDims, scale)
    expect(bounds.min).toEqual({ x: -1.5, y: -2.5, z: -1 })
    expect(bounds.max).toEqual({ x: -1.25, y: -2.25, z: -0.75 })
    expect(bounds.center).toEqual({ x: -1.375, y: -2.375, z: -0.875 })

    const center = voxelToWorldCenter(11, 19, 7, nonCubicDims, scale)
    const picked = worldToVoxelCoord(center.x, center.y, center.z, nonCubicDims, scale)
    expect(picked).toEqual({ vx: 11, vy: 19, vz: 7, inBounds: true })

    const outside = worldToVoxelCoord(99, 0, 0, nonCubicDims, scale)
    expect(outside.inBounds).toBe(false)
  })

  it('provides orthonormal basis vectors matching face projections', () => {
    for (const faceId of VOLUMETRIC_FACE_IDS) {
      const basis = getFaceAxisBasis(faceId, nonCubicDims)
      const dotNTu =
        basis.outwardNormal.x * basis.tangentU.x +
        basis.outwardNormal.y * basis.tangentU.y +
        basis.outwardNormal.z * basis.tangentU.z
      const dotNTv =
        basis.outwardNormal.x * basis.tangentV.x +
        basis.outwardNormal.y * basis.tangentV.y +
        basis.outwardNormal.z * basis.tangentV.z
      const dotTuTv =
        basis.tangentU.x * basis.tangentV.x +
        basis.tangentU.y * basis.tangentV.y +
        basis.tangentU.z * basis.tangentV.z
      expect(dotNTu).toBe(0)
      expect(dotNTv).toBe(0)
      expect(dotTuTv).toBe(0)
      expect(basis.outwardNormal).toEqual({
        x: basis.inwardRay.x === 0 ? 0 : -basis.inwardRay.x,
        y: basis.inwardRay.y === 0 ? 0 : -basis.inwardRay.y,
        z: basis.inwardRay.z === 0 ? 0 : -basis.inwardRay.z,
      })
    }
  })

  it('rejects out-of-bounds voxel and face coordinates explicitly', () => {
    expect(() => voxelToFaceCoord(-1, 0, 0, 'front', nonCubicDims)).toThrow()
    expect(() => voxelToFaceCoord(0, 20, 0, 'front', nonCubicDims)).toThrow()
    expect(() => faceCoordToVoxel('right', 8, 0, 0, nonCubicDims)).toThrow()
    expect(() => faceCoordToVoxel('top', 0, 0, 20, nonCubicDims)).toThrow()
  })
})
