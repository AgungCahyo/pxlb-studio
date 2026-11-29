import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { ProjectDocument, TilemapLayerConfig, TilesetArrangement, TilesetTile } from '@pxlb/document'
import { Icon } from '../icons'
import {
  buildTilesetGridCells,
  clampTilesPerRow,
  DEFAULT_TILESET_COLUMNS,
  MAX_TILESET_COLUMNS,
  MIN_TILESET_COLUMNS,
  sanitizeTilesetName,
  type ExtractedTile,
  type TilePlacementMode,
  type TileReorderMode,
} from '../tileset'
import { formatDisplayIndex } from '../config/workspaceDefaults'
import { hexToRgb } from '../model'

export type TileToolMode = 'pixel' | 'tile-brush' | 'tile-eraser' | 'tile-eyedropper' | 'tile-bucket'

interface TilesetPanelProps {
  readonly open: boolean
  readonly tiles: readonly ExtractedTile[]
  readonly activeTile: ExtractedTile | null
  readonly selectedTileIds?: readonly string[]
  readonly placementMode?: TilePlacementMode
  readonly tilesetName?: string
  readonly arrangement?: TilesetArrangement
  readonly tilesPerRow?: number
  readonly layoutSlots?: readonly (number | null)[]
  readonly assetTiles?: readonly TilesetTile[]
  readonly tileToolMode: TileToolMode
  readonly autoNewTiles: boolean
  readonly indicesStartAtZero?: boolean
  readonly config: TilemapLayerConfig
  readonly document: ProjectDocument
  readonly onSelectTileTool: (mode: TileToolMode) => void
  readonly onSelectTile: (tile: ExtractedTile) => void
  readonly onSelectTiles?: (tileIds: readonly string[]) => void
  readonly onChangePlacementMode?: (mode: TilePlacementMode) => void
  readonly onRenameTileset?: (name: string) => void
  readonly onChangeArrangement?: (mode: TilesetArrangement) => void
  readonly onChangeTilesPerRow?: (cols: number) => void
  readonly onInsertGap?: (afterSlotIndex?: number) => void
  readonly onRemoveGap?: (slotIndex: number) => void
  readonly onReorderTile?: (tileId: string, delta: -1 | 1) => void
  readonly onReorderTilesBySlots?: (
    fromSlotIndex: number,
    toSlotIndex: number,
    mode: TileReorderMode,
    selectedTileIds: readonly string[],
  ) => void
  readonly onToggleAutoNewTiles: (val: boolean) => void
  readonly onUpdateConfig: (cfg: TilemapLayerConfig) => void
  readonly onAddEmptyTile: () => void
  readonly onDuplicateActiveTile: () => void
  readonly onRemoveEmptyTiles: () => void
  readonly onRemoveDuplicateTiles: () => void
  readonly onImportTileset?: (file: File) => void
  readonly onExportTileset: () => void
  readonly onClose: () => void
}

function TilePreviewThumb({
  tile,
  paletteColors,
}: {
  readonly tile: ExtractedTile
  readonly paletteColors: readonly string[]
}) {
  const dataUrl = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = tile.tileWidth
    canvas.height = tile.tileHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    const img = ctx.createImageData(tile.tileWidth, tile.tileHeight)
    if (tile.rgbaData && tile.rgbaData.length >= tile.tileWidth * tile.tileHeight * 4) {
      img.data.set(tile.rgbaData.subarray(0, tile.tileWidth * tile.tileHeight * 4))
    } else {
      for (let i = 0; i < tile.indices.length; i += 1) {
        const idx = tile.indices[i] ?? 0
        if (idx === 0) continue
        const rgb = hexToRgb(paletteColors[idx] ?? '#000000')
        const off = i * 4
        img.data[off] = rgb.r
        img.data[off + 1] = rgb.g
        img.data[off + 2] = rgb.b
        img.data[off + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    return canvas.toDataURL('image/png')
  }, [tile, paletteColors])

  return <img src={dataUrl} alt={tile.id} className="tile-thumb-img" draggable={false} />
}

export function TilesetPanel({
  open,
  tiles,
  activeTile,
  selectedTileIds = [],
  placementMode = 'single',
  tilesetName = 'Tileset',
  arrangement = 'packed',
  tilesPerRow = DEFAULT_TILESET_COLUMNS,
  layoutSlots,
  assetTiles,
  tileToolMode,
  autoNewTiles,
  indicesStartAtZero = false,
  config,
  document,
  onSelectTileTool,
  onSelectTile,
  onSelectTiles,
  onChangePlacementMode,
  onRenameTileset,
  onChangeArrangement,
  onChangeTilesPerRow,
  onInsertGap,
  onRemoveGap,
  onReorderTile,
  onReorderTilesBySlots,
  onToggleAutoNewTiles,
  onUpdateConfig,
  onAddEmptyTile,
  onDuplicateActiveTile,
  onRemoveEmptyTiles,
  onRemoveDuplicateTiles,
  onImportTileset,
  onExportTileset,
  onClose,
}: TilesetPanelProps) {
  const [multiPick, setMultiPick] = useState(false)
  const [reorderMode, setReorderMode] = useState<TileReorderMode>('move')
  const [renaming, setRenaming] = useState(false)
  const [nameDraft, setNameDraft] = useState(tilesetName)
  const [colsDraft, setColsDraft] = useState(String(clampTilesPerRow(tilesPerRow)))
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const [dimWidthDraft, setDimWidthDraft] = useState(String(config.tileWidth))
  const [dimHeightDraft, setDimHeightDraft] = useState(String(config.tileHeight))
  const [tileDragState, setTileDragState] = useState<{
    readonly startSlot: number
    readonly draggingTileId: string
    readonly hoverSlot: number | null
  } | null>(null)
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
  const tileDragRef = useRef<{
    pointerId: number
    startSlot: number
    draggingTileId: string
    startX: number
    startY: number
    active: boolean
    hoverSlot: number | null
  } | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)
  const suppressTileClickRef = useRef(false)
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const nameInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setDimWidthDraft(String(config.tileWidth))
    setDimHeightDraft(String(config.tileHeight))
  }, [config.tileWidth, config.tileHeight])

  useEffect(() => {
    if (!renaming) {
      setNameDraft(tilesetName)
    }
  }, [tilesetName, renaming])

  useEffect(() => {
    setColsDraft(String(clampTilesPerRow(tilesPerRow)))
  }, [tilesPerRow])

  useEffect(() => {
    if (renaming) {
      nameInputRef.current?.focus()
      nameInputRef.current?.select()
    }
  }, [renaming])

  const latestReorderRef = useRef({
    onReorderTilesBySlots,
    reorderMode,
    selectedTileIds,
  })
  latestReorderRef.current = {
    onReorderTilesBySlots,
    reorderMode,
    selectedTileIds,
  }
  const activeWindowDragCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!open) {
      activeWindowDragCleanupRef.current?.()
      activeWindowDragCleanupRef.current = null
      tileDragRef.current = null
      setTileDragState(null)
    }
  }, [open])

  useEffect(() => {
    return () => {
      activeWindowDragCleanupRef.current?.()
      activeWindowDragCleanupRef.current = null
    }
  }, [])

  if (!open) return null

  const activeSig = activeTile ? activeTile.signature : ''
  const selectedIdSet = new Set(selectedTileIds)
  const activeIdx = activeTile ? tiles.findIndex((t) => t.id === activeTile.id) : -1
  const resolvedCols = clampTilesPerRow(tilesPerRow)
  const gridCells = buildTilesetGridCells(tiles, arrangement, layoutSlots, assetTiles)
  const activeSlotIdx = activeTile
    ? gridCells.findIndex((cell) => cell.kind === 'tile' && cell.tile.id === activeTile.id)
    : -1

  function findTilesetSlotAtPoint(clientX: number, clientY: number): number | null {
    const gridEl = gridRef.current
    if (gridEl === null) return null
    const slotEls = gridEl.querySelectorAll<HTMLElement>('[data-tileset-slot]')
    for (const el of slotEls) {
      const rect = el.getBoundingClientRect()
      if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) {
        const raw = el.dataset.tilesetSlot
        if (raw !== undefined && /^\d+$/.test(raw)) {
          return Number(raw)
        }
      }
    }
    return null
  }

  function handleTilePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    slotIndex: number,
    tileId: string,
  ): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    if (onReorderTilesBySlots === undefined) return
    suppressTileClickRef.current = false
    activeWindowDragCleanupRef.current?.()

    tileDragRef.current = {
      pointerId: event.pointerId,
      startSlot: slotIndex,
      draggingTileId: tileId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      hoverSlot: slotIndex,
    }

    const onWindowPointerMove = (moveEvent: PointerEvent) => {
      const st = tileDragRef.current
      if (st === null || st.pointerId !== moveEvent.pointerId) return
      if (!st.active) {
        if (Math.hypot(moveEvent.clientX - st.startX, moveEvent.clientY - st.startY) < 6) return
        st.active = true
      }
      const nextHover = findTilesetSlotAtPoint(moveEvent.clientX, moveEvent.clientY)
      st.hoverSlot = nextHover
      setTileDragState({
        startSlot: st.startSlot,
        draggingTileId: st.draggingTileId,
        hoverSlot: nextHover,
      })
    }

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointercancel', onWindowPointerCancel)
      activeWindowDragCleanupRef.current = null
    }

    const onWindowPointerUp = (upEvent: PointerEvent) => {
      const st = tileDragRef.current
      if (st !== null && st.pointerId !== upEvent.pointerId) return
      cleanupListeners()
      tileDragRef.current = null
      setTileDragState(null)
      if (st === null || !st.active) return

      suppressTileClickRef.current = true
      window.setTimeout(() => {
        suppressTileClickRef.current = false
      }, 0)

      const targetSlot = findTilesetSlotAtPoint(upEvent.clientX, upEvent.clientY) ?? st.hoverSlot
      if (targetSlot !== null && targetSlot !== st.startSlot) {
        const latest = latestReorderRef.current
        latest.onReorderTilesBySlots?.(
          st.startSlot,
          targetSlot,
          latest.reorderMode,
          latest.selectedTileIds,
        )
      }
    }

    const onWindowPointerCancel = (cancelEvent: PointerEvent) => {
      const st = tileDragRef.current
      if (st !== null && st.pointerId !== cancelEvent.pointerId) return
      cleanupListeners()
      tileDragRef.current = null
      setTileDragState(null)
    }

    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', onWindowPointerUp)
    window.addEventListener('pointercancel', onWindowPointerCancel)
    activeWindowDragCleanupRef.current = cleanupListeners
  }

  function commitTileDimensions(nextWStr: string, nextHStr: string) {
    const parsedW = Math.max(1, Math.min(256, Math.round(Number(nextWStr) || config.tileWidth)))
    const parsedH = Math.max(1, Math.min(256, Math.round(Number(nextHStr) || config.tileHeight)))
    setDimWidthDraft(String(parsedW))
    setDimHeightDraft(String(parsedH))
    if (parsedW !== config.tileWidth || parsedH !== config.tileHeight) {
      onUpdateConfig({ ...config, tileWidth: parsedW, tileHeight: parsedH })
    }
  }

  function commitTilesetName() {
    const cleaned = sanitizeTilesetName(nameDraft, tilesetName)
    setNameDraft(cleaned)
    setRenaming(false)
    if (cleaned !== tilesetName) {
      onRenameTileset?.(cleaned)
    }
  }

  function commitTilesPerRow(rawStr: string) {
    const parsed = clampTilesPerRow(Number(rawStr) || resolvedCols)
    setColsDraft(String(parsed))
    if (parsed !== resolvedCols) {
      onChangeTilesPerRow?.(parsed)
    }
  }

  return (
    <section
      className="tileset-window bevel-panel"
      data-testid="tileset-panel"
      aria-label="Tileset inspector"
      style={
        position !== null
          ? { left: `${position.x}px`, top: `${position.y}px`, right: 'auto' }
          : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header
        className="dock-head draggable-head"
        onPointerDown={(event) => {
          if (event.target instanceof Element && event.target.closest('button, input, select, a') !== null) {
            return
          }
          const panel = event.currentTarget.closest('.tileset-window')
          const rect = panel?.getBoundingClientRect()
          const origX = position?.x ?? rect?.left ?? Math.max(8, window.innerWidth - 260)
          const origY = position?.y ?? rect?.top ?? 58
          dragRef.current = { startX: event.clientX, startY: event.clientY, origX, origY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current
          if (drag === null) return
          const panel = event.currentTarget.closest('.tileset-window')
          const rect = panel?.getBoundingClientRect()
          const panelW = rect?.width ?? 236
          const panelH = rect?.height ?? 280
          setPosition({
            x: Math.max(8, Math.min(Math.max(8, window.innerWidth - panelW - 8), drag.origX + event.clientX - drag.startX)),
            y: Math.max(48, Math.min(Math.max(48, window.innerHeight - panelH - 30), drag.origY + event.clientY - drag.startY)),
          })
        }}
        onPointerUp={(event) => {
          dragRef.current = null
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        }}
      >
        <Icon name="grip" />
        <Icon name="tiles" />
        <span>Tileset ({config.tileWidth}×{config.tileHeight})</span>
        <span className="panel-subcount tabular">{tiles.length}</span>
        <button type="button" className="mini-button" aria-label="Hide tileset" onClick={onClose}>
          <Icon name="chevron" />
        </button>
      </header>

      <div className="tileset-name-bar">
        {renaming ? (
          <form
            className="tileset-name-form"
            onSubmit={(e) => {
              e.preventDefault()
              commitTilesetName()
            }}
          >
            <input
              ref={nameInputRef}
              type="text"
              className="tileset-name-input"
              data-testid="tileset-name-input"
              aria-label="Tileset name"
              maxLength={64}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitTilesetName}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setNameDraft(tilesetName)
                  setRenaming(false)
                }
              }}
            />
            <button
              type="submit"
              className="mini-button active"
              data-testid="tileset-name-confirm"
              aria-label="Confirm tileset name"
              onMouseDown={(e) => e.preventDefault()}
            >
              <Icon name="check" />
            </button>
          </form>
        ) : (
          <>
            <span
              className="tileset-name-label"
              data-testid="tileset-name"
              title={tilesetName}
              onDoubleClick={() => {
                if (onRenameTileset) {
                  setNameDraft(tilesetName)
                  setRenaming(true)
                }
              }}
            >
              {tilesetName}
            </span>
            {onRenameTileset ? (
              <button
                type="button"
                className="mini-button"
                data-testid="tileset-rename-btn"
                aria-label="Rename tileset"
                title="Rename tileset"
                onClick={() => {
                  setNameDraft(tilesetName)
                  setRenaming(true)
                }}
              >
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                  <path
                    d="M11.7 2.3a1 1 0 0 1 1.4 0l.6.6a1 1 0 0 1 0 1.4l-7.2 7.2-2.6.6.6-2.6 7.2-7.2z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            ) : null}
          </>
        )}
      </div>

      <div className="tileset-toolbar">
        {(
          [
            ['pixel', 'Edit Pixels', 'brush'],
            ['tile-brush', 'Tile Brush', 'tiles'],
            ['tile-eraser', 'Tile Eraser', 'eraser'],
            ['tile-eyedropper', 'Tile Pick', 'eyedropper'],
            ['tile-bucket', 'Tile Bucket', 'fill'],
          ] as const
        ).map(([mode, title, icon]) => (
          <button
            key={mode}
            type="button"
            className={`mini-button ${tileToolMode === mode ? 'active' : ''}`}
            data-testid={`tileset-tool-${mode}`}
            title={title}
            aria-label={title}
            onClick={() => onSelectTileTool(mode)}
          >
            <Icon name={icon} />
          </button>
        ))}
        {onSelectTiles ? (
          <button
            type="button"
            data-testid="tileset-multi-pick"
            aria-pressed={multiPick}
            className={`mini-toggle ${multiPick ? 'active' : ''}`}
            title="Select multiple tiles for Random / In-Order brush & bucket placement"
            onClick={() => setMultiPick((v) => !v)}
          >
            {selectedIdSet.size > 1 ? `Multi (${selectedIdSet.size})` : 'Multi'}
          </button>
        ) : null}
      </div>

      {onChangePlacementMode ? (
        <div className="tileset-placement-row" role="group" aria-label="Tile placement mode">
          {(
            [
              ['single', 'Single'],
              ['random', 'Random'],
              ['order', 'Order'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={placementMode === mode}
              className={`mini-toggle ${placementMode === mode ? 'active' : ''}`}
              data-testid={`tile-place-${mode}`}
              onClick={() => onChangePlacementMode(mode)}
            >
              {label}
            </button>
          ))}
          {(onReorderTilesBySlots || onReorderTile) && activeTile ? (
            <div className="head-actions">
              <button
                type="button"
                className="mini-button"
                aria-label="Move tile earlier"
                disabled={onReorderTilesBySlots ? activeSlotIdx <= 0 : activeIdx <= 0}
                onClick={() => {
                  if (onReorderTilesBySlots && activeSlotIdx > 0) {
                    onReorderTilesBySlots(activeSlotIdx, activeSlotIdx - 1, reorderMode, selectedTileIds)
                  } else {
                    onReorderTile?.(activeTile.id, -1)
                  }
                }}
              >
                <Icon name="left" />
              </button>
              <button
                type="button"
                className="mini-button"
                aria-label="Move tile later"
                disabled={
                  onReorderTilesBySlots
                    ? activeSlotIdx < 0 || activeSlotIdx >= gridCells.length - 1
                    : activeIdx < 0 || activeIdx >= tiles.length - 1
                }
                onClick={() => {
                  if (onReorderTilesBySlots && activeSlotIdx >= 0 && activeSlotIdx < gridCells.length - 1) {
                    onReorderTilesBySlots(activeSlotIdx, activeSlotIdx + 1, reorderMode, selectedTileIds)
                  } else {
                    onReorderTile?.(activeTile.id, 1)
                  }
                }}
              >
                <Icon name="right" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {(onChangeArrangement || onChangeTilesPerRow) ? (
        <div className="tileset-org-row">
          {onChangeArrangement ? (
            <div className="tileset-arrangement-group" role="group" aria-label="Tileset arrangement">
              {(
                [
                  ['packed', 'Packed'],
                  ['anywhere', 'Anywhere'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={arrangement === mode}
                  className={`mini-toggle ${arrangement === mode ? 'active' : ''}`}
                  data-testid={`tileset-arrangement-${mode}`}
                  onClick={() => onChangeArrangement(mode)}
                >
                  {label}
                </button>
              ))}
              {arrangement === 'anywhere' && onInsertGap ? (
                <button
                  type="button"
                  className="mini-toggle"
                  data-testid="tileset-add-gap"
                  title="Insert empty alignment gap after selected tile (or at end)"
                  onClick={() => {
                    const activeSlot = activeTile
                      ? gridCells.findIndex(
                          (cell) => cell.kind === 'tile' && cell.tile.id === activeTile.id,
                        )
                      : -1
                    onInsertGap(activeSlot >= 0 ? activeSlot + 1 : undefined)
                  }}
                >
                  + Gap
                </button>
              ) : null}
            </div>
          ) : null}
          {onChangeTilesPerRow ? (
            <label className="tileset-cols-field" title="Tiles per row">
              <span>Cols</span>
              <input
                type="number"
                min={MIN_TILESET_COLUMNS}
                max={MAX_TILESET_COLUMNS}
                data-testid="tileset-tiles-per-row"
                aria-label="Tiles per row"
                value={colsDraft}
                onChange={(e) => {
                  const val = e.target.value
                  setColsDraft(val)
                  if (/^\d+$/.test(val.trim())) {
                    const clamped = clampTilesPerRow(Number(val))
                    if (clamped !== resolvedCols) {
                      onChangeTilesPerRow(clamped)
                    }
                  }
                }}
                onBlur={() => commitTilesPerRow(colsDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTilesPerRow(colsDraft)
                }}
              />
            </label>
          ) : null}
        </div>
      ) : null}

      {onReorderTilesBySlots ? (
        <div className="tileset-reorder-row">
          <span className="tileset-reorder-label">Reorder</span>
          <div className="tileset-reorder-group" role="group" aria-label="Tile reorder mode">
            {(
              [
                ['move', 'Move'],
                ['swap', 'Swap'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={reorderMode === mode}
                className={`mini-toggle ${reorderMode === mode ? 'active' : ''}`}
                data-testid={`tileset-reorder-${mode}`}
                title={
                  mode === 'move'
                    ? 'Drag tile(s) to move and shift in-between tiles'
                    : 'Drag tile onto target slot to swap positions'
                }
                onClick={() => setReorderMode(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div
        ref={gridRef}
        className={`tileset-grid ${tileDragState !== null ? 'reordering' : ''}`}
        data-testid="tileset-grid"
        data-arrangement={arrangement}
        data-columns={resolvedCols}
        data-reordering={tileDragState !== null ? 'true' : 'false'}
        data-reorder-mode={reorderMode}
        style={{ gridTemplateColumns: `repeat(${resolvedCols}, minmax(0, 1fr))` }}
      >
        {gridCells.length === 0 ? (
          <p className="panel-note">No non-empty tiles on canvas yet. Draw on tilemap or click + Empty.</p>
        ) : (
          gridCells.map((cell) => {
            if (cell.kind === 'gap') {
              const isGapDropTarget =
                tileDragState !== null &&
                tileDragState.hoverSlot === cell.slotIndex &&
                tileDragState.startSlot !== cell.slotIndex
              return (
                <button
                  key={`gap-${cell.slotIndex}`}
                  type="button"
                  className={`tile-gap-slot ${isGapDropTarget ? `tile-drop-target tile-drop-${reorderMode}` : ''}`}
                  data-testid={`tileset-gap-${cell.slotIndex}`}
                  data-tileset-slot={cell.slotIndex}
                  data-drop-target={isGapDropTarget ? 'true' : undefined}
                  title="Empty alignment gap (click to remove or drop tile here)"
                  aria-label={`Remove empty gap at slot ${cell.slotIndex + 1}`}
                  onClick={() => onRemoveGap?.(cell.slotIndex)}
                >
                  ×
                </button>
              )
            }
            const tile = cell.tile
            const tIdx = cell.tileIndex
            const isSelected =
              selectedIdSet.size > 0
                ? selectedIdSet.has(tile.id)
                : tile.signature === activeSig
            const selOrder = selectedIdSet.size > 1 ? selectedTileIds.indexOf(tile.id) : -1
            const isDraggingSource =
              tileDragState !== null &&
              (tileDragState.startSlot === cell.slotIndex ||
                (reorderMode === 'move' &&
                  selectedIdSet.size > 1 &&
                  selectedIdSet.has(tileDragState.draggingTileId) &&
                  selectedIdSet.has(tile.id)))
            const isDropTarget =
              tileDragState !== null &&
              tileDragState.hoverSlot === cell.slotIndex &&
              !isDraggingSource
            return (
              <button
                key={tile.id}
                type="button"
                data-testid={`tileset-tile-${tIdx}`}
                data-tileset-slot={cell.slotIndex}
                data-selected={isSelected ? 'true' : 'false'}
                data-drop-target={isDropTarget ? 'true' : undefined}
                className={`tile-swatch ${isSelected ? 'active' : ''} ${isDraggingSource ? 'tile-dragging' : ''} ${isDropTarget ? `tile-drop-target tile-drop-${reorderMode}` : ''}`}
                title={
                  selOrder >= 0
                    ? `Tile #${formatDisplayIndex(tIdx, indicesStartAtZero)} (${tile.firstGridX}, ${tile.firstGridY}) · Selected #${selOrder + 1}`
                    : `Tile #${formatDisplayIndex(tIdx, indicesStartAtZero)} (${tile.firstGridX}, ${tile.firstGridY})`
                }
                draggable={false}
                onDragStart={(e) => e.preventDefault()}
                onPointerDown={(e) => handleTilePointerDown(e, cell.slotIndex, tile.id)}
                onClick={(e) => {
                  if (suppressTileClickRef.current) {
                    suppressTileClickRef.current = false
                    return
                  }
                  if (onSelectTiles && (multiPick || e.shiftKey || e.metaKey || e.ctrlKey)) {
                    const validIds = new Set(tiles.map((t) => t.id))
                    const rawBaseIds =
                      selectedTileIds.length > 0
                        ? selectedTileIds.filter((id) => validIds.has(id))
                        : activeTile !== null && validIds.has(activeTile.id)
                          ? [activeTile.id]
                          : []
                    const baseSet = new Set(rawBaseIds)
                    const next = baseSet.has(tile.id)
                      ? rawBaseIds.filter((id) => id !== tile.id)
                      : [...rawBaseIds, tile.id]
                    const finalIds = next.length > 0 ? next : [tile.id]
                    onSelectTiles(finalIds)
                    if (finalIds.length > 1 && placementMode === 'single') {
                      onChangePlacementMode?.('order')
                    }
                    if (!finalIds.includes(activeTile?.id ?? '')) {
                      const fallbackTile = tiles.find((t) => t.id === finalIds[0]) ?? tile
                      onSelectTile(fallbackTile)
                    } else if (activeTile === null) {
                      onSelectTile(tile)
                    }
                  } else {
                    onSelectTiles?.([tile.id])
                    onSelectTile(tile)
                  }
                }}
              >
                <TilePreviewThumb tile={tile} paletteColors={document.palette.colors} />
                <span className="tile-index-badge tabular">
                  {selOrder >= 0
                    ? `${selOrder + 1}`
                    : `#${formatDisplayIndex(tIdx, indicesStartAtZero)}`}
                </span>
              </button>
            )
          })
        )}
      </div>

      <div className="tileset-options">
        <div className="tileset-size-row">
          <span>Grid</span>
          <input
            type="number"
            min={1}
            max={256}
            aria-label="Tileset width"
            value={dimWidthDraft}
            onChange={(e) => setDimWidthDraft(e.target.value)}
            onBlur={() => commitTileDimensions(dimWidthDraft, dimHeightDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTileDimensions(dimWidthDraft, dimHeightDraft)
            }}
          />
          <span className="tileset-size-sep">×</span>
          <input
            type="number"
            min={1}
            max={256}
            aria-label="Tileset height"
            value={dimHeightDraft}
            onChange={(e) => setDimHeightDraft(e.target.value)}
            onBlur={() => commitTileDimensions(dimWidthDraft, dimHeightDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTileDimensions(dimWidthDraft, dimHeightDraft)
            }}
          />
          <div className="tileset-size-presets">
            {[8, 16, 32].map((sz) => (
              <button
                key={sz}
                type="button"
                className={config.tileWidth === sz && config.tileHeight === sz ? 'active' : ''}
                title={`Set ${sz}×${sz} tiles`}
                onClick={() => onUpdateConfig({ ...config, tileWidth: sz, tileHeight: sz })}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            checked={autoNewTiles}
            onChange={(e) => onToggleAutoNewTiles(e.target.checked)}
          />
          <span>Auto detect tiles</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={config.syncMatchingTiles}
            onChange={(e) =>
              onUpdateConfig({ ...config, syncMatchingTiles: e.target.checked })
            }
          />
          <span>Sync matching instances</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={config.wrapEdges}
            onChange={(e) =>
              onUpdateConfig({ ...config, wrapEdges: e.target.checked })
            }
          />
          <span>Wrap strokes at tile edges</span>
        </label>
      </div>

      <div className="tileset-actions">
        <button type="button" data-testid="tileset-add-empty" onClick={onAddEmptyTile}>
          + Empty
        </button>
        <button
          type="button"
          data-testid="tileset-duplicate"
          disabled={activeTile === null}
          onClick={onDuplicateActiveTile}
        >
          Duplicate
        </button>
        <button type="button" data-testid="tileset-dedupe" onClick={onRemoveDuplicateTiles}>
          Dedupe
        </button>
        <button type="button" data-testid="tileset-clean-empty" onClick={onRemoveEmptyTiles}>
          Clean Empty
        </button>
        {onImportTileset ? (
          <>
            <input
              ref={importInputRef}
              type="file"
              accept="image/*"
              className="hidden-input"
              aria-label="Import tileset PNG"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onImportTileset(file)
                e.target.value = ''
              }}
            />
            <button
              type="button"
              data-testid="tileset-import"
              onClick={() => importInputRef.current?.click()}
            >
              Import PNG
            </button>
          </>
        ) : null}
        <button type="button" className="accent" onClick={onExportTileset}>
          Export PNG
        </button>
      </div>
    </section>
  )
}
