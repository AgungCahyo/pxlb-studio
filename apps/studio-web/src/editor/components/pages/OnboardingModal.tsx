import { useEffect, useState } from 'react'
import { Icon } from '../../icons'
import type { CommunitySession } from '../../community/contract'
import type { StudioLocale } from '../../locale'
import type { StorageLocationMode } from '../../storage/storageContracts'
import { saveOnboardingState } from '../../onboarding'
import { usePortalLang } from './portalCopy'

export interface OnboardingModalProps {
  readonly open: boolean
  readonly locale: StudioLocale
  readonly communitySession: CommunitySession | null
  readonly communityLoginUrl: string
  readonly initialStorageLocation: StorageLocationMode
  readonly onSelectStorageLocation: (next: StorageLocationMode) => void
  readonly onComplete: (choice: StorageLocationMode) => void
  readonly onClose: () => void
}

export function OnboardingModal({
  open,
  locale,
  communitySession,
  communityLoginUrl,
  initialStorageLocation,
  onSelectStorageLocation,
  onComplete,
  onClose,
}: OnboardingModalProps) {
  const lang = usePortalLang(locale)
  const [step, setStep] = useState<'auth' | 'storage'>(communitySession ? 'storage' : 'auth')
  const [selectedStorage, setSelectedStorage] = useState<StorageLocationMode>(initialStorageLocation)

  useEffect(() => {
    if (open) {
      setStep(communitySession ? 'storage' : 'auth')
      setSelectedStorage(initialStorageLocation)
    }
  }, [open, communitySession, initialStorageLocation])

  if (!open) return null

  const finishOnboarding = () => {
    onSelectStorageLocation(selectedStorage)
    saveOnboardingState({
      completed: true,
      completedAt: new Date().toISOString(),
      storageChoice: selectedStorage,
      authMode: communitySession ? 'community' : 'guest',
    })
    onComplete(selectedStorage)
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'id' ? 'Pengaturan Awal Studio' : 'Studio Onboarding'}
      data-testid="onboarding-modal"
    >
      <div className="portal-modal-card bevel-panel">
        <header className="portal-modal-head">
          <div>
            <p className="legal-eyebrow">
              {step === 'auth'
                ? lang === 'id'
                  ? 'Langkah 1 dari 2 · Akun'
                  : 'Step 1 of 2 · Account'
                : lang === 'id'
                  ? 'Langkah 2 dari 2 · Penyimpanan Proyek'
                  : 'Step 2 of 2 · Project Storage'}
            </p>
            <h2>
              {step === 'auth'
                ? lang === 'id'
                  ? 'Hubungkan Akun PXLB Anda'
                  : 'Connect Your PXLB Account'
                : lang === 'id'
                  ? 'Pilih Tempat Menyimpan Karya'
                  : 'Choose Where Artworks Are Stored'}
            </h2>
          </div>
          <button
            type="button"
            className="mini-button"
            data-testid="onboarding-close"
            aria-label={lang === 'id' ? 'Tutup' : 'Close'}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        {step === 'auth' ? (
          <div className="onboarding-body" data-testid="onboarding-step-auth">
            <p className="portal-modal-copy">
              {communitySession
                ? lang === 'id'
                  ? `Masuk sebagai ${communitySession.user.displayName || communitySession.user.username || 'Anggota PXLB'}. Anda siap memublikasikan karya langsung ke Komunitas PXLB.`
                  : `Signed in as ${communitySession.user.displayName || communitySession.user.username || 'PXLB Member'}. You can publish flattened covers straight to PXLB Community.`
                : lang === 'id'
                  ? 'Masuk dengan akun pxlb.fun untuk memublikasikan karya ke Komunitas PXLB, atau langsung mulai dalam Mode Lokal Perangkat tanpa akun.'
                  : 'Sign in with your pxlb.fun account to publish pixel art to PXLB Community, or continue straight into Local Studio with zero account required.'}
            </p>
            <div className="onboarding-choices">
              {!communitySession ? (
                <a
                  href={communityLoginUrl}
                  className="button button-accent onboarding-primary-link"
                  data-testid="onboarding-signin-pxlb"
                >
                  {lang === 'id' ? 'Masuk dengan Akun PXLB (pxlb.fun)' : 'Sign in with PXLB Account (pxlb.fun)'}
                </a>
              ) : null}
              <button
                type="button"
                className={communitySession ? 'button button-accent' : 'button'}
                data-testid="onboarding-continue-guest"
                onClick={() => setStep('storage')}
              >
                {communitySession
                  ? lang === 'id'
                    ? 'Lanjutkan ke Pengaturan Penyimpanan'
                    : 'Continue to Storage Setup'
                  : lang === 'id'
                    ? 'Lanjutkan sebagai Tamu Lokal (Tanpa Akun)'
                    : 'Continue in Local Studio (Guest)'}
              </button>
            </div>
          </div>
        ) : (
          <div className="onboarding-body" data-testid="onboarding-step-storage">
            <p className="portal-modal-copy">
              {lang === 'id'
                ? 'Anda dapat mengganti lokasi penyimpanan ini kapan saja melalui Dasbor atau Pengaturan.'
                : 'You can change this preference anytime in your Studio Dashboard or Settings.'}
            </p>
            <div className="onboarding-storage-grid">
              <button
                type="button"
                className={`onboarding-option-card ${selectedStorage === 'device' ? 'active' : ''}`}
                data-testid="onboarding-storage-device"
                onClick={() => setSelectedStorage('device')}
              >
                <strong>{lang === 'id' ? 'Di Perangkat Saya (Bawaan)' : 'On My Device (Default)'}</strong>
                <span>
                  {lang === 'id'
                    ? 'Disimpan cepat dan offline di IndexedDB peramban Anda. Tanpa izin cloud apa pun.'
                    : 'Fast offline storage in browser IndexedDB. No cloud permissions required.'}
                </span>
              </button>

              <button
                type="button"
                className={`onboarding-option-card ${selectedStorage === 'google-drive' ? 'active' : ''}`}
                data-testid="onboarding-storage-drive"
                onClick={() => setSelectedStorage('google-drive')}
              >
                <strong>{lang === 'id' ? 'Google Drive (Opsional)' : 'Google Drive (Optional)'}</strong>
                <span>
                  {lang === 'id'
                    ? 'Sinkronisasi lintas perangkat lewat cakupan terbatas drive.file. Koneksi Google diminta nanti saat Anda menekan tombol Hubungkan.'
                    : 'Multi-device project sync using drive.file scope. Sign-in is requested only when you click Connect in Dashboard/Settings.'}
                </span>
              </button>
            </div>
            <div className="onboarding-actions">
              {!communitySession ? (
                <button
                  type="button"
                  className="button"
                  onClick={() => setStep('auth')}
                >
                  {lang === 'id' ? 'Kembali' : 'Back'}
                </button>
              ) : null}
              <button
                type="button"
                className="button button-accent"
                data-testid="onboarding-finish"
                onClick={finishOnboarding}
              >
                {lang === 'id' ? 'Buka Dasbor Studio' : 'Open Studio Dashboard'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
