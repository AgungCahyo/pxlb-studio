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
  linkCel,
  moveLayer,
  removeFrame,
  removeFrameTag,
  removeLayer,
  resizeDocument,
  setCelBuffer,
  setCelCustomData,
  setCelOffset,
  setCelOpacity,
  setCelZIndexOverride,
  setLayerLinkOnDuplicate,
  setPaletteColorInDocument,
  unlinkCel,
  updateFrameTag,
} from './document'
import { createPixelBufferFromBytes } from './pixel-buffer'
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

  it('supports nested layer groups and guards against cycles', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(50) })
    const grouped = addLayerGroup(base, { name: 'Effects' })
    const groupId = grouped.rootLayerIds.find(
      (id) => grouped.layers[id]?.kind === 'group',
    )
    expect(groupId).toBeDefined()
    if (!groupId) throw new Error('Group fixture is incomplete')

    const withNested = addLayerGroup(grouped, { parentId: groupId, name: 'Nested Group' })
    const nestedGroupId = withNested.layers[groupId]?.children[0]
    expect(nestedGroupId).toBeDefined()
    if (!nestedGroupId) throw new Error('Nested group fixture is incomplete')

    const withChild = addLayer(withNested, { parentId: nestedGroupId, name: 'Deep Child' })
    expect(validateDocument(withChild)).toEqual([])
    expect(() => moveLayer(withChild, groupId, { parentId: nestedGroupId, index: 0 })).toThrow(
      'Cannot move a layer into its own descendant',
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

  it('preserves cel spatial offsets and off-canvas pixels across linking, frame duplication, and canvas resize', () => {
    let doc = createDocument({ width: 8, height: 8, idFactory: createDeterministicIdFactory(90) })
    const layerId = doc.rootLayerIds[0]!
    const f0 = doc.frames[0]!.id
    const c0 = findCel(doc, layerId, f0)!

    // Paint pixel (2, 2) = 1, set offset (-4, 0) and off-canvas pixel (-2, 3) = 1
    const bytes1 = new Uint8Array(8 * 8)
    bytes1[2 * 8 + 2] = 1
    const buf = createPixelBufferFromBytes('indexed8', 8, 8, doc.palette.id, bytes1)
    doc = setCelBuffer(doc, c0.id, buf, {
      offsetX: -4,
      offsetY: 0,
      offCanvasPixels: [{ x: -2, y: 3, value: 1 }],
    })
    const updated0 = findCel(doc, layerId, f0)!
    expect(updated0).toMatchObject({
      offsetX: -4,
      offCanvasPixels: [{ x: -2, y: 3, value: 1 }],
    })
    expect(updated0.offsetY).toBeUndefined()
    expect(validateDocument(doc)).toEqual([])

    // Duplicate frame with linked cels preserves spatial transform
    doc = duplicateFrame(doc, f0, { link: true })
    const f1 = doc.frames[1]!.id
    const c1 = findCel(doc, layerId, f1)!
    expect(c1.offsetX).toBe(-4)
    expect(c1.offsetY).toBeUndefined()
    expect(c1.offCanvasPixels).toEqual([{ x: -2, y: 3, value: 1 }])

    // Unlink & update offset, then re-link
    doc = unlinkCel(doc, c1.id)
    doc = setCelOffset(doc, c0.id, 1, 2)
    expect(findCel(doc, layerId, f0)).toMatchObject({ offsetX: 1, offsetY: 2 })
    doc = linkCel(doc, c1.id, { sourceCelId: c0.id, confirmReplace: true })
    expect(findCel(doc, layerId, f1)).toMatchObject({
      offsetX: 1,
      offsetY: 2,
      offCanvasPixels: [{ x: -2, y: 3, value: 1 }],
    })

    // Non-rescaling canvas shrink re-anchors offset cels and preserves overflow in offCanvasPixels
    let doc2 = createDocument({ width: 16, height: 16, idFactory: createDeterministicIdFactory(95) })
    const l2 = doc2.rootLayerIds[0]!
    const cel2 = findCel(doc2, l2, doc2.frames[0]!.id)!
    const bytes2 = new Uint8Array(16 * 16)
    bytes2[9 * 16 + 9] = 1
    const buf2 = createPixelBufferFromBytes('indexed8', 16, 16, doc2.palette.id, bytes2)
    doc2 = setCelBuffer(doc2, cel2.id, buf2, { offsetX: 1, offsetY: 1 })
    doc2 = resizeDocument(doc2, { width: 8, height: 8, offsetX: 0, offsetY: 0, rescale: false })
    const resizedCel = findCel(doc2, l2, doc2.frames[0]!.id)!
    expect(resizedCel.offCanvasPixels).toEqual([{ x: 10, y: 10, value: 1 }])
    expect(validateDocument(doc2)).toEqual([])
  })

  it('keeps multi-layer/frame pixels, linked cels, tilemapContent, slices, symmetry, and perspectiveGuides consistent on resize', () => {
    let doc = createDocument({
      width: 16,
      height: 16,
      colorMode: 'rgba8',
      idFactory: createDeterministicIdFactory(120),
    })
    const l1 = doc.rootLayerIds[0]!
    doc = addLayer(doc, { kind: 'tilemap', name: 'Tiles', idFactory: createDeterministicIdFactory(140) })
    const lTile = doc.rootLayerIds[1]!
    doc = addFrame(doc, { idFactory: createDeterministicIdFactory(160) })
    const f0 = doc.frames[0]!.id
    const f1 = doc.frames[1]!.id

    // Paint pixel (2, 3) on raster layer frame 0, and tile at (1, 1) on tilemap layer frame 0
    const celR0 = findCel(doc, l1, f0)!
    const rgba0 = new Uint8Array(16 * 16 * 4)
    const pOff = (3 * 16 + 2) * 4
    rgba0[pOff] = 220
    rgba0[pOff + 1] = 40
    rgba0[pOff + 2] = 60
    rgba0[pOff + 3] = 255
    doc = setCelBuffer(doc, celR0.id, createPixelBufferFromBytes('rgba8', 16, 16, rgba0))

    // Link f1 raster cel to f0 raster cel
    const celR1 = findCel(doc, l1, f1)!
    doc = linkCel(doc, celR1.id, { sourceCelId: celR0.id, confirmReplace: true })

    // Give tilemap cel an assigned tile at (col=1, row=1) with 8x8 tiles (2x2 grid)
    const celTm0 = findCel(doc, lTile, f0)!
    doc = {
      ...doc,
      cels: {
        ...doc.cels,
        [celTm0.id]: {
          ...celTm0,
          tilemapContent: {
            tileWidth: 8,
            tileHeight: 8,
            columns: 2,
            rows: 2,
            tileIndices: [0xffff, 0xffff, 0xffff, 7],
          },
        },
      },
      slices: [{ id: 'slice-1', name: 'Hero', x: 2, y: 3, width: 6, height: 8 }],
      symmetry: { x: true, y: false, axes: [8] },
      perspectiveGuides: {
        enabled: true,
        mode: '1-point',
        lineCount: 8,
        color: '#f59e0b',
        horizonY: 8,
        showHorizon: true,
        snapEnabled: false,
        points: [{ id: 'vp-1', x: 8, y: 8 }],
      },
    }

    // Grow to 32x32 anchored at bottom-right (offset +16, +16)
    const grown = resizeDocument(doc, { width: 32, height: 32, offsetX: 16, offsetY: 16, rescale: false })
    expect(validateDocument(grown)).toEqual([])
    const gCelR0 = findCel(grown, l1, f0)!
    const gCelR1 = findCel(grown, l1, f1)!
    expect(gCelR1.linkedFrom).toBe(gCelR0.id)
    expect(gCelR1.buffer).toBe(gCelR0.buffer)
    // Original pixel (2,3) shifted by (+16,+16) -> (18,19)
    const gOff = (19 * 32 + 18) * 4
    expect([
      gCelR0.buffer.data.byteAt(gOff),
      gCelR0.buffer.data.byteAt(gOff + 1),
      gCelR0.buffer.data.byteAt(gOff + 2),
      gCelR0.buffer.data.byteAt(gOff + 3),
    ]).toEqual([220, 40, 60, 255])
    // Tilemap cell (1,1) shifted by (+2 cols, +2 rows) -> (3,3) on 4x4 grid
    const gCelTm0 = findCel(grown, lTile, f0)!
    expect(gCelTm0.tilemapContent).toMatchObject({ columns: 4, rows: 4 })
    expect(gCelTm0.tilemapContent?.tileIndices[3 * 4 + 3]).toBe(7)
    expect(gCelTm0.tilemapContent?.tileIndices[1 * 4 + 1]).toBe(0xffff)
    // Slices, symmetry axes, and perspectiveGuides shifted cleanly
    expect(grown.slices?.[0]).toMatchObject({ x: 18, y: 19, width: 6, height: 8 })
    expect(grown.symmetry.axes).toEqual([24])
    expect(grown.perspectiveGuides?.horizonY).toBe(24)
    expect(grown.perspectiveGuides?.points[0]).toEqual({ id: 'vp-1', x: 24, y: 24 })

    // Rescale 32x32 -> 16x16
    const rescaled = resizeDocument(grown, { width: 16, height: 16, offsetX: 0, offsetY: 0, rescale: true })
    expect(validateDocument(rescaled)).toEqual([])
    expect(rescaled.slices?.[0]).toMatchObject({ x: 9, y: 10, width: 3, height: 4 })
    expect(rescaled.symmetry.axes).toEqual([12])
    expect(rescaled.perspectiveGuides?.horizonY).toBe(12)
    expect(rescaled.perspectiveGuides?.points[0]).toEqual({ id: 'vp-1', x: 12, y: 12 })
  })
})
