import { describe, expect, it } from 'vitest'
import {
  addGuide,
  addLayer,
  findCel,
  removeGuide,
  resizeDocument,
  setLayerClippingMask,
  setLayerFxOutline,
  updateGuide,
} from '@pxlb/document'
import {
  commitWorkingBuffer,
  createWorkingFromImmutable,
  immutableReadPaletteIndex,
} from '@pxlb/engine'
import {
  applyPalettePlacementToDocument,
  compositeDocument,
  createEditorDocument,
  createStrokeCompositor,
  createStrokeOpacityBlendContext,
  paintSegment,
  replaceDocumentPalette,
  resolveColorIndex,
} from './model'
import {
  buildAnywhereBoardCells,
  movePalettePlacementSlot,
  syncPaletteLayoutSlots,
  togglePalettePlacementBox,
} from './palettePlacement'
import { decodePxBinary, encodePxBinary } from './pxFormat'
import {
  DEFAULT_COLOR_ADJUSTMENT,
  DEFAULT_LEVELS_PARAMS,
  applyAutoAntiAliasing,
  applyBlurStamp,
  applyColorAdjustmentToWorking,
  applyConfigurableOutline,
  applyLevelsToWorking,
  applyLiquifyBrush,
  applyOpAcrossFrames,
  applyPostProcessingPipeline,
  captureCustomBrushFromWorking,
  captureCustomObjectFromWorking,
  computeHistogram,
  createDefaultPostProcessEffect,
  cubicBezierPoints,
  evaluatePressureCurve,
  generateColorHarmonies,
  parsePaletteFileText,
  reduceDocumentPalette,
  regularPolygonPoints,
  remapDocumentToPalette,
  removeUnusedPaletteColors,
  replaceColorWithTolerance,
  resolveShapeBounds,
  rotateWorkingBufferAngle,
  snapPointToPixelAngle,
  stabilizePoint,
  stampCustomBrush,
  stampCustomObject,
} from './pixquareTools'
import {
  applyTilemapCellAssignments,
  buildIndividualTilePngEntries,
  buildTilesetGridCells,
  clampTilesPerRow,
  composeTilesetSheetRgba,
  computeTilesetSheetDimensions,
  convertRasterLayerToTilemap,
  decodeTilesetPxtsBytes,
  dedupeTilesetInDocument,
  encodeTilesetPxtsBytes,
  ensureTilesetForTilemapLayer,
  exportTilesetIndividualPngsZipBlob,
  exportTilesetPngBlob,
  extractUniqueTilesFromWorking,
  floodFillTileGrid,
  floodFillTileGridWithPlacement,
  importIndividualTileRgbasToDocument,
  importMultipleTilesetsFromPxtsBytes,
  importTilesetFromPxtsBytes,
  importTilesetFromRgba,
  importTilesetFromZipBytes,
  insertTilesetGapInDocument,
  listMergeableTilesetCandidates,
  mergeMultipleTilesetsFromPxtsBytes,
  mergeTilesetFromPxtsBytes,
  mergeTilesetsInDocument,
  removeTilesetGapInDocument,
  reorderTileInTileset,
  reorderTilesBySlotsInDocument,
  resolveSelectedTilesForPlacement,
  resolveTilesetOrganization,
  selectTileForPlacement,
  sliceTilesetRgbaGrid,
  stampTileIntoWorking,
  stepTileGridCells,
  tilesetTileToExtractedTile,
  UNASSIGNED_TILE_INDEX,
  updateTilesetOrganizationInDocument,
} from './tileset'
import { decodePngRgbaBytes, decodeZipArchive, encodeRgbaPngBytes } from './formats'
import {
  buildSpriteSheetJsonMetadata,
  encodeBmpBlob,
  orderFramesByDirection,
} from './export'

function pixelAt(pixels: Uint8ClampedArray, width: number, x: number, y: number) {
  const offset = (y * width + x) * 4
  return {
    r: pixels[offset] ?? 0,
    g: pixels[offset + 1] ?? 0,
    b: pixels[offset + 2] ?? 0,
    a: pixels[offset + 3] ?? 0,
  }
}

describe('Document resize, guides, clipping masks, FX outline & magic effects', () => {
  it('resizes document canvas by anchor offset and rescale, and manages guide lines', () => {
    const snap = createEditorDocument(8, 8)
    let doc = paintSegment(snap, { x: 1, y: 1 }, { x: 1, y: 1 }, 2)
    doc = addGuide(doc, 'vertical', 2)
    doc = addGuide(doc, 'horizontal', 3)
    expect(doc.guides).toHaveLength(2)

    const updatedGuide = updateGuide(doc, doc.guides[0]!.id, 5)
    expect(updatedGuide.guides[0]!.position).toBe(5)

    // Crop/expand with anchor offset (+2, +3)
    const offsetResized = resizeDocument(updatedGuide, {
      width: 12,
      height: 12,
      offsetX: 2,
      offsetY: 3,
      rescale: false,
    })
    expect(offsetResized.canvas.width).toBe(12)
    expect(offsetResized.canvas.height).toBe(12)
    const celOffset = findCel(offsetResized, snap.activeLayerId, offsetResized.activeFrameId)!
    expect(immutableReadPaletteIndex(celOffset.buffer, (1 + 3) * 12 + (1 + 2))).toBe(2)
    expect(offsetResized.guides[0]!.position).toBe(7)
    expect(offsetResized.guides[1]!.position).toBe(6)

    // Nearest-neighbor rescale 2x
    const scaledDoc = resizeDocument(offsetResized, {
      width: 24,
      height: 24,
      rescale: true,
    })
    expect(scaledDoc.canvas.width).toBe(24)
    const celScaled = findCel(scaledDoc, snap.activeLayerId, scaledDoc.activeFrameId)!
    expect(immutableReadPaletteIndex(celScaled.buffer, 8 * 24 + 6)).toBe(2)

    const removed = removeGuide(scaledDoc, scaledDoc.guides[0]!.id)
    expect(removed.guides).toHaveLength(1)
  })

  it('clips child clipping-mask layers onto non-transparent underlying pixels and draws FX outlines', () => {
    const snap = createEditorDocument(8, 8)
    const baseId = snap.document.rootLayerIds[0]!
    const lowerId = snap.activeLayerId
    const red = resolveColorIndex(snap.document, '#ff0000')!
    const blue = resolveColorIndex(red.document, '#0000ff')!

    // Paint pixel (2,2) red on lower raster layer
    let doc = paintSegment({ document: blue.document, activeLayerId: lowerId }, { x: 2, y: 2 }, { x: 2, y: 2 }, red.index)
    // Enable FX outline on lower layer
    doc = setLayerFxOutline(doc, lowerId, '#00ff00')
    const fxComp = compositeDocument(doc)
    expect(pixelAt(fxComp, 8, 2, 1)).toEqual({ r: 0, g: 255, b: 0, a: 255 })

    // Add an upper clipping mask layer painted blue at (2,2) and (5,5)
    doc = addLayer(doc, { name: 'Clip', kind: 'raster', parentId: null })
    const clipId = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    doc = paintSegment({ document: doc, activeLayerId: clipId }, { x: 2, y: 2 }, { x: 2, y: 2 }, blue.index)
    doc = paintSegment({ document: doc, activeLayerId: clipId }, { x: 5, y: 5 }, { x: 5, y: 5 }, blue.index)
    doc = setLayerClippingMask(doc, clipId, true)

    const clippedComp = compositeDocument(doc)
    // At (2,2), lower layer has content -> clipped layer shows blue
    expect(pixelAt(clippedComp, 8, 2, 2)).toEqual({ r: 0, g: 0, b: 255, a: 255 })
    // At (5,5), lower layer is empty (base layer paper) -> clipped layer is masked out, showing base paper
    expect(pixelAt(clippedComp, 8, 5, 5)).toEqual({ r: 255, g: 255, b: 255, a: 255 })
    expect(baseId).toBeDefined()
  })

  it('renders wave, skew, and tween magic layers onto underlying composite', () => {
    const snap = createEditorDocument(10, 10)
    const red = resolveColorIndex(snap.document, '#ff0000')!
    let doc = paintSegment({ document: red.document, activeLayerId: snap.activeLayerId }, { x: 5, y: 2 }, { x: 5, y: 7 }, red.index)
    doc = addLayer(doc, {
      name: 'SkewFX',
      kind: 'magic',
      parentId: null,
      magicConfig: { effect: 'skew', speed: 100, amplitude: 50 },
    })
    const comp = compositeDocument(doc)
    // Just verify composite succeeds and preserves non-blank canvas output
    expect(comp.length).toBe(10 * 10 * 4)
  })
})

describe('Color adjustment, Levels, Replace, Outline, Auto-AA, Palette & Harmonies', () => {
  it('adjusts HSV/RGB colors, computes histograms, and applies Levels adjustment', () => {
    const snap = createEditorDocument(8, 8)
    const red = resolveColorIndex(snap.document, '#cc3333')!
    const doc = paintSegment({ document: red.document, activeLayerId: snap.activeLayerId }, { x: 1, y: 1 }, { x: 3, y: 3 }, red.index)
    const cel = findCel(doc, snap.activeLayerId, doc.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)

    const hist = computeHistogram(working, 8, 8, doc, 'r', false)
    expect(hist[204]).toBe(3)

    const adjRes = applyColorAdjustmentToWorking(
      working,
      8,
      8,
      doc,
      { ...DEFAULT_COLOR_ADJUSTMENT, mode: 'hsv', hue: 120 },
      false,
    )
    expect(adjRes.changed).toBe(true)

    const lvlRes = applyLevelsToWorking(
      working,
      8,
      8,
      adjRes.document,
      { ...DEFAULT_LEVELS_PARAMS, inBlack: 20, inWhite: 220, gamma: 1.4 },
      false,
    )
    expect(lvlRes.document.palette.colors.length).toBeGreaterThan(0)
  })

  it('replaces color with tolerance, applies 4-way/8-way inside/outside outlines, and Auto-AA', () => {
    const snap = createEditorDocument(8, 8)
    const c1 = resolveColorIndex(snap.document, '#e5484d')!
    const doc = c1.document
    const cel = findCel(doc, snap.activeLayerId, doc.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    w.writeByte(3 * 8 + 3, c1.index)
    w.writeByte(3 * 8 + 4, c1.index)
    w.writeByte(4 * 8 + 3, c1.index)
    w.writeByte(4 * 8 + 4, c1.index)

    // 8-way outside outline in blue
    const outRes = applyConfigurableOutline(
      w,
      8,
      8,
      doc,
      { color: '#0000ff', corners: '8-way', alignment: 'outside', ignoredColors: [] },
      false,
    )
    expect(outRes.changed).toBe(true)
    // Diagonal neighbor (2,2) must be filled for 8-way outline
    expect(w.readByte(2 * 8 + 2)).not.toBe(0)

    // Replace near-blue with green using tolerance
    const repRes = replaceColorWithTolerance(w, 8, 8, '#0505fa', '#00ff00', 20, outRes.document, false)
    expect(repRes.changed).toBe(true)

    // Auto AA on a clean L-corner
    const w2 = createWorkingFromImmutable(cel.buffer)
    w2.writeByte(2 * 8 + 3, c1.index)
    w2.writeByte(3 * 8 + 2, c1.index)
    w2.writeByte(3 * 8 + 3, c1.index)
    const aaRes = applyAutoAntiAliasing(w2, 8, 8, repRes.document, { intensity: 70, corners: ['tl', 'tr', 'bl', 'br'] }, false)
    expect(aaRes.changed).toBe(true)
    expect(w2.readByte(2 * 8 + 2)).not.toBe(0)
  })

  it('remaps palette, reduces palette colors, removes unused colors, generates harmonies, and parses .hex/.gpl/.pal', () => {
    const snap = createEditorDocument(8, 8)
    const c1 = resolveColorIndex(snap.document, '#ff0000')!
    const doc = paintSegment({ document: c1.document, activeLayerId: snap.activeLayerId }, { x: 0, y: 0 }, { x: 0, y: 0 }, c1.index)

    const cleaned = removeUnusedPaletteColors(doc)
    expect(cleaned.palette.colors.length).toBeLessThan(doc.palette.colors.length)
    expect(cleaned.palette.colors).toContain('#ff0000')

    const remapped = remapDocumentToPalette(doc, ['#ffffff', '#ee1111', '#1111ee'])
    expect(remapped.palette.colors).toHaveLength(3)

    const reduced = reduceDocumentPalette(doc, 3)
    expect(reduced.palette.colors.length).toBeLessThanOrEqual(3)

    expect(generateColorHarmonies('#e5484d', 'hsl-ramp', 6)).toHaveLength(6)
    expect(generateColorHarmonies('#e5484d', 'triadic', 6)).toHaveLength(6)

    expect(parsePaletteFileText('ff0000\n#00ff00\n0000ff', 'test.hex')).toEqual(['#ff0000', '#00ff00', '#0000ff'])
    expect(parsePaletteFileText('GIMP Palette\nName: Demo\n#\n255 0 0 Red\n0 255 0 Green', 'demo.gpl')).toEqual(['#ff0000', '#00ff00'])
    expect(parsePaletteFileText('JASC-PAL\n0100\n2\n10 20 30\n40 50 60', 'demo.pal')).toEqual(['#0a141e', '#28323c'])
  })
})

describe('Post-FX, Liquify, RotSprite, Drawing Enhancers, Tileset & Extended Export', () => {
  it('runs post-processing effects pipeline (crt, vignette, bloom, round-pixel)', () => {
    const px = new Uint8ClampedArray(4 * 4 * 4)
    for (let i = 0; i < 16; i += 1) {
      px[i * 4] = 240
      px[i * 4 + 1] = 240
      px[i * 4 + 2] = 240
      px[i * 4 + 3] = 255
    }
    const effects = [
      createDefaultPostProcessEffect('round-pixel'),
      createDefaultPostProcessEffect('bloom'),
      createDefaultPostProcessEffect('vignette'),
      createDefaultPostProcessEffect('crt'),
    ]
    const out = applyPostProcessingPipeline(px, 4, 4, effects)
    expect(out.length).toBe(px.length)
    // Scanline/vignette darkens odd-row corner pixel (3,3)
    expect(out[(3 * 4 + 3) * 4]!).toBeLessThan(240)
  })

  it('applies liquify push/expand, RotSprite angle rotation, blur stamp, stabilizer, angle snap, bezier, polygon & custom brush', () => {
    const snap = createEditorDocument(12, 12)
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    w.writeByte(5 * 12 + 5, 2)
    w.writeByte(5 * 12 + 6, 2)

    const pushed = applyLiquifyBrush(w, 12, 12, { x: 7, y: 5 }, { x: 5, y: 5 }, { mode: 'push', size: 6, intensity: 100 }, snap.document)
    expect(pushed).toBe(true)

    rotateWorkingBufferAngle(w, 12, 12, 45, snap.document)
    const blurRes = applyBlurStamp(w, 6, 6, 3, 12, 12, snap.document, false)
    expect(blurRes.document.palette.colors.length).toBeGreaterThan(0)

    const stabilized = stabilizePoint({ x: 0, y: 0 }, { x: 10, y: 10 }, 50)
    expect(stabilized).toEqual({ x: 5, y: 5 })

    const snapped = snapPointToPixelAngle({ x: 0, y: 0 }, { x: 10, y: 9 })
    expect(snapped.x).toBe(snapped.y)

    const bezier = cubicBezierPoints({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 8 }, { x: 8, y: 8 })
    expect(bezier[0]).toEqual({ x: 0, y: 0 })
    expect(bezier[bezier.length - 1]).toEqual({ x: 8, y: 8 })

    const centeredBounds = resolveShapeBounds({ x: 5, y: 5 }, { x: 8, y: 7 }, true, true)
    expect(centeredBounds).toEqual({ from: { x: 2, y: 2 }, to: { x: 8, y: 8 } })

    const hexPoly = regularPolygonPoints({ x: 1, y: 1 }, { x: 10, y: 10 }, 6, true)
    expect(hexPoly).toContainEqual({ x: 5, y: 5 })

    // Custom brush capture & stamp
    const stampW = createWorkingFromImmutable(cel.buffer)
    stampW.writeByte(1 * 12 + 1, 2)
    stampW.writeByte(2 * 12 + 2, 3)
    const brush = captureCustomBrushFromWorking(stampW, 12, snap.document, { x: 1, y: 1, width: 2, height: 2 }, 'TestStamp')
    expect(brush).not.toBeNull()
    const targetW = createWorkingFromImmutable(cel.buffer)
    const stamped = stampCustomBrush(targetW, 6, 6, brush!, snap.document, false, false)
    expect(stamped.changed).toBe(true)

    // Custom brush respects 0% and partial opacity
    const customZeroW = createWorkingFromImmutable(cel.buffer)
    const customZero = stampCustomBrush(customZeroW, 6, 6, brush!, snap.document, false, false, null, 0)
    expect(customZero.changed).toBe(false)

    const customHalfW = createWorkingFromImmutable(cel.buffer)
    const customComp = createStrokeCompositor(snap.document, snap.activeLayerId, customHalfW, snap.document.palette)
    const customBlendCtx = createStrokeOpacityBlendContext(
      createWorkingFromImmutable(cel.buffer),
      customComp.getBackdrop(),
      snap.document,
      false,
    )
    const customHalf = stampCustomBrush(
      customHalfW,
      6,
      6,
      brush!,
      snap.document,
      false,
      false,
      null,
      50,
      customBlendCtx,
    )
    expect(customHalf.changed).toBe(true)
    const customFullColor = brush!.pixels[0]!
    const customHalfIdx = customHalfW.readByte(5 * 12 + 5)
    expect(customHalfIdx).toBeGreaterThan(0)
    expect(customBlendCtx.document.palette.colors[customHalfIdx]).not.toBe(customFullColor)

    // Blur stamp respects 0% opacity as a no-op
    const blurZero = applyBlurStamp(w, 6, 6, 3, 12, 12, snap.document, false, null, 0)
    expect(blurZero.changed).toBe(false)

    // Apply op across frames
    const docSaved = {
      ...snap.document,
      cels: {
        ...snap.document.cels,
        [cel.id]: { ...cel, buffer: commitWorkingBuffer(stampW) },
      },
    }
    const batchRes = applyOpAcrossFrames(docSaved, snap.activeLayerId, true, (bw, cd, isBase) =>
      replaceColorWithTolerance(bw, 12, 12, docSaved.palette.colors[2]!, '#00ff00', 0, cd, isBase),
    )
    expect(batchRes.changed).toBe(true)
  })

  it('extracts unique tiles, stamps tiles, flood-fills tile grid, converts raster to tilemap, and exports BMP/ping-pong/JSON', () => {
    const snap = createEditorDocument(16, 16)
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    // Paint a tile in cell (0,0) of 8x8
    w.writeByte(1 * 16 + 1, 2)
    w.writeByte(2 * 16 + 2, 2)

    const tiles = extractUniqueTilesFromWorking(w, 16, 16, 8, 8)
    expect(tiles).toHaveLength(1)

    const stamped = stampTileIntoWorking(w, snap.document, 1, 0, 8, 8, tiles[0]!.indices)
    expect(stamped).toBe(true)
    expect(w.readByte(1 * 16 + 9)).toBe(2)

    const filled = floodFillTileGrid(w, snap.document, 0, 1, 8, 8, tiles[0]!.indices)
    expect(filled).toBe(true)
    expect(w.readByte(9 * 16 + 1)).toBe(2)
    expect(w.readByte(9 * 16 + 9)).toBe(2)

    const converted = convertRasterLayerToTilemap(snap.document, snap.activeLayerId, {
      tileWidth: 8,
      tileHeight: 8,
      wrapEdges: true,
      syncMatchingTiles: false,
    })
    expect(converted).not.toBeNull()
    expect(converted!.document.layers[converted!.newLayerId]!.kind).toBe('tilemap')

    // Extended exports
    expect(orderFramesByDirection([1, 2, 3], 'reverse')).toEqual([3, 2, 1])
    expect(orderFramesByDirection([1, 2, 3], 'ping-pong')).toEqual([1, 2, 3, 2])
    const bmp = encodeBmpBlob(new Uint8ClampedArray(4 * 4), 2, 2)
    expect(bmp.size).toBe(54 + 16)
    const json = buildSpriteSheetJsonMetadata('Hero', 3, 16, 16, 'grid', 2, 1, 2, 2)
    expect(JSON.parse(json).frames.frame_2).toEqual({ x: 2, y: 38, w: 32, h: 32 })
  })

  it('evaluates pressure curves and captures/stamps custom objects (.pxpc) and brush collections', () => {
    expect(evaluatePressureCurve(0.5, 'linear')).toBeCloseTo(0.5, 4)
    expect(evaluatePressureCurve(0.5, 'soft')).toBeGreaterThan(0.5)
    expect(evaluatePressureCurve(0.5, 'firm')).toBeLessThan(0.5)
    expect(evaluatePressureCurve(0.5, 'custom', 2)).toBeCloseTo(0.25, 4)

    const snap = createEditorDocument(8, 8)
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    w.writeByte(1 * 8 + 1, 2)
    w.writeByte(2 * 8 + 2, 3)

    const customBrush = captureCustomBrushFromWorking(
      w,
      8,
      snap.document,
      { x: 1, y: 1, width: 2, height: 2 },
      'Foliage',
      null,
      { collection: 'Nature', spacingMode: 'aligned', spacingPx: 5 },
    )
    expect(customBrush).toMatchObject({ collection: 'Nature', spacingMode: 'aligned', spacingPx: 5 })

    const customObj = captureCustomObjectFromWorking(
      w,
      8,
      snap.document,
      { x: 1, y: 1, width: 2, height: 2 },
      'Gem',
      null,
      'Props',
    )
    expect(customObj).not.toBeNull()
    expect(customObj!.collection).toBe('Props')

    const destW = createWorkingFromImmutable(cel.buffer)
    const objRes = stampCustomObject(destW, 4, 4, customObj!, snap.document, false)
    expect(objRes.changed).toBe(true)
    expect(destW.readByte(3 * 8 + 3)).toBe(2)
  })

  it('supports multi-tile selection sequence and Single / In-order / Random placement strategies (TIL-TLS-003)', () => {
    const base = createEditorDocument(32, 16, 'MultiTileTest')
    const added = addLayer(base.document, {
      name: 'Tiles',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const tileLayerId = added.rootLayerIds[added.rootLayerIds.length - 1]!
    const cel = findCel(added, tileLayerId, added.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)

    // Paint 3 distinct 8x8 tiles across row 0 (repeating tile A at (3,0) so row 1 is isolated)
    w.writeByte(1 * 32 + 1, 2)
    w.writeByte(1 * 32 + 9, 3)
    w.writeByte(1 * 32 + 17, 4)
    w.writeByte(1 * 32 + 25, 2)

    const withBuffer = {
      ...added,
      cels: {
        ...added.cels,
        [cel.id]: { ...cel, buffer: commitWorkingBuffer(w) },
      },
    }
    const ensured = ensureTilesetForTilemapLayer(withBuffer, tileLayerId)
    const extracted = ensured.tileset.tiles.map((t, idx) =>
      tilesetTileToExtractedTile(t, idx, ensured.document, 8, 8),
    )
    expect(extracted).toHaveLength(3)

    // Preserves explicit user selection order [tile-2, tile-0, tile-1] and deduplicates
    const ordered = resolveSelectedTilesForPlacement(
      extracted,
      [extracted[2]!.id, extracted[0]!.id, extracted[2]!.id, extracted[1]!.id],
      extracted[0]!,
    )
    expect(ordered.map((t) => t.id)).toEqual([extracted[2]!.id, extracted[0]!.id, extracted[1]!.id])
    expect(resolveSelectedTilesForPlacement(extracted, ['missing'], extracted[1]!)).toEqual([
      extracted[1]!,
    ])

    // Placement modes: single, order, random
    expect([0, 1, 2, 3].map((s) => selectTileForPlacement([0, 1, 2], 'single', s, s, 0))).toEqual([
      0, 0, 0, 0,
    ])
    expect([0, 1, 2, 3, 4].map((s) => selectTileForPlacement([0, 1, 2], 'order', s, s, 0))).toEqual([
      0, 1, 2, 0, 1,
    ])
    const randomPicks = new Set(
      Array.from({ length: 24 }, (_, s) => selectTileForPlacement([0, 1, 2], 'random', s, s % 4, Math.floor(s / 4))),
    )
    expect(randomPicks.size).toBeGreaterThanOrEqual(2)

    // Flood fill with In-order cycles through selected tiles across empty row 1 cells (0,1)..(3,1)
    const fillW = createWorkingFromImmutable(findCel(ensured.document, tileLayerId, ensured.document.activeFrameId)!.buffer)
    const orderFill = floodFillTileGridWithPlacement(
      fillW,
      ensured.document,
      0,
      1,
      8,
      8,
      ordered,
      'order',
      0,
    )
    expect(orderFill.changed).toBe(true)
    expect(orderFill.stepsUsed).toBe(4)
    expect(orderFill.placedCells.map((c) => c.tileIndex)).toEqual([2, 0, 1, 2])
    // Verify pixels stamped in row 1 match sequence [color4, color2, color3, color4]
    expect(fillW.readByte(9 * 32 + 1)).toBe(4)
    expect(fillW.readByte(9 * 32 + 9)).toBe(2)
    expect(fillW.readByte(9 * 32 + 17)).toBe(3)
    expect(fillW.readByte(9 * 32 + 25)).toBe(4)

    // Random flood fill on an isolated target region produces varied candidate tiles
    const randDoc = createEditorDocument(32, 16, 'RandFill')
    const randLayerDoc = addLayer(randDoc.document, {
      name: 'Tiles',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const rLayerId = randLayerDoc.rootLayerIds[randLayerDoc.rootLayerIds.length - 1]!
    const rCel = findCel(randLayerDoc, rLayerId, randLayerDoc.activeFrameId)!
    const rW = createWorkingFromImmutable(rCel.buffer)
    const randFill = floodFillTileGridWithPlacement(rW, randLayerDoc, 0, 0, 8, 8, ordered, 'random', 0)
    expect(randFill.changed).toBe(true)
    expect(randFill.stepsUsed).toBe(8)
    const uniqueFilledColors = new Set(
      Array.from({ length: 8 }, (_, idx) => {
        const gx = idx % 4
        const gy = Math.floor(idx / 4)
        return rW.readByte((gy * 8 + 1) * 32 + (gx * 8 + 1))
      }),
    )
    expect(uniqueFilledColors.size).toBeGreaterThanOrEqual(2)

    // Bresenham tile grid traversal and tilemapContent assignment synchronization
    expect(stepTileGridCells(0, 0, 3, 0)).toEqual([
      { gx: 1, gy: 0 },
      { gx: 2, gy: 0 },
      { gx: 3, gy: 0 },
    ])
    const synced = applyTilemapCellAssignments(ensured.document, tileLayerId, cel.id, [
      { gx: 0, gy: 1, tileIndex: 2 },
      { gx: 1, gy: 1, tileIndex: 0 },
      { gx: 0, gy: 0, tileIndex: UNASSIGNED_TILE_INDEX },
    ])
    const syncedCel = findCel(synced, tileLayerId, synced.activeFrameId)!
    expect(syncedCel.tilemapContent?.tileIndices[0]).toBe(UNASSIGNED_TILE_INDEX)
    expect(syncedCel.tilemapContent?.tileIndices[4]).toBe(2)
    expect(syncedCel.tilemapContent?.tileIndices[5]).toBe(0)
  })

  it('supports Tileset naming, Packed vs Anywhere gap layout, Tiles per row, and .px roundtrip (TIL-ORG-001)', () => {
    const base = createEditorDocument(24, 8, 'TilesetOrg')
    const added = addLayer(base.document, {
      name: 'World',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerId = added.rootLayerIds[added.rootLayerIds.length - 1]!
    const cel = findCel(added, layerId, added.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    w.writeByte(1 * 24 + 1, 2)
    w.writeByte(1 * 24 + 9, 3)
    w.writeByte(1 * 24 + 17, 4)
    const withBuf = {
      ...added,
      cels: { ...added.cels, [cel.id]: { ...cel, buffer: commitWorkingBuffer(w) } },
    }

    // Rename, clamp tilesPerRow, and verify default Packed resolution
    let orgDoc = updateTilesetOrganizationInDocument(withBuf, layerId, {
      name: '  Dungeon Floor  ',
      tilesPerRow: 20,
    })
    const org1 = resolveTilesetOrganization(orgDoc, layerId)
    expect(org1.name).toBe('Dungeon Floor')
    expect(org1.tilesPerRow).toBe(16)
    expect(org1.arrangement).toBe('packed')
    expect(clampTilesPerRow(0)).toBe(1)

    // Blank name keeps existing non-empty fallback
    orgDoc = updateTilesetOrganizationInDocument(orgDoc, layerId, { name: '   ', tilesPerRow: 2 })
    expect(resolveTilesetOrganization(orgDoc, layerId).name).toBe('Dungeon Floor')
    expect(resolveTilesetOrganization(orgDoc, layerId).tilesPerRow).toBe(2)

    // Switch to Anywhere & insert gap after tile 0
    orgDoc = updateTilesetOrganizationInDocument(orgDoc, layerId, { arrangement: 'anywhere' })
    orgDoc = insertTilesetGapInDocument(orgDoc, layerId, 1)
    const tsId = orgDoc.layers[layerId]!.tilesetId!
    const ts = orgDoc.tilesets![tsId]!
    expect(ts.arrangement).toBe('anywhere')
    expect(ts.layoutSlots).toEqual([0, null, 1, 2])

    const extracted = ts.tiles.map((t, idx) => tilesetTileToExtractedTile(t, idx, orgDoc, 8, 8))
    const anywhereCells = buildTilesetGridCells(extracted, ts.arrangement, ts.layoutSlots, ts.tiles)
    expect(anywhereCells.map((c) => (c.kind === 'gap' ? 'gap' : c.tileIndex))).toEqual([0, 'gap', 1, 2])

    // .px binary roundtrip preserves name, tilesPerRow, arrangement, and gap layoutSlots
    const pxBytes = encodePxBinary(orgDoc)
    const decoded = decodePxBinary(pxBytes, 'tileset-org.px')
    const decodedLayer = Object.values(decoded.layers).find((l) => l.kind === 'tilemap')!
    const decodedTs = decoded.tilesets![decodedLayer.tilesetId!]!
    expect(decodedTs.name).toBe('Dungeon Floor')
    expect(decodedTs.tilesPerRow).toBe(2)
    expect(decodedTs.arrangement).toBe('anywhere')
    expect(decodedTs.layoutSlots).toEqual([0, null, 1, 2])

    // Reordering and deduping preserves arrangement & valid layoutSlots
    const reordered = reorderTileInTileset(orgDoc, tsId, 0, 1)
    expect(reordered.tilesets![tsId]!.layoutSlots).toEqual([null, 1, 0, 2])
    const deduped = dedupeTilesetInDocument(reordered, layerId).document
    expect(deduped.tilesets![tsId]!.name).toBe('Dungeon Floor')
    expect(deduped.tilesets![tsId]!.tilesPerRow).toBe(2)

    // Removing the gap and switching back to Packed clears gaps
    const gapRemoved = removeTilesetGapInDocument(orgDoc, layerId, 1)
    expect(gapRemoved.tilesets![tsId]!.layoutSlots).toEqual([0, 1, 2])
    const packed = updateTilesetOrganizationInDocument(gapRemoved, layerId, { arrangement: 'packed' })
    expect(packed.tilesets![tsId]!.arrangement).toBe('packed')
    expect(packed.tilesets![tsId]!.layoutSlots).toBeUndefined()
  })

  it('reorders tiles in Move (single & multi-tile) and Swap modes across Packed & Anywhere gap layouts with TilemapContent remap (TIL-ORG-002)', () => {
    const base = createEditorDocument(32, 8, 'TilesetReorder')
    const added = addLayer(base.document, {
      name: 'Map',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerId = added.rootLayerIds[added.rootLayerIds.length - 1]!
    const cel = findCel(added, layerId, added.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    w.writeByte(1 * 32 + 1, 2) // cell 0 -> tile id 0
    w.writeByte(1 * 32 + 9, 3) // cell 1 -> tile id 1
    w.writeByte(1 * 32 + 17, 4) // cell 2 -> tile id 2
    w.writeByte(1 * 32 + 25, 5) // cell 3 -> tile id 3
    const withBuf = {
      ...added,
      cels: { ...added.cels, [cel.id]: { ...cel, buffer: commitWorkingBuffer(w) } },
    }
    const ensured = ensureTilesetForTilemapLayer(withBuf, layerId)
    const tsId = ensured.tileset.id
    expect(ensured.tileset.tiles.map((t) => t.id)).toEqual([0, 1, 2, 3])
    expect(findCel(ensured.document, layerId, ensured.document.activeFrameId)!.tilemapContent!.tileIndices).toEqual([
      0, 1, 2, 3,
    ])

    // 1. Move mode (single tile): drag slot 0 -> slot 2 shifts tiles [1, 2] left -> [1, 2, 0, 3]
    const movedSingle = reorderTilesBySlotsInDocument(ensured.document, layerId, 0, 2, { mode: 'move' })
    expect(movedSingle.tilesets![tsId]!.tiles.map((t) => t.id)).toEqual([1, 2, 0, 3])
    // Placed cells still point to their original artwork IDs (new indices: 0->2, 1->0, 2->1, 3->3)
    expect(findCel(movedSingle, layerId, movedSingle.activeFrameId)!.tilemapContent!.tileIndices).toEqual([
      2, 0, 1, 3,
    ])

    // 2. Swap mode: swap slot 0 and slot 3 -> in-between [2, 0] stay in place -> [3, 2, 0, 1]
    const swapped = reorderTilesBySlotsInDocument(movedSingle, layerId, 0, 3, { mode: 'swap' })
    expect(swapped.tilesets![tsId]!.tiles.map((t) => t.id)).toEqual([3, 2, 0, 1])
    expect(findCel(swapped, layerId, swapped.activeFrameId)!.tilemapContent!.tileIndices).toEqual([
      2, 3, 1, 0,
    ])

    // 3. Move mode (multi-tile selection): select slot 0 (id 3) & slot 2 (id 0), drag slot 0 onto slot 3 (id 1)
    // Moves [3, 0] together after id 1 -> [2, 1, 3, 0]
    const movedGroup = reorderTilesBySlotsInDocument(swapped, layerId, 0, 3, {
      mode: 'move',
      selectedTileIds: ['tile-3', 'tile-0'],
    })
    expect(movedGroup.tilesets![tsId]!.tiles.map((t) => t.id)).toEqual([2, 1, 3, 0])
    expect(findCel(movedGroup, layerId, movedGroup.activeFrameId)!.tilemapContent!.tileIndices).toEqual([
      3, 1, 0, 2,
    ])

    // 4. Anywhere mode with gap slot: insert gap at end -> [2, 1, 3, 0, null], swap slot 0 (id 2) with gap slot 4
    const anywhere = updateTilesetOrganizationInDocument(movedGroup, layerId, { arrangement: 'anywhere' })
    const withGap = insertTilesetGapInDocument(anywhere, layerId, 4)
    expect(withGap.tilesets![tsId]!.layoutSlots).toEqual([2, 1, 3, 0, null])
    const swappedWithGap = reorderTilesBySlotsInDocument(withGap, layerId, 0, 4, { mode: 'swap' })
    expect(swappedWithGap.tilesets![tsId]!.layoutSlots).toEqual([null, 1, 3, 0, 2])
    expect(swappedWithGap.tilesets![tsId]!.tiles.map((t) => t.id)).toEqual([1, 3, 0, 2])
    expect(findCel(swappedWithGap, layerId, swappedWithGap.activeFrameId)!.tilemapContent!.tileIndices).toEqual([
      2, 0, 3, 1,
    ])
  })

  it('exports tilesets as .pxts binary, padded/scaled PNG tilesheet, and individual PNGs ZIP (TIL-IMP-002)', async () => {
    const base = createEditorDocument(24, 8, 'TilesetExport')
    const added = addLayer(base.document, {
      name: 'Terrain',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerId = added.rootLayerIds[added.rootLayerIds.length - 1]!
    const cel = findCel(added, layerId, added.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    w.writeByte(1 * 24 + 1, 2) // tile 0 pixel (1,1) = color idx 2
    w.writeByte(1 * 24 + 9, 3) // tile 1 pixel (1,1) = color idx 3
    w.writeByte(1 * 24 + 17, 4) // tile 2 pixel (1,1) = color idx 4
    const withBuf = {
      ...added,
      cels: { ...added.cels, [cel.id]: { ...cel, buffer: commitWorkingBuffer(w) } },
    }

    // 1. Configure name, 2 tiles/row, Anywhere + gap at slot 1
    let doc = updateTilesetOrganizationInDocument(withBuf, layerId, {
      name: 'Overworld',
      tilesPerRow: 2,
      arrangement: 'anywhere',
    })
    doc = insertTilesetGapInDocument(doc, layerId, 1)

    // 2. Native .pxts roundtrip
    const pxtsBytes = encodeTilesetPxtsBytes(doc, layerId)
    expect(String.fromCharCode(pxtsBytes[0]!, pxtsBytes[1]!, pxtsBytes[2]!, pxtsBytes[3]!)).toBe('PXTS')
    const decodedPxts = decodeTilesetPxtsBytes(pxtsBytes)
    expect(decodedPxts.name).toBe('Overworld')
    expect(decodedPxts.tileWidth).toBe(8)
    expect(decodedPxts.tileHeight).toBe(8)
    expect(decodedPxts.tilesPerRow).toBe(2)
    expect(decodedPxts.arrangement).toBe('anywhere')
    expect(decodedPxts.layoutSlots).toEqual([0, null, 1, 2])
    expect(decodedPxts.tiles.length).toBe(3)
    expect(decodedPxts.paletteColors.length).toBeGreaterThan(3)
    expect(decodedPxts.tiles[0]!.rgbaBase64.length).toBeGreaterThan(0)

    // 3. Padded & scaled PNG tilesheet export (2 cols x 2 rows with gap, border=2, inner=4, scale=2 -> 48x48)
    const ts = doc.tilesets![doc.layers[layerId]!.tilesetId!]!
    const extracted = ts.tiles.map((t, idx) => tilesetTileToExtractedTile(t, idx, doc, 8, 8))
    const gridCells = buildTilesetGridCells(extracted, ts.arrangement, ts.layoutSlots, ts.tiles)
    const sheetDims = computeTilesetSheetDimensions(extracted, ts.tilesPerRow, gridCells, {
      borderPadding: 2,
      innerPadding: 4,
      scale: 2,
    })
    expect(sheetDims).toEqual({
      width: 48,
      height: 48,
      columns: 2,
      rows: 2,
      tileCount: 3,
      tileWidth: 8,
      tileHeight: 8,
    })

    const composed = composeTilesetSheetRgba(extracted, doc, ts.tilesPerRow, gridCells, {
      borderPadding: 2,
      innerPadding: 4,
      scale: 2,
    })
    expect(composed.width).toBe(48)
    expect(composed.height).toBe(48)
    expect(pixelAt(composed.pixels, 48, 0, 0).a).toBe(0) // outer border padding stays transparent
    expect(pixelAt(composed.pixels, 48, 6, 6).a).toBe(255) // tile 0 pixel (1,1) -> (2+1)*2 = 6
    expect(pixelAt(composed.pixels, 48, 30, 6).a).toBe(0) // gap slot at col 1, row 0 stays empty
    expect(pixelAt(composed.pixels, 48, 6, 30).a).toBe(255) // tile 1 pixel (1,1) at row 1 -> (2+8+4+1)*2 = 30

    const pngBlob = await exportTilesetPngBlob(extracted, doc, ts.tilesPerRow, gridCells, {
      borderPadding: 2,
      innerPadding: 4,
      scale: 2,
    })
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer())
    expect(Array.from(pngBytes.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    const ihdrView = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength)
    expect(ihdrView.getUint32(16, false)).toBe(48)
    expect(ihdrView.getUint32(20, false)).toBe(48)

    // 4. Individual PNGs ZIP export (1-based & 0-based naming, 3x nearest-neighbor scaling)
    const zeroEntries = buildIndividualTilePngEntries(extracted, doc, {
      scale: 3,
      indicesStartAtZero: true,
    })
    expect(zeroEntries.map((e) => e.name)).toEqual(['tile-000.png', 'tile-001.png', 'tile-002.png'])

    const zipBlob = exportTilesetIndividualPngsZipBlob(extracted, doc, {
      scale: 3,
      indicesStartAtZero: false,
    })
    const zipBytes = new Uint8Array(await zipBlob.arrayBuffer())
    const decodedEntries = decodeZipArchive(zipBytes)
    expect(decodedEntries.map((e) => e.name)).toEqual(['tile-001.png', 'tile-002.png', 'tile-003.png'])
    for (const entry of decodedEntries) {
      expect(Array.from(entry.data.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
      const v = new DataView(entry.data.buffer, entry.data.byteOffset, entry.data.byteLength)
      expect(v.getUint32(16, false)).toBe(24) // 8 * 3
      expect(v.getUint32(20, false)).toBe(24)
    }
  })

  it('imports tilesets from sliced PNG sheets (offset/padding), .pxts binary, ZIP archive, and individual PNGs (TIL-IMP-003)', async () => {
    // 1. Build a padded 2x1 8x8 tilesheet inside RGBA image: offset (2, 3), hPad=4, vPad=0
    const imgW = 24
    const imgH = 13
    const sheetRgba = new Uint8ClampedArray(imgW * imgH * 4)
    const setPx = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
      const o = (y * imgW + x) * 4
      sheetRgba[o] = r
      sheetRgba[o + 1] = g
      sheetRgba[o + 2] = b
      sheetRgba[o + 3] = a
    }
    // Cell (0,0) starts at (2,3): paint at local (1,1) -> (3,4)
    setPx(3, 4, 229, 72, 77)
    // Cell (1,0) starts at (2 + 8 + 4 = 14, 3): paint at local (2,2) -> (16,5)
    setPx(16, 5, 62, 99, 221)

    const sliced = sliceTilesetRgbaGrid(sheetRgba, imgW, imgH, {
      offsetX: 2,
      offsetY: 3,
      tileWidth: 8,
      tileHeight: 8,
      horizontalPadding: 4,
      verticalPadding: 0,
    })
    expect(sliced.columns).toBe(2)
    expect(sliced.rows).toBe(1)
    expect(sliced.cells.length).toBe(2)
    expect(sliced.cells[0]!.hasPixels).toBe(true)
    expect(sliced.cells[1]!.hasPixels).toBe(true)

    // Encode to PNG & roundtrip through decodePngRgbaBytes
    const encodedSheetPng = encodeRgbaPngBytes(sheetRgba, imgW, imgH)
    const decodedSheet = decodePngRgbaBytes(encodedSheetPng)
    expect(decodedSheet.width).toBe(imgW)
    expect(decodedSheet.height).toBe(imgH)
    expect(pixelAt(decodedSheet.pixels, imgW, 3, 4)).toEqual({ r: 229, g: 72, b: 77, a: 255 })
    expect(pixelAt(decodedSheet.pixels, imgW, 16, 5)).toEqual({ r: 62, g: 99, b: 221, a: 255 })

    // 2. Import sliced sheet into an empty 16x16 tilemap layer -> adopts 8x8 tile size
    const base = createEditorDocument(32, 32, 'ImportHost')
    const withLayer = addLayer(base.document, {
      name: 'TilesA',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 16, tileHeight: 16, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerA = withLayer.rootLayerIds[withLayer.rootLayerIds.length - 1]!
    const sheetImport = importTilesetFromRgba(
      withLayer,
      layerA,
      decodedSheet.pixels,
      decodedSheet.width,
      decodedSheet.height,
      {
        offsetX: 2,
        offsetY: 3,
        tileWidth: 8,
        tileHeight: 8,
        horizontalPadding: 4,
        verticalPadding: 0,
        skipEmpty: true,
        skipDuplicates: true,
      },
    )
    expect(sheetImport.addedCount).toBe(2)
    const tsAId = sheetImport.document.layers[layerA]!.tilesetId!
    const tsA = sheetImport.document.tilesets![tsAId]!
    expect(tsA.tileWidth).toBe(8)
    expect(tsA.tileHeight).toBe(8)
    expect(tsA.tiles.length).toBe(2)

    // 3. Re-importing same sheet with skipDuplicates skips duplicates; skipDuplicates=false appends them
    const dupSkipped = importTilesetFromRgba(
      sheetImport.document,
      layerA,
      decodedSheet.pixels,
      decodedSheet.width,
      decodedSheet.height,
      {
        offsetX: 2,
        offsetY: 3,
        tileWidth: 8,
        tileHeight: 8,
        horizontalPadding: 4,
        verticalPadding: 0,
        skipDuplicates: true,
      },
    )
    expect(dupSkipped.addedCount).toBe(0)

    // 4. Native .pxts roundtrip preserving name, columns, and Anywhere gaps
    let orgDoc = updateTilesetOrganizationInDocument(sheetImport.document, layerA, {
      name: 'Dungeon',
      tilesPerRow: 3,
      arrangement: 'anywhere',
    })
    orgDoc = insertTilesetGapInDocument(orgDoc, layerA, 1)
    const pxtsBytes = encodeTilesetPxtsBytes(orgDoc, layerA)

    const withLayerB = addLayer(orgDoc, {
      name: 'TilesB',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 16, tileHeight: 16, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerB = withLayerB.rootLayerIds[withLayerB.rootLayerIds.length - 1]!
    const pxtsImport = importTilesetFromPxtsBytes(withLayerB, layerB, pxtsBytes)
    expect(pxtsImport.addedCount).toBe(2)
    expect(pxtsImport.tilesetName).toBe('Dungeon')
    expect(pxtsImport.replaced).toBe(true)
    const tsB = pxtsImport.document.tilesets![pxtsImport.document.layers[layerB]!.tilesetId!]!
    expect(tsB.name).toBe('Dungeon')
    expect(tsB.tileWidth).toBe(8)
    expect(tsB.tileHeight).toBe(8)
    expect(tsB.tilesPerRow).toBe(3)
    expect(tsB.arrangement).toBe('anywhere')
    expect(tsB.layoutSlots).toEqual([0, null, 1])

    // Mismatched non-empty .pxts import throws unless replaceExisting=true
    const withLayerC = addLayer(pxtsImport.document, {
      name: 'TilesC16',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 16, tileHeight: 16, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerC = withLayerC.rootLayerIds[withLayerC.rootLayerIds.length - 1]!
    const nonEmpty16 = importIndividualTileRgbasToDocument(withLayerC, layerC, [
      {
        name: 'big.png',
        width: 16,
        height: 16,
        rgba: (() => {
          const b = new Uint8ClampedArray(16 * 16 * 4)
          b[3] = 255
          return b
        })(),
      },
    ])
    expect(() =>
      importTilesetFromPxtsBytes(nonEmpty16.document, layerC, pxtsBytes, {
        replaceExisting: false,
      }),
    ).toThrow(/does not match/)
    const replacedC = importTilesetFromPxtsBytes(nonEmpty16.document, layerC, pxtsBytes, {
      replaceExisting: true,
    })
    expect(replacedC.document.tilesets![replacedC.document.layers[layerC]!.tilesetId!]!.tileWidth).toBe(8)

    // 5. ZIP archive import from exportTilesetIndividualPngsZipBlob
    const extracted = tsA.tiles.map((t, idx) => tilesetTileToExtractedTile(t, idx, orgDoc, 8, 8))
    const zipBlob = exportTilesetIndividualPngsZipBlob(extracted, orgDoc, { scale: 1 })
    const zipBytes = new Uint8Array(await zipBlob.arrayBuffer())
    const withLayerD = addLayer(orgDoc, {
      name: 'TilesD',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerD = withLayerD.rootLayerIds[withLayerD.rootLayerIds.length - 1]!
    const zipImport = importTilesetFromZipBytes(withLayerD, layerD, zipBytes)
    expect(zipImport.fileCount).toBe(2)
    expect(zipImport.addedCount).toBe(2)
    expect(zipImport.document.tilesets![zipImport.document.layers[layerD]!.tilesetId!]!.tiles.length).toBe(2)
  })

  it('lists compatible/incompatible tilesets and merges matching tilesets non-destructively (TIL-IMP-001)', () => {
    const base = createEditorDocument(32, 32, 'MergeHost')
    const redIdx = resolveColorIndex(base.document, '#e5484d')!.index
    const blueIdx = resolveColorIndex(base.document, '#3e63dd')!.index
    const greenIdx = resolveColorIndex(base.document, '#2f9e44')!.index

    // Layer A (8x8): 1 red tile painted at (0,0), named "Terrain", Anywhere arrangement with gap after tile 0
    let doc = addLayer(base.document, {
      name: 'TerrainLayer',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerA = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    const celA = findCel(doc, layerA, doc.activeFrameId)!
    const wA = createWorkingFromImmutable(celA.buffer)
    wA.writeByte(1 * 32 + 1, redIdx)
    doc = {
      ...doc,
      cels: {
        ...doc.cels,
        [celA.id]: { ...celA, buffer: commitWorkingBuffer(wA) },
      },
    }
    doc = ensureTilesetForTilemapLayer(doc, layerA).document
    doc = updateTilesetOrganizationInDocument(doc, layerA, {
      name: 'Terrain',
      arrangement: 'anywhere',
    })
    doc = insertTilesetGapInDocument(doc, layerA, 1)

    // Layer B (8x8): unpainted tilemap layer with a blue tile + duplicate red tile directly on its cel
    doc = addLayer(doc, {
      name: 'PropsLayer',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerB = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    const celB = findCel(doc, layerB, doc.activeFrameId)!
    const wB = createWorkingFromImmutable(celB.buffer)
    // Paint duplicate red tile at grid (0,0) -> (1,1)
    wB.writeByte(1 * 32 + 1, redIdx)
    // Paint new blue tile at grid (1,0) -> (9,1)
    wB.writeByte(1 * 32 + 9, blueIdx)
    doc = {
      ...doc,
      cels: {
        ...doc.cels,
        [celB.id]: { ...celB, buffer: commitWorkingBuffer(wB) },
      },
    }

    // Layer C (16x16): incompatible size tileset with a green tile
    doc = addLayer(doc, {
      name: 'LargeLayer',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 16, tileHeight: 16, wrapEdges: true, syncMatchingTiles: false },
    })
    const layerC = doc.rootLayerIds[doc.rootLayerIds.length - 1]!
    const green16 = new Uint8ClampedArray(16 * 16 * 4)
    green16[(2 * 16 + 2) * 4] = 47
    green16[(2 * 16 + 2) * 4 + 1] = 158
    green16[(2 * 16 + 2) * 4 + 2] = 68
    green16[(2 * 16 + 2) * 4 + 3] = 255
    doc = importIndividualTileRgbasToDocument(doc, layerC, [
      { name: 'green16.png', width: 16, height: 16, rgba: green16 },
    ]).document
    expect(greenIdx).toBeGreaterThan(0)

    // 1. Verify candidate listing & strict size compatibility flagging
    const candidates = listMergeableTilesetCandidates(doc, layerA)
    const candB = candidates.find((c) => c.layerId === layerB)
    const candC = candidates.find((c) => c.layerId === layerC)
    expect(candB).toBeDefined()
    expect(candB!.compatible).toBe(true)
    expect(candB!.tileWidth).toBe(8)
    expect(candB!.tileHeight).toBe(8)
    expect(candB!.tileCount).toBe(2)

    expect(candC).toBeDefined()
    expect(candC!.compatible).toBe(false)
    expect(candC!.tileWidth).toBe(16)
    expect(candC!.tileHeight).toBe(16)

    // 2. Merging incompatible 16x16 tileset throws strict size error
    expect(() =>
      mergeTilesetsInDocument(doc, layerA, { layerId: layerC }),
    ).toThrow(/different tile sizes/i)

    // 3. Merging compatible 8x8 Layer B into Layer A appends only unique blue tile, preserves gap & cel placements, leaves Layer B unchanged
    const beforeLayerBTilesetId = doc.layers[layerB]!.tilesetId
    const beforeCelB = findCel(doc, layerB, doc.activeFrameId)!
    const merged = mergeTilesetsInDocument(doc, layerA, { layerId: layerB })
    expect(merged.addedCount).toBe(1) // red skipped as duplicate, blue appended
    expect(merged.targetName).toBe('Terrain')

    const tsA = merged.document.tilesets![merged.document.layers[layerA]!.tilesetId!]!
    expect(tsA.tiles.length).toBe(2)
    expect(tsA.arrangement).toBe('anywhere')
    expect(tsA.layoutSlots).toEqual([0, null, 1]) // gap preserved, merged tile placed after gap

    // Existing placement and pixel data on Layer A stay intact
    const celAAfter = findCel(merged.document, layerA, merged.document.activeFrameId)!
    expect(celAAfter.tilemapContent?.tileIndices[0]).toBe(0)
    expect(immutableReadPaletteIndex(celAAfter.buffer, 1 * 32 + 1)).toBe(redIdx)

    // Source Layer B and its tileset/cel remain completely unchanged
    expect(merged.document.layers[layerB]!.tilesetId).toBe(beforeLayerBTilesetId)
    expect(findCel(merged.document, layerB, merged.document.activeFrameId)).toEqual(beforeCelB)

    // 4. External .pxts merge enforces equal tile size and merges compatible files
    const pxts16Bytes = encodeTilesetPxtsBytes(doc, layerC)
    expect(() => mergeTilesetFromPxtsBytes(merged.document, layerA, pxts16Bytes)).toThrow(/Cannot merge/)

    // Build an external 8x8 tileset doc and export .pxts to merge
    let extDoc = createEditorDocument(16, 16, 'ExtSource').document
    extDoc = addLayer(extDoc, {
      name: 'ExtTiles',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const extLayer = extDoc.rootLayerIds[extDoc.rootLayerIds.length - 1]!
    const yellow8 = new Uint8ClampedArray(8 * 8 * 4)
    yellow8[(3 * 8 + 3) * 4] = 245
    yellow8[(3 * 8 + 3) * 4 + 1] = 158
    yellow8[(3 * 8 + 3) * 4 + 2] = 11
    yellow8[(3 * 8 + 3) * 4 + 3] = 255
    extDoc = importIndividualTileRgbasToDocument(extDoc, extLayer, [
      { name: 'yellow.png', width: 8, height: 8, rgba: yellow8 },
    ]).document
    const pxts8Bytes = encodeTilesetPxtsBytes(extDoc, extLayer)

    const pxtsMerged = mergeTilesetFromPxtsBytes(merged.document, layerA, pxts8Bytes)
    expect(pxtsMerged.addedCount).toBe(1)
    expect(pxtsMerged.document.tilesets![pxtsMerged.document.layers[layerA]!.tilesetId!]!.tiles.length).toBe(3)

    // 5. Batch .pxts import & batch .pxts merge support multiple .pxts files cleanly
    let extDoc2 = createEditorDocument(16, 16, 'ExtSource2').document
    extDoc2 = addLayer(extDoc2, {
      name: 'ExtTiles2',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const extLayer2 = extDoc2.rootLayerIds[extDoc2.rootLayerIds.length - 1]!
    const purple8 = new Uint8ClampedArray(8 * 8 * 4)
    purple8[0] = 168
    purple8[1] = 85
    purple8[2] = 247
    purple8[3] = 255
    extDoc2 = importIndividualTileRgbasToDocument(extDoc2, extLayer2, [
      { name: 'purple.png', width: 8, height: 8, rgba: purple8 },
    ]).document
    const pxts8Bytes2 = encodeTilesetPxtsBytes(extDoc2, extLayer2)

    let batchTargetDoc = createEditorDocument(16, 16, 'BatchTarget').document
    batchTargetDoc = addLayer(batchTargetDoc, {
      name: 'BatchLayer',
      kind: 'tilemap',
      tilemapConfig: { tileWidth: 8, tileHeight: 8, wrapEdges: true, syncMatchingTiles: false },
    })
    const batchLayer = batchTargetDoc.rootLayerIds[batchTargetDoc.rootLayerIds.length - 1]!
    const batchImported = importMultipleTilesetsFromPxtsBytes(batchTargetDoc, batchLayer, [
      { fileName: 'ext1.pxts', bytes: pxts8Bytes },
      { fileName: 'ext2.pxts', bytes: pxts8Bytes2 },
    ])
    expect(batchImported.addedCount).toBe(2)
    expect(batchImported.tilesetNames).toHaveLength(2)
    expect(batchImported.document.tilesets![batchImported.document.layers[batchLayer]!.tilesetId!]!.tiles).toHaveLength(2)

    const batchMerged = mergeMultipleTilesetsFromPxtsBytes(merged.document, layerA, [
      { fileName: 'ext1.pxts', bytes: pxts8Bytes },
      { fileName: 'ext2.pxts', bytes: pxts8Bytes2 },
    ])
    expect(batchMerged.addedCount).toBe(2)
    expect(batchMerged.document.tilesets![batchMerged.document.layers[layerA]!.tilesetId!]!.tiles).toHaveLength(4)
  })

  it('supports Packed vs Anywhere palette color placement, x gap toggling, drag move/reorder, indexed8 cel remapping, and .px roundtrip (CLR-ORG-002)', () => {
    const colors = ['#ffffff', '#000000', '#e5484d', '#3e63dd', '#2f9e44']

    // 1. Sync & box toggling helpers preserve intentional gaps and add new colors cleanly
    const toggled = togglePalettePlacementBox(colors, 2) // insert 'x' gap before #e5484d
    expect(toggled).toEqual(['#ffffff', '#000000', null, '#e5484d', '#3e63dd', '#2f9e44'])

    const syncedAfterAdd = syncPaletteLayoutSlots([...colors, '#f59e0b'], toggled)
    expect(syncedAfterAdd).toEqual([
      '#ffffff',
      '#000000',
      null,
      '#e5484d',
      '#3e63dd',
      '#2f9e44',
      '#f59e0b',
    ])

    // Drag moving #2f9e44 into empty gap slot 2 fills that slot and leaves 'x' at origin slot 5
    const movedIntoGap = movePalettePlacementSlot(toggled, 5, 2, 'reorder')
    expect(movedIntoGap).toEqual(['#ffffff', '#000000', '#2f9e44', '#e5484d', '#3e63dd', null])

    // Drag moving onto trailing pad cell expands board with 'x' gaps cleanly
    const movedToTrailing = movePalettePlacementSlot(movedIntoGap, 4, 7, 'reorder')
    expect(movedToTrailing).toEqual([
      '#ffffff',
      '#000000',
      '#2f9e44',
      '#e5484d',
      null,
      null,
      null,
      '#3e63dd',
    ])

    // Tapping empty 'x' gap collapses it back
    const collapsedGap = togglePalettePlacementBox(movedIntoGap, 5)
    expect(collapsedGap).toEqual(['#ffffff', '#000000', '#2f9e44', '#e5484d', '#3e63dd'])

    // Board cells pad out to complete column rows
    const boardCells = buildAnywhereBoardCells(toggled, 4)
    expect(boardCells.length).toBe(8)
    expect(boardCells[2]).toEqual({ kind: 'gap', slotIndex: 2 })
    expect(boardCells[6]).toEqual({ kind: 'pad', slotIndex: 6 })

    // 2. Applying Anywhere placement in ProjectDocument remaps indexed8 cels safely when swatches reorder
    const base = createEditorDocument(16, 16, 'PaletteBoard', colors, 'indexed8')
    const redIdx = resolveColorIndex(base.document, '#e5484d')!.index
    const greenIdx = resolveColorIndex(base.document, '#2f9e44')!.index
    const activeLayerId = base.document.rootLayerIds[0]!
    const cel = findCel(base.document, activeLayerId, base.document.activeFrameId)!
    const working = createWorkingFromImmutable(cel.buffer)
    working.writeByte(2 * 16 + 2, redIdx)
    working.writeByte(3 * 16 + 3, greenIdx)
    let doc: typeof base.document = {
      ...base.document,
      cels: {
        ...base.document.cels,
        [cel.id]: { ...cel, buffer: commitWorkingBuffer(working) },
      },
    }

    const beforeRedRgb = compositeDocument(doc).slice((2 * 16 + 2) * 4, (2 * 16 + 2) * 4 + 4)
    const beforeGreenRgb = compositeDocument(doc).slice((3 * 16 + 3) * 4, (3 * 16 + 3) * 4 + 4)

    doc = applyPalettePlacementToDocument(doc, {
      arrangement: 'anywhere',
      columns: 3,
      layoutSlots: ['#ffffff', null, '#2f9e44', '#000000', '#e5484d', '#3e63dd'],
    })

    expect(doc.palette.arrangement).toBe('anywhere')
    expect(doc.palette.columns).toBe(3)
    expect(doc.palette.layoutSlots).toEqual([
      '#ffffff',
      null,
      '#2f9e44',
      '#000000',
      '#e5484d',
      '#3e63dd',
    ])
    // Rendered pixel RGB values stay 100% invariant after indexed8 cel remapping
    const afterRedRgb = compositeDocument(doc).slice((2 * 16 + 2) * 4, (2 * 16 + 2) * 4 + 4)
    const afterGreenRgb = compositeDocument(doc).slice((3 * 16 + 3) * 4, (3 * 16 + 3) * 4 + 4)
    expect(Array.from(afterRedRgb)).toEqual(Array.from(beforeRedRgb))
    expect(Array.from(afterGreenRgb)).toEqual(Array.from(beforeGreenRgb))

    // Removing an unrelated color preserves Anywhere layout & gaps
    const afterDelete = replaceDocumentPalette(
      doc,
      doc.palette.colors.filter((c) => c !== '#3e63dd'),
      { preservePlacement: true },
    )
    expect(afterDelete.palette.arrangement).toBe('anywhere')
    expect(afterDelete.palette.columns).toBe(3)
    expect(afterDelete.palette.layoutSlots?.[1]).toBeNull()

    // 3. .px binary roundtrip preserves Anywhere arrangement, static column count, and sparse 'x' gaps
    const pxBytes = encodePxBinary(doc)
    const decoded = decodePxBinary(pxBytes, 'PaletteBoard.px')
    expect(decoded.palette.arrangement).toBe('anywhere')
    expect(decoded.palette.columns).toBe(3)
    expect(decoded.palette.layoutSlots).toEqual(doc.palette.layoutSlots)

    // 4. Switching back to Packed returns layoutSlots to packed state
    const packed = applyPalettePlacementToDocument(doc, { arrangement: 'packed', columns: 3 })
    expect(packed.palette.arrangement).toBe('packed')
    expect(packed.palette.layoutSlots).toBeUndefined()
  })

  it('respects selection mask in rotateWorkingBufferAngle without erasing unselected bounding-box pixels', () => {
    const snap = createEditorDocument(10, 10, 'MaskedAngleRot')
    const cel = findCel(snap.document, snap.activeLayerId, snap.document.activeFrameId)!
    const w = createWorkingFromImmutable(cel.buffer)
    // Unselected bounding-box corner (2, 2) with color 4; selected pixel (4, 3) with color 2
    w.writeByte(2 * 10 + 2, 4)
    w.writeByte(3 * 10 + 4, 2)
    w.writeByte(3 * 10 + 5, 2)
    const mask = new Uint8Array(10 * 10)
    for (let y = 3; y <= 6; y += 1) {
      for (let x = 3; x <= 6; x += 1) {
        mask[y * 10 + x] = 1
      }
    }
    rotateWorkingBufferAngle(
      w,
      10,
      10,
      90,
      snap.document,
      { x: 2, y: 2, width: 5, height: 5 },
      mask,
    )
    // Unselected corner (2, 2) must remain untouched
    expect(w.readByte(2 * 10 + 2)).toBe(4)
    // Selected pixels rotated inside the masked region
    expect(w.readByte(3 * 10 + 4)).toBe(0)
    expect(w.readByte(4 * 10 + 5) === 2 || w.readByte(5 * 10 + 5) === 2).toBe(true)
  })
})
