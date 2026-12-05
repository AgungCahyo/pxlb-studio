import { describe, expect, it } from 'vitest'
import { STUDIO_LOCALES } from '../../../locale'
import { BUILTIN_THEME_PREVIEWS, SHOWCASE_ARTWORKS, getLandingCopy } from './landingCopy'
import {
  buildHeroTransitionSpecimen,
  buildLabSubjectMesh,
  getHeroSpriteCells,
  getHeroStageMorph,
  getLabSpriteCells,
  updateHeroTransition,
} from './voxelDioramas'

describe('PXLB Digital Craftsmanship landing page copy & 3D builders', () => {
  it('resolves non-empty localized copy across all 14 studio languages', () => {
    for (const locale of STUDIO_LOCALES) {
      const copy = getLandingCopy(locale.id)
      expect(copy.hero.eyebrow.trim().length).toBeGreaterThan(0)
      expect(copy.hero.titleLine1.trim().length).toBeGreaterThan(0)
      expect(copy.hero.titleLine2.trim().length).toBeGreaterThan(0)
      expect(copy.studioSection.tabs.canvas.specs.length).toBeGreaterThanOrEqual(4)
      expect(copy.marketplaceSection.liveItems.length).toBeGreaterThanOrEqual(3)
      expect(copy.marketplaceSection.upcomingItems.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('ships 6 built-in community theme previews and 6 mixed-aspect gallery specimens without cyber-atelier', () => {
    expect(BUILTIN_THEME_PREVIEWS).toHaveLength(6)
    expect(SHOWCASE_ARTWORKS).toHaveLength(6)
    expect(SHOWCASE_ARTWORKS.some((item) => item.src.includes('cyber-atelier'))).toBe(false)
    const aspects = new Set(SHOWCASE_ARTWORKS.map((item) => item.aspect))
    expect(aspects).toEqual(new Set(['3/4', '16/9', '1/1', '4/3']))
    for (const theme of BUILTIN_THEME_PREVIEWS) {
      expect(theme.swatches).toHaveLength(4)
    }
  })

  it('constructs, morphs, and disposes the Hero 2D-to-3D specimen and 2D-3D Lab subjects cleanly', () => {
    expect(getHeroSpriteCells().length).toBeGreaterThan(80)
    expect(getHeroStageMorph('sprite')).toBe(0)
    expect(getHeroStageMorph('relief')).toBe(0.5)
    expect(getHeroStageMorph('volumetric')).toBe(1)

    const hero = buildHeroTransitionSpecimen({ compact: false })
    expect(hero.morphUnits.length).toBeGreaterThan(150)
    updateHeroTransition(hero, 0, 0.26)
    updateHeroTransition(hero, 0.5, 0.26)
    updateHeroTransition(hero, 1, 0.26)
    hero.dispose()

    for (const subject of ['hero', 'gem', 'isle'] as const) {
      expect(getLabSpriteCells(subject).length).toBeGreaterThan(20)
      for (const mode of ['twoD', 'extrude', 'voxel', 'layers'] as const) {
        const built = buildLabSubjectMesh(subject, mode)
        expect(built.group.children.length).toBe(1)
        built.dispose()
      }
    }
  })
})
