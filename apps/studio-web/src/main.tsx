import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { StudioErrorBoundary } from './editor/components/StudioErrorBoundary'
import './styles.css'

const container = document.getElementById('root')
if (container === null) throw new Error('Missing #root element')
createRoot(container).render(
  <StrictMode>
    <StudioErrorBoundary>
      <App />
    </StudioErrorBoundary>
  </StrictMode>,
)
