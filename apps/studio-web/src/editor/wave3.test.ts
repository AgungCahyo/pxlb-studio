import { describe, expect, it } from 'vitest'
import { addFrame, addLayer, findCel } from '@pxlb/document'
import { immutableReadPaletteIndex, immutableReadRgbaPixel } from '@pxlb/engine'
import {
  copySelectionFromWorking,
  convertDocumentColorMode,
  createEditorDocument,
  materializeCelForCanvasEdit,
  pasteClipboardIntoWorking,
} from './model'
import { buildIsolatedLayerDocument } from './controllers/useExportImportController'
import { replaceIndexedHexColorInWorking } from './controllers/useLayerController'
import { resolveClipboardPasteOrigin } from './controllers/useSelectionClipboard'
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

  it('quantizeRgbaIntoCel preserves RGBA pixels on rgba8 layers without dropping data', () => {
    const base = createEditorDocument(8, 8, 'RgbaImport')
    let doc = convertDocumentColorMode(base.document, 'rgba8')
    doc = addLayer(doc, { name: 'Ref: Sprite', kind: 'raster' })
    const layerId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!

    const rgba = new Uint8ClampedArray(8 * 8 * 4)
    // Pixel 0: opaque teal, Pixel 1: semi-transparent magenta, Pixel 2: fully transparent
    rgba[0] = 12
    rgba[1] = 180
    rgba[2] = 200
    rgba[3] = 255
    rgba[4] = 240
    rgba[5] = 40
    rgba[6] = 190
    rgba[7] = 90

    doc = quantizeRgbaIntoCel(doc, layerId, rgba, 8, 8)
    const cel = findCel(doc, layerId, doc.activeFrameId)
    expect(cel).not.toBeNull()
    expect(cel!.buffer.kind).toBe('rgba8')
    expect(immutableReadRgbaPixel(cel!.buffer, 0)).toEqual({ r: 12, g: 180, b: 200, a: 255 })
    expect(immutableReadRgbaPixel(cel!.buffer, 1)).toEqual({ r: 240, g: 40, b: 190, a: 90 })
    expect(immutableReadRgbaPixel(cel!.buffer, 2)).toEqual({ r: 0, g: 0, b: 0, a: 0 })
  })

  it('preserves copied selection origin for in-session paste-in-place after deselecting', () => {
    const snap = createEditorDocument(16, 16, 'PasteOrigin')
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const { working } = materializeCelForCanvasEdit(snap.document, cel)
    working.writeByte(5 * 16 + 7, 2)

    const clip = copySelectionFromWorking(
      working,
      16,
      { x: 7, y: 5, width: 2, height: 2 },
      null,
      snap.document.palette,
    )
    expect(clip.originX).toBe(7)
    expect(clip.originY).toBe(5)

    // User deselects (selectionRect === null) and pastes with pasteAtOriginalCoord=true
    const origDest = resolveClipboardPasteOrigin(clip, null, true)
    expect(origDest).toEqual({ x: 7, y: 5 })

    // With pasteAtOriginalCoord=false and no active selection, falls back to (0, 0)
    expect(resolveClipboardPasteOrigin(clip, null, false)).toEqual({ x: 0, y: 0 })

    // Paste into fresh buffer at resolved origin places pixel back at (7, 5), not (0, 0)
    const dst = materializeCelForCanvasEdit(
      snap.document,
      findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!,
    ).working
    dst.writeByte(5 * 16 + 7, 0)
    pasteClipboardIntoWorking(dst, 16, 16, clip, origDest.x, origDest.y, snap.document.palette)
    expect(dst.readByte(5 * 16 + 7)).toBe(2)
    expect(dst.readByte(0)).toBe(0)
  })

  it('replaceIndexedHexColorInWorking does not pollute palette when source color is missing or unused', () => {
    const snap = createEditorDocument(8, 8, 'ReplaceColorGuard')
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const { working } = materializeCelForCanvasEdit(snap.document, cel)
    working.writeByte(0, 2)
    const paletteBefore = [...snap.document.palette.colors]

    // Unrepresented hex -> no palette mutation
    const missing = replaceIndexedHexColorInWorking(
      snap.document,
      working,
      8,
      8,
      1,
      '#123456',
      '#abcdef',
    )
    expect(missing.changed).toBe(false)
    expect(missing.document.palette.colors).toEqual(paletteBefore)

    // Present in palette (index 3) but 0 pixels use it -> no palette mutation
    const paletteColor3 = snap.document.palette.colors[3]!
    const unused = replaceIndexedHexColorInWorking(
      snap.document,
      working,
      8,
      8,
      1,
      paletteColor3,
      '#abcdef',
    )
    expect(unused.changed).toBe(false)
    expect(unused.document.palette.colors).toEqual(paletteBefore)

    // Same color -> early no-op without palette mutation
    const paletteColor2 = snap.document.palette.colors[2]!
    const same = replaceIndexedHexColorInWorking(
      snap.document,
      working,
      8,
      8,
      1,
      paletteColor2,
      paletteColor2.toUpperCase(),
    )
    expect(same.changed).toBe(false)
    expect(same.sameColor).toBe(true)

    // Matching pixel -> replaces with target hex cleanly
    const hit = replaceIndexedHexColorInWorking(
      snap.document,
      working,
      8,
      8,
      1,
      paletteColor2,
      '#abcdef',
    )
    expect(hit.changed).toBe(true)
    const replacedIdx = working.readByte(0)
    expect(hit.document.palette.colors[replacedIdx]).toBe('#abcdef')
  })
})
