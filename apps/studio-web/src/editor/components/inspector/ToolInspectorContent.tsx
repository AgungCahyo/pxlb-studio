import type { Dispatch, SetStateAction } from 'react'
import type { EffectFalloff, Id } from '@pxlb/document'
import {
  isLightingTool,
  type LightingToolBlend,
  type LightingToolOptions,
} from '../../effects/lightingTools'
import { Icon } from '../../icons'
import type { MessageId } from '../../locale'
import { useStudioText } from '../../localeContext'
import type {
  BrushMode,
  BucketOptions,
  DitherPattern,
  EditorSelection,
  SamplingMode,
  ShadingMode,
  ShapeMode,
  ToolId,
} from '../../model'
import type { LiquifyMode } from '../../pixquareTools'
import { filterToolPresets, type ToolPreset } from '../../tools/toolPresets'
import {
  ALL_BRUSH_MODES,
  TOOL_PARAM_BOUNDS,
  toolSupportsOpacity,
  toolUsesBrushSize,
  type EyedropperSamplingMode,
} from '../../tools/toolSystem'
import { StudioColorField } from '../StudioColorField'
import {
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

export interface ToolInspectorContentProps {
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
  readonly showMoveQuickActions?: boolean | undefined
  readonly lightingToolOptions: LightingToolOptions
  readonly activeCustomBrushName?: string | null | undefined
  readonly activeCustomObjectName?: string | null | undefined
  readonly toolPresets: readonly ToolPreset[]
  readonly documentId: string
  readonly isToolModified: boolean
  readonly activeColor: string
  readonly recentColors: readonly string[]
  readonly selection?: EditorSelection | null | undefined
  readonly onFocusSelectionTool?: (() => void) | undefined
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
  readonly onFlipH?: (() => void) | undefined
  readonly onFlipV?: (() => void) | undefined
  readonly onRotate90?: (() => void) | undefined
}

export function ToolInspectorContent({
  tool,
  brushSize,
  brushOpacity,
  showOpacity = true,
  sizeBookmarks = [1, 2, 4, 8, 16],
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
  returnAfterEyedropper = false,
  pixelPerfect = false,
  bucketOptions,
  layers,
  activeLayerId,
  rotAngleDeg = TOOL_PARAM_BOUNDS.rotSpriteAngle.defaultValue,
  showMoveQuickActions = false,
  lightingToolOptions,
  activeCustomBrushName,
  activeCustomObjectName,
  toolPresets,
  documentId,
  isToolModified,
  activeColor,
  recentColors,
  selection = null,
  onFocusSelectionTool,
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
  onFlipH,
  onFlipV,
  onRotate90,
}: ToolInspectorContentProps) {
  const t = useStudioText()

  const filteredPresets = filterToolPresets(toolPresets, {
    toolFilter: tool,
    documentId,
  })
  const toolLabel = t(TOOL_LABEL_KEYS[tool])
  const usesPolygonSides = shapeMode === 'polygon-outline' || shapeMode === 'polygon-filled'
  const usesRoundedCorner =
    shapeMode === 'rect-outline' ||
    shapeMode === 'rect-filled' ||
    shapeMode === 'polygon-outline' ||
    shapeMode === 'polygon-filled'
  const presetSizes = Array.from(new Set([1, 2, 4, 8, 16, ...sizeBookmarks]))
    .filter((v) => v >= TOOL_PARAM_BOUNDS.brushSize.min && v <= TOOL_PARAM_BOUNDS.brushSize.max)
    .sort((a, b) => a - b)

  return (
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
        <>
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
          <div className="properties-size-chips" role="group" aria-label={t('rail.brushSize')}>
            {presetSizes.map((sz) => (
              <button
                key={sz}
                type="button"
                className={`mini-button tabular ${brushSize === sz ? 'active' : ''}`}
                data-testid={`props-size-chip-${sz}`}
                onClick={() => onChangeBrushSize(sz)}
              >
                {sz}px
              </button>
            ))}
          </div>
        </>
      ) : null}

      {showOpacity && toolSupportsOpacity(tool) ? (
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

      {tool === 'brush' || tool === 'eraser' ? (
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
          {brushMode === 'spray' || brushMode === 'spray-opacity' ? (
            <>
              <div className="properties-row">
                <span className="properties-label">{t('pro.props.sprayMode')}</span>
                <SegmentedControl<'size' | 'opacity'>
                  ariaLabel={t('pro.props.sprayMode')}
                  testId="props-spray-mode"
                  value={brushMode === 'spray-opacity' ? 'opacity' : sprayMode}
                  options={[
                    { id: 'size', label: 'Size', testId: 'props-spray-mode-size' },
                    { id: 'opacity', label: 'Opacity', testId: 'props-spray-mode-opacity' },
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
                testId="props-shading"
                value={shadingMode}
                options={[
                  { id: 'off', label: 'Off', testId: 'props-shading-off' },
                  { id: 'lighten', label: '+', testId: 'props-shading-lighten' },
                  { id: 'darken', label: '−', testId: 'props-shading-darken' },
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
              {onTogglePixelPerfect ? (
                <button
                  type="button"
                  className={`mini-button ${pixelPerfect ? 'active' : ''}`}
                  data-testid="props-pixel-perfect"
                  aria-pressed={pixelPerfect}
                  onClick={onTogglePixelPerfect}
                >
                  {t('ctxRail.pixelPerfect')}
                </button>
              ) : null}
              <button
                type="button"
                className={`mini-button ${watercolorMode ? 'active' : ''}`}
                data-testid="props-watercolor"
                aria-pressed={watercolorMode}
                onClick={onToggleWatercolor}
              >
                {t('pro.props.watercolor')}
              </button>
              <button
                type="button"
                className={`mini-button ${strokeAutoAa ? 'active' : ''}`}
                data-testid="props-auto-aa"
                aria-pressed={strokeAutoAa}
                onClick={onToggleStrokeAutoAa}
              >
                {t('pro.props.autoAa')}
              </button>
            </div>
          ) : onTogglePixelPerfect ? (
            <div className="properties-toggle-grid">
              <button
                type="button"
                className={`mini-button ${pixelPerfect ? 'active' : ''}`}
                data-testid="props-pixel-perfect"
                aria-pressed={pixelPerfect}
                onClick={onTogglePixelPerfect}
              >
                {t('ctxRail.pixelPerfect')}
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
              data-testid="props-perfect-angle"
              aria-pressed={perfectAngle}
              onClick={onTogglePerfectAngle}
            >
              {t('pro.props.perfectAngle')}
            </button>
            <button
              type="button"
              className={`mini-button ${lineCurveMode ? 'active' : ''}`}
              data-testid="props-bezier-curve"
              aria-pressed={lineCurveMode}
              onClick={onToggleLineCurveMode}
            >
              {t('pro.props.bezierCurve')}
            </button>
            <button
              type="button"
              className={`mini-button ${strokeAutoAa ? 'active' : ''}`}
              data-testid="props-auto-aa"
              aria-pressed={strokeAutoAa}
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
              data-testid="props-shape-1-1"
              aria-pressed={shapePerfectRatio}
              onClick={onToggleShapePerfectRatio}
            >
              1:1
            </button>
            <button
              type="button"
              className={`mini-button ${shapeCenterOrigin ? 'active' : ''}`}
              data-testid="props-shape-center"
              aria-pressed={shapeCenterOrigin}
              onClick={onToggleShapeCenterOrigin}
            >
              {t('pro.props.fromCenter')}
            </button>
            <button
              type="button"
              className={`mini-button ${strokeAutoAa ? 'active' : ''}`}
              data-testid="props-auto-aa"
              aria-pressed={strokeAutoAa}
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
              data-testid="props-fill-mode"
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
          {bucketOptions.fillMode !== 'solid' ? (
            <div className="properties-row">
              <span className="properties-label">{t('pro.props.ditherPattern')}</span>
              <select
                className="properties-select"
                data-testid="props-fill-dither"
                value={bucketOptions.ditherPattern}
                onChange={(e) =>
                  onUpdateBucketOptions((b) => ({
                    ...b,
                    ditherPattern: e.target.value as BucketOptions['ditherPattern'],
                  }))
                }
              >
                <option value="none">None</option>
                {DITHER_PATTERNS.map((pat) => (
                  <option key={pat} value={pat}>
                    {pat}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="properties-row">
            <span className="properties-label">{t('pro.props.sampling')}</span>
            <select
              className="properties-select"
              data-testid="props-fill-sampling"
              value={bucketOptions.samplingMode}
              onChange={(e) => {
                const nextSampling = e.target.value as SamplingMode
                onUpdateBucketOptions((b) => {
                  const fallbackLayerId =
                    nextSampling === 'specific-layer'
                      ? (b.samplingLayerId ?? activeLayerId ?? layers?.[0]?.id)
                      : b.samplingLayerId
                  return {
                    ...b,
                    samplingMode: nextSampling,
                    ...(fallbackLayerId !== undefined ? { samplingLayerId: fallbackLayerId } : {}),
                  }
                })
              }}
            >
              <option value="current-layer">Current Layer</option>
              <option value="all-layers">All Layers</option>
              <option value="specific-layer">Specific Layer</option>
            </select>
          </div>
          {bucketOptions.samplingMode === 'specific-layer' && layers && layers.length > 0 ? (
            <div className="properties-row">
              <span className="properties-label">{t('ctxRail.extra.bucketRefLayerAria')}</span>
              <select
                className="properties-select"
                data-testid="props-fill-sampling-layer"
                aria-label={t('ctxRail.extra.bucketRefLayerAria')}
                value={bucketOptions.samplingLayerId ?? activeLayerId ?? layers[0]!.id}
                onChange={(e) =>
                  onUpdateBucketOptions((b) => ({ ...b, samplingLayerId: e.target.value }))
                }
              >
                {layers.map((layer) => (
                  <option key={layer.id} value={layer.id}>
                    {layer.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="properties-toggle-grid">
            <button
              type="button"
              className={`mini-button ${bucketOptions.contiguous ? 'active' : ''}`}
              data-testid="props-fill-contiguous"
              aria-pressed={bucketOptions.contiguous}
              onClick={() =>
                onUpdateBucketOptions((b) => ({ ...b, contiguous: !b.contiguous }))
              }
            >
              {t('pro.props.contiguous')}
            </button>
            <button
              type="button"
              className={`mini-button ${bucketOptions.diagonal ? 'active' : ''}`}
              data-testid="props-fill-diagonal"
              aria-pressed={bucketOptions.diagonal}
              onClick={() => onUpdateBucketOptions((b) => ({ ...b, diagonal: !b.diagonal }))}
            >
              8-Way
            </button>
          </div>
        </>
      ) : null}

      {tool === 'move' ? (
        <>
          {onChangeRotAngleDeg ? (
            <PropertySliderRow
              label={t('ctxRail.extra.rotSpriteAria')}
              min={TOOL_PARAM_BOUNDS.rotSpriteAngle.min}
              max={TOOL_PARAM_BOUNDS.rotSpriteAngle.max}
              step={1}
              defaultValue={TOOL_PARAM_BOUNDS.rotSpriteAngle.defaultValue}
              unit="°"
              value={rotAngleDeg}
              testId="props-rotsprite-angle"
              onChange={onChangeRotAngleDeg}
            />
          ) : null}
          {onApplyRotSprite ? (
            <div className="properties-toggle-grid">
              <button
                type="button"
                className="mini-button"
                data-testid="props-rotsprite-apply"
                onClick={onApplyRotSprite}
              >
                <Icon name="rotate-free" />
                <span>{t('ctxRail.extra.rotSpriteCommit', { deg: rotAngleDeg })}</span>
              </button>
            </div>
          ) : null}
          {showMoveQuickActions ? (
            <div className="properties-toggle-grid">
              {onFlipH ? (
                <button type="button" className="mini-button" onClick={onFlipH}>
                  {t('hud.more.flipH')}
                </button>
              ) : null}
              {onFlipV ? (
                <button type="button" className="mini-button" onClick={onFlipV}>
                  {t('hud.more.flipV')}
                </button>
              ) : null}
              {onRotate90 ? (
                <button type="button" className="mini-button" onClick={onRotate90}>
                  {t('hud.more.rotate90')}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}

      {tool === 'eyedropper' ? (
        <>
          <div className="properties-row">
            <span className="properties-label">{t('pro.props.sampling')}</span>
            <SegmentedControl<EyedropperSamplingMode>
              ariaLabel={t('pro.props.sampling')}
              testId="props-eyedropper-sampling"
              value={eyedropperSamplingMode}
              options={[
                { id: 'composite', label: 'Merged', testId: 'props-eyedropper-composite' },
                { id: 'current-layer', label: 'Layer', testId: 'props-eyedropper-layer' },
              ]}
              onChange={onChangeEyedropperSamplingMode}
            />
          </div>
          {onToggleReturnAfterEyedropper ? (
            <div className="properties-toggle-grid">
              <button
                type="button"
                className={`mini-button ${returnAfterEyedropper ? 'active' : ''}`}
                data-testid="props-eyedropper-auto-return"
                aria-pressed={returnAfterEyedropper}
                title={t('ctxRail.eyedropper.autoReturnTitle')}
                onClick={onToggleReturnAfterEyedropper}
              >
                {t('ctxRail.eyedropper.autoReturn')}
              </button>
            </div>
          ) : null}
        </>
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
              testId="props-light-mode"
              value={lightingToolOptions.lightingMode}
              options={[
                { id: 'pixelated', label: t('lightingTool.modePixelated'), testId: 'props-light-mode-pixelated' },
                { id: 'smooth', label: t('lightingTool.modeSmooth'), testId: 'props-light-mode-smooth' },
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
          {tool === 'light-beam' ? (
            <PropertySliderRow
              label={t('lightingTool.spread')}
              min={TOOL_PARAM_BOUNDS.lightingSpread.min}
              max={TOOL_PARAM_BOUNDS.lightingSpread.max}
              step={TOOL_PARAM_BOUNDS.lightingSpread.step}
              defaultValue={TOOL_PARAM_BOUNDS.lightingSpread.defaultValue}
              unit="°"
              value={lightingToolOptions.spread}
              testId="props-light-spread"
              onChange={(spread) =>
                onUpdateLightingToolOptions((prev) => ({ ...prev, spread }))
              }
            />
          ) : null}
          <div className="properties-row">
            <span className="properties-label">{t('lightingTool.falloff')}</span>
            <select
              className="properties-select"
              data-testid="props-light-falloff"
              aria-label={t('lightingTool.falloff')}
              value={lightingToolOptions.falloff}
              onChange={(e) =>
                onUpdateLightingToolOptions((prev) => ({
                  ...prev,
                  falloff: e.target.value as EffectFalloff,
                }))
              }
            >
              <option value="exponential">{t('fx.falloff.exponential')}</option>
              <option value="linear">{t('fx.falloff.linear')}</option>
              <option value="inverse-square">{t('fx.falloff.inverseSquare')}</option>
              <option value="stepped">{t('fx.falloff.stepped')}</option>
            </select>
          </div>
          <div className="properties-row">
            <span className="properties-label">{t('lightingTool.blendMode')}</span>
            <SegmentedControl<LightingToolBlend>
              ariaLabel={t('lightingTool.blendMode')}
              testId="props-light-blend"
              value={lightingToolOptions.blendMode}
              options={[
                { id: 'add', label: 'Add', testId: 'props-light-blend-add' },
                { id: 'screen', label: 'Scr', testId: 'props-light-blend-screen' },
                { id: 'normal', label: 'Nrm', testId: 'props-light-blend-normal' },
              ]}
              onChange={(blendMode) =>
                onUpdateLightingToolOptions((prev) => ({ ...prev, blendMode }))
              }
            />
          </div>
          <div className="properties-row">
            <span className="properties-label">{t('pro.props.glowColor')}</span>
            <div className="properties-inline-pair">
              <StudioColorField
                label={t('pro.props.glowColor')}
                value={lightingToolOptions.glowColor ?? activeColor}
                recentColors={recentColors}
                testId="props-light-glow-color"
                onChange={(glowColor) =>
                  onUpdateLightingToolOptions((prev) => ({ ...prev, glowColor }))
                }
              />
              {lightingToolOptions.glowColor !== null ? (
                <button
                  type="button"
                  className="mini-button"
                  data-testid="props-light-reset-color"
                  title={t('lightingTool.useActiveColor')}
                  aria-label={t('lightingTool.useActiveColor')}
                  onClick={() =>
                    onUpdateLightingToolOptions((prev) => ({ ...prev, glowColor: null }))
                  }
                >
                  ↺
                </button>
              ) : null}
            </div>
          </div>
        </>
      ) : null}

      {selection !== null && onFocusSelectionTool ? (
        <div className="properties-row">
          <span className="properties-bounds-readout tabular">
            {selection.rect.width}×{selection.rect.height}
          </span>
          <button
            type="button"
            className="mini-button"
            data-testid="props-jump-selection"
            onClick={onFocusSelectionTool}
          >
            {t('pro.props.selectionSection')}
          </button>
        </div>
      ) : null}
    </InspectorSection>
  )
}
