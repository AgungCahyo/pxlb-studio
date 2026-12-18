import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type SetStateAction,
} from 'react'
import type { Frame, Id, LayerNode, PixelColorMode } from '@pxlb/document'
import { clampPropertiesDockWidth, type PropertiesDockSide } from '../../config/bottomDockLayout'
import type { FloatingPanelBounds } from '../../config/workspaceLayouts'
import type { FloatingPasteSession, TransformSession } from '../../config/workspaceDefaults'
import type { LightingToolOptions } from '../../effects/lightingTools'
import { Icon } from '../../icons'
import { NumericInput } from '../../input/NumericInput'
import type { MessageId } from '../../locale'
import { useStudioText } from '../../localeContext'
import {
  LAYER_BLEND_MODES,
  type BrushMode,
  type BucketOptions,
  type ColorRangeSelectionOptions,
  type DitherPattern,
  type EditorSelection,
  type LayerBlendMode,
  type OnionSkinConfig,
  type SelectionCombineMode,
  type SelectionShapeType,
  type ShadingMode,
  type ShapeMode,
  type ToolId,
  type WandOptions,
} from '../../model'
import type { LiquifyMode } from '../../pixquareTools'
import type { TextEditingController } from '../../state/useTextEditingState'
import type { ToolPreset } from '../../tools/toolPresets'
import { TOOL_PARAM_BOUNDS, type EyedropperSamplingMode } from '../../tools/toolSystem'
import { InspectorSection, PropertySliderRow } from './InspectorPrimitives'
import { SelectionInspectorContent } from './SelectionInspectorContent'
import { TextInspectorContent } from './TextInspectorContent'
import { ToolInspectorContent } from './ToolInspectorContent'

export type PropertiesTabId = 'context' | 'layer' | 'frame'

export interface PropertiesPanelProps {
  readonly open: boolean
  readonly collapsed: boolean
  readonly dockSide: PropertiesDockSide
  readonly dockWidth: number
  readonly persistedBounds?: FloatingPanelBounds | undefined
  readonly onChangeBounds?: ((bounds: FloatingPanelBounds | null) => void) | undefined
  readonly onClose: () => void
  readonly onToggleCollapsed: () => void
  readonly onChangeDockSide: (side: PropertiesDockSide) => void
  readonly onResizeWidth: (width: number) => void
  readonly onCommitWidth: (width: number) => void
  readonly focusContextNonce?: number | undefined
  // Tool & Presets
  readonly tool: ToolId
  readonly brushSize: number
  readonly brushOpacity: number
  readonly showOpacity?: boolean | undefined
  readonly sizeBookmarks?: readonly number[] | undefined
  readonly brushMode: BrushMode
  readonly ditherPattern: DitherPattern
  readonly shadingMode: ShadingMode
  readonly watercolorMode: boolean
  readonly sprayMode: 'size' | 'opacity'
  readonly sprayIntensity: number
  readonly stabilizer: number
  readonly strokeAutoAa: boolean
  readonly shapeMode: ShapeMode
  readonly polygonSides: number
  readonly polygonCornerRadius: number
  readonly shapePerfectRatio: boolean
  readonly shapeCenterOrigin: boolean
  readonly perfectAngle: boolean
  readonly lineCurveMode: boolean
  readonly liquifyMode: LiquifyMode
  readonly eyedropperSamplingMode: EyedropperSamplingMode
  readonly returnAfterEyedropper?: boolean | undefined
  readonly pixelPerfect?: boolean | undefined
  readonly bucketOptions: BucketOptions
  readonly layers?: readonly { readonly id: Id; readonly name: string }[] | undefined
  readonly activeLayerId?: Id | undefined
  readonly rotAngleDeg?: number | undefined
  readonly lightingToolOptions: LightingToolOptions
  readonly activeCustomBrushName?: string | null | undefined
  readonly activeCustomObjectName?: string | null | undefined
  readonly toolPresets: readonly ToolPreset[]
  readonly documentId: string
  readonly isToolModified: boolean
  readonly activeColor: string
  readonly recentColors: readonly string[]
  readonly paletteColors: readonly string[]
  readonly onChangeBrushSize: Dispatch<SetStateAction<number>>
  readonly onChangeBrushOpacity: Dispatch<SetStateAction<number>>
  readonly onChangeBrushMode: (mode: BrushMode) => void
  readonly onChangeDitherPattern: (pattern: DitherPattern) => void
  readonly onChangeShadingMode: (mode: ShadingMode) => void
  readonly onToggleWatercolor: () => void
  readonly onTogglePixelPerfect?: (() => void) | undefined
  readonly onChangeSprayMode: (mode: 'size' | 'opacity') => void
  readonly onChangeSprayIntensity: (value: number) => void
  readonly onChangeStabilizer: (value: number) => void
  readonly onToggleStrokeAutoAa: () => void
  readonly onChangeShapeMode: (mode: ShapeMode) => void
  readonly onChangePolygonSides: (sides: number) => void
  readonly onChangePolygonCornerRadius: (radius: number) => void
  readonly onToggleShapePerfectRatio: () => void
  readonly onToggleShapeCenterOrigin: () => void
  readonly onTogglePerfectAngle: () => void
  readonly onToggleLineCurveMode: () => void
  readonly onChangeLiquifyMode: (mode: LiquifyMode) => void
  readonly onChangeEyedropperSamplingMode: (mode: EyedropperSamplingMode) => void
  readonly onToggleReturnAfterEyedropper?: (() => void) | undefined
  readonly onUpdateBucketOptions: Dispatch<SetStateAction<BucketOptions>>
  readonly onChangeRotAngleDeg?: ((angle: number) => void) | undefined
  readonly onApplyRotSprite?: (() => void) | undefined
  readonly onUpdateLightingToolOptions: Dispatch<SetStateAction<LightingToolOptions>>
  readonly onApplyToolPreset: (preset: ToolPreset) => void
  readonly onResetActiveTool: () => void
  readonly onOpenPresetsDialog: () => void
  // Selection & Transform
  readonly selection: EditorSelection | null
  readonly selectionType: SelectionShapeType
  readonly selectionMode: SelectionCombineMode
  readonly wandOptions: WandOptions
  readonly colorRangeOptions: ColorRangeSelectionOptions
  readonly marchingAntsOpacity: number
  readonly polygonPointCount: number
  readonly canPasteSelection: boolean
  readonly keyboardShortcuts?: Partial<Record<string, string>> | undefined
  readonly transformSession: TransformSession | null
  readonly floatingPasteSession: FloatingPasteSession | null
  readonly onChangeSelectionType: (type: SelectionShapeType) => void
  readonly onChangeSelectionMode: (mode: SelectionCombineMode) => void
  readonly onChangeWandOptions: (patch: Partial<WandOptions>) => void
  readonly onChangeColorRangeOptions: (patch: Partial<ColorRangeSelectionOptions>) => void
  readonly onChangeAntsOpacity: (opacity: number) => void
  readonly onCommitPolygon: () => void
  readonly onCancelPolygon: () => void
  readonly onUpdateTransformSession: (updater: (curr: TransformSession) => TransformSession) => void
  readonly onCommitTransformSession: () => void
  readonly onCancelTransformSession: () => void
  readonly onUpdateFloatingPasteSession: (
    updater: (curr: FloatingPasteSession) => FloatingPasteSession,
  ) => void
  readonly onCommitFloatingPasteSession: () => void
  readonly onCancelFloatingPasteSession: () => void
  readonly onEnterTransform: () => void
  readonly onMorphSelection: (delta: 1 | -1) => void
  readonly onCopySelection: () => void
  readonly onCutSelection: () => void
  readonly onPasteSelection: () => void
  readonly onDuplicateSelection: () => void
  readonly onSelectAllSelection: () => void
  readonly onInvertSelection: () => void
  readonly onClearSelection: () => void
  readonly onDeselectSelection: () => void
  readonly onFlipH: () => void
  readonly onFlipV: () => void
  readonly onRotate90: () => void
  readonly onFocusSelectionTool: () => void
  // Text Editing (active context when textEditing.textEditingOpen is true)
  readonly textEditing: TextEditingController
  // Active Layer
  readonly activeLayer: LayerNode | undefined
  readonly onRenameLayer: (layerId: Id, nextName: string) => void
  readonly onChangeLayerOpacity: (layerId: Id, opacity: number) => void
  readonly onChangeLayerBlendMode: (layerId: Id, blend: LayerBlendMode) => void
  readonly onToggleLayerVisibility: (layerId: Id) => void
  readonly onToggleLayerLocked: (layerId: Id) => void
  readonly onToggleLayerAlphaLock: (layerId: Id) => void
  readonly onOpenEffectsPanel: () => void
  // Document & Frame
  readonly docWidth: number
  readonly docHeight: number
  readonly colorMode: PixelColorMode
  readonly activeFrame: Frame | undefined
  readonly onionSkin: OnionSkinConfig
  readonly onOpenResizeDialog: () => void
  readonly onChangeFrameDuration: (frameIds: Id[], durationMs: number) => void
  readonly onToggleOnion: () => void
  readonly onUpdateOnionSkin: (patch: Partial<OnionSkinConfig>) => void
  // 3D / Volumetric
  readonly isVolumetric: boolean
  readonly activeVolumetricFaceLabel?: string | null | undefined
  readonly onSwitch3dView?: (() => void) | undefined
  readonly onOpen3dExport?: (() => void) | undefined
}

export function PropertiesPanel(props: PropertiesPanelProps) {
  const {
    open,
    collapsed,
    dockSide,
    dockWidth,
    persistedBounds,
    onChangeBounds,
    onClose,
    onToggleCollapsed,
    onChangeDockSide,
    onResizeWidth,
    onCommitWidth,
    focusContextNonce = 0,
    tool,
    brushSize,
    brushOpacity,
    showOpacity = true,
    sizeBookmarks,
    brushMode,
    ditherPattern,
    shadingMode,
    watercolorMode,
    sprayMode,
    sprayIntensity,
    stabilizer,
    strokeAutoAa,
    shapeMode,
    polygonSides,
    polygonCornerRadius,
    shapePerfectRatio,
    shapeCenterOrigin,
    perfectAngle,
    lineCurveMode,
    liquifyMode,
    eyedropperSamplingMode,
    returnAfterEyedropper,
    pixelPerfect,
    bucketOptions,
    layers,
    activeLayerId,
    rotAngleDeg,
    lightingToolOptions,
    activeCustomBrushName,
    activeCustomObjectName,
    toolPresets,
    documentId,
    isToolModified,
    activeColor,
    recentColors,
    paletteColors,
    onChangeBrushSize,
    onChangeBrushOpacity,
    onChangeBrushMode,
    onChangeDitherPattern,
    onChangeShadingMode,
    onToggleWatercolor,
    onTogglePixelPerfect,
    onChangeSprayMode,
    onChangeSprayIntensity,
    onChangeStabilizer,
    onToggleStrokeAutoAa,
    onChangeShapeMode,
    onChangePolygonSides,
    onChangePolygonCornerRadius,
    onToggleShapePerfectRatio,
    onToggleShapeCenterOrigin,
    onTogglePerfectAngle,
    onToggleLineCurveMode,
    onChangeLiquifyMode,
    onChangeEyedropperSamplingMode,
    onToggleReturnAfterEyedropper,
    onUpdateBucketOptions,
    onChangeRotAngleDeg,
    onApplyRotSprite,
    onUpdateLightingToolOptions,
    onApplyToolPreset,
    onResetActiveTool,
    onOpenPresetsDialog,
    selection,
    selectionType,
    selectionMode,
    wandOptions,
    colorRangeOptions,
    marchingAntsOpacity,
    polygonPointCount,
    canPasteSelection,
    keyboardShortcuts,
    transformSession,
    floatingPasteSession,
    onChangeSelectionType,
    onChangeSelectionMode,
    onChangeWandOptions,
    onChangeColorRangeOptions,
    onChangeAntsOpacity,
    onCommitPolygon,
    onCancelPolygon,
    onUpdateTransformSession,
    onCommitTransformSession,
    onCancelTransformSession,
    onUpdateFloatingPasteSession,
    onCommitFloatingPasteSession,
    onCancelFloatingPasteSession,
    onEnterTransform,
    onMorphSelection,
    onCopySelection,
    onCutSelection,
    onPasteSelection,
    onDuplicateSelection,
    onSelectAllSelection,
    onInvertSelection,
    onClearSelection,
    onDeselectSelection,
    onFlipH,
    onFlipV,
    onRotate90,
    onFocusSelectionTool,
    textEditing,
    activeLayer,
    onRenameLayer,
    onChangeLayerOpacity,
    onChangeLayerBlendMode,
    onToggleLayerVisibility,
    onToggleLayerLocked,
    onToggleLayerAlphaLock,
    onOpenEffectsPanel,
    docWidth,
    docHeight,
    colorMode,
    activeFrame,
    onionSkin,
    onOpenResizeDialog,
    onChangeFrameDuration,
    onToggleOnion,
    onUpdateOnionSkin,
    isVolumetric,
    activeVolumetricFaceLabel,
    onSwitch3dView,
    onOpen3dExport,
  } = props

  const t = useStudioText()
  const [activeTab, setActiveTab] = useState<PropertiesTabId>('context')
  const [layerNameDraft, setLayerNameDraft] = useState(activeLayer?.name ?? '')

  const [floatingPos, setFloatingPos] = useState<{ x: number; y: number } | null>(() =>
    persistedBounds ? { x: persistedBounds.x, y: persistedBounds.y } : null,
  )
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  )
  const widthDragRef = useRef<{ startX: number; startWidth: number; latestWidth: number } | null>(
    null,
  )

  useEffect(() => {
    setLayerNameDraft(activeLayer?.name ?? '')
  }, [activeLayer?.id, activeLayer?.name])

  const activeTransformActive =
    transformSession !== null || floatingPasteSession !== null

  useEffect(() => {
    setActiveTab('context')
  }, [tool, textEditing.textEditingOpen, activeTransformActive, focusContextNonce])

  if (!open) return null

  const isSelectionContext =
    !textEditing.textEditingOpen &&
    (tool === 'selection' || transformSession !== null || floatingPasteSession !== null)

  const contextTabLabel = textEditing.textEditingOpen
    ? t('pro.props.textSection')
    : isSelectionContext
      ? t('selectionPanel.title')
      : t('pro.props.toolSection')

  const floatingStyle: CSSProperties =
    dockSide === 'floating'
      ? {
          width: `${dockWidth}px`,
          ...(floatingPos !== null
            ? { left: `${floatingPos.x}px`, top: `${floatingPos.y}px`, right: 'auto' }
            : {}),
        }
      : { width: `${dockWidth}px` }

  const panelClassName = [
    'properties-panel bevel-panel',
    `properties-dock-${dockSide}`,
    collapsed ? 'is-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <aside
      className={panelClassName}
      data-testid="properties-panel"
      aria-label={t('pro.props.panelTitle')}
      style={floatingStyle}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {dockSide !== 'floating' ? (
        <div
          className={`properties-resize-handle properties-resize-${dockSide}`}
          data-testid="properties-resize-handle"
          role="separator"
          aria-orientation="vertical"
          aria-label={t('pro.props.resizeAria')}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            e.stopPropagation()
            widthDragRef.current = {
              startX: e.clientX,
              startWidth: dockWidth,
              latestWidth: dockWidth,
            }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            const drag = widthDragRef.current
            if (!drag) return
            const delta = dockSide === 'right' ? drag.startX - e.clientX : e.clientX - drag.startX
            const next = clampPropertiesDockWidth(drag.startWidth + delta)
            drag.latestWidth = next
            onResizeWidth(next)
          }}
          onPointerUp={(e) => {
            const drag = widthDragRef.current
            widthDragRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
            if (drag) {
              onCommitWidth(drag.latestWidth)
            }
          }}
          onPointerCancel={(e) => {
            widthDragRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
        />
      ) : null}

      <header
        className={`dock-head ${dockSide === 'floating' ? 'draggable-head' : ''}`}
        onPointerDown={(e) => {
          if (dockSide !== 'floating') return
          if (e.pointerType === 'mouse' && e.button !== 0) return
          if (e.target instanceof Element && e.target.closest('button, input, select, a') !== null) {
            return
          }
          const panel = e.currentTarget.closest('.properties-panel')
          const rect = panel?.getBoundingClientRect()
          const parentRect = panel?.parentElement?.getBoundingClientRect()
          const origX = floatingPos?.x ?? (rect && parentRect ? rect.left - parentRect.left : 220)
          const origY = floatingPos?.y ?? (rect && parentRect ? rect.top - parentRect.top : 56)
          dragRef.current = { startX: e.clientX, startY: e.clientY, origX, origY }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current
          if (!drag) return
          const panel = e.currentTarget.closest('.properties-panel')
          const rect = panel?.getBoundingClientRect()
          const pw = rect?.width ?? dockWidth
          const ph = rect?.height ?? 300
          setFloatingPos({
            x: Math.max(8, Math.min(Math.max(8, window.innerWidth - pw - 8), drag.origX + e.clientX - drag.startX)),
            y: Math.max(48, Math.min(Math.max(48, window.innerHeight - Math.min(ph, 200) - 24), drag.origY + e.clientY - drag.startY)),
          })
        }}
        onPointerUp={(e) => {
          dragRef.current = null
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
          if (floatingPos !== null) {
            onChangeBounds?.({ x: floatingPos.x, y: floatingPos.y, width: dockWidth })
          }
        }}
        onPointerCancel={(e) => {
          dragRef.current = null
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
      >
        <Icon name={dockSide === 'floating' ? 'grip' : 'sliders'} />
        <span className="dock-head-title">{t('pro.props.panelTitle')}</span>
        <div className="head-actions">
          <select
            className="properties-dock-select"
            data-testid="properties-dock-side"
            aria-label={t('pro.props.dockSideAria')}
            value={dockSide}
            onChange={(e) => onChangeDockSide(e.target.value as PropertiesDockSide)}
          >
            <option value="right">{t('pro.props.dockSideRight')}</option>
            <option value="left">{t('pro.props.dockSideLeft')}</option>
            <option value="floating">{t('pro.props.dockSideFloating')}</option>
          </select>
          <button
            type="button"
            className="mini-button"
            data-testid="properties-collapse-btn"
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('pro.props.expandAria') : t('pro.props.collapseAria')}
            title={collapsed ? t('pro.props.expandAria') : t('pro.props.collapseAria')}
            onClick={onToggleCollapsed}
          >
            <Icon name={collapsed ? 'plus' : 'minus'} />
          </button>
          <button
            type="button"
            className="mini-button"
            data-testid="properties-close-btn"
            aria-label={t('pro.props.closeAria')}
            title={t('pro.props.closeAria')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
      </header>

      {!collapsed ? (
        <>
          <div
            className="properties-tabs"
            role="tablist"
            aria-label={t('pro.props.panelTitle')}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'context'}
              data-testid="props-tab-context"
              className={`properties-tab-btn ${activeTab === 'context' ? 'active' : ''}`}
              onClick={() => setActiveTab('context')}
            >
              {contextTabLabel}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'layer'}
              data-testid="props-tab-layer"
              className={`properties-tab-btn ${activeTab === 'layer' ? 'active' : ''}`}
              onClick={() => setActiveTab('layer')}
            >
              {t('mobile.tab.layers')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'frame'}
              data-testid="props-tab-frame"
              className={`properties-tab-btn ${activeTab === 'frame' ? 'active' : ''}`}
              onClick={() => setActiveTab('frame')}
            >
              {t('mobile.tab.frames')}
            </button>
          </div>

          <div className="properties-panel-body">
            {activeTab === 'context' ? (
              textEditing.textEditingOpen ? (
                <TextInspectorContent
                  textEditing={textEditing}
                  docWidth={docWidth}
                  docHeight={docHeight}
                  paletteColors={paletteColors}
                  onDone={textEditing.closeTextEditing}
                />
              ) : isSelectionContext ? (
                <SelectionInspectorContent
                  selection={selection}
                  selectionType={selectionType}
                  selectionMode={selectionMode}
                  wandOptions={wandOptions}
                  colorRangeOptions={colorRangeOptions}
                  marchingAntsOpacity={marchingAntsOpacity}
                  polygonPointCount={polygonPointCount}
                  canPasteSelection={canPasteSelection}
                  transformSession={transformSession}
                  floatingPasteSession={floatingPasteSession}
                  keyboardShortcuts={keyboardShortcuts}
                  onChangeType={onChangeSelectionType}
                  onChangeMode={onChangeSelectionMode}
                  onChangeWandOptions={onChangeWandOptions}
                  onChangeColorRangeOptions={onChangeColorRangeOptions}
                  onMorphSelection={onMorphSelection}
                  onChangeAntsOpacity={onChangeAntsOpacity}
                  onCommitPolygon={onCommitPolygon}
                  onCancelPolygon={onCancelPolygon}
                  onEnterTransform={onEnterTransform}
                  onUpdateTransformSession={onUpdateTransformSession}
                  onCommitTransformSession={onCommitTransformSession}
                  onCancelTransformSession={onCancelTransformSession}
                  onUpdateFloatingPasteSession={onUpdateFloatingPasteSession}
                  onCommitFloatingPasteSession={onCommitFloatingPasteSession}
                  onCancelFloatingPasteSession={onCancelFloatingPasteSession}
                  onCopySelection={onCopySelection}
                  onCutSelection={onCutSelection}
                  onPasteSelection={onPasteSelection}
                  onDuplicateSelection={onDuplicateSelection}
                  onClearSelection={onClearSelection}
                  onSelectAll={onSelectAllSelection}
                  onInvert={onInvertSelection}
                  onDeselect={onDeselectSelection}
                  onFlipH={onFlipH}
                  onFlipV={onFlipV}
                  onRotate90={onRotate90}
                />
              ) : (
                <ToolInspectorContent
                  tool={tool}
                  brushSize={brushSize}
                  brushOpacity={brushOpacity}
                  showOpacity={showOpacity}
                  sizeBookmarks={sizeBookmarks}
                  brushMode={brushMode}
                  ditherPattern={ditherPattern}
                  shadingMode={shadingMode}
                  watercolorMode={watercolorMode}
                  sprayMode={sprayMode}
                  sprayIntensity={sprayIntensity}
                  stabilizer={stabilizer}
                  strokeAutoAa={strokeAutoAa}
                  shapeMode={shapeMode}
                  polygonSides={polygonSides}
                  polygonCornerRadius={polygonCornerRadius}
                  shapePerfectRatio={shapePerfectRatio}
                  shapeCenterOrigin={shapeCenterOrigin}
                  perfectAngle={perfectAngle}
                  lineCurveMode={lineCurveMode}
                  liquifyMode={liquifyMode}
                  eyedropperSamplingMode={eyedropperSamplingMode}
                  returnAfterEyedropper={returnAfterEyedropper}
                  pixelPerfect={pixelPerfect}
                  bucketOptions={bucketOptions}
                  layers={layers}
                  activeLayerId={activeLayerId}
                  rotAngleDeg={rotAngleDeg}
                  showMoveQuickActions={false}
                  lightingToolOptions={lightingToolOptions}
                  activeCustomBrushName={activeCustomBrushName}
                  activeCustomObjectName={activeCustomObjectName}
                  toolPresets={toolPresets}
                  documentId={documentId}
                  isToolModified={isToolModified}
                  activeColor={activeColor}
                  recentColors={recentColors}
                  selection={selection}
                  onFocusSelectionTool={onFocusSelectionTool}
                  onChangeBrushSize={onChangeBrushSize}
                  onChangeBrushOpacity={onChangeBrushOpacity}
                  onChangeBrushMode={onChangeBrushMode}
                  onChangeDitherPattern={onChangeDitherPattern}
                  onChangeShadingMode={onChangeShadingMode}
                  onToggleWatercolor={onToggleWatercolor}
                  onTogglePixelPerfect={onTogglePixelPerfect}
                  onChangeSprayMode={onChangeSprayMode}
                  onChangeSprayIntensity={onChangeSprayIntensity}
                  onChangeStabilizer={onChangeStabilizer}
                  onToggleStrokeAutoAa={onToggleStrokeAutoAa}
                  onChangeShapeMode={onChangeShapeMode}
                  onChangePolygonSides={onChangePolygonSides}
                  onChangePolygonCornerRadius={onChangePolygonCornerRadius}
                  onToggleShapePerfectRatio={onToggleShapePerfectRatio}
                  onToggleShapeCenterOrigin={onToggleShapeCenterOrigin}
                  onTogglePerfectAngle={onTogglePerfectAngle}
                  onToggleLineCurveMode={onToggleLineCurveMode}
                  onChangeLiquifyMode={onChangeLiquifyMode}
                  onChangeEyedropperSamplingMode={onChangeEyedropperSamplingMode}
                  onToggleReturnAfterEyedropper={onToggleReturnAfterEyedropper}
                  onUpdateBucketOptions={onUpdateBucketOptions}
                  onChangeRotAngleDeg={onChangeRotAngleDeg}
                  onApplyRotSprite={onApplyRotSprite}
                  onUpdateLightingToolOptions={onUpdateLightingToolOptions}
                  onApplyToolPreset={onApplyToolPreset}
                  onResetActiveTool={onResetActiveTool}
                  onOpenPresetsDialog={onOpenPresetsDialog}
                  onFlipH={onFlipH}
                  onFlipV={onFlipV}
                  onRotate90={onRotate90}
                />
              )
            ) : null}

            {activeTab === 'layer' && activeLayer ? (
              <InspectorSection
                title={t('pro.props.layerSection')}
                badge={activeLayer.kind}
                testId="props-section-layer"
              >
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.layerName')}</span>
                  <input
                    type="text"
                    className="properties-text-input"
                    data-testid="props-layer-name"
                    value={layerNameDraft}
                    onChange={(e) => setLayerNameDraft(e.target.value)}
                    onBlur={() => {
                      const trimmed = layerNameDraft.trim()
                      if (trimmed && trimmed !== activeLayer.name) {
                        onRenameLayer(activeLayer.id, trimmed)
                      } else {
                        setLayerNameDraft(activeLayer.name)
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur()
                      }
                    }}
                  />
                </div>

                <PropertySliderRow
                  label={t('layerProps.opacity')}
                  min={0}
                  max={100}
                  step={1}
                  defaultValue={100}
                  unit="%"
                  value={activeLayer.opacity}
                  testId="props-layer-opacity"
                  onChange={(val) => onChangeLayerOpacity(activeLayer.id, val)}
                />

                <div className="properties-row">
                  <span className="properties-label">{t('layerProps.blendMode')}</span>
                  <select
                    className="properties-select"
                    data-testid="props-layer-blend"
                    value={activeLayer.blend}
                    onChange={(e) =>
                      onChangeLayerBlendMode(activeLayer.id, e.target.value as LayerBlendMode)
                    }
                  >
                    {LAYER_BLEND_MODES.map((m) => (
                      <option key={m} value={m}>
                        {t(`layerBlend.${m}` as MessageId)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="properties-toggle-grid">
                  <button
                    type="button"
                    className={`mini-button ${activeLayer.visible ? 'active' : ''}`}
                    data-testid="props-layer-visible"
                    onClick={() => onToggleLayerVisibility(activeLayer.id)}
                  >
                    <Icon name={activeLayer.visible ? 'eye' : 'eye-off'} />
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${activeLayer.locked ? 'active' : ''}`}
                    data-testid="props-layer-locked"
                    onClick={() => onToggleLayerLocked(activeLayer.id)}
                  >
                    <Icon name={activeLayer.locked ? 'lock' : 'unlock'} />
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${activeLayer.alphaLock ? 'active' : ''}`}
                    data-testid="props-layer-alpha-lock"
                    onClick={() => onToggleLayerAlphaLock(activeLayer.id)}
                  >
                    αLock
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="props-layer-fx"
                    onClick={onOpenEffectsPanel}
                  >
                    FX
                  </button>
                </div>
              </InspectorSection>
            ) : null}

            {activeTab === 'frame' ? (
              <>
                <InspectorSection
                  title={t('pro.props.docAnimSection')}
                  badge={`${docWidth}×${docHeight}`}
                  testId="props-section-doc-anim"
                >
                  <div className="properties-row">
                    <span className="properties-label">{t('pro.props.canvasSize')}</span>
                    <div className="properties-inline-pair">
                      <span className="properties-value-chip tabular">
                        {docWidth}×{docHeight} · {colorMode}
                      </span>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="props-canvas-resize-btn"
                        onClick={onOpenResizeDialog}
                      >
                        {t('pro.props.resizeCanvas')}
                      </button>
                    </div>
                  </div>

                  {activeFrame ? (
                    <div className="properties-row">
                      <span className="properties-label">{t('pro.props.frameDuration')}</span>
                      <NumericInput
                        min={TOOL_PARAM_BOUNDS.frameDurationMs.min}
                        max={TOOL_PARAM_BOUNDS.frameDurationMs.max}
                        step={TOOL_PARAM_BOUNDS.frameDurationMs.step}
                        unit="ms"
                        defaultValue={TOOL_PARAM_BOUNDS.frameDurationMs.defaultValue}
                        data-testid="props-frame-duration"
                        value={activeFrame.durationMs}
                        onCommit={(ms) => onChangeFrameDuration([activeFrame.id], ms)}
                      />
                    </div>
                  ) : null}

                  <div className="properties-row">
                    <span className="properties-label">{t('timeline.onion')}</span>
                    <button
                      type="button"
                      className={`mini-button ${onionSkin.enabled ? 'active' : ''}`}
                      data-testid="props-onion-toggle"
                      onClick={onToggleOnion}
                    >
                      {onionSkin.enabled ? t('panelManager.shown') : t('panelManager.hidden')}
                    </button>
                  </div>
                  {onionSkin.enabled ? (
                    <PropertySliderRow
                      label={t('pro.props.onionOpacity')}
                      min={TOOL_PARAM_BOUNDS.onionOpacity.min}
                      max={TOOL_PARAM_BOUNDS.onionOpacity.max}
                      step={TOOL_PARAM_BOUNDS.onionOpacity.step}
                      defaultValue={TOOL_PARAM_BOUNDS.onionOpacity.defaultValue}
                      unit="%"
                      value={onionSkin.opacity}
                      testId="props-onion-opacity"
                      onChange={(opacity) => onUpdateOnionSkin({ opacity })}
                    />
                  ) : null}
                </InspectorSection>

                {isVolumetric ? (
                  <InspectorSection
                    title={t('pro.props.volSection')}
                    badge={activeVolumetricFaceLabel ?? undefined}
                    testId="props-section-3d"
                  >
                    <div className="properties-toggle-grid">
                      {onSwitch3dView ? (
                        <button
                          type="button"
                          className="mini-button active"
                          onClick={onSwitch3dView}
                        >
                          3D Preview
                        </button>
                      ) : null}
                      {onOpen3dExport ? (
                        <button type="button" className="mini-button" onClick={onOpen3dExport}>
                          Export GLB/OBJ
                        </button>
                      ) : null}
                    </div>
                  </InspectorSection>
                ) : null}
              </>
            ) : null}
          </div>
        </>
      ) : null}
    </aside>
  )
}
