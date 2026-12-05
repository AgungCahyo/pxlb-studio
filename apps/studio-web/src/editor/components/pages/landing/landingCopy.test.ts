import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STUDIO_LOCALES } from '../../../locale'
import {
  BUILTIN_THEME_PREVIEWS,
  SHOWCASE_ARTWORKS,
  getBuiltinThemePreviews,
  getLandingCopy,
  getShowcaseArtworks,
} from './landingCopy'
import {
  WORLD_MOOD_PALETTES,
  paintAnimatedArtistSpriteSheet,
  paintCelestialTexture,
  paintCloudsTexture,
  paintDistantHillsTexture,
  paintForegroundGrassTexture,
  paintForegroundPropTexture,
  paintForegroundTreeTexture,
  paintMidgroundSegmentTexture,
  paintMotesTexture,
  paintMountainsTexture,
  paintSkyTexture,
  paintSmokePuffTexture,
} from './pixelWorldArt'

describe('PXLB Immersive Pixel World landing copy & layered pixel-art generators', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('resolves localized copy across all 14 locales with complete SEO, HUD, studio, community, marketplace, artwork, and theme strings', () => {
    const en = getLandingCopy('en')
    expect(en.nav.studio).toBe('Studio')
    expect(en.nav.community).toBe('Community')
    expect(en.nav.marketplace).toBe('Marketplace')

    for (const locale of STUDIO_LOCALES) {
      const copy = getLandingCopy(locale.id)
      expect(copy.seo.title.trim().length).toBeGreaterThan(0)
      expect(copy.seo.description.trim().length).toBeGreaterThan(0)
      expect(copy.nav.world.trim().length).toBeGreaterThan(0)
      expect(copy.nav.studio.trim().length).toBeGreaterThan(0)
      expect(copy.nav.community.trim().length).toBeGreaterThan(0)
      expect(copy.nav.marketplace.trim().length).toBeGreaterThan(0)
      expect(copy.nav.anchorNavAria.trim().length).toBeGreaterThan(0)
      expect(copy.nav.homeAria.trim().length).toBeGreaterThan(0)
      expect(copy.hero.eyebrow.trim().length).toBeGreaterThan(0)
      expect(copy.hero.titleLine1.trim().length).toBeGreaterThan(0)
      expect(copy.hero.titleLine2.trim().length).toBeGreaterThan(0)
      expect(copy.hero.subtitle.trim().length).toBeGreaterThan(0)
      expect(copy.journeyHud.scrollPrompt.trim().length).toBeGreaterThan(0)
      expect(copy.journeyHud.waypoints).toHaveLength(4)
      for (const wp of copy.journeyHud.waypoints) {
        expect(wp.label.trim().length).toBeGreaterThan(0)
        expect(wp.region.trim().length).toBeGreaterThan(0)
      }
      expect(copy.pillarsSection.pillars).toHaveLength(3)
      for (const tabId of ['canvas', 'animation', 'palettes', 'export'] as const) {
        const tab = copy.studioSection.tabs[tabId]
        expect(tab.label.trim().length).toBeGreaterThan(0)
        expect(tab.headline.trim().length).toBeGreaterThan(0)
        expect(tab.description.trim().length).toBeGreaterThan(0)
        expect(tab.specs.length).toBeGreaterThanOrEqual(4)
      }
      expect(copy.studioSection.tabs.export.screenshot).toBe('/landing/tileset-world.jpg')
      expect(copy.communitySection.applyThemeHint.trim().length).toBeGreaterThan(0)
      expect(copy.communitySection.themeAppliedBadge.trim().length).toBeGreaterThan(0)
      expect(copy.marketplaceSection.liveItems.length).toBeGreaterThanOrEqual(3)
      expect(copy.marketplaceSection.upcomingItems.length).toBeGreaterThanOrEqual(3)
      expect(copy.finalCta.createButton.trim().length).toBeGreaterThan(0)
      expect(copy.finalCta.communityButton.trim().length).toBeGreaterThan(0)

      const artworks = getShowcaseArtworks(locale.id)
      expect(artworks).toHaveLength(6)
      for (const art of artworks) {
        expect(art.title.trim().length).toBeGreaterThan(0)
        expect(art.alt.trim().length).toBeGreaterThan(0)
        expect(art.note.trim().length).toBeGreaterThan(0)
        expect(art.sourceNote.trim().length).toBeGreaterThan(0)
      }

      const themes = getBuiltinThemePreviews(locale.id)
      expect(themes).toHaveLength(6)
      for (const theme of themes) {
        expect(theme.note.trim().length).toBeGreaterThan(0)
      }

      if (locale.id !== 'en') {
        expect(copy.seo.title).not.toBe(en.seo.title)
        expect(copy.hero.titleLine1).not.toBe(en.hero.titleLine1)
        expect(copy.journeyHud.scrollPrompt).not.toBe(en.journeyHud.scrollPrompt)
        expect(copy.studioSection.tabs.canvas.headline).not.toBe(
          en.studioSection.tabs.canvas.headline,
        )
        expect(copy.communitySection.visitCommunity).not.toBe(en.communitySection.visitCommunity)
        expect(copy.marketplaceSection.liveHeading).not.toBe(en.marketplaceSection.liveHeading)
        expect(copy.artworks['cliffside-shrine'].title).not.toBe(
          en.artworks['cliffside-shrine'].title,
        )
        expect(copy.themeNotes.elegance).not.toBe(en.themeNotes.elegance)
      }

      const serialized = JSON.stringify(copy).toLowerCase()
      expect(serialized).not.toContain('voxel')
      expect(serialized).not.toContain('.glb')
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

  it('builds nearest-neighbor 2D pixel-art sky, landmark segment, and foreground prop textures without mipmaps', () => {
    const noop = () => {}
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          imageSmoothingEnabled: true,
          fillStyle: '',
          globalAlpha: 1,
          globalCompositeOperation: 'source-over',
          fillRect: noop,
          clearRect: noop,
          beginPath: noop,
          moveTo: noop,
          lineTo: noop,
          closePath: noop,
          fill: noop,
        }),
      }),
    })

    for (const mood of ['dawn', 'daylight', 'dusk'] as const) {
      expect(WORLD_MOOD_PALETTES[mood].skyBands).toHaveLength(5)
      const textures = [
        paintSkyTexture(mood),
        paintCelestialTexture(mood),
        paintCloudsTexture(mood),
        paintMountainsTexture(mood),
        paintDistantHillsTexture(mood),
        paintMidgroundSegmentTexture(0, mood),
        paintMidgroundSegmentTexture(1, mood),
        paintMidgroundSegmentTexture(2, mood),
        paintMidgroundSegmentTexture(3, mood),
        paintAnimatedArtistSpriteSheet(mood),
        paintForegroundTreeTexture('left', mood),
        paintForegroundTreeTexture('right', mood),
        paintForegroundPropTexture('lantern-pillar', mood),
        paintForegroundPropTexture('blossom-bough', mood),
        paintForegroundPropTexture('harbor-piling', mood),
        paintForegroundGrassTexture(mood),
        paintMotesTexture(mood),
      ]
      for (const tex of textures) {
        expect(tex.minFilter).toBe(THREE.NearestFilter)
        expect(tex.magFilter).toBe(THREE.NearestFilter)
        expect(tex.generateMipmaps).toBe(false)
        expect(tex.colorSpace).toBe(THREE.SRGBColorSpace)
        tex.dispose()
      }
    }

    const smoke = paintSmokePuffTexture()
    expect(smoke.minFilter).toBe(THREE.NearestFilter)
    expect(smoke.magFilter).toBe(THREE.NearestFilter)
    expect(smoke.generateMipmaps).toBe(false)
    smoke.dispose()
  })
})
