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
import type { TransformSession, FloatingPasteSession } from '../../config/workspaceDefaults'
import { isLightingTool, type LightingToolOptions } from '../../effects/lightingTools'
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
  type SamplingMode,
  type SelectionCombineMode,
  type SelectionShapeType,
  type ShadingMode,
  type ShapeMode,
  type ToolId,
} from '../../model'
import { type LiquifyMode, type TextAlignMode } from '../../pixquareTools'
import {
  ALL_BRUSH_MODES,
  TEXT_FONT_PRESETS,
  TEXT_TOOL_BOUNDS,
  TOOL_PARAM_BOUNDS,
  loadPersistedTextToolConfig,
  savePersistedTextToolConfig,
  toolSupportsOpacity,
  toolUsesBrushSize,
  type EyedropperSamplingMode,
  type PersistedTextToolConfig,
} from '../../tools/toolSystem'
import {
  filterToolPresets,
  type ToolPreset,
} from '../../tools/toolPresets'
import type { WandOptions } from '../SelectionOptionsBar'
import { StudioColorField } from '../StudioColorField'
import {
  DisclosureGroup,
  InspectorSection,
  PropertySliderRow,
  SegmentedControl,
} from './InspectorPrimitives'

const TOOL_LABEL_KEYS: Record<ToolId, MessageId> = {
  move: 'tool.move',
  brush: 'tool.brush',
  eraser: 'tool.eraser',
  line: 'tool.line',
  rect: 'tool.shape',
  selection: 'tool.selection',
  fill: 'tool.fill',
  eyedropper: 'tool.eyedropper',
  liquify: 'tool.liquify',
  pan: 'tool.hand',
  'light-brush': 'tool.lightBrush',
  'light-beam': 'tool.lightBeam',
  'light-streak': 'tool.lightStreak',
  'light-trail': 'tool.lightTrail',
  'neon-pen': 'tool.neonPen',
}

const DITHER_PATTERNS: readonly DitherPattern[] = [
  'bayer-4x4',
  'bayer-2x2',
  'checker-50',
  'diagonal',
  'stripe-h',
  'stripe-v',
  'noise',
]

export interface PropertiesPanelProps {
  readonly open: boolean
  readonly collapsed: boolean
  readonly dockSide: PropertiesDockSide
  readonly dockWidth: number
  readonly isMobile: boolean
  readonly persistedBounds?: FloatingPanelBounds | undefined
  readonly onChangeBounds?: ((bounds: FloatingPanelBounds | null) => void) | undefined
  readonly onClose: () => void
  readonly onToggleCollapsed: () => void
  readonly onChangeDockSide: (side: PropertiesDockSide) => void
  readonly onResizeWidth: (width: number) => void
  readonly onCommitWidth: (width: number) => void
  // Tool & Presets
  readonly tool: ToolId
  readonly brushSize: number
  readonly brushOpacity: number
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
  readonly bucketOptions: BucketOptions
  readonly selectionType: SelectionShapeType
  readonly selectionMode: SelectionCombineMode
  readonly wandOptions: WandOptions
  readonly colorRangeOptions: ColorRangeSelectionOptions
  readonly lightingToolOptions: LightingToolOptions
  readonly activeCustomBrushName?: string | null | undefined
  readonly activeCustomObjectName?: string | null | undefined
  readonly toolPresets: readonly ToolPreset[]
  readonly documentId: string
  readonly isToolModified: boolean
  readonly activeColor: string
  readonly recentColors: readonly string[]
  readonly onChangeBrushSize: Dispatch<SetStateAction<number>>
  readonly onChangeBrushOpacity: Dispatch<SetStateAction<number>>
  readonly onChangeBrushMode: (mode: BrushMode) => void
  readonly onChangeDitherPattern: (pattern: DitherPattern) => void
  readonly onChangeShadingMode: (mode: ShadingMode) => void
  readonly onToggleWatercolor: () => void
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
  readonly onUpdateBucketOptions: Dispatch<SetStateAction<BucketOptions>>
  readonly onChangeSelectionType: (type: SelectionShapeType) => void
  readonly onChangeSelectionMode: (mode: SelectionCombineMode) => void
  readonly onChangeWandOptions: (patch: Partial<WandOptions>) => void
  readonly onChangeColorRangeOptions: (patch: Partial<ColorRangeSelectionOptions>) => void
  readonly onUpdateLightingToolOptions: Dispatch<SetStateAction<LightingToolOptions>>
  readonly onApplyToolPreset: (preset: ToolPreset) => void
  readonly onResetActiveTool: () => void
  readonly onOpenPresetsDialog: () => void
  // Selection & Transform
  readonly selection: EditorSelection | null
  readonly transformSession: TransformSession | null
  readonly floatingPasteSession: FloatingPasteSession | null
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
  readonly onInvertSelection: () => void
  readonly onClearSelection: () => void
  readonly onFlipH: () => void
  readonly onFlipV: () => void
  readonly onRotate90: () => void
  // Active Layer
  readonly activeLayer: LayerNode | undefined
  readonly onRenameLayer: (layerId: Id, nextName: string) => void
  readonly onChangeLayerOpacity: (layerId: Id, opacity: number) => void
  readonly onChangeLayerBlendMode: (layerId: Id, blend: LayerBlendMode) => void
  readonly onToggleLayerVisibility: (layerId: Id) => void
  readonly onToggleLayerLocked: (layerId: Id) => void
  readonly onToggleLayerAlphaLock: (layerId: Id) => void
  readonly onOpenEffectsPanel: () => void
  // Text Config
  readonly textToolConfig?: PersistedTextToolConfig | undefined
  readonly onUpdateTextToolConfig?: ((patch: Partial<PersistedTextToolConfig>) => void) | undefined
  readonly onOpenTextTool: () => void
  // Document & Timeline
  readonly docWidth: number
  readonly docHeight: number
  readonly colorMode: PixelColorMode
  readonly activeFrame: Frame | undefined
  readonly onionSkin: OnionSkinConfig
  readonly animationSpeedMultiplier: number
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
    isMobile,
    persistedBounds,
    onChangeBounds,
    onClose,
    onToggleCollapsed,
    onChangeDockSide,
    onResizeWidth,
    onCommitWidth,
    tool,
    brushSize,
    brushOpacity,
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
    bucketOptions,
    selectionType,
    selectionMode,
    wandOptions,
    colorRangeOptions,
    lightingToolOptions,
    activeCustomBrushName,
    activeCustomObjectName,
    toolPresets,
    documentId,
    isToolModified,
    activeColor,
    recentColors,
    onChangeBrushSize,
    onChangeBrushOpacity,
    onChangeBrushMode,
    onChangeDitherPattern,
    onChangeShadingMode,
    onToggleWatercolor,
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
    onUpdateBucketOptions,
    onChangeSelectionType,
    onChangeSelectionMode,
    onChangeWandOptions,
    onChangeColorRangeOptions,
    onUpdateLightingToolOptions,
    onApplyToolPreset,
    onResetActiveTool,
    onOpenPresetsDialog,
    selection,
    transformSession,
    floatingPasteSession,
    onUpdateTransformSession,
    onCommitTransformSession,
    onCancelTransformSession,
    onUpdateFloatingPasteSession,
    onCommitFloatingPasteSession,
    onCancelFloatingPasteSession,
    onEnterTransform,
    onMorphSelection,
    onInvertSelection,
    onClearSelection,
    onFlipH,
    onFlipV,
    onRotate90,
    activeLayer,
    onRenameLayer,
    onChangeLayerOpacity,
    onChangeLayerBlendMode,
    onToggleLayerVisibility,
    onToggleLayerLocked,
    onToggleLayerAlphaLock,
    onOpenEffectsPanel,
    textToolConfig: externalTextConfig,
    onUpdateTextToolConfig,
    onOpenTextTool,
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
  const [fallbackTextConfig, setFallbackTextConfig] = useState<PersistedTextToolConfig>(() =>
    loadPersistedTextToolConfig(),
  )
  const textConfig = externalTextConfig ?? fallbackTextConfig
  const [textExpanded, setTextExpanded] = useState(false)
  const [docExpanded, setDocExpanded] = useState(true)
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

  const updateTextConfig = (patch: Partial<PersistedTextToolConfig>) => {
    if (onUpdateTextToolConfig !== undefined) {
      onUpdateTextToolConfig(patch)
      return
    }
    setFallbackTextConfig((curr) => {
      const next = { ...curr, ...patch }
      savePersistedTextToolConfig(next)
      return next
    })
  }

  if (!open) return null

  const filteredPresets = filterToolPresets(toolPresets, {
    toolFilter: tool,
    documentId,
  })
  const toolLabel = t(TOOL_LABEL_KEYS[tool])
  const usesPolygonSides = shapeMode === 'polygon-outline' || shapeMode === 'polygon-filled'
  const usesRoundedCorner = shapeMode === 'rect-outline' || shapeMode === 'rect-filled'
  const activeTransform =
    transformSession !== null
      ? transformSession
      : floatingPasteSession?.transformActive
        ? floatingPasteSession
        : null

  const floatingStyle: CSSProperties =
    !isMobile && dockSide === 'floating'
      ? {
          width: `${dockWidth}px`,
          ...(floatingPos !== null
            ? { left: `${floatingPos.x}px`, top: `${floatingPos.y}px`, right: 'auto' }
            : {}),
        }
      : !isMobile
        ? { width: `${dockWidth}px` }
        : {}

  const panelClassName = [
    'properties-panel bevel-panel',
    isMobile ? 'properties-mobile-sheet' : `properties-dock-${dockSide}`,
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
      {!isMobile && dockSide !== 'floating' ? (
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
        className={`dock-head ${dockSide === 'floating' && !isMobile ? 'draggable-head' : ''}`}
        onPointerDown={(e) => {
          if (isMobile || dockSide !== 'floating') return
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
        <Icon name={dockSide === 'floating' && !isMobile ? 'grip' : 'sliders'} />
        <span className="dock-head-title">{t('pro.props.panelTitle')}</span>
        <div className="head-actions">
          {!isMobile ? (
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
          ) : null}
          {!isMobile ? (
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
          ) : null}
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
        <div className="properties-panel-body">
          {/* 1. Active Tool & Presets */}
          <InspectorSection
            title={t('pro.props.toolSection')}
            badge={toolLabel}
            testId="props-section-tool"
            headerAction={
              <button
                type="button"
                className="mini-button"
                data-testid="props-reset-tool-btn"
                disabled={!isToolModified}
                title={t('pro.rail.resetTool')}
                aria-label={t('pro.rail.resetTool')}
                onClick={onResetActiveTool}
              >
                <Icon name="undo" />
              </button>
            }
          >
            <div className="properties-row">
              <span className="properties-label">{t('pro.presets.quickTitle')}</span>
              <div className="properties-inline-pair">
                <select
                  className="properties-select"
                  data-testid="props-tool-preset-select"
                  aria-label={t('pro.presets.quickTitle')}
                  value=""
                  onChange={(e) => {
                    const preset = filteredPresets.find((p) => p.id === e.target.value)
                    if (preset) onApplyToolPreset(preset)
                  }}
                >
                  <option value="" disabled>
                    {filteredPresets.length > 0
                      ? t('pro.presets.selectPlaceholder')
                      : t('pro.presets.noneForTool')}
                  </option>
                  {filteredPresets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="props-open-presets-btn"
                  title={t('pro.presets.manage')}
                  aria-label={t('pro.presets.manage')}
                  onClick={onOpenPresetsDialog}
                >
                  <Icon name="board" />
                </button>
              </div>
            </div>

            {activeCustomBrushName || activeCustomObjectName ? (
              <div className="properties-row">
                <span className="properties-label">{t('pro.props.activeBrushOrObject')}</span>
                <button
                  type="button"
                  className="mini-button active"
                  onClick={onOpenPresetsDialog}
                >
                  {activeCustomObjectName ?? activeCustomBrushName}
                </button>
              </div>
            ) : null}

            {toolUsesBrushSize(tool) ? (
              <PropertySliderRow
                label={t('rail.brushSize')}
                min={TOOL_PARAM_BOUNDS.brushSize.min}
                max={TOOL_PARAM_BOUNDS.brushSize.max}
                step={1}
                defaultValue={TOOL_PARAM_BOUNDS.brushSize.defaultValue}
                unit="px"
                value={brushSize}
                testId="props-brush-size"
                onChange={(v) => onChangeBrushSize(v)}
              />
            ) : null}

            {toolSupportsOpacity(tool) ? (
              <PropertySliderRow
                label={t('rail.brushOpacity')}
                min={TOOL_PARAM_BOUNDS.brushOpacity.min}
                max={TOOL_PARAM_BOUNDS.brushOpacity.max}
                step={1}
                defaultValue={TOOL_PARAM_BOUNDS.brushOpacity.defaultValue}
                unit="%"
                value={brushOpacity}
                testId="props-brush-opacity"
                onChange={(v) => onChangeBrushOpacity(v)}
              />
            ) : null}

            {(tool === 'brush' || tool === 'eraser') ? (
              <>
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.brushMode')}</span>
                  <select
                    className="properties-select"
                    aria-label={t('pro.props.brushMode')}
                    data-testid="props-brush-mode"
                    value={brushMode}
                    onChange={(e) => onChangeBrushMode(e.target.value as BrushMode)}
                  >
                    {(tool === 'brush'
                      ? ALL_BRUSH_MODES
                      : (['square', 'round', 'spray', 'spray-opacity'] as const)
                    ).map((modeId) => (
                      <option key={modeId} value={modeId}>
                        {modeId}
                      </option>
                    ))}
                  </select>
                </div>
                {tool === 'brush' && brushMode === 'dither' ? (
                  <div className="properties-row">
                    <span className="properties-label">{t('pro.props.ditherPattern')}</span>
                    <select
                      className="properties-select"
                      data-testid="props-dither-pattern"
                      value={ditherPattern}
                      onChange={(e) => onChangeDitherPattern(e.target.value as DitherPattern)}
                    >
                      {DITHER_PATTERNS.map((pat) => (
                        <option key={pat} value={pat}>
                          {pat}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {(brushMode === 'spray' || brushMode === 'spray-opacity') ? (
                  <>
                    <div className="properties-row">
                      <span className="properties-label">{t('pro.props.sprayMode')}</span>
                      <SegmentedControl<'size' | 'opacity'>
                        ariaLabel={t('pro.props.sprayMode')}
                        value={brushMode === 'spray-opacity' ? 'opacity' : sprayMode}
                        options={[
                          { id: 'size', label: 'Size' },
                          { id: 'opacity', label: 'Opacity' },
                        ]}
                        onChange={(nextMode) => {
                          onChangeSprayMode(nextMode)
                          onChangeBrushMode(nextMode === 'opacity' ? 'spray-opacity' : 'spray')
                        }}
                      />
                    </div>
                    <PropertySliderRow
                      label={t('pro.props.sprayIntensity')}
                      min={TOOL_PARAM_BOUNDS.sprayIntensity.min}
                      max={TOOL_PARAM_BOUNDS.sprayIntensity.max}
                      step={TOOL_PARAM_BOUNDS.sprayIntensity.step}
                      defaultValue={TOOL_PARAM_BOUNDS.sprayIntensity.defaultValue}
                      unit="%"
                      value={sprayIntensity}
                      testId="props-spray-intensity"
                      onChange={onChangeSprayIntensity}
                    />
                  </>
                ) : null}
                {tool === 'brush' ? (
                  <div className="properties-row">
                    <span className="properties-label">{t('pro.props.shading')}</span>
                    <SegmentedControl<ShadingMode>
                      ariaLabel={t('pro.props.shading')}
                      value={shadingMode}
                      options={[
                        { id: 'off', label: 'Off' },
                        { id: 'lighten', label: '+' },
                        { id: 'darken', label: '−' },
                      ]}
                      onChange={onChangeShadingMode}
                    />
                  </div>
                ) : null}
                <PropertySliderRow
                  label={t('ctxRail.extra.stabilizerTitle', { amount: `${stabilizer}%` })}
                  min={TOOL_PARAM_BOUNDS.stabilizer.min}
                  max={TOOL_PARAM_BOUNDS.stabilizer.max}
                  step={TOOL_PARAM_BOUNDS.stabilizer.step}
                  defaultValue={TOOL_PARAM_BOUNDS.stabilizer.defaultValue}
                  unit="%"
                  value={stabilizer}
                  testId="props-stabilizer"
                  onChange={onChangeStabilizer}
                />
                {tool === 'brush' ? (
                  <div className="properties-toggle-grid">
                    <button
                      type="button"
                      className={`mini-button ${watercolorMode ? 'active' : ''}`}
                      onClick={onToggleWatercolor}
                    >
                      {t('pro.props.watercolor')}
                    </button>
                    <button
                      type="button"
                      className={`mini-button ${strokeAutoAa ? 'active' : ''}`}
                      onClick={onToggleStrokeAutoAa}
                    >
                      {t('pro.props.autoAa')}
                    </button>
                  </div>
                ) : null}
              </>
            ) : null}

            {tool === 'line' ? (
              <>
                <PropertySliderRow
                  label={t('ctxRail.extra.stabilizerTitle', { amount: `${stabilizer}%` })}
                  min={TOOL_PARAM_BOUNDS.stabilizer.min}
                  max={TOOL_PARAM_BOUNDS.stabilizer.max}
                  step={TOOL_PARAM_BOUNDS.stabilizer.step}
                  defaultValue={TOOL_PARAM_BOUNDS.stabilizer.defaultValue}
                  unit="%"
                  value={stabilizer}
                  testId="props-line-stabilizer"
                  onChange={onChangeStabilizer}
                />
                <div className="properties-toggle-grid">
                  <button
                    type="button"
                    className={`mini-button ${perfectAngle ? 'active' : ''}`}
                    onClick={onTogglePerfectAngle}
                  >
                    {t('pro.props.perfectAngle')}
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${lineCurveMode ? 'active' : ''}`}
                    onClick={onToggleLineCurveMode}
                  >
                    {t('pro.props.bezierCurve')}
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${strokeAutoAa ? 'active' : ''}`}
                    onClick={onToggleStrokeAutoAa}
                  >
                    {t('pro.props.autoAa')}
                  </button>
                </div>
              </>
            ) : null}

            {tool === 'rect' ? (
              <>
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.shapeMode')}</span>
                  <select
                    className="properties-select"
                    data-testid="props-shape-mode"
                    value={shapeMode}
                    onChange={(e) => onChangeShapeMode(e.target.value as ShapeMode)}
                  >
                    <option value="rect-outline">{`${t('ctxRail.shape.square')} (${t('ctxRail.shapeMode.outline')})`}</option>
                    <option value="rect-filled">{`${t('ctxRail.shape.square')} (${t('ctxRail.shapeMode.filled')})`}</option>
                    <option value="ellipse-outline">{`${t('ctxRail.shape.circle')} (${t('ctxRail.shapeMode.outline')})`}</option>
                    <option value="ellipse-filled">{`${t('ctxRail.shape.circle')} (${t('ctxRail.shapeMode.filled')})`}</option>
                    <option value="polygon-outline">{`${t('ctxRail.shape.poly')} (${t('ctxRail.shapeMode.outline')})`}</option>
                    <option value="polygon-filled">{`${t('ctxRail.shape.poly')} (${t('ctxRail.shapeMode.filled')})`}</option>
                  </select>
                </div>
                {usesPolygonSides ? (
                  <PropertySliderRow
                    label={t('pro.rail.polygonSides')}
                    min={TOOL_PARAM_BOUNDS.polygonSides.min}
                    max={TOOL_PARAM_BOUNDS.polygonSides.max}
                    step={1}
                    defaultValue={TOOL_PARAM_BOUNDS.polygonSides.defaultValue}
                    value={polygonSides}
                    testId="props-poly-sides"
                    onChange={onChangePolygonSides}
                  />
                ) : null}
                {usesRoundedCorner ? (
                  <PropertySliderRow
                    label={t('ctxRail.extra.polygonRadiusAria')}
                    min={TOOL_PARAM_BOUNDS.polygonCornerRadius.min}
                    max={TOOL_PARAM_BOUNDS.polygonCornerRadius.max}
                    step={1}
                    defaultValue={TOOL_PARAM_BOUNDS.polygonCornerRadius.defaultValue}
                    unit="px"
                    value={polygonCornerRadius}
                    testId="props-corner-radius"
                    onChange={onChangePolygonCornerRadius}
                  />
                ) : null}
                <div className="properties-toggle-grid">
                  <button
                    type="button"
                    className={`mini-button ${shapePerfectRatio ? 'active' : ''}`}
                    onClick={onToggleShapePerfectRatio}
                  >
                    1:1
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${shapeCenterOrigin ? 'active' : ''}`}
                    onClick={onToggleShapeCenterOrigin}
                  >
                    {t('pro.props.fromCenter')}
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${strokeAutoAa ? 'active' : ''}`}
                    onClick={onToggleStrokeAutoAa}
                  >
                    AA
                  </button>
                </div>
              </>
            ) : null}

            {tool === 'fill' ? (
              <>
                <PropertySliderRow
                  label={t('pro.props.tolerance')}
                  min={TOOL_PARAM_BOUNDS.tolerance.min}
                  max={TOOL_PARAM_BOUNDS.tolerance.max}
                  step={1}
                  defaultValue={TOOL_PARAM_BOUNDS.tolerance.defaultValue}
                  value={bucketOptions.tolerance}
                  testId="props-fill-tolerance"
                  onChange={(tol) => onUpdateBucketOptions((b) => ({ ...b, tolerance: tol }))}
                />
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.fillMode')}</span>
                  <select
                    className="properties-select"
                    value={bucketOptions.fillMode}
                    onChange={(e) =>
                      onUpdateBucketOptions((b) => ({
                        ...b,
                        fillMode: e.target.value as BucketOptions['fillMode'],
                      }))
                    }
                  >
                    <option value="solid">Solid</option>
                    <option value="linear-gradient">Linear</option>
                    <option value="radial-gradient">Radial</option>
                  </select>
                </div>
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.sampling')}</span>
                  <select
                    className="properties-select"
                    value={bucketOptions.samplingMode}
                    onChange={(e) =>
                      onUpdateBucketOptions((b) => ({
                        ...b,
                        samplingMode: e.target.value as SamplingMode,
                      }))
                    }
                  >
                    <option value="current-layer">Current Layer</option>
                    <option value="all-layers">All Layers</option>
                    <option value="specific-layer">Specific Layer</option>
                  </select>
                </div>
                <div className="properties-toggle-grid">
                  <button
                    type="button"
                    className={`mini-button ${bucketOptions.contiguous ? 'active' : ''}`}
                    onClick={() =>
                      onUpdateBucketOptions((b) => ({ ...b, contiguous: !b.contiguous }))
                    }
                  >
                    {t('pro.props.contiguous')}
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${bucketOptions.diagonal ? 'active' : ''}`}
                    onClick={() => onUpdateBucketOptions((b) => ({ ...b, diagonal: !b.diagonal }))}
                  >
                    8-Way
                  </button>
                </div>
              </>
            ) : null}

            {tool === 'selection' ? (
              <>
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.selectionShape')}</span>
                  <select
                    className="properties-select"
                    data-testid="props-selection-type"
                    value={selectionType}
                    onChange={(e) => onChangeSelectionType(e.target.value as SelectionShapeType)}
                  >
                    <option value="box">{t('selBar.extra.box')}</option>
                    <option value="ellipse">{t('selectionBar.type.ellipse')}</option>
                    <option value="lasso">{t('selectionBar.type.lasso')}</option>
                    <option value="polygon">{t('selectionBar.type.polygon')}</option>
                    <option value="wand">{t('selBar.extra.wand')}</option>
                    <option value="color-range">{t('selBar.type.colorRange')}</option>
                  </select>
                </div>
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.selectionCombine')}</span>
                  <SegmentedControl<SelectionCombineMode>
                    ariaLabel={t('pro.props.selectionCombine')}
                    value={selectionMode}
                    options={[
                      { id: 'replace', label: 'New' },
                      { id: 'add', label: '+Add' },
                      { id: 'subtract', label: '−Sub' },
                      { id: 'intersect', label: '∩Int' },
                    ]}
                    onChange={onChangeSelectionMode}
                  />
                </div>
                {selectionType === 'wand' ? (
                  <PropertySliderRow
                    label={t('pro.props.tolerance')}
                    min={TOOL_PARAM_BOUNDS.tolerance.min}
                    max={TOOL_PARAM_BOUNDS.tolerance.max}
                    step={1}
                    defaultValue={TOOL_PARAM_BOUNDS.tolerance.defaultValue}
                    value={wandOptions.tolerance}
                    testId="props-wand-tolerance"
                    onChange={(tolerance) => onChangeWandOptions({ tolerance })}
                  />
                ) : null}
                {selectionType === 'color-range' ? (
                  <PropertySliderRow
                    label={t('pro.props.tolerance')}
                    min={TOOL_PARAM_BOUNDS.colorRangeTolerance.min}
                    max={TOOL_PARAM_BOUNDS.colorRangeTolerance.max}
                    step={1}
                    defaultValue={TOOL_PARAM_BOUNDS.colorRangeTolerance.defaultValue}
                    value={colorRangeOptions.tolerance}
                    testId="props-crange-tolerance"
                    onChange={(tolerance) => onChangeColorRangeOptions({ tolerance })}
                  />
                ) : null}
              </>
            ) : null}

            {tool === 'eyedropper' ? (
              <div className="properties-row">
                <span className="properties-label">{t('pro.props.sampling')}</span>
                <SegmentedControl<EyedropperSamplingMode>
                  ariaLabel={t('pro.props.sampling')}
                  value={eyedropperSamplingMode}
                  options={[
                    { id: 'composite', label: 'Merged' },
                    { id: 'current-layer', label: 'Layer' },
                  ]}
                  onChange={onChangeEyedropperSamplingMode}
                />
              </div>
            ) : null}

            {tool === 'liquify' ? (
              <div className="properties-row">
                <span className="properties-label">{t('pro.props.liquifyMode')}</span>
                <select
                  className="properties-select"
                  data-testid="props-liquify-mode"
                  value={liquifyMode}
                  onChange={(e) => onChangeLiquifyMode(e.target.value as LiquifyMode)}
                >
                  <option value="push">{t('ctxRail.liquify.push')}</option>
                  <option value="expand">{t('ctxRail.liquify.expand')}</option>
                  <option value="shrink">{t('ctxRail.liquify.shrink')}</option>
                </select>
              </div>
            ) : null}

            {isLightingTool(tool) ? (
              <>
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.lightMode')}</span>
                  <SegmentedControl<'smooth' | 'pixelated'>
                    ariaLabel={t('pro.props.lightMode')}
                    value={lightingToolOptions.lightingMode}
                    options={[
                      { id: 'pixelated', label: t('lightingTool.modePixelated') },
                      { id: 'smooth', label: t('lightingTool.modeSmooth') },
                    ]}
                    onChange={(lightingMode) =>
                      onUpdateLightingToolOptions((prev) => ({ ...prev, lightingMode }))
                    }
                  />
                </div>
                <PropertySliderRow
                  label={t('pro.props.lightIntensity')}
                  min={TOOL_PARAM_BOUNDS.lightingIntensity.min}
                  max={TOOL_PARAM_BOUNDS.lightingIntensity.max}
                  step={TOOL_PARAM_BOUNDS.lightingIntensity.step}
                  defaultValue={TOOL_PARAM_BOUNDS.lightingIntensity.defaultValue}
                  unit="%"
                  value={lightingToolOptions.intensity}
                  testId="props-light-intensity"
                  onChange={(intensity) =>
                    onUpdateLightingToolOptions((prev) => ({ ...prev, intensity }))
                  }
                />
                <PropertySliderRow
                  label={t('pro.props.lightRadius')}
                  min={TOOL_PARAM_BOUNDS.lightingGlowRadius.min}
                  max={TOOL_PARAM_BOUNDS.lightingGlowRadius.max}
                  step={TOOL_PARAM_BOUNDS.lightingGlowRadius.step}
                  defaultValue={TOOL_PARAM_BOUNDS.lightingGlowRadius.defaultValue}
                  unit="px"
                  value={lightingToolOptions.glowRadius}
                  testId="props-light-radius"
                  onChange={(glowRadius) =>
                    onUpdateLightingToolOptions((prev) => ({ ...prev, glowRadius }))
                  }
                />
                <div className="properties-row">
                  <span className="properties-label">{t('pro.props.glowColor')}</span>
                  <StudioColorField
                    label={t('pro.props.glowColor')}
                    value={lightingToolOptions.glowColor ?? activeColor}
                    recentColors={recentColors}
                    onChange={(glowColor) =>
                      onUpdateLightingToolOptions((prev) => ({ ...prev, glowColor }))
                    }
                  />
                </div>
              </>
            ) : null}
          </InspectorSection>

          {/* 2. Selection & Live Transform */}
          {selection !== null || activeTransform !== null || floatingPasteSession !== null ? (
            <InspectorSection
              title={t('pro.props.selectionSection')}
              badge={
                selection
                  ? `${selection.rect.width}×${selection.rect.height}`
                  : activeTransform
                    ? 'Transform'
                    : undefined
              }
              testId="props-section-selection"
            >
              {selection ? (
                <>
                  <div className="properties-bounds-readout tabular">
                    X {selection.rect.x} · Y {selection.rect.y} · W {selection.rect.width} · H{' '}
                    {selection.rect.height}
                  </div>
                  <div className="properties-toggle-grid">
                    <button
                      type="button"
                      className="mini-button"
                      onClick={() => onMorphSelection(1)}
                    >
                      +1px
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      onClick={() => onMorphSelection(-1)}
                    >
                      −1px
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      onClick={onInvertSelection}
                    >
                      {t('ctx.invertSelection')}
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      onClick={onClearSelection}
                    >
                      {t('shortcuts.action.edit-deselect')}
                    </button>
                  </div>
                </>
              ) : null}

              {activeTransform !== null ? (
                <div className="properties-transform-grid">
                  <label className="properties-num-cell">
                    <span>dX</span>
                    <NumericInput
                      min={-1024}
                      max={1024}
                      unit="px"
                      defaultValue={0}
                      commitOnValidChange
                      value={Math.round(activeTransform.dx)}
                      onCommit={(dx) => {
                        if (transformSession !== null) {
                          onUpdateTransformSession((c) => ({ ...c, dx }))
                        } else if (floatingPasteSession !== null) {
                          onUpdateFloatingPasteSession((c) => ({ ...c, dx }))
                        }
                      }}
                    />
                  </label>
                  <label className="properties-num-cell">
                    <span>dY</span>
                    <NumericInput
                      min={-1024}
                      max={1024}
                      unit="px"
                      defaultValue={0}
                      commitOnValidChange
                      value={Math.round(activeTransform.dy)}
                      onCommit={(dy) => {
                        if (transformSession !== null) {
                          onUpdateTransformSession((c) => ({ ...c, dy }))
                        } else if (floatingPasteSession !== null) {
                          onUpdateFloatingPasteSession((c) => ({ ...c, dy }))
                        }
                      }}
                    />
                  </label>
                  <label className="properties-num-cell">
                    <span>Scale X</span>
                    <NumericInput
                      min={5}
                      max={800}
                      unit="%"
                      defaultValue={100}
                      commitOnValidChange
                      value={Math.round(activeTransform.scaleX * 100)}
                      onCommit={(pct) => {
                        const scaleX = pct / 100
                        if (transformSession !== null) {
                          onUpdateTransformSession((c) => ({ ...c, scaleX }))
                        } else if (floatingPasteSession !== null) {
                          onUpdateFloatingPasteSession((c) => ({ ...c, scaleX }))
                        }
                      }}
                    />
                  </label>
                  <label className="properties-num-cell">
                    <span>Scale Y</span>
                    <NumericInput
                      min={5}
                      max={800}
                      unit="%"
                      defaultValue={100}
                      commitOnValidChange
                      value={Math.round(activeTransform.scaleY * 100)}
                      onCommit={(pct) => {
                        const scaleY = pct / 100
                        if (transformSession !== null) {
                          onUpdateTransformSession((c) => ({ ...c, scaleY }))
                        } else if (floatingPasteSession !== null) {
                          onUpdateFloatingPasteSession((c) => ({ ...c, scaleY }))
                        }
                      }}
                    />
                  </label>
                  <label className="properties-num-cell">
                    <span>Rot</span>
                    <NumericInput
                      min={-360}
                      max={360}
                      unit="°"
                      defaultValue={0}
                      commitOnValidChange
                      value={Math.round(activeTransform.rotationDeg)}
                      onCommit={(rotationDeg) => {
                        if (transformSession !== null) {
                          onUpdateTransformSession((c) => ({ ...c, rotationDeg }))
                        } else if (floatingPasteSession !== null) {
                          onUpdateFloatingPasteSession((c) => ({ ...c, rotationDeg }))
                        }
                      }}
                    />
                  </label>
                </div>
              ) : null}

              <div className="properties-toggle-grid">
                <button type="button" className="mini-button" onClick={onFlipH}>
                  Flip H
                </button>
                <button type="button" className="mini-button" onClick={onFlipV}>
                  Flip V
                </button>
                <button type="button" className="mini-button" onClick={onRotate90}>
                  90°
                </button>
                {activeTransform === null ? (
                  <button
                    type="button"
                    className="mini-button active"
                    onClick={onEnterTransform}
                  >
                    {t('pro.props.transformBtn')}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="mini-button active"
                      onClick={() =>
                        transformSession !== null
                          ? onCommitTransformSession()
                          : onCommitFloatingPasteSession()
                      }
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      onClick={() =>
                        transformSession !== null
                          ? onCancelTransformSession()
                          : onCancelFloatingPasteSession()
                      }
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </InspectorSection>
          ) : null}

          {/* 3. Active Layer */}
          {activeLayer ? (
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

          {/* 4. Text & Typography (synced with PersistedTextToolConfig) */}
          <DisclosureGroup
            label={t('pro.props.textSection')}
            expanded={textExpanded}
            toggleTestId="props-toggle-text"
            panelTestId="props-section-text"
            onToggle={() => setTextExpanded((v) => !v)}
          >
            <div className="properties-row">
              <span className="properties-label">{t('pro.props.textFont')}</span>
              <select
                className="properties-select"
                value={textConfig.fontFamily}
                onChange={(e) => updateTextConfig({ fontFamily: e.target.value })}
              >
                {TEXT_FONT_PRESETS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <PropertySliderRow
              label={t('pro.props.textSize')}
              min={TEXT_TOOL_BOUNDS.fontSize.min}
              max={TEXT_TOOL_BOUNDS.fontSize.max}
              step={1}
              defaultValue={TEXT_TOOL_BOUNDS.fontSize.defaultValue}
              unit="px"
              value={textConfig.fontSize}
              testId="props-text-size"
              onChange={(fontSize) => updateTextConfig({ fontSize })}
            />
            <div className="properties-row">
              <span className="properties-label">{t('pro.props.textAlign')}</span>
              <SegmentedControl<TextAlignMode>
                ariaLabel={t('pro.props.textAlign')}
                value={textConfig.align}
                options={[
                  { id: 'left', label: 'L' },
                  { id: 'center', label: 'C' },
                  { id: 'right', label: 'R' },
                ]}
                onChange={(align) => updateTextConfig({ align })}
              />
            </div>
            <div className="properties-toggle-grid">
              <button
                type="button"
                className={`mini-button ${textConfig.antiAlias ? 'active' : ''}`}
                onClick={() => updateTextConfig({ antiAlias: !textConfig.antiAlias })}
              >
                AA
              </button>
              <button
                type="button"
                className="mini-button active"
                data-testid="props-open-text-tool"
                onClick={onOpenTextTool}
              >
                {t('pro.props.openTextTool')}
              </button>
            </div>
          </DisclosureGroup>

          {/* 5. Document & Timeline */}
          <DisclosureGroup
            label={t('pro.props.docAnimSection')}
            expanded={docExpanded}
            toggleTestId="props-toggle-doc-anim"
            panelTestId="props-section-doc-anim"
            onToggle={() => setDocExpanded((v) => !v)}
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
          </DisclosureGroup>

          {/* 6. 3D / Volumetric */}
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
        </div>
      ) : null}
    </aside>
  )
}
