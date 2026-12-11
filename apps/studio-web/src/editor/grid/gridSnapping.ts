import { getGridTypeCapabilities, type GridConfig, type GridSnapTarget } from '@pxlb/document'
import {
  canvasToGridLocal,
  getDiamondGridMetrics,
  getDotGridMetrics,
  getGridCellLocalPolygon,
  getIsoGridMetrics,
  getRectGridMetrics,
  getTriGridMetrics,
  gridCellToLocalCenter,
  gridLocalToCanvas,
  localToGridCell,
  type GridCellCoord,
  type GridPoint,
} from './gridGeometry'

export interface GridSnapOptions {
  readonly threshold?: number
  readonly roundToPixel?: boolean
  readonly forceSnap?: boolean
}

export interface GridSnapResult {
  readonly snapped: boolean
  readonly point: GridPoint
  readonly targetKind: GridSnapTarget | null
  readonly distance: number
  readonly cell: GridCellCoord | null
}

function projectOntoSegmentOrLine(
  p: GridPoint,
  a: GridPoint,
  b: GridPoint,
): { readonly point: GridPoint; readonly distance: number } {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const lenSq = abx * abx + aby * aby
  if (lenSq < 1e-9) {
    return { point: a, distance: Math.hypot(p.x - a.x, p.y - a.y) }
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq))
  const proj = { x: a.x + abx * t, y: a.y + aby * t }
  return { point: proj, distance: Math.hypot(p.x - proj.x, p.y - proj.y) }
}

function collectLocalSnapCandidates(
  local: GridPoint,
  config: GridConfig,
  needVertices: boolean,
  needCenters: boolean,
  needEdges: boolean,
): {
  readonly cell: GridCellCoord
  readonly vertices: GridPoint[]
  readonly centers: GridPoint[]
  readonly edgeProjections: GridPoint[]
} {
  const cell = localToGridCell(local, config)
  const vertices: GridPoint[] = []
  const centers: GridPoint[] = []
  const edgeProjections: GridPoint[] = []

  if (config.type === 'square' || config.type === 'custom') {
    const { cellW, cellH, strideX, strideY } = getRectGridMetrics(config)
    const hasGutter = strideX !== cellW || strideY !== cellH
    if (needVertices || needCenters) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const x0 = (cell.col + dc) * strideX
        const x1 = x0 + cellW
        for (let dr = -1; dr <= 1; dr += 1) {
          const y0 = (cell.row + dr) * strideY
          const y1 = y0 + cellH
          if (needVertices) {
            vertices.push({ x: x0, y: y0 })
            if (hasGutter) {
              vertices.push({ x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 })
            }
          }
          if (needCenters) {
            centers.push({ x: x0 + cellW * 0.5, y: y0 + cellH * 0.5 })
          }
        }
      }
    }
    if (needEdges) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const x0 = (cell.col + dc) * strideX
        edgeProjections.push({ x: x0, y: local.y })
        if (strideX !== cellW) {
          edgeProjections.push({ x: x0 + cellW, y: local.y })
        }
      }
      for (let dr = -1; dr <= 1; dr += 1) {
        const y0 = (cell.row + dr) * strideY
        edgeProjections.push({ x: local.x, y: y0 })
        if (strideY !== cellH) {
          edgeProjections.push({ x: local.x, y: y0 + cellH })
        }
      }
    }
    return { cell, vertices, centers, edgeProjections }
  }

  if (config.type === 'dot') {
    const { spacingX, spacingY } = getDotGridMetrics(config)
    for (let dc = -1; dc <= 1; dc += 1) {
      for (let dr = -1; dr <= 1; dr += 1) {
        const pt = { x: (cell.col + dc) * spacingX, y: (cell.row + dr) * spacingY }
        if (needVertices) vertices.push(pt)
        if (needCenters) centers.push(pt)
      }
    }
    return { cell, vertices, centers, edgeProjections }
  }

  if (config.type === 'isometric' || config.type === 'diamond') {
    const { tileW, tileH } =
      config.type === 'isometric' ? getIsoGridMetrics(config) : getDiamondGridMetrics(config)
    if (needVertices || needCenters || needEdges) {
      for (let dc = -1; dc <= 1; dc += 1) {
        for (let dr = -1; dr <= 1; dr += 1) {
          const neighbor = { col: cell.col + dc, row: cell.row + dr }
          if (needCenters) {
            centers.push(gridCellToLocalCenter(neighbor, config))
          }
          if (needVertices || (needEdges && dc === 0 && dr === 0)) {
            const poly = getGridCellLocalPolygon(neighbor, config)
            if (needVertices) {
              vertices.push(...poly)
            }
            if (needEdges && dc === 0 && dr === 0) {
              for (let i = 0; i < poly.length; i += 1) {
                edgeProjections.push(
                  projectOntoSegmentOrLine(local, poly[i]!, poly[(i + 1) % poly.length]!).point,
                )
              }
            }
          }
        }
      }
    }
    if (needEdges && config.type === 'isometric' && config.isoShowGuides) {
      const halfW = tileW * 0.5
      const vx = Math.round(local.x / halfW) * halfW
      const halfH = tileH * 0.5
      const hy = Math.round(local.y / halfH) * halfH
      edgeProjections.push({ x: vx, y: local.y }, { x: local.x, y: hy })
    }
    return { cell, vertices, centers, edgeProjections }
  }

  // Hexagonal or Triangular
  if (needCenters) {
    centers.push(gridCellToLocalCenter(cell, config))
  }
  if (needVertices || needEdges) {
    const poly = getGridCellLocalPolygon(cell, config)
    if (needVertices) {
      vertices.push(...poly)
    }
    if (needEdges) {
      for (let i = 0; i < poly.length; i += 1) {
        edgeProjections.push(
          projectOntoSegmentOrLine(local, poly[i]!, poly[(i + 1) % poly.length]!).point,
        )
      }
    }
  }
  return { cell, vertices, centers, edgeProjections }
}

export function snapPointToUnifiedGrid(
  pt: GridPoint,
  config: GridConfig,
  options: GridSnapOptions = {},
): GridSnapResult {
  if (!options.forceSnap && !config.snapEnabled) {
    return { snapped: false, point: pt, targetKind: null, distance: Infinity, cell: null }
  }

  const strength = Math.max(0, Math.min(100, config.snapStrength))
  if (strength <= 0) {
    return { snapped: false, point: pt, targetKind: null, distance: Infinity, cell: null }
  }

  const caps = getGridTypeCapabilities(config.type)
  const mode = config.snapTarget
  let allowedVertices = true
  let allowedCenters = true
  let allowedEdges = true

  if (mode === 'intersections') {
    allowedCenters = false
    allowedEdges = false
  } else if (mode === 'centers' || mode === 'dots') {
    allowedVertices = false
    allowedEdges = false
  } else if (mode === 'edges') {
    allowedVertices = false
    allowedCenters = false
  } else if (!caps.availableSnapTargets.includes('edges')) {
    allowedEdges = false
  }

  // Hex auto prefers center/vertices cleanly; Dot auto snaps to dots
  if (mode === 'auto' && config.type === 'dot') {
    allowedEdges = false
  }

  const local = canvasToGridLocal(pt, config)
  const { cell, vertices, centers, edgeProjections } = collectLocalSnapCandidates(
    local,
    config,
    allowedVertices,
    allowedCenters,
    allowedEdges,
  )

  // Scale default threshold nicely based on cell dimension if caller does not specify one
  const defaultRadius =
    config.type === 'square' || config.type === 'custom'
      ? Math.max(2, Math.min(12, Math.min(config.cellWidth, config.cellHeight) * 0.45))
      : Math.max(3, Math.min(16, config.cellWidth * 0.45))
  const threshold = Math.max(0.5, options.threshold ?? defaultRadius) * (0.25 + 0.75 * (strength / 100))

  let bestLocal: GridPoint | null = null
  let bestKind: GridSnapTarget | null = null
  let bestDist = threshold + 1e-6

  if (allowedVertices) {
    for (const v of vertices) {
      const d = Math.hypot(v.x - local.x, v.y - local.y)
      if (d <= bestDist) {
        bestDist = d
        bestLocal = v
        bestKind = config.type === 'dot' ? 'dots' : 'intersections'
      }
    }
  }

  if (allowedCenters) {
    for (const c of centers) {
      const d = Math.hypot(c.x - local.x, c.y - local.y)
      // Give vertices slight tie-break priority when equidistant on square corners vs centers
      if (d + (bestLocal ? 0.25 : 0) < bestDist) {
        bestDist = d
        bestLocal = c
        bestKind = config.type === 'dot' ? 'dots' : 'centers'
      }
    }
  }

  if (allowedEdges) {
    for (const ep of edgeProjections) {
      const d = Math.hypot(ep.x - local.x, ep.y - local.y)
      // Prefer exact corner/center within half threshold before falling back to line projection
      const bias = bestLocal && bestKind !== 'edges' ? threshold * 0.35 : 0
      if (d + bias < bestDist) {
        bestDist = d
        bestLocal = ep
        bestKind = 'edges'
      }
    }
  }

  if (bestLocal === null || bestDist > threshold) {
    return { snapped: false, point: pt, targetKind: null, distance: Infinity, cell }
  }

  const canvasTarget = gridLocalToCanvas(bestLocal, config)
  const weight = strength / 100
  const pulled =
    weight >= 0.999
      ? canvasTarget
      : {
          x: pt.x + (canvasTarget.x - pt.x) * weight,
          y: pt.y + (canvasTarget.y - pt.y) * weight,
        }

  const finalPoint = options.roundToPixel
    ? { x: Math.round(pulled.x), y: Math.round(pulled.y) }
    : pulled

  return {
    snapped: true,
    point: finalPoint,
    targetKind: bestKind,
    distance: bestDist,
    cell,
  }
}
