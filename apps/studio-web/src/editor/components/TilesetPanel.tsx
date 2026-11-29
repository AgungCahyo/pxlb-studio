import { useEffect, useMemo, useRef, useState } from 'react'
import type { ProjectDocument, TilemapLayerConfig } from '@pxlb/document'
import { Icon } from '../icons'
import { type ExtractedTile, type TilePlacementMode } from '../tileset'
import { formatDisplayIndex } from '../config/workspaceDefaults'
import { hexToRgb } from '../model'

export type TileToolMode = 'pixel' | 'tile-brush' | 'tile-eraser' | 'tile-eyedropper' | 'tile-bucket'

interface TilesetPanelProps {
  readonly open: boolean
  readonly tiles: readonly ExtractedTile[]
  readonly activeTile: ExtractedTile | null
  readonly selectedTileIds?: readonly string[]
  readonly placementMode?: TilePlacementMode
  readonly tileToolMode: TileToolMode
  readonly autoNewTiles: boolean
  readonly indicesStartAtZero?: boolean
  readonly config: TilemapLayerConfig
  readonly document: ProjectDocument
  readonly onSelectTileTool: (mode: TileToolMode) => void
  readonly onSelectTile: (tile: ExtractedTile) => void
  readonly onSelectTiles?: (tileIds: readonly string[]) => void
  readonly onChangePlacementMode?: (mode: TilePlacementMode) => void
  readonly onReorderTile?: (tileId: string, delta: -1 | 1) => void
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

  return <img src={dataUrl} alt={tile.id} className="tile-thumb-img" />
}

export function TilesetPanel({
  open,
  tiles,
  activeTile,
  selectedTileIds = [],
  placementMode = 'single',
  tileToolMode,
  autoNewTiles,
  indicesStartAtZero = false,
  config,
  document,
  onSelectTileTool,
  onSelectTile,
  onSelectTiles,
  onChangePlacementMode,
  onReorderTile,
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
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const [dimWidthDraft, setDimWidthDraft] = useState(String(config.tileWidth))
  const [dimHeightDraft, setDimHeightDraft] = useState(String(config.tileHeight))
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
  const importInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setDimWidthDraft(String(config.tileWidth))
    setDimHeightDraft(String(config.tileHeight))
  }, [config.tileWidth, config.tileHeight])

  if (!open) return null

  const activeSig = activeTile ? activeTile.signature : ''
  const selectedIdSet = new Set(selectedTileIds)
  const activeIdx = activeTile ? tiles.findIndex((t) => t.id === activeTile.id) : -1

  function commitTileDimensions(nextWStr: string, nextHStr: string) {
    const parsedW = Math.max(1, Math.min(256, Math.round(Number(nextWStr) || config.tileWidth)))
    const parsedH = Math.max(1, Math.min(256, Math.round(Number(nextHStr) || config.tileHeight)))
    setDimWidthDraft(String(parsedW))
    setDimHeightDraft(String(parsedH))
    if (parsedW !== config.tileWidth || parsedH !== config.tileHeight) {
      onUpdateConfig({ ...config, tileWidth: parsedW, tileHeight: parsedH })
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
          {onReorderTile && activeTile ? (
            <div className="head-actions">
              <button
                type="button"
                className="mini-button"
                aria-label="Move tile earlier"
                disabled={activeIdx <= 0}
                onClick={() => onReorderTile(activeTile.id, -1)}
              >
                <Icon name="left" />
              </button>
              <button
                type="button"
                className="mini-button"
                aria-label="Move tile later"
                disabled={activeIdx < 0 || activeIdx >= tiles.length - 1}
                onClick={() => onReorderTile(activeTile.id, 1)}
              >
                <Icon name="right" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="tileset-grid">
        {tiles.length === 0 ? (
          <p className="panel-note">No non-empty tiles on canvas yet. Draw on tilemap or click + Empty.</p>
        ) : (
          tiles.map((tile, tIdx) => {
            const isSelected =
              selectedIdSet.size > 0
                ? selectedIdSet.has(tile.id)
                : tile.signature === activeSig
            const selOrder = selectedIdSet.size > 1 ? selectedTileIds.indexOf(tile.id) : -1
            return (
              <button
                key={tile.id}
                type="button"
                data-testid={`tileset-tile-${tIdx}`}
                data-selected={isSelected ? 'true' : 'false'}
                className={`tile-swatch ${isSelected ? 'active' : ''}`}
                title={
                  selOrder >= 0
                    ? `Tile #${formatDisplayIndex(tIdx, indicesStartAtZero)} (${tile.firstGridX}, ${tile.firstGridY}) · Selected #${selOrder + 1}`
                    : `Tile #${formatDisplayIndex(tIdx, indicesStartAtZero)} (${tile.firstGridX}, ${tile.firstGridY})`
                }
                onClick={(e) => {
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
