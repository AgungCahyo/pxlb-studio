import {
  DEFAULT_ARTWORK_STATS,
  normalizeArtworkStats,
  type ArtworkStats,
  type ProjectDocument,
} from '@pxlb/document'

export { DEFAULT_ARTWORK_STATS, normalizeArtworkStats }

function clampUint32(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.min(0xffffffff, Math.floor(value))
}

export function artworkStatsEqual(
  a?: ArtworkStats | null,
  b?: ArtworkStats | null,
): boolean {
  const left = normalizeArtworkStats(a)
  const right = normalizeArtworkStats(b)
  return (
    left.timeSpentSeconds === right.timeSpentSeconds &&
    left.strokeCount === right.strokeCount &&
    left.undoCount === right.undoCount &&
    left.redoCount === right.redoCount
  )
}

export function incrementStrokeStats(stats: ArtworkStats, delta = 1): ArtworkStats {
  const normalized = normalizeArtworkStats(stats)
  return {
    ...normalized,
    strokeCount: clampUint32(normalized.strokeCount + Math.max(0, Math.floor(delta))),
  }
}

export function incrementUndoStats(stats: ArtworkStats, delta = 1): ArtworkStats {
  const normalized = normalizeArtworkStats(stats)
  return {
    ...normalized,
    undoCount: clampUint32(normalized.undoCount + Math.max(0, Math.floor(delta))),
  }
}

export function incrementRedoStats(stats: ArtworkStats, delta = 1): ArtworkStats {
  const normalized = normalizeArtworkStats(stats)
  return {
    ...normalized,
    redoCount: clampUint32(normalized.redoCount + Math.max(0, Math.floor(delta))),
  }
}

export function addElapsedStatsSeconds(stats: ArtworkStats, seconds = 1): ArtworkStats {
  const normalized = normalizeArtworkStats(stats)
  return {
    ...normalized,
    timeSpentSeconds: clampUint32(
      normalized.timeSpentSeconds + Math.max(0, Math.floor(seconds)),
    ),
  }
}

export function withDocumentStats(
  doc: ProjectDocument,
  stats?: Partial<ArtworkStats> | null,
): ProjectDocument {
  const normalized = normalizeArtworkStats(stats)
  if (doc.stats !== undefined && artworkStatsEqual(doc.stats, normalized)) {
    return doc
  }
  return {
    ...doc,
    stats: normalized,
  }
}

export function formatTimeSpent(totalSeconds: number): string {
  const safe = clampUint32(totalSeconds)
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`
  }
  return `${seconds}s`
}
