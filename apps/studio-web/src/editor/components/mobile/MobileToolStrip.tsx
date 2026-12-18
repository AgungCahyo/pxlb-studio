import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { ProjectDocument } from '@pxlb/document'
import type { WorkingPixelBuffer } from '@pxlb/engine'
import { Icon, type IconName } from '../../icons'
import { useStudioText } from '../../localeContext'
import {
  flipWorkingBuffer,
  type BucketOptions,
  type EditorSelection,
  type ShapeMode,
  type ToolId,
} from '../../model'
import {
  toolUsesBrushSize,
  type EyedropperSamplingMode,
} from '../../tools/toolSystem'
import { usePopoverDismiss } from '../usePopoverDismiss'
import { isLightingTool } from '../../effects/lightingTools'

export interface MobileToolStripProps {
  readonly tool: ToolId
  readonly shapeMode: ShapeMode
  readonly brushSize: number
  readonly activeColor: string
  readonly colorPickerOpen: boolean
  readonly width: number
  readonly height: number
  readonly selection: EditorSelection | null
  readonly bucketOptions?: BucketOptions | undefined
  readonly eyedropperSamplingMode?: EyedropperSamplingMode | undefined
  readonly onToggleEyedropperSamplingMode?: (() => void) | undefined
  readonly toolsSheetOpen?: boolean | undefined
  readonly onOpenToolsSheet?: (() => void) | undefined
  readonly onFitView?: (() => void) | undefined
  readonly onSelectTool: (tool: ToolId) => void
  readonly onToggleColorPicker: () => void
  readonly onSelectColor: (hex: string) => void
  readonly onStartDragSwatch: (hex: string) => void
  readonly onCancelSwatchDrag: () => void
  readonly onDropSwatch: (clientX: number, clientY: number) => void
  readonly onOpenTextTool: () => void
  readonly onApplyCelOperation: (
    label: string,
    op: (working: WorkingPixelBuffer, doc: ProjectDocument) => void,
  ) => void
  readonly onFlipH?: (() => void) | undefined
  readonly onFlipV?: (() => void) | undefined
}

const PRIMARY_TOOLS: readonly {
  readonly id: ToolId
  readonly icon: IconName
  readonly labelKey: 'tool.brush' | 'tool.eraser' | 'tool.fill' | 'tool.eyedropper' | 'tool.selection'
}[] = [
  { id: 'brush', icon: 'brush', labelKey: 'tool.brush' },
  { id: 'eraser', icon: 'eraser', labelKey: 'tool.eraser' },
  { id: 'fill', icon: 'fill', labelKey: 'tool.fill' },
  { id: 'eyedropper', icon: 'eyedropper', labelKey: 'tool.eyedropper' },
  { id: 'selection', icon: 'selection', labelKey: 'tool.selection' },
]

const SECONDARY_TOOLS: readonly ToolId[] = ['move', 'line', 'rect', 'liquify', 'pan']

export function MobileToolStrip({
  tool,
  shapeMode,
  brushSize,
  activeColor,
  colorPickerOpen,
  width,
  height,
  selection,
  bucketOptions,
  eyedropperSamplingMode = 'composite',
  onToggleEyedropperSamplingMode,
  toolsSheetOpen = false,
  onOpenToolsSheet,
  onFitView,
  onSelectTool,
  onToggleColorPicker,
  onSelectColor,
  onStartDragSwatch,
  onCancelSwatchDrag,
  onDropSwatch,
  onOpenTextTool,
  onApplyCelOperation,
  onFlipH,
  onFlipV,
}: MobileToolStripProps) {
  const t = useStudioText()
  const [overflowOpen, setOverflowOpen] = useState(false)
  const overflowRef = useRef<HTMLDivElement | null>(null)
  const swatchGesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const swatchDragged = useRef(false)

  usePopoverDismiss({
    open: overflowOpen,
    popoverRef: overflowRef,
    triggerSelector: '[data-testid="mobile-tools-overflow"]',
    onClose: () => setOverflowOpen(false),
    autoFocusContainer: true,
  })

  const secondaryActive = SECONDARY_TOOLS.includes(tool) || isLightingTool(tool)
  const secondaryToolIcon: IconName =
    tool === 'move'
      ? 'move'
      : tool === 'line'
        ? 'line'
        : tool === 'rect'
          ? shapeMode.startsWith('ellipse')
            ? 'ellipse'
            : 'rect'
          : tool === 'liquify'
            ? 'liquify'
            : tool === 'pan'
              ? 'hand'
              : isLightingTool(tool)
                ? tool
                : 'more'

  return (
    <nav
      className="mobile-toolstrip"
      aria-label={t('hud.tools')}
      data-testid="mobile-toolstrip"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="mobile-toolstrip-primary">
        {PRIMARY_TOOLS.map((item) => {
          const label = t(item.labelKey)
          return (
            <button
              key={item.id}
              type="button"
              className={`tool-button mobile-touch-btn ${tool === item.id ? 'active' : ''}`}
              data-testid={`tool-${item.id}`}
              aria-label={label}
              aria-pressed={tool === item.id}
              title={label}
              onClick={() => onSelectTool(item.id)}
            >
              <Icon name={item.icon} />
            </button>
          )
        })}
      </div>

      <div className="mobile-toolstrip-controls">
        <button
          type="button"
          className={`tool-button mobile-touch-btn ${overflowOpen || secondaryActive ? 'active' : ''}`}
          data-testid="mobile-tools-overflow"
          aria-label={t('mobile.toolsOverflowAria')}
          aria-expanded={overflowOpen}
          aria-haspopup="dialog"
          title={t('mobile.toolsOverflowAria')}
          onClick={() => setOverflowOpen((v) => !v)}
        >
          <Icon name={secondaryToolIcon} />
        </button>

        {toolUsesBrushSize(tool) ? (
          <button
            type="button"
            className={`mini-button mobile-quick-size-btn tabular ${toolsSheetOpen ? 'active' : ''}`}
            data-testid="mobile-quick-size-btn"
            aria-label={t('mobile.quickSizeAria', { size: brushSize })}
            aria-pressed={toolsSheetOpen}
            title={t('rail.brushSize')}
            onClick={() => {
              setOverflowOpen(false)
              onOpenToolsSheet?.()
            }}
          >
            <span>{brushSize}px</span>
          </button>
        ) : tool === 'fill' ? (
          <button
            type="button"
            className={`mini-button mobile-quick-size-btn tabular ${toolsSheetOpen ? 'active' : ''}`}
            data-testid="mobile-quick-context-btn"
            aria-label={t('pro.props.tolerance')}
            aria-pressed={toolsSheetOpen}
            title={t('pro.props.tolerance')}
            onClick={() => {
              setOverflowOpen(false)
              onOpenToolsSheet?.()
            }}
          >
            <span>T{bucketOptions?.tolerance ?? 0}</span>
          </button>
        ) : tool === 'eyedropper' ? (
          <button
            type="button"
            className={`mini-button mobile-quick-size-btn ${eyedropperSamplingMode === 'current-layer' ? 'active' : ''}`}
            data-testid="mobile-quick-context-btn"
            aria-label={t('ctxRail.eyedropper.sourceTitle')}
            aria-pressed={eyedropperSamplingMode === 'current-layer'}
            title={t('ctxRail.eyedropper.sourceTitle')}
            onClick={() => {
              setOverflowOpen(false)
              onToggleEyedropperSamplingMode?.()
            }}
          >
            <span>{eyedropperSamplingMode === 'current-layer' ? 'Lyr' : 'Cmp'}</span>
          </button>
        ) : tool === 'selection' || tool === 'move' ? (
          <button
            type="button"
            className={`tool-button mobile-touch-btn ${toolsSheetOpen ? 'active' : ''}`}
            data-testid="mobile-quick-context-btn"
            aria-label={tool === 'selection' ? t('selectionPanel.toggleAria') : t('pro.props.panelTitle')}
            aria-pressed={toolsSheetOpen}
            title={tool === 'selection' ? t('selectionPanel.toggleAria') : t('pro.props.panelTitle')}
            onClick={() => {
              setOverflowOpen(false)
              onOpenToolsSheet?.()
            }}
          >
            <Icon name="sliders" />
          </button>
        ) : (
          <button
            type="button"
            className="tool-button mobile-touch-btn"
            data-testid="mobile-quick-context-btn"
            aria-label={t('ctxRail.fitView')}
            title={t('ctxRail.fitViewTitle')}
            onClick={() => {
              setOverflowOpen(false)
              onFitView?.()
            }}
          >
            <Icon name="fit-view" />
          </button>
        )}

        <div className="color-control mobile-color-control" title={t('hud.extra.colorControlTitle')}>
          <button
            type="button"
            className={`swatch-button mobile-touch-btn color-drag-source ${colorPickerOpen ? 'active' : ''}`}
            data-testid="color-picker-toggle"
            aria-label={t('hud.extra.openPickerAria')}
            aria-pressed={colorPickerOpen}
            draggable
            onDragStart={(event) => {
              swatchDragged.current = true
              event.dataTransfer.setData('text/plain', activeColor)
              event.dataTransfer.effectAllowed = 'copy'
              onStartDragSwatch(activeColor)
            }}
            onDragEnd={onCancelSwatchDrag}
            onPointerDown={(event) => {
              if (event.pointerType === 'mouse') return
              swatchGesture.current = {
                id: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                moved: false,
              }
            }}
            onPointerMove={(event) => {
              const gesture = swatchGesture.current
              if (gesture === null || gesture.id !== event.pointerId) return
              if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8) {
                gesture.moved = true
              }
            }}
            onPointerUp={(event) => {
              const gesture = swatchGesture.current
              swatchGesture.current = null
              if (gesture === null || event.pointerType === 'mouse') return
              if (gesture.moved) onDropSwatch(event.clientX, event.clientY)
            }}
            onPointerCancel={(event) => {
              if (swatchGesture.current?.id === event.pointerId) {
                swatchGesture.current = null
                onCancelSwatchDrag()
              }
            }}
            onClick={() => {
              if (swatchDragged.current) {
                swatchDragged.current = false
                return
              }
              onToggleColorPicker()
            }}
          >
            <span className="swatch" style={{ backgroundColor: activeColor }} />
          </button>
          <input
            data-testid="active-color"
            type="color"
            value={activeColor}
            aria-label={t('hud.extra.activeColorAria')}
            tabIndex={-1}
            onChange={(event) => onSelectColor(event.target.value)}
          />
        </div>
      </div>

      {overflowOpen ? (
        <div
          ref={overflowRef}
          className="mobile-tools-overflow-menu bevel-panel"
          data-testid="mobile-tools-overflow-menu"
          role="dialog"
          aria-label={t('mobile.toolsOverflowAria')}
          tabIndex={-1}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="mobile-overflow-tool-grid">
            {(
              [
                ['move', 'move', t('tool.move')],
                ['line', 'line', t('tool.line')],
                ['rect', shapeMode.startsWith('ellipse') ? 'ellipse' : 'rect', t('tool.shape')],
                ['liquify', 'liquify', t('tool.liquify')],
                ['pan', 'hand', t('tool.hand')],
              ] as const
            ).map(([id, icon, label]) => (
              <button
                key={id}
                type="button"
                className={`mobile-overflow-tool-btn ${tool === id ? 'active' : ''}`}
                data-testid={`tool-${id}`}
                aria-pressed={tool === id}
                onClick={() => {
                  onSelectTool(id)
                  setOverflowOpen(false)
                }}
              >
                <Icon name={icon} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="mobile-overflow-section-title">{t('lightingTool.groupLabel')}</div>
          <div className="mobile-overflow-tool-grid">
            {(
              [
                ['light-brush', 'light-brush', t('tool.lightBrush')],
                ['light-beam', 'light-beam', t('tool.lightBeam')],
                ['light-streak', 'light-streak', t('tool.lightStreak')],
                ['light-trail', 'light-trail', t('tool.lightTrail')],
                ['neon-pen', 'neon-pen', t('tool.neonPen')],
              ] as const
            ).map(([id, icon, label]) => (
              <button
                key={id}
                type="button"
                className={`mobile-overflow-tool-btn ${tool === id ? 'active' : ''}`}
                data-testid={`tool-${id}`}
                aria-pressed={tool === id}
                onClick={() => {
                  onSelectTool(id)
                  setOverflowOpen(false)
                }}
              >
                <Icon name={icon} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="mobile-overflow-actions-row">
            <button
              type="button"
              className="mini-button"
              onClick={() => {
                if (onFlipH) {
                  onFlipH()
                } else {
                  onApplyCelOperation(t('hud.extra.flipCelH'), (w, doc) =>
                    flipWorkingBuffer(
                      w,
                      width,
                      height,
                      'horizontal',
                      doc.palette,
                      selection?.rect ?? null,
                      selection?.mask ?? null,
                    ),
                  )
                }
                setOverflowOpen(false)
              }}
            >
              <Icon name="flip-h" />
              <span>{t('hud.more.flipH')}</span>
            </button>
            <button
              type="button"
              className="mini-button"
              onClick={() => {
                if (onFlipV) {
                  onFlipV()
                } else {
                  onApplyCelOperation(t('hud.extra.flipCelV'), (w, doc) =>
                    flipWorkingBuffer(
                      w,
                      width,
                      height,
                      'vertical',
                      doc.palette,
                      selection?.rect ?? null,
                      selection?.mask ?? null,
                    ),
                  )
                }
                setOverflowOpen(false)
              }}
            >
              <Icon name="flip-v" />
              <span>{t('hud.more.flipV')}</span>
            </button>
            <button
              type="button"
              className="mini-button"
              data-testid="mobile-overflow-text"
              onClick={() => {
                onOpenTextTool()
                setOverflowOpen(false)
              }}
            >
              <Icon name="text" />
              <span>{t('hud.more.textTool')}</span>
            </button>
          </div>
        </div>
      ) : null}
    </nav>
  )
}
