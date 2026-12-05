import type { WorldMoodId } from './pixelWorldArt'

export type StudioTabId = 'canvas' | 'animation' | 'palettes' | 'export'

export type ShowcaseArtworkId =
  | 'cliffside-shrine'
  | 'harbor-dusk'
  | 'workbench-compass'
  | 'crimson-paladin'
  | 'sky-island'
  | 'moss-ruins'

export type CommunityThemePreviewId =
  | 'elegance'
  | 'lavender-blossom'
  | 'minimal-modern'
  | 'gameboy-pocket'
  | 'nordic-slate'
  | 'sakura-paper'

export interface ShowcaseArtworkText {
  readonly title: string
  readonly alt: string
  readonly medium: string
  readonly dimensions: string
  readonly note: string
  readonly sourceNote: string
}

export interface ShowcaseArtwork extends ShowcaseArtworkText {
  readonly id: ShowcaseArtworkId
  readonly src: string
  readonly aspect: '3/4' | '16/9' | '1/1' | '4/3'
  readonly palette: readonly string[]
}

export interface CommunityThemePreview {
  readonly id: CommunityThemePreviewId
  readonly name: string
  readonly scheme: 'dark' | 'light'
  readonly swatches: readonly string[]
  readonly note: string
}

export interface StudioTabCopy {
  readonly num: string
  readonly label: string
  readonly headline: string
  readonly description: string
  readonly specs: readonly string[]
  readonly caption: string
  readonly screenshot: string
}

export interface LandingCopy {
  readonly seo: {
    readonly title: string
    readonly description: string
  }
  readonly nav: {
    readonly world: string
    readonly studio: string
    readonly community: string
    readonly marketplace: string
    readonly anchorNavAria: string
    readonly homeAria: string
  }
  readonly hero: {
    readonly eyebrow: string
    readonly titleLine1: string
    readonly titleLine2: string
    readonly subtitle: string
    readonly specimenTag: string
    readonly interactHint: string
    readonly webglFallbackNote: string
    readonly moodAria: string
    readonly moods: Record<
      WorldMoodId,
      {
        readonly label: string
        readonly code: string
      }
    >
  }
  readonly journeyHud: {
    readonly ariaLabel: string
    readonly scrollPrompt: string
    readonly waypoints: readonly [
      { readonly id: 'trailhead'; readonly target: 'trailhead'; readonly num: '01'; readonly label: string; readonly region: string },
      { readonly id: 'studio'; readonly target: 'studio-engine'; readonly num: '02'; readonly label: string; readonly region: string },
      { readonly id: 'community'; readonly target: 'community-ecosystem'; readonly num: '03'; readonly label: string; readonly region: string },
      { readonly id: 'marketplace'; readonly target: 'marketplace-roadmap'; readonly num: '04'; readonly label: string; readonly region: string },
    ]
    readonly lightingAria: string
    readonly lightingOptions: {
      readonly auto: string
      readonly dawn: string
      readonly daylight: string
      readonly dusk: string
    }
  }
  readonly pillarsSection: {
    readonly label: string
    readonly title: string
    readonly lead: string
    readonly pillars: readonly [
      { readonly tag: string; readonly title: string; readonly body: string },
      { readonly tag: string; readonly title: string; readonly body: string },
      { readonly tag: string; readonly title: string; readonly body: string },
    ]
  }
  readonly studioSection: {
    readonly label: string
    readonly title: string
    readonly lead: string
    readonly openStudioCta: string
    readonly captureNote: string
    readonly tabs: Record<StudioTabId, StudioTabCopy>
  }
  readonly communitySection: {
    readonly label: string
    readonly title: string
    readonly lead: string
    readonly visitCommunity: string
    readonly inspectHint: string
    readonly inspectAction: string
    readonly pixelZoomLabel: string
    readonly smoothZoomLabel: string
    readonly copyHexSuccess: string
    readonly closeModal: string
    readonly specimenCreditTitle: string
    readonly themesHeading: string
    readonly themesSub: string
    readonly applyThemeHint: string
    readonly themeAppliedBadge: string
  }
  readonly marketplaceSection: {
    readonly label: string
    readonly title: string
    readonly lead: string
    readonly liveHeading: string
    readonly liveBadge: string
    readonly liveItems: readonly string[]
    readonly upcomingHeading: string
    readonly upcomingBadge: string
    readonly upcomingItems: readonly string[]
  }
  readonly finalCta: {
    readonly label: string
    readonly title: string
    readonly lead: string
    readonly createButton: string
    readonly communityButton: string
  }
  readonly artworks: Record<ShowcaseArtworkId, ShowcaseArtworkText>
  readonly themeNotes: Record<CommunityThemePreviewId, string>
}

export const STUDIO_SCREENSHOTS: Record<StudioTabId, string> = {
  canvas: '/landing/studio-screen-canvas.png',
  animation: '/landing/studio-screen-timeline.png',
  palettes: '/landing/studio-screen-palette.png',
  export: '/landing/tileset-world.jpg',
}

export const SHOWCASE_ARTWORK_SPECS: readonly {
  readonly id: ShowcaseArtworkId
  readonly src: string
  readonly aspect: '3/4' | '16/9' | '1/1' | '4/3'
  readonly palette: readonly string[]
}[] = [
  {
    id: 'cliffside-shrine',
    src: '/landing/gallery-tall-shrine.jpg',
    aspect: '3/4',
    palette: ['#282b35', '#ff4f00', '#e59a54', '#5c7c48', '#8a99ad'],
  },
  {
    id: 'harbor-dusk',
    src: '/landing/gallery-wide-harbor.jpg',
    aspect: '16/9',
    palette: ['#ff4f00', '#ffbe6b', '#3b5978', '#282b35', '#fffdf7'],
  },
  {
    id: 'workbench-compass',
    src: '/landing/gallery-square-relic.jpg',
    aspect: '1/1',
    palette: ['#d9913b', '#ff4f00', '#3d7a47', '#694328', '#fffdf7'],
  },
  {
    id: 'crimson-paladin',
    src: '/landing/character-sprites.jpg',
    aspect: '4/3',
    palette: ['#ff4f00', '#282b35', '#14c97e', '#38bdf8', '#fffdf7'],
  },
  {
    id: 'sky-island',
    src: '/landing/floating-isle.jpg',
    aspect: '4/3',
    palette: ['#ff4f00', '#282b35', '#3b82f6', '#84cc16', '#f4efe4'],
  },
  {
    id: 'moss-ruins',
    src: '/landing/tileset-world.jpg',
    aspect: '4/3',
    palette: ['#2563eb', '#65a30d', '#ff4f00', '#92400e', '#475569'],
  },
]

export const BUILTIN_THEME_SPECS: readonly {
  readonly id: CommunityThemePreviewId
  readonly name: string
  readonly scheme: 'dark' | 'light'
  readonly swatches: readonly string[]
}[] = [
  {
    id: 'elegance',
    name: 'Elegance',
    scheme: 'dark',
    swatches: ['#110f14', '#201c26', '#d8a657', '#f2ece4'],
  },
  {
    id: 'lavender-blossom',
    name: 'Lavender Blossom',
    scheme: 'light',
    swatches: ['#e5dff0', '#f2edf9', '#8c4ec9', '#221a30'],
  },
  {
    id: 'minimal-modern',
    name: 'Minimal Modern',
    scheme: 'light',
    swatches: ['#e9edf2', '#ffffff', '#2563eb', '#141922'],
  },
  {
    id: 'gameboy-pocket',
    name: 'Game Boy Pocket',
    scheme: 'light',
    swatches: ['#9fb484', '#cadab1', '#274629', '#142416'],
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    scheme: 'dark',
    swatches: ['#121923', '#212d3d', '#38bdf8', '#e6eef7'],
  },
  {
    id: 'sakura-paper',
    name: 'Sakura Paper',
    scheme: 'light',
    swatches: ['#f4e8ea', '#faf2f3', '#d94869', '#291a1f'],
  },
]
