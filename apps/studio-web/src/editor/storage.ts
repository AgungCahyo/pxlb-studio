import type { ProjectDocument } from '@pxlb/document'
import { EMPTY_BACKUP_LIBRARY, normalizeBackupLibrary, type ArtworkBackupLibrary } from './backups'
import {
  buildSavedProjectEntry,
  createGalleryFolderInList,
  deleteGalleryFolderInList,
  deserializeDocument,
  loadGalleryEntries,
  loadGalleryFolders,
  loadTrashEntries,
  moveGalleryFolderInList,
  moveProjectToFolderInList,
  normalizeRestoredProjectFolderId,
  renameGalleryFolderInList,
  saveGalleryFolders,
  saveProjectToGalleryChecked,
  serializeDocument,
  writeGalleryEntriesLocal,
  writeTrashEntriesLocal,
  type GalleryFolder,
  type SavedProjectEntry,
  type StorageWriteResult,
} from './persistence'

import type { CloudSyncDiscoveryRecord } from './storage/storageContracts'

const DB_NAME = 'pxlb-studio-db'
const DB_VERSION = 2
const STORE_PROJECTS = 'projects'
const STORE_TRASH = 'trash'
const STORE_RECOVERY = 'recovery'
const STORE_META = 'meta'
const STORE_TIMELAPSE = 'timelapse'
const META_FOLDERS_KEY = 'gallery-folders'
const META_BACKUPS_KEY = 'artwork-backups'
const BACKUP_LOCAL_KEY = 'pxlb.studio.backups.v1'
const META_CLOUD_SYNC_KEY = 'cloud-sync-meta-v1'
const CLOUD_SYNC_LOCAL_KEY = 'pxlb.studio.cloudsync.meta.v1'
const META_CLOUD_DISCOVERY_KEY = 'cloud-sync-discovery-v1'
const CLOUD_DISCOVERY_LOCAL_KEY = 'pxlb.studio.cloudsync.discovery.v1'

export interface RecoverySnapshotRecord {
  readonly id: 'active'
  readonly projectId: string
  readonly title: string
  readonly updatedAt: string
  readonly dirty: boolean
  readonly documentJson: string
}

export interface LocalFileSyncMeta {
  readonly filename: string
  readonly lastModified: number
  readonly syncedAt: string
  readonly revision: number
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openStudioDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(STORE_TRASH)) {
          db.createObjectStore(STORE_TRASH, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(STORE_RECOVERY)) {
          db.createObjectStore(STORE_RECOVERY, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' })
        }
        if (!db.objectStoreNames.contains(STORE_TIMELAPSE)) {
          db.createObjectStore(STORE_TIMELAPSE, { keyPath: 'projectId' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export function toGalleryMetadataEntry(entry: SavedProjectEntry): SavedProjectEntry {
  if (entry.documentJson.length === 0) return entry
  return { ...entry, documentJson: '' }
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly')
    const req = tx.objectStore(storeName).getAll()
    req.onsuccess = () => resolve((req.result as T[]) ?? [])
    req.onerror = () => reject(req.error ?? new Error(`IndexedDB read failed on ${storeName}`))
  })
}

function idbGetAllMetadata(
  db: IDBDatabase,
  storeName: string,
): Promise<SavedProjectEntry[]> {
  return new Promise((resolve, reject) => {
    const results: SavedProjectEntry[] = []
    const tx = db.transaction(storeName, 'readonly')
    const req = tx.objectStore(storeName).openCursor()
    req.onsuccess = () => {
      const cursor = req.result
      if (cursor === null) {
        resolve(results)
        return
      }
      results.push(toGalleryMetadataEntry(cursor.value as SavedProjectEntry))
      cursor.continue()
    }
    req.onerror = () => reject(req.error ?? new Error(`IndexedDB cursor failed on ${storeName}`))
  })
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: IDBValidKey): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly')
      const req = tx.objectStore(storeName).get(key)
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function idbPut<T>(db: IDBDatabase, storeName: string, value: T): Promise<StorageWriteResult> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite')
      tx.objectStore(storeName).put(value)
      tx.oncomplete = () => resolve({ ok: true, quotaExceeded: false })
      tx.onerror = () => {
        const err = tx.error
        const quotaExceeded =
          err instanceof DOMException &&
          (err.name === 'QuotaExceededError' || err.code === 22)
        resolve({
          ok: false,
          quotaExceeded,
          error: quotaExceeded
            ? 'IndexedDB storage quota exceeded.'
            : err?.message ?? 'IndexedDB write failed',
        })
      }
    } catch (err) {
      resolve({
        ok: false,
        quotaExceeded: false,
        error: err instanceof Error ? err.message : 'IndexedDB write failed',
      })
    }
  })
}

function idbDelete(db: IDBDatabase, storeName: string, key: IDBValidKey): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite')
      tx.objectStore(storeName).delete(key)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
}

function idbClear(db: IDBDatabase, storeName: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite')
      tx.objectStore(storeName).clear()
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
}

function sortByUpdatedDesc(entries: SavedProjectEntry[]): SavedProjectEntry[] {
  return [...entries].sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : b.updatedAt < a.updatedAt ? -1 : 0))
}

async function persistFoldersMeta(db: IDBDatabase | null, folders: readonly GalleryFolder[]): Promise<void> {
  if (db !== null) {
    await idbPut(db, STORE_META, {
      key: META_FOLDERS_KEY,
      folders: [...folders],
      updatedAt: new Date().toISOString(),
    })
  }
  saveGalleryFolders(folders)
}

export async function initStudioStorage(): Promise<{
  readonly gallery: SavedProjectEntry[]
  readonly trash: SavedProjectEntry[]
  readonly folders: GalleryFolder[]
  readonly recovery: RecoverySnapshotRecord | null
  readonly backups: ArtworkBackupLibrary
  readonly backend: 'indexeddb' | 'localstorage'
}> {
  const db = await openStudioDb()
  if (db === null) {
    return {
      gallery: sortByUpdatedDesc(loadGalleryEntries()),
      trash: sortByUpdatedDesc(loadTrashEntries()),
      folders: loadGalleryFolders(),
      recovery: await loadRecoverySnapshot(),
      backups: loadBackupLibraryLocal(),
      backend: 'localstorage',
    }
  }

  const migrated = await idbGet<{ key: string; done: boolean }>(db, STORE_META, 'migrated-v1')
  if (migrated === null) {
    const legacyProjects = loadGalleryEntries()
    const legacyTrash = loadTrashEntries()
    for (const item of legacyProjects) {
      await idbPut(db, STORE_PROJECTS, item)
    }
    for (const item of legacyTrash) {
      await idbPut(db, STORE_TRASH, item)
    }
    await idbPut(db, STORE_META, { key: 'migrated-v1', done: true, at: new Date().toISOString() })
  }

  let foldersMeta = await idbGet<{ key: string; folders?: GalleryFolder[] }>(
    db,
    STORE_META,
    META_FOLDERS_KEY,
  )
  if (foldersMeta === null) {
    const legacyFolders = loadGalleryFolders()
    foldersMeta = { key: META_FOLDERS_KEY, folders: legacyFolders }
    if (legacyFolders.length > 0) {
      await idbPut(db, STORE_META, {
        key: META_FOLDERS_KEY,
        folders: legacyFolders,
        updatedAt: new Date().toISOString(),
      })
    }
  }

  const folders = Array.isArray(foldersMeta?.folders) ? foldersMeta.folders : []
  const projects = sortByUpdatedDesc(await idbGetAllMetadata(db, STORE_PROJECTS))
  const trash = sortByUpdatedDesc(await idbGetAllMetadata(db, STORE_TRASH))
  const recovery = await idbGet<RecoverySnapshotRecord>(db, STORE_RECOVERY, 'active')
  const backupRow = await idbGet<{ library?: unknown }>(db, STORE_META, META_BACKUPS_KEY)
  return {
    gallery: projects,
    trash,
    folders,
    recovery,
    backups: normalizeBackupLibrary(backupRow?.library),
    backend: 'indexeddb',
  }
}

export async function loadProjectEntryFromStorage(id: string): Promise<SavedProjectEntry | null> {
  const db = await openStudioDb()
  if (db !== null) {
    const fromDb = await idbGet<SavedProjectEntry>(db, STORE_PROJECTS, id)
    if (fromDb !== null && fromDb.documentJson.length > 0) {
      return fromDb
    }
  }
  const fromLocal = loadGalleryEntries().find((item) => item.id === id)
  return fromLocal ?? null
}

export async function loadProjectEntriesByIdsFromStorage(
  ids: readonly string[],
): Promise<Record<string, SavedProjectEntry>> {
  const result: Record<string, SavedProjectEntry> = {}
  if (ids.length === 0) return result
  const uniqueIds = Array.from(new Set(ids))
  const db = await openStudioDb()
  if (db !== null) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readonly')
        const store = tx.objectStore(STORE_PROJECTS)
        for (const id of uniqueIds) {
          const req = store.get(id)
          req.onsuccess = () => {
            const val = req.result as SavedProjectEntry | undefined
            if (val !== undefined) {
              result[id] = val
            }
          }
        }
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      } catch {
        resolve()
      }
    })
  }
  if (Object.keys(result).length < uniqueIds.length) {
    const localMap = new Map(loadGalleryEntries().map((item) => [item.id, item]))
    for (const id of uniqueIds) {
      if (result[id] === undefined) {
        const local = localMap.get(id)
        if (local !== undefined) result[id] = local
      }
    }
  }
  return result
}

const LOCAL_MIRROR_CHAR_BUDGET = 1_500_000

function mirrorGalleryLocalIfWithinBudget(entries: readonly SavedProjectEntry[]): void {
  if (entries.some((entry) => entry.documentJson.length === 0)) {
    return
  }
  const mirrorChars = entries.reduce(
    (sum, entry) => sum + entry.documentJson.length + (entry.thumbnailUrl?.length ?? 0),
    0,
  )
  if (mirrorChars <= LOCAL_MIRROR_CHAR_BUDGET) {
    writeGalleryEntriesLocal(entries)
  }
}

export async function saveProjectToStudioStorage(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
  existingEntries: readonly SavedProjectEntry[],
  fallbackFolderId: string | null = null,
): Promise<{
  readonly entries: SavedProjectEntry[]
  readonly writeResult: StorageWriteResult
  readonly savedEntry: SavedProjectEntry
}> {
  const existing = existingEntries.find((item) => item.id === doc.id)
  const resolvedFolderId = existing !== undefined ? (existing.folderId ?? null) : fallbackFolderId
  const savedEntry = buildSavedProjectEntry(doc, composite, existing?.createdAt, resolvedFolderId)
  const nextEntries = sortByUpdatedDesc([
    savedEntry,
    ...existingEntries.filter((item) => item.id !== doc.id),
  ])

  const db = await openStudioDb()
  if (db === null) {
    const res = saveProjectToGalleryChecked(doc, composite, resolvedFolderId)
    return {
      entries: res.writeResult.ok ? res.entries : [...existingEntries],
      writeResult: res.writeResult,
      savedEntry,
    }
  }

  const savedMetaEntry = toGalleryMetadataEntry(savedEntry)
  const nextMetaEntries = sortByUpdatedDesc([
    savedMetaEntry,
    ...existingEntries.filter((item) => item.id !== doc.id).map(toGalleryMetadataEntry),
  ])

  const writeResult = await idbPut(db, STORE_PROJECTS, savedEntry)
  if (!writeResult.ok) {
    return { entries: [...existingEntries], writeResult, savedEntry }
  }
  // Keep localStorage fallback synced only for small single/full mirrors when feasible
  const localExisting = loadGalleryEntries().filter((item) => item.id !== doc.id)
  mirrorGalleryLocalIfWithinBudget([savedEntry, ...localExisting])
  return { entries: nextMetaEntries, writeResult, savedEntry }
}

export async function upsertProjectEntryInStorage(
  entry: SavedProjectEntry,
  existingEntries: readonly SavedProjectEntry[],
): Promise<SavedProjectEntry[]> {
  const db = await openStudioDb()
  if (db !== null) {
    let entryToPersist = entry
    if (entryToPersist.documentJson.length === 0) {
      const stored = await idbGet<SavedProjectEntry>(db, STORE_PROJECTS, entry.id)
      if (stored !== null && stored.documentJson.length > 0) {
        entryToPersist = { ...entry, documentJson: stored.documentJson }
      }
    }
    await idbPut(db, STORE_PROJECTS, entryToPersist)
    const nextMetaEntries = sortByUpdatedDesc([
      toGalleryMetadataEntry(entryToPersist),
      ...existingEntries.filter((item) => item.id !== entry.id).map(toGalleryMetadataEntry),
    ])
    if (entryToPersist.documentJson.length > 0) {
      const localExisting = loadGalleryEntries().filter((item) => item.id !== entry.id)
      mirrorGalleryLocalIfWithinBudget([entryToPersist, ...localExisting])
    }
    return nextMetaEntries
  }
  const nextEntries = sortByUpdatedDesc([
    entry,
    ...existingEntries.filter((item) => item.id !== entry.id),
  ])
  writeGalleryEntriesLocal(nextEntries)
  return nextEntries
}

export async function moveProjectToTrashStorage(
  id: string,
  currentGallery: readonly SavedProjectEntry[],
  currentTrash: readonly SavedProjectEntry[],
): Promise<{ readonly gallery: SavedProjectEntry[]; readonly trash: SavedProjectEntry[] }> {
  const db = await openStudioDb()
  const listedTarget = currentGallery.find((item) => item.id === id)
  let fullTarget = listedTarget
  if (db !== null && (fullTarget === undefined || fullTarget.documentJson.length === 0)) {
    const stored = await idbGet<SavedProjectEntry>(db, STORE_PROJECTS, id)
    if (stored !== null) {
      fullTarget = stored
    }
  }
  const nextGallery = currentGallery.filter((item) => item.id !== id)
  const trashEntry = db !== null && fullTarget !== undefined ? toGalleryMetadataEntry(fullTarget) : fullTarget
  const nextTrash =
    trashEntry !== undefined
      ? sortByUpdatedDesc([trashEntry, ...currentTrash.filter((t) => t.id !== id)])
      : [...currentTrash]

  if (db !== null) {
    await idbDelete(db, STORE_PROJECTS, id)
    if (fullTarget !== undefined) await idbPut(db, STORE_TRASH, fullTarget)
    const localGallery = loadGalleryEntries().filter((item) => item.id !== id)
    mirrorGalleryLocalIfWithinBudget(localGallery)
    if (fullTarget !== undefined && fullTarget.documentJson.length > 0) {
      const localTrash = sortByUpdatedDesc([
        fullTarget,
        ...loadTrashEntries().filter((t) => t.id !== id),
      ])
      writeTrashEntriesLocal(localTrash)
    }
  } else {
    writeGalleryEntriesLocal(nextGallery)
    writeTrashEntriesLocal(nextTrash)
  }
  return { gallery: nextGallery, trash: nextTrash }
}

export async function restoreProjectFromTrashStorage(
  id: string,
  currentGallery: readonly SavedProjectEntry[],
  currentTrash: readonly SavedProjectEntry[],
  currentFolders: readonly GalleryFolder[] = [],
): Promise<{ readonly gallery: SavedProjectEntry[]; readonly trash: SavedProjectEntry[] }> {
  const db = await openStudioDb()
  let rawTarget = currentTrash.find((item) => item.id === id)
  if (db !== null && (rawTarget === undefined || rawTarget.documentJson.length === 0)) {
    const stored = await idbGet<SavedProjectEntry>(db, STORE_TRASH, id)
    if (stored !== null) {
      rawTarget = stored
    }
  }
  const fullTarget: SavedProjectEntry | undefined =
    rawTarget !== undefined
      ? {
          ...rawTarget,
          folderId: normalizeRestoredProjectFolderId(rawTarget.folderId, currentFolders),
        }
      : undefined
  const nextTrash = currentTrash.filter((item) => item.id !== id)
  const galleryEntry =
    db !== null && fullTarget !== undefined ? toGalleryMetadataEntry(fullTarget) : fullTarget
  const nextGallery =
    galleryEntry !== undefined
      ? sortByUpdatedDesc([galleryEntry, ...currentGallery.filter((g) => g.id !== id)])
      : [...currentGallery]

  if (db !== null) {
    await idbDelete(db, STORE_TRASH, id)
    if (fullTarget !== undefined) await idbPut(db, STORE_PROJECTS, fullTarget)
    if (fullTarget !== undefined && fullTarget.documentJson.length > 0) {
      const localGallery = sortByUpdatedDesc([
        fullTarget,
        ...loadGalleryEntries().filter((g) => g.id !== id),
      ])
      mirrorGalleryLocalIfWithinBudget(localGallery)
    }
    writeTrashEntriesLocal(loadTrashEntries().filter((item) => item.id !== id))
  } else {
    writeGalleryEntriesLocal(nextGallery)
    writeTrashEntriesLocal(nextTrash)
  }
  return { gallery: nextGallery, trash: nextTrash }
}

export async function permanentlyDeleteFromTrashStorage(
  id: string,
  currentTrash: readonly SavedProjectEntry[],
): Promise<SavedProjectEntry[]> {
  const nextTrash = currentTrash.filter((item) => item.id !== id)
  const db = await openStudioDb()
  if (db !== null) {
    await idbDelete(db, STORE_TRASH, id)
    await idbDelete(db, STORE_TIMELAPSE, id)
    writeTrashEntriesLocal(loadTrashEntries().filter((item) => item.id !== id))
  } else {
    writeTrashEntriesLocal(nextTrash)
  }
  return nextTrash
}

export async function emptyTrashStorage(): Promise<SavedProjectEntry[]> {
  const trashIds = loadTrashEntries().map((item) => item.id)
  const db = await openStudioDb()
  if (db !== null) {
    const idbTrash = await idbGetAllMetadata(db, STORE_TRASH)
    const allTrashIds = new Set([...trashIds, ...idbTrash.map((item) => item.id)])
    for (const id of allTrashIds) {
      await idbDelete(db, STORE_TIMELAPSE, id)
    }
    await idbClear(db, STORE_TRASH)
  }
  writeTrashEntriesLocal([])
  return []
}

export async function renameProjectInStorage(
  id: string,
  nextTitle: string,
  currentGallery: readonly SavedProjectEntry[],
): Promise<SavedProjectEntry[]> {
  const trimmed = nextTitle.trim()
  if (!trimmed) return [...currentGallery]
  const db = await openStudioDb()
  let fullStored: SavedProjectEntry | null = null
  if (db !== null) {
    fullStored = await idbGet<SavedProjectEntry>(db, STORE_PROJECTS, id)
  }
  let updatedTarget: SavedProjectEntry | null = null
  const next = currentGallery.map((item) => {
    if (item.id !== id) return item
    const sourceJson =
      item.documentJson.length > 0 ? item.documentJson : (fullStored?.documentJson ?? '')
    const parsed = sourceJson.length > 0 ? deserializeDocument(sourceJson) : null
    const updatedDocJson = parsed
      ? serializeDocument({ ...parsed, meta: { ...parsed.meta, title: trimmed } })
      : sourceJson
    updatedTarget = {
      ...item,
      title: trimmed,
      updatedAt: new Date().toISOString(),
      documentJson: updatedDocJson,
    }
    return db !== null ? toGalleryMetadataEntry(updatedTarget) : updatedTarget
  })
  const sorted = sortByUpdatedDesc(next)
  if (db !== null && updatedTarget !== null) {
    await idbPut(db, STORE_PROJECTS, updatedTarget)
    const localExisting = loadGalleryEntries()
    if (localExisting.some((entry) => entry.id === id)) {
      mirrorGalleryLocalIfWithinBudget(
        sortByUpdatedDesc(localExisting.map((entry) => (entry.id === id ? updatedTarget! : entry))),
      )
    }
  } else if (db === null) {
    writeGalleryEntriesLocal(sorted)
  }
  return sorted
}

export async function duplicateProjectInStorage(
  id: string,
  currentGallery: readonly SavedProjectEntry[],
): Promise<SavedProjectEntry[]> {
  const src = currentGallery.find((item) => item.id === id)
  if (!src) return [...currentGallery]
  const db = await openStudioDb()
  const fullSrc =
    src.documentJson.length > 0
      ? src
      : db !== null
        ? ((await idbGet<SavedProjectEntry>(db, STORE_PROJECTS, id)) ?? src)
        : src
  const copyId = `${fullSrc.id}-copy-${Date.now().toString(36)}`
  const now = new Date().toISOString()
  const parsed = fullSrc.documentJson.length > 0 ? deserializeDocument(fullSrc.documentJson) : null
  const nextTitle = `${fullSrc.title} Copy`
  const nextDocJson = parsed
    ? serializeDocument({
        ...parsed,
        id: copyId,
        meta: { ...parsed.meta, title: nextTitle, createdAt: now, updatedAt: now },
      })
    : fullSrc.documentJson
  const duplicated: SavedProjectEntry = {
    ...fullSrc,
    id: copyId,
    title: nextTitle,
    folderId: fullSrc.folderId ?? null,
    createdAt: now,
    updatedAt: now,
    documentJson: nextDocJson,
  }
  const listedDuplicated = db !== null ? toGalleryMetadataEntry(duplicated) : duplicated
  const sorted = sortByUpdatedDesc([listedDuplicated, ...currentGallery])
  if (db !== null) {
    await idbPut(db, STORE_PROJECTS, duplicated)
    const localExisting = loadGalleryEntries()
    mirrorGalleryLocalIfWithinBudget(sortByUpdatedDesc([duplicated, ...localExisting]))
  } else {
    writeGalleryEntriesLocal(sorted)
  }
  return sorted
}

export async function createGalleryFolderStorage(
  name: string,
  parentId: string | null,
  currentFolders: readonly GalleryFolder[],
): Promise<{ readonly folders: GalleryFolder[]; readonly created: GalleryFolder | null }> {
  const res = createGalleryFolderInList(currentFolders, name, parentId)
  if (res.created === null) return res
  const db = await openStudioDb()
  await persistFoldersMeta(db, res.folders)
  return res
}

export async function renameGalleryFolderStorage(
  folderId: string,
  nextName: string,
  currentFolders: readonly GalleryFolder[],
): Promise<GalleryFolder[]> {
  const nextFolders = renameGalleryFolderInList(currentFolders, folderId, nextName)
  const db = await openStudioDb()
  await persistFoldersMeta(db, nextFolders)
  return nextFolders
}

export async function deleteGalleryFolderStorage(
  folderId: string,
  currentFolders: readonly GalleryFolder[],
  currentGallery: readonly SavedProjectEntry[],
): Promise<{
  readonly folders: GalleryFolder[]
  readonly gallery: SavedProjectEntry[]
  readonly fallbackParentId: string | null
}> {
  const res = deleteGalleryFolderInList(currentFolders, currentGallery, folderId)
  const db = await openStudioDb()
  await persistFoldersMeta(db, res.folders)
  if (db !== null) {
    for (const proj of res.updatedProjects) {
      let fullProj = proj
      if (fullProj.documentJson.length === 0) {
        const stored = await idbGet<SavedProjectEntry>(db, STORE_PROJECTS, proj.id)
        if (stored !== null && stored.documentJson.length > 0) {
          fullProj = { ...proj, documentJson: stored.documentJson }
        }
      }
      await idbPut(db, STORE_PROJECTS, fullProj)
    }
  }
  const sortedGallery = sortByUpdatedDesc(
    db !== null ? res.projects.map(toGalleryMetadataEntry) : res.projects,
  )
  if (db !== null) {
    const updatedMap = new Map(res.updatedProjects.map((p) => [p.id, p]))
    const localSynced = loadGalleryEntries().map((entry) => {
      const updated = updatedMap.get(entry.id)
      return updated !== undefined ? { ...entry, folderId: updated.folderId } : entry
    })
    mirrorGalleryLocalIfWithinBudget(localSynced)
  } else {
    writeGalleryEntriesLocal(sortedGallery)
  }
  return {
    folders: res.folders,
    gallery: sortedGallery,
    fallbackParentId: res.fallbackParentId,
  }
}

export async function moveProjectToFolderStorage(
  projectId: string,
  targetFolderId: string | null,
  currentFolders: readonly GalleryFolder[],
  currentGallery: readonly SavedProjectEntry[],
): Promise<{ readonly gallery: SavedProjectEntry[]; readonly moved: SavedProjectEntry | null }> {
  const res = moveProjectToFolderInList(currentGallery, currentFolders, projectId, targetFolderId)
  if (res.moved === null) return { gallery: [...currentGallery], moved: null }
  const db = await openStudioDb()
  let fullMoved = res.moved
  if (db !== null) {
    if (fullMoved.documentJson.length === 0) {
      const stored = await idbGet<SavedProjectEntry>(db, STORE_PROJECTS, projectId)
      if (stored !== null && stored.documentJson.length > 0) {
        fullMoved = { ...res.moved, documentJson: stored.documentJson }
      }
    }
    await idbPut(db, STORE_PROJECTS, fullMoved)
    const sortedGallery = sortByUpdatedDesc(res.projects.map(toGalleryMetadataEntry))
    const localSynced = loadGalleryEntries().map((entry) =>
      entry.id === projectId ? { ...entry, folderId: fullMoved.folderId } : entry,
    )
    mirrorGalleryLocalIfWithinBudget(localSynced)
    return { gallery: sortedGallery, moved: fullMoved }
  }
  const sortedGallery = sortByUpdatedDesc(res.projects)
  writeGalleryEntriesLocal(sortedGallery)
  return { gallery: sortedGallery, moved: fullMoved }
}

export async function moveGalleryFolderStorage(
  folderId: string,
  targetParentId: string | null,
  currentFolders: readonly GalleryFolder[],
): Promise<{ readonly folders: GalleryFolder[]; readonly moved: GalleryFolder | null }> {
  const res = moveGalleryFolderInList(currentFolders, folderId, targetParentId)
  if (res.moved === null) return res
  const db = await openStudioDb()
  await persistFoldersMeta(db, res.folders)
  return res
}

let recoveryQueue: Promise<unknown> = Promise.resolve()
let recoveryGeneration = 0

function enqueueRecoveryOp<T>(task: () => Promise<T>): Promise<T> {
  const next = recoveryQueue.then(task, task)
  recoveryQueue = next.catch(() => undefined)
  return next
}

export function bumpRecoveryGeneration(): number {
  recoveryGeneration += 1
  return recoveryGeneration
}

export function currentRecoveryGeneration(): number {
  return recoveryGeneration
}

export function writeRecoverySnapshot(
  doc: ProjectDocument,
  dirty: boolean,
  expectedGeneration?: number,
): Promise<StorageWriteResult> {
  const targetGeneration = expectedGeneration ?? recoveryGeneration
  const serialized = serializeDocument(doc)
  return enqueueRecoveryOp(async () => {
    if (targetGeneration !== recoveryGeneration) {
      return { ok: true, quotaExceeded: false }
    }
    const db = await openStudioDb()
    if (targetGeneration !== recoveryGeneration) {
      return { ok: true, quotaExceeded: false }
    }
    const record: RecoverySnapshotRecord = {
      id: 'active',
      projectId: doc.id,
      title: doc.meta.title,
      updatedAt: new Date().toISOString(),
      dirty,
      documentJson: serialized,
    }
    if (db === null) {
      try {
        window.sessionStorage.setItem('pxlb.recovery.active', JSON.stringify(record))
        return { ok: true, quotaExceeded: false }
      } catch (err) {
        return {
          ok: false,
          quotaExceeded: true,
          error: err instanceof Error ? err.message : 'Recovery snapshot write failed',
        }
      }
    }
    return idbPut(db, STORE_RECOVERY, record)
  })
}

export function clearRecoverySnapshot(): Promise<void> {
  bumpRecoveryGeneration()
  return enqueueRecoveryOp(async () => {
    try {
      window.sessionStorage.removeItem('pxlb.recovery.active')
    } catch {
      // Ignore cleanup error
    }
    const db = await openStudioDb()
    if (db === null) return
    await idbDelete(db, STORE_RECOVERY, 'active')
  })
}

export function loadRecoverySnapshot(): Promise<RecoverySnapshotRecord | null> {
  return enqueueRecoveryOp(async () => {
    const db = await openStudioDb()
    if (db === null) {
      try {
        const raw = window.sessionStorage.getItem('pxlb.recovery.active')
        return raw ? (JSON.parse(raw) as RecoverySnapshotRecord) : null
      } catch {
        return null
      }
    }
    return idbGet<RecoverySnapshotRecord>(db, STORE_RECOVERY, 'active')
  })
}

function loadBackupLibraryLocal(): ArtworkBackupLibrary {
  try {
    const raw = window.localStorage.getItem(BACKUP_LOCAL_KEY)
    if (raw === null) return EMPTY_BACKUP_LIBRARY
    return normalizeBackupLibrary(JSON.parse(raw) as unknown)
  } catch {
    return EMPTY_BACKUP_LIBRARY
  }
}

export async function saveArtworkBackupLibrary(
  library: ArtworkBackupLibrary,
): Promise<StorageWriteResult> {
  const db = await openStudioDb()
  if (db === null) {
    try {
      window.localStorage.setItem(BACKUP_LOCAL_KEY, JSON.stringify(library))
      return { ok: true, quotaExceeded: false }
    } catch (err) {
      const quotaExceeded =
        err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22)
      return {
        ok: false,
        quotaExceeded,
        error: quotaExceeded ? 'Storage quota exceeded.' : 'Could not store artwork backups',
      }
    }
  }
  return idbPut(db, STORE_META, { key: META_BACKUPS_KEY, library })
}

export async function loadCloudSyncMetaRaw(): Promise<unknown> {
  const db = await openStudioDb()
  if (db === null) {
    try {
      const raw = window.localStorage.getItem(CLOUD_SYNC_LOCAL_KEY)
      return raw ? (JSON.parse(raw) as unknown) : null
    } catch {
      return null
    }
  }
  const row = await idbGet<{ meta?: unknown }>(db, STORE_META, META_CLOUD_SYNC_KEY)
  return row?.meta ?? null
}

export async function saveCloudSyncMetaRaw(meta: unknown): Promise<StorageWriteResult> {
  const db = await openStudioDb()
  if (db === null) {
    try {
      window.localStorage.setItem(CLOUD_SYNC_LOCAL_KEY, JSON.stringify(meta))
      return { ok: true, quotaExceeded: false }
    } catch (err) {
      const quotaExceeded =
        err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22)
      return {
        ok: false,
        quotaExceeded,
        error: quotaExceeded ? 'Storage quota exceeded.' : 'Could not store cloud sync metadata',
      }
    }
  }
  return idbPut(db, STORE_META, { key: META_CLOUD_SYNC_KEY, meta })
}

export function normalizeCloudSyncDiscovery(raw: unknown): CloudSyncDiscoveryRecord | null {
  if (typeof raw !== 'object' || raw === null) return null
  const rec = raw as Partial<CloudSyncDiscoveryRecord>
  if (typeof rec.uid !== 'string' || rec.uid.length === 0) return null
  return {
    uid: rec.uid,
    discoveredAt:
      typeof rec.discoveredAt === 'string' ? rec.discoveredAt : new Date().toISOString(),
  }
}

export async function loadCloudSyncDiscoveryRaw(): Promise<CloudSyncDiscoveryRecord | null> {
  const db = await openStudioDb()
  if (db === null) {
    try {
      const raw = window.localStorage.getItem(CLOUD_DISCOVERY_LOCAL_KEY)
      return raw ? normalizeCloudSyncDiscovery(JSON.parse(raw) as unknown) : null
    } catch {
      return null
    }
  }
  const row = await idbGet<{ discovery?: unknown }>(db, STORE_META, META_CLOUD_DISCOVERY_KEY)
  return normalizeCloudSyncDiscovery(row?.discovery)
}

export async function saveCloudSyncDiscoveryRaw(
  discovery: CloudSyncDiscoveryRecord | null,
): Promise<StorageWriteResult> {
  const db = await openStudioDb()
  if (db === null) {
    try {
      if (discovery === null) {
        window.localStorage.removeItem(CLOUD_DISCOVERY_LOCAL_KEY)
      } else {
        window.localStorage.setItem(CLOUD_DISCOVERY_LOCAL_KEY, JSON.stringify(discovery))
      }
      return { ok: true, quotaExceeded: false }
    } catch (err) {
      const quotaExceeded =
        err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22)
      return {
        ok: false,
        quotaExceeded,
        error: quotaExceeded ? 'Storage quota exceeded.' : 'Could not store cloud discovery record',
      }
    }
  }
  if (discovery === null) {
    const deleted = await idbDelete(db, STORE_META, META_CLOUD_DISCOVERY_KEY)
    return { ok: deleted, quotaExceeded: false }
  }
  return idbPut(db, STORE_META, { key: META_CLOUD_DISCOVERY_KEY, discovery })
}

const fileSyncMetaMap = new Map<string, LocalFileSyncMeta>()

export function getFileSyncMeta(projectId: string): LocalFileSyncMeta | null {
  return fileSyncMetaMap.get(projectId) ?? null
}

export function setFileSyncMeta(projectId: string, meta: LocalFileSyncMeta): void {
  fileSyncMetaMap.set(projectId, meta)
}

export function hasFileSyncConflict(
  projectId: string,
  diskLastModified: number,
  localUpdatedAt: string,
): boolean {
  const prev = fileSyncMetaMap.get(projectId)
  if (!prev) return false
  const localTs = Date.parse(localUpdatedAt)
  const syncTs = Date.parse(prev.syncedAt)
  return diskLastModified > prev.lastModified && Number.isFinite(localTs) && localTs > syncTs
}

export interface RawTimelapseIdbRecord {
  readonly projectId: string
  readonly bytes: Uint8Array
  readonly frameCount: number
  readonly width: number
  readonly height: number
  readonly byteLength: number
  readonly lastHash: string
  readonly updatedAt: string
}

export async function readTimelapseIdbRecord(
  projectId: string,
): Promise<{ readonly available: boolean; readonly record: RawTimelapseIdbRecord | null }> {
  const db = await openStudioDb()
  if (db === null) return { available: false, record: null }
  const record = await idbGet<RawTimelapseIdbRecord>(db, STORE_TIMELAPSE, projectId)
  return { available: true, record }
}

export async function listTimelapseIdbRecords(): Promise<{
  readonly available: boolean
  readonly records: RawTimelapseIdbRecord[]
}> {
  const db = await openStudioDb()
  if (db === null) return { available: false, records: [] }
  try {
    const records = await idbGetAll<RawTimelapseIdbRecord>(db, STORE_TIMELAPSE)
    return { available: true, records }
  } catch {
    return { available: true, records: [] }
  }
}

export async function writeTimelapseIdbRecord(
  record: RawTimelapseIdbRecord,
): Promise<{ readonly available: boolean; readonly result: StorageWriteResult }> {
  const db = await openStudioDb()
  if (db === null) {
    return { available: false, result: { ok: false, quotaExceeded: false } }
  }
  const result = await idbPut(db, STORE_TIMELAPSE, record)
  return { available: true, result }
}

export async function deleteTimelapseIdbRecord(projectId: string): Promise<boolean> {
  const db = await openStudioDb()
  if (db === null) return false
  return idbDelete(db, STORE_TIMELAPSE, projectId)
}

export async function clearAllTimelapseIdbRecords(): Promise<boolean> {
  const db = await openStudioDb()
  if (db === null) return false
  return idbClear(db, STORE_TIMELAPSE)
}
