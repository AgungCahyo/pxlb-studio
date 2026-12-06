import { describe, expect, it } from 'vitest'
import {
  VOLUMETRIC_FACE_IDS,
  createDocument,
  createPixelBufferFromBytes,
  getVolumetricFaceResolution,
  type VolumetricFaceId,
} from '@pxlb/document'
import {
  reconstructDocumentVolumetric,
  resizeVolumetricDimensions,
  updateVolumetricFaceBuffer,
} from '@pxlb/volumetric'
import {
  clampVolumetricOnionSkinOpacity,
  computeVolumetricCrossViewOverlay,
  createDefaultVolumetricOnionSkinSettings,
  getVolumetricReferenceRelation,
} from './crossViewOverlay'
import { enableVolumetricModeOnDocument } from './faceCanvasBridge'

function paintRgbaPixel(
  width: number,
  height: number,
  coords: ReadonlyArray<{ x: number; y: number; r: number; g: number; b: number; a?: number }>,
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4)
  for (const pt of coords) {
    const off = (pt.y * width + pt.x) * 4
    buf[off] = pt.r
    buf[off + 1] = pt.g
    buf[off + 2] = pt.b
    buf[off + 3] = pt.a ?? 255
  }
  return buf
}

describe('computeVolumetricCrossViewOverlay (Multi-View Onion Skin)', () => {
  it('returns null for classic 2D documents', () => {
    const doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    expect(computeVolumetricCrossViewOverlay(doc, 'front')).toBeNull()
  })

  it('provides defaults and clamps Onion Skin opacity safely between 0.1 and 0.75', () => {
    const defaults = createDefaultVolumetricOnionSkinSettings()
    expect(defaults.enabled).toBe(true)
    expect(defaults.opacity).toBe(0.35)
    expect(defaults.showAlignmentGuides).toBe(true)
    for (const faceId of VOLUMETRIC_FACE_IDS) {
      expect(defaults.visibleFaces[faceId]).toBe(true)
    }

    expect(clampVolumetricOnionSkinOpacity(0)).toBe(0.1)
    expect(clampVolumetricOnionSkinOpacity(0.99)).toBe(0.75)
    expect(clampVolumetricOnionSkinOpacity(0.42)).toBe(0.42)
    expect(clampVolumetricOnionSkinOpacity(Number.NaN)).toBe(0.35)
  })

  it('maps exact spatial relations for all 6 active orthographic views (5 refs each)', () => {
    const dims = { width: 8, height: 8, depth: 8 } as const
    const expected: Record<VolumetricFaceId, Record<VolumetricFaceId, string | null>> = {
      front: { front: null, back: 'opposite', top: 'top', bottom: 'bottom', left: 'left', right: 'right' },
      back: { back: null, front: 'opposite', top: 'top', bottom: 'bottom', right: 'left', left: 'right' },
      right: { right: null, left: 'opposite', top: 'top', bottom: 'bottom', front: 'left', back: 'right' },
      left: { left: null, right: 'opposite', top: 'top', bottom: 'bottom', back: 'left', front: 'right' },
      top: { top: null, bottom: 'opposite', back: 'top', front: 'bottom', left: 'left', right: 'right' },
      bottom: { bottom: null, top: 'opposite', front: 'top', back: 'bottom', left: 'left', right: 'right' },
    }

    const base = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    const doc = enableVolumetricModeOnDocument(base, 8)
    for (const activeId of VOLUMETRIC_FACE_IDS) {
      const overlay = computeVolumetricCrossViewOverlay(doc, activeId)
      expect(overlay).not.toBeNull()
      expect(overlay?.referenceOrder).toHaveLength(5)
      expect(overlay?.referenceOrder).not.toContain(activeId)
      for (const candidateId of VOLUMETRIC_FACE_IDS) {
        expect(getVolumetricReferenceRelation(activeId, candidateId, dims)).toBe(
          expected[activeId][candidateId],
        )
      }
    }
  })

  it('projects opposite face and multiple asymmetric orthogonal views accurately onto all 6 active faces', () => {
    const base = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    const doc = enableVolumetricModeOnDocument(base, 8)

    // Paint landmarks in 3D space:
    // - Front: (u=1, v=5) -> voxel vx=1, vy=2, vz=7
    // - Back: asymmetric red dot at (u=2, v=3) -> voxel vx=5, vy=4, vz=0
    // - Top: cyan dot at (u=1, v=3) -> voxel vx=1, vy=7, vz=3
    // - Left: green dot at (u=6, v=4) -> voxel vx=0, vy=3, vz=6 (near front)
    // - Right: yellow dot at (u=5, v=2) -> voxel vx=7, vy=5, vz=2 (near back)
    // - Bottom: magenta dot at (u=4, v=2) -> voxel vx=4, vy=0, vz=5
    let vol = updateVolumetricFaceBuffer(
      doc.volumetric!,
      'front',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 1, y: 5, r: 240, g: 80, b: 40 }])),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'back',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 2, y: 3, r: 220, g: 20, b: 60 }])),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'top',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 1, y: 3, r: 50, g: 180, b: 255 }])),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'left',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 6, y: 4, r: 40, g: 210, b: 90 }])),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'right',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 5, y: 2, r: 250, g: 220, b: 40 }])),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'bottom',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 4, y: 2, r: 210, g: 70, b: 230 }])),
    )
    const updatedDoc = { ...doc, volumetric: vol }

    // 1. Inspecting FRONT:
    // - Opposite Back(u=2,v=3) mirrors horizontally to (u=5, v=3)
    // - Top(u=1) projects onto Front's top edge (u=1, v=0)
    // - Bottom(u=4) projects onto Front's bottom edge (u=4, v=7)
    // - Left(v=4) projects onto Front's left edge (u=0, v=4)
    // - Right(v=2) projects onto Front's right edge (u=7, v=2)
    const frontOverlay = computeVolumetricCrossViewOverlay(updatedDoc, 'front')!
    expect(frontOverlay.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.back?.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.top?.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.bottom?.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.left?.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.right?.hasProjectedPixels).toBe(true)

    const backOnFrontOff = (3 * 8 + 5) * 4
    expect(frontOverlay.projectedRgba[backOnFrontOff]).toBe(220)
    const topOnFrontOff = (0 * 8 + 1) * 4
    expect(frontOverlay.projectedRgba[topOnFrontOff + 2]).toBe(255)
    const bottomOnFrontOff = (7 * 8 + 4) * 4
    expect(frontOverlay.projectedRgba[bottomOnFrontOff]).toBe(210)
    const leftOnFrontOff = (4 * 8 + 0) * 4
    expect(frontOverlay.projectedRgba[leftOnFrontOff + 1]).toBe(210)
    const rightOnFrontOff = (2 * 8 + 7) * 4
    expect(frontOverlay.projectedRgba[rightOnFrontOff]).toBe(250)
    expect(frontOverlay.rowGuideLines).toEqual([2, 4])
    expect(frontOverlay.colGuideLines).toEqual([1, 4])

    // 2. Inspecting BACK:
    // - Front(u=1, v=5) mirrors to (u=6, v=5)
    // - Right (+X) is on the LEFT edge of Back (u=0, v=2)
    // - Left (-X) is on the RIGHT edge of Back (u=7, v=4)
    const backOverlay = computeVolumetricCrossViewOverlay(updatedDoc, 'back')!
    expect(backOverlay.oppositeRgba[(5 * 8 + 6) * 4]).toBe(240)
    expect(backOverlay.projectedRgba[(2 * 8 + 0) * 4]).toBe(250) // Right on left edge of Back
    expect(backOverlay.projectedRgba[(4 * 8 + 7) * 4 + 1]).toBe(210) // Left on right edge of Back

    // 3. Inspecting RIGHT:
    // - Front shares row v=5, Back shares row v=3; Top(v=3) -> u=4; Bottom(v=2) -> u=2
    const rightOverlay = computeVolumetricCrossViewOverlay(updatedDoc, 'right')!
    expect(rightOverlay.rowGuideLines).toEqual([3, 5])
    expect(rightOverlay.colGuideLines).toEqual([2, 4])

    // 4. Inspecting LEFT, TOP, BOTTOM all produce valid projections
    expect(computeVolumetricCrossViewOverlay(updatedDoc, 'left')?.hasProjectedPixels).toBe(true)
    expect(computeVolumetricCrossViewOverlay(updatedDoc, 'top')?.hasProjectedPixels).toBe(true)
    expect(computeVolumetricCrossViewOverlay(updatedDoc, 'bottom')?.hasProjectedPixels).toBe(true)
  })

  it('respects individual reference face toggles and updates guides/projections dynamically', () => {
    const base = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    let doc = enableVolumetricModeOnDocument(base, 8)
    let vol = updateVolumetricFaceBuffer(
      doc.volumetric!,
      'back',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 2, y: 2, r: 200, g: 40, b: 40 }])),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'left',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 4, y: 3, r: 40, g: 200, b: 40 }])),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'top',
      createPixelBufferFromBytes('rgba8', 8, 8, paintRgbaPixel(8, 8, [{ x: 5, y: 4, r: 40, g: 80, b: 220 }])),
    )
    doc = { ...doc, volumetric: vol }

    const onlyTop = computeVolumetricCrossViewOverlay(doc, 'front', {
      visibleFaces: { back: false, left: false, right: false, bottom: false, top: true },
    })!
    expect(onlyTop.hasOppositePixels).toBe(false)
    expect(onlyTop.perFaceProjections.back?.hasProjectedPixels).toBe(false)
    expect(onlyTop.perFaceProjections.left?.hasProjectedPixels).toBe(false)
    expect(onlyTop.perFaceProjections.top?.hasProjectedPixels).toBe(true)
    expect(onlyTop.rowGuideLines).toEqual([])
    expect(onlyTop.colGuideLines).toEqual([5])

    const allDisabled = computeVolumetricCrossViewOverlay(doc, 'front', {
      visibleFaces: { back: false, left: false, right: false, bottom: false, top: false },
    })!
    expect(allDisabled.hasProjectedPixels).toBe(false)
    expect(allDisabled.rowGuideLines).toEqual([])
    expect(allDisabled.colGuideLines).toEqual([])
  })

  it('stays aligned after non-cubic dimension resize and never mutates volumetric document data', () => {
    const base = createDocument({ width: 12, height: 14, colorMode: 'rgba8' })
    let doc = enableVolumetricModeOnDocument(base, 12)
    let vol = updateVolumetricFaceBuffer(
      doc.volumetric!,
      'front',
      createPixelBufferFromBytes('rgba8', 12, 14, paintRgbaPixel(12, 14, [{ x: 3, y: 6, r: 255, g: 120, b: 0 }])),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'top',
      createPixelBufferFromBytes('rgba8', 12, 12, paintRgbaPixel(12, 12, [{ x: 3, y: 5, r: 0, g: 180, b: 255 }])),
    )
    vol = resizeVolumetricDimensions(vol, { width: 12, height: 14, depth: 8 }, doc.palette.id, undefined, 'bottom-center')
    doc = reconstructDocumentVolumetric({ ...doc, volumetric: vol })

    const snapshotBefore = JSON.stringify(doc.volumetric)
    const rightRes = getVolumetricFaceResolution(doc.volumetric!.dimensions, 'right')
    expect(rightRes).toEqual({ width: 8, height: 14 })

    const rightOverlay = computeVolumetricCrossViewOverlay(doc, 'right')!
    expect(rightOverlay.width).toBe(8)
    expect(rightOverlay.height).toBe(14)
    expect(rightOverlay.rowGuideLines).toContain(6)
    expect(rightOverlay.hasProjectedPixels).toBe(true)
    expect(JSON.stringify(doc.volumetric)).toBe(snapshotBefore)
  })
})
