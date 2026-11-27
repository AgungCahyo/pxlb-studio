import { useState } from 'react'
import type {
  Id,
  LayerKind,
  LayerNode,
  MagicLayerConfig,
  MagicLayerEffect,
  TilemapLayerConfig,
} from '@pxlb/document'
import { Icon } from '../icons'
import {
  LAYER_BLEND_MODES,
  LAYER_COLOR_TAGS,
  type LayerBlendMode,
} from '../model'

interface NewLayerTypePopoverProps {
  readonly open: boolean
  readonly onCreateKind: (kind: LayerKind) => void
  readonly onClose: () => void
}

export function NewLayerTypePopover({
  open,
  onCreateKind,
  onClose,
}: NewLayerTypePopoverProps) {
  if (!open) return null

  const items: readonly { readonly kind: LayerKind; readonly label: string; readonly icon: 'plus' | 'image' | 'tiles' | 'magic' | 'folder' }[] = [
    { kind: 'raster', label: 'Regular Layer', icon: 'plus' },
    { kind: 'reference', label: 'Reference Image / GIF', icon: 'image' },
    { kind: 'tilemap', label: 'Tilemap Layer', icon: 'tiles' },
    { kind: 'magic', label: 'Magic Layer', icon: 'magic' },
    { kind: 'group', label: 'Layer Group', icon: 'folder' },
  ]

  return (
    <div
      className="layer-type-popover bevel-panel"
      role="menu"
      aria-label="New layer type"
      data-testid="layer-type-popover"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {items.map((item) => (
        <button
          key={item.kind}
          type="button"
          className="layer-ctx-item"
          data-testid={`add-layer-${item.kind}`}
          onClick={() => {
            onCreateKind(item.kind)
            onClose()
          }}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  )
}

interface LayerContextMenuPopoverProps {
  readonly open: boolean
  readonly targetLayer: LayerNode | undefined
  readonly selectedCount: number
  readonly canMergeDown: boolean
  readonly canMergeSelected: boolean
  readonly canGroup: boolean
  readonly canUngroup: boolean
  readonly canRasterize: boolean
  readonly canPaste: boolean
  readonly hasNonBaseSelection: boolean
  readonly onOpenProperties: () => void
  readonly onDuplicate: () => void
  readonly onMergeDown: () => void
  readonly onMergeSelected: () => void
  readonly onGroup: () => void
  readonly onUngroup: () => void
  readonly onRasterize: () => void
  readonly onCopy: () => void
  readonly onCut: () => void
  readonly onPaste: () => void
  readonly onRequestDelete: () => void
  readonly onClose: () => void
}

export function LayerContextMenuPopover({
  open,
  targetLayer,
  selectedCount,
  canMergeDown,
  canMergeSelected,
  canGroup,
  canUngroup,
  canRasterize,
  canPaste,
  hasNonBaseSelection,
  onOpenProperties,
  onDuplicate,
  onMergeDown,
  onMergeSelected,
  onGroup,
  onUngroup,
  onRasterize,
  onCopy,
  onCut,
  onPaste,
  onRequestDelete,
  onClose,
}: LayerContextMenuPopoverProps) {
  if (!open || targetLayer === undefined) return null

  return (
    <div
      className="layer-context-popover bevel-panel"
      role="menu"
      aria-label="Layer contextual menu"
      data-testid="layer-context-menu"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>
          {selectedCount > 1 ? `${selectedCount} Layers` : targetLayer.name}
        </span>
        <button
          type="button"
          className="mini-button"
          aria-label="Close layer menu"
          onClick={onClose}
        >
          <Icon name="chevron" />
        </button>
      </header>
      <div className="layer-ctx-list">
        {selectedCount <= 1 ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-properties"
            onClick={() => {
              onOpenProperties()
              onClose()
            }}
          >
            <Icon name="sliders" />
            <span>Properties</span>
          </button>
        ) : null}

        <button
          type="button"
          className="layer-ctx-item"
          data-testid="ctx-layer-duplicate"
          onClick={() => {
            onDuplicate()
            onClose()
          }}
        >
          <Icon name="duplicate" />
          <span>Duplicate</span>
        </button>

        {selectedCount > 1 && canMergeSelected ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-merge-selected"
            onClick={() => {
              onMergeSelected()
              onClose()
            }}
          >
            <Icon name="merge" />
            <span>Merge Selected</span>
          </button>
        ) : canMergeDown ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-merge-down"
            onClick={() => {
              onMergeDown()
              onClose()
            }}
          >
            <Icon name="merge" />
            <span>Merge Down</span>
          </button>
        ) : null}

        {canGroup ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-group"
            onClick={() => {
              onGroup()
              onClose()
            }}
          >
            <Icon name="folder" />
            <span>Group</span>
          </button>
        ) : null}

        {canUngroup ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-ungroup"
            onClick={() => {
              onUngroup()
              onClose()
            }}
          >
            <Icon name="folder" />
            <span>Ungroup</span>
          </button>
        ) : null}

        {canRasterize ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-rasterize"
            onClick={() => {
              onRasterize()
              onClose()
            }}
          >
            <Icon name="brush" />
            <span>Rasterize</span>
          </button>
        ) : null}

        <div className="layer-ctx-divider" />

        <button
          type="button"
          className="layer-ctx-item"
          data-testid="ctx-layer-copy"
          onClick={() => {
            onCopy()
            onClose()
          }}
        >
          <Icon name="duplicate" />
          <span>Copy</span>
        </button>

        <button
          type="button"
          className="layer-ctx-item"
          data-testid="ctx-layer-cut"
          disabled={!hasNonBaseSelection}
          onClick={() => {
            onCut()
            onClose()
          }}
        >
          <Icon name="cut" />
          <span>Cut</span>
        </button>

        {canPaste ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-paste"
            onClick={() => {
              onPaste()
              onClose()
            }}
          >
            <Icon name="paste" />
            <span>Paste</span>
          </button>
        ) : null}

        <div className="layer-ctx-divider" />

        <button
          type="button"
          className="layer-ctx-item danger"
          data-testid="ctx-layer-delete"
          disabled={!hasNonBaseSelection}
          onClick={() => {
            onRequestDelete()
            onClose()
          }}
        >
          <Icon name="trash" />
          <span>Delete</span>
        </button>
      </div>
    </div>
  )
}

interface LayerPropertiesModalProps {
  readonly layer: LayerNode | undefined
  readonly isBase: boolean
  readonly onRename: (layerId: Id, name: string) => void
  readonly onChangeOpacity: (layerId: Id, opacity: number) => void
  readonly onChangeBlendMode: (layerId: Id, blend: LayerBlendMode) => void
  readonly onChangeColorTag: (layerId: Id, colorTag: string | null) => void
  readonly onUpdateTilemapConfig: (layerId: Id, cfg: TilemapLayerConfig) => void
  readonly onUpdateMagicConfig: (layerId: Id, cfg: MagicLayerConfig) => void
  readonly onRasterize: (layerId: Id) => void
  readonly onClose: () => void
}

const MAGIC_EFFECTS: readonly { readonly id: MagicLayerEffect; readonly label: string }[] = [
  { id: 'static', label: 'Static (All Frames)' },
  { id: 'float', label: 'Float Wave' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'scroll-x', label: 'Scroll Horizontal' },
  { id: 'scroll-y', label: 'Scroll Vertical' },
  { id: 'shake', label: 'Shake' },
]

export function LayerPropertiesModal({
  layer,
  isBase,
  onRename,
  onChangeOpacity,
  onChangeBlendMode,
  onChangeColorTag,
  onUpdateTilemapConfig,
  onUpdateMagicConfig,
  onRasterize,
  onClose,
}: LayerPropertiesModalProps) {
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')

  if (layer === undefined) return null

  const tileCfg: TilemapLayerConfig = layer.tilemapConfig ?? {
    tileWidth: 8,
    tileHeight: 8,
    wrapEdges: true,
    syncMatchingTiles: true,
  }
  const magicCfg: MagicLayerConfig = layer.magicConfig ?? {
    effect: 'float',
    speed: 1,
    amplitude: 2,
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="modal-dialog layer-props-dialog bevel-panel"
        role="dialog"
        aria-label="Layer properties"
        data-testid="layer-properties-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="dock-head">
          <span>Layer Properties</span>
          <span className="layer-kind-label">{layer.kind}</span>
          <button
            type="button"
            className="mini-button"
            aria-label="Close properties"
            onClick={onClose}
          >
            <Icon name="chevron" />
          </button>
        </header>

        <div className="layer-props-body">
          <div className="layer-props-row">
            <span className="layer-props-label">Name</span>
            {editingName ? (
              <div className="layer-props-name-edit">
                <input
                  type="text"
                  data-testid="layer-props-name-input"
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && nameDraft.trim()) {
                      onRename(layer.id, nameDraft.trim())
                      setEditingName(false)
                    } else if (e.key === 'Escape') {
                      setEditingName(false)
                    }
                  }}
                />
                <button
                  type="button"
                  className="mini-tool-btn"
                  aria-label="Save name"
                  onClick={() => {
                    if (nameDraft.trim()) onRename(layer.id, nameDraft.trim())
                    setEditingName(false)
                  }}
                >
                  <Icon name="check" />
                </button>
              </div>
            ) : (
              <div className="layer-props-name-view">
                <span className="layer-props-name-text">{layer.name}</span>
                {!isBase ? (
                  <button
                    type="button"
                    className="mini-tool-btn"
                    data-testid="layer-props-rename-btn"
                    aria-label="Rename layer"
                    title="Rename layer"
                    onClick={() => {
                      setNameDraft(layer.name)
                      setEditingName(true)
                    }}
                  >
                    <Icon name="edit" />
                  </button>
                ) : null}
              </div>
            )}
          </div>

          <div className="layer-props-row">
            <span className="layer-props-label">Opacity</span>
            <div className="layer-props-slider">
              <input
                type="range"
                data-testid="layer-props-opacity"
                min={0}
                max={100}
                value={layer.opacity}
                onChange={(e) => onChangeOpacity(layer.id, Number(e.target.value))}
              />
              <span className="tabular">{layer.opacity}%</span>
            </div>
          </div>

          <div className="layer-props-row">
            <span className="layer-props-label">Blend Mode</span>
            <select
              className="layer-blend-select"
              data-testid="layer-props-blend"
              value={layer.blend}
              onChange={(e) => onChangeBlendMode(layer.id, e.target.value as LayerBlendMode)}
            >
              {LAYER_BLEND_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="layer-props-row">
            <span className="layer-props-label">Row Color</span>
            <div className="layer-color-tags" role="group" aria-label="Layer row color tag">
              {LAYER_COLOR_TAGS.map((tag) => {
                const selected = (layer.colorTag ?? null) === tag.hex
                return (
                  <button
                    key={tag.id}
                    type="button"
                    className={`layer-color-swatch ${selected ? 'active' : ''} ${tag.hex === null ? 'clear' : ''}`}
                    data-testid={`layer-color-tag-${tag.id}`}
                    title={tag.label}
                    aria-label={`Color tag ${tag.label}`}
                    style={tag.hex !== null ? { backgroundColor: tag.hex } : undefined}
                    onClick={() => onChangeColorTag(layer.id, tag.hex)}
                  >
                    {tag.hex === null ? '∅' : null}
                  </button>
                )
              })}
            </div>
          </div>

          {layer.kind === 'tilemap' ? (
            <div className="layer-props-section">
              <div className="layer-props-row">
                <span className="layer-props-label">Tile Size</span>
                <div className="layer-props-pair">
                  <select
                    value={tileCfg.tileWidth}
                    aria-label="Tile width"
                    onChange={(e) =>
                      onUpdateTilemapConfig(layer.id, {
                        ...tileCfg,
                        tileWidth: Number(e.target.value),
                      })
                    }
                  >
                    {[4, 8, 12, 16, 32].map((v) => (
                      <option key={v} value={v}>
                        {v}w
                      </option>
                    ))}
                  </select>
                  <select
                    value={tileCfg.tileHeight}
                    aria-label="Tile height"
                    onChange={(e) =>
                      onUpdateTilemapConfig(layer.id, {
                        ...tileCfg,
                        tileHeight: Number(e.target.value),
                      })
                    }
                  >
                    {[4, 8, 12, 16, 32].map((v) => (
                      <option key={v} value={v}>
                        {v}h
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="layer-props-check">
                <input
                  type="checkbox"
                  checked={tileCfg.wrapEdges}
                  onChange={(e) =>
                    onUpdateTilemapConfig(layer.id, { ...tileCfg, wrapEdges: e.target.checked })
                  }
                />
                <span>Wrap strokes seamlessly at tile edges</span>
              </label>
              <label className="layer-props-check">
                <input
                  type="checkbox"
                  checked={tileCfg.syncMatchingTiles}
                  onChange={(e) =>
                    onUpdateTilemapConfig(layer.id, {
                      ...tileCfg,
                      syncMatchingTiles: e.target.checked,
                    })
                  }
                />
                <span>Auto-sync matching tile instances</span>
              </label>
            </div>
          ) : null}

          {layer.kind === 'magic' ? (
            <div className="layer-props-section">
              <div className="layer-props-row">
                <span className="layer-props-label">Animation</span>
                <select
                  value={magicCfg.effect}
                  onChange={(e) =>
                    onUpdateMagicConfig(layer.id, {
                      ...magicCfg,
                      effect: e.target.value as MagicLayerEffect,
                    })
                  }
                >
                  {MAGIC_EFFECTS.map((ef) => (
                    <option key={ef.id} value={ef.id}>
                      {ef.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="layer-props-row">
                <span className="layer-props-label">Speed</span>
                <input
                  type="range"
                  min={1}
                  max={6}
                  value={magicCfg.speed}
                  onChange={(e) =>
                    onUpdateMagicConfig(layer.id, {
                      ...magicCfg,
                      speed: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="layer-props-row">
                <span className="layer-props-label">Amplitude</span>
                <input
                  type="range"
                  min={1}
                  max={12}
                  value={magicCfg.amplitude}
                  onChange={(e) =>
                    onUpdateMagicConfig(layer.id, {
                      ...magicCfg,
                      amplitude: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
          ) : null}

          {layer.kind === 'reference' || layer.kind === 'tilemap' || layer.kind === 'magic' ? (
            <div className="layer-props-actions">
              <button
                type="button"
                className="accent"
                data-testid="layer-props-rasterize"
                onClick={() => {
                  onRasterize(layer.id)
                  onClose()
                }}
              >
                Rasterize to Regular Layer
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

interface DeleteLayersConfirmModalProps {
  readonly open: boolean
  readonly count: number
  readonly names: readonly string[]
  readonly onConfirm: () => void
  readonly onCancel: () => void
}

export function DeleteLayersConfirmModal({
  open,
  count,
  names,
  onConfirm,
  onCancel,
}: DeleteLayersConfirmModalProps) {
  if (!open) return null

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal-dialog bevel-panel"
        role="alertdialog"
        aria-label="Confirm layer deletion"
        data-testid="delete-layer-confirm-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="dock-head">
          <span>Delete {count > 1 ? `${count} Layers` : 'Layer'}?</span>
        </header>
        <div className="layer-confirm-body">
          <p>
            Remove {names.slice(0, 3).join(', ')}
            {names.length > 3 ? ` +${names.length - 3} more` : ''}? This can be undone.
          </p>
          <div className="layer-confirm-actions">
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="danger-btn"
              data-testid="confirm-delete-layers"
              onClick={onConfirm}
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
