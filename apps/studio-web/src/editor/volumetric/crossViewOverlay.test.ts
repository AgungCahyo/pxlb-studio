import { describe, expect, it } from 'vitest'
import { createDocument, createPixelBufferFromBytes } from '@pxlb/document'
import { updateVolumetricFaceBuffer } from '@pxlb/volumetric'
import { computeVolumetricCrossViewOverlay } from './crossViewOverlay'
import { enableVolumetricModeOnDocument } from './faceCanvasBridge'

describe('computeVolumetricCrossViewOverlay', () => {
  it('returns null for classic 2D documents', () => {
    const doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    expect(computeVolumetricCrossViewOverlay(doc, 'front')).toBeNull()
  })

  it('projects opposite-face pixels and orthogonal row/column alignment guides accurately in 3D space', () => {
    const base = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    const doc = enableVolumetricModeOnDocument(base, 8)

    // Paint landmark at voxel (vx=1, vy=2, vz=3) on front (u=1, v=8-1-2=5)
    const frontPx = new Uint8ClampedArray(8 * 8 * 4)
    const fOff = (5 * 8 + 1) * 4
    frontPx[fOff] = 240
    frontPx[fOff + 1] = 80
    frontPx[fOff + 2] = 40
    frontPx[fOff + 3] = 255

    // Paint landmark on top at (u=1, v=3) -> vx=1, vz=3
    const topPx = new Uint8ClampedArray(8 * 8 * 4)
    const tOff = (3 * 8 + 1) * 4
    topPx[tOff] = 50
    topPx[tOff + 1] = 180
    topPx[tOff + 2] = 255
    topPx[tOff + 3] = 255

    let vol = updateVolumetricFaceBuffer(
      doc.volumetric!,
      'front',
      createPixelBufferFromBytes('rgba8', 8, 8, frontPx),
    )
    vol = updateVolumetricFaceBuffer(
      vol,
      'top',
      createPixelBufferFromBytes('rgba8', 8, 8, topPx),
    )
    const updatedDoc = { ...doc, volumetric: vol }

    // Inspecting BACK (-Z): front(u=1, v=5) mirrors horizontally to back(u=8-1-1=6, v=5)
    // and top(u=1) mirrors horizontally to back colGuide u=6!
    const backOverlay = computeVolumetricCrossViewOverlay(updatedDoc, 'back')
    expect(backOverlay).not.toBeNull()
    expect(backOverlay?.hasOppositePixels).toBe(true)
    const bOff = (5 * 8 + 6) * 4
    expect(backOverlay?.oppositeRgba[bOff]).toBe(240)
    expect(backOverlay?.oppositeRgba[bOff + 3]).toBe(255)
    expect(backOverlay?.colGuideLines).toEqual([6])
    expect(backOverlay?.facePaintCounts.front).toBe(1)
    expect(backOverlay?.facePaintCounts.top).toBe(1)

    // Inspecting RIGHT (+X, u=D-1-vz=4, v=5): front shares v=5 -> rowGuideLines includes 5;
    // top(v=3) -> uRight = 8 - 1 - 3 = 4 -> colGuideLines includes 4!
    const rightOverlay = computeVolumetricCrossViewOverlay(updatedDoc, 'right')
    expect(rightOverlay?.rowGuideLines).toEqual([5])
    expect(rightOverlay?.colGuideLines).toEqual([4])
  })
})
