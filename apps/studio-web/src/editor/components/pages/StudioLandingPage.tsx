import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { CommunitySession } from '../../community/contract'
import type { StudioLocale } from '../../locale'
import { useStudioText } from '../../localeContext'
import { loadOnboardingState } from '../../onboarding'
import { navigateTo } from '../../routing'
import type { StudioTheme } from '../../themeColors'
import { PublicFooter } from './PublicFooter'
import { DevStatusSection } from './landing/DevStatusSection'
import { PreviewFeedbackSection } from './landing/PreviewFeedbackSection'
import { getPreviewFeedbackCopy } from './landing/previewFeedbackCopy'
import type { WorldMoodSetting } from './landing/PixelParallaxWorld'

const PixelParallaxWorld = lazy(() =>
  import('./landing/PixelParallaxWorld').then((mod) => ({ default: mod.PixelParallaxWorld })),
)
import {
  getBuiltinThemePreviews,
  getLandingCopy,
  getShowcaseArtworks,
  type CommunityThemePreview,
  type ShowcaseArtworkId,
  type StudioTabId,
} from './landing/landingCopy'

export interface StudioLandingPageProps {
  readonly locale: StudioLocale
  readonly uiLanguage?: StudioLocale | 'system' | undefined
  readonly onChangeLanguage?: ((next: StudioLocale | 'system') => void) | undefined
  readonly theme?: StudioTheme | undefined
  readonly activeCommunityThemeId?: string | null | undefined
  readonly activeCommunityThemeName?: string | undefined
  readonly onChangeTheme?: ((next: Exclude<StudioTheme, 'custom'>) => void) | undefined
  readonly onApplyCommunityTheme?: ((preview: CommunityThemePreview) => void) | undefined
  readonly communitySession: CommunitySession | null
  readonly communityHomeUrl: string
  readonly communityLoginUrl: string
  readonly communityReturnUrl?: string | null
  readonly communityReauthRequired?: 'revoked' | 'expired' | null
  readonly communityReauthUrl?: string
  readonly onLogoutCommunity: () => void
  readonly onStartCreating: () => void
  readonly savedProjectCount: number
}

const LANDMARK_IDS = [
  'trailhead',
  'studio-engine',
  'community-ecosystem',
  'marketplace-roadmap',
] as const

const ALL_SCROLL_SECTION_IDS: readonly string[] = [
  ...LANDMARK_IDS,
  'dev-status',
  'preview-feedback',
]

export function StudioLandingPage({
  locale,
  uiLanguage = 'system',
  onChangeLanguage,
  theme,
  activeCommunityThemeId = null,
  activeCommunityThemeName,
  onChangeTheme,
  onApplyCommunityTheme,
  communitySession,
  communityHomeUrl,
  communityLoginUrl,
  communityReturnUrl = null,
  communityReauthRequired = null,
  communityReauthUrl,
  onLogoutCommunity,
  onStartCreating,
  savedProjectCount,
}: StudioLandingPageProps) {
  const t = useStudioText()
  const copy = getLandingCopy(locale)
  const previewCopy = getPreviewFeedbackCopy(locale)
  const artworks = getShowcaseArtworks(locale)
  const themePreviews = getBuiltinThemePreviews(locale)
  const onboardingDone = loadOnboardingState()?.completed === true
  const userLabel =
    communitySession?.user.displayName || communitySession?.user.username || communitySession?.user.id

  const scrollShellRef = useRef<HTMLDivElement | null>(null)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [activeWaypoint, setActiveWaypoint] = useState<(typeof LANDMARK_IDS)[number]>('trailhead')
  const [moodSetting, setMoodSetting] = useState<WorldMoodSetting>('auto')
  const [activeStudioTab, setActiveStudioTab] = useState<StudioTabId>('canvas')
  const [inspectedArtworkId, setInspectedArtworkId] = useState<ShowcaseArtworkId | null>(null)
  const [zoomPixelated, setZoomPixelated] = useState(true)
  const [copiedHex, setCopiedHex] = useState<string | null>(null)

  const inspectedArtwork = inspectedArtworkId
    ? (artworks.find((item) => item.id === inspectedArtworkId) ?? null)
    : null

  const savedLabel =
    savedProjectCount === 1
      ? t('landing.savedCountOne')
      : savedProjectCount > 1
        ? t('landing.savedCountMany', { count: savedProjectCount })
        : t('landing.worksLocally')

  const activeTabCopy = copy.studioSection.tabs[activeStudioTab]
  const studioTabOrder: readonly StudioTabId[] = ['canvas', 'animation', 'palettes', 'export']
  const lightingOrder: readonly WorldMoodSetting[] = ['auto', 'dawn', 'daylight', 'dusk']

  // Synchronize localized SEO metadata and title while on landing page
  useEffect(() => {
    if (typeof document === 'undefined') return
    const prevTitle = document.title
    document.title = copy.seo.title

    const setMetaContent = (selector: string, content: string): (() => void) | null => {
      const el = document.querySelector<HTMLMetaElement>(selector)
      if (!el) return null
      const prev = el.getAttribute('content') ?? ''
      el.setAttribute('content', content)
      return () => el.setAttribute('content', prev)
    }

    const restores = [
      setMetaContent('meta[name="description"]', copy.seo.description),
      setMetaContent('meta[property="og:title"]', copy.seo.title),
      setMetaContent('meta[property="og:description"]', copy.seo.description),
      setMetaContent('meta[name="twitter:title"]', copy.seo.title),
      setMetaContent('meta[name="twitter:description"]', copy.seo.description),
    ]

    return () => {
      document.title = prevTitle
      for (const restore of restores) {
        restore?.()
      }
    }
  }, [copy.seo.title, copy.seo.description])

  // Close lightbox inspector on Escape key
  useEffect(() => {
    if (!inspectedArtworkId) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setInspectedArtworkId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [inspectedArtworkId])

  const updateJourneyFromScroll = useCallback(() => {
    const shell = scrollShellRef.current
    if (!shell) return
    const maxScroll = Math.max(0, shell.scrollHeight - shell.clientHeight)
    const nextProgress = maxScroll > 0 ? Math.max(0, Math.min(1, shell.scrollTop / maxScroll)) : 0
    setScrollProgress(nextProgress)

    const midY = shell.scrollTop + shell.clientHeight * 0.42
    let current: (typeof LANDMARK_IDS)[number] = 'trailhead'
    for (const id of LANDMARK_IDS) {
      const el = document.getElementById(id)
      if (el && el.offsetTop <= midY) {
        current = id
      }
    }
    setActiveWaypoint(current)
  }, [])

  useEffect(() => {
    const shell = scrollShellRef.current
    if (!shell) return

    let scrollRaf: number | null = null
    const onScroll = () => {
      if (scrollRaf !== null) return
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = null
        updateJourneyFromScroll()
      })
    }

    shell.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    updateJourneyFromScroll()

    // Support initial deep-link hash restoration into a landmark or feedback section
    const rawHash = window.location.hash.replace(/^#/, '')
    if (ALL_SCROLL_SECTION_IDS.includes(rawHash)) {
      const target = document.getElementById(rawHash)
      if (target) {
        window.requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: 'auto', block: 'start' })
          updateJourneyFromScroll()
        })
      }
    }

    return () => {
      shell.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (scrollRaf !== null) {
        window.cancelAnimationFrame(scrollRaf)
      }
    }
  }, [updateJourneyFromScroll])

  const scrollToLandmark = useCallback((id: string) => {
    const target = document.getElementById(id)
    const shell = scrollShellRef.current
    if (!target || !shell) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const navOffset = 64
    const destinationTop = Math.max(0, target.offsetTop - navOffset)
    shell.scrollTo({
      top: destinationTop,
      behavior: reduced ? 'auto' : 'smooth',
    })
    if (window.location.hash !== `#${id}`) {
      window.history.replaceState(null, '', `#${id}`)
    }
  }, [])

  const handleCopySwatch = (hex: string) => {
    setCopiedHex(hex)
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(hex).catch(() => {})
    }
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hex ? null : prev))
    }, 1400)
  }

  return (
    <div
      ref={scrollShellRef}
      className="portal-scroll-shell pxlb-landing pxlb-world-shell"
      data-testid="studio-landing-page"
    >
      {/* Continuous full-viewport 2.5D Three.js pixel-art world */}
      <Suspense fallback={null}>
      <PixelParallaxWorld
        moodSetting={moodSetting}
        scrollProgress={scrollProgress}
        fallbackLabel={copy.hero.webglFallbackNote}
        testId="landing-hero-parallax-stage"
        fallbackTestId="landing-hero-fallback"
      />
      </Suspense>

      {/* Fixed single-row navigation overlay above the world */}
      <header className="pxlb-nav-wrap pxlb-world-nav">
        <div className="pxlb-nav-inner">
          <a
            href="/"
            className="pxlb-brand"
            aria-label={copy.nav.homeAria}
            onClick={(event) => {
              event.preventDefault()
              navigateTo('/')
            }}
          >
            <span className="pxlb-brand-mark" aria-hidden="true">
              PX
            </span>
            <span className="pxlb-brand-text">PXLB Studio</span>
          </a>

          <nav className="pxlb-anchor-nav" aria-label={copy.nav.anchorNavAria}>
            <a
              href="#trailhead"
              onClick={(event) => {
                event.preventDefault()
                scrollToLandmark('trailhead')
              }}
            >
              {copy.nav.world}
            </a>
            <a
              href="#studio-engine"
              onClick={(event) => {
                event.preventDefault()
                scrollToLandmark('studio-engine')
              }}
            >
              {copy.nav.studio}
            </a>
            <a
              href="#community-ecosystem"
              onClick={(event) => {
                event.preventDefault()
                scrollToLandmark('community-ecosystem')
              }}
            >
              {copy.nav.community}
            </a>
            <a
              href="#marketplace-roadmap"
              onClick={(event) => {
                event.preventDefault()
                scrollToLandmark('marketplace-roadmap')
              }}
            >
              {copy.nav.marketplace}
            </a>
            <a
              href="#preview-feedback"
              data-testid="nav-feedback-link"
              onClick={(event) => {
                event.preventDefault()
                scrollToLandmark('preview-feedback')
              }}
            >
              {previewCopy.navFeedback}
            </a>
          </nav>

          <nav className="portal-topbar-actions pxlb-nav-actions" aria-label={t('portal.nav.studioAria')}>
            {communityReturnUrl ? (
              <a
                href={communityReturnUrl}
                className="button"
                data-testid="landing-return-community"
                rel="noopener noreferrer"
              >
                {t('portal.nav.backToPxlb')}
              </a>
            ) : null}
            {communityReauthRequired && communityReauthUrl ? (
              <a
                href={communityReauthUrl}
                className="button button-accent"
                data-testid="landing-reauth"
              >
                {t('portal.nav.reauthPxlb')}
              </a>
            ) : null}
            {communitySession ? (
              <>
                <span className="portal-user-badge" data-testid="landing-auth-user">
                  {userLabel}
                </span>
                <button
                  type="button"
                  className="button"
                  data-testid="landing-open-dashboard"
                  onClick={() => navigateTo('/dashboard')}
                >
                  {t('portal.nav.dashboard')}
                </button>
                <button
                  type="button"
                  className="button"
                  data-testid="landing-logout"
                  onClick={onLogoutCommunity}
                >
                  {t('portal.nav.signOut')}
                </button>
              </>
            ) : (
              <>
                {onboardingDone || savedProjectCount > 0 ? (
                  <button
                    type="button"
                    className="button"
                    data-testid="landing-open-dashboard"
                    onClick={() => navigateTo('/dashboard')}
                  >
                    {t('portal.nav.projectDashboard')}
                  </button>
                ) : null}
                <a
                  href={communityLoginUrl}
                  className="button pxlb-nav-signin"
                  data-testid="landing-signin"
                >
                  {t('portal.nav.signInWithPxlb')}
                </a>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Continuous Scroll Journey Overlays over the 2.5D Pixel World */}
      <main className="pxlb-world-track">
        {/* LANDMARK 01: VALLEY TRAILHEAD — World Entry & Overview */}
        <section className="pxlb-landmark pxlb-landmark-arrival" id="trailhead" aria-label={copy.hero.eyebrow}>
          <div className="pxlb-container pxlb-arrival-layout">
            <div className="pxlb-world-plate pxlb-arrival-plate">
              <p className="pxlb-eyebrow">{copy.hero.eyebrow}</p>
              <h1 className="pxlb-hero-title">
                <span>{copy.hero.titleLine1}</span>
                <span className="pxlb-hero-title-accent">{copy.hero.titleLine2}</span>
              </h1>
              <p className="pxlb-hero-lead">{copy.hero.subtitle}</p>

              <div className="landing-cta-row pxlb-hero-actions">
                <button
                  type="button"
                  className="pxlb-btn pxlb-btn-primary landing-cta-primary"
                  data-testid="landing-start-creating"
                  onClick={onStartCreating}
                >
                  {t('landing.startCreating')}
                </button>
                <a
                  href={communityHomeUrl}
                  className="pxlb-btn pxlb-btn-ink-outline landing-cta-secondary"
                  data-testid="landing-explore-community"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('landing.exploreCommunity')}
                </a>
              </div>

              <div className="pxlb-pillar-triad" aria-label={copy.pillarsSection.label}>
                <span>01 · {copy.nav.studio}</span>
                <span aria-hidden="true">/</span>
                <span>02 · {copy.nav.community}</span>
                <span aria-hidden="true">/</span>
                <span>03 · {copy.nav.marketplace}</span>
              </div>

              <div className="pxlb-hero-meta">
                <span className="tabular">{savedLabel}</span>
                <span className="pxlb-hero-legal">
                  <a
                    href="#dev-status"
                    data-testid="hero-status-link"
                    onClick={(event) => {
                      event.preventDefault()
                      scrollToLandmark('dev-status')
                    }}
                  >
                    {previewCopy.heroStatusLink}
                  </a>
                  {' · '}
                  <a
                    href="#preview-feedback"
                    data-testid="hero-feedback-link"
                    onClick={(event) => {
                      event.preventDefault()
                      scrollToLandmark('preview-feedback')
                    }}
                  >
                    {previewCopy.heroFeedbackCta}
                  </a>
                  {' · '}
                  <a
                    href="/privacy"
                    onClick={(event) => {
                      event.preventDefault()
                      navigateTo('/privacy')
                    }}
                  >
                    {t('portal.footer.privacy')}
                  </a>
                  {' · '}
                  <a
                    href="/terms"
                    onClick={(event) => {
                      event.preventDefault()
                      navigateTo('/terms')
                    }}
                  >
                    {t('portal.footer.terms')}
                  </a>
                </span>
              </div>
            </div>

            <button
              type="button"
              className="pxlb-scroll-cue"
              data-testid="landing-scroll-cue"
              onClick={() => scrollToLandmark('studio-engine')}
            >
              <span>{copy.journeyHud.scrollPrompt}</span>
              <span aria-hidden="true">↓</span>
            </button>
          </div>
        </section>

        {/* Open scenic travel breather — unobstructed view as foreground passes camera */}
        <div className="pxlb-scenic-span" aria-hidden="true" />

        {/* LANDMARK 02: THE ARTISAN ATELIER — Pillar 01: Studio (2D Pixel Editor) */}
        <section className="pxlb-landmark" id="studio-engine" aria-label={copy.studioSection.title}>
          <div className="pxlb-container">
            <div className="pxlb-world-plate pxlb-plate-studio">
              <div className="pxlb-landmark-head">
                <div>
                  <p className="pxlb-section-kicker">{copy.studioSection.label}</p>
                  <h2>{copy.studioSection.title}</h2>
                  <p className="pxlb-section-lead">{copy.studioSection.lead}</p>
                </div>
                <button
                  type="button"
                  className="pxlb-btn pxlb-btn-ink"
                  onClick={onStartCreating}
                >
                  {copy.studioSection.openStudioCta}
                </button>
              </div>

              <div className="pxlb-studio-workbench">
                <div className="pxlb-studio-rail" role="tablist" aria-label={t('landing.capabilitiesAria')}>
                  {studioTabOrder.map((tabId) => {
                    const active = activeStudioTab === tabId
                    const tabCopy = copy.studioSection.tabs[tabId]
                    return (
                      <button
                        key={tabId}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`pxlb-studio-tab ${active ? 'is-active' : ''}`}
                        data-testid={`studio-tab-${tabId}`}
                        onClick={() => setActiveStudioTab(tabId)}
                      >
                        <span className="pxlb-tab-num">{tabCopy.num}</span>
                        <span className="pxlb-tab-copy">
                          <strong>{tabCopy.label}</strong>
                          <span>{tabCopy.headline}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="pxlb-studio-viewport" role="tabpanel">
                  <figure className="pxlb-studio-capture">
                    <div className="pxlb-capture-bar" aria-hidden="true">
                      <span>{copy.studioSection.captureNote}</span>
                      <span className="tabular">{activeTabCopy.num} / 04</span>
                    </div>
                    <img
                      src={activeTabCopy.screenshot}
                      alt={activeTabCopy.caption}
                      data-testid="studio-active-screenshot"
                      referrerPolicy="no-referrer"
                      decoding="async"
                    />
                  </figure>

                  <div className="pxlb-studio-caption-band">
                    <div className="pxlb-studio-detail">
                      <h3>{activeTabCopy.headline}</h3>
                      <p>{activeTabCopy.description}</p>
                    </div>
                    <ul className="pxlb-spec-ledger">
                      {activeTabCopy.specs.map((spec) => (
                        <li key={spec}>{spec}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Open scenic travel breather — foreground stone lantern & blossom approach */}
        <div className="pxlb-scenic-span" aria-hidden="true" />

        {/* LANDMARK 03: BLOSSOM SHRINE TERRACE — Pillar 02: Community (pxlb.fun) */}
        <section className="pxlb-landmark" id="community-ecosystem" aria-label={copy.communitySection.title}>
          <div className="pxlb-container">
            <div className="pxlb-world-plate pxlb-plate-community">
              <div className="pxlb-landmark-head">
                <div>
                  <p className="pxlb-section-kicker">{copy.communitySection.label}</p>
                  <h2>{copy.communitySection.title}</h2>
                  <p className="pxlb-section-lead">{copy.communitySection.lead}</p>
                </div>
                <a
                  href={communityHomeUrl}
                  className="pxlb-btn pxlb-btn-ink"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {copy.communitySection.visitCommunity}
                </a>
              </div>

              <div className="pxlb-gallery-subhead">
                <span className="pxlb-mono-micro">{copy.communitySection.inspectHint}</span>
              </div>

              <div className="pxlb-masonry-grid">
                {artworks.map((art) => (
                  <article
                    key={art.id}
                    className={`pxlb-masonry-item aspect-${art.aspect.replace('/', '-')}`}
                  >
                    <button
                      type="button"
                      className="pxlb-masonry-trigger"
                      data-testid={`gallery-item-${art.id}`}
                      aria-label={`${copy.communitySection.inspectAction}: ${art.title}`}
                      onClick={() => {
                        setInspectedArtworkId(art.id)
                        setCopiedHex(null)
                      }}
                    >
                      <div className="pxlb-masonry-media">
                        <img
                          src={art.src}
                          alt={art.alt}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          decoding="async"
                        />
                      </div>
                      <div className="pxlb-masonry-meta">
                        <div className="pxlb-masonry-top">
                          <span className="pxlb-mono-micro">{art.dimensions}</span>
                          <span className="pxlb-palette-dots" aria-hidden="true">
                            {art.palette.map((color) => (
                              <span key={color} style={{ backgroundColor: color }} />
                            ))}
                          </span>
                        </div>
                        <h3>{art.title}</h3>
                        <p>{art.note}</p>
                      </div>
                    </button>
                  </article>
                ))}
              </div>

              <div className="pxlb-themes-ledger">
                <div className="pxlb-themes-head">
                  <div>
                    <h3>{copy.communitySection.themesHeading}</h3>
                    <p>{copy.communitySection.themesSub}</p>
                  </div>
                </div>
                <div className="pxlb-themes-list">
                  {themePreviews.map((themeItem) => {
                    const isActive =
                      theme === 'custom' && activeCommunityThemeId === themeItem.id
                    return (
                      <button
                        key={themeItem.id}
                        type="button"
                        className={`pxlb-theme-row ${isActive ? 'is-active' : ''}`}
                        data-testid={`landing-theme-preview-${themeItem.id}`}
                        aria-pressed={isActive}
                        title={copy.communitySection.applyThemeHint}
                        onClick={() => onApplyCommunityTheme?.(themeItem)}
                      >
                        <div className="pxlb-theme-swatches" aria-hidden="true">
                          {themeItem.swatches.map((hex) => (
                            <span key={hex} style={{ backgroundColor: hex }} />
                          ))}
                        </div>
                        <div className="pxlb-theme-meta">
                          <div className="pxlb-theme-title-line">
                            <strong>{themeItem.name}</strong>
                            {isActive ? (
                              <span className="pxlb-theme-active-badge">
                                {copy.communitySection.themeAppliedBadge}
                              </span>
                            ) : null}
                          </div>
                          <span>{themeItem.note}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Open scenic travel breather — descent to moss ruins & twilight harbor */}
        <div className="pxlb-scenic-span" aria-hidden="true" />

        {/* LANDMARK 04: TWILIGHT HARBOR PIER — Pillar 03: Marketplace & Destination CTA */}
        <section className="pxlb-landmark pxlb-landmark-final" id="marketplace-roadmap" aria-label={copy.marketplaceSection.title}>
          <div className="pxlb-container">
            <div className="pxlb-world-plate pxlb-plate-marketplace">
              <div className="pxlb-editorial-head">
                <p className="pxlb-section-kicker">{copy.marketplaceSection.label}</p>
                <h2>{copy.marketplaceSection.title}</h2>
                <p className="pxlb-section-lead">{copy.marketplaceSection.lead}</p>
              </div>

              <div className="pxlb-ledger-columns">
                <div className="pxlb-ledger-col is-live">
                  <div className="pxlb-ledger-col-head">
                    <span className="pxlb-status-tag is-live">{copy.marketplaceSection.liveBadge}</span>
                    <h3>{copy.marketplaceSection.liveHeading}</h3>
                  </div>
                  <ul className="pxlb-ledger-items">
                    {copy.marketplaceSection.liveItems.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="pxlb-ledger-col is-planned">
                  <div className="pxlb-ledger-col-head">
                    <span className="pxlb-status-tag is-planned">{copy.marketplaceSection.upcomingBadge}</span>
                    <h3>{copy.marketplaceSection.upcomingHeading}</h3>
                  </div>
                  <ul className="pxlb-ledger-items">
                    {copy.marketplaceSection.upcomingItems.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pxlb-world-final-cta">
                <div className="pxlb-final-cta-copy">
                  <p className="pxlb-final-kicker">{copy.finalCta.label}</p>
                  <h3>{copy.finalCta.title}</h3>
                  <p>{copy.finalCta.lead}</p>
                </div>
                <div className="pxlb-final-cta-actions">
                  <button
                    type="button"
                    className="pxlb-btn pxlb-btn-ink"
                    onClick={onStartCreating}
                  >
                    {copy.finalCta.createButton}
                  </button>
                  <a
                    href={communityHomeUrl}
                    className="pxlb-btn pxlb-btn-paper-outline"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {copy.finalCta.communityButton}
                  </a>
                  <button
                    type="button"
                    className="pxlb-btn pxlb-btn-paper-outline"
                    data-testid="final-cta-feedback"
                    onClick={() => scrollToLandmark('preview-feedback')}
                  >
                    {previewCopy.finalCtaFeedbackButton}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="pxlb-scenic-span" aria-hidden="true" />

        <DevStatusSection
          copy={previewCopy}
          onJumpToFeedback={() => scrollToLandmark('preview-feedback')}
        />

        <div className="pxlb-scenic-span" aria-hidden="true" />

        <PreviewFeedbackSection
          copy={previewCopy}
          locale={locale}
          theme={theme}
        />

        <div className="pxlb-world-footer-wrap">
          <PublicFooter
            locale={locale}
            communityUrl={communityHomeUrl}
            uiLanguage={uiLanguage}
            onChangeLanguage={onChangeLanguage}
            theme={theme}
            activeCommunityThemeName={activeCommunityThemeName}
            onChangeTheme={onChangeTheme}
          />
        </div>
      </main>

      {/* Bottom Journey Waypoint Dock */}
      <aside className="pxlb-journey-dock" aria-label={copy.journeyHud.ariaLabel}>
        <div
          className="pxlb-journey-progress-track"
          aria-hidden="true"
        >
          <div
            className="pxlb-journey-progress-fill"
            style={{ transform: `scaleX(${scrollProgress})` }}
          />
        </div>

        <div className="pxlb-journey-dock-inner">
          <div className="pxlb-waypoint-row" role="navigation" aria-label={copy.journeyHud.ariaLabel}>
            {copy.journeyHud.waypoints.map((wp) => {
              const active = activeWaypoint === wp.target
              return (
                <button
                  key={wp.id}
                  type="button"
                  className={`pxlb-waypoint-btn ${active ? 'is-active' : ''}`}
                  data-testid={`world-waypoint-${wp.id}`}
                  aria-current={active ? 'location' : undefined}
                  onClick={() => scrollToLandmark(wp.target)}
                >
                  <span className="pxlb-waypoint-num tabular">{wp.num}</span>
                  <span className="pxlb-waypoint-label">{wp.label}</span>
                </button>
              )
            })}
          </div>

          <div className="pxlb-mood-switch" role="group" aria-label={copy.journeyHud.lightingAria}>
            {lightingOrder.map((mode) => {
              const active = moodSetting === mode
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  className={`pxlb-mood-btn ${active ? 'is-active' : ''}`}
                  data-testid={`world-mood-${mode}`}
                  onClick={() => setMoodSetting(mode)}
                >
                  {copy.journeyHud.lightingOptions[mode]}
                </button>
              )
            })}
          </div>
        </div>
      </aside>

      {inspectedArtwork ? (
        <div
          className="pxlb-lightbox-backdrop"
          data-testid="gallery-inspector-modal"
          role="dialog"
          aria-modal="true"
          aria-label={inspectedArtwork.title}
          onClick={() => setInspectedArtworkId(null)}
        >
          <div className="pxlb-lightbox-panel" onClick={(event) => event.stopPropagation()}>
            <header className="pxlb-lightbox-head">
              <div>
                <span className="pxlb-mono-micro">
                  {copy.communitySection.specimenCreditTitle} · {inspectedArtwork.dimensions}
                </span>
                <h3>{inspectedArtwork.title}</h3>
              </div>
              <div className="pxlb-lightbox-controls">
                <button
                  type="button"
                  className={`pxlb-zoom-toggle ${zoomPixelated ? 'is-active' : ''}`}
                  data-testid="inspector-zoom-toggle"
                  onClick={() => setZoomPixelated((prev) => !prev)}
                >
                  {zoomPixelated
                    ? copy.communitySection.pixelZoomLabel
                    : copy.communitySection.smoothZoomLabel}
                </button>
                <button
                  type="button"
                  className="pxlb-lightbox-close"
                  data-testid="inspector-close"
                  aria-label={copy.communitySection.closeModal}
                  onClick={() => setInspectedArtworkId(null)}
                >
                  ×
                </button>
              </div>
            </header>

            <div className={`pxlb-lightbox-viewport ${zoomPixelated ? 'is-pixelated' : ''}`}>
              <img
                src={inspectedArtwork.src}
                alt={inspectedArtwork.alt}
                referrerPolicy="no-referrer"
              />
            </div>

            <footer className="pxlb-lightbox-foot">
              <div>
                <p className="pxlb-lightbox-note">{inspectedArtwork.note}</p>
                <span className="pxlb-mono-micro">{inspectedArtwork.sourceNote}</span>
              </div>
              <div className="pxlb-inspector-swatches">
                {inspectedArtwork.palette.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className="pxlb-swatch-chip"
                    onClick={() => handleCopySwatch(hex)}
                  >
                    <span className="pxlb-swatch-box" style={{ backgroundColor: hex }} />
                    <span className="tabular">
                      {copiedHex === hex ? copy.communitySection.copyHexSuccess : hex}
                    </span>
                  </button>
                ))}
              </div>
            </footer>
          </div>
        </div>
      ) : null}
    </div>
  )
}
