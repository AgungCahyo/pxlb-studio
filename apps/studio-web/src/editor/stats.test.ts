import { createDocument } from '@pxlb/document'
import { describe, expect, it } from 'vitest'
import { buildSavedProjectEntry, deserializeDocument, serializeDocument } from './persistence'
import { decodePxBinary, encodePxBinary } from './pxFormat'
import {
  DEFAULT_ARTWORK_STATS,
  addElapsedStatsSeconds,
  artworkStatsEqual,
  formatTimeSpent,
  incrementRedoStats,
  incrementStrokeStats,
  incrementUndoStats,
  normalizeArtworkStats,
  withDocumentStats,
} from './stats'

describe('artwork stats helpers', () => {
  it('normalizes missing, negative, fractional, and overflow stat values', () => {
    expect(normalizeArtworkStats(undefined)).toEqual(DEFAULT_ARTWORK_STATS)
    expect(normalizeArtworkStats(null)).toEqual(DEFAULT_ARTWORK_STATS)
    expect(
      normalizeArtworkStats({
        timeSpentSeconds: -4,
        strokeCount: 12.9,
        undoCount: Number.NaN,
        redoCount: 0xffffffff + 50,
      }),
    ).toEqual({
      timeSpentSeconds: 0,
      strokeCount: 12,
      undoCount: 0,
      redoCount: 0xffffffff,
    })
  })

  it('increments stroke, undo, redo, and elapsed time counters safely', () => {
    const base = normalizeArtworkStats(null)
    const afterStroke = incrementStrokeStats(base, 2)
    const afterUndo = incrementUndoStats(afterStroke)
    const afterRedo = incrementRedoStats(afterUndo, 3)
    const afterTime = addElapsedStatsSeconds(afterRedo, 75)

    expect(afterTime).toEqual({
      timeSpentSeconds: 75,
      strokeCount: 2,
      undoCount: 1,
      redoCount: 3,
    })
    expect(artworkStatsEqual(afterTime, { ...afterTime })).toBe(true)
    expect(artworkStatsEqual(afterTime, afterRedo)).toBe(false)
  })

  it('preserves document reference equality when stats are already equal', () => {
    const doc = createDocument({
      id: 'stats-ref',
      title: 'Stats Ref',
      width: 8,
      height: 8,
      stats: { timeSpentSeconds: 42, strokeCount: 7, undoCount: 2, redoCount: 1 },
    })

    expect(withDocumentStats(doc, { timeSpentSeconds: 42, strokeCount: 7, undoCount: 2, redoCount: 1 })).toBe(doc)

    const updated = withDocumentStats(doc, { timeSpentSeconds: 43, strokeCount: 7, undoCount: 2, redoCount: 1 })
    expect(updated).not.toBe(doc)
    expect(updated.stats).toEqual({
      timeSpentSeconds: 43,
      strokeCount: 7,
      undoCount: 2,
      redoCount: 1,
    })
  })

  it('formats elapsed seconds into readable duration strings', () => {
    expect(formatTimeSpent(0)).toBe('0s')
    expect(formatTimeSpent(59)).toBe('59s')
    expect(formatTimeSpent(65)).toBe('1m 05s')
    expect(formatTimeSpent(3723)).toBe('1h 02m 03s')
  })

  it('roundtrips artwork stats through native .px binary encode and decode', () => {
    const doc = createDocument({
      id: 'stats-px',
      title: 'Stats PX',
      width: 16,
      height: 16,
      stats: {
        timeSpentSeconds: 3665,
        strokeCount: 148,
        undoCount: 19,
        redoCount: 6,
      },
    })

    const bytes = encodePxBinary(doc)
    const decoded = decodePxBinary(bytes, 'stats-px.px')

    expect(decoded.stats).toEqual({
      timeSpentSeconds: 3665,
      strokeCount: 148,
      undoCount: 19,
      redoCount: 6,
    })
  })

  it('preserves artwork stats through JSON serialization and Gallery entry snapshots', () => {
    const doc = createDocument({
      id: 'stats-json',
      title: 'Stats JSON',
      width: 16,
      height: 16,
      stats: {
        timeSpentSeconds: 185,
        strokeCount: 24,
        undoCount: 5,
        redoCount: 2,
      },
    })

    const roundtripped = deserializeDocument(serializeDocument(doc))
    expect(roundtripped?.stats).toEqual(doc.stats)

    const entry = buildSavedProjectEntry(doc, new Uint8ClampedArray(16 * 16 * 4))
    expect(entry.stats).toEqual(doc.stats)
    expect(deserializeDocument(entry.documentJson)?.stats).toEqual(doc.stats)
  })
})
