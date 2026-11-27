import type { EditorSnapshot } from './model'

/**
 * M2.0 history is deliberately minimal: immutable document snapshots with a
 * bounded stack. No patches, transactions, budgets or persistence are added;
 * the full history engine remains future work.
 */
export interface EditorHistory {
  readonly past: readonly EditorSnapshot[]
  readonly present: EditorSnapshot
  readonly future: readonly EditorSnapshot[]
  readonly lastLabel: string
}

export const MAX_HISTORY_STEPS = 32

export function createHistory(snapshot: EditorSnapshot): EditorHistory {
  return { past: [], present: snapshot, future: [], lastLabel: 'Document opened' }
}

export function commitHistory(
  history: EditorHistory,
  next: EditorSnapshot,
  label: string,
): EditorHistory {
  if (next.document === history.present.document && next.activeLayerId === history.present.activeLayerId) {
    return history
  }
  const past = [...history.past, history.present]
  return {
    past: past.length > MAX_HISTORY_STEPS ? past.slice(past.length - MAX_HISTORY_STEPS) : past,
    present: next,
    future: [],
    lastLabel: label,
  }
}

export function undoHistory(history: EditorHistory): EditorHistory {
  const previous = history.past[history.past.length - 1]
  if (previous === undefined) return history
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    lastLabel: 'Undo',
  }
}

export function redoHistory(history: EditorHistory): EditorHistory {
  const next = history.future[0]
  if (next === undefined) return history
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
    lastLabel: 'Redo',
  }
}

export function canUndo(history: EditorHistory): boolean {
  return history.past.length > 0
}

export function canRedo(history: EditorHistory): boolean {
  return history.future.length > 0
}
