import type { StudioLocale } from '../../locale'
import { navigateTo, type StudioRouteId } from '../../routing'
import { getLegalDocument, usePortalLang } from './portalCopy'
import { PublicFooter } from './PublicFooter'

export function LegalPage({
  route,
  locale,
  communityUrl,
}: {
  readonly route: Exclude<StudioRouteId, 'landing' | 'dashboard' | 'new-project' | 'editor'>
  readonly locale: StudioLocale
  readonly communityUrl: string
}) {
  const lang = usePortalLang(locale)
  const doc = getLegalDocument(route, lang)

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
        <nav className="portal-topbar-actions" aria-label="Portal navigation">
          <a
            href="/dashboard"
            className="button"
            onClick={(event) => {
              event.preventDefault()
              navigateTo('/dashboard')
            }}
          >
            {lang === 'id' ? 'Dasbor' : 'Dashboard'}
          </a>
          <a href={communityUrl} className="button" target="_blank" rel="noopener noreferrer">
            {lang === 'id' ? 'Komunitas PXLB' : 'Community'}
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
              {lang === 'id' ? 'Kembali ke Beranda Studio' : 'Back to Studio Home'}
            </a>
          </div>
        </article>
      </main>

      <PublicFooter locale={locale} communityUrl={communityUrl} />
    </div>
  )
}
