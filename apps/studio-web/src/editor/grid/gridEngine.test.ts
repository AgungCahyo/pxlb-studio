import { describe, expect, it } from 'vitest'
import { DEFAULT_GRID_CONFIG, normalizeGridConfig, type GridConfig } from '@pxlb/document'
import {
  canvasToGridCell,
  canvasToGridLocal,
  computeLocalVisibleBounds,
  computeVisibleDocumentBounds,
  getGridCellPolygon,
  gridCellToCanvasCenter,
  gridLocalToCanvas,
} from './gridGeometry'
import { gridConfigFromLegacy, switchGridType, toLegacyGridSnapshot } from './gridConfig'
import { drawUnifiedGridOverlay } from './gridRenderer'
import { snapPointToUnifiedGrid } from './gridSnapping'
import {
  createPerspectivePreset,
  movePerspectiveHorizon,
  movePerspectiveVanishingPoint,
  normalizePerspectiveGuides,
  snapPointToPixelGrid,
} from './perspectiveGuides'
import { encodeIndexedPngBytes } from '../formats'
import { commitHistory, createHistory, undoHistory, updateHistoryDocumentSilently } from '../history'
import { compositeDocument, createEditorDocument, snapPointToActiveGuides } from '../model'
import { deserializeDocument, serializeDocument } from '../persistence'
import { computePixelGridLinePositions } from '../render'

function makeMockCanvasCtx() {
  const ops: { name: string }[] = []
  const ctx = {
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    save: () => ops.push({ name: 'save' }),
    restore: () => ops.push({ name: 'restore' }),
    beginPath: () => ops.push({ name: 'beginPath' }),
    clip: () => ops.push({ name: 'clip' }),
    translate: () => ops.push({ name: 'translate' }),
    rotate: () => ops.push({ name: 'rotate' }),
    rect: () => ops.push({ name: 'rect' }),
    fillRect: () => ops.push({ name: 'fillRect' }),
    moveTo: () => ops.push({ name: 'moveTo' }),
    lineTo: () => ops.push({ name: 'lineTo' }),
    closePath: () => ops.push({ name: 'closePath' }),
    arc: () => ops.push({ name: 'arc' }),
    stroke: () => ops.push({ name: 'stroke' }),
    fill: () => ops.push({ name: 'fill' }),
    setLineDash: () => ops.push({ name: 'setLineDash' }),
  } as unknown as CanvasRenderingContext2D
  return { ctx, ops }
}

describe('Unified Grid Geometry & Coordinate Conversion', () => {
  it('round-trips canvas <-> local coordinates with origin, offset, and rotation', () => {
    const cfg = normalizeGridConfig({
      type: 'custom',
      originX: 32,
      originY: 48,
      offsetX: 5,
      offsetY: -7,
      rotationDeg: 35,
    })
    const pt = { x: 117.5, y: 84.25 }
    const local = canvasToGridLocal(pt, cfg)
    const back = gridLocalToCanvas(local, cfg)
    expect(back.x).toBeCloseTo(pt.x, 6)
    expect(back.y).toBeCloseTo(pt.y, 6)
  })

  it('converts Square & Custom grid cells accurately including spacing gutters', () => {
    const sq = normalizeGridConfig({ type: 'square', cellWidth: 16, cellHeight: 8 })
    expect(canvasToGridCell({ x: 16, y: 8 }, sq)).toEqual({ col: 1, row: 1 })
    expect(gridCellToCanvasCenter({ col: 1, row: 1 }, sq)).toEqual({ x: 24, y: 12 })

    const custom = normalizeGridConfig({
      type: 'custom',
      cellWidth: 10,
      cellHeight: 12,
      spacingX: 2,
      spacingY: 4,
      originX: 4,
      originY: 6,
    })
    // Cell (2, 1) starts at x = 4 + 2*(10+2) = 28, y = 6 + 1*(12+4) = 22
    expect(canvasToGridCell({ x: 29, y: 23 }, custom)).toEqual({ col: 2, row: 1 })
    expect(gridCellToCanvasCenter({ col: 2, row: 1 }, custom)).toEqual({ x: 33, y: 28 })
  })

  it('converts Isometric 2:1 and custom ratio cells symmetrically round-trip', () => {
    const iso21 = normalizeGridConfig({
      type: 'isometric',
      cellWidth: 32,
      isoRatio: 2,
      originX: 64,
      originY: 16,
    })
    for (const cell of [
      { col: 0, row: 0 },
      { col: 2, row: -1 },
      { col: -3, row: 4 },
    ]) {
      const center = gridCellToCanvasCenter(cell, iso21)
      expect(canvasToGridCell(center, iso21)).toEqual(cell)
      const poly = getGridCellPolygon(cell, iso21)
      expect(poly).toHaveLength(4)
    }

    const isoCustom = normalizeGridConfig({ type: 'isometric', cellWidth: 30, isoRatio: 1.5 })
    const center = gridCellToCanvasCenter({ col: 1, row: 2 }, isoCustom)
    expect(canvasToGridCell(center, isoCustom)).toEqual({ col: 1, row: 2 })
  })

  it('converts Hexagonal pointy-top and flat-top cells symmetrically round-trip', () => {
    for (const hexOrientation of ['pointy-top', 'flat-top'] as const) {
      const hexCfg = normalizeGridConfig({
        type: 'hexagonal',
        cellWidth: 20,
        hexOrientation,
        originX: 50,
        originY: 40,
        rotationDeg: 15,
      })
      for (const cell of [
        { col: 0, row: 0 },
        { col: 1, row: -1 },
        { col: -2, row: 3 },
      ]) {
        const center = gridCellToCanvasCenter(cell, hexCfg)
        expect(canvasToGridCell(center, hexCfg)).toEqual(cell)
        expect(getGridCellPolygon(cell, hexCfg)).toHaveLength(6)
      }
    }
  })

  it('converts Diamond & Dot cells round-trip', () => {
    const diamond = normalizeGridConfig({ type: 'diamond', cellWidth: 24, cellHeight: 24 })
    const center = gridCellToCanvasCenter({ col: -1, row: 2 }, diamond)
    expect(canvasToGridCell(center, diamond)).toEqual({ col: -1, row: 2 })

    const dot = normalizeGridConfig({ type: 'dot', spacingX: 12, spacingY: 10, offsetX: 3 })
    const dotPt = gridCellToCanvasCenter({ col: 4, row: 3 }, dot)
    expect(dotPt).toEqual({ x: 51, y: 30 })
    expect(canvasToGridCell({ x: 52, y: 29 }, dot)).toEqual({ col: 4, row: 3 })
  })

  it('converts Triangular upward and downward cell centers cleanly round-trip', () => {
    for (const triangleOrientation of ['up', 'down'] as const) {
      const tri = normalizeGridConfig({
        type: 'triangular',
        cellWidth: 24,
        cellHeight: 20,
        triangleOrientation,
      })
      for (let row = 0; row <= 2; row += 1) {
        for (let col = -1; col <= 3; col += 1) {
          const center = gridCellToCanvasCenter({ col, row }, tri)
          expect(canvasToGridCell(center, tri)).toEqual({ col, row })
          expect(getGridCellPolygon({ col, row }, tri)).toHaveLength(3)
        }
      }
    }
  })
})

describe('Unified Grid Snapping & Non-interference', () => {
  it('respects snapEnabled: false as a strict no-op even when guides snap is enabled', () => {
    const disabledGrid = normalizeGridConfig({
      type: 'isometric',
      visible: true,
      snapEnabled: false,
      cellWidth: 16,
    })
    const direct = snapPointToUnifiedGrid({ x: 15.2, y: 7.4 }, disabledGrid)
    expect(direct.snapped).toBe(false)
    expect(direct.point).toEqual({ x: 15.2, y: 7.4 })

    const classic = snapPointToActiveGuides(
      { x: 15, y: 7 },
      {
        snapEnabled: true,
        guides: [],
        gridConfig: disabledGrid,
        canvasHeight: 64,
      },
    )
    expect(classic).toEqual({ x: 15, y: 7 })
  })

  it('snaps to intersections, centers, and dots according to snapTarget & snapStrength', () => {
    const sqIntersection = normalizeGridConfig({
      type: 'square',
      snapEnabled: true,
      snapTarget: 'intersections',
      cellWidth: 16,
      cellHeight: 16,
      originX: 4,
      originY: 4,
    })
    const resInt = snapPointToUnifiedGrid({ x: 20.5, y: 19.2 }, sqIntersection, { threshold: 6 })
    expect(resInt.snapped).toBe(true)
    expect(resInt.targetKind).toBe('intersections')
    expect(resInt.point).toEqual({ x: 20, y: 20 })

    const sqCenter = normalizeGridConfig({
      type: 'square',
      snapEnabled: true,
      snapTarget: 'centers',
      cellWidth: 16,
      cellHeight: 16,
    })
    const resCenter = snapPointToUnifiedGrid({ x: 25, y: 7 }, sqCenter, { threshold: 6 })
    expect(resCenter.snapped).toBe(true)
    expect(resCenter.targetKind).toBe('centers')
    expect(resCenter.point).toEqual({ x: 24, y: 8 })

    const halfStrength = normalizeGridConfig({
      ...sqIntersection,
      snapStrength: 50,
    })
    const pulled = snapPointToUnifiedGrid({ x: 22, y: 20 }, halfStrength, { threshold: 8 })
    expect(pulled.snapped).toBe(true)
    expect(pulled.point.x).toBeCloseTo(21, 5)

    const dotGrid = normalizeGridConfig({
      type: 'dot',
      snapEnabled: true,
      spacingX: 10,
      spacingY: 10,
    })
    const resDot = snapPointToUnifiedGrid({ x: 31.2, y: 19.1 }, dotGrid, { threshold: 4 })
    expect(resDot.snapped).toBe(true)
    expect(resDot.targetKind).toBe('dots')
    expect(resDot.point).toEqual({ x: 30, y: 20 })
  })

  it('snaps isometric, hexagonal, and triangular targets cleanly', () => {
    const iso = normalizeGridConfig({
      type: 'isometric',
      snapEnabled: true,
      snapTarget: 'intersections',
      cellWidth: 32,
      isoRatio: 2,
    })
    const isoSnap = snapPointToUnifiedGrid({ x: 16.5, y: 7.5 }, iso, {
      threshold: 6,
      roundToPixel: true,
    })
    expect(isoSnap.snapped).toBe(true)
    expect(isoSnap.point).toEqual({ x: 16, y: 8 })

    const hex = normalizeGridConfig({
      type: 'hexagonal',
      snapEnabled: true,
      snapTarget: 'centers',
      cellWidth: 20,
    })
    const hexTarget = gridCellToCanvasCenter({ col: 1, row: 0 }, hex)
    const hexSnap = snapPointToUnifiedGrid(
      { x: hexTarget.x + 2, y: hexTarget.y - 1.5 },
      hex,
      { threshold: 8 },
    )
    expect(hexSnap.snapped).toBe(true)
    expect(hexSnap.point.x).toBeCloseTo(hexTarget.x, 5)
    expect(hexSnap.point.y).toBeCloseTo(hexTarget.y, 5)

    const tri = normalizeGridConfig({
      type: 'triangular',
      snapEnabled: true,
      snapTarget: 'centers',
      cellWidth: 24,
      cellHeight: 20,
    })
    const triTarget = gridCellToCanvasCenter({ col: 1, row: 1 }, tri)
    const triSnap = snapPointToUnifiedGrid(
      { x: triTarget.x - 1, y: triTarget.y + 1 },
      tri,
      { threshold: 8 },
    )
    expect(triSnap.snapped).toBe(true)
    expect(triSnap.point.x).toBeCloseTo(triTarget.x, 5)
  })
})

describe('Viewport Culling, Large Canvas Performance & Non-Destructive Export', () => {
  it('computes accurate visible document bounds under zoom, pan, and rotation', () => {
    const fitBounds = computeVisibleDocumentBounds({
      viewportWidth: 800,
      viewportHeight: 600,
      canvasLeft: 100,
      canvasTop: 50,
      canvasWidth: 512,
      canvasHeight: 512,
      docWidth: 128,
      docHeight: 128,
      zoom: 4,
    })
    expect(fitBounds).toBeNull()

    const zoomedBounds = computeVisibleDocumentBounds({
      viewportWidth: 800,
      viewportHeight: 600,
      canvasLeft: -1200,
      canvasTop: -1000,
      canvasWidth: 8192,
      canvasHeight: 8192,
      docWidth: 2048,
      docHeight: 2048,
      zoom: 4,
      padDocPx: 16,
    })
    expect(zoomedBounds).not.toBeNull()
    expect(zoomedBounds!.minX).toBeGreaterThanOrEqual(280)
    expect(zoomedBounds!.maxX).toBeLessThanOrEqual(520)

    const rotatedLocal = computeLocalVisibleBounds(
      { minX: 0, minY: 0, maxX: 64, maxY: 64 },
      normalizeGridConfig({ type: 'custom', rotationDeg: 45 }),
    )
    expect(rotatedLocal.maxX - rotatedLocal.minX).toBeGreaterThan(80)
  })

  it('bounds draw primitives cleanly on a 2048x2048 canvas for all 7 grid types', () => {
    const start = performance.now()
    const types = [
      'square',
      'isometric',
      'hexagonal',
      'diamond',
      'dot',
      'triangular',
      'custom',
    ] as const
    for (const type of types) {
      const { ctx } = makeMockCanvasCtx()
      const cfg: GridConfig = normalizeGridConfig({
        type,
        visible: true,
        cellWidth: 8,
        cellHeight: 8,
        spacingX: type === 'dot' ? 8 : 2,
        spacingY: type === 'dot' ? 8 : 2,
      })
      const stats = drawUnifiedGridOverlay(ctx, cfg, {
        docWidth: 2048,
        docHeight: 2048,
        zoom: 1,
        visibleBounds: { minX: 0, minY: 0, maxX: 512, maxY: 512 },
      })
      expect(stats.rendered).toBe(true)
      expect(stats.primitives).toBeGreaterThan(0)
      expect(stats.primitives).toBeLessThan(6000)
    }
    const elapsedMs = performance.now() - start
    expect(elapsedMs).toBeLessThan(200)
  })

  it('skips rendering completely when hidden, zero-opacity, or culled off-canvas', () => {
    const { ctx, ops } = makeMockCanvasCtx()
    expect(
      drawUnifiedGridOverlay(ctx, DEFAULT_GRID_CONFIG, { docWidth: 64, docHeight: 64, zoom: 4 })
        .rendered,
    ).toBe(false)
    expect(
      drawUnifiedGridOverlay(
        ctx,
        normalizeGridConfig({ visible: true, opacity: 0 }),
        { docWidth: 64, docHeight: 64, zoom: 4 },
      ).rendered,
    ).toBe(false)
    expect(
      drawUnifiedGridOverlay(
        ctx,
        normalizeGridConfig({ visible: true }),
        {
          docWidth: 64,
          docHeight: 64,
          zoom: 4,
          visibleBounds: { minX: 80, minY: 80, maxX: 120, maxY: 120 },
        },
      ).rendered,
    ).toBe(false)
    expect(ops).toHaveLength(0)
  })

  it('never alters composited pixel output or exported PNG bytes when visible grids are active', () => {
    const baseSnap = createEditorDocument(32, 32, 'NonDestructiveExport')
    const basePixels = compositeDocument(baseSnap.document, baseSnap.document.activeFrameId, {
      forExport: true,
    })
    const basePng = encodeIndexedPngBytes(basePixels, 32, 32, baseSnap.document.palette.colors)

    const withGridDoc = {
      ...baseSnap.document,
      grid: normalizeGridConfig({
        type: 'isometric',
        visible: true,
        snapEnabled: true,
        cellWidth: 16,
        color: '#a855f7',
        opacity: 80,
      }),
    }
    const gridPixels = compositeDocument(withGridDoc, withGridDoc.activeFrameId, {
      forExport: true,
    })
    const gridPng = encodeIndexedPngBytes(gridPixels, 32, 32, withGridDoc.palette.colors)

    expect(Array.from(gridPixels)).toEqual(Array.from(basePixels))
    expect(Array.from(gridPng)).toEqual(Array.from(basePng))
  })
})

describe('Persistence, Legacy Compatibility & Silent Undo/Redo History', () => {
  it('persists doc.grid through JSON serialization while opening legacy projects cleanly', () => {
    const base = createEditorDocument(32, 32, 'GridPersist')
    const jsonWithoutGrid = serializeDocument(base.document)
    const parsedLegacy = deserializeDocument(jsonWithoutGrid)
    expect(parsedLegacy).not.toBeNull()
    expect(parsedLegacy!.grid).toBeUndefined()

    const hexGrid = normalizeGridConfig({
      type: 'hexagonal',
      visible: true,
      snapEnabled: true,
      cellWidth: 24,
      hexOrientation: 'flat-top',
      originX: 12,
      originY: 8,
    })
    const withGrid = { ...base.document, grid: hexGrid }
    const reparsed = deserializeDocument(serializeDocument(withGrid))
    expect(reparsed).not.toBeNull()
    expect(reparsed!.grid).toEqual(hexGrid)
  })

  it('bridges legacy customGrid / isometricGrid adapters and switches grid types safely', () => {
    const fromIso = gridConfigFromLegacy(
      { enabled: false, width: 8, height: 8, offsetX: 0, offsetY: 0 },
      { enabled: true, size: 20, color: '#a855f7' },
    )
    expect(fromIso.type).toBe('isometric')
    expect(fromIso.visible).toBe(true)
    expect(fromIso.cellWidth).toBe(20)
    expect(toLegacyGridSnapshot(fromIso).isometricGrid).toEqual({
      enabled: true,
      size: 20,
      color: '#a855f7',
    })

    const switched = switchGridType(DEFAULT_GRID_CONFIG, 'dot')
    expect(switched.type).toBe('dot')
    expect(switched.spacingX).toBeGreaterThanOrEqual(4)
  })

  it('updates grid config silently without polluting undo/redo stacks', () => {
    const init = createEditorDocument(16, 16, 'HistoryTest')
    let hist = createHistory(init)
    const editedDoc = {
      ...init.document,
      meta: { ...init.document.meta, title: 'Step 1' },
    }
    hist = commitHistory(hist, { document: editedDoc, activeLayerId: init.activeLayerId }, 'Edit')
    expect(hist.past).toHaveLength(1)

    const triGrid = normalizeGridConfig({ type: 'triangular', visible: true, cellWidth: 16 })
    hist = updateHistoryDocumentSilently(hist, (doc) => ({ ...doc, grid: triGrid }))
    expect(hist.past).toHaveLength(1)
    expect(hist.present.document.grid).toEqual(triGrid)

    const undone = undoHistory(hist)
    expect(undone.present.document.meta.title).toBe('HistoryTest')
  })
})

describe('Perspective Presets, Pixel Snap & Fractional Pixel Grid Alignment', () => {
  it('builds 1-point, 2-point, 3-point, and custom perspective presets accurately', () => {
    const p1 = createPerspectivePreset('1-point', 64, 32)
    expect(p1.mode).toBe('1-point')
    expect(p1.horizonY).toBe(16)
    expect(p1.showHorizon).toBe(true)
    expect(p1.points).toEqual([{ id: 'vp-1', x: 32, y: 16 }])

    const p2 = createPerspectivePreset('2-point', 64, 32)
    expect(p2.mode).toBe('2-point')
    expect(p2.points).toEqual([
      { id: 'vp-1', x: 0, y: 16 },
      { id: 'vp-2', x: 64, y: 16 },
    ])

    const p3 = createPerspectivePreset('3-point', 64, 32)
    expect(p3.mode).toBe('3-point')
    expect(p3.points).toHaveLength(3)
    expect(p3.points[0]!.y).toBe(16)
    expect(p3.points[1]!.y).toBe(16)
    expect(p3.points[2]!.y).toBe(40)

    const pCustom = createPerspectivePreset('custom', 64, 32)
    expect(pCustom.mode).toBe('custom')
    expect(pCustom.showHorizon).toBe(false)
    expect(pCustom.points).toHaveLength(2)
  })

  it('moves perspective horizon and vanishing points while respecting horizon lock rules', () => {
    const p3 = createPerspectivePreset('3-point', 64, 32)
    const movedHorizon = movePerspectiveHorizon(p3, 12.25, 32)
    expect(movedHorizon.horizonY).toBe(12.5)
    expect(movedHorizon.points[0]!.y).toBe(12.5)
    expect(movedHorizon.points[1]!.y).toBe(12.5)
    expect(movedHorizon.points[2]!.y).toBe(40)

    const movedVp1 = movePerspectiveVanishingPoint(movedHorizon, 'vp-1', 10.4, 20.6, 64, 32)
    expect(movedVp1.horizonY).toBe(20.5)
    expect(movedVp1.points[0]).toEqual({ id: 'vp-1', x: 10.5, y: 20.5 })
    expect(movedVp1.points[1]!.y).toBe(20.5)
    expect(movedVp1.points[2]!.y).toBe(40)

    const movedVp3 = movePerspectiveVanishingPoint(movedVp1, 'vp-3', 30, 50, 64, 32)
    expect(movedVp3.horizonY).toBe(20.5)
    expect(movedVp3.points[2]).toEqual({ id: 'vp-3', x: 30, y: 50 })

    const normalized = normalizePerspectiveGuides(
      { enabled: true, mode: '2-point', lineCount: 99, color: '', points: [{ id: 'a', x: 10, y: 5 }, { id: 'b', x: 50, y: 25 }], horizonY: 18 },
      64,
      32,
    )
    expect(normalized.lineCount).toBe(36)
    expect(normalized.points.every((p) => p.y === 18)).toBe(true)
  })

  it('snaps sub-pixel coordinates when pixelSnap is enabled and snaps to perspective horizonY', () => {
    expect(snapPointToPixelGrid({ x: 12.49, y: 7.51 })).toEqual({ x: 12, y: 8 })

    const pixelSnapped = snapPointToActiveGuides(
      { x: 14.7, y: 9.2 },
      {
        snapEnabled: false,
        guides: [],
        pixelSnap: true,
        canvasHeight: 64,
      },
    )
    expect(pixelSnapped).toEqual({ x: 15, y: 9 })

    const horizonSnapped = snapPointToActiveGuides(
      { x: 20, y: 17.2 },
      {
        snapEnabled: false,
        guides: [],
        perspectiveGuides: {
          enabled: true,
          snapEnabled: true,
          lineCount: 12,
          horizonY: 16,
          showHorizon: true,
          points: [{ x: 32, y: 16 }],
        },
        canvasHeight: 64,
        threshold: 2,
      },
    )
    expect(horizonSnapped).toEqual({ x: 20, y: 16 })

    // Unified grid snap takes precedence over pixelSnap rounding when active
    const isoGrid = normalizeGridConfig({
      type: 'custom',
      snapEnabled: true,
      snapTarget: 'centers',
      cellWidth: 10,
      cellHeight: 10,
    })
    const gridWins = snapPointToActiveGuides(
      { x: 5.2, y: 5.2 },
      {
        snapEnabled: false,
        guides: [],
        gridConfig: isoGrid,
        pixelSnap: true,
        canvasHeight: 64,
        gridSnapThreshold: 4,
      },
    )
    expect(gridWins).toEqual({ x: 5, y: 5 })
  })

  it('computes monotonically aligned 1x1 pixel grid lines at fractional zoom without drift', () => {
    const lines = computePixelGridLinePositions(16, 123, 0, 16)
    expect(lines).toHaveLength(15)
    expect(lines[0]).toBe(Math.round((1 * 123) / 16) + 0.5)
    expect(lines[14]).toBe(Math.round((15 * 123) / 16) + 0.5)
    for (let i = 1; i < lines.length; i += 1) {
      expect(lines[i]!).toBeGreaterThan(lines[i - 1]!)
      expect((lines[i]! - 0.5) % 1).toBe(0)
    }
  })
})

describe('StrokeCompositor Optimization Parity & Snap Accuracy', () => {
  it('matches compositeDocument byte-for-byte across bottom/middle/top layers and blend modes', async () => {
    const { addLayer, findCel } = await import('@pxlb/document')
    const {
      createStrokeCompositor,
      materializeCelForCanvasEdit,
      syncLinkedCelBuffer,
    } = await import('../model')
    const { commitWorkingBuffer } = await import('@pxlb/engine')

    let doc = createEditorDocument(32, 32, 'CompParity').document
    doc = addLayer(doc, { name: 'L2', kind: 'raster', parentId: null, blend: 'multiply', opacity: 80 })
    doc = addLayer(doc, { name: 'L3', kind: 'raster', parentId: null, blend: 'screen', opacity: 60 })
    doc = addLayer(doc, { name: 'L4', kind: 'raster', parentId: null, blend: 'normal', opacity: 90 })

    const layerIds = doc.rootLayerIds
    // Paint something onto top layers so above-layer compositing is non-trivial
    for (let li = 1; li < layerIds.length; li += 1) {
      const lid = layerIds[li]!
      const cel = findCel(doc, lid, doc.activeFrameId)!
      const { working, preservedOffCanvas } = materializeCelForCanvasEdit(doc, cel)
      for (let y = li * 2; y < 12 + li * 2; y += 1) {
        for (let x = li * 3; x < 12 + li * 3; x += 1) {
          working.writeByte(y * 32 + x, Math.min(doc.palette.colors.length - 1, li + 1))
        }
      }
      doc = syncLinkedCelBuffer(doc, cel.id, commitWorkingBuffer(working), {
        offsetX: 0,
        offsetY: 0,
        offCanvasPixels: preservedOffCanvas,
      })
    }

    // Edit bottom layer incrementally with StrokeCompositor
    const bottomId = layerIds[0]!
    const bottomCel = findCel(doc, bottomId, doc.activeFrameId)!
    const { working, preservedOffCanvas } = materializeCelForCanvasEdit(doc, bottomCel)
    const compositor = createStrokeCompositor(doc, bottomId, working, doc.palette, {
      offsetX: 0,
      offsetY: 0,
      offCanvasPixels: preservedOffCanvas,
    })

    // First frame
    working.writeByte(4 * 32 + 5, 2)
    working.writeByte(4 * 32 + 6, 2)
    const preview1 = compositor.renderPreview()
    const expectedDoc1 = syncLinkedCelBuffer(doc, bottomCel.id, commitWorkingBuffer(working), {
      offsetX: 0,
      offsetY: 0,
      offCanvasPixels: preservedOffCanvas,
    })
    expect(Array.from(preview1)).toEqual(
      Array.from(compositeDocument(expectedDoc1, expectedDoc1.activeFrameId)),
    )

    // Subsequent frame mutating subset of pixels + reverting one pixel
    working.writeByte(4 * 32 + 5, 1)
    working.writeByte(18 * 32 + 20, 3)
    const preview2 = compositor.renderPreview()
    const expectedDoc2 = syncLinkedCelBuffer(doc, bottomCel.id, commitWorkingBuffer(working), {
      offsetX: 0,
      offsetY: 0,
      offCanvasPixels: preservedOffCanvas,
    })
    expect(Array.from(preview2)).toEqual(
      Array.from(compositeDocument(expectedDoc2, expectedDoc2.activeFrameId)),
    )
  })

  it('snaps edge, intersection, center, and dot targets accurately for geometric tools', () => {
    const sqEdge = normalizeGridConfig({
      type: 'square',
      snapEnabled: true,
      snapTarget: 'edges',
      cellWidth: 16,
      cellHeight: 16,
    })
    const resEdge = snapPointToUnifiedGrid({ x: 14.5, y: 7 }, sqEdge, { threshold: 4 })
    expect(resEdge.snapped).toBe(true)
    expect(resEdge.targetKind).toBe('edges')
    expect(resEdge.point).toEqual({ x: 16, y: 7 })

    const triEdge = normalizeGridConfig({
      type: 'triangular',
      snapEnabled: true,
      snapTarget: 'edges',
      cellWidth: 24,
      cellHeight: 20,
    })
    const resTri = snapPointToUnifiedGrid({ x: 12, y: 19 }, triEdge, { threshold: 4 })
    expect(resTri.snapped).toBe(true)
    expect(resTri.targetKind).toBe('edges')
    expect(resTri.point.y).toBeCloseTo(20, 5)
  })
})


