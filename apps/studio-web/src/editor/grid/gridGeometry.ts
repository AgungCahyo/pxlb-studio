import { getGridTypeCapabilities, type GridConfig } from '@pxlb/document'

export interface GridPoint {
  readonly x: number
  readonly y: number
}

export interface GridCellCoord {
  readonly col: number
  readonly row: number
}

export interface GridBounds {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

const SQRT3 = Math.sqrt(3)
const DEG_TO_RAD = Math.PI / 180

export function getEffectiveRotationRad(config: GridConfig): number {
  const caps = getGridTypeCapabilities(config.type)
  if (!caps.supportsRotation || Math.abs(config.rotationDeg) < 1e-6) return 0
  return config.rotationDeg * DEG_TO_RAD
}

/**
 * Transform canvas/document coordinates into the grid's local axis-aligned space.
 */
export function canvasToGridLocal(pt: GridPoint, config: GridConfig): GridPoint {
  const dx = pt.x - config.originX
  const dy = pt.y - config.originY
  const rad = getEffectiveRotationRad(config)
  if (rad === 0) {
    return {
      x: dx - config.offsetX,
      y: dy - config.offsetY,
    }
  }
  const cos = Math.cos(-rad)
  const sin = Math.sin(-rad)
  return {
    x: dx * cos - dy * sin - config.offsetX,
    y: dx * sin + dy * cos - config.offsetY,
  }
}

/**
 * Inverse of canvasToGridLocal: transform grid-local coordinates back into canvas/document space.
 */
export function gridLocalToCanvas(local: GridPoint, config: GridConfig): GridPoint {
  const tx = local.x + config.offsetX
  const ty = local.y + config.offsetY
  const rad = getEffectiveRotationRad(config)
  if (rad === 0) {
    return {
      x: config.originX + tx,
      y: config.originY + ty,
    }
  }
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x: config.originX + tx * cos - ty * sin,
    y: config.originY + tx * sin + ty * cos,
  }
}

/**
 * Compute axis-aligned bounding box in grid-local coordinates covering the given canvas bounds.
 */
export function computeLocalVisibleBounds(canvasBounds: GridBounds, config: GridConfig): GridBounds {
  const corners: GridPoint[] = [
    canvasToGridLocal({ x: canvasBounds.minX, y: canvasBounds.minY }, config),
    canvasToGridLocal({ x: canvasBounds.maxX, y: canvasBounds.minY }, config),
    canvasToGridLocal({ x: canvasBounds.maxX, y: canvasBounds.maxY }, config),
    canvasToGridLocal({ x: canvasBounds.minX, y: canvasBounds.maxY }, config),
  ]
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const c of corners) {
    if (c.x < minX) minX = c.x
    if (c.y < minY) minY = c.y
    if (c.x > maxX) maxX = c.x
    if (c.y > maxY) maxY = c.y
  }
  return { minX, minY, maxX, maxY }
}

/**
 * Compute visible document bounds inside the active viewport for zoom-aware and
 * pan-aware grid culling. Returns null when the full document already fits cleanly
 * inside the viewport or layout dimensions are unavailable.
 */
export function computeVisibleDocumentBounds(params: {
  readonly viewportWidth: number
  readonly viewportHeight: number
  readonly canvasLeft: number
  readonly canvasTop: number
  readonly canvasWidth: number
  readonly canvasHeight: number
  readonly viewportLeft?: number
  readonly viewportTop?: number
  readonly docWidth: number
  readonly docHeight: number
  readonly zoom: number
  readonly rotationDeg?: number
  readonly padDocPx?: number
}): GridBounds | null {
  const {
    viewportWidth,
    viewportHeight,
    canvasLeft,
    canvasTop,
    canvasWidth,
    canvasHeight,
    docWidth,
    docHeight,
    zoom,
    rotationDeg = 0,
  } = params
  if (
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    canvasWidth <= 0 ||
    canvasHeight <= 0 ||
    docWidth <= 0 ||
    docHeight <= 0 ||
    zoom <= 0
  ) {
    return null
  }
  if (canvasWidth <= viewportWidth * 1.1 && canvasHeight <= viewportHeight * 1.1) {
    return null
  }
  const vLeft = params.viewportLeft ?? 0
  const vTop = params.viewportTop ?? 0
  const pad = params.padDocPx ?? Math.max(8, Math.ceil(64 / zoom))
  const vCorners = [
    { x: vLeft, y: vTop },
    { x: vLeft + viewportWidth, y: vTop },
    { x: vLeft + viewportWidth, y: vTop + viewportHeight },
    { x: vLeft, y: vTop + viewportHeight },
  ]
  const rad = (-rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const cx = canvasLeft + canvasWidth / 2
  const cy = canvasTop + canvasHeight / 2
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const pt of vCorners) {
    let docX: number
    let docY: number
    if (Math.abs(rotationDeg) < 1e-6) {
      docX = ((pt.x - canvasLeft) / canvasWidth) * docWidth
      docY = ((pt.y - canvasTop) / canvasHeight) * docHeight
    } else {
      const dx = pt.x - cx
      const dy = pt.y - cy
      docX = (dx * cos - dy * sin + (docWidth * zoom) / 2) / zoom
      docY = (dx * sin + dy * cos + (docHeight * zoom) / 2) / zoom
    }
    if (docX < minX) minX = docX
    if (docY < minY) minY = docY
    if (docX > maxX) maxX = docX
    if (docY > maxY) maxY = docY
  }
  return {
    minX: Math.max(0, Math.floor(minX - pad)),
    minY: Math.max(0, Math.floor(minY - pad)),
    maxX: Math.min(docWidth, Math.ceil(maxX + pad)),
    maxY: Math.min(docHeight, Math.ceil(maxY + pad)),
  }
}

export function getRectGridMetrics(config: GridConfig): {
  readonly cellW: number
  readonly cellH: number
  readonly strideX: number
  readonly strideY: number
} {
  const cellW = Math.max(1, config.cellWidth)
  const cellH = Math.max(1, config.cellHeight)
  const sx = Math.max(0, config.spacingX)
  const sy = Math.max(0, config.spacingY)
  return {
    cellW,
    cellH,
    strideX: cellW + sx,
    strideY: cellH + sy,
  }
}

export function getIsoGridMetrics(config: GridConfig): {
  readonly tileW: number
  readonly tileH: number
} {
  const tileW = Math.max(4, config.cellWidth)
  const ratio = Math.max(0.5, config.isoRatio || 2)
  const tileH = Math.max(2, tileW / ratio)
  return { tileW, tileH }
}

export function getDiamondGridMetrics(config: GridConfig): {
  readonly tileW: number
  readonly tileH: number
} {
  return {
    tileW: Math.max(2, config.cellWidth),
    tileH: Math.max(2, config.cellHeight),
  }
}

export function getDotGridMetrics(config: GridConfig): {
  readonly spacingX: number
  readonly spacingY: number
  readonly dotSize: number
} {
  return {
    spacingX: Math.max(2, config.spacingX > 0 ? config.spacingX : config.cellWidth),
    spacingY: Math.max(2, config.spacingY > 0 ? config.spacingY : config.cellHeight),
    dotSize: Math.max(1, config.dotSize),
  }
}

export function getTriGridMetrics(config: GridConfig): {
  readonly baseW: number
  readonly heightH: number
  readonly halfW: number
} {
  const baseW = Math.max(2, config.cellWidth)
  const heightH = Math.max(2, config.cellHeight)
  return {
    baseW,
    heightH,
    halfW: baseW / 2,
  }
}

export function cubeRoundAxial(qFrac: number, rFrac: number): GridCellCoord {
  const sFrac = -qFrac - rFrac
  let q = Math.round(qFrac)
  let r = Math.round(rFrac)
  const s = Math.round(sFrac)

  const qDiff = Math.abs(q - qFrac)
  const rDiff = Math.abs(r - rFrac)
  const sDiff = Math.abs(s - sFrac)

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s
  } else if (rDiff > sDiff) {
    r = -q - s
  }

  return { col: q === -0 ? 0 : q, row: r === -0 ? 0 : r }
}

function getStaggeredRhombusCell(
  lx: number,
  ly: number,
  tileW: number,
  tileH: number,
): GridCellCoord {
  const colF = lx / tileW + ly / tileH
  const rowF = ly / tileH - lx / tileW
  return {
    col: Math.floor(colF),
    row: Math.floor(rowF),
  }
}

function getStaggeredRhombusCornerLocal(
  col: number,
  row: number,
  tileW: number,
  tileH: number,
): GridPoint {
  return {
    x: (col - row) * (tileW * 0.5),
    y: (col + row) * (tileH * 0.5),
  }
}

export function isTriangleUp(
  col: number,
  row: number,
  orientation: 'up' | 'down',
): boolean {
  const phase = orientation === 'up' ? 0 : 1
  return (((col + row + phase) % 2) + 2) % 2 === 0
}

export function localToGridCell(local: GridPoint, config: GridConfig): GridCellCoord {
  switch (config.type) {
    case 'square':
    case 'custom': {
      const { strideX, strideY } = getRectGridMetrics(config)
      return {
        col: Math.floor(local.x / strideX),
        row: Math.floor(local.y / strideY),
      }
    }
    case 'isometric': {
      const { tileW, tileH } = getIsoGridMetrics(config)
      return getStaggeredRhombusCell(local.x, local.y, tileW, tileH)
    }
    case 'diamond': {
      const { tileW, tileH } = getDiamondGridMetrics(config)
      return getStaggeredRhombusCell(local.x, local.y, tileW, tileH)
    }
    case 'hexagonal': {
      const size = Math.max(2, config.cellWidth)
      if (config.hexOrientation === 'flat-top') {
        const q = ((2 / 3) * local.x) / size
        const r = ((-1 / 3) * local.x + (SQRT3 / 3) * local.y) / size
        return cubeRoundAxial(q, r)
      }
      const q = ((SQRT3 / 3) * local.x - (1 / 3) * local.y) / size
      const r = ((2 / 3) * local.y) / size
      return cubeRoundAxial(q, r)
    }
    case 'dot': {
      const { spacingX, spacingY } = getDotGridMetrics(config)
      return {
        col: Math.round(local.x / spacingX),
        row: Math.round(local.y / spacingY),
      }
    }
    case 'triangular': {
      const { halfW, heightH } = getTriGridMetrics(config)
      const row = Math.floor(local.y / heightH)
      const fy = local.y / heightH - row
      const k = Math.floor(local.x / halfW)
      const fx = local.x / halfW - k
      const phase = config.triangleOrientation === 'up' ? 0 : 1
      const parity = (((k + row + phase) % 2) + 2) % 2
      const col =
        parity === 0 ? (fx + fy < 1 ? k - 1 : k) : fy < fx ? k : k - 1
      return { col, row }
    }
  }
}

export function canvasToGridCell(pt: GridPoint, config: GridConfig): GridCellCoord {
  return localToGridCell(canvasToGridLocal(pt, config), config)
}

export function gridCellToLocalCenter(cell: GridCellCoord, config: GridConfig): GridPoint {
  switch (config.type) {
    case 'square':
    case 'custom': {
      const { cellW, cellH, strideX, strideY } = getRectGridMetrics(config)
      return {
        x: cell.col * strideX + cellW * 0.5,
        y: cell.row * strideY + cellH * 0.5,
      }
    }
    case 'isometric': {
      const { tileW, tileH } = getIsoGridMetrics(config)
      return getStaggeredRhombusCornerLocal(cell.col + 0.5, cell.row + 0.5, tileW, tileH)
    }
    case 'diamond': {
      const { tileW, tileH } = getDiamondGridMetrics(config)
      return getStaggeredRhombusCornerLocal(cell.col + 0.5, cell.row + 0.5, tileW, tileH)
    }
    case 'hexagonal': {
      const size = Math.max(2, config.cellWidth)
      if (config.hexOrientation === 'flat-top') {
        return {
          x: size * 1.5 * cell.col,
          y: size * SQRT3 * (cell.row + cell.col * 0.5),
        }
      }
      return {
        x: size * SQRT3 * (cell.col + cell.row * 0.5),
        y: size * 1.5 * cell.row,
      }
    }
    case 'dot': {
      const { spacingX, spacingY } = getDotGridMetrics(config)
      return {
        x: cell.col * spacingX,
        y: cell.row * spacingY,
      }
    }
    case 'triangular': {
      const { halfW, heightH } = getTriGridMetrics(config)
      const up = isTriangleUp(cell.col, cell.row, config.triangleOrientation)
      return {
        x: (cell.col + 1) * halfW,
        y: up ? cell.row * heightH + (2 * heightH) / 3 : cell.row * heightH + heightH / 3,
      }
    }
  }
}

export function gridCellToCanvasCenter(cell: GridCellCoord, config: GridConfig): GridPoint {
  return gridLocalToCanvas(gridCellToLocalCenter(cell, config), config)
}

export function getGridCellLocalPolygon(cell: GridCellCoord, config: GridConfig): GridPoint[] {
  switch (config.type) {
    case 'square':
    case 'custom': {
      const { cellW, cellH, strideX, strideY } = getRectGridMetrics(config)
      const x0 = cell.col * strideX
      const y0 = cell.row * strideY
      return [
        { x: x0, y: y0 },
        { x: x0 + cellW, y: y0 },
        { x: x0 + cellW, y: y0 + cellH },
        { x: x0, y: y0 + cellH },
      ]
    }
    case 'isometric': {
      const { tileW, tileH } = getIsoGridMetrics(config)
      return [
        getStaggeredRhombusCornerLocal(cell.col, cell.row, tileW, tileH),
        getStaggeredRhombusCornerLocal(cell.col + 1, cell.row, tileW, tileH),
        getStaggeredRhombusCornerLocal(cell.col + 1, cell.row + 1, tileW, tileH),
        getStaggeredRhombusCornerLocal(cell.col, cell.row + 1, tileW, tileH),
      ]
    }
    case 'diamond': {
      const { tileW, tileH } = getDiamondGridMetrics(config)
      return [
        getStaggeredRhombusCornerLocal(cell.col, cell.row, tileW, tileH),
        getStaggeredRhombusCornerLocal(cell.col + 1, cell.row, tileW, tileH),
        getStaggeredRhombusCornerLocal(cell.col + 1, cell.row + 1, tileW, tileH),
        getStaggeredRhombusCornerLocal(cell.col, cell.row + 1, tileW, tileH),
      ]
    }
    case 'hexagonal': {
      const size = Math.max(2, config.cellWidth)
      const center = gridCellToLocalCenter(cell, config)
      const offsetDeg = config.hexOrientation === 'flat-top' ? 0 : -30
      const pts: GridPoint[] = []
      for (let i = 0; i < 6; i += 1) {
        const theta = (60 * i + offsetDeg) * DEG_TO_RAD
        pts.push({
          x: center.x + size * Math.cos(theta),
          y: center.y + size * Math.sin(theta),
        })
      }
      return pts
    }
    case 'dot': {
      const center = gridCellToLocalCenter(cell, config)
      const r = Math.max(0.5, config.dotSize * 0.5)
      return [
        { x: center.x - r, y: center.y - r },
        { x: center.x + r, y: center.y - r },
        { x: center.x + r, y: center.y + r },
        { x: center.x - r, y: center.y + r },
      ]
    }
    case 'triangular': {
      const { halfW, heightH } = getTriGridMetrics(config)
      const up = isTriangleUp(cell.col, cell.row, config.triangleOrientation)
      const yTop = cell.row * heightH
      const yBot = (cell.row + 1) * heightH
      if (up) {
        return [
          { x: (cell.col + 1) * halfW, y: yTop },
          { x: (cell.col + 2) * halfW, y: yBot },
          { x: cell.col * halfW, y: yBot },
        ]
      }
      return [
        { x: cell.col * halfW, y: yTop },
        { x: (cell.col + 2) * halfW, y: yTop },
        { x: (cell.col + 1) * halfW, y: yBot },
      ]
    }
  }
}

export function getGridCellPolygon(cell: GridCellCoord, config: GridConfig): GridPoint[] {
  return getGridCellLocalPolygon(cell, config).map((pt) => gridLocalToCanvas(pt, config))
}
