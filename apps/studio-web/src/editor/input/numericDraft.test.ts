import { describe, expect, it } from 'vitest'
import {
  computeSteppedNumericValue,
  evaluateNumericDraft,
  resolveNumericStep,
} from './numericDraft'

const canvas = { min: 8, max: 512, integer: true as const }

describe('evaluateNumericDraft', () => {
  it('keeps a first digit that is below the minimum so 8 can become 16 or 32', () => {
    expect(evaluateNumericDraft('1', canvas)).toMatchObject({ ok: false, reason: 'below-min' })
    expect(evaluateNumericDraft('16', canvas)).toEqual({ ok: true, value: 16 })
    expect(evaluateNumericDraft('32', canvas)).toEqual({ ok: true, value: 32 })
    expect(evaluateNumericDraft('8', canvas)).toEqual({ ok: true, value: 8 })
  })

  it('accepts a pasted in-range value and rejects a pasted invalid value', () => {
    expect(evaluateNumericDraft('  16 ', canvas)).toEqual({ ok: true, value: 16 })
    expect(evaluateNumericDraft('16px', canvas)).toMatchObject({ ok: false, reason: 'invalid' })
    expect(evaluateNumericDraft('nope', canvas)).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('rejects an empty field', () => {
    expect(evaluateNumericDraft('', canvas)).toMatchObject({ ok: false, reason: 'empty' })
    expect(evaluateNumericDraft('   ', canvas)).toMatchObject({ ok: false, reason: 'empty' })
    expect(evaluateNumericDraft('-', { min: -128, max: 128 })).toMatchObject({ ok: false, reason: 'empty' })
  })

  it('rejects values below the minimum and above the maximum without clamping', () => {
    expect(evaluateNumericDraft('7', canvas)).toMatchObject({
      ok: false,
      reason: 'below-min',
      message: 'Minimum is 8',
    })
    expect(evaluateNumericDraft('513', canvas)).toMatchObject({
      ok: false,
      reason: 'above-max',
      message: 'Maximum is 512',
    })
  })

  it('rejects decimals for integer fields and accepts them when decimals are allowed', () => {
    expect(evaluateNumericDraft('16.5', canvas)).toMatchObject({ ok: false, reason: 'decimal' })
    expect(evaluateNumericDraft('16.5', { min: 0, max: 32, integer: false })).toEqual({
      ok: true,
      value: 16.5,
    })
    expect(evaluateNumericDraft('1.', { integer: false })).toEqual({ ok: true, value: 1 })
  })

  it('rejects negatives only when they fall outside the allowed range', () => {
    expect(evaluateNumericDraft('-16', canvas)).toMatchObject({ ok: false, reason: 'below-min' })
    expect(evaluateNumericDraft('-16', { min: -128, max: 128, integer: true })).toEqual({
      ok: true,
      value: -16,
    })
  })
})

describe('resolveNumericStep & computeSteppedNumericValue', () => {
  it('applies Shift coarse multiplier (10x) and Alt fine step safely', () => {
    expect(resolveNumericStep({ step: 1, integer: true })).toBe(1)
    expect(resolveNumericStep({ step: 1, integer: true, shiftKey: true })).toBe(10)
    expect(resolveNumericStep({ step: 5, integer: true, altKey: true })).toBe(1)
    expect(resolveNumericStep({ step: 1, integer: false, altKey: true })).toBe(0.1)
    expect(resolveNumericStep({ step: 0.05, fineStep: 0.01, integer: false, altKey: true })).toBe(0.01)
  })

  it('steps values cleanly within [min, max] bounds and rounds decimal drift', () => {
    expect(computeSteppedNumericValue(10, 1, { min: 0, max: 100, shiftKey: true })).toBe(20)
    expect(computeSteppedNumericValue(96, 1, { min: 0, max: 100, shiftKey: true })).toBe(100)
    expect(computeSteppedNumericValue(4, -1, { min: 0, max: 100, shiftKey: true })).toBe(0)
    expect(
      computeSteppedNumericValue(1.0, 1, {
        min: 0.2,
        max: 3,
        integer: false,
        step: 0.05,
        fineStep: 0.01,
        altKey: true,
      }),
    ).toBe(1.01)
  })
})
