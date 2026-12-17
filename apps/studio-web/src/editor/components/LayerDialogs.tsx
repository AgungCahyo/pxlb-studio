import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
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
import {
  computeContextMenuPosition,
  type ContextMenuAnchor,
  type ContextMenuPlacement,
} from '../contextMenu/contextMenuTypes'
import { Icon } from '../icons'
import type { MessageId } from '../locale'
import { useStudioText } from '../localeContext'
import { StudioColorField } from './StudioColorField'
import { StudioModal } from './StudioModal'
import { usePopoverDismiss } from './usePopoverDismiss'
import { NumericInput } from '../input/NumericInput'
import { evaluateNumericDraft } from '../input/numericDraft'
import {
  hasActiveLayerFx,
  LAYER_BLEND_MODES,
  LAYER_COLOR_TAGS,
  type LayerBlendMode,
} from '../model'

function useAnchoredPopoverPosition(
  open: boolean,
  popoverRef: RefObject<HTMLElement | null>,
  anchor: ContextMenuAnchor | null | undefined,
): ContextMenuPlacement | null {
  const [placement, setPlacement] = useState<ContextMenuPlacement | null>(null)

  useLayoutEffect(() => {
    if (!open || !anchor || typeof window === 'undefined') {
      setPlacement(null)
      return
    }
    const update = () => {
      const el = popoverRef.current
      const w = el && el.offsetWidth > 0 ? el.offsetWidth : 230
      const h = el && el.offsetHeight > 0 ? el.offsetHeight : 240
      setPlacement(
        computeContextMenuPosition(
          anchor,
          { width: w, height: h },
          { width: window.innerWidth, height: window.innerHeight },
        ),
      )
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [open, anchor, popoverRef])

  return anchor ? placement : null
}

function handlePopoverMenuKeyDown(
  event: ReactKeyboardEvent<HTMLElement>,
  popoverRef: RefObject<HTMLElement | null>,
): void {
  const target = event.target
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return
  }
  const el = popoverRef.current
  if (!el) return
  const items = Array.from(
    el.querySelectorAll<HTMLButtonElement>('.layer-ctx-item:not(:disabled)'),
  )
  if (items.length === 0) return
  const idx = items.findIndex((btn) => btn === document.activeElement)
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    items[(idx + 1) % items.length]?.focus({ preventScroll: true })
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    const prev = idx <= 0 ? items.length - 1 : idx - 1
    items[prev]?.focus({ preventScroll: true })
  } else if (event.key === 'Home') {
    event.preventDefault()
    items[0]?.focus({ preventScroll: true })
  } else if (event.key === 'End') {
    event.preventDefault()
    items[items.length - 1]?.focus({ preventScroll: true })
  }
}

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
  const t = useStudioText()
  const popoverRef = useRef<HTMLDivElement | null>(null)
  usePopoverDismiss({
    open,
    popoverRef,
    triggerSelector: '[data-testid="add-layer-types"]',
    onClose,
    autoFocusContainer: true,
  })
  if (!open) return null

  const items: readonly { readonly kind: LayerKind; readonly labelKey: MessageId; readonly icon: 'plus' | 'image' | 'tiles' | 'magic' | 'folder' }[] = [
    { kind: 'raster', labelKey: 'layer.type.raster', icon: 'plus' },
    { kind: 'reference', labelKey: 'layer.type.reference', icon: 'image' },
    { kind: 'tilemap', labelKey: 'layer.type.tilemap', icon: 'tiles' },
    { kind: 'magic', labelKey: 'layer.type.magic', icon: 'magic' },
    { kind: 'group', labelKey: 'layer.type.group', icon: 'folder' },
  ]

  return (
    <div
      ref={popoverRef}
      tabIndex={-1}
      className="layer-type-popover bevel-panel"
      role="menu"
      aria-label={t('layer.newTypeAria')}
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
          <span>{t(item.labelKey)}</span>
        </button>
      ))}
    </div>
  )
}

interface LayerContextMenuPopoverProps {
  readonly open: boolean
  readonly anchor?: ContextMenuAnchor | null | undefined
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
  readonly onRename?: () => void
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
  anchor,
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
  onRename,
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
  const t = useStudioText()
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const isOpen = open && targetLayer !== undefined
  usePopoverDismiss({
    open: isOpen,
    popoverRef,
    onClose,
    autoFocusContainer: true,
  })
  const anchoredPlacement = useAnchoredPopoverPosition(isOpen, popoverRef, anchor)
  if (!isOpen || targetLayer === undefined) return null

  const portalRoot =
    anchor && typeof document !== 'undefined'
      ? document.querySelector('.studio') ?? document.body
      : null

  const content = (
    <div
      ref={popoverRef}
      tabIndex={-1}
      className={`layer-context-popover bevel-panel ${anchor ? 'is-pointer-anchored' : ''}`}
      role="menu"
      aria-label={t('layer.menuAria')}
      data-testid="layer-context-menu"
      style={
        anchoredPlacement
          ? {
              left: `${anchoredPlacement.left}px`,
              top: `${anchoredPlacement.top}px`,
              maxHeight: `${anchoredPlacement.maxHeight}px`,
            }
          : anchor
            ? { left: `${anchor.clientX}px`, top: `${anchor.clientY}px` }
            : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onKeyDown={(e) => handlePopoverMenuKeyDown(e, popoverRef)}
    >
      <header className="dock-head">
        <span>
          {selectedCount > 1 ? t('layer.countLabel', { count: selectedCount }) : targetLayer.name}
        </span>
        <button
          type="button"
          className="mini-button"
          title={t('layer.closeMenu')}
          aria-label={t('layer.closeMenu')}
          onClick={onClose}
        >
          <Icon name="close" />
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
            <span>{t('layer.properties')}</span>
          </button>
        ) : null}

        {selectedCount <= 1 && onRename !== undefined ? (
          <button
            type="button"
            className="layer-ctx-item"
            data-testid="ctx-layer-rename"
            onClick={() => {
              onRename()
              onClose()
            }}
          >
            <Icon name="edit" />
            <span>{t('ctx.layer.rename')}</span>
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
          <span>{t('common.duplicate')}</span>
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
            <span>{targetLayer.croppingMask ? t('layer.disableCroppingMask') : t('layer.croppingMask')}</span>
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
            <span>{t('layer.mergeSelected')}</span>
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
            <span>{t('layer.mergeGroup')}</span>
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
            <span>{t('layer.mergeDown')}</span>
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
            <span>{t('layer.group')}</span>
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
            <span>{t('layer.ungroup')}</span>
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
            <span>{t('layer.rasterize')}</span>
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
            <span>{t('layer.rasterizeFx')}</span>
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
          <span>{t('common.copy')}</span>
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
          <span>{t('common.cut')}</span>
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
            <span>{t('common.paste')}</span>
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
          <span>{t('common.delete')}</span>
        </button>
      </div>
    </div>
  )

  return portalRoot ? createPortal(content, portalRoot) : content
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

const MAGIC_EFFECTS: readonly { readonly id: MagicLayerEffect; readonly labelKey: MessageId }[] = [
  { id: 'static', labelKey: 'layerProps.magic.static' },
  { id: 'float', labelKey: 'layerProps.magic.float' },
  { id: 'bounce', labelKey: 'layerProps.magic.bounce' },
  { id: 'scroll-x', labelKey: 'layerProps.magic.scrollX' },
  { id: 'scroll-y', labelKey: 'layerProps.magic.scrollY' },
  { id: 'shake', labelKey: 'layerProps.magic.shake' },
  { id: 'wave', labelKey: 'layerProps.magic.wave' },
  { id: 'skew', labelKey: 'layerProps.magic.skew' },
  { id: 'tween', labelKey: 'layerProps.magic.tween' },
]

const MAGIC_EASINGS: readonly { readonly id: MagicEasing; readonly labelKey: MessageId }[] = [
  { id: 'linear', labelKey: 'layerProps.easing.linear' },
  { id: 'ease-in', labelKey: 'layerProps.easing.easeIn' },
  { id: 'ease-out', labelKey: 'layerProps.easing.easeOut' },
  { id: 'ease-in-out', labelKey: 'layerProps.easing.easeInOut' },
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
  const t = useStudioText()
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
    <StudioModal
      open={true}
      onClose={onClose}
      backdropClassName="modal-backdrop"
    >
      <div
        className="modal-dialog layer-props-dialog bevel-panel"
        role="dialog"
        aria-modal="true"
        aria-label={t('layerProps.aria')}
        data-testid="layer-properties-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="dock-head">
          <span>{t('layerProps.title')}</span>
          <span className="layer-kind-label">{t(`layerKind.${layer.kind}` as MessageId)}</span>
          <button
            type="button"
            className="mini-button"
            title={t('layerProps.close')}
            aria-label={t('layerProps.close')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="layer-props-body">
          <div className="layer-props-row">
            <span className="layer-props-label">{t('layerProps.name')}</span>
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
                  aria-label={t('layerDialog.extra.saveNameAria')}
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
                    aria-label={t('layerDialog.extra.renameLayerAria')}
                    title={t('layerDialog.extra.renameLayerAria')}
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
            <span className="layer-props-label">{t('layerProps.opacity')}</span>
            <div className="layer-props-slider slider-num-pair">
              <input
                type="range"
                data-testid="layer-props-opacity"
                min={0}
                max={100}
                value={layer.opacity}
                onChange={(e) => onChangeOpacity(layer.id, Number(e.target.value))}
              />
              <NumericInput
                min={0}
                max={100}
                unit="%"
                defaultValue={100}
                data-testid="layer-props-opacity-num"
                aria-label={t('layerProps.opacity')}
                value={layer.opacity}
                onCommit={(opacity) => onChangeOpacity(layer.id, opacity)}
              />
            </div>
          </div>

          <div className="layer-props-row">
            <span className="layer-props-label">{t('layerProps.blendMode')}</span>
            <select
              className="layer-blend-select"
              data-testid="layer-props-blend"
              value={layer.blend}
              onChange={(e) => onChangeBlendMode(layer.id, e.target.value as LayerBlendMode)}
            >
              {LAYER_BLEND_MODES.map((m) => (
                <option key={m} value={m}>
                  {t(`layerBlend.${m}` as MessageId)}
                </option>
              ))}
            </select>
          </div>

          <div className="layer-props-row">
            <span className="layer-props-label">{t('layerProps.rowColor')}</span>
            <div className="layer-color-tags" role="group" aria-label={t('layerDialog.extra.rowColorAria')}>
              {LAYER_COLOR_TAGS.map((tag) => {
                const selected = (layer.colorTag ?? null) === tag.hex
                const tagLabel = t(`layerColorTag.${tag.id}` as MessageId)
                return (
                  <button
                    key={tag.id}
                    type="button"
                    className={`layer-color-swatch ${selected ? 'active' : ''} ${tag.hex === null ? 'clear' : ''}`}
                    data-testid={`layer-color-tag-${tag.id}`}
                    title={tagLabel}
                    aria-label={t('layerDialog.extra.colorTagAria', { label: tagLabel })}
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
              <span>{t('layerProps.groupMask')}</span>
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
              <span>{t('layerProps.clipMask')}</span>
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
              <span>{t('layerProps.cropMask')}</span>
            </label>
          ) : null}

          {!isBase && layer.kind !== 'group' && layer.kind !== 'reference' ? (
            <div className="layer-props-section">
              {onChangeFxOutline !== undefined ? (
                <div className="layer-props-row">
                  <span className="layer-props-label">{t('layerProps.fxOutline')}</span>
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
                      <span>{t('common.enable')}</span>
                    </label>
                    {layer.fxOutline !== null && layer.fxOutline !== undefined ? (
                      <StudioColorField
                        label={t('layerDialog.extra.fxOutlineAria')}
                        value={layer.fxOutline}
                        onChange={(color) => onChangeFxOutline(layer.id, color)}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}

              {onChangeFxColorOverlay !== undefined ? (
                <div className="layer-props-row">
                  <span className="layer-props-label">{t('layerProps.fxOverlay')}</span>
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
                      <span>{t('common.enable')}</span>
                    </label>
                    {layer.fxColorOverlay !== null && layer.fxColorOverlay !== undefined ? (
                      <StudioColorField
                        label={t('layerDialog.extra.fxOverlayAria')}
                        value={layer.fxColorOverlay}
                        onChange={(color) => onChangeFxColorOverlay(layer.id, color)}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}

              {onChangeFxPattern !== undefined ? (
                <div className="layer-props-row">
                  <span className="layer-props-label">{t('layerProps.fxPattern')}</span>
                  <select
                    data-testid="layer-props-fx-pattern"
                    aria-label={t('layerDialog.extra.fxPatternAria')}
                    value={layer.fxPattern ?? ''}
                    onChange={(e) =>
                      onChangeFxPattern(
                        layer.id,
                        e.target.value === '' ? null : (e.target.value as LayerPatternFx),
                      )
                    }
                  >
                    <option value="">{t('common.none')}</option>
                    <option value="checker">{t('layerProps.pattern.checker')}</option>
                    <option value="stripes">{t('layerProps.pattern.stripes')}</option>
                    <option value="dots">{t('layerProps.pattern.dots')}</option>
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
                  <span>{t('layerProps.fxAa')}</span>
                </label>
              ) : null}

              {hasActiveLayerFx(layer) && onRasterizeFx !== undefined ? (
                <button
                  type="button"
                  className="button"
                  data-testid="layer-props-rasterize-fx"
                  onClick={() => {
                    onRasterizeFx(layer.id)
                    onClose()
                  }}
                >
                  {t('layerProps.rasterizeFx')}
                </button>
              ) : null}
            </div>
          ) : null}

          {layer.kind === 'tilemap' ? (
            <div className="layer-props-section">
              <div className="layer-props-row">
                <span className="layer-props-label">{t('layerProps.tileSize')}</span>
                <div className="layer-props-pair">
                  <select
                    value={tileCfg.tileWidth}
                    aria-label={t('layerDialog.extra.tileWidthAria')}
                    onChange={(e) =>
                      onUpdateTilemapConfig(layer.id, {
                        ...tileCfg,
                        tileWidth: Number(e.target.value),
                      })
                    }
                  >
                    {[4, 8, 12, 16, 24, 32, 48, 64].map((v) => (
                      <option key={v} value={v}>
                        {v}w
                      </option>
                    ))}
                  </select>
                  <select
                    value={tileCfg.tileHeight}
                    aria-label={t('layerDialog.extra.tileHeightAria')}
                    onChange={(e) =>
                      onUpdateTilemapConfig(layer.id, {
                        ...tileCfg,
                        tileHeight: Number(e.target.value),
                      })
                    }
                  >
                    {[4, 8, 12, 16, 24, 32, 48, 64].map((v) => (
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
                <span>{t('layerProps.wrapTileEdges')}</span>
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
                <span>{t('layerProps.syncTileInstances')}</span>
              </label>
            </div>
          ) : null}

          {layer.kind === 'magic' ? (
            <div className="layer-props-section">
              <div className="layer-props-row">
                <span className="layer-props-label">{t('layerProps.magicAnim')}</span>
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
                      {t(ef.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="layer-props-row">
                <span className="layer-props-label">{t('layerProps.magicSpeed')}</span>
                <div className="slider-num-pair">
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
                  <NumericInput
                    min={1}
                    max={6}
                    defaultValue={2}
                    aria-label={t('layerProps.magicSpeed')}
                    value={magicCfg.speed}
                    onCommit={(speed) => onUpdateMagicConfig(layer.id, { ...magicCfg, speed })}
                  />
                </div>
              </div>
              <div className="layer-props-row">
                <span className="layer-props-label">{t('layerProps.magicAmp')}</span>
                <div className="slider-num-pair">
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
                  <NumericInput
                    min={1}
                    max={12}
                    defaultValue={3}
                    aria-label={t('layerProps.magicAmp')}
                    value={magicCfg.amplitude}
                    onCommit={(amplitude) => onUpdateMagicConfig(layer.id, { ...magicCfg, amplitude })}
                  />
                </div>
              </div>
              <div className="layer-props-row">
                <span className="layer-props-label">{t('layerProps.magicEasing')}</span>
                <select
                  aria-label={t('layerDialog.extra.magicEasingAria')}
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
                      {t(es.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
              {magicCfg.effect === 'tween' ? (
                <>
                  <div className="layer-props-row">
                    <span className="layer-props-label">{t('layerProps.magicTweenY')}</span>
                    <NumericInput
                      min={-128}
                      max={128}
                      aria-label={t('layerDialog.extra.magicTweenYAria')}
                      value={magicCfg.tweenY ?? 0}
                      onCommit={(tweenY) =>
                        onUpdateMagicConfig(layer.id, {
                          ...magicCfg,
                          tweenY,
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
                    <span>{t('layerProps.magicTweenFade')}</span>
                  </label>
                </>
              ) : null}
            </div>
          ) : null}

          {layer.kind === 'reference' ? (
            <div className="layer-props-section">
              <div className="layer-props-row">
                <span className="layer-props-label">{t('layerProps.refSource')}</span>
                <span className="layer-props-hint tabular">
                  {(layer.referenceConfig?.frames.length ?? 0) > 0
                    ? t('layerProps.refLoadedCount', { count: layer.referenceConfig!.frames.length })
                    : t('layerProps.refNone')}
                </span>
              </div>
              {layer.referenceConfig !== undefined && onUpdateReferenceConfig !== undefined ? (
                <>
                  <div className="layer-props-row">
                    <span className="layer-props-label">{t('layerProps.refOffset')}</span>
                    <div className="layer-props-pair">
                      <NumericInput
                        aria-label={t('layerDialog.extra.refOffsetXAria')}
                        value={layer.referenceConfig.offsetX}
                        onCommit={(offsetX) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            offsetX,
                          })
                        }
                      />
                      <NumericInput
                        aria-label={t('layerDialog.extra.refOffsetYAria')}
                        value={layer.referenceConfig.offsetY}
                        onCommit={(offsetY) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            offsetY,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="layer-props-row">
                    <span className="layer-props-label">{t('layerProps.refScale')}</span>
                    <div className="layer-props-pair slider-num-pair">
                      <input
                        type="range"
                        min={25}
                        max={400}
                        aria-label={t('layerDialog.extra.refScaleAria')}
                        value={Math.round((layer.referenceConfig.scale ?? 1) * 100)}
                        onChange={(e) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            scale: (Number(e.target.value) || 100) / 100,
                          })
                        }
                      />
                      <NumericInput
                        min={25}
                        max={400}
                        unit="%"
                        defaultValue={100}
                        aria-label={t('layerDialog.extra.refScaleAria')}
                        value={Math.round((layer.referenceConfig.scale ?? 1) * 100)}
                        onCommit={(pct) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            scale: pct / 100,
                          })
                        }
                      />
                      <button
                        type="button"
                        className="button button-subtle"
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
                        {t('common.reset')}
                      </button>
                    </div>
                  </div>
                  <div className="layer-props-row">
                    <span className="layer-props-label">{t('layerProps.refRot')}</span>
                    <div className="layer-props-pair slider-num-pair">
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        aria-label={t('layerDialog.extra.refRotAria')}
                        value={layer.referenceConfig.rotation ?? 0}
                        onChange={(e) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            rotation: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <NumericInput
                        min={-180}
                        max={180}
                        unit="°"
                        defaultValue={0}
                        aria-label={t('layerDialog.extra.refRotAria')}
                        value={layer.referenceConfig.rotation ?? 0}
                        onCommit={(rotation) =>
                          onUpdateReferenceConfig(layer.id, {
                            ...layer.referenceConfig!,
                            rotation,
                          })
                        }
                      />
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
                      <span>{t('layerDialog.extra.flipH')}</span>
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
                      <span>{t('layerDialog.extra.flipV')}</span>
                    </label>
                  </div>
                </>
              ) : null}
              {onImportReference !== undefined ? (
                <button
                  type="button"
                  className="button"
                  data-testid="layer-props-import-ref"
                  onClick={() => onImportReference(layer.id)}
                >
                  {(layer.referenceConfig?.frames.length ?? 0) > 0
                    ? t('layerProps.refReplace')
                    : t('layerProps.refImport')}
                </button>
              ) : null}
            </div>
          ) : null}

          {layer.kind === 'raster' && !isBase && onConvertToTilemap !== undefined ? (
            <div className="layer-props-actions">
              <button
                type="button"
                className="button"
                data-testid="layer-props-convert-tilemap"
                onClick={() => {
                  onConvertToTilemap(layer.id)
                  onClose()
                }}
              >
                {t('layerProps.convertTilemap')}
              </button>
            </div>
          ) : null}

          {layer.kind === 'reference' || layer.kind === 'tilemap' || layer.kind === 'magic' ? (
            <div className="layer-props-actions">
              <button
                type="button"
                className="button button-accent accent"
                data-testid="layer-props-rasterize"
                onClick={() => {
                  onRasterize(layer.id)
                  onClose()
                }}
              >
                {t('layerProps.rasterizeToRegular')}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </StudioModal>
  )
}

interface LinkCelConfirmModalProps {
  readonly open: boolean
  readonly layerName: string
  readonly frameName: string
  readonly sourceFrameName: string
  readonly onConfirm: () => void
  readonly onCancel: () => void
}

export function LinkCelConfirmModal({
  open,
  layerName,
  frameName,
  sourceFrameName,
  onConfirm,
  onCancel,
}: LinkCelConfirmModalProps) {
  const t = useStudioText()
  if (!open) return null

  return (
    <StudioModal
      open={open}
      onClose={onCancel}
      backdropClassName="modal-backdrop"
      backdropTestId="link-cel-confirm-modal"
      role="alertdialog"
      ariaLabel={t('celLinkConfirm.aria')}
    >
      <div
        className="modal-dialog bevel-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="dock-head">
          <span>{t('celLinkConfirm.title')}</span>
        </header>
        <div className="layer-confirm-body">
          <p>
            {t('celLinkConfirm.body', {
              layer: layerName,
              frame: frameName,
              sourceFrame: sourceFrameName,
            })}
          </p>
          <div className="layer-confirm-actions">
            <button
              type="button"
              className="button"
              data-testid="cancel-link-cel"
              onClick={onCancel}
            >
              {t('celLinkConfirm.cancel')}
            </button>
            <button
              type="button"
              className="button button-danger danger-btn"
              data-testid="confirm-link-cel"
              onClick={onConfirm}
            >
              {t('celLinkConfirm.confirm')}
            </button>
          </div>
        </div>
      </div>
    </StudioModal>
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
  const t = useStudioText()
  if (!open) return null

  const more = names.length > 3 ? t('layerDelete.moreSuffix', { count: names.length - 3 }) : ''
  const displayNames = `${names.slice(0, 3).join(', ')}${more}`

  return (
    <StudioModal open={open} onClose={onCancel} backdropClassName="modal-backdrop">
      <div
        className="modal-dialog bevel-panel"
        role="alertdialog"
        aria-modal="true"
        aria-label={t('layerDelete.aria')}
        data-testid="delete-layer-confirm-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="dock-head">
          <span>
            {count > 1 ? t('layerDelete.titlePlural', { count }) : t('layerDelete.titleSingle')}
          </span>
        </header>
        <div className="layer-confirm-body">
          <p>{t('layerDelete.undoNote', { names: displayNames })}</p>
          <div className="layer-confirm-actions">
            <button type="button" className="button" onClick={onCancel}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="button button-danger danger-btn"
              data-testid="confirm-delete-layers"
              onClick={onConfirm}
            >
              {t('common.delete')}
            </button>
          </div>
        </div>
      </div>
    </StudioModal>
  )
}

const TAG_SWATCHES = ['#3e63dd', '#30a46c', '#f5a524', '#e5484d', '#8e4ec6', '#e93d82'] as const

interface FrameContextMenuPopoverProps {
  readonly open: boolean
  readonly anchor?: ContextMenuAnchor | null | undefined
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
  anchor,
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
  const t = useStudioText()
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const firstFrame = selectedFrames[0]
  const [durationDraft, setDurationDraft] = useState(firstFrame?.durationMs ?? 100)
  const [tagFormOpen, setTagFormOpen] = useState(false)
  const [tagLabel, setTagLabel] = useState('Clip')
  const [tagColor, setTagColor] = useState<string>(TAG_SWATCHES[0])
  const [tagDirection, setTagDirection] = useState<TagDirection>('forward')
  const [tagLoopCount, setTagLoopCount] = useState(0)
  const scrubRef = useRef<{ startX: number; origMs: number; lastMs: number } | null>(null)
  const isOpen = open && firstFrame !== undefined

  usePopoverDismiss({
    open: isOpen,
    popoverRef,
    onClose,
    autoFocusContainer: true,
  })
  const anchoredPlacement = useAnchoredPopoverPosition(isOpen, popoverRef, anchor)

  useEffect(() => {
    if (firstFrame !== undefined) {
      setDurationDraft(firstFrame.durationMs)
    }
  }, [firstFrame?.id, firstFrame?.durationMs])

  if (!isOpen || firstFrame === undefined) return null

  const fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(20, durationDraft))))
  const frameIds = selectedFrames.map((f) => f.id)
  const fromDisplay = formatDisplayIndex(selectedMinIndex, indicesStartAtZero)
  const toDisplay = formatDisplayIndex(selectedMaxIndex, indicesStartAtZero)
  const portalRoot =
    anchor && typeof document !== 'undefined'
      ? document.querySelector('.studio') ?? document.body
      : null

  const content = (
    <div
      ref={popoverRef}
      tabIndex={-1}
      className={`frame-context-popover bevel-panel ${anchor ? 'is-pointer-anchored' : ''}`}
      role="menu"
      aria-label={t('frameMenu.aria')}
      data-testid="frame-context-menu"
      style={
        anchoredPlacement
          ? {
              left: `${anchoredPlacement.left}px`,
              top: `${anchoredPlacement.top}px`,
              maxHeight: `${anchoredPlacement.maxHeight}px`,
            }
          : anchor
            ? { left: `${anchor.clientX}px`, top: `${anchor.clientY}px` }
            : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onKeyDown={(e) => handlePopoverMenuKeyDown(e, popoverRef)}
    >
      <header className="dock-head">
        <span>
          {selectedFrames.length > 1
            ? t('layerDialog.extra.frameCountRange', {
                count: selectedFrames.length,
                from: fromDisplay,
                to: toDisplay,
              })
            : firstFrame.name}
        </span>
        <button
          type="button"
          className="mini-button"
          title={t('frameMenu.close')}
          aria-label={t('frameMenu.close')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="ctx-section">
        <div className="ctx-duration-row">
          <span
            className="ctx-drag-label"
            title={t('frameMenu.durationTitle')}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return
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
            {t('frameMenu.durationLabel')}
          </span>
          <label className="ctx-num-pair">
            <NumericInput
              data-testid="ctx-frame-duration-ms"
              min={20}
              max={5000}
              step={10}
              aria-label={t('layerDialog.extra.frameDurAria')}
              value={durationDraft}
              onCommit={(ms) => {
                setDurationDraft(ms)
                onChangeDuration(frameIds, ms)
              }}
            />
            <span>{t('layerDialog.extra.msUnit')}</span>
          </label>
          <label className="ctx-num-pair">
            <NumericInput
              data-testid="ctx-frame-fps"
              min={1}
              max={60}
              aria-label={t('layerDialog.extra.frameRateAria')}
              value={fps}
              onCommit={(nextFps) => {
                const ms = Math.max(20, Math.min(5000, Math.round(1000 / nextFps)))
                setDurationDraft(ms)
                onChangeDuration(frameIds, ms)
              }}
            />
            <span>{t('frameMenu.fps')}</span>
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
          <span>{t('frameMenu.tagBtn', { from: fromDisplay, to: toDisplay })}</span>
        </button>

        {tagFormOpen ? (
          <div className="ctx-inline-form" data-testid="ctx-frame-tag-form">
            <input
              type="text"
              data-testid="ctx-frame-tag-label"
              placeholder={t('frameMenu.tagPlaceholder')}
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
                  aria-label={t('layerDialog.extra.tagColorAria', { hex })}
                  onClick={() => setTagColor(hex)}
                />
              ))}
            </div>
            <div className="ctx-range-row">
              <label className="ctx-num-pair">
                <span>{t('frameMenu.dir')}</span>
                <select
                  data-testid="ctx-frame-tag-direction"
                  value={tagDirection}
                  onChange={(e) => setTagDirection(e.target.value as TagDirection)}
                >
                  <option value="forward">{t('export.direction.forward')}</option>
                  <option value="reverse">{t('export.direction.reverse')}</option>
                  <option value="ping-pong">{t('export.direction.pingPong')}</option>
                </select>
              </label>
              <label className="ctx-num-pair">
                <span>{t('frameMenu.loops')}</span>
                <NumericInput
                  data-testid="ctx-frame-tag-loops"
                  min={0}
                  max={99}
                  aria-label={t('layerDialog.extra.tagLoopsAria')}
                  title={t('layerDialog.extra.zeroInfiniteTitle')}
                  value={tagLoopCount}
                  onCommit={setTagLoopCount}
                />
              </label>
            </div>
            <button
              type="button"
              className="button button-accent accent"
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
              {t('frameMenu.createTag')}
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
          <span>{t('common.duplicate')}</span>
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
          <span>{t('common.copy')}</span>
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
          <span>{t('common.cut')}</span>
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
            <span>{t('common.paste')}</span>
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
          <span>{t('common.delete')}</span>
        </button>
      </div>
    </div>
  )

  return portalRoot ? createPortal(content, portalRoot) : content
}

interface FrameTagPopoverProps {
  readonly tag: FrameTag | undefined
  readonly anchor?: ContextMenuAnchor | null | undefined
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
  anchor,
  frameCount,
  indicesStartAtZero = false,
  onUpdateTag,
  onDeleteTag,
  onClose,
}: FrameTagPopoverProps) {
  const t = useStudioText()
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const indexOffset = indicesStartAtZero ? 0 : 1
  const minDisplay = indexOffset
  const maxDisplay = Math.max(indexOffset, frameCount - 1 + indexOffset)
  const [label, setLabel] = useState(tag?.label ?? '')
  const [color, setColor] = useState(tag?.color ?? TAG_SWATCHES[0])
  const [startNum, setStartNum] = useState((tag?.start ?? 0) + indexOffset)
  const [endNum, setEndNum] = useState((tag?.end ?? 0) + indexOffset)
  const [direction, setDirection] = useState<TagDirection>(tag?.direction ?? 'forward')
  const [loopCount, setLoopCount] = useState(tag?.loopCount ?? 0)
  const isOpen = tag !== undefined

  usePopoverDismiss({
    open: isOpen,
    popoverRef,
    onClose,
    autoFocusContainer: true,
  })
  const anchoredPlacement = useAnchoredPopoverPosition(isOpen, popoverRef, anchor)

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

  if (!isOpen || tag === undefined) return null

  const portalRoot =
    anchor && typeof document !== 'undefined'
      ? document.querySelector('.studio') ?? document.body
      : null

  const content = (
    <div
      ref={popoverRef}
      tabIndex={-1}
      className={`tag-props-popover bevel-panel ${anchor ? 'is-pointer-anchored' : ''}`}
      role="dialog"
      aria-label={t('tagPopover.aria')}
      data-testid="frame-tag-popover"
      style={
        anchoredPlacement
          ? {
              left: `${anchoredPlacement.left}px`,
              top: `${anchoredPlacement.top}px`,
              maxHeight: `${anchoredPlacement.maxHeight}px`,
            }
          : anchor
            ? { left: `${anchor.clientX}px`, top: `${anchor.clientY}px` }
            : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <header className="dock-head">
        <span>{t('tagPopover.title')}</span>
        <button
          type="button"
          className="mini-button"
          title={t('tagPopover.close')}
          aria-label={t('tagPopover.close')}
          onClick={onClose}
        >
          <Icon name="close" />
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
            <span>{t('tagPopover.from')}</span>
            <NumericInput
              min={minDisplay}
              max={maxDisplay}
              aria-label={t('layerDialog.extra.tagFromAria')}
              value={startNum}
              onCommit={setStartNum}
            />
          </label>
          <label className="ctx-num-pair">
            <span>{t('tagPopover.to')}</span>
            <NumericInput
              min={minDisplay}
              max={maxDisplay}
              aria-label={t('layerDialog.extra.tagToAria')}
              value={endNum}
              onCommit={setEndNum}
            />
          </label>
        </div>
        <div className="ctx-range-row">
          <label className="ctx-num-pair">
            <span>{t('frameMenu.dir')}</span>
            <select
              data-testid="tag-edit-direction"
              value={direction}
              onChange={(e) => setDirection(e.target.value as TagDirection)}
            >
              <option value="forward">{t('export.direction.forward')}</option>
              <option value="reverse">{t('export.direction.reverse')}</option>
              <option value="ping-pong">{t('export.direction.pingPong')}</option>
            </select>
          </label>
          <label className="ctx-num-pair">
            <span>{t('frameMenu.loops')}</span>
            <NumericInput
              data-testid="tag-edit-loops"
              min={0}
              max={99}
              aria-label={t('layerDialog.extra.tagEditLoopsAria')}
              title={t('layerDialog.extra.zeroInfiniteTitle')}
              value={loopCount}
              onCommit={setLoopCount}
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
              aria-label={t('layerDialog.extra.tagColorAria', { hex })}
              onClick={() => setColor(hex)}
            />
          ))}
        </div>
        <div className="layer-confirm-actions">
          <button
            type="button"
            className="button button-danger danger-btn"
            data-testid="tag-delete-btn"
            onClick={() => {
              onDeleteTag(tag.id)
              onClose()
            }}
          >
            {t('common.delete')}
          </button>
          <button
            type="button"
            className="button button-accent accent"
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
            {t('common.save')}
          </button>
        </div>
      </div>
    </div>
  )

  return portalRoot ? createPortal(content, portalRoot) : content
}

interface CelContextMenuPopoverProps {
  readonly open: boolean
  readonly anchor?: ContextMenuAnchor | null | undefined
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
  anchor,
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
  const t = useStudioText()
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const [swapping, setSwapping] = useState(false)
  const [zDraft, setZDraft] = useState(primaryCel?.zIndexOverride !== null && primaryCel?.zIndexOverride !== undefined ? String(primaryCel.zIndexOverride) : '')
  const [zError, setZError] = useState<string | null>(null)
  const [dataDraft, setDataDraft] = useState(primaryCel?.customData ?? '')
  const isOpen = open && primaryCel !== undefined

  usePopoverDismiss({
    open: isOpen,
    popoverRef,
    onClose,
    autoFocusContainer: true,
  })
  const anchoredPlacement = useAnchoredPopoverPosition(isOpen, popoverRef, anchor)

  useEffect(() => {
    setZDraft(
      primaryCel?.zIndexOverride !== null && primaryCel?.zIndexOverride !== undefined
        ? String(primaryCel.zIndexOverride)
        : '',
    )
    setDataDraft(primaryCel?.customData ?? '')
  }, [primaryCel?.id, primaryCel?.zIndexOverride, primaryCel?.customData])

  if (!isOpen || primaryCel === undefined) return null

  const portalRoot =
    anchor && typeof document !== 'undefined'
      ? document.querySelector('.studio') ?? document.body
      : null

  const content = (
    <div
      ref={popoverRef}
      tabIndex={-1}
      className={`cel-context-popover bevel-panel ${anchor ? 'is-pointer-anchored' : ''}`}
      role="menu"
      aria-label={t('celMenu.aria')}
      data-testid="cel-context-menu"
      style={
        anchoredPlacement
          ? {
              left: `${anchoredPlacement.left}px`,
              top: `${anchoredPlacement.top}px`,
              maxHeight: `${anchoredPlacement.maxHeight}px`,
            }
          : anchor
            ? { left: `${anchor.clientX}px`, top: `${anchor.clientY}px` }
            : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onKeyDown={(e) => handlePopoverMenuKeyDown(e, popoverRef)}
    >
      <header className="dock-head">
        <span>
          {selectedCount > 1
            ? t('celMenu.titlePlural', { count: selectedCount })
            : t('celMenu.titleSingle')}
        </span>
        <button
          type="button"
          className="mini-button"
          title={t('celMenu.close')}
          aria-label={t('celMenu.close')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="ctx-section">
        <div className="ctx-field-row">
          <span className="ctx-field-label">{t('layerProps.opacity')}</span>
          <input
            type="range"
            data-testid="ctx-cel-opacity"
            min={0}
            max={100}
            value={primaryCel.opacity}
            onChange={(e) => onChangeCelOpacity(Number(e.target.value))}
          />
          <NumericInput
            min={0}
            max={100}
            unit="%"
            defaultValue={100}
            data-testid="ctx-cel-opacity-num"
            aria-label={t('layerProps.opacity')}
            value={primaryCel.opacity}
            onCommit={(val) => onChangeCelOpacity(val)}
          />
          <button
            type="button"
            className="mini-button"
            data-testid="ctx-cel-opacity-reset"
            title={t('layerDialog.extra.resetCelOpacityTitle')}
            aria-label={t('layerDialog.extra.resetCelOpacityAria')}
            onClick={() => onChangeCelOpacity(100)}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="ctx-field-row">
          <span className="ctx-field-label">{t('celMenu.zIndex')}</span>
          <input
            className="numeric-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            data-testid="ctx-cel-zindex"
            aria-label={t('layerDialog.extra.celZIndexAria')}
            placeholder={t('celMenu.zIndexAuto')}
            title={zError ?? undefined}
            aria-invalid={zError !== null || undefined}
            value={zDraft}
            onChange={(e) => {
              setZDraft(e.target.value)
              setZError(null)
            }}
            onBlur={() => {
              if (zDraft.trim() === '') {
                setZError(null)
                onChangeCelZIndex(null)
                return
              }
              const parsed = evaluateNumericDraft(zDraft, { integer: true })
              if (!parsed.ok) {
                setZError(parsed.message)
                return
              }
              setZError(null)
              onChangeCelZIndex(parsed.value)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur()
                return
              }
              if (e.key === 'Escape') {
                const baseline =
                  primaryCel.zIndexOverride !== null && primaryCel.zIndexOverride !== undefined
                    ? String(primaryCel.zIndexOverride)
                    : ''
                if (zDraft !== baseline || zError !== null) {
                  e.preventDefault()
                  e.stopPropagation()
                  setZDraft(baseline)
                  setZError(null)
                }
              }
            }}
          />
          {primaryCel.zIndexOverride !== null ? (
            <button
              type="button"
              className="mini-button"
              title={t('layerDialog.extra.clearZIndexTitle')}
              aria-label={t('layerDialog.extra.clearZIndexAria')}
              onClick={() => {
                setZDraft('')
                onChangeCelZIndex(null)
              }}
            >
              <Icon name="close" />
            </button>
          ) : null}
        </div>

        <div className="ctx-field-row">
          <span className="ctx-field-label">{t('celMenu.data')}</span>
          <input
            type="text"
            data-testid="ctx-cel-custom-data"
            placeholder={t('celMenu.dataPlaceholder')}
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
              title={t('layerDialog.extra.clearDataTitle')}
              aria-label={t('layerDialog.extra.clearDataAria')}
              onClick={() => {
                setDataDraft('')
                onChangeCelCustomData(null)
              }}
            >
              <Icon name="close" />
            </button>
          ) : null}
        </div>

        <div className="ctx-shift-row">
          <button
            type="button"
            className="mini-tool-btn"
            data-testid="ctx-cel-shift-left"
            disabled={!canShiftLeft}
            title={t('celMenu.shiftLeftTitle')}
            onClick={() => onShiftCels(-1, swapping)}
          >
            <Icon name="shift-left" />
          </button>
          <button
            type="button"
            className="mini-tool-btn"
            data-testid="ctx-cel-shift-right"
            disabled={!canShiftRight}
            title={t('celMenu.shiftRightTitle')}
            onClick={() => onShiftCels(1, swapping)}
          >
            <Icon name="shift-right" />
          </button>
          <label className="swapping-toggle" title={t('celMenu.swappingTitle')}>
            <input
              type="checkbox"
              data-testid="ctx-cel-swapping"
              checked={swapping}
              onChange={(e) => setSwapping(e.target.checked)}
            />
            <span>{t('celMenu.swapping')}</span>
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
            <span>{t('celMenu.linkCels')}</span>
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
            <span>{t('celMenu.unlink')}</span>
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
          <span>{t('common.copy')}</span>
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
          <span>{t('common.cut')}</span>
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
            <span>{t('common.paste')}</span>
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
          <span>{t('celMenu.deleteShift')}</span>
        </button>
      </div>
    </div>
  )

  return portalRoot ? createPortal(content, portalRoot) : content
}
