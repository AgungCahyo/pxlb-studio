import { describe, expect, it } from 'vitest'
import { canvasFontShorthand, indexedTextSample } from './pixquareTools'

describe('canvasFontShorthand', () => {
  it('leaves generic families unquoted and quotes imported names', () => {
    expect(canvasFontShorthand(10.4, 'monospace')).toBe('10px monospace')
    expect(canvasFontShorthand(12, 'sans-serif')).toBe('12px sans-serif')
    expect(canvasFontShorthand(8, 'Pixel Font')).toBe('8px "Pixel Font"')
    expect(canvasFontShorthand(8, 'Quote "Mark"')).toBe('8px "Quote \\"Mark\\""')
  })

  it('falls back when the family is blank and clamps the size to 4px', () => {
    expect(canvasFontShorthand(1, '  ')).toBe('4px sans-serif')
  })
})

describe('indexedTextSample', () => {
  const text = { r: 255, g: 0, b: 0 }
  const dest = { r: 0, g: 0, b: 255 }

  it('drops coverage below the threshold when anti-aliasing is off', () => {
    expect(indexedTextSample(100, false, 128, text, dest)).toBeNull()
    expect(indexedTextSample(128, false, 128, text, dest)).toEqual(text)
  })

  it('blends anti-aliased coverage into the destination pixel', () => {
    expect(indexedTextSample(128, true, 128, text, dest)).toEqual({ r: 128, g: 0, b: 127 })
  })

  it('keeps a transparent destination empty until coverage is strong', () => {
    expect(indexedTextSample(40, true, 128, text, null)).toBeNull()
    expect(indexedTextSample(96, true, 128, text, null)).toEqual(text)
  })
})
