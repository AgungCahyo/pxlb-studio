import { useState } from 'react'
import type { CommunitySession } from '../../community/contract'
import { isThreeDEnabled } from '../../config/featureFlags'
import type { StudioLocale } from '../../locale'
import { useStudioText } from '../../localeContext'
import { loadOnboardingState } from '../../onboarding'
import { navigateTo } from '../../routing'
import { PublicFooter } from './PublicFooter'
import { Landing2D3DShowcase } from './landing/Landing2D3DShowcase'
import { LandingUniverseCanvas } from './landing/LandingUniverseCanvas'
import {
  BUILTIN_THEME_PREVIEWS,
  SHOWCASE_ARTWORKS,
  getLandingCopy,
  type HeroStageId,
  type ShowcaseArtwork,
  type StudioTabId,
} from './landing/landingCopy'
import type { LabProjectionMode, LabSubjectId } from './landing/voxelDioramas'

export interface StudioLandingPageProps {
  readonly locale: StudioLocale
  readonly uiLanguage?: StudioLocale | 'system' | undefined
  readonly onChangeLanguage?: ((next: StudioLocale | 'system') => void) | undefined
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

export function StudioLandingPage({
  locale,
  uiLanguage = 'system',
  onChangeLanguage,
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
  const threeDActive = isThreeDEnabled()
  const onboardingDone = loadOnboardingState()?.completed === true
  const userLabel =
    communitySession?.user.displayName || communitySession?.user.username || communitySession?.user.id

  const [heroStage, setHeroStage] = useState<HeroStageId>('volumetric')
  const [activeStudioTab, setActiveStudioTab] = useState<StudioTabId>('canvas')
  const [labMode, setLabMode] = useState<LabProjectionMode>('voxel')
  const [labSubject, setLabSubject] = useState<LabSubjectId>('hero')
  const [inspectedArtwork, setInspectedArtwork] = useState<ShowcaseArtwork | null>(null)
  const [zoomPixelated, setZoomPixelated] = useState(true)
  const [copiedHex, setCopiedHex] = useState<string | null>(null)

  const savedLabel =
    savedProjectCount === 1
      ? t('landing.savedCountOne')
      : savedProjectCount > 1
        ? t('landing.savedCountMany', { count: savedProjectCount })
        : t('landing.worksLocally')

  const activeTabCopy = copy.studioSection.tabs[activeStudioTab]
  const heroStageOrder: readonly HeroStageId[] = ['sprite', 'relief', 'volumetric']
  const studioTabOrder: readonly StudioTabId[] = ['canvas', 'animation', 'palettes', 'threeD']
  const modeOrder: readonly LabProjectionMode[] = ['twoD', 'extrude', 'voxel', 'layers']
  const subjectOrder: readonly LabSubjectId[] = ['hero', 'gem', 'isle']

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
    <div className="portal-scroll-shell pxlb-landing" data-testid="studio-landing-page">
      <header className="pxlb-nav-wrap">
        <div className="pxlb-nav-inner">
          <a
            href="/"
            className="pxlb-brand"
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
            <a href="#studio-engine">{copy.nav.studio}</a>
            <a href="#two-d-meets-three-d">{copy.nav.twoDToThreeD}</a>
            <a href="#community-ecosystem">{copy.nav.community}</a>
            <a href="#marketplace-roadmap">{copy.nav.ecosystem}</a>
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

      <main className="pxlb-landing-main">
        {/* 1. HERO: Warm Paper Craftsmanship + Single Focal 2D-to-3D Specimen */}
        <section className="pxlb-hero" aria-label={copy.hero.eyebrow}>
          <div className="pxlb-container pxlb-hero-grid">
            <div className="pxlb-hero-copy">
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

              <div className="pxlb-hero-meta">
                <span className="tabular">{savedLabel}</span>
                <span className="pxlb-hero-legal">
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

            <div className="pxlb-hero-specimen">
              <div className="pxlb-specimen-frame">
                <div className="pxlb-specimen-header">
                  <span className="pxlb-mono-micro">{copy.hero.specimenTag}</span>
                  <span className="pxlb-mono-micro pxlb-stage-code" data-testid="hero-stage-code">
                    {copy.hero.stages[heroStage].code}
                  </span>
                </div>

                <LandingUniverseCanvas
                  activeStage={heroStage}
                  fallbackLabel={copy.hero.webglFallbackNote}
                />

                <div className="pxlb-specimen-ruler">
                  <div className="pxlb-stage-tabs" role="tablist" aria-label={copy.hero.stageAria}>
                    {heroStageOrder.map((stageId) => {
                      const active = heroStage === stageId
                      return (
                        <button
                          key={stageId}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          className={`pxlb-stage-btn ${active ? 'is-active' : ''}`}
                          data-testid={`hero-stage-${stageId}`}
                          onClick={() => setHeroStage(stageId)}
                        >
                          {copy.hero.stages[stageId].label}
                        </button>
                      )
                    })}
                  </div>
                  <span className="pxlb-interact-hint">{copy.hero.interactHint}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. EDITORIAL MANIFESTO: Asymmetric Spatial Spread (No SaaS Cards) */}
        <section className="pxlb-section pxlb-section-paper pxlb-section-ruled" id="vision">
          <div className="pxlb-container pxlb-manifesto-grid">
            <div className="pxlb-manifesto-lead">
              <p className="pxlb-section-kicker">{copy.vision.label}</p>
              <h2>{copy.vision.title}</h2>
              <p className="pxlb-section-lead">{copy.vision.lead}</p>
            </div>

            <ol className="pxlb-manifesto-index">
              {copy.vision.pillars.map((pillar) => (
                <li key={pillar.tag} className="pxlb-manifesto-row">
                  <span className="pxlb-mono-tag">{pillar.tag}</span>
                  <div>
                    <h3>{pillar.title}</h3>
                    <p>{pillar.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 3. STUDIO: Large Real Application Captures */}
        <section className="pxlb-section pxlb-section-sand pxlb-section-ruled" id="studio-engine">
          <div className="pxlb-container">
            <div className="pxlb-section-split-head">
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
        </section>

        {/* 4. 2D → 3D DARKROOM BENCH */}
        <section className="pxlb-section pxlb-section-ink" id="two-d-meets-three-d">
          <div className="pxlb-container">
            <div className="pxlb-lab-ribbon" aria-hidden="true">
              <span>{copy.bridge2d3d.flowRibbon[0]}</span>
              <span className="pxlb-ribbon-arrow">→</span>
              <span>{copy.bridge2d3d.flowRibbon[1]}</span>
              <span className="pxlb-ribbon-arrow">→</span>
              <span className="is-accent">{copy.bridge2d3d.flowRibbon[2]}</span>
            </div>

            <div className="pxlb-lab-layout">
              <div className="pxlb-lab-visual">
                <Landing2D3DShowcase
                  subject={labSubject}
                  mode={labMode}
                  dragHint={copy.bridge2d3d.dragHint}
                  resetLabel={copy.bridge2d3d.resetCamera}
                />
              </div>

              <div className="pxlb-lab-controls">
                <p className="pxlb-section-kicker">{copy.bridge2d3d.label}</p>
                <h2>{copy.bridge2d3d.title}</h2>
                <p className="pxlb-section-lead pxlb-lead-on-dark">{copy.bridge2d3d.lead}</p>

                <div className="pxlb-control-group">
                  <div className="pxlb-btn-row" role="tablist" aria-label={copy.bridge2d3d.modesAria}>
                    {modeOrder.map((modeId) => (
                      <button
                        key={modeId}
                        type="button"
                        role="tab"
                        aria-selected={labMode === modeId}
                        className={`pxlb-mode-btn ${labMode === modeId ? 'is-active' : ''}`}
                        data-testid={`lab-mode-${modeId}`}
                        onClick={() => setLabMode(modeId)}
                      >
                        {copy.bridge2d3d.modes[modeId]}
                      </button>
                    ))}
                  </div>

                  <div className="pxlb-btn-row" role="tablist" aria-label={copy.bridge2d3d.subjectsAria}>
                    {subjectOrder.map((subjectId) => (
                      <button
                        key={subjectId}
                        type="button"
                        role="tab"
                        aria-selected={labSubject === subjectId}
                        className={`pxlb-subject-btn ${labSubject === subjectId ? 'is-active' : ''}`}
                        data-testid={`lab-subject-${subjectId}`}
                        onClick={() => setLabSubject(subjectId)}
                      >
                        {copy.bridge2d3d.subjects[subjectId]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pxlb-lab-specs">
                  <h3>{copy.bridge2d3d.generatorsTitle}</h3>
                  <ul className="pxlb-generator-list">
                    {copy.bridge2d3d.generators.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <p className="pxlb-flag-note">
                    {threeDActive ? copy.bridge2d3d.flagEnabledNote : copy.bridge2d3d.flagPreviewNote}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. COMMUNITY MASONRY GALLERY & STUDIO THEMES */}
        <section className="pxlb-section pxlb-section-paper pxlb-section-ruled" id="community-ecosystem">
          <div className="pxlb-container">
            <div className="pxlb-section-split-head">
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
              {SHOWCASE_ARTWORKS.map((art) => (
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
                      setInspectedArtwork(art)
                      setCopiedHex(null)
                    }}
                  >
                    <div className="pxlb-masonry-media">
                      <img src={art.src} alt={art.alt} loading="lazy" decoding="async" />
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
                {BUILTIN_THEME_PREVIEWS.map((theme) => (
                  <div key={theme.id} className="pxlb-theme-row">
                    <div className="pxlb-theme-swatches" aria-hidden="true">
                      {theme.swatches.map((hex) => (
                        <span key={hex} style={{ backgroundColor: hex }} />
                      ))}
                    </div>
                    <div className="pxlb-theme-meta">
                      <strong>{theme.name}</strong>
                      <span>{theme.note}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 6. HONEST FORMATS & ROADMAP SPEC SHEET */}
        <section className="pxlb-section pxlb-section-warm-wash pxlb-section-ruled" id="marketplace-roadmap">
          <div className="pxlb-container">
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
          </div>
        </section>

        {/* 7. FINAL CTA */}
        <section className="pxlb-final-cta">
          <div className="pxlb-container pxlb-final-cta-inner">
            <div className="pxlb-final-cta-copy">
              <p className="pxlb-final-kicker">{copy.finalCta.label}</p>
              <h2>{copy.finalCta.title}</h2>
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
            </div>
          </div>
        </section>
      </main>

      {inspectedArtwork ? (
        <div
          className="pxlb-lightbox-backdrop"
          data-testid="gallery-inspector-modal"
          role="dialog"
          aria-modal="true"
          aria-label={inspectedArtwork.title}
          onClick={() => setInspectedArtwork(null)}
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
                  onClick={() => setInspectedArtwork(null)}
                >
                  ×
                </button>
              </div>
            </header>

            <div className={`pxlb-lightbox-viewport ${zoomPixelated ? 'is-pixelated' : ''}`}>
              <img src={inspectedArtwork.src} alt={inspectedArtwork.alt} />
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

      <PublicFooter
        locale={locale}
        communityUrl={communityHomeUrl}
        uiLanguage={uiLanguage}
        onChangeLanguage={onChangeLanguage}
      />
    </div>
  )
}
