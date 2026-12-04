import { useEffect, useRef, useState } from 'react'
import { StudioModal } from './StudioModal'
import { handleTablistKeyDown } from './tablistKeyboard'
import type { ArtworkStats, Guide, Id, PixelColorMode } from '@pxlb/document'
import { Icon } from '../icons'
import { useStudioText } from '../localeContext'
import type { BrushMode, ShapeMode } from '../model'
import { CANVAS_MIN_EDGE, canvasLimitMessage, canvasSizeWithinLimit, currentMaxCanvasEdge } from '../canvasLimits'
import { NumericInput } from '../input/NumericInput'
import { useNumericField } from '../input/useNumericField'
import type { BrushSpacingMode, CustomBrushStamp, CustomObjectStamp } from '../pixquareTools'
import type { CustomGridOptions, IsometricGridOptions, PerspectiveGuideOptions } from '../render'
import { DEFAULT_ARTWORK_STATS, formatTimeSpent, normalizeArtworkStats } from '../stats'

export interface CanvasResizeDialogProps {
  readonly open: boolean
  readonly currentWidth: number
  readonly currentHeight: number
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
  onApply,
  onClose,
}: CanvasResizeDialogProps) {
  const t = useStudioText()
  const [anchorX, setAnchorX] = useState<0 | 1 | 2>(1) // 0=left, 1=center, 2=right
  const [anchorY, setAnchorY] = useState<0 | 1 | 2>(1)
  const [lockAspect, setLockAspect] = useState(false)
  const [rescale, setRescale] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const maxEdge = currentMaxCanvasEdge()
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
    if (open) setFormError(null)
  }, [open, currentWidth, currentHeight])

  if (!open) return null

  const widthCommit = Number(widthField.draft)
  const heightCommit = Number(heightField.draft)
  const widthReady =
    Number.isInteger(widthCommit) && widthCommit >= CANVAS_MIN_EDGE && widthCommit <= maxEdge
  const heightReady =
    Number.isInteger(heightCommit) && heightCommit >= CANVAS_MIN_EDGE && heightCommit <= maxEdge
  const width = widthReady ? widthCommit : currentWidth
  const height = heightReady ? heightCommit : currentHeight
  const overLimit =
    (Number.isInteger(widthCommit) && widthCommit > maxEdge) ||
    (Number.isInteger(heightCommit) && heightCommit > maxEdge) ||
    (widthReady && heightReady && !canvasSizeWithinLimit(width, height, maxEdge))

  function applyResize(): void {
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
    if (!canvasSizeWithinLimit(nextWidth.value, nextHeight.value, maxEdge)) {
      setFormError(canvasLimitMessage(maxEdge))
      return
    }
    const offsetX =
      anchorX === 0
        ? 0
        : anchorX === 1
          ? Math.floor((nextWidth.value - currentWidth) / 2)
          : nextWidth.value - currentWidth
    const offsetY =
      anchorY === 0
        ? 0
        : anchorY === 1
          ? Math.floor((nextHeight.value - currentHeight) / 2)
          : nextHeight.value - currentHeight
    setFormError(null)
    onApply({
      width: nextWidth.value,
      height: nextHeight.value,
      offsetX,
      offsetY,
      rescale,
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
                onBlur={() => {
                  widthField.inputProps.onBlur()
                  if (!lockAspect || currentWidth <= 0) return
                  const nextW = widthField.validate()
                  if (!nextW.ok) return
                  heightField.setDraft(String(Math.round((nextW.value * currentHeight) / currentWidth)))
                }}
                onKeyDown={(event) => {
                  widthField.inputProps.onKeyDown(event)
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
                onBlur={() => {
                  heightField.inputProps.onBlur()
                  if (!lockAspect || currentHeight <= 0) return
                  const nextH = heightField.validate()
                  if (!nextH.ok) return
                  widthField.setDraft(String(Math.round((nextH.value * currentWidth) / currentHeight)))
                }}
                onKeyDown={(event) => {
                  heightField.inputProps.onKeyDown(event)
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
                onChange={(e) => setLockAspect(e.target.checked)}
              />
              <span>{t('resize.lockAspect')}</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={rescale}
                onChange={(e) => setRescale(e.target.checked)}
              />
              <span>{t('canvasTools.extra.rescalePixels')}</span>
            </label>
            {!rescale ? (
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
  readonly perspectiveGuides: PerspectiveGuideOptions
  readonly onToggleSnapToGuides: (val: boolean) => void
  readonly onAddGuide: (orientation: 'horizontal' | 'vertical', position: number) => void
  readonly onRemoveGuide: (id: Id) => void
  readonly onUpdateCustomGrid: (next: CustomGridOptions) => void
  readonly onUpdateIsometricGrid: (next: IsometricGridOptions) => void
  readonly onUpdatePerspectiveGuides: (next: PerspectiveGuideOptions) => void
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
  perspectiveGuides,
  onToggleSnapToGuides,
  onAddGuide,
  onRemoveGuide,
  onUpdateCustomGrid,
  onUpdateIsometricGrid,
  onUpdatePerspectiveGuides,
  onClose,
}: GuideLinesGridsDialogProps) {
  const t = useStudioText()
  const [tab, setTab] = useState<'guides' | 'grids' | 'perspective'>('guides')
  const [newGuidePos, setNewGuidePos] = useState(Math.round(docWidth / 2))

  if (!open) return null

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      backdropClassName="gallery-backdrop"
      backdropTestId="guides-grids-dialog"
      role="dialog"
      ariaLabel={t('guides.title')}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="grid" />
          <span>{t('guides.title')}</span>
          <button type="button" className="mini-button" title={t('canvasTools.extra.closeGuidesAria')} aria-label={t('canvasTools.extra.closeGuidesAria')} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div
          className="settings-tabs"
          role="tablist"
          aria-label={t('guides.title')}
          onKeyDown={(e) =>
            handleTablistKeyDown(e, ['guides', 'grids', 'perspective'] as const, tab, setTab)
          }
        >
          <button type="button" role="tab" aria-selected={tab === 'guides'} tabIndex={tab === 'guides' ? 0 : -1} className={`settings-tab ${tab === 'guides' ? 'active' : ''}`} onClick={() => setTab('guides')}>
            {t('guides.tab.lines')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'grids'} tabIndex={tab === 'grids' ? 0 : -1} className={`settings-tab ${tab === 'grids' ? 'active' : ''}`} onClick={() => setTab('grids')}>
            {t('guides.tab.grids')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'perspective'} tabIndex={tab === 'perspective' ? 0 : -1} className={`settings-tab ${tab === 'perspective' ? 'active' : ''}`} onClick={() => setTab('perspective')}>
            {t('guides.tab.perspective')}
          </button>
        </div>
        <div className="export-body">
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
              <div className="select-row">
                <span>{t('guides.addAt')}</span>
                <div className="color-chip-row">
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
              <div className="guides-list">
                {guides.length === 0 ? (
                  <p className="panel-note">{t('guides.noneLines')}</p>
                ) : (
                  guides.map((g) => (
                    <div key={g.id} className="guide-row">
                      <span className="tabular">
                        {g.orientation === 'vertical'
                          ? t('canvasTools.extra.guideVert', { pos: g.position })
                          : t('canvasTools.extra.guideHoriz', { pos: g.position })}
                      </span>
                      <button type="button" className="mini-button" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => onRemoveGuide(g.id)}>
                        <Icon name="trash" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}

          {tab === 'grids' ? (
            <div className="settings-group">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={customGrid.enabled}
                  onChange={(e) => onUpdateCustomGrid({ ...customGrid, enabled: e.target.checked })}
                />
                <span>{t('guides.rectGrid')}</span>
              </label>
              <label className="select-row">
                <span>{t('canvasTools.extra.cellSizeWH')}</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={2}
                    max={128}
                    value={customGrid.width}
                    aria-label={t('canvasTools.extra.gridWidthAria')}
                    onCommit={(width) => onUpdateCustomGrid({ ...customGrid, width })}
                  />
                  <NumericInput
                    min={2}
                    max={128}
                    value={customGrid.height}
                    aria-label={t('canvasTools.extra.gridHeightAria')}
                    onCommit={(height) => onUpdateCustomGrid({ ...customGrid, height })}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>{t('canvasTools.extra.offsetXY')}</span>
                <div className="layer-props-pair">
                  <NumericInput
                    min={0}
                    max={64}
                    aria-label={t('canvasTools.extra.gridOffsetXAria')}
                    value={customGrid.offsetX}
                    onCommit={(offsetX) => onUpdateCustomGrid({ ...customGrid, offsetX })}
                  />
                  <NumericInput
                    min={0}
                    max={64}
                    aria-label={t('canvasTools.extra.gridOffsetYAria')}
                    value={customGrid.offsetY}
                    onCommit={(offsetY) => onUpdateCustomGrid({ ...customGrid, offsetY })}
                  />
                </div>
              </label>
              <hr className="menu-divider" />
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={isometricGrid.enabled}
                  onChange={(e) => onUpdateIsometricGrid({ ...isometricGrid, enabled: e.target.checked })}
                />
                <span>{t('guides.isoGrid')}</span>
              </label>
              <label className="select-row">
                <span>{t('guides.isoSpacing')}</span>
                <NumericInput
                  min={4}
                  max={64}
                  aria-label={t('canvasTools.extra.isoSpacingAria')}
                  value={isometricGrid.size}
                  onCommit={(size) => onUpdateIsometricGrid({ ...isometricGrid, size })}
                />
              </label>
            </div>
          ) : null}

          {tab === 'perspective' ? (
            <div className="settings-group">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={perspectiveGuides.enabled}
                  onChange={(e) => onUpdatePerspectiveGuides({ ...perspectiveGuides, enabled: e.target.checked })}
                />
                <span>{t('guides.perspShow')}</span>
              </label>
              <label className="select-row">
                <span>{t('canvasTools.extra.rayCountVal', { count: perspectiveGuides.lineCount })}</span>
                <input
                  type="range"
                  min={4}
                  max={36}
                  value={perspectiveGuides.lineCount}
                  onChange={(e) => onUpdatePerspectiveGuides({ ...perspectiveGuides, lineCount: Number(e.target.value) })}
                />
              </label>
              <div className="guides-list">
                {perspectiveGuides.points.map((pt, idx) => (
                  <div key={pt.id} className="guide-row">
                    <span>{t('guides.pointLabel', { n: idx + 1 })}</span>
                    <div className="layer-props-pair">
                      <NumericInput
                        integer={false}
                        aria-label={t('canvasTools.extra.perspPtXAria', { n: idx + 1 })}
                        value={pt.x}
                        onCommit={(x) =>
                          onUpdatePerspectiveGuides({
                            ...perspectiveGuides,
                            points: perspectiveGuides.points.map((p) =>
                              p.id === pt.id ? { ...p, x } : p,
                            ),
                          })
                        }
                      />
                      <NumericInput
                        integer={false}
                        aria-label={t('canvasTools.extra.perspPtYAria', { n: idx + 1 })}
                        value={pt.y}
                        onCommit={(y) =>
                          onUpdatePerspectiveGuides({
                            ...perspectiveGuides,
                            points: perspectiveGuides.points.map((p) =>
                              p.id === pt.id ? { ...p, y } : p,
                            ),
                          })
                        }
                      />
                    </div>
                    <button
                      type="button"
                      className="mini-button"
                      title={t('common.delete')}
                      aria-label={t('common.delete')}
                      onClick={() =>
                        onUpdatePerspectiveGuides({
                          ...perspectiveGuides,
                          points: perspectiveGuides.points.filter((p) => p.id !== pt.id),
                        })
                      }
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                ))}
              </div>
              {perspectiveGuides.points.length < 3 ? (
                <button
                  type="button"
                  className="button full-width-btn"
                  onClick={() =>
                    onUpdatePerspectiveGuides({
                      ...perspectiveGuides,
                      enabled: true,
                      points: [
                        ...perspectiveGuides.points,
                        {
                          id: `vp-${Date.now()}`,
                          x: Math.round(docWidth / 2),
                          y: Math.round(docHeight / 2),
                        },
                      ],
                    })
                  }
                >
                  {t('guides.addPoint')}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </StudioModal>
  )
}

export interface ToolPreset {
  readonly id: string
  readonly name: string
  readonly brushSize: number
  readonly opacity: number
  readonly brushMode: BrushMode
  readonly pixelPerfect: boolean
  readonly stabilizer: number
  readonly shapeMode: ShapeMode
  readonly sprayMode?: 'size' | 'opacity'
  readonly sprayIntensity?: number
}

interface ToolPresetsPopoverProps {
  readonly open: boolean
  readonly presets: readonly ToolPreset[]
  readonly customBrushes: readonly CustomBrushStamp[]
  readonly activeCustomBrushId: string | null
  readonly customObjects?: readonly CustomObjectStamp[]
  readonly activeCustomObjectId?: string | null
  readonly canCaptureBrush: boolean
  readonly onSaveCurrentPreset: (name: string) => void
  readonly onApplyPreset: (preset: ToolPreset) => void
  readonly onDeletePreset: (id: string) => void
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
  presets,
  customBrushes,
  activeCustomBrushId,
  customObjects = [],
  activeCustomObjectId = null,
  canCaptureBrush,
  onSaveCurrentPreset,
  onApplyPreset,
  onDeletePreset,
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
  const [collectionDraft, setCollectionDraft] = useState(defaultCollection)
  const [collectionFilter, setCollectionFilter] = useState(ALL_COLLECTION)
  const [spacingMode, setSpacingMode] = useState<BrushSpacingMode>('continuous')
  const [spacingPx, setSpacingPx] = useState(4)
  const [tab, setTab] = useState<'presets' | 'brushes' | 'objects'>('presets')
  const pxbrInputRef = useRef<HTMLInputElement | null>(null)
  const pxpcInputRef = useRef<HTMLInputElement | null>(null)

  if (!open) return null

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
                  placeholder={t('canvasTools.extra.presetNamePlaceholder')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button
                  type="button"
                  className="button button-accent"
                  onClick={() => {
                    onSaveCurrentPreset(name.trim() || t('canvasTools.extra.defaultPreset', { n: presets.length + 1 }))
                    setName('')
                  }}
                >
                  {t('presets.saveCurrent')}
                </button>
              </div>
              <div className="guides-list">
                {presets.length === 0 ? (
                  <p className="panel-note">{t('presets.emptyPresets')}</p>
                ) : (
                  presets.map((p) => (
                    <div key={p.id} className="guide-row">
                      <button
                        type="button"
                        className="preset-load-btn"
                        onClick={() => {
                          onApplyPreset(p)
                          onClose()
                        }}
                      >
                        <strong>{p.name}</strong>
                        <span className="tabular">{p.brushMode} · {p.brushSize}px · {p.opacity}%</span>
                      </button>
                      <button type="button" className="mini-button" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => onDeletePreset(p.id)}>
                        <Icon name="trash" />
                      </button>
                    </div>
                  ))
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
