import type { GridConfig } from '@pxlb/document'
import { snapPointToUnifiedGrid } from './grid/gridSnapping'
import { snapPointToPixelGrid } from './grid/perspectiveGuides'

export interface SnapPoint {
  readonly x: number
  readonly y: number
}

export interface GuideSnapContext {
  readonly snapEnabled: boolean
  readonly guides: readonly { readonly orientation: 'horizontal' | 'vertical'; readonly position: number }[]
  readonly customGrid?: {
    readonly enabled: boolean
    readonly width: number
    readonly height: number
    readonly offsetX: number
    readonly offsetY: number
  } | null
  readonly isometricGrid?: { readonly enabled: boolean; readonly size: number } | null
  readonly gridConfig?: GridConfig | null
  readonly gridSnapThreshold?: number
  readonly perspectiveGuides?: {
    readonly enabled: boolean
    readonly lineCount: number
    readonly points: readonly { readonly x: number; readonly y: number }[]
    readonly horizonY?: number
    readonly showHorizon?: boolean
    readonly snapEnabled?: boolean
  } | null
  readonly canvasHeight: number
  readonly threshold?: number
  readonly pixelSnap?: boolean
}

const perspectiveRayVectorCache = new Map<number, Float64Array>()

function getPerspectiveRayVectors(count: number): Float64Array {
  let cached = perspectiveRayVectorCache.get(count)
  if (cached === undefined) {
    cached = new Float64Array(count * 2)
    for (let i = 0; i < count; i += 1) {
      const theta = (i * Math.PI * 2) / count
      cached[i * 2] = Math.cos(theta)
      cached[i * 2 + 1] = Math.sin(theta)
    }
    perspectiveRayVectorCache.set(count, cached)
  }
  return cached
}

/**
 * Unified snapping onto Guide Lines (H/V), Unified Grid System (Square, Iso, Hex, Diamond, Dot, Triangular, Custom),
 * legacy grid descriptors, Perspective horizon & rays, and 1x1 document pixel grid.
 */
export function snapPointToActiveGuides(pt: SnapPoint, ctx: GuideSnapContext): SnapPoint {
  const unifiedActive = Boolean(ctx.gridConfig?.snapEnabled)
  const perspActive = Boolean(ctx.perspectiveGuides?.enabled && ctx.perspectiveGuides?.snapEnabled)
  if (!ctx.snapEnabled && !unifiedActive && !perspActive) {
    if (ctx.pixelSnap) {
      return snapPointToPixelGrid(pt)
    }
    return pt
  }
  const threshold = ctx.threshold ?? 2
  let snappedX = pt.x
  let snappedY = pt.y
  let bestGuideXDist = threshold + 1e-6
  let bestGuideYDist = threshold + 1e-6

  if (ctx.snapEnabled) {
    for (const guide of ctx.guides) {
      if (guide.orientation === 'vertical') {
        const dist = Math.abs(pt.x - guide.position)
        if (dist <= bestGuideXDist) {
          bestGuideXDist = dist
          snappedX = guide.position
        }
      } else {
        const dist = Math.abs(pt.y - guide.position)
        if (dist <= bestGuideYDist) {
          bestGuideYDist = dist
          snappedY = guide.position
        }
      }
    }

    if (
      ctx.gridConfig === undefined &&
      ctx.customGrid?.enabled &&
      ctx.customGrid.width > 0 &&
      ctx.customGrid.height > 0
    ) {
      const gw = Math.max(1, Math.round(ctx.customGrid.width))
      const gh = Math.max(1, Math.round(ctx.customGrid.height))
      const ox = ((Math.round(ctx.customGrid.offsetX) % gw) + gw) % gw
      const oy = ((Math.round(ctx.customGrid.offsetY) % gh) + gh) % gh
      const nearestGridX = Math.round((pt.x - ox) / gw) * gw + ox
      const nearestGridY = Math.round((pt.y - oy) / gh) * gh + oy
      const distX = Math.abs(pt.x - nearestGridX)
      const distY = Math.abs(pt.y - nearestGridY)
      if (distX <= bestGuideXDist) {
        bestGuideXDist = distX
        snappedX = nearestGridX
      }
      if (distY <= bestGuideYDist) {
        bestGuideYDist = distY
        snappedY = nearestGridY
      }
    }
  }

  let bestCandidate: SnapPoint = { x: snappedX, y: snappedY }
  let bestCandidateDist = Math.hypot(bestCandidate.x - pt.x, bestCandidate.y - pt.y)
  const hasOrthogonalSnap =
    ctx.snapEnabled && (bestGuideXDist <= threshold || bestGuideYDist <= threshold)

  if (ctx.gridConfig !== undefined && ctx.gridConfig !== null && ctx.gridConfig.snapEnabled) {
    const res = snapPointToUnifiedGrid(pt, ctx.gridConfig, {
      ...(ctx.gridSnapThreshold !== undefined ? { threshold: ctx.gridSnapThreshold } : {}),
      roundToPixel: true,
    })
    if (res.snapped) {
      const dist = Math.hypot(res.point.x - pt.x, res.point.y - pt.y)
      if (!hasOrthogonalSnap || dist < bestCandidateDist) {
        bestCandidateDist = dist
        bestCandidate = res.point
      }
    }
  } else if (
    ctx.snapEnabled &&
    ctx.gridConfig === undefined &&
    ctx.isometricGrid?.enabled &&
    ctx.isometricGrid.size > 0
  ) {
    const step = Math.max(4, Math.round(ctx.isometricGrid.size))
    const c0Exact = pt.x - 2 * pt.y
    const c1Exact = pt.x + 2 * (pt.y - ctx.canvasHeight)
    const c0Candidates = [Math.floor(c0Exact / step) * step, Math.ceil(c0Exact / step) * step]
    const c1Candidates = [Math.floor(c1Exact / step) * step, Math.ceil(c1Exact / step) * step]

    for (const c0 of c0Candidates) {
      for (const c1 of c1Candidates) {
        const vx = Math.round(0.5 * (c0 + c1) + ctx.canvasHeight)
        const vy = Math.round(0.5 * (vx - c0))
        const dist = Math.hypot(vx - pt.x, vy - pt.y)
        if (dist <= threshold * 1.5 && (!hasOrthogonalSnap || dist < bestCandidateDist)) {
          bestCandidateDist = dist
          bestCandidate = { x: vx, y: vy }
        }
      }
    }

    for (const c0 of c0Candidates) {
      const signed = (pt.x - c0 - 2 * pt.y) / 5
      const projX = Math.round(pt.x - signed)
      const projY = Math.round(pt.y + 2 * signed)
      const dist = Math.hypot(projX - pt.x, projY - pt.y)
      if (dist <= threshold && (!hasOrthogonalSnap || dist < bestCandidateDist)) {
        bestCandidateDist = dist
        bestCandidate = { x: projX, y: projY }
      }
    }
    for (const c1 of c1Candidates) {
      const signed = (pt.x - c1 + 2 * (pt.y - ctx.canvasHeight)) / 5
      const projX = Math.round(pt.x - signed)
      const projY = Math.round(pt.y - 2 * signed)
      const dist = Math.hypot(projX - pt.x, projY - pt.y)
      if (dist <= threshold && (!hasOrthogonalSnap || dist < bestCandidateDist)) {
        bestCandidateDist = dist
        bestCandidate = { x: projX, y: projY }
      }
    }
  }

  if (perspActive && ctx.perspectiveGuides) {
    if (ctx.perspectiveGuides.horizonY !== undefined && ctx.perspectiveGuides.showHorizon !== false) {
      const distY = Math.abs(pt.y - ctx.perspectiveGuides.horizonY)
      if (distY <= threshold) {
        const candidate: SnapPoint = { x: bestCandidate.x, y: ctx.perspectiveGuides.horizonY }
        const dist = Math.hypot(candidate.x - pt.x, candidate.y - pt.y)
        if (!hasOrthogonalSnap || dist <= bestCandidateDist) {
          bestCandidateDist = dist
          bestCandidate = candidate
        }
      }
    }
    if (ctx.perspectiveGuides.points.length > 0) {
      const count = Math.max(4, Math.min(36, Math.round(ctx.perspectiveGuides.lineCount)))
      const rayVecs = getPerspectiveRayVectors(count)
      for (const vp of ctx.perspectiveGuides.points) {
        const dx = pt.x - vp.x
        const dy = pt.y - vp.y
        const r = Math.hypot(dx, dy)
        if (r < 0.5) continue
        for (let i = 0; i < count; i += 1) {
          const ux = rayVecs[i * 2]!
          const uy = rayVecs[i * 2 + 1]!
          const dot = dx * ux + dy * uy
          if (dot <= 0) continue
          const projX = Math.round(vp.x + ux * dot)
          const projY = Math.round(vp.y + uy * dot)
          const dist = Math.hypot(projX - pt.x, projY - pt.y)
          if (dist <= threshold && (!hasOrthogonalSnap || dist < bestCandidateDist)) {
            bestCandidateDist = dist
            bestCandidate = { x: projX, y: projY }
          }
        }
      }
    }
  }

  if (ctx.pixelSnap && !unifiedActive) {
    return snapPointToPixelGrid(bestCandidate)
  }

  return bestCandidate
}
