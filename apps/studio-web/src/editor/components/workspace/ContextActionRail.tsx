import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { createPortal } from 'react-dom'
import type { ProjectDocument } from '@pxlb/document'
import type { WorkingPixelBuffer } from '@pxlb/engine'
import { formatShortcutForDisplay, resolveKeyboardShortcuts } from '../../config/keyboardShortcuts'
import { isLightingTool } from '../../effects/lightingTools'
import { Icon, type IconName } from '../../icons'
import { useStudioText } from '../../localeContext'
import {
  clearSelectionInWorking,
  flipWorkingBuffer,
  invertEditorSelection,
  rotateWorkingBuffer90,
  type BrushMode,
  type BucketOptions,
  type EditorSelection,
  type ShapeMode,
  type ToolId,
} from '../../model'
import { rotateWorkingBufferAngle, type LiquifyMode } from '../../pixquareTools'
import type { EyedropperSamplingMode } from '../../tools/toolSystem'
import type { WorkspacePreferences } from '../SettingsModal'

export const CONTEXT_SHAPE_VARIANTS: readonly {
  readonly mode: ShapeMode
  readonly icon: IconName
}[] = [
  { mode: 'rect-outline', icon: 'rect' },
  { mode: 'rect-filled', icon: 'rect-filled' },
  { mode: 'ellipse-outline', icon: 'ellipse' },
  { mode: 'ellipse-filled', icon: 'ellipse-filled' },
  { mode: 'polygon-outline', icon: 'polygon' },
  { mode: 'polygon-filled', icon: 'polygon' },
]

export const CONTEXT_BRUSH_PRIMARY_VARIANTS: readonly {
  readonly mode: BrushMode
  readonly icon: IconName
}[] = [
  { mode: 'square', icon: 'rect' },
  { mode: 'round', icon: 'ellipse' },
  { mode: 'dither', icon: 'dither' },
  { mode: 'spray', icon: 'spray' },
  { mode: 'spray-opacity', icon: 'spray-opacity' },
]

export const CONTEXT_BRUSH_OVERFLOW_VARIANTS: readonly {
  readonly mode: BrushMode
  readonly icon: IconName
}[] = [
  { mode: 'jumble', icon: 'tiles' },
  { mode: 'contour', icon: 'lasso' },
  { mode: 'blur', icon: 'blur' },
  { mode: 'custom', icon: 'preset' },
]

export const CONTEXT_ERASER_VARIANTS: readonly {
  readonly mode: 'square' | 'round' | 'spray' | 'spray-opacity'
  readonly icon: IconName
}[] = [
  { mode: 'square', icon: 'rect' },
  { mode: 'round', icon: 'ellipse' },
  { mode: 'spray', icon: 'spray' },
  { mode: 'spray-opacity', icon: 'spray-opacity' },
]

export const CONTEXT_FILL_VARIANTS: readonly {
  readonly mode: BucketOptions['fillMode']
  readonly icon: IconName
}[] = [
  { mode: 'solid', icon: 'fill' },
  { mode: 'linear-gradient', icon: 'gradient-linear' },
  { mode: 'radial-gradient', icon: 'gradient-radial' },
]

export const CONTEXT_LIQUIFY_VARIANTS: readonly LiquifyMode[] = ['push', 'expand', 'shrink']

export interface ContextRailVisibilityInput {
  readonly tool: ToolId
  readonly textEditingOpen: boolean
  readonly hasSelection: boolean
  readonly canPasteSelection: boolean
  readonly hasPanControls: boolean
  readonly hasEffectsPanel: boolean
  readonly propertiesOpen?: boolean | undefined
  readonly propertiesCollapsed?: boolean | undefined
}

export interface ContextRailVisibility {
  readonly showShapeVariants: boolean
  readonly showLineVariants: boolean
  readonly showLiquifyVariants: boolean
  readonly showBrushVariants: boolean
  readonly showEraserVariants: boolean
  readonly showFillVariants: boolean
  readonly showEyedropperActions: boolean
  readonly showPanActions: boolean
  readonly showMoveActions: boolean
  readonly showSelectionTools: boolean
  readonly showSelectionActions: boolean
  readonly showLightingActions: boolean
  readonly showCanvasUtilityGroup: boolean
}

export function resolveContextRailSections(
  input: ContextRailVisibilityInput,
): ContextRailVisibility {
  if (input.textEditingOpen) {
    return {
      showShapeVariants: false,
      showLineVariants: false,
      showLiquifyVariants: false,
      showBrushVariants: false,
      showEraserVariants: false,
      showFillVariants: false,
      showEyedropperActions: false,
      showPanActions: false,
      showMoveActions: false,
      showSelectionTools: false,
      showSelectionActions: false,
      showLightingActions: false,
      showCanvasUtilityGroup: true,
    }
  }
  const hideDuplicatedVariants = Boolean(input.propertiesOpen && !input.propertiesCollapsed)
  return {
    showShapeVariants: input.tool === 'rect' && !hideDuplicatedVariants,
    showLineVariants: input.tool === 'line' && !hideDuplicatedVariants,
    showLiquifyVariants: input.tool === 'liquify' && !hideDuplicatedVariants,
    showBrushVariants: input.tool === 'brush' && !hideDuplicatedVariants,
    showEraserVariants: input.tool === 'eraser' && !hideDuplicatedVariants,
    showFillVariants: input.tool === 'fill' && !hideDuplicatedVariants,
    showEyedropperActions: input.tool === 'eyedropper' && !hideDuplicatedVariants,
    showPanActions: input.tool === 'pan' && input.hasPanControls,
    showMoveActions: input.tool === 'move',
    showSelectionTools: input.tool === 'selection',
    showSelectionActions: input.hasSelection || input.canPasteSelection,
    showLightingActions: isLightingTool(input.tool) && input.hasEffectsPanel,
    showCanvasUtilityGroup: true,
  }
}

export interface ContextActionRailProps {
  readonly tool: ToolId
  readonly textEditingOpen?: boolean | undefined
  readonly shapeMode: ShapeMode
  readonly brushMode: BrushMode
  readonly selection: EditorSelection | null
  readonly bucketOptions: BucketOptions
  readonly width: number
  readonly height: number
  readonly prefs: WorkspacePreferences
  readonly lineCurveMode: boolean
  readonly liquifyMode: LiquifyMode
  readonly rotAngleDeg: number
  readonly notify: (message: string) => void
  readonly onSetShapeMode: (mode: ShapeMode) => void
  readonly onToggleLineCurveMode: () => void
  readonly onSetLiquifyMode: (mode: LiquifyMode) => void
  readonly onSelectBrushMode: (mode: BrushMode) => void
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
  readonly onOpenEffectsPanel?: () => void
  readonly onFlipH?: () => void
  readonly onFlipV?: () => void
  readonly onRotate90?: () => void
  readonly eyedropperSamplingMode?: EyedropperSamplingMode | undefined
  readonly onToggleEyedropperSamplingMode?: (() => void) | undefined
  readonly canvasRotation?: number | undefined
  readonly onZoomToPercent?: ((pct: number) => void) | undefined
  readonly onResetCanvasRotation?: (() => void) | undefined
  readonly propertiesOpen?: boolean | undefined
  readonly propertiesCollapsed?: boolean | undefined
  readonly onTogglePropertiesPanel?: (() => void) | undefined
  readonly layout?: 'rail' | 'sheet' | undefined
}

export function ContextActionRail({
  tool,
  textEditingOpen = false,
  shapeMode,
  brushMode,
  selection,
  bucketOptions,
  width,
  height,
  prefs,
  lineCurveMode,
  liquifyMode,
  rotAngleDeg,
  notify,
  onSetShapeMode,
  onToggleLineCurveMode,
  onSetLiquifyMode,
  onSelectBrushMode,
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
  onOpenEffectsPanel,
  onFlipH,
  onFlipV,
  onRotate90,
  eyedropperSamplingMode = 'composite',
  onToggleEyedropperSamplingMode,
  canvasRotation = 0,
  onZoomToPercent,
  onResetCanvasRotation,
  propertiesOpen = false,
  propertiesCollapsed = false,
  onTogglePropertiesPanel,
  layout = 'rail',
}: ContextActionRailProps) {
  const t = useStudioText()
  const [tipsOpen, setTipsOpen] = useState(false)
  const [tipsPlace, setTipsPlace] = useState<{ top: number; left: number } | null>(null)
  const tipsBtnRef = useRef<HTMLButtonElement>(null)
  const tipsPopoverRef = useRef<HTMLDivElement>(null)

  const sections = resolveContextRailSections({
    tool,
    textEditingOpen,
    hasSelection: selection !== null,
    canPasteSelection,
    hasPanControls: Boolean(onZoomToPercent || onResetCanvasRotation),
    hasEffectsPanel: Boolean(onOpenEffectsPanel),
    propertiesOpen: layout === 'rail' && propertiesOpen,
    propertiesCollapsed,
  })

  useEffect(() => {
    setTipsOpen(false)
  }, [tool, textEditingOpen, sections.showBrushVariants])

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

  const resolvedShortcuts = resolveKeyboardShortcuts(prefs.keyboardShortcuts)
  const hintKey = (id: keyof typeof resolvedShortcuts): string => {
    const b = resolvedShortcuts[id]
    return b ? ` (${formatShortcutForDisplay(b)})` : ''
  }

  const togglePixelPerfect = () => {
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

  const shapeVariantLabel = (mode: ShapeMode): string => {
    switch (mode) {
      case 'rect-outline':
        return `${t('ctxRail.shape.square')} (${t('ctxRail.shapeMode.outline')})`
      case 'rect-filled':
        return `${t('ctxRail.shape.square')} (${t('ctxRail.shapeMode.filled')})`
      case 'ellipse-outline':
        return `${t('ctxRail.shape.circle')} (${t('ctxRail.shapeMode.outline')})`
      case 'ellipse-filled':
        return `${t('ctxRail.shape.circle')} (${t('ctxRail.shapeMode.filled')})`
      case 'polygon-outline':
        return `${t('ctxRail.shape.poly')} (${t('ctxRail.shapeMode.outline')})`
      case 'polygon-filled':
        return `${t('ctxRail.shape.poly')} (${t('ctxRail.shapeMode.filled')})`
    }
  }

  const brushVariantLabel = (mode: BrushMode): string => {
    switch (mode) {
      case 'square':
        return t('ctxRail.brush.square')
      case 'round':
        return t('ctxRail.brush.round')
      case 'dither':
        return t('ctxRail.brush.dither')
      case 'spray':
        return t('ctxRail.brush.spray')
      case 'spray-opacity':
        return t('ctxRail.brush.sprayOpacity')
      case 'jumble':
        return t('ctxRail.brush.jumble')
      case 'contour':
        return t('ctxRail.brush.contour')
      case 'blur':
        return t('ctxRail.brush.blur')
      case 'custom':
        return t('ctxRail.brush.custom')
    }
  }

  const eraserVariantLabel = (mode: 'square' | 'round' | 'spray' | 'spray-opacity'): string => {
    switch (mode) {
      case 'square':
        return t('ctxRail.extra.eraserSquare')
      case 'round':
        return t('ctxRail.extra.eraserRound')
      case 'spray':
        return t('ctxRail.extra.eraserSpray')
      case 'spray-opacity':
        return t('ctxRail.extra.eraserSprayOpacity')
    }
  }

  const fillVariantLabel = (mode: BucketOptions['fillMode']): string => {
    switch (mode) {
      case 'solid':
        return t('ctxRail.fill.solid')
      case 'linear-gradient':
        return t('ctxRail.fill.linear')
      case 'radial-gradient':
        return t('ctxRail.fill.radial')
    }
  }

  return (
    <aside
      className={layout === 'sheet' ? 'context-sheet-controls' : 'context-rail'}
      aria-label={t('ctxRail.aria')}
      data-testid="contextual-menu"
      data-layout={layout}
    >
      {sections.showShapeVariants ? (
        <div className="context-group">
          {CONTEXT_SHAPE_VARIANTS.map(({ mode, icon }) => {
            const label = shapeVariantLabel(mode)
            return (
              <button
                key={mode}
                type="button"
                className={`context-btn ${shapeMode === mode ? 'active' : ''}`}
                data-testid={`shape-mode-${mode}`}
                title={label}
                aria-label={label}
                aria-pressed={shapeMode === mode}
                onClick={() => {
                  onSetShapeMode(mode)
                  notify(label)
                }}
              >
                <Icon name={icon} />
              </button>
            )
          })}
        </div>
      ) : null}

      {sections.showLineVariants ? (
        <div className="context-group">
          <button
            type="button"
            className={`context-btn ${lineCurveMode ? 'active' : ''}`}
            data-testid="line-curve-mode"
            title={t('ctxRail.extra.curveModeTitle')}
            aria-label={t('ctxRail.extra.curveModeAria')}
            aria-pressed={lineCurveMode}
            onClick={onToggleLineCurveMode}
          >
            <Icon name="curve" />
          </button>
        </div>
      ) : null}

      {sections.showLiquifyVariants ? (
        <div className="context-group">
          {CONTEXT_LIQUIFY_VARIANTS.map((m) => {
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
                aria-pressed={liquifyMode === m}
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

      {sections.showBrushVariants ? (
        <div className="context-group">
          {(layout === 'sheet'
            ? [...CONTEXT_BRUSH_PRIMARY_VARIANTS, ...CONTEXT_BRUSH_OVERFLOW_VARIANTS]
            : CONTEXT_BRUSH_PRIMARY_VARIANTS
          ).map(({ mode, icon }) => {
            const label = brushVariantLabel(mode)
            return (
              <button
                key={mode}
                type="button"
                className={`context-btn ${brushMode === mode ? 'active' : ''}`}
                data-testid={`brush-mode-${mode}`}
                title={label}
                aria-label={label}
                aria-pressed={brushMode === mode}
                onClick={() => onSelectBrushMode(mode)}
              >
                <Icon name={icon} />
              </button>
            )
          })}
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
                      {CONTEXT_BRUSH_OVERFLOW_VARIANTS.map(({ mode, icon }) => {
                        const label = brushVariantLabel(mode)
                        return (
                          <button
                            key={mode}
                            type="button"
                            className={`context-btn ${brushMode === mode ? 'active' : ''}`}
                            data-testid={`brush-mode-${mode}`}
                            title={label}
                            aria-label={label}
                            aria-pressed={brushMode === mode}
                            onClick={() => {
                              onSelectBrushMode(mode)
                              setTipsOpen(false)
                            }}
                          >
                            <Icon name={icon} />
                          </button>
                        )
                      })}
                    </div>,
                    tipsBtnRef.current?.closest('.studio') ?? document.querySelector('.studio') ?? document.body,
                  )
                : null}
            </div>
          ) : null}
          <button
            type="button"
            className={`context-btn ${prefs.pixelPerfect ? 'active' : ''}`}
            data-testid="ctx-pixel-perfect"
            aria-pressed={prefs.pixelPerfect}
            title={t('ctxRail.pixelPerfect')}
            aria-label={t('ctxRail.pixelPerfect')}
            onClick={togglePixelPerfect}
          >
            <Icon name="pixel-perfect" />
          </button>
        </div>
      ) : null}

      {sections.showEraserVariants ? (
        <div className="context-group">
          {CONTEXT_ERASER_VARIANTS.map(({ mode, icon }) => {
            const label = eraserVariantLabel(mode)
            const active =
              mode === 'square'
                ? brushMode !== 'round' && brushMode !== 'spray' && brushMode !== 'spray-opacity'
                : brushMode === mode
            return (
              <button
                key={mode}
                type="button"
                className={`context-btn ${active ? 'active' : ''}`}
                data-testid={`eraser-mode-${mode}`}
                title={label}
                aria-label={label}
                aria-pressed={active}
                onClick={() => {
                  onSelectBrushMode(mode)
                  notify(label)
                }}
              >
                <Icon name={icon} />
              </button>
            )
          })}
          <button
            type="button"
            className={`context-btn ${prefs.pixelPerfect ? 'active' : ''}`}
            data-testid="ctx-pixel-perfect"
            aria-pressed={prefs.pixelPerfect}
            title={t('ctxRail.pixelPerfect')}
            aria-label={t('ctxRail.pixelPerfect')}
            onClick={togglePixelPerfect}
          >
            <Icon name="pixel-perfect" />
          </button>
        </div>
      ) : null}

      {sections.showFillVariants ? (
        <div className="context-group">
          {CONTEXT_FILL_VARIANTS.map(({ mode, icon }) => {
            const label = fillVariantLabel(mode)
            return (
              <button
                key={mode}
                type="button"
                className={`context-btn ${bucketOptions.fillMode === mode ? 'active' : ''}`}
                data-testid={`fill-mode-${mode}`}
                title={label}
                aria-label={label}
                aria-pressed={bucketOptions.fillMode === mode}
                onClick={() => {
                  onUpdateBucketOptions((o) => ({ ...o, fillMode: mode }))
                  notify(t('ctxRail.extra.bucketModeNotify', { mode: label }))
                }}
              >
                <Icon name={icon} />
              </button>
            )
          })}
        </div>
      ) : null}

      {sections.showEyedropperActions ? (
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
        </div>
      ) : null}

      {sections.showPanActions ? (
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

      {sections.showMoveActions ? (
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

      {sections.showSelectionTools ? (
        <div
          className="context-group"
          role="group"
          aria-label={t('selectionBar.quickActions')}
        >
          <button
            type="button"
            className="context-btn"
            data-testid="ctx-sel-all"
            title={`${t('ctxRail.extra.selAllTitle')}${hintKey('edit-select-all')}`}
            aria-label={t('ctxRail.extra.selAllTitle')}
            onClick={onSelectAllLayerContent}
          >
            <Icon name="select-all" />
          </button>
          <button
            type="button"
            className="context-btn"
            data-testid="ctx-sel-invert"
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

      {sections.showSelectionActions ? (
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

      {sections.showLightingActions && onOpenEffectsPanel ? (
        <div
          className="context-group"
          role="group"
          aria-label={t('lightingTool.optionsLabel')}
          data-testid="lighting-tool-options"
        >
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
      </div>
    </aside>
  )
}
