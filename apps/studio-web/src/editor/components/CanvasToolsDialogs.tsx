import { useEffect, useRef, useState } from 'react'
import { FloatingToolPanel } from './FloatingToolPanel'
import { StudioModal } from './StudioModal'
import { handleTablistKeyDown } from './tablistKeyboard'
import {
  MAX_VOLUMETRIC_SIZE,
  type ArtworkStats,
  type GridConfig,
  type Guide,
  type Id,
  type PixelColorMode,
} from '@pxlb/document'
import { Icon } from '../icons'
import { useStudioText } from '../localeContext'
import type { BrushMode, DitherPattern, ShadingMode, ShapeMode, ToolId } from '../model'
import type { EyedropperSamplingMode } from '../tools/toolSystem'
import {
  describeToolPresetSummary,
  filterToolPresets,
  resolveToolPresetTarget,
  type ToolPreset,
  type ToolPresetScope,
} from '../tools/toolPresets'
export type { ToolPreset, ToolPresetScope }
import { CANVAS_MIN_EDGE, canvasLimitMessage, canvasSizeWithinLimit, currentMaxCanvasEdge } from '../canvasLimits'
import { UnifiedGridSettings } from '../grid/UnifiedGridSettings'
import { gridConfigFromLegacy, toLegacyGridSnapshot } from '../grid/gridConfig'
import { NumericInput } from '../input/NumericInput'
import { evaluateNumericDraft } from '../input/numericDraft'
import { useNumericField } from '../input/useNumericField'
import type { BrushSpacingMode, CustomBrushStamp, CustomObjectStamp } from '../pixquareTools'
import type { CustomGridOptions, IsometricGridOptions, PerspectiveGuideOptions } from '../render'
import { DEFAULT_ARTWORK_STATS, formatTimeSpent, normalizeArtworkStats } from '../stats'

export interface CanvasResizeDialogProps {
  readonly open: boolean
  readonly currentWidth: number
  readonly currentHeight: number
  readonly isVolumetric?: boolean
  readonly onApply: (opts: {
    width: number
    height: number
    offsetX: number
    offsetY: number
    rescale: boolean
  }) => void
  readonly onClose: () => void
}

export function CanvasResizeDialog({
  open,
  currentWidth,
  currentHeight,
  isVolumetric = false,
  onApply,
  onClose,
}: CanvasResizeDialogProps) {
  const t = useStudioText()
  const [anchorX, setAnchorX] = useState<0 | 1 | 2>(1) // 0=left, 1=center, 2=right
  const [anchorY, setAnchorY] = useState<0 | 1 | 2>(1)
  const [lockAspect, setLockAspect] = useState(false)
  const [rescale, setRescale] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const lastEditedAxisRef = useRef<'width' | 'height'>('width')
  const maxEdge = isVolumetric ? MAX_VOLUMETRIC_SIZE : currentMaxCanvasEdge()
  const widthField = useNumericField(
    currentWidth,
    { min: CANVAS_MIN_EDGE, max: maxEdge, integer: true },
    1,
    open,
  )
  const heightField = useNumericField(
    currentHeight,
    { min: CANVAS_MIN_EDGE, max: maxEdge, integer: true },
    1,
    open,
  )

  useEffect(() => {
    if (open) {
      setFormError(null)
      lastEditedAxisRef.current = 'width'
    }
  }, [open, currentWidth, currentHeight])

  if (!open) return null

  const computeLockedPairValue = (sourceAxis: 'width' | 'height', value: number): number => {
    if (sourceAxis === 'width' && currentWidth > 0) {
      return Math.max(
        CANVAS_MIN_EDGE,
        Math.min(maxEdge, Math.round((value * currentHeight) / currentWidth)),
      )
    }
    if (sourceAxis === 'height' && currentHeight > 0) {
      return Math.max(
        CANVAS_MIN_EDGE,
        Math.min(maxEdge, Math.round((value * currentWidth) / currentHeight)),
      )
    }
    return sourceAxis === 'width' ? currentHeight : currentWidth
  }

  const syncAspectFromDraft = (sourceAxis: 'width' | 'height', draftText: string): void => {
    const parsed = evaluateNumericDraft(draftText, {
      min: CANVAS_MIN_EDGE,
      max: maxEdge,
      integer: true,
    })
    if (!parsed.ok) return
    const paired = computeLockedPairValue(sourceAxis, parsed.value)
    if (sourceAxis === 'width') {
      heightField.setDraft(String(paired))
    } else {
      widthField.setDraft(String(paired))
    }
  }

  const widthCommit = Number(widthField.draft)
  const heightCommit = Number(heightField.draft)
  const widthReady =
    Number.isInteger(widthCommit) && widthCommit >= CANVAS_MIN_EDGE && widthCommit <= maxEdge
  const heightReady =
    Number.isInteger(heightCommit) && heightCommit >= CANVAS_MIN_EDGE && heightCommit <= maxEdge
  const width = widthReady ? widthCommit : currentWidth
  const height = heightReady ? heightCommit : currentHeight
  const sizeWithinLimit = isVolumetric
    ? width <= MAX_VOLUMETRIC_SIZE && height <= MAX_VOLUMETRIC_SIZE
    : canvasSizeWithinLimit(width, height, maxEdge)
  const overLimit =
    (Number.isInteger(widthCommit) && widthCommit > maxEdge) ||
    (Number.isInteger(heightCommit) && heightCommit > maxEdge) ||
    (widthReady && heightReady && !sizeWithinLimit)

  function applyResize(): void {
    let resolvedW: number
    let resolvedH: number
    if (lockAspect && lastEditedAxisRef.current === 'width') {
      const nextWidth = widthField.validate()
      if (!nextWidth.ok) {
        setFormError(nextWidth.message)
        return
      }
      resolvedW = nextWidth.value
      resolvedH = computeLockedPairValue('width', resolvedW)
      heightField.setDraft(String(resolvedH))
    } else if (lockAspect && lastEditedAxisRef.current === 'height') {
      const nextHeight = heightField.validate()
      if (!nextHeight.ok) {
        setFormError(nextHeight.message)
        return
      }
      resolvedH = nextHeight.value
      resolvedW = computeLockedPairValue('height', resolvedH)
      widthField.setDraft(String(resolvedW))
    } else {
      const nextWidth = widthField.validate()
      const nextHeight = heightField.validate()
      if (!nextWidth.ok) {
        setFormError(nextWidth.message)
        return
      }
      if (!nextHeight.ok) {
        setFormError(nextHeight.message)
        return
      }
      resolvedW = nextWidth.value
      resolvedH = nextHeight.value
    }

    const validBounds = isVolumetric
      ? resolvedW >= CANVAS_MIN_EDGE &&
        resolvedW <= MAX_VOLUMETRIC_SIZE &&
        resolvedH >= CANVAS_MIN_EDGE &&
        resolvedH <= MAX_VOLUMETRIC_SIZE
      : canvasSizeWithinLimit(resolvedW, resolvedH, maxEdge)
    if (!validBounds) {
      setFormError(canvasLimitMessage(maxEdge))
      return
    }
    const effectiveRescale = isVolumetric ? false : rescale
    const offsetX = effectiveRescale
      ? 0
      : anchorX === 0
        ? 0
        : anchorX === 1
          ? Math.floor((resolvedW - currentWidth) / 2)
          : resolvedW - currentWidth
    const offsetY = effectiveRescale
      ? 0
      : anchorY === 0
        ? 0
        : anchorY === 1
          ? Math.floor((resolvedH - currentHeight) / 2)
          : resolvedH - currentHeight
    setFormError(null)
    onApply({
      width: resolvedW,
      height: resolvedH,
      offsetX,
      offsetY,
      rescale: effectiveRescale,
    })
    onClose()
  }

  const offsetX =
    anchorX === 0 ? 0 : anchorX === 1 ? Math.floor((width - currentWidth) / 2) : width - currentWidth
  const offsetY =
    anchorY === 0 ? 0 : anchorY === 1 ? Math.floor((height - currentHeight) / 2) : height - currentHeight

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      backdropClassName="gallery-backdrop"
      backdropTestId="canvas-resize-dialog"
      role="dialog"
      ariaLabel={t('resize.title', { w: currentWidth, h: currentHeight })}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="resize" />
          <span>{t('resize.title', { w: currentWidth, h: currentHeight })}</span>
          <button type="button" className="mini-button" title={t('canvasTools.extra.closeResizeAria')} aria-label={t('canvasTools.extra.closeResizeAria')} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div className="export-body">
          <div className="settings-group">
            <label className="select-row">
              <span>{t('canvasTools.extra.widthRange', { max: maxEdge })}</span>
              <input
                {...widthField.inputProps}
                data-testid="resize-width"
                aria-label={t('canvasTools.extra.resizeWidthAria')}
                onChange={(event) => {
                  lastEditedAxisRef.current = 'width'
                  widthField.inputProps.onChange(event)
                  if (lockAspect) {
                    syncAspectFromDraft('width', event.target.value)
                  }
                }}
                onBlur={() => {
                  widthField.inputProps.onBlur()
                  if (!lockAspect) return
                  syncAspectFromDraft('width', widthField.draft)
                }}
                onKeyDown={(event) => {
                  lastEditedAxisRef.current = 'width'
                  widthField.inputProps.onKeyDown(event)
                  if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && lockAspect) {
                    const curr = evaluateNumericDraft(widthField.draft, { integer: true })
                    const start = curr.ok ? curr.value : currentWidth
                    const stepped = start + (event.key === 'ArrowUp' ? 1 : -1)
                    if (stepped >= CANVAS_MIN_EDGE && stepped <= maxEdge) {
                      heightField.setDraft(String(computeLockedPairValue('width', stepped)))
                    }
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    applyResize()
                  }
                }}
              />
            </label>
            <label className="select-row">
              <span>{t('canvasTools.extra.heightRange', { max: maxEdge })}</span>
              <input
                {...heightField.inputProps}
                data-testid="resize-height"
                aria-label={t('canvasTools.extra.resizeHeightAria')}
                onChange={(event) => {
                  lastEditedAxisRef.current = 'height'
                  heightField.inputProps.onChange(event)
                  if (lockAspect) {
                    syncAspectFromDraft('height', event.target.value)
                  }
                }}
                onBlur={() => {
                  heightField.inputProps.onBlur()
                  if (!lockAspect) return
                  syncAspectFromDraft('height', heightField.draft)
                }}
                onKeyDown={(event) => {
                  lastEditedAxisRef.current = 'height'
                  heightField.inputProps.onKeyDown(event)
                  if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && lockAspect) {
                    const curr = evaluateNumericDraft(heightField.draft, { integer: true })
                    const start = curr.ok ? curr.value : currentHeight
                    const stepped = start + (event.key === 'ArrowUp' ? 1 : -1)
                    if (stepped >= CANVAS_MIN_EDGE && stepped <= maxEdge) {
                      widthField.setDraft(String(computeLockedPairValue('height', stepped)))
                    }
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    applyResize()
                  }
                }}
              />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={lockAspect}
                onChange={(e) => {
                  const checked = e.target.checked
                  setLockAspect(checked)
                  if (checked) {
                    const axis = lastEditedAxisRef.current
                    syncAspectFromDraft(
                      axis,
                      axis === 'width' ? widthField.draft : heightField.draft,
                    )
                  }
                }}
              />
              <span>{t('resize.lockAspect')}</span>
            </label>
            {!isVolumetric ? (
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={rescale}
                  onChange={(e) => setRescale(e.target.checked)}
                />
                <span>{t('canvasTools.extra.rescalePixels')}</span>
              </label>
            ) : null}
            {!isVolumetric && !rescale ? (
              <div className="select-row">
                <span>
                  {t('canvasTools.extra.anchorXYTitle', {
                    x: offsetX >= 0 ? `+${offsetX}` : offsetX,
                    y: offsetY >= 0 ? `+${offsetY}` : offsetY,
                  })}
                </span>
                <div className="anchor-grid-3x3">
                  {([0, 1, 2] as const).map((ay) =>
                    ([0, 1, 2] as const).map((ax) => (
                      <button
                        key={`${ax}-${ay}`}
                        type="button"
                        className={anchorX === ax && anchorY === ay ? 'active' : ''}
                        aria-label={t('canvasTools.extra.anchorXYAria', { x: ax, y: ay })}
                        onClick={() => {
                          setAnchorX(ax)
                          setAnchorY(ay)
                        }}
                      >
                        •
                      </button>
                    )),
                  )}
                </div>
              </div>
            ) : null}
            <button
              type="button"
              className="button button-accent full-width-btn"
              data-testid="resize-apply"
              onClick={applyResize}
            >
              {t('resize.submitBtn')}
            </button>
            {formError !== null || overLimit ? (
              <p className="panel-note" data-testid="resize-limit-error">
                {formError ?? canvasLimitMessage(maxEdge)}
              </p>
            ) : (
              <p className="panel-note" data-testid="resize-size-limit">
                {t('gallery.extra.maxDevice', { max: maxEdge })}
              </p>
            )}
          </div>
        </div>
      </div>
    </StudioModal>
  )
}

export interface GuideLinesGridsDialogProps {
  readonly open: boolean
  readonly docWidth: number
  readonly docHeight: number
  readonly guides: readonly Guide[]
  readonly snapToGuides: boolean
  readonly customGrid: CustomGridOptions
  readonly isometricGrid: IsometricGridOptions
  readonly gridConfig?: GridConfig | undefined
  readonly showPixelGrid?: boolean | undefined
  readonly pixelSnap?: boolean | undefined
  readonly freehandSnap?: boolean | undefined
  readonly gridThreshold?: number | undefined
  readonly perspectiveGuides: PerspectiveGuideOptions
  readonly onToggleSnapToGuides: (val: boolean) => void
  readonly onAddGuide: (orientation: 'horizontal' | 'vertical', position: number) => void
  readonly onUpdateGuide?: ((id: Id, position: number) => void) | undefined
  readonly onRemoveGuide: (id: Id) => void
  readonly onReplaceGuides?:
    | ((
        guides: readonly { readonly orientation: 'horizontal' | 'vertical'; readonly position: number }[],
        label?: string,
      ) => void)
    | undefined
  readonly onUpdateCustomGrid: (next: CustomGridOptions) => void
  readonly onUpdateIsometricGrid: (next: IsometricGridOptions) => void
  readonly onUpdateGridConfig?: ((next: GridConfig) => void) | undefined
  readonly onTogglePixelGrid?: ((val: boolean) => void) | undefined
  readonly onTogglePixelSnap?: ((val: boolean) => void) | undefined
  readonly onToggleFreehandSnap?: ((val: boolean) => void) | undefined
  readonly onChangeGridThreshold?: ((val: number) => void) | undefined
  readonly onUpdatePerspectiveGuides: (next: PerspectiveGuideOptions) => void
  readonly onEditPerspectiveGuides?: (() => void) | undefined
  readonly onClose: () => void
}

export function GuideLinesGridsDialog({
  open,
  docWidth,
  docHeight,
  guides,
  snapToGuides,
  customGrid,
  isometricGrid,
  gridConfig,
  showPixelGrid,
  pixelSnap,
  freehandSnap,
  gridThreshold,
  perspectiveGuides,
  onToggleSnapToGuides,
  onAddGuide,
  onUpdateGuide,
  onRemoveGuide,
  onReplaceGuides,
  onUpdateCustomGrid,
  onUpdateIsometricGrid,
  onUpdateGridConfig,
  onTogglePixelGrid,
  onTogglePixelSnap,
  onToggleFreehandSnap,
  onChangeGridThreshold,
  onUpdatePerspectiveGuides,
  onEditPerspectiveGuides,
  onClose,
}: GuideLinesGridsDialogProps) {
  const t = useStudioText()
  const [tab, setTab] = useState<'grids' | 'guides'>('grids')
  const [newGuidePos, setNewGuidePos] = useState(Math.round(docWidth / 2))

  return (
    <FloatingToolPanel
      open={open}
      title={t('guides.title')}
      anchorSelector="[data-testid='additional-tools']"
      positionKey="guides-grids"
      testId="guides-grids-dialog"
      onClose={onClose}
    >
      <div
        className="settings-tabs guides-panel-tabs"
        role="tablist"
        aria-label={t('guides.title')}
        onKeyDown={(e) =>
          handleTablistKeyDown(e, ['grids', 'guides'] as const, tab, setTab)
        }
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'grids'}
          tabIndex={tab === 'grids' ? 0 : -1}
          className={`settings-tab ${tab === 'grids' ? 'active' : ''}`}
          onClick={() => setTab('grids')}
        >
          {t('guides.tab.grids')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'guides'}
          tabIndex={tab === 'guides' ? 0 : -1}
          className={`settings-tab ${tab === 'guides' ? 'active' : ''}`}
          onClick={() => setTab('guides')}
        >
          {t('guides.tab.lines')}
        </button>
      </div>
      {tab === 'guides' ? (
        <div className="settings-group">
          <label className="check-row">
            <input
              type="checkbox"
              checked={snapToGuides}
              onChange={(e) => onToggleSnapToGuides(e.target.checked)}
            />
            <span>{t('guides.snap')}</span>
          </label>
          {freehandSnap !== undefined && onToggleFreehandSnap !== undefined ? (
            <label className="check-row">
              <input
                type="checkbox"
                data-testid="guides-freehand-snap-toggle"
                checked={freehandSnap}
                onChange={(e) => onToggleFreehandSnap(e.target.checked)}
              />
              <span>{t('grid.freehandSnap')}</span>
            </label>
          ) : null}
          <div className="select-row">
            <span>{t('guides.addAt')}</span>
            <div className="color-chip-row guides-add-row">
              <NumericInput
                min={0}
                max={Math.max(docWidth, docHeight)}
                value={newGuidePos}
                aria-label={t('canvasTools.extra.guidePosAria')}
                onCommit={setNewGuidePos}
              />
              <button type="button" className="button" onClick={() => onAddGuide('vertical', newGuidePos)}>
                {t('guides.addVert')}
              </button>
              <button type="button" className="button" onClick={() => onAddGuide('horizontal', newGuidePos)}>
                {t('guides.addHoriz')}
              </button>
            </div>
          </div>
          {onReplaceGuides ? (
            <div className="select-row guides-presets-row">
              <span>{t('guides.presets')}</span>
              <div className="guides-presets-actions">
                <button
                  type="button"
                  className="mini-button"
                  data-testid="guide-preset-center"
                  onClick={() =>
                    onReplaceGuides(
                      [
                        { orientation: 'vertical', position: Math.round(docWidth / 2) },
                        { orientation: 'horizontal', position: Math.round(docHeight / 2) },
                      ],
                      t('guides.preset.center'),
                    )
                  }
                >
                  {t('guides.preset.center')}
                </button>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="guide-preset-thirds"
                  onClick={() =>
                    onReplaceGuides(
                      [
                        { orientation: 'vertical', position: Math.round(docWidth / 3) },
                        { orientation: 'vertical', position: Math.round((docWidth * 2) / 3) },
                        { orientation: 'horizontal', position: Math.round(docHeight / 3) },
                        { orientation: 'horizontal', position: Math.round((docHeight * 2) / 3) },
                      ],
                      t('guides.preset.thirds'),
                    )
                  }
                >
                  {t('guides.preset.thirds')}
                </button>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="guide-preset-clear"
                  disabled={guides.length === 0}
                  onClick={() => onReplaceGuides([], t('guides.preset.clearAll'))}
                >
                  {t('guides.preset.clearAll')}
                </button>
              </div>
            </div>
          ) : null}
          <div className="guides-list">
            {guides.length === 0 ? (
              <p className="panel-note">{t('guides.noneLines')}</p>
            ) : (
              guides.map((g, idx) => {
                const axisLabel =
                  g.orientation === 'vertical'
                    ? t('guides.orient.vertical')
                    : t('guides.orient.horizontal')
                const limit = g.orientation === 'vertical' ? docWidth : docHeight
                return (
                  <div key={g.id} className="guide-row" data-testid={`guide-row-${idx}`}>
                    <span className="guide-row-axis">{axisLabel}</span>
                    {onUpdateGuide ? (
                      <div className="guide-row-edit">
                        <NumericInput
                          min={0}
                          max={limit}
                          value={g.position}
                          className="guide-pos-input"
                          data-testid={`guide-pos-input-${idx}`}
                          aria-label={t('guides.editPosAria', { axis: axisLabel })}
                          onCommit={(pos) => onUpdateGuide(g.id, pos)}
                        />
                        <span className="guide-row-unit">px</span>
                      </div>
                    ) : (
                      <span className="tabular">
                        {g.orientation === 'vertical'
                          ? t('canvasTools.extra.guideVert', { pos: g.position })
                          : t('canvasTools.extra.guideHoriz', { pos: g.position })}
                      </span>
                    )}
                    <button
                      type="button"
                      className="mini-button"
                      data-testid={`guide-delete-${idx}`}
                      title={t('common.delete')}
                      aria-label={t('common.delete')}
                      onClick={() => onRemoveGuide(g.id)}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>
      ) : null}

      {tab === 'grids' ? (
        <UnifiedGridSettings
          config={gridConfig ?? gridConfigFromLegacy(customGrid, isometricGrid)}
          onChange={(nextGrid) => {
            if (onUpdateGridConfig) {
              onUpdateGridConfig(nextGrid)
              return
            }
            const legacy = toLegacyGridSnapshot(nextGrid)
            onUpdateCustomGrid(legacy.customGrid)
            onUpdateIsometricGrid(legacy.isometricGrid)
          }}
          docWidth={docWidth}
          docHeight={docHeight}
          showPixelGrid={showPixelGrid}
          onTogglePixelGrid={onTogglePixelGrid}
          pixelSnap={pixelSnap}
          onTogglePixelSnap={onTogglePixelSnap}
          freehandSnap={freehandSnap}
          onToggleFreehandSnap={onToggleFreehandSnap}
          gridThreshold={gridThreshold}
          onChangeGridThreshold={onChangeGridThreshold}
          perspectiveGuides={perspectiveGuides}
          onUpdatePerspectiveGuides={onUpdatePerspectiveGuides}
          onEditPerspectiveGuides={onEditPerspectiveGuides}
        />
      ) : null}
    </FloatingToolPanel>
  )
}

interface ToolPresetsPopoverProps {
  readonly open: boolean
  readonly activeTool?: ToolId | undefined
  readonly documentId?: string | undefined
  readonly presets: readonly ToolPreset[]
  readonly customBrushes: readonly CustomBrushStamp[]
  readonly activeCustomBrushId: string | null
  readonly customObjects?: readonly CustomObjectStamp[]
  readonly activeCustomObjectId?: string | null
  readonly canCaptureBrush: boolean
  readonly onSaveCurrentPreset: (name: string, scope?: ToolPresetScope) => void
  readonly onApplyPreset: (preset: ToolPreset) => void
  readonly onDuplicatePreset?: ((id: string) => void) | undefined
  readonly onRenamePreset?: ((id: string, nextName: string) => void) | undefined
  readonly onDeletePreset: (id: string) => void
  readonly onImportPresetsJson?: ((rawJson: string) => void) | undefined
  readonly onExportPresetsJson?: (() => void) | undefined
  readonly onCaptureCustomBrush: (
    name: string,
    opts?: { readonly collection?: string; readonly spacingMode?: BrushSpacingMode; readonly spacingPx?: number },
  ) => void
  readonly onSelectCustomBrush: (id: string) => void
  readonly onDeleteCustomBrush: (id: string) => void
  readonly onImportPxbr?: (bytes: Uint8Array) => void
  readonly onExportPxbr?: () => void
  readonly onCaptureCustomObject?: (name: string, collection?: string) => void
  readonly onSelectCustomObject?: (id: string) => void
  readonly onDeleteCustomObject?: (id: string) => void
  readonly onImportPxpc?: (bytes: Uint8Array) => void
  readonly onExportPxpc?: () => void
  readonly onClose: () => void
}

export function ToolPresetsPopover({
  open,
  activeTool = 'brush',
  documentId,
  presets,
  customBrushes,
  activeCustomBrushId,
  customObjects = [],
  activeCustomObjectId = null,
  canCaptureBrush,
  onSaveCurrentPreset,
  onApplyPreset,
  onDuplicatePreset,
  onRenamePreset,
  onDeletePreset,
  onImportPresetsJson,
  onExportPresetsJson,
  onCaptureCustomBrush,
  onSelectCustomBrush,
  onDeleteCustomBrush,
  onImportPxbr,
  onExportPxbr,
  onCaptureCustomObject,
  onSelectCustomObject,
  onDeleteCustomObject,
  onImportPxpc,
  onExportPxpc,
  onClose,
}: ToolPresetsPopoverProps) {
  const t = useStudioText()
  const defaultCollection = t('canvasTools.extra.defaultCollection')
  const ALL_COLLECTION = '__all__'
  const [name, setName] = useState('')
  const [presetScope, setPresetScope] = useState<'global' | 'document'>('global')
  const [presetToolFilter, setPresetToolFilter] = useState<'all' | 'current'>('all')
  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [collectionDraft, setCollectionDraft] = useState(defaultCollection)
  const [collectionFilter, setCollectionFilter] = useState(ALL_COLLECTION)
  const [spacingMode, setSpacingMode] = useState<BrushSpacingMode>('continuous')
  const [spacingPx, setSpacingPx] = useState(4)
  const [tab, setTab] = useState<'presets' | 'brushes' | 'objects'>('presets')
  const pxbrInputRef = useRef<HTMLInputElement | null>(null)
  const pxpcInputRef = useRef<HTMLInputElement | null>(null)
  const presetsJsonInputRef = useRef<HTMLInputElement | null>(null)

  if (!open) return null

  const filteredPresets = filterToolPresets(presets, {
    toolFilter: presetToolFilter === 'current' ? activeTool : 'all',
    documentId,
    includeBuiltIns: true,
  })
  const brushCollections = [ALL_COLLECTION, ...Array.from(new Set(customBrushes.map((b) => b.collection || defaultCollection)))]
  const filteredBrushes =
    collectionFilter === ALL_COLLECTION
      ? customBrushes
      : customBrushes.filter((b) => (b.collection || defaultCollection) === collectionFilter)
  const objCollections = [ALL_COLLECTION, ...Array.from(new Set(customObjects.map((o) => o.collection || defaultCollection)))]
  const filteredObjects =
    collectionFilter === ALL_COLLECTION
      ? customObjects
      : customObjects.filter((o) => (o.collection || defaultCollection) === collectionFilter)

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      backdropClassName="gallery-backdrop"
      backdropTestId="presets-brushes-dialog"
      role="dialog"
      ariaLabel={t('presets.title')}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="preset" />
          <span>{t('presets.title')}</span>
          <button type="button" className="mini-button" title={t('canvasTools.extra.closePresetsAria')} aria-label={t('canvasTools.extra.closePresetsAria')} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div
          className="settings-tabs"
          role="tablist"
          aria-label={t('presets.title')}
          onKeyDown={(e) =>
            handleTablistKeyDown(
              e,
              [
                'presets',
                'brushes',
                ...(onCaptureCustomObject !== undefined ? (['objects'] as const) : []),
              ] as const,
              tab,
              setTab,
            )
          }
        >
          <button type="button" role="tab" aria-selected={tab === 'presets'} tabIndex={tab === 'presets' ? 0 : -1} className={`settings-tab ${tab === 'presets' ? 'active' : ''}`} onClick={() => setTab('presets')}>
            {t('presets.tab.presets')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'brushes'} tabIndex={tab === 'brushes' ? 0 : -1} className={`settings-tab ${tab === 'brushes' ? 'active' : ''}`} onClick={() => setTab('brushes')}>
            {t('presets.tab.brushes', { count: customBrushes.length })}
          </button>
          {onCaptureCustomObject !== undefined ? (
            <button type="button" role="tab" aria-selected={tab === 'objects'} tabIndex={tab === 'objects' ? 0 : -1} className={`settings-tab ${tab === 'objects' ? 'active' : ''}`} onClick={() => setTab('objects')}>
              {t('presets.tab.objects', { count: customObjects.length })}
            </button>
          ) : null}
        </div>
        <div className="export-body">
          {tab === 'presets' ? (
            <div className="settings-group">
              <div className="select-row">
                <input
                  type="text"
                  data-testid="preset-name-input"
                  placeholder={t('canvasTools.extra.presetNamePlaceholder')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                {documentId ? (
                  <select
                    data-testid="preset-scope-select"
                    aria-label={t('pro.presets.scope')}
                    value={presetScope}
                    onChange={(e) => setPresetScope(e.target.value as 'global' | 'document')}
                  >
                    <option value="global">{t('pro.presets.scopeGlobal')}</option>
                    <option value="document">{t('pro.presets.scopeDocument')}</option>
                  </select>
                ) : null}
                <button
                  type="button"
                  className="button button-accent"
                  data-testid="preset-save-btn"
                  onClick={() => {
                    onSaveCurrentPreset(
                      name.trim() || t('canvasTools.extra.defaultPreset', { n: presets.length + 1 }),
                      presetScope,
                    )
                    setName('')
                  }}
                >
                  {t('presets.saveCurrent')}
                </button>
              </div>
              <div className="settings-inline-actions preset-toolbar-row">
                <div className="preset-filter-tabs" role="group" aria-label={t('pro.presets.filterTool')}>
                  <button
                    type="button"
                    className={`mini-button ${presetToolFilter === 'all' ? 'active' : ''}`}
                    data-testid="preset-filter-all"
                    onClick={() => setPresetToolFilter('all')}
                  >
                    {t('common.all')}
                  </button>
                  <button
                    type="button"
                    className={`mini-button ${presetToolFilter === 'current' ? 'active' : ''}`}
                    data-testid="preset-filter-current"
                    onClick={() => setPresetToolFilter('current')}
                  >
                    {t('pro.presets.currentTool')}
                  </button>
                </div>
                {onImportPresetsJson ? (
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="preset-import-btn"
                    onClick={() => presetsJsonInputRef.current?.click()}
                  >
                    {t('pro.presets.importJson')}
                  </button>
                ) : null}
                {onExportPresetsJson && presets.length > 0 ? (
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="preset-export-btn"
                    onClick={onExportPresetsJson}
                  >
                    {t('pro.presets.exportJson')}
                  </button>
                ) : null}
                <input
                  ref={presetsJsonInputRef}
                  className="hidden-input"
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file && onImportPresetsJson) {
                      void file.text().then((txt) => onImportPresetsJson(txt))
                    }
                    e.target.value = ''
                  }}
                />
              </div>
              <div className="guides-list">
                {filteredPresets.length === 0 ? (
                  <p className="panel-note">{t('presets.emptyPresets')}</p>
                ) : (
                  filteredPresets.map((p) => {
                    const targetTool = resolveToolPresetTarget(p)
                    const previewSize = Math.max(4, Math.min(18, Math.round(p.brushSize * 2 + 2)))
                    const isRenaming = renamingPresetId === p.id
                    return (
                      <div key={p.id} className="guide-row preset-card-row" data-testid={`preset-row-${p.id}`}>
                        {isRenaming ? (
                          <div className="preset-rename-row">
                            <input
                              type="text"
                              data-testid={`preset-rename-input-${p.id}`}
                              value={renameDraft}
                              autoFocus
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  if (renameDraft.trim()) onRenamePreset?.(p.id, renameDraft.trim())
                                  setRenamingPresetId(null)
                                } else if (e.key === 'Escape') {
                                  setRenamingPresetId(null)
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="mini-button active"
                              data-testid={`preset-rename-save-${p.id}`}
                              onClick={() => {
                                if (renameDraft.trim()) onRenamePreset?.(p.id, renameDraft.trim())
                                setRenamingPresetId(null)
                              }}
                            >
                              {t('common.apply')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="preset-load-btn"
                            data-testid={`preset-apply-${p.id}`}
                            onClick={() => {
                              onApplyPreset(p)
                              onClose()
                            }}
                          >
                            <span className="preset-preview-chip" aria-hidden="true">
                              <span
                                className={`preset-preview-dot ${p.brushMode === 'square' || targetTool === 'rect' ? 'is-square' : 'is-round'}`}
                                style={{
                                  width: `${previewSize}px`,
                                  height: `${previewSize}px`,
                                  opacity: Math.max(0.25, p.opacity / 100),
                                }}
                              />
                            </span>
                            <span className="preset-card-text">
                              <strong>
                                {p.name}
                                {p.builtIn ? ` · ${t('pro.presets.builtInTag')}` : ''}
                                {p.scope === 'document' ? ` · ${t('pro.presets.docTag')}` : ''}
                              </strong>
                              <span className="tabular">
                                {targetTool} · {describeToolPresetSummary(p)}
                              </span>
                            </span>
                          </button>
                        )}
                        <div className="preset-row-actions">
                          {onDuplicatePreset ? (
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`preset-duplicate-${p.id}`}
                              title={t('pro.presets.duplicate')}
                              aria-label={t('pro.presets.duplicate')}
                              onClick={() => onDuplicatePreset(p.id)}
                            >
                              <Icon name="duplicate" />
                            </button>
                          ) : null}
                          {!p.builtIn && onRenamePreset ? (
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`preset-rename-${p.id}`}
                              title={t('pro.presets.rename')}
                              aria-label={t('pro.presets.rename')}
                              onClick={() => {
                                setRenamingPresetId(p.id)
                                setRenameDraft(p.name)
                              }}
                            >
                              <Icon name="edit" />
                            </button>
                          ) : null}
                          {!p.builtIn ? (
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`preset-delete-${p.id}`}
                              title={t('common.delete')}
                              aria-label={t('common.delete')}
                              onClick={() => onDeletePreset(p.id)}
                            >
                              <Icon name="trash" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          ) : tab === 'brushes' ? (
            <div className="settings-group">
              <div className="select-row">
                <input
                  type="text"
                  placeholder={t('canvasTools.extra.brushNamePlaceholder')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <input
                  type="text"
                  placeholder={t('canvasTools.extra.collectionPlaceholder')}
                  aria-label={t('canvasTools.extra.brushCollectionAria')}
                  value={collectionDraft}
                  onChange={(e) => setCollectionDraft(e.target.value)}
                />
              </div>
              <div className="select-row">
                <span>{t('presets.spacing')}</span>
                <div className="layer-props-pair">
                  <select
                    aria-label={t('canvasTools.extra.brushSpacingAria')}
                    data-testid="custom-brush-spacing-mode"
                    value={spacingMode}
                    onChange={(e) => setSpacingMode(e.target.value as BrushSpacingMode)}
                  >
                    <option value="continuous">{t('presets.dither.continuous')}</option>
                    <option value="aligned">{t('presets.dither.aligned')}</option>
                  </select>
                  {spacingMode === 'aligned' ? (
                    <NumericInput
                      min={1}
                      max={64}
                      aria-label={t('canvasTools.extra.alignedSpacingAria')}
                      value={spacingPx}
                      onCommit={setSpacingPx}
                    />
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() =>
                  onCaptureCustomBrush(name.trim() || t('canvasTools.extra.defaultBrush', { n: customBrushes.length + 1 }), {
                    collection: collectionDraft.trim() || defaultCollection,
                    spacingMode,
                    spacingPx,
                  })
                }
              >
                {canCaptureBrush ? t('canvasTools.extra.captureBrushSel') : t('canvasTools.extra.captureBrushCel')}
              </button>
              <div className="settings-inline-actions">
                <select
                  aria-label={t('canvasTools.extra.filterBrushAria')}
                  value={collectionFilter}
                  onChange={(e) => setCollectionFilter(e.target.value)}
                >
                  {brushCollections.map((c) => (
                    <option key={c} value={c}>
                      {c === ALL_COLLECTION ? t('common.all') : c}
                    </option>
                  ))}
                </select>
                {onImportPxbr ? (
                  <button type="button" onClick={() => pxbrInputRef.current?.click()}>
                    {t('presets.importPxbr')}
                  </button>
                ) : null}
                {onExportPxbr && customBrushes.length > 0 ? (
                  <button type="button" data-testid="export-pxbr-btn" onClick={onExportPxbr}>
                    {t('presets.exportPxbr')}
                  </button>
                ) : null}
                <input
                  ref={pxbrInputRef}
                  className="hidden-input"
                  type="file"
                  accept=".pxbr,.json"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f && onImportPxbr) {
                      void f.arrayBuffer().then((buf) => onImportPxbr(new Uint8Array(buf)))
                    }
                    e.target.value = ''
                  }}
                />
              </div>
              <div className="guides-list">
                {filteredBrushes.length === 0 ? (
                  <p className="panel-note">{t('canvasTools.extra.brushCaptureHint')}</p>
                ) : (
                  filteredBrushes.map((b) => (
                    <div key={b.id} className="guide-row">
                      <button
                        type="button"
                        className={`preset-load-btn ${activeCustomBrushId === b.id ? 'active' : ''}`}
                        onClick={() => {
                          onSelectCustomBrush(b.id)
                          onClose()
                        }}
                      >
                        <strong>{b.name}</strong>
                        <span className="tabular">
                          {b.width}×{b.height} · {b.collection || defaultCollection} · {(b.spacingMode || 'continuous') === 'aligned' ? t('presets.dither.aligned') : t('presets.dither.continuous')}
                        </span>
                      </button>
                      <button type="button" className="mini-button" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => onDeleteCustomBrush(b.id)}>
                        <Icon name="trash" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="settings-group">
              <div className="select-row">
                <input
                  type="text"
                  placeholder={t('canvasTools.extra.objectNamePlaceholder')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <input
                  type="text"
                  placeholder={t('canvasTools.extra.collectionPlaceholder')}
                  aria-label={t('canvasTools.extra.objectCollectionAria')}
                  value={collectionDraft}
                  onChange={(e) => setCollectionDraft(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="button button-accent full-width-btn"
                data-testid="capture-custom-object-btn"
                onClick={() => {
                  onCaptureCustomObject?.(
                    name.trim() || t('canvasTools.extra.defaultObject', { n: customObjects.length + 1 }),
                    collectionDraft.trim() || defaultCollection,
                  )
                  setName('')
                }}
              >
                {canCaptureBrush ? t('canvasTools.extra.captureObjSel') : t('canvasTools.extra.captureObjCel')}
              </button>
              <div className="settings-inline-actions">
                <select
                  aria-label={t('canvasTools.extra.filterObjectAria')}
                  value={collectionFilter}
                  onChange={(e) => setCollectionFilter(e.target.value)}
                >
                  {objCollections.map((c) => (
                    <option key={c} value={c}>
                      {c === ALL_COLLECTION ? t('common.all') : c}
                    </option>
                  ))}
                </select>
                {onImportPxpc ? (
                  <button type="button" onClick={() => pxpcInputRef.current?.click()}>
                    {t('presets.importPxpc')}
                  </button>
                ) : null}
                {onExportPxpc && customObjects.length > 0 ? (
                  <button type="button" data-testid="export-pxpc-btn" onClick={onExportPxpc}>
                    {t('presets.exportPxpc')}
                  </button>
                ) : null}
                <input
                  ref={pxpcInputRef}
                  className="hidden-input"
                  type="file"
                  accept=".pxpc,.json"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f && onImportPxpc) {
                      void f.arrayBuffer().then((buf) => onImportPxpc(new Uint8Array(buf)))
                    }
                    e.target.value = ''
                  }}
                />
              </div>
              <div className="guides-list">
                {filteredObjects.length === 0 ? (
                  <p className="panel-note">{t('canvasTools.extra.objectCaptureHint')}</p>
                ) : (
                  filteredObjects.map((o) => (
                    <div key={o.id} className="guide-row">
                      <button
                        type="button"
                        data-testid={`custom-object-${o.id}`}
                        className={`preset-load-btn ${activeCustomObjectId === o.id ? 'active' : ''}`}
                        onClick={() => {
                          onSelectCustomObject?.(o.id)
                          onClose()
                        }}
                      >
                        <strong>{o.name}</strong>
                        <span className="tabular">{o.width}×{o.height} · {o.collection}</span>
                      </button>
                      {onDeleteCustomObject ? (
                        <button type="button" className="mini-button" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => onDeleteCustomObject(o.id)}>
                          <Icon name="trash" />
                        </button>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </StudioModal>
  )
}

export interface ProjectPropertiesDialogProps {
  readonly open: boolean
  readonly artworkTitle: string
  readonly width: number
  readonly height: number
  readonly colorMode: PixelColorMode
  readonly uniqueColorCount: number
  readonly artworkStats?: ArtworkStats | undefined
  readonly syncedFileName?: string | null | undefined
  readonly onConvertColorMode?: ((mode: PixelColorMode) => void) | undefined
  readonly onOpenResizeCanvas: () => void
  readonly onOpenGuidesGrids: () => void
  readonly onSyncProjectFile?: (() => void) | undefined
  readonly onSaveProjectCopy?: (() => void) | undefined
  readonly onClose: () => void
}

export function ProjectPropertiesDialog({
  open,
  artworkTitle,
  width,
  height,
  colorMode,
  uniqueColorCount,
  artworkStats = DEFAULT_ARTWORK_STATS,
  syncedFileName = null,
  onConvertColorMode,
  onOpenResizeCanvas,
  onOpenGuidesGrids,
  onSyncProjectFile,
  onSaveProjectCopy,
  onClose,
}: ProjectPropertiesDialogProps) {
  const t = useStudioText()
  if (!open) return null
  const resolvedStats = normalizeArtworkStats(artworkStats)

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      backdropClassName="gallery-backdrop"
      backdropTestId="project-properties-dialog"
      role="dialog"
      ariaLabel={t('projectProps.title')}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="sliders" />
          <span>{t('projectProps.title')}</span>
          <button
            type="button"
            className="mini-button"
            title={t('projectProps.close')}
            aria-label={t('projectProps.close')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="export-body">
          <div className="settings-group">
            <section className="studio-section">
              <header className="studio-section-head">
                <span className="studio-section-title" title={artworkTitle}>
                  {artworkTitle}
                </span>
                <span className="studio-scope-tag tabular">
                  {width}×{height} px
                </span>
              </header>
              <div className="scope-row">
                <span>{t('projectProps.dimensions')}</span>
                <strong className="tabular">
                  {width} × {height} px
                </strong>
              </div>
              <div className="settings-inline-actions">
                <button
                  type="button"
                  data-testid="project-props-resize"
                  onClick={() => {
                    onClose()
                    onOpenResizeCanvas()
                  }}
                >
                  {t('projectProps.resizeBtn')}
                </button>
                <button
                  type="button"
                  data-testid="project-props-guides"
                  onClick={() => {
                    onClose()
                    onOpenGuidesGrids()
                  }}
                >
                  {t('projectProps.guidesBtn')}
                </button>
              </div>
              {onConvertColorMode ? (
                <div className="layer-props-section">
                  <label className="select-row">
                    <span>{t('settings.canvas.colorMode')}</span>
                    <select
                      aria-label={t('settings.canvas.colorMode')}
                      data-testid="project-props-color-mode"
                      value={colorMode}
                      onChange={(e) => onConvertColorMode(e.target.value as PixelColorMode)}
                    >
                      <option value="indexed8">{t('settings.canvas.indexed')}</option>
                      <option value="rgba8">{t('settings.canvas.rgba')}</option>
                    </select>
                  </label>
                  {colorMode === 'rgba8' && uniqueColorCount > 256 ? (
                    <p className="panel-note" data-testid="rgba-quantize-warning">
                      {t('settings.extra.rgbaQuantizeDetailed', { count: uniqueColorCount })}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>

            <section className="studio-section" data-testid="artwork-stats-panel">
              <header className="studio-section-head">
                <span className="studio-section-title">{t('settings.stats')}</span>
              </header>
              <div className="artwork-stats-list">
                <div className="artwork-stats-row">
                  <span>{t('settings.stats.timeSpent')}</span>
                  <strong
                    className="artwork-stats-value tabular"
                    data-testid="stats-time-spent"
                    title={t('settings.extra.statsSecondsTitle', {
                      seconds: resolvedStats.timeSpentSeconds,
                    })}
                  >
                    {formatTimeSpent(resolvedStats.timeSpentSeconds)}
                  </strong>
                </div>
                <div className="artwork-stats-row">
                  <span>{t('settings.stats.strokeCount')}</span>
                  <strong className="artwork-stats-value tabular" data-testid="stats-stroke-count">
                    {resolvedStats.strokeCount}
                  </strong>
                </div>
                <div className="artwork-stats-row">
                  <span>{t('settings.stats.undos')}</span>
                  <strong className="artwork-stats-value tabular" data-testid="stats-undo-count">
                    {resolvedStats.undoCount}
                  </strong>
                </div>
                <div className="artwork-stats-row">
                  <span>{t('settings.stats.redos')}</span>
                  <strong className="artwork-stats-value tabular" data-testid="stats-redo-count">
                    {resolvedStats.redoCount}
                  </strong>
                </div>
              </div>
              <p className="panel-note">{t('settings.stats.note')}</p>
            </section>

            {onSyncProjectFile || onSaveProjectCopy ? (
              <section className="studio-section">
                <header className="studio-section-head">
                  <span className="studio-section-title">{t('projectProps.fileSyncSection')}</span>
                </header>
                <div className="settings-inline-actions">
                  {onSyncProjectFile ? (
                    <button
                      type="button"
                      data-testid="project-props-sync-file"
                      onClick={onSyncProjectFile}
                    >
                      {syncedFileName
                        ? t('settings.sync.activeFile', { name: syncedFileName })
                        : t('settings.syncFile')}
                    </button>
                  ) : null}
                  {onSaveProjectCopy ? (
                    <button
                      type="button"
                      data-testid="project-props-save-copy"
                      onClick={onSaveProjectCopy}
                    >
                      {t('settings.saveCopy')}
                    </button>
                  ) : null}
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </StudioModal>
  )
}
