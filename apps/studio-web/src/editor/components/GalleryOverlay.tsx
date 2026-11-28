import type { PixelColorMode } from '@pxlb/document'
import { useRef, useState } from 'react'
import { Icon } from '../icons'
import { extractDroppedImageFiles } from '../imageDrop'
import { PALETTE_PRESETS } from '../model'
import type { SavedProjectEntry } from '../persistence'

export type GallerySortKey = 'updated' | 'created' | 'name' | 'size'

interface GalleryOverlayProps {
  readonly open: boolean
  readonly entries: readonly SavedProjectEntry[]
  readonly trashEntries?: readonly SavedProjectEntry[]
  readonly activeDocumentId: string
  readonly onClose: () => void
  readonly onOpenProject: (entry: SavedProjectEntry) => void
  readonly onDeleteProject: (id: string) => void
  readonly onDuplicateProject?: (id: string) => void
  readonly onRenameProject?: (id: string, title: string) => void
  readonly onRestoreTrash?: (id: string) => void
  readonly onPermanentDeleteTrash?: (id: string) => void
  readonly onEmptyTrash?: () => void
  readonly onCreateNew: (title: string, width: number, height: number, paletteKey: string, colorMode?: PixelColorMode) => void
  readonly onOpenProjectFile?: (file: File) => void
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
  trashEntries = [],
  activeDocumentId,
  onClose,
  onOpenProject,
  onDeleteProject,
  onDuplicateProject,
  onRenameProject,
  onRestoreTrash,
  onPermanentDeleteTrash,
  onEmptyTrash,
  onCreateNew,
  onOpenProjectFile,
  onDropImageFile,
}: GalleryOverlayProps) {
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<GallerySortKey>('updated')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [showTrash, setShowTrash] = useState(false)
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('Untitled')
  const [width, setWidth] = useState('32')
  const [height, setHeight] = useState('32')
  const [paletteKey, setPaletteKey] = useState('Studio Default')
  const [colorMode, setColorMode] = useState<PixelColorMode>('indexed8')
  const [dropActive, setDropActive] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const openFileRef = useRef<HTMLInputElement | null>(null)

  if (!open) return null

  const sourceList = showTrash ? trashEntries : entries
  const filtered = sourceList
    .filter((entry) => entry.title.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title)
      if (sortBy === 'size') return b.width * b.height - a.width * a.height
      if (sortBy === 'created') return (b.createdAt ?? b.updatedAt).localeCompare(a.createdAt ?? a.updatedAt)
      return b.updatedAt.localeCompare(a.updatedAt)
    })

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
            <h2>{showTrash ? 'Recently Deleted' : 'Gallery'}</h2>
          </div>
          <div className="gallery-controls">
            <input
              type="search"
              placeholder="Search artworks..."
              aria-label="Search artworks"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Sort artworks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as GallerySortKey)}
            >
              <option value="updated">Updated</option>
              <option value="created">Created</option>
              <option value="name">Name</option>
              <option value="size">Canvas Size</option>
            </select>
            <button
              type="button"
              className={`button ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
            >
              {viewMode === 'grid' ? 'Grid' : 'List'}
            </button>
            <button
              type="button"
              className={`button ${showTrash ? 'active' : ''}`}
              onClick={() => setShowTrash((v) => !v)}
            >
              <Icon name="trash" />
              <span>Trash ({trashEntries.length})</span>
            </button>
            {showTrash && trashEntries.length > 0 && onEmptyTrash ? (
              <button type="button" className="button danger-btn" onClick={onEmptyTrash}>
                Empty Trash
              </button>
            ) : null}
            {!showTrash && onOpenProjectFile ? (
              <>
                <button
                  type="button"
                  className="button"
                  data-testid="gallery-open-file"
                  onClick={() => openFileRef.current?.click()}
                >
                  Open .px/.ase/.psd
                </button>
                <input
                  ref={openFileRef}
                  className="hidden-input"
                  type="file"
                  accept=".px,.pxlb,.json,.pxlb.json,.ase,.aseprite,.psd"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) onOpenProjectFile(file)
                    e.target.value = ''
                  }}
                />
              </>
            ) : null}
            {!showTrash ? (
              <button
                type="button"
                className="button button-accent"
                onClick={() => setCreating((v) => !v)}
              >
                <Icon name="plus" />
                <span>Artwork</span>
              </button>
            ) : null}
          </div>
        </header>

        {creating && !showTrash ? (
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
            <label>
              Color Mode
              <select
                aria-label="Artwork color mode"
                data-testid="gallery-color-mode"
                value={colorMode}
                onChange={(e) => setColorMode(e.target.value as PixelColorMode)}
              >
                <option value="indexed8">Indexed (256 palette)</option>
                <option value="rgba8">RGBA (Full 32-bit + Alpha)</option>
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
                onCreateNew(title.trim() || 'Untitled', w, h, paletteKey, colorMode)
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
              <p>{showTrash ? 'Trash is empty.' : 'No saved artworks yet.'}</p>
              <p className="panel-note">
                {showTrash
                  ? 'Deleted artworks stay here so you can restore them later.'
                  : 'Use Save in the top-left cluster or enable Auto-save in Settings to keep projects in your Gallery.'}
              </p>
            </div>
          ) : (
            filtered.map((entry) => (
              <article
                key={entry.id}
                className={`gallery-card ${!showTrash && entry.id === activeDocumentId ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="gallery-thumb-btn"
                  onClick={() => {
                    if (!showTrash) onOpenProject(entry)
                  }}
                >
                  {entry.thumbnailUrl !== null ? (
                    <img src={entry.thumbnailUrl} alt={entry.title} />
                  ) : (
                    <span>{entry.width}×{entry.height}</span>
                  )}
                </button>
                <div className="gallery-card-meta">
                  {renamingId === entry.id ? (
                    <input
                      type="text"
                      value={renameDraft}
                      autoFocus
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && onRenameProject) {
                          onRenameProject(entry.id, renameDraft)
                          setRenamingId(null)
                        } else if (e.key === 'Escape') {
                          setRenamingId(null)
                        }
                      }}
                      onBlur={() => {
                        if (onRenameProject && renameDraft.trim()) {
                          onRenameProject(entry.id, renameDraft)
                        }
                        setRenamingId(null)
                      }}
                    />
                  ) : (
                    <strong>{entry.title}</strong>
                  )}
                  <span className="tabular">
                    {entry.width}×{entry.height} · {entry.layerCount}L · {entry.frameCount}F
                  </span>
                </div>
                <div className="gallery-card-actions">
                  {showTrash ? (
                    <>
                      {onRestoreTrash ? (
                        <button type="button" onClick={() => onRestoreTrash(entry.id)}>
                          <Icon name="restore" /> Restore
                        </button>
                      ) : null}
                      {onPermanentDeleteTrash ? (
                        <button
                          type="button"
                          aria-label={`Delete ${entry.title} forever`}
                          onClick={() => onPermanentDeleteTrash(entry.id)}
                        >
                          <Icon name="trash" />
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => onOpenProject(entry)}>
                        Open
                      </button>
                      {onDuplicateProject ? (
                        <button
                          type="button"
                          title="Duplicate artwork"
                          aria-label={`Duplicate ${entry.title}`}
                          onClick={() => onDuplicateProject(entry.id)}
                        >
                          <Icon name="duplicate" />
                        </button>
                      ) : null}
                      {onRenameProject ? (
                        <button
                          type="button"
                          title="Rename artwork"
                          aria-label={`Rename ${entry.title}`}
                          onClick={() => {
                            setRenamingId(entry.id)
                            setRenameDraft(entry.title)
                          }}
                        >
                          <Icon name="edit" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        aria-label={`Delete ${entry.title}`}
                        onClick={() => onDeleteProject(entry.id)}
                      >
                        <Icon name="trash" />
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
