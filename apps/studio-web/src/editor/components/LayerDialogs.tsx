import { useEffect, useRef, useState } from 'react'
import type {
  Cel,
  Frame,
  FrameTag,
  Id,
  LayerKind,
  LayerNode,
  LayerPatternFx,
  MagicEasing,
  MagicLayerConfig,
  MagicLayerEffect,
  ReferenceLayerConfig,
  TagDirection,
  TilemapLayerConfig,
} from '@pxlb/document'
import { formatDisplayIndex } from '../config/workspaceDefaults'
import { Icon } from '../icons'
import {
  hasActiveLayerFx,
  LAYER_BLEND_MODES,
  LAYER_COLOR_TAGS,
  type LayerBlendMode,
} from '../model'

interface NewLayerTypePopoverProps {
  readonly open: boolean
  readonly celLayerBlocked: boolean
  readonly onCreateKind: (kind: LayerKind) => void
  readonly onClose: () => void
}

export function NewLayerTypePopover({
  open,
  celLayerBlocked,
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
          disabled={celLayerBlocked && item.kind !== 'group'}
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
  readonly canMergeGroup: boolean
  readonly canGroup: boolean
  readonly canUngroup: boolean
  readonly canRasterize: boolean
  readonly canRasterizeFx?: boolean
  readonly canPaste: boolean
  readonly hasNonBaseSelection: boolean
  readonly onOpenProperties: () => void
  readonly onDuplicate: () => void
  readonly onMergeDown: () => void
  readonly onMergeSelected: () => void
  readonly onMergeGroup: () => void
  readonly onGroup: () => void
  readonly onUngroup: () => void
  readonly onRasterize: () => void
  readonly onRasterizeFx?: () => void
  readonly onToggleCroppingMask?: (value: boolean) => void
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
  canMergeGroup,
  canGroup,
  canUngroup,
  canRasterize,
  canRasterizeFx = false,
  canPaste,
  hasNonBaseSelection,
  onOpenProperties,
  onDuplicate,
  onMergeDown,
  onMergeSelected,
  onMergeGroup,
  onGroup,
  onUngroup,
  onRasterize,
  onRasterizeFx,
  onToggleCroppingMask,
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

        {selectedCount <= 1 && hasNonBaseSelection && onToggleCroppingMask !== undefined ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-cropping-mask"
            aria-pressed={Boolean(targetLayer.croppingMask)}
            onClick={() => {
              onToggleCroppingMask(!Boolean(targetLayer.croppingMask))
              onClose()
            }}
          >
            <Icon name={targetLayer.croppingMask ? 'check' : 'alpha-lock'} />
            <span>{targetLayer.croppingMask ? 'Disable Cropping Mask' : 'Cropping Mask'}</span>
          </button>
        ) : null}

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
        ) : canMergeGroup ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-merge-group"
            onClick={() => {
              onMergeGroup()
              onClose()
            }}
          >
            <Icon name="merge" />
            <span>Merge Group</span>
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

        {canRasterizeFx && onRasterizeFx !== undefined ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-rasterize-fx"
            onClick={() => {
              onRasterizeFx()
              onClose()
            }}
          >
            <Icon name="fx" />
            <span>Rasterize FX</span>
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
  readonly onImportReference?: (layerId: Id) => void
  readonly onToggleClippingMask?: (layerId: Id, value: boolean) => void
  readonly onToggleCroppingMask?: (layerId: Id, value: boolean) => void
  readonly onToggleGroupMask?: (layerId: Id, value: boolean) => void
  readonly onChangeFxOutline?: (layerId: Id, color: string | null) => void
  readonly onChangeFxColorOverlay?: (layerId: Id, color: string | null) => void
  readonly onChangeFxPattern?: (layerId: Id, pattern: LayerPatternFx | null) => void
  readonly onToggleFxAntiAlias?: (layerId: Id, value: boolean) => void
  readonly onRasterizeFx?: (layerId: Id) => void
  readonly onConvertToTilemap?: (layerId: Id) => void
  readonly onUpdateReferenceConfig?: (layerId: Id, cfg: ReferenceLayerConfig) => void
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
  { id: 'wave', label: 'Wave Distortion' },
  { id: 'skew', label: 'Skew' },
  { id: 'tween', label: 'Tween' },
]

const MAGIC_EASINGS: readonly { readonly id: MagicEasing; readonly label: string }[] = [
  { id: 'linear', label: 'Linear' },
  { id: 'ease-in', label: 'Ease In' },
  { id: 'ease-out', label: 'Ease Out' },
  { id: 'ease-in-out', label: 'Ease In-Out' },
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
  onImportReference,
  onToggleClippingMask,
  onToggleCroppingMask,
  onToggleGroupMask,
  onChangeFxOutline,
  onChangeFxColorOverlay,
  onChangeFxPattern,
  onToggleFxAntiAlias,
  onRasterizeFx,
  onConvertToTilemap,
  onUpdateReferenceConfig,
  onRasterize,
  onClose,
}: LayerPropertiesModalProps) {
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(layer?.name ?? '')

  useEffect(() => {
    setEditingName(false)
    setNameDraft(layer?.name ?? '')
  }, [layer?.id, layer?.name])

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

          {!isBase && layer.kind === 'group' && onToggleGroupMask !== undefined ? (
            <label className="layer-props-check">
              <input
                type="checkbox"
                data-testid="layer-props-group-mask"
                checked={Boolean(layer.groupMask)}
                onChange={(e) => onToggleGroupMask(layer.id, e.target.checked)}
              />
              <span>Group as Mask (bottom child clips group)</span>
            </label>
          ) : null}

          {!isBase && layer.kind !== 'group' && onToggleClippingMask !== undefined ? (
            <label className="layer-props-check">
              <input
                type="checkbox"
                data-testid="layer-props-clipping-mask"
                checked={Boolean(layer.clippingMask)}
                onChange={(e) => onToggleClippingMask(layer.id, e.target.checked)}
              />
              <span>Clipping Mask (clip to layer below)</span>
            </label>
          ) : null}

          {!isBase && onToggleCroppingMask !== undefined ? (
            <label className="layer-props-check">
              <input
                type="checkbox"
                data-testid="layer-props-cropping-mask"
                checked={Boolean(layer.croppingMask)}
                onChange={(e) => onToggleCroppingMask(layer.id, e.target.checked)}
              />
              <span>Cropping Mask (alpha-only crop to layer below)</span>
            </label>
          ) : null}

          {!isBase && layer.kind !== 'group' && layer.kind !== 'reference' ? (
            <div className="layer-props-section">
              {onChangeFxOutline !== undefined ? (
                <div className="layer-props-row">
                  <span className="layer-props-label">FX Outline</span>
                  <div className="layer-props-pair">
                    <label className="layer-props-check">
                      <input
                        type="checkbox"
                        data-testid="layer-props-fx-outline-toggle"
                        checked={layer.fxOutline !== null && layer.fxOutline !== undefined}
                        onChange={(e) =>
                          onChangeFxOutline(layer.id, e.target.checked ? '#000000' : null)
                        }
                      />
                      <span>Enable</span>
                    </label>
                    {layer.fxOutline !== null && layer.fxOutline !== undefined ? (
                      <input
                        type="color"
                        aria-label="FX outline color"
                        value={layer.fxOutline}
                        onChange={(e) => onChangeFxOutline(layer.id, e.target.value)}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}

              {onChangeFxColorOverlay !== undefined ? (
                <div className="layer-props-row">
                  <span className="layer-props-label">FX Color Overlay</span>
                  <div className="layer-props-pair">
                    <label className="layer-props-check">
                      <input
                        type="checkbox"
                        data-testid="layer-props-fx-overlay-toggle"
                        checked={layer.fxColorOverlay !== null && layer.fxColorOverlay !== undefined}
                        onChange={(e) =>
                          onChangeFxColorOverlay(layer.id, e.target.checked ? '#ff4d6d' : null)
                        }
                      />
                      <span>Enable</span>
                    </label>
                    {layer.fxColorOverlay !== null && layer.fxColorOverlay !== undefined ? (
                      <input
                        type="color"
                        aria-label="FX color overlay"
                        value={layer.fxColorOverlay}
                        onChange={(e) => onChangeFxColorOverlay(layer.id, e.target.value)}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}

              {onChangeFxPattern !== undefined ? (
                <div className="layer-props-row">
                  <span className="layer-props-label">FX Pattern</span>
                  <select
                    data-testid="layer-props-fx-pattern"
                    aria-label="FX pattern fill"
                    value={layer.fxPattern ?? ''}
                    onChange={(e) =>
                      onChangeFxPattern(
                        layer.id,
                        e.target.value === '' ? null : (e.target.value as LayerPatternFx),
                      )
                    }
                  >
                    <option value="">None</option>
                    <option value="checker">Checker</option>
                    <option value="stripes">Stripes</option>
                    <option value="dots">Dots</option>
                  </select>
                </div>
              ) : null}

              {onToggleFxAntiAlias !== undefined ? (
                <label className="layer-props-check">
                  <input
                    type="checkbox"
                    data-testid="layer-props-fx-aa"
                    checked={Boolean(layer.fxAntiAlias)}
                    onChange={(e) => onToggleFxAntiAlias(layer.id, e.target.checked)}
                  />
                  <span>FX Auto Anti-Alias Edges</span>
                </label>
              ) : null}

              {hasActiveLayerFx(layer) && onRasterizeFx !== undefined ? (
                <button
                  type="button"
                  data-testid="layer-props-rasterize-fx"
                  onClick={() => {
                    onRasterizeFx(layer.id)
                    onClose()
                  }}
                >
                  Rasterize Layer FX
                </button>
              ) : null}
            </div>
          ) : null}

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
              <div className="layer-props-row">
                <span className="layer-props-label">Easing</span>
                <select
                  aria-label="Magic easing"
                  data-testid="layer-props-magic-easing"
                  value={magicCfg.easing ?? 'linear'}
                  onChange={(e) =>
                    onUpdateMagicConfig(layer.id, {
                      ...magicCfg,
                      easing: e.target.value as MagicEasing,
                    })
                  }
                >
                  {MAGIC_EASINGS.map((es) => (
                    <option key={es.id} value={es.id}>
                      {es.label}
                    </option>
                  ))}
                </select>
              </div>
              {magicCfg.effect === 'tween' ? (
                <>
                  <div className="layer-props-row">
                    <span className="layer-props-label">Tween Y Offset</span>
                    <input
                      type="number"
                      min={-128}
                      max={128}
                      aria-label="Magic tween Y"
                      value={magicCfg.tweenY ?? 0}
                      onChange={(e) =>
                        onUpdateMagicConfig(layer.id, {
                          ...magicCfg,
                          tweenY: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <label className="layer-props-check">
                    <input
                      type="checkbox"
                      checked={magicCfg.tweenOpacity !== undefined && magicCfg.tweenOpacity < 100}
                      onChange={(e) =>
                        onUpdateMagicConfig(layer.id, {
                          ...magicCfg,
                          tweenOpacity: e.target.checked ? 0 : 100,
                        })
                      }
                    />
                    <span>Tween Opacity Fade-Out</span>
                  </label>
                </>
              ) : null}
            </div>
          ) : null}

          {layer.kind === 'reference' ? (
            <div className="layer-props-section">
              <div className="layer-props-row">
                <span className="layer-props-label">Source</span>
                <span className="layer-props-hint tabular">
                  {(layer.referenceConfig?.frames.length ?? 0) > 0
                    ? `${layer.referenceConfig!.frames.length} frame(s) loaded`
                    : 'No image/GIF imported'}
                </span>
              </div>
              {layer.referenceConfig !== undefined && onUpdateReferenceConfig !== undefined ? (
                <>
                  <div className="layer-props-row">
                    <span className="layer-props-label">Offset X / Y</span>
                    <div className="layer-props-pair">
                      <input
                        type="number"
                        aria-label="Reference offset X"
                        value={layer.referenceConfig.offsetX}
                        onChange={(e) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            offsetX: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <input
                        type="number"
                        aria-label="Reference offset Y"
                        value={layer.referenceConfig.offsetY}
                        onChange={(e) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            offsetY: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="layer-props-row">
                    <span className="layer-props-label">Scale</span>
                    <div className="layer-props-pair">
                      <input
                        type="range"
                        min={25}
                        max={400}
                        aria-label="Reference scale percent"
                        value={Math.round((layer.referenceConfig.scale ?? 1) * 100)}
                        onChange={(e) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            scale: (Number(e.target.value) || 100) / 100,
                          })
                        }
                      />
                      <span className="tabular">
                        {Math.round((layer.referenceConfig.scale ?? 1) * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            offsetX: 0,
                            offsetY: 0,
                            scale: 1,
                            rotation: 0,
                            flipX: false,
                            flipY: false,
                          })
                        }
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                  <div className="layer-props-row">
                    <span className="layer-props-label">Rotation</span>
                    <div className="layer-props-pair">
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        aria-label="Reference rotation degrees"
                        value={layer.referenceConfig.rotation ?? 0}
                        onChange={(e) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            rotation: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <span className="tabular">{layer.referenceConfig.rotation ?? 0}°</span>
                    </div>
                  </div>
                  <div className="layer-props-pair">
                    <label className="layer-props-check">
                      <input
                        type="checkbox"
                        checked={Boolean(layer.referenceConfig.flipX)}
                        onChange={(e) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            flipX: e.target.checked,
                          })
                        }
                      />
                      <span>Flip H</span>
                    </label>
                    <label className="layer-props-check">
                      <input
                        type="checkbox"
                        checked={Boolean(layer.referenceConfig.flipY)}
                        onChange={(e) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            flipY: e.target.checked,
                          })
                        }
                      />
                      <span>Flip V</span>
                    </label>
                  </div>
                </>
              ) : null}
              {onImportReference !== undefined ? (
                <button
                  type="button"
                  data-testid="layer-props-import-ref"
                  onClick={() => onImportReference(layer.id)}
                >
                  {(layer.referenceConfig?.frames.length ?? 0) > 0
                    ? 'Replace Reference Image / GIF'
                    : 'Import Reference Image / GIF'}
                </button>
              ) : null}
            </div>
          ) : null}

          {layer.kind === 'raster' && !isBase && onConvertToTilemap !== undefined ? (
            <div className="layer-props-actions">
              <button
                type="button"
                data-testid="layer-props-convert-tilemap"
                onClick={() => {
                  onConvertToTilemap(layer.id)
                  onClose()
                }}
              >
                Convert to Tilemap
              </button>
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

const TAG_SWATCHES = ['#3e63dd', '#30a46c', '#f5a524', '#e5484d', '#8e4ec6', '#e93d82'] as const

interface FrameContextMenuPopoverProps {
  readonly open: boolean
  readonly selectedFrames: readonly Frame[]
  readonly selectedMinIndex: number
  readonly selectedMaxIndex: number
  readonly totalFrames: number
  readonly indicesStartAtZero?: boolean
  readonly canPasteFrames: boolean
  readonly onChangeDuration: (frameIds: readonly Id[], durationMs: number) => void
  readonly onDuplicate: () => void
  readonly onCopy: () => void
  readonly onCut: () => void
  readonly onPaste: () => void
  readonly onDelete: () => void
  readonly onCreateTag: (
    label: string,
    color: string,
    start: number,
    end: number,
    direction?: TagDirection,
    loopCount?: number,
  ) => void
  readonly onClose: () => void
}

export function FrameContextMenuPopover({
  open,
  selectedFrames,
  selectedMinIndex,
  selectedMaxIndex,
  totalFrames,
  indicesStartAtZero = false,
  canPasteFrames,
  onChangeDuration,
  onDuplicate,
  onCopy,
  onCut,
  onPaste,
  onDelete,
  onCreateTag,
  onClose,
}: FrameContextMenuPopoverProps) {
  const firstFrame = selectedFrames[0]
  const [durationDraft, setDurationDraft] = useState(firstFrame?.durationMs ?? 100)
  const [tagFormOpen, setTagFormOpen] = useState(false)
  const [tagLabel, setTagLabel] = useState('Clip')
  const [tagColor, setTagColor] = useState<string>(TAG_SWATCHES[0])
  const [tagDirection, setTagDirection] = useState<TagDirection>('forward')
  const [tagLoopCount, setTagLoopCount] = useState(0)
  const scrubRef = useRef<{ startX: number; origMs: number; lastMs: number } | null>(null)

  useEffect(() => {
    if (firstFrame !== undefined) {
      setDurationDraft(firstFrame.durationMs)
    }
  }, [firstFrame?.id, firstFrame?.durationMs])

  if (!open || firstFrame === undefined) return null

  const fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(20, durationDraft))))
  const frameIds = selectedFrames.map((f) => f.id)

  return (
    <div
      className="frame-context-popover bevel-panel"
      role="menu"
      aria-label="Frame contextual menu"
      data-testid="frame-context-menu"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>
          {selectedFrames.length > 1
            ? `${selectedFrames.length} Frames (${formatDisplayIndex(selectedMinIndex, indicesStartAtZero)}-${formatDisplayIndex(selectedMaxIndex, indicesStartAtZero)})`
            : firstFrame.name}
        </span>
        <button
          type="button"
          className="mini-button"
          aria-label="Close frame menu"
          onClick={onClose}
        >
          <Icon name="chevron" />
        </button>
      </header>

      <div className="ctx-section">
        <div className="ctx-duration-row">
          <span
            className="ctx-drag-label"
            title="Drag horizontally to adjust frame duration"
            onPointerDown={(e) => {
              e.stopPropagation()
              e.currentTarget.setPointerCapture(e.pointerId)
              scrubRef.current = { startX: e.clientX, origMs: durationDraft, lastMs: durationDraft }
            }}
            onPointerMove={(e) => {
              const st = scrubRef.current
              if (st === null) return
              const nextMs = Math.max(20, Math.min(5000, Math.round((st.origMs + (e.clientX - st.startX) * 3) / 10) * 10))
              st.lastMs = nextMs
              setDurationDraft(nextMs)
            }}
            onPointerUp={(e) => {
              const st = scrubRef.current
              scrubRef.current = null
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId)
              }
              if (st !== null) {
                onChangeDuration(frameIds, st.lastMs)
              }
            }}
          >
            &lt; Duration &gt;
          </span>
          <label className="ctx-num-pair">
            <input
              type="number"
              data-testid="ctx-frame-duration-ms"
              min={20}
              max={5000}
              step={10}
              value={durationDraft}
              onChange={(e) => {
                const ms = Math.max(20, Math.min(5000, Number(e.target.value) || 100))
                setDurationDraft(ms)
                onChangeDuration(frameIds, ms)
              }}
            />
            <span>ms</span>
          </label>
          <label className="ctx-num-pair">
            <input
              type="number"
              data-testid="ctx-frame-fps"
              min={1}
              max={60}
              value={fps}
              onChange={(e) => {
                const nextFps = Math.max(1, Math.min(60, Number(e.target.value) || 10))
                const ms = Math.max(20, Math.min(5000, Math.round(1000 / nextFps)))
                setDurationDraft(ms)
                onChangeDuration(frameIds, ms)
              }}
            />
            <span>fps</span>
          </label>
        </div>
      </div>

      <div className="layer-ctx-list">
        <button
          type="button"
          className="layer-ctx-item"
          data-testid="ctx-frame-tag-toggle"
          onClick={() => setTagFormOpen((v) => !v)}
        >
          <Icon name="tag" />
          <span>Tag ({formatDisplayIndex(selectedMinIndex, indicesStartAtZero)}..{formatDisplayIndex(selectedMaxIndex, indicesStartAtZero)})</span>
        </button>

        {tagFormOpen ? (
          <div className="ctx-inline-form" data-testid="ctx-frame-tag-form">
            <input
              type="text"
              data-testid="ctx-frame-tag-label"
              placeholder="Tag name"
              value={tagLabel}
              onChange={(e) => setTagLabel(e.target.value)}
            />
            <div className="layer-color-tags">
              {TAG_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`layer-color-swatch ${tagColor === hex ? 'active' : ''}`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Tag color ${hex}`}
                  onClick={() => setTagColor(hex)}
                />
              ))}
            </div>
            <div className="ctx-range-row">
              <label className="ctx-num-pair">
                <span>Dir</span>
                <select
                  data-testid="ctx-frame-tag-direction"
                  value={tagDirection}
                  onChange={(e) => setTagDirection(e.target.value as TagDirection)}
                >
                  <option value="forward">Forward</option>
                  <option value="reverse">Reverse</option>
                  <option value="ping-pong">Ping-Pong</option>
                </select>
              </label>
              <label className="ctx-num-pair">
                <span>Loops</span>
                <input
                  type="number"
                  data-testid="ctx-frame-tag-loops"
                  min={0}
                  max={99}
                  value={tagLoopCount}
                  title="0 = infinite"
                  onChange={(e) =>
                    setTagLoopCount(Math.max(0, Math.min(99, Number(e.target.value) || 0)))
                  }
                />
              </label>
            </div>
            <button
              type="button"
              className="accent"
              data-testid="ctx-frame-tag-create"
              onClick={() => {
                onCreateTag(
                  tagLabel.trim() || 'Clip',
                  tagColor,
                  selectedMinIndex,
                  selectedMaxIndex,
                  tagDirection,
                  tagLoopCount,
                )
                setTagFormOpen(false)
                onClose()
              }}
            >
              Create Tag
            </button>
          </div>
        ) : null}

        <button
          type="button"
          className="layer-ctx-item"
          data-testid="ctx-frame-duplicate"
          onClick={() => {
            onDuplicate()
            onClose()
          }}
        >
          <Icon name="duplicate" />
          <span>Duplicate</span>
        </button>

        <button
          type="button"
          className="layer-ctx-item"
          data-testid="ctx-frame-copy"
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
          data-testid="ctx-frame-cut"
          disabled={totalFrames <= selectedFrames.length}
          onClick={() => {
            onCut()
            onClose()
          }}
        >
          <Icon name="cut" />
          <span>Cut</span>
        </button>

        {canPasteFrames ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-frame-paste"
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
          data-testid="ctx-frame-delete"
          disabled={totalFrames <= 1}
          onClick={() => {
            onDelete()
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

interface FrameTagPopoverProps {
  readonly tag: FrameTag | undefined
  readonly frameCount: number
  readonly indicesStartAtZero?: boolean
  readonly onUpdateTag: (
    tagId: Id,
    patch: {
      readonly label: string
      readonly color: string
      readonly start: number
      readonly end: number
      readonly direction?: TagDirection
      readonly loopCount?: number
    },
  ) => void
  readonly onDeleteTag: (tagId: Id) => void
  readonly onClose: () => void
}

export function FrameTagPopover({
  tag,
  frameCount,
  indicesStartAtZero = false,
  onUpdateTag,
  onDeleteTag,
  onClose,
}: FrameTagPopoverProps) {
  const indexOffset = indicesStartAtZero ? 0 : 1
  const minDisplay = indexOffset
  const maxDisplay = Math.max(indexOffset, frameCount - 1 + indexOffset)
  const [label, setLabel] = useState(tag?.label ?? '')
  const [color, setColor] = useState(tag?.color ?? TAG_SWATCHES[0])
  const [startNum, setStartNum] = useState((tag?.start ?? 0) + indexOffset)
  const [endNum, setEndNum] = useState((tag?.end ?? 0) + indexOffset)
  const [direction, setDirection] = useState<TagDirection>(tag?.direction ?? 'forward')
  const [loopCount, setLoopCount] = useState(tag?.loopCount ?? 0)

  useEffect(() => {
    if (tag !== undefined) {
      setLabel(tag.label)
      setColor(tag.color)
      setStartNum(tag.start + indexOffset)
      setEndNum(tag.end + indexOffset)
      setDirection(tag.direction ?? 'forward')
      setLoopCount(tag.loopCount ?? 0)
    }
  }, [
    tag?.id,
    tag?.label,
    tag?.color,
    tag?.start,
    tag?.end,
    tag?.direction,
    tag?.loopCount,
    indexOffset,
  ])

  if (tag === undefined) return null

  return (
    <div
      className="tag-props-popover bevel-panel"
      role="dialog"
      aria-label="Edit frame tag"
      data-testid="frame-tag-popover"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>Tag Properties</span>
        <button
          type="button"
          className="mini-button"
          aria-label="Close tag properties"
          onClick={onClose}
        >
          <Icon name="chevron" />
        </button>
      </header>
      <div className="ctx-inline-form">
        <input
          type="text"
          data-testid="tag-edit-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <div className="ctx-range-row">
          <label className="ctx-num-pair">
            <span>From</span>
            <input
              type="number"
              min={minDisplay}
              max={maxDisplay}
              value={startNum}
              onChange={(e) => {
                const parsed = Number(e.target.value)
                const fallback = minDisplay
                const clamped = Number.isFinite(parsed)
                  ? Math.max(minDisplay, Math.min(maxDisplay, Math.floor(parsed)))
                  : fallback
                setStartNum(clamped)
              }}
            />
          </label>
          <label className="ctx-num-pair">
            <span>To</span>
            <input
              type="number"
              min={minDisplay}
              max={maxDisplay}
              value={endNum}
              onChange={(e) => {
                const parsed = Number(e.target.value)
                const fallback = minDisplay
                const clamped = Number.isFinite(parsed)
                  ? Math.max(minDisplay, Math.min(maxDisplay, Math.floor(parsed)))
                  : fallback
                setEndNum(clamped)
              }}
            />
          </label>
        </div>
        <div className="ctx-range-row">
          <label className="ctx-num-pair">
            <span>Dir</span>
            <select
              data-testid="tag-edit-direction"
              value={direction}
              onChange={(e) => setDirection(e.target.value as TagDirection)}
            >
              <option value="forward">Forward</option>
              <option value="reverse">Reverse</option>
              <option value="ping-pong">Ping-Pong</option>
            </select>
          </label>
          <label className="ctx-num-pair">
            <span>Loops</span>
            <input
              type="number"
              data-testid="tag-edit-loops"
              min={0}
              max={99}
              value={loopCount}
              title="0 = infinite"
              onChange={(e) =>
                setLoopCount(Math.max(0, Math.min(99, Number(e.target.value) || 0)))
              }
            />
          </label>
        </div>
        <div className="layer-color-tags">
          {TAG_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`layer-color-swatch ${color === hex ? 'active' : ''}`}
              style={{ backgroundColor: hex }}
              aria-label={`Tag color ${hex}`}
              onClick={() => setColor(hex)}
            />
          ))}
        </div>
        <div className="layer-confirm-actions">
          <button
            type="button"
            className="danger-btn"
            data-testid="tag-delete-btn"
            onClick={() => {
              onDeleteTag(tag.id)
              onClose()
            }}
          >
            Delete
          </button>
          <button
            type="button"
            className="accent"
            data-testid="tag-save-btn"
            onClick={() => {
              onUpdateTag(tag.id, {
                label: label.trim() || tag.label,
                color,
                start: startNum - indexOffset,
                end: endNum - indexOffset,
                direction,
                loopCount,
              })
              onClose()
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}

interface CelContextMenuPopoverProps {
  readonly open: boolean
  readonly primaryCel: Cel | undefined
  readonly selectedCount: number
  readonly canShiftLeft: boolean
  readonly canShiftRight: boolean
  readonly canLink: boolean
  readonly canUnlink: boolean
  readonly canPasteCels: boolean
  readonly onChangeCelOpacity: (opacity: number) => void
  readonly onChangeCelZIndex: (zIndex: number | null) => void
  readonly onChangeCelCustomData: (customData: string | null) => void
  readonly onShiftCels: (delta: -1 | 1, swapping: boolean) => void
  readonly onLinkCels: () => void
  readonly onUnlinkCels: () => void
  readonly onCopyCels: () => void
  readonly onCutCels: () => void
  readonly onPasteCels: () => void
  readonly onDeleteCels: () => void
  readonly onClose: () => void
}

export function CelContextMenuPopover({
  open,
  primaryCel,
  selectedCount,
  canShiftLeft,
  canShiftRight,
  canLink,
  canUnlink,
  canPasteCels,
  onChangeCelOpacity,
  onChangeCelZIndex,
  onChangeCelCustomData,
  onShiftCels,
  onLinkCels,
  onUnlinkCels,
  onCopyCels,
  onCutCels,
  onPasteCels,
  onDeleteCels,
  onClose,
}: CelContextMenuPopoverProps) {
  const [swapping, setSwapping] = useState(false)
  const [zDraft, setZDraft] = useState(primaryCel?.zIndexOverride !== null && primaryCel?.zIndexOverride !== undefined ? String(primaryCel.zIndexOverride) : '')
  const [dataDraft, setDataDraft] = useState(primaryCel?.customData ?? '')

  useEffect(() => {
    setZDraft(
      primaryCel?.zIndexOverride !== null && primaryCel?.zIndexOverride !== undefined
        ? String(primaryCel.zIndexOverride)
        : '',
    )
    setDataDraft(primaryCel?.customData ?? '')
  }, [primaryCel?.id, primaryCel?.zIndexOverride, primaryCel?.customData])

  if (!open || primaryCel === undefined) return null

  return (
    <div
      className="cel-context-popover bevel-panel"
      role="menu"
      aria-label="Cel contextual menu"
      data-testid="cel-context-menu"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <span>{selectedCount > 1 ? `${selectedCount} Cels` : 'Cel Options'}</span>
        <button
          type="button"
          className="mini-button"
          aria-label="Close cel menu"
          onClick={onClose}
        >
          <Icon name="chevron" />
        </button>
      </header>

      <div className="ctx-section">
        <div className="ctx-field-row">
          <span className="ctx-field-label">Opacity</span>
          <input
            type="range"
            data-testid="ctx-cel-opacity"
            min={0}
            max={100}
            value={primaryCel.opacity}
            onChange={(e) => onChangeCelOpacity(Number(e.target.value))}
          />
          <span className="tabular ctx-pct">{primaryCel.opacity}%</span>
          <button
            type="button"
            className="mini-button"
            data-testid="ctx-cel-opacity-reset"
            title="Reset cel opacity to inherit layer opacity (100%)"
            aria-label="Reset cel opacity"
            onClick={() => onChangeCelOpacity(100)}
          >
            ×
          </button>
        </div>

        <div className="ctx-field-row">
          <span className="ctx-field-label">Z-index</span>
          <input
            type="number"
            data-testid="ctx-cel-zindex"
            placeholder="auto"
            value={zDraft}
            onChange={(e) => {
              setZDraft(e.target.value)
              if (e.target.value.trim() === '') {
                onChangeCelZIndex(null)
              } else {
                const parsed = Number(e.target.value)
                if (Number.isFinite(parsed)) onChangeCelZIndex(Math.round(parsed))
              }
            }}
          />
          {primaryCel.zIndexOverride !== null ? (
            <button
              type="button"
              className="mini-button"
              title="Clear z-index override"
              aria-label="Clear z-index"
              onClick={() => {
                setZDraft('')
                onChangeCelZIndex(null)
              }}
            >
              ×
            </button>
          ) : null}
        </div>

        <div className="ctx-field-row">
          <span className="ctx-field-label">Data</span>
          <input
            type="text"
            data-testid="ctx-cel-custom-data"
            placeholder="Custom string..."
            value={dataDraft}
            onChange={(e) => {
              setDataDraft(e.target.value)
              onChangeCelCustomData(e.target.value.length > 0 ? e.target.value : null)
            }}
          />
          {dataDraft.length > 0 ? (
            <button
              type="button"
              className="mini-button"
              title="Clear custom data"
              aria-label="Clear custom data"
              onClick={() => {
                setDataDraft('')
                onChangeCelCustomData(null)
              }}
            >
              ×
            </button>
          ) : null}
        </div>

        <div className="ctx-shift-row">
          <button
            type="button"
            className="mini-tool-btn"
            data-testid="ctx-cel-shift-left"
            disabled={!canShiftLeft}
            title="Shift selected cel(s) left"
            onClick={() => onShiftCels(-1, swapping)}
          >
            <Icon name="shift-left" />
          </button>
          <button
            type="button"
            className="mini-tool-btn"
            data-testid="ctx-cel-shift-right"
            disabled={!canShiftRight}
            title="Shift selected cel(s) right"
            onClick={() => onShiftCels(1, swapping)}
          >
            <Icon name="shift-right" />
          </button>
          <label className="swapping-toggle" title="Swap with neighbor cel when shifting">
            <input
              type="checkbox"
              data-testid="ctx-cel-swapping"
              checked={swapping}
              onChange={(e) => setSwapping(e.target.checked)}
            />
            <span>Swapping</span>
          </label>
        </div>
      </div>

      <div className="layer-ctx-list">
        {canLink ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-cel-link"
            onClick={() => {
              onLinkCels()
              onClose()
            }}
          >
            <Icon name="link" />
            <span>Link Cels</span>
          </button>
        ) : null}

        {canUnlink ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-cel-unlink"
            onClick={() => {
              onUnlinkCels()
              onClose()
            }}
          >
            <Icon name="unlink" />
            <span>Unlink</span>
          </button>
        ) : null}

        <button
          type="button"
          className="layer-ctx-item"
          data-testid="ctx-cel-copy"
          onClick={() => {
            onCopyCels()
            onClose()
          }}
        >
          <Icon name="duplicate" />
          <span>Copy</span>
        </button>

        <button
          type="button"
          className="layer-ctx-item"
          data-testid="ctx-cel-cut"
          onClick={() => {
            onCutCels()
            onClose()
          }}
        >
          <Icon name="cut" />
          <span>Cut</span>
        </button>

        {canPasteCels ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-cel-paste"
            onClick={() => {
              onPasteCels()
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
          data-testid="ctx-cel-delete"
          onClick={() => {
            onDeleteCels()
            onClose()
          }}
        >
          <Icon name="trash" />
          <span>Delete &amp; Shift Left</span>
        </button>
      </div>
    </div>
  )
}
