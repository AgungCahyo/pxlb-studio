import { describe, expect, it } from 'vitest'
import {
  applyTilemapCellEditsInDocument,
  createEmptyTilemapData,
  getTilemapCellFromLayer,
  setDocumentTilemap,
} from '@pxlb/document'
import {
  MAX_HISTORY_STEPS,
  canRedo,
  canUndo,
  commitHistory,
  createHistory,
  redoHistory,
  resolveHistoryContext,
  undoHistory,
} from './history'
import { compositeDocument, createEditorDocument, paintSegment } from './model'
import { deserializeDocument, serializeDocument } from './persistence'
import {
  createTilesetFromRgbaSource,
  resliceTilesetInDocument,
  updateTileDefinitionInTileset,
} from './tilemap/tilemapEngine'
import { enableVolumetricModeOnDocument, noteClassicCanvasEdit } from './volumetric/faceCanvasBridge'

describe('M2.0 editor history', () => {
  it('restores pixel state on undo and reapplies it on redo', () => {
    const initial = createEditorDocument(8, 8)
    const history = createHistory(initial)
    const painted = paintSegment(initial, { x: 1, y: 1 }, { x: 1, y: 1 }, 2)
    const committed = commitHistory(history, { ...initial, document: painted }, 'Brush stroke')

    expect(canUndo(committed)).toBe(true)
    expect(canRedo(committed)).toBe(false)

    const undone = undoHistory(committed)
    expect(undone.present.document).toBe(initial.document)
    expect(canRedo(undone)).toBe(true)

    const redone = redoHistory(undone)
    expect(redone.present.document).toBe(painted)
    expect(canUndo(redone)).toBe(true)
  })

  it('clears redo after a new action and bounds the undo stack', () => {
    let history = createHistory(createEditorDocument(8, 8))
    for (let step = 0; step < MAX_HISTORY_STEPS + 5; step += 1) {
      const next = paintSegment(
        history.present,
        { x: step % 8, y: 0 },
        { x: step % 8, y: 0 },
        1,
      )
      history = commitHistory(history, { ...history.present, document: next }, 'Brush stroke')
    }
    expect(history.past).toHaveLength(MAX_HISTORY_STEPS)

    const undone = undoHistory(history)
    const branched = commitHistory(undone, history.present, 'Brush stroke')
    expect(canRedo(branched)).toBe(false)
  })

  it('resolves editing context from workspace mode without treating panel collapse as a context change', () => {
    expect(resolveHistoryContext('2d', false)).toBe('2d')
    expect(resolveHistoryContext('tilemap', false)).toBe('tilemap')
    expect(resolveHistoryContext('tileset', true)).toBe('tilemap')
    expect(resolveHistoryContext('3d', true)).toBe('3d')
    expect(resolveHistoryContext('3d', false)).toBe('2d')
  })

  it('isolates undo/redo across Classic 2D, Tileset/Tilemap, and 3D while preserving ProjectDocument consistency', () => {
    const initial = createEditorDocument(8, 8, 'Untitled', undefined, 'indexed8', {
      kind: 'transparent',
    })
    let history = createHistory(initial)

    // 1. Classic 2D stroke at (1, 1)
    const twoD1 = paintSegment(history.present, { x: 1, y: 1 }, { x: 1, y: 1 }, 2)
    history = commitHistory(history, { ...history.present, document: twoD1 }, '2D Stroke A', '2d')

    // 2. Switch to Tilemap: create tileset, reslice, edit tile property, paint map cell (2, 1)
    const sheet = new Uint8ClampedArray(8 * 4 * 4)
    for (let i = 0; i < 8 * 4; i += 1) {
      const x = i % 8
      sheet[i * 4] = x < 4 ? 220 : 20
      sheet[i * 4 + 1] = x < 4 ? 40 : 200
      sheet[i * 4 + 2] = 40
      sheet[i * 4 + 3] = 255
    }
    const createdTs = createTilesetFromRgbaSource(history.present.document, {
      name: 'Terrain',
      sourceName: 'terrain.png',
      rgba: sheet,
      width: 8,
      height: 4,
      slicing: { tileWidth: 4, tileHeight: 4, skipEmpty: true },
    })
    const emptyMap = createEmptyTilemapData({
      columns: 4,
      rows: 4,
      tileWidth: 4,
      tileHeight: 4,
      activeTilesetId: createdTs.tileset.id,
    })
    const withMap = setDocumentTilemap(createdTs.document, emptyMap)
    history = commitHistory(history, { ...history.present, document: withMap }, 'Create tileset', 'tilemap')

    const resliced = resliceTilesetInDocument(history.present.document, createdTs.tileset.id, {
      tileWidth: 4,
      tileHeight: 4,
      offsetX: 0,
      offsetY: 0,
      spacingX: 0,
      spacingY: 0,
      skipEmpty: true,
    })
    history = commitHistory(history, { ...history.present, document: resliced }, 'Reslice tileset', 'tilemap')

    const tile0 = history.present.document.tilesets![createdTs.tileset.id]!.definitions![0]!
    const propsEdited = updateTileDefinitionInTileset(
      history.present.document,
      createdTs.tileset.id,
      tile0.id,
      {
        name: 'lava_tile',
        collision: { solid: true, shape: 'full', tags: ['hazard'] },
      },
    )
    history = commitHistory(
      history,
      { ...history.present, document: propsEdited },
      'Edit tile properties',
      'tilemap',
    )

    const mapLayerId = history.present.document.tilemap!.layers[0]!.id
    const paintedMap = applyTilemapCellEditsInDocument(
      history.present.document,
      mapLayerId,
      [
        {
          col: 2,
          row: 1,
          cell: { tilesetId: createdTs.tileset.id, tileId: tile0.id, flipX: false, flipY: false, rotation: 0 },
        },
      ],
    )
    history = commitHistory(history, { ...history.present, document: paintedMap }, 'Paint tile', 'tilemap')

    // 3. Return to Classic 2D and draw stroke B at (5, 5)
    const twoD2 = paintSegment(history.present, { x: 5, y: 5 }, { x: 5, y: 5 }, 3)
    history = commitHistory(history, { ...history.present, document: twoD2 }, '2D Stroke B', '2d')

    expect(canUndo(history, '2d')).toBe(true)
    expect(canUndo(history, 'tilemap')).toBe(true)
    expect(canUndo(history, '3d')).toBe(false)

    // Undo in Classic 2D -> reverts 2D Stroke B, preserves ALL tilemap state!
    history = undoHistory(history, '2d')
    const afterUndo2d1 = compositeDocument(history.present.document, history.present.document.activeFrameId)
    expect(afterUndo2d1[(5 * 8 + 5) * 4 + 3]).toBe(0)
    expect(afterUndo2d1[(1 * 8 + 1) * 4 + 3]).toBe(255)
    expect(
      getTilemapCellFromLayer(history.present.document.tilemap!.layers[0]!, 2, 1)?.tileId,
    ).toBe(tile0.id)
    expect(history.present.document.tilesets![createdTs.tileset.id]!.definitions![0]!.name).toBe('lava_tile')
    expect(canUndo(history, '2d')).toBe(true)
    expect(canRedo(history, '2d')).toBe(true)
    expect(canRedo(history, 'tilemap')).toBe(false)

    // Second Undo in Classic 2D -> reverts 2D Stroke A; 2D undo becomes unavailable while Tilemap remains undoable!
    history = undoHistory(history, '2d')
    const afterUndo2d2 = compositeDocument(history.present.document, history.present.document.activeFrameId)
    expect(afterUndo2d2[(1 * 8 + 1) * 4 + 3]).toBe(0)
    expect(canUndo(history, '2d')).toBe(false)
    expect(canUndo(history, 'tilemap')).toBe(true)
    expect(
      getTilemapCellFromLayer(history.present.document.tilemap!.layers[0]!, 2, 1)?.tileId,
    ).toBe(tile0.id)

    // Switch to Tilemap: Undo reverts Paint tile -> Edit tile props -> keeps Classic 2D undone!
    history = undoHistory(history, 'tilemap')
    expect(
      getTilemapCellFromLayer(history.present.document.tilemap!.layers[0]!, 2, 1),
    ).toBeNull()
    expect(history.present.document.tilesets![createdTs.tileset.id]!.definitions![0]!.name).toBe('lava_tile')
    expect(canRedo(history, 'tilemap')).toBe(true)
    expect(canRedo(history, '2d')).toBe(true)

    history = undoHistory(history, 'tilemap')
    expect(
      history.present.document.tilesets![createdTs.tileset.id]!.definitions![0]!.name,
    ).not.toBe('lava_tile')

    // Branch in 2D (new 2D commit) -> clears ONLY 2D future, leaving Tilemap redo intact!
    const twoDBranch = paintSegment(history.present, { x: 2, y: 2 }, { x: 2, y: 2 }, 4)
    history = commitHistory(history, { ...history.present, document: twoDBranch }, '2D Branch', '2d')
    expect(canRedo(history, '2d')).toBe(false)
    expect(canRedo(history, 'tilemap')).toBe(true)

    // Redo in Tilemap restores tile properties and painted cell without erasing 2D branch pixel
    history = redoHistory(history, 'tilemap')
    expect(history.present.document.tilesets![createdTs.tileset.id]!.definitions![0]!.name).toBe('lava_tile')
    history = redoHistory(history, 'tilemap')
    expect(
      getTilemapCellFromLayer(history.present.document.tilemap!.layers[0]!, 2, 1)?.tileId,
    ).toBe(tile0.id)
    const afterRedoTile = compositeDocument(history.present.document, history.present.document.activeFrameId)
    expect(afterRedoTile[(2 * 8 + 2) * 4 + 3]).toBe(255)

    // Serialization round-trip preserves full unified ProjectDocument consistency
    const roundTrip = deserializeDocument(serializeDocument(history.present.document))
    expect(roundTrip).not.toBeNull()
    expect(roundTrip!.tilesets?.[createdTs.tileset.id]?.definitions?.[0]?.name).toBe('lava_tile')
    expect(getTilemapCellFromLayer(roundTrip!.tilemap!.layers[0]!, 2, 1)?.tileId).toBe(tile0.id)
  })

  it('bounds history per context and preserves volumetric sync state across 2D undo/redo', () => {
    const seeded = createEditorDocument(8, 8)
    const withStroke = paintSegment(seeded, { x: 1, y: 1 }, { x: 1, y: 1 }, 2)
    const withVol = enableVolumetricModeOnDocument(withStroke, 8)
    let history = createHistory({ ...seeded, document: withVol })

    // 1 tilemap step followed by MAX_HISTORY_STEPS + 4 2D steps should NOT evict the tilemap step
    const sheet = new Uint8ClampedArray(4 * 4 * 4)
    sheet[0] = 255
    sheet[3] = 255
    const ts = createTilesetFromRgbaSource(history.present.document, {
      name: 'Set',
      sourceName: 'set.png',
      rgba: sheet,
      width: 4,
      height: 4,
      slicing: { tileWidth: 4, tileHeight: 4, skipEmpty: true },
    })
    history = commitHistory(history, { ...history.present, document: ts.document }, 'Tilemap commit', 'tilemap')

    for (let i = 0; i < MAX_HISTORY_STEPS + 4; i += 1) {
      const next = noteClassicCanvasEdit(
        history.present.document,
        paintSegment(history.present, { x: i % 8, y: 3 }, { x: i % 8, y: 3 }, 3),
      )
      history = commitHistory(history, { ...history.present, document: next }, `Stroke ${i}`, '2d')
    }

    expect(history.past.filter((s) => s.context === '2d')).toHaveLength(MAX_HISTORY_STEPS)
    expect(canUndo(history, 'tilemap')).toBe(true)

    // Undoing 2D step preserves volumetric presence and keeps sync aware of 2D delta
    const undone2d = undoHistory(history, '2d')
    expect(undone2d.present.document.volumetric).toBeDefined()
    expect(undone2d.present.document.volumetric!.sync.status).toBe('2d-ahead')
  })
})

