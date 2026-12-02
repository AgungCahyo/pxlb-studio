import type { CommunitySession } from '../../community/contract'
import type { StudioLocale } from '../../locale'
import { loadOnboardingState } from '../../onboarding'
import { navigateTo } from '../../routing'
import { PublicFooter } from './PublicFooter'
import { usePortalLang } from './portalCopy'

export interface StudioLandingPageProps {
  readonly locale: StudioLocale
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
  const lang = usePortalLang(locale)
  const onboardingDone = loadOnboardingState()?.completed === true
  const userLabel =
    communitySession?.user.displayName || communitySession?.user.username || communitySession?.user.id

  const capabilities =
    lang === 'id'
      ? [
          {
            title: 'Lapisan, Bingkai & Tileset',
            body: 'Bekerja dengan lapisan raster, folder, klip mask, lini masa animasi multi-bingkai, dan alat tileset terintegrasi.',
          },
          {
            title: 'Simpan Lokal & Sinkronisasi Drive',
            body: 'Proyek disimpan secara instan di IndexedDB perangkat Anda dengan dukungan sinkronisasi Google Drive (drive.file) opsional.',
          },
          {
            title: 'Ekspor Produksi Lengkap',
            body: 'Ekspor PNG skala presisi, GIF animasi, sprite sheet, .pxlb / .px, Aseprite (.aseprite), PSD, serta rekaman timelapse.',
          },
          {
            title: 'Publikasi ke Komunitas PXLB',
            body: 'Bagikan gambar sampul PNG yang sudah diratakan ke pxlb.fun sambil menjaga lapisan dan berkas sumber Anda tetap pribadi.',
          },
        ]
      : [
          {
            title: 'Layers, Timelines & Tilesets',
            body: 'Paint on indexed or RGBA layers with clipping masks, frame-by-frame animation tags, symmetry guides, and tilemap tools.',
          },
          {
            title: 'Local-First & Opt-In Drive Sync',
            body: 'Artworks persist automatically on your device via IndexedDB, with optional conflict-safe Google Drive (drive.file) synchronization.',
          },
          {
            title: 'Production Asset Exports',
            body: 'Export crisp integer-scaled PNGs, animated GIFs, sprite sheets, native .px/.pxlb.json, Aseprite (.aseprite), PSD, and .pxtl timelapses.',
          },
          {
            title: 'Direct PXLB Community Publishing',
            body: 'Sign in with pxlb.fun to publish your flattened PNG cover artwork with a caption while editable layers remain private.',
          },
        ]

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

        <nav className="portal-topbar-actions" aria-label="Studio navigation">
          {communityReturnUrl ? (
            <a
              href={communityReturnUrl}
              className="button"
              data-testid="landing-return-community"
              rel="noopener noreferrer"
            >
              ← Back to PXLB
            </a>
          ) : null}
          {communityReauthRequired && communityReauthUrl ? (
            <a
              href={communityReauthUrl}
              className="button button-accent"
              data-testid="landing-reauth"
            >
              {lang === 'id' ? 'Masuk Ulang PXLB' : 'Re-authenticate PXLB'}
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
                {lang === 'id' ? 'Dasbor' : 'Dashboard'}
              </button>
              <button
                type="button"
                className="button"
                data-testid="landing-logout"
                onClick={onLogoutCommunity}
              >
                {lang === 'id' ? 'Keluar' : 'Sign out'}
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
                  {lang === 'id' ? 'Dasbor Proyek' : 'Project Dashboard'}
                </button>
              ) : null}
              <a
                href={communityLoginUrl}
                className="button"
                data-testid="landing-signin"
              >
                {lang === 'id' ? 'Masuk PXLB' : 'Sign in with PXLB'}
              </a>
            </>
          )}
        </nav>
      </header>

      <main className="landing-main">
        <section className="landing-hero bevel-panel">
          <p className="landing-kicker">studio.pxlb.fun · PXLB Creative Ecosystem</p>
          <h1>
            {lang === 'id'
              ? 'Studio Pixel Art & Animasi Siap Produksi di Peramban Anda'
              : 'Precision Pixel Art & Sprite Animation Studio for the Web'}
          </h1>
          <p className="landing-lead">
            {lang === 'id'
              ? 'Kelola proyek sprite, gambar bingkai animasi, dan ekspor aset game atau bagikan sampul karya ke Komunitas PXLB (pxlb.fun).'
              : 'Organize multi-project workspaces, create indexed or RGBA pixel art canvases, and publish finished artwork covers straight to PXLB Community.'}
          </p>

          <div className="landing-cta-row">
            <button
              type="button"
              className="button button-accent landing-cta-primary"
              data-testid="landing-start-creating"
              onClick={onStartCreating}
            >
              {lang === 'id' ? 'Mulai Berkarya' : 'Start Creating'}
            </button>
            <a
              href={communityHomeUrl}
              className="button landing-cta-secondary"
              data-testid="landing-explore-community"
              target="_blank"
              rel="noopener noreferrer"
            >
              {lang === 'id' ? 'Jelajahi Komunitas' : 'Explore Community'}
            </a>
          </div>

          <div className="landing-meta-row">
            <span>
              {savedProjectCount > 0
                ? lang === 'id'
                  ? `${savedProjectCount} proyek tersimpan di perangkat ini`
                  : `${savedProjectCount} saved project${savedProjectCount === 1 ? '' : 's'} on this device`
                : lang === 'id'
                  ? 'Bekerja offline di perangkat Anda — masuk opsional'
                  : 'Works locally in your browser — sign-in is optional'}
            </span>
            <span className="landing-legal-inline">
              <a
                href="/privacy"
                onClick={(event) => {
                  event.preventDefault()
                  navigateTo('/privacy')
                }}
              >
                {lang === 'id' ? 'Kebijakan Privasi' : 'Privacy Policy'}
              </a>
              {' · '}
              <a
                href="/terms"
                onClick={(event) => {
                  event.preventDefault()
                  navigateTo('/terms')
                }}
              >
                {lang === 'id' ? 'Ketentuan' : 'Terms'}
              </a>
            </span>
          </div>
        </section>

        <section className="landing-capabilities" aria-label="Studio capabilities">
          {capabilities.map((cap) => (
            <article key={cap.title} className="landing-cap-card bevel-panel">
              <h2>{cap.title}</h2>
              <p>{cap.body}</p>
            </article>
          ))}
        </section>
      </main>

      <PublicFooter locale={locale} communityUrl={communityHomeUrl} />
    </div>
  )
}
