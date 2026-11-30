import type { ProjectDocument } from '@pxlb/document'
import { serializeDocument, type SavedProjectEntry } from './persistence'

export const BACKUP_INTERVAL_OPTIONS = [1, 5, 15, 30, 60] as const
export const BACKUP_COUNT_OPTIONS = [2, 3, 5, 10, 20] as const
export const DEFAULT_BACKUP_INTERVAL_MINUTES = 15
export const DEFAULT_BACKUP_MAX_COUNT = 5

export type BackupDestination = 'device' | 'icloud'

export interface ArtworkBackup {
  readonly id: string
  readonly projectId: string
  readonly createdAt: string
  readonly title: string
  readonly width: number
  readonly height: number
  readonly layerCount: number
  readonly frameCount: number
  readonly documentJson: string
}

export interface ArtworkBackupSummary {
  readonly id: string
  readonly projectId: string
  readonly createdAt: string
  readonly title: string
}

export interface ArtworkBackupLibrary {
  readonly backups: readonly ArtworkBackup[]
  readonly lastBackupAt: Readonly<Record<string, string>>
}

export const EMPTY_BACKUP_LIBRARY: ArtworkBackupLibrary = { backups: [], lastBackupAt: {} }

export function normalizeBackupEnabled(value: unknown): boolean {
  return value === true
}

export function normalizeBackupIntervalMinutes(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return DEFAULT_BACKUP_INTERVAL_MINUTES
  const minutes = Math.round(parsed)
  return minutes >= 1 && minutes <= 240 ? minutes : DEFAULT_BACKUP_INTERVAL_MINUTES
}

export function normalizeBackupMaxCount(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return DEFAULT_BACKUP_MAX_COUNT
  const count = Math.round(parsed)
  return count >= 1 && count <= 30 ? count : DEFAULT_BACKUP_MAX_COUNT
}

export function normalizeBackupDestination(value: unknown): BackupDestination {
  return value === 'icloud' ? 'icloud' : 'device'
}

function isBackup(value: unknown): value is ArtworkBackup {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<ArtworkBackup>
  return (
    typeof record.id === 'string' &&
    typeof record.projectId === 'string' &&
    typeof record.createdAt === 'string' &&
    typeof record.title === 'string' &&
    typeof record.documentJson === 'string' &&
    typeof record.width === 'number' &&
    typeof record.height === 'number' &&
    typeof record.layerCount === 'number' &&
    typeof record.frameCount === 'number'
  )
}

export function normalizeBackupLibrary(value: unknown): ArtworkBackupLibrary {
  if (typeof value !== 'object' || value === null) return EMPTY_BACKUP_LIBRARY
  const record = value as { backups?: unknown; lastBackupAt?: unknown }
  const backups = Array.isArray(record.backups) ? record.backups.filter(isBackup) : []
  const lastBackupAt: Record<string, string> = {}
  if (typeof record.lastBackupAt === 'object' && record.lastBackupAt !== null) {
    for (const [projectId, stamp] of Object.entries(record.lastBackupAt)) {
      if (typeof stamp === 'string' && stamp.length > 0) lastBackupAt[projectId] = stamp
    }
  }
  return { backups, lastBackupAt }
}

export function backupIsDue(
  lastBackupAt: string | undefined,
  nowMs: number,
  intervalMinutes: number,
): boolean {
  if (lastBackupAt === undefined) return true
  const then = Date.parse(lastBackupAt)
  if (!Number.isFinite(then)) return true
  return nowMs - then >= normalizeBackupIntervalMinutes(intervalMinutes) * 60_000
}

export function makeArtworkBackup(doc: ProjectDocument, createdAt: string): ArtworkBackup {
  return {
    id: `bak-${doc.id}-${createdAt}`,
    projectId: doc.id,
    createdAt,
    title: doc.meta.title,
    width: doc.canvas.width,
    height: doc.canvas.height,
    layerCount: doc.rootLayerIds.length,
    frameCount: doc.frames.length,
    documentJson: serializeDocument(doc),
  }
}

export function appendArtworkBackup(
  library: ArtworkBackupLibrary,
  next: ArtworkBackup,
  maxCount: number,
  nowIso: string,
): { readonly library: ArtworkBackupLibrary; readonly stored: boolean } {
  const limit = normalizeBackupMaxCount(maxCount)
  const newestFirst = library.backups.filter((item) => item.projectId === next.projectId)
  const latest = newestFirst[0]
  const lastBackupAt = { ...library.lastBackupAt, [next.projectId]: nowIso }
  if (latest !== undefined && latest.documentJson === next.documentJson) {
    return { library: { backups: library.backups, lastBackupAt }, stored: false }
  }
  const others = library.backups.filter((item) => item.projectId !== next.projectId)
  return {
    library: {
      backups: [next, ...newestFirst].slice(0, limit).concat(others),
      lastBackupAt,
    },
    stored: true,
  }
}

export function listBackupsForProject(
  library: ArtworkBackupLibrary,
  projectId: string,
): readonly ArtworkBackup[] {
  return library.backups.filter((item) => item.projectId === projectId)
}

export function listBackupSummaries(
  library: ArtworkBackupLibrary,
  projectId?: string,
): ArtworkBackupSummary[] {
  return library.backups
    .filter((item) => projectId === undefined || item.projectId === projectId)
    .map((item) => ({
      id: item.id,
      projectId: item.projectId,
      createdAt: item.createdAt,
      title: item.title,
    }))
}

export function removeBackupsForProject(
  library: ArtworkBackupLibrary,
  projectId: string,
): ArtworkBackupLibrary {
  const lastBackupAt = { ...library.lastBackupAt }
  delete lastBackupAt[projectId]
  return {
    backups: library.backups.filter((item) => item.projectId !== projectId),
    lastBackupAt,
  }
}

export function projectEntryFromBackup(
  entry: SavedProjectEntry,
  backup: ArtworkBackup,
  updatedAt: string,
): SavedProjectEntry | null {
  if (backup.projectId !== entry.id) return null
  return {
    ...entry,
    title: backup.title,
    width: backup.width,
    height: backup.height,
    layerCount: backup.layerCount,
    frameCount: backup.frameCount,
    documentJson: backup.documentJson,
    updatedAt,
  }
}
