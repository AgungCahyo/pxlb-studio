import { STUDIO_LOCALES, type StudioLocale } from '../../locale'
import { useStudioText } from '../../localeContext'
import { navigateTo } from '../../routing'

export function PublicFooter({
  locale: _locale,
  communityUrl,
  uiLanguage = 'system',
  onChangeLanguage,
}: {
  readonly locale: StudioLocale
  readonly communityUrl: string
  readonly uiLanguage?: StudioLocale | 'system' | undefined
  readonly onChangeLanguage?: ((next: StudioLocale | 'system') => void) | undefined
}) {
  const t = useStudioText()
  const links = [
    { path: '/about', label: t('portal.footer.about') },
    { path: '/privacy', label: t('portal.footer.privacy') },
    { path: '/terms', label: t('portal.footer.terms') },
    { path: '/cookies', label: t('portal.footer.cookies') },
    { path: '/community-guidelines', label: t('portal.footer.communityGuidelines') },
    { path: '/copyright', label: t('portal.footer.copyright') },
    { path: '/data-deletion', label: t('portal.footer.dataDeletion') },
    { path: '/contact', label: t('portal.footer.contact') },
  ] as const

  return (
    <footer className="portal-footer" data-testid="public-footer">
      <div className="portal-footer-inner">
        <div className="portal-footer-brand">
          <strong>PXLB Studio</strong>
          <span>{t('portal.footer.tagline')}</span>
        </div>
        <div className="portal-footer-right">
          <nav
            className="portal-footer-links"
            aria-label={t('portal.footer.linksAria')}
          >
            {links.map((item) => (
              <a
                key={item.path}
                href={item.path}
                data-testid={`footer-link-${item.path.slice(1)}`}
                onClick={(event) => {
                  event.preventDefault()
                  navigateTo(item.path)
                }}
              >
                {item.label}
              </a>
            ))}
            <a href={communityUrl} target="_blank" rel="noopener noreferrer">
              pxlb.fun
            </a>
          </nav>
          {onChangeLanguage ? (
            <label className="portal-language-picker">
              <span>{t('portal.languageLabel')}</span>
              <select
                className="portal-language-select"
                data-testid="portal-language-select"
                aria-label={t('portal.languageAria')}
                value={uiLanguage}
                onChange={(event) =>
                  onChangeLanguage(event.target.value as StudioLocale | 'system')
                }
              >
                <option value="system">{t('settings.language.system')}</option>
                {STUDIO_LOCALES.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.nativeName}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </div>
    </footer>
  )
}
