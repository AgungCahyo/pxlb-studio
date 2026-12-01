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
