import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type SetStateAction,
} from 'react'
import { createPortal } from 'react-dom'
import type { Id, ProjectDocument } from '@pxlb/document'
import type { WorkingPixelBuffer } from '@pxlb/engine'
import { Icon } from '../../icons'
import { NumericInput } from '../../input/NumericInput'
import { formatShortcutForDisplay, resolveKeyboardShortcuts } from '../../config/keyboardShortcuts'
import { useStudioText } from '../../localeContext'
import {
  clearSelectionInWorking,
  flipWorkingBuffer,
  invertEditorSelection,
  rotateWorkingBuffer90,
  type BrushMode,
  type BucketOptions,
  type ColorRangeSelectionOptions,
  type DitherPattern,
  type EditorSelection,
  type SamplingMode,
  type SelectionShapeType,
  type ShadingMode,
  type ShapeMode,
  type ToolId,
} from '../../model'
import {
  TOOL_PARAM_BOUNDS,
  toolSupportsOpacity,
  toolUsesBrushSize,
  type EyedropperSamplingMode,
} from '../../tools/toolSystem'
import {
  describeToolPresetSummary,
  filterToolPresets,
  type ToolPreset,
} from '../../tools/toolPresets'
import { rotateWorkingBufferAngle, type LiquifyMode } from '../../pixquareTools'
import { isLightingTool, type LightingToolOptions } from '../../effects/lightingTools'
import { StudioColorField } from '../StudioColorField'
import type { WandOptions } from '../SelectionOptionsBar'
import type { WorkspacePreferences } from '../SettingsModal'

export const POLYGON_SIDE_OPTIONS = [3, 4, 5, 6, 7, 8, 9, 10] as const

export const BRUSH_DITHER_OPTIONS: readonly DitherPattern[] = [
  'bayer-4x4',
  'bayer-2x2',
  'checker-50',
  'diagonal',
  'stripe-h',
  'stripe-v',
  'noise',
]

export const ROTSPRITE_ANGLE_OPTIONS = [15, 30, 45, -15] as const

export const BUCKET_FILL_MODE_OPTIONS = ['solid', 'linear-gradient', 'radial-gradient'] as const

export const BUCKET_TOLERANCE_OPTIONS = [0, 16, 32, 48] as const

export const BUCKET_SAMPLING_MODE_OPTIONS: readonly SamplingMode[] = [
  'current-layer',
  'all-layers',
  'specific-layer',
]

export const BUCKET_GRADIENT_DITHER_OPTIONS: readonly ('none' | DitherPattern)[] = [
  'none',
  'bayer-4x4',
  'noise',
  'stripe-h',
]

export const LIGHTING_FALLOFF_OPTIONS = [
  'exponential',
  'linear',
  'inverse-square',
  'stepped',
] as const

export const LIGHTING_BLEND_OPTIONS = ['add', 'screen', 'normal'] as const

export function stepOptionCycle<T>(options: readonly T[], current: T, delta: 1 | -1 = 1): T {
  if (options.length === 0) return current
  const index = options.indexOf(current)
  if (index === -1) {
    return delta > 0 ? options[0]! : options[options.length - 1]!
  }
  return options[(index + delta + options.length) % options.length]!
}

export function getOptionCycleKeyDelta(key: string): 1 | -1 | 0 {
  if (key === 'ArrowRight' || key === 'ArrowUp') return 1
  if (key === 'ArrowLeft' || key === 'ArrowDown') return -1
  return 0
}

const CYCLE_DIRECTION_HINT = '(Click +1 · Shift/Right-Click −1 · ←/→)'

function buildCycleHandlers(onStep: (delta: 1 | -1) => void) {
  return {
    'data-cycle-control': 'true' as const,
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      onStep(event.shiftKey ? -1 : 1)
    },
    onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>) => {
      event.preventDefault()
      event.stopPropagation()
      onStep(-1)
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      const delta = getOptionCycleKeyDelta(event.key)
      if (delta === 0) return
      event.preventDefault()
      event.stopPropagation()
      onStep(delta)
    },
  }
}

function RailRangeControl({
  value,
  min,
  max,
  step,
  defaultValue,
  glyph,
  title,
  dialogLabel,
  triggerAriaLabel,
  testId,
  popoverId,
  active,
  unit = '%',
  layout = 'rail',
  onChange,
}: {
  readonly value: number
  readonly min: number
  readonly max: number
  readonly step: number
  readonly defaultValue?: number
  readonly glyph: string
  readonly title: string
  readonly dialogLabel: string
  readonly triggerAriaLabel?: string
  readonly testId: string
  readonly popoverId: string
  readonly active: boolean
  readonly unit?: string
  readonly layout?: 'rail' | 'sheet'
  readonly onChange: (value: number) => void
}) {
  const t = useStudioText()
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<{ top: number; left: number; width: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const sliderRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open || layout === 'sheet') return
    function placePopover(): void {
      const trigger = triggerRef.current
      if (trigger === null) return
      const rect = trigger.getBoundingClientRect()
      const width = Math.min(188, window.innerWidth - 16)
      const leftHanded = trigger.closest('.left-handed') !== null
      const preferred = leftHanded ? rect.right + 8 : rect.left - width - 8
      const left = Math.max(8, Math.min(preferred, window.innerWidth - width - 8))
      const top = Math.max(8, Math.min(rect.top, window.innerHeight - 108))
      setPlace({ top, left, width })
    }
    placePopover()
    sliderRef.current?.focus()
    function onPointerDown(event: PointerEvent): void {
      const target = event.target
      if (!(target instanceof Node)) return
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return
      setOpen(false)
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', placePopover)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', placePopover)
    }
  }, [open, layout])

  const stepFromWheel = (deltaY: number, shiftKey: boolean): void => {
    const dir = deltaY < 0 ? 1 : -1
    const stride = shiftKey ? step * 5 : step
    const next = Math.max(min, Math.min(max, value + dir * stride))
    if (next !== value) onChange(next)
  }

  if (layout === 'sheet') {
    return (
      <label className="sheet-range-row" title={title}>
        <span className="sheet-range-label">{dialogLabel}</span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          data-testid={testId}
          aria-label={dialogLabel}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={`${value}${unit}`}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <NumericInput
          min={min}
          max={max}
          step={step}
          unit={unit}
          {...(defaultValue !== undefined ? { defaultValue } : {})}
          commitOnValidChange
          className="sheet-range-num"
          data-testid={`${testId}-num`}
          aria-label={`${dialogLabel} (${unit})`}
          value={value}
          onCommit={onChange}
        />
        <span className="sheet-range-value tabular sr-only" data-testid={`${testId}-value`}>
          {value}{unit}
        </span>
      </label>
    )
  }

  return (
    <div className="stabilizer-anchor">
      <button
        ref={triggerRef}
        type="button"
        className={`stabilizer-trigger ${active ? 'active' : ''} ${open ? 'open' : ''}`}
        data-testid={`${testId}-toggle`}
        aria-expanded={open}
        aria-controls={popoverId}
        title={title}
        aria-label={triggerAriaLabel ?? `${dialogLabel} ${value}${unit}`}
        onClick={() => setOpen((current) => !current)}
        onPointerDown={(event) => event.stopPropagation()}
        onWheel={(event) => {
          if (Math.abs(event.deltaY) < 0.01) return
          event.preventDefault()
          event.stopPropagation()
          stepFromWheel(event.deltaY, event.shiftKey)
        }}
      >
        <span>{glyph}</span>
        <span className="tabular">{value}</span>
      </button>
      {open
        ? createPortal(
            <div
              ref={popoverRef}
              id={popoverId}
              className="stabilizer-popover bevel-panel"
              role="dialog"
              aria-label={dialogLabel}
              data-testid={`${testId}-popover`}
              style={
                place === null
                  ? undefined
                  : { top: place.top, left: place.left, width: place.width }
              }
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="stabilizer-popover-head">
                <span>{dialogLabel}</span>
                <span className="tabular" data-testid={`${testId}-value`}>
                  {value}{unit}
                </span>
              </div>
              <input
                ref={sliderRef}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                data-testid={testId}
                aria-label={dialogLabel}
                aria-valuemin={min}
                aria-valuemax={max}
                aria-valuenow={value}
                aria-valuetext={`${value}${unit}`}
                onChange={(event) => onChange(Number(event.target.value))}
              />
              <div className="stabilizer-popover-num-row">
                <NumericInput
                  min={min}
                  max={max}
                  step={step}
                  unit={unit}
                  {...(defaultValue !== undefined ? { defaultValue } : {})}
                  commitOnValidChange
                  wheelOnHover
                  className="stabilizer-num-input"
                  data-testid={`${testId}-num`}
                  aria-label={dialogLabel}
                  value={value}
                  onCommit={onChange}
                />
                {defaultValue !== undefined ? (
                  <button
                    type="button"
                    className="mini-button stabilizer-reset-btn"
                    data-testid={`${testId}-reset`}
                    disabled={value === defaultValue}
                    title={t('num.resetToDefault', { val: `${defaultValue}${unit}` })}
                    aria-label={t('num.resetToDefault', { val: `${defaultValue}${unit}` })}
                    onClick={() => onChange(defaultValue)}
                  >
                    ↺
                  </button>
                ) : null}
              </div>
            </div>,
            triggerRef.current?.closest('.studio') ?? document.querySelector('.studio') ?? document.body,
          )
        : null}
    </div>
  )
}

export interface ContextActionRailProps {
  readonly tool: ToolId
  readonly shapeMode: ShapeMode
  readonly brushMode: BrushMode
  readonly ditherPattern: DitherPattern
  readonly selection: EditorSelection | null
  readonly bucketOptions: BucketOptions
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly width: number
  readonly height: number
  readonly prefs: WorkspacePreferences
  readonly polygonSides: number
  readonly polygonCornerRadius: number
  readonly shapePerfectRatio: boolean
  readonly shapeCenterOrigin: boolean
  readonly strokeAutoAa: boolean
  readonly perfectAngle: boolean
  readonly lineCurveMode: boolean
  readonly liquifyMode: LiquifyMode
  readonly sprayMode: 'size' | 'opacity'
  readonly sprayIntensity: number
  readonly watercolorMode: boolean
  readonly stabilizer: number
  readonly rotAngleDeg: number
  readonly notify: (message: string) => void
  readonly onSetShapeMode: (mode: ShapeMode) => void
  readonly onSetPolygonSides: Dispatch<SetStateAction<number>>
  readonly onSetPolygonCornerRadius: Dispatch<SetStateAction<number>>
  readonly onToggleShapePerfectRatio: () => void
  readonly onToggleShapeCenterOrigin: () => void
  readonly onToggleStrokeAutoAa: () => void
  readonly onTogglePerfectAngle: () => void
  readonly onToggleLineCurveMode: () => void
  readonly onSetLiquifyMode: (mode: LiquifyMode) => void
  readonly onSelectBrushMode: (mode: BrushMode) => void
  readonly onSetDitherPattern: (pattern: DitherPattern) => void
  readonly onSetSprayMode: (mode: 'size' | 'opacity') => void
  readonly onSetSprayIntensity: (value: number) => void
  readonly onToggleWatercolorMode: () => void
  readonly onSetStabilizer: (value: number) => void
  readonly onSetRotAngleDeg: (angle: number) => void
  readonly onUpdatePrefs: Dispatch<SetStateAction<WorkspacePreferences>>
  readonly onUpdateBucketOptions: Dispatch<SetStateAction<BucketOptions>>
  readonly onUpdateSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly onApplyCelOperation: (
    label: string,
    op: (working: WorkingPixelBuffer, doc: ProjectDocument) => void,
    options?: { readonly clearOffCanvas?: boolean },
  ) => void
  readonly canPasteSelection?: boolean
  readonly onSelectAllLayerContent: () => void
  readonly onCopySelection: () => void
  readonly onCutSelection?: () => void
  readonly onPasteSelection?: () => void
  readonly onDuplicateSelection?: () => void
  readonly onClearSelection: () => void
  readonly onFitView: () => void
  readonly onExport: () => void
  readonly activeColor?: string
  readonly recentColors?: readonly string[]
  readonly lightingToolOptions?: LightingToolOptions
  readonly onUpdateLightingToolOptions?: Dispatch<SetStateAction<LightingToolOptions>>
  readonly onOpenEffectsPanel?: () => void
  readonly selectionPanelOpen?: boolean
  readonly onToggleSelectionPanel?: () => void
  readonly onFlipH?: () => void
  readonly onFlipV?: () => void
  readonly onRotate90?: () => void
  readonly shadingMode?: ShadingMode | undefined
  readonly onCycleShadingMode?: (() => void) | undefined
  readonly eyedropperSamplingMode?: EyedropperSamplingMode | undefined
  readonly onToggleEyedropperSamplingMode?: (() => void) | undefined
  readonly canvasRotation?: number | undefined
  readonly onZoomToPercent?: ((pct: number) => void) | undefined
  readonly onResetCanvasRotation?: (() => void) | undefined
  readonly brushSize?: number | undefined
  readonly onSetBrushSize?: ((value: number) => void) | undefined
  readonly brushOpacity?: number | undefined
  readonly onSetBrushOpacity?: ((value: number) => void) | undefined
  readonly wandOptions?: WandOptions | undefined
  readonly onUpdateWandOptions?: Dispatch<SetStateAction<WandOptions>> | undefined
  readonly colorRangeOptions?: ColorRangeSelectionOptions | undefined
  readonly onUpdateColorRangeOptions?: Dispatch<SetStateAction<ColorRangeSelectionOptions>> | undefined
  readonly selectionType?: SelectionShapeType | undefined
  readonly toolPresets?: readonly ToolPreset[] | undefined
  readonly onApplyToolPreset?: ((preset: ToolPreset) => void) | undefined
  readonly onOpenPresetsDialog?: (() => void) | undefined
  readonly onResetActiveTool?: (() => void) | undefined
  readonly isToolModified?: boolean | undefined
  readonly propertiesOpen?: boolean | undefined
  readonly onTogglePropertiesPanel?: (() => void) | undefined
  readonly layout?: 'rail' | 'sheet' | undefined
}

export function ContextActionRail({
  tool,
  shapeMode,
  brushMode,
  ditherPattern,
  selection,
  bucketOptions,
  documentModel,
  activeLayerId,
  width,
  height,
  prefs,
  polygonSides,
  polygonCornerRadius,
  shapePerfectRatio,
  shapeCenterOrigin,
  strokeAutoAa,
  perfectAngle,
  lineCurveMode,
  liquifyMode,
  sprayMode,
  sprayIntensity,
  watercolorMode,
  stabilizer,
  rotAngleDeg,
  notify,
  onSetShapeMode,
  onSetPolygonSides,
  onSetPolygonCornerRadius,
  onToggleShapePerfectRatio,
  onToggleShapeCenterOrigin,
  onToggleStrokeAutoAa,
  onTogglePerfectAngle,
  onToggleLineCurveMode,
  onSetLiquifyMode,
  onSelectBrushMode,
  onSetDitherPattern,
  onSetSprayMode,
  onSetSprayIntensity,
  onToggleWatercolorMode,
  onSetStabilizer,
  onSetRotAngleDeg,
  onUpdatePrefs,
  onUpdateBucketOptions,
  onUpdateSelection,
  onApplyCelOperation,
  canPasteSelection = false,
  onSelectAllLayerContent,
  onCopySelection,
  onCutSelection,
  onPasteSelection,
  onDuplicateSelection,
  onClearSelection,
  onFitView,
  onExport,
  activeColor = '#ffffff',
  recentColors = [],
  lightingToolOptions,
  onUpdateLightingToolOptions,
  onOpenEffectsPanel,
  selectionPanelOpen = false,
  onToggleSelectionPanel,
  onFlipH,
  onFlipV,
  onRotate90,
  shadingMode = 'off',
  onCycleShadingMode,
  eyedropperSamplingMode = 'composite',
  onToggleEyedropperSamplingMode,
  canvasRotation = 0,
  onZoomToPercent,
  onResetCanvasRotation,
  brushSize,
  onSetBrushSize,
  brushOpacity,
  onSetBrushOpacity,
  wandOptions,
  onUpdateWandOptions,
  colorRangeOptions,
  onUpdateColorRangeOptions,
  selectionType = 'box',
  toolPresets = [],
  onApplyToolPreset,
  onOpenPresetsDialog,
  onResetActiveTool,
  isToolModified = false,
  propertiesOpen = false,
  onTogglePropertiesPanel,
  layout = 'rail',
}: ContextActionRailProps) {
  const t = useStudioText()
  const [moreOpen, setMoreOpen] = useState(false)
  const [morePlace, setMorePlace] = useState<{ top: number; left: number; width: number } | null>(null)
  const moreBtnRef = useRef<HTMLButtonElement>(null)
  const morePopoverRef = useRef<HTMLDivElement>(null)
  const [tipsOpen, setTipsOpen] = useState(false)
  const [tipsPlace, setTipsPlace] = useState<{ top: number; left: number } | null>(null)
  const tipsBtnRef = useRef<HTMLButtonElement>(null)
  const tipsPopoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setTipsOpen(false)
  }, [tool])

  useEffect(() => {
    if (!tipsOpen || layout === 'sheet') return
    function placePopover(): void {
      const trigger = tipsBtnRef.current
      if (trigger === null) return
      const rect = trigger.getBoundingClientRect()
      const popWidth = 76
      const leftHanded = trigger.closest('.left-handed') !== null
      const preferred = leftHanded ? rect.right + 8 : rect.left - popWidth - 8
      const left = Math.max(8, Math.min(preferred, window.innerWidth - popWidth - 8))
      const top = Math.max(8, Math.min(rect.top, window.innerHeight - 96))
      setTipsPlace({ top, left })
    }
    placePopover()
    function onPointerDown(event: PointerEvent): void {
      const target = event.target
      if (!(target instanceof Node)) return
      if (tipsBtnRef.current?.contains(target) || tipsPopoverRef.current?.contains(target)) return
      setTipsOpen(false)
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      setTipsOpen(false)
      tipsBtnRef.current?.focus()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', placePopover)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', placePopover)
    }
  }, [tipsOpen, layout])

  useEffect(() => {
    if (!moreOpen || layout === 'sheet') return
    function placePopover(): void {
      const trigger = moreBtnRef.current
      if (trigger === null) return
      const rect = trigger.getBoundingClientRect()
      const popWidth = Math.min(248, window.innerWidth - 16)
      const leftHanded = trigger.closest('.left-handed') !== null
      const preferred = leftHanded ? rect.right + 8 : rect.left - popWidth - 8
      const left = Math.max(8, Math.min(preferred, window.innerWidth - popWidth - 8))
      const top = Math.max(8, Math.min(rect.top, window.innerHeight - 340))
      setMorePlace({ top, left, width: popWidth })
    }
    placePopover()
    function onPointerDown(event: PointerEvent): void {
      const target = event.target
      if (!(target instanceof Node)) return
      if (moreBtnRef.current?.contains(target) || morePopoverRef.current?.contains(target)) return
      setMoreOpen(false)
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      setMoreOpen(false)
      moreBtnRef.current?.focus()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', placePopover)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', placePopover)
    }
  }, [moreOpen, layout])

  const resolvedShortcuts = resolveKeyboardShortcuts(prefs.keyboardShortcuts)
  const hintKey = (id: Parameters<typeof resolveKeyboardShortcuts>[0] extends never ? never : keyof typeof resolvedShortcuts): string => {
    const b = resolvedShortcuts[id]
    return b ? ` (${formatShortcutForDisplay(b)})` : ''
  }
  const stabilizerTitleAmount =
    stabilizer === 0 ? t('ctxRail.extra.stabilizerOff') : `${stabilizer}%`
  const stabilizerLabel = t('ctxRail.stabilizer', { amount: '' }).replace('%', '').trim()

  const activeToolPresets = filterToolPresets(toolPresets, {
    toolFilter: tool,
    documentId: documentModel.id,
  })

  const renderMoreOptionsBody = () => (
    <div className="rail-more-body">
      <div className="rail-more-section">
        <div className="rail-more-section-head">
          <span>{t('pro.presets.quickTitle')}</span>
          {onOpenPresetsDialog ? (
            <button
              type="button"
              className="mini-button"
              data-testid="rail-open-presets-btn"
              onClick={() => {
                setMoreOpen(false)
                onOpenPresetsDialog()
              }}
            >
              {t('pro.presets.manage')}
            </button>
          ) : null}
        </div>
        {onApplyToolPreset && activeToolPresets.length > 0 ? (
          <select
            className="rail-more-select"
            data-testid="rail-quick-preset-select"
            aria-label={t('pro.presets.quickTitle')}
            value=""
            onChange={(e) => {
              const found = activeToolPresets.find((p) => p.id === e.target.value)
              if (found) {
                onApplyToolPreset(found)
                setMoreOpen(false)
              }
            }}
          >
            <option value="">{t('pro.presets.selectPlaceholder')}</option>
            {activeToolPresets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({describeToolPresetSummary(p)})
              </option>
            ))}
          </select>
        ) : (
          <p className="rail-more-empty">{t('pro.presets.noneForTool')}</p>
        )}
      </div>

      <div className="rail-more-section">
        <div className="rail-more-section-head">
          <span>{t('pro.rail.toolParameters')}</span>
        </div>
        <div className="rail-more-fields">
          {layout === 'rail' && toolUsesBrushSize(tool) && brushSize !== undefined && onSetBrushSize ? (
            <label className="rail-more-row">
              <span>{t('rail.brushSize')}</span>
              <NumericInput
                min={TOOL_PARAM_BOUNDS.brushSize.min}
                max={TOOL_PARAM_BOUNDS.brushSize.max}
                defaultValue={TOOL_PARAM_BOUNDS.brushSize.defaultValue}
                unit="px"
                commitOnValidChange
                data-testid="more-opt-size"
                value={brushSize}
                onCommit={onSetBrushSize}
              />
            </label>
          ) : null}
          {layout === 'rail' && toolSupportsOpacity(tool) && brushOpacity !== undefined && onSetBrushOpacity ? (
            <label className="rail-more-row">
              <span>{t('rail.brushOpacity')}</span>
              <NumericInput
                min={TOOL_PARAM_BOUNDS.brushOpacity.min}
                max={TOOL_PARAM_BOUNDS.brushOpacity.max}
                defaultValue={TOOL_PARAM_BOUNDS.brushOpacity.defaultValue}
                unit="%"
                commitOnValidChange
                data-testid="more-opt-opacity"
                value={brushOpacity}
                onCommit={onSetBrushOpacity}
              />
            </label>
          ) : null}
          {tool === 'rect' && (shapeMode === 'polygon-outline' || shapeMode === 'polygon-filled') ? (
            <label className="rail-more-row">
              <span>{t('pro.rail.polygonSides')}</span>
              <NumericInput
                min={TOOL_PARAM_BOUNDS.polygonSides.min}
                max={TOOL_PARAM_BOUNDS.polygonSides.max}
                defaultValue={TOOL_PARAM_BOUNDS.polygonSides.defaultValue}
                commitOnValidChange
                data-testid="more-opt-polygon-sides"
                value={polygonSides}
                onCommit={(val) => onSetPolygonSides(val)}
              />
            </label>
          ) : null}
          {tool === 'move' ? (
            <label className="rail-more-row">
              <span>{t('ctxRail.extra.rotSpriteAria')}</span>
              <NumericInput
                min={TOOL_PARAM_BOUNDS.rotSpriteAngle.min}
                max={TOOL_PARAM_BOUNDS.rotSpriteAngle.max}
                defaultValue={TOOL_PARAM_BOUNDS.rotSpriteAngle.defaultValue}
                unit="°"
                commitOnValidChange
                data-testid="more-opt-rot-angle"
                value={rotAngleDeg}
                onCommit={onSetRotAngleDeg}
              />
            </label>
          ) : null}
          {tool === 'fill' ? (
            <label className="rail-more-row">
              <span>{t('pro.props.tolerance')}</span>
              <NumericInput
                min={TOOL_PARAM_BOUNDS.tolerance.min}
                max={TOOL_PARAM_BOUNDS.tolerance.max}
                defaultValue={TOOL_PARAM_BOUNDS.tolerance.defaultValue}
                commitOnValidChange
                data-testid="more-opt-bucket-tolerance"
                value={bucketOptions.tolerance}
                onCommit={(val) => onUpdateBucketOptions((o) => ({ ...o, tolerance: val }))}
              />
            </label>
          ) : null}
          {tool === 'selection' && selectionType === 'wand' && wandOptions && onUpdateWandOptions ? (
            <label className="rail-more-row">
              <span>{t('pro.props.tolerance')}</span>
              <NumericInput
                min={TOOL_PARAM_BOUNDS.tolerance.min}
                max={TOOL_PARAM_BOUNDS.tolerance.max}
                defaultValue={TOOL_PARAM_BOUNDS.tolerance.defaultValue}
                commitOnValidChange
                data-testid="more-opt-wand-tolerance"
                value={wandOptions.tolerance}
                onCommit={(val) => onUpdateWandOptions((o) => ({ ...o, tolerance: val }))}
              />
            </label>
          ) : null}
          {tool === 'selection' && selectionType === 'color-range' && colorRangeOptions && onUpdateColorRangeOptions ? (
            <>
              <label className="rail-more-row">
                <span>{t('pro.props.tolerance')}</span>
                <NumericInput
                  min={TOOL_PARAM_BOUNDS.colorRangeTolerance.min}
                  max={TOOL_PARAM_BOUNDS.colorRangeTolerance.max}
                  defaultValue={TOOL_PARAM_BOUNDS.colorRangeTolerance.defaultValue}
                  commitOnValidChange
                  data-testid="more-opt-cr-tolerance"
                  value={colorRangeOptions.tolerance}
                  onCommit={(val) => onUpdateColorRangeOptions((o) => ({ ...o, tolerance: val }))}
                />
              </label>
              <label className="rail-more-row">
                <span>{t('selBar.colorRange.alphaSens')}</span>
                <NumericInput
                  min={TOOL_PARAM_BOUNDS.colorRangeAlpha.min}
                  max={TOOL_PARAM_BOUNDS.colorRangeAlpha.max}
                  defaultValue={TOOL_PARAM_BOUNDS.colorRangeAlpha.defaultValue}
                  unit="%"
                  commitOnValidChange
                  data-testid="more-opt-cr-alpha"
                  value={colorRangeOptions.alphaSensitivity ?? TOOL_PARAM_BOUNDS.colorRangeAlpha.defaultValue}
                  onCommit={(val) => onUpdateColorRangeOptions((o) => ({ ...o, alphaSensitivity: val }))}
                />
              </label>
            </>
          ) : null}
          {isLightingTool(tool) && lightingToolOptions && onUpdateLightingToolOptions ? (
            <>
              <label className="rail-more-row">
                <span>{t('lightingTool.glowRadius')}</span>
                <NumericInput
                  min={TOOL_PARAM_BOUNDS.lightingGlowRadius.min}
                  max={TOOL_PARAM_BOUNDS.lightingGlowRadius.max}
                  defaultValue={TOOL_PARAM_BOUNDS.lightingGlowRadius.defaultValue}
                  unit="px"
                  commitOnValidChange
                  data-testid="more-opt-light-radius"
                  value={lightingToolOptions.glowRadius}
                  onCommit={(val) => onUpdateLightingToolOptions((prev) => ({ ...prev, glowRadius: val }))}
                />
              </label>
              <label className="rail-more-row">
                <span>{t('lightingTool.intensity')}</span>
                <NumericInput
                  min={TOOL_PARAM_BOUNDS.lightingIntensity.min}
                  max={TOOL_PARAM_BOUNDS.lightingIntensity.max}
                  defaultValue={TOOL_PARAM_BOUNDS.lightingIntensity.defaultValue}
                  unit="%"
                  commitOnValidChange
                  data-testid="more-opt-light-intensity"
                  value={lightingToolOptions.intensity}
                  onCommit={(val) => onUpdateLightingToolOptions((prev) => ({ ...prev, intensity: val }))}
                />
              </label>
            </>
          ) : null}
        </div>
      </div>

      {layout === 'sheet' && onTogglePropertiesPanel ? (
        <button
          type="button"
          className={`button full-width-btn ${propertiesOpen ? 'button-accent' : ''}`}
          data-testid="popover-open-properties"
          onClick={() => {
            setMoreOpen(false)
            onTogglePropertiesPanel()
          }}
        >
          {t('pro.props.panelTitle')}
        </button>
      ) : null}
    </div>
  )

  const ditherLabels: Record<DitherPattern, string> = {
    'bayer-4x4': '4×4',
    'bayer-2x2': '2×2',
    'checker-50': '50%',
    diagonal: t('ctxRail.extra.ditherDia'),
    'stripe-h': t('ctxRail.extra.ditherHLin'),
    'stripe-v': t('ctxRail.extra.ditherVLin'),
    noise: t('ctxRail.extra.ditherNoise'),
  }

  return (
    <aside
      className={layout === 'sheet' ? 'context-sheet-controls' : 'context-rail'}
      aria-label={t('ctxRail.aria')}
      data-testid="contextual-menu"
      data-layout={layout}
    >
      {tool === 'rect' ? (
        <div className="context-group">
          {(
            [
              ['rect-outline', 'rect', `${t('ctxRail.shape.square')} (${t('ctxRail.shapeMode.outline')})`],
              ['rect-filled', 'rect-filled', `${t('ctxRail.shape.square')} (${t('ctxRail.shapeMode.filled')})`],
              ['ellipse-outline', 'ellipse', `${t('ctxRail.shape.circle')} (${t('ctxRail.shapeMode.outline')})`],
              ['ellipse-filled', 'ellipse-filled', `${t('ctxRail.shape.circle')} (${t('ctxRail.shapeMode.filled')})`],
              ['polygon-outline', 'polygon', `${t('ctxRail.shape.poly')} (${t('ctxRail.shapeMode.outline')})`],
              ['polygon-filled', 'polygon', `${t('ctxRail.shape.poly')} (${t('ctxRail.shapeMode.filled')})`],
            ] as const
          ).map(([modeId, icon, label]) => (
            <button
              key={modeId}
              type="button"
              className={`context-btn ${shapeMode === modeId ? 'active' : ''}`}
              data-testid={`shape-mode-${modeId}`}
              title={label}
              aria-label={label}
              onClick={() => {
                onSetShapeMode(modeId)
                notify(label)
              }}
            >
              <Icon name={icon} />
            </button>
          ))}
          {shapeMode === 'polygon-outline' || shapeMode === 'polygon-filled' ? (
            <button
              type="button"
              className="context-pill-btn tabular"
              data-testid="shape-polygon-sides"
              title={`${t('ctxRail.extra.polygonSidesTitle')} ${CYCLE_DIRECTION_HINT}`}
              {...buildCycleHandlers((delta) =>
                onSetPolygonSides((s) => stepOptionCycle(POLYGON_SIDE_OPTIONS, s, delta)),
              )}
              onWheel={(e) => {
                if (Math.abs(e.deltaY) < 0.01) return
                e.preventDefault()
                e.stopPropagation()
                const step = e.shiftKey ? 4 : 1
                const dir = e.deltaY < 0 ? 1 : -1
                onSetPolygonSides((s) =>
                  Math.max(
                    TOOL_PARAM_BOUNDS.polygonSides.min,
                    Math.min(TOOL_PARAM_BOUNDS.polygonSides.max, s + dir * step),
                  ),
                )
              }}
            >
              {polygonSides}
              {t('ctxRail.shape.pts')}
            </button>
          ) : null}
          {!shapeMode.startsWith('ellipse') ? (
            <label
              className="context-range-wrap"
              title={t('ctxRail.extra.polygonRadiusTitle', { radius: polygonCornerRadius })}
            >
              <span className="tabular">R{polygonCornerRadius}</span>
              <input
                type="range"
                min={TOOL_PARAM_BOUNDS.polygonCornerRadius.min}
                max={TOOL_PARAM_BOUNDS.polygonCornerRadius.max}
                step={1}
                value={polygonCornerRadius}
                data-testid="shape-corner-radius"
                aria-label={t('ctxRail.extra.polygonRadiusAria')}
                onChange={(e) => onSetPolygonCornerRadius(Number(e.target.value))}
                onWheel={(e) => {
                  if (Math.abs(e.deltaY) < 0.01) return
                  e.preventDefault()
                  e.stopPropagation()
                  const step = e.shiftKey ? 4 : 1
                  const dir = e.deltaY < 0 ? 1 : -1
                  onSetPolygonCornerRadius((r) =>
                    Math.max(
                      TOOL_PARAM_BOUNDS.polygonCornerRadius.min,
                      Math.min(TOOL_PARAM_BOUNDS.polygonCornerRadius.max, r + dir * step),
                    ),
                  )
                }}
              />
              <NumericInput
                min={TOOL_PARAM_BOUNDS.polygonCornerRadius.min}
                max={TOOL_PARAM_BOUNDS.polygonCornerRadius.max}
                defaultValue={TOOL_PARAM_BOUNDS.polygonCornerRadius.defaultValue}
                unit="px"
                commitOnValidChange
                className={layout === 'sheet' ? 'sheet-range-num' : 'rail-inline-num'}
                data-testid="shape-corner-radius-num"
                aria-label={t('ctxRail.extra.polygonRadiusAria')}
                value={polygonCornerRadius}
                onCommit={(val) => onSetPolygonCornerRadius(val)}
              />
            </label>
          ) : null}
          <button
            type="button"
            className={`context-pill-btn ${shapePerfectRatio ? 'active' : ''}`}
            title={t('ctxRail.extra.constrainTitle')}
            onClick={onToggleShapePerfectRatio}
          >
            {t('ctxRail.shape.constrain')}
          </button>
          <button
            type="button"
            className={`context-pill-btn ${shapeCenterOrigin ? 'active' : ''}`}
            title={t('ctxRail.extra.centerOriginTitle')}
            onClick={onToggleShapeCenterOrigin}
          >
            {t('ctxRail.shape.center')}
          </button>
          <button
            type="button"
            className={`context-pill-btn ${strokeAutoAa ? 'active' : ''}`}
            data-testid="ctx-auto-aa"
            title={t('ctxRail.extra.autoAaTitle')}
            onClick={onToggleStrokeAutoAa}
          >
            {t('ctxRail.shape.aa')}
          </button>
        </div>
      ) : null}

      {tool === 'line' ? (
        <div className="context-group">
          <button
            type="button"
            className={`context-pill-btn ${perfectAngle ? 'active' : ''}`}
            title={t('ctxRail.extra.perfectAngleTitle')}
            onClick={onTogglePerfectAngle}
          >
            {t('ctxRail.shape.angle')}
          </button>
          <button
            type="button"
            className={`context-btn ${lineCurveMode ? 'active' : ''}`}
            title={t('ctxRail.extra.curveModeTitle')}
            aria-label={t('ctxRail.extra.curveModeAria')}
            onClick={onToggleLineCurveMode}
          >
            <Icon name="curve" />
          </button>
          <button
            type="button"
            className={`context-pill-btn ${strokeAutoAa ? 'active' : ''}`}
            data-testid="ctx-auto-aa"
            title={t('ctxRail.extra.lineAaTitle')}
            onClick={onToggleStrokeAutoAa}
          >
            {t('ctxRail.shape.aa')}
          </button>
        </div>
      ) : null}

      {tool === 'liquify' ? (
        <div className="context-group">
          {(['push', 'expand', 'shrink'] as const).map((m) => {
            const fullLabel =
              m === 'push'
                ? t('ctxRail.liquify.push')
                : m === 'expand'
                  ? t('ctxRail.liquify.expand')
                  : t('ctxRail.liquify.shrink')
            const shortLabel =
              m === 'push'
                ? t('ctxRail.liquify.push')
                : m === 'expand'
                  ? t('ctxRail.extra.liquifyExpShort')
                  : t('ctxRail.extra.liquifyShrkShort')
            return (
              <button
                key={m}
                type="button"
                className={`context-pill-btn ${liquifyMode === m ? 'active' : ''}`}
                data-testid={`liquify-mode-${m}`}
                title={t('ctxRail.extra.liquifyNotify', { mode: fullLabel })}
                onClick={() => {
                  onSetLiquifyMode(m)
                  notify(t('ctxRail.extra.liquifyNotify', { mode: fullLabel }))
                }}
              >
                {shortLabel}
              </button>
            )
          })}
        </div>
      ) : null}

      {tool === 'brush' ? (
        <div className="context-group">
          {(
            layout === 'sheet'
              ? ([
                  ['square', 'rect', t('ctxRail.brush.square')],
                  ['round', 'ellipse', t('ctxRail.brush.round')],
                  ['dither', 'dither', t('ctxRail.brush.dither')],
                  ['spray', 'spray', t('ctxRail.brush.spray')],
                  ['spray-opacity', 'spray-opacity', t('ctxRail.brush.sprayOpacity')],
                  ['jumble', 'tiles', t('ctxRail.brush.jumble')],
                  ['contour', 'lasso', t('ctxRail.brush.contour')],
                  ['blur', 'blur', t('ctxRail.brush.blur')],
                  ['custom', 'preset', t('ctxRail.brush.custom')],
                ] as const)
              : ([
                  ['square', 'rect', t('ctxRail.brush.square')],
                  ['round', 'ellipse', t('ctxRail.brush.round')],
                  ['dither', 'dither', t('ctxRail.brush.dither')],
                  ['spray', 'spray', t('ctxRail.brush.spray')],
                  ['spray-opacity', 'spray-opacity', t('ctxRail.brush.sprayOpacity')],
                ] as const)
          ).map(([modeId, icon, label]) => (
            <button
              key={modeId}
              type="button"
              className={`context-btn ${brushMode === modeId ? 'active' : ''}`}
              data-testid={`brush-mode-${modeId}`}
              title={label}
              aria-label={label}
              onClick={() => onSelectBrushMode(modeId)}
            >
              <Icon name={icon} />
            </button>
          ))}
          {layout === 'rail' ? (
            <div className="stabilizer-anchor">
              <button
                ref={tipsBtnRef}
                type="button"
                className={`context-btn ${
                  brushMode === 'jumble' ||
                  brushMode === 'contour' ||
                  brushMode === 'blur' ||
                  brushMode === 'custom' ||
                  tipsOpen
                    ? 'active'
                    : ''
                }`}
                data-testid="brush-mode-more-btn"
                aria-expanded={tipsOpen}
                aria-controls="brush-tips-popover"
                title={`${t('ctxRail.brush.jumble')} / ${t('ctxRail.brush.contour')} / ${t('ctxRail.brush.blur')} / ${t('ctxRail.brush.custom')}`}
                aria-label={`${t('ctxRail.brush.jumble')} / ${t('ctxRail.brush.custom')}`}
                onClick={() => setTipsOpen((v) => !v)}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <Icon
                  name={
                    brushMode === 'jumble'
                      ? 'tiles'
                      : brushMode === 'contour'
                        ? 'lasso'
                        : brushMode === 'blur'
                          ? 'blur'
                          : 'preset'
                  }
                />
              </button>
              {tipsOpen
                ? createPortal(
                    <div
                      ref={tipsPopoverRef}
                      id="brush-tips-popover"
                      className="stabilizer-popover brush-tips-popover bevel-panel"
                      role="dialog"
                      aria-label={t('pro.rail.moreOptions')}
                      data-testid="brush-tips-popover"
                      style={
                        tipsPlace === null
                          ? undefined
                          : { top: tipsPlace.top, left: tipsPlace.left }
                      }
                      onPointerDown={(event) => event.stopPropagation()}
                    >
                      {(
                        [
                          ['jumble', 'tiles', t('ctxRail.brush.jumble')],
                          ['contour', 'lasso', t('ctxRail.brush.contour')],
                          ['blur', 'blur', t('ctxRail.brush.blur')],
                          ['custom', 'preset', t('ctxRail.brush.custom')],
                        ] as const
                      ).map(([modeId, icon, label]) => (
                        <button
                          key={modeId}
                          type="button"
                          className={`context-btn ${brushMode === modeId ? 'active' : ''}`}
                          data-testid={`brush-mode-${modeId}`}
                          title={label}
                          aria-label={label}
                          onClick={() => {
                            onSelectBrushMode(modeId)
                            setTipsOpen(false)
                          }}
                        >
                          <Icon name={icon} />
                        </button>
                      ))}
                    </div>,
                    tipsBtnRef.current?.closest('.studio') ?? document.querySelector('.studio') ?? document.body,
                  )
                : null}
            </div>
          ) : null}
          {brushMode === 'dither' ? (
            <button
              type="button"
              className="context-pill-btn tabular"
              data-testid="brush-dither-pattern"
              title={`${t('ctxRail.extra.ditherCycleTitle')} ${CYCLE_DIRECTION_HINT}`}
              aria-label={t('ctxRail.extra.ditherCycleTitle')}
              {...buildCycleHandlers((delta) => {
                const next = stepOptionCycle(BRUSH_DITHER_OPTIONS, ditherPattern, delta)
                onSetDitherPattern(next)
                notify(`${t('ctxRail.brush.dither')}: ${ditherLabels[next]}`)
              })}
            >
              {ditherLabels[ditherPattern]}
            </button>
          ) : null}
          {brushMode === 'spray' || brushMode === 'spray-opacity' ? (
            <>
              <button
                type="button"
                className={`context-pill-btn ${brushMode === 'spray-opacity' || sprayMode === 'opacity' ? 'active' : ''}`}
                data-testid="spray-mode"
                title={`${t('ctxRail.spraySize')} / ${t('ctxRail.sprayAlpha')} ${CYCLE_DIRECTION_HINT}`}
                {...buildCycleHandlers(() => {
                  const isOpacityActive = brushMode === 'spray-opacity' || sprayMode === 'opacity'
                  const next = isOpacityActive ? 'size' : 'opacity'
                  onSetSprayMode(next)
                  onSelectBrushMode(next === 'opacity' ? 'spray-opacity' : 'spray')
                })}
              >
                {brushMode === 'spray-opacity' || sprayMode === 'opacity'
                  ? t('ctxRail.extra.sprAlphaShort')
                  : t('ctxRail.extra.sprSizeShort')}
              </button>
              <RailRangeControl
                value={sprayIntensity}
                min={TOOL_PARAM_BOUNDS.sprayIntensity.min}
                max={TOOL_PARAM_BOUNDS.sprayIntensity.max}
                step={TOOL_PARAM_BOUNDS.sprayIntensity.step}
                defaultValue={TOOL_PARAM_BOUNDS.sprayIntensity.defaultValue}
                glyph="Sp"
                title={t('ctxRail.extra.sprayDensityTitle')}
                dialogLabel={t('ctxRail.sprayDensity')}
                testId="spray-intensity"
                popoverId="spray-density-popover"
                active={false}
                layout={layout}
                onChange={onSetSprayIntensity}
              />
            </>
          ) : null}
          <button
            type="button"
            className={`context-pill-btn ${watercolorMode ? 'active' : ''}`}
            data-testid="brush-watercolor"
            title={t('ctxRail.extra.watercolorTitle')}
            aria-label={t('ctxRail.watercolor')}
            onClick={onToggleWatercolorMode}
          >
            WC
          </button>
          <button
            type="button"
            className={`context-btn ${prefs.pixelPerfect ? 'active' : ''}`}
            title={t('ctxRail.pixelPerfect')}
            aria-label={t('ctxRail.pixelPerfect')}
            onClick={() =>
              onUpdatePrefs((p) => {
                const next = !p.pixelPerfect
                notify(
                  next
                    ? t('ctxRail.extra.pixelPerfectOnNotify')
                    : t('ctxRail.extra.pixelPerfectOffNotify'),
                )
                return { ...p, pixelPerfect: next }
              })
            }
          >
            <Icon name="pixel-perfect" />
          </button>
          <button
            type="button"
            className={`context-pill-btn ${strokeAutoAa ? 'active' : ''}`}
            data-testid="ctx-auto-aa"
            title={t('ctxRail.extra.autoAaTitle')}
            onClick={onToggleStrokeAutoAa}
          >
            {t('ctxRail.shape.aa')}
          </button>
          {onCycleShadingMode ? (
            <button
              type="button"
              className={`context-pill-btn ${shadingMode !== 'off' ? 'active' : ''}`}
              data-testid="brush-shading-mode"
              aria-pressed={shadingMode !== 'off'}
              title={`${t('ctxRail.brush.shadingTitle')}: ${
                shadingMode === 'lighten'
                  ? t('ctxRail.brush.shadingLighten')
                  : shadingMode === 'darken'
                    ? t('ctxRail.brush.shadingDarken')
                    : t('ctxRail.brush.shadingOff')
              }`}
              aria-label={
                shadingMode === 'lighten'
                  ? t('ctxRail.brush.shadingLighten')
                  : shadingMode === 'darken'
                    ? t('ctxRail.brush.shadingDarken')
                    : t('ctxRail.brush.shadingOff')
              }
              onClick={onCycleShadingMode}
            >
              {shadingMode === 'lighten' ? '+Lit' : shadingMode === 'darken' ? '-Drk' : 'Shd'}
            </button>
          ) : null}
          <RailRangeControl
            value={stabilizer}
            min={TOOL_PARAM_BOUNDS.stabilizer.min}
            max={TOOL_PARAM_BOUNDS.stabilizer.max}
            step={TOOL_PARAM_BOUNDS.stabilizer.step}
            defaultValue={TOOL_PARAM_BOUNDS.stabilizer.defaultValue}
            glyph="St"
            title={t('ctxRail.extra.stabilizerTitle', { amount: stabilizerTitleAmount })}
            dialogLabel={stabilizerLabel}
            triggerAriaLabel={t('ctxRail.stabilizer', { amount: stabilizer })}
            testId="brush-stabilizer"
            popoverId="stroke-stabilizer-popover"
            active={stabilizer > 0}
            layout={layout}
            onChange={onSetStabilizer}
          />
        </div>
      ) : null}

      {tool === 'eraser' ? (
        <div className="context-group">
          <button
            type="button"
            className={`context-btn ${brushMode !== 'round' && brushMode !== 'spray' && brushMode !== 'spray-opacity' ? 'active' : ''}`}
            title={t('ctxRail.extra.eraserSquare')}
            aria-label={t('ctxRail.extra.eraserSquare')}
            onClick={() => {
              onSelectBrushMode('square')
              notify(t('ctxRail.extra.eraserSquare'))
            }}
          >
            <Icon name="rect" />
          </button>
          <button
            type="button"
            className={`context-btn ${brushMode === 'round' ? 'active' : ''}`}
            title={t('ctxRail.extra.eraserRound')}
            aria-label={t('ctxRail.extra.eraserRound')}
            onClick={() => {
              onSelectBrushMode('round')
              notify(t('ctxRail.extra.eraserRound'))
            }}
          >
            <Icon name="ellipse" />
          </button>
          <button
            type="button"
            className={`context-btn ${brushMode === 'spray' ? 'active' : ''}`}
            title={t('ctxRail.extra.eraserSpray')}
            aria-label={t('ctxRail.extra.eraserSpray')}
            onClick={() => {
              onSelectBrushMode('spray')
              notify(t('ctxRail.extra.eraserSpray'))
            }}
          >
            <Icon name="spray" />
          </button>
          <button
            type="button"
            className={`context-btn ${brushMode === 'spray-opacity' ? 'active' : ''}`}
            title={t('ctxRail.extra.eraserSprayOpacity')}
            aria-label={t('ctxRail.extra.eraserSprayOpacity')}
            onClick={() => {
              onSelectBrushMode('spray-opacity')
              notify(t('ctxRail.extra.eraserSprayOpacity'))
            }}
          >
            <Icon name="spray-opacity" />
          </button>
          {brushMode === 'spray' || brushMode === 'spray-opacity' ? (
            <RailRangeControl
              value={sprayIntensity}
              min={TOOL_PARAM_BOUNDS.sprayIntensity.min}
              max={TOOL_PARAM_BOUNDS.sprayIntensity.max}
              step={TOOL_PARAM_BOUNDS.sprayIntensity.step}
              defaultValue={TOOL_PARAM_BOUNDS.sprayIntensity.defaultValue}
              glyph="Sp"
              title={t('ctxRail.extra.sprayDensityTitle')}
              dialogLabel={t('ctxRail.sprayDensity')}
              testId="eraser-spray-intensity"
              popoverId="eraser-spray-density-popover"
              active={false}
              layout={layout}
              onChange={onSetSprayIntensity}
            />
          ) : null}
          <button
            type="button"
            className={`context-btn ${prefs.pixelPerfect ? 'active' : ''}`}
            title={t('ctxRail.pixelPerfect')}
            aria-label={t('ctxRail.pixelPerfect')}
            onClick={() =>
              onUpdatePrefs((p) => {
                const next = !p.pixelPerfect
                notify(
                  next
                    ? t('ctxRail.extra.pixelPerfectOnNotify')
                    : t('ctxRail.extra.pixelPerfectOffNotify'),
                )
                return { ...p, pixelPerfect: next }
              })
            }
          >
            <Icon name="pixel-perfect" />
          </button>
          <RailRangeControl
            value={stabilizer}
            min={TOOL_PARAM_BOUNDS.stabilizer.min}
            max={TOOL_PARAM_BOUNDS.stabilizer.max}
            step={TOOL_PARAM_BOUNDS.stabilizer.step}
            defaultValue={TOOL_PARAM_BOUNDS.stabilizer.defaultValue}
            glyph="St"
            title={t('ctxRail.extra.stabilizerTitle', { amount: stabilizerTitleAmount })}
            dialogLabel={stabilizerLabel}
            triggerAriaLabel={t('ctxRail.stabilizer', { amount: stabilizer })}
            testId="eraser-stabilizer"
            popoverId="eraser-stabilizer-popover"
            active={stabilizer > 0}
            layout={layout}
            onChange={onSetStabilizer}
          />
        </div>
      ) : null}

      {tool === 'eyedropper' ? (
        <div className="context-group" role="group" aria-label={t('tool.eyedropper')}>
          {onToggleEyedropperSamplingMode ? (
            <button
              type="button"
              className={`context-pill-btn ${eyedropperSamplingMode === 'current-layer' ? 'active' : ''}`}
              data-testid="eyedropper-sampling-mode"
              aria-pressed={eyedropperSamplingMode === 'current-layer'}
              title={t('ctxRail.eyedropper.sourceTitle')}
              aria-label={
                eyedropperSamplingMode === 'current-layer'
                  ? t('ctxRail.eyedropper.currentLayer')
                  : t('ctxRail.eyedropper.composite')
              }
              onClick={onToggleEyedropperSamplingMode}
            >
              {layout === 'sheet'
                ? eyedropperSamplingMode === 'current-layer'
                  ? t('ctxRail.eyedropper.currentLayer')
                  : t('ctxRail.eyedropper.composite')
                : eyedropperSamplingMode === 'current-layer'
                  ? 'Lyr'
                  : 'Cmp'}
            </button>
          ) : null}
          <button
            type="button"
            className={`context-pill-btn ${prefs.returnAfterEyedropper ? 'active' : ''}`}
            data-testid="eyedropper-auto-return"
            aria-pressed={Boolean(prefs.returnAfterEyedropper)}
            title={t('ctxRail.eyedropper.autoReturnTitle')}
            aria-label={t('ctxRail.eyedropper.autoReturn')}
            onClick={() =>
              onUpdatePrefs((p) => ({ ...p, returnAfterEyedropper: !p.returnAfterEyedropper }))
            }
          >
            {layout === 'sheet' ? t('ctxRail.eyedropper.autoReturn') : 'Ret'}
          </button>
        </div>
      ) : null}

      {tool === 'pan' && (onZoomToPercent || onResetCanvasRotation) ? (
        <div className="context-group" role="group" aria-label={t('tool.hand')}>
          {onZoomToPercent ? (
            <>
              <button
                type="button"
                className="context-pill-btn tabular"
                data-testid="pan-zoom-100"
                title={t('ctxRail.pan.zoom100')}
                aria-label={t('ctxRail.pan.zoom100')}
                onClick={() => onZoomToPercent(100)}
              >
                {t('ctxRail.pan.zoom100')}
              </button>
              <button
                type="button"
                className="context-pill-btn tabular"
                data-testid="pan-zoom-200"
                title={t('ctxRail.pan.zoom200')}
                aria-label={t('ctxRail.pan.zoom200')}
                onClick={() => onZoomToPercent(200)}
              >
                {t('ctxRail.pan.zoom200')}
              </button>
            </>
          ) : null}
          {onResetCanvasRotation ? (
            <button
              type="button"
              className="context-pill-btn tabular"
              data-testid="pan-reset-rotation"
              disabled={Math.abs(canvasRotation) < 0.05}
              title={t('ctxRail.pan.resetRotation')}
              aria-label={t('ctxRail.pan.resetRotation')}
              onClick={onResetCanvasRotation}
            >
              {t('ctxRail.pan.resetRotation')}
            </button>
          ) : null}
        </div>
      ) : null}

      {tool === 'move' ? (
        <div className="context-group">
          <button
            type="button"
            className="context-btn"
            data-testid="move-flip-h"
            title={t('ctxRail.move.flipH')}
            aria-label={t('ctxRail.move.flipH')}
            onClick={() => {
              if (onFlipH) {
                onFlipH()
                return
              }
              onApplyCelOperation(t('ctxRail.extra.flipHCelLabel'), (w, doc) =>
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
            }}
          >
            <Icon name="flip-h" />
          </button>
          <button
            type="button"
            className="context-btn"
            data-testid="move-flip-v"
            title={t('ctxRail.move.flipV')}
            aria-label={t('ctxRail.move.flipV')}
            onClick={() => {
              if (onFlipV) {
                onFlipV()
                return
              }
              onApplyCelOperation(t('ctxRail.extra.flipVCelLabel'), (w, doc) =>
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
            }}
          >
            <Icon name="flip-v" />
          </button>
          <button
            type="button"
            className="context-btn"
            data-testid="move-rot-90"
            title={t('ctxRail.move.rotate90')}
            aria-label={t('ctxRail.extra.rotate90Title')}
            onClick={() => {
              if (onRotate90) {
                onRotate90()
                return
              }
              onApplyCelOperation(t('ctxRail.extra.rot90CelLabel'), (w, doc) =>
                rotateWorkingBuffer90(
                  w,
                  width,
                  height,
                  doc.palette,
                  selection?.rect ?? null,
                  selection?.mask ?? null,
                ),
              )
            }}
          >
            <Icon name="rotate-cw" />
          </button>
          <button
            type="button"
            className="context-btn"
            data-testid="move-rotsprite"
            title={t('ctxRail.extra.rotSpriteTitle', { deg: rotAngleDeg })}
            aria-label={t('ctxRail.extra.rotSpriteAria')}
            onClick={() =>
              onApplyCelOperation(t('ctxRail.extra.rotSpriteCommit', { deg: rotAngleDeg }), (w, doc) =>
                rotateWorkingBufferAngle(
                  w,
                  width,
                  height,
                  rotAngleDeg,
                  doc,
                  selection?.rect ?? null,
                  selection?.mask ?? null,
                ),
              )
            }
          >
            <Icon name="rotate-free" />
          </button>
          <button
            type="button"
            className="context-pill-btn tabular"
            data-testid="move-rotsprite-angle"
            aria-label={t('ctxRail.extra.rotSpriteStepAria')}
            title={`${t('ctxRail.extra.rotSpriteStepTitle')} ${CYCLE_DIRECTION_HINT}`}
            {...buildCycleHandlers((delta) =>
              onSetRotAngleDeg(stepOptionCycle(ROTSPRITE_ANGLE_OPTIONS, rotAngleDeg, delta)),
            )}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) < 0.01) return
              e.preventDefault()
              e.stopPropagation()
              const step = e.shiftKey ? 15 : e.altKey ? 1 : 5
              const dir = e.deltaY < 0 ? 1 : -1
              onSetRotAngleDeg(
                Math.max(
                  TOOL_PARAM_BOUNDS.rotSpriteAngle.min,
                  Math.min(TOOL_PARAM_BOUNDS.rotSpriteAngle.max, rotAngleDeg + dir * step),
                ),
              )
            }}
          >
            {rotAngleDeg}°
          </button>
          <button
            type="button"
            className="context-btn"
            data-testid="move-clear"
            title={t('ctxRail.extra.clearCelLabel')}
            aria-label={t('ctxRail.extra.clearCelLabel')}
            onClick={() => {
              if (selection !== null) {
                onClearSelection()
              } else {
                onApplyCelOperation(
                  t('ctxRail.extra.clearCelLabel'),
                  (w, doc) => {
                    clearSelectionInWorking(
                      w,
                      width,
                      { x: 0, y: 0, width, height },
                      doc.palette,
                    )
                  },
                  { clearOffCanvas: true },
                )
              }
            }}
          >
            <Icon name="trash" />
          </button>
        </div>
      ) : null}

      {tool === 'fill' ? (
        <div className="context-group">
          <button
            type="button"
            className={`context-pill-btn ${bucketOptions.contiguous ? 'active' : ''}`}
            title={`${t('ctxRail.fill.contiguous')} / ${t('ctxRail.fill.global')} ${CYCLE_DIRECTION_HINT}`}
            aria-label={`${t('ctxRail.fill.contiguous')} / ${t('ctxRail.fill.global')}`}
            {...buildCycleHandlers(() =>
              onUpdateBucketOptions((o) => {
                const next = !o.contiguous
                notify(
                  next
                    ? t('ctxRail.extra.bucketContigNotify')
                    : t('ctxRail.extra.bucketGlobalNotify'),
                )
                return { ...o, contiguous: next }
              }),
            )}
          >
            {bucketOptions.contiguous ? t('ctxRail.fill.contiguous') : t('ctxRail.fill.global')}
          </button>
          <button
            type="button"
            className={`context-pill-btn ${bucketOptions.fillMode !== 'solid' ? 'active' : ''}`}
            title={`${t('ctxRail.fill.solid')} / ${t('ctxRail.fill.linear')} / ${t('ctxRail.fill.radial')} ${CYCLE_DIRECTION_HINT}`}
            aria-label={t('ctxRail.fill.solid')}
            {...buildCycleHandlers((delta) =>
              onUpdateBucketOptions((o) => {
                const next = stepOptionCycle(BUCKET_FILL_MODE_OPTIONS, o.fillMode, delta)
                const modeLabel =
                  next === 'solid'
                    ? t('ctxRail.fill.solid')
                    : next === 'linear-gradient'
                      ? t('ctxRail.fill.linear')
                      : t('ctxRail.fill.radial')
                notify(t('ctxRail.extra.bucketModeNotify', { mode: modeLabel }))
                return { ...o, fillMode: next }
              }),
            )}
          >
            {bucketOptions.fillMode === 'solid'
              ? t('ctxRail.extra.bucketSolidShort')
              : bucketOptions.fillMode === 'linear-gradient'
                ? t('ctxRail.extra.bucketLinShort')
                : t('ctxRail.extra.bucketRadShort')}
          </button>
          <button
            type="button"
            className={`context-pill-btn tabular ${bucketOptions.tolerance > 0 ? 'active' : ''}`}
            data-testid="bucket-tolerance"
            title={`${t('ctxRail.extra.bucketTolNotify', { val: bucketOptions.tolerance })} ${CYCLE_DIRECTION_HINT}`}
            aria-label={t('ctxRail.extra.bucketTolNotify', { val: bucketOptions.tolerance })}
            {...buildCycleHandlers((delta) =>
              onUpdateBucketOptions((o) => {
                const next = stepOptionCycle(BUCKET_TOLERANCE_OPTIONS, o.tolerance, delta)
                notify(t('ctxRail.extra.bucketTolNotify', { val: next }))
                return { ...o, tolerance: next }
              }),
            )}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) < 0.01) return
              e.preventDefault()
              e.stopPropagation()
              const step = e.shiftKey ? 16 : e.altKey ? 1 : 4
              const dir = e.deltaY < 0 ? 1 : -1
              onUpdateBucketOptions((o) => ({
                ...o,
                tolerance: Math.max(
                  TOOL_PARAM_BOUNDS.tolerance.min,
                  Math.min(TOOL_PARAM_BOUNDS.tolerance.max, o.tolerance + dir * step),
                ),
              }))
            }}
          >
            T{bucketOptions.tolerance}
          </button>
          <button
            type="button"
            className={`context-pill-btn ${bucketOptions.diagonal ? 'active' : ''}`}
            data-testid="bucket-diagonal"
            title={`${t('ctxRail.extra.bucketDiagNotify')} ${CYCLE_DIRECTION_HINT}`}
            aria-label={t('ctxRail.extra.bucketDiagNotify')}
            {...buildCycleHandlers(() =>
              onUpdateBucketOptions((o) => {
                const next = !o.diagonal
                notify(
                  next
                    ? t('ctxRail.extra.bucketDiagNotify')
                    : t('ctxRail.extra.bucket4wayNotify'),
                )
                return { ...o, diagonal: next }
              }),
            )}
          >
            {bucketOptions.diagonal ? t('ctxRail.fill.8way') : t('ctxRail.fill.4way')}
          </button>
          <button
            type="button"
            className={`context-pill-btn ${bucketOptions.samplingMode && bucketOptions.samplingMode !== 'current-layer' ? 'active' : ''}`}
            data-testid="bucket-sampling-mode"
            title={`${t('ctxRail.fill.layer')} / ${t('ctxRail.fill.all')} / ${t('ctxRail.fill.specific')} ${CYCLE_DIRECTION_HINT}`}
            aria-label={t('ctxRail.fill.layer')}
            {...buildCycleHandlers((delta) =>
              onUpdateBucketOptions((o) => {
                const curr = o.samplingMode ?? 'current-layer'
                const next = stepOptionCycle(BUCKET_SAMPLING_MODE_OPTIONS, curr, delta)
                const fallbackLayerId =
                  next === 'specific-layer'
                    ? (o.samplingLayerId ?? documentModel.rootLayerIds[0] ?? activeLayerId)
                    : o.samplingLayerId
                notify(
                  next === 'all-layers'
                    ? t('ctxRail.extra.bucketSourceAllNotify')
                    : next === 'specific-layer'
                      ? t('ctxRail.extra.bucketSourceSpecificNotify')
                      : t('ctxRail.extra.bucketSourceCurrNotify'),
                )
                return {
                  ...o,
                  samplingMode: next,
                  ...(fallbackLayerId !== undefined ? { samplingLayerId: fallbackLayerId } : {}),
                }
              }),
            )}
          >
            {bucketOptions.samplingMode === 'all-layers'
              ? t('ctxRail.fill.all')
              : bucketOptions.samplingMode === 'specific-layer'
                ? t('ctxRail.fill.specific')
                : t('ctxRail.fill.layer')}
          </button>
          {bucketOptions.samplingMode === 'specific-layer' ? (
            <select
              className="context-layer-select"
              data-testid="bucket-sampling-layer"
              aria-label={t('ctxRail.extra.bucketRefLayerAria')}
              value={bucketOptions.samplingLayerId ?? activeLayerId}
              onChange={(e) =>
                onUpdateBucketOptions((o) => ({ ...o, samplingLayerId: e.target.value }))
              }
            >
              {Object.values(documentModel.layers).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          ) : null}
          {bucketOptions.fillMode !== 'solid' ? (
            <button
              type="button"
              className={`context-pill-btn ${bucketOptions.ditherPattern !== 'none' ? 'active' : ''}`}
              data-testid="bucket-gradient-dither"
              title={`${t('ctxRail.extra.ditherCycleTitle')} ${CYCLE_DIRECTION_HINT}`}
              aria-label={t('ctxRail.extra.ditherCycleTitle')}
              {...buildCycleHandlers((delta) =>
                onUpdateBucketOptions((o) => ({
                  ...o,
                  ditherPattern: stepOptionCycle(BUCKET_GRADIENT_DITHER_OPTIONS, o.ditherPattern, delta),
                })),
              )}
            >
              {bucketOptions.ditherPattern === 'none'
                ? t('ctxRail.extra.gradDitherLinear')
                : bucketOptions.ditherPattern === 'bayer-4x4'
                  ? t('ctxRail.extra.gradDitherBayer4')
                  : bucketOptions.ditherPattern === 'noise'
                    ? t('ctxRail.extra.ditherNoise')
                    : t('ctxRail.extra.ditherHLin')}
            </button>
          ) : null}
        </div>
      ) : null}

      {tool === 'selection' ? (
        <div
          className="context-group"
          role="group"
          aria-label={t('selectionBar.quickActions')}
        >
          {onToggleSelectionPanel ? (
            <button
              type="button"
              className={`context-btn ${selectionPanelOpen ? 'active' : ''}`}
              data-testid="sel-panel-toggle"
              aria-pressed={selectionPanelOpen}
              title={t('selectionPanel.toggleAria')}
              aria-label={t('selectionPanel.toggleAria')}
              onClick={onToggleSelectionPanel}
            >
              <Icon name="sliders" />
            </button>
          ) : null}
          <button
            type="button"
            className="context-btn"
            title={`${t('ctxRail.extra.selAllTitle')}${hintKey('edit-select-all')}`}
            aria-label={t('ctxRail.extra.selAllTitle')}
            onClick={onSelectAllLayerContent}
          >
            <Icon name="select-all" />
          </button>
          <button
            type="button"
            className="context-btn"
            title={`${t('ctxRail.extra.selInvertTitle')} (Shift + I)`}
            aria-label={t('ctxRail.extra.selInvertTitle')}
            onClick={() => {
              onUpdateSelection((curr) => invertEditorSelection(curr, width, height))
              notify(t('ctxRail.extra.selInvertedNotify'))
            }}
          >
            <Icon name="invert" />
          </button>
        </div>
      ) : null}

      {selection !== null || canPasteSelection ? (
        <div
          className="context-group"
          role="group"
          aria-label={t('selectionBar.quickActions')}
          data-testid="ctx-selection-actions"
        >
          {selection !== null ? (
            <>
              <button
                type="button"
                className="context-btn"
                data-testid="ctx-sel-copy"
                title={`${t('ctxRail.extra.selCopyTitle')}${hintKey('edit-copy')}`}
                aria-label={t('ctxRail.extra.selCopyTitle')}
                onClick={onCopySelection}
              >
                <Icon name="copy" />
              </button>
              {onCutSelection ? (
                <button
                  type="button"
                  className="context-btn"
                  data-testid="ctx-sel-cut"
                  title={`${t('ctxRail.extra.selCutTitle')}${hintKey('edit-cut')}`}
                  aria-label={t('ctxRail.extra.selCutTitle')}
                  onClick={onCutSelection}
                >
                  <Icon name="cut" />
                </button>
              ) : null}
              {onDuplicateSelection ? (
                <button
                  type="button"
                  className="context-btn"
                  data-testid="ctx-sel-duplicate"
                  title={`${t('ctxRail.extra.selDuplicateTitle')}${hintKey('edit-duplicate')}`}
                  aria-label={t('ctxRail.extra.selDuplicateTitle')}
                  onClick={onDuplicateSelection}
                >
                  <Icon name="duplicate" />
                </button>
              ) : null}
            </>
          ) : null}
          {onPasteSelection ? (
            <button
              type="button"
              className="context-btn"
              data-testid="ctx-sel-paste"
              disabled={!canPasteSelection}
              title={`${t('ctxRail.extra.selPasteTitle')}${hintKey('edit-paste')}`}
              aria-label={t('ctxRail.extra.selPasteTitle')}
              onClick={onPasteSelection}
            >
              <Icon name="paste" />
            </button>
          ) : null}
          {selection !== null ? (
            <button
              type="button"
              className="context-btn"
              data-testid="ctx-sel-clear"
              title={`${t('ctxRail.extra.selClearTitle')} (Del)`}
              aria-label={t('ctxRail.extra.selClearTitle')}
              onClick={onClearSelection}
            >
              <Icon name="trash" />
            </button>
          ) : null}
        </div>
      ) : null}

      {isLightingTool(tool) && lightingToolOptions && onUpdateLightingToolOptions ? (
        <div
          className="context-group lighting-tool-options-group"
          role="group"
          aria-label={t('lightingTool.optionsLabel')}
          data-testid="lighting-tool-options"
        >
          <button
            type="button"
            className={`context-pill-btn ${lightingToolOptions.lightingMode === 'pixelated' ? 'active' : ''}`}
            data-testid="lighting-mode-toggle"
            title={`${
              lightingToolOptions.lightingMode === 'pixelated'
                ? t('fx.mode.pixelated')
                : t('fx.mode.smooth')
            } ${CYCLE_DIRECTION_HINT}`}
            aria-label={t('fx.mode.label')}
            {...buildCycleHandlers(() =>
              onUpdateLightingToolOptions((prev) => ({
                ...prev,
                lightingMode: prev.lightingMode === 'pixelated' ? 'smooth' : 'pixelated',
              })),
            )}
          >
            {lightingToolOptions.lightingMode === 'pixelated' ? 'PX' : 'SM'}
          </button>
          <div className="lighting-glow-color-wrap" title={t('lightingTool.glowColor')}>
            <StudioColorField
              label={t('lightingTool.glowColor')}
              value={lightingToolOptions.glowColor ?? activeColor}
              paletteColors={documentModel.palette.colors}
              recentColors={recentColors}
              testId="lighting-glow-color"
              onChange={(hex) =>
                onUpdateLightingToolOptions((prev) => ({ ...prev, glowColor: hex }))
              }
            />
            {lightingToolOptions.glowColor !== null ? (
              <button
                type="button"
                className="context-pill-btn lighting-reset-color-btn"
                title={t('lightingTool.useActiveColor')}
                aria-label={t('lightingTool.useActiveColor')}
                data-testid="lighting-reset-glow-color"
                onClick={() =>
                  onUpdateLightingToolOptions((prev) => ({ ...prev, glowColor: null }))
                }
              >
                ↺
              </button>
            ) : null}
          </div>
          <RailRangeControl
            value={lightingToolOptions.glowRadius}
            min={TOOL_PARAM_BOUNDS.lightingGlowRadius.min}
            max={TOOL_PARAM_BOUNDS.lightingGlowRadius.max}
            step={TOOL_PARAM_BOUNDS.lightingGlowRadius.step}
            defaultValue={TOOL_PARAM_BOUNDS.lightingGlowRadius.defaultValue}
            glyph="R"
            unit="px"
            title={t('lightingTool.glowRadius')}
            dialogLabel={t('lightingTool.glowRadius')}
            testId="lighting-glow-radius"
            popoverId="lighting-glow-radius-popover"
            active={lightingToolOptions.glowRadius !== TOOL_PARAM_BOUNDS.lightingGlowRadius.defaultValue}
            layout={layout}
            onChange={(val) =>
              onUpdateLightingToolOptions((prev) => ({ ...prev, glowRadius: val }))
            }
          />
          <RailRangeControl
            value={lightingToolOptions.intensity}
            min={TOOL_PARAM_BOUNDS.lightingIntensity.min}
            max={TOOL_PARAM_BOUNDS.lightingIntensity.max}
            step={TOOL_PARAM_BOUNDS.lightingIntensity.step}
            defaultValue={TOOL_PARAM_BOUNDS.lightingIntensity.defaultValue}
            glyph="In"
            unit="%"
            title={t('lightingTool.intensity')}
            dialogLabel={t('lightingTool.intensity')}
            testId="lighting-intensity"
            popoverId="lighting-intensity-popover"
            active={lightingToolOptions.intensity !== TOOL_PARAM_BOUNDS.lightingIntensity.defaultValue}
            layout={layout}
            onChange={(val) =>
              onUpdateLightingToolOptions((prev) => ({ ...prev, intensity: val }))
            }
          />
          {tool === 'light-beam' ? (
            <RailRangeControl
              value={lightingToolOptions.spread}
              min={TOOL_PARAM_BOUNDS.lightingSpread.min}
              max={TOOL_PARAM_BOUNDS.lightingSpread.max}
              step={TOOL_PARAM_BOUNDS.lightingSpread.step}
              defaultValue={TOOL_PARAM_BOUNDS.lightingSpread.defaultValue}
              glyph="Sp"
              unit="°"
              title={t('lightingTool.spread')}
              dialogLabel={t('lightingTool.spread')}
              testId="lighting-beam-spread"
              popoverId="lighting-beam-spread-popover"
              active={lightingToolOptions.spread !== TOOL_PARAM_BOUNDS.lightingSpread.defaultValue}
              layout={layout}
              onChange={(val) =>
                onUpdateLightingToolOptions((prev) => ({ ...prev, spread: val }))
              }
            />
          ) : null}
          <button
            type="button"
            className="context-pill-btn"
            data-testid="lighting-falloff-cycle"
            title={`${t('lightingTool.falloff')}: ${lightingToolOptions.falloff} ${CYCLE_DIRECTION_HINT}`}
            aria-label={t('lightingTool.falloff')}
            {...buildCycleHandlers((delta) =>
              onUpdateLightingToolOptions((prev) => ({
                ...prev,
                falloff: stepOptionCycle(LIGHTING_FALLOFF_OPTIONS, prev.falloff, delta),
              })),
            )}
          >
            {lightingToolOptions.falloff === 'inverse-square'
              ? '1/d²'
              : lightingToolOptions.falloff === 'exponential'
                ? 'Exp'
                : lightingToolOptions.falloff === 'stepped'
                  ? 'Step'
                  : 'Lin'}
          </button>
          <button
            type="button"
            className="context-pill-btn"
            data-testid="lighting-blend-cycle"
            title={`${t('lightingTool.blendMode')}: ${lightingToolOptions.blendMode} ${CYCLE_DIRECTION_HINT}`}
            aria-label={t('lightingTool.blendMode')}
            {...buildCycleHandlers((delta) =>
              onUpdateLightingToolOptions((prev) => ({
                ...prev,
                blendMode: stepOptionCycle(LIGHTING_BLEND_OPTIONS, prev.blendMode, delta),
              })),
            )}
          >
            {lightingToolOptions.blendMode === 'add'
              ? 'Add'
              : lightingToolOptions.blendMode === 'screen'
                ? 'Scr'
                : 'Nrm'}
          </button>
          {onOpenEffectsPanel ? (
            <button
              type="button"
              className="context-btn"
              data-testid="lighting-rail-open-fx"
              title={t('fx.stack.openPanel')}
              aria-label={t('fx.stack.openPanel')}
              onClick={onOpenEffectsPanel}
            >
              <Icon name="fx" />
            </button>
          ) : null}
        </div>
      ) : null}

      <div
        className="context-group context-group-canvas"
        role="group"
        aria-label={t('ctxRail.group.viewExport')}
      >
        <button
          type="button"
          className={`context-btn ${prefs.showPixelGrid ? 'active' : ''}`}
          title={t('ctxRail.toggleGridTitle')}
          aria-label={t('ctxRail.toggleGrid')}
          onClick={() => onUpdatePrefs((p) => ({ ...p, showPixelGrid: !p.showPixelGrid }))}
        >
          <Icon name="grid" />
        </button>
        <button
          type="button"
          className={`context-btn ${prefs.tiledMode ? 'active' : ''}`}
          title={t('ctxRail.toggleTiledTitle')}
          aria-label={t('ctxRail.toggleTiled')}
          onClick={() => onUpdatePrefs((p) => ({ ...p, tiledMode: !p.tiledMode }))}
        >
          <Icon name="tiles" />
        </button>
        <button
          type="button"
          className="context-btn"
          aria-label={t('ctxRail.fitView')}
          title={t('ctxRail.fitViewTitle')}
          onClick={onFitView}
        >
          <Icon name="fit-view" />
        </button>
        <button
          type="button"
          className="context-btn"
          data-testid="export"
          aria-label={t('ctxRail.exportPng')}
          title={t('ctxRail.exportPngTitle')}
          onClick={onExport}
        >
          <Icon name="export" />
        </button>
        {onResetActiveTool ? (
          <button
            type="button"
            className={`context-pill-btn ${isToolModified ? 'active' : ''}`}
            data-testid="rail-reset-tool-btn"
            disabled={!isToolModified}
            title={t('pro.rail.resetTool')}
            aria-label={t('pro.rail.resetTool')}
            onClick={onResetActiveTool}
          >
            ↺
          </button>
        ) : null}
        {layout === 'rail' && onTogglePropertiesPanel ? (
          <button
            type="button"
            className={`context-btn ${propertiesOpen ? 'active' : ''}`}
            data-testid="rail-toggle-properties"
            aria-pressed={propertiesOpen}
            title={t('pro.props.panelTitle')}
            aria-label={t('pro.props.panelTitle')}
            onClick={onTogglePropertiesPanel}
          >
            <Icon name="sliders" />
          </button>
        ) : null}
        {layout === 'rail' ? (
          <div className="stabilizer-anchor">
            <button
              ref={moreBtnRef}
              type="button"
              className={`context-btn ${moreOpen ? 'active' : ''}`}
              data-testid="rail-more-options-btn"
              aria-expanded={moreOpen}
              aria-controls="rail-more-options-popover"
              title={t('pro.rail.moreOptions')}
              aria-label={t('pro.rail.moreOptions')}
              onClick={() => setMoreOpen((v) => !v)}
              onPointerDown={(event) => event.stopPropagation()}
            >
              ···
            </button>
            {moreOpen
              ? createPortal(
                  <div
                    ref={morePopoverRef}
                    id="rail-more-options-popover"
                    className="stabilizer-popover rail-more-popover bevel-panel"
                    role="dialog"
                    aria-label={t('pro.rail.moreOptions')}
                    data-testid="rail-more-options-popover"
                    style={
                      morePlace === null
                        ? undefined
                        : { top: morePlace.top, left: morePlace.left, width: morePlace.width }
                    }
                    onPointerDown={(event) => event.stopPropagation()}
                  >
                    {renderMoreOptionsBody()}
                  </div>,
                  moreBtnRef.current?.closest('.studio') ?? document.querySelector('.studio') ?? document.body,
                )
              : null}
          </div>
        ) : null}
      </div>
      {layout === 'sheet' ? (
        <div className="context-group sheet-more-options-group" data-testid="sheet-more-options">
          {renderMoreOptionsBody()}
        </div>
      ) : null}
    </aside>
  )
}
