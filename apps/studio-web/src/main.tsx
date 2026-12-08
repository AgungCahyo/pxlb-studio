import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { StudioErrorBoundary } from './editor/components/StudioErrorBoundary'
import './styles.css'

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registration.update().catch(() => undefined)
      }
    },
  })
}

const container = document.getElementById('root')
if (container === null) throw new Error('Missing #root element')
createRoot(container).render(
  <StrictMode>
    <StudioErrorBoundary>
      <App />
    </StudioErrorBoundary>
  </StrictMode>,
)
