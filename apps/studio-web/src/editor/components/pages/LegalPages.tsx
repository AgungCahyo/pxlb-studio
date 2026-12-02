import type { StudioLocale } from '../../locale'
import { useStudioText } from '../../localeContext'
import { navigateTo, type StudioRouteId } from '../../routing'
import { getLegalDocument } from './portalCopy'
import { PublicFooter } from './PublicFooter'

export function LegalPage({
  route,
  locale,
  communityUrl,
  uiLanguage = 'system',
  onChangeLanguage,
}: {
  readonly route: Exclude<StudioRouteId, 'landing' | 'dashboard' | 'new-project' | 'editor'>
  readonly locale: StudioLocale
  readonly communityUrl: string
  readonly uiLanguage?: StudioLocale | 'system' | undefined
  readonly onChangeLanguage?: ((next: StudioLocale | 'system') => void) | undefined
}) {
  const t = useStudioText()
  const doc = getLegalDocument(route, locale)

  return (
    <div className="portal-scroll-shell" data-testid={`legal-page-${route}`}>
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
        <nav className="portal-topbar-actions" aria-label={t('portal.nav.portalAria')}>
          <a
            href="/dashboard"
            className="button"
            onClick={(event) => {
              event.preventDefault()
              navigateTo('/dashboard')
            }}
          >
            {t('portal.nav.dashboard')}
          </a>
          <a href={communityUrl} className="button" target="_blank" rel="noopener noreferrer">
            {t('portal.nav.community')}
          </a>
        </nav>
      </header>

      <main className="legal-main">
        <article className="legal-article bevel-panel">
          <p className="legal-eyebrow" data-testid="legal-dates">{doc.effectiveLabel}</p>
          <h1>{doc.title}</h1>
          <p className="legal-subtitle">{doc.subtitle}</p>
          <div className="legal-sections">
            {doc.sections.map((section) => (
              <section key={section.heading} className="legal-section">
                <h2>{section.heading}</h2>
                {section.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                {section.bullets ? (
                  <ul>
                    {section.bullets.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>
          <div className="legal-back-row">
            <a
              href="/"
              className="button button-accent"
              onClick={(event) => {
                event.preventDefault()
                navigateTo('/')
              }}
            >
              {t('portal.legal.backHome')}
            </a>
          </div>
        </article>
      </main>

      <PublicFooter
        locale={locale}
        communityUrl={communityUrl}
        uiLanguage={uiLanguage}
        onChangeLanguage={onChangeLanguage}
      />
    </div>
  )
}
