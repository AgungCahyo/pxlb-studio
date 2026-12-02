import type {
  EngineVersion,
  Id,
  PixelRepresentationVersion,
  ProjectFormatVersion,
} from '@pxlb/document'

export type StorageLocationMode = 'device' | 'google-drive'

export function normalizeStorageLocation(value: unknown): StorageLocationMode {
  return value === 'google-drive' ? 'google-drive' : 'device'
}

export type RevisionToken = string

export interface ProjectRef {
  readonly projectId: Id
  readonly title: string
  readonly folderId?: string | null
  readonly remoteFileId?: string
  readonly revision?: RevisionToken
  readonly contentChecksum?: string
  readonly updatedAt: string
}

export interface ProjectEnvelope {
  readonly projectVersion: ProjectFormatVersion
  readonly pixelVersion: PixelRepresentationVersion
  readonly engineVersion: EngineVersion
  readonly projectId: Id
  readonly title: string
  readonly folderId: string | null
  readonly createdAt: string
  readonly updatedAt: string
  readonly width: number
  readonly height: number
  readonly layerCount: number
  readonly frameCount: number
  readonly thumbnailUrl: string | null
  readonly documentJson: string
}

export interface StoredProject {
  readonly ref: ProjectRef
  readonly envelope: ProjectEnvelope
  readonly revision: RevisionToken
}

export interface ProjectStorageWriteOptions {
  readonly expectedRevision?: RevisionToken
  readonly expectedContentHash?: string
  readonly expectedRemoteChecksum?: string
  readonly createIfMissing?: boolean
  readonly confirmedMutation?: boolean
}

export type DriveConnectionState =
  | 'not-connected'
  | 'restoring'
  | 'connected'
  | 'syncing'
  | 'permission-required'
  | 'auth-expired'
  | 'access-denied'
  | 'temporarily-unavailable'

export type DriveErrorCode =
  | 'auth-expired'
  | 'permission-required'
  | 'access-denied'
  | 'temporarily-unavailable'

export type ProjectStorageWriteResult =
  | {
      readonly status: 'written'
      readonly ref: ProjectRef
      readonly revision: RevisionToken
    }
  | {
      readonly status: 'conflict'
      readonly ref: ProjectRef
      readonly remoteProject: StoredProject
    }
  | {
      readonly status: 'auth-required'
      readonly reason: string
      readonly errorCode?: DriveErrorCode
    }
  | {
      readonly status: 'error'
      readonly message: string
      readonly offline?: boolean
      readonly errorCode?: DriveErrorCode
    }

export interface ProjectDeleteOptions {
  readonly confirmedMutation?: boolean
}

export interface ProjectDeleteResult {
  readonly deleted: boolean
  readonly authRequired?: boolean
  readonly error?: string
  readonly errorCode?: DriveErrorCode
}

export interface ProjectStorageAdapter {
  readonly kind: 'google-drive' | 'local-file' | 'memory'
  readonly capabilities: {
    readonly revisions: boolean
    readonly watch: boolean
    readonly autosave: boolean
  }
  readProject(ref: ProjectRef): Promise<StoredProject | null>
  readProjectMeta?(ref: ProjectRef): Promise<ProjectRef | null>
  writeProject(
    ref: ProjectRef,
    envelope: ProjectEnvelope,
    options: ProjectStorageWriteOptions,
  ): Promise<ProjectStorageWriteResult>
  listProjects(): Promise<ProjectRef[]>
  deleteProject(ref: ProjectRef, options?: ProjectDeleteOptions): Promise<ProjectDeleteResult>
}

export interface WorkingCopy {
  readonly projectId: Id
  readonly envelope: ProjectEnvelope
  readonly dirty: boolean
  readonly updatedAt: string
}

export interface RecoveryEvent {
  readonly id: string
  readonly projectId: Id
  readonly kind: 'snapshot' | 'sync-conflict' | 'branch' | 'remote-pull'
  readonly timestamp: string
  readonly envelope?: ProjectEnvelope
  readonly note?: string
}

export interface WorkingStorageAdapter {
  readWorking(projectId: Id): Promise<WorkingCopy | null>
  writeWorking(projectId: Id, copy: WorkingCopy): Promise<void>
  appendJournal(event: RecoveryEvent): Promise<void>
  readJournal(projectId: Id): Promise<RecoveryEvent[]>
  clearWorking(projectId: Id): Promise<void>
}

export interface ProjectSyncMetadata {
  readonly projectId: Id
  readonly remoteFileId?: string
  readonly lastSyncedRevision?: RevisionToken
  readonly lastSyncedContentHash?: string
  readonly lastSyncedRemoteChecksum?: string
  readonly lastSyncedRemoteModifiedTime?: string
  readonly localRevision?: number
  readonly lastSyncedLocalRevision?: number
  readonly lastSyncedAt?: string
  readonly lastReconciledAt?: string
  readonly pendingSync: boolean
  readonly updatedAt: string
  readonly lastError?: string
}

export interface CloudSyncDiscoveryRecord {
  readonly uid: string
  readonly discoveredAt: string
}

export interface CloudSyncConflict {
  readonly projectId: Id
  readonly title: string
  readonly localEnvelope: ProjectEnvelope
  readonly remoteProject: StoredProject
  readonly expectedRevision?: RevisionToken
}

export type CloudSyncResolutionChoice = 'keepLocal' | 'useRemote' | 'branch' | 'recover'

export type SyncStatusKind =
  | 'idle'
  | 'checking'
  | 'syncing'
  | 'synced'
  | 'queued'
  | 'conflict'
  | 'auth-required'
  | 'offline'
  | 'error'

export interface SyncStatusState {
  readonly state: SyncStatusKind
  readonly pendingCount: number
  readonly lastSyncedAt?: string
  readonly errorMessage?: string
}

export interface PendingRemoteDeleteItem {
  readonly projectId: Id
  readonly title: string
  readonly remoteFileId: string
}

export type PendingDriveMutation =
  | {
      readonly kind: 'overwrite-remote'
      readonly projectId: Id
      readonly title: string
      readonly remoteRevision: RevisionToken
      readonly conflict: CloudSyncConflict
    }
  | {
      readonly kind: 'delete-remote'
      readonly scope: 'single' | 'trash-empty'
      readonly items: readonly PendingRemoteDeleteItem[]
    }
