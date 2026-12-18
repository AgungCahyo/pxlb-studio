import {
  useRef,
  useState,
  type ComponentProps,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type SetStateAction,
} from 'react'
import { setColorDragData } from '../../colorDrag'
import { Icon, type IconName } from '../../icons'
import { useStudioText } from '../../localeContext'
import type { Point } from '../../model'
import { PalettePanel } from '../FloatingPanels'
import { TimelinePanel } from '../TimelinePanel'
import { usePopoverDismiss } from '../usePopoverDismiss'
import type { PropertiesPanel } from '../inspector/PropertiesPanel'
import { SelectionInspectorContent } from '../inspector/SelectionInspectorContent'
import { TextInspectorContent } from '../inspector/TextInspectorContent'
import { ToolInspectorContent } from '../inspector/ToolInspectorContent'
import type { WorkspacePreferences } from '../SettingsModal'

export type MobileSheetTab = 'tools' | 'colors' | 'layers' | 'frames'

export type MobileInspectorSharedProps = Pick<
  ComponentProps<typeof PropertiesPanel>,
  | 'tool'
  | 'brushSize'
  | 'brushOpacity'
  | 'showOpacity'
  | 'sizeBookmarks'
  | 'brushMode'
  | 'ditherPattern'
  | 'shadingMode'
  | 'watercolorMode'
  | 'sprayMode'
  | 'sprayIntensity'
  | 'stabilizer'
  | 'strokeAutoAa'
  | 'shapeMode'
  | 'polygonSides'
  | 'polygonCornerRadius'
  | 'shapePerfectRatio'
  | 'shapeCenterOrigin'
  | 'perfectAngle'
  | 'lineCurveMode'
  | 'liquifyMode'
  | 'eyedropperSamplingMode'
  | 'returnAfterEyedropper'
  | 'pixelPerfect'
  | 'bucketOptions'
  | 'layers'
  | 'activeLayerId'
  | 'rotAngleDeg'
  | 'lightingToolOptions'
  | 'activeCustomBrushName'
  | 'activeCustomObjectName'
  | 'toolPresets'
  | 'documentId'
  | 'isToolModified'
  | 'activeColor'
  | 'recentColors'
  | 'paletteColors'
  | 'onChangeBrushSize'
  | 'onChangeBrushOpacity'
  | 'onChangeBrushMode'
  | 'onChangeDitherPattern'
  | 'onChangeShadingMode'
  | 'onToggleWatercolor'
  | 'onTogglePixelPerfect'
  | 'onChangeSprayMode'
  | 'onChangeSprayIntensity'
  | 'onChangeStabilizer'
  | 'onToggleStrokeAutoAa'
  | 'onChangeShapeMode'
  | 'onChangePolygonSides'
  | 'onChangePolygonCornerRadius'
  | 'onToggleShapePerfectRatio'
  | 'onToggleShapeCenterOrigin'
  | 'onTogglePerfectAngle'
  | 'onToggleLineCurveMode'
  | 'onChangeLiquifyMode'
  | 'onChangeEyedropperSamplingMode'
  | 'onToggleReturnAfterEyedropper'
  | 'onUpdateBucketOptions'
  | 'onChangeRotAngleDeg'
  | 'onApplyRotSprite'
  | 'onUpdateLightingToolOptions'
  | 'onApplyToolPreset'
  | 'onResetActiveTool'
  | 'onOpenPresetsDialog'
  | 'selection'
  | 'selectionType'
  | 'selectionMode'
  | 'wandOptions'
  | 'colorRangeOptions'
  | 'marchingAntsOpacity'
  | 'polygonPointCount'
  | 'canPasteSelection'
  | 'keyboardShortcuts'
  | 'transformSession'
  | 'floatingPasteSession'
  | 'onChangeSelectionType'
  | 'onChangeSelectionMode'
  | 'onChangeWandOptions'
  | 'onChangeColorRangeOptions'
  | 'onChangeAntsOpacity'
  | 'onCommitPolygon'
  | 'onCancelPolygon'
  | 'onUpdateTransformSession'
  | 'onCommitTransformSession'
  | 'onCancelTransformSession'
  | 'onUpdateFloatingPasteSession'
  | 'onCommitFloatingPasteSession'
  | 'onCancelFloatingPasteSession'
  | 'onEnterTransform'
  | 'onMorphSelection'
  | 'onCopySelection'
  | 'onCutSelection'
  | 'onPasteSelection'
  | 'onDuplicateSelection'
  | 'onSelectAllSelection'
  | 'onInvertSelection'
  | 'onClearSelection'
  | 'onDeselectSelection'
  | 'onFlipH'
  | 'onFlipV'
  | 'onRotate90'
  | 'textEditing'
  | 'docWidth'
  | 'docHeight'
>

export interface MobileContextualDockProps {
  readonly containerRef?: RefObject<HTMLDivElement | null> | undefined
  readonly activeTab: MobileSheetTab | null
  readonly onChangeTab: (next: MobileSheetTab | null) => void
  readonly zoom: number
  readonly canvasRotation: number
  readonly previewOpen: boolean
  readonly activeColor: string
  readonly previousColor: string
  readonly prefs: WorkspacePreferences
  readonly onUpdatePrefs: Dispatch<SetStateAction<WorkspacePreferences>>
  readonly onOpenColorPicker: () => void
  readonly onApplyZoomPreset: (zoom: number, pan: Point) => void
  readonly onFitView: () => void
  readonly onExport: () => void
  readonly onResetRotation: () => void
  readonly onTogglePreview: () => void
  readonly inspectorProps: MobileInspectorSharedProps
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
  activeColor,
  previousColor,
  prefs,
  onUpdatePrefs,
  onOpenColorPicker,
  onApplyZoomPreset,
  onFitView,
  onExport,
  onResetRotation,
  onTogglePreview,
  inspectorProps,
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
  const isTextEditing = inspectorProps.textEditing.textEditingOpen
  const isSelectionContext =
    !isTextEditing &&
    (inspectorProps.tool === 'selection' ||
      inspectorProps.transformSession !== null ||
      inspectorProps.floatingPasteSession !== null)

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

  const activeTabTitle =
    activeTab === 'tools'
      ? isTextEditing
        ? t('pro.props.textSection')
        : isSelectionContext
          ? t('selectionPanel.title')
          : t('mobile.tab.tools')
      : t(SHEET_TABS.find((tab) => tab.id === activeTab)?.labelKey ?? 'mobile.tab.tools')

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
          aria-label={activeTabTitle}
        >
          <div
            className="mobile-sheet-handle-bar"
            data-testid="mobile-sheet-handle"
            onPointerDown={handleSheetHandlePointerDown}
            onPointerUp={handleSheetHandlePointerUp}
            onPointerCancel={handleSheetHandlePointerCancel}
          >
            <span className="mobile-sheet-pill" aria-hidden="true" />
            <span className="mobile-sheet-title">{activeTabTitle}</span>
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
                {isTextEditing ? (
                  <TextInspectorContent
                    textEditing={inspectorProps.textEditing}
                    docWidth={inspectorProps.docWidth}
                    docHeight={inspectorProps.docHeight}
                    paletteColors={inspectorProps.paletteColors}
                    onDone={() => {
                      inspectorProps.textEditing.closeTextEditing()
                      onChangeTab(null)
                    }}
                  />
                ) : isSelectionContext ? (
                  <SelectionInspectorContent
                    selection={inspectorProps.selection}
                    selectionType={inspectorProps.selectionType}
                    selectionMode={inspectorProps.selectionMode}
                    wandOptions={inspectorProps.wandOptions}
                    colorRangeOptions={inspectorProps.colorRangeOptions}
                    marchingAntsOpacity={inspectorProps.marchingAntsOpacity}
                    polygonPointCount={inspectorProps.polygonPointCount}
                    canPasteSelection={inspectorProps.canPasteSelection}
                    transformSession={inspectorProps.transformSession}
                    floatingPasteSession={inspectorProps.floatingPasteSession}
                    keyboardShortcuts={inspectorProps.keyboardShortcuts}
                    onChangeType={inspectorProps.onChangeSelectionType}
                    onChangeMode={inspectorProps.onChangeSelectionMode}
                    onChangeWandOptions={inspectorProps.onChangeWandOptions}
                    onChangeColorRangeOptions={inspectorProps.onChangeColorRangeOptions}
                    onMorphSelection={inspectorProps.onMorphSelection}
                    onChangeAntsOpacity={inspectorProps.onChangeAntsOpacity}
                    onCommitPolygon={inspectorProps.onCommitPolygon}
                    onCancelPolygon={inspectorProps.onCancelPolygon}
                    onEnterTransform={inspectorProps.onEnterTransform}
                    onUpdateTransformSession={inspectorProps.onUpdateTransformSession}
                    onCommitTransformSession={inspectorProps.onCommitTransformSession}
                    onCancelTransformSession={inspectorProps.onCancelTransformSession}
                    onUpdateFloatingPasteSession={inspectorProps.onUpdateFloatingPasteSession}
                    onCommitFloatingPasteSession={inspectorProps.onCommitFloatingPasteSession}
                    onCancelFloatingPasteSession={inspectorProps.onCancelFloatingPasteSession}
                    onCopySelection={inspectorProps.onCopySelection}
                    onCutSelection={inspectorProps.onCutSelection}
                    onPasteSelection={inspectorProps.onPasteSelection}
                    onDuplicateSelection={inspectorProps.onDuplicateSelection}
                    onClearSelection={inspectorProps.onClearSelection}
                    onSelectAll={inspectorProps.onSelectAllSelection}
                    onInvert={inspectorProps.onInvertSelection}
                    onDeselect={inspectorProps.onDeselectSelection}
                    onFlipH={inspectorProps.onFlipH}
                    onFlipV={inspectorProps.onFlipV}
                    onRotate90={inspectorProps.onRotate90}
                  />
                ) : (
                  <ToolInspectorContent
                    tool={inspectorProps.tool}
                    brushSize={inspectorProps.brushSize}
                    brushOpacity={inspectorProps.brushOpacity}
                    showOpacity={inspectorProps.showOpacity}
                    sizeBookmarks={inspectorProps.sizeBookmarks}
                    brushMode={inspectorProps.brushMode}
                    ditherPattern={inspectorProps.ditherPattern}
                    shadingMode={inspectorProps.shadingMode}
                    watercolorMode={inspectorProps.watercolorMode}
                    sprayMode={inspectorProps.sprayMode}
                    sprayIntensity={inspectorProps.sprayIntensity}
                    stabilizer={inspectorProps.stabilizer}
                    strokeAutoAa={inspectorProps.strokeAutoAa}
                    shapeMode={inspectorProps.shapeMode}
                    polygonSides={inspectorProps.polygonSides}
                    polygonCornerRadius={inspectorProps.polygonCornerRadius}
                    shapePerfectRatio={inspectorProps.shapePerfectRatio}
                    shapeCenterOrigin={inspectorProps.shapeCenterOrigin}
                    perfectAngle={inspectorProps.perfectAngle}
                    lineCurveMode={inspectorProps.lineCurveMode}
                    liquifyMode={inspectorProps.liquifyMode}
                    eyedropperSamplingMode={inspectorProps.eyedropperSamplingMode}
                    returnAfterEyedropper={inspectorProps.returnAfterEyedropper}
                    pixelPerfect={inspectorProps.pixelPerfect}
                    bucketOptions={inspectorProps.bucketOptions}
                    layers={inspectorProps.layers}
                    activeLayerId={inspectorProps.activeLayerId}
                    rotAngleDeg={inspectorProps.rotAngleDeg}
                    showMoveQuickActions
                    lightingToolOptions={inspectorProps.lightingToolOptions}
                    activeCustomBrushName={inspectorProps.activeCustomBrushName}
                    activeCustomObjectName={inspectorProps.activeCustomObjectName}
                    toolPresets={inspectorProps.toolPresets}
                    documentId={inspectorProps.documentId}
                    isToolModified={inspectorProps.isToolModified}
                    activeColor={inspectorProps.activeColor}
                    recentColors={inspectorProps.recentColors}
                    selection={inspectorProps.selection}
                    onChangeBrushSize={inspectorProps.onChangeBrushSize}
                    onChangeBrushOpacity={inspectorProps.onChangeBrushOpacity}
                    onChangeBrushMode={inspectorProps.onChangeBrushMode}
                    onChangeDitherPattern={inspectorProps.onChangeDitherPattern}
                    onChangeShadingMode={inspectorProps.onChangeShadingMode}
                    onToggleWatercolor={inspectorProps.onToggleWatercolor}
                    onTogglePixelPerfect={inspectorProps.onTogglePixelPerfect}
                    onChangeSprayMode={inspectorProps.onChangeSprayMode}
                    onChangeSprayIntensity={inspectorProps.onChangeSprayIntensity}
                    onChangeStabilizer={inspectorProps.onChangeStabilizer}
                    onToggleStrokeAutoAa={inspectorProps.onToggleStrokeAutoAa}
                    onChangeShapeMode={inspectorProps.onChangeShapeMode}
                    onChangePolygonSides={inspectorProps.onChangePolygonSides}
                    onChangePolygonCornerRadius={inspectorProps.onChangePolygonCornerRadius}
                    onToggleShapePerfectRatio={inspectorProps.onToggleShapePerfectRatio}
                    onToggleShapeCenterOrigin={inspectorProps.onToggleShapeCenterOrigin}
                    onTogglePerfectAngle={inspectorProps.onTogglePerfectAngle}
                    onToggleLineCurveMode={inspectorProps.onToggleLineCurveMode}
                    onChangeLiquifyMode={inspectorProps.onChangeLiquifyMode}
                    onChangeEyedropperSamplingMode={inspectorProps.onChangeEyedropperSamplingMode}
                    onToggleReturnAfterEyedropper={inspectorProps.onToggleReturnAfterEyedropper}
                    onUpdateBucketOptions={inspectorProps.onUpdateBucketOptions}
                    onChangeRotAngleDeg={inspectorProps.onChangeRotAngleDeg}
                    onApplyRotSprite={inspectorProps.onApplyRotSprite}
                    onUpdateLightingToolOptions={inspectorProps.onUpdateLightingToolOptions}
                    onApplyToolPreset={inspectorProps.onApplyToolPreset}
                    onResetActiveTool={inspectorProps.onResetActiveTool}
                    onOpenPresetsDialog={inspectorProps.onOpenPresetsDialog}
                    onFlipH={inspectorProps.onFlipH}
                    onFlipV={inspectorProps.onFlipV}
                    onRotate90={inspectorProps.onRotate90}
                  />
                )}

                <div
                  className="properties-toggle-grid mobile-sheet-canvas-actions"
                  role="group"
                  aria-label={t('ctxRail.group.viewExport')}
                >
                  <button
                    type="button"
                    className={`mini-button ${prefs.showPixelGrid ? 'active' : ''}`}
                    onClick={() =>
                      onUpdatePrefs((p) => ({ ...p, showPixelGrid: !p.showPixelGrid }))
                    }
                  >
                    <Icon name="grid" />
                    <span>{t('ctxRail.toggleGrid')}</span>
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${prefs.tiledMode ? 'active' : ''}`}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, tiledMode: !p.tiledMode }))}
                  >
                    <Icon name="tiles" />
                    <span>{t('ctxRail.toggleTiled')}</span>
                  </button>
                  <button type="button" className="mini-button" onClick={onFitView}>
                    <Icon name="fit-view" />
                    <span>{t('ctxRail.fitView')}</span>
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="export"
                    onClick={onExport}
                  >
                    <Icon name="export" />
                    <span>{t('ctxRail.exportPng')}</span>
                  </button>
                </div>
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

