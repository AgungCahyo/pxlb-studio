import { useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react'
import {
  GRID_TYPES,
  TILE_SIZE_PRESETS,
  addTilemapLayerInDocument,
  duplicateTilemapLayerInDocument,
  removeTilemapLayerInDocument,
  reorderTilemapLayerInDocument,
  setActiveTilemapLayerInDocument,
  updateTilemapLayerInDocument,
  type GridConfig,
  type GridType,
  type Id,
  type ProjectDocument,
  type TilemapLayer,
  type TilemapProjectData,
} from '@pxlb/document'
import { switchGridType } from '../../grid/gridConfig'
import { Icon } from '../../icons'
import { useStudioLocale, useStudioText } from '../../localeContext'
import { NumericInput } from '../../input/NumericInput'
import { InspectorSection, PropertySliderRow } from '../inspector/InspectorPrimitives'
import { StudioContextMenu } from '../../contextMenu/StudioContextMenu'
import { buildTilemapLayerContextMenu } from '../../contextMenu/contextMenuProviders'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  isEditableContextTarget,
  type ContextMenuAnchor,
  type ContextMenuRequest,
} from '../../contextMenu/contextMenuTypes'
import { useContextMenuLongPress } from '../../contextMenu/useContextMenuLongPress'

function countLayerCells(layer: TilemapLayer): number {
  let total = 0
  for (const chunk of Object.values(layer.chunks)) {
    for (let i = 0; i < chunk.indices.length; i += 1) {
      if ((chunk.indices[i] ?? 0) > 0) total += 1
    }
  }
  return total
}

export interface TilemapLayersPanelProps {
  readonly documentModel: ProjectDocument
  readonly displayDoc: ProjectDocument
  readonly baseTilemap: TilemapProjectData
  readonly showCloseButton: boolean
  readonly colsInput: number
  readonly rowsInput: number
  readonly tileWInput: number
  readonly tileHInput: number
  readonly exportScale: 1 | 2 | 4
  readonly effectiveGridConfig: GridConfig
  readonly showGrid: boolean
  readonly onColsInputChange: (n: number) => void
  readonly onRowsInputChange: (n: number) => void
  readonly onTileWInputChange: (n: number) => void
  readonly onTileHInputChange: (n: number) => void
  readonly onExportScaleChange: (scale: 1 | 2 | 4) => void
  readonly onUpdateEffectiveGrid: (next: GridConfig) => void
  readonly onShowGrid: (visible: boolean) => void
  readonly onApplyMapResize: (overrideTileSize?: number) => void
  readonly onExportPng: () => void
  readonly onExportJson: () => void
  readonly withMaterializedTilemap: (doc: ProjectDocument) => ProjectDocument
  readonly onCommitDocument: (nextDoc: ProjectDocument, label: string) => void
  readonly onClose?: () => void
}

export function TilemapLayersPanel({
  documentModel,
  displayDoc,
  baseTilemap,
  showCloseButton,
  colsInput,
  rowsInput,
  tileWInput,
  tileHInput,
  exportScale,
  effectiveGridConfig,
  showGrid,
  onColsInputChange,
  onRowsInputChange,
  onTileWInputChange,
  onTileHInputChange,
  onExportScaleChange,
  onUpdateEffectiveGrid,
  onShowGrid,
  onApplyMapResize,
  onExportPng,
  onExportJson,
  withMaterializedTilemap,
  onCommitDocument,
  onClose,
}: TilemapLayersPanelProps) {
  const t = useStudioText()
  const locale = useStudioLocale()
  const [renamingLayerId, setRenamingLayerId] = useState<Id | null>(null)
  const [layerNameDraft, setLayerNameDraft] = useState('')
  const [contextMenu, setContextMenu] = useState<ContextMenuRequest | null>(null)
  const { bindTouchLongPress, consumeSuppressedClick } = useContextMenuLongPress()

  const layersTopToBottom = useMemo(
    () => [...baseTilemap.layers].reverse(),
    [baseTilemap.layers],
  )

  const openLayerContextMenu = (
    layer: TilemapLayer,
    realIdx: number,
    anchor: ContextMenuAnchor,
    returnFocusTo: HTMLElement | null,
  ) => {
    setContextMenu(
      buildTilemapLayerContextMenu({
        locale,
        anchor,
        layerName: layer.name,
        visible: layer.visible,
        locked: layer.locked,
        canMoveUp: realIdx < baseTilemap.layers.length - 1,
        canMoveDown: realIdx > 0,
        canDelete: baseTilemap.layers.length > 1,
        returnFocusTo,
        actions: {
          onRename: () => {
            setRenamingLayerId(layer.id)
            setLayerNameDraft(layer.name)
          },
          onToggleVisible: () => {
            const docReady = withMaterializedTilemap(documentModel)
            onCommitDocument(
              updateTilemapLayerInDocument(docReady, layer.id, { visible: !layer.visible }),
              t('tmw.history.visLayer'),
            )
          },
          onToggleLocked: () => {
            const docReady = withMaterializedTilemap(documentModel)
            onCommitDocument(
              updateTilemapLayerInDocument(docReady, layer.id, { locked: !layer.locked }),
              t('tmw.history.lockLayer'),
            )
          },
          onDuplicate: () => {
            const docReady = withMaterializedTilemap(documentModel)
            const duped = duplicateTilemapLayerInDocument(docReady, layer.id)
            onCommitDocument(duped.document, t('tmw.history.dupLayer'))
          },
          onMoveUp: () => {
            if (realIdx >= baseTilemap.layers.length - 1) return
            const docReady = withMaterializedTilemap(documentModel)
            onCommitDocument(
              reorderTilemapLayerInDocument(docReady, layer.id, realIdx + 1),
              t('tmw.history.moveLayerUp'),
            )
          },
          onMoveDown: () => {
            if (realIdx <= 0) return
            const docReady = withMaterializedTilemap(documentModel)
            onCommitDocument(
              reorderTilemapLayerInDocument(docReady, layer.id, realIdx - 1),
              t('tmw.history.moveLayerDown'),
            )
          },
          onAddLayer: () => {
            const docReady = withMaterializedTilemap(documentModel)
            const added = addTilemapLayerInDocument(docReady, {
              insertAfterLayerId: layer.id,
            })
            onCommitDocument(added.document, t('tmw.history.addLayer'))
          },
          onDelete: () => {
            if (baseTilemap.layers.length <= 1) return
            const docReady = withMaterializedTilemap(documentModel)
            onCommitDocument(
              removeTilemapLayerInDocument(docReady, layer.id),
              t('tmw.history.delLayer'),
            )
          },
        },
      }),
    )
  }

  return (
    <>
      <div className="tile-ws-section">
        <div className="tile-ws-head">
          <span className="inspector-section-title">{t('tmw.layersTitle')}</span>
          <div className="tile-ws-btn-row compact">
            <button
              type="button"
              className="mini-button"
              data-testid="tm-ws-add-layer"
              aria-label={t('tmw.addLayer')}
              title={t('tmw.addLayer')}
              onClick={() => {
                const docReady = withMaterializedTilemap(documentModel)
                const added = addTilemapLayerInDocument(docReady, {
                  insertAfterLayerId: baseTilemap.activeLayerId,
                })
                onCommitDocument(added.document, t('tmw.history.addLayer'))
              }}
            >
              <Icon name="plus" />
            </button>
            <button
              type="button"
              className="mini-button"
              data-testid="tm-ws-dup-layer"
              aria-label={t('tmw.duplicateLayer')}
              title={t('tmw.duplicateLayer')}
              onClick={() => {
                const docReady = withMaterializedTilemap(documentModel)
                const duped = duplicateTilemapLayerInDocument(docReady, baseTilemap.activeLayerId)
                onCommitDocument(duped.document, t('tmw.history.dupLayer'))
              }}
            >
              <Icon name="duplicate" />
            </button>
            <button
              type="button"
              className="mini-button"
              data-testid="tm-ws-del-layer"
              aria-label={t('tmw.deleteLayer')}
              title={t('tmw.deleteLayer')}
              disabled={baseTilemap.layers.length <= 1}
              onClick={() => {
                const docReady = withMaterializedTilemap(documentModel)
                onCommitDocument(
                  removeTilemapLayerInDocument(docReady, baseTilemap.activeLayerId),
                  t('tmw.history.delLayer'),
                )
              }}
            >
              <Icon name="trash" />
            </button>
            {showCloseButton && onClose ? (
              <button
                type="button"
                className="mini-button"
                data-testid="tm-ws-layers-close"
                aria-label={t('tmw.cancelPaste')}
                onClick={onClose}
              >
                <Icon name="close" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="tile-ws-layer-list" data-testid="tm-ws-layer-list">
          {layersTopToBottom.map((layer) => {
            const isActive = layer.id === baseTilemap.activeLayerId
            const realIdx = baseTilemap.layers.findIndex((l) => l.id === layer.id)
            const cellCount = countLayerCells(layer)
            const longPressLayer = bindTouchLongPress((x, y, target) =>
              openLayerContextMenu(layer, realIdx, { clientX: x, clientY: y }, target),
            )
            return (
              <div
                key={layer.id}
                tabIndex={0}
                className={`tile-ws-layer-row ${isActive ? 'active' : ''}`}
                data-testid={`tm-ws-layer-row-${layer.id}`}
                onContextMenu={(e: ReactMouseEvent<HTMLDivElement>) => {
                  if (isEditableContextTarget(e.target)) return
                  e.preventDefault()
                  e.stopPropagation()
                  openLayerContextMenu(
                    layer,
                    realIdx,
                    { clientX: e.clientX, clientY: e.clientY },
                    e.currentTarget,
                  )
                }}
                onKeyDown={(e) => {
                  if (isEditableContextTarget(e.target) || !isContextMenuKeyEvent(e)) return
                  e.preventDefault()
                  e.stopPropagation()
                  openLayerContextMenu(
                    layer,
                    realIdx,
                    getKeyboardContextAnchor(e.currentTarget),
                    e.currentTarget,
                  )
                }}
                onPointerDown={(e) => {
                  if (
                    e.target instanceof Element &&
                    e.target.closest('input, select, textarea, [role="slider"]') !== null
                  ) {
                    return
                  }
                  longPressLayer.onPointerDown(e)
                }}
                onPointerMove={longPressLayer.onPointerMove}
                onPointerUp={longPressLayer.onPointerUp}
                onPointerCancel={longPressLayer.onPointerCancel}
              >
                <div className="tile-ws-layer-main">
                  <button
                    type="button"
                    className="mini-button"
                    data-testid={`tm-ws-layer-vis-${layer.id}`}
                    aria-label={t('tmw.layerVisibleAria')}
                    aria-pressed={layer.visible}
                    onClick={() => {
                      const docReady = withMaterializedTilemap(documentModel)
                      onCommitDocument(
                        updateTilemapLayerInDocument(docReady, layer.id, {
                          visible: !layer.visible,
                        }),
                        t('tmw.history.visLayer'),
                      )
                    }}
                  >
                    <Icon name={layer.visible ? 'eye' : 'eye-off'} />
                  </button>

                  <button
                    type="button"
                    className="mini-button"
                    data-testid={`tm-ws-layer-lock-${layer.id}`}
                    aria-label={t('tmw.layerLockAria')}
                    aria-pressed={layer.locked}
                    onClick={() => {
                      const docReady = withMaterializedTilemap(documentModel)
                      onCommitDocument(
                        updateTilemapLayerInDocument(docReady, layer.id, {
                          locked: !layer.locked,
                        }),
                        t('tmw.history.lockLayer'),
                      )
                    }}
                  >
                    <Icon name={layer.locked ? 'lock' : 'unlock'} />
                  </button>

                  {renamingLayerId === layer.id ? (
                    <input
                      type="text"
                      value={layerNameDraft}
                      autoFocus
                      aria-label={t('tmw.layerRenameAria')}
                      data-testid={`tm-ws-layer-name-${layer.id}`}
                      onChange={(e) => setLayerNameDraft(e.target.value)}
                      onBlur={() => {
                        setRenamingLayerId(null)
                        if (layerNameDraft.trim() && layerNameDraft.trim() !== layer.name) {
                          const docReady = withMaterializedTilemap(documentModel)
                          onCommitDocument(
                            updateTilemapLayerInDocument(docReady, layer.id, {
                              name: layerNameDraft.trim(),
                            }),
                            t('tmw.history.renameLayer'),
                          )
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.currentTarget.blur()
                        } else if (e.key === 'Escape') {
                          setRenamingLayerId(null)
                        }
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="tile-ws-layer-select"
                      onClick={() => {
                        if (consumeSuppressedClick()) return
                        if (documentModel.tilemap) {
                          onCommitDocument(
                            setActiveTilemapLayerInDocument(documentModel, layer.id),
                            t('tmw.history.selectLayer'),
                          )
                        }
                      }}
                      onDoubleClick={() => {
                        setRenamingLayerId(layer.id)
                        setLayerNameDraft(layer.name)
                      }}
                    >
                      <span className="tile-ws-layer-name">{layer.name}</span>
                      <span className="tile-ws-meta tabular">
                        {t('tmw.layerCellsMeta', { count: cellCount })}
                      </span>
                    </button>
                  )}

                  <div className="tile-ws-btn-row compact">
                    <button
                      type="button"
                      className="mini-button"
                      data-testid={`tm-ws-layer-up-${layer.id}`}
                      aria-label={t('tmw.moveLayerUp')}
                      disabled={realIdx >= baseTilemap.layers.length - 1}
                      onClick={() => {
                        const docReady = withMaterializedTilemap(documentModel)
                        onCommitDocument(
                          reorderTilemapLayerInDocument(docReady, layer.id, realIdx + 1),
                          t('tmw.history.moveLayerUp'),
                        )
                      }}
                    >
                      <Icon name="up" />
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid={`tm-ws-layer-down-${layer.id}`}
                      aria-label={t('tmw.moveLayerDown')}
                      disabled={realIdx <= 0}
                      onClick={() => {
                        const docReady = withMaterializedTilemap(documentModel)
                        onCommitDocument(
                          reorderTilemapLayerInDocument(docReady, layer.id, realIdx - 1),
                          t('tmw.history.moveLayerDown'),
                        )
                      }}
                    >
                      <Icon name="down" />
                    </button>
                  </div>
                </div>

                <PropertySliderRow
                  label={t('tmw.layerOpacityAria')}
                  valueText={`${layer.opacity}%`}
                  min={0}
                  max={100}
                  value={layer.opacity}
                  ariaLabel={t('tmw.layerOpacityAria')}
                  testId={`tm-ws-layer-opacity-${layer.id}`}
                  onChange={(opacity) => {
                    const docReady = withMaterializedTilemap(displayDoc)
                    const next = updateTilemapLayerInDocument(docReady, layer.id, { opacity })
                    onCommitDocument(next, t('tmw.history.opacityLayer'))
                  }}
                />

                <div className="tile-ws-layer-godot-opts">
                  <label className="tile-ws-subbar-check">
                    <input
                      type="checkbox"
                      checked={Boolean(layer.ySortEnabled)}
                      data-testid={`tm-ws-layer-ysort-${layer.id}`}
                      onChange={(e) => {
                        const docReady = withMaterializedTilemap(documentModel)
                        onCommitDocument(
                          updateTilemapLayerInDocument(docReady, layer.id, {
                            ySortEnabled: e.target.checked,
                          }),
                          t('tmw.history.ySortLayer'),
                        )
                      }}
                    />
                    <span>{t('tmw.layerYSort')}</span>
                  </label>
                  <label className="tile-ws-layer-z-field">
                    <span className="tile-ws-meta">{t('tmw.layerZIndex')}</span>
                    <NumericInput
                      min={-128}
                      max={128}
                      value={layer.zIndex ?? 0}
                      data-testid={`tm-ws-layer-z-${layer.id}`}
                      commitOnValidChange
                      onCommit={(zIndex) => {
                        const docReady = withMaterializedTilemap(documentModel)
                        onCommitDocument(
                          updateTilemapLayerInDocument(docReady, layer.id, { zIndex }),
                          t('tmw.history.zIndexLayer'),
                        )
                      }}
                    />
                  </label>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="tile-ws-section">
        <InspectorSection
          className="tile-ws-inspector"
          title={t('tmw.mapSetupTitle')}
          badge={`${baseTilemap.columns * baseTilemap.tileWidth}×${baseTilemap.rows * baseTilemap.tileHeight}px`}
        >
          <div className="tile-ws-presets">
            {TILE_SIZE_PRESETS.map((sz) => (
              <button
                key={sz}
                type="button"
                className={`mini-button tabular ${baseTilemap.tileWidth === sz && baseTilemap.tileHeight === sz ? 'active' : ''}`}
                data-testid={`tm-ws-preset-${sz}`}
                onClick={() => {
                  onTileWInputChange(sz)
                  onTileHInputChange(sz)
                  onApplyMapResize(sz)
                }}
              >
                {sz}×{sz}
              </button>
            ))}
          </div>

          <div className="tile-ws-form-grid">
            <label>
              <span>{t('tmw.colsLabel')}</span>
              <NumericInput
                min={1}
                max={1024}
                value={colsInput}
                data-testid="tm-ws-cols-input"
                commitOnValidChange
                onCommit={onColsInputChange}
              />
            </label>
            <label>
              <span>{t('tmw.rowsLabel')}</span>
              <NumericInput
                min={1}
                max={1024}
                value={rowsInput}
                data-testid="tm-ws-rows-input"
                commitOnValidChange
                onCommit={onRowsInputChange}
              />
            </label>
            <label>
              <span>{t('tmw.tileWLabel')}</span>
              <NumericInput
                min={1}
                max={256}
                value={tileWInput}
                data-testid="tm-ws-tw-input"
                commitOnValidChange
                onCommit={onTileWInputChange}
              />
            </label>
            <label>
              <span>{t('tmw.tileHLabel')}</span>
              <NumericInput
                min={1}
                max={256}
                value={tileHInput}
                data-testid="tm-ws-th-input"
                commitOnValidChange
                onCommit={onTileHInputChange}
              />
            </label>
          </div>

          <label className="tile-ws-scale-row">
            <span>{t('grid.type')}</span>
            <select
              value={effectiveGridConfig.type}
              aria-label={t('grid.type')}
              data-testid="tm-ws-grid-type"
              onChange={(e) => {
                const nextType = e.target.value as GridType
                const switched = switchGridType(effectiveGridConfig, nextType)
                onUpdateEffectiveGrid({
                  ...switched,
                  cellWidth:
                    nextType === 'square' || nextType === 'isometric' || nextType === 'diamond'
                      ? baseTilemap.tileWidth
                      : switched.cellWidth,
                  cellHeight:
                    nextType === 'square' || nextType === 'diamond'
                      ? baseTilemap.tileHeight
                      : switched.cellHeight,
                })
                if (!showGrid) onShowGrid(true)
              }}
            >
              {GRID_TYPES.map((gt) => (
                <option key={gt} value={gt}>
                  {t(`grid.type.${gt}`)}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="button"
            data-testid="tm-ws-resize-btn"
            onClick={() => onApplyMapResize()}
          >
            {t('tmw.applyResize')}
          </button>
        </InspectorSection>
      </div>

      <div className="tile-ws-section">
        <div className="tile-ws-head">
          <span className="inspector-section-title">{t('tmw.exportTitle')}</span>
        </div>
        <label className="tile-ws-scale-row">
          <span>{t('tmw.exportScaleLabel')}</span>
          <select
            value={exportScale}
            data-testid="tm-ws-export-scale"
            onChange={(e) => onExportScaleChange(Number(e.target.value) as 1 | 2 | 4)}
          >
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
        </label>
        <div className="tile-ws-btn-row">
          <button
            type="button"
            className="button button-accent"
            data-testid="tm-ws-export-png-btn"
            onClick={onExportPng}
          >
            <Icon name="export" />
            <span>{t('tmw.exportPng')}</span>
          </button>
          <button
            type="button"
            className="button"
            data-testid="tm-ws-export-json-btn"
            onClick={onExportJson}
          >
            <Icon name="save" />
            <span>{t('tmw.exportJson')}</span>
          </button>
        </div>
      </div>

      <StudioContextMenu request={contextMenu} onClose={() => setContextMenu(null)} />
    </>
  )
}
