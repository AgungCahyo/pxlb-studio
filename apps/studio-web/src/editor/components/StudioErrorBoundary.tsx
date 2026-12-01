import { Component, type ErrorInfo, type ReactNode } from 'react'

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
      errorMessage: error.message || 'Unexpected studio error',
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
      <div
        role="alert"
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: '#0c0e11',
          color: '#f0f6fc',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            background: '#151921',
            border: '1px solid #30363d',
            borderRadius: '10px',
            padding: '24px',
            display: 'grid',
            gap: '14px',
          }}
        >
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
            PXLB Studio encountered an error
          </h1>
          <p style={{ margin: 0, fontSize: '13px', color: '#9da7b3', lineHeight: 1.5 }}>
            Your projects remain stored safely on this device. Reload the editor to resume.
          </p>
          <p
            style={{
              margin: 0,
              fontSize: '12px',
              color: '#f78166',
              background: '#0c0e11',
              borderRadius: '6px',
              padding: '8px 10px',
              wordBreak: 'break-word',
            }}
          >
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              cursor: 'pointer',
              background: '#58a6ff',
              color: '#0c0e11',
              border: 'none',
              borderRadius: '6px',
              padding: '10px 14px',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            Reload PXLB Studio
          </button>
        </div>
      </div>
    )
  }
}
