import type { StudioLocale } from '../../../locale'

export type StudioTabId = 'canvas' | 'animation' | 'palettes' | 'threeD'
export type HeroStageId = 'sprite' | 'relief' | 'volumetric'

export interface ShowcaseArtwork {
  readonly id: string
  readonly src: string
  readonly alt: string
  readonly title: string
  readonly medium: string
  readonly dimensions: string
  readonly aspect: '3/4' | '16/9' | '1/1' | '4/3'
  readonly note: string
  readonly sourceNote: string
  readonly palette: readonly string[]
}

export interface LandingCopy {
  readonly nav: {
    readonly studio: string
    readonly twoDToThreeD: string
    readonly community: string
    readonly ecosystem: string
    readonly anchorNavAria: string
  }
  readonly hero: {
    readonly eyebrow: string
    readonly titleLine1: string
    readonly titleLine2: string
    readonly subtitle: string
    readonly specimenTag: string
    readonly interactHint: string
    readonly webglFallbackNote: string
    readonly stageAria: string
    readonly stages: Record<
      HeroStageId,
      {
        readonly label: string
        readonly code: string
      }
    >
  }
  readonly vision: {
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
    readonly tabs: Record<
      StudioTabId,
      {
        readonly num: string
        readonly label: string
        readonly headline: string
        readonly description: string
        readonly specs: readonly string[]
        readonly caption: string
        readonly screenshot: string
      }
    >
  }
  readonly bridge2d3d: {
    readonly label: string
    readonly title: string
    readonly lead: string
    readonly modesAria: string
    readonly subjectsAria: string
    readonly flowRibbon: readonly [string, string, string]
    readonly modes: {
      readonly twoD: string
      readonly extrude: string
      readonly voxel: string
      readonly layers: string
    }
    readonly subjects: {
      readonly hero: string
      readonly gem: string
      readonly isle: string
    }
    readonly generatorsTitle: string
    readonly generators: readonly string[]
    readonly flagEnabledNote: string
    readonly flagPreviewNote: string
    readonly dragHint: string
    readonly resetCamera: string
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
}

const EN_LANDING: LandingCopy = {
  nav: {
    studio: 'Studio',
    twoDToThreeD: '2D → 3D',
    community: 'Community',
    ecosystem: 'Formats',
    anchorNavAria: 'Landing sections',
  },
  hero: {
    eyebrow: 'PXLB STUDIO · DIGITAL CRAFTSMANSHIP',
    titleLine1: 'Crisp 2D craft.',
    titleLine2: 'Volumetric pixel depth.',
    subtitle:
      'Draw exact pixel sprites, animate frame by frame, and explore 2D-to-3D volume directly in your browser—local-first by default and connected to pxlb.fun.',
    specimenTag: 'SPECIMEN 01 · CRIMSON PALADIN · 18×20 SPRITE',
    interactHint: 'Drag specimen to inspect depth · Toggle transition stage',
    webglFallbackNote: 'Static 2D pixel plate active',
    stageAria: 'Hero 2D-to-3D specimen projection stage',
    stages: {
      sprite: { label: '2D Sprite', code: 'Z = 0' },
      relief: { label: 'Relief', code: 'LAYERED' },
      volumetric: { label: 'Volumetric', code: '3D VOXEL' },
    },
  },
  vision: {
    label: 'Craft Philosophy',
    title: 'Precision belongs to the pixel grid—not software clutter.',
    lead: 'PXLB treats every pixel as an intentional unit of craft: exact on an Indexed8 canvas, fluid across timelines, and structurally legible when extruded into 3D space.',
    pillars: [
      {
        tag: '01 / 2D STUDIO',
        title: 'Direct Pixel Authority',
        body: 'Indexed palettes, RGBA blending, pixel-perfect strokes, symmetry axes, tilemaps, and layer masks stay instantaneous without waiting on a server.',
      },
      {
        tag: '02 / 2D → 3D ENGINE',
        title: 'Depth Derived From Sprite Logic',
        body: 'Stacked layers translate into extruded slabs, inflated relief, lathe silhouettes, stepped voxels, and multi-frame .glb assets.',
      },
      {
        tag: '03 / OPEN WORKFLOW',
        title: 'Your Layers Stay Local',
        body: 'Store full documents on-device in IndexedDB or optional Google Drive; publish flattened 1× PNG covers to pxlb.fun only when you choose.',
      },
    ],
  },
  studioSection: {
    label: 'Live PXLB Studio',
    title: 'Real tools, captured directly from the running editor.',
    lead: 'Designed for mice, keyboards, trackpads, and touch—with adaptive docks, indexed workflows, and zero forced accounts before drawing.',
    openStudioCta: 'Launch Studio',
    captureNote: 'Real PXLB Studio workspace capture · Crimson Paladin 24×24 sprite project',
    tabs: {
      canvas: {
        num: '01',
        label: 'Canvas & Layers',
        headline: 'Indexed & RGBA pixel precision',
        description:
          'Paint across regular, group, reference, tilemap, and Magic procedural layers with clipping masks, 16 blend modes, symmetry guides, and 9 brush engines.',
        specs: ['Indexed8 & RGBA8', 'Up to 3000×3000 px', 'Dynamic Outline & AA FX', 'RotSprite & Symmetry'],
        caption: 'Live 24×24 canvas with brush sliders, 1× floating preview, and docked layer strip.',
        screenshot: '/landing/studio-screen-canvas.png',
      },
      animation: {
        num: '02',
        label: 'Timeline & Magic',
        headline: 'Layers × Frames animation matrix',
        description:
          'Arrange multi-frame loops, linked cels, onion skinning, per-frame durations, colored tags, and live Magic parallax or tween effects in one unified dock.',
        specs: ['Forward & Ping-Pong Loops', 'Linked Cels & Onion Skin', '7 Magic Easing Curves', 'Auto .pxtl Timelapse'],
        caption: 'Unified Layers × Frames dock animating Frame 3/3 alongside live preview.',
        screenshot: '/landing/studio-screen-timeline.png',
      },
      palettes: {
        num: '03',
        label: 'Color & Palettes',
        headline: 'Cohesive ramps & Lospec palettes',
        description:
          'Switch between HSV, HSL, Color Wheel, and RGB pickers, extract swatches from artwork, import Lospec palettes, and customize the entire Studio UI theme.',
        specs: ['Color Wheel + HSV/RGB', '256-Slot Palette Ramp', 'Lospec & Image Extract', '6 Custom UI Themes'],
        caption: 'Floating Color Picker wheel, hex matcher, color history, and palette strip.',
        screenshot: '/landing/studio-screen-palette.png',
      },
      threeD: {
        num: '04',
        label: '2D+3D & Export',
        headline: 'Side-by-side 3D modeling & portable export',
        description:
          'Inspect pixel sprites simultaneously in 2D and 3D split view with Extrude, Inflate, Lathe, Voxel, and Layered pipelines, then export .glb, sprite sheets, GIF, or .px files.',
        specs: ['Live 2D+3D Split View', 'Multi-Level Bevel & Parts', 'Animated .glb Mesh Export', 'IndexedDB + Drive Sync'],
        caption: 'Real-time 2D+3D split view showing crisp 3196-triangle extruded sprite relief.',
        screenshot: '/landing/studio-screen-3d.png',
      },
    },
  },
  bridge2d3d: {
    label: '2D → 3D Darkroom',
    title: 'Flat pixel geometry becomes sculptural form.',
    lead: 'Drag the specimen stage to examine how a single pixel grid translates across flat projection, uniform extrusion, variable voxel relief, and separated depth layers.',
    modesAria: '2D to 3D projection mode',
    subjectsAria: 'Sample pixel subject',
    flowRibbon: ['2D PIXEL ART', 'VOLUMETRIC GEOMETRY', '3D PIXEL OBJECT'],
    modes: {
      twoD: '2D Grid',
      extrude: 'Extrude',
      voxel: 'Voxel Volume',
      layers: 'Layer Stack',
    },
    subjects: {
      hero: 'Knight',
      gem: 'Arcane Gem',
      isle: 'Sky Isle',
    },
    generatorsTitle: 'Production Pipeline Generators',
    generators: ['Extrude & Inflate', 'Lathe & Voxel', 'Character Parts', 'Multi-Level Bevel', 'Animated .glb'],
    flagEnabledNote: 'Editor 2D / Split / 3D workspace mode is enabled in this build.',
    flagPreviewNote:
      'Interactive 2D-to-3D lab preview active here. In production builds, Editor 3D mode can be toggled via NEXT_PUBLIC_PXLB_3D_ENABLED.',
    dragHint: 'Drag specimen to orbit · Click mode to transform',
    resetCamera: 'Reset view',
  },
  communitySection: {
    label: 'Community & Showcase · pxlb.fun',
    title: 'An open gallery for handcrafted pixel art.',
    lead: 'Mixed-aspect pixel studies demonstrating character sprites, architectural tilemaps, and lighting ramps. Publish finished 1× PNG covers directly to pxlb.fun while retaining full editable layers locally.',
    visitCommunity: 'Explore pxlb.fun',
    inspectHint: 'Click any piece to inspect crisp pixels & copy swatches',
    inspectAction: 'Inspect Specimen',
    pixelZoomLabel: '2× Nearest Pixel',
    smoothZoomLabel: '1× Native',
    copyHexSuccess: 'Copied',
    closeModal: 'Close inspector',
    specimenCreditTitle: 'Studio Specimen',
    themesHeading: 'Built-in Studio UI Theme Packs',
    themesSub: 'Shipped directly with PXLB Studio inside Settings → Appearance alongside custom .zip theme import.',
  },
  marketplaceSection: {
    label: 'Formats & Ecosystem',
    title: 'Honest about what works today—and what comes next.',
    lead: 'All core studio editing, theme packs, and community publishing are live today. Full creator storefront browsing is on our public roadmap.',
    liveHeading: 'Available Right Now',
    liveBadge: 'LIVE IN STUDIO',
    liveItems: [
      '6 downloadable Community Theme Packs + portable .zip UI theme packager',
      'Native .px projects, .pxts tilesets, .pxbr custom brushes & .pxpc object packs',
      'Interchange support for .aseprite, .psd, PNG Sprite Sheets + JSON, GIF, APNG & .glb',
      'Direct one-time session handoff & cover-only publishing to pxlb.fun',
    ],
    upcomingHeading: 'Planned PXLB Marketplace',
    upcomingBadge: 'ROADMAP',
    upcomingItems: [
      'Curated sprite kits, animated actors & modular RPG tileset packs',
      'Creator-shared Lospec-ready palettes & custom brush bundles',
      '3D character part presets & multi-frame voxel diorama packs',
      'Direct one-click Studio import with clear creator attribution',
    ],
  },
  finalCta: {
    label: 'Open Canvas',
    title: 'Begin at pixel one.',
    lead: 'Draw locally in seconds with zero account required, or link pxlb.fun when you are ready to publish covers.',
    createButton: 'Start Creating',
    communityButton: 'Explore Community',
  },
}

const LOCALIZED_OVERRIDES: Partial<Record<StudioLocale, Partial<LandingCopy>>> = {
  id: {
    nav: {
      studio: 'Studio',
      twoDToThreeD: '2D → 3D',
      community: 'Komunitas',
      ecosystem: 'Format',
      anchorNavAria: 'Bagian halaman beranda',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · KERAJINAN PIKSEL DIGITAL',
      titleLine1: 'Presisi 2D murni.',
      titleLine2: 'Kedalaman piksel volumetrik.',
      subtitle:
        'Gambar sprite presisi, animasikan frame demi frame, dan jelajahi ruang 2D-ke-3D langsung di peramban—lokal secara bawaan dan terhubung ke pxlb.fun.',
      interactHint: 'Seret spesimen untuk melihat kedalaman · Ubah mode proyeksi',
      stages: {
        sprite: { label: 'Sprite 2D', code: 'Z = 0' },
        relief: { label: 'Relief', code: 'BERLAPIS' },
        volumetric: { label: 'Volumetrik', code: '3D VOXEL' },
      },
    },
    vision: {
      ...EN_LANDING.vision,
      label: 'Filosofi Karya',
      title: 'Presisi milik kisi piksel—bukan tumpukan menu.',
    },
    studioSection: {
      ...EN_LANDING.studioSection,
      label: 'PXLB Studio Aktif',
      title: 'Alat produksi nyata, langsung dari editor yang berjalan.',
      openStudioCta: 'Buka Studio',
    },
    bridge2d3d: {
      ...EN_LANDING.bridge2d3d,
      label: 'Kamar Gelap 2D → 3D',
      title: 'Geometri piksel datar menjadi bentuk patung 3D.',
      dragHint: 'Seret untuk memutar · Klik mode untuk transformasi',
      resetCamera: 'Reset sudut',
    },
    communitySection: {
      ...EN_LANDING.communitySection,
      label: 'Komunitas & Galeri · pxlb.fun',
      title: 'Galeri terbuka untuk karya pixel art autentik.',
      visitCommunity: 'Jelajahi pxlb.fun',
      themesHeading: 'Paket Tema UI Studio Bawaan',
    },
    marketplaceSection: {
      ...EN_LANDING.marketplaceSection,
      label: 'Format & Ekosistem',
      title: 'Transparan tentang fitur aktif hari ini—dan rencana ke depan.',
      liveHeading: 'Tersedia Sekarang',
      liveBadge: 'AKTIF DI STUDIO',
      upcomingHeading: 'Rencana PXLB Marketplace',
      upcomingBadge: 'RENCANA',
    },
    finalCta: {
      ...EN_LANDING.finalCta,
      label: 'Buka Kanvas',
      title: 'Mulai dari piksel pertama.',
      createButton: 'Mulai Berkarya',
      communityButton: 'Jelajahi Komunitas',
    },
  },
  ja: {
    nav: {
      studio: 'スタジオ',
      twoDToThreeD: '2D → 3D',
      community: 'コミュニティ',
      ecosystem: '形式',
      anchorNavAria: 'セクションナビゲーション',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · デジタル・クラフトマンシップ',
      titleLine1: '精密な2Dクラフト。',
      titleLine2: '立体ピクセルの奥行き。',
      subtitle:
        'ドット絵描画、フレームアニメーション、2D-to-3D立体表現をブラウザで完結。ローカル優先でアカウント不要から始められ、pxlb.funとも連携します。',
      stages: {
        sprite: { label: '2Dスプライト', code: 'Z = 0' },
        relief: { label: 'レリーフ', code: 'LAYERED' },
        volumetric: { label: '立体ボクセル', code: '3D VOXEL' },
      },
    },
    studioSection: {
      ...EN_LANDING.studioSection,
      label: 'PXLB スタジオ実画面',
      title: '稼働中のエディタから切り出した本番ワークフロー。',
      openStudioCta: 'スタジオを開く',
    },
    finalCta: {
      ...EN_LANDING.finalCta,
      title: '1ピクセルから始めよう。',
    },
  },
  es: {
    nav: {
      studio: 'Estudio',
      twoDToThreeD: '2D → 3D',
      community: 'Comunidad',
      ecosystem: 'Formatos',
      anchorNavAria: 'Secciones de portada',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · ARTESANÍA DIGITAL',
      titleLine1: 'Precisión en 2D.',
      titleLine2: 'Profundidad volumétrica.',
      subtitle:
        'Dibuja sprites píxel por píxel, anima fotograma a fotograma y explora volumen 2D a 3D en tu navegador, local por defecto.',
    },
    finalCta: {
      ...EN_LANDING.finalCta,
      title: 'Empieza en el primer píxel.',
    },
  },
  fr: {
    nav: {
      studio: 'Studio',
      twoDToThreeD: '2D → 3D',
      community: 'Communauté',
      ecosystem: 'Formats',
      anchorNavAria: 'Sections de présentation',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · ARTISANAT NUMÉRIQUE',
      titleLine1: 'Précision 2D nette.',
      titleLine2: 'Profondeur pixel volumétrique.',
      subtitle:
        'Dessinez vos sprites, animez image par image et explorez le passage 2D vers 3D directement dans votre navigateur, local par défaut.',
    },
    finalCta: {
      ...EN_LANDING.finalCta,
      title: 'Commencez au premier pixel.',
    },
  },
  de: {
    nav: {
      studio: 'Studio',
      twoDToThreeD: '2D → 3D',
      community: 'Community',
      ecosystem: 'Formate',
      anchorNavAria: 'Startseiten-Bereiche',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · DIGITALE HANDWERKSKUNST',
      titleLine1: 'Präzises 2D-Handwerk.',
      titleLine2: 'Volumetrische Pixeltiefe.',
      subtitle:
        'Zeichne exakte Sprites, animiere Bild für Bild und erforsche 2D-zu-3D-Tiefe direkt im Browser — standardmäßig lokal.',
    },
    finalCta: {
      ...EN_LANDING.finalCta,
      title: 'Beginne beim ersten Pixel.',
    },
  },
  ko: {
    nav: {
      studio: '스튜디오',
      twoDToThreeD: '2D → 3D',
      community: '커뮤니티',
      ecosystem: '포맷',
      anchorNavAria: '랜딩 섹션',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · 디지털 크래프트맨십',
      titleLine1: '정교한 2D 크래프트.',
      titleLine2: '입체적인 픽셀 깊이.',
      subtitle:
        '브라우저에서 정밀한 스프라이트 드로잉, 프레임 애니메이션, 2D-to-3D 입체 표현을 로컬 우선 워크플로우로 제작하세요.',
    },
    finalCta: {
      ...EN_LANDING.finalCta,
      title: '첫 픽셀부터 시작하세요.',
    },
  },
  nl: {
    nav: {
      studio: 'Studio',
      twoDToThreeD: '2D → 3D',
      community: 'Community',
      ecosystem: 'Formaten',
      anchorNavAria: 'Landingssecties',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · DIGITAAL VAKMANSCHAP',
      titleLine1: 'Scherp 2D-werk.',
      titleLine2: 'Volumetrische pixeldiepte.',
    },
  },
  it: {
    nav: {
      studio: 'Studio',
      twoDToThreeD: '2D → 3D',
      community: 'Community',
      ecosystem: 'Formati',
      anchorNavAria: 'Sezioni della pagina',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · ARTIGIANATO DIGITALE',
      titleLine1: 'Precisione 2D nitida.',
      titleLine2: 'Profondità pixel volumetrica.',
    },
  },
  pl: {
    nav: {
      studio: 'Studio',
      twoDToThreeD: '2D → 3D',
      community: 'Społeczność',
      ecosystem: 'Formaty',
      anchorNavAria: 'Sekcje strony',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · CYFROWE RZEMIOSŁO',
      titleLine1: 'Precyzyjne 2D.',
      titleLine2: 'Wolumetryczna głębia pikseli.',
    },
  },
  pt: {
    nav: {
      studio: 'Estúdio',
      twoDToThreeD: '2D → 3D',
      community: 'Comunidade',
      ecosystem: 'Formatos',
      anchorNavAria: 'Seções da página',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · ARTESANATO DIGITAL',
      titleLine1: 'Precisão 2D nítida.',
      titleLine2: 'Profundidade pixel volumétrica.',
    },
  },
  th: {
    nav: {
      studio: 'สตูดิโอ',
      twoDToThreeD: '2D → 3D',
      community: 'ชุมชน',
      ecosystem: 'รูปแบบไฟล์',
      anchorNavAria: 'ส่วนของหน้าแรก',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · งานฝีมือพิกเซลดิจิทัล',
      titleLine1: 'งานวาด 2D แม่นยำ',
      titleLine2: 'มิติลึกแบบวอลูเมตริก 3D',
    },
  },
  'zh-Hans': {
    nav: {
      studio: '工作室',
      twoDToThreeD: '2D → 3D',
      community: '社区',
      ecosystem: '格式',
      anchorNavAria: '首页导览',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · 数字像素工艺',
      titleLine1: '精确 2D 绘制，',
      titleLine2: '立体像素纵深。',
    },
  },
  'zh-Hant': {
    nav: {
      studio: '工作室',
      twoDToThreeD: '2D → 3D',
      community: '社群',
      ecosystem: '格式',
      anchorNavAria: '首頁導覽',
    },
    hero: {
      ...EN_LANDING.hero,
      eyebrow: 'PXLB STUDIO · 數位像素工藝',
      titleLine1: '精確 2D 繪製，',
      titleLine2: '立體像素縱深。',
    },
  },
}

export function getLandingCopy(locale: StudioLocale): LandingCopy {
  const override = LOCALIZED_OVERRIDES[locale]
  if (!override) return EN_LANDING
  return {
    nav: override.nav ?? EN_LANDING.nav,
    hero: override.hero ?? EN_LANDING.hero,
    vision: override.vision ?? EN_LANDING.vision,
    studioSection: override.studioSection ?? EN_LANDING.studioSection,
    bridge2d3d: override.bridge2d3d ?? EN_LANDING.bridge2d3d,
    communitySection: override.communitySection ?? EN_LANDING.communitySection,
    marketplaceSection: override.marketplaceSection ?? EN_LANDING.marketplaceSection,
    finalCta: override.finalCta ?? EN_LANDING.finalCta,
  }
}

export interface CommunityThemePreview {
  readonly id: string
  readonly name: string
  readonly scheme: 'dark' | 'light'
  readonly swatches: readonly string[]
  readonly note: string
}

export const BUILTIN_THEME_PREVIEWS: readonly CommunityThemePreview[] = [
  {
    id: 'elegance',
    name: 'Elegance',
    scheme: 'dark',
    swatches: ['#110f14', '#201c26', '#d8a657', '#f2ece4'],
    note: 'Obsidian slate & muted gold',
  },
  {
    id: 'lavender-blossom',
    name: 'Lavender Blossom',
    scheme: 'light',
    swatches: ['#e5dff0', '#f2edf9', '#8c4ec9', '#221a30'],
    note: 'Blossom tint & plum ink',
  },
  {
    id: 'minimal-modern',
    name: 'Minimal Modern',
    scheme: 'light',
    swatches: ['#e9edf2', '#ffffff', '#2563eb', '#141922'],
    note: 'Architectural gray & cobalt',
  },
  {
    id: 'gameboy-pocket',
    name: 'Game Boy Pocket',
    scheme: 'light',
    swatches: ['#9fb484', '#cadab1', '#274629', '#142416'],
    note: 'Olive LCD + custom pixel icons',
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    scheme: 'dark',
    swatches: ['#121923', '#212d3d', '#38bdf8', '#e6eef7'],
    note: 'Arctic slate & frost cyan',
  },
  {
    id: 'sakura-paper',
    name: 'Sakura Paper',
    scheme: 'light',
    swatches: ['#f4e8ea', '#faf2f3', '#d94869', '#291a1f'],
    note: 'Warm washi & blossom coral',
  },
]

export const SHOWCASE_ARTWORKS: readonly ShowcaseArtwork[] = [
  {
    id: 'cliffside-shrine',
    src: '/landing/gallery-tall-shrine.jpg',
    alt: 'Vertical 16-bit pixel art cliffside stone lantern shrine at twilight',
    title: 'Cliffside Shrine Lantern',
    medium: 'Architectural Study · 3:4 Vertical',
    dimensions: '3:4 · Indexed Dusk Ramp',
    aspect: '3/4',
    note: 'Stone lantern stonework layered with stepped moss clusters and a focused #ff4f00 hearth glow.',
    sourceNote: 'Curated PXLB Studio specimen · Community publishing via pxlb.fun',
    palette: ['#282b35', '#ff4f00', '#e59a54', '#5c7c48', '#8a99ad'],
  },
  {
    id: 'harbor-dusk',
    src: '/landing/gallery-wide-harbor.jpg',
    alt: 'Panoramic 16-bit pixel art coastal harbor town under warm sunset sky',
    title: 'Harbor Watch at Dusk',
    medium: 'Environment Panorama · 16:9 Wide',
    dimensions: '16:9 · Atmospheric Tiles',
    aspect: '16/9',
    note: 'Wide coastal diorama pairing terracotta rooflines, pier reflections, and dithered horizon clouds.',
    sourceNote: 'Curated PXLB Studio specimen · Community publishing via pxlb.fun',
    palette: ['#ff4f00', '#ffbe6b', '#3b5978', '#282b35', '#fffdf7'],
  },
  {
    id: 'workbench-compass',
    src: '/landing/gallery-square-relic.jpg',
    alt: 'Isometric pixel art study of antique brass compass, bonsai plant, and amber crystal on workbench',
    title: 'Brass Compass & Bonsai',
    medium: 'Isometric Object · 1:1 Square',
    dimensions: '1:1 · Prop & Lighting',
    aspect: '1/1',
    note: 'Material differentiation across warm oak grain, brushed brass bevels, and translucent amber crystal.',
    sourceNote: 'Curated PXLB Studio specimen · Community publishing via pxlb.fun',
    palette: ['#d9913b', '#ff4f00', '#3d7a47', '#694328', '#fffdf7'],
  },
  {
    id: 'crimson-paladin',
    src: '/landing/character-sprites.jpg',
    alt: 'Pixel art knight with flame-orange cloak and emerald slime companion',
    title: 'Crimson Paladin & Slime',
    medium: 'Character Sprite · 4:3 Landscape',
    dimensions: '4:3 · 1px Outline Discipline',
    aspect: '4/3',
    note: 'Readable sprite silhouette built for multi-frame idle loops and stepped 3D depth extrusion.',
    sourceNote: 'Curated PXLB Studio specimen · Community publishing via pxlb.fun',
    palette: ['#ff4f00', '#282b35', '#14c97e', '#38bdf8', '#fffdf7'],
  },
  {
    id: 'sky-island',
    src: '/landing/floating-isle.jpg',
    alt: 'Isometric pixel art floating sky island workshop with orange roof tiles',
    title: 'Atelier Sky Island',
    medium: 'Layered Diorama · 4:3 Landscape',
    dimensions: '4:3 · Stacked Strata',
    aspect: '4/3',
    note: 'Stepped earth strata and shingled kiln-orange roofing suitable for parallax and layer export.',
    sourceNote: 'Curated PXLB Studio specimen · Community publishing via pxlb.fun',
    palette: ['#ff4f00', '#282b35', '#3b82f6', '#84cc16', '#f4efe4'],
  },
  {
    id: 'moss-ruins',
    src: '/landing/tileset-world.jpg',
    alt: 'Top-down modular RPG dungeon bricks and animated water pond tileset scene',
    title: 'Moss & Lantern Ruins',
    medium: 'Modular Tilemap · 4:3 Landscape',
    dimensions: '4:3 · Game Tileset',
    aspect: '4/3',
    note: 'Reusable stone bricks, animated shoreline edges, and cozy lantern pools for RPG worlds.',
    sourceNote: 'Curated PXLB Studio specimen · Community publishing via pxlb.fun',
    palette: ['#2563eb', '#65a30d', '#ff4f00', '#92400e', '#475569'],
  },
]
