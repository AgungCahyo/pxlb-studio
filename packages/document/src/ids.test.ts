import { describe, expect, it } from 'vitest'
import { createDeterministicIdFactory, createIdFactory } from './ids'

describe('id factories', () => {
  it('produces unique ids inside one factory', () => {
    const factory = createIdFactory('test', 'seed-a')
    const ids = Array.from({ length: 100 }, () => factory('cel'))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('keeps ids unique across factories created in the same run', () => {
    const first = createIdFactory('test', 'seed-a')
    const second = createIdFactory('test', 'seed-b')
    const ids = [
      ...Array.from({ length: 25 }, () => first('cel')),
      ...Array.from({ length: 25 }, () => second('cel')),
    ]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('embeds an explicit seed so an imported factory is identifiable', () => {
    const factory = createIdFactory('imported', 'legacy-v3')
    expect(factory('frame')).toContain('imported_frame_')
    expect(factory('frame')).toContain('legacy-v3')
  })

  it('keeps deterministic factories stable for tests', () => {
    const first = createDeterministicIdFactory(7)
    const second = createDeterministicIdFactory(7)
    expect([first('a'), first('b')]).toEqual([second('a'), second('b')])
  })
})
