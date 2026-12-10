import type { PerspectiveGuideMode, PerspectiveGuideOptions, PerspectiveGuidePoint } from '../render'

export function clampCoordinate(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, Math.round(value * 2) / 2))
}

export function resolvePerspectiveMode(options: PerspectiveGuideOptions): PerspectiveGuideMode {
  if (options.mode) return options.mode
  if (options.points.length <= 1) return '1-point'
  if (options.points.length === 2) return '2-point'
  if (options.points.length === 3) return '3-point'
  return 'custom'
}

export function createPerspectivePreset(
  mode: PerspectiveGuideMode,
  docWidth: number,
  docHeight: number,
  current?: PerspectiveGuideOptions,
): PerspectiveGuideOptions {
  const w = Math.max(1, docWidth)
  const h = Math.max(1, docHeight)
  const horizonY = current?.horizonY ?? Math.round(h / 2)
  const base: Omit<PerspectiveGuideOptions, 'points'> = {
    enabled: current?.enabled ?? true,
    mode,
    lineCount: current?.lineCount ?? 12,
    color: current?.color ?? '#f59e0b',
    horizonY,
    showHorizon: current?.showHorizon ?? mode !== 'custom',
    snapEnabled: current?.snapEnabled ?? false,
  }

  switch (mode) {
    case '1-point':
      return {
        ...base,
        points: [{ id: 'vp-1', x: Math.round(w / 2), y: horizonY }],
      }
    case '2-point':
      return {
        ...base,
        points: [
          { id: 'vp-1', x: 0, y: horizonY },
          { id: 'vp-2', x: w, y: horizonY },
        ],
      }
    case '3-point':
      return {
        ...base,
        points: [
          { id: 'vp-1', x: 0, y: horizonY },
          { id: 'vp-2', x: w, y: horizonY },
          { id: 'vp-3', x: Math.round(w / 2), y: Math.max(h, Math.round(h * 1.25)) },
        ],
      }
    case 'custom': {
      const existing = current?.points ?? []
      return {
        ...base,
        showHorizon: current?.showHorizon ?? false,
        points:
          existing.length > 0
            ? existing
            : [
                { id: 'vp-1', x: Math.round(w * 0.25), y: horizonY },
                { id: 'vp-2', x: Math.round(w * 0.75), y: horizonY },
              ],
      }
    }
  }
}

export function normalizePerspectiveGuides(
  options: PerspectiveGuideOptions,
  docWidth: number,
  docHeight: number,
): PerspectiveGuideOptions {
  const mode = resolvePerspectiveMode(options)
  const horizonY = clampCoordinate(options.horizonY ?? Math.round(docHeight / 2), -docHeight * 2, docHeight * 3)
  const points: PerspectiveGuidePoint[] = options.points.map((pt, idx) => ({
    id: pt.id || `vp-${idx + 1}`,
    x: clampCoordinate(pt.x, -docWidth * 4, docWidth * 5),
    y:
      mode === '1-point' || mode === '2-point' || (mode === '3-point' && idx < 2)
        ? horizonY
        : clampCoordinate(pt.y, -docHeight * 4, docHeight * 5),
  }))
  return {
    enabled: Boolean(options.enabled),
    mode,
    lineCount: Math.max(4, Math.min(36, Math.round(options.lineCount || 12))),
    color: options.color || '#f59e0b',
    horizonY,
    showHorizon: options.showHorizon ?? mode !== 'custom',
    snapEnabled: Boolean(options.snapEnabled),
    points,
  }
}

export function movePerspectiveHorizon(
  options: PerspectiveGuideOptions,
  nextHorizonY: number,
  docHeight: number,
): PerspectiveGuideOptions {
  const mode = resolvePerspectiveMode(options)
  const horizonY = clampCoordinate(nextHorizonY, -docHeight * 2, docHeight * 3)
  const points = options.points.map((pt, idx) => {
    const lockedToHorizon = mode === '1-point' || mode === '2-point' || (mode === '3-point' && idx < 2)
    return lockedToHorizon ? { ...pt, y: horizonY } : pt
  })
  return {
    ...options,
    mode,
    horizonY,
    showHorizon: options.showHorizon ?? mode !== 'custom',
    points,
  }
}

export function movePerspectiveVanishingPoint(
  options: PerspectiveGuideOptions,
  id: string,
  nextX: number,
  nextY: number,
  docWidth: number,
  docHeight: number,
): PerspectiveGuideOptions {
  const mode = resolvePerspectiveMode(options)
  const clampedX = clampCoordinate(nextX, -docWidth * 4, docWidth * 5)
  const clampedY = clampCoordinate(nextY, -docHeight * 4, docHeight * 5)
  const ptIdx = options.points.findIndex((p) => p.id === id)
  if (ptIdx < 0) return options

  const locksHorizon = mode === '1-point' || mode === '2-point' || (mode === '3-point' && ptIdx < 2)
  if (locksHorizon) {
    const nextPoints = options.points.map((pt, idx) => {
      if (pt.id === id) return { ...pt, x: clampedX, y: clampedY }
      const siblingLocksHorizon = mode === '2-point' || (mode === '3-point' && idx < 2)
      return siblingLocksHorizon ? { ...pt, y: clampedY } : pt
    })
    return {
      ...options,
      mode,
      horizonY: clampedY,
      points: nextPoints,
    }
  }

  return {
    ...options,
    mode,
    points: options.points.map((pt) => (pt.id === id ? { ...pt, x: clampedX, y: clampedY } : pt)),
  }
}

export function snapPointToPixelGrid(point: { readonly x: number; readonly y: number }): {
  readonly x: number
  readonly y: number
} {
  return {
    x: Math.round(point.x),
    y: Math.round(point.y),
  }
}
