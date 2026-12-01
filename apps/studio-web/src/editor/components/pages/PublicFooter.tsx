import { navigateTo } from '../../routing'
import type { StudioLocale } from '../../locale'
import { usePortalLang } from './portalCopy'

export function PublicFooter({
  locale,
  communityUrl,
}: {
  readonly locale: StudioLocale
  readonly communityUrl: string
}) {
  const lang = usePortalLang(locale)
  const links = [
    { path: '/about', label: lang === 'id' ? 'Tentang' : 'About' },
    { path: '/privacy', label: lang === 'id' ? 'Privasi' : 'Privacy Policy' },
    { path: '/terms', label: lang === 'id' ? 'Ketentuan' : 'Terms of Service' },
    { path: '/cookies', label: lang === 'id' ? 'Cookie & Penyimpanan' : 'Cookies' },
    {
      path: '/community-guidelines',
      label: lang === 'id' ? 'Pedoman Komunitas' : 'Community Guidelines',
    },
    { path: '/copyright', label: lang === 'id' ? 'Hak Cipta' : 'Copyright' },
    { path: '/data-deletion', label: lang === 'id' ? 'Hapus Data' : 'Data Deletion' },
    { path: '/contact', label: lang === 'id' ? 'Kontak' : 'Contact' },
  ] as const

  return (
    <footer className="portal-footer" data-testid="public-footer">
      <div className="portal-footer-inner">
        <div className="portal-footer-brand">
          <strong>PXLB Studio</strong>
          <span>
            {lang === 'id'
              ? 'Studio pixel art web terhubung dengan komunitas PXLB.'
              : 'Browser pixel art studio for the PXLB creative ecosystem.'}
          </span>
        </div>
        <nav
          className="portal-footer-links"
          aria-label={lang === 'id' ? 'Tautan hukum dan dukungan' : 'Legal and support links'}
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
      </div>
    </footer>
  )
}
