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
  applyOnionSkinPreset,
  clampVolumetricOnionSkinOpacity,
  computeVolumetricCrossViewOverlay,
  createDefaultVolumetricOnionSkinSettings,
  getVolumetricReferenceRelation,
  resolveOnionSkinPreset,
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
    // - Opposite Back(u=2,v=3) mirrors horizontally to (u=5, v=3) -> oppositeRgba & perFaceProjections.back.rgba hold exact raw RGB
    // - Top(u=1, v=3 -> vx=1, vz=3 -> d_front=4) unfolds downward across Front to (u=1, v=4)
    // - Bottom(u=4, v=2 -> vx=4, vz=5 -> d_front=2) unfolds upward from bottom edge to (u=4, v=5)
    // - Left(u=6, v=4 -> vz=6, d_front=1) unfolds rightward from left edge to (u=1, v=4)
    // - Right(u=5, v=2 -> vz=2, d_front=5) unfolds leftward from right edge to (u=2, v=2)
    const frontOverlay = computeVolumetricCrossViewOverlay(updatedDoc, 'front')!
    expect(frontOverlay.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.back?.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.top?.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.bottom?.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.left?.hasProjectedPixels).toBe(true)
    expect(frontOverlay.perFaceProjections.right?.hasProjectedPixels).toBe(true)

    expect(frontOverlay.oppositeRgba[(3 * 8 + 5) * 4]).toBe(220)
    expect(frontOverlay.perFaceProjections.back?.rgba[(3 * 8 + 5) * 4]).toBe(220)
    expect(frontOverlay.perFaceProjections.back?.outlinePath).toContain('M5 3')

    // Orthogonal pixels unfold into interior spatial coords rather than collapsing onto edges!
    const topProj = frontOverlay.perFaceProjections.top!
    expect(topProj.rgba[(4 * 8 + 1) * 4 + 2]).toBe(255)
    expect(frontOverlay.projectedRgba[(4 * 8 + 1) * 4 + 3]).toBeGreaterThan(0)

    const bottomProj = frontOverlay.perFaceProjections.bottom!
    expect(bottomProj.rgba[(5 * 8 + 4) * 4]).toBe(210)
    expect(frontOverlay.projectedRgba[(5 * 8 + 4) * 4 + 3]).toBeGreaterThan(0)

    const leftProj = frontOverlay.perFaceProjections.left!
    expect(leftProj.rgba[(4 * 8 + 1) * 4 + 1]).toBe(210)

    const rightProj = frontOverlay.perFaceProjections.right!
    expect(rightProj.rgba[(2 * 8 + 2) * 4]).toBe(250)

    expect(frontOverlay.rowGuideLines).toEqual([2, 4])
    expect(frontOverlay.colGuideLines).toEqual([1, 4])

    // 2. Inspecting BACK:
    // - Front(u=1, v=5) mirrors horizontally to (u=6, v=5)
    // - Right(+X, u=5, v=2 -> vx=7, vz=2 -> d_back=2) unfolds from Back's left edge to (u=2, v=2)
    // - Left(-X, u=6, v=4 -> vx=0, vz=6 -> d_back=6) unfolds from Back's right edge to (u=1, v=4)
    const backOverlay = computeVolumetricCrossViewOverlay(updatedDoc, 'back')!
    expect(backOverlay.oppositeRgba[(5 * 8 + 6) * 4]).toBe(240)
    expect(backOverlay.perFaceProjections.right?.rgba[(2 * 8 + 2) * 4]).toBe(250)
    expect(backOverlay.perFaceProjections.left?.rgba[(4 * 8 + 1) * 4 + 1]).toBe(210)

    // 3. Inspecting RIGHT:
    // - Front(u=1, v=5 -> vx=1 -> d_right=6) unfolds from Right's left edge to (u=6, v=5)
    // - Top(u=1, v=3 -> vx=1 -> d_right=6, vz=3 -> u_right=4) maps to (u=4, v=6) (90deg rotated!)
    const rightOverlay = computeVolumetricCrossViewOverlay(updatedDoc, 'right')!
    expect(rightOverlay.perFaceProjections.front?.rgba[(5 * 8 + 6) * 4]).toBe(240)
    expect(rightOverlay.perFaceProjections.top?.rgba[(6 * 8 + 4) * 4 + 2]).toBe(255)
    expect(rightOverlay.rowGuideLines).toEqual([3, 5])
    expect(rightOverlay.colGuideLines).toEqual([2, 4])

    // 4. Inspecting LEFT, TOP, BOTTOM all produce valid projections & distinguishable colors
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

  it('stays aligned after non-cubic dimension resize, preserves thin silhouettes without clipping, and never mutates volumetric data', () => {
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

    // Test down-projection interval coverage: paint 1px vertical bar on Right (16px wide) and project onto narrower Front (8px wide)
    const narrowBase = createDocument({ width: 8, height: 16, colorMode: 'rgba8' })
    let narrowDoc = enableVolumetricModeOnDocument(narrowBase, 16)
    const rightBar = paintRgbaPixel(16, 16, [
      { x: 4, y: 5, r: 240, g: 100, b: 180 },
      { x: 4, y: 6, r: 240, g: 100, b: 180 },
    ])
    narrowDoc = {
      ...narrowDoc,
      volumetric: updateVolumetricFaceBuffer(
        narrowDoc.volumetric!,
        'right',
        createPixelBufferFromBytes('rgba8', 16, 16, rightBar),
      ),
    }
    const narrowFrontOverlay = computeVolumetricCrossViewOverlay(narrowDoc, 'front')!
    expect(narrowFrontOverlay.perFaceProjections.right?.hasProjectedPixels).toBe(true)
    expect(narrowFrontOverlay.perFaceProjections.right?.projectedPixelCount).toBeGreaterThanOrEqual(2)

    expect(JSON.stringify(doc.volumetric)).toBe(snapshotBefore)
  })

  it('resolves and applies Onion Skin presets (off, opposite, adjacent, all, custom)', () => {
    const base = createDefaultVolumetricOnionSkinSettings()
    expect(resolveOnionSkinPreset(base, 'front')).toBe('all')

    const off = applyOnionSkinPreset('off', 'front', base)
    expect(off.enabled).toBe(false)
    expect(resolveOnionSkinPreset(off, 'front')).toBe('off')

    const opp = applyOnionSkinPreset('opposite', 'front', off)
    expect(opp.enabled).toBe(true)
    expect(resolveOnionSkinPreset(opp, 'front')).toBe('opposite')
    expect(opp.visibleFaces.back).toBe(true)
    expect(opp.visibleFaces.top).toBe(false)

    const adj = applyOnionSkinPreset('adjacent', 'front', opp)
    expect(adj.enabled).toBe(true)
    expect(resolveOnionSkinPreset(adj, 'front')).toBe('adjacent')
    expect(adj.visibleFaces.back).toBe(false)
    expect(adj.visibleFaces.top).toBe(true)
    expect(adj.visibleFaces.left).toBe(true)

    const custom = {
      ...adj,
      visibleFaces: { ...adj.visibleFaces, top: false },
    }
    expect(resolveOnionSkinPreset(custom, 'front')).toBe('custom')
  })
})
