import type { PixelColorMode } from '@pxlb/document'
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Icon } from '../icons'
import { StudioModal } from './StudioModal'
import { usePopoverDismiss } from './usePopoverDismiss'
import { StudioContextMenu } from '../contextMenu/StudioContextMenu'
import {
  buildGalleryBackgroundContextMenu,
  buildGalleryCardContextMenu,
  buildGalleryFolderContextMenu,
} from '../contextMenu/contextMenuProviders'
import {
  getKeyboardContextAnchor,
  isContextMenuKeyEvent,
  isEditableContextTarget,
  type ContextMenuAnchor,
  type ContextMenuRequest,
} from '../contextMenu/contextMenuTypes'
import { useContextMenuLongPress } from '../contextMenu/useContextMenuLongPress'
import { extractDroppedImageFiles } from '../imageDrop'
import { PALETTE_PRESETS } from '../model'
import { CANVAS_MIN_EDGE, canvasLimitMessage, canvasSizeWithinLimit, currentMaxCanvasEdge } from '../canvasLimits'
import { evaluateNumericDraft } from '../input/numericDraft'
import {
  countGalleryFolderItems,
  isGalleryFolderDescendant,
  resolveGalleryBreadcrumbs,
  type GalleryFolder,
  type SavedProjectEntry,
} from '../persistence'
import type { ArtworkBackupSummary } from '../backups'
import { useStudioLocale, useStudioText } from '../localeContext'
import { formatProjectTimestamp } from './pages/portalCopy'
import {
  EMPTY_TIMELAPSE_STATS,
  formatTimelapseBytes,
  type TimelapseStorageStats,
} from '../timelapseStorage'
import type {
  DriveConnectionState,
  ProjectSyncMetadata,
  StorageLocationMode,
  SyncStatusState,
} from '../storage/storageContracts'
import { parseDriveConnectionReason } from '../integrations/driveRuntime'

export type GallerySortKey = 'updated' | 'created' | 'name' | 'size'

interface GalleryOverlayProps {
  readonly open: boolean
  readonly embedded?: boolean
  readonly hasActiveCanvas?: boolean
  readonly entries: readonly SavedProjectEntry[]
  readonly trashEntries?: readonly SavedProjectEntry[]
  readonly folders?: readonly GalleryFolder[]
  readonly currentFolderId?: string | null
  readonly activeDocumentId: string
  readonly onClose: () => void
  readonly onChangeFolder?: (folderId: string | null) => void
  readonly onCreateFolder?: (name: string, parentId?: string | null) => void
  readonly onRenameFolder?: (folderId: string, nextName: string) => void
  readonly onDeleteFolder?: (folderId: string) => void
  readonly onMoveProjectToFolder?: (projectId: string, targetFolderId: string | null) => void
  readonly onMoveFolder?: (folderId: string, targetParentId: string | null) => void
  readonly onOpenProject: (entry: SavedProjectEntry) => void
  readonly onDeleteProject: (id: string) => void
  readonly onDuplicateProject?: (id: string) => void
  readonly onRenameProject?: (id: string, title: string) => void
  readonly onRestoreTrash?: (id: string) => void
  readonly onPermanentDeleteTrash?: (id: string) => void
  readonly onEmptyTrash?: () => void
  readonly onCreateNew: (
    title: string,
    width: number,
    height: number,
    paletteKey: string,
    colorMode?: PixelColorMode,
  ) => void
  readonly onOpenProjectFile?: (file: File) => void
  readonly onDropImageFile?: (file: File) => void
  readonly artworkBackups?: readonly ArtworkBackupSummary[]
  readonly onRestoreBackup?: (projectId: string, backupId: string) => void
  readonly timelapseStats?: TimelapseStorageStats
  readonly onClearTimelapseStorage?: () => void
  readonly onClearProjectTimelapse?: (projectId: string) => void
  readonly storageLocation?: StorageLocationMode
  readonly onChangeStorageLocation?: (next: StorageLocationMode) => void
  readonly driveConnectionState?: DriveConnectionState
  readonly driveConnectionReason?: string | null
  readonly driveNeedsAuth?: boolean
  readonly driveUserEmail?: string | null
  readonly driveSyncStatus?: SyncStatusState
  readonly driveSigningIn?: boolean
  readonly syncMetaByProject?: Readonly<Record<string, ProjectSyncMetadata>>
  readonly cloudConflictProjectId?: string | null
  readonly onSignInDrive?: () => void
  readonly onReconnectDrive?: () => void
  readonly onSwitchDriveAccount?: () => void
  readonly onSignOutDrive?: () => void
  readonly onSyncDriveNow?: () => void
}

interface GalleryDragSession {
  readonly pointerId: number
  readonly kind: 'project' | 'folder'
  readonly id: string
  readonly label: string
  readonly sourceFolderId: string | null
  readonly startX: number
  readonly startY: number
  active: boolean
  hoverTargetId: string | null | undefined
}

interface GalleryDragVisualState {
  readonly kind: 'project' | 'folder'
  readonly id: string
  readonly label: string
  readonly clientX: number
  readonly clientY: number
  readonly hoverTargetKey: string | null
}

const SIZE_PRESETS = [
  [16, 16],
  [32, 32],
  [64, 64],
  [128, 128],
] as const

export function GalleryOverlay({
  open,
  embedded = false,
  hasActiveCanvas = true,
  entries,
  trashEntries = [],
  folders = [],
  currentFolderId,
  activeDocumentId,
  onClose,
  onChangeFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveProjectToFolder,
  onMoveFolder,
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
  artworkBackups = [],
  onRestoreBackup,
  timelapseStats = EMPTY_TIMELAPSE_STATS,
  onClearTimelapseStorage,
  onClearProjectTimelapse,
  storageLocation = 'device',
  onChangeStorageLocation,
  driveConnectionState,
  driveConnectionReason = null,
  driveNeedsAuth = false,
  driveUserEmail = null,
  driveSyncStatus = { state: 'idle', pendingCount: 0 },
  driveSigningIn = false,
  syncMetaByProject = {},
  cloudConflictProjectId = null,
  onSignInDrive,
  onReconnectDrive,
  onSwitchDriveAccount,
  onSignOutDrive,
  onSyncDriveNow,
}: GalleryOverlayProps) {
  const t = useStudioText()
  const locale = useStudioLocale()
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<GallerySortKey>('updated')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [showTrash, setShowTrash] = useState(false)
  const [creating, setCreating] = useState(false)
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [folderNameDraft, setFolderNameDraft] = useState('')
  const [localFolderId, setLocalFolderId] = useState<string | null>(null)
  const [title, setTitle] = useState('Untitled')
  const [width, setWidth] = useState('32')
  const [height, setHeight] = useState('32')
  const [paletteKey, setPaletteKey] = useState('Studio Default')
  const [colorMode, setColorMode] = useState<PixelColorMode>('indexed8')
  const [dropActive, setDropActive] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [infoProjectId, setInfoProjectId] = useState<string | null>(null)
  const [canvasError, setCanvasError] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null)
  const [renameFolderDraft, setRenameFolderDraft] = useState('')
  const [dragVisual, setDragVisual] = useState<GalleryDragVisualState | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuRequest | null>(null)
  const { bindTouchLongPress, consumeSuppressedClick } = useContextMenuLongPress()

  const openFileRef = useRef<HTMLInputElement | null>(null)
  const galleryWindowRef = useRef<HTMLDivElement | null>(null)
  const infoPopoverRef = useRef<HTMLDivElement | null>(null)
  const dragSessionRef = useRef<GalleryDragSession | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const suppressClickRef = useRef(false)

  usePopoverDismiss({
    open: infoProjectId !== null,
    popoverRef: infoPopoverRef,
    triggerSelector: '[data-testid^="gallery-info-"]',
    onClose: () => setInfoProjectId(null),
    autoFocusContainer: true,
  })

  const requestedFolderId = currentFolderId !== undefined ? currentFolderId : localFolderId
  const resolvedFolderId =
    requestedFolderId !== null && folders.some((folder) => folder.id === requestedFolderId)
      ? requestedFolderId
      : null

  const setActiveFolder = (nextId: string | null) => {
    if (onChangeFolder !== undefined) {
      onChangeFolder(nextId)
    }
    setLocalFolderId(nextId)
  }

  const latestCallbacksRef = useRef({
    folders,
    onMoveProjectToFolder,
    onMoveFolder,
  })
  latestCallbacksRef.current = {
    folders,
    onMoveProjectToFolder,
    onMoveFolder,
  }

  useEffect(() => {
    if (!open) {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
      dragSessionRef.current = null
      setDragVisual(null)
      setDropActive(false)
      setCreatingFolder(false)
      setRenamingFolderId(null)
      setRenamingId(null)
      setContextMenu(null)
    }
  }, [open])

  useEffect(() => {
    setContextMenu(null)
  }, [showTrash])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
    }
  }, [])

  if (!open) return null

  const trimmedSearch = search.trim().toLowerCase()
  const breadcrumbs = resolveGalleryBreadcrumbs(folders, resolvedFolderId)
  const parentFolderId =
    breadcrumbs.length > 1 ? (breadcrumbs[breadcrumbs.length - 2]?.id ?? null) : null
  const folderNameById = new Map(folders.map((folder) => [folder.id, folder.name]))

  const visibleFolders = showTrash
    ? []
    : folders
        .filter((folder) => {
          if (trimmedSearch) {
            return folder.name.toLowerCase().includes(trimmedSearch)
          }
          return folder.parentId === resolvedFolderId
        })
        .sort((a, b) => {
          if (sortBy === 'name') return a.name.localeCompare(b.name)
          if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt)
          return b.updatedAt.localeCompare(a.updatedAt)
        })

  const sourceList = showTrash ? trashEntries : entries
  const filtered = sourceList
    .filter((entry) => {
      if (!entry.title.toLowerCase().includes(trimmedSearch)) return false
      if (showTrash || trimmedSearch) return true
      return (entry.folderId ?? null) === resolvedFolderId
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title)
      if (sortBy === 'size') return b.width * b.height - a.width * a.height
      if (sortBy === 'created') {
        return (b.createdAt ?? b.updatedAt).localeCompare(a.createdAt ?? a.updatedAt)
      }
      return b.updatedAt.localeCompare(a.updatedAt)
    })

  function resolveDropTargetAtPoint(
    clientX: number,
    clientY: number,
    session: GalleryDragSession,
  ): { readonly targetKey: string; readonly targetFolderId: string | null } | null {
    const win = galleryWindowRef.current
    if (win === null) return null
    const targets = win.querySelectorAll<HTMLElement>('[data-folder-drop-target]')
    for (const el of targets) {
      const rect = el.getBoundingClientRect()
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        const key = el.dataset.folderDropTarget
        if (!key) continue
        const targetFolderId = key === 'root' ? null : key
        if (session.kind === 'project') {
          if (targetFolderId === session.sourceFolderId) continue
          return { targetKey: key, targetFolderId }
        }
        const currentFolders = latestCallbacksRef.current.folders
        if (
          targetFolderId !== session.id &&
          targetFolderId !== session.sourceFolderId &&
          !isGalleryFolderDescendant(currentFolders, targetFolderId, session.id)
        ) {
          return { targetKey: key, targetFolderId }
        }
      }
    }
    return null
  }

  function startGalleryItemDrag(
    event: ReactPointerEvent<HTMLElement>,
    kind: 'project' | 'folder',
    id: string,
    label: string,
    sourceFolderId: string | null,
  ): void {
    if (showTrash) return
    if (event.button !== 0 && event.pointerType === 'mouse') return
    const targetEl = event.target instanceof Element ? event.target : null
    if (targetEl !== null) {
      if (
        targetEl.closest(
          'input, select, textarea, .gallery-card-actions, .gallery-folder-actions',
        ) !== null
      ) {
        return
      }
    }
    const canMove =
      kind === 'project' ? onMoveProjectToFolder !== undefined : onMoveFolder !== undefined
    if (!canMove) return

    suppressClickRef.current = false
    dragCleanupRef.current?.()

    dragSessionRef.current = {
      pointerId: event.pointerId,
      kind,
      id,
      label,
      sourceFolderId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      hoverTargetId: undefined,
    }

    const onWindowPointerMove = (moveEvent: PointerEvent) => {
      const st = dragSessionRef.current
      if (st === null || st.pointerId !== moveEvent.pointerId) return
      if (!st.active) {
        if (Math.hypot(moveEvent.clientX - st.startX, moveEvent.clientY - st.startY) < 8) {
          return
        }
        st.active = true
      }
      const hit = resolveDropTargetAtPoint(moveEvent.clientX, moveEvent.clientY, st)
      st.hoverTargetId = hit !== null ? hit.targetFolderId : undefined
      setDragVisual({
        kind: st.kind,
        id: st.id,
        label: st.label,
        clientX: moveEvent.clientX,
        clientY: moveEvent.clientY,
        hoverTargetKey: hit?.targetKey ?? null,
      })
    }

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointercancel', onWindowPointerCancel)
      dragCleanupRef.current = null
    }

    const onWindowPointerUp = (upEvent: PointerEvent) => {
      const st = dragSessionRef.current
      if (st !== null && st.pointerId !== upEvent.pointerId) return
      cleanupListeners()
      dragSessionRef.current = null
      setDragVisual(null)
      if (st === null || !st.active) return

      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 0)

      const hit = resolveDropTargetAtPoint(upEvent.clientX, upEvent.clientY, st)
      const destinationId = hit !== null ? hit.targetFolderId : st.hoverTargetId
      if (destinationId === undefined) return
      if (st.kind === 'project') {
        latestCallbacksRef.current.onMoveProjectToFolder?.(st.id, destinationId)
      } else {
        latestCallbacksRef.current.onMoveFolder?.(st.id, destinationId)
      }
    }

    const onWindowPointerCancel = (cancelEvent: PointerEvent) => {
      const st = dragSessionRef.current
      if (st !== null && st.pointerId !== cancelEvent.pointerId) return
      cleanupListeners()
      dragSessionRef.current = null
      setDragVisual(null)
    }

    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', onWindowPointerUp)
    window.addEventListener('pointercancel', onWindowPointerCancel)
    dragCleanupRef.current = cleanupListeners
  }

  const handleBackdropDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault()
      setDropActive(true)
    }
  }

  const handleBackdropDragLeave = () => setDropActive(false)

  const handleBackdropDrop = (e: React.DragEvent<HTMLElement>) => {
    const files = extractDroppedImageFiles(e.dataTransfer)
    setDropActive(false)
    if (files.length > 0 && onDropImageFile !== undefined) {
      e.preventDefault()
      e.stopPropagation()
      for (const file of files) {
        onDropImageFile(file)
      }
    }
  }

  const openFolderContextMenu = (
    folder: GalleryFolder,
    anchor: ContextMenuAnchor,
    returnFocusTo: HTMLElement | null,
  ) => {
    setContextMenu(
      buildGalleryFolderContextMenu({
        locale,
        anchor,
        folderName: folder.name,
        returnFocusTo,
        actions: {
          onOpen: () => setActiveFolder(folder.id),
          onRename: () => {
            if (!onRenameFolder) return
            setRenamingFolderId(folder.id)
            setRenameFolderDraft(folder.name)
          },
          onDelete: () => {
            onDeleteFolder?.(folder.id)
          },
        },
      }),
    )
  }

  const openCardContextMenu = (
    entry: SavedProjectEntry,
    anchor: ContextMenuAnchor,
    returnFocusTo: HTMLElement | null,
  ) => {
    setContextMenu(
      buildGalleryCardContextMenu({
        locale,
        anchor,
        title: entry.title,
        inTrash: showTrash,
        returnFocusTo,
        actions: {
          onOpen: showTrash ? undefined : () => onOpenProject(entry),
          onDuplicate:
            !showTrash && onDuplicateProject ? () => onDuplicateProject(entry.id) : undefined,
          onRename:
            !showTrash && onRenameProject
              ? () => {
                  setRenamingId(entry.id)
                  setRenameDraft(entry.title)
                }
              : undefined,
          onInfo: () => setInfoProjectId(entry.id),
          onRestore: showTrash && onRestoreTrash ? () => onRestoreTrash(entry.id) : undefined,
          onTrashOrDelete: () => {
            if (showTrash) {
              onPermanentDeleteTrash?.(entry.id)
            } else {
              onDeleteProject(entry.id)
            }
          },
        },
      }),
    )
  }

  const handleGalleryWindowContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (isEditableContextTarget(e.target)) return
    if (showTrash) return
    if (
      e.target instanceof Element &&
      e.target.closest('.gallery-card, .gallery-folder-card, button, a, input, select, textarea') !==
        null
    ) {
      return
    }
    e.preventDefault()
    setContextMenu(
      buildGalleryBackgroundContextMenu({
        locale,
        anchor: { clientX: e.clientX, clientY: e.clientY },
        canCreateFolder: Boolean(onCreateFolder),
        returnFocusTo: e.currentTarget,
        actions: {
          onNewArtwork: () => setCreating(true),
          onNewFolder: () => setCreatingFolder(true),
        },
      }),
    )
  }

  const galleryWindow = (
      <div
        ref={galleryWindowRef}
        className={`gallery-window ${dropActive ? 'drop-target-active' : ''}`}
        onDragOver={handleBackdropDragOver}
        onDragLeave={handleBackdropDragLeave}
        onDrop={handleBackdropDrop}
        onContextMenu={handleGalleryWindowContextMenu}
      >
        <header className="gallery-header">
          <div className="gallery-title-row">
            {!embedded || hasActiveCanvas ? (
              <button type="button" className="button" onClick={onClose}>
                <Icon name="back" />
                <span>{t('gallery.canvas')}</span>
              </button>
            ) : null}
            <h2>{showTrash ? t('gallery.trashTitle') : t('gallery.title')}</h2>
          </div>
          <div className="gallery-controls">
            <input
              type="search"
              placeholder={t('gallery.searchPlaceholder')}
              aria-label={t('gallery.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label={t('gallery.sortAria')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as GallerySortKey)}
            >
              <option value="updated">{t('gallery.sort.updated')}</option>
              <option value="created">{t('gallery.sort.created')}</option>
              <option value="name">{t('gallery.sort.name')}</option>
              <option value="size">{t('gallery.sort.size')}</option>
            </select>
            <button
              type="button"
              className={`button ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
            >
              {viewMode === 'grid' ? t('gallery.view.grid') : t('gallery.view.list')}
            </button>
            <button
              type="button"
              className={`button ${showTrash ? 'active' : ''}`}
              onClick={() => setShowTrash((v) => !v)}
            >
              <Icon name="trash" />
              <span>{t('gallery.trash')} ({trashEntries.length})</span>
            </button>
            {showTrash && trashEntries.length > 0 && onEmptyTrash ? (
              <button type="button" className="button danger-btn" onClick={onEmptyTrash}>
                {t('gallery.emptyTrash')}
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
                  {t('gallery.openFile')}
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
            {!showTrash && onCreateFolder ? (
              <button
                type="button"
                className={`button ${creatingFolder ? 'active' : ''}`}
                data-testid="gallery-new-folder"
                onClick={() => setCreatingFolder((v) => !v)}
              >
                <Icon name="folder-plus" />
                <span>{t('gallery.newFolder')}</span>
              </button>
            ) : null}
            {!showTrash ? (
              <button
                type="button"
                className="button button-accent"
                onClick={() => setCreating((v) => !v)}
              >
                <Icon name="plus" />
                <span>{t('gallery.newArtwork')}</span>
              </button>
            ) : null}
          </div>
        </header>

        {!showTrash && onChangeStorageLocation ? (
          <div className="gallery-storage-bar" data-testid="gallery-storage-bar">
            <div className="gallery-storage-switch-group">
              <span className="gallery-storage-label">{t('storage.location.label')}</span>
              <div
                className="storage-location-switch"
                role="group"
                aria-label={t('storage.location.label')}
              >
                <button
                  type="button"
                  className={`button ${storageLocation === 'device' ? 'active' : ''}`}
                  data-testid="storage-location-device"
                  onClick={() => onChangeStorageLocation('device')}
                >
                  {t('storage.location.device')}
                </button>
                <button
                  type="button"
                  className={`button ${storageLocation === 'google-drive' ? 'active' : ''}`}
                  data-testid="storage-location-drive"
                  onClick={() => onChangeStorageLocation('google-drive')}
                >
                  {t('storage.location.drive')}
                </button>
              </div>
            </div>
            {storageLocation === 'google-drive' ? (
              <div className="gallery-drive-controls" data-testid="gallery-drive-controls">
                {(() => {
                  const effectiveState: DriveConnectionState =
                    driveConnectionState ?? (driveNeedsAuth ? 'not-connected' : 'connected')
                  const emailPrefix = driveUserEmail
                    ? `${t('storage.drive.connectedAs', { email: driveUserEmail })} · `
                    : ''
                  const syncLabel =
                    driveSyncStatus.state === 'checking'
                      ? t('storage.drive.status.checking')
                      : driveSyncStatus.state === 'syncing'
                        ? t('storage.drive.status.syncing')
                        : driveSyncStatus.state === 'synced'
                          ? t('storage.drive.status.synced')
                          : driveSyncStatus.state === 'offline'
                            ? t('storage.drive.status.offline', {
                                count: driveSyncStatus.pendingCount,
                              })
                            : driveSyncStatus.state === 'queued'
                              ? t('storage.drive.status.queued', {
                                  count: driveSyncStatus.pendingCount,
                                })
                              : driveSyncStatus.state === 'conflict'
                                ? t('storage.drive.status.conflict')
                                : driveSyncStatus.state === 'auth-required'
                                  ? t('storage.drive.status.authRequired')
                                  : driveSyncStatus.state === 'error'
                                    ? t('storage.drive.status.error', {
                                        message: driveSyncStatus.errorMessage ?? '',
                                      })
                                    : t('storage.drive.status.idle')

                  if (effectiveState === 'restoring') {
                    return (
                      <span className="gallery-drive-status-text tabular" data-testid="gallery-drive-status">
                        {emailPrefix}
                        {t('storage.drive.status.restoring')}
                      </span>
                    )
                  }

                  const parsedReason = parseDriveConnectionReason(driveConnectionReason)
                  const inlineConnectError =
                    parsedReason.kind === 'unauthorized-domain'
                      ? t('storage.drive.status.unauthorizedDomain', { domain: parsedReason.domain })
                      : parsedReason.kind === 'popup-blocked'
                        ? t('storage.drive.status.popupBlockedRefresh')
                        : parsedReason.kind === 'auth-config'
                          ? t('storage.drive.status.authConfigError')
                          : parsedReason.kind === 'network'
                            ? t('storage.drive.status.temporarilyUnavailable')
                            : parsedReason.kind === 'sign-in-error'
                              ? t('storage.drive.status.signInError', { detail: parsedReason.detail })
                              : parsedReason.kind === 'popup-cancelled'
                                ? t('msg.driveSignInFailed')
                                : null

                  if (effectiveState === 'not-connected') {
                    return (
                      <>
                        <span className="panel-note">{t('storage.drive.needsSignIn')}</span>
                        {inlineConnectError !== null ? (
                          <span
                            className="panel-note drive-connect-error"
                            role="alert"
                            data-testid="gallery-drive-error"
                          >
                            {inlineConnectError}
                          </span>
                        ) : null}
                        {onSignInDrive ? (
                          <button
                            type="button"
                            className="gsi-material-button"
                            data-testid="google-signin-gallery"
                            disabled={driveSigningIn}
                            onClick={onSignInDrive}
                          >
                            <div className="gsi-material-button-state" />
                            <div className="gsi-material-button-content-wrapper">
                              <div className="gsi-material-button-icon">
                                <svg
                                  version="1.1"
                                  xmlns="http://www.w3.org/2000/svg"
                                  viewBox="0 0 48 48"
                                  style={{ display: 'block' }}
                                >
                                  <path
                                    fill="#EA4335"
                                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                                  />
                                  <path
                                    fill="#4285F4"
                                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                                  />
                                  <path
                                    fill="#FBBC05"
                                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                                  />
                                  <path
                                    fill="#34A853"
                                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                                  />
                                  <path fill="none" d="M0 0h48v48H0z" />
                                </svg>
                              </div>
                              <span className="gsi-material-button-contents">
                                {t('storage.drive.signIn')}
                              </span>
                            </div>
                          </button>
                        ) : null}
                      </>
                    )
                  }

                  if (
                    effectiveState === 'auth-expired' ||
                    effectiveState === 'permission-required' ||
                    effectiveState === 'access-denied'
                  ) {
                    const reasonText =
                      inlineConnectError !== null &&
                      (parsedReason.kind === 'unauthorized-domain' ||
                        parsedReason.kind === 'auth-config' ||
                        parsedReason.kind === 'sign-in-error')
                        ? inlineConnectError
                        : effectiveState === 'permission-required'
                          ? t('storage.drive.status.permissionRequired')
                          : effectiveState === 'access-denied'
                            ? driveConnectionReason === 'accessNotConfigured'
                              ? t('storage.drive.status.apiDisabled')
                              : t('storage.drive.status.accessDenied')
                            : driveConnectionReason === 'popup_blocked'
                              ? t('storage.drive.status.popupBlockedRefresh')
                              : t('storage.drive.status.authExpired')
                    return (
                      <>
                        <span className="gallery-drive-status-text tabular" data-testid="gallery-drive-status">
                          {emailPrefix}
                          {reasonText}
                        </span>
                        {onReconnectDrive || onSignInDrive ? (
                          <button
                            type="button"
                            className="button button-accent"
                            data-testid="google-reconnect-gallery"
                            disabled={driveSigningIn}
                            onClick={onReconnectDrive ?? onSignInDrive}
                          >
                            {driveSigningIn
                              ? t('storage.drive.reconnecting')
                              : t('storage.drive.reconnect')}
                          </button>
                        ) : null}
                        {onSwitchDriveAccount ? (
                          <button
                            type="button"
                            className="button"
                            data-testid="google-switch-gallery"
                            disabled={driveSigningIn}
                            onClick={onSwitchDriveAccount}
                          >
                            {t('storage.drive.switchAccount')}
                          </button>
                        ) : null}
                        {onSignOutDrive ? (
                          <button
                            type="button"
                            className="button"
                            data-testid="google-signout-gallery"
                            onClick={onSignOutDrive}
                          >
                            {t('storage.drive.signOut')}
                          </button>
                        ) : null}
                      </>
                    )
                  }

                  if (effectiveState === 'temporarily-unavailable') {
                    return (
                      <>
                        <span className="gallery-drive-status-text tabular" data-testid="gallery-drive-status">
                          {emailPrefix}
                          {t('storage.drive.status.temporarilyUnavailable')}
                        </span>
                        {onSyncDriveNow ? (
                          <button
                            type="button"
                            className="button"
                            data-testid="gallery-sync-now"
                            onClick={onSyncDriveNow}
                          >
                            <Icon name="sync" />
                            <span>{t('storage.drive.retrySync')}</span>
                          </button>
                        ) : null}
                        {onSwitchDriveAccount ? (
                          <button
                            type="button"
                            className="button"
                            data-testid="google-switch-gallery"
                            disabled={driveSigningIn}
                            onClick={onSwitchDriveAccount}
                          >
                            {t('storage.drive.switchAccount')}
                          </button>
                        ) : null}
                        {onSignOutDrive ? (
                          <button
                            type="button"
                            className="button"
                            data-testid="google-signout-gallery"
                            onClick={onSignOutDrive}
                          >
                            {t('storage.drive.signOut')}
                          </button>
                        ) : null}
                      </>
                    )
                  }

                  return (
                    <>
                      <span className="gallery-drive-status-text tabular" data-testid="gallery-drive-status">
                        {emailPrefix}
                        {syncLabel}
                      </span>
                      {onSyncDriveNow ? (
                        <button
                          type="button"
                          className="button"
                          data-testid="gallery-sync-now"
                          onClick={onSyncDriveNow}
                        >
                          <Icon name="sync" />
                          <span>{t('storage.drive.syncNow')}</span>
                        </button>
                      ) : null}
                      {onSwitchDriveAccount ? (
                        <button
                          type="button"
                          className="button"
                          data-testid="google-switch-gallery"
                          disabled={driveSigningIn}
                          onClick={onSwitchDriveAccount}
                        >
                          {t('storage.drive.switchAccount')}
                        </button>
                      ) : null}
                      {onSignOutDrive ? (
                        <button
                          type="button"
                          className="button"
                          data-testid="google-signout-gallery"
                          onClick={onSignOutDrive}
                        >
                          {t('storage.drive.signOut')}
                        </button>
                      ) : null}
                    </>
                  )
                })()}
                <span className="panel-note" data-testid="gallery-misc-local-note">
                  {t('storage.location.miscLocalNote')}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {!showTrash && (folders.length > 0 || resolvedFolderId !== null) ? (
          <nav
            className="gallery-breadcrumbs"
            aria-label={t('gallery.extra.breadcrumbsAria')}
            data-testid="gallery-breadcrumbs"
          >
            <button
              type="button"
              className={`gallery-crumb-btn ${resolvedFolderId === null ? 'active' : ''} ${dragVisual?.hoverTargetKey === 'root' ? 'drop-target-active' : ''}`}
              data-testid="gallery-breadcrumb-root"
              data-folder-drop-target="root"
              onClick={() => setActiveFolder(null)}
            >
              <Icon name="folder" />
              <span>{t('gallery.title')}</span>
            </button>
            {breadcrumbs.map((crumb, index) => {
              const isCurrent = index === breadcrumbs.length - 1
              return (
                <span key={crumb.id} className="gallery-crumb-segment">
                  <span className="gallery-crumb-sep" aria-hidden="true">
                    /
                  </span>
                  <button
                    type="button"
                    className={`gallery-crumb-btn ${isCurrent ? 'active' : ''} ${dragVisual?.hoverTargetKey === crumb.id ? 'drop-target-active' : ''}`}
                    data-testid={`gallery-breadcrumb-${crumb.id}`}
                    data-folder-drop-target={crumb.id}
                    onClick={() => setActiveFolder(crumb.id)}
                  >
                    <span>{crumb.name}</span>
                  </button>
                </span>
              )
            })}
            {resolvedFolderId !== null ? (
              <button
                type="button"
                className={`gallery-crumb-up ${dragVisual?.hoverTargetKey === (parentFolderId ?? 'root') ? 'drop-target-active' : ''}`}
                data-testid="gallery-folder-up"
                data-folder-drop-target={parentFolderId ?? 'root'}
                onClick={() => setActiveFolder(parentFolderId)}
                title={t('gallery.extra.folderUpTitle')}
              >
                {t('gallery.extra.folderUpLabel')}
              </button>
            ) : null}
          </nav>
        ) : null}

        {creatingFolder && !showTrash && onCreateFolder ? (
          <form
            className="gallery-folder-form"
            data-testid="gallery-folder-form"
            onSubmit={(e) => {
              e.preventDefault()
              const clean = folderNameDraft.trim()
              if (!clean) return
              onCreateFolder(clean, resolvedFolderId)
              setFolderNameDraft('')
              setCreatingFolder(false)
            }}
          >
            <label>
              {t('gallery.folderName')}
              <input
                type="text"
                data-testid="gallery-folder-name-input"
                placeholder={t('gallery.extra.folderNamePlaceholder')}
                maxLength={64}
                autoFocus
                value={folderNameDraft}
                onChange={(e) => setFolderNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreatingFolder(false)
                    setFolderNameDraft('')
                  }
                }}
              />
            </label>
            <button
              type="submit"
              className="button button-accent"
              data-testid="gallery-folder-create-confirm"
            >
              {t('gallery.createFolderBtn')}
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                setCreatingFolder(false)
                setFolderNameDraft('')
              }}
            >
              {t('common.cancel')}
            </button>
          </form>
        ) : null}

        {creating && !showTrash ? (
          <div className="gallery-new-form">
            <label>
              {t('gallery.extra.newTitle')}
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              {t('gallery.extra.newWidth')}
              <input
                className="numeric-input"
                inputMode="numeric"
                autoComplete="off"
                aria-label={t('gallery.extra.newWidthAria')}
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            </label>
            <label>
              {t('gallery.extra.newHeight')}
              <input
                className="numeric-input"
                inputMode="numeric"
                autoComplete="off"
                aria-label={t('gallery.extra.newHeightAria')}
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </label>
            <label>
              {t('gallery.paletteLabel')}
              <select value={paletteKey} onChange={(e) => setPaletteKey(e.target.value)}>
                {Object.keys(PALETTE_PRESETS).map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('gallery.colorModeLabel')}
              <select
                aria-label={t('gallery.extra.colorModeAria')}
                data-testid="gallery-color-mode"
                value={colorMode}
                onChange={(e) => setColorMode(e.target.value as PixelColorMode)}
              >
                <option value="indexed8">{t('gallery.extra.modeIndexed')}</option>
                <option value="rgba8">{t('gallery.extra.modeRgba')}</option>
              </select>
            </label>
            <div className="preset-chips">
              {SIZE_PRESETS.map(([pw, ph]) => (
                <button
                  key={`${pw}x${ph}`}
                  type="button"
                  className={`button tabular ${Number(width) === pw && Number(height) === ph ? 'active' : ''}`}
                  onClick={() => {
                    setWidth(String(pw))
                    setHeight(String(ph))
                  }}
                >
                  {pw}×{ph}
                </button>
              ))}
            </div>
            <p className="panel-note" data-testid="gallery-canvas-size-limit">
              {t('gallery.extra.maxDevice', { max: currentMaxCanvasEdge() })}
            </p>
            {canvasError !== null ? (
              <p className="panel-note" data-testid="gallery-canvas-limit-error">
                {canvasError}
              </p>
            ) : null}
            <button
              type="button"
              className="button button-accent"
              onClick={() => {
                const maxEdge = currentMaxCanvasEdge()
                const w = evaluateNumericDraft(width, { min: CANVAS_MIN_EDGE, max: maxEdge, integer: true })
                const h = evaluateNumericDraft(height, { min: CANVAS_MIN_EDGE, max: maxEdge, integer: true })
                if (!w.ok) {
                  setCanvasError(w.message)
                  return
                }
                if (!h.ok) {
                  setCanvasError(h.message)
                  return
                }
                if (!canvasSizeWithinLimit(w.value, h.value, maxEdge)) {
                  setCanvasError(canvasLimitMessage(maxEdge))
                  return
                }
                setCanvasError(null)
                onCreateNew(title.trim() || 'Untitled', w.value, h.value, paletteKey, colorMode)
                setCreating(false)
              }}
            >
              {t('gallery.createArtwork')}
            </button>
          </div>
        ) : null}

        <div className={`gallery-items ${viewMode}`}>
          {visibleFolders.map((folder) => {
            const itemCount = countGalleryFolderItems(folders, entries, folder.id)
            const isDropHighlight = dragVisual?.hoverTargetKey === folder.id
            const isDraggingThis = dragVisual?.kind === 'folder' && dragVisual.id === folder.id
            const folderLongPress = bindTouchLongPress((clientX, clientY, target) => {
              dragCleanupRef.current?.()
              dragSessionRef.current = null
              setDragVisual(null)
              openFolderContextMenu(folder, { clientX, clientY }, target)
            })
            return (
              <article
                key={folder.id}
                className={`gallery-folder-card ${isDropHighlight ? 'drop-target-active' : ''} ${isDraggingThis ? 'dragging' : ''}`}
                data-testid={`gallery-folder-${folder.id}`}
                data-folder-id={folder.id}
                data-folder-drop-target={folder.id}
                onPointerDown={(e) => {
                  startGalleryItemDrag(e, 'folder', folder.id, folder.name, folder.parentId)
                  if (!isEditableContextTarget(e.target)) {
                    folderLongPress.onPointerDown(e)
                  }
                }}
                onPointerMove={folderLongPress.onPointerMove}
                onPointerUp={folderLongPress.onPointerUp}
                onPointerCancel={folderLongPress.onPointerCancel}
                onContextMenu={(e) => {
                  if (isEditableContextTarget(e.target)) return
                  e.preventDefault()
                  e.stopPropagation()
                  openFolderContextMenu(
                    folder,
                    { clientX: e.clientX, clientY: e.clientY },
                    e.currentTarget,
                  )
                }}
                onKeyDown={(e: ReactKeyboardEvent<HTMLElement>) => {
                  if (isEditableContextTarget(e.target) || !isContextMenuKeyEvent(e)) return
                  e.preventDefault()
                  e.stopPropagation()
                  openFolderContextMenu(
                    folder,
                    getKeyboardContextAnchor(e.currentTarget),
                    e.currentTarget,
                  )
                }}
              >
                <button
                  type="button"
                  className="gallery-folder-open-btn"
                  data-testid={`gallery-folder-open-${folder.id}`}
                  onClick={() => {
                    if (suppressClickRef.current || consumeSuppressedClick()) return
                    setActiveFolder(folder.id)
                  }}
                >
                  <Icon name="folder" />
                </button>
                <div className="gallery-folder-meta">
                  {renamingFolderId === folder.id ? (
                    <input
                      type="text"
                      data-testid={`gallery-folder-rename-input-${folder.id}`}
                      value={renameFolderDraft}
                      autoFocus
                      onChange={(e) => setRenameFolderDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && onRenameFolder) {
                          onRenameFolder(folder.id, renameFolderDraft)
                          setRenamingFolderId(null)
                        } else if (e.key === 'Escape') {
                          setRenamingFolderId(null)
                        }
                      }}
                      onBlur={() => {
                        if (onRenameFolder && renameFolderDraft.trim()) {
                          onRenameFolder(folder.id, renameFolderDraft)
                        }
                        setRenamingFolderId(null)
                      }}
                    />
                  ) : (
                    <strong>{folder.name}</strong>
                  )}
                  <span className="tabular">
                    {itemCount === 1
                      ? t('gallery.extra.itemSingle', { count: itemCount })
                      : t('gallery.extra.itemPlural', { count: itemCount })}
                  </span>
                </div>
                <div className="gallery-folder-actions">
                  <button
                    type="button"
                    className="mini-button"
                    onClick={() => {
                      if (suppressClickRef.current) return
                      setActiveFolder(folder.id)
                    }}
                  >
                    {t('gallery.open')}
                  </button>
                  {onRenameFolder ? (
                    <button
                      type="button"
                      className="mini-button"
                      title={t('gallery.extra.renameFolderTitle')}
                      aria-label={t('gallery.extra.renameFolderAria', { name: folder.name })}
                      data-testid={`gallery-folder-rename-${folder.id}`}
                      onClick={() => {
                        setRenamingFolderId(folder.id)
                        setRenameFolderDraft(folder.name)
                      }}
                    >
                      <Icon name="edit" />
                    </button>
                  ) : null}
                  {onDeleteFolder ? (
                    <button
                      type="button"
                      className="mini-button"
                      title={t('gallery.extra.deleteFolderTitle')}
                      aria-label={t('gallery.extra.deleteFolderAria', { name: folder.name })}
                      data-testid={`gallery-folder-delete-${folder.id}`}
                      onClick={() => onDeleteFolder(folder.id)}
                    >
                      <Icon name="trash" />
                    </button>
                  ) : null}
                </div>
              </article>
            )
          })}

          {visibleFolders.length === 0 && filtered.length === 0 ? (
            search.trim() !== '' ? (
              <div className="gallery-empty" data-testid="gallery-search-empty-state">
                <p>{t('gallery.noSearchMatch', { query: search.trim() })}</p>
                <p className="panel-note">{t('gallery.noSearchHint')}</p>
              </div>
            ) : (
              <div className="gallery-empty">
                <p>
                  {showTrash
                    ? t('gallery.trashEmpty')
                    : resolvedFolderId !== null
                      ? t('gallery.emptyFolder')
                      : t('gallery.empty')}
                </p>
                <p className="panel-note">
                  {showTrash
                    ? t('gallery.extra.trashHint')
                    : resolvedFolderId !== null
                      ? t('gallery.extra.folderEmptyHint')
                      : t('gallery.extra.rootEmptyHint')}
                </p>
              </div>
            )
          ) : (
            filtered.map((entry) => {
              const isDraggingThis = dragVisual?.kind === 'project' && dragVisual.id === entry.id
              const entryFolderName =
                trimmedSearch && entry.folderId ? folderNameById.get(entry.folderId) : undefined
              const cardLongPress = bindTouchLongPress((clientX, clientY, target) => {
                dragCleanupRef.current?.()
                dragSessionRef.current = null
                setDragVisual(null)
                openCardContextMenu(entry, { clientX, clientY }, target)
              })
              return (
                <article
                  key={entry.id}
                  className={`gallery-card ${!showTrash && entry.id === activeDocumentId ? 'active' : ''} ${isDraggingThis ? 'dragging' : ''}`}
                  data-testid={`gallery-card-${entry.id}`}
                  data-project-id={entry.id}
                  onPointerDown={(e) => {
                    startGalleryItemDrag(
                      e,
                      'project',
                      entry.id,
                      entry.title,
                      entry.folderId ?? null,
                    )
                    if (!isEditableContextTarget(e.target)) {
                      cardLongPress.onPointerDown(e)
                    }
                  }}
                  onPointerMove={cardLongPress.onPointerMove}
                  onPointerUp={cardLongPress.onPointerUp}
                  onPointerCancel={cardLongPress.onPointerCancel}
                  onContextMenu={(e) => {
                    if (isEditableContextTarget(e.target)) return
                    e.preventDefault()
                    e.stopPropagation()
                    openCardContextMenu(
                      entry,
                      { clientX: e.clientX, clientY: e.clientY },
                      e.currentTarget,
                    )
                  }}
                  onKeyDown={(e: ReactKeyboardEvent<HTMLElement>) => {
                    if (isEditableContextTarget(e.target) || !isContextMenuKeyEvent(e)) return
                    e.preventDefault()
                    e.stopPropagation()
                    openCardContextMenu(
                      entry,
                      getKeyboardContextAnchor(e.currentTarget),
                      e.currentTarget,
                    )
                  }}
                >
                  <button
                    type="button"
                    className="gallery-thumb-btn"
                    onClick={() => {
                      if (suppressClickRef.current || consumeSuppressedClick()) return
                      if (!showTrash) onOpenProject(entry)
                    }}
                  >
                    {entry.thumbnailUrl !== null ? (
                      <img src={entry.thumbnailUrl} alt={entry.title} draggable={false} />
                    ) : (
                      <span>
                        {entry.width}×{entry.height}
                      </span>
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
                      {t('gallery.extra.cardStats', {
                        w: entry.width,
                        h: entry.height,
                        layers: entry.layerCount,
                        frames: entry.frameCount,
                      })}
                      {' · '}
                      {formatProjectTimestamp(entry.updatedAt, locale, t)}
                      {entryFolderName ? ` · ${entryFolderName}` : ''}
                      {!showTrash && storageLocation === 'google-drive'
                        ? cloudConflictProjectId === entry.id
                          ? ` · ${t('storage.drive.cardConflict')}`
                          : syncMetaByProject[entry.id]?.pendingSync
                            ? ` · ${t('storage.drive.cardPending')}`
                            : syncMetaByProject[entry.id]?.lastSyncedAt !== undefined
                              ? ` · ${t('storage.drive.cardSynced')}`
                              : ''
                        : ''}
                    </span>
                  </div>
                  <div className="gallery-card-actions">
                    {showTrash ? (
                      <>
                        {onRestoreTrash ? (
                          <button
                            type="button"
                            className="mini-button"
                            onClick={() => onRestoreTrash(entry.id)}
                          >
                            <Icon name="restore" /> {t('gallery.restore')}
                          </button>
                        ) : null}
                        {onPermanentDeleteTrash ? (
                          <button
                            type="button"
                            className="mini-button"
                            aria-label={t('gallery.extra.deleteForeverAria', { title: entry.title })}
                            onClick={() => onPermanentDeleteTrash(entry.id)}
                          >
                            <Icon name="trash" />
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="mini-button"
                          onClick={() => onOpenProject(entry)}
                        >
                          {t('gallery.open')}
                        </button>
                        {onDuplicateProject ? (
                          <button
                            type="button"
                            className="mini-button"
                            title={t('gallery.extra.dupArtworkTitle')}
                            aria-label={t('gallery.extra.dupArtworkAria', { title: entry.title })}
                            onClick={() => onDuplicateProject(entry.id)}
                          >
                            <Icon name="duplicate" />
                          </button>
                        ) : null}
                        {onRenameProject ? (
                          <button
                            type="button"
                            className="mini-button"
                            title={t('gallery.extra.renameArtworkTitle')}
                            aria-label={t('gallery.extra.renameArtworkAria', {
                              title: entry.title,
                            })}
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
                          className="mini-button"
                          title={t('gallery.extra.infoTitle')}
                          aria-label={t('gallery.extra.infoAria', { title: entry.title })}
                          data-testid={`gallery-info-${entry.id}`}
                          onClick={() => setInfoProjectId(entry.id)}
                        >
                          <Icon name="info" />
                        </button>
                        <button
                          type="button"
                          className="mini-button"
                          aria-label={t('gallery.extra.deleteArtworkAria', { title: entry.title })}
                          onClick={() => onDeleteProject(entry.id)}
                        >
                          <Icon name="trash" />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              )
            })
          )}
        </div>

        {infoProjectId !== null ? (
          <div ref={infoPopoverRef} tabIndex={-1} className="gallery-info-popover bevel-panel" data-testid="gallery-backup-dialog" role="dialog" aria-label={t('gallery.info')}>
            <header className="dock-head">
              <span>{t('gallery.info')}</span>
              <button type="button" className="mini-button" title={t('gallery.closeInfoAria')} aria-label={t('gallery.closeInfoAria')} onClick={() => setInfoProjectId(null)}>
                <Icon name="close" />
              </button>
            </header>
            {(() => {
              const projectTimelapse = timelapseStats.byProjectId[infoProjectId]
              return (
                <div className="gallery-info-timelapse" data-testid="gallery-info-timelapse">
                  <span className="tabular">
                    {projectTimelapse !== undefined
                      ? t('gallery.extra.tlSummaryLine', {
                          frames: projectTimelapse.frameCount,
                          size: formatTimelapseBytes(projectTimelapse.byteLength),
                        })
                      : t('gallery.timelapseNone')}
                  </span>
                  {projectTimelapse !== undefined && onClearProjectTimelapse ? (
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="gallery-info-clear-timelapse"
                      onClick={() => onClearProjectTimelapse(infoProjectId)}
                    >
                      {t('gallery.extra.clearBtn')}
                    </button>
                  ) : null}
                </div>
              )
            })()}
            {artworkBackups.filter((item) => item.projectId === infoProjectId).length === 0 ? (
              <p className="panel-note">{t('gallery.noBackups')}</p>
            ) : (
              <ul className="gallery-backup-list">
                {artworkBackups
                  .filter((item) => item.projectId === infoProjectId)
                  .map((item) => (
                    <li key={item.id} data-testid={`gallery-backup-${item.id}`}>
                      <span>{new Date(item.createdAt).toLocaleString()}</span>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid={`gallery-backup-restore-${item.id}`}
                        onClick={() => onRestoreBackup?.(infoProjectId, item.id)}
                      >
                        {t('gallery.restore')}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        ) : null}

        {onClearTimelapseStorage ? (
          <footer className="gallery-footer" data-testid="gallery-timelapse-bar">
            <div className="gallery-timelapse-summary">
              <span>{t('gallery.timelapseUsage')}:</span>
              <strong className="tabular" data-testid="gallery-timelapse-usage">
                {timelapseStats.totalFrames === 1
                  ? t('gallery.extra.frameSingle', { count: timelapseStats.totalFrames })
                  : t('gallery.extra.framePlural', { count: timelapseStats.totalFrames })}{' '}
                · {formatTimelapseBytes(timelapseStats.totalBytes)}
              </strong>
              <span className="panel-note">
                {timelapseStats.projectCount === 1
                  ? t('gallery.extra.artworkSingle', { count: timelapseStats.projectCount })
                  : t('gallery.extra.artworkPlural', { count: timelapseStats.projectCount })}
              </span>
            </div>
            <button
              type="button"
              className="button"
              data-testid="gallery-clear-timelapse"
              disabled={timelapseStats.totalBytes === 0}
              onClick={onClearTimelapseStorage}
            >
              <Icon name="trash" />
              <span>{t('gallery.timelapseClear')}</span>
            </button>
          </footer>
        ) : null}

        {dragVisual !== null ? (
          <div
            className="gallery-drag-badge"
            data-testid="gallery-drag-badge"
            style={{
              left: `${dragVisual.clientX + 12}px`,
              top: `${dragVisual.clientY + 12}px`,
            }}
          >
            <Icon name={dragVisual.kind === 'folder' ? 'folder' : 'image'} />
            <span>{t('gallery.extra.movingBadge', { label: dragVisual.label })}</span>
          </div>
        ) : null}
        <StudioContextMenu request={contextMenu} onClose={() => setContextMenu(null)} />
      </div>
  )

  if (embedded) {
    return (
      <div
        className="gallery-backdrop gallery-embedded"
        role="region"
        aria-label={t('gallery.extra.windowAria')}
        data-testid="gallery-overlay"
      >
        {galleryWindow}
      </div>
    )
  }

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      dismissOnBackdrop={false}
      backdropClassName="gallery-backdrop"
      backdropTestId="gallery-overlay"
      role="dialog"
      ariaLabel={t('gallery.extra.windowAria')}
    >
      {galleryWindow}
    </StudioModal>
  )
}
