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

const SQRT3 = Math.sqrt(3)
const HEX_POINTY_COS = [
  Math.cos((-30 * Math.PI) / 180),
  Math.cos((30 * Math.PI) / 180),
  Math.cos((90 * Math.PI) / 180),
  Math.cos((150 * Math.PI) / 180),
  Math.cos((210 * Math.PI) / 180),
  Math.cos((270 * Math.PI) / 180),
] as const
const HEX_POINTY_SIN = [
  Math.sin((-30 * Math.PI) / 180),
  Math.sin((30 * Math.PI) / 180),
  Math.sin((90 * Math.PI) / 180),
  Math.sin((150 * Math.PI) / 180),
  Math.sin((210 * Math.PI) / 180),
  Math.sin((270 * Math.PI) / 180),
] as const
const HEX_FLAT_COS = [1, 0.5, -0.5, -1, -0.5, 0.5] as const
const HEX_FLAT_SIN = [0, SQRT3 * 0.5, SQRT3 * 0.5, 0, -SQRT3 * 0.5, -SQRT3 * 0.5] as const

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

  if (mode === 'auto' && config.type === 'dot') {
    allowedEdges = false
  }

  const local = canvasToGridLocal(pt, config)
  const lx = local.x
  const ly = local.y
  const cell = localToGridCell(local, config)

  // Scale default threshold nicely based on cell dimension if caller does not specify one
  const defaultRadius =
    config.type === 'square' || config.type === 'custom'
      ? Math.max(2, Math.min(12, Math.min(config.cellWidth, config.cellHeight) * 0.45))
      : Math.max(3, Math.min(16, config.cellWidth * 0.45))
  const threshold =
    Math.max(0.5, options.threshold ?? defaultRadius) * (0.25 + 0.75 * (strength / 100))

  let hasBest = false
  let bestX = 0
  let bestY = 0
  let bestKind: GridSnapTarget | null = null
  let bestDist = threshold + 1e-6

  const vertexKind: GridSnapTarget = config.type === 'dot' ? 'dots' : 'intersections'
  const centerKind: GridSnapTarget = config.type === 'dot' ? 'dots' : 'centers'

  const considerVertex = (vx: number, vy: number): void => {
    const d = Math.hypot(vx - lx, vy - ly)
    if (d <= bestDist) {
      bestDist = d
      bestX = vx
      bestY = vy
      bestKind = vertexKind
      hasBest = true
    }
  }

  const considerCenter = (cx: number, cy: number): void => {
    const d = Math.hypot(cx - lx, cy - ly)
    // Give vertices slight tie-break priority when equidistant on square corners vs centers
    if (d + (hasBest ? 0.25 : 0) < bestDist) {
      bestDist = d
      bestX = cx
      bestY = cy
      bestKind = centerKind
      hasBest = true
    }
  }

  const considerEdgePoint = (ex: number, ey: number): void => {
    const d = Math.hypot(ex - lx, ey - ly)
    // Prefer exact corner/center within half threshold before falling back to line projection
    const bias = hasBest && bestKind !== 'edges' ? threshold * 0.35 : 0
    if (d + bias < bestDist) {
      bestDist = d
      bestX = ex
      bestY = ey
      bestKind = 'edges'
      hasBest = true
    }
  }

  const considerSegmentEdge = (ax: number, ay: number, bx: number, by: number): void => {
    const abx = bx - ax
    const aby = by - ay
    const lenSq = abx * abx + aby * aby
    if (lenSq < 1e-9) {
      considerEdgePoint(ax, ay)
      return
    }
    const t = Math.max(0, Math.min(1, ((lx - ax) * abx + (ly - ay) * aby) / lenSq))
    considerEdgePoint(ax + abx * t, ay + aby * t)
  }

  if (config.type === 'square' || config.type === 'custom') {
    const { cellW, cellH, strideX, strideY } = getRectGridMetrics(config)
    const hasGutter = strideX !== cellW || strideY !== cellH
    if (allowedVertices) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const x0 = (cell.col + dc) * strideX
        const x1 = x0 + cellW
        for (let dr = -1; dr <= 1; dr += 1) {
          const y0 = (cell.row + dr) * strideY
          considerVertex(x0, y0)
          if (hasGutter) {
            const y1 = y0 + cellH
            considerVertex(x1, y0)
            considerVertex(x1, y1)
            considerVertex(x0, y1)
          }
        }
      }
    }
    if (allowedCenters) {
      const halfW = cellW * 0.5
      const halfH = cellH * 0.5
      for (let dc = -1; dc <= 1; dc += 1) {
        const cx = (cell.col + dc) * strideX + halfW
        for (let dr = -1; dr <= 1; dr += 1) {
          considerCenter(cx, (cell.row + dr) * strideY + halfH)
        }
      }
    }
    if (allowedEdges) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const x0 = (cell.col + dc) * strideX
        considerEdgePoint(x0, ly)
        if (strideX !== cellW) {
          considerEdgePoint(x0 + cellW, ly)
        }
      }
      for (let dr = -1; dr <= 1; dr += 1) {
        const y0 = (cell.row + dr) * strideY
        considerEdgePoint(lx, y0)
        if (strideY !== cellH) {
          considerEdgePoint(lx, y0 + cellH)
        }
      }
    }
  } else if (config.type === 'dot') {
    const { spacingX, spacingY } = getDotGridMetrics(config)
    if (allowedVertices) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const px = (cell.col + dc) * spacingX
        for (let dr = -1; dr <= 1; dr += 1) {
          considerVertex(px, (cell.row + dr) * spacingY)
        }
      }
    }
    if (allowedCenters) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const px = (cell.col + dc) * spacingX
        for (let dr = -1; dr <= 1; dr += 1) {
          considerCenter(px, (cell.row + dr) * spacingY)
        }
      }
    }
  } else if (config.type === 'isometric' || config.type === 'diamond') {
    const { tileW, tileH } =
      config.type === 'isometric' ? getIsoGridMetrics(config) : getDiamondGridMetrics(config)
    const halfW = tileW * 0.5
    const halfH = tileH * 0.5
    if (allowedVertices) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const c = cell.col + dc
        for (let dr = -1; dr <= 1; dr += 1) {
          const r = cell.row + dr
          considerVertex((c - r) * halfW, (c + r) * halfH)
          considerVertex((c + 1 - r) * halfW, (c + 1 + r) * halfH)
          considerVertex((c - r) * halfW, (c + r + 2) * halfH)
          considerVertex((c - r - 1) * halfW, (c + r + 1) * halfH)
        }
      }
    }
    if (allowedCenters) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const c = cell.col + dc
        for (let dr = -1; dr <= 1; dr += 1) {
          const r = cell.row + dr
          considerCenter((c - r) * halfW, (c + r + 1) * halfH)
        }
      }
    }
    if (allowedEdges) {
      const x0 = (cell.col - cell.row) * halfW
      const y0 = (cell.col + cell.row) * halfH
      const x1 = x0 + halfW
      const y1 = y0 + halfH
      const x2 = x0
      const y2 = y0 + tileH
      const x3 = x0 - halfW
      const y3 = y1
      considerSegmentEdge(x0, y0, x1, y1)
      considerSegmentEdge(x1, y1, x2, y2)
      considerSegmentEdge(x2, y2, x3, y3)
      considerSegmentEdge(x3, y3, x0, y0)
      if (config.type === 'isometric' && config.isoShowGuides) {
        const vx = Math.round(lx / halfW) * halfW
        const hy = Math.round(ly / halfH) * halfH
        considerEdgePoint(vx, ly)
        considerEdgePoint(lx, hy)
      }
    }
  } else if (config.type === 'hexagonal') {
    const size = Math.max(2, config.cellWidth)
    const center = gridCellToLocalCenter(cell, config)
    const cosArr = config.hexOrientation === 'flat-top' ? HEX_FLAT_COS : HEX_POINTY_COS
    const sinArr = config.hexOrientation === 'flat-top' ? HEX_FLAT_SIN : HEX_POINTY_SIN
    if (allowedVertices) {
      for (let i = 0; i < 6; i += 1) {
        considerVertex(center.x + size * cosArr[i]!, center.y + size * sinArr[i]!)
      }
    }
    if (allowedCenters) {
      considerCenter(center.x, center.y)
    }
    if (allowedEdges) {
      for (let i = 0; i < 6; i += 1) {
        const j = (i + 1) % 6
        considerSegmentEdge(
          center.x + size * cosArr[i]!,
          center.y + size * sinArr[i]!,
          center.x + size * cosArr[j]!,
          center.y + size * sinArr[j]!,
        )
      }
    }
  } else {
    // Triangular
    if (allowedVertices || allowedEdges) {
      const poly = getGridCellLocalPolygon(cell, config)
      if (allowedVertices) {
        for (let i = 0; i < poly.length; i += 1) {
          considerVertex(poly[i]!.x, poly[i]!.y)
        }
      }
      if (allowedCenters) {
        const c = gridCellToLocalCenter(cell, config)
        considerCenter(c.x, c.y)
      }
      if (allowedEdges) {
        for (let i = 0; i < poly.length; i += 1) {
          const a = poly[i]!
          const b = poly[(i + 1) % poly.length]!
          considerSegmentEdge(a.x, a.y, b.x, b.y)
        }
      }
    } else if (allowedCenters) {
      const c = gridCellToLocalCenter(cell, config)
      considerCenter(c.x, c.y)
    }
  }

  if (!hasBest || bestDist > threshold) {
    return { snapped: false, point: pt, targetKind: null, distance: Infinity, cell }
  }

  const canvasTarget = gridLocalToCanvas({ x: bestX, y: bestY }, config)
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
