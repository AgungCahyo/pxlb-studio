import { useEffect, useRef, useState } from 'react'
import type { Guide, Id } from '@pxlb/document'
import { Icon } from '../icons'
import type { BrushMode, ShapeMode } from '../model'
import { canvasLimitMessage, canvasSizeWithinLimit, currentMaxCanvasEdge } from '../canvasLimits'
import type { BrushSpacingMode, CustomBrushStamp, CustomObjectStamp } from '../pixquareTools'
import type { CustomGridOptions, IsometricGridOptions, PerspectiveGuideOptions } from '../render'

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
  const [width, setWidth] = useState(currentWidth)
  const [height, setHeight] = useState(currentHeight)
  const [anchorX, setAnchorX] = useState<0 | 1 | 2>(1) // 0=left, 1=center, 2=right
  const [anchorY, setAnchorY] = useState<0 | 1 | 2>(1)
  const [lockAspect, setLockAspect] = useState(false)
  const [rescale, setRescale] = useState(false)

  useEffect(() => {
    if (open) {
      setWidth(currentWidth)
      setHeight(currentHeight)
    }
  }, [open, currentWidth, currentHeight])

  if (!open) return null

  const maxEdge = currentMaxCanvasEdge()
  const overLimit = !canvasSizeWithinLimit(width, height, maxEdge)

  const offsetX =
    anchorX === 0 ? 0 : anchorX === 1 ? Math.floor((width - currentWidth) / 2) : width - currentWidth
  const offsetY =
    anchorY === 0 ? 0 : anchorY === 1 ? Math.floor((height - currentHeight) / 2) : height - currentHeight

  return (
    <div
      className="gallery-backdrop"
      data-testid="canvas-resize-dialog"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="resize" />
          <span>Resize Canvas ({currentWidth}×{currentHeight})</span>
          <button type="button" className="mini-button" aria-label="Close resize dialog" onClick={onClose}>
            <Icon name="chevron" />
          </button>
        </header>
        <div className="export-body">
          <div className="settings-group">
            <label className="select-row">
              <span>Width (8..{maxEdge})</span>
              <input
                type="number"
                data-testid="resize-width"
                value={width}
                onChange={(e) => {
                  const nextW = Number(e.target.value)
                  if (!Number.isFinite(nextW)) return
                  setWidth(Math.round(nextW))
                  if (lockAspect && currentWidth > 0) {
                    setHeight(Math.round((nextW * currentHeight) / currentWidth))
                  }
                }}
              />
            </label>
            <label className="select-row">
              <span>Height (8..{maxEdge})</span>
              <input
                type="number"
                data-testid="resize-height"
                value={height}
                onChange={(e) => {
                  const nextH = Number(e.target.value)
                  if (!Number.isFinite(nextH)) return
                  setHeight(Math.round(nextH))
                  if (lockAspect && currentHeight > 0) {
                    setWidth(Math.round((nextH * currentWidth) / currentHeight))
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
              <span>Lock aspect ratio</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={rescale}
                onChange={(e) => setRescale(e.target.checked)}
              />
              <span>Rescale artwork pixels (Nearest-Neighbor)</span>
            </label>
            {!rescale ? (
              <div className="select-row">
                <span>Anchor ({offsetX >= 0 ? `+${offsetX}` : offsetX}, {offsetY >= 0 ? `+${offsetY}` : offsetY})</span>
                <div className="anchor-grid-3x3">
                  {([0, 1, 2] as const).map((ay) =>
                    ([0, 1, 2] as const).map((ax) => (
                      <button
                        key={`${ax}-${ay}`}
                        type="button"
                        className={anchorX === ax && anchorY === ay ? 'active' : ''}
                        aria-label={`Anchor ${ax},${ay}`}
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
              onClick={() => {
                if (!canvasSizeWithinLimit(width, height, maxEdge)) {
                  return
                }
                onApply({ width, height, offsetX, offsetY, rescale })
                onClose()
              }}
            >
              Resize Canvas
            </button>
            {overLimit ? (
              <p className="panel-note" data-testid="resize-limit-error">
                {canvasLimitMessage(maxEdge)}
              </p>
            ) : (
              <p className="panel-note" data-testid="resize-size-limit">
                Maximum on this device: {maxEdge}×{maxEdge}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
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
  const [tab, setTab] = useState<'guides' | 'grids' | 'perspective'>('guides')
  const [newGuidePos, setNewGuidePos] = useState(Math.round(docWidth / 2))

  if (!open) return null

  return (
    <div
      className="gallery-backdrop"
      data-testid="guides-grids-dialog"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="grid" />
          <span>Guides &amp; Grids</span>
          <button type="button" className="mini-button" aria-label="Close guides dialog" onClick={onClose}>
            <Icon name="chevron" />
          </button>
        </header>
        <div className="settings-tabs">
          <button type="button" className={`settings-tab ${tab === 'guides' ? 'active' : ''}`} onClick={() => setTab('guides')}>
            Guide Lines
          </button>
          <button type="button" className={`settings-tab ${tab === 'grids' ? 'active' : ''}`} onClick={() => setTab('grids')}>
            Custom &amp; Iso Grids
          </button>
          <button type="button" className={`settings-tab ${tab === 'perspective' ? 'active' : ''}`} onClick={() => setTab('perspective')}>
            Perspective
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
                <span>Snap Move &amp; Shape tools to guides</span>
              </label>
              <div className="select-row">
                <span>Add Guide at px</span>
                <div className="color-chip-row">
                  <input
                    type="number"
                    min={0}
                    max={Math.max(docWidth, docHeight)}
                    value={newGuidePos}
                    onChange={(e) => setNewGuidePos(Math.max(0, Number(e.target.value) || 0))}
                  />
                  <button type="button" onClick={() => onAddGuide('vertical', newGuidePos)}>
                    + Vert
                  </button>
                  <button type="button" onClick={() => onAddGuide('horizontal', newGuidePos)}>
                    + Horiz
                  </button>
                </div>
              </div>
              <div className="guides-list">
                {guides.length === 0 ? (
                  <p className="panel-note">No guide lines added yet.</p>
                ) : (
                  guides.map((g) => (
                    <div key={g.id} className="guide-row">
                      <span className="tabular">
                        {g.orientation === 'vertical' ? `Vertical X = ${g.position}` : `Horizontal Y = ${g.position}`}
                      </span>
                      <button type="button" className="mini-button" onClick={() => onRemoveGuide(g.id)}>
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
                <span>Custom Rectangular Grid</span>
              </label>
              <label className="select-row">
                <span>Cell Size (W × H)</span>
                <div className="layer-props-pair">
                  <input
                    type="number"
                    min={2}
                    max={128}
                    value={customGrid.width}
                    onChange={(e) => onUpdateCustomGrid({ ...customGrid, width: Math.max(2, Number(e.target.value) || 8) })}
                  />
                  <input
                    type="number"
                    min={2}
                    max={128}
                    value={customGrid.height}
                    onChange={(e) => onUpdateCustomGrid({ ...customGrid, height: Math.max(2, Number(e.target.value) || 8) })}
                  />
                </div>
              </label>
              <label className="select-row">
                <span>Offset (X, Y)</span>
                <div className="layer-props-pair">
                  <input
                    type="number"
                    min={0}
                    max={64}
                    value={customGrid.offsetX}
                    onChange={(e) => onUpdateCustomGrid({ ...customGrid, offsetX: Number(e.target.value) || 0 })}
                  />
                  <input
                    type="number"
                    min={0}
                    max={64}
                    value={customGrid.offsetY}
                    onChange={(e) => onUpdateCustomGrid({ ...customGrid, offsetY: Number(e.target.value) || 0 })}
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
                <span>Isometric Grid Overlay</span>
              </label>
              <label className="select-row">
                <span>Isometric Spacing</span>
                <input
                  type="number"
                  min={4}
                  max={64}
                  value={isometricGrid.size}
                  onChange={(e) => onUpdateIsometricGrid({ ...isometricGrid, size: Math.max(4, Number(e.target.value) || 8) })}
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
                <span>Show Perspective Vanishing Lines</span>
              </label>
              <label className="select-row">
                <span>Ray Count ({perspectiveGuides.lineCount})</span>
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
                    <span>Point {idx + 1}</span>
                    <div className="layer-props-pair">
                      <input
                        type="number"
                        value={pt.x}
                        onChange={(e) =>
                          onUpdatePerspectiveGuides({
                            ...perspectiveGuides,
                            points: perspectiveGuides.points.map((p) =>
                              p.id === pt.id ? { ...p, x: Number(e.target.value) || 0 } : p,
                            ),
                          })
                        }
                      />
                      <input
                        type="number"
                        value={pt.y}
                        onChange={(e) =>
                          onUpdatePerspectiveGuides({
                            ...perspectiveGuides,
                            points: perspectiveGuides.points.map((p) =>
                              p.id === pt.id ? { ...p, y: Number(e.target.value) || 0 } : p,
                            ),
                          })
                        }
                      />
                    </div>
                    <button
                      type="button"
                      className="mini-button"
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
                  className="full-width-btn"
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
                  + Add Vanishing Point (max 3)
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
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
  const [name, setName] = useState('')
  const [collectionDraft, setCollectionDraft] = useState('Default')
  const [collectionFilter, setCollectionFilter] = useState('All')
  const [spacingMode, setSpacingMode] = useState<BrushSpacingMode>('continuous')
  const [spacingPx, setSpacingPx] = useState(4)
  const [tab, setTab] = useState<'presets' | 'brushes' | 'objects'>('presets')
  const pxbrInputRef = useRef<HTMLInputElement | null>(null)
  const pxpcInputRef = useRef<HTMLInputElement | null>(null)

  if (!open) return null

  const brushCollections = ['All', ...Array.from(new Set(customBrushes.map((b) => b.collection || 'Default')))]
  const filteredBrushes =
    collectionFilter === 'All'
      ? customBrushes
      : customBrushes.filter((b) => (b.collection || 'Default') === collectionFilter)
  const objCollections = ['All', ...Array.from(new Set(customObjects.map((o) => o.collection || 'Default')))]
  const filteredObjects =
    collectionFilter === 'All'
      ? customObjects
      : customObjects.filter((o) => (o.collection || 'Default') === collectionFilter)

  return (
    <div
      className="gallery-backdrop"
      data-testid="presets-brushes-dialog"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="preset" />
          <span>Presets, Brushes &amp; Objects</span>
          <button type="button" className="mini-button" aria-label="Close presets" onClick={onClose}>
            <Icon name="chevron" />
          </button>
        </header>
        <div className="settings-tabs">
          <button type="button" className={`settings-tab ${tab === 'presets' ? 'active' : ''}`} onClick={() => setTab('presets')}>
            Presets
          </button>
          <button type="button" className={`settings-tab ${tab === 'brushes' ? 'active' : ''}`} onClick={() => setTab('brushes')}>
            Brushes ({customBrushes.length})
          </button>
          {onCaptureCustomObject !== undefined ? (
            <button type="button" className={`settings-tab ${tab === 'objects' ? 'active' : ''}`} onClick={() => setTab('objects')}>
              Objects ({customObjects.length})
            </button>
          ) : null}
        </div>
        <div className="export-body">
          {tab === 'presets' ? (
            <div className="settings-group">
              <div className="select-row">
                <input
                  type="text"
                  placeholder="Preset name..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button
                  type="button"
                  className="button button-accent"
                  onClick={() => {
                    onSaveCurrentPreset(name.trim() || `Preset ${presets.length + 1}`)
                    setName('')
                  }}
                >
                  Save Current
                </button>
              </div>
              <div className="guides-list">
                {presets.length === 0 ? (
                  <p className="panel-note">No saved tool presets yet.</p>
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
                      <button type="button" className="mini-button" onClick={() => onDeletePreset(p.id)}>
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
                  placeholder="Brush name..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Collection"
                  aria-label="Brush collection"
                  value={collectionDraft}
                  onChange={(e) => setCollectionDraft(e.target.value)}
                />
              </div>
              <div className="select-row">
                <span>Spacing</span>
                <div className="layer-props-pair">
                  <select
                    aria-label="Brush spacing mode"
                    data-testid="custom-brush-spacing-mode"
                    value={spacingMode}
                    onChange={(e) => setSpacingMode(e.target.value as BrushSpacingMode)}
                  >
                    <option value="continuous">Continuous</option>
                    <option value="aligned">Aligned</option>
                  </select>
                  {spacingMode === 'aligned' ? (
                    <input
                      type="number"
                      min={1}
                      max={64}
                      aria-label="Aligned spacing px"
                      value={spacingPx}
                      onChange={(e) => setSpacingPx(Math.max(1, Math.min(64, Number(e.target.value) || 4)))}
                    />
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() =>
                  onCaptureCustomBrush(name.trim() || `Stamp ${customBrushes.length + 1}`, {
                    collection: collectionDraft.trim() || 'Default',
                    spacingMode,
                    spacingPx,
                  })
                }
              >
                {canCaptureBrush ? 'Capture Brush from Selection' : 'Capture Brush from Active Cel'}
              </button>
              <div className="settings-inline-actions">
                <select
                  aria-label="Filter brush collection"
                  value={collectionFilter}
                  onChange={(e) => setCollectionFilter(e.target.value)}
                >
                  {brushCollections.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {onImportPxbr ? (
                  <button type="button" onClick={() => pxbrInputRef.current?.click()}>
                    Import .pxbr
                  </button>
                ) : null}
                {onExportPxbr && customBrushes.length > 0 ? (
                  <button type="button" data-testid="export-pxbr-btn" onClick={onExportPxbr}>
                    Export .pxbr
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
                  <p className="panel-note">Draw a sprite, optionally select it, and capture it as a stamp brush.</p>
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
                          {b.width}×{b.height} · {b.collection || 'Default'} · {b.spacingMode || 'continuous'}
                        </span>
                      </button>
                      <button type="button" className="mini-button" onClick={() => onDeleteCustomBrush(b.id)}>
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
                  placeholder="Object name..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Collection"
                  aria-label="Object collection"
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
                    name.trim() || `Object ${customObjects.length + 1}`,
                    collectionDraft.trim() || 'Default',
                  )
                  setName('')
                }}
              >
                {canCaptureBrush ? 'Capture Object from Selection' : 'Capture Object from Active Cel'}
              </button>
              <div className="settings-inline-actions">
                <select
                  aria-label="Filter object collection"
                  value={collectionFilter}
                  onChange={(e) => setCollectionFilter(e.target.value)}
                >
                  {objCollections.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {onImportPxpc ? (
                  <button type="button" onClick={() => pxpcInputRef.current?.click()}>
                    Import .pxpc
                  </button>
                ) : null}
                {onExportPxpc && customObjects.length > 0 ? (
                  <button type="button" data-testid="export-pxpc-btn" onClick={onExportPxpc}>
                    Export .pxpc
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
                  <p className="panel-note">Capture reusable pixel art objects (.pxpc) to stamp them across frames or layers.</p>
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
                        <button type="button" className="mini-button" onClick={() => onDeleteCustomObject(o.id)}>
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
    </div>
  )
}
