import { describe, expect, it } from 'vitest'
import {
  MAX_HISTORY_STEPS,
  canRedo,
  canUndo,
  commitHistory,
  createHistory,
  redoHistory,
  undoHistory,
} from './history'
import { createEditorDocument, paintSegment } from './model'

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
})
