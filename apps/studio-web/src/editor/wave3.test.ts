import { describe, expect, it } from 'vitest'
import { addFrame, addLayer, findCel } from '@pxlb/document'
import { immutableReadPaletteIndex } from '@pxlb/engine'
import { createEditorDocument } from './model'
import { buildIsolatedLayerDocument } from './controllers/useExportImportController'
import { quantizeRgbaIntoCel } from './imageDrop'

describe('Wave 3 controller helpers', () => {
  it('buildIsolatedLayerDocument keeps target layer, ancestors, and descendants visible while hiding siblings', () => {
    const base = createEditorDocument(16, 16, 'Test')
    let doc = base.document
    const baseLayerId = base.activeLayerId
    doc = addLayer(doc, { name: 'Group', kind: 'group' })
    const groupId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = addLayer(doc, { name: 'Child', kind: 'raster', parentId: groupId })
    const childId = doc.layers[groupId]!.children[0]!
    doc = addLayer(doc, { name: 'Other', kind: 'raster' })
    const otherId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!

    // Target child inside group -> keeps child + group visible, hides baseLayer & other
    const isolatedChild = buildIsolatedLayerDocument(doc, childId)
    expect(isolatedChild).not.toBeNull()
    expect(isolatedChild!.layers[childId]!.visible).toBe(true)
    expect(isolatedChild!.layers[groupId]!.visible).toBe(true)
    expect(isolatedChild!.layers[baseLayerId]!.visible).toBe(false)
    expect(isolatedChild!.layers[otherId]!.visible).toBe(false)

    // Target group -> keeps group + child visible, hides baseLayer & other
    const isolatedGroup = buildIsolatedLayerDocument(doc, groupId)
    expect(isolatedGroup).not.toBeNull()
    expect(isolatedGroup!.layers[groupId]!.visible).toBe(true)
    expect(isolatedGroup!.layers[childId]!.visible).toBe(true)
    expect(isolatedGroup!.layers[baseLayerId]!.visible).toBe(false)
    expect(isolatedGroup!.layers[otherId]!.visible).toBe(false)
  })

  it('quantizeRgbaIntoCel writes quantized pixels into the specified non-active frameId', () => {
    const base = createEditorDocument(8, 8, 'Sprite')
    let doc = addFrame(base.document, { activate: false })
    const frame2Id = doc.frames[1]!.id
    const rgba = new Uint8ClampedArray(8 * 8 * 4)
    // Top-left pixel opaque red (#ff0000)
    rgba[0] = 255
    rgba[1] = 0
    rgba[2] = 0
    rgba[3] = 255

    doc = quantizeRgbaIntoCel(doc, base.activeLayerId, rgba, 8, 8, frame2Id)
    const cel2 = findCel(doc, base.activeLayerId, frame2Id)
    expect(cel2).not.toBeNull()
    const idx = immutableReadPaletteIndex(cel2!.buffer, 0)
    expect(idx).toBeGreaterThan(0)
    expect(doc.palette.colors[idx]).toBe('#ff0000')
    expect(immutableReadPaletteIndex(cel2!.buffer, 1)).toBe(0)

    // Active frame 1 remains untouched
    const cel1 = findCel(doc, base.activeLayerId, doc.frames[0]!.id)
    expect(cel1).not.toBeNull()
    expect(immutableReadPaletteIndex(cel1!.buffer, 0)).toBe(0)
  })
})
