import { describe, expect, it } from 'vitest'
import {
  addFrame,
  addFrameTag,
  addLayer,
  addLayerGroup,
  addPaletteColorToDocument,
  createDocument,
  duplicateFrame,
  findCel,
  getAllFrameTags,
  moveLayer,
  removeFrame,
  removeFrameTag,
  removeLayer,
  setCelCustomData,
  setCelOpacity,
  setCelZIndexOverride,
  setLayerLinkOnDuplicate,
  setPaletteColorInDocument,
  updateFrameTag,
} from './document'
import { createDeterministicIdFactory } from './ids'
import { MAX_PALETTE_COLORS } from './constants'
import { validateDocument } from './validation'

describe('canonical document model', () => {
  it('creates a static document with one frame, one layer, and one cel', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(1) })

    expect(doc.frames).toHaveLength(1)
    expect(doc.rootLayerIds).toHaveLength(1)
    expect(Object.values(doc.cels)).toHaveLength(1)
    expect(doc.colorMode).toBe('indexed8')
    expect(doc.pixelVersion).toBe(1)
    expect(doc.palette.maxColors).toBe(MAX_PALETTE_COLORS)
    expect(validateDocument(doc)).toEqual([])
  })

  it('keeps layer and frame ids stable across structural changes', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(10) })
    const layerId = base.rootLayerIds[0]
    const frameId = base.frames[0]?.id
    expect(layerId).toBeDefined()
    expect(frameId).toBeDefined()
    if (!layerId || !frameId) throw new Error('Fixture is incomplete')

    const renamed = moveLayer(base, layerId, { parentId: null, index: 0 })
    expect(renamed.rootLayerIds).toEqual([layerId])
    expect(renamed.frames[0]?.id).toBe(frameId)
    expect(validateDocument(renamed)).toEqual([])
  })

  it('creates independent cels for a new frame', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(20) })
    const layerId = base.rootLayerIds[0]
    if (!layerId) throw new Error('Fixture is incomplete')
    const next = addFrame(base)

    const source = findCel(base, layerId, base.frames[0]?.id ?? '')
    const copy = findCel(next, layerId, next.frames[1]?.id ?? '')
    expect(source).not.toBeNull()
    expect(copy).not.toBeNull()
    if (!source || !copy) throw new Error('Cel fixture is incomplete')
    expect(copy.buffer).not.toBe(source.buffer)
    expect(copy.linkedFrom).toBeNull()
    expect(validateDocument(next)).toEqual([])
  })

  it('duplicates a frame with independent buffers by default', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(30) })
    const duplicate = duplicateFrame(base, base.activeFrameId)
    const sourceCel = Object.values(base.cels)[0]
    const duplicateCel = Object.values(duplicate.cels).find(
      (cel) => cel.frameId === duplicate.activeFrameId,
    )

    expect(sourceCel).toBeDefined()
    expect(duplicateCel).toBeDefined()
    if (!sourceCel || !duplicateCel) throw new Error('Fixture is incomplete')
    expect(duplicateCel.buffer).not.toBe(sourceCel.buffer)
    expect(duplicateCel.linkedFrom).toBeNull()
  })

  it('can duplicate a frame with explicitly linked cels', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(40) })
    const duplicate = duplicateFrame(base, base.activeFrameId, { link: true })
    const sourceCel = Object.values(base.cels)[0]
    const duplicateCel = Object.values(duplicate.cels).find(
      (cel) => cel.frameId === duplicate.activeFrameId,
    )

    if (!sourceCel || !duplicateCel) throw new Error('Fixture is incomplete')
    expect(duplicateCel.buffer).toBe(sourceCel.buffer)
    expect(duplicateCel.linkedFrom).toBe(sourceCel.id)
    expect(validateDocument(duplicate)).toEqual([])
  })

  it('supports one group level and rejects nested groups', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(50) })
    const grouped = addLayerGroup(base, { name: 'Effects' })
    const groupId = grouped.rootLayerIds.find(
      (id) => grouped.layers[id]?.kind === 'group',
    )
    expect(groupId).toBeDefined()
    if (!groupId) throw new Error('Group fixture is incomplete')

    const withChild = addLayer(grouped, { parentId: groupId, name: 'Child' })
    expect(validateDocument(withChild)).toEqual([])
    expect(() => addLayerGroup(withChild)).not.toThrow()
    expect(() => addLayer(withChild, { parentId: groupId, kind: 'group' })).toThrow(
      'Nested layer groups are not allowed',
    )
  })

  it('removes a layer with its cels and clears links pointing to them', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(60) })
    const withFrame = duplicateFrame(base, base.activeFrameId, { link: true })
    const layerId = withFrame.rootLayerIds[0]
    if (!layerId) throw new Error('Fixture is incomplete')

    const removed = removeLayer(withFrame, layerId)
    expect(Object.values(removed.cels)).toHaveLength(0)
    expect(removed.layers[layerId]).toBeUndefined()
    expect(validateDocument(removed)).toEqual([])
  })

  it('enforces the 256-color palette capacity', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(70) })
    let doc = base
    for (let index = 2; index < MAX_PALETTE_COLORS; index += 1) {
      doc = addPaletteColorToDocument(doc, '#123456')
    }
    expect(doc.palette.colors).toHaveLength(MAX_PALETTE_COLORS)
    expect(() => addPaletteColorToDocument(doc, '#abcdef')).toThrow('already has 256 colors')

    const recolored = setPaletteColorInDocument(base, 1, '#ff0000')
    expect(recolored.palette.colors[1]).toBe('#ff0000')
    expect(base.palette.colors[1]).not.toBe('#ff0000')
  })

  it('supports linkOnDuplicate, cel properties, insertAt, and frame tag range adjustments', () => {
    let doc = createDocument({ idFactory: createDeterministicIdFactory(80) })
    const layerId = doc.rootLayerIds[0]!
    doc = setLayerLinkOnDuplicate(doc, layerId, true)
    doc = addFrame(doc)
    doc = duplicateFrame(doc, doc.frames[0]!.id, { insertAt: 1 })
    expect(doc.frames).toHaveLength(3)
    const insertedFrame = doc.frames[1]!
    const linkedCel = findCel(doc, layerId, insertedFrame.id)!
    const origCel = findCel(doc, layerId, doc.frames[0]!.id)!
    expect(linkedCel.linkedFrom).toBe(origCel.id)

    doc = setCelOpacity(doc, origCel.id, 45)
    doc = setCelZIndexOverride(doc, origCel.id, 5)
    doc = setCelCustomData(doc, origCel.id, 'hitbox:1')
    const updatedCel = findCel(doc, layerId, doc.frames[0]!.id)!
    expect(updatedCel.opacity).toBe(45)
    expect(updatedCel.zIndexOverride).toBe(5)
    expect(updatedCel.customData).toBe('hitbox:1')

    doc = addFrameTag(doc, { label: 'Walk', color: '#3e63dd', start: 0, end: 2 })
    const tagId = getAllFrameTags(doc)[0]!.id
    doc = updateFrameTag(doc, tagId, { label: 'Run', start: 1, end: 2 })
    expect(getAllFrameTags(doc)[0]).toMatchObject({ label: 'Run', start: 1, end: 2 })

    // Removing frame 0 preserves tag on remaining frame 0 and shifts indices down
    doc = removeFrame(doc, doc.frames[0]!.id)
    expect(getAllFrameTags(doc)[0]).toMatchObject({ label: 'Run', start: 0, end: 1 })

    doc = removeFrameTag(doc, tagId)
    expect(getAllFrameTags(doc)).toHaveLength(0)
  })
})
