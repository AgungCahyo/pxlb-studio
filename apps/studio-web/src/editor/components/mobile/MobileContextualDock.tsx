import {
  useRef,
  useState,
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import { setColorDragData } from '../../colorDrag'
import { Icon, type IconName } from '../../icons'
import { NumericInput } from '../../input/NumericInput'
import { useStudioText } from '../../localeContext'
import type { Point } from '../../model'
import { PalettePanel } from '../FloatingPanels'
import { TimelinePanel } from '../TimelinePanel'
import { usePopoverDismiss } from '../usePopoverDismiss'
import { TOOL_PARAM_BOUNDS, toolSupportsOpacity, toolUsesBrushSize } from '../../tools/toolSystem'
import { ContextActionRail } from '../workspace/ContextActionRail'

export type MobileSheetTab = 'tools' | 'colors' | 'layers' | 'frames'

export interface MobileContextualDockProps {
  readonly containerRef?: RefObject<HTMLDivElement | null> | undefined
  readonly activeTab: MobileSheetTab | null
  readonly onChangeTab: (next: MobileSheetTab | null) => void
  readonly zoom: number
  readonly canvasRotation: number
  readonly previewOpen: boolean
  readonly brushSize: number
  readonly brushOpacity: number
  readonly showOpacity: boolean
  readonly sizeBookmarks: readonly number[]
  readonly activeColor: string
  readonly previousColor: string
  readonly onChangeBrushSize: (size: number) => void
  readonly onChangeBrushOpacity: (opacity: number) => void
  readonly onOpenColorPicker: () => void
  readonly onApplyZoomPreset: (zoom: number, pan: Point) => void
  readonly onFitView: () => void
  readonly onResetRotation: () => void
  readonly onTogglePreview: () => void
  readonly contextRailProps: Omit<ComponentProps<typeof ContextActionRail>, 'layout'>
  readonly paletteProps: Omit<ComponentProps<typeof PalettePanel>, 'open' | 'embedded'>
  readonly timelineProps: Omit<
    ComponentProps<typeof TimelinePanel>,
    'open' | 'embedded' | 'displaySection'
  >
}

const SHEET_TABS: readonly {
  readonly id: MobileSheetTab
  readonly icon: IconName
  readonly labelKey:
    | 'mobile.tab.tools'
    | 'mobile.tab.colors'
    | 'mobile.tab.layers'
    | 'mobile.tab.frames'
}[] = [
  { id: 'tools', icon: 'sliders', labelKey: 'mobile.tab.tools' },
  { id: 'colors', icon: 'palette-load', labelKey: 'mobile.tab.colors' },
  { id: 'layers', icon: 'folder', labelKey: 'mobile.tab.layers' },
  { id: 'frames', icon: 'film', labelKey: 'mobile.tab.frames' },
]

export function MobileContextualDock({
  containerRef,
  activeTab,
  onChangeTab,
  zoom,
  canvasRotation,
  previewOpen,
  brushSize,
  brushOpacity,
  showOpacity,
  sizeBookmarks,
  activeColor,
  previousColor,
  onChangeBrushSize,
  onChangeBrushOpacity,
  onOpenColorPicker,
  onApplyZoomPreset,
  onFitView,
  onResetRotation,
  onTogglePreview,
  contextRailProps,
  paletteProps,
  timelineProps,
}: MobileContextualDockProps) {
  const t = useStudioText()
  const [zoomOpen, setZoomOpen] = useState(false)
  const zoomPopoverRef = useRef<HTMLDivElement | null>(null)
  const swipeStartYRef = useRef<{ pointerId: number; startY: number } | null>(null)

  const colorDragged = useRef(false)

  usePopoverDismiss({
    open: zoomOpen,
    popoverRef: zoomPopoverRef,
    triggerSelector: '[data-testid="mobile-zoom-btn"]',
    onClose: () => setZoomOpen(false),
    autoFocusContainer: true,
  })

  const zoomPercent = Math.round(zoom * 100)
  const presetSizes = Array.from(new Set([1, 2, 4, 8, 16, ...sizeBookmarks]))
    .filter((v) => v >= TOOL_PARAM_BOUNDS.brushSize.min && v <= TOOL_PARAM_BOUNDS.brushSize.max)
    .sort((a, b) => a - b)

  const handleSheetHandlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation()
    if ((event.target as Element | null)?.closest('button') !== null) return
    swipeStartYRef.current = { pointerId: event.pointerId, startY: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handleSheetHandlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation()
    const drag = swipeStartYRef.current
    swipeStartYRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (drag !== null && drag.pointerId === event.pointerId && event.clientY - drag.startY > 36) {
      onChangeTab(null)
    }
  }

  const handleSheetHandlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation()
    swipeStartYRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div
      ref={containerRef}
      className="mobile-bottom-region"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {activeTab !== null ? (
        <section
          className="mobile-bottom-sheet bevel-panel"
          data-testid="mobile-bottom-sheet"
          data-mobile-tab={activeTab}
          aria-label={t(SHEET_TABS.find((tab) => tab.id === activeTab)?.labelKey ?? 'mobile.tab.tools')}
        >
          <div
            className="mobile-sheet-handle-bar"
            data-testid="mobile-sheet-handle"
            onPointerDown={handleSheetHandlePointerDown}
            onPointerUp={handleSheetHandlePointerUp}
            onPointerCancel={handleSheetHandlePointerCancel}
          >
            <span className="mobile-sheet-pill" aria-hidden="true" />
            <span className="mobile-sheet-title">
              {t(SHEET_TABS.find((tab) => tab.id === activeTab)?.labelKey ?? 'mobile.tab.tools')}
            </span>
            <button
              type="button"
              className="mini-button mobile-sheet-collapse-btn"
              data-testid="mobile-sheet-collapse"
              aria-label={t('mobile.collapseSheetAria')}
              title={t('mobile.collapseSheetAria')}
              onClick={() => onChangeTab(null)}
            >
              <Icon name="close" />
            </button>
          </div>

          <div className="mobile-sheet-body">
            {activeTab === 'tools' ? (
              <div className="mobile-sheet-tools-wrap" data-testid="mobile-sheet-tools">
                {toolUsesBrushSize(contextRailProps.tool) ||
                (showOpacity && toolSupportsOpacity(contextRailProps.tool)) ? (
                  <div className="mobile-sheet-sliders">
                    {toolUsesBrushSize(contextRailProps.tool) ? (
                      <>
                        <div className="sheet-range-row slider-num-pair">
                          <span className="sheet-range-label">{t('rail.brushSize')}</span>
                          <input
                            type="range"
                            min={TOOL_PARAM_BOUNDS.brushSize.min}
                            max={TOOL_PARAM_BOUNDS.brushSize.max}
                            value={brushSize}
                            data-testid="brush-size"
                            aria-label={t('rail.brushSize')}
                            onChange={(e) => onChangeBrushSize(Number(e.target.value))}
                          />
                          <NumericInput
                            min={TOOL_PARAM_BOUNDS.brushSize.min}
                            max={TOOL_PARAM_BOUNDS.brushSize.max}
                            unit="px"
                            defaultValue={TOOL_PARAM_BOUNDS.brushSize.defaultValue}
                            data-testid="mobile-sheet-brush-size-num"
                            aria-label={t('rail.brushSize')}
                            value={brushSize}
                            onCommit={onChangeBrushSize}
                          />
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
                      </>
                    ) : null}
                    {showOpacity && toolSupportsOpacity(contextRailProps.tool) ? (
                      <div className="sheet-range-row slider-num-pair">
                        <span className="sheet-range-label">{t('rail.brushOpacity')}</span>
                        <input
                          type="range"
                          min={TOOL_PARAM_BOUNDS.brushOpacity.min}
                          max={TOOL_PARAM_BOUNDS.brushOpacity.max}
                          value={brushOpacity}
                          data-testid="brush-opacity"
                          aria-label={t('rail.brushOpacity')}
                          onChange={(e) => onChangeBrushOpacity(Number(e.target.value))}
                        />
                        <NumericInput
                          min={TOOL_PARAM_BOUNDS.brushOpacity.min}
                          max={TOOL_PARAM_BOUNDS.brushOpacity.max}
                          unit="%"
                          defaultValue={TOOL_PARAM_BOUNDS.brushOpacity.defaultValue}
                          data-testid="mobile-sheet-brush-opacity-num"
                          aria-label={t('rail.brushOpacity')}
                          value={brushOpacity}
                          onCommit={onChangeBrushOpacity}
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <ContextActionRail {...contextRailProps} layout="sheet" />
              </div>
            ) : null}

            {activeTab === 'colors' ? (
              <div className="mobile-sheet-colors-wrap" data-testid="mobile-sheet-colors">
                <div className="mobile-sheet-color-summary">
                  <button
                    type="button"
                    draggable
                    className="mini-button mobile-sheet-swatch-btn color-drag-source"
                    data-testid="mobile-open-full-picker"
                    onDragStart={(event) => {
                      colorDragged.current = true
                      setColorDragData(event, activeColor)
                    }}
                    onClick={() => {
                      if (colorDragged.current) {
                        colorDragged.current = false
                        return
                      }
                      onOpenColorPicker()
                    }}
                  >
                    <span
                      className="swatch"
                      style={{ backgroundColor: activeColor }}
                      aria-hidden="true"
                    />
                    <span className="tabular">{activeColor.toUpperCase()}</span>
                  </button>
                  <button
                    type="button"
                    draggable
                    className="mini-button mobile-sheet-swatch-btn color-drag-source"
                    title={previousColor.toUpperCase()}
                    onDragStart={(event) => {
                      colorDragged.current = true
                      setColorDragData(event, previousColor)
                    }}
                    onClick={() => {
                      if (colorDragged.current) {
                        colorDragged.current = false
                        return
                      }
                      paletteProps.onSelectColor(previousColor)
                    }}
                  >
                    <span
                      className="swatch"
                      style={{ backgroundColor: previousColor }}
                      aria-hidden="true"
                    />
                    <span className="tabular">{previousColor.toUpperCase()}</span>
                  </button>
                </div>
                <PalettePanel {...paletteProps} open embedded />
              </div>
            ) : null}

            {activeTab === 'layers' ? (
              <div className="mobile-sheet-layers-wrap" data-testid="mobile-sheet-layers">
                <TimelinePanel {...timelineProps} open embedded displaySection="layers" />
              </div>
            ) : null}

            {activeTab === 'frames' ? (
              <div className="mobile-sheet-frames-wrap" data-testid="mobile-sheet-frames">
                <TimelinePanel {...timelineProps} open embedded displaySection="frames" />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {zoomOpen ? (
        <div
          ref={zoomPopoverRef}
          className="mobile-zoom-popover bevel-panel"
          data-testid="mobile-zoom-popover"
          role="dialog"
          aria-label={t('status.extra.zoomPresetsTitle')}
          tabIndex={-1}
        >
          <div className="mobile-zoom-step-row">
            <button
              type="button"
              className="mini-button mobile-touch-btn"
              data-testid="mobile-zoom-out"
              aria-label={t('previewPanel.zoomOutAria')}
              onClick={() =>
                onApplyZoomPreset(Math.max(0.25, Number((zoom / 1.5).toFixed(2))), { x: 0, y: 0 })
              }
            >
              <Icon name="minus" />
            </button>
            <button
              type="button"
              className="mini-button mobile-zoom-fit-btn"
              data-testid="mobile-zoom-fit"
              onClick={() => {
                onFitView()
                setZoomOpen(false)
              }}
            >
              <Icon name="fit-view" />
              <span>{t('status.fit')}</span>
            </button>
            <button
              type="button"
              className="mini-button mobile-touch-btn"
              data-testid="mobile-zoom-in"
              aria-label={t('previewPanel.zoomInAria')}
              onClick={() =>
                onApplyZoomPreset(Math.min(32, Number((zoom * 1.5).toFixed(2))), { x: 0, y: 0 })
              }
            >
              <Icon name="plus" />
            </button>
          </div>
          <div className="mobile-zoom-presets-row">
            {[1, 2, 4, 8, 16].map((z) => (
              <button
                key={z}
                type="button"
                className={`mini-button tabular ${Math.abs(zoom - z) < 0.05 ? 'active' : ''}`}
                onClick={() => {
                  onApplyZoomPreset(z, { x: 0, y: 0 })
                  setZoomOpen(false)
                }}
              >
                {z * 100}%
              </button>
            ))}
          </div>
          {canvasRotation !== 0 ? (
            <button
              type="button"
              className="mini-button"
              data-testid="reset-rotation"
              onClick={() => {
                onResetRotation()
                setZoomOpen(false)
              }}
            >
              {Math.round(canvasRotation)}° ×
            </button>
          ) : null}
        </div>
      ) : null}

      <nav
        className="mobile-bottom-dock"
        data-testid="mobile-bottom-dock"
        aria-label={t('app.dockAria')}
      >
        <div className="mobile-dock-tabs">
          {SHEET_TABS.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                className={`mobile-dock-tab ${isActive ? 'active' : ''}`}
                data-testid={`mobile-tab-${tab.id}`}
                aria-pressed={isActive}
                onClick={() => onChangeTab(isActive ? null : tab.id)}
              >
                <Icon name={tab.icon} />
                <span>{t(tab.labelKey)}</span>
              </button>
            )
          })}
        </div>

        <div className="mobile-dock-utilities">
          <button
            type="button"
            className={`mobile-dock-util-btn tabular ${zoomOpen ? 'active' : ''}`}
            data-testid="mobile-zoom-btn"
            aria-label={t('mobile.zoomControlAria', { zoom: zoomPercent })}
            aria-expanded={zoomOpen}
            aria-haspopup="dialog"
            onClick={() => setZoomOpen((v) => !v)}
          >
            <span data-testid="zoom-value">{zoomPercent}%</span>
          </button>
          <button
            type="button"
            className={`mobile-dock-util-btn ${previewOpen ? 'active' : ''}`}
            data-testid="mobile-preview-btn"
            aria-label={t('mobile.previewToggleAria')}
            aria-pressed={previewOpen}
            title={t('app.togglePreviewTitle')}
            onClick={onTogglePreview}
          >
            <Icon name="preview" />
          </button>
        </div>
      </nav>
    </div>
  )
}
