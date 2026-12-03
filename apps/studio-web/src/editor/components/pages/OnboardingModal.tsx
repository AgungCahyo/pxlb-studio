import { useEffect, useState } from 'react'
import { Icon } from '../../icons'
import { StudioModal } from '../StudioModal'
import type { CommunitySession } from '../../community/contract'
import type { StudioLocale } from '../../locale'
import { useStudioText } from '../../localeContext'
import type { StorageLocationMode } from '../../storage/storageContracts'
import { saveOnboardingState } from '../../onboarding'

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
  locale: _locale,
  communitySession,
  communityLoginUrl,
  initialStorageLocation,
  onSelectStorageLocation,
  onComplete,
  onClose,
}: OnboardingModalProps) {
  const t = useStudioText()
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
    <StudioModal
      open={open}
      onClose={onClose}
      dismissOnBackdrop={false}
      dismissOnEscape={false}
      backdropClassName="modal-backdrop"
      backdropTestId="onboarding-modal"
      role="dialog"
      ariaLabel={t('onboarding.dialogAria')}
    >
      <div className="portal-modal-card bevel-panel">
        <header className="portal-modal-head">
          <div>
            <p className="legal-eyebrow">
              {step === 'auth' ? t('onboarding.stepAuth') : t('onboarding.stepStorage')}
            </p>
            <h2>
              {step === 'auth'
                ? t('onboarding.authHeading')
                : t('onboarding.storageHeading')}
            </h2>
          </div>
          <button
            type="button"
            className="mini-button"
            data-testid="onboarding-close"
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        {step === 'auth' ? (
          <div className="onboarding-body" data-testid="onboarding-step-auth">
            <p className="portal-modal-copy">
              {communitySession
                ? t('onboarding.signedInBody', {
                    user:
                      communitySession.user.displayName ||
                      communitySession.user.username ||
                      t('onboarding.defaultUser'),
                  })
                : t('onboarding.guestBody')}
            </p>
            <div className="onboarding-choices">
              {!communitySession ? (
                <a
                  href={communityLoginUrl}
                  className="button button-accent onboarding-primary-link"
                  data-testid="onboarding-signin-pxlb"
                >
                  {t('onboarding.signInPxlb')}
                </a>
              ) : null}
              <button
                type="button"
                className={communitySession ? 'button button-accent' : 'button'}
                data-testid="onboarding-continue-guest"
                onClick={() => setStep('storage')}
              >
                {communitySession
                  ? t('onboarding.continueStorage')
                  : t('onboarding.continueGuest')}
              </button>
            </div>
          </div>
        ) : (
          <div className="onboarding-body" data-testid="onboarding-step-storage">
            <p className="portal-modal-copy">{t('onboarding.storageHint')}</p>
            <div className="onboarding-storage-grid">
              <button
                type="button"
                className={`onboarding-option-card ${selectedStorage === 'device' ? 'active' : ''}`}
                data-testid="onboarding-storage-device"
                onClick={() => setSelectedStorage('device')}
              >
                <strong>{t('onboarding.deviceTitle')}</strong>
                <span>{t('onboarding.deviceDesc')}</span>
              </button>

              <button
                type="button"
                className={`onboarding-option-card ${selectedStorage === 'google-drive' ? 'active' : ''}`}
                data-testid="onboarding-storage-drive"
                onClick={() => setSelectedStorage('google-drive')}
              >
                <strong>{t('onboarding.driveTitle')}</strong>
                <span>{t('onboarding.driveDesc')}</span>
              </button>
            </div>
            <div className="onboarding-actions">
              {!communitySession ? (
                <button
                  type="button"
                  className="button"
                  onClick={() => setStep('auth')}
                >
                  {t('onboarding.back')}
                </button>
              ) : null}
              <button
                type="button"
                className="button button-accent"
                data-testid="onboarding-finish"
                onClick={finishOnboarding}
              >
                {t('onboarding.finish')}
              </button>
            </div>
          </div>
        )}
      </div>
    </StudioModal>
  )
}
