import { useRef } from 'react'
import { TOOL_MESSAGE_IDS } from '../../config/workspaceDefaults'
import { clampZoom, type Point, type ToolId } from '../../model'
import { useStudioText } from '../../localeContext'
import { usePopoverDismiss } from '../usePopoverDismiss'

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
  readonly onOpenResizeCanvas?: (() => void) | undefined
  readonly hideFooter?: boolean | undefined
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
  onOpenResizeCanvas,
  hideFooter = false,
}: StatusBarAndPopoversProps) {
  const t = useStudioText()
  const zoomPopoverRef = useRef<HTMLDivElement | null>(null)

  usePopoverDismiss({
    open: zoomMenuOpen,
    popoverRef: zoomPopoverRef,
    triggerSelector: '[data-zoom-trigger="true"]',
    onClose: onCloseZoomMenu,
    autoFocusContainer: true,
  })

  return (
    <>
      {!hideFooter ? (
        <footer className="statusbar">
        <button
          type="button"
          className="status-action-btn tabular"
          data-testid="status-size"
          title={t('status.canvasResizeTitle', { w: width, h: height })}
          aria-label={t('status.canvasResizeTitle', { w: width, h: height })}
          onClick={() => onOpenResizeCanvas?.()}
        >
          {t('status.canvas')} {width} × {height}
        </button>
        <span data-testid="status-pointer" className="tabular">
          {t('status.pointer')} {pointerLabel}
        </span>
        <button
          type="button"
          className="zoom-pill-btn"
          data-testid="status-zoom-out"
          aria-label={t('tsw.zoomOut')}
          title={t('tsw.zoomOut')}
          onClick={() => onApplyZoomPreset(clampZoom(zoom / 1.25), { x: 0, y: 0 })}
        >
          −
        </button>
        <button
          type="button"
          className="zoom-pill-btn tabular"
          data-zoom-trigger="true"
          data-testid="status-zoom-btn"
          aria-expanded={zoomMenuOpen}
          aria-haspopup="menu"
          aria-label={`${t('status.zoom')} ${Math.round(zoom * 100)}%`}
          onClick={onToggleZoomMenu}
          title={t('status.extra.zoomPresetsTitle')}
        >
          <span data-testid="zoom-value">{Math.round(zoom * 100)}%</span>
        </button>
        <button
          type="button"
          className="zoom-pill-btn"
          data-testid="status-zoom-in"
          aria-label={t('tsw.zoomIn')}
          title={t('tsw.zoomIn')}
          onClick={() => onApplyZoomPreset(clampZoom(zoom * 1.25), { x: 0, y: 0 })}
        >
          +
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
        <span data-testid="status-tool">{t('status.tool')} {t(TOOL_MESSAGE_IDS[tool])}</span>
        <span className="status-message" data-testid="status-message">
          {status}
        </span>
          <span className="status-quiet">{t('status.active')}: {activeLayerName}</span>
        </footer>
      ) : null}

      {zoomMenuOpen ? (
        <div
          ref={zoomPopoverRef}
          data-testid="zoom-presets-menu"
          className="zoom-popover bevel-panel"
          role="menu"
          aria-label={t('status.extra.zoomPresetsTitle')}
          tabIndex={-1}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {[0.5, 1, 2, 4, 8, 12, 16].map((z) => (
            <button
              key={z}
              type="button"
              role="menuitem"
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
            role="menuitem"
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
