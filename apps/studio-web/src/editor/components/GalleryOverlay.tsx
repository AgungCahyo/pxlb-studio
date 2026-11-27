import { useState } from 'react'
import { Icon } from '../icons'
import { extractDroppedImageFiles } from '../imageDrop'
import { PALETTE_PRESETS } from '../model'
import type { SavedProjectEntry } from '../persistence'

interface GalleryOverlayProps {
  readonly open: boolean
  readonly entries: readonly SavedProjectEntry[]
  readonly activeDocumentId: string
  readonly onClose: () => void
  readonly onOpenProject: (entry: SavedProjectEntry) => void
  readonly onDeleteProject: (id: string) => void
  readonly onCreateNew: (title: string, width: number, height: number, paletteKey: string) => void
  readonly onDropImageFile?: (file: File) => void
}

const SIZE_PRESETS = [
  [16, 16],
  [32, 32],
  [64, 64],
  [128, 128],
] as const

export function GalleryOverlay({
  open,
  entries,
  activeDocumentId,
  onClose,
  onOpenProject,
  onDeleteProject,
  onCreateNew,
  onDropImageFile,
}: GalleryOverlayProps) {
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('Untitled')
  const [width, setWidth] = useState('32')
  const [height, setHeight] = useState('32')
  const [paletteKey, setPaletteKey] = useState('Studio Default')
  const [dropActive, setDropActive] = useState(false)

  if (!open) return null

  const filtered = entries.filter((entry) =>
    entry.title.toLowerCase().includes(search.trim().toLowerCase()),
  )

  return (
    <div
      className="gallery-backdrop"
      role="dialog"
      aria-label="Pixquare Gallery"
      data-testid="gallery-overlay"
      onPointerDown={(e) => e.stopPropagation()}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDropActive(true)
        }
      }}
      onDragLeave={() => setDropActive(false)}
      onDrop={(e) => {
        const files = extractDroppedImageFiles(e.dataTransfer)
        setDropActive(false)
        if (files.length > 0 && onDropImageFile !== undefined) {
          e.preventDefault()
          e.stopPropagation()
          for (const file of files) {
            onDropImageFile(file)
          }
        }
      }}
    >
      <div className={`gallery-window ${dropActive ? 'drop-target-active' : ''}`}>
        <header className="gallery-header">
          <div className="gallery-title-row">
            <button type="button" className="button" onClick={onClose}>
              <Icon name="back" />
              <span>Canvas</span>
            </button>
            <h2>Gallery</h2>
          </div>
          <div className="gallery-controls">
            <input
              type="search"
              placeholder="Search artworks..."
              aria-label="Search artworks"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              className={`button ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
            >
              {viewMode === 'grid' ? 'Grid' : 'List'}
            </button>
            <button
              type="button"
              className="button button-accent"
              onClick={() => setCreating((v) => !v)}
            >
              <Icon name="plus" />
              <span>Artwork</span>
            </button>
          </div>
        </header>

        {creating ? (
          <div className="gallery-new-form">
            <label>
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              Width
              <input
                inputMode="numeric"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            </label>
            <label>
              Height
              <input
                inputMode="numeric"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </label>
            <label>
              Palette
              <select value={paletteKey} onChange={(e) => setPaletteKey(e.target.value)}>
                {Object.keys(PALETTE_PRESETS).map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>
            <div className="preset-chips">
              {SIZE_PRESETS.map(([pw, ph]) => (
                <button
                  key={`${pw}x${ph}`}
                  type="button"
                  onClick={() => {
                    setWidth(String(pw))
                    setHeight(String(ph))
                  }}
                >
                  {pw}×{ph}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="button button-accent"
              onClick={() => {
                const w = Number(width)
                const h = Number(height)
                if (!Number.isInteger(w) || !Number.isInteger(h) || w < 8 || h < 8 || w > 512 || h > 512) {
                  return
                }
                onCreateNew(title.trim() || 'Untitled', w, h, paletteKey)
                setCreating(false)
              }}
            >
              Create Artwork
            </button>
          </div>
        ) : null}

        <div className={`gallery-items ${viewMode}`}>
          {filtered.length === 0 ? (
            <div className="gallery-empty">
              <p>No saved artworks yet.</p>
              <p className="panel-note">
                Use Save in the top-left cluster or enable Auto-save in Settings to keep projects in your Gallery.
              </p>
            </div>
          ) : (
            filtered.map((entry) => (
              <article
                key={entry.id}
                className={`gallery-card ${entry.id === activeDocumentId ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="gallery-thumb-btn"
                  onClick={() => onOpenProject(entry)}
                >
                  {entry.thumbnailUrl !== null ? (
                    <img src={entry.thumbnailUrl} alt={entry.title} />
                  ) : (
                    <span>{entry.width}×{entry.height}</span>
                  )}
                </button>
                <div className="gallery-card-meta">
                  <strong>{entry.title}</strong>
                  <span className="tabular">
                    {entry.width}×{entry.height} · {entry.layerCount}L · {entry.frameCount}F
                  </span>
                </div>
                <div className="gallery-card-actions">
                  <button type="button" onClick={() => onOpenProject(entry)}>
                    Open
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${entry.title}`}
                    onClick={() => onDeleteProject(entry.id)}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
