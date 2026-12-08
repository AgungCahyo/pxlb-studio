import { useState } from 'react'
import { useStudioText } from '../localeContext'
import { usePWAInstall } from './usePWAInstall'

interface PWAInstallButtonProps {
  readonly testId?: string
  readonly className?: string
  readonly showInstalledLabel?: boolean
}

export function PWAInstallButton({
  testId = 'pwa-install-button',
  className = 'button',
  showInstalledLabel = false,
}: PWAInstallButtonProps) {
  const t = useStudioText()
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall()
  const [showIOSGuide, setShowIOSGuide] = useState(false)

  if (isInstalled) {
    return showInstalledLabel ? (
      <span className="studio-scope-tag" data-testid={`${testId}-installed`}>
        {t('pwa.installed')}
      </span>
    ) : null
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        className={className}
        data-testid={testId}
        onClick={() => void install()}
      >
        {t('pwa.installApp')}
      </button>
    )
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          className={className}
          data-testid={testId}
          onClick={() => setShowIOSGuide(true)}
        >
          {t('pwa.installApp')}
        </button>
        {showIOSGuide ? (
          <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('pwa.installApp')}>
            <div className="recovery-modal-card bevel-panel">
              <h3>{t('pwa.installApp')}</h3>
              <p>
                Tap the Share button in Safari, then choose Add to Home Screen to launch PXLB Studio
                offline.
              </p>
              <div className="recovery-modal-actions">
                <button
                  type="button"
                  className="button button-accent"
                  onClick={() => setShowIOSGuide(false)}
                >
                  {t('common.close')}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </>
    )
  }

  return null
}
