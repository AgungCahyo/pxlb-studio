import { Icon, type IconName } from '../icons'
import type { ShadingMode, ToolId } from '../model'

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

const SQUEEZE_TOOLS: readonly (readonly [ToolId, IconName, string])[] = [
  ['brush', 'brush', 'Brush'],
  ['eraser', 'eraser', 'Eraser'],
  ['eyedropper', 'eyedropper', 'Picker'],
  ['fill', 'fill', 'Bucket'],
  ['line', 'line', 'Line'],
  ['rect', 'rect', 'Shape'],
  ['selection', 'selection', 'Select'],
  ['move', 'move', 'Move'],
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
  if (!open) return null

  return (
    <div
      className="quick-squeeze-menu bevel-panel"
      role="dialog"
      aria-label="Quick action squeeze menu"
      data-testid="quick-squeeze-menu"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>Quick Actions</span>
        <div className="head-actions">
          <button
            type="button"
            className={`mini-text-btn ${mode === 'tool-customization' ? 'active' : ''}`}
            onClick={() => onToggleMode('tool-customization')}
          >
            Tools
          </button>
          <button
            type="button"
            className={`mini-text-btn ${mode === 'color-palette' ? 'active' : ''}`}
            onClick={() => onToggleMode('color-palette')}
          >
            Palette
          </button>
          <button
            type="button"
            className="mini-button"
            aria-label="Close quick actions"
            onClick={onClose}
          >
            <Icon name="chevron" />
          </button>
        </div>
      </header>

      {mode === 'tool-customization' ? (
        <div className="squeeze-tools-grid">
          {SQUEEZE_TOOLS.map(([id, icon, label]) => {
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
                <span>{label}</span>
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
            <span>Undo</span>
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
            <span>Redo</span>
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
                  className={`palette-swatch ${activeColor.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Quick color ${hex}`}
                  onPointerEnter={() => onHoverActionChange(() => act)}
                  onPointerLeave={() => onHoverActionChange(null)}
                  onClick={act}
                />
              )
            })}
          </div>
          {recentColors.length > 0 ? (
            <div className="squeeze-recent">
              <span>Recent</span>
              <div className="recent-strip">
                {recentColors.slice(0, 8).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className="recent-chip"
                    style={{ backgroundColor: hex }}
                    aria-label={`Recent color ${hex}`}
                    onClick={() => {
                      onSelectColor(hex)
                      onClose()
                    }}
                  />
                ))}
              </div>
            </div>
          ) : null}
          <div className="shading-row">
            <span>Shade:</span>
            {(['off', 'lighten', 'darken'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={shadingMode === m ? 'active' : ''}
                onClick={() => onChangeShadingMode(m)}
              >
                {m === 'off' ? 'Off' : m === 'lighten' ? '+' : '-'}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
