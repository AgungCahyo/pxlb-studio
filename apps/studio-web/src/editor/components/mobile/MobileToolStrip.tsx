import { useRef, useState } from 'react'
import type { ProjectDocument } from '@pxlb/document'
import type { WorkingPixelBuffer } from '@pxlb/engine'
import { Icon, type IconName } from '../../icons'
import { NumericInput } from '../../input/NumericInput'
import { useStudioText } from '../../localeContext'
import {
  flipWorkingBuffer,
  type EditorSelection,
  type ShapeMode,
  type ToolId,
} from '../../model'
import type { AdditionalToolTab } from '../AdditionalToolsModal'
import { usePopoverDismiss } from '../usePopoverDismiss'
import { isLightingTool } from '../../effects/lightingTools'

export interface MobileToolStripProps {
  readonly tool: ToolId
  readonly shapeMode: ShapeMode
  readonly brushSize: number
  readonly brushOpacity: number
  readonly showOpacity: boolean
  readonly sizeBookmarks: readonly number[]
  readonly activeColor: string
  readonly colorPickerOpen: boolean
  readonly width: number
  readonly height: number
  readonly selection: EditorSelection | null
  readonly onSelectTool: (tool: ToolId) => void
  readonly onChangeBrushSize: (size: number) => void
  readonly onChangeBrushOpacity: (opacity: number) => void
  readonly onToggleColorPicker: () => void
  readonly onSelectColor: (hex: string) => void
  readonly onStartDragSwatch: (hex: string) => void
  readonly onCancelSwatchDrag: () => void
  readonly onDropSwatch: (clientX: number, clientY: number) => void
  readonly onOpenAdditionalTool: (tab: AdditionalToolTab) => void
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
  brushOpacity,
  showOpacity,
  sizeBookmarks,
  activeColor,
  colorPickerOpen,
  width,
  height,
  selection,
  onSelectTool,
  onChangeBrushSize,
  onChangeBrushOpacity,
  onToggleColorPicker,
  onSelectColor,
  onStartDragSwatch,
  onCancelSwatchDrag,
  onDropSwatch,
  onOpenAdditionalTool,
  onApplyCelOperation,
  onFlipH,
  onFlipV,
}: MobileToolStripProps) {
  const t = useStudioText()
  const [overflowOpen, setOverflowOpen] = useState(false)
  const [quickSizeOpen, setQuickSizeOpen] = useState(false)
  const overflowRef = useRef<HTMLDivElement | null>(null)
  const quickSizeRef = useRef<HTMLDivElement | null>(null)
  const swatchGesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const swatchDragged = useRef(false)

  usePopoverDismiss({
    open: overflowOpen,
    popoverRef: overflowRef,
    triggerSelector: '[data-testid="mobile-tools-overflow"]',
    onClose: () => setOverflowOpen(false),
    autoFocusContainer: true,
  })

  usePopoverDismiss({
    open: quickSizeOpen,
    popoverRef: quickSizeRef,
    triggerSelector: '[data-testid="mobile-quick-size-btn"]',
    onClose: () => setQuickSizeOpen(false),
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

  const presetSizes = Array.from(new Set([1, 2, 4, 8, 16, ...sizeBookmarks]))
    .filter((v) => v >= 1 && v <= 32)
    .sort((a, b) => a - b)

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
          onClick={() => {
            setQuickSizeOpen(false)
            setOverflowOpen((v) => !v)
          }}
        >
          <Icon name={secondaryToolIcon} />
        </button>

        <button
          type="button"
          className={`mini-button mobile-quick-size-btn tabular ${quickSizeOpen ? 'active' : ''}`}
          data-testid="mobile-quick-size-btn"
          aria-label={t('mobile.quickSizeAria', { size: brushSize })}
          aria-expanded={quickSizeOpen}
          aria-haspopup="dialog"
          title={t('rail.brushSize')}
          onClick={() => {
            setOverflowOpen(false)
            setQuickSizeOpen((v) => !v)
          }}
        >
          <span>{brushSize}px</span>
        </button>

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
              data-testid="mobile-overflow-effects"
              onClick={() => {
                onOpenAdditionalTool('post-processing')
                setOverflowOpen(false)
              }}
            >
              <Icon name="fx" />
              <span>{t('hud.more.postFx')}</span>
            </button>
            <button
              type="button"
              className="mini-button"
              onClick={() => {
                onOpenAdditionalTool('text')
                setOverflowOpen(false)
              }}
            >
              <Icon name="text" />
              <span>{t('hud.more.textTool')}</span>
            </button>
          </div>
        </div>
      ) : null}

      {quickSizeOpen ? (
        <div
          ref={quickSizeRef}
          className="mobile-quick-size-popover bevel-panel"
          data-testid="mobile-quick-size-popover"
          role="dialog"
          aria-label={t('rail.brushSize')}
          tabIndex={-1}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="mobile-quick-size-header">
            <span>{t('rail.brushSize')}</span>
            <NumericInput
              min={1}
              max={32}
              unit="px"
              defaultValue={1}
              data-testid="mobile-quick-brush-size-num"
              aria-label={t('rail.brushSize')}
              value={brushSize}
              onCommit={onChangeBrushSize}
            />
          </div>
          <div className="mobile-quick-size-slider-row">
            <button
              type="button"
              className="mini-button mobile-touch-btn"
              aria-label={`${t('rail.brushSize')} -`}
              onClick={() => onChangeBrushSize(Math.max(1, brushSize - 1))}
            >
              <Icon name="minus" />
            </button>
            <input
              type="range"
              min={1}
              max={32}
              value={brushSize}
              data-testid="mobile-quick-brush-size"
              aria-label={t('rail.brushSize')}
              onChange={(e) => onChangeBrushSize(Number(e.target.value))}
            />
            <button
              type="button"
              className="mini-button mobile-touch-btn"
              aria-label={`${t('rail.brushSize')} +`}
              onClick={() => onChangeBrushSize(Math.min(32, brushSize + 1))}
            >
              <Icon name="plus" />
            </button>
          </div>
          <div className="mobile-quick-size-chips">
            {presetSizes.map((sz) => (
              <button
                key={sz}
                type="button"
                className={`mini-button tabular ${brushSize === sz ? 'active' : ''}`}
                onClick={() => onChangeBrushSize(sz)}
              >
                {sz}px
              </button>
            ))}
          </div>
          {showOpacity ? (
            <div className="mobile-quick-opacity-row slider-num-pair">
              <span>{t('rail.brushOpacity')}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={brushOpacity}
                data-testid="mobile-quick-brush-opacity"
                aria-label={t('rail.brushOpacity')}
                onChange={(e) => onChangeBrushOpacity(Number(e.target.value))}
              />
              <NumericInput
                min={0}
                max={100}
                unit="%"
                defaultValue={100}
                data-testid="mobile-quick-brush-opacity-num"
                aria-label={t('rail.brushOpacity')}
                value={brushOpacity}
                onCommit={onChangeBrushOpacity}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </nav>
  )
}
