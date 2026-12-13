import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import {
  DEFAULT_ENGINE_VERSION,
  PIXEL_VERSION_INDEXED8,
  PIXEL_VERSION_RGBA8,
  PROJECT_FORMAT_VERSION,
  type ArtworkStats,
  type PixelColorMode,
  type ProjectDocument,
} from '@pxlb/document'
import { createHistory, type EditorHistory } from '../history'
import {
  PALETTE_PRESETS,
  compositeDocument,
  createEditorDocument,
  type EditorSelection,
  type NewDocumentBackground,
  type Point,
} from '../model'
import { withDocumentStats } from '../stats'
import { CANVAS_MIN_EDGE, canvasLimitMessage, canvasSizeWithinLimit, currentMaxCanvasEdge } from '../canvasLimits'
import { translateActive } from '../locale'
import { parseNewFileDeepLink } from '../deepLink'
import { saveActiveDraftSession } from '../onboarding'
import { editorPathForProject, navigateTo, resolveStudioRoute } from '../routing'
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
  loadCloudSyncDiscoveryRaw,
  loadCloudSyncMetaRaw,
  loadProjectEntriesByIdsFromStorage,
  loadProjectEntryFromStorage,
  saveArtworkBackupLibrary,
  saveCloudSyncDiscoveryRaw,
  saveCloudSyncMetaRaw,
  moveGalleryFolderStorage,
  moveProjectToFolderStorage,
  moveProjectToTrashStorage,
  permanentlyDeleteFromTrashStorage,
  renameGalleryFolderStorage,
  renameProjectInStorage,
  restoreProjectFromTrashStorage,
  saveProjectToStudioStorage,
  setFileSyncMeta,
  upsertProjectEntryInStorage,
  writeRecoverySnapshot,
  type RecoverySnapshotRecord,
} from '../storage'
import type {
  CloudSyncConflict,
  CloudSyncDiscoveryRecord,
  CloudSyncResolutionChoice,
  DriveConnectionState,
  DriveErrorCode,
  PendingDriveMutation,
  ProjectEnvelope,
  ProjectStorageAdapter,
  ProjectSyncMetadata,
  StorageLocationMode,
  SyncStatusState,
} from '../storage/storageContracts'
import {
  IndexedDbWorkingStorageAdapter,
  ProjectSyncManager,
  computeProjectContentHash,
  normalizeCloudSyncMetaMap,
  savedEntryFromEnvelope,
} from '../storage/projectSyncService'
import {
  DRIVE_SESSION_HINT_KEY,
  DriveApiError,
  classifyDriveSignInError,
  getDriveTestAdapterOverride,
  getDriveTestAuthOverride,
  hasStoredDriveSessionHint,
} from '../integrations/driveRuntime'
import type { DriveAuthSnapshot, GoogleDriveProjectStorageAdapter } from '../integrations/googleDriveSync'
import { decodePxBinary, encodePxBinary } from '../pxFormat'
import {
  decodeAsepriteDocument,
  decodePsdDocument,
  encodeAsepriteBytes,
  encodePsdBytes,
} from '../formats'
import { migrateClassicTilemapLayers } from '../tilemap/tilemapEngine'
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

let driveModulePromise: Promise<typeof import('../integrations/googleDriveSync')> | null = null
let loadedDriveModule: typeof import('../integrations/googleDriveSync') | null = null

function getLoadedDriveModule() {
  return loadedDriveModule
}

function loadDriveModule() {
  driveModulePromise ??= import('../integrations/googleDriveSync').then((mod) => {
    loadedDriveModule = mod
    return mod
  })
  return driveModulePromise
}

const idleDriveAdapter: ProjectStorageAdapter = {
  kind: 'google-drive',
  capabilities: { revisions: true, watch: false, autosave: true },
  readProject: async () => null,
  listProjects: async () => [],
  writeProject: async () => {
    throw new DriveApiError('temporarily-unavailable', translateActive('storage.drive.notLoaded'))
  },
  deleteProject: async () => ({
    deleted: false,
    error: translateActive('storage.drive.notLoaded'),
  }),
}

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
  readonly storageLocation?: StorageLocationMode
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
  readonly onResetViewTo2D?: () => void
  readonly notify: (message: string) => void
  readonly setStatus: Dispatch<SetStateAction<string>>
}

function savedEntryToEnvelope(
  entry: SavedProjectEntry,
  fallbackDoc?: ProjectDocument,
): ProjectEnvelope {
  let projectVersion: ProjectEnvelope['projectVersion'] = PROJECT_FORMAT_VERSION
  let pixelVersion: ProjectEnvelope['pixelVersion'] = PIXEL_VERSION_INDEXED8
  let engineVersion: ProjectEnvelope['engineVersion'] = DEFAULT_ENGINE_VERSION
  let metaCreatedAt: string | undefined

  if (fallbackDoc !== undefined && fallbackDoc.id === entry.id) {
    projectVersion = fallbackDoc.projectVersion
    pixelVersion = fallbackDoc.pixelVersion
    engineVersion = fallbackDoc.engineVersion
    metaCreatedAt = fallbackDoc.meta.createdAt
  } else {
    try {
      const parsed = JSON.parse(entry.documentJson) as Partial<ProjectDocument>
      if (parsed.projectVersion === PROJECT_FORMAT_VERSION) projectVersion = parsed.projectVersion
      if (parsed.pixelVersion === PIXEL_VERSION_INDEXED8 || parsed.pixelVersion === PIXEL_VERSION_RGBA8) {
        pixelVersion = parsed.pixelVersion
      }
      if (typeof parsed.engineVersion === 'string') engineVersion = parsed.engineVersion
      if (typeof parsed.meta?.createdAt === 'string') metaCreatedAt = parsed.meta.createdAt
    } catch {
      // Keep safe defaults for legacy/corrupt JSON strings
    }
  }

  return {
    projectVersion,
    pixelVersion,
    engineVersion,
    projectId: entry.id,
    title: entry.title,
    folderId: entry.folderId ?? null,
    createdAt: entry.createdAt ?? metaCreatedAt ?? entry.updatedAt,
    updatedAt: entry.updatedAt,
    width: entry.width,
    height: entry.height,
    layerCount: entry.layerCount,
    frameCount: entry.frameCount,
    thumbnailUrl: entry.thumbnailUrl,
    documentJson:
      entry.documentJson.length > 0
        ? entry.documentJson
        : fallbackDoc !== undefined && fallbackDoc.id === entry.id
          ? serializeDocument(fallbackDoc)
          : '',
  }
}

async function hydrateLocalEnvelopesMap(
  entries: readonly SavedProjectEntry[],
  fallbackDoc?: ProjectDocument,
): Promise<Record<string, ProjectEnvelope>> {
  const missingIds = entries
    .filter(
      (entry) =>
        entry.documentJson.length === 0 &&
        !(fallbackDoc !== undefined && fallbackDoc.id === entry.id),
    )
    .map((entry) => entry.id)
  const hydratedById =
    missingIds.length > 0 ? await loadProjectEntriesByIdsFromStorage(missingIds) : {}
  const envelopes: Record<string, ProjectEnvelope> = {}
  for (const entry of entries) {
    const resolved = hydratedById[entry.id] ?? entry
    envelopes[entry.id] = savedEntryToEnvelope(resolved, fallbackDoc)
  }
  return envelopes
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
  storageLocation = 'device',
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
  onResetViewTo2D,
  notify,
  setStatus,
}: UseStorageAndFileSyncParams) {
  const [galleryEntries, setGalleryEntries] = useState<SavedProjectEntry[]>(() =>
    loadGalleryEntries(),
  )
  const [trashEntries, setTrashEntries] = useState<SavedProjectEntry[]>(() => loadTrashEntries())
  const trashEntriesRef = useRef(trashEntries)
  trashEntriesRef.current = trashEntries
  const [galleryFolders, setGalleryFolders] = useState<GalleryFolder[]>(() => loadGalleryFolders())
  const [artworkBackups, setArtworkBackups] = useState<ArtworkBackupLibrary>(EMPTY_BACKUP_LIBRARY)
  const artworkBackupsRef = useRef(artworkBackups)
  artworkBackupsRef.current = artworkBackups
  const documentRef = useRef(documentModel)
  documentRef.current = documentModel
  const historyPastLengthRef = useRef(historyPastLength)
  historyPastLengthRef.current = historyPastLength
  const storageLocationRef = useRef(storageLocation)
  storageLocationRef.current = storageLocation
  const [activeGalleryFolderId, setActiveGalleryFolderId] = useState<string | null>(null)
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'localstorage'>('indexeddb')
  const [storageInitialized, setStorageInitialized] = useState(false)
  const [deepLinkActive, setDeepLinkActive] = useState(
    () => newFileDeepLinkStarted || parseNewFileDeepLink(window.location.href).kind !== 'absent',
  )
  const [lastSavedSignature, setLastSavedSignature] = useState<string>('')
  const [storageQuotaError, setStorageQuotaError] = useState<string | null>(null)
  const [recoveryCandidate, setRecoveryCandidate] = useState<RecoverySnapshotRecord | null>(null)
  const [syncedFileName, setSyncedFileName] = useState<string | null>(null)
  const [syncConflict, setSyncConflict] = useState<SyncConflictState | null>(null)
  const [timelapseStats, setTimelapseStats] = useState<TimelapseStorageStats>(EMPTY_TIMELAPSE_STATS)

  const [driveConnectionState, setDriveConnectionState] = useState<DriveConnectionState>(() => {
    const override = getDriveTestAuthOverride()
    if (override !== null) {
      const expired =
        override.tokenExpiresAt !== undefined && Date.now() >= override.tokenExpiresAt
      if (override.connectionState) return override.connectionState as DriveConnectionState
      if (override.signedIn && !expired) return 'connected' as DriveConnectionState
      if (override.email || expired) return 'auth-expired' as DriveConnectionState
      return 'not-connected' as DriveConnectionState
    }
    return (hasStoredDriveSessionHint() ? 'restoring' : 'not-connected') as DriveConnectionState
  })
  const driveConnectionStateRef = useRef<DriveConnectionState>(driveConnectionState)
  driveConnectionStateRef.current = driveConnectionState
  const [driveConnectionReason, setDriveConnectionReason] = useState<string | null>(
    () => getDriveTestAuthOverride()?.reason ?? null,
  )
  const driveConnectionReasonRef = useRef<string | null>(driveConnectionReason)
  driveConnectionReasonRef.current = driveConnectionReason
  const [driveNeedsAuth, setDriveNeedsAuth] = useState<boolean>(() => {
    const override = getDriveTestAuthOverride()
    if (override !== null) {
      const expired =
        override.tokenExpiresAt !== undefined && Date.now() >= override.tokenExpiresAt
      return !(override.signedIn && !expired)
    }
    return !hasStoredDriveSessionHint()
  })
  const driveNeedsAuthRef = useRef(driveNeedsAuth)
  driveNeedsAuthRef.current = driveNeedsAuth
  const [driveSigningIn, setDriveSigningIn] = useState(false)
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(
    () => getDriveTestAuthOverride()?.email ?? null,
  )
  const driveUserEmailRef = useRef<string | null>(driveUserEmail)
  driveUserEmailRef.current = driveUserEmail
  const driveUserUidRef = useRef<string | null>(getDriveTestAuthOverride()?.uid ?? null)
  const cloudDiscoveryRef = useRef<CloudSyncDiscoveryRecord | null>(null)
  const [cloudMetaReady, setCloudMetaReady] = useState(false)
  const storageAndMetaReadyRef = useRef(false)
  const syncInFlightPromiseRef = useRef<Promise<void> | null>(null)
  const driveSyncLockRef = useRef<Promise<void>>(Promise.resolve())
  const driveFlushTimersRef = useRef<Map<string, number>>(new Map())
  const pendingDriveFlushRef = useRef<
    Map<string, { readonly entry: SavedProjectEntry; readonly fallbackDoc?: ProjectDocument }>
  >(new Map())
  const lastAutoSyncSignatureRef = useRef<string | null>(null)
  const backoffTimerRef = useRef<number | null>(null)
  const backoffAttemptRef = useRef(0)

  const [syncMetaByProject, setSyncMetaByProject] = useState<Readonly<Record<string, ProjectSyncMetadata>>>(
    {},
  )
  const [driveSyncStatus, setDriveSyncStatus] = useState<SyncStatusState>({
    state: 'idle',
    pendingCount: 0,
  })
  const [cloudSyncConflict, setCloudSyncConflict] = useState<CloudSyncConflict | null>(null)
  const [pendingDriveMutation, setPendingDriveMutation] = useState<PendingDriveMutation | null>(null)

  const workingStorageRef = useRef<IndexedDbWorkingStorageAdapter | null>(null)
  if (workingStorageRef.current === null) {
    workingStorageRef.current = new IndexedDbWorkingStorageAdapter()
  }
  const defaultDriveAdapterRef = useRef<GoogleDriveProjectStorageAdapter | null>(null)
  const syncManagerRef = useRef<ProjectSyncManager | null>(null)
  if (syncManagerRef.current === null) {
    syncManagerRef.current = new ProjectSyncManager({
      adapter: getDriveTestAdapterOverride() ?? idleDriveAdapter,
      workingStorage: workingStorageRef.current,
      onPersistMeta: (meta) => {
        setSyncMetaByProject({ ...meta })
        void saveCloudSyncMetaRaw(meta)
      },
    })
  }

  const clearBackoffRetry = useCallback(() => {
    if (backoffTimerRef.current !== null) {
      window.clearTimeout(backoffTimerRef.current)
      backoffTimerRef.current = null
    }
  }, [])

  const applyDriveConnectionState = useCallback(
    (nextState: DriveConnectionState, reason?: string | null) => {
      driveConnectionStateRef.current = nextState
      setDriveConnectionState(nextState)
      setDriveConnectionReason(reason ?? null)
      const needsInteractive =
        nextState === 'not-connected' ||
        nextState === 'auth-expired' ||
        nextState === 'permission-required' ||
        nextState === 'access-denied'
      driveNeedsAuthRef.current = needsInteractive
      setDriveNeedsAuth(needsInteractive)
      if (needsInteractive) {
        clearBackoffRetry()
        backoffAttemptRef.current = 0
      }
    },
    [clearBackoffRetry],
  )

  const mapErrorCodeToState = useCallback((code?: DriveErrorCode): DriveConnectionState => {
    if (code === 'permission-required') return 'permission-required'
    if (code === 'access-denied') return 'access-denied'
    if (code === 'temporarily-unavailable') return 'temporarily-unavailable'
    return 'auth-expired'
  }, [])

  const refreshCloudSyncUiState = useCallback(() => {
    const mgr = syncManagerRef.current
    if (mgr === null) return
    setSyncMetaByProject({ ...mgr.getAllMetadata() })
    setDriveSyncStatus(mgr.status())
    setCloudSyncConflict(mgr.getConflict())
  }, [])

  const refreshCloudSyncUiStateRef = useRef(refreshCloudSyncUiState)
  refreshCloudSyncUiStateRef.current = refreshCloudSyncUiState

  const resolveActiveDriveAdapter = useCallback(async () => {
    const mgr = syncManagerRef.current!
    const override = getDriveTestAdapterOverride()
    if (override !== null) {
      mgr.setAdapter(override)
      return override
    }
    if (defaultDriveAdapterRef.current === null) {
      const drive = await loadDriveModule()
      defaultDriveAdapterRef.current = new drive.GoogleDriveProjectStorageAdapter()
    }
    mgr.setAdapter(defaultDriveAdapterRef.current)
    return defaultDriveAdapterRef.current
  }, [])

  const applyPulledEnvelopesLocally = useCallback(
    async (envelopes: readonly ProjectEnvelope[], activateMatch: boolean) => {
      for (const envelope of envelopes) {
        const entry = savedEntryFromEnvelope(envelope)
        const nextEntries = await upsertProjectEntryInStorage(entry, galleryEntriesRef.current)
        galleryEntriesRef.current = nextEntries
        setGalleryEntries(nextEntries)
        if (activateMatch && envelope.projectId === documentRef.current.id) {
          const doc = deserializeDocument(envelope.documentJson)
          if (doc !== null) {
            const fallbackLayer =
              doc.rootLayerIds[doc.rootLayerIds.length - 1] ?? doc.rootLayerIds[0]
            if (fallbackLayer !== undefined) {
              setHistory(createHistory({ document: doc, activeLayerId: fallbackLayer }))
            }
          }
        }
      }
    },
    [setHistory],
  )

  const syncDriveNowRef = useRef<
    ((opts?: { readonly silentIfIdle?: boolean; readonly notifyOnError?: boolean }) => Promise<void>) | null
  >(null)
  const reconcileStartupRef = useRef<(() => Promise<void>) | null>(null)

  const scheduleBoundedBackoffRetry = useCallback(() => {
    if (backoffTimerRef.current !== null) return
    if (storageLocationRef.current !== 'google-drive') return
    const state = driveConnectionStateRef.current
    if (
      state === 'not-connected' ||
      state === 'auth-expired' ||
      state === 'permission-required' ||
      state === 'access-denied'
    ) {
      return
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    const delays = [2000, 5000] as const
    const attempt = backoffAttemptRef.current
    if (attempt >= delays.length) return
    backoffAttemptRef.current = attempt + 1
    backoffTimerRef.current = window.setTimeout(() => {
      backoffTimerRef.current = null
      if (storageLocationRef.current === 'google-drive') {
        const activeUid = driveUserUidRef.current
        const discoveryDone =
          activeUid !== null && cloudDiscoveryRef.current?.uid === activeUid
        if (discoveryDone && reconcileStartupRef.current) {
          void reconcileStartupRef.current()
        } else {
          void syncDriveNowRef.current?.({ silentIfIdle: true })
        }
      }
    }, delays[attempt])
  }, [])

  const enqueueDriveSyncOp = useCallback(<T>(task: () => Promise<T>): Promise<T> => {
    const run = driveSyncLockRef.current.catch(() => undefined).then(task)
    driveSyncLockRef.current = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }, [])

  const executeQueuedProjectFlush = useCallback(
    async (projectId: string, suppressConflictModal = false): Promise<void> => {
      return enqueueDriveSyncOp(async () => {
        if (storageLocationRef.current !== 'google-drive') return
        const mgr = syncManagerRef.current
        if (mgr === null) return
        await resolveActiveDriveAdapter()

        const curState = driveConnectionStateRef.current
        if (
          !storageAndMetaReadyRef.current ||
          curState === 'not-connected' ||
          curState === 'restoring' ||
          curState === 'auth-expired' ||
          curState === 'permission-required' ||
          curState === 'access-denied'
        ) {
          return
        }

        const pending = pendingDriveFlushRef.current.get(projectId)
        const latestGalleryEntry = galleryEntriesRef.current.find((g) => g.id === projectId)
        let entry = latestGalleryEntry ?? pending?.entry
        if (!entry) return
        pendingDriveFlushRef.current.delete(projectId)

        const fallbackDoc =
          pending?.fallbackDoc?.id === projectId
            ? pending.fallbackDoc
            : documentRef.current.id === projectId
              ? documentRef.current
              : undefined
        if (entry.documentJson.length === 0) {
          if (pending?.entry !== undefined && pending.entry.documentJson.length > 0) {
            entry = pending.entry
          } else if (fallbackDoc === undefined) {
            const loaded = await loadProjectEntryFromStorage(projectId)
            if (loaded !== null) entry = loaded
          }
        }
        const envelope = savedEntryToEnvelope(entry, fallbackDoc)
        const prevMeta = mgr.getProjectMetadata(projectId)
        const currentHash = computeProjectContentHash(envelope)
        if (
          prevMeta !== null &&
          prevMeta.lastSyncedRevision !== undefined &&
          prevMeta.lastSyncedContentHash === currentHash &&
          !prevMeta.pendingSync
        ) {
          return
        }

        const res = await mgr.flush(projectId, () => envelope, {
          ...(suppressConflictModal ? { suppressIfDismissedRevision: true } : {}),
        })
        if (res.outcome === 'auth-required') {
          applyDriveConnectionState(mapErrorCodeToState(res.errorCode), res.reason)
        } else if (res.outcome === 'queued' && res.errorCode) {
          applyDriveConnectionState(mapErrorCodeToState(res.errorCode), res.reason)
          if (res.errorCode === 'temporarily-unavailable') {
            scheduleBoundedBackoffRetry()
          }
        } else if (res.outcome === 'synced') {
          backoffAttemptRef.current = 0
          clearBackoffRetry()
          applyDriveConnectionState('connected')
        } else if (res.outcome === 'conflict') {
          notify(translateActive('msg.driveConflictFound', { title: entry.title }))
        }
        refreshCloudSyncUiState()
      })
    },
    [
      applyDriveConnectionState,
      clearBackoffRetry,
      enqueueDriveSyncOp,
      mapErrorCodeToState,
      notify,
      refreshCloudSyncUiState,
      resolveActiveDriveAdapter,
      scheduleBoundedBackoffRetry,
    ],
  )

  const flushEntryToDriveIfEnabled = useCallback(
    async (
      entry: SavedProjectEntry,
      fallbackDoc?: ProjectDocument,
      opts?: { readonly immediate?: boolean; readonly suppressConflictModal?: boolean },
    ): Promise<void> => {
      if (storageLocationRef.current !== 'google-drive') return
      const mgr = syncManagerRef.current
      const workingStorage = workingStorageRef.current
      if (mgr === null || workingStorage === null) return
      const envelope = savedEntryToEnvelope(entry, fallbackDoc)

      const prevMeta = mgr.getProjectMetadata(entry.id)
      const contentHash = computeProjectContentHash(envelope)
      if (
        prevMeta !== null &&
        prevMeta.lastSyncedRevision !== undefined &&
        prevMeta.lastSyncedContentHash === contentHash &&
        !prevMeta.pendingSync
      ) {
        return
      }

      // Mark pending & bump localRevision synchronously right after local save so a sudden reload
      // cannot miss uncommitted local edits.
      mgr.markDirty(entry.id)
      refreshCloudSyncUiState()

      pendingDriveFlushRef.current.set(entry.id, {
        entry,
        ...(fallbackDoc !== undefined ? { fallbackDoc } : {}),
      })

      await workingStorage.appendJournal({
        id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        projectId: entry.id,
        kind: 'snapshot',
        timestamp: entry.updatedAt,
        envelope,
      })

      const existingTimer = driveFlushTimersRef.current.get(entry.id)
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer)
        driveFlushTimersRef.current.delete(entry.id)
      }

      const curState = driveConnectionStateRef.current
      if (
        !storageAndMetaReadyRef.current ||
        curState === 'not-connected' ||
        curState === 'restoring' ||
        curState === 'auth-expired' ||
        curState === 'permission-required' ||
        curState === 'access-denied'
      ) {
        return
      }

      await resolveActiveDriveAdapter()

      if (opts?.immediate) {
        await executeQueuedProjectFlush(entry.id, opts.suppressConflictModal)
        return
      }

      // Debounce rapid drawing strokes into coalesced remote uploads while keeping
      // IndexedDB local saves completely immediate.
      const timer = window.setTimeout(() => {
        driveFlushTimersRef.current.delete(entry.id)
        void executeQueuedProjectFlush(entry.id, opts?.suppressConflictModal ?? true)
      }, 1400)
      driveFlushTimersRef.current.set(entry.id, timer)
    },
    [
      executeQueuedProjectFlush,
      refreshCloudSyncUiState,
      resolveActiveDriveAdapter,
    ],
  )

  const syncDriveNowInternal = useCallback(
    async (opts?: {
      readonly silentIfIdle?: boolean
      readonly notifyOnError?: boolean
    }): Promise<void> => {
      if (storageLocationRef.current !== 'google-drive') return
      if (!storageAndMetaReadyRef.current) return
      if (syncInFlightPromiseRef.current !== null) {
        return syncInFlightPromiseRef.current
      }

      for (const [id, timer] of driveFlushTimersRef.current.entries()) {
        window.clearTimeout(timer)
        driveFlushTimersRef.current.delete(id)
      }

      const runPromise = enqueueDriveSyncOp(async () => {
        const mgr = syncManagerRef.current
        if (mgr === null) return
        const curState = driveConnectionStateRef.current
        if (
          curState === 'not-connected' &&
          getDriveTestAdapterOverride() === null &&
          getDriveTestAuthOverride() === null &&
          !hasStoredDriveSessionHint()
        ) {
          if (!opts?.silentIfIdle) {
            notify(translateActive('storage.drive.needsSignIn'))
          }
          return
        }
        await resolveActiveDriveAdapter()

        if (
          opts?.silentIfIdle &&
          (curState === 'permission-required' || curState === 'access-denied')
        ) {
          return
        }

        const drive = await loadDriveModule()
        const token = await drive.getDriveAccessToken({ allowSilentRefresh: true })
        if (token === null) {
          const fallbackState: DriveConnectionState =
            curState === 'permission-required' ||
            curState === 'access-denied' ||
            curState === 'temporarily-unavailable'
              ? curState
              : driveUserEmailRef.current !== null
                ? 'auth-expired'
                : 'not-connected'
          applyDriveConnectionState(fallbackState, driveConnectionReasonRef.current)
          refreshCloudSyncUiState()
          if (!opts?.silentIfIdle) {
            notify(
              fallbackState === 'permission-required'
                ? translateActive('storage.drive.status.permissionRequired')
                : fallbackState === 'access-denied'
                  ? driveConnectionReasonRef.current === 'accessNotConfigured' ||
                    driveConnectionReasonRef.current === 'apiDisabled'
                    ? translateActive('storage.drive.status.apiDisabled')
                    : translateActive('storage.drive.status.accessDenied')
                  : fallbackState === 'temporarily-unavailable'
                    ? translateActive('storage.drive.status.temporarilyUnavailable')
                    : translateActive('storage.drive.needsSignIn'),
            )
          }
          return
        }

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          applyDriveConnectionState('temporarily-unavailable', 'offline')
          refreshCloudSyncUiState()
          if (!opts?.silentIfIdle) {
            notify(translateActive('msg.driveQueuedOffline'))
          }
          return
        }

        applyDriveConnectionState('syncing')
        setDriveSyncStatus((curr) => ({ ...curr, state: 'syncing' }))

        const localEnvelopesById = await hydrateLocalEnvelopesMap(
          galleryEntriesRef.current,
          documentRef.current,
        )

        const pullRes = await mgr.pullRemoteUpdates(localEnvelopesById, {
          includeDismissed: !opts?.silentIfIdle,
        })
        if (pullRes.errorCode) {
          const nextErrState = mapErrorCodeToState(pullRes.errorCode)
          const preservedReason =
            pullRes.errorMessage?.includes('not been used in project') ||
            pullRes.errorMessage?.includes('disabled') ||
            pullRes.errorMessage?.includes('accessNotConfigured')
              ? 'accessNotConfigured'
              : (pullRes.errorMessage ?? driveConnectionReasonRef.current)
          applyDriveConnectionState(nextErrState, preservedReason)
          refreshCloudSyncUiState()
          if (pullRes.errorCode === 'temporarily-unavailable') {
            scheduleBoundedBackoffRetry()
          }
          if (!opts?.silentIfIdle || opts?.notifyOnError) {
            notify(
              preservedReason === 'accessNotConfigured'
                ? translateActive('storage.drive.status.apiDisabled')
                : pullRes.errorCode === 'permission-required'
                  ? translateActive('storage.drive.status.permissionRequired')
                  : (pullRes.errorMessage ??
                    translateActive('storage.drive.status.temporarilyUnavailable')),
            )
          }
          return
        }

        if (pullRes.updatedEnvelopes.length > 0) {
          await applyPulledEnvelopesLocally(
            pullRes.updatedEnvelopes,
            historyPastLengthRef.current === 0,
          )
        }
        if (pullRes.conflict !== null) {
          applyDriveConnectionState('connected')
          refreshCloudSyncUiState()
          notify(translateActive('msg.driveConflictFound', { title: pullRes.conflict.title }))
          return
        }

        const refreshedEnvelopes = await hydrateLocalEnvelopesMap(
          galleryEntriesRef.current,
          documentRef.current,
        )
        for (const entry of galleryEntriesRef.current) {
          const meta = mgr.getProjectMetadata(entry.id)
          if (meta?.lastSyncedRevision === undefined) {
            mgr.markDirty(entry.id)
          }
          localEnvelopesById[entry.id] = refreshedEnvelopes[entry.id]!
        }

        const queueRes = await mgr.flushPendingQueue((id) => localEnvelopesById[id] ?? null, {
          suppressIfDismissedRevision: Boolean(opts?.silentIfIdle),
        })
        if (queueRes.authRequired) {
          applyDriveConnectionState(mapErrorCodeToState(queueRes.errorCode), queueRes.errorMessage)
          refreshCloudSyncUiState()
          if (!opts?.silentIfIdle || opts?.notifyOnError) {
            notify(
              queueRes.errorCode === 'permission-required'
                ? translateActive('storage.drive.status.permissionRequired')
                : translateActive('storage.drive.needsSignIn'),
            )
          }
          return
        }
        if (queueRes.errorCode) {
          applyDriveConnectionState(mapErrorCodeToState(queueRes.errorCode), queueRes.errorMessage)
          refreshCloudSyncUiState()
          if (queueRes.errorCode === 'temporarily-unavailable') {
            scheduleBoundedBackoffRetry()
          }
          if (!opts?.silentIfIdle || opts?.notifyOnError) {
            notify(
              queueRes.errorMessage ?? translateActive('storage.drive.status.temporarilyUnavailable'),
            )
          }
          return
        }

        backoffAttemptRef.current = 0
        clearBackoffRetry()
        applyDriveConnectionState('connected')
        refreshCloudSyncUiState()

        const activeUid = driveUserUidRef.current
        if (activeUid) {
          const discoveryRecord: CloudSyncDiscoveryRecord = {
            uid: activeUid,
            discoveredAt: new Date().toISOString(),
          }
          cloudDiscoveryRef.current = discoveryRecord
          void saveCloudSyncDiscoveryRaw(discoveryRecord)
        }

        if (queueRes.conflict !== null) {
          notify(translateActive('msg.driveConflictFound', { title: queueRes.conflict.title }))
          return
        }
        if (!opts?.silentIfIdle) {
          if (
            queueRes.queuedIds.length > 0 &&
            typeof navigator !== 'undefined' &&
            navigator.onLine === false
          ) {
            notify(translateActive('msg.driveQueuedOffline'))
          } else {
            notify(
              translateActive('msg.driveSyncedCount', {
                count: pullRes.updatedEnvelopes.length + queueRes.syncedIds.length,
              }),
            )
          }
        }
      }).finally(() => {
        syncInFlightPromiseRef.current = null
      })

      syncInFlightPromiseRef.current = runPromise
      return runPromise
    },
    [
      applyDriveConnectionState,
      applyPulledEnvelopesLocally,
      clearBackoffRetry,
      enqueueDriveSyncOp,
      mapErrorCodeToState,
      notify,
      refreshCloudSyncUiState,
      resolveActiveDriveAdapter,
      scheduleBoundedBackoffRetry,
    ],
  )
  syncDriveNowRef.current = syncDriveNowInternal

  const reconcileDriveOnStartup = useCallback(async (): Promise<void> => {
    if (storageLocationRef.current !== 'google-drive') return
    if (!storageAndMetaReadyRef.current) return
    if (syncInFlightPromiseRef.current !== null) {
      return syncInFlightPromiseRef.current
    }

    const runPromise = enqueueDriveSyncOp(async () => {
      const mgr = syncManagerRef.current
      if (mgr === null) return
      const curState = driveConnectionStateRef.current
      if (
        curState === 'not-connected' &&
        getDriveTestAdapterOverride() === null &&
        getDriveTestAuthOverride() === null &&
        !hasStoredDriveSessionHint()
      ) {
        return
      }
      await resolveActiveDriveAdapter()

      if (curState === 'permission-required' || curState === 'access-denied') {
        return
      }

      const drive = await loadDriveModule()
      const token = await drive.getDriveAccessToken({ allowSilentRefresh: true })
      if (token === null) {
        const fallbackState: DriveConnectionState =
          (curState as DriveConnectionState) === 'permission-required' ||
          (curState as DriveConnectionState) === 'access-denied' ||
          (curState as DriveConnectionState) === 'temporarily-unavailable'
            ? curState
            : driveUserEmailRef.current !== null
              ? 'auth-expired'
              : 'not-connected'
        applyDriveConnectionState(fallbackState, driveConnectionReasonRef.current)
        refreshCloudSyncUiState()
        return
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        applyDriveConnectionState('temporarily-unavailable', 'offline')
        refreshCloudSyncUiState()
        return
      }

      const localEnvelopesById = await hydrateLocalEnvelopesMap(
        galleryEntriesRef.current,
        documentRef.current,
      )

      const urlProjectId =
        typeof window !== 'undefined'
          ? new URL(window.location.href).searchParams.get('project')
          : null
      const activeProjectId = urlProjectId || documentRef.current.id

      const recRes = await mgr.reconcileStartup(localEnvelopesById, {
        activeProjectId,
        onStateChange: () => {
          refreshCloudSyncUiStateRef.current()
        },
      })

      if (recRes.errorCode) {
        const nextErrState = mapErrorCodeToState(recRes.errorCode)
        const preservedReason =
          recRes.errorMessage?.includes('not been used in project') ||
          recRes.errorMessage?.includes('disabled') ||
          recRes.errorMessage?.includes('accessNotConfigured')
            ? 'accessNotConfigured'
            : (recRes.errorMessage ?? driveConnectionReasonRef.current)
        applyDriveConnectionState(nextErrState, preservedReason)
        refreshCloudSyncUiState()
        if (recRes.errorCode === 'temporarily-unavailable') {
          scheduleBoundedBackoffRetry()
        }
        return
      }

      if (recRes.updatedEnvelopes.length > 0) {
        await applyPulledEnvelopesLocally(
          recRes.updatedEnvelopes,
          historyPastLengthRef.current === 0,
        )
      }

      if (recRes.conflict !== null) {
        applyDriveConnectionState('connected')
        refreshCloudSyncUiState()
        notify(translateActive('msg.driveConflictFound', { title: recRes.conflict.title }))
        return
      }

      backoffAttemptRef.current = 0
      clearBackoffRetry()
      applyDriveConnectionState('connected')
      refreshCloudSyncUiState()

      const activeUid = driveUserUidRef.current
      if (activeUid && cloudDiscoveryRef.current?.uid !== activeUid) {
        const discoveryRecord: CloudSyncDiscoveryRecord = {
          uid: activeUid,
          discoveredAt: new Date().toISOString(),
        }
        cloudDiscoveryRef.current = discoveryRecord
        void saveCloudSyncDiscoveryRaw(discoveryRecord)
      }
    }).finally(() => {
      syncInFlightPromiseRef.current = null
    })

    syncInFlightPromiseRef.current = runPromise
    return runPromise
  }, [
    applyDriveConnectionState,
    applyPulledEnvelopesLocally,
    clearBackoffRetry,
    enqueueDriveSyncOp,
    mapErrorCodeToState,
    notify,
    refreshCloudSyncUiState,
    resolveActiveDriveAdapter,
    scheduleBoundedBackoffRetry,
  ])
  reconcileStartupRef.current = reconcileDriveOnStartup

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

  // P1-1: Initialize IndexedDB storage, cloud sync metadata & crash recovery check on mount
  useEffect(() => {
    let active = true
    const hasDeepLinkLaunch = parseNewFileDeepLink(window.location.href).kind === 'ready'
    if (hasDeepLinkLaunch) {
      deepLinkSuppressRecovery = true
    }
    void initStudioStorage().then(async (res) => {
      if (!active) return
      setStorageBackend(res.backend)
      if (res.gallery.length > 0) {
        galleryEntriesRef.current = res.gallery
        setGalleryEntries(res.gallery)
      }
      if (res.trash.length > 0) setTrashEntries(res.trash)
      setGalleryFolders(res.folders)
      setArtworkBackups(res.backups)
      if (
        !deepLinkSuppressRecovery &&
        resolveStudioRoute(window.location.pathname) === 'editor' &&
        res.recovery !== null &&
        res.recovery.dirty
      ) {
        const activeDoc = documentRef.current
        const isIdenticalActiveDoc =
          res.recovery.projectId === activeDoc.id &&
          res.recovery.documentJson === serializeDocument(activeDoc)
        if (isIdenticalActiveDoc) {
          void clearRecoverySnapshot()
        } else {
          setRecoveryCandidate(res.recovery)
        }
      }

      const [rawMeta, discovery] = await Promise.all([
        loadCloudSyncMetaRaw(),
        loadCloudSyncDiscoveryRaw(),
      ])
      if (!active) return
      cloudDiscoveryRef.current = discovery
      if (syncManagerRef.current !== null) {
        const meta = normalizeCloudSyncMetaMap(rawMeta)
        syncManagerRef.current.replaceMetadata(meta)
        const needsReconcile =
          res.gallery.length > 0 &&
          (storageLocationRef.current === 'google-drive' || Object.keys(meta).length > 0)
        if (needsReconcile) {
          const entriesForBaseline = res.gallery.filter((entry) => meta[entry.id] !== undefined)
          const initialEnvelopes = await hydrateLocalEnvelopesMap(
            entriesForBaseline,
            documentRef.current,
          )
          if (!active) return
          syncManagerRef.current.reconcileLocalBaselines(initialEnvelopes)
        }
        refreshCloudSyncUiState()
      }
      storageAndMetaReadyRef.current = true
      setCloudMetaReady(true)
      setStorageInitialized(true)
      void listTimelapseStorageStats().then((stats) => {
        if (active) setTimelapseStats(stats)
      })
    })
    return () => {
      active = false
    }
  }, [refreshCloudSyncUiState])

  // Google Drive auth & online/offline/multi-tab queue replay lifecycle (mount-only subscription)
  useEffect(() => {
    let unsubscribe = () => {}
    let cancelled = false
    const shouldAttach =
      storageLocation === 'google-drive' ||
      hasStoredDriveSessionHint() ||
      getDriveTestAuthOverride() !== null ||
      getDriveTestAdapterOverride() !== null
    if (shouldAttach) {
      void loadDriveModule().then((drive) => {
        if (cancelled) return
        unsubscribe = drive.initDriveAuth((snap: DriveAuthSnapshot) => {
      if (snap.accountSwitched) {
        clearBackoffRetry()
        backoffAttemptRef.current = 0
        lastAutoSyncSignatureRef.current = null
        cloudDiscoveryRef.current = null
        void saveCloudSyncDiscoveryRaw(null)
        syncManagerRef.current?.clearAccountRemoteBindings()
        refreshCloudSyncUiStateRef.current()
      }

      // Preserve user email across restoring/expired/permission errors; clear only when signed out
      driveUserUidRef.current = snap.user?.uid ?? null
      setDriveUserEmail(snap.user?.email ?? snap.user?.displayName ?? null)
      const prevReason = driveConnectionReasonRef.current
      const preserveInteractiveReason =
        snap.state === 'not-connected' &&
        snap.reason === undefined &&
        driveConnectionStateRef.current === 'not-connected' &&
        prevReason !== null &&
        (prevReason === 'popup_blocked' ||
          prevReason === 'popup_cancelled' ||
          prevReason === 'auth_config_error' ||
          prevReason === 'network_error' ||
          prevReason.startsWith('unauthorized_domain:') ||
          prevReason.startsWith('sign_in_error:'))
      applyDriveConnectionState(
        snap.state,
        preserveInteractiveReason ? prevReason : (snap.reason ?? null),
      )

      if (snap.state === 'not-connected' && snap.user === null) {
        lastAutoSyncSignatureRef.current = null
      }
      if (snap.state === 'connected') {
        syncManagerRef.current?.clearLastError()
        refreshCloudSyncUiStateRef.current()
      } else {
        refreshCloudSyncUiStateRef.current()
      }
    })
      })
    }

    const handleOnline = () => {
      backoffAttemptRef.current = 0
      clearBackoffRetry()
      refreshCloudSyncUiStateRef.current()
      if (
        storageLocationRef.current === 'google-drive' &&
        (driveConnectionStateRef.current === 'connected' ||
          driveConnectionStateRef.current === 'temporarily-unavailable')
      ) {
        const mgr = syncManagerRef.current
        const activeUid = driveUserUidRef.current
        const hasKnownBaselines =
          mgr !== null &&
          Object.values(mgr.getAllMetadata()).some(
            (m) => m.lastSyncedRevision !== undefined || m.remoteFileId !== undefined,
          )
        const discoveryDone =
          activeUid !== null && cloudDiscoveryRef.current?.uid === activeUid
        if ((discoveryDone || hasKnownBaselines) && reconcileStartupRef.current) {
          void reconcileStartupRef.current()
        } else {
          void syncDriveNowRef.current?.({ silentIfIdle: true })
        }
      }
    }

    const handleOffline = () => {
      clearBackoffRetry()
      refreshCloudSyncUiStateRef.current()
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === DRIVE_SESSION_HINT_KEY && event.newValue === null) {
        lastAutoSyncSignatureRef.current = null
        driveUserUidRef.current = null
        setDriveUserEmail(null)
        applyDriveConnectionState('not-connected', 'signed_out_other_tab')
        refreshCloudSyncUiStateRef.current()
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('storage', handleStorage)
    return () => {
      cancelled = true
      unsubscribe()
      clearBackoffRetry()
      for (const timer of driveFlushTimersRef.current.values()) {
        window.clearTimeout(timer)
      }
      driveFlushTimersRef.current.clear()
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('storage', handleStorage)
    }
  }, [applyDriveConnectionState, clearBackoffRetry, storageLocation])

  // Clear backoff & reset auto-sync guard when switching back to local device storage
  useEffect(() => {
    if (storageLocation !== 'google-drive') {
      clearBackoffRetry()
      backoffAttemptRef.current = 0
      lastAutoSyncSignatureRef.current = null
    }
  }, [storageLocation, clearBackoffRetry])

  // Perform smart startup reconciliation (or one-time initial discovery) when metadata & auth settle
  useEffect(() => {
    if (!cloudMetaReady || storageLocation !== 'google-drive') return
    if (driveConnectionState !== 'connected') return
    const activeUid = driveUserUidRef.current ?? driveUserEmail ?? 'user'
    const sig = `${activeUid}:connected`
    if (lastAutoSyncSignatureRef.current === sig) return
    lastAutoSyncSignatureRef.current = sig

    const mgr = syncManagerRef.current
    const hasKnownBaselines =
      mgr !== null &&
      Object.values(mgr.getAllMetadata()).some(
        (m) => m.lastSyncedRevision !== undefined || m.remoteFileId !== undefined,
      )
    const discoveryDoneForAccount =
      cloudDiscoveryRef.current !== null && cloudDiscoveryRef.current.uid === activeUid

    if (discoveryDoneForAccount || hasKnownBaselines) {
      if (!discoveryDoneForAccount && driveUserUidRef.current) {
        const discoveryRecord: CloudSyncDiscoveryRecord = {
          uid: driveUserUidRef.current,
          discoveredAt: new Date().toISOString(),
        }
        cloudDiscoveryRef.current = discoveryRecord
        void saveCloudSyncDiscoveryRaw(discoveryRecord)
      }
      void reconcileDriveOnStartup()
    } else {
      void syncDriveNowInternal({ silentIfIdle: true })
    }
  }, [
    cloudMetaReady,
    storageLocation,
    driveConnectionState,
    driveUserEmail,
    reconcileDriveOnStartup,
    syncDriveNowInternal,
  ])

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
          setStorageQuotaError(res.error ?? translateActive('msg.storageQuotaExceeded'))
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
        galleryEntriesRef.current = res.entries
        if (!res.writeResult.ok && res.writeResult.quotaExceeded) {
          setStorageQuotaError(res.writeResult.error ?? translateActive('msg.storageQuotaExceeded'))
        } else {
          setStorageQuotaError(null)
          if (res.writeResult.ok) {
            setLastSavedSignature(`${targetDoc.id}:${historyPastLengthRef.current}:${commitRevision}`)
            cancelPendingRecoveryTimers()
            await clearRecoverySnapshot()
            void flushEntryToDriveIfEnabled(res.savedEntry, targetDoc, {
              immediate: false,
              suppressConflictModal: true,
            })
          }
        }
      })
    }, 900)
    return () => {
      cancelPendingRecoveryTimers()
    }
  }, [
    documentModel,
    composite,
    artworkStatsRef,
    autoSave,
    historyPastLength,
    cancelPendingRecoveryTimers,
    flushEntryToDriveIfEnabled,
  ])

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
          setStorageQuotaError(res.error ?? translateActive('msg.storageQuotaExceeded'))
          notify(translateActive('msg.quotaBackupSkipped'))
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
    opts?: {
      readonly id?: string
      readonly fromDeepLink?: boolean
      readonly background?: NewDocumentBackground
      readonly navigateToEditor?: boolean
    },
  ): ProjectDocument | null {
    if (!opts?.fromDeepLink) {
      abortActiveDeepLinkFetch()
    }
    cancelPendingRecoveryTimers()
    const maxEdge = currentMaxCanvasEdge()
    if (!canvasSizeWithinLimit(nextWidth, nextHeight, maxEdge)) {
      setStatus(canvasLimitMessage(maxEdge))
      return null
    }
    const palette =
      paletteColors !== undefined && paletteColors.length > 0
        ? paletteColors
        : (PALETTE_PRESETS[paletteKey] ?? PALETTE_PRESETS['Studio Default'])
    let created
    try {
      created = createEditorDocument(
        nextWidth,
        nextHeight,
        title,
        palette,
        colorMode,
        opts?.background,
        opts?.id,
      )
    } catch (error) {
      setStatus(error instanceof Error ? error.message : canvasLimitMessage(maxEdge))
      return null
    }
    externalSourceFormatRef.current = null
    setHistory(createHistory(created))
    setLastSavedSignature(`${created.document.id}:0:0`)
    saveActiveDraftSession({
      projectId: created.document.id,
      documentJson: serializeDocument(created.document),
      updatedAt: created.document.meta.updatedAt,
      dirty: false,
    })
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
    onResetViewTo2D?.()
    if (opts?.fromDeepLink) {
      setRecoveryCandidate(null)
      void clearRecoverySnapshot()
    }
    if (opts?.navigateToEditor || resolveStudioRoute(window.location.pathname) === 'editor') {
      const currentHash = typeof window !== 'undefined' ? window.location.hash : ''
      navigateTo(editorPathForProject(created.document.id, currentHash), {
        replace: opts?.fromDeepLink === true,
      })
    }
    notify(
      translateActive('msg.newDocumentNotify', {
        w: nextWidth,
        h: nextHeight,
        mode:
          colorMode === 'rgba8'
            ? translateActive('msg.modeRgbaShort')
            : translateActive('msg.modeIndexedShort'),
      }),
    )
    return created.document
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
    setDeepLinkActive(true)
    const clean = `${window.location.origin}/editor`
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
        setStatus(translateActive('msg.lospecNewFileFallback', { slug }))
      },
    )
  }, [cancelPendingRecoveryTimers])

  function flushAutoSaveProject(): void {
    cancelPendingRecoveryTimers()
    const targetDoc = docWithLiveStats()
    setLastSavedSignature(`${targetDoc.id}:${historyPastLengthRef.current}:${commitRevision}`)
    saveActiveDraftSession({
      projectId: targetDoc.id,
      documentJson: serializeDocument(targetDoc),
      updatedAt: targetDoc.meta.updatedAt,
      dirty: false,
    })
    void saveProjectToStudioStorage(
      targetDoc,
      composite,
      galleryEntriesRef.current,
      activeGalleryFolderIdRef.current,
    ).then(async (res) => {
      if (res.writeResult.ok) {
        galleryEntriesRef.current = res.entries
        setGalleryEntries(res.entries)
        setStorageQuotaError(null)
        cancelPendingRecoveryTimers()
        await clearRecoverySnapshot()
        void flushEntryToDriveIfEnabled(res.savedEntry, targetDoc, { immediate: true })
      } else if (res.writeResult.quotaExceeded) {
        setStorageQuotaError(res.writeResult.error ?? translateActive('msg.storageQuotaExceeded'))
      }
    })
  }

  function handleSaveProject(): void {
    cancelPendingRecoveryTimers()
    externalSourceFormatRef.current = null
    const targetDoc = docWithLiveStats()
    setLastSavedSignature(`${targetDoc.id}:${historyPastLengthRef.current}:${commitRevision}`)
    saveActiveDraftSession({
      projectId: targetDoc.id,
      documentJson: serializeDocument(targetDoc),
      updatedAt: targetDoc.meta.updatedAt,
      dirty: false,
    })
    void saveProjectToStudioStorage(
      targetDoc,
      composite,
      galleryEntriesRef.current,
      activeGalleryFolderIdRef.current,
    ).then(async (res) => {
      galleryEntriesRef.current = res.entries
      setGalleryEntries(res.entries)
      if (!res.writeResult.ok && res.writeResult.quotaExceeded) {
        setStorageQuotaError(res.writeResult.error ?? translateActive('msg.storageQuotaExceeded'))
        notify(translateActive('msg.quotaSaveFailed'))
        return
      }
      setStorageQuotaError(null)
      cancelPendingRecoveryTimers()
      await clearRecoverySnapshot()
      setRecoveryCandidate(null)
      notify(translateActive('msg.savedToGallery', { title: targetDoc.meta.title }))
      void flushEntryToDriveIfEnabled(res.savedEntry, targetDoc, { immediate: true })
    })
  }

  const openProjectReqIdRef = useRef(0)

  function openResolvedSavedProject(entry: SavedProjectEntry): void {
    const doc = deserializeDocument(entry.documentJson)
    if (doc === null) {
      notify(translateActive('msg.couldNotLoadProject'))
      return
    }
    const opened = doc
    const fallbackLayer = opened.rootLayerIds[opened.rootLayerIds.length - 1] ?? opened.rootLayerIds[0]
    if (fallbackLayer === undefined) return
    externalSourceFormatRef.current = null
    setHistory(createHistory({ document: opened, activeLayerId: fallbackLayer }))
    setLastSavedSignature(`${doc.id}:0:${commitRevision}`)
    saveActiveDraftSession({
      projectId: doc.id,
      documentJson: entry.documentJson,
      updatedAt: doc.meta.updatedAt,
      dirty: false,
    })
    applyImmediateZoomPan(computeFitZoom(doc.canvas.width, doc.canvas.height), { x: 0, y: 0 })
    setSelection(null)
    setLineCurveSession(null)
    lineCurveSessionRef.current = null
    setLinePolylineSession(null)
    linePolylineSessionRef.current = null
    setTransformSession(null)
    transformSessionRef.current = null
    setGalleryOpen(false)
    if (opened.volumetric === undefined) {
      onResetViewTo2D?.()
    }
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    navigateTo(editorPathForProject(doc.id))
    notify(translateActive('msg.openedProject', { title: doc.meta.title }))
  }

  function handleOpenSavedProject(entry: SavedProjectEntry): void {
    abortActiveDeepLinkFetch()
    cancelPendingRecoveryTimers()
    const reqId = (openProjectReqIdRef.current += 1)
    if (entry.documentJson.length > 0) {
      openResolvedSavedProject(entry)
      return
    }
    void loadProjectEntryFromStorage(entry.id).then((loaded) => {
      if (openProjectReqIdRef.current !== reqId) return
      if (loaded === null || loaded.documentJson.length === 0) {
        notify(translateActive('msg.couldNotLoadProject'))
        return
      }
      openResolvedSavedProject(loaded)
    })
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
    setLastSavedSignature(`${imported.id}:0:${commitRevision}`)
    saveActiveDraftSession({
      projectId: imported.id,
      documentJson: serializeDocument(imported),
      updatedAt: imported.meta.updatedAt,
      dirty: false,
    })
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
    if (imported.volumetric === undefined) {
      onResetViewTo2D?.()
    }
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    navigateTo(editorPathForProject(imported.id))
    notify(translateActive('msg.loadedImported', { title: imported.meta.title, source: sourceLabel }))
  }

  function handleRestoreRecovery(): void {
    if (recoveryCandidate === null) return
    abortActiveDeepLinkFetch()
    cancelPendingRecoveryTimers()
    const doc = deserializeDocument(recoveryCandidate.documentJson)
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    if (doc === null) {
      notify(translateActive('msg.recoveryParseFailed'))
      return
    }
    handleOpenLoadedDocument(doc, translateActive('msg.recoveredUnsavedWork'))
  }

  function handleDiscardRecovery(): void {
    cancelPendingRecoveryTimers()
    setRecoveryCandidate(null)
    void clearRecoverySnapshot()
    notify(translateActive('msg.recoveryDiscarded'))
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
      notify(translateActive('msg.exportedPx'))
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.pxExportFailed'))
    }
  }

  function handleImportPxBytes(bytes: Uint8Array, fileName: string): void {
    try {
      const lower = fileName.toLowerCase()
      const titleHint = fileName.replace(/\.[^.]+$/, '') || 'Imported'
      const isAse = lower.endsWith('.ase') || lower.endsWith('.aseprite')
      const isPsd = lower.endsWith('.psd')
      const warnings: string[] = []
      const doc = isAse
        ? decodeAsepriteDocument(bytes, titleHint, warnings)
        : isPsd
          ? decodePsdDocument(bytes, titleHint)
          : decodePxBinary(bytes, fileName)
      if (warnings.length > 0) notify(warnings[0]!)
      handleOpenLoadedDocument(doc, fileName, {
        externalSourceFormat: isAse ? 'aseprite' : isPsd ? 'psd' : null,
      })
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.invalidProjectFile'))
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
      notify(translateActive('msg.exportedAseprite'))
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.asepriteExportFailed'))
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
      notify(translateActive('msg.exportedPsd'))
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.psdExportFailed'))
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
        notify(translateActive('msg.unsupportedProjectFile', { name: file.name }))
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
    notify(translateActive('msg.savedLocalCopy'))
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
                description: 'Pixquare (.px)',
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
        notify(translateActive('msg.syncedToFile', { name: handle.name }))
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        notify(err instanceof Error ? err.message : translateActive('msg.syncFailed'))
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
    notify(translateActive('msg.overwroteDiskFile', { name: handle.name }))
  }

  function handleRestoreArtworkBackup(projectId: string, backupId: string): void {
    const backup = artworkBackupsRef.current.backups.find(
      (item) => item.id === backupId && item.projectId === projectId,
    )
    if (backup === undefined) {
      notify(translateActive('msg.backupNotFound'))
      return
    }
    const doc = deserializeDocument(backup.documentJson)
    if (doc === null || doc.id !== projectId) {
      notify(translateActive('msg.backupReadFailed'))
      return
    }
    if (projectId === documentModel.id) {
      handleOpenLoadedDocument(doc, `backup from ${new Date(backup.createdAt).toLocaleString()}`)
      return
    }
    const entry = galleryEntries.find((item) => item.id === projectId)
    if (entry === undefined) {
      notify(translateActive('msg.saveBeforeRestore'))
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
      notify(translateActive('msg.restoredBackup', { title: backup.title }))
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
      notify(translateActive('msg.movedToTrash'))
    })
  }

  function handleDuplicateGalleryProject(id: string): void {
    const prevIds = new Set(galleryEntriesRef.current.map((entry) => entry.id))
    void duplicateProjectInStorage(id, galleryEntries).then((next) => {
      galleryEntriesRef.current = next
      setGalleryEntries(next)
      notify(translateActive('msg.duplicatedInGallery'))
      const duplicated = next.find((entry) => !prevIds.has(entry.id))
      if (duplicated !== undefined) {
        void flushEntryToDriveIfEnabled(duplicated)
      }
    })
  }

  function handleRenameGalleryProject(id: string, nextTitle: string): void {
    void renameProjectInStorage(id, nextTitle, galleryEntries).then((next) => {
      galleryEntriesRef.current = next
      setGalleryEntries(next)
      notify(translateActive('msg.renamedArtwork', { title: nextTitle }))
      const renamed = next.find((entry) => entry.id === id)
      if (renamed !== undefined) {
        void flushEntryToDriveIfEnabled(renamed)
      }
    })
  }

  function handleRestoreTrashProject(id: string): void {
    void restoreProjectFromTrashStorage(
      id,
      galleryEntries,
      trashEntries,
      galleryFoldersRef.current,
    ).then((res) => {
      galleryEntriesRef.current = res.gallery
      setGalleryEntries(res.gallery)
      setTrashEntries(res.trash)
      notify(translateActive('msg.restoredFromTrash'))
    })
  }

  function handlePermanentDeleteTrashProject(id: string): void {
    const mgr = syncManagerRef.current
    const meta = mgr?.getProjectMetadata(id)
    if (storageLocationRef.current === 'google-drive' && meta?.remoteFileId !== undefined) {
      const target = trashEntriesRef.current.find((item) => item.id === id)
      setPendingDriveMutation({
        kind: 'delete-remote',
        scope: 'single',
        items: [
          {
            projectId: id,
            title: target?.title ?? 'Untitled',
            remoteFileId: meta.remoteFileId,
          },
        ],
      })
      return
    }
    mgr?.clearProjectMetadata(id)
    refreshCloudSyncUiState()
    void permanentlyDeleteFromTrashStorage(id, trashEntriesRef.current).then((next) => {
      setTrashEntries(next)
      void listTimelapseStorageStats().then(setTimelapseStats)
      notify(translateActive('msg.deletedPermanently'))
    })
  }

  function handleEmptyTrashProjects(): void {
    const mgr = syncManagerRef.current
    if (storageLocationRef.current === 'google-drive' && mgr !== null) {
      const remoteItems = trashEntriesRef.current
        .map((item) => {
          const remoteFileId = mgr.getProjectMetadata(item.id)?.remoteFileId
          if (!remoteFileId) return null
          return {
            projectId: item.id,
            title: item.title,
            remoteFileId,
          }
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
      if (remoteItems.length > 0) {
        setPendingDriveMutation({
          kind: 'delete-remote',
          scope: 'trash-empty',
          items: remoteItems,
        })
        return
      }
    }
    for (const item of trashEntriesRef.current) {
      mgr?.clearProjectMetadata(item.id)
    }
    refreshCloudSyncUiState()
    void emptyTrashStorage().then((next) => {
      setTrashEntries(next)
      void listTimelapseStorageStats().then(setTimelapseStats)
      notify(translateActive('msg.emptiedTrash'))
    })
  }

  function handleClearAllTimelapse(): void {
    void clearAllTimelapseRecordings().then((stats) => {
      setTimelapseStats(stats)
      notify(translateActive('msg.clearedTimelapseAll'))
    })
  }

  function handleClearProjectTimelapse(projectId: string): void {
    void deleteTimelapseRecording(projectId).then((stats) => {
      setTimelapseStats(stats)
      notify(translateActive('msg.clearedTimelapseProject'))
    })
  }

  function handleCreateGalleryFolder(name: string, parentId?: string | null): void {
    const resolvedParent = parentId !== undefined ? parentId : activeGalleryFolderIdRef.current
    void createGalleryFolderStorage(name, resolvedParent, galleryFoldersRef.current).then((res) => {
      setGalleryFolders(res.folders)
      if (res.created !== null) {
        notify(translateActive('msg.createdFolder', { name: res.created.name }))
      }
    })
  }

  function handleRenameGalleryFolder(folderId: string, nextName: string): void {
    void renameGalleryFolderStorage(folderId, nextName, galleryFoldersRef.current).then((next) => {
      setGalleryFolders(next)
      const trimmed = nextName.trim()
      if (trimmed) notify(translateActive('msg.renamedFolder', { name: trimmed }))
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
      notify(
        folderName
          ? translateActive('msg.deletedFolderNamed', { name: folderName })
          : translateActive('msg.deletedFolder'),
      )
    })
  }

  function handleMoveProjectToFolder(projectId: string, targetFolderId: string | null): void {
    void moveProjectToFolderStorage(
      projectId,
      targetFolderId,
      galleryFoldersRef.current,
      galleryEntriesRef.current,
    ).then((res) => {
      galleryEntriesRef.current = res.gallery
      setGalleryEntries(res.gallery)
      if (res.moved !== null) {
        const destName =
          targetFolderId === null
            ? translateActive('msg.galleryRootName')
            : (galleryFoldersRef.current.find((f) => f.id === targetFolderId)?.name ??
              translateActive('msg.folderFallback'))
        notify(translateActive('msg.movedProjectToFolder', { title: res.moved.title, dest: destName }))
        void flushEntryToDriveIfEnabled(res.moved)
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
              ? translateActive('msg.galleryRootName')
              : (res.folders.find((f) => f.id === targetParentId)?.name ??
                translateActive('msg.folderFallback'))
          notify(translateActive('msg.movedFolderToFolder', { name: res.moved.name, dest: destName }))
        }
      },
    )
  }

  async function saveLocalConflictBackup(envelope: ProjectEnvelope): Promise<void> {
    const fallbackDoc =
      documentRef.current.id === envelope.projectId
        ? documentRef.current
        : deserializeDocument(envelope.documentJson)
    if (fallbackDoc === null) return
    const nowIso = new Date().toISOString()
    const appended = appendArtworkBackup(
      artworkBackupsRef.current,
      makeArtworkBackup(fallbackDoc, nowIso),
      normalizeBackupMaxCount(backupMaxCount),
      nowIso,
    )
    artworkBackupsRef.current = appended.library
    setArtworkBackups(appended.library)
    if (appended.stored) {
      await saveArtworkBackupLibrary(appended.library)
    }
  }

  async function applyResolvedEnvelopeLocally(
    envelope: ProjectEnvelope,
    makeActive: boolean,
  ): Promise<void> {
    const entry = savedEntryFromEnvelope(envelope)
    const nextEntries = await upsertProjectEntryInStorage(entry, galleryEntriesRef.current)
    galleryEntriesRef.current = nextEntries
    setGalleryEntries(nextEntries)
    if (makeActive) {
      const doc = deserializeDocument(envelope.documentJson)
      if (doc !== null) {
        const fallbackLayer =
          doc.rootLayerIds[doc.rootLayerIds.length - 1] ?? doc.rootLayerIds[0]
        if (fallbackLayer !== undefined) {
          setHistory(createHistory({ document: doc, activeLayerId: fallbackLayer }))
          setLastSavedSignature(`${doc.id}:0:${commitRevision}`)
          applyImmediateZoomPan(computeFitZoom(doc.canvas.width, doc.canvas.height), { x: 0, y: 0 })
        }
      }
    }
  }

  async function createBranchLocalEnvelope(
    localEnvelope: ProjectEnvelope,
  ): Promise<ProjectEnvelope> {
    const nowIso = new Date().toISOString()
    const branchId = `${localEnvelope.projectId}-branch-${Date.now().toString(36)}`
    const branchTitle = `${localEnvelope.title} (Local branch)`
    const parsedDoc = deserializeDocument(localEnvelope.documentJson)
    const nextDocJson =
      parsedDoc !== null
        ? serializeDocument({
            ...parsedDoc,
            id: branchId,
            meta: {
              ...parsedDoc.meta,
              title: branchTitle,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
          })
        : localEnvelope.documentJson
    const branchEnvelope: ProjectEnvelope = {
      ...localEnvelope,
      projectId: branchId,
      title: branchTitle,
      createdAt: nowIso,
      updatedAt: nowIso,
      documentJson: nextDocJson,
    }
    const nextEntries = await upsertProjectEntryInStorage(
      savedEntryFromEnvelope(branchEnvelope),
      galleryEntriesRef.current,
    )
    galleryEntriesRef.current = nextEntries
    setGalleryEntries(nextEntries)
    return branchEnvelope
  }

  function handleInteractiveAuthError(err: unknown): void {
    const classified = classifyDriveSignInError(err)
    if (classified.kind === 'cancelled') {
      if (driveUserEmailRef.current === null && driveConnectionStateRef.current === 'not-connected') {
        applyDriveConnectionState('not-connected', classified.reason)
      }
      notify(translateActive('msg.driveSignInFailed'))
      return
    }
    if (classified.kind === 'popup-blocked') {
      const fallbackState =
        driveUserEmailRef.current !== null ? 'auth-expired' : 'not-connected'
      applyDriveConnectionState(fallbackState, classified.reason)
      notify(translateActive('storage.drive.status.popupBlockedRefresh'))
      return
    }
    if (classified.kind === 'unauthorized-domain') {
      const fallbackState =
        driveUserEmailRef.current !== null ? 'auth-expired' : 'not-connected'
      applyDriveConnectionState(fallbackState, classified.reason)
      notify(
        translateActive('storage.drive.status.unauthorizedDomain', {
          domain: classified.domain ?? 'unknown',
        }),
      )
      return
    }
    if (classified.kind === 'auth-config') {
      applyDriveConnectionState('access-denied', classified.reason)
      notify(translateActive('storage.drive.status.authConfigError'))
      return
    }
    if (classified.kind === 'network') {
      applyDriveConnectionState('temporarily-unavailable', classified.reason)
      notify(translateActive('storage.drive.status.temporarilyUnavailable'))
      return
    }
    if (classified.kind === 'permission-required') {
      applyDriveConnectionState('permission-required', classified.reason)
      notify(translateActive('storage.drive.status.permissionRequired'))
      return
    }
    if (classified.kind === 'access-denied') {
      applyDriveConnectionState('access-denied', classified.reason)
      notify(
        classified.reason === 'accessNotConfigured' || classified.reason === 'apiDisabled'
          ? translateActive('storage.drive.status.apiDisabled')
          : translateActive('storage.drive.status.accessDenied'),
      )
      return
    }
    const fallbackState =
      driveConnectionStateRef.current === 'permission-required'
        ? 'permission-required'
        : driveUserEmailRef.current !== null
          ? 'auth-expired'
          : 'not-connected'
    applyDriveConnectionState(fallbackState, classified.reason)
    notify(
      classified.detail
        ? translateActive('storage.drive.status.signInError', { detail: classified.detail })
        : translateActive('msg.driveSignInFailed'),
    )
  }

  async function handleSignInDrive(): Promise<void> {
    setDriveSigningIn(true)
    try {
      const adapterOverride = getDriveTestAdapterOverride()
      const preloadedDrive = getLoadedDriveModule()
      const drive = preloadedDrive ?? (await loadDriveModule())
      // Call googleDriveSignIn() before awaiting adapter creation when preloaded so browser popup
      // user activation stays intact on Safari/iOS/mobile browsers.
      const signInPromise = drive.googleDriveSignIn()
      if (syncManagerRef.current !== null) {
        if (adapterOverride !== null) {
          syncManagerRef.current.setAdapter(adapterOverride)
        } else {
          defaultDriveAdapterRef.current ??= new drive.GoogleDriveProjectStorageAdapter()
          syncManagerRef.current.setAdapter(defaultDriveAdapterRef.current)
        }
      }
      const res = await signInPromise
      if (res === null) {
        if (driveConnectionStateRef.current === 'not-connected' || driveUserEmailRef.current === null) {
          applyDriveConnectionState('not-connected', 'popup_cancelled')
        }
        notify(translateActive('msg.driveSignInFailed'))
        return
      }
      if (res.accountSwitched) {
        cloudDiscoveryRef.current = null
        void saveCloudSyncDiscoveryRaw(null)
        syncManagerRef.current?.clearAccountRemoteBindings()
      }
      syncManagerRef.current?.clearLastError()
      backoffAttemptRef.current = 0
      clearBackoffRetry()
      driveUserUidRef.current = res.user.uid
      setDriveUserEmail(res.user.email ?? res.user.displayName ?? null)
      applyDriveConnectionState('connected')
      lastAutoSyncSignatureRef.current = `${res.user.uid}:connected`
      notify(
        translateActive('msg.driveSignedIn', {
          email: res.user.email ?? res.user.displayName ?? 'Google Drive',
        }),
      )
      if (!res.accountSwitched && cloudDiscoveryRef.current?.uid === res.user.uid) {
        await reconcileDriveOnStartup()
      } else {
        await syncDriveNowInternal({ silentIfIdle: true, notifyOnError: true })
      }
    } catch (err) {
      handleInteractiveAuthError(err)
    } finally {
      setDriveSigningIn(false)
    }
  }

  async function handleReconnectDrive(options?: { readonly switchAccount?: boolean }): Promise<void> {
    setDriveSigningIn(true)
    try {
      const adapterOverride = getDriveTestAdapterOverride()
      const preloadedDrive = getLoadedDriveModule()
      const drive = preloadedDrive ?? (await loadDriveModule())
      const reconnectPromise = drive.googleDriveReconnect(options)
      if (syncManagerRef.current !== null) {
        if (adapterOverride !== null) {
          syncManagerRef.current.setAdapter(adapterOverride)
        } else {
          defaultDriveAdapterRef.current ??= new drive.GoogleDriveProjectStorageAdapter()
          syncManagerRef.current.setAdapter(defaultDriveAdapterRef.current)
        }
      }
      const res = await reconnectPromise
      if (res === null) {
        notify(translateActive('msg.driveSignInFailed'))
        return
      }
      if (res.accountSwitched) {
        cloudDiscoveryRef.current = null
        void saveCloudSyncDiscoveryRaw(null)
        syncManagerRef.current?.clearAccountRemoteBindings()
      }
      syncManagerRef.current?.clearLastError()
      backoffAttemptRef.current = 0
      clearBackoffRetry()
      driveUserUidRef.current = res.user.uid
      setDriveUserEmail(res.user.email ?? res.user.displayName ?? null)
      applyDriveConnectionState('connected')
      lastAutoSyncSignatureRef.current = `${res.user.uid}:connected`
      notify(
        translateActive('msg.driveSignedIn', {
          email: res.user.email ?? res.user.displayName ?? 'Google Drive',
        }),
      )
      const mgr = syncManagerRef.current
      const hasKnownBaselines =
        mgr !== null &&
        Object.values(mgr.getAllMetadata()).some(
          (m) => m.lastSyncedRevision !== undefined || m.remoteFileId !== undefined,
        )
      if (
        !res.accountSwitched &&
        (cloudDiscoveryRef.current?.uid === res.user.uid || hasKnownBaselines)
      ) {
        await reconcileDriveOnStartup()
      } else {
        await syncDriveNowInternal({ silentIfIdle: true, notifyOnError: true })
      }
    } catch (err) {
      handleInteractiveAuthError(err)
    } finally {
      setDriveSigningIn(false)
    }
  }

  async function handleSignOutDrive(): Promise<void> {
    clearBackoffRetry()
    backoffAttemptRef.current = 0
    lastAutoSyncSignatureRef.current = null
    driveUserUidRef.current = null
    cloudDiscoveryRef.current = null
    const drive = await loadDriveModule()
    await Promise.all([drive.googleDriveSignOut(), saveCloudSyncDiscoveryRaw(null)])
    syncManagerRef.current?.clearLastError()
    setDriveUserEmail(null)
    applyDriveConnectionState('not-connected')
    refreshCloudSyncUiState()
    notify(translateActive('msg.driveSignedOut'))
  }

  async function handleSyncDriveNow(): Promise<void> {
    backoffAttemptRef.current = 0
    clearBackoffRetry()
    await syncDriveNowInternal({ silentIfIdle: false })
  }

  async function handleResolveCloudSyncConflict(choice: CloudSyncResolutionChoice): Promise<void> {
    const conflict = cloudSyncConflict
    if (conflict === null) return
    const mgr = syncManagerRef.current
    if (mgr === null) return
    await resolveActiveDriveAdapter()

    if (choice === 'keepLocal') {
      setPendingDriveMutation({
        kind: 'overwrite-remote',
        projectId: conflict.projectId,
        title: conflict.title,
        remoteRevision: conflict.remoteProject.revision,
        conflict,
      })
      return
    }

    const res = await enqueueDriveSyncOp(() =>
      mgr.resolveConflict(conflict, choice, {
        saveLocalBackup: saveLocalConflictBackup,
        applyEnvelopeLocally: applyResolvedEnvelopeLocally,
        createBranchEnvelope: createBranchLocalEnvelope,
      }),
    )
    refreshCloudSyncUiState()
    if (choice === 'useRemote') {
      notify(translateActive('msg.driveResolvedRemote', { title: conflict.title }))
    } else if (choice === 'branch') {
      const branchEntry = galleryEntriesRef.current.find((e) =>
        e.id.startsWith(`${conflict.projectId}-branch-`),
      )
      notify(
        translateActive('msg.driveResolvedBranch', {
          branchTitle: branchEntry?.title ?? `${conflict.title} (Local branch)`,
        }),
      )
    } else if (res.outcome === 'recovered') {
      notify(translateActive('msg.driveResolvedRecover', { title: conflict.title }))
    }
  }

  function handleCancelCloudSyncConflict(): void {
    syncManagerRef.current?.clearConflict({ suppressRevision: true })
    setPendingDriveMutation(null)
    refreshCloudSyncUiState()
  }

  async function handleConfirmDriveMutation(): Promise<void> {
    const mutation = pendingDriveMutation
    if (mutation === null) return
    setPendingDriveMutation(null)
    const mgr = syncManagerRef.current
    if (mgr === null) return
    const adapter = await resolveActiveDriveAdapter()

    await enqueueDriveSyncOp(async () => {
      if (mutation.kind === 'overwrite-remote') {
        const res = await mgr.resolveConflict(mutation.conflict, 'keepLocal', {
          saveLocalBackup: saveLocalConflictBackup,
          applyEnvelopeLocally: applyResolvedEnvelopeLocally,
          createBranchEnvelope: createBranchLocalEnvelope,
          confirmedRemoteOverwrite: true,
        })
        if ('outcome' in res && res.outcome === 'auth-required') {
          applyDriveConnectionState(mapErrorCodeToState(res.errorCode), res.reason)
          notify(translateActive('storage.drive.needsSignIn'))
        } else {
          notify(translateActive('msg.driveResolvedLocal', { title: mutation.title }))
        }
        refreshCloudSyncUiState()
        return
      }

      // mutation.kind === 'delete-remote'
      for (const item of mutation.items) {
        const delRes = await adapter.deleteProject(
          {
            projectId: item.projectId,
            title: item.title,
            remoteFileId: item.remoteFileId,
            updatedAt: new Date().toISOString(),
          },
          { confirmedMutation: true },
        )
        if (delRes.authRequired) {
          applyDriveConnectionState(mapErrorCodeToState(delRes.errorCode), delRes.error)
          notify(translateActive('storage.drive.needsSignIn'))
          return
        }
        if (!delRes.deleted && delRes.error) {
          if (delRes.errorCode) {
            applyDriveConnectionState(mapErrorCodeToState(delRes.errorCode), delRes.error)
          }
          notify(delRes.error)
          return
        }
      }

      for (const item of mutation.items) {
        mgr.clearProjectMetadata(item.projectId)
      }
      refreshCloudSyncUiState()

      if (mutation.scope === 'single' && mutation.items[0] !== undefined) {
        const next = await permanentlyDeleteFromTrashStorage(
          mutation.items[0].projectId,
          trashEntriesRef.current,
        )
        setTrashEntries(next)
      } else {
        const next = await emptyTrashStorage()
        setTrashEntries(next)
      }
      void listTimelapseStorageStats().then(setTimelapseStats)
      notify(translateActive('msg.driveDeletedRemote'))
    })
  }

  function handleCancelDriveMutation(): void {
    setPendingDriveMutation(null)
  }

  return {
    galleryEntries,
    setGalleryEntries,
    trashEntries,
    galleryFolders,
    activeGalleryFolderId,
    setActiveGalleryFolderId,
    storageBackend,
    storageInitialized,
    deepLinkActive,
    lastSavedSignature,
    storageQuotaError,
    setStorageQuotaError,
    recoveryCandidate,
    artworkBackups,
    artworkBackupSummaries: listBackupSummaries(artworkBackups),
    syncedFileName,
    syncConflict,
    setSyncConflict,
    driveConnectionState,
    driveConnectionReason,
    driveNeedsAuth,
    driveSigningIn,
    driveUserEmail,
    driveSyncStatus,
    syncMetaByProject,
    cloudSyncConflict,
    pendingDriveMutation,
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
    handleSignInDrive,
    handleReconnectDrive,
    handleSignOutDrive,
    handleSyncDriveNow,
    handleResolveCloudSyncConflict,
    handleCancelCloudSyncConflict,
    handleConfirmDriveMutation,
    handleCancelDriveMutation,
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
