import { useRef } from 'react'
import { setColorDragData } from '../colorDrag'
import { Icon, type IconName } from '../icons'
import type { ShadingMode, ToolId } from '../model'
import { useStudioText } from '../localeContext'
import type { MessageId } from '../locale'
import { usePopoverDismiss } from './usePopoverDismiss'

export type SqueezeMode = 'tool-customization' | 'color-palette'

interface QuickActionMenuProps {
  readonly open: boolean
  readonly mode: SqueezeMode
  readonly activeTool: ToolId
  readonly activeColor: string
  readonly paletteColors: readonly string[]
  readonly recentColors: readonly string[]
  readonly shadingMode: ShadingMode
  readonly onSelectTool: (tool: ToolId) => void
  readonly onUndo: () => void
  readonly onRedo: () => void
  readonly onSelectColor: (hex: string) => void
  readonly onChangeShadingMode: (mode: ShadingMode) => void
  readonly onToggleMode: (mode: SqueezeMode) => void
  readonly onHoverActionChange: (action: (() => void) | null) => void
  readonly onClose: () => void
}

const SQUEEZE_TOOLS: readonly (readonly [ToolId, IconName, MessageId])[] = [
  ['brush', 'brush', 'tool.brush'],
  ['eraser', 'eraser', 'tool.eraser'],
  ['eyedropper', 'eyedropper', 'quickMenu.extra.picker'],
  ['fill', 'fill', 'quickMenu.extra.bucket'],
  ['line', 'line', 'tool.line'],
  ['rect', 'rect', 'tool.shape'],
  ['selection', 'selection', 'quickMenu.extra.select'],
  ['move', 'move', 'tool.move'],
]

export function QuickActionMenu({
  open,
  mode,
  activeTool,
  activeColor,
  paletteColors,
  recentColors,
  shadingMode,
  onSelectTool,
  onUndo,
  onRedo,
  onSelectColor,
  onChangeShadingMode,
  onToggleMode,
  onHoverActionChange,
  onClose,
}: QuickActionMenuProps) {
  const t = useStudioText()
  const menuRef = useRef<HTMLDivElement | null>(null)
  const colorDragged = useRef(false)

  usePopoverDismiss({
    open,
    popoverRef: menuRef,
    onClose,
    autoFocusContainer: true,
  })

  if (!open) return null

  return (
    <div
      ref={menuRef}
      className="quick-squeeze-menu bevel-panel"
      role="dialog"
      aria-label={t('quickMenu.extra.aria')}
      data-testid="quick-squeeze-menu"
      tabIndex={-1}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>{t('quickMenu.title')}</span>
        <div className="head-actions">
          <button
            type="button"
            className={`mini-text-btn ${mode === 'tool-customization' ? 'active' : ''}`}
            onClick={() => onToggleMode('tool-customization')}
          >
            {t('quickMenu.tools')}
          </button>
          <button
            type="button"
            className={`mini-text-btn ${mode === 'color-palette' ? 'active' : ''}`}
            onClick={() => onToggleMode('color-palette')}
          >
            {t('quickMenu.palette')}
          </button>
          <button
            type="button"
            className="mini-button"
            aria-label={t('quickMenu.extra.closeAria')}
            title={t('quickMenu.extra.closeAria')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
      </header>

      {mode === 'tool-customization' ? (
        <div className="squeeze-tools-grid">
          {SQUEEZE_TOOLS.map(([id, icon, labelKey]) => {
            const act = () => {
              onSelectTool(id)
              onClose()
            }
            return (
              <button
                key={id}
                type="button"
                className={`squeeze-tool-btn ${activeTool === id ? 'active' : ''}`}
                onPointerEnter={() => onHoverActionChange(() => act)}
                onPointerLeave={() => onHoverActionChange(null)}
                onClick={act}
              >
                <Icon name={icon} />
                <span>{t(labelKey)}</span>
              </button>
            )
          })}
          <button
            type="button"
            className="squeeze-tool-btn"
            onPointerEnter={() =>
              onHoverActionChange(() => () => {
                onUndo()
                onClose()
              })
            }
            onPointerLeave={() => onHoverActionChange(null)}
            onClick={() => {
              onUndo()
              onClose()
            }}
          >
            <Icon name="undo" />
            <span>{t('quickMenu.undo')}</span>
          </button>
          <button
            type="button"
            className="squeeze-tool-btn"
            onPointerEnter={() =>
              onHoverActionChange(() => () => {
                onRedo()
                onClose()
              })
            }
            onPointerLeave={() => onHoverActionChange(null)}
            onClick={() => {
              onRedo()
              onClose()
            }}
          >
            <Icon name="redo" />
            <span>{t('quickMenu.redo')}</span>
          </button>
        </div>
      ) : (
        <div className="squeeze-palette-body">
          <div className="squeeze-swatches">
            {paletteColors.slice(0, 24).map((hex, i) => {
              const act = () => {
                onSelectColor(hex)
                onClose()
              }
              return (
                <button
                  key={`${i}-${hex}`}
                  type="button"
                  draggable
                  className={`palette-swatch color-drag-source ${activeColor.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
                  style={{ backgroundColor: hex }}
                  aria-label={t('quickMenu.extra.quickColorAria', { hex })}
                  onDragStart={(event) => {
                    colorDragged.current = true
                    setColorDragData(event, hex)
                  }}
                  onPointerEnter={() => onHoverActionChange(() => act)}
                  onPointerLeave={() => onHoverActionChange(null)}
                  onClick={() => {
                    if (colorDragged.current) {
                      colorDragged.current = false
                      return
                    }
                    act()
                  }}
                />
              )
            })}
          </div>
          {recentColors.length > 0 ? (
            <div className="squeeze-recent">
              <span>{t('quickMenu.recent')}</span>
              <div className="recent-strip">
                {recentColors.slice(0, 8).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    draggable
                    className="recent-chip color-drag-source"
                    style={{ backgroundColor: hex }}
                    aria-label={t('quickMenu.extra.recentColorAria', { hex })}
                    onDragStart={(event) => {
                      colorDragged.current = true
                      setColorDragData(event, hex)
                    }}
                    onClick={() => {
                      if (colorDragged.current) {
                        colorDragged.current = false
                        return
                      }
                      onSelectColor(hex)
                      onClose()
                    }}
                  />
                ))}
              </div>
            </div>
          ) : null}
          <div className="shading-row">
            <span>{t('quickMenu.shadeLabel')}</span>
            {(['off', 'lighten', 'darken'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={shadingMode === m ? 'active' : ''}
                onClick={() => onChangeShadingMode(m)}
              >
                {m === 'off' ? t('common.off') : m === 'lighten' ? '+' : '-'}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
