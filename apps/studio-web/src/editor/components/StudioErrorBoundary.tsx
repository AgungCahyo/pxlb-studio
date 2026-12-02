import { Component, type ErrorInfo, type ReactNode } from 'react'
import { translateActive } from '../locale'

interface StudioErrorBoundaryProps {
  readonly children: ReactNode
}

interface StudioErrorBoundaryState {
  readonly hasError: boolean
  readonly errorMessage: string
}

export class StudioErrorBoundary extends Component<
  StudioErrorBoundaryProps,
  StudioErrorBoundaryState
> {
  override state: StudioErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  }

  static getDerivedStateFromError(error: Error): StudioErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || translateActive('errorBoundary.heading'),
    }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[PXLB Studio] Unhandled runtime error:', error, info.componentStack)
  }

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children
    }
    return (
      <div className="error-boundary-shell" role="alert">
        <div className="error-boundary-card bevel-panel">
          <h1>{translateActive('errorBoundary.heading')}</h1>
          <p className="error-boundary-body">{translateActive('errorBoundary.body')}</p>
          <p className="error-boundary-detail">{this.state.errorMessage}</p>
          <button
            type="button"
            className="button button-accent"
            onClick={() => window.location.reload()}
          >
            {translateActive('errorBoundary.reload')}
          </button>
        </div>
      </div>
    )
  }
}
