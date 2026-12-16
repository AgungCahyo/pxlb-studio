export interface NumericConstraint {
  readonly min?: number
  readonly max?: number
  /** Whole numbers are required unless this is false. */
  readonly integer?: boolean
}

export type NumericRejectReason = 'empty' | 'invalid' | 'decimal' | 'below-min' | 'above-max'

export type NumericCommit =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly reason: NumericRejectReason; readonly message: string }

const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

/**
 * Parse a numeric draft without clamping.
 * Incomplete values ("", "-", "1" while the minimum is 8) stay uncommitted.
 */
import { translateActive } from '../locale'

export function evaluateNumericDraft(
  raw: string,
  constraint: NumericConstraint = {},
): NumericCommit {
  const text = raw.trim()
  if (text === '' || text === '-' || text === '+' || text === '.' || text === '-.' || text === '+.') {
    return { ok: false, reason: 'empty', message: translateActive('num.enterNumber') }
  }
  if (!NUMBER_PATTERN.test(text)) {
    return { ok: false, reason: 'invalid', message: translateActive('num.enterNumber') }
  }
  const value = Number(text)
  if (!Number.isFinite(value)) {
    return { ok: false, reason: 'invalid', message: translateActive('num.enterNumber') }
  }
  if (constraint.integer !== false && !Number.isInteger(value)) {
    return { ok: false, reason: 'decimal', message: translateActive('num.enterWhole') }
  }
  if (constraint.min !== undefined && value < constraint.min) {
    return { ok: false, reason: 'below-min', message: translateActive('num.minVal', { min: constraint.min }) }
  }
  if (constraint.max !== undefined && value > constraint.max) {
    return { ok: false, reason: 'above-max', message: translateActive('num.maxVal', { max: constraint.max }) }
  }
  return { ok: true, value }
}

export interface NumericStepOptions {
  readonly step?: number
  readonly fineStep?: number
  readonly coarseMultiplier?: number
  readonly integer?: boolean
  readonly min?: number
  readonly max?: number
  readonly shiftKey?: boolean
  readonly altKey?: boolean
}

export function resolveNumericStep(options: NumericStepOptions): number {
  const step = options.step ?? 1
  const coarseMultiplier = options.coarseMultiplier ?? 10
  const integer = options.integer !== false
  if (options.shiftKey) {
    return step * coarseMultiplier
  }
  if (options.altKey) {
    if (options.fineStep !== undefined) return options.fineStep
    if (!integer) return Math.max(0.001, Number((step / 10).toPrecision(4)))
    return Math.min(1, step)
  }
  return step
}

export function computeSteppedNumericValue(
  current: number,
  direction: 1 | -1,
  options: NumericStepOptions,
): number {
  const delta = resolveNumericStep(options)
  const integer = options.integer !== false
  let next = current + direction * delta
  if (integer) {
    next = Math.round(next)
  } else {
    next = Number(next.toFixed(6))
  }
  if (options.min !== undefined) next = Math.max(options.min, next)
  if (options.max !== undefined) next = Math.min(options.max, next)
  return Object.is(next, -0) ? 0 : next
}

