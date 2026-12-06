import type { StudioLocale } from '../../../locale'
import { EN_LANDING } from './landingLocalesCore'
import { LANDING_EU } from './landingLocalesEu'
import { LANDING_ASIA } from './landingLocalesAsia'
import {
  BUILTIN_THEME_SPECS,
  SHOWCASE_ARTWORK_SPECS,
  type CommunityThemePreview,
  type LandingCopy,
  type ShowcaseArtwork,
} from './landingTypes'

export type HeroStageId = 'sprite' | 'relief' | 'volumetric'

export type {
  CommunityThemePreview,
  CommunityThemePreviewId,
  LandingCopy,
  ShowcaseArtwork,
  ShowcaseArtworkId,
  ShowcaseArtworkText,
  StudioTabCopy,
  StudioTabId,
} from './landingTypes'

export const LANDING_CATALOG: Record<StudioLocale, LandingCopy> = {
  en: EN_LANDING,
  ...LANDING_EU,
  ...LANDING_ASIA,
}

export function getLandingCopy(locale: StudioLocale): LandingCopy {
  return LANDING_CATALOG[locale] ?? EN_LANDING
}

export function getShowcaseArtworks(locale: StudioLocale): readonly ShowcaseArtwork[] {
  const copy = getLandingCopy(locale)
  return SHOWCASE_ARTWORK_SPECS.map((spec) => ({
    ...spec,
    ...copy.artworks[spec.id],
  }))
}

export function getBuiltinThemePreviews(locale: StudioLocale): readonly CommunityThemePreview[] {
  const copy = getLandingCopy(locale)
  return BUILTIN_THEME_SPECS.map((spec) => ({
    ...spec,
    note: copy.themeNotes[spec.id],
  }))
}

export const BUILTIN_THEME_PREVIEWS: readonly CommunityThemePreview[] = getBuiltinThemePreviews('en')

export const SHOWCASE_ARTWORKS: readonly ShowcaseArtwork[] = getShowcaseArtworks('en')
