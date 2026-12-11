import type { GridConfig } from '@pxlb/document'
import { parseGridColorToRgba } from './gridConfig'
import {
  computeLocalVisibleBounds,
  getDiamondGridMetrics,
  getDotGridMetrics,
  getEffectiveRotationRad,
  getIsoGridMetrics,
  getRectGridMetrics,
  getTriGridMetrics,
  type GridBounds,
} from './gridGeometry'

export interface GridRenderViewport {
  readonly docWidth: number
  readonly docHeight: number
  readonly zoom: number
  readonly originScreenX?: number
  readonly originScreenY?: number
  readonly visibleBounds?: GridBounds
  readonly clipToDocument?: boolean
  readonly showOriginMarker?: boolean
}

export interface GridDrawStats {
  readonly rendered: boolean
  readonly primitives: number
  readonly lodStep: number
}

const MAX_LINE_ITERATIONS = 1600
const MAX_CELL_ITERATIONS = 3600

function computeLodStep(screenSpacing: number, minScreenPx = 4): number {
  if (!Number.isFinite(screenSpacing) || screenSpacing <= 0) return 1
  if (screenSpacing >= minScreenPx) return 1
  return Math.max(1, Math.pow(2, Math.ceil(Math.log2(minScreenPx / screenSpacing))))
}

function drawOriginCrosshair(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  color: string,
): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(screenX - 6, screenY)
  ctx.lineTo(screenX + 6, screenY)
  ctx.moveTo(screenX, screenY - 6)
  ctx.lineTo(screenX, screenY + 6)
  ctx.stroke()
  ctx.restore()
}

export function drawUnifiedGridOverlay(
  ctx: CanvasRenderingContext2D,
  config: GridConfig,
  viewport: GridRenderViewport,
): GridDrawStats {
  if (!config.visible || config.opacity <= 0 || viewport.zoom <= 0) {
    return { rendered: false, primitives: 0, lodStep: 1 }
  }

  const originScreenX = viewport.originScreenX ?? 0
  const originScreenY = viewport.originScreenY ?? 0
  const zoom = viewport.zoom
  const docWidth = Math.max(1, viewport.docWidth)
  const docHeight = Math.max(1, viewport.docHeight)

  const rawBounds: GridBounds = viewport.visibleBounds ?? {
    minX: 0,
    minY: 0,
    maxX: docWidth,
    maxY: docHeight,
  }
  const cullBounds: GridBounds = {
    minX: Math.max(0, rawBounds.minX),
    minY: Math.max(0, rawBounds.minY),
    maxX: Math.min(docWidth, rawBounds.maxX),
    maxY: Math.min(docHeight, rawBounds.maxY),
  }
  if (cullBounds.maxX <= cullBounds.minX || cullBounds.maxY <= cullBounds.minY) {
    return { rendered: false, primitives: 0, lodStep: 1 }
  }

  const localBounds = computeLocalVisibleBounds(cullBounds, config)
  const strokeColor = parseGridColorToRgba(config.color, config.opacity)
  const rotRad = getEffectiveRotationRad(config)
  const useTransform = rotRad !== 0
  const snapPx = !useTransform && Math.abs(config.lineThickness - 1) < 0.05

  let primitives = 0
  let lodStep = 1

  ctx.save()
  if (viewport.clipToDocument !== false) {
    ctx.beginPath()
    ctx.rect(originScreenX, originScreenY, docWidth * zoom, docHeight * zoom)
    ctx.clip()
  }

  if (useTransform) {
    ctx.translate(originScreenX + config.originX * zoom, originScreenY + config.originY * zoom)
    ctx.rotate(rotRad)
    ctx.translate(config.offsetX * zoom, config.offsetY * zoom)
  }

  const toScreenX = (lx: number): number =>
    useTransform ? lx * zoom : originScreenX + (config.originX + config.offsetX + lx) * zoom
  const toScreenY = (ly: number): number =>
    useTransform ? ly * zoom : originScreenY + (config.originY + config.offsetY + ly) * zoom

  ctx.strokeStyle = strokeColor
  ctx.fillStyle = strokeColor
  ctx.lineWidth = Math.max(0.5, config.lineThickness)

  switch (config.type) {
    case 'square':
    case 'custom': {
      const { cellW, cellH, strideX, strideY } = getRectGridMetrics(config)
      const lodX = computeLodStep(strideX * zoom, 4)
      const lodY = computeLodStep(strideY * zoom, 4)
      lodStep = Math.max(lodX, lodY)
      const hasGutterX = config.spacingX > 0 && lodX === 1
      const hasGutterY = config.spacingY > 0 && lodY === 1

      const cStart = Math.floor(localBounds.minX / strideX) - 1
      const cEnd = Math.ceil(localBounds.maxX / strideX) + 1
      const rStart = Math.floor(localBounds.minY / strideY) - 1
      const rEnd = Math.ceil(localBounds.maxY / strideY) + 1

      const xSpanStart = toScreenX(localBounds.minX)
      const xSpanEnd = toScreenX(localBounds.maxX)
      const ySpanStart = toScreenY(localBounds.minY)
      const ySpanEnd = toScreenY(localBounds.maxY)

      if (hasGutterX || hasGutterY) {
        const colsCount = Math.ceil((cEnd - cStart) / lodX)
        const rowsCount = Math.ceil((rEnd - rStart) / lodY)
        const step = colsCount * rowsCount > MAX_CELL_ITERATIONS ? 2 : 1
        ctx.beginPath()
        for (let r = rStart; r <= rEnd; r += step) {
          const sy0 = toScreenY(r * strideY)
          const sh = Math.max(1, cellH * zoom)
          for (let c = cStart; c <= cEnd; c += step) {
            const sx0 = toScreenX(c * strideX)
            const sw = Math.max(1, cellW * zoom)
            const px = snapPx ? Math.round(sx0) + 0.5 : sx0
            const py = snapPx ? Math.round(sy0) + 0.5 : sy0
            ctx.rect(px, py, sw, sh)
            primitives += 1
          }
        }
        ctx.stroke()
      } else {
        const effStepX = lodX * Math.max(1, Math.ceil((cEnd - cStart) / MAX_LINE_ITERATIONS))
        const effStepY = lodY * Math.max(1, Math.ceil((rEnd - rStart) / MAX_LINE_ITERATIONS))
        lodStep = Math.max(effStepX, effStepY)
        ctx.beginPath()
        const alignedCStart = Math.floor(cStart / effStepX) * effStepX
        for (let c = alignedCStart; c <= cEnd; c += effStepX) {
          const sx = toScreenX(c * strideX)
          const px = snapPx ? Math.round(sx) + 0.5 : sx
          ctx.moveTo(px, ySpanStart)
          ctx.lineTo(px, ySpanEnd)
          primitives += 1
        }
        const alignedRStart = Math.floor(rStart / effStepY) * effStepY
        for (let r = alignedRStart; r <= rEnd; r += effStepY) {
          const sy = toScreenY(r * strideY)
          const py = snapPx ? Math.round(sy) + 0.5 : sy
          ctx.moveTo(xSpanStart, py)
          ctx.lineTo(xSpanEnd, py)
          primitives += 1
        }
        ctx.stroke()
      }
      break
    }

    case 'isometric':
    case 'diamond': {
      const { tileW, tileH } =
        config.type === 'isometric' ? getIsoGridMetrics(config) : getDiamondGridMetrics(config)
      const diagPitchScreen = Math.min(tileW, tileH) * zoom * 0.5
      lodStep = computeLodStep(diagPitchScreen, 4)

      const cMin = Math.floor(localBounds.minX / tileW + localBounds.minY / tileH) - 1
      const cMax = Math.ceil(localBounds.maxX / tileW + localBounds.maxY / tileH) + 1
      const rMin = Math.floor(localBounds.minY / tileH - localBounds.maxX / tileW) - 1
      const rMax = Math.ceil(localBounds.maxY / tileH - localBounds.minX / tileW) + 1

      const cStep = lodStep * Math.max(1, Math.ceil((cMax - cMin) / MAX_LINE_ITERATIONS))
      const rStep = lodStep * Math.max(1, Math.ceil((rMax - rMin) / MAX_LINE_ITERATIONS))
      lodStep = Math.max(cStep, rStep)

      const y0 = localBounds.minY
      const y1 = localBounds.maxY
      const ratioSlope = tileW / tileH

      ctx.beginPath()
      const alignedCMin = Math.floor(cMin / cStep) * cStep
      for (let c = alignedCMin; c <= cMax; c += cStep) {
        const xAtY0 = c * tileW - y0 * ratioSlope
        const xAtY1 = c * tileW - y1 * ratioSlope
        ctx.moveTo(toScreenX(xAtY0), toScreenY(y0))
        ctx.lineTo(toScreenX(xAtY1), toScreenY(y1))
        primitives += 1
      }
      const alignedRMin = Math.floor(rMin / rStep) * rStep
      for (let r = alignedRMin; r <= rMax; r += rStep) {
        const xAtY0 = -r * tileW + y0 * ratioSlope
        const xAtY1 = -r * tileW + y1 * ratioSlope
        ctx.moveTo(toScreenX(xAtY0), toScreenY(y0))
        ctx.lineTo(toScreenX(xAtY1), toScreenY(y1))
        primitives += 1
      }
      ctx.stroke()

      // Alignment guides for isometric drawing: subtle vertical column/vertex axes & center crosshair
      if (config.type === 'isometric' && config.isoShowGuides) {
        const guideStep = tileW * 0.5 * cStep
        if (guideStep * zoom >= 8) {
          ctx.save()
          ctx.strokeStyle = parseGridColorToRgba(config.color, Math.min(100, config.opacity * 0.7))
          ctx.lineWidth = 1
          ctx.setLineDash([4, 4])
          ctx.beginPath()
          const gxStart = Math.floor(localBounds.minX / guideStep) * guideStep
          for (let gx = gxStart; gx <= localBounds.maxX; gx += guideStep * 2) {
            const sx = Math.round(toScreenX(gx)) + 0.5
            ctx.moveTo(sx, toScreenY(y0))
            ctx.lineTo(sx, toScreenY(y1))
            primitives += 1
          }
          ctx.stroke()
          ctx.restore()
        }
      }
      break
    }

    case 'hexagonal': {
      const size = Math.max(2, config.cellWidth)
      const screenSize = size * zoom
      if (screenSize < 3) {
        // Too dense at this zoom level; skip smoothly instead of muddying canvas
        break
      }
      const sqrt3 = Math.sqrt(3)
      const isFlat = config.hexOrientation === 'flat-top'
      const approxCols = Math.ceil((localBounds.maxX - localBounds.minX) / (size * 1.5)) + 2
      const approxRows = Math.ceil((localBounds.maxY - localBounds.minY) / (size * 1.5)) + 2
      if (approxCols * approxRows > MAX_CELL_ITERATIONS) {
        lodStep = Math.ceil(Math.sqrt((approxCols * approxRows) / MAX_CELL_ITERATIONS))
      }

      // Precompute the 6 local vertex offsets once (scaled to screen space) to avoid ~25k object allocs/draw
      const baseScreenX = useTransform ? 0 : originScreenX + (config.originX + config.offsetX) * zoom
      const baseScreenY = useTransform ? 0 : originScreenY + (config.originY + config.offsetY) * zoom
      const angleOffset = isFlat ? 0 : Math.PI / 6
      const vx0 = size * Math.cos(angleOffset) * zoom
      const vy0 = size * Math.sin(angleOffset) * zoom
      const vx1 = size * Math.cos(angleOffset + Math.PI / 3) * zoom
      const vy1 = size * Math.sin(angleOffset + Math.PI / 3) * zoom
      const vx2 = size * Math.cos(angleOffset + (Math.PI * 2) / 3) * zoom
      const vy2 = size * Math.sin(angleOffset + (Math.PI * 2) / 3) * zoom
      const vx3 = -vx0
      const vy3 = -vy0
      const vx4 = -vx1
      const vy4 = -vy1
      const vx5 = -vx2
      const vy5 = -vy2

      ctx.beginPath()
      if (isFlat) {
        const qMin = Math.floor(localBounds.minX / (size * 1.5)) - 1
        const qMax = Math.ceil(localBounds.maxX / (size * 1.5)) + 1
        const stepQ = size * 1.5 * zoom
        const stepHalfR = size * sqrt3 * 0.5 * zoom
        const stepR = size * sqrt3 * zoom
        for (let q = qMin; q <= qMax; q += lodStep) {
          const rShift = q * 0.5
          const rMin = Math.floor(localBounds.minY / (size * sqrt3) - rShift) - 1
          const rMax = Math.ceil(localBounds.maxY / (size * sqrt3) - rShift) + 1
          const cx = baseScreenX + q * stepQ
          const cyBase = baseScreenY + q * stepHalfR
          for (let r = rMin; r <= rMax; r += lodStep) {
            const cy = cyBase + r * stepR
            ctx.moveTo(cx + vx0, cy + vy0)
            ctx.lineTo(cx + vx1, cy + vy1)
            ctx.lineTo(cx + vx2, cy + vy2)
            ctx.lineTo(cx + vx3, cy + vy3)
            ctx.lineTo(cx + vx4, cy + vy4)
            ctx.lineTo(cx + vx5, cy + vy5)
            ctx.closePath()
            primitives += 1
          }
        }
      } else {
        const rMin = Math.floor(localBounds.minY / (size * 1.5)) - 1
        const rMax = Math.ceil(localBounds.maxY / (size * 1.5)) + 1
        const stepR = size * 1.5 * zoom
        const stepHalfQ = size * sqrt3 * 0.5 * zoom
        const stepQ = size * sqrt3 * zoom
        for (let r = rMin; r <= rMax; r += lodStep) {
          const qShift = r * 0.5
          const qMin = Math.floor(localBounds.minX / (size * sqrt3) - qShift) - 1
          const qMax = Math.ceil(localBounds.maxX / (size * sqrt3) - qShift) + 1
          const cy = baseScreenY + r * stepR
          const cxBase = baseScreenX + r * stepHalfQ
          for (let q = qMin; q <= qMax; q += lodStep) {
            const cx = cxBase + q * stepQ
            ctx.moveTo(cx + vx0, cy + vy0)
            ctx.lineTo(cx + vx1, cy + vy1)
            ctx.lineTo(cx + vx2, cy + vy2)
            ctx.lineTo(cx + vx3, cy + vy3)
            ctx.lineTo(cx + vx4, cy + vy4)
            ctx.lineTo(cx + vx5, cy + vy5)
            ctx.closePath()
            primitives += 1
          }
        }
      }
      ctx.stroke()
      break
    }

    case 'dot': {
      const { spacingX, spacingY, dotSize } = getDotGridMetrics(config)
      const lodX = computeLodStep(spacingX * zoom, 5)
      const lodY = computeLodStep(spacingY * zoom, 5)
      const cStart = Math.floor(localBounds.minX / spacingX) - 1
      const cEnd = Math.ceil(localBounds.maxX / spacingX) + 1
      const rStart = Math.floor(localBounds.minY / spacingY) - 1
      const rEnd = Math.ceil(localBounds.maxY / spacingY) + 1

      const colsCount = Math.ceil((cEnd - cStart) / lodX)
      const rowsCount = Math.ceil((rEnd - rStart) / lodY)
      const extraStride =
        colsCount * rowsCount > MAX_CELL_ITERATIONS
          ? Math.ceil(Math.sqrt((colsCount * rowsCount) / MAX_CELL_ITERATIONS))
          : 1
      const stepX = lodX * extraStride
      const stepY = lodY * extraStride
      lodStep = Math.max(stepX, stepY)

      const radius = Math.max(0.75, dotSize * 0.5 * Math.min(2.5, Math.max(0.8, zoom * 0.35)))
      const alignedCStart = Math.floor(cStart / stepX) * stepX
      const alignedRStart = Math.floor(rStart / stepY) * stepY

      if (radius <= 1.25) {
        const side = Math.max(1, Math.round(radius * 2))
        const half = side * 0.5
        for (let r = alignedRStart; r <= rEnd; r += stepY) {
          const py = toScreenY(r * spacingY) - half
          for (let c = alignedCStart; c <= cEnd; c += stepX) {
            const px = toScreenX(c * spacingX) - half
            ctx.fillRect(px, py, side, side)
            primitives += 1
          }
        }
      } else {
        ctx.beginPath()
        for (let r = alignedRStart; r <= rEnd; r += stepY) {
          const py = toScreenY(r * spacingY)
          for (let c = alignedCStart; c <= cEnd; c += stepX) {
            const px = toScreenX(c * spacingX)
            ctx.moveTo(px + radius, py)
            ctx.arc(px, py, radius, 0, Math.PI * 2)
            primitives += 1
          }
        }
        ctx.fill()
      }
      break
    }

    case 'triangular': {
      const { baseW, heightH, halfW } = getTriGridMetrics(config)
      lodStep = computeLodStep(Math.min(halfW, heightH) * zoom, 4)

      const effW = baseW * lodStep
      const effHalfW = halfW * lodStep
      const effH = heightH * lodStep

      const rMin = Math.floor(localBounds.minY / effH) - 1
      const rMax = Math.ceil(localBounds.maxY / effH) + 1
      const rowSpanStep = Math.max(1, Math.ceil((rMax - rMin) / MAX_LINE_ITERATIONS))
      lodStep *= rowSpanStep
      const stepW = baseW * lodStep
      const stepHalfW = halfW * lodStep
      const stepH = heightH * lodStep

      const yStart = localBounds.minY
      const yEnd = localBounds.maxY
      const xSpanStart = toScreenX(localBounds.minX)
      const xSpanEnd = toScreenX(localBounds.maxX)

      ctx.beginPath()
      for (let r = Math.floor(localBounds.minY / stepH) - 1; r <= Math.ceil(localBounds.maxY / stepH) + 1; r += 1) {
        const sy = toScreenY(r * stepH)
        const py = snapPx ? Math.round(sy) + 0.5 : sy
        ctx.moveTo(xSpanStart, py)
        ctx.lineTo(xSpanEnd, py)
        primitives += 1
      }

      const slope = stepHalfW / stepH
      const phaseOffset = config.triangleOrientation === 'up' ? stepHalfW : 0
      const posMinX = localBounds.minX - yEnd * slope - phaseOffset
      const posMaxX = localBounds.maxX - yStart * slope - phaseOffset
      const kPosMin = Math.floor(posMinX / stepW) - 1
      const kPosMax = Math.ceil(posMaxX / stepW) + 1
      const diagPosStep = Math.max(1, Math.ceil((kPosMax - kPosMin) / MAX_LINE_ITERATIONS))
      for (let k = kPosMin; k <= kPosMax; k += diagPosStep) {
        const x0 = k * stepW + phaseOffset
        ctx.moveTo(toScreenX(x0 + yStart * slope), toScreenY(yStart))
        ctx.lineTo(toScreenX(x0 + yEnd * slope), toScreenY(yEnd))
        primitives += 1
      }

      const negMinX = localBounds.minX + yStart * slope - phaseOffset
      const negMaxX = localBounds.maxX + yEnd * slope - phaseOffset
      const kNegMin = Math.floor(negMinX / stepW) - 1
      const kNegMax = Math.ceil(negMaxX / stepW) + 1
      const diagNegStep = Math.max(1, Math.ceil((kNegMax - kNegMin) / MAX_LINE_ITERATIONS))
      for (let k = kNegMin; k <= kNegMax; k += diagNegStep) {
        const x0 = k * stepW + phaseOffset
        ctx.moveTo(toScreenX(x0 - yStart * slope), toScreenY(yStart))
        ctx.lineTo(toScreenX(x0 - yEnd * slope), toScreenY(yEnd))
        primitives += 1
      }
      ctx.stroke()
      void effW
      void effHalfW
      void effH
      break
    }
  }

  if (
    viewport.showOriginMarker &&
    (config.originX !== 0 || config.originY !== 0 || config.offsetX !== 0 || config.offsetY !== 0)
  ) {
    if (useTransform) {
      drawOriginCrosshair(ctx, 0, 0, parseGridColorToRgba(config.color, 95))
    } else {
      drawOriginCrosshair(ctx, toScreenX(0), toScreenY(0), parseGridColorToRgba(config.color, 95))
    }
  }

  ctx.restore()
  return { rendered: primitives > 0, primitives, lodStep }
}
