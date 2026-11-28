import { useMemo, useState } from 'react'
import type { ProjectDocument, TilemapLayerConfig } from '@pxlb/document'
import { Icon } from '../icons'
import { computeTileSignature, type ExtractedTile, type TilePlacementMode } from '../tileset'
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
  onExportTileset,
  onClose,
}: TilesetPanelProps) {
  const [multiPick, setMultiPick] = useState(false)

  if (!open) return null

  const activeSig = activeTile ? activeTile.signature : ''
  const selectedIdSet = new Set(selectedTileIds)
  const activeIdx = activeTile ? tiles.findIndex((t) => t.id === activeTile.id) : -1

  return (
    <section
      className="tileset-window bevel-panel"
      data-testid="tileset-panel"
      aria-label="Tileset inspector"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="dock-head">
        <Icon name="tiles" />
        <span>Tileset ({config.tileWidth}×{config.tileHeight})</span>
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
            className={`mini-toggle ${multiPick ? 'active' : ''}`}
            title="Select multiple tiles for Random / In-Order brush placement"
            onClick={() => setMultiPick((v) => !v)}
          >
            Multi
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
            return (
              <button
                key={tile.id}
                type="button"
                data-testid={`tileset-tile-${tIdx}`}
                className={`tile-swatch ${isSelected ? 'active' : ''}`}
                title={`Tile #${tIdx + 1} (${tile.firstGridX}, ${tile.firstGridY})`}
                onClick={(e) => {
                  if (onSelectTiles && (multiPick || e.shiftKey || e.metaKey || e.ctrlKey)) {
                    const next = selectedIdSet.has(tile.id)
                      ? selectedTileIds.filter((id) => id !== tile.id)
                      : [...selectedTileIds, tile.id]
                    onSelectTiles(next.length > 0 ? next : [tile.id])
                  }
                  onSelectTile(tile)
                }}
              >
                <TilePreviewThumb tile={tile} paletteColors={document.palette.colors} />
              </button>
            )
          })
        )}
      </div>

      <div className="tileset-options">
        <div className="tileset-size-row">
          <span>Grid</span>
          <select
            aria-label="Tileset width"
            value={config.tileWidth}
            onChange={(e) => onUpdateConfig({ ...config, tileWidth: Number(e.target.value) })}
          >
            {[4, 8, 12, 16, 32].map((v) => (
              <option key={v} value={v}>
                {v}w
              </option>
            ))}
          </select>
          <select
            aria-label="Tileset height"
            value={config.tileHeight}
            onChange={(e) => onUpdateConfig({ ...config, tileHeight: Number(e.target.value) })}
          >
            {[4, 8, 12, 16, 32].map((v) => (
              <option key={v} value={v}>
                {v}h
              </option>
            ))}
          </select>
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
        <button type="button" className="accent" onClick={onExportTileset}>
          Export PNG
        </button>
      </div>
    </section>
  )
}
