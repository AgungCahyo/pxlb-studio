import { useState } from 'react'
import { findCel, type Id, type ProjectDocument } from '@pxlb/document'
import { Icon } from '../icons'
import { isBaseLayer, LAYER_BLEND_MODES, type LayerBlendMode } from '../model'

interface TimelinePanelProps {
  readonly open: boolean
  readonly documentModel: ProjectDocument
  readonly activeLayerId: Id
  readonly isPlaying: boolean
  readonly onionEnabled: boolean
  readonly onToggleOpen: () => void
  readonly onSelectLayer: (layerId: Id) => void
  readonly onToggleLayerVisibility: (layerId: Id) => void
  readonly onToggleLayerLocked: (layerId: Id) => void
  readonly onToggleLayerAlphaLock: (layerId: Id) => void
  readonly onRenameLayer: (layerId: Id, name: string) => void
  readonly onChangeLayerOpacity: (layerId: Id, opacity: number) => void
  readonly onChangeLayerBlendMode: (layerId: Id, blend: LayerBlendMode) => void
  readonly onMoveLayer: (layerId: Id, direction: 1 | -1) => void
  readonly onAddLayer: () => void
  readonly onDuplicateLayer: () => void
  readonly onMergeLayerDown: (layerId: Id) => void
  readonly onDeleteLayer: () => void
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
  return { filled, linked: cel.linkedFrom !== null }
}

export function TimelinePanel({
  open,
  documentModel,
  activeLayerId,
  isPlaying,
  onionEnabled,
  onToggleOpen,
  onSelectLayer,
  onToggleLayerVisibility,
  onToggleLayerLocked,
  onToggleLayerAlphaLock,
  onRenameLayer,
  onChangeLayerOpacity,
  onChangeLayerBlendMode,
  onMoveLayer,
  onAddLayer,
  onDuplicateLayer,
  onMergeLayerDown,
  onDeleteLayer,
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
  const [selectedIds, setSelectedIds] = useState<Set<Id>>(() => new Set())

  const visibleLayers = [...documentModel.rootLayerIds].reverse()
  const activeFrameIndex = documentModel.frames.findIndex(
    (f) => f.id === documentModel.activeFrameId,
  )
  const activeFrame = documentModel.frames[activeFrameIndex]
  const activeLayer = documentModel.layers[activeLayerId]
  const activeCel = findCel(documentModel, activeLayerId, documentModel.activeFrameId)
  const canMergeDown =
    documentModel.rootLayerIds.indexOf(activeLayerId) > 0 &&
    !isBaseLayer(documentModel, activeLayerId)

  return (
    <aside
      className={`layers-panel dock-panel ${open ? 'open' : ''}`}
      data-testid="layers-panel"
    >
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
            <div className="timeline-toolbar-group">
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="add-layer"
                title="Add layer"
                aria-label="Add layer"
                onClick={onAddLayer}
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                title="Duplicate active layer"
                aria-label="Duplicate layer"
                onClick={onDuplicateLayer}
              >
                <Icon name="duplicate" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="merge-layer-down"
                title="Merge active layer down"
                aria-label="Merge down"
                disabled={!canMergeDown}
                onClick={() => onMergeLayerDown(activeLayerId)}
              >
                <Icon name="merge" />
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                data-testid="delete-layer"
                title="Delete active layer"
                aria-label="Delete"
                onClick={onDeleteLayer}
              >
                <Icon name="trash" />
              </button>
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
                onClick={() => {
                  setMultiSelect((m) => !m)
                  setSelectedIds(new Set([activeLayerId]))
                }}
              >
                {multiSelect ? 'Done' : 'Select'}
              </button>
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
            <div className="layer-column">
              <div className="matrix-header-cell">Layers</div>
              <div className="layer-list">
                {visibleLayers.map((layerId, visualIndex) => {
                  const layer = documentModel.layers[layerId]
                  if (layer === undefined) return null
                  const rootIndex = documentModel.rootLayerIds.indexOf(layerId)
                  const active = layerId === activeLayerId
                  const selected = selectedIds.has(layerId)
                  const base = isBaseLayer(documentModel, layerId)

                  return (
                    <div
                      key={layerId}
                      className={`layer-row ${active ? 'active' : ''} ${multiSelect && selected ? 'multi-selected' : ''}`}
                      data-testid={`layer-row-${visualIndex}`}
                      onClick={() => {
                        if (multiSelect) {
                          setSelectedIds((prev) => {
                            const next = new Set(prev)
                            if (next.has(layerId)) next.delete(layerId)
                            else next.add(layerId)
                            return next
                          })
                        }
                        onSelectLayer(layerId)
                      }}
                    >
                      <button
                        type="button"
                        className="layer-visibility"
                        data-testid={`layer-visibility-${visualIndex}`}
                        aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          onToggleLayerVisibility(layerId)
                        }}
                      >
                        <Icon name={layer.visible ? 'eye' : 'eye-off'} />
                      </button>

                      <button
                        type="button"
                        className={`layer-flag ${layer.locked ? 'active' : ''}`}
                        aria-label={`${layer.locked ? 'Unlock' : 'Lock'} ${layer.name}`}
                        title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                        onClick={(event) => {
                          event.stopPropagation()
                          onToggleLayerLocked(layerId)
                        }}
                      >
                        <Icon name={layer.locked ? 'lock' : 'unlock'} />
                      </button>

                      {!base ? (
                        <button
                          type="button"
                          className={`layer-flag ${layer.alphaLock ? 'active' : ''}`}
                          aria-label={`Alpha lock ${layer.name}`}
                          title="Alpha lock (preserve transparent pixels)"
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
                            title="Double-click to rename"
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
                          onClick={(event) => event.stopPropagation()}
                        >
                          <input
                            data-testid={`layer-opacity-${visualIndex}`}
                            type="range"
                            min={0}
                            max={100}
                            value={layer.opacity}
                            aria-label={`${layer.name} opacity`}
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
                          disabled={rootIndex >= documentModel.rootLayerIds.length - 1}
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
                          disabled={rootIndex <= 1}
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
                {visibleLayers.map((layerId) => (
                  <div key={layerId} className="cel-row">
                    {documentModel.frames.map((frame) => {
                      const info = celHasContent(documentModel, layerId, frame.id)
                      const isCurrent =
                        layerId === activeLayerId && frame.id === documentModel.activeFrameId
                      return (
                        <button
                          key={frame.id}
                          type="button"
                          className={`cel-cell ${isCurrent ? 'active' : ''} ${info.filled ? 'filled' : ''}`}
                          aria-label={`Cel ${documentModel.layers[layerId]?.name ?? ''} ${frame.name}`}
                          onClick={() => {
                            onSelectLayer(layerId)
                            onSelectFrame(frame.id)
                          }}
                        >
                          <span className="cel-dot">{info.linked ? '◇' : info.filled ? '●' : '○'}</span>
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
    </aside>
  )
}
