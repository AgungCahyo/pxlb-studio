import { describe, expect, it } from 'vitest'
import { addLayerAboveActive, createEditorDocument, groupLayersInDocument } from './model'
import {
  formatPointerCoordinateLabel,
  resolveActiveLayerName,
  resolveNextHistorySnapshot,
} from './state/useEditorHistory'
import { computeUpdatedRecentColors } from './state/useToolAndWorkspaceState'
import {
  collectGroupLeafLayerIds,
  computeNormalizedPointerPressure,
  computeRotationDeltaDeg,
  snapBucketGradientEndpoint,
} from './interaction/usePointerAndGestureController'
import {
  computeActiveTilesetTiles,
  computeHistogramBinsForLayer,
} from './components/workspace/SecondaryToolsModalStack'

describe('Wave 6 state, pointer controller, and secondary stack helpers', () => {
  it('resolves next history snapshots and formats status labels', () => {
    const snap = createEditorDocument(16, 16, 'Wave6')
    const baseLayerId = snap.activeLayerId
    const added = addLayerAboveActive(snap.document, baseLayerId, 'raster')

    expect(resolveNextHistorySnapshot(snap, added.document)).toEqual({
      document: added.document,
      activeLayerId: baseLayerId,
    })

    const explicitSnap = {
      document: added.document,
      activeLayerId: added.newLayerId,
    }
    expect(resolveNextHistorySnapshot(snap, explicitSnap)).toBe(explicitSnap)

    expect(formatPointerCoordinateLabel({ x: 4, y: 9 }, true)).toBe('4, 9')
    expect(formatPointerCoordinateLabel({ x: 4, y: 9 }, false)).toBe('—, —')
    expect(formatPointerCoordinateLabel(null, true)).toBe('—, —')

    expect(resolveActiveLayerName(added.document, added.newLayerId)).toBe(
      added.document.layers[added.newLayerId]!.name,
    )
    expect(resolveActiveLayerName(added.document, 'missing-layer')).toBe('none')
  })

  it('maintains deduplicated lowercase recent color list capped at limit', () => {
    const first = computeUpdatedRecentColors(['#000000', '#e5484d', '#3e63dd'], '#E5484D', 12)
    expect(first).toEqual(['#e5484d', '#000000', '#3e63dd'])

    const capped = computeUpdatedRecentColors(
      ['#111111', '#222222', '#333333'],
      '#ABCDEF',
      3,
    )
    expect(capped).toEqual(['#abcdef', '#111111', '#222222'])
  })

  it('normalizes pointer pressures, rotation deltas, gradient snaps, and group leaves', () => {
    expect(computeNormalizedPointerPressure('pen', 0.75)).toBe(0.75)
    expect(computeNormalizedPointerPressure('pen', 0)).toBe(0.5)
    expect(computeNormalizedPointerPressure('touch', 0.5)).toBe(1)
    expect(computeNormalizedPointerPressure('touch', 0.8)).toBe(0.8)
    expect(computeNormalizedPointerPressure('mouse', 0.5)).toBe(1)

    const wrapDelta = computeRotationDeltaDeg(Math.PI * 0.95, -Math.PI * 0.95)
    expect(Math.round(wrapDelta)).toBe(18)

    const snappedDiag = snapBucketGradientEndpoint({ x: 10, y: 10 }, { x: 20, y: 18 })
    expect(snappedDiag).toEqual({ x: 19, y: 19 })

    const base = createEditorDocument(16, 16, 'Groups')
    const l1 = addLayerAboveActive(base.document, base.activeLayerId, 'raster')
    const l2 = addLayerAboveActive(l1.document, l1.newLayerId, 'raster')
    const grouped = groupLayersInDocument(l2.document, [l1.newLayerId, l2.newLayerId], 'Folder')
    expect(grouped).not.toBeNull()

    expect(collectGroupLeafLayerIds(grouped!.document.layers, grouped!.groupId)).toEqual([
      l1.newLayerId,
      l2.newLayerId,
    ])
    expect(collectGroupLeafLayerIds(grouped!.document.layers, 'nonexistent')).toEqual([])
  })

  it('returns empty histogram bins and tileset tiles when panels are inactive', () => {
    const snap = createEditorDocument(16, 16, 'Idle')
    const bins = computeHistogramBinsForLayer(
      false,
      'levels',
      snap.document,
      snap.activeLayerId,
      16,
      16,
      'rgb',
      null,
    )
    expect(bins).toHaveLength(256)
    expect(bins.every((b) => b === 0)).toBe(true)

    const tiles = computeActiveTilesetTiles(
      false,
      snap.document.layers[snap.activeLayerId],
      snap.document,
      16,
      16,
    )
    expect(tiles).toEqual([])
  })
})
