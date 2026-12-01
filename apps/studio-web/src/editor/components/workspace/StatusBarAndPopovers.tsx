import type { Point, ToolId } from '../../model'
import { useStudioText } from '../../localeContext'

export interface StatusBarAndPopoversProps {
  readonly width: number
  readonly height: number
  readonly pointerLabel: string
  readonly zoom: number
  readonly canvasRotation: number
  readonly tool: ToolId
  readonly status: string
  readonly activeLayerName: string
  readonly zoomMenuOpen: boolean
  readonly storageQuotaError: string | null
  readonly onToggleZoomMenu: () => void
  readonly onCloseZoomMenu: () => void
  readonly onApplyZoomPreset: (zoom: number, pan: Point) => void
  readonly onFitView: () => void
  readonly onResetRotation: () => void
  readonly onSaveProjectCopy: () => void
  readonly onDismissQuotaError: () => void
}

export function StatusBarAndPopovers({
  width,
  height,
  pointerLabel,
  zoom,
  canvasRotation,
  tool,
  status,
  activeLayerName,
  zoomMenuOpen,
  storageQuotaError,
  onToggleZoomMenu,
  onCloseZoomMenu,
  onApplyZoomPreset,
  onFitView,
  onResetRotation,
  onSaveProjectCopy,
  onDismissQuotaError,
}: StatusBarAndPopoversProps) {
  const t = useStudioText()
  return (
    <>
      <footer className="statusbar">
        <span data-testid="status-size" className="tabular">
          {t('status.canvas')} {width} × {height}
        </span>
        <span data-testid="status-pointer" className="tabular">
          {t('status.pointer')} {pointerLabel}
        </span>
        <button
          type="button"
          className="zoom-pill-btn tabular"
          onClick={onToggleZoomMenu}
          title={t('status.extra.zoomPresetsTitle')}
        >
          <span data-testid="zoom-value">{Math.round(zoom * 100)}%</span>
        </button>
        <span data-testid="status-zoom" className="tabular">
          {t('status.zoom')} {Math.round(zoom * 100)}%
        </span>
        {canvasRotation !== 0 ? (
          <button
            type="button"
            className="zoom-pill-btn tabular"
            data-testid="reset-rotation"
            title={t('status.extra.resetRotationTitle')}
            onClick={onResetRotation}
          >
            {Math.round(canvasRotation)}° ×
          </button>
        ) : null}
        <span data-testid="status-tool">{t('status.tool')} {tool.toUpperCase()}</span>
        <span className="status-message" data-testid="status-message">
          {status}
        </span>
        <span className="status-quiet">{t('status.active')}: {activeLayerName}</span>
      </footer>

      {zoomMenuOpen ? (
        <div className="zoom-popover bevel-panel" onPointerDown={(e) => e.stopPropagation()}>
          {[0.5, 1, 2, 4, 8, 12, 16].map((z) => (
            <button
              key={z}
              type="button"
              className={Math.abs(zoom - z) < 0.005 ? 'active' : ''}
              onClick={() => {
                onApplyZoomPreset(z, { x: 0, y: 0 })
                onCloseZoomMenu()
              }}
            >
              {z * 100}%
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onFitView()
              onCloseZoomMenu()
            }}
          >
            {t('status.fit')}
          </button>
        </div>
      ) : null}

      {storageQuotaError !== null ? (
        <div
          className="storage-quota-banner bevel-panel"
          role="alert"
          data-testid="storage-quota-banner"
        >
          <span>{storageQuotaError}</span>
          <div className="head-actions">
            <button
              type="button"
              className="button button-accent"
              onClick={onSaveProjectCopy}
            >
              {t('status.saveCopy')}
            </button>
            <button type="button" className="button" onClick={onDismissQuotaError}>
              {t('status.dismiss')}
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
