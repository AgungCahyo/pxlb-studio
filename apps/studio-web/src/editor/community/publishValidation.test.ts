import { describe, expect, it } from 'vitest'
import {
  COMMUNITY_COVER_MAX_EDGE,
  COMMUNITY_COVER_MAX_PIXELS,
  validateCommunityCoverSize,
} from './useCommunityBridge'

describe('community publish cover validation', () => {
  it('accepts valid canvas dimensions within max edge and area limits', () => {
    expect(validateCommunityCoverSize(32, 32)).toBeNull()
    expect(validateCommunityCoverSize(512, 512)).toBeNull()
    expect(validateCommunityCoverSize(1024, 256)).toBeNull()
    expect(COMMUNITY_COVER_MAX_EDGE).toBe(1024)
    expect(COMMUNITY_COVER_MAX_PIXELS).toBe(512 * 512)
  })

  it('rejects zero, negative, non-finite, over-edge, and over-area covers', () => {
    expect(validateCommunityCoverSize(0, 32)).not.toBeNull()
    expect(validateCommunityCoverSize(32, 0)).not.toBeNull()
    expect(validateCommunityCoverSize(-8, 8)).not.toBeNull()
    expect(validateCommunityCoverSize(Number.NaN, 16)).not.toBeNull()
    expect(validateCommunityCoverSize(1025, 16)).not.toBeNull()
    expect(validateCommunityCoverSize(16, 1025)).not.toBeNull()
    expect(validateCommunityCoverSize(1024, 512)).not.toBeNull()
  })
})
