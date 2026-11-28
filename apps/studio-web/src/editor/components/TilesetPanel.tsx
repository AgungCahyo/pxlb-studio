import { useMemo } from 'react'
import type { ProjectDocument, TilemapLayerConfig } from '@pxlb/document'
import { Icon } from '../icons'
import { computeTileSignature, type ExtractedTile } from '../tileset'
import { hexToRgb } from '../model'

export type TileToolMode = 'pixel' | 'tile-brush' | 'tile-eraser' | 'tile-eyedropper' | 'tile-bucket'

interface TilesetPanelProps {
  readonly open: boolean
  readonly tiles: readonly ExtractedTile[]
  readonly activeTile: ExtractedTile | null
  readonly tileToolMode: TileToolMode
  readonly autoNewTiles: boolean
  readonly config: TilemapLayerConfig
  readonly document: ProjectDocument
  readonly onSelectTileTool: (mode: TileToolMode) => void
  readonly onSelectTile: (tile: ExtractedTile) => void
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
    ctx.putImageData(img, 0, 0)
    return canvas.toDataURL('image/png')
  }, [tile, paletteColors])

  return <img src={dataUrl} alt={tile.id} className="tile-thumb-img" />
}

export function TilesetPanel({
  open,
  tiles,
  activeTile,
  tileToolMode,
  autoNewTiles,
  config,
  document,
  onSelectTileTool,
  onSelectTile,
  onToggleAutoNewTiles,
  onUpdateConfig,
  onAddEmptyTile,
  onDuplicateActiveTile,
  onRemoveEmptyTiles,
  onRemoveDuplicateTiles,
  onExportTileset,
  onClose,
}: TilesetPanelProps) {
  if (!open) return null

  const activeSig = activeTile ? computeTileSignature(activeTile.indices) : ''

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
            title={title}
            aria-label={title}
            onClick={() => onSelectTileTool(mode)}
          >
            <Icon name={icon} />
          </button>
        ))}
      </div>

      <div className="tileset-grid">
        {tiles.length === 0 ? (
          <p className="panel-note">No non-empty tiles on canvas yet. Draw on tilemap or click + Empty.</p>
        ) : (
          tiles.map((tile) => {
            const isSelected = computeTileSignature(tile.indices) === activeSig
            return (
              <button
                key={tile.id}
                type="button"
                className={`tile-swatch ${isSelected ? 'active' : ''}`}
                title={`Tile (${tile.firstGridX}, ${tile.firstGridY})`}
                onClick={() => onSelectTile(tile)}
              >
                <TilePreviewThumb tile={tile} paletteColors={document.palette.colors} />
              </button>
            )
          })
        )}
      </div>

      <div className="tileset-options">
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
        <button type="button" onClick={onAddEmptyTile}>
          + Empty
        </button>
        <button type="button" disabled={activeTile === null} onClick={onDuplicateActiveTile}>
          Duplicate
        </button>
        <button type="button" onClick={onRemoveDuplicateTiles}>
          Dedupe
        </button>
        <button type="button" onClick={onRemoveEmptyTiles}>
          Clean Empty
        </button>
        <button type="button" className="accent" onClick={onExportTileset}>
          Export PNG
        </button>
      </div>
    </section>
  )
}
