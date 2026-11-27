import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import {
  findCel,
  type Id,
  type LayerKind,
  type MagicLayerConfig,
  type ProjectDocument,
  type TilemapLayerConfig,
} from '@pxlb/document'
import { Icon } from '../icons'
import {
  flattenVisibleLayerTree,
  isBaseLayer,
  isLayerEffectivelyLocked,
  LAYER_BLEND_MODES,
  type LayerBlendMode,
} from '../model'
import {
  DeleteLayersConfirmModal,
  LayerContextMenuPopover,
  LayerPropertiesModal,
  NewLayerTypePopover,
} from './LayerDialogs'

interface TimelinePanelProps {
  readonly open: boolean
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly isPlaying: boolean
  readonly onionEnabled: boolean
  readonly canPasteLayers: boolean
  readonly dockHeight?: number
  readonly onResizeHeight?: (height: number) => void
  readonly onToggleOpen: () => void
  readonly onSelectLayer: (layerId: Id) => void
  readonly onToggleLayerVisibility: (layerIds: readonly Id[]) => void
  readonly onToggleLayerLocked: (layerIds: readonly Id[]) => void
  readonly onToggleLayerAlphaLock: (layerId: Id) => void
  readonly onToggleGroupCollapsed: (groupId: Id) => void
  readonly onRenameLayer: (layerId: Id, name: string) => void
  readonly onChangeLayerOpacity: (layerId: Id, opacity: number) => void
  readonly onChangeLayerBlendMode: (layerId: Id, blend: LayerBlendMode) => void
  readonly onChangeLayerColorTag: (layerId: Id, colorTag: string | null) => void
  readonly onUpdateTilemapConfig: (layerId: Id, cfg: TilemapLayerConfig) => void
  readonly onUpdateMagicConfig: (layerId: Id, cfg: MagicLayerConfig) => void
  readonly onMoveLayer: (layerId: Id, direction: 1 | -1) => void
  readonly onReorderLayers: (
    layerIds: readonly Id[],
    targetParentId: Id | null,
    targetIndex: number,
  ) => void
  readonly onAddLayer: (kind?: LayerKind) => void
  readonly onDuplicateLayers: (layerIds: readonly Id[]) => void
  readonly onMergeLayerDown: (layerId: Id) => void
  readonly onMergeSelectedLayers: (layerIds: readonly Id[]) => void
  readonly onGroupLayers: (layerIds: readonly Id[]) => void
  readonly onUngroupLayer: (groupId: Id) => void
  readonly onRasterizeLayer: (layerId: Id) => void
  readonly onCopyLayers: (layerIds: readonly Id[]) => void
  readonly onCutLayers: (layerIds: readonly Id[]) => void
  readonly onPasteLayers: () => void
  readonly onDeleteBaseAttempt: () => void
  readonly onDeleteLayers: (layerIds: readonly Id[]) => void
  readonly onToggleAllVisibility: () => void
  readonly onToggleAllLocked: () => void
  readonly onSelectFrame: (frameId: Id) => void
  readonly onAddFrame: () => void
  readonly onDuplicateFrame: () => void
  readonly onDeleteFrame: () => void
  readonly onToggleLinkActiveCel: () => void
  readonly onChangeFrameDuration: (frameId: Id, durationMs: number) => void
  readonly onTogglePlay: () => void
  readonly onStepFrame: (delta: -1 | 1 | 'first' | 'last') => void
  readonly onToggleOnion: () => void
}

function celHasContent(doc: ProjectDocument, layerId: Id, frameId: Id): { filled: boolean; linked: boolean } {
  const layer = doc.layers[layerId]
  if (layer?.kind === 'group') return { filled: false, linked: false }
  if (layer?.kind === 'reference') {
    const hasFrames = (layer.referenceConfig?.frames.length ?? 0) > 0
    return { filled: hasFrames, linked: true }
  }
  const cel = findCel(doc, layerId, frameId)
  if (cel === null) return { filled: false, linked: false }
  const len = cel.buffer.data.length
  let filled = false
  for (let i = 0; i < len; i += 1) {
    if (cel.buffer.data.byteAt(i) !== 0) {
      filled = true
      break
    }
  }
  return { filled, linked: cel.linkedFrom !== null || layer?.kind === 'magic' }
}

type DropTarget =
  | { readonly kind: 'copy' }
  | { readonly kind: 'cut' }
  | { readonly kind: 'row'; readonly targetParentId: Id | null; readonly targetIndex: number; readonly visualRowId: Id; readonly position: 'above' | 'below' | 'into' }

export function TimelinePanel({
  open,
  documentModel,
  activeLayerId,
  isPlaying,
  onionEnabled,
  canPasteLayers,
  dockHeight = 170,
  onResizeHeight,
  onToggleOpen,
  onSelectLayer,
  onToggleLayerVisibility,
  onToggleLayerLocked,
  onToggleLayerAlphaLock,
  onToggleGroupCollapsed,
  onRenameLayer,
  onChangeLayerOpacity,
  onChangeLayerBlendMode,
  onChangeLayerColorTag,
  onUpdateTilemapConfig,
  onUpdateMagicConfig,
  onMoveLayer,
  onReorderLayers,
  onAddLayer,
  onDuplicateLayers,
  onMergeLayerDown,
  onMergeSelectedLayers,
  onGroupLayers,
  onUngroupLayer,
  onRasterizeLayer,
  onCopyLayers,
  onCutLayers,
  onPasteLayers,
  onDeleteBaseAttempt,
  onDeleteLayers,
  onToggleAllVisibility,
  onToggleAllLocked,
  onSelectFrame,
  onAddFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onToggleLinkActiveCel,
  onChangeFrameDuration,
  onTogglePlay,
  onStepFrame,
  onToggleOnion,
}: TimelinePanelProps) {
  const [editingLayerId, setEditingLayerId] = useState<Id | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [multiSelect, setMultiSelect] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<Id>>(() => new Set([activeLayerId]))
  const [newTypeMenuOpen, setNewTypeMenuOpen] = useState(false)
  const [contextMenuOpen, setContextMenuOpen] = useState(false)
  const [propertiesLayerId, setPropertiesLayerId] = useState<Id | null>(null)
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<Id[] | null>(null)

  const [draggingLayerIds, setDraggingLayerIds] = useState<Id[] | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)

  const heightResizeRef = useRef<{ startY: number; origHeight: number } | null>(null)
  const rowDragRef = useRef<{
    pointerId: number
    layerId: Id
    dragIds: Id[]
    startX: number
    startY: number
    active: boolean
  } | null>(null)
  const layerListRef = useRef<HTMLDivElement | null>(null)
  const copyBoxRef = useRef<HTMLDivElement | null>(null)
  const cutBoxRef = useRef<HTMLDivElement | null>(null)

  // Keep selectedIds synced with valid document layer IDs
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = [...prev].filter((id) => documentModel.layers[id] !== undefined)
      if (!multiSelect) {
        return new Set([activeLayerId])
      }
      if (valid.length === 0) return new Set([activeLayerId])
      return new Set(valid)
    })
  }, [activeLayerId, documentModel.layers, multiSelect])

  const flattenedRows = flattenVisibleLayerTree(documentModel)
  const activeFrameIndex = documentModel.frames.findIndex(
    (f) => f.id === documentModel.activeFrameId,
  )
  const activeFrame = documentModel.frames[activeFrameIndex]
  const activeLayer = documentModel.layers[activeLayerId]
  const activeCel = findCel(documentModel, activeLayerId, documentModel.activeFrameId)

  const effectiveSelectedIds = multiSelect
    ? [...selectedIds].filter((id) => documentModel.layers[id] !== undefined)
    : [activeLayerId]

  const allRootAndChildIds = Object.keys(documentModel.layers)
  const allSelected =
    allRootAndChildIds.length > 0 &&
    allRootAndChildIds.every((id) => selectedIds.has(id))

  const canMergeDown =
    activeLayer?.kind === 'raster' &&
    activeLayer.parentId === null &&
    documentModel.rootLayerIds.indexOf(activeLayerId) > 0 &&
    !isBaseLayer(documentModel, activeLayerId)

  const mergeableSelectedCount = effectiveSelectedIds.filter((id) => {
    const l = documentModel.layers[id]
    return l !== undefined && (l.kind === 'raster' || l.kind === 'tilemap')
  }).length

  const canGroupSelected = effectiveSelectedIds.some((id) => {
    const l = documentModel.layers[id]
    return l !== undefined && l.kind !== 'group' && !isBaseLayer(documentModel, id)
  })

  const canUngroupTarget = activeLayer?.kind === 'group' && effectiveSelectedIds.length <= 1
  const canRasterizeTarget =
    effectiveSelectedIds.length <= 1 &&
    (activeLayer?.kind === 'reference' ||
      activeLayer?.kind === 'tilemap' ||
      activeLayer?.kind === 'magic')

  const hasNonBaseSelection = effectiveSelectedIds.some(
    (id) => !isBaseLayer(documentModel, id),
  )

  function requestDeleteIds(ids: readonly Id[]): void {
    const deletable = ids.filter((id) => !isBaseLayer(documentModel, id))
    if (deletable.length === 0) {
      onDeleteBaseAttempt()
      return
    }
    setConfirmDeleteIds(deletable)
  }

  function computeDropTargetAt(clientX: number, clientY: number): DropTarget | null {
    const copyEl = copyBoxRef.current
    if (copyEl !== null) {
      const r = copyEl.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return { kind: 'copy' }
      }
    }
    const cutEl = cutBoxRef.current
    if (cutEl !== null) {
      const r = cutEl.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return { kind: 'cut' }
      }
    }

    const listEl = layerListRef.current
    if (listEl === null) return null
    const rowEls = [...listEl.querySelectorAll<HTMLElement>('[data-layer-id]')]
    for (const rowEl of rowEls) {
      const rect = rowEl.getBoundingClientRect()
      if (clientY >= rect.top && clientY <= rect.bottom) {
        const targetId = rowEl.dataset.layerId ?? ''
        const targetLayer = documentModel.layers[targetId]
        if (targetLayer === undefined) continue
        const relY = (clientY - rect.top) / Math.max(1, rect.height)

        // Hovering middle of a group drops into that group (as long as not dragging a group)
        const draggingHasGroup = (rowDragRef.current?.dragIds ?? []).some(
          (id) => documentModel.layers[id]?.kind === 'group',
        )
        if (targetLayer.kind === 'group' && !draggingHasGroup && relY > 0.25 && relY < 0.75) {
          return {
            kind: 'row',
            targetParentId: targetId,
            targetIndex: targetLayer.children.length,
            visualRowId: targetId,
            position: 'into',
          }
        }

        const isTopHalf = relY < 0.5
        if (targetLayer.parentId !== null) {
          const parent = documentModel.layers[targetLayer.parentId]
          const siblings = parent?.children ?? []
          const siblingIdx = siblings.indexOf(targetId)
          // Visual order is reversed, so 'above' visually = siblingIdx + 1, 'below' = siblingIdx
          return {
            kind: 'row',
            targetParentId: targetLayer.parentId,
            targetIndex: Math.max(0, isTopHalf ? siblingIdx + 1 : siblingIdx),
            visualRowId: targetId,
            position: isTopHalf ? 'above' : 'below',
          }
        }

        const rootIdx = documentModel.rootLayerIds.indexOf(targetId)
        const insertIdx = Math.max(1, isTopHalf ? rootIdx + 1 : rootIdx)
        return {
          kind: 'row',
          targetParentId: null,
          targetIndex: insertIdx,
          visualRowId: targetId,
          position: isTopHalf ? 'above' : 'below',
        }
      }
    }
    return null
  }

  function handleGripPointerDown(event: ReactPointerEvent<HTMLElement>, layerId: Id): void {
    event.stopPropagation()
    if (isBaseLayer(documentModel, layerId)) return
    const dragIds =
      multiSelect && selectedIds.has(layerId)
        ? effectiveSelectedIds.filter((id) => !isBaseLayer(documentModel, id))
        : [layerId]
    if (dragIds.length === 0) return

    event.currentTarget.setPointerCapture(event.pointerId)
    rowDragRef.current = {
      pointerId: event.pointerId,
      layerId,
      dragIds,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
    }
  }

  function handleGripPointerMove(event: ReactPointerEvent<HTMLElement>): void {
    const st = rowDragRef.current
    if (st === null || st.pointerId !== event.pointerId) return
    if (!st.active) {
      if (Math.hypot(event.clientX - st.startX, event.clientY - st.startY) < 6) return
      st.active = true
      setDraggingLayerIds(st.dragIds)
      setContextMenuOpen(false)
    }
    setDropTarget(computeDropTargetAt(event.clientX, event.clientY))
  }

  function handleGripPointerUp(event: ReactPointerEvent<HTMLElement>): void {
    const st = rowDragRef.current
    rowDragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (st === null || !st.active) {
      setDraggingLayerIds(null)
      setDropTarget(null)
      return
    }
    const target = computeDropTargetAt(event.clientX, event.clientY) ?? dropTarget
    setDraggingLayerIds(null)
    setDropTarget(null)
    if (target === null) return

    if (target.kind === 'copy') {
      onCopyLayers(st.dragIds)
    } else if (target.kind === 'cut') {
      onCutLayers(st.dragIds)
    } else {
      onReorderLayers(st.dragIds, target.targetParentId, target.targetIndex)
    }
  }

  const propertiesLayer =
    propertiesLayerId !== null ? documentModel.layers[propertiesLayerId] : undefined

  return (
    <aside
      className={`layers-panel dock-panel ${open ? 'open' : ''}`}
      data-testid="layers-panel"
    >
      {open && onResizeHeight !== undefined ? (
        <div
          className="dock-height-handle"
          title="Drag to resize timeline & dock height"
          onPointerDown={(e) => {
            e.stopPropagation()
            heightResizeRef.current = { startY: e.clientY, origHeight: dockHeight }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (heightResizeRef.current === null) return
            const delta = heightResizeRef.current.startY - e.clientY
            onResizeHeight(Math.max(130, Math.min(360, heightResizeRef.current.origHeight + delta)))
          }}
          onPointerUp={(e) => {
            heightResizeRef.current = null
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
          }}
        />
      ) : null}

      <header className="dock-head">
        <span>Timeline & Layers</span>
        <span className="panel-count" data-testid="layer-count">
          {documentModel.rootLayerIds.length}
        </span>
        <span className="panel-subcount tabular">
          F{activeFrameIndex + 1}/{documentModel.frames.length}
        </span>
        <button
          type="button"
          className="mini-button"
          data-testid="toggle-layers"
          aria-label="Toggle layers panel"
          onClick={onToggleOpen}
        >
          <Icon name="chevron" />
        </button>
      </header>

      {open ? (
        <div className="timeline-shell">
          <div className="timeline-toolbar">
            <div className="timeline-toolbar-group" style={{ position: 'relative' }}>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-layer"
                title="Add regular layer"
                aria-label="Add layer"
                onClick={() => onAddLayer('raster')}
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${newTypeMenuOpen ? 'active' : ''}`}
                data-testid="add-layer-types"
                title="Add Reference, Tilemap, Magic, or Group layer"
                aria-label="New layer types"
                onClick={() => setNewTypeMenuOpen((v) => !v)}
              >
                <Icon name="down" />
              </button>

              <button
                type="button"
                className="mini-tool-btn"
                title="Duplicate selected layer(s)"
                aria-label="Duplicate layer"
                onClick={() => onDuplicateLayers(effectiveSelectedIds)}
              >
                <Icon name="duplicate" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="merge-layer-down"
                title={
                  effectiveSelectedIds.length > 1
                    ? 'Merge selected layers'
                    : 'Merge active layer down'
                }
                aria-label="Merge down"
                disabled={
                  effectiveSelectedIds.length > 1
                    ? mergeableSelectedCount < 2
                    : !canMergeDown
                }
                onClick={() => {
                  if (effectiveSelectedIds.length > 1) {
                    onMergeSelectedLayers(effectiveSelectedIds)
                  } else {
                    onMergeLayerDown(activeLayerId)
                  }
                }}
              >
                <Icon name="merge" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="delete-layer"
                title="Delete selected layer(s)"
                aria-label="Delete"
                onClick={() => requestDeleteIds(effectiveSelectedIds)}
              >
                <Icon name="trash" />
              </button>
              {canPasteLayers ? (
                <button
                  type="button"
                  className="mini-tool-btn accent"
                  data-testid="paste-layers"
                  title="Paste copied/cut layers"
                  aria-label="Paste layers"
                  onClick={onPasteLayers}
                >
                  <Icon name="paste" />
                </button>
              ) : null}

              {activeLayer !== undefined ? (
                <select
                  className="layer-blend-select"
                  data-testid="layer-blend-select"
                  aria-label="Active layer blend mode"
                  title="Blend mode"
                  value={activeLayer.blend}
                  onChange={(e) =>
                    onChangeLayerBlendMode(activeLayerId, e.target.value as LayerBlendMode)
                  }
                >
                  {LAYER_BLEND_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              ) : null}

              <button
                type="button"
                className={`mini-text-btn ${multiSelect ? 'active' : ''}`}
                data-testid="layer-multiselect-toggle"
                onClick={() => {
                  setMultiSelect((m) => {
                    const next = !m
                    setSelectedIds(new Set([activeLayerId]))
                    setContextMenuOpen(false)
                    return next
                  })
                }}
              >
                {multiSelect ? 'Done' : 'Select'}
              </button>

              {multiSelect ? (
                <label className="layer-select-all" title="Select / deselect all layers">
                  <input
                    type="checkbox"
                    data-testid="layer-select-all"
                    checked={allSelected}
                    onChange={(e) => {
                      if (e.target.checked) {
                        const all = new Set(allRootAndChildIds)
                        setSelectedIds(all)
                        if (all.size > 1) setContextMenuOpen(true)
                      } else {
                        setSelectedIds(new Set([activeLayerId]))
                        setContextMenuOpen(false)
                      }
                    }}
                  />
                  <span>All</span>
                </label>
              ) : null}

              <button
                type="button"
                className="mini-tool-btn"
                title="Toggle all layers visibility"
                aria-label="Toggle all visibility"
                onClick={onToggleAllVisibility}
              >
                <Icon name="eye" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                title="Toggle all layers lock"
                aria-label="Toggle all lock"
                onClick={onToggleAllLocked}
              >
                <Icon name="lock" />
              </button>
            </div>

            <div className="timeline-toolbar-group frames-bar">
              <button
                type="button"
                className="mini-tool-btn"
                title="First frame"
                aria-label="First frame"
                onClick={() => onStepFrame('first')}
              >
                <Icon name="left" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${isPlaying ? 'active' : ''}`}
                data-testid="play-animation"
                title={isPlaying ? 'Pause animation' : 'Play animation'}
                aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                onClick={onTogglePlay}
              >
                <Icon name={isPlaying ? 'pause' : 'play'} />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                title="Next frame"
                aria-label="Next frame"
                onClick={() => onStepFrame(1)}
              >
                <Icon name="right" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${onionEnabled ? 'active' : ''}`}
                data-testid="toggle-onion"
                title="Toggle onion skin"
                aria-label="Toggle onion skin"
                onClick={onToggleOnion}
              >
                <Icon name="onion" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-frame"
                title="Add empty frame"
                aria-label="Add frame"
                onClick={onAddFrame}
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="duplicate-frame"
                title="Duplicate frame"
                aria-label="Duplicate frame"
                onClick={onDuplicateFrame}
              >
                <Icon name="duplicate" />
              </button>
              <button
                type="button"
                className={`mini-tool-btn ${activeCel?.linkedFrom ? 'active' : ''}`}
                data-testid="link-cel"
                title={
                  activeCel?.linkedFrom
                    ? 'Unlink active cel from source'
                    : 'Link active cel to previous frame'
                }
                aria-label={activeCel?.linkedFrom ? 'Unlink cel' : 'Link cel'}
                disabled={documentModel.frames.length < 2 || activeCel === null}
                onClick={onToggleLinkActiveCel}
              >
                <Icon name={activeCel?.linkedFrom ? 'unlink' : 'link'} />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="delete-frame"
                title="Delete active frame"
                aria-label="Delete frame"
                disabled={documentModel.frames.length <= 1}
                onClick={onDeleteFrame}
              >
                <Icon name="trash" />
              </button>
              {activeFrame !== undefined ? (
                <label className="frame-duration-label" title="Frame duration (ms)">
                  <input
                    type="number"
                    min={30}
                    max={5000}
                    step={10}
                    aria-label="Frame duration ms"
                    value={activeFrame.durationMs}
                    onChange={(e) =>
                      onChangeFrameDuration(
                        activeFrame.id,
                        Math.max(30, Math.min(5000, Number(e.target.value) || 100)),
                      )
                    }
                  />
                  <span>ms</span>
                </label>
              ) : null}
            </div>
          </div>

          <div className="timeline-matrix">
            <div className="layer-column" style={{ position: 'relative' }}>
              <div className="matrix-header-cell">
                <span>Layers</span>
                {draggingLayerIds !== null ? (
                  <div className="layer-drag-dropboxes">
                    <div
                      ref={copyBoxRef}
                      data-testid="layer-drop-copy"
                      className={`layer-dropbox copy ${dropTarget?.kind === 'copy' ? 'over' : ''}`}
                    >
                      <Icon name="duplicate" />
                      <span>Copy</span>
                    </div>
                    <div
                      ref={cutBoxRef}
                      data-testid="layer-drop-cut"
                      className={`layer-dropbox cut ${dropTarget?.kind === 'cut' ? 'over' : ''}`}
                    >
                      <Icon name="cut" />
                      <span>Cut</span>
                    </div>
                  </div>
                ) : null}
              </div>

              <div ref={layerListRef} className="layer-list">
                {flattenedRows.map((row, visualIndex) => {
                  const layerId = row.layerId
                  const layer = documentModel.layers[layerId]
                  if (layer === undefined) return null
                  const siblings =
                    layer.parentId === null
                      ? documentModel.rootLayerIds
                      : (documentModel.layers[layer.parentId]?.children ?? [])
                  const siblingIndex = siblings.indexOf(layerId)
                  const active = layerId === activeLayerId
                  const selected = selectedIds.has(layerId)
                  const base = isBaseLayer(documentModel, layerId)
                  const inheritedLocked = isLayerEffectivelyLocked(documentModel, layerId)
                  const isBeingDragged = draggingLayerIds?.includes(layerId) ?? false
                  const dropClass =
                    dropTarget?.kind === 'row' && dropTarget.visualRowId === layerId
                      ? `drop-${dropTarget.position}`
                      : ''
                  const rowColorStyle =
                    layer.colorTag != null
                      ? ({ '--row-tag-color': layer.colorTag } as CSSProperties)
                      : undefined

                  return (
                    <div
                      key={layerId}
                      data-layer-id={layerId}
                      style={rowColorStyle}
                      className={`layer-row ${active ? 'active' : ''} ${multiSelect && selected ? 'multi-selected' : ''} ${row.depth > 0 ? 'child-row' : ''} ${layer.colorTag != null ? 'has-color-tag' : ''} ${isBeingDragged ? 'dragging-row' : ''} ${dropClass}`}
                      data-testid={`layer-row-${visualIndex}`}
                      onClick={() => {
                        if (multiSelect) {
                          setSelectedIds((prev) => {
                            const next = new Set(prev)
                            if (next.has(layerId)) next.delete(layerId)
                            else next.add(layerId)
                            setContextMenuOpen(next.size > 1)
                            return next
                          })
                          onSelectLayer(layerId)
                          return
                        }
                        if (active) {
                          setContextMenuOpen((o) => !o)
                        } else {
                          setContextMenuOpen(false)
                          onSelectLayer(layerId)
                        }
                      }}
                    >
                      {!base ? (
                        <span
                          className="layer-drag-grip"
                          title="Drag to reorder, or drop onto Copy / Cut"
                          onPointerDown={(e) => handleGripPointerDown(e, layerId)}
                          onPointerMove={handleGripPointerMove}
                          onPointerUp={handleGripPointerUp}
                          onPointerCancel={handleGripPointerUp}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Icon name="grip" />
                        </span>
                      ) : (
                        <span className="layer-drag-grip base-spacer" aria-hidden="true" />
                      )}

                      {multiSelect ? (
                        <input
                          type="checkbox"
                          className="layer-row-check"
                          checked={selected}
                          aria-label={`Select ${layer.name}`}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={() => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev)
                              if (next.has(layerId)) next.delete(layerId)
                              else next.add(layerId)
                              setContextMenuOpen(next.size > 1)
                              return next
                            })
                          }}
                        />
                      ) : null}

                      {layer.kind === 'group' ? (
                        <button
                          type="button"
                          className="layer-flag"
                          aria-label={`${layer.collapsed ? 'Expand' : 'Collapse'} ${layer.name}`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation()
                            onToggleGroupCollapsed(layerId)
                          }}
                        >
                          <Icon name={layer.collapsed ? 'right' : 'down'} />
                        </button>
                      ) : null}

                      {layer.kind !== 'raster' ? (
                        <span className="layer-kind-icon" title={`${layer.kind} layer`}>
                          <Icon
                            name={
                              layer.kind === 'group'
                                ? 'folder'
                                : layer.kind === 'reference'
                                  ? 'image'
                                  : layer.kind === 'tilemap'
                                    ? 'tiles'
                                    : 'magic'
                            }
                          />
                        </span>
                      ) : null}

                      <button
                        type="button"
                        className="layer-visibility"
                        data-testid={`layer-visibility-${visualIndex}`}
                        aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation()
                          const targets =
                            selectedIds.has(layerId) && selectedIds.size > 1
                              ? effectiveSelectedIds
                              : [layerId]
                          onToggleLayerVisibility(targets)
                        }}
                      >
                        <Icon name={layer.visible ? 'eye' : 'eye-off'} />
                      </button>

                      <button
                        type="button"
                        className={`layer-flag ${inheritedLocked ? 'active' : ''}`}
                        aria-label={`${layer.locked ? 'Unlock' : 'Lock'} ${layer.name}`}
                        title={
                          inheritedLocked && !layer.locked
                            ? 'Locked by parent group'
                            : layer.locked
                              ? 'Unlock layer'
                              : 'Lock layer'
                        }
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation()
                          const targets =
                            selectedIds.has(layerId) && selectedIds.size > 1
                              ? effectiveSelectedIds
                              : [layerId]
                          onToggleLayerLocked(targets)
                        }}
                      >
                        <Icon name={inheritedLocked ? 'lock' : 'unlock'} />
                      </button>

                      {!base && (layer.kind === 'raster' || layer.kind === 'tilemap' || layer.kind === 'magic') ? (
                        <button
                          type="button"
                          className={`layer-flag ${layer.alphaLock ? 'active' : ''}`}
                          aria-label={`Alpha lock ${layer.name}`}
                          title="Alpha lock (preserve transparent pixels)"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            onToggleLayerAlphaLock(layerId)
                          }}
                        >
                          <Icon name="alpha-lock" />
                        </button>
                      ) : null}

                      <div className="layer-info">
                        {editingLayerId === layerId ? (
                          <input
                            type="text"
                            className="layer-rename-input"
                            autoFocus
                            value={nameDraft}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onBlur={() => {
                              if (nameDraft.trim()) onRenameLayer(layerId, nameDraft.trim())
                              setEditingLayerId(null)
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                if (nameDraft.trim()) onRenameLayer(layerId, nameDraft.trim())
                                setEditingLayerId(null)
                              } else if (e.key === 'Escape') {
                                setEditingLayerId(null)
                              }
                            }}
                          />
                        ) : (
                          <span
                            className="layer-name"
                            title="Double-click to rename · Tap active row for menu"
                            onDoubleClick={(e) => {
                              e.stopPropagation()
                              setEditingLayerId(layerId)
                              setNameDraft(layer.name)
                            }}
                          >
                            {layer.name}
                          </span>
                        )}
                        <label
                          className="layer-opacity-control"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <input
                            data-testid={`layer-opacity-${visualIndex}`}
                            type="range"
                            min={0}
                            max={100}
                            value={layer.opacity}
                            aria-label={`${layer.name} opacity`}
                            onPointerDown={(e) => e.stopPropagation()}
                            onChange={(event) =>
                              onChangeLayerOpacity(layerId, Number(event.target.value))
                            }
                          />
                          <span
                            className="layer-opacity-value"
                            data-testid={`layer-opacity-value-${visualIndex}`}
                          >
                            {layer.opacity}%
                          </span>
                        </label>
                      </div>

                      <div className="layer-order">
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`layer-up-${visualIndex}`}
                          aria-label={`Move ${layer.name} up`}
                          disabled={base || siblingIndex >= siblings.length - 1}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            onMoveLayer(layerId, 1)
                          }}
                        >
                          <Icon name="up" />
                        </button>
                        <button
                          type="button"
                          className="mini-button"
                          data-testid={`layer-down-${visualIndex}`}
                          aria-label={`Move ${layer.name} down`}
                          disabled={
                            base ||
                            (layer.parentId === null ? siblingIndex <= 1 : siblingIndex <= 0)
                          }
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            onMoveLayer(layerId, -1)
                          }}
                        >
                          <Icon name="down" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <LayerContextMenuPopover
                open={contextMenuOpen}
                targetLayer={activeLayer}
                selectedCount={effectiveSelectedIds.length}
                canMergeDown={canMergeDown}
                canMergeSelected={mergeableSelectedCount >= 2}
                canGroup={canGroupSelected}
                canUngroup={canUngroupTarget}
                canRasterize={canRasterizeTarget}
                canPaste={canPasteLayers}
                hasNonBaseSelection={hasNonBaseSelection}
                onOpenProperties={() => setPropertiesLayerId(activeLayerId)}
                onDuplicate={() => onDuplicateLayers(effectiveSelectedIds)}
                onMergeDown={() => onMergeLayerDown(activeLayerId)}
                onMergeSelected={() => onMergeSelectedLayers(effectiveSelectedIds)}
                onGroup={() => onGroupLayers(effectiveSelectedIds)}
                onUngroup={() => onUngroupLayer(activeLayerId)}
                onRasterize={() => onRasterizeLayer(activeLayerId)}
                onCopy={() => onCopyLayers(effectiveSelectedIds)}
                onCut={() => onCutLayers(effectiveSelectedIds)}
                onPaste={onPasteLayers}
                onRequestDelete={() => requestDeleteIds(effectiveSelectedIds)}
                onClose={() => setContextMenuOpen(false)}
              />
            </div>

            <div className="frames-column">
              <div className="frames-header-row">
                {documentModel.frames.map((frame, fIdx) => (
                  <button
                    key={frame.id}
                    type="button"
                    data-testid={`frame-tab-${fIdx}`}
                    className={`frame-num-btn ${frame.id === documentModel.activeFrameId ? 'active' : ''}`}
                    onClick={() => onSelectFrame(frame.id)}
                  >
                    {fIdx + 1}
                  </button>
                ))}
              </div>

              <div className="cel-rows">
                {flattenedRows.map((row) => (
                  <div key={row.layerId} className="cel-row">
                    {documentModel.frames.map((frame) => {
                      const info = celHasContent(documentModel, row.layerId, frame.id)
                      const isCurrent =
                        row.layerId === activeLayerId && frame.id === documentModel.activeFrameId
                      return (
                        <button
                          key={frame.id}
                          type="button"
                          className={`cel-cell ${isCurrent ? 'active' : ''} ${info.filled ? 'filled' : ''}`}
                          aria-label={`Cel ${documentModel.layers[row.layerId]?.name ?? ''} ${frame.name}`}
                          onClick={() => {
                            onSelectLayer(row.layerId)
                            onSelectFrame(frame.id)
                          }}
                        >
                          <span className="cel-dot">
                            {info.linked ? '◇' : info.filled ? '●' : '○'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {open ? (
        <NewLayerTypePopover
          open={newTypeMenuOpen}
          onCreateKind={(kind) => onAddLayer(kind)}
          onClose={() => setNewTypeMenuOpen(false)}
        />
      ) : null}

      <LayerPropertiesModal
        layer={propertiesLayer}
        isBase={propertiesLayerId !== null && isBaseLayer(documentModel, propertiesLayerId)}
        onRename={onRenameLayer}
        onChangeOpacity={onChangeLayerOpacity}
        onChangeBlendMode={onChangeLayerBlendMode}
        onChangeColorTag={onChangeLayerColorTag}
        onUpdateTilemapConfig={onUpdateTilemapConfig}
        onUpdateMagicConfig={onUpdateMagicConfig}
        onRasterize={onRasterizeLayer}
        onClose={() => setPropertiesLayerId(null)}
      />

      <DeleteLayersConfirmModal
        open={confirmDeleteIds !== null}
        count={confirmDeleteIds?.length ?? 0}
        names={(confirmDeleteIds ?? []).map((id) => documentModel.layers[id]?.name ?? 'Layer')}
        onConfirm={() => {
          if (confirmDeleteIds !== null) {
            onDeleteLayers(confirmDeleteIds)
            setConfirmDeleteIds(null)
            setSelectedIds(new Set([activeLayerId]))
            setMultiSelect(false)
          }
        }}
        onCancel={() => setConfirmDeleteIds(null)}
      />
    </aside>
  )
}
