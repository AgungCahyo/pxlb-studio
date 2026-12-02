import type { Id, ProjectDocument } from '@pxlb/document'
import {
  renderThumbnailUrl,
  serializeDocument,
  type SavedProjectEntry,
} from '../persistence'
import { normalizeArtworkStats } from '../stats'
import {
  clearRecoverySnapshot,
  loadRecoverySnapshot,
  writeRecoverySnapshot,
} from '../storage'
import type {
  CloudSyncConflict,
  CloudSyncResolutionChoice,
  DriveErrorCode,
  ProjectDeleteOptions,
  ProjectDeleteResult,
  ProjectEnvelope,
  ProjectRef,
  ProjectStorageAdapter,
  ProjectStorageWriteOptions,
  ProjectStorageWriteResult,
  ProjectSyncMetadata,
  RecoveryEvent,
  RevisionToken,
  StoredProject,
  SyncStatusState,
  WorkingCopy,
  WorkingStorageAdapter,
} from './storageContracts'

export function buildProjectEnvelope(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
  existingCreatedAt?: string,
  folderId: string | null = null,
  thumbnailOverride?: string | null,
): ProjectEnvelope {
  const normalizedDoc: ProjectDocument = {
    ...doc,
    stats: normalizeArtworkStats(doc.stats),
  }
  const now = new Date().toISOString()
  return {
    projectVersion: normalizedDoc.projectVersion,
    pixelVersion: normalizedDoc.pixelVersion,
    engineVersion: normalizedDoc.engineVersion,
    projectId: normalizedDoc.id,
    title: normalizedDoc.meta.title,
    folderId,
    createdAt: existingCreatedAt ?? normalizedDoc.meta.createdAt ?? now,
    updatedAt: normalizedDoc.meta.updatedAt || now,
    width: normalizedDoc.canvas.width,
    height: normalizedDoc.canvas.height,
    layerCount: normalizedDoc.rootLayerIds.length,
    frameCount: normalizedDoc.frames.length,
    thumbnailUrl:
      thumbnailOverride !== undefined
        ? thumbnailOverride
        : renderThumbnailUrl(composite, normalizedDoc.canvas.width, normalizedDoc.canvas.height),
    documentJson: serializeDocument(normalizedDoc),
  }
}

export function envelopeFromSavedEntry(
  entry: SavedProjectEntry,
  doc: ProjectDocument,
): ProjectEnvelope {
  return {
    projectVersion: doc.projectVersion,
    pixelVersion: doc.pixelVersion,
    engineVersion: doc.engineVersion,
    projectId: entry.id,
    title: entry.title,
    folderId: entry.folderId ?? null,
    createdAt: entry.createdAt ?? doc.meta.createdAt ?? entry.updatedAt,
    updatedAt: entry.updatedAt,
    width: entry.width,
    height: entry.height,
    layerCount: entry.layerCount,
    frameCount: entry.frameCount,
    thumbnailUrl: entry.thumbnailUrl,
    documentJson: entry.documentJson,
  }
}

export function savedEntryFromEnvelope(envelope: ProjectEnvelope): SavedProjectEntry {
  return {
    id: envelope.projectId,
    title: envelope.title,
    width: envelope.width,
    height: envelope.height,
    layerCount: envelope.layerCount,
    frameCount: envelope.frameCount,
    folderId: envelope.folderId,
    createdAt: envelope.createdAt,
    updatedAt: envelope.updatedAt,
    thumbnailUrl: envelope.thumbnailUrl,
    documentJson: envelope.documentJson,
  }
}

export function isProjectEnvelope(value: unknown): value is ProjectEnvelope {
  if (typeof value !== 'object' || value === null) return false
  const rec = value as Partial<ProjectEnvelope>
  return (
    typeof rec.projectId === 'string' &&
    typeof rec.title === 'string' &&
    typeof rec.documentJson === 'string' &&
    typeof rec.updatedAt === 'string' &&
    typeof rec.width === 'number' &&
    typeof rec.height === 'number' &&
    typeof rec.layerCount === 'number' &&
    typeof rec.frameCount === 'number' &&
    typeof rec.projectVersion === 'number' &&
    typeof rec.pixelVersion === 'number' &&
    typeof rec.engineVersion === 'string'
  )
}

export class IndexedDbWorkingStorageAdapter implements WorkingStorageAdapter {
  private readonly journals = new Map<Id, RecoveryEvent[]>()

  async readWorking(projectId: Id): Promise<WorkingCopy | null> {
    const snap = await loadRecoverySnapshot()
    if (snap !== null && snap.projectId === projectId) {
      try {
        const parsed = JSON.parse(snap.documentJson) as Partial<ProjectDocument>
        const envelope: ProjectEnvelope = {
          projectVersion: parsed.projectVersion ?? 1,
          pixelVersion: parsed.pixelVersion ?? 1,
          engineVersion: parsed.engineVersion ?? '1.0.0',
          projectId: snap.projectId,
          title: snap.title,
          folderId: null,
          createdAt: parsed.meta?.createdAt ?? snap.updatedAt,
          updatedAt: snap.updatedAt,
          width: parsed.canvas?.width ?? 32,
          height: parsed.canvas?.height ?? 32,
          layerCount: parsed.rootLayerIds?.length ?? 1,
          frameCount: parsed.frames?.length ?? 1,
          thumbnailUrl: null,
          documentJson: snap.documentJson,
        }
        return {
          projectId: snap.projectId,
          envelope,
          dirty: snap.dirty,
          updatedAt: snap.updatedAt,
        }
      } catch {
        return null
      }
    }
    const events = this.journals.get(projectId) ?? []
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const evt = events[i]
      if (evt?.envelope !== undefined) {
        return {
          projectId,
          envelope: evt.envelope,
          dirty: true,
          updatedAt: evt.timestamp,
        }
      }
    }
    return null
  }

  async writeWorking(projectId: Id, copy: WorkingCopy): Promise<void> {
    const parsed = JSON.parse(copy.envelope.documentJson) as ProjectDocument
    await writeRecoverySnapshot(parsed, copy.dirty)
    await this.appendJournal({
      id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      projectId,
      kind: 'snapshot',
      timestamp: copy.updatedAt,
      envelope: copy.envelope,
    })
  }

  async appendJournal(event: RecoveryEvent): Promise<void> {
    const existing = this.journals.get(event.projectId) ?? []
    this.journals.set(event.projectId, [...existing.slice(-24), event])
  }

  async readJournal(projectId: Id): Promise<RecoveryEvent[]> {
    return [...(this.journals.get(projectId) ?? [])]
  }

  async clearWorking(_projectId: Id): Promise<void> {
    await clearRecoverySnapshot()
  }
}

interface MemoryRecord {
  readonly ref: ProjectRef
  readonly envelope: ProjectEnvelope
  readonly revision: RevisionToken
}

export class MemoryProjectStorageAdapter implements ProjectStorageAdapter {
  readonly kind = 'memory' as const
  readonly capabilities = { revisions: true, watch: false, autosave: true }
  private readonly records = new Map<Id, MemoryRecord>()
  private revCounter = 0
  private offline = false
  private authRequired = false

  private nextFailure?:
    | {
        kind: 'auth-required' | 'error'
        reason?: string
        message?: string
        errorCode?: DriveErrorCode
      }
    | undefined

  setOffline(offline: boolean): void {
    this.offline = offline
  }

  setAuthRequired(authRequired: boolean): void {
    this.authRequired = authRequired
  }

  setNextFailure(
    failure?:
      | {
          kind: 'auth-required' | 'error'
          reason?: string
          message?: string
          errorCode?: DriveErrorCode
        }
      | undefined,
  ): void {
    this.nextFailure = failure
  }

  seedRemote(envelope: ProjectEnvelope, revision = 'rev-remote-1'): StoredProject {
    const fileId = `mem-file-${envelope.projectId}`
    const ref: ProjectRef = {
      projectId: envelope.projectId,
      title: envelope.title,
      folderId: envelope.folderId,
      remoteFileId: fileId,
      revision,
      updatedAt: envelope.updatedAt,
    }
    const stored: StoredProject = { ref, envelope, revision }
    this.records.set(envelope.projectId, stored)
    return stored
  }

  async readProject(ref: ProjectRef): Promise<StoredProject | null> {
    if (this.authRequired || this.offline) return null
    const found = this.records.get(ref.projectId)
    return found ?? null
  }

  async writeProject(
    ref: ProjectRef,
    envelope: ProjectEnvelope,
    options: ProjectStorageWriteOptions,
  ): Promise<ProjectStorageWriteResult> {
    if (this.nextFailure) {
      const fail = this.nextFailure
      this.nextFailure = undefined
      if (fail.kind === 'auth-required') {
        return {
          status: 'auth-required',
          reason: fail.reason ?? 'Sign in required for remote storage.',
          ...(fail.errorCode !== undefined ? { errorCode: fail.errorCode } : {}),
        }
      }
      return {
        status: 'error',
        message: fail.message ?? 'Storage error',
        ...(fail.errorCode !== undefined ? { errorCode: fail.errorCode } : {}),
      }
    }
    if (this.authRequired) {
      return { status: 'auth-required', reason: 'Sign in required for remote storage.' }
    }
    if (this.offline) {
      return { status: 'error', message: 'Network unavailable', offline: true }
    }
    const current = this.records.get(ref.projectId)
    if (
      current !== undefined &&
      options.expectedRevision !== undefined &&
      options.expectedRevision !== current.revision
    ) {
      return {
        status: 'conflict',
        ref: current.ref,
        remoteProject: current,
      }
    }
    if (current === undefined && options.createIfMissing === false) {
      return { status: 'error', message: `Remote project ${ref.projectId} not found.` }
    }
    this.revCounter += 1
    const nextRevision = `rev-mem-${this.revCounter}`
    const nextRef: ProjectRef = {
      projectId: ref.projectId,
      title: envelope.title,
      folderId: envelope.folderId,
      remoteFileId: current?.ref.remoteFileId ?? ref.remoteFileId ?? `mem-file-${ref.projectId}`,
      revision: nextRevision,
      updatedAt: envelope.updatedAt,
    }
    const stored: StoredProject = {
      ref: nextRef,
      envelope,
      revision: nextRevision,
    }
    this.records.set(ref.projectId, stored)
    return { status: 'written', ref: nextRef, revision: nextRevision }
  }

  async listProjects(): Promise<ProjectRef[]> {
    if (this.authRequired || this.offline) return []
    return Array.from(this.records.values()).map((r) => r.ref)
  }

  async deleteProject(
    ref: ProjectRef,
    options?: ProjectDeleteOptions,
  ): Promise<ProjectDeleteResult> {
    if (this.authRequired) {
      return { deleted: false, authRequired: true, error: 'Sign in required' }
    }
    if (this.offline) {
      return { deleted: false, error: 'Network unavailable' }
    }
    if (!options?.confirmedMutation) {
      return { deleted: false, error: 'Explicit user confirmation required' }
    }
    const existed = this.records.delete(ref.projectId)
    return { deleted: existed }
  }
}

export type SyncFlushResult =
  | { readonly outcome: 'synced'; readonly revision: RevisionToken; readonly ref: ProjectRef }
  | {
      readonly outcome: 'queued'
      readonly reason: string
      readonly offline: boolean
      readonly errorCode?: DriveErrorCode
    }
  | {
      readonly outcome: 'auth-required'
      readonly reason: string
      readonly errorCode?: DriveErrorCode
    }
  | { readonly outcome: 'conflict'; readonly conflict: CloudSyncConflict }
  | { readonly outcome: 'skipped' }

export interface ProjectSyncServiceOptions {
  readonly adapter: ProjectStorageAdapter
  readonly workingStorage: WorkingStorageAdapter
  readonly initialMeta?: Readonly<Record<Id, ProjectSyncMetadata>>
  readonly onPersistMeta?: (meta: Readonly<Record<Id, ProjectSyncMetadata>>) => void
  readonly isOnline?: () => boolean
}

function extractDriveErrorCode(err: unknown): DriveErrorCode | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code
    if (
      code === 'auth-expired' ||
      code === 'permission-required' ||
      code === 'access-denied' ||
      code === 'temporarily-unavailable'
    ) {
      return code
    }
  }
  return undefined
}

export class ProjectSyncManager {
  private adapter: ProjectStorageAdapter
  private readonly workingStorage: WorkingStorageAdapter
  private readonly onPersistMeta: ((meta: Readonly<Record<Id, ProjectSyncMetadata>>) => void) | undefined
  private readonly isOnlineFn: () => boolean
  private metaByProject: Record<Id, ProjectSyncMetadata>
  private activeConflict: CloudSyncConflict | null = null
  private syncing = false
  private lastErrorMessage: string | undefined
  private lastErrorCode: DriveErrorCode | undefined

  constructor(options: ProjectSyncServiceOptions) {
    this.adapter = options.adapter
    this.workingStorage = options.workingStorage
    this.onPersistMeta = options.onPersistMeta
    this.isOnlineFn =
      options.isOnline ??
      (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))
    this.metaByProject = { ...(options.initialMeta ?? {}) }
  }

  setAdapter(adapter: ProjectStorageAdapter): void {
    this.adapter = adapter
  }

  getAdapter(): ProjectStorageAdapter {
    return this.adapter
  }

  getAllMetadata(): Readonly<Record<Id, ProjectSyncMetadata>> {
    return this.metaByProject
  }

  replaceMetadata(next: Readonly<Record<Id, ProjectSyncMetadata>>): void {
    this.metaByProject = { ...next }
  }

  getProjectMetadata(projectId: Id): ProjectSyncMetadata | null {
    return this.metaByProject[projectId] ?? null
  }

  getPendingProjectIds(): Id[] {
    return Object.values(this.metaByProject)
      .filter((entry) => entry.pendingSync)
      .map((entry) => entry.projectId)
  }

  getConflict(): CloudSyncConflict | null {
    return this.activeConflict
  }

  clearConflict(): void {
    this.activeConflict = null
  }

  markDirty(projectId: Id): void {
    const prev = this.metaByProject[projectId]
    this.metaByProject = {
      ...this.metaByProject,
      [projectId]: {
        ...(prev ?? { projectId }),
        projectId,
        pendingSync: true,
        updatedAt: new Date().toISOString(),
      },
    }
    this.persistMeta()
  }

  clearProjectMetadata(projectId: Id): void {
    if (!(projectId in this.metaByProject)) return
    const next = { ...this.metaByProject }
    delete next[projectId]
    this.metaByProject = next
    if (this.activeConflict?.projectId === projectId) {
      this.activeConflict = null
    }
    this.persistMeta()
  }

  clearAccountRemoteBindings(): void {
    const next: Record<Id, ProjectSyncMetadata> = {}
    for (const [id, meta] of Object.entries(this.metaByProject)) {
      next[id] = {
        projectId: meta.projectId,
        pendingSync: false,
        updatedAt: meta.updatedAt,
      }
    }
    this.metaByProject = next
    this.activeConflict = null
    this.lastErrorMessage = undefined
    this.lastErrorCode = undefined
    this.persistMeta()
  }

  getLastErrorCode(): DriveErrorCode | undefined {
    return this.lastErrorCode
  }

  clearLastError(): void {
    this.lastErrorMessage = undefined
    this.lastErrorCode = undefined
  }

  status(): SyncStatusState {
    const metas = Object.values(this.metaByProject)
    const pendingCount = metas.filter((m) => m.pendingSync).length
    const latestSynced = metas
      .map((m) => m.lastSyncedAt)
      .filter((ts): ts is string => typeof ts === 'string')
      .sort()
      .at(-1)

    if (this.activeConflict !== null) {
      return {
        state: 'conflict',
        pendingCount,
        ...(latestSynced !== undefined ? { lastSyncedAt: latestSynced } : {}),
      }
    }
    if (this.syncing) {
      return {
        state: 'syncing',
        pendingCount,
        ...(latestSynced !== undefined ? { lastSyncedAt: latestSynced } : {}),
      }
    }
    if (!this.isOnlineFn()) {
      return {
        state: 'offline',
        pendingCount,
        ...(latestSynced !== undefined ? { lastSyncedAt: latestSynced } : {}),
      }
    }
    if (
      this.lastErrorCode === 'auth-expired' ||
      this.lastErrorCode === 'permission-required'
    ) {
      return {
        state: 'auth-required',
        pendingCount,
        ...(latestSynced !== undefined ? { lastSyncedAt: latestSynced } : {}),
        ...(this.lastErrorMessage !== undefined ? { errorMessage: this.lastErrorMessage } : {}),
      }
    }
    if (this.lastErrorMessage !== undefined) {
      return {
        state: 'error',
        pendingCount,
        ...(latestSynced !== undefined ? { lastSyncedAt: latestSynced } : {}),
        errorMessage: this.lastErrorMessage,
      }
    }
    if (pendingCount > 0) {
      return {
        state: 'queued',
        pendingCount,
        ...(latestSynced !== undefined ? { lastSyncedAt: latestSynced } : {}),
      }
    }
    if (latestSynced !== undefined) {
      return {
        state: 'synced',
        pendingCount: 0,
        lastSyncedAt: latestSynced,
      }
    }
    return {
      state: 'idle',
      pendingCount: 0,
    }
  }

  async flush(
    projectId: Id,
    readEnvelope: (id: Id) => ProjectEnvelope | null,
    opts?: { readonly expectedRevisionOverride?: RevisionToken; readonly confirmedMutation?: boolean },
  ): Promise<SyncFlushResult> {
    const envelope = readEnvelope(projectId)
    if (envelope === null) {
      const prev = this.metaByProject[projectId]
      if (prev?.pendingSync) {
        this.metaByProject = {
          ...this.metaByProject,
          [projectId]: { ...prev, pendingSync: false },
        }
        this.persistMeta()
      }
      return { outcome: 'skipped' }
    }

    if (!this.isOnlineFn()) {
      this.markDirty(projectId)
      return { outcome: 'queued', reason: 'Offline — queued locally', offline: true }
    }

    const prevMeta = this.metaByProject[projectId]
    const expectedRevision = opts?.expectedRevisionOverride ?? prevMeta?.lastSyncedRevision
    const ref: ProjectRef = {
      projectId,
      title: envelope.title,
      folderId: envelope.folderId,
      ...(prevMeta?.remoteFileId !== undefined ? { remoteFileId: prevMeta.remoteFileId } : {}),
      ...(expectedRevision !== undefined ? { revision: expectedRevision } : {}),
      updatedAt: envelope.updatedAt,
    }

    this.syncing = true
    this.lastErrorMessage = undefined
    this.lastErrorCode = undefined
    try {
      const writeRes = await this.adapter.writeProject(ref, envelope, {
        ...(expectedRevision !== undefined ? { expectedRevision } : {}),
        createIfMissing: true,
        ...(opts?.confirmedMutation !== undefined
          ? { confirmedMutation: opts.confirmedMutation }
          : {}),
      })

      if (writeRes.status === 'written') {
        const nowIso = new Date().toISOString()
        this.metaByProject = {
          ...this.metaByProject,
          [projectId]: {
            projectId,
            ...(writeRes.ref.remoteFileId !== undefined
              ? { remoteFileId: writeRes.ref.remoteFileId }
              : {}),
            lastSyncedRevision: writeRes.revision,
            lastSyncedAt: nowIso,
            pendingSync: false,
            updatedAt: envelope.updatedAt,
          },
        }
        if (this.activeConflict?.projectId === projectId) {
          this.activeConflict = null
        }
        this.persistMeta()
        return { outcome: 'synced', revision: writeRes.revision, ref: writeRes.ref }
      }

      if (writeRes.status === 'conflict') {
        const conflict: CloudSyncConflict = {
          projectId,
          title: envelope.title,
          localEnvelope: envelope,
          remoteProject: writeRes.remoteProject,
          ...(expectedRevision !== undefined ? { expectedRevision } : {}),
        }
        this.activeConflict = conflict
        this.markDirty(projectId)
        await this.workingStorage.appendJournal({
          id: `conflict-${Date.now().toString(36)}`,
          projectId,
          kind: 'sync-conflict',
          timestamp: new Date().toISOString(),
          envelope,
          note: `Expected ${expectedRevision ?? 'initial'}, remote ${writeRes.remoteProject.revision}`,
        })
        return { outcome: 'conflict', conflict }
      }

      if (writeRes.status === 'auth-required') {
        const errorCode = writeRes.errorCode ?? 'auth-expired'
        this.lastErrorCode = errorCode
        this.lastErrorMessage = writeRes.reason
        this.markDirty(projectId)
        return { outcome: 'auth-required', reason: writeRes.reason, errorCode }
      }

      this.lastErrorMessage = writeRes.message
      this.lastErrorCode = writeRes.errorCode ?? (writeRes.offline ? 'temporarily-unavailable' : undefined)
      this.markDirty(projectId)
      return {
        outcome: 'queued',
        reason: writeRes.message,
        offline: Boolean(writeRes.offline),
        ...(this.lastErrorCode !== undefined ? { errorCode: this.lastErrorCode } : {}),
      }
    } finally {
      this.syncing = false
    }
  }

  async flushPendingQueue(
    readEnvelope: (id: Id) => ProjectEnvelope | null,
  ): Promise<{
    readonly syncedIds: Id[]
    readonly queuedIds: Id[]
    readonly conflict: CloudSyncConflict | null
    readonly authRequired: boolean
    readonly errorCode?: DriveErrorCode
    readonly errorMessage?: string
  }> {
    const pendingIds = this.getPendingProjectIds()
    if (this.lastErrorCode === 'auth-expired' || this.lastErrorCode === 'permission-required') {
      return {
        syncedIds: [],
        queuedIds: pendingIds,
        conflict: this.activeConflict,
        authRequired: true,
        errorCode: this.lastErrorCode,
        ...(this.lastErrorMessage !== undefined ? { errorMessage: this.lastErrorMessage } : {}),
      }
    }
    if (this.lastErrorCode === 'access-denied') {
      return {
        syncedIds: [],
        queuedIds: pendingIds,
        conflict: this.activeConflict,
        authRequired: false,
        errorCode: this.lastErrorCode,
        ...(this.lastErrorMessage !== undefined ? { errorMessage: this.lastErrorMessage } : {}),
      }
    }
    const syncedIds: Id[] = []
    const queuedIds: Id[] = []
    let authRequired = false
    let errorCode: DriveErrorCode | undefined
    let errorMessage: string | undefined

    for (const id of pendingIds) {
      const res = await this.flush(id, readEnvelope)
      if (res.outcome === 'synced') {
        syncedIds.push(id)
      } else if (res.outcome === 'conflict') {
        return { syncedIds, queuedIds, conflict: res.conflict, authRequired }
      } else if (res.outcome === 'auth-required') {
        authRequired = true
        errorCode = res.errorCode ?? 'auth-expired'
        errorMessage = res.reason
        queuedIds.push(id)
        break
      } else if (res.outcome === 'queued') {
        queuedIds.push(id)
        if (res.errorCode !== undefined) errorCode = res.errorCode
        errorMessage = res.reason
        if (
          res.offline ||
          res.errorCode === 'access-denied' ||
          res.errorCode === 'permission-required' ||
          res.errorCode === 'temporarily-unavailable'
        ) {
          break
        }
      }
    }
    return {
      syncedIds,
      queuedIds,
      conflict: this.activeConflict,
      authRequired,
      ...(errorCode !== undefined ? { errorCode } : {}),
      ...(errorMessage !== undefined ? { errorMessage } : {}),
    }
  }

  async pullRemoteUpdates(
    localEnvelopesById: Readonly<Record<Id, ProjectEnvelope>>,
  ): Promise<{
    readonly updatedEnvelopes: ProjectEnvelope[]
    readonly conflict: CloudSyncConflict | null
    readonly errorCode?: DriveErrorCode
    readonly errorMessage?: string
  }> {
    if (!this.isOnlineFn()) {
      return {
        updatedEnvelopes: [],
        conflict: this.activeConflict,
        errorCode: 'temporarily-unavailable',
      }
    }
    try {
      const refs = await this.adapter.listProjects()
      const updatedEnvelopes: ProjectEnvelope[] = []

      for (const ref of refs) {
        const prevMeta = this.metaByProject[ref.projectId]
        const localEnv = localEnvelopesById[ref.projectId]
        const remoteChanged =
          ref.revision !== undefined &&
          prevMeta?.lastSyncedRevision !== undefined &&
          ref.revision !== prevMeta.lastSyncedRevision

        if (localEnv === undefined || remoteChanged || prevMeta?.lastSyncedRevision === undefined) {
          const stored = await this.adapter.readProject(ref)
          if (stored === null) continue

          if (localEnv !== undefined) {
            const localDirty = Boolean(prevMeta?.pendingSync)
            const sameContent =
              localEnv.documentJson === stored.envelope.documentJson &&
              localEnv.title === stored.envelope.title
            if (sameContent) {
              this.metaByProject = {
                ...this.metaByProject,
                [ref.projectId]: {
                  projectId: ref.projectId,
                  ...(stored.ref.remoteFileId !== undefined
                    ? { remoteFileId: stored.ref.remoteFileId }
                    : {}),
                  lastSyncedRevision: stored.revision,
                  lastSyncedAt: new Date().toISOString(),
                  pendingSync: false,
                  updatedAt: localEnv.updatedAt,
                },
              }
              continue
            }

            if (localDirty || prevMeta?.lastSyncedRevision === undefined) {
              const conflict: CloudSyncConflict = {
                projectId: ref.projectId,
                title: localEnv.title,
                localEnvelope: localEnv,
                remoteProject: stored,
                ...(prevMeta?.lastSyncedRevision !== undefined
                  ? { expectedRevision: prevMeta.lastSyncedRevision }
                  : {}),
              }
              this.activeConflict = conflict
              this.persistMeta()
              return { updatedEnvelopes, conflict }
            }

            if (!remoteChanged) continue
          }

          updatedEnvelopes.push(stored.envelope)
          this.metaByProject = {
            ...this.metaByProject,
            [ref.projectId]: {
              projectId: ref.projectId,
              ...(stored.ref.remoteFileId !== undefined
                ? { remoteFileId: stored.ref.remoteFileId }
                : {}),
              lastSyncedRevision: stored.revision,
              lastSyncedAt: new Date().toISOString(),
              pendingSync: false,
              updatedAt: stored.envelope.updatedAt,
            },
          }
        }
      }

      this.lastErrorCode = undefined
      this.lastErrorMessage = undefined
      if (updatedEnvelopes.length > 0) {
        this.persistMeta()
      }
      return { updatedEnvelopes, conflict: this.activeConflict }
    } catch (err) {
      const errorCode = extractDriveErrorCode(err) ?? 'temporarily-unavailable'
      const errorMessage = err instanceof Error ? err.message : 'Google Drive pull failed'
      this.lastErrorCode = errorCode
      this.lastErrorMessage = errorMessage
      return {
        updatedEnvelopes: [],
        conflict: this.activeConflict,
        errorCode,
        errorMessage,
      }
    }
  }

  async resolveConflict(
    conflict: CloudSyncConflict,
    choice: CloudSyncResolutionChoice,
    actions: {
      readonly saveLocalBackup: (envelope: ProjectEnvelope) => Promise<void>
      readonly applyEnvelopeLocally: (envelope: ProjectEnvelope, makeActive: boolean) => Promise<void>
      readonly createBranchEnvelope: (localEnvelope: ProjectEnvelope) => Promise<ProjectEnvelope>
      readonly confirmedRemoteOverwrite?: boolean
    },
  ): Promise<SyncFlushResult | { readonly outcome: 'needs-confirmation' } | { readonly outcome: 'recovered'; readonly envelope: ProjectEnvelope | null }> {
    if (choice === 'keepLocal') {
      if (!actions.confirmedRemoteOverwrite) {
        return { outcome: 'needs-confirmation' }
      }
      const res = await this.flush(conflict.projectId, () => conflict.localEnvelope, {
        expectedRevisionOverride: conflict.remoteProject.revision,
        confirmedMutation: true,
      })
      if (res.outcome === 'synced') {
        this.activeConflict = null
      }
      return res
    }

    if (choice === 'useRemote') {
      await actions.saveLocalBackup(conflict.localEnvelope)
      await actions.applyEnvelopeLocally(conflict.remoteProject.envelope, true)
      this.metaByProject = {
        ...this.metaByProject,
        [conflict.projectId]: {
          projectId: conflict.projectId,
          ...(conflict.remoteProject.ref.remoteFileId !== undefined
            ? { remoteFileId: conflict.remoteProject.ref.remoteFileId }
            : {}),
          lastSyncedRevision: conflict.remoteProject.revision,
          lastSyncedAt: new Date().toISOString(),
          pendingSync: false,
          updatedAt: conflict.remoteProject.envelope.updatedAt,
        },
      }
      this.activeConflict = null
      this.persistMeta()
      return {
        outcome: 'synced',
        revision: conflict.remoteProject.revision,
        ref: conflict.remoteProject.ref,
      }
    }

    if (choice === 'branch') {
      const branched = await actions.createBranchEnvelope(conflict.localEnvelope)
      await this.workingStorage.appendJournal({
        id: `branch-${Date.now().toString(36)}`,
        projectId: conflict.projectId,
        kind: 'branch',
        timestamp: new Date().toISOString(),
        envelope: branched,
        note: `Branched local edits into ${branched.projectId}`,
      })
      await actions.applyEnvelopeLocally(conflict.remoteProject.envelope, false)
      this.metaByProject = {
        ...this.metaByProject,
        [conflict.projectId]: {
          projectId: conflict.projectId,
          ...(conflict.remoteProject.ref.remoteFileId !== undefined
            ? { remoteFileId: conflict.remoteProject.ref.remoteFileId }
            : {}),
          lastSyncedRevision: conflict.remoteProject.revision,
          lastSyncedAt: new Date().toISOString(),
          pendingSync: false,
          updatedAt: conflict.remoteProject.envelope.updatedAt,
        },
        [branched.projectId]: {
          projectId: branched.projectId,
          pendingSync: true,
          updatedAt: branched.updatedAt,
        },
      }
      this.activeConflict = null
      this.persistMeta()
      await this.flush(branched.projectId, () => branched)
      return {
        outcome: 'synced',
        revision: conflict.remoteProject.revision,
        ref: conflict.remoteProject.ref,
      }
    }

    // choice === 'recover'
    const working = await this.workingStorage.readWorking(conflict.projectId)
    const recoveredEnvelope = working?.envelope ?? conflict.localEnvelope
    await actions.saveLocalBackup(conflict.localEnvelope)
    await actions.applyEnvelopeLocally(recoveredEnvelope, true)
    this.activeConflict = null
    this.markDirty(conflict.projectId)
    return { outcome: 'recovered', envelope: recoveredEnvelope }
  }

  private persistMeta(): void {
    this.onPersistMeta?.(this.metaByProject)
  }
}

export function normalizeCloudSyncMetaMap(
  raw: unknown,
): Record<Id, ProjectSyncMetadata> {
  if (typeof raw !== 'object' || raw === null) return {}
  const next: Record<Id, ProjectSyncMetadata> = {}
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val !== 'object' || val === null) continue
    const rec = val as Partial<ProjectSyncMetadata>
    if (typeof rec.projectId !== 'string') continue
    next[key] = {
      projectId: rec.projectId,
      ...(typeof rec.remoteFileId === 'string' ? { remoteFileId: rec.remoteFileId } : {}),
      ...(typeof rec.lastSyncedRevision === 'string'
        ? { lastSyncedRevision: rec.lastSyncedRevision }
        : {}),
      ...(typeof rec.lastSyncedAt === 'string' ? { lastSyncedAt: rec.lastSyncedAt } : {}),
      pendingSync: rec.pendingSync === true,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
      ...(typeof rec.lastError === 'string' ? { lastError: rec.lastError } : {}),
    }
  }
  return next
}
