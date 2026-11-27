import { describe, expect, it } from 'vitest'
import {
  addLayer,
  createDocument,
  duplicateFrame,
  findCel,
  linkCel,
  setCelBuffer,
  unlinkCel,
} from './document'
import { createDeterministicIdFactory } from './ids'
import { createEmptyPixelBuffer } from './pixel-buffer'
import { validateDocument } from './validation'

function linkedFixture() {
  const base = createDocument({ idFactory: createDeterministicIdFactory(100) })
  const frameId = base.activeFrameId
  const layerId = base.rootLayerIds[0]
  if (!frameId || !layerId) throw new Error('Fixture is incomplete')

  const second = duplicateFrame(base, frameId, { link: true })
  const third = duplicateFrame(second, frameId, { link: true })
  const source = findCel(second, layerId, frameId)
  const linked = findCel(second, layerId, second.activeFrameId)
  const other = findCel(third, layerId, third.activeFrameId)
  if (!source || !linked || !other) throw new Error('Fixture is incomplete')
  return { second, third, source, linked, other, layerId }
}

describe('linked cel and copy-on-write', () => {
  it('shares the same buffer before copy-on-write', () => {
    const { source, linked } = linkedFixture()
    expect(linked.buffer).toBe(source.buffer)
    expect(linked.linkedFrom).toBe(source.id)
  })

  it('copies only the edited cel and keeps other links intact', () => {
    const { second, source, linked, other } = linkedFixture()
    const replacement = createEmptyPixelBuffer(
      'indexed8',
      second.canvas.width,
      second.canvas.height,
      second.palette.id,
    )
    const next = setCelBuffer(second, linked.id, replacement)
    const edited = next.cels[linked.id]
    const untouchedSource = next.cels[source.id]
    const untouchedOther = other

    if (!edited || !untouchedSource) throw new Error('Fixture is incomplete')
    expect(edited.buffer).not.toBe(source.buffer)
    expect(edited.buffer).not.toBe(replacement)
    expect(edited.linkedFrom).toBeNull()
    expect(untouchedSource.buffer).toBe(source.buffer)
    expect(untouchedOther.buffer).toBe(source.buffer)
    expect(validateDocument(next)).toEqual([])
  })

  it('unlinks by cloning the shared buffer', () => {
    const { second, linked, source } = linkedFixture()
    const next = unlinkCel(second, linked.id)
    const unlinked = next.cels[linked.id]
    if (!unlinked) throw new Error('Fixture is incomplete')

    expect(unlinked.buffer).not.toBe(source.buffer)
    expect(unlinked.linkedFrom).toBeNull()
    expect(validateDocument(next)).toEqual([])
  })

  it('rejects link cycles and cross-layer links', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(110) })
    const source = Object.values(base.cels)[0]
    if (!source) throw new Error('Fixture is incomplete')
    expect(() =>
      linkCel(base, source.id, {
        sourceCelId: source.id,
        confirmReplace: true,
      }),
    ).toThrow('cannot link to itself')

    const crossBase = createDocument({ idFactory: createDeterministicIdFactory(120) })
    const withLayer = addLayer(crossBase, { name: 'Other' })
    const layerIds = withLayer.rootLayerIds
    const firstLayer = layerIds[0]
    const secondLayer = layerIds.find((id) => id !== firstLayer)
    if (!firstLayer || !secondLayer) throw new Error('Fixture is incomplete')

    const crossSource = findCel(withLayer, secondLayer, withLayer.activeFrameId)
    const target = findCel(withLayer, firstLayer, withLayer.activeFrameId)
    if (!crossSource || !target) throw new Error('Fixture is incomplete')
    expect(() =>
      linkCel(withLayer, target.id, {
        sourceCelId: crossSource.id,
        confirmReplace: true,
      }),
    ).toThrow('share a layer')
  })

  it('requires explicit confirmation before replacing a buffer', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(130) })
    const cel = Object.values(base.cels)[0]
    if (!cel) throw new Error('Fixture is incomplete')
    expect(() =>
      linkCel(base, cel.id, {
        sourceCelId: cel.id,
        confirmReplace: false as true,
      }),
    ).toThrow('explicit confirmation')
  })

  it('unlinks a dependent child and retains previous buffer when editing a source cel with one child', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(200) })
    const frame1Id = base.activeFrameId
    const layerId = base.rootLayerIds[0]!
    const docWithLink = duplicateFrame(base, frame1Id, { link: true })
    const frame2Id = docWithLink.activeFrameId

    const source = findCel(docWithLink, layerId, frame1Id)!
    const child = findCel(docWithLink, layerId, frame2Id)!
    expect(child.linkedFrom).toBe(source.id)
    expect(child.buffer).toBe(source.buffer)

    const replacement = createEmptyPixelBuffer(
      'indexed8',
      base.canvas.width,
      base.canvas.height,
      base.palette.id,
    )
    const next = setCelBuffer(docWithLink, source.id, replacement)
    const nextSource = findCel(next, layerId, frame1Id)!
    const nextChild = findCel(next, layerId, frame2Id)!

    expect(nextSource.buffer).not.toBe(source.buffer)
    expect(nextSource.linkedFrom).toBeNull()
    // Child must be unlinked
    expect(nextChild.linkedFrom).toBeNull()
    // Child must retain its previous immutable buffer, not the replacement
    expect(nextChild.buffer).toBe(source.buffer)
    expect(nextChild.buffer).not.toBe(nextSource.buffer)
    expect(validateDocument(next)).toEqual([])
  })

  it('unlinks all direct dependent children when editing a source cel with multiple children', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(210) })
    const frame1Id = base.activeFrameId
    const layerId = base.rootLayerIds[0]!
    const withFrame2 = duplicateFrame(base, frame1Id, { link: true })
    const withFrame3 = duplicateFrame(withFrame2, frame1Id, { link: true })

    const source = findCel(withFrame3, layerId, frame1Id)!
    const child1 = findCel(withFrame3, layerId, withFrame2.activeFrameId)!
    const child2 = findCel(withFrame3, layerId, withFrame3.activeFrameId)!
    expect(child1.linkedFrom).toBe(source.id)
    expect(child2.linkedFrom).toBe(source.id)
    expect(child1.buffer).toBe(source.buffer)
    expect(child2.buffer).toBe(source.buffer)

    const replacement = createEmptyPixelBuffer(
      'indexed8',
      base.canvas.width,
      base.canvas.height,
      base.palette.id,
    )
    const next = setCelBuffer(withFrame3, source.id, replacement)
    const nextSource = findCel(next, layerId, frame1Id)!
    const nextChild1 = findCel(next, layerId, withFrame2.activeFrameId)!
    const nextChild2 = findCel(next, layerId, withFrame3.activeFrameId)!

    expect(nextSource.buffer).not.toBe(source.buffer)
    expect(nextSource.linkedFrom).toBeNull()
    expect(nextChild1.linkedFrom).toBeNull()
    expect(nextChild2.linkedFrom).toBeNull()
    // Both children retain previous shared buffer
    expect(nextChild1.buffer).toBe(source.buffer)
    expect(nextChild2.buffer).toBe(source.buffer)
    expect(nextChild1.buffer).toBe(nextChild2.buffer)
    expect(validateDocument(next)).toEqual([])
  })

  it('unlinks dependent children and clears incoming link when editing a middle cel in a link chain', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(220) })
    const frame1Id = base.activeFrameId
    const layerId = base.rootLayerIds[0]!
    const withFrame2 = duplicateFrame(base, frame1Id, { link: true })
    const frame2Id = withFrame2.activeFrameId
    const withFrame3 = duplicateFrame(withFrame2, frame2Id, { link: true })
    const frame3Id = withFrame3.activeFrameId

    const celA = findCel(withFrame3, layerId, frame1Id)!
    const celB = findCel(withFrame3, layerId, frame2Id)!
    const celC = findCel(withFrame3, layerId, frame3Id)!
    expect(celB.linkedFrom).toBe(celA.id)
    expect(celC.linkedFrom).toBe(celB.id)

    const replacement = createEmptyPixelBuffer(
      'indexed8',
      base.canvas.width,
      base.canvas.height,
      base.palette.id,
    )
    // Edit Cel B (middle cel)
    const next = setCelBuffer(withFrame3, celB.id, replacement)
    const nextA = findCel(next, layerId, frame1Id)!
    const nextB = findCel(next, layerId, frame2Id)!
    const nextC = findCel(next, layerId, frame3Id)!

    expect(nextB.buffer).not.toBe(celB.buffer)
    expect(nextB.linkedFrom).toBeNull()
    expect(nextC.linkedFrom).toBeNull()
    expect(nextC.buffer).toBe(celB.buffer)
    expect(nextA.buffer).toBe(celA.buffer)
    expect(nextA.linkedFrom).toBeNull()
    expect(validateDocument(next)).toEqual([])
  })

  it('preserves unrelated linked groups when editing a source cel', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(230) })
    const withLayer2 = addLayer(base, { name: 'Layer 2', kind: 'raster' })
    const layer1Id = withLayer2.rootLayerIds[0]!
    const layer2Id = withLayer2.rootLayerIds[1]!
    const frame1Id = withLayer2.activeFrameId
    const withFrame2 = duplicateFrame(withLayer2, frame1Id, { link: true })
    const frame2Id = withFrame2.activeFrameId

    const group1Source = findCel(withFrame2, layer1Id, frame1Id)!
    const group1Child = findCel(withFrame2, layer1Id, frame2Id)!
    const group2Source = findCel(withFrame2, layer2Id, frame1Id)!
    const group2Child = findCel(withFrame2, layer2Id, frame2Id)!

    expect(group1Child.linkedFrom).toBe(group1Source.id)
    expect(group2Child.linkedFrom).toBe(group2Source.id)

    const replacement = createEmptyPixelBuffer(
      'indexed8',
      base.canvas.width,
      base.canvas.height,
      base.palette.id,
    )
    // Edit group 1 source cel only
    const next = setCelBuffer(withFrame2, group1Source.id, replacement)
    const nextG1Source = findCel(next, layer1Id, frame1Id)!
    const nextG1Child = findCel(next, layer1Id, frame2Id)!
    const nextG2Source = findCel(next, layer2Id, frame1Id)!
    const nextG2Child = findCel(next, layer2Id, frame2Id)!

    // Group 1: source edited, child unlinked
    expect(nextG1Source.buffer).not.toBe(group1Source.buffer)
    expect(nextG1Child.linkedFrom).toBeNull()
    expect(nextG1Child.buffer).toBe(group1Source.buffer)

    // Group 2: completely unaffected and preserved
    expect(nextG2Child.linkedFrom).toBe(group2Source.id)
    expect(nextG2Child.buffer).toBe(nextG2Source.buffer)
    expect(nextG2Source.buffer).toBe(group2Source.buffer)
    expect(validateDocument(next)).toEqual([])
  })
})
