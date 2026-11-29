import type { Point } from '../model'

/** Sub-pixel position in document space (not floored). */
export interface FloatPoint {
  readonly x: number
  readonly y: number
}

/**
 * Chords shorter than this (document px) are emitted as a single pixel target and
 * rasterised by plain Bresenham downstream, exactly like the legacy behaviour.
 */
export const STROKE_CURVE_MIN_CHORD = 3
/** Distance between emitted samples along a curved segment (document px). */
export const STROKE_CURVE_STEP = 2
/** Carry the previous tangent only when it is within ~60° of the new chord. */
export const STROKE_TANGENT_MIN_COS = 0.5

/** Absorbs floating-point error so an axis-aligned stroke at integer y does not drop a pixel. */
const PIXEL_EPSILON = 1e-9

export interface StrokePathState {
  last: FloatPoint
  /** Unit tangent at `last`, or null when unknown (stroke start / short chords / sharp corner). */
  tangent: FloatPoint | null
}

export function createStrokePath(start: FloatPoint): StrokePathState {
  return { last: start, tangent: null }
}

/**
 * Extends the stroke to `to` and returns the ordered pixel targets to feed to the
 * rasteriser. The path is a causal, tangent-continuous quadratic that passes through
 * every input sample (no lag, no shrinking). The final element is always floor(to).
 */
export function extendStrokePath(state: StrokePathState, to: FloatPoint): Point[] {
  const a = state.last
  const end: Point = { x: Math.floor(to.x), y: Math.floor(to.y) }
  const dx = to.x - a.x
  const dy = to.y - a.y
  const length = Math.hypot(dx, dy)
  if (!Number.isFinite(length)) return [end]

  if (length < STROKE_CURVE_MIN_CHORD) {
    state.last = to
    state.tangent = null
    return [end]
  }

  const dir = { x: dx / length, y: dy / length }
  let control: FloatPoint = { x: (a.x + to.x) / 2, y: (a.y + to.y) / 2 }
  let curved = false
  const tangent = state.tangent
  if (tangent !== null && tangent.x * dir.x + tangent.y * dir.y > STROKE_TANGENT_MIN_COS) {
    control = { x: a.x + (tangent.x * length) / 2, y: a.y + (tangent.y * length) / 2 }
    curved = true
  }

  const steps = Math.max(2, Math.ceil(length / STROKE_CURVE_STEP))
  const out: Point[] = []
  let prev: Point | null = null
  for (let k = 1; k <= steps; k += 1) {
    const t = k / steps
    const u = 1 - t
    const px = u * u * a.x + 2 * u * t * control.x + t * t * to.x
    const py = u * u * a.y + 2 * u * t * control.y + t * t * to.y
    const pixel: Point = k === steps ? end : { x: Math.floor(px + PIXEL_EPSILON), y: Math.floor(py + PIXEL_EPSILON) }
    if (k === steps || prev === null || prev.x !== pixel.x || prev.y !== pixel.y) {
      out.push(pixel)
      prev = pixel
    }
  }

  let nextTangent = dir
  if (curved) {
    const tx = to.x - control.x
    const ty = to.y - control.y
    const tl = Math.hypot(tx, ty)
    if (tl > 1e-9) nextTangent = { x: tx / tl, y: ty / tl }
  }
  state.last = to
  state.tangent = nextTangent
  return out
}
