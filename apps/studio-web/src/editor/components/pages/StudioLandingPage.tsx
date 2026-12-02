import type { CommunitySession } from '../../community/contract'
import type { StudioLocale } from '../../locale'
import { useStudioText } from '../../localeContext'
import { loadOnboardingState } from '../../onboarding'
import { navigateTo } from '../../routing'
import { PublicFooter } from './PublicFooter'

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
  const onboardingDone = loadOnboardingState()?.completed === true
  const userLabel =
    communitySession?.user.displayName || communitySession?.user.username || communitySession?.user.id

  const capabilities = [
    { title: t('landing.cap1.title'), body: t('landing.cap1.body') },
    { title: t('landing.cap2.title'), body: t('landing.cap2.body') },
    { title: t('landing.cap3.title'), body: t('landing.cap3.body') },
    { title: t('landing.cap4.title'), body: t('landing.cap4.body') },
  ] as const

  const savedLabel =
    savedProjectCount === 1
      ? t('landing.savedCountOne')
      : savedProjectCount > 1
        ? t('landing.savedCountMany', { count: savedProjectCount })
        : t('landing.worksLocally')

  return (
    <div className="portal-scroll-shell" data-testid="studio-landing-page">
      <header className="portal-topbar">
        <a
          href="/"
          className="portal-brand"
          onClick={(event) => {
            event.preventDefault()
            navigateTo('/')
          }}
        >
          <span className="portal-brand-mark" aria-hidden="true">
            PX
          </span>
          <span>PXLB Studio</span>
        </a>

        <nav className="portal-topbar-actions" aria-label={t('portal.nav.studioAria')}>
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
                className="button"
                data-testid="landing-signin"
              >
                {t('portal.nav.signInWithPxlb')}
              </a>
            </>
          )}
        </nav>
      </header>

      <main className="landing-main">
        <section className="landing-hero bevel-panel">
          <p className="landing-kicker">studio.pxlb.fun · PXLB</p>
          <h1>{t('landing.heroTitle')}</h1>
          <p className="landing-lead">{t('landing.heroLead')}</p>

          <div className="landing-cta-row">
            <button
              type="button"
              className="button button-accent landing-cta-primary"
              data-testid="landing-start-creating"
              onClick={onStartCreating}
            >
              {t('landing.startCreating')}
            </button>
            <a
              href={communityHomeUrl}
              className="button landing-cta-secondary"
              data-testid="landing-explore-community"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('landing.exploreCommunity')}
            </a>
          </div>

          <div className="landing-meta-row">
            <span className="tabular">{savedLabel}</span>
            <span className="landing-legal-inline">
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
        </section>

        <section className="landing-capabilities" aria-label={t('landing.capabilitiesAria')}>
          {capabilities.map((cap) => (
            <article key={cap.title} className="landing-cap-card bevel-panel">
              <h2>{cap.title}</h2>
              <p>{cap.body}</p>
            </article>
          ))}
        </section>
      </main>

      <PublicFooter
        locale={locale}
        communityUrl={communityHomeUrl}
        uiLanguage={uiLanguage}
        onChangeLanguage={onChangeLanguage}
      />
    </div>
  )
}
