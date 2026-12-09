import { useRef, useState } from 'react'
import { Icon } from '../../icons'
import { useStudioText } from '../../localeContext'
import { CANVAS_ZOOM_PRESETS } from '../../canvas/canvasZoom'
import { usePopoverDismiss } from '../usePopoverDismiss'

export function CanvasZoomBar({
  zoom,
  testIdPrefix,
  onStep,
  onSetZoom,
  onFit,
}: {
  readonly zoom: number
  readonly testIdPrefix: 'ts-ws' | 'tm-ws' | 'tm-ws-source'
  readonly onStep: (direction: 1 | -1) => void
  readonly onSetZoom: (zoom: number) => void
  readonly onFit: () => void
}) {
  const t = useStudioText()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  usePopoverDismiss({
    open,
    popoverRef: menuRef,
    triggerSelector: `[data-testid="${testIdPrefix}-zoom-value"]`,
    onClose: () => setOpen(false),
  })
  const percent = `${Math.round(zoom * 100)}%`

  return (
    <div className="canvas-zoom-bar">
      <button
        type="button"
        className="mini-button"
        data-testid={`${testIdPrefix}-zoom-out`}
        aria-label={t('tsw.zoomOut')}
        title={t('tsw.zoomOut')}
        onClick={() => onStep(-1)}
      >
        <Icon name="minus" />
      </button>
      <button
        type="button"
        className="mini-button canvas-zoom-percent tabular"
        data-testid={`${testIdPrefix}-zoom-value`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${t('status.zoom')} ${percent}`}
        title={t('status.extra.zoomPresetsTitle')}
        onClick={() => setOpen((value) => !value)}
      >
        {percent}
      </button>
      <button
        type="button"
        className="mini-button"
        data-testid={`${testIdPrefix}-zoom-in`}
        aria-label={t('tsw.zoomIn')}
        title={t('tsw.zoomIn')}
        onClick={() => onStep(1)}
      >
        <Icon name="plus" />
      </button>
      <button
        type="button"
        className="mini-button"
        data-testid={`${testIdPrefix}-fit`}
        aria-label={t('tsw.fitView')}
        title={t('tsw.fitView')}
        onClick={onFit}
      >
        <Icon name="fit-view" />
      </button>
      {open ? (
        <div
          ref={menuRef}
          className="canvas-zoom-menu bevel-panel"
          role="menu"
          aria-label={t('status.extra.zoomPresetsTitle')}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onFit()
              setOpen(false)
            }}
          >
            {t('status.fit')}
          </button>
          {CANVAS_ZOOM_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              role="menuitem"
              className={Math.abs(zoom - preset) < 0.02 ? 'active' : ''}
              onClick={() => {
                onSetZoom(preset)
                setOpen(false)
              }}
            >
              {Math.round(preset * 100)}%
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
