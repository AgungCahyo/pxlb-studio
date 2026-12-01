import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import type { ArtworkStats, PixelColorMode, ProjectDocument } from '@pxlb/document'
import { createHistory, type EditorHistory } from '../history'
import {
  PALETTE_PRESETS,
  compositeDocument,
  createEditorDocument,
  type EditorSelection,
  type Point,
} from '../model'
import { withDocumentStats } from '../stats'
import { CANVAS_MIN_EDGE, canvasLimitMessage, canvasSizeWithinLimit, currentMaxCanvasEdge } from '../canvasLimits'
import { translateActive } from '../locale'
import { parseNewFileDeepLink } from '../deepLink'
import { fetchLospecPalette } from '../pixquareTools'
import { evaluateNumericDraft } from '../input/numericDraft'
import type { LineCurveSession, LinePolylineSession, TransformSession } from '../config/workspaceDefaults'
import { downloadBlob, exportFilename } from '../export'
import {
  deserializeDocument,
  loadGalleryEntries,
  loadGalleryFolders,
  loadTrashEntries,
  serializeDocument,
  type GalleryFolder,
  type SavedProjectEntry,
} from '../persistence'
import {
  appendArtworkBackup,
  backupIsDue,
  EMPTY_BACKUP_LIBRARY,
  listBackupSummaries,
  makeArtworkBackup,
  normalizeBackupIntervalMinutes,
  normalizeBackupMaxCount,
  removeBackupsForProject,
  type ArtworkBackupLibrary,
} from '../backups'
import {
  bumpRecoveryGeneration,
  clearRecoverySnapshot,
  createGalleryFolderStorage,
  deleteGalleryFolderStorage,
  duplicateProjectInStorage,
  emptyTrashStorage,
  getFileSyncMeta,
  hasFileSyncConflict,
  initStudioStorage,
  saveArtworkBackupLibrary,
  moveGalleryFolderStorage,
  moveProjectToFolderStorage,
  moveProjectToTrashStorage,
  permanentlyDeleteFromTrashStorage,
  renameGalleryFolderStorage,
  renameProjectInStorage,
  restoreProjectFromTrashStorage,
  saveProjectToStudioStorage,
  setFileSyncMeta,
  writeRecoverySnapshot,
  type RecoverySnapshotRecord,
} from '../storage'
import { decodePxBinary, encodePxBinary } from '../pxFormat'
import {
  decodeAsepriteDocument,
  decodePsdDocument,
  encodeAsepriteBytes,
  encodePsdBytes,
} from '../formats'
import {
  EMPTY_TIMELAPSE_STATS,
  clearAllTimelapseRecordings,
  deleteTimelapseRecording,
  enqueueTimelapseCapture,
  isTimelapseSessionEligible,
  listTimelapseStorageStats,
  type ExternalSourceFormat,
  type TimelapseStorageStats,
} from '../timelapseStorage'

export interface SyncConflictState {
  readonly filename: string
  readonly bytes: Uint8Array
  readonly diskLastModified: number
}

export interface NewDocumentDraft {
  readonly title: string
  readonly width: string
  readonly height: string
  readonly colorMode: PixelColorMode
}

export interface UseStorageAndFileSyncParams {
  readonly documentModel: ProjectDocument
  readonly composite: Uint8ClampedArray
  readonly artworkStatsRef?: MutableRefObject<ArtworkStats>
  readonly autoSave: boolean
  readonly timelapseEnabled?: boolean
  readonly backupEnabled: boolean
  readonly backupIntervalMinutes: number
  readonly backupMaxCount: number
  readonly historyPastLength: number
  readonly commitRevision?: number
  readonly setHistory: Dispatch<SetStateAction<EditorHistory>>
  readonly applyImmediateZoomPan: (nextZoom: number, nextPan: Point, nextRot?: number) => void
  readonly computeFitZoom: (w: number, h: number) => number
  readonly setPointer: Dispatch<SetStateAction<Point | null>>
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly setLineCurveSession: Dispatch<SetStateAction<LineCurveSession | null>>
  readonly lineCurveSessionRef: MutableRefObject<LineCurveSession | null>
  readonly setLinePolylineSession: Dispatch<SetStateAction<LinePolylineSession | null>>
  readonly linePolylineSessionRef: MutableRefObject<LinePolylineSession | null>
  readonly setTransformSession: Dispatch<SetStateAction<TransformSession | null>>
  readonly transformSessionRef: MutableRefObject<TransformSession | null>
  readonly resetSymmetryCenter: (nextWidth: number, nextHeight: number) => void
  readonly setNewDocumentOpen: Dispatch<SetStateAction<boolean>>
  readonly setGalleryOpen: Dispatch<SetStateAction<boolean>>
  readonly notify: (message: string) => void
  readonly setStatus: Dispatch<SetStateAction<string>>
}

async function writeSyncedFileAndMeta(
  handle: FileSystemFileHandle,
  doc: ProjectDocument,
): Promise<void> {
  const writable = await handle.createWritable()
  if (handle.name.toLowerCase().endsWith('.json')) {
    await writable.write(serializeDocument(doc))
  } else {
    const bytes = encodePxBinary(doc)
    await writable.write(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    )
  }
  await writable.close()
  const savedFile = await handle.getFile()
  const prevRev = getFileSyncMeta(doc.id)?.revision ?? 0
  setFileSyncMeta(doc.id, {
    filename: handle.name,
    lastModified: savedFile.lastModified,
    syncedAt: new Date().toISOString(),
    revision: prevRev + 1,
  })
}

let newFileDeepLinkStarted = false
let deepLinkSuppressRecovery = false
let activeDeepLinkEpoch = 0
let activeDeepLinkAbortController: AbortController | null = null

function abortActiveDeepLinkFetch(): void {
  activeDeepLinkEpoch += 1
  if (activeDeepLinkAbortController !== null) {
    activeDeepLinkAbortController.abort()
    activeDeepLinkAbortController = null
  }
}

export function useStorageAndFileSync({
  documentModel,
  composite,
  artworkStatsRef,
  autoSave,
  timelapseEnabled = true,
  backupEnabled,
  backupIntervalMinutes,
  backupMaxCount,
  historyPastLength,
  commitRevision = 0,
  setHistory,
  applyImmediateZoomPan,
  computeFitZoom,
  setPointer,
  setSelection,
  setLineCurveSession,
  lineCurveSessionRef,
  setLinePolylineSession,
  linePolylineSessionRef,
  setTransformSession,
  transformSessionRef,
  resetSymmetryCenter,
  setNewDocumentOpen,
  setGalleryOpen,
  notify,
  setStatus,
}: UseStorageAndFileSyncParams) {
  const [galleryEntries, setGalleryEntries] = useState<SavedProjectEntry[]>(() =>
    loadGalleryEntries(),
  )
  const [trashEntries, setTrashEntries] = useState<SavedProjectEntry[]>(() => loadTrashEntries())
  const [galleryFolders, setGalleryFolders] = useState<GalleryFolder[]>(() => loadGalleryFolders())
  const [artworkBackups, setArtworkBackups] = useState<ArtworkBackupLibrary>(EMPTY_BACKUP_LIBRARY)
  const artworkBackupsRef = useRef(artworkBackups)
  artworkBackupsRef.current = artworkBackups
  const documentRef = useRef(documentModel)
  documentRef.current = documentModel
  const historyPastLengthRef = useRef(historyPastLength)
  historyPastLengthRef.current = historyPastLength
  const [activeGalleryFolderId, setActiveGalleryFolderId] = useState<string | null>(null)
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'localstorage'>('indexeddb')
  const [storageQuotaError, setStorageQuotaError] = useState<string | null>(null)
  const [recoveryCandidate, setRecoveryCandidate] = useState<RecoverySnapshotRecord | null>(null)
  const [syncedFileName, setSyncedFileName] = useState<string | null>(null)
  const [syncConflict, setSyncConflict] = useState<SyncConflictState | null>(null)
  const [timelapseStats, setTimelapseStats] = useState<TimelapseStorageStats>(EMPTY_TIMELAPSE_STATS)

  const externalSourceFormatRef = useRef<ExternalSourceFormat>(null)
  const lastTimelapseRevisionRef = useRef(0)
  const syncedFileHandleRef = useRef<FileSystemFileHandle | null>(null)
  const galleryEntriesRef = useRef(galleryEntries)
  useEffect(() => {
    galleryEntriesRef.current = galleryEntries
  }, [galleryEntries])
  const galleryFoldersRef = useRef(galleryFolders)
  useEffect(() => {
    galleryFoldersRef.current = galleryFolders
  }, [galleryFolders])
  const activeGalleryFolderIdRef = useRef(activeGalleryFolderId)
  useEffect(() => {
    activeGalleryFolderIdRef.current = activeGalleryFolderId
  }, [activeGalleryFolderId])

  const recoveryTimerRef = useRef<number | null>(null)
  const autoSaveTimerRef = useRef<number | null>(null)

  const cancelPendingRecoveryTimers = useCallback(() => {
    if (recoveryTimerRef.current !== null) {
      window.clearTimeout(recoveryTimerRef.current)
      recoveryTimerRef.current = null
    }
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }
    bumpRecoveryGeneration()
  }, [])

  // Cancel any in-flight /new-file Lospec fetch as soon as the user edits the canvas
  useEffect(() => {
    if (historyPastLength > 0) {
      abortActiveDeepLinkFetch()
    }
  }, [historyPastLength])

  // P1-1: Initialize IndexedDB storage & crash recovery check on mount
  useEffect(() => {
    let active = true
    const hasDeepLinkLaunch = parseNewFileDeepLink(window.location.href).kind === 'ready'
    if (hasDeepLinkLaunch) {
      deepLinkSuppressRecovery = true
    }
    void initStudioStorage().then((res) => {
      if (!active) return
      setStorageBackend(res.backend)
      if (res.gallery.length > 0) setGalleryEntries(res.gallery)
      if (res.trash.length > 0) setTrashEntries(res.trash)
      setGalleryFolders(res.folders)
      setArtworkBackups(res.backups)
      if (!deepLinkSuppressRecovery && res.recovery !== null && res.recovery.dirty) {
        setRecoveryCandidate(res.recovery)
      }
      void listTimelapseStorageStats().then((stats) => {
        if (active) setTimelapseStats(stats)
      })
    })
    return () => {
      active = false
    }
  }, [])

  const docWithLiveStats = (): ProjectDocument =>
    artworkStatsRef ? withDocumentStats(documentModel, artworkStatsRef.current) : documentModel

  // Auto-save debounced into IndexedDB + Gallery when enabled + crash recovery journal
  useEffect(() => {
    if (historyPastLength === 0) return
    cancelPendingRecoveryTimers()
    const scheduledGeneration = bumpRecoveryGeneration()
    recoveryTimerRef.current = window.setTimeout(() => {
      recoveryTimerRef.current = null
      const targetDoc = artworkStatsRef
        ? withDocumentStats(documentModel, artworkStatsRef.current)
        : documentModel
      void writeRecoverySnapshot(targetDoc, true, scheduledGeneration).then((res) => {
        if (!res.ok && res.quotaExceeded) {
          setStorageQuotaError(res.error ?? 'Storage quota exceeded')
        }
      })
    }, 350)
    if (!autoSave) return () => cancelPendingRecoveryTimers()
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null
      const targetDoc = artworkStatsRef
        ? withDocumentStats(documentModel, artworkStatsRef.current)
        : documentModel
      void saveProjectToStudioStorage(
        targetDoc,
        composite,
        galleryEntriesRef.current,
        activeGalleryFolderIdRef.current,
      ).then(async (res) => {
        setGalleryEntries(res.entries)
        if (!res.writeResult.ok && res.writeResult.quotaExceeded) {
          setStorageQuotaError(res.writeResult.error ?? 'Storage quota exceeded')
        } else {
          setStorageQuotaError(null)
          if (res.writeResult.ok) {
            cancelPendingRecoveryTimers()
            await clearRecoverySnapshot()
          }
        }
      })
    }, 900)
    return () => {
      cancelPendingRecoveryTimers()
    }
  }, [documentModel, composite, artworkStatsRef, autoSave, historyPastLength, cancelPendingRecoveryTimers])

  useEffect(() => {
    if (!backupEnabled) return
    const intervalMinutes = normalizeBackupIntervalMinutes(backupIntervalMinutes)
    const maxCount = normalizeBackupMaxCount(backupMaxCount)
    const timer = window.setInterval(() => {
      if (historyPastLengthRef.current === 0) return
      const now = new Date()
      const projectId = documentRef.current.id
      if (!backupIsDue(artworkBackupsRef.current.lastBackupAt[projectId], now.getTime(), intervalMinutes)) {
        return
      }
      const targetDoc = artworkStatsRef
        ? withDocumentStats(documentRef.current, artworkStatsRef.current)
        : documentRef.current
      const createdAt = now.toISOString()
      const appended = appendArtworkBackup(
        artworkBackupsRef.current,
        makeArtworkBackup(targetDoc, createdAt),
        maxCount,
        createdAt,
      )
      artworkBackupsRef.current = appended.library
      setArtworkBackups(appended.library)
      if (!appended.stored) return
      void saveArtworkBackupLibrary(appended.library).then((res) => {
        if (!res.ok && res.quotaExceeded) {
          setStorageQuotaError(res.error ?? 'Storage quota exceeded')
          notify(translateActive('msg.storageQuotaFullBackup'))
        }
      })
    }, intervalMinutes * 60_000)
    return () => window.clearInterval(timer)
  }, [artworkStatsRef, backupEnabled, backupIntervalMinutes, backupMaxCount, notify])

  useEffect(() => {
    if (commitRevision <= 0 || commitRevision === lastTimelapseRevisionRef.current) return
    lastTimelapseRevisionRef.current = commitRevision
    if (!isTimelapseSessionEligible(timelapseEnabled, externalSourceFormatRef.current)) return
    const raw = compositeDocument(documentModel, documentModel.activeFrameId)
    void enqueueTimelapseCapture(documentModel.id, {
      width: documentModel.canvas.width,
      height: documentModel.canvas.height,
      rgba: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength),
    }).then((res) => {
      if (res.recorded) {
        void listTimelapseStorageStats().then(setTimelapseStats)
      } else if (res.quotaExceeded) {
        notify(translateActive('msg.timelapseStorageFull'))
      }
    })
  }, [commitRevision, documentModel, notify, timelapseEnabled])

  const refreshStudioStorage = useCallback(() => {
    void initStudioStorage().then((res) => {
      setStorageBackend(res.backend)
      if (res.gallery.length > 0) setGalleryEntries(res.gallery)
      if (res.trash.length > 0) setTrashEntries(res.trash)
      setGalleryFolders(res.folders)
      void listTimelapseStorageStats().then(setTimelapseStats)
    })
  }, [])

  function createFreshDocument(
    title: string,
    nextWidth: number,
    nextHeight: number,
    paletteKey = 'Studio Default',
    colorMode: PixelColorMode = 'indexed8',
    paletteColors?: readonly string[],
    opts?: { readonly fromDeepLink?: boolean },
  ): void {
    if (!opts?.fromDeepLink) {
      abortActiveDeepLinkFetch()
    }
    cancelPendingRecoveryTimers()
    const maxEdge = currentMaxCanvasEdge()
    if (!canvasSizeWithinLimit(nextWidth, nextHeight, maxEdge)) {
      setStatus(canvasLimitMessage(maxEdge))
      return
    }
    const palette =
      paletteColors !== undefined && paletteColors.length > 0
        ? paletteColors
        : (PALETTE_PRESETS[paletteKey] ?? PALETTE_PRESETS['Studio Default'])
    let created
    try {
      created = createEditorDocument(nextWidth, nextHeight, title, palette, colorMode)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : canvasLimitMessage(maxEdge))
      return
    }
    externalSourceFormatRef.current = null
    setHistory(createHistory(created))
    applyImmediateZoomPan(computeFitZoom(nextWidth, nextHeight), { x: 0, y: 0 })
    setPointer(null)
    setSelection(null)
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    setLinePolylineSession(null)
    linePolylineSessionRef.current = null
    setTransformSession(null)
    transformSessionRef.current = null
    resetSymmetryCenter(nextWidth, nextHeight)
    setNewDocumentOpen(false)
    setGalleryOpen(false)
    if (opts?.fromDeepLink) {
      setRecoveryCandidate(null)
      void clearRecoverySnapshot()
    }
    notify(`New ${nextWidth}×${nextHeight} ${colorMode === 'rgba8' ? 'RGBA' : 'Indexed'} document`)
  }

  function handleCreateDocument(draft: NewDocumentDraft): void {
    const maxEdge = currentMaxCanvasEdge()
    const nextWidth = evaluateNumericDraft(draft.width, {
      min: CANVAS_MIN_EDGE,
      max: maxEdge,
      integer: true,
    })
    const nextHeight = evaluateNumericDraft(draft.height, {
      min: CANVAS_MIN_EDGE,
      max: maxEdge,
      integer: true,
    })
    if (!nextWidth.ok) {
      setStatus(nextWidth.message)
      return
    }
    if (!nextHeight.ok) {
      setStatus(nextHeight.message)
      return
    }
    if (!canvasSizeWithinLimit(nextWidth.value, nextHeight.value, maxEdge)) {
      setStatus(canvasLimitMessage(maxEdge))
      return
    }
    createFreshDocument(
      draft.title.trim() || 'Untitled',
      nextWidth.value,
      nextHeight.value,
      'Studio Default',
      draft.colorMode,
    )
  }

  useEffect(() => {
    if (newFileDeepLinkStarted) return
    const parsed = parseNewFileDeepLink(window.location.href)
    if (parsed.kind === 'absent') return
    newFileDeepLinkStarted = true
    const clean = `${window.location.origin}/`
    if (window.location.href !== clean) window.history.replaceState(null, '', clean)
    if (parsed.kind === 'invalid') {
      setStatus(parsed.message)
      return
    }
    deepLinkSuppressRecovery = true
    setRecoveryCandidate(null)
    cancelPendingRecoveryTimers()
    void clearRecoverySnapshot()
    const link = parsed.link
    const maxEdge = currentMaxCanvasEdge()
    if (!canvasSizeWithinLimit(link.width, link.height, maxEdge)) {
      setStatus(canvasLimitMessage(maxEdge))
      return
    }
    if (link.lospecSlug === null) {
      createFreshDocument(link.name, link.width, link.height, 'Studio Default', link.colorMode, undefined, {
        fromDeepLink: true,
      })
      return
    }
    const slug = link.lospecSlug
    abortActiveDeepLinkFetch()
    const launchEpoch = activeDeepLinkEpoch
    const controller = new AbortController()
    activeDeepLinkAbortController = controller
    void fetchLospecPalette(slug, { signal: controller.signal }).then(
      (entry) => {
        if (activeDeepLinkAbortController === controller) {
          activeDeepLinkAbortController = null
        }
        if (
          controller.signal.aborted ||
          activeDeepLinkEpoch !== launchEpoch ||
          historyPastLengthRef.current > 0
        ) {
          return
        }
        createFreshDocument(
          link.name,
          link.width,
          link.height,
          'Studio Default',
          link.colorMode,
          entry.colors,
          { fromDeepLink: true },
        )
      },
      () => {
        if (activeDeepLinkAbortController === controller) {
          activeDeepLinkAbortController = null
        }
        if (
          controller.signal.aborted ||
          activeDeepLinkEpoch !== launchEpoch ||
          historyPastLengthRef.current > 0
        ) {
          return
        }
        createFreshDocument(
          link.name,
          link.width,
          link.height,
          'Studio Default',
          link.colorMode,
          undefined,
          { fromDeepLink: true },
        )
        setStatus(`Could not load Lospec palette "${slug}". The new file uses the studio palette.`)
      },
    )
  }, [cancelPendingRecoveryTimers])

  function flushAutoSaveProject(): void {
    cancelPendingRecoveryTimers()
    const targetDoc = docWithLiveStats()
    void saveProjectToStudioStorage(
      targetDoc,
      composite,
      galleryEntriesRef.current,
      activeGalleryFolderIdRef.current,
    ).then(async (res) => {
      setGalleryEntries(res.entries)
      if (res.writeResult.ok) {
        setStorageQuotaError(null)
        cancelPendingRecoveryTimers()
        await clearRecoverySnapshot()
      }
    })
  }

  function handleSaveProject(): void {
    cancelPendingRecoveryTimers()
    externalSourceFormatRef.current = null
    const targetDoc = docWithLiveStats()
    void saveProjectToStudioStorage(
      targetDoc,
      composite,
      galleryEntriesRef.current,
      activeGalleryFolderIdRef.current,
    ).then(async (res) => {
      setGalleryEntries(res.entries)
      if (!res.writeResult.ok && res.writeResult.quotaExceeded) {
        setStorageQuotaError(res.writeResult.error ?? 'Storage quota exceeded')
        notify('Storage quota full — save a local copy or remove old projects')
        return
      }
      setStorageQuotaError(null)
      cancelPendingRecoveryTimers()
      await clearRecoverySnapshot()
      setRecoveryCandidate(null)
      notify(`Saved "${targetDoc.meta.title}" to Gallery`)
    })
  }

  function handleOpenSavedProject(entry: SavedProjectEntry): void {
    abortActiveDeepLinkFetch()
    cancelPendingRecoveryTimers()
    const doc = deserializeDocument(entry.documentJson)
    if (doc === null) {
      notify('Could not load project')
      return
    }
    const fallbackLayer = doc.rootLayerIds[doc.rootLayerIds.length - 1] ?? doc.rootLayerIds[0]
    if (fallbackLayer === undefined) return
    externalSourceFormatRef.current = null
    setHistory(createHistory({ document: doc, activeLayerId: fallbackLayer }))
    applyImmediateZoomPan(computeFitZoom(doc.canvas.width, doc.canvas.height), { x: 0, y: 0 })
    setSelection(null)
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    setLinePolylineSession(null)
    linePolylineSessionRef.current = null
    setTransformSession(null)
    transformSessionRef.current = null
    setGalleryOpen(false)
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    notify(`Opened "${doc.meta.title}"`)
  }

  function handleOpenLoadedDocument(
    imported: ProjectDocument,
    sourceLabel: string,
    options?: { readonly externalSourceFormat?: ExternalSourceFormat },
  ): void {
    abortActiveDeepLinkFetch()
    cancelPendingRecoveryTimers()
    const fallbackLayer =
      imported.rootLayerIds[imported.rootLayerIds.length - 1] ?? imported.rootLayerIds[0]
    if (fallbackLayer === undefined) return
    externalSourceFormatRef.current = options?.externalSourceFormat ?? null
    setHistory(createHistory({ document: imported, activeLayerId: fallbackLayer }))
    applyImmediateZoomPan(computeFitZoom(imported.canvas.width, imported.canvas.height), {
      x: 0,
      y: 0,
    })
    setSelection(null)
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    setLinePolylineSession(null)
    linePolylineSessionRef.current = null
    setTransformSession(null)
    transformSessionRef.current = null
    setGalleryOpen(false)
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    notify(`Loaded "${imported.meta.title}" (${sourceLabel})`)
  }

  function handleRestoreRecovery(): void {
    if (recoveryCandidate === null) return
    abortActiveDeepLinkFetch()
    cancelPendingRecoveryTimers()
    const doc = deserializeDocument(recoveryCandidate.documentJson)
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    if (doc === null) {
      notify('Could not parse crash recovery snapshot')
      return
    }
    handleOpenLoadedDocument(doc, 'Recovered unsaved work')
  }

  function handleDiscardRecovery(): void {
    cancelPendingRecoveryTimers()
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    notify('Discarded recovery snapshot')
  }

  function handleExportPx(): void {
    try {
      externalSourceFormatRef.current = null
      const targetDoc = docWithLiveStats()
      const bytes = encodePxBinary(targetDoc)
      const blob = new Blob(
        [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
        { type: 'application/octet-stream' },
      )
      downloadBlob(blob, exportFilename(targetDoc.meta.title, 'px'))
      notify('Exported native .px project')
    } catch (error) {
      notify(error instanceof Error ? error.message : '.px export failed')
    }
  }

  function handleImportPxBytes(bytes: Uint8Array, fileName: string): void {
    try {
      const lower = fileName.toLowerCase()
      const titleHint = fileName.replace(/\.[^.]+$/, '') || 'Imported'
      const isAse = lower.endsWith('.ase') || lower.endsWith('.aseprite')
      const isPsd = lower.endsWith('.psd')
      const doc = isAse
        ? decodeAsepriteDocument(bytes, titleHint)
        : isPsd
          ? decodePsdDocument(bytes, titleHint)
          : decodePxBinary(bytes, fileName)
      handleOpenLoadedDocument(doc, fileName, {
        externalSourceFormat: isAse ? 'aseprite' : isPsd ? 'psd' : null,
      })
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Invalid project file')
    }
  }

  function handleExportAseprite(): void {
    try {
      const bytes = encodeAsepriteBytes(documentModel)
      const blob = new Blob(
        [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
        { type: 'application/octet-stream' },
      )
      downloadBlob(blob, exportFilename(documentModel.meta.title, 'aseprite'))
      notify('Exported .aseprite project')
    } catch (error) {
      notify(error instanceof Error ? error.message : '.aseprite export failed')
    }
  }

  function handleExportPsd(): void {
    try {
      const bytes = encodePsdBytes(documentModel)
      const blob = new Blob(
        [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
        { type: 'application/octet-stream' },
      )
      downloadBlob(blob, exportFilename(documentModel.meta.title, 'psd'))
      notify('Exported Photoshop .psd')
    } catch (error) {
      notify(error instanceof Error ? error.message : '.psd export failed')
    }
  }

  function handleOpenProjectFile(file: File): void {
    const lower = file.name.toLowerCase()
    if (
      lower.endsWith('.px') ||
      lower.endsWith('.pxsq') ||
      lower.endsWith('.ase') ||
      lower.endsWith('.aseprite') ||
      lower.endsWith('.psd')
    ) {
      void file.arrayBuffer().then((buf) => {
        handleImportPxBytes(new Uint8Array(buf), file.name)
      })
      return
    }
    void file.text().then((text) => {
      const doc = deserializeDocument(text)
      if (doc === null) {
        notify(`Unsupported or corrupt project file "${file.name}"`)
        return
      }
      handleOpenLoadedDocument(doc, file.name)
    })
  }

  function handleSaveProjectCopy(): void {
    const targetDoc = docWithLiveStats()
    const json = serializeDocument(targetDoc)
    const blob = new Blob([json], { type: 'application/json' })
    downloadBlob(blob, exportFilename(targetDoc.meta.title, 'pxlb.json'))
    notify('Saved local copy (.pxlb.json)')
  }

  async function handleSyncProjectFile(): Promise<void> {
    const pickerWin = window as unknown as {
      showSaveFilePicker?: (opts?: unknown) => Promise<FileSystemFileHandle>
      showOpenFilePicker?: (opts?: unknown) => Promise<FileSystemFileHandle[]>
    }
    if (typeof pickerWin.showSaveFilePicker === 'function') {
      try {
        let handle = syncedFileHandleRef.current
        if (handle === null) {
          handle = await pickerWin.showSaveFilePicker({
            suggestedName: exportFilename(documentModel.meta.title, 'px'),
            types: [
              {
                description: 'Pixquare Native (.px)',
                accept: { 'application/octet-stream': ['.px'] },
              },
              {
                description: 'PXLB Project (.pxlb.json)',
                accept: { 'application/json': ['.pxlb.json', '.json'] },
              },
            ],
          })
          syncedFileHandleRef.current = handle
          setSyncedFileName(handle.name)
        } else {
          const existingFile = await handle.getFile()
          const prevMeta = getFileSyncMeta(documentModel.id)
          if (
            prevMeta !== null &&
            hasFileSyncConflict(
              documentModel.id,
              existingFile.lastModified,
              documentModel.meta.updatedAt,
            )
          ) {
            const diskBytes = new Uint8Array(await existingFile.arrayBuffer())
            setSyncConflict({
              filename: handle.name,
              bytes: diskBytes,
              diskLastModified: existingFile.lastModified,
            })
            return
          }
        }
        const targetDoc = docWithLiveStats()
        await writeSyncedFileAndMeta(handle, targetDoc)
        notify(`Synced to "${handle.name}"`)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        notify(err instanceof Error ? err.message : 'Local file sync failed')
      }
      return
    }
    handleExportPx()
  }

  async function handleResolveSyncConflict(choice: 'keep-local' | 'use-disk'): Promise<void> {
    const conflict = syncConflict
    if (conflict === null) return
    setSyncConflict(null)
    if (choice === 'use-disk') {
      const lower = conflict.filename.toLowerCase()
      if (lower.endsWith('.json')) {
        const text = new TextDecoder().decode(conflict.bytes)
        const doc = deserializeDocument(text)
        if (doc !== null) handleOpenLoadedDocument(doc, `${conflict.filename} (disk)`)
      } else {
        handleImportPxBytes(conflict.bytes, conflict.filename)
      }
      return
    }
    const handle = syncedFileHandleRef.current
    if (handle === null) return
    await writeSyncedFileAndMeta(handle, docWithLiveStats())
    notify(`Overwrote "${handle.name}" with local changes`)
  }

  function handleRestoreArtworkBackup(projectId: string, backupId: string): void {
    const backup = artworkBackupsRef.current.backups.find(
      (item) => item.id === backupId && item.projectId === projectId,
    )
    if (backup === undefined) {
      notify('Backup not found')
      return
    }
    const doc = deserializeDocument(backup.documentJson)
    if (doc === null || doc.id !== projectId) {
      notify('Could not read artwork backup')
      return
    }
    if (projectId === documentModel.id) {
      handleOpenLoadedDocument(doc, `backup from ${new Date(backup.createdAt).toLocaleString()}`)
      return
    }
    const entry = galleryEntries.find((item) => item.id === projectId)
    if (entry === undefined) {
      notify('Save the artwork before restoring a backup')
      return
    }
    const pixels = Math.max(1, doc.canvas.width * doc.canvas.height)
    void saveProjectToStudioStorage(
      doc,
      new Uint8ClampedArray(pixels * 4),
      galleryEntries,
      entry.folderId ?? null,
    ).then((res) => {
      setGalleryEntries(res.entries)
      notify(`Restored a backup of "${backup.title}"`)
    })
  }

  function handleDeleteGalleryProject(id: string): void {
    const nextLibrary = removeBackupsForProject(artworkBackupsRef.current, id)
    artworkBackupsRef.current = nextLibrary
    setArtworkBackups(nextLibrary)
    void saveArtworkBackupLibrary(nextLibrary)
    void moveProjectToTrashStorage(id, galleryEntries, trashEntries).then((res) => {
      setGalleryEntries(res.gallery)
      setTrashEntries(res.trash)
      notify('Moved artwork to Trash')
    })
  }

  function handleDuplicateGalleryProject(id: string): void {
    void duplicateProjectInStorage(id, galleryEntries).then((next) => {
      setGalleryEntries(next)
      notify('Duplicated artwork in Gallery')
    })
  }

  function handleRenameGalleryProject(id: string, nextTitle: string): void {
    void renameProjectInStorage(id, nextTitle, galleryEntries).then((next) => {
      setGalleryEntries(next)
      notify(`Renamed artwork to "${nextTitle}"`)
    })
  }

  function handleRestoreTrashProject(id: string): void {
    void restoreProjectFromTrashStorage(
      id,
      galleryEntries,
      trashEntries,
      galleryFoldersRef.current,
    ).then((res) => {
      setGalleryEntries(res.gallery)
      setTrashEntries(res.trash)
      notify('Restored artwork from Trash')
    })
  }

  function handlePermanentDeleteTrashProject(id: string): void {
    void permanentlyDeleteFromTrashStorage(id, trashEntries).then((next) => {
      setTrashEntries(next)
      void listTimelapseStorageStats().then(setTimelapseStats)
      notify('Permanently deleted artwork')
    })
  }

  function handleEmptyTrashProjects(): void {
    void emptyTrashStorage().then((next) => {
      setTrashEntries(next)
      void listTimelapseStorageStats().then(setTimelapseStats)
      notify('Emptied Trash')
    })
  }

  function handleClearAllTimelapse(): void {
    void clearAllTimelapseRecordings().then((stats) => {
      setTimelapseStats(stats)
      notify('Cleared timelapse storage')
    })
  }

  function handleClearProjectTimelapse(projectId: string): void {
    void deleteTimelapseRecording(projectId).then((stats) => {
      setTimelapseStats(stats)
      notify('Cleared artwork timelapse recording')
    })
  }

  function handleCreateGalleryFolder(name: string, parentId?: string | null): void {
    const resolvedParent = parentId !== undefined ? parentId : activeGalleryFolderIdRef.current
    void createGalleryFolderStorage(name, resolvedParent, galleryFoldersRef.current).then((res) => {
      setGalleryFolders(res.folders)
      if (res.created !== null) {
        notify(`Created folder "${res.created.name}"`)
      }
    })
  }

  function handleRenameGalleryFolder(folderId: string, nextName: string): void {
    void renameGalleryFolderStorage(folderId, nextName, galleryFoldersRef.current).then((next) => {
      setGalleryFolders(next)
      const trimmed = nextName.trim()
      if (trimmed) notify(`Renamed folder to "${trimmed}"`)
    })
  }

  function handleDeleteGalleryFolder(folderId: string): void {
    const folderName = galleryFoldersRef.current.find((f) => f.id === folderId)?.name
    void deleteGalleryFolderStorage(
      folderId,
      galleryFoldersRef.current,
      galleryEntriesRef.current,
    ).then((res) => {
      setGalleryFolders(res.folders)
      setGalleryEntries(res.gallery)
      if (activeGalleryFolderIdRef.current === folderId) {
        setActiveGalleryFolderId(res.fallbackParentId)
      }
      notify(folderName ? `Deleted folder "${folderName}"` : 'Deleted folder')
    })
  }

  function handleMoveProjectToFolder(projectId: string, targetFolderId: string | null): void {
    void moveProjectToFolderStorage(
      projectId,
      targetFolderId,
      galleryFoldersRef.current,
      galleryEntriesRef.current,
    ).then((res) => {
      setGalleryEntries(res.gallery)
      if (res.moved !== null) {
        const destName =
          targetFolderId === null
            ? 'Gallery Root'
            : (galleryFoldersRef.current.find((f) => f.id === targetFolderId)?.name ?? 'Folder')
        notify(`Moved "${res.moved.title}" to "${destName}"`)
      }
    })
  }

  function handleMoveGalleryFolder(folderId: string, targetParentId: string | null): void {
    void moveGalleryFolderStorage(folderId, targetParentId, galleryFoldersRef.current).then(
      (res) => {
        setGalleryFolders(res.folders)
        if (res.moved !== null) {
          const destName =
            targetParentId === null
              ? 'Gallery Root'
              : (res.folders.find((f) => f.id === targetParentId)?.name ?? 'Folder')
          notify(`Moved folder "${res.moved.name}" to "${destName}"`)
        }
      },
    )
  }

  return {
    galleryEntries,
    setGalleryEntries,
    trashEntries,
    galleryFolders,
    activeGalleryFolderId,
    setActiveGalleryFolderId,
    storageBackend,
    storageQuotaError,
    setStorageQuotaError,
    recoveryCandidate,
    artworkBackups,
    artworkBackupSummaries: listBackupSummaries(artworkBackups),
    syncedFileName,
    syncConflict,
    setSyncConflict,
    timelapseStats,
    handleClearAllTimelapse,
    handleClearProjectTimelapse,
    refreshStudioStorage,
    createFreshDocument,
    handleCreateDocument,
    flushAutoSaveProject,
    handleSaveProject,
    handleOpenSavedProject,
    handleRestoreArtworkBackup,
    handleOpenLoadedDocument,
    handleRestoreRecovery,
    handleDiscardRecovery,
    handleExportPx,
    handleImportPxBytes,
    handleExportAseprite,
    handleExportPsd,
    handleOpenProjectFile,
    handleSaveProjectCopy,
    handleSyncProjectFile,
    handleResolveSyncConflict,
    handleDeleteGalleryProject,
    handleDuplicateGalleryProject,
    handleRenameGalleryProject,
    handleRestoreTrashProject,
    handlePermanentDeleteTrashProject,
    handleEmptyTrashProjects,
    handleCreateGalleryFolder,
    handleRenameGalleryFolder,
    handleDeleteGalleryFolder,
    handleMoveProjectToFolder,
    handleMoveGalleryFolder,
  }
}
