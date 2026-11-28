import type { ProjectDocument } from '@pxlb/document'
import {
  buildSavedProjectEntry,
  deserializeDocument,
  loadGalleryEntries,
  loadTrashEntries,
  saveProjectToGalleryChecked,
  serializeDocument,
  type SavedProjectEntry,
  type StorageWriteResult,
} from './persistence'

const DB_NAME = 'pxlb-studio-db'
const DB_VERSION = 1
const STORE_PROJECTS = 'projects'
const STORE_TRASH = 'trash'
const STORE_RECOVERY = 'recovery'
const STORE_META = 'meta'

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
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly')
    const req = tx.objectStore(storeName).getAll()
    req.onsuccess = () => resolve((req.result as T[]) ?? [])
    req.onerror = () => reject(req.error ?? new Error(`IndexedDB read failed on ${storeName}`))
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

export async function initStudioStorage(): Promise<{
  readonly gallery: SavedProjectEntry[]
  readonly trash: SavedProjectEntry[]
  readonly recovery: RecoverySnapshotRecord | null
  readonly backend: 'indexeddb' | 'localstorage'
}> {
  const db = await openStudioDb()
  if (db === null) {
    return {
      gallery: sortByUpdatedDesc(loadGalleryEntries()),
      trash: sortByUpdatedDesc(loadTrashEntries()),
      recovery: null,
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

  const projects = sortByUpdatedDesc(await idbGetAll<SavedProjectEntry>(db, STORE_PROJECTS))
  const trash = sortByUpdatedDesc(await idbGetAll<SavedProjectEntry>(db, STORE_TRASH))
  const recovery = await idbGet<RecoverySnapshotRecord>(db, STORE_RECOVERY, 'active')
  return { gallery: projects, trash, recovery, backend: 'indexeddb' }
}

export async function saveProjectToStudioStorage(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
  existingEntries: readonly SavedProjectEntry[],
): Promise<{
  readonly entries: SavedProjectEntry[]
  readonly writeResult: StorageWriteResult
  readonly savedEntry: SavedProjectEntry
}> {
  const existing = existingEntries.find((item) => item.id === doc.id)
  const savedEntry = buildSavedProjectEntry(doc, composite, existing?.createdAt)
  const nextEntries = sortByUpdatedDesc([
    savedEntry,
    ...existingEntries.filter((item) => item.id !== doc.id),
  ])

  const db = await openStudioDb()
  if (db === null) {
    const res = saveProjectToGalleryChecked(doc, composite)
    return { entries: res.entries, writeResult: res.writeResult, savedEntry }
  }

  const writeResult = await idbPut(db, STORE_PROJECTS, savedEntry)
  // Best-effort mirror to localStorage only when small; never hide IDB errors.
  saveProjectToGalleryChecked(doc, composite)
  return { entries: nextEntries, writeResult, savedEntry }
}

export async function moveProjectToTrashStorage(
  id: string,
  currentGallery: readonly SavedProjectEntry[],
  currentTrash: readonly SavedProjectEntry[],
): Promise<{ readonly gallery: SavedProjectEntry[]; readonly trash: SavedProjectEntry[] }> {
  const target = currentGallery.find((item) => item.id === id)
  const nextGallery = currentGallery.filter((item) => item.id !== id)
  const nextTrash =
    target !== undefined
      ? sortByUpdatedDesc([target, ...currentTrash.filter((t) => t.id !== id)])
      : [...currentTrash]

  const db = await openStudioDb()
  if (db !== null) {
    await idbDelete(db, STORE_PROJECTS, id)
    if (target !== undefined) await idbPut(db, STORE_TRASH, target)
  }
  return { gallery: nextGallery, trash: nextTrash }
}

export async function restoreProjectFromTrashStorage(
  id: string,
  currentGallery: readonly SavedProjectEntry[],
  currentTrash: readonly SavedProjectEntry[],
): Promise<{ readonly gallery: SavedProjectEntry[]; readonly trash: SavedProjectEntry[] }> {
  const target = currentTrash.find((item) => item.id === id)
  const nextTrash = currentTrash.filter((item) => item.id !== id)
  const nextGallery =
    target !== undefined
      ? sortByUpdatedDesc([target, ...currentGallery.filter((g) => g.id !== id)])
      : [...currentGallery]

  const db = await openStudioDb()
  if (db !== null) {
    await idbDelete(db, STORE_TRASH, id)
    if (target !== undefined) await idbPut(db, STORE_PROJECTS, target)
  }
  return { gallery: nextGallery, trash: nextTrash }
}

export async function permanentlyDeleteFromTrashStorage(
  id: string,
  currentTrash: readonly SavedProjectEntry[],
): Promise<SavedProjectEntry[]> {
  const nextTrash = currentTrash.filter((item) => item.id !== id)
  const db = await openStudioDb()
  if (db !== null) await idbDelete(db, STORE_TRASH, id)
  return nextTrash
}

export async function emptyTrashStorage(): Promise<SavedProjectEntry[]> {
  const db = await openStudioDb()
  if (db !== null) await idbClear(db, STORE_TRASH)
  return []
}

export async function renameProjectInStorage(
  id: string,
  nextTitle: string,
  currentGallery: readonly SavedProjectEntry[],
): Promise<SavedProjectEntry[]> {
  const trimmed = nextTitle.trim()
  if (!trimmed) return [...currentGallery]
  let updatedTarget: SavedProjectEntry | null = null
  const next = currentGallery.map((item) => {
    if (item.id !== id) return item
    const parsed = deserializeDocument(item.documentJson)
    const updatedDocJson = parsed
      ? serializeDocument({ ...parsed, meta: { ...parsed.meta, title: trimmed } })
      : item.documentJson
    updatedTarget = {
      ...item,
      title: trimmed,
      updatedAt: new Date().toISOString(),
      documentJson: updatedDocJson,
    }
    return updatedTarget
  })
  const db = await openStudioDb()
  if (db !== null && updatedTarget !== null) {
    await idbPut(db, STORE_PROJECTS, updatedTarget)
  }
  return sortByUpdatedDesc(next)
}

export async function duplicateProjectInStorage(
  id: string,
  currentGallery: readonly SavedProjectEntry[],
): Promise<SavedProjectEntry[]> {
  const src = currentGallery.find((item) => item.id === id)
  if (!src) return [...currentGallery]
  const copyId = `${src.id}-copy-${Date.now().toString(36)}`
  const now = new Date().toISOString()
  const parsed = deserializeDocument(src.documentJson)
  const nextTitle = `${src.title} Copy`
  const nextDocJson = parsed
    ? serializeDocument({
        ...parsed,
        id: copyId,
        meta: { ...parsed.meta, title: nextTitle, createdAt: now, updatedAt: now },
      })
    : src.documentJson
  const duplicated: SavedProjectEntry = {
    ...src,
    id: copyId,
    title: nextTitle,
    createdAt: now,
    updatedAt: now,
    documentJson: nextDocJson,
  }
  const db = await openStudioDb()
  if (db !== null) {
    await idbPut(db, STORE_PROJECTS, duplicated)
  }
  return sortByUpdatedDesc([duplicated, ...currentGallery])
}

export async function writeRecoverySnapshot(
  doc: ProjectDocument,
  dirty: boolean,
): Promise<StorageWriteResult> {
  const db = await openStudioDb()
  const record: RecoverySnapshotRecord = {
    id: 'active',
    projectId: doc.id,
    title: doc.meta.title,
    updatedAt: new Date().toISOString(),
    dirty,
    documentJson: serializeDocument(doc),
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
}

export async function clearRecoverySnapshot(): Promise<void> {
  const db = await openStudioDb()
  if (db === null) {
    try {
      window.sessionStorage.removeItem('pxlb.recovery.active')
    } catch {
      // Ignore cleanup error
    }
    return
  }
  await idbDelete(db, STORE_RECOVERY, 'active')
}

export async function loadRecoverySnapshot(): Promise<RecoverySnapshotRecord | null> {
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
