import { useStudioText } from '../localeContext'
import { useOnlineStatus } from './useOnlineStatus'

export function OfflineIndicator() {
  const t = useStudioText()
  const isOnline = useOnlineStatus()

  if (isOnline) return null

  return (
    <div
      className="pwa-offline-pill"
      role="status"
      aria-live="polite"
      data-testid="pwa-offline-indicator"
    >
      <span className="pwa-offline-dot" aria-hidden="true" />
      <span>{t('pwa.offlineBanner')}</span>
    </div>
  )
}
