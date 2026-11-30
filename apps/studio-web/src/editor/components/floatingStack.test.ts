import { describe, expect, it } from 'vitest'
import {
  FLOATING_Z_BASE,
  bringFloatingSurface,
  floatingZIndex,
  frontFloatingSurface,
  releaseFloatingSurface,
  resetFloatingStack,
} from './floatingStack'

describe('floating stack', () => {
  it('raises the last activated surface without collisions', () => {
    resetFloatingStack()
    bringFloatingSurface('text')
    bringFloatingSurface('outline')
    bringFloatingSurface('levels')
    expect(floatingZIndex('text')).toBe(FLOATING_Z_BASE)
    expect(floatingZIndex('outline')).toBe(FLOATING_Z_BASE + 1)
    expect(floatingZIndex('levels')).toBe(FLOATING_Z_BASE + 2)
    expect(frontFloatingSurface()).toBe('levels')

    bringFloatingSurface('text')
    expect(floatingZIndex('text')).toBe(FLOATING_Z_BASE + 2)
    expect(floatingZIndex('outline')).toBe(FLOATING_Z_BASE)
    expect(floatingZIndex('levels')).toBe(FLOATING_Z_BASE + 1)
    expect(frontFloatingSurface()).toBe('text')

    releaseFloatingSurface('text')
    expect(frontFloatingSurface()).toBe('levels')
    expect(floatingZIndex('text')).toBe(FLOATING_Z_BASE)
  })
})
