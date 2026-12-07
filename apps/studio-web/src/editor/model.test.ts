import { describe, expect, it } from 'vitest'
import { addFrame, addFrameTag, createDocument, createDocumentEffect, findCel, removeLayer, reorderFrame, setActiveFrame, setCelBuffer, setCelZIndexOverride, setDocumentEffects, setLayerClippingMask, setLayerCroppingMask, setLayerLocked, setLayerMetadata, setLayerOpacity, setLayerVisibility, validateDocument } from '@pxlb/document'
import { commitWorkingBuffer, createWorkingFromImmutable, immutableReadPaletteIndex, readRgbaPixel, writeRgbaPixel } from '@pxlb/engine'
import { commitHistory, createHistory, redoHistory, undoHistory } from './history'
import { cropRgba } from './export'
import { decodePxBinary, encodePxBinary } from './pxFormat'
import {
  rasterizeShapePoints,
  regularPolygonPoints,
  remapDocumentToPalette,
  removeUnusedPaletteColors,
  rotatedEllipsePoints,
  rotatedRectPoints,
} from './pixquareTools'
import {
  addLayerAboveActive,
  applyAdvancedBucketFill,
  applyOutlineToWorking,
  applySelectionMoveToMaterializedCel,
  applySymmetryPoint,
  buildEditorSelectionFromMask,
  celHasStoredContent,
  clampZoom,
  clientToDocumentPixel,
  colorToHex,
  combineEditorSelections,
  buildExportComposite,
  compositeDocument,
  compositeWithOnionSkin,
  computeAnchoredZoomPan,
  computeLayerContentBounds,
  copyCelsToClipboard,
  copyFramesToClipboard,
  copyLayersToClipboard,
  createEditorDocument,
  createLayerContentSelectionMask,
  createMagicWandSelectionMask,
  createSelectionMaskFromShape,
  createStrokeCompositor,
  createStrokeOpacityBlendContext,
  deleteCelsAndShiftLeft,
  deleteLayersInDocument,
  duplicateLayerInDocument,
  ellipsePoints,
  eraseSegment,
  filterPixelPerfect,
  findCrossLayerSnapDelta,
  flipWorkingBuffer,
  floodFill,
  generateColorRamp,
  groupLayersInDocument,
  hexToRgb,
  hsvToRgb,
  invertEditorSelection,
  isBaseLayer,
  isLayerEffectivelyLocked,
  linePoints,
  linkSelectedCels,
  materializeCelForCanvasEdit,
  mergeGroupInDocument,
  mergeLayerDown,
  mergeSelectedLayers,
  moveCelBy,
  moveDocumentCelsBy,
  paintSegment,
  pasteCelsFromClipboard,
  pasteFramesFromClipboard,
  pasteLayersFromClipboard,
  pixelInsideDocument,
  polygonFillPoints,
  polylinePoints,
  rasterizeLayerFxInDocument,
  rectFilledPoints,
  rectOutlinePoints,
  renderLayerThumbnailRgba,
  roundedRectPoints,
  reorderPaletteWithRemap,
  replaceColorInWorking,
  resolveColorIndex,
  resolveStrokeOpacityParams,
  rgbToHex,
  rgbToHsv,
  rotateWorkingBuffer90,
  sampleComposite,
  screenToPixel,
  selectionMaskToSvgPath,
  setLayerBlendMode,
  shiftCelsInDocument,
  shiftEditorSelectionMask,
  shiftSelectionInWorkingBuffer,
  ungroupLayerInDocument,
  shiftWorkingBuffer,
  sortPaletteColors,
  stampBrush,
  syncLinkedCelBuffer,
  transparencyPolicyFor,
  unlinkSelectedCels,
} from './model'

function pixelAt(pixels: Uint8ClampedArray, width: number, x: number, y: number) {
  const offset = (y * width + x) * 4
  return {
    r: pixels[offset],
    g: pixels[offset + 1],
    b: pixels[offset + 2],
    a: pixels[offset + 3],
  }
}

describe('M2.0 editor document adapter', () => {
  it('creates a document with a base layer and an upper layer', () => {
    const snapshot = createEditorDocument(16, 16, 'Test')
    const baseId = snapshot.document.rootLayerIds[0]
    expect(baseId).toBeDefined()
    if (baseId === undefined) return

    expect(snapshot.document.rootLayerIds).toHaveLength(2)
    expect(isBaseLayer(snapshot.document, baseId)).toBe(true)
    expect(isBaseLayer(snapshot.document, snapshot.activeLayerId)).toBe(false)
    expect(transparencyPolicyFor(snapshot.document, baseId)).toEqual({ mode: 'paper-index-0' })
    expect(transparencyPolicyFor(snapshot.document, snapshot.activeLayerId)).toEqual({
      mode: 'empty-index-0',
    })
    expect(snapshot.document.meta.title).toBe('Test')
    expect(snapshot.document.canvas.width).toBe(16)
  })

  it('draws a pixel only on the active upper layer', () => {
    const snapshot = createEditorDocument(16, 16)
    const resolved = resolveColorIndex(snapshot.document, '#e5484d')
    expect(resolved).not.toBeNull()
    if (resolved === null) return

    const next = paintSegment(snapshot, { x: 2, y: 3 }, { x: 2, y: 3 }, resolved.index)
    const upperCel = findCel(next, snapshot.activeLayerId, next.activeFrameId)
    const baseId = next.rootLayerIds[0]
    const baseCel = baseId === undefined ? null : findCel(next, baseId, next.activeFrameId)
    expect(upperCel).not.toBeNull()
    expect(baseCel).not.toBeNull()
    if (upperCel === null || baseCel === null) return

    expect(immutableReadPaletteIndex(upperCel.buffer, 3 * 16 + 2)).toBe(resolved.index)
    expect(immutableReadPaletteIndex(baseCel.buffer, 3 * 16 + 2)).toBe(0)
    expect(pixelAt(compositeDocument(next), 16, 2, 3)).toEqual({
      r: 229,
      g: 72,
      b: 77,
      a: 255,
    })
    expect(sampleComposite(next, 2, 3)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
  })

  it('erases upper-layer pixels to transparency and base-layer pixels to Paper', () => {
    const initial = createEditorDocument(16, 16)
    const resolved = resolveColorIndex(initial.document, '#3e63dd')
    expect(resolved).not.toBeNull()
    if (resolved === null) return

    const paintedUpper = paintSegment(initial, { x: 4, y: 4 }, { x: 4, y: 4 }, resolved.index)
    expect(pixelAt(compositeDocument(paintedUpper), 16, 4, 4).a).toBe(255)

    const erasedUpper = eraseSegment(
      { ...initial, document: paintedUpper },
      { x: 4, y: 4 },
      { x: 4, y: 4 },
    )
    expect(pixelAt(compositeDocument(erasedUpper), 16, 4, 4)).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 255,
    })

    const baseId = initial.document.rootLayerIds[0]
    expect(baseId).toBeDefined()
    if (baseId === undefined) return
    const baseSnapshot = { document: initial.document, activeLayerId: baseId }
    const paintedBase = paintSegment(baseSnapshot, { x: 5, y: 5 }, { x: 5, y: 5 }, resolved.index)
    expect(pixelAt(compositeDocument(paintedBase), 16, 5, 5)).toEqual({
      r: 62,
      g: 99,
      b: 221,
      a: 255,
    })
    const erasedBase = eraseSegment(
      { document: paintedBase, activeLayerId: baseId },
      { x: 5, y: 5 },
      { x: 5, y: 5 },
    )
    expect(pixelAt(compositeDocument(erasedBase), 16, 5, 5)).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 255,
    })
  })

  it('produces contiguous lines and ignores out-of-bounds input', () => {
    const points = linePoints({ x: 0, y: 0 }, { x: 5, y: 2 })
    expect(points).toHaveLength(6)
    expect(points[0]).toEqual({ x: 0, y: 0 })
    expect(points[points.length - 1]).toEqual({ x: 5, y: 2 })
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1]!
      const current = points[index]!
      expect(Math.max(Math.abs(current.x - previous.x), Math.abs(current.y - previous.y))).toBe(1)
    }

    const snapshot = createEditorDocument(8, 8)
    const unchanged = paintSegment(snapshot, { x: -4, y: 0 }, { x: -1, y: 0 }, 1)
    expect(unchanged).toBe(snapshot.document)
  })

  it('hides upper layers in the composite without changing their pixels', () => {
    const snapshot = createEditorDocument(16, 16)
    const resolved = resolveColorIndex(snapshot.document, '#30a46c')
    expect(resolved).not.toBeNull()
    if (resolved === null) return
    const painted = paintSegment(snapshot, { x: 1, y: 1 }, { x: 1, y: 1 }, resolved.index)
    expect(pixelAt(compositeDocument(painted), 16, 1, 1).g).toBeGreaterThan(100)

    const hidden = setLayerVisibility(painted, snapshot.activeLayerId, false)
    expect(pixelAt(compositeDocument(hidden), 16, 1, 1)).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 255,
    })
  })

  it('maps screen coordinates with zoom and pan', () => {
    expect(screenToPixel(10, 10, 4, { x: 2, y: 2 })).toEqual({ x: 2, y: 2 })
    expect(screenToPixel(1, 1, 8, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 })
    const documentModel = createEditorDocument(8, 8).document
    expect(pixelInsideDocument(documentModel, { x: 0, y: 0 })).toBe(true)
    expect(pixelInsideDocument(documentModel, { x: 8, y: 0 })).toBe(false)
    expect(pixelInsideDocument(documentModel, { x: -1, y: 0 })).toBe(false)
  })

  it('encodes sampled colors as hex', () => {
    expect(colorToHex({ r: 229, g: 72, b: 77, a: 255 })).toBe('#e5484d')
  })

  it('flood fills contiguous pixels and stops at boundaries', () => {
    const snapshot = createEditorDocument(10, 10)
    const cel = findCel(snapshot.document, snapshot.activeLayerId, snapshot.document.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    for (const p of rectOutlinePoints({ x: 2, y: 2 }, { x: 6, y: 6 })) {
      working.writeByte(p.y * 10 + p.x, 1)
    }
    const changed = floodFill(working, 4, 4, 2, 10, 10, snapshot.document.palette)
    expect(changed).toBe(true)
    expect(working.readByte(4 * 10 + 4)).toBe(2)
    expect(working.readByte(3 * 10 + 3)).toBe(2)
    expect(working.readByte(2 * 10 + 2)).toBe(1)
    expect(working.readByte(0)).toBe(0)
  })

  it('stamps square brush footprints clipped to canvas bounds', () => {
    const snapshot = createEditorDocument(8, 8)
    const cel = findCel(snapshot.document, snapshot.activeLayerId, snapshot.document.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    stampBrush(working, 2, 2, 3, 2, 8, 8, snapshot.document.palette)
    for (let y = 1; y <= 3; y += 1) {
      for (let x = 1; x <= 3; x += 1) {
        expect(working.readByte(y * 8 + x)).toBe(2)
      }
    }
    expect(working.readByte(0)).toBe(0)
  })
})

describe('Pixquare studio engine capabilities', () => {
  it('computes dihedral mirror and rotational symmetry points around custom centers', () => {
    const mirrorPoints = applySymmetryPoint(
      { x: 2, y: 3 },
      [{ id: 1, enabled: true, count: 2, mode: 'mirror', angle: 0, centerX: 8, centerY: 8, color: '#3b82f6' }],
      true,
    )
    expect(mirrorPoints).toHaveLength(4)
    expect(mirrorPoints).toContainEqual({ x: 2, y: 3 })
    expect(mirrorPoints).toContainEqual({ x: 13, y: 12 })

    const rotatePoints = applySymmetryPoint(
      { x: 4, y: 2 },
      [{ id: 2, enabled: true, count: 4, mode: 'rotate', angle: 0, centerX: 8, centerY: 8, color: '#ef4444' }],
      true,
    )
    expect(rotatePoints).toHaveLength(4)

    const disabledPoints = applySymmetryPoint(
      { x: 2, y: 3 },
      [{ id: 1, enabled: true, count: 2, mode: 'mirror', angle: 0, centerX: 8, centerY: 8, color: '#3b82f6' }],
      false,
    )
    expect(disabledPoints).toEqual([{ x: 2, y: 3 }])
  })

  it('generates filled rectangles, ellipses, and pixel-perfect J-corner filtered strokes', () => {
    const rectPts = rectFilledPoints({ x: 1, y: 1 }, { x: 3, y: 2 })
    expect(rectPts).toHaveLength(6)

    const outlineEllipse = ellipsePoints({ x: 2, y: 2 }, { x: 8, y: 8 }, false)
    const filledEllipse = ellipsePoints({ x: 2, y: 2 }, { x: 8, y: 8 }, true)
    expect(filledEllipse.length).toBeGreaterThan(outlineEllipse.length)
    expect(filledEllipse).toContainEqual({ x: 5, y: 5 })
    expect(outlineEllipse).not.toContainEqual({ x: 5, y: 5 })

    const raw = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]
    expect(filterPixelPerfect(raw)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ])
  })

  it('performs outline, color replace, flip, rotate90, shift, and selection-shift on working buffers', () => {
    const snap = createEditorDocument(8, 8)
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    working.writeByte(2 * 8 + 2, 1)

    const outlined = applyOutlineToWorking(working, 8, 8, 2, snap.document.palette)
    expect(outlined).toBe(true)
    expect(working.readByte(1 * 8 + 2)).toBe(2)
    expect(working.readByte(3 * 8 + 2)).toBe(2)
    expect(working.readByte(2 * 8 + 1)).toBe(2)
    expect(working.readByte(2 * 8 + 3)).toBe(2)

    const replaced = replaceColorInWorking(working, 8, 8, 2, 3, snap.document.palette)
    expect(replaced).toBe(true)
    expect(working.readByte(1 * 8 + 2)).toBe(3)

    shiftSelectionInWorkingBuffer(
      working,
      8,
      8,
      { x: 1, y: 1, width: 3, height: 3 },
      2,
      1,
      snap.document.palette,
    )
    expect(working.readByte(2 * 8 + 2)).toBe(0)
    expect(working.readByte(3 * 8 + 4)).toBe(1)

    flipWorkingBuffer(working, 8, 8, 'horizontal', snap.document.palette)
    expect(working.readByte(3 * 8 + 3)).toBe(1)

    rotateWorkingBuffer90(working, 8, 8, snap.document.palette)
    expect(working.readByte(3 * 8 + 4)).toBe(1)

    shiftWorkingBuffer(working, 8, 8, 1, 0, snap.document.palette)
    expect(working.readByte(3 * 8 + 5)).toBe(1)
  })

  it('supports color conversions, gradient ramps, palette sorting, and palette remapping', () => {
    const hsv = rgbToHsv(229, 72, 77)
    const back = hsvToRgb(hsv.h, hsv.s, hsv.v)
    expect(Math.abs(back.r - 229)).toBeLessThanOrEqual(3)

    const ramp = generateColorRamp('#000000', '#ffffff', 5)
    expect(ramp).toEqual(['#000000', '#404040', '#808080', '#bfbfbf', '#ffffff'])
    expect(rgbToHex(16, 32, 48)).toBe('#102030')

    const sorted = sortPaletteColors(['#ffffff', '#ff0000', '#111111'], 'luminance')
    expect(sorted[0]).toBe('#ffffff')
    expect(sorted[1]).toBe('#111111')

    const snap = createEditorDocument(8, 8)
    const painted = paintSegment(snap, { x: 0, y: 0 }, { x: 0, y: 0 }, 2)
    const colorBefore = painted.palette.colors[2]
    const remapped = reorderPaletteWithRemap(painted, 2, 1)
    expect(remapped.palette.colors[1]).toBe(colorBefore)
    const cel = findCel(remapped, snap.activeLayerId, remapped.activeFrameId)!
    expect(immutableReadPaletteIndex(cel.buffer, 0)).toBe(1)
  })

  it('renders onion skinning ghost frames onto adjacent frames', () => {
    const snap = createEditorDocument(8, 8)
    const paintedFrame1 = paintSegment(snap, { x: 2, y: 2 }, { x: 2, y: 2 }, 2)
    const withSecond = addFrame(paintedFrame1, { durationMs: 100 })
    const frame2Id = withSecond.frames[1]!.id
    const onFrame2 = setActiveFrame(withSecond, frame2Id)
    const cel = findCel(onFrame2, snap.activeLayerId, frame2Id)!
    const w = createWorkingFromImmutable(cel.buffer)
    w.writeByte(0, 0)
    const cleanFrame2 = setCelBuffer(onFrame2, cel.id, commitWorkingBuffer(w))

    const withoutOnion = compositeWithOnionSkin(cleanFrame2, {
      enabled: false,
      backward: 1,
      forward: 1,
      opacity: 40,
    })
    expect(pixelAt(withoutOnion, 8, 2, 2)).toEqual({ r: 255, g: 255, b: 255, a: 255 })

    const withOnion = compositeWithOnionSkin(cleanFrame2, {
      enabled: true,
      backward: 1,
      forward: 1,
      opacity: 40,
    })
    const ghostPx = pixelAt(withOnion, 8, 2, 2)
    expect(ghostPx).not.toEqual({ r: 255, g: 255, b: 255, a: 255 })

    const frame2Cel = findCel(cleanFrame2, snap.activeLayerId, frame2Id)!
    const celBytesBefore = frame2Cel.buffer.data.toUint8Array().slice()
    const exported = buildExportComposite(cleanFrame2)
    expect(exported).toEqual(withoutOnion)
    expect(exported).not.toEqual(withOnion)
    expect(frame2Cel.buffer.data.toUint8Array()).toEqual(celBytesBefore)
  })

  it('includes enabled effects in the export composite and leaves them out when disabled', () => {
    let doc = createDocument({ width: 8, height: 8, colorMode: 'rgba8' })
    const layerId = doc.rootLayerIds[0]!
    const cel = findCel(doc, layerId, doc.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    writeRgbaPixel(working, 2 * 8 + 2, { r: 220, g: 30, b: 30, a: 255 })
    doc = setCelBuffer(doc, cel.id, commitWorkingBuffer(working))
    const effect = createDocumentEffect('drop-shadow', {
      id: 'shadow_export',
      params: { color: '#101424', angle: 135, distance: 2, blur: 0, opacity: 100 },
    })
    const withFx = setDocumentEffects(doc, [effect])
    const celBefore = findCel(withFx, layerId, withFx.activeFrameId)!.buffer.data.toUint8Array().slice()
    const clean = compositeDocument(withFx)
    const exported = buildExportComposite(withFx, [], null, { forceCpu: true })
    expect(exported).not.toEqual(clean)
    expect(findCel(withFx, layerId, withFx.activeFrameId)!.buffer.data.toUint8Array()).toEqual(
      celBefore,
    )

    const disabled = setDocumentEffects(withFx, [{ ...withFx.effects![0]!, enabled: false }])
    expect(buildExportComposite(disabled, [], null, { forceCpu: true })).toEqual(
      compositeDocument(disabled),
    )
  })

  it('composites real Pixquare blend modes and merges layers down cleanly', () => {
    const snap = createEditorDocument(8, 8)
    const baseId = snap.document.rootLayerIds[0]!
    const redRes = resolveColorIndex(snap.document, '#ff0000')!
    const blueRes = resolveColorIndex(redRes.document, '#0000ff')!

    const paintedBase = paintSegment(
      { document: blueRes.document, activeLayerId: baseId },
      { x: 1, y: 1 },
      { x: 1, y: 1 },
      redRes.index,
    )
    const paintedUpper = paintSegment(
      { document: paintedBase, activeLayerId: snap.activeLayerId },
      { x: 1, y: 1 },
      { x: 1, y: 1 },
      blueRes.index,
    )

    const diffDoc = setLayerBlendMode(paintedUpper, snap.activeLayerId, 'difference')
    const diffComp = compositeDocument(diffDoc)
    expect(pixelAt(diffComp, 8, 1, 1)).toEqual({ r: 255, g: 0, b: 255, a: 255 })

    // Verify StrokeCompositor matches compositeDocument with blend mode
    const upperCel = findCel(diffDoc, snap.activeLayerId, diffDoc.activeFrameId)!
    const comp = createStrokeCompositor(
      diffDoc,
      snap.activeLayerId,
      createWorkingFromImmutable(upperCel.buffer),
      diffDoc.palette,
    )
    expect(pixelAt(comp.renderPreview(), 8, 1, 1)).toEqual({ r: 255, g: 0, b: 255, a: 255 })

    const merged = mergeLayerDown(diffDoc, snap.activeLayerId)
    expect(merged).not.toBeNull()
    expect(merged!.document.rootLayerIds).toHaveLength(1)
    expect(merged!.nextActiveLayerId).toBe(baseId)
  })

  it('supports dithered, round, shading, contour polygon, and masked brush strokes', () => {
    const snap = createEditorDocument(12, 12)
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)

    const clipMask = createSelectionMaskFromShape('box', [{ x: 2, y: 2 }, { x: 5, y: 5 }], 12, 12)!
    stampBrush(working, 3, 3, 5, 2, 12, 12, snap.document.palette, 100, false, {
      shape: 'dither',
      ditherPattern: 'checker-50',
      selectionMask: clipMask,
    })
    // Outside mask must stay 0
    expect(working.readByte(1 * 12 + 1)).toBe(0)
    // Checkerboard inside mask
    expect(working.readByte(2 * 12 + 2)).toBe(2)
    expect(working.readByte(2 * 12 + 3)).toBe(0)

    const poly = polygonFillPoints([
      { x: 6, y: 6 },
      { x: 10, y: 6 },
      { x: 10, y: 10 },
      { x: 6, y: 10 },
    ])
    expect(poly).toContainEqual({ x: 8, y: 8 })

    // Shading darkens/lightens existing pixel
    working.writeByte(0, 0)
    stampBrush(working, 0, 0, 1, 2, 12, 12, snap.document.palette, 100, false, {
      shape: 'square',
      shading: 'lighten',
    })
    expect(working.readByte(0)).toBeGreaterThan(0)
  })

  it('supports box, ellipse, lasso, magic wand, and boolean selection combine modes', () => {
    const boxMask = createSelectionMaskFromShape('box', [{ x: 1, y: 1 }, { x: 4, y: 4 }], 10, 10)!
    const boxSel = buildEditorSelectionFromMask(boxMask, 10, 10)!
    expect(boxSel.rect).toEqual({ x: 1, y: 1, width: 4, height: 4 })

    const subMask = createSelectionMaskFromShape('box', [{ x: 1, y: 1 }, { x: 2, y: 4 }], 10, 10)!
    const subtracted = combineEditorSelections(boxSel, subMask, 'subtract', 10, 10)!
    expect(subtracted.rect).toEqual({ x: 3, y: 1, width: 2, height: 4 })

    const inverted = invertEditorSelection(boxSel, 10, 10)!
    expect(inverted.mask[0]).toBe(1)
    expect(inverted.mask[2 * 10 + 2]).toBe(0)
    expect(selectionMaskToSvgPath(boxSel).length).toBeGreaterThan(0)

    const lassoMask = createSelectionMaskFromShape(
      'lasso',
      [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 4, y: 6 }],
      10,
      10,
    )!
    expect(lassoMask[3 * 10 + 4]).toBe(1)

    const snap = createEditorDocument(8, 8)
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    w.writeByte(1 * 8 + 1, 2)
    w.writeByte(1 * 8 + 2, 2)
    const wand = createMagicWandSelectionMask(w, 1, 1, 8, 8, snap.document.palette, 0)!
    expect(wand[1 * 8 + 1]).toBe(1)
    expect(wand[1 * 8 + 2]).toBe(1)
    expect(wand[0]).toBe(0)
  })

  it('performs global, tolerance, and gradient bucket fills', () => {
    const snap = createEditorDocument(8, 8)
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    // Barrier splitting left and right empty areas
    for (let y = 0; y < 8; y += 1) w.writeByte(y * 8 + 3, 1)

    const globalRes = applyAdvancedBucketFill(
      w,
      snap.document,
      { x: 0, y: 0 },
      { x: 7, y: 0 },
      '#e5484d',
      '#3e63dd',
      { contiguous: false, tolerance: 0, fillMode: 'linear-gradient', ditherPattern: 'bayer-4x4' },
      'off',
      null,
    )
    expect(globalRes.changed).toBe(true)
    // Both sides of the barrier were gradient-filled because contiguous=false
    expect(w.readByte(0)).not.toBe(0)
    expect(w.readByte(7)).not.toBe(0)
    // Barrier stayed index 1
    expect(w.readByte(3)).toBe(1)
  })

  it('supports polygon selection, all 5 selection combine modes, global/all-layers magic wand, and Select All layer content', () => {
    // Polygon selection
    const polyMask = createSelectionMaskFromShape(
      'polygon',
      [
        { x: 1, y: 1 },
        { x: 6, y: 1 },
        { x: 6, y: 5 },
        { x: 1, y: 5 },
      ],
      10,
      10,
    )!
    expect(polyMask[3 * 10 + 3]).toBe(1)
    expect(polyMask[0]).toBe(0)

    // Intersect & Exclusive (xor) & Add
    const a = buildEditorSelectionFromMask(
      createSelectionMaskFromShape('box', [{ x: 1, y: 1 }, { x: 4, y: 4 }], 10, 10)!,
      10,
      10,
    )!
    const bMask = createSelectionMaskFromShape('box', [{ x: 3, y: 3 }, { x: 6, y: 6 }], 10, 10)!
    const added = combineEditorSelections(a, bMask, 'add', 10, 10)!
    expect(added.mask[1 * 10 + 1]).toBe(1)
    expect(added.mask[6 * 10 + 6]).toBe(1)

    const intersected = combineEditorSelections(a, bMask, 'intersect', 10, 10)!
    expect(intersected.rect).toEqual({ x: 3, y: 3, width: 2, height: 2 })

    const xored = combineEditorSelections(a, bMask, 'xor', 10, 10)!
    expect(xored.mask[1 * 10 + 1]).toBe(1)
    expect(xored.mask[3 * 10 + 3]).toBe(0)
    expect(xored.mask[6 * 10 + 6]).toBe(1)

    // Magic Wand: contiguous=false (global) + all-layers composite sampling
    const snap = createEditorDocument(8, 8)
    const baseId = snap.document.rootLayerIds[0]!
    const upperCel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const uw = createWorkingFromImmutable(upperCel.buffer)
    // Empty upper layer -> Select All returns null
    expect(createLayerContentSelectionMask(uw, 8, 8)).toBeNull()

    // Paint two disconnected islands on upper layer
    uw.writeByte(1 * 8 + 1, 2)
    uw.writeByte(6 * 8 + 6, 2)
    const layerMask = createLayerContentSelectionMask(uw, 8, 8)!
    expect(layerMask[1 * 8 + 1]).toBe(1)
    expect(layerMask[6 * 8 + 6]).toBe(1)
    expect(layerMask[0]).toBe(0)

    // Global wand (contiguous = false) selects both islands
    const globalWand = createMagicWandSelectionMask(uw, 1, 1, 8, 8, snap.document.palette, 0, false)!
    expect(globalWand[1 * 8 + 1]).toBe(1)
    expect(globalWand[6 * 8 + 6]).toBe(1)

    // Contiguous wand selects only connected island
    const contWand = createMagicWandSelectionMask(uw, 1, 1, 8, 8, snap.document.palette, 0, true)!
    expect(contWand[1 * 8 + 1]).toBe(1)
    expect(contWand[6 * 8 + 6]).toBe(0)

    // All-layers composite wand detects pixel painted on Base layer even though upper layer is empty at (2, 2)
    const withUpper = setCelBuffer(snap.document, upperCel.id, commitWorkingBuffer(uw))
    const withBase = paintSegment(
      { document: withUpper, activeLayerId: baseId },
      { x: 2, y: 2 },
      { x: 2, y: 2 },
      2,
    )
    const comp = compositeDocument(withBase, withBase.activeFrameId)
    const allLayersWand = createMagicWandSelectionMask(
      uw,
      2,
      2,
      8,
      8,
      withBase.palette,
      0,
      true,
      comp,
    )!
    expect(allLayersWand[2 * 8 + 2]).toBe(1)
    expect(allLayersWand[0]).toBe(0)
  })

  it('treats 0% opacity on drawing tools as eraser and supports 50% minimum zoom', () => {
    expect(resolveStrokeOpacityParams('brush', 0, 3)).toEqual({
      paletteIndex: 0,
      opacity: 100,
      actingAsEraser: true,
    })
    expect(resolveStrokeOpacityParams('line', 0, 2)).toEqual({
      paletteIndex: 0,
      opacity: 100,
      actingAsEraser: true,
    })
    expect(resolveStrokeOpacityParams('rect', 0, 4)).toEqual({
      paletteIndex: 0,
      opacity: 100,
      actingAsEraser: true,
    })
    expect(resolveStrokeOpacityParams('brush', 60, 3)).toEqual({
      paletteIndex: 3,
      opacity: 60,
      actingAsEraser: false,
    })
    expect(clampZoom(0.5)).toBe(0.5)
    expect(clampZoom(0.4)).toBe(0.5)
    expect(clampZoom(0.8)).toBe(0.8)
    expect(clampZoom(1.25)).toBe(1.25)
    expect(clampZoom(30)).toBe(24)
  })

  it('anchors zoom around cursor and maps client coordinates accurately across zoom and rotation', () => {
    // At restCenter (500, 400), pan=(0,0), zooming at top-left corner of 32x32 @ 10x (340, 240) to 20x
    const pan1 = computeAnchoredZoomPan({ x: 340, y: 240 }, { x: 500, y: 400 }, 10, { x: 0, y: 0 }, 20)
    expect(pan1).toEqual({ x: 160, y: 160 })

    // Zooming directly at surface center produces zero shift
    const centered = computeAnchoredZoomPan({ x: 500, y: 400 }, { x: 500, y: 400 }, 10, { x: 0, y: 0 }, 15)
    expect(centered).toEqual({ x: 0, y: 0 })

    // Second zoom step from already panned+zoomed state preserves anchor at (340, 240)
    const pan2 = computeAnchoredZoomPan({ x: 340, y: 240 }, { x: 660, y: 560 }, 20, pan1, 25)
    expect(pan2).toEqual({ x: 240, y: 240 })

    // Fractional zoom pixel mapping (e.g. 12.5x on 32x32 -> 400x400 canvas)
    expect(
      clientToDocumentPixel(150, 250, { left: 100, top: 200, width: 400, height: 400 }, 32, 32, 12.5, 0),
    ).toEqual({ x: 4, y: 4 })

    // 90deg clockwise rotation: screen right-center maps to bottom-center of unrotated canvas
    const rotBounds = { left: 100, top: 100, width: 320, height: 320 }
    // Center is (260, 260); moving +100px right (360, 260) rotated -90deg is (0, -100) from center -> pixel (16, 6)
    expect(clientToDocumentPixel(360, 260, rotBounds, 32, 32, 10, 90)).toEqual({ x: 16, y: 6 })
  })

  it('blends brush opacity per-stroke without double compounding or mutating layer opacity', () => {
    const snap = createEditorDocument(8, 8)
    const red = resolveColorIndex(snap.document, '#ff0000')!
    const doc = red.document
    const cel = findCel(doc, snap.activeLayerId, doc.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    const compositor = createStrokeCompositor(doc, snap.activeLayerId, working, doc.palette)
    const blendCtx = createStrokeOpacityBlendContext(
      createWorkingFromImmutable(cel.buffer),
      compositor.getBackdrop(),
      doc,
      false,
      false,
    )

    // Stamp twice at the exact same coordinate with 50% brush opacity
    stampBrush(working, 2, 2, 1, red.index, 8, 8, blendCtx.document.palette, 50, false, {
      blendCtx,
    })
    const firstStampIdx = working.readByte(2 * 8 + 2)
    stampBrush(working, 2, 2, 1, red.index, 8, 8, blendCtx.document.palette, 50, false, {
      blendCtx,
    })
    expect(working.readByte(2 * 8 + 2)).toBe(firstStampIdx)

    const updatedDoc = setCelBuffer(blendCtx.document, cel.id, commitWorkingBuffer(working))
    const px = pixelAt(compositeDocument(updatedDoc), 8, 2, 2)
    // 50% red (#ff0000) over white (#ffffff) -> ~ (255, 128, 128, 255)
    expect(px.r).toBe(255)
    expect(px.g).toBeGreaterThanOrEqual(126)
    expect(px.g).toBeLessThanOrEqual(130)
    expect(px.b).toBeGreaterThanOrEqual(126)
    expect(px.b).toBeLessThanOrEqual(130)
    // Layer opacity stays untouched at 100
    expect(updatedDoc.layers[snap.activeLayerId]!.opacity).toBe(100)

    // Palette-locked blend context must not add new swatches to palette
    const lockedCount = doc.palette.colors.length
    const lockedWorking = createWorkingFromImmutable(cel.buffer)
    const lockedCtx = createStrokeOpacityBlendContext(
      createWorkingFromImmutable(cel.buffer),
      compositor.getBackdrop(),
      doc,
      false,
      true,
    )
    stampBrush(lockedWorking, 3, 3, 1, red.index, 8, 8, lockedCtx.document.palette, 50, false, {
      blendCtx: lockedCtx,
    })
    expect(lockedCtx.document.palette.colors.length).toBe(lockedCount)

    // Layer opacity independently dims existing layer pixels without modifying pixel indices
    const dimmedDoc = setLayerOpacity(updatedDoc, snap.activeLayerId, 50)
    expect(dimmedDoc.layers[snap.activeLayerId]!.opacity).toBe(50)
    const opaquePainted = paintSegment({ document: doc, activeLayerId: snap.activeLayerId }, { x: 4, y: 4 }, { x: 4, y: 4 }, red.index)
    const halfLayerDoc = setLayerOpacity(opaquePainted, snap.activeLayerId, 50)
    const halfPx = pixelAt(compositeDocument(halfLayerDoc), 8, 4, 4)
    expect(halfPx.g).toBeGreaterThan(100)
  })

  it('syncs linked cels on edit, respects cel zIndexOverride compositing, and shifts/copies cels and frames', () => {
    const snap = createEditorDocument(8, 8)
    const baseId = snap.document.rootLayerIds[0]!
    const upperId = snap.activeLayerId
    let doc = addFrame(snap.document)
    const f0 = doc.frames[0]!.id
    const f1 = doc.frames[1]!.id
    doc = setActiveFrame(doc, f0)

    // Draw index 2 on upper layer at frame 0, then link frame 1 to frame 0 and edit frame 1
    doc = paintSegment({ document: doc, activeLayerId: upperId }, { x: 1, y: 1 }, { x: 1, y: 1 }, 2)
    doc = linkSelectedCels(doc, [
      { layerId: upperId, frameId: f0 },
      { layerId: upperId, frameId: f1 },
    ])
    const f1Cel = findCel(doc, upperId, f1)!
    const w = createWorkingFromImmutable(f1Cel.buffer)
    w.writeByte(2 * 8 + 2, 3)
    doc = syncLinkedCelBuffer(doc, f1Cel.id, commitWorkingBuffer(w))
    expect(immutableReadPaletteIndex(findCel(doc, upperId, f0)!.buffer, 2 * 8 + 2)).toBe(3)

    // Unlink and test zIndexOverride compositing order: Base at zIndex=10 renders over upper layer (natural z=1)
    doc = unlinkSelectedCels(doc, [{ layerId: upperId, frameId: f1 }])
    expect(findCel(doc, upperId, f1)!.linkedFrom).toBeNull()
    doc = paintSegment({ document: doc, activeLayerId: baseId }, { x: 1, y: 1 }, { x: 1, y: 1 }, 4)
    const baseCel = findCel(doc, baseId, f0)!
    doc = setCelZIndexOverride(doc, baseCel.id, 10)
    const comp = compositeDocument(doc, f0)
    const expectedBase = doc.palette.colors[4]!
    const px = pixelAt(comp, 8, 1, 1)
    expect(`#${px.r!.toString(16).padStart(2, '0')}${px.g!.toString(16).padStart(2, '0')}${px.b!.toString(16).padStart(2, '0')}`).toBe(expectedBase)

    // Shift cel right with swapping and delete & shift left
    doc = shiftCelsInDocument(doc, [{ layerId: upperId, frameId: f0 }], 1, true)
    expect(immutableReadPaletteIndex(findCel(doc, upperId, f1)!.buffer, 1 * 8 + 1)).toBe(2)

    const copiedCels = copyCelsToClipboard(doc, [{ layerId: upperId, frameId: f1 }])
    doc = deleteCelsAndShiftLeft(doc, [{ layerId: upperId, frameId: f0 }])
    expect(immutableReadPaletteIndex(findCel(doc, upperId, f0)!.buffer, 1 * 8 + 1)).toBe(2)
    doc = pasteCelsFromClipboard(doc, copiedCels, [{ layerId: upperId, frameId: f0 }])
    expect(immutableReadPaletteIndex(findCel(doc, upperId, f0)!.buffer, 1 * 8 + 1)).toBe(2)

    // Add layer above active & copy/paste frame
    const added = addLayerAboveActive(doc, baseId, 'raster', { name: 'Mid' })
    expect(added.document.rootLayerIds[1]).toBe(added.newLayerId)
    const copiedFrames = copyFramesToClipboard(added.document, [f0])
    const pastedFrames = pasteFramesFromClipboard(added.document, copiedFrames, f0)
    expect(pastedFrames.document.frames).toHaveLength(3)
  })

  it('non-destructively preserves cel and selection pixels moved partially or completely off-canvas with undo/redo, multi-layer compositing, and export clipping', () => {
    const snap = createEditorDocument(8, 8)
    const baseLayerId = snap.document.rootLayerIds[0]!
    const layerAId = snap.activeLayerId
    let doc = snap.document
    const red = resolveColorIndex(doc, '#e5484d')!
    doc = red.document
    const blue = resolveColorIndex(doc, '#3e63dd')!
    doc = blue.document

    // Paint a 3x2 distinct pattern on Layer A at (1..3, 1..2)
    doc = paintSegment({ document: doc, activeLayerId: layerAId }, { x: 1, y: 1 }, { x: 3, y: 1 }, red.index)
    doc = paintSegment({ document: doc, activeLayerId: layerAId }, { x: 1, y: 2 }, { x: 2, y: 2 }, blue.index)

    const celA0 = findCel(doc, layerAId, doc.activeFrameId)!
    let hist = createHistory({ document: doc, activeLayerId: layerAId })

    // 1. Move partially outside canvas (-2, 0): column x=1 moves to x=-1 (off-canvas), x=2..3 move to x=0..1
    const partialDoc = moveCelBy(hist.present.document, celA0.id, -2, 0)
    hist = commitHistory(hist, { document: partialDoc, activeLayerId: layerAId }, 'Partial move off-canvas')
    expect(validateDocument(hist.present.document)).toEqual([])

    const partialComp = compositeDocument(hist.present.document)
    // Export dimensions remain strictly canvas 8x8 and clip off-canvas pixels
    expect(partialComp.length).toBe(8 * 8 * 4)
    expect(pixelAt(partialComp, 8, 0, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 }) // original (2,1) red
    expect(pixelAt(partialComp, 8, 1, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 }) // original (3,1) red
    expect(pixelAt(partialComp, 8, 0, 2)).toEqual({ r: 62, g: 99, b: 221, a: 255 }) // original (2,2) blue
    expect(pixelAt(partialComp, 8, 2, 1)).toEqual({ r: 255, g: 255, b: 255, a: 255 }) // paper shows behind

    // Live StrokeCompositor preview also clips cleanly when transformed off-canvas and restores on move back
    const previewWorking = createWorkingFromImmutable(findCel(hist.present.document, layerAId, hist.present.document.activeFrameId)!.buffer)
    const previewComp = createStrokeCompositor(
      hist.present.document,
      layerAId,
      previewWorking,
      hist.present.document.palette,
      { offsetX: -12, offsetY: 0 },
    )
    expect(pixelAt(previewComp.renderPreview(), 8, 0, 1)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    previewComp.setWorkingTransform(0, 0)
    expect(pixelAt(previewComp.renderPreview(), 8, 1, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 })

    // 2. Move completely outside canvas (-10, -10): visible canvas has only paper, stored content remains intact
    const offCanvasDoc = moveCelBy(hist.present.document, celA0.id, -10, -10)
    hist = commitHistory(hist, { document: offCanvasDoc, activeLayerId: layerAId }, 'Full move off-canvas')
    const offCel = findCel(hist.present.document, layerAId, hist.present.document.activeFrameId)!
    expect(celHasStoredContent(offCel)).toBe(true)
    const blankComp = compositeDocument(hist.present.document)
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        expect(pixelAt(blankComp, 8, x, y)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
      }
    }

    // Even if another stroke is painted on canvas while original content is off-canvas, off-canvas pixels are preserved!
    const paintedWhileOff = paintSegment(
      { document: hist.present.document, activeLayerId: layerAId },
      { x: 7, y: 7 },
      { x: 7, y: 7 },
      red.index,
    )
    const celWithPreservedOff = findCel(paintedWhileOff, layerAId, paintedWhileOff.activeFrameId)!
    expect(celWithPreservedOff.offCanvasPixels?.length).toBeGreaterThanOrEqual(5)
    expect(validateDocument(paintedWhileOff)).toEqual([])

    // 3. Move back inside from full off-canvas (+12, +10) and verify 100% pixel integrity
    const restoredDoc = moveCelBy(hist.present.document, celA0.id, 12, 10)
    hist = commitHistory(hist, { document: restoredDoc, activeLayerId: layerAId }, 'Move back inside')
    const restoredComp = compositeDocument(hist.present.document)
    expect(pixelAt(restoredComp, 8, 1, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
    expect(pixelAt(restoredComp, 8, 2, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
    expect(pixelAt(restoredComp, 8, 3, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
    expect(pixelAt(restoredComp, 8, 1, 2)).toEqual({ r: 62, g: 99, b: 221, a: 255 })
    expect(pixelAt(restoredComp, 8, 2, 2)).toEqual({ r: 62, g: 99, b: 221, a: 255 })

    // 4. Multiple layers moved independently + visibility & compositing + Base layer non-destructive move
    const addedLayer = addLayerAboveActive(hist.present.document, layerAId, 'raster', { name: 'Layer B' })
    const layerBId = addedLayer.newLayerId
    let multiDoc = paintSegment(
      { document: addedLayer.document, activeLayerId: layerBId },
      { x: 6, y: 6 },
      { x: 7, y: 6 },
      blue.index,
    )
    const celB = findCel(multiDoc, layerBId, multiDoc.activeFrameId)!
    multiDoc = moveCelBy(multiDoc, celB.id, 4, 0) // Layer B completely off-canvas right
    multiDoc = moveCelBy(multiDoc, celA0.id, -2, 0) // Layer A partially off-canvas left
    expect(pixelAt(compositeDocument(multiDoc), 8, 6, 6)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    expect(pixelAt(compositeDocument(multiDoc), 8, 0, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 })

    // Move Layer B back left and hide Layer A
    multiDoc = moveCelBy(multiDoc, celB.id, -4, 0)
    multiDoc = setLayerVisibility(multiDoc, layerAId, false)
    expect(pixelAt(compositeDocument(multiDoc), 8, 0, 1)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    expect(pixelAt(compositeDocument(multiDoc), 8, 6, 6)).toEqual({ r: 62, g: 99, b: 221, a: 255 })

    // Palette remap / reorder / unused cleanup also preserves offCanvasPixels
    const celWithOff = findCel(paintedWhileOff, layerAId, paintedWhileOff.activeFrameId)!
    const reordered = reorderPaletteWithRemap(paintedWhileOff, red.index, blue.index)
    expect(findCel(reordered, layerAId, reordered.activeFrameId)!.offCanvasPixels?.length).toBe(
      celWithOff.offCanvasPixels?.length,
    )
    const cleaned = removeUnusedPaletteColors(paintedWhileOff)
    const cleanedComp = compositeDocument(moveCelBy(cleaned, celWithOff.id, 12, 10))
    expect(pixelAt(cleanedComp, 8, 1, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
    const remapped = remapDocumentToPalette(paintedWhileOff, ['#ffffff', '#e5484d', '#3e63dd'])
    const remappedComp = compositeDocument(moveCelBy(remapped, celWithOff.id, 12, 10))
    expect(pixelAt(remappedComp, 8, 1, 2)).toEqual({ r: 62, g: 99, b: 221, a: 255 })

    // Base layer non-destructive move off-canvas and back restores base artwork
    let baseDoc = paintSegment({ document: doc, activeLayerId: baseLayerId }, { x: 0, y: 0 }, { x: 0, y: 0 }, blue.index)
    const baseCel = findCel(baseDoc, baseLayerId, baseDoc.activeFrameId)!
    baseDoc = moveCelBy(baseDoc, baseCel.id, -3, 0)
    expect(pixelAt(compositeDocument(baseDoc), 8, 0, 0)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    baseDoc = moveCelBy(baseDoc, baseCel.id, 3, 0)
    expect(pixelAt(compositeDocument(baseDoc), 8, 0, 0)).toEqual({ r: 62, g: 99, b: 221, a: 255 })

    // 5. Undo and redo preserve complete move history
    const undoneToOff = undoHistory(hist)
    expect(pixelAt(compositeDocument(undoneToOff.present.document), 8, 1, 1)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    const undoneToPartial = undoHistory(undoneToOff)
    expect(pixelAt(compositeDocument(undoneToPartial.present.document), 8, 0, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
    const redoneToBack = redoHistory(redoHistory(undoneToPartial))
    expect(pixelAt(compositeDocument(redoneToBack.present.document), 8, 1, 2)).toEqual({ r: 62, g: 99, b: 221, a: 255 })

    // 6. Selection-scoped move off-canvas and back inside
    const selMask = createSelectionMaskFromShape('box', [{ x: 1, y: 1 }, { x: 3, y: 2 }], 8, 8)
    const sel0 = buildEditorSelectionFromMask(selMask!, 8, 8)!
    const mat0 = materializeCelForCanvasEdit(doc, findCel(doc, layerAId, doc.activeFrameId)!)
    const movedOff = applySelectionMoveToMaterializedCel(
      mat0.working,
      mat0.preservedOffCanvas,
      8,
      8,
      sel0,
      -5,
      0,
      doc.palette,
    )
    expect(movedOff.offCanvasPixels.length).toBe(5)
    const selShifted = shiftEditorSelectionMask(sel0, -5, 0)!
    expect(selShifted.offCanvasCoords?.length).toBe(6)
    const movedBack = applySelectionMoveToMaterializedCel(
      movedOff.working,
      movedOff.offCanvasPixels,
      8,
      8,
      selShifted,
      5,
      0,
      doc.palette,
    )
    expect(movedBack.offCanvasPixels).toEqual([])
    const docSelRestored = syncLinkedCelBuffer(doc, celA0.id, commitWorkingBuffer(movedBack.working), {
      offsetX: 0,
      offsetY: 0,
      offCanvasPixels: movedBack.offCanvasPixels,
    })
    expect(pixelAt(compositeDocument(docSelRestored), 8, 1, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
    expect(pixelAt(compositeDocument(docSelRestored), 8, 1, 2)).toEqual({ r: 62, g: 99, b: 221, a: 255 })

    // Export cropRgba safely clips negative source coordinates
    const cropped = cropRgba(restoredComp, 8, { x: -2, y: 1, width: 4, height: 1 })
    expect(pixelAt(cropped, 4, 0, 0)).toEqual({ r: 0, g: 0, b: 0, a: 0 })
    expect(pixelAt(cropped, 4, 3, 0)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
  })

  it('supports full Pixquare group operations: empty group, multi-select grouping, merge group across frames, child merge-down, duplicate, copy/paste, ungroup, opacity, and lock inheritance', () => {
    const snap = createEditorDocument(8, 8)
    let doc = snap.document
    const layer2Id = snap.activeLayerId
    const red = resolveColorIndex(doc, '#e5484d')!
    doc = red.document
    const blue = resolveColorIndex(doc, '#3e63dd')!
    doc = blue.document

    // Add Frame 2 and Layer 3
    doc = addFrame(doc, { name: 'Frame 2', activate: false })
    const f0 = doc.frames[0]!.id
    const f1 = doc.frames[1]!.id
    const added3 = addLayerAboveActive(doc, layer2Id, 'raster', { name: 'Layer 3' })
    doc = added3.document
    const layer3Id = added3.newLayerId

    // Paint Layer 2 on frame 0 and Layer 3 on frame 0 + frame 1
    doc = paintSegment({ document: doc, activeLayerId: layer2Id }, { x: 1, y: 1 }, { x: 2, y: 1 }, red.index)
    doc = paintSegment({ document: doc, activeLayerId: layer3Id }, { x: 2, y: 1 }, { x: 3, y: 1 }, blue.index)
    doc = paintSegment(
      { document: setActiveFrame(doc, f1), activeLayerId: layer3Id },
      { x: 4, y: 4 },
      { x: 4, y: 4 },
      blue.index,
    )
    doc = setActiveFrame(doc, f0)

    // 1. Add empty group above active layer & verify mergeGroup rejects < 2 children
    const emptyGroupRes = addLayerAboveActive(doc, layer3Id, 'group', { name: 'Empty Group' })
    expect(emptyGroupRes.document.layers[emptyGroupRes.newLayerId]?.kind).toBe('group')
    expect(emptyGroupRes.document.layers[emptyGroupRes.newLayerId]?.children).toEqual([])
    expect(mergeGroupInDocument(emptyGroupRes.document, emptyGroupRes.newLayerId)).toBeNull()

    // 2. Group multi-selected layers [layer2Id, layer3Id] preserving relative bottom-to-top order
    const groupedRes = groupLayersInDocument(doc, [layer3Id, layer2Id], 'Character')
    expect(groupedRes).not.toBeNull()
    doc = groupedRes!.document
    const groupId = groupedRes!.groupId
    expect(doc.layers[groupId]?.children).toEqual([layer2Id, layer3Id])
    expect(doc.layers[layer2Id]?.parentId).toBe(groupId)
    expect(doc.layers[layer3Id]?.parentId).toBe(groupId)
    expect(validateDocument(doc)).toEqual([])

    // Group lock propagates to all children regardless of individual child lock status
    const lockedDoc = setLayerLocked(doc, groupId, true)
    expect(isLayerEffectivelyLocked(lockedDoc, groupId)).toBe(true)
    expect(isLayerEffectivelyLocked(lockedDoc, layer2Id)).toBe(true)
    expect(isLayerEffectivelyLocked(lockedDoc, layer3Id)).toBe(true)

    // Group opacity & visibility affect compositing
    const dimmedGroupDoc = setLayerOpacity(doc, groupId, 50)
    expect(pixelAt(compositeDocument(dimmedGroupDoc, f0), 8, 1, 1).r).toBeGreaterThan(230)
    expect(pixelAt(compositeDocument(dimmedGroupDoc, f0), 8, 1, 1).g).toBeGreaterThan(150) // blended with white paper
    const hiddenGroupDoc = setLayerVisibility(doc, groupId, false)
    expect(pixelAt(compositeDocument(hiddenGroupDoc, f0), 8, 1, 1)).toEqual({ r: 255, g: 255, b: 255, a: 255 })

    // 3. Duplicate group directly above source group & verify child cels are copied
    const dupRes = duplicateLayerInDocument(doc, groupId)!
    expect(dupRes).not.toBeNull()
    const dupGroupId = dupRes.newLayerId
    expect(dupRes.document.rootLayerIds.indexOf(dupGroupId)).toBe(
      dupRes.document.rootLayerIds.indexOf(groupId) + 1,
    )
    expect(dupRes.document.layers[dupGroupId]?.children.length).toBe(2)

    // 4. Child raster Merge Down works inside a group
    const childMergeDown = mergeLayerDown(dupRes.document, dupRes.document.layers[dupGroupId]!.children[1]!)
    expect(childMergeDown).not.toBeNull()
    expect(childMergeDown!.document.layers[dupGroupId]?.children.length).toBe(1)
    expect(mergeGroupInDocument(childMergeDown!.document, dupGroupId)).toBeNull() // only 1 child left

    // 5. Merge Group (> 1 child) keeps group container & properties, merges all children into 1 layer across frames, and supports undo/redo
    let mergeReadyDoc = setLayerOpacity(doc, groupId, 60)
    mergeReadyDoc = setLayerBlendMode(mergeReadyDoc, groupId, 'multiply')
    mergeReadyDoc = setLayerVisibility(mergeReadyDoc, groupId, false) // even when group itself is hidden, children still merge cleanly
    let hist = createHistory({ document: mergeReadyDoc, activeLayerId: groupId })

    const mergedGroupRes = mergeGroupInDocument(hist.present.document, groupId)
    expect(mergedGroupRes).not.toBeNull()
    hist = commitHistory(
      hist,
      { document: mergedGroupRes!.document, activeLayerId: mergedGroupRes!.nextActiveLayerId },
      'Merged group',
    )
    const afterMergeDoc = hist.present.document
    expect(validateDocument(afterMergeDoc)).toEqual([])
    expect(afterMergeDoc.layers[groupId]?.kind).toBe('group')
    expect(afterMergeDoc.layers[groupId]?.opacity).toBe(60)
    expect(afterMergeDoc.layers[groupId]?.blend).toBe('multiply')
    expect(afterMergeDoc.layers[groupId]?.visible).toBe(false)
    expect(afterMergeDoc.layers[groupId]?.children.length).toBe(1)

    const onlyChildId = afterMergeDoc.layers[groupId]!.children[0]!
    expect(afterMergeDoc.layers[onlyChildId]?.parentId).toBe(groupId)
    expect(afterMergeDoc.layers[layer2Id]).toBeUndefined()
    expect(afterMergeDoc.layers[layer3Id]).toBeUndefined()

    // Re-showing merged group confirms pixels from both children across Frame 0 and Frame 1
    const shownMergedDoc = setLayerOpacity(setLayerVisibility(afterMergeDoc, groupId, true), groupId, 100)
    const compF0 = compositeDocument(shownMergedDoc, f0)
    expect(pixelAt(compF0, 8, 1, 1)).toEqual({ r: 229, g: 72, b: 77, a: 255 }) // Layer 2 red
    expect(pixelAt(compF0, 8, 2, 1)).toEqual({ r: 62, g: 99, b: 221, a: 255 }) // Layer 3 blue overrides red on overlap
    expect(pixelAt(compF0, 8, 3, 1)).toEqual({ r: 62, g: 99, b: 221, a: 255 }) // Layer 3 blue
    const compF1 = compositeDocument(shownMergedDoc, f1)
    expect(pixelAt(compF1, 8, 4, 4)).toEqual({ r: 62, g: 99, b: 221, a: 255 }) // Frame 2 pixel preserved

    // Undo / redo Merge Group
    const undone = undoHistory(hist)
    expect(undone.present.document.layers[groupId]?.children.length).toBe(2)
    const redone = redoHistory(undone)
    expect(redone.present.document.layers[groupId]?.children.length).toBe(1)

    // 6. Copy / Paste / Delete / Ungroup group
    const copiedGroup = copyLayersToClipboard(doc, [groupId, layer2Id]) // avoids double-copying child when group is selected
    expect(copiedGroup).toHaveLength(1)
    const pastedGroup = pasteLayersFromClipboard(doc, copiedGroup, groupId)
    expect(pastedGroup.pastedLayerIds).toHaveLength(1)
    expect(pastedGroup.document.layers[pastedGroup.pastedLayerIds[0]!]?.children.length).toBe(2)

    const ungrouped = ungroupLayerInDocument(doc, groupId)!
    expect(ungrouped.document.layers[groupId]).toBeUndefined()
    expect(ungrouped.document.layers[layer2Id]?.parentId).toBeNull()
    expect(ungrouped.document.layers[layer3Id]?.parentId).toBeNull()

    const deletedGroup = deleteLayersInDocument(doc, [groupId])
    expect(deletedGroup.document.layers[groupId]).toBeUndefined()
    expect(deletedGroup.document.layers[layer2Id]).toBeUndefined()
    expect(deletedGroup.document.layers[layer3Id]).toBeUndefined()
  })

  it('supports HSL blend modes, group masks, Layer FX rasterization, cross-layer snap, chroma sort, and frame reorder', () => {
    const snap = createEditorDocument(8, 8)
    const baseId = snap.document.rootLayerIds[0]!
    const red = resolveColorIndex(snap.document, '#ff0000')!
    const blue = resolveColorIndex(red.document, '#0000ff')!
    const green = resolveColorIndex(blue.document, '#00ff00')!

    // 1. HSL blend mode compositing ('hue' & 'color')
    let doc = paintSegment({ document: green.document, activeLayerId: baseId }, { x: 2, y: 2 }, { x: 2, y: 2 }, red.index)
    doc = paintSegment({ document: doc, activeLayerId: snap.activeLayerId }, { x: 2, y: 2 }, { x: 2, y: 2 }, blue.index)
    const hueDoc = setLayerBlendMode(doc, snap.activeLayerId, 'hue')
    const huePx = pixelAt(compositeDocument(hueDoc), 8, 2, 2)
    expect(huePx.b ?? 0).toBeGreaterThan(huePx.r ?? 0)

    // 2. Layer FX color overlay + rasterizeLayerFxInDocument
    const fxDoc = setLayerMetadata(doc, snap.activeLayerId, {
      fxColorOverlay: '#00ff00',
      fxPattern: 'checker',
    })
    const fxComp = compositeDocument(fxDoc)
    expect(pixelAt(fxComp, 8, 2, 2)).toEqual({ r: 18, g: 255, b: 18, a: 255 })
    const rasterized = rasterizeLayerFxInDocument(fxDoc, snap.activeLayerId)
    expect(rasterized).not.toBeNull()
    expect(rasterized!.layers[snap.activeLayerId]?.fxColorOverlay).toBeNull()
    expect(pixelAt(compositeDocument(rasterized!), 8, 2, 2)).toEqual({ r: 18, g: 255, b: 18, a: 255 })

    // 3. Group mask clips upper children to bottom child alpha
    const addMaskTop = addLayerAboveActive(doc, snap.activeLayerId, 'raster', { name: 'Top' })
    doc = paintSegment({ document: addMaskTop.document, activeLayerId: addMaskTop.newLayerId }, { x: 5, y: 5 }, { x: 6, y: 5 }, green.index)
    const grouped = groupLayersInDocument(doc, [snap.activeLayerId, addMaskTop.newLayerId], 'MaskGroup')!
    const maskedDoc = setLayerMetadata(grouped.document, grouped.groupId, { groupMask: true })
    const maskedComp = compositeDocument(maskedDoc)
    // (5,5) has no pixel on bottom mask child (2,2), so it is clipped to white paper
    expect(pixelAt(maskedComp, 8, 5, 5)).toEqual({ r: 255, g: 255, b: 255, a: 255 })

    // 4. Cross-layer snap + multi-layer cel move
    const bounds = computeLayerContentBounds(maskedDoc, snap.activeLayerId, maskedDoc.activeFrameId)
    expect(bounds).toEqual({ x: 2, y: 2, width: 1, height: 1 })
    const snapDelta = findCrossLayerSnapDelta(
      maskedDoc,
      new Set([snap.activeLayerId]),
      { x: 3, y: 5, width: 1, height: 1 },
      2,
    )
    expect(snapDelta.x).toBe(1) // snaps right edge x=4 -> sibling left edge x=5
    const moved = moveDocumentCelsBy(maskedDoc, [snap.activeLayerId], [maskedDoc.activeFrameId], 1, 0)
    expect(computeLayerContentBounds(moved, snap.activeLayerId, moved.activeFrameId)).toEqual({ x: 3, y: 2, width: 1, height: 1 })

    // 5. Chroma palette sort & OnionSkin custom colors & frame reorder + Tag direction
    const sortedChroma = sortPaletteColors(['#ffffff', '#808080', '#ff0000', '#336699'], 'chroma')
    expect(sortedChroma[0]).toBe('#ffffff')
    expect(sortedChroma[1]).toBe('#ff0000') // pure red highest chroma first after paper
    expect(sortedChroma[sortedChroma.length - 1]).toBe('#808080') // grayscale lowest chroma last

    let animDoc = addFrame(doc, { name: 'Frame 2', activate: false })
    const secondFrameId = animDoc.frames[1]!.id
    animDoc = addFrameTag(animDoc, { label: 'Walk', color: '#3e63dd', start: 0, end: 1, direction: 'ping-pong', loopCount: 2 })
    expect(animDoc.frames[0]?.tags[0]?.direction).toBe('ping-pong')
    expect(animDoc.frames[0]?.tags[0]?.loopCount).toBe(2)

    const reorderedFrames = reorderFrame(animDoc, secondFrameId, 0)
    expect(reorderedFrames.frames[0]?.id).toBe(secondFrameId)

    const onionLoop = compositeWithOnionSkin(animDoc, {
      enabled: true,
      backward: 1,
      forward: 1,
      opacity: 50,
      backwardColor: '#3b82f6',
      forwardColor: '#22c55e',
      loopWrap: true,
    })
    expect(onionLoop.length).toBe(8 * 8 * 4)
  })

  it('supports Cropping Mask (LYR-MSK-003): alpha-only crop ignoring mask RGB, hiding/unhiding, chaining with clipping mask, merge, duplicate, and .px roundtrip', () => {
    const snap = createEditorDocument(8, 8)
    const baseLayerId = snap.activeLayerId
    const red = resolveColorIndex(snap.document, '#ff0000')!
    const blue = resolveColorIndex(red.document, '#0000ff')!
    const green = resolveColorIndex(blue.document, '#00ff00')!

    // Paint a full 4x4 red square (2..5, 2..5) on base layer
    let doc = green.document
    for (let y = 2; y <= 5; y += 1) {
      doc = paintSegment({ document: doc, activeLayerId: baseLayerId }, { x: 2, y }, { x: 5, y }, red.index)
    }

    // Add a cropping mask layer above and paint ONLY left half (x=2..3, y=2..5) + outside (x=0..1, y=0..1) in BLUE
    const addedCrop = addLayerAboveActive(doc, baseLayerId, 'raster', { name: 'CropMask' })
    const cropId = addedCrop.newLayerId
    doc = addedCrop.document
    for (let y = 2; y <= 5; y += 1) {
      doc = paintSegment({ document: doc, activeLayerId: cropId }, { x: 2, y }, { x: 3, y }, blue.index)
    }
    doc = paintSegment({ document: doc, activeLayerId: cropId }, { x: 0, y: 0 }, { x: 1, y: 0 }, blue.index)

    // Enable croppingMask
    doc = setLayerCroppingMask(doc, cropId, true)
    expect(doc.layers[cropId]?.croppingMask).toBe(true)
    expect(doc.layers[cropId]?.clippingMask).toBeFalsy()
    expect(validateDocument(doc)).toHaveLength(0)

    const comp = compositeDocument(doc)
    // Inside both red square AND blue crop mask -> RED (mask RGB ignored!)
    expect(pixelAt(comp, 8, 2, 2)).toEqual({ r: 255, g: 0, b: 0, a: 255 })
    expect(pixelAt(comp, 8, 3, 4)).toEqual({ r: 255, g: 0, b: 0, a: 255 })
    // Inside red square but OUTSIDE crop mask -> WHITE PAPER (background preserved, cropped cleanly)
    expect(pixelAt(comp, 8, 4, 2)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    expect(pixelAt(comp, 8, 5, 5)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    // Outside red square but INSIDE blue crop mask -> WHITE PAPER (no blue RGB painted!)
    expect(pixelAt(comp, 8, 0, 0)).toEqual({ r: 255, g: 255, b: 255, a: 255 })

    // Mutually exclusive with clippingMask
    const clippedDoc = setLayerClippingMask(doc, cropId, true)
    expect(clippedDoc.layers[cropId]?.clippingMask).toBe(true)
    expect(clippedDoc.layers[cropId]?.croppingMask).toBe(false)

    // Hiding the cropping mask disables cropping and restores full red square
    const hiddenCropDoc = setLayerVisibility(doc, cropId, false)
    expect(pixelAt(compositeDocument(hiddenCropDoc), 8, 4, 2)).toEqual({ r: 255, g: 0, b: 0, a: 255 })

    // Chaining a clipping mask (green) above the cropping mask only paints within the cropped region
    const addedClip = addLayerAboveActive(doc, cropId, 'raster', { name: 'ClipAfterCrop' })
    const clipId = addedClip.newLayerId
    let chainedDoc = setLayerClippingMask(addedClip.document, clipId, true)
    for (let y = 2; y <= 5; y += 1) {
      chainedDoc = paintSegment({ document: chainedDoc, activeLayerId: clipId }, { x: 2, y }, { x: 5, y }, green.index)
    }
    const chainedComp = compositeDocument(chainedDoc)
    expect(pixelAt(chainedComp, 8, 2, 2)).toEqual({ r: 0, g: 255, b: 0, a: 255 }) // inside cropped base
    expect(pixelAt(chainedComp, 8, 4, 2)).toEqual({ r: 255, g: 255, b: 255, a: 255 }) // cropped out!

    // Duplication & clipboard preserve croppingMask
    const dup = duplicateLayerInDocument(doc, cropId)!
    expect(dup.document.layers[dup.newLayerId]?.croppingMask).toBe(true)
    const copied = copyLayersToClipboard(doc, [cropId])
    const pasted = pasteLayersFromClipboard(doc, copied, cropId)
    expect(pasted.document.layers[pasted.pastedLayerIds[0]!]?.croppingMask).toBe(true)

    // mergeLayerDown bakes cropping mask alpha onto base without painting mask RGB
    const mergedDown = mergeLayerDown(doc, cropId)!
    expect(mergedDown.document.layers[cropId]).toBeUndefined()
    const mdComp = compositeDocument(mergedDown.document)
    expect(pixelAt(mdComp, 8, 2, 2)).toEqual({ r: 255, g: 0, b: 0, a: 255 })
    expect(pixelAt(mdComp, 8, 4, 2)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    expect(pixelAt(mdComp, 8, 0, 0)).toEqual({ r: 255, g: 255, b: 255, a: 255 })

    // mergeSelectedLayers handles base + cropping mask
    const mergedSel = mergeSelectedLayers(doc, [baseLayerId, cropId])!
    const msComp = compositeDocument(mergedSel.document)
    expect(pixelAt(msComp, 8, 2, 2)).toEqual({ r: 255, g: 0, b: 0, a: 255 })
    expect(pixelAt(msComp, 8, 4, 2)).toEqual({ r: 255, g: 255, b: 255, a: 255 })

    // mergeGroupInDocument bakes group containing base + cropping mask
    const grouped = groupLayersInDocument(doc, [baseLayerId, cropId], 'CropGroup')!
    const grpComp = compositeDocument(grouped.document)
    expect(pixelAt(grpComp, 8, 2, 2)).toEqual({ r: 255, g: 0, b: 0, a: 255 })
    expect(pixelAt(grpComp, 8, 4, 2)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    const mergedGrp = mergeGroupInDocument(grouped.document, grouped.groupId)!
    const mgComp = compositeDocument(mergedGrp.document)
    expect(pixelAt(mgComp, 8, 2, 2)).toEqual({ r: 255, g: 0, b: 0, a: 255 })
    expect(pixelAt(mgComp, 8, 4, 2)).toEqual({ r: 255, g: 255, b: 255, a: 255 })

    // .px binary roundtrip preserves croppingMask flag & compositing output
    const pxBytes = encodePxBinary(doc)
    const decoded = decodePxBinary(pxBytes, 'crop-roundtrip.px')
    expect(validateDocument(decoded)).toHaveLength(0)
    expect(decoded.layers[cropId]?.croppingMask).toBe(true)
    const decodedComp = compositeDocument(decoded)
    expect(pixelAt(decodedComp, 8, 2, 2)).toEqual({ r: 255, g: 0, b: 0, a: 255 })
    expect(pixelAt(decodedComp, 8, 4, 2)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    expect(pixelAt(decodedComp, 8, 0, 0)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
  })

  it('DRW-BRS-003: supports Spray with Opacity scattering and per-spot randomized opacity on RGBA8, Indexed8, and Eraser', () => {
    // 1. RGBA8: Spray vs Spray with Opacity scatter density and alpha distribution
    const rgbaSnap = createEditorDocument(16, 16, 'Test', undefined, 'rgba8')
    const baseLayerId = rgbaSnap.activeLayerId
    const added = addLayerAboveActive(rgbaSnap.document, baseLayerId, 'raster', { name: 'Paint' })
    const paintId = added.newLayerId
    const celRgba = findCel(added.document, paintId, added.document.activeFrameId)!

    const sprayWorking = createWorkingFromImmutable(celRgba.buffer)
    stampBrush(sprayWorking, 8, 8, 11, 1, 16, 16, added.document.palette, 100, false, {
      shape: 'spray',
      sprayMode: 'size',
      sprayIntensity: 65,
      rngSeed: 12345,
      activeHex: '#e5484d',
    })

    const sprayOpacityWorking = createWorkingFromImmutable(celRgba.buffer)
    stampBrush(sprayOpacityWorking, 8, 8, 11, 1, 16, 16, added.document.palette, 100, false, {
      shape: 'spray-opacity',
      sprayIntensity: 65,
      rngSeed: 12345,
      activeHex: '#e5484d',
    })

    const sprayViaFlagWorking = createWorkingFromImmutable(celRgba.buffer)
    stampBrush(sprayViaFlagWorking, 8, 8, 11, 1, 16, 16, added.document.palette, 100, false, {
      shape: 'spray',
      sprayMode: 'opacity',
      sprayIntensity: 65,
      rngSeed: 12345,
      activeHex: '#e5484d',
    })

    let sprayHits = 0
    let sprayOpHits = 0
    const sprayAlphas = new Set<number>()
    const sprayOpAlphas = new Set<number>()
    for (let i = 0; i < 16 * 16; i += 1) {
      const p1 = readRgbaPixel(sprayWorking, i)
      const p2 = readRgbaPixel(sprayOpacityWorking, i)
      const p3 = readRgbaPixel(sprayViaFlagWorking, i)
      expect(p2).toEqual(p3)
      if (p1.a > 0) {
        sprayHits += 1
        sprayAlphas.add(p1.a)
      }
      if (p2.a > 0) {
        sprayOpHits += 1
        sprayOpAlphas.add(p2.a)
      }
      // Identical scatter coordinates given the same rngSeed
      expect(p1.a > 0).toBe(p2.a > 0)
    }

    // Must scatter (much fewer hits than a solid 11px circle ~95px), and >= 1 hit
    expect(sprayHits).toBeGreaterThan(5)
    expect(sprayHits).toBeLessThan(60)
    expect(sprayOpHits).toBe(sprayHits)
    // Regular spray paints uniform 255 alpha; Spray with Opacity randomizes per-spot alpha
    expect(sprayAlphas).toEqual(new Set([255]))
    expect(sprayOpAlphas.size).toBeGreaterThanOrEqual(3)
    expect(Math.min(...sprayOpAlphas)).toBeLessThan(220)

    // Higher intensity produces more spray spots than low intensity
    const lowIntWorking = createWorkingFromImmutable(celRgba.buffer)
    stampBrush(lowIntWorking, 8, 8, 11, 1, 16, 16, added.document.palette, 100, false, {
      shape: 'spray-opacity',
      sprayIntensity: 20,
      rngSeed: 54321,
      activeHex: '#e5484d',
    })
    const highIntWorking = createWorkingFromImmutable(celRgba.buffer)
    stampBrush(highIntWorking, 8, 8, 11, 1, 16, 16, added.document.palette, 100, false, {
      shape: 'spray-opacity',
      sprayIntensity: 95,
      rngSeed: 54321,
      activeHex: '#e5484d',
    })
    let lowCount = 0
    let highCount = 0
    for (let i = 0; i < 16 * 16; i += 1) {
      if (readRgbaPixel(lowIntWorking, i).a > 0) lowCount += 1
      if (readRgbaPixel(highIntWorking, i).a > 0) highCount += 1
    }
    expect(highCount).toBeGreaterThan(lowCount)

    // 2. Acting as Eraser with spray-opacity reduces alpha variably across scattered spots
    const solidWorking = createWorkingFromImmutable(celRgba.buffer)
    stampBrush(solidWorking, 8, 8, 11, 1, 16, 16, added.document.palette, 100, false, {
      shape: 'square',
      activeHex: '#3e63dd',
    })
    stampBrush(solidWorking, 8, 8, 9, 0, 16, 16, added.document.palette, 100, false, {
      shape: 'spray-opacity',
      sprayIntensity: 80,
      rngSeed: 999,
      actingAsEraser: true,
    })
    const erasedAlphas = new Set<number>()
    for (let y = 4; y <= 12; y += 1) {
      for (let x = 4; x <= 12; x += 1) {
        erasedAlphas.add(readRgbaPixel(solidWorking, y * 16 + x).a)
      }
    }
    expect(erasedAlphas.has(255)).toBe(true)
    expect([...erasedAlphas].some((a) => a < 255)).toBe(true)

    // 3. Indexed8 with blendCtx resolves scattered variable-opacity tints into palette
    const idxSnap = createEditorDocument(16, 16, 'IdxTest', undefined, 'indexed8')
    const idxCel = findCel(idxSnap.document, idxSnap.activeLayerId, idxSnap.document.activeFrameId)!
    const idxWorking = createWorkingFromImmutable(idxCel.buffer)
    const idxBase = createWorkingFromImmutable(idxCel.buffer)
    const blendCtx = createStrokeOpacityBlendContext(
      idxBase,
      null,
      idxSnap.document,
      true,
      false,
      { activeHex: '#e5484d', activeAlpha: 255, watercolor: false },
    )
    stampBrush(idxWorking, 8, 8, 11, 2, 16, 16, blendCtx.document.palette, 100, false, {
      shape: 'spray-opacity',
      sprayIntensity: 75,
      rngSeed: 777,
      blendCtx,
      activeHex: '#e5484d',
    })
    const distinctIdx = new Set<number>()
    for (let i = 0; i < 16 * 16; i += 1) {
      const val = idxWorking.readByte(i)
      if (val !== 0) distinctIdx.add(val)
    }
    // Must leave background untouched in spots and create multiple opacity-blended red palette shades
    expect(distinctIdx.size).toBeGreaterThanOrEqual(2)
  })

  it('DRW-BRS-003: preserves chosen colors across sequential multi-color Spray with Opacity strokes without palette exhaustion or hue drift', () => {
    let snap = createEditorDocument(32, 32, 'MultiColorSpray', undefined, 'indexed8')
    const strokeColors = ['#e5484d', '#3e63dd', '#30a46c', '#f5a524', '#9333ea'] as const
    const strokeRegions = [
      { cx: 6, cy: 6 },
      { cx: 16, cy: 6 },
      { cx: 26, cy: 6 },
      { cx: 10, cy: 18 },
      { cx: 22, cy: 18 },
    ] as const

    // Sequential multi-color strokes on separate bands + an overlapping cross-stroke pass
    for (let s = 0; s < strokeColors.length; s += 1) {
      const hex = strokeColors[s]!
      const { cx, cy } = strokeRegions[s]!
      const res = resolveColorIndex(snap.document, hex)!
      expect(res).not.toBeNull()
      snap = { ...snap, document: res.document }
      const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
      const working = createWorkingFromImmutable(cel.buffer)
      const base = createWorkingFromImmutable(cel.buffer)
      const compositor = createStrokeCompositor(snap.document, snap.activeLayerId, working, snap.document.palette)
      const blendCtx = createStrokeOpacityBlendContext(
        base,
        compositor.getBackdrop(),
        snap.document,
        false,
        false,
        { activeHex: hex, activeAlpha: 255, watercolor: false },
      )
      for (let step = -2; step <= 2; step += 1) {
        stampBrush(working, cx + step, cy, 7, res.index, 32, 32, blendCtx.document.palette, 100, false, {
          shape: 'spray-opacity',
          sprayIntensity: 85,
          rngSeed: 1000 + s * 97 + step,
          blendCtx,
          activeHex: hex,
        })
      }
      snap = {
        ...snap,
        document: setCelBuffer(blendCtx.document, cel.id, commitWorkingBuffer(working)),
      }
    }

    // Palette must stay bounded cleanly below 256 slots after 5 sequential colors
    expect(snap.document.palette.colors.length).toBeLessThan(100)

    const comp = compositeDocument(snap.document)
    // Verify each region's painted pixels match the chosen hue (blended toward white Paper, never drifted to another stroke's hue)
    const regionChecks = [
      { cx: 6, cy: 6, check: (px: { r: number; g: number; b: number }) => px.r > px.g + 25 && px.r > px.b + 25 },
      { cx: 16, cy: 6, check: (px: { r: number; g: number; b: number }) => px.b > px.r + 25 && px.b > px.g + 15 },
      { cx: 26, cy: 6, check: (px: { r: number; g: number; b: number }) => px.g > px.r + 15 },
      { cx: 10, cy: 18, check: (px: { r: number; g: number; b: number }) => px.r >= px.g && px.g > px.b + 25 },
      { cx: 22, cy: 18, check: (px: { r: number; g: number; b: number }) => px.b > px.g + 25 && px.r > px.g + 10 },
    ] as const
    for (const region of regionChecks) {
      let regionHits = 0
      let matchingHueHits = 0
      for (let py = region.cy - 3; py <= region.cy + 3; py += 1) {
        for (let px = region.cx - 3; px <= region.cx + 3; px += 1) {
          const c = pixelAt(comp, 32, px, py)
          if (c.r === 255 && c.g === 255 && c.b === 255) continue
          regionHits += 1
          if (region.check({ r: c.r ?? 0, g: c.g ?? 0, b: c.b ?? 0 })) matchingHueHits += 1
        }
      }
      expect(regionHits).toBeGreaterThan(5)
      expect(matchingHueHits).toBe(regionHits)
    }

    // Saturated palette (>= 240 auto-blend cap): new color still preserves hue instead of snapping to unrelated existing colors
    const fillerColors = ['#ffffff', '#000000']
    for (let i = 0; i < 240; i += 1) {
      const v = (i * 17) % 180
      const hex = `#${v.toString(16).padStart(2, '0')}${((v + 40) % 180).toString(16).padStart(2, '0')}${((v + 80) % 180).toString(16).padStart(2, '0')}`
      if (!fillerColors.includes(hex)) fillerColors.push(hex)
    }
    let fullSnap = createEditorDocument(16, 16, 'Saturated', fillerColors.slice(0, 240), 'indexed8')
    const brightGreen = resolveColorIndex(fullSnap.document, '#00ff22')!
    expect(brightGreen).not.toBeNull()
    fullSnap = { ...fullSnap, document: brightGreen.document }
    const fullCel = findCel(fullSnap.document, fullSnap.activeLayerId, fullSnap.document.activeFrameId)!
    const fullWorking = createWorkingFromImmutable(fullCel.buffer)
    const fullCtx = createStrokeOpacityBlendContext(
      createWorkingFromImmutable(fullCel.buffer),
      null,
      fullSnap.document,
      true,
      false,
      { activeHex: '#00ff22', activeAlpha: 255, watercolor: false },
    )
    stampBrush(fullWorking, 8, 8, 11, brightGreen.index, 16, 16, fullCtx.document.palette, 100, false, {
      shape: 'spray-opacity',
      sprayIntensity: 90,
      rngSeed: 4242,
      blendCtx: fullCtx,
      activeHex: '#00ff22',
    })
    // Must not exceed 240 + 1 primary = 241 (no palette exhaustion)
    expect(fullCtx.document.palette.colors.length).toBeLessThanOrEqual(241)
    let greenPainted = 0
    for (let i = 0; i < 16 * 16; i += 1) {
      const idx = fullWorking.readByte(i)
      if (idx === 0) continue
      greenPainted += 1
      const c = hexToRgb(fullCtx.document.palette.colors[idx]!)
      expect(c.g).toBeGreaterThan(c.r + 30)
      expect(c.g).toBeGreaterThan(c.b + 20)
    }
    expect(greenPainted).toBeGreaterThan(5)

    // RGBA8 mode: sequential multi-color strokes keep exact source RGB channels
    const rgbaSnap = createEditorDocument(16, 16, 'RgbaMulti', undefined, 'rgba8')
    const rgbaCel = findCel(rgbaSnap.document, rgbaSnap.activeLayerId, rgbaSnap.document.activeFrameId)!
    const rgbaWorking = createWorkingFromImmutable(rgbaCel.buffer)
    const rgbaTargets = [
      { cx: 4, cy: 4, hex: '#e5484d', check: (p: { r: number; g: number; b: number }) => p.r === 229 && p.g === 72 && p.b === 77 },
      { cx: 12, cy: 4, hex: '#3e63dd', check: (p: { r: number; g: number; b: number }) => p.r === 62 && p.g === 99 && p.b === 221 },
      { cx: 8, cy: 12, hex: '#30a46c', check: (p: { r: number; g: number; b: number }) => p.r === 48 && p.g === 164 && p.b === 108 },
    ] as const
    for (const t of rgbaTargets) {
      stampBrush(rgbaWorking, t.cx, t.cy, 5, 1, 16, 16, rgbaSnap.document.palette, 100, false, {
        shape: 'spray-opacity',
        sprayIntensity: 90,
        rngSeed: 777 + t.cx,
        activeHex: t.hex,
      })
      let hits = 0
      for (let py = t.cy - 2; py <= t.cy + 2; py += 1) {
        for (let px = t.cx - 2; px <= t.cx + 2; px += 1) {
          const p = readRgbaPixel(rgbaWorking, py * 16 + px)
          if (p.a === 0) continue
          hits += 1
          expect(t.check(p)).toBe(true)
        }
      }
      expect(hits).toBeGreaterThan(2)
    }
  })

  it('DRW-SHP-003: rounds corners on rectangles and N-sided polygons when cornerRadius > 0', () => {
    // 1. Rectangle outline & filled with cornerRadius = 0 keeps sharp corners
    const sharpOutline = roundedRectPoints({ x: 2, y: 2 }, { x: 11, y: 11 }, 0, false)
    expect(sharpOutline).toContainEqual({ x: 2, y: 2 })
    expect(sharpOutline).toContainEqual({ x: 11, y: 11 })

    // 2. Rounded rectangle outline (r = 3) trims sharp corners while forming connected bevels
    const roundOutline = roundedRectPoints({ x: 2, y: 2 }, { x: 11, y: 11 }, 3, false)
    expect(roundOutline).not.toContainEqual({ x: 2, y: 2 })
    expect(roundOutline).not.toContainEqual({ x: 11, y: 2 })
    expect(roundOutline).not.toContainEqual({ x: 2, y: 11 })
    expect(roundOutline).not.toContainEqual({ x: 11, y: 11 })
    // Midpoint edges remain intact
    expect(roundOutline).toContainEqual({ x: 6, y: 2 })
    expect(roundOutline).toContainEqual({ x: 2, y: 6 })
    // Interior stays hollow for outline
    expect(roundOutline).not.toContainEqual({ x: 6, y: 6 })

    // 3. Rounded rectangle filled covers interior without corners
    const roundFilled = roundedRectPoints({ x: 2, y: 2 }, { x: 11, y: 11 }, 3, true)
    expect(roundFilled).not.toContainEqual({ x: 2, y: 2 })
    expect(roundFilled).toContainEqual({ x: 6, y: 6 })
    expect(roundFilled.length).toBeGreaterThan(roundOutline.length)

    // 4. Regular polygon (pentagon & triangle) with cornerRadius > 0 rounds vertices inward
    const sharpPent = regularPolygonPoints({ x: 2, y: 2 }, { x: 22, y: 22 }, 5, false, 0, 0)
    const roundPent = regularPolygonPoints({ x: 2, y: 2 }, { x: 22, y: 22 }, 5, false, 0, 4)
    // Sharp top apex (cx=12, y=2) is rounded downward when radius = 4
    expect(sharpPent).toContainEqual({ x: 12, y: 2 })
    expect(roundPent).not.toContainEqual({ x: 12, y: 2 })
    expect(roundPent.length).toBeGreaterThan(15)

    // Filled rounded polygon fills interior around center cleanly
    const roundPentFilled = regularPolygonPoints({ x: 2, y: 2 }, { x: 22, y: 22 }, 5, true, 0, 4)
    expect(roundPentFilled).toContainEqual({ x: 12, y: 12 })
    expect(roundPentFilled).not.toContainEqual({ x: 12, y: 2 })
  })

  it('supports live rotation and translation bounds for rect, ellipse, and polygon shapes (DRW-SHP-007)', () => {
    const baseRect = rotatedRectPoints({ x: 6, y: 6 }, { x: 16, y: 16 }, 0, false, 0)
    const rotRect = rotatedRectPoints({ x: 6, y: 6 }, { x: 16, y: 16 }, 0, false, 45)
    expect(baseRect).toContainEqual({ x: 6, y: 6 })
    // Rotating a 10x10 square 45deg moves axis-aligned corner (6,6) inward/away and places vertices on cardinal axes
    expect(rotRect).not.toContainEqual({ x: 6, y: 6 })
    expect(rotRect).toContainEqual({ x: 11, y: 4 })
    expect(rotRect).toContainEqual({ x: 18, y: 11 })

    const baseEllipse = rotatedEllipsePoints({ x: 4, y: 8 }, { x: 20, y: 14 }, false, 0)
    const rotEllipse = rotatedEllipsePoints({ x: 4, y: 8 }, { x: 20, y: 14 }, false, 45)
    expect(rotEllipse.length).toBeGreaterThan(10)
    expect(rotEllipse).not.toEqual(baseEllipse)

    const polyUnrotated = rasterizeShapePoints({
      shapeMode: 'polygon-outline',
      origin: { x: 6, y: 6 },
      end: { x: 18, y: 18 },
      perfectRatio: true,
      centerOrigin: false,
      polygonSides: 4,
      cornerRadius: 2,
      rotationDeg: 0,
    })
    const polyRotated = rasterizeShapePoints({
      shapeMode: 'polygon-outline',
      origin: { x: 6, y: 6 },
      end: { x: 18, y: 18 },
      perfectRatio: true,
      centerOrigin: false,
      polygonSides: 4,
      cornerRadius: 2,
      rotationDeg: 45,
    })
    expect(polyRotated).not.toEqual(polyUnrotated)
    expect(polyRotated.length).toBeGreaterThan(12)
  })

  it('renders per-layer and group preview thumbnails at full visibility for Layer-only mode (UIW-LAY-010)', () => {
    const snap = createEditorDocument(8, 8, 'ThumbTest', ['#ffffff', '#e5484d', '#3e63dd'], 'indexed8')
    const baseLayerId = snap.document.rootLayerIds[0]!
    const added = addLayerAboveActive(snap.document, snap.activeLayerId, 'raster', { name: 'Accent' })
    const upperLayerId = added.newLayerId
    const upperCel = findCel(added.document, upperLayerId, added.document.activeFrameId)!
    const working = createWorkingFromImmutable(upperCel.buffer)
    stampBrush(working, 2, 3, 1, 1, 8, 8, added.document.palette, 100, false)
    let doc = setCelBuffer(added.document, upperCel.id, commitWorkingBuffer(working))
    doc = setLayerVisibility(doc, upperLayerId, false)
    doc = setLayerOpacity(doc, upperLayerId, 20)

    // Hidden & low-opacity upper layer still renders its painted pixel cleanly in thumbnail preview
    const upperThumb = renderLayerThumbnailRgba(doc, upperLayerId)
    expect(pixelAt(upperThumb, 8, 2, 3)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
    expect(pixelAt(upperThumb, 8, 0, 0).a).toBe(0)

    // Base paper layer renders solid white paper without bleeding upper layer pixels
    const baseThumb = renderLayerThumbnailRgba(doc, baseLayerId)
    expect(pixelAt(baseThumb, 8, 0, 0)).toEqual({ r: 255, g: 255, b: 255, a: 255 })

    // Group thumbnail composites visible children
    doc = setLayerVisibility(doc, upperLayerId, true)
    doc = setLayerOpacity(doc, upperLayerId, 100)
    const grouped = groupLayersInDocument(doc, [upperLayerId], 'FX Group')
    expect(grouped).not.toBeNull()
    if (!grouped) return
    const groupThumb = renderLayerThumbnailRgba(grouped.document, grouped.groupId)
    expect(pixelAt(groupThumb, 8, 2, 3)).toEqual({ r: 229, g: 72, b: 77, a: 255 })

    // Missing layer returns empty transparent buffer
    const missingThumb = renderLayerThumbnailRgba(grouped.document, 'missing-layer')
    expect(missingThumb.every((b) => b === 0)).toBe(true)
  })

  it('chains polyline vertices without duplicating shared junction pixels (DRW-LIN-003)', () => {
    expect(polylinePoints([])).toEqual([])
    expect(polylinePoints([{ x: 3.4, y: 4.6 }])).toEqual([{ x: 3, y: 5 }])

    const chained = polylinePoints([
      { x: 1, y: 1 },
      { x: 4, y: 1 },
      { x: 4, y: 4 },
      { x: 4, y: 4 },
      { x: 2, y: 4 },
    ])
    expect(chained).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
      { x: 4, y: 2 },
      { x: 4, y: 3 },
      { x: 4, y: 4 },
      { x: 3, y: 4 },
      { x: 2, y: 4 },
    ])
    // Every junction point appears strictly once
    const keys = chained.map((p) => `${p.x},${p.y}`)
    expect(new Set(keys).size).toBe(chained.length)
  })

  it('supports solid custom color and transparent canvas backgrounds on creation for indexed8 and rgba8', () => {
    const indexedSolid = createEditorDocument(
      8,
      8,
      'Solid Indexed',
      ['#ffffff', '#000000'],
      'indexed8',
      { kind: 'solid', color: '#ff00aa' },
    )
    expect(indexedSolid.document.palette.colors[0]).toBe('#ff00aa')
    expect(pixelAt(compositeDocument(indexedSolid.document), 8, 0, 0)).toEqual({
      r: 255,
      g: 0,
      b: 170,
      a: 255,
    })

    const indexedTransparent = createEditorDocument(
      8,
      8,
      'Transparent Indexed',
      ['#ffffff', '#000000'],
      'indexed8',
      { kind: 'transparent' },
    )
    const indexedBaseId = indexedTransparent.document.rootLayerIds[0]!
    expect(indexedTransparent.document.layers[indexedBaseId]?.visible).toBe(false)
    expect(pixelAt(compositeDocument(indexedTransparent.document), 8, 0, 0)).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    })

    const rgbaSolid = createEditorDocument(
      8,
      8,
      'Solid RGBA',
      ['#ffffff', '#000000'],
      'rgba8',
      { kind: 'solid', color: '#ff00aa' },
    )
    expect(pixelAt(compositeDocument(rgbaSolid.document), 8, 3, 4)).toEqual({
      r: 255,
      g: 0,
      b: 170,
      a: 255,
    })

    const rgbaTransparent = createEditorDocument(
      8,
      8,
      'Transparent RGBA',
      ['#ffffff', '#000000'],
      'rgba8',
      { kind: 'transparent' },
    )
    const rgbaBaseId = rgbaTransparent.document.rootLayerIds[0]!
    expect(rgbaTransparent.document.layers[rgbaBaseId]?.visible).toBe(true)
    expect(pixelAt(compositeDocument(rgbaTransparent.document), 8, 3, 4)).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    })
  })

  it('remaps threeD.layerRoles references on layer/group merges and prunes dangling refs on removeLayer', () => {
    const snap = createEditorDocument(8, 8, 'Merge3DRoles', undefined, 'rgba8', {
      kind: 'transparent',
    })
    let doc = snap.document
    const headBaseId = snap.activeLayerId
    doc = addLayerAboveActive(doc, headBaseId, 'raster').document
    const headTopId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = addLayerAboveActive(doc, headTopId, 'raster').document
    const eyesId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = addLayerAboveActive(doc, eyesId, 'raster').document
    const backHeadId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!

    doc = {
      ...doc,
      threeD: {
        mode: 'extruded',
        extrusionDepth: 1.5,
        layerSpacing: 0.7,
        bevel: true,
        finish: 'satin',
        roughness: 0.56,
        metalness: 0.04,
        layerRoles: {
          [headTopId]: { role: 'part', generator: 'inflate' },
          [eyesId]: { role: 'surface-detail', targetLayerId: headTopId, projectionSide: 'front-only' },
          [backHeadId]: { role: 'part', backSourceLayerId: headTopId },
        },
      },
    }

    // mergeLayerDown merges headTopId -> headBaseId: targetLayerId & backSourceLayerId must remap to headBaseId
    const downMerged = mergeLayerDown(doc, headTopId)
    expect(downMerged).not.toBeNull()
    if (!downMerged) return
    expect(downMerged.document.threeD?.layerRoles?.[headTopId]).toBeUndefined()
    expect(downMerged.document.threeD?.layerRoles?.[headBaseId]?.role).toBe('part')
    expect(downMerged.document.threeD?.layerRoles?.[eyesId]?.targetLayerId).toBe(headBaseId)
    expect(downMerged.document.threeD?.layerRoles?.[backHeadId]?.backSourceLayerId).toBe(headBaseId)

    // Removing headBaseId prunes dangling targetLayerId / backSourceLayerId on remaining roles
    const afterRemove = removeLayer(downMerged.document, headBaseId)
    expect(afterRemove.threeD?.layerRoles?.[eyesId]?.targetLayerId).toBeUndefined()
    expect(afterRemove.threeD?.layerRoles?.[backHeadId]?.backSourceLayerId).toBeUndefined()

    // group + mergeGroupInDocument preserves group's role and remaps references to merged child
    const grouped = groupLayersInDocument(doc, [headBaseId, headTopId])
    expect(grouped).not.toBeNull()
    if (!grouped) return
    const groupId = grouped.groupId
    const withGroupRoles = {
      ...grouped.document,
      threeD: {
        ...doc.threeD!,
        layerRoles: {
          [groupId]: { role: 'part' as const, generator: 'inflate' as const },
          [eyesId]: { role: 'surface-detail' as const, targetLayerId: groupId },
        },
      },
    }
    const groupMerged = mergeGroupInDocument(withGroupRoles, groupId)
    expect(groupMerged).not.toBeNull()
    if (!groupMerged) return
    const mergedChildId = groupMerged.nextActiveLayerId
    expect(groupMerged.document.threeD?.layerRoles?.[mergedChildId]?.role).toBe('part')
    expect(groupMerged.document.threeD?.layerRoles?.[eyesId]?.targetLayerId).toBe(mergedChildId)

    // mergeSelectedLayers remaps references pointing to secondary merged layer
    const selMerged = mergeSelectedLayers(doc, [headBaseId, headTopId])
    expect(selMerged).not.toBeNull()
    if (!selMerged) return
    expect(selMerged.document.threeD?.layerRoles?.[headBaseId]?.role).toBe('part')
    expect(selMerged.document.threeD?.layerRoles?.[eyesId]?.targetLayerId).toBe(headBaseId)
  })

  it('resolves solid background colors to non-zero indices on upper indexed8 layers so pixels remain opaque when Base is hidden', () => {
    const CREAM = '#f5e6c8'
    const snap = createEditorDocument(16, 16, 'Cream BG', undefined, 'indexed8', {
      kind: 'solid',
      color: CREAM,
    })
    expect(snap.document.palette.colors[0]).toBe(CREAM)
    expect(resolveColorIndex(snap.document, CREAM, 0)?.index).toBe(0)

    const upperRes = resolveColorIndex(snap.document, CREAM, 1)
    expect(upperRes).not.toBeNull()
    if (!upperRes) return
    expect(upperRes.index).toBeGreaterThanOrEqual(1)
    expect(upperRes.document.palette.colors[upperRes.index]).toBe(CREAM)

    const painted = paintSegment(
      { document: upperRes.document, activeLayerId: snap.activeLayerId },
      { x: 4, y: 12 },
      { x: 6, y: 12 },
      upperRes.index,
    )
    const upperCel = findCel(painted, snap.activeLayerId, painted.activeFrameId)!
    expect(immutableReadPaletteIndex(upperCel.buffer, 12 * 16 + 4)).toBe(upperRes.index)

    const baseHidden = setLayerVisibility(painted, painted.rootLayerIds[0]!, false)
    expect(pixelAt(compositeDocument(baseHidden), 16, 4, 12)).toEqual({
      r: 245,
      g: 230,
      b: 200,
      a: 255,
    })
    expect(pixelAt(compositeDocument(baseHidden), 16, 0, 0).a).toBe(0)
  })

  it('respects non-rectangular selection masks in flipWorkingBuffer and supports non-square and masked rotateWorkingBuffer90', () => {
    // 1. Masked flipWorkingBuffer only mirrors pixels inside the mask, leaving unselected corners intact
    const snap = createEditorDocument(8, 8, 'MaskedFlip')
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    // Paint (1,1) unselected corner with color 4, (2,2) selected left pixel with color 2
    w.writeByte(1 * 8 + 1, 4)
    w.writeByte(2 * 8 + 2, 2)
    // Symmetric L/ellipse mask inside [1..4, 1..4]: select (2,2), (3,2), (4,2) — NOT (1,1) or (4,1)!
    const mask = new Uint8Array(8 * 8)
    mask[2 * 8 + 2] = 1
    mask[2 * 8 + 3] = 1
    mask[2 * 8 + 4] = 1
    const region = { x: 1, y: 1, width: 4, height: 2 }

    flipWorkingBuffer(w, 8, 8, 'horizontal', snap.document.palette, region, mask)
    // Unselected (1,1) stays 4 (not overwritten by empty (4,1))
    expect(w.readByte(1 * 8 + 1)).toBe(4)
    expect(w.readByte(1 * 8 + 4)).toBe(0)
    // Selected (2,2) flips inside region to (3,2)? Wait: region x=1..4 -> x=2 maps to 1+(4-1-(2-1))=3; wait: let's check region x=1, width=4 -> indices 1,2,3,4 -> 2 flips to 3? Wait (1 + 4 - 1 - 1) = 3!
    expect(w.readByte(2 * 8 + 2)).toBe(0)
    expect(w.readByte(2 * 8 + 3)).toBe(2)

    // 2. Non-square 16x8 rotateWorkingBuffer90 clears perimeter pixels and rotates pixels within canvas bounds
    const nonSq = createEditorDocument(16, 8, 'NonSquareRot')
    const nonSqCel = findCel(nonSq.document, nonSq.activeLayerId, nonSq.document.activeFrameId)!
    const nsw = createWorkingFromImmutable(nonSqCel.buffer)
    // Far-left pixel (0, 3) outside centered 8x8 square AND pixel (5, 1) inside
    nsw.writeByte(3 * 16 + 0, 2)
    nsw.writeByte(1 * 16 + 5, 3)
    rotateWorkingBuffer90(nsw, 16, 8, nonSq.document.palette)
    // Far-left (0, 3) must be cleared (not left stale!)
    expect(nsw.readByte(3 * 16 + 0)).toBe(0)
    // (5, 1) around center (7.5, 3.5) -> nx = 7.5 - (1 - 3.5) = 10, ny = 3.5 + (5 - 7.5) = 1
    expect(nsw.readByte(1 * 16 + 10)).toBe(3)
    expect(nsw.readByte(1 * 16 + 5)).toBe(0)

    // 3. Selected masked rotateWorkingBuffer90 rotates only masked pixels inside selection bounds
    const selSnap = createEditorDocument(8, 8, 'MaskedRot')
    const selCel = findCel(selSnap.document, selSnap.activeLayerId, selSnap.document.activeFrameId)!
    const sw = createWorkingFromImmutable(selCel.buffer)
    sw.writeByte(2 * 8 + 2, 4) // unselected corner in bounding box
    sw.writeByte(2 * 8 + 3, 2) // selected top pixel inside diamond mask [2..4, 2..4]
    const diamond = new Uint8Array(8 * 8)
    diamond[2 * 8 + 3] = 1
    diamond[3 * 8 + 2] = 1
    diamond[3 * 8 + 3] = 1
    diamond[3 * 8 + 4] = 1
    diamond[4 * 8 + 3] = 1
    rotateWorkingBuffer90(
      sw,
      8,
      8,
      selSnap.document.palette,
      { x: 2, y: 2, width: 3, height: 3 },
      diamond,
    )
    expect(sw.readByte(2 * 8 + 2)).toBe(4) // unselected corner preserved
    expect(sw.readByte(2 * 8 + 3)).toBe(0) // old top moved
    expect(sw.readByte(3 * 8 + 4)).toBe(2) // rotated 90 CW to right tip of diamond
  })
})



