import {
  assertValidDocument,
  createPixelBufferFromBytes,
  migrateTileSystemDocument,
  normalizeArtworkStats,
  normalizeDocumentEffects,
  normalizeGridConfig,
  normalizePerspectiveGuideConfig,
  type ArtworkStats,
  type EffectPreset,
  type PixelColorMode,
  type ProjectDocument,
} from '@pxlb/document'
import type { PixelClipboard, PixelClipboardOffCanvasPixel, Point } from './model'
import {
  deserializeVolumetricProjectData,
  serializeVolumetricProjectData,
} from '@pxlb/volumetric'
import { normalizeProject3DSettings } from './three/settings'

const GALLERY_KEY = 'pxlb.studio.gallery.v1'
const TRASH_KEY = 'pxlb.studio.trash.v1'
const FOLDERS_KEY = 'pxlb.studio.folders.v1'
const PREFS_KEY = 'pxlb.studio.prefs.v1'
export const WORKSPACE_PREFS_STORAGE_KEY = PREFS_KEY
const PRESETS_KEY = 'pxlb.studio.presets.v1'
const EFFECT_PRESETS_KEY = 'pxlb.studio.effect-presets.v1'
const CUSTOM_BRUSHES_KEY = 'pxlb.studio.cbrushes.v1'
const CUSTOM_OBJECTS_KEY = 'pxlb.studio.cobjects.v1'
const PALETTE_GRID_KEY = 'pxlb.studio.palgrid.v1'

export interface GalleryFolder {
  readonly id: string
  readonly name: string
  readonly parentId: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export interface SavedProjectEntry {
  readonly id: string
  readonly title: string
  readonly width: number
  readonly height: number
  readonly layerCount: number
  readonly frameCount: number
  readonly folderId?: string | null | undefined
  readonly stats?: ArtworkStats
  readonly createdAt?: string
  readonly updatedAt: string
  readonly thumbnailUrl: string | null
  readonly documentJson: string
}

export interface SerializedPixelBuffer {
  readonly kind: 'indexed8' | 'rgba8'
  readonly width: number
  readonly height: number
  readonly paletteId?: string
  readonly dataBase64: string
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function serializeDocument(doc: ProjectDocument): string {
  const cels: Record<string, unknown> = {}
  for (const [id, cel] of Object.entries(doc.cels)) {
    const raw = cel.buffer.data.toUint8Array()
    cels[id] = {
      ...cel,
      buffer: {
        kind: cel.buffer.kind,
        width: cel.buffer.width,
        height: cel.buffer.height,
        paletteId: cel.buffer.kind === 'indexed8' ? cel.buffer.paletteId : undefined,
        dataBase64: uint8ToBase64(raw),
      },
    }
  }
  const volumetric =
    doc.volumetric !== undefined
      ? serializeVolumetricProjectData(doc.volumetric)
      : undefined
  return JSON.stringify({
    ...doc,
    cels,
    ...(volumetric !== undefined ? { volumetric } : {}),
  })
}

export function deserializeDocument(json: string): ProjectDocument | null {
  try {
    const parsed = JSON.parse(json) as ProjectDocument & {
      cels: Record<
        string,
        {
          id: string
          layerId: string
          frameId: string
          opacity: number
          zIndexOverride: number | null
          linkedFrom: string | null
          buffer: SerializedPixelBuffer
        }
      >
    }
    const cels: ProjectDocument['cels'] = {}
    const rebuilt: Record<string, unknown> = {}
    for (const [id, cel] of Object.entries(parsed.cels)) {
      const bytes = base64ToUint8(cel.buffer.dataBase64)
      rebuilt[id] = {
        ...cel,
        buffer:
          cel.buffer.kind === 'indexed8'
            ? createPixelBufferFromBytes(
                'indexed8',
                cel.buffer.width,
                cel.buffer.height,
                cel.buffer.paletteId ?? parsed.palette.id,
                bytes,
              )
            : createPixelBufferFromBytes(
                'rgba8',
                cel.buffer.width,
                cel.buffer.height,
                bytes,
              ),
      }
    }
    Object.assign(cels, rebuilt)
    const normalizedEffects =
      parsed.effects !== undefined ? normalizeDocumentEffects(parsed.effects) : undefined
    const volumetric =
      parsed.volumetric !== undefined
        ? deserializeVolumetricProjectData(parsed.volumetric, parsed.palette?.id)
        : undefined
    if (parsed.volumetric !== undefined && volumetric === null) {
      return null
    }
    const document = migrateTileSystemDocument({
      ...parsed,
      cels,
      ...(parsed.stats !== undefined ? { stats: normalizeArtworkStats(parsed.stats) } : {}),
      ...(parsed.threeD !== undefined ? { threeD: normalizeProject3DSettings(parsed.threeD) } : {}),
      ...(normalizedEffects !== undefined && normalizedEffects.length > 0
        ? { effects: normalizedEffects }
        : {}),
      ...(volumetric !== undefined && volumetric !== null ? { volumetric } : {}),
      ...(parsed.grid !== undefined ? { grid: normalizeGridConfig(parsed.grid) } : {}),
      ...(parsed.perspectiveGuides !== undefined
        ? {
            perspectiveGuides: normalizePerspectiveGuideConfig(
              parsed.perspectiveGuides,
              parsed.canvas.width,
              parsed.canvas.height,
            ),
          }
        : {}),
    })
    assertValidDocument(document)
    return document
  } catch {
    return null
  }
}

export function renderThumbnailUrl(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): string | null {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx === null) return null
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

export function loadGalleryEntries(): SavedProjectEntry[] {
  try {
    const raw = window.localStorage.getItem(GALLERY_KEY)
    if (raw === null) return []
    const list = JSON.parse(raw)
    return Array.isArray(list) ? (list as SavedProjectEntry[]) : []
  } catch {
    return []
  }
}

export function loadTrashEntries(): SavedProjectEntry[] {
  try {
    const raw = window.localStorage.getItem(TRASH_KEY)
    if (raw === null) return []
    const list = JSON.parse(raw)
    return Array.isArray(list) ? (list as SavedProjectEntry[]) : []
  } catch {
    return []
  }
}

export interface StorageWriteResult {
  readonly ok: boolean
  readonly quotaExceeded: boolean
  readonly error?: string
}

function isQuotaError(err: unknown): boolean {
  if (typeof DOMException !== 'undefined' && err instanceof DOMException) {
    return (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22
    )
  }
  return err instanceof Error && /quota/i.test(err.name + ' ' + err.message)
}

function writeGalleryList(key: string, list: readonly SavedProjectEntry[]): StorageWriteResult {
  try {
    window.localStorage.setItem(key, JSON.stringify(list))
    return { ok: true, quotaExceeded: false }
  } catch (err) {
    const quotaExceeded = isQuotaError(err)
    const error = quotaExceeded
      ? 'Browser storage quota exceeded. Export .px/.json or remove unused projects.'
      : err instanceof Error
        ? err.message
        : 'Storage write failed'
    return { ok: false, quotaExceeded, error }
  }
}

export function writeGalleryEntriesLocal(list: readonly SavedProjectEntry[]): StorageWriteResult {
  return writeGalleryList(GALLERY_KEY, list)
}

export function writeTrashEntriesLocal(list: readonly SavedProjectEntry[]): StorageWriteResult {
  return writeGalleryList(TRASH_KEY, list)
}

export function buildSavedProjectEntry(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
  existingCreatedAt?: string,
  existingFolderId?: string | null,
): SavedProjectEntry {
  const now = new Date().toISOString()
  return {
    id: doc.id,
    title: doc.meta.title,
    width: doc.canvas.width,
    height: doc.canvas.height,
    layerCount: doc.rootLayerIds.length,
    frameCount: doc.frames.length,
    folderId: existingFolderId ?? null,
    stats: normalizeArtworkStats(doc.stats),
    createdAt: existingCreatedAt ?? doc.meta.createdAt ?? now,
    updatedAt: now,
    thumbnailUrl: renderThumbnailUrl(composite, doc.canvas.width, doc.canvas.height),
    documentJson: serializeDocument(doc),
  }
}

export function saveProjectToGalleryChecked(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
  fallbackFolderId?: string | null,
): { readonly entries: SavedProjectEntry[]; readonly writeResult: StorageWriteResult } {
  const entries = loadGalleryEntries()
  const existing = entries.find((item) => item.id === doc.id)
  const resolvedFolderId = existing !== undefined ? (existing.folderId ?? null) : (fallbackFolderId ?? null)
  const nextEntry = buildSavedProjectEntry(doc, composite, existing?.createdAt, resolvedFolderId)
  const filtered = entries.filter((item) => item.id !== doc.id)
  const next = [nextEntry, ...filtered]
  const writeResult = writeGalleryList(GALLERY_KEY, next)
  return { entries: writeResult.ok ? next : entries, writeResult }
}

export function saveProjectToGallery(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
  fallbackFolderId?: string | null,
): SavedProjectEntry[] {
  return saveProjectToGalleryChecked(doc, composite, fallbackFolderId).entries
}

export function loadGalleryFolders(): GalleryFolder[] {
  try {
    const raw = window.localStorage.getItem(FOLDERS_KEY)
    if (raw === null) return []
    const list = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list
      .filter(
        (item): item is GalleryFolder =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as GalleryFolder).id === 'string' &&
          typeof (item as GalleryFolder).name === 'string',
      )
      .map((item) => ({
        id: item.id,
        name: item.name,
        parentId: typeof item.parentId === 'string' ? item.parentId : null,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      }))
  } catch {
    return []
  }
}

export function saveGalleryFolders(folders: readonly GalleryFolder[]): StorageWriteResult {
  try {
    window.localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders))
    return { ok: true, quotaExceeded: false }
  } catch (err) {
    const quotaExceeded = isQuotaError(err)
    return {
      ok: false,
      quotaExceeded,
      error: quotaExceeded
        ? 'Browser storage quota exceeded while saving gallery folders.'
        : err instanceof Error
          ? err.message
          : 'Failed to save gallery folders',
    }
  }
}

export function sanitizeGalleryFolderName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 64)
}

export function isGalleryFolderDescendant(
  folders: readonly GalleryFolder[],
  candidateParentId: string | null,
  folderId: string,
): boolean {
  if (candidateParentId === null) return false
  if (candidateParentId === folderId) return true
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const visited = new Set<string>([folderId])
  let cursor: string | null = candidateParentId
  while (cursor !== null) {
    if (visited.has(cursor)) return true
    visited.add(cursor)
    const node = byId.get(cursor)
    if (node === undefined) return false
    cursor = node.parentId
  }
  return false
}

export function createGalleryFolderInList(
  folders: readonly GalleryFolder[],
  name: string,
  parentId: string | null = null,
): { readonly folders: GalleryFolder[]; readonly created: GalleryFolder | null } {
  const cleanName = sanitizeGalleryFolderName(name)
  if (!cleanName) return { folders: [...folders], created: null }
  const resolvedParentId =
    parentId !== null && folders.some((folder) => folder.id === parentId) ? parentId : null
  const now = new Date().toISOString()
  const created: GalleryFolder = {
    id: `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    parentId: resolvedParentId,
    createdAt: now,
    updatedAt: now,
  }
  return {
    folders: [created, ...folders],
    created,
  }
}

export function renameGalleryFolderInList(
  folders: readonly GalleryFolder[],
  folderId: string,
  nextName: string,
): GalleryFolder[] {
  const cleanName = sanitizeGalleryFolderName(nextName)
  if (!cleanName) return [...folders]
  const now = new Date().toISOString()
  return folders.map((folder) =>
    folder.id === folderId ? { ...folder, name: cleanName, updatedAt: now } : folder,
  )
}

export function deleteGalleryFolderInList(
  folders: readonly GalleryFolder[],
  projects: readonly SavedProjectEntry[],
  folderId: string,
): {
  readonly folders: GalleryFolder[]
  readonly projects: SavedProjectEntry[]
  readonly updatedProjects: SavedProjectEntry[]
  readonly updatedChildFolders: GalleryFolder[]
  readonly fallbackParentId: string | null
} {
  const target = folders.find((folder) => folder.id === folderId)
  if (target === undefined) {
    return {
      folders: [...folders],
      projects: [...projects],
      updatedProjects: [],
      updatedChildFolders: [],
      fallbackParentId: null,
    }
  }
  const fallbackParentId =
    target.parentId !== null && folders.some((f) => f.id === target.parentId && f.id !== folderId)
      ? target.parentId
      : null
  const now = new Date().toISOString()
  const updatedChildFolders: GalleryFolder[] = []
  const nextFolders = folders
    .filter((folder) => folder.id !== folderId)
    .map((folder) => {
      if (folder.parentId !== folderId) return folder
      const reparented: GalleryFolder = {
        ...folder,
        parentId: fallbackParentId,
        updatedAt: now,
      }
      updatedChildFolders.push(reparented)
      return reparented
    })
  const updatedProjects: SavedProjectEntry[] = []
  const nextProjects = projects.map((project) => {
    if ((project.folderId ?? null) !== folderId) return project
    const moved: SavedProjectEntry = {
      ...project,
      folderId: fallbackParentId,
      updatedAt: now,
    }
    updatedProjects.push(moved)
    return moved
  })
  return {
    folders: nextFolders,
    projects: nextProjects,
    updatedProjects,
    updatedChildFolders,
    fallbackParentId,
  }
}

export function moveProjectToFolderInList(
  projects: readonly SavedProjectEntry[],
  folders: readonly GalleryFolder[],
  projectId: string,
  targetFolderId: string | null,
): { readonly projects: SavedProjectEntry[]; readonly moved: SavedProjectEntry | null } {
  if (targetFolderId !== null && !folders.some((folder) => folder.id === targetFolderId)) {
    return { projects: [...projects], moved: null }
  }
  const target = projects.find((item) => item.id === projectId)
  if (target === undefined) {
    return { projects: [...projects], moved: null }
  }
  if ((target.folderId ?? null) === targetFolderId) {
    return { projects: [...projects], moved: null }
  }
  const moved: SavedProjectEntry = {
    ...target,
    folderId: targetFolderId,
    updatedAt: new Date().toISOString(),
  }
  return {
    projects: projects.map((item) => (item.id === projectId ? moved : item)),
    moved,
  }
}

export function moveGalleryFolderInList(
  folders: readonly GalleryFolder[],
  folderId: string,
  targetParentId: string | null,
): { readonly folders: GalleryFolder[]; readonly moved: GalleryFolder | null } {
  const target = folders.find((folder) => folder.id === folderId)
  if (target === undefined) return { folders: [...folders], moved: null }
  if (
    targetParentId !== null &&
    (!folders.some((folder) => folder.id === targetParentId) ||
      isGalleryFolderDescendant(folders, targetParentId, folderId))
  ) {
    return { folders: [...folders], moved: null }
  }
  if (target.parentId === targetParentId) {
    return { folders: [...folders], moved: null }
  }
  const moved: GalleryFolder = {
    ...target,
    parentId: targetParentId,
    updatedAt: new Date().toISOString(),
  }
  return {
    folders: folders.map((folder) => (folder.id === folderId ? moved : folder)),
    moved,
  }
}

export function resolveGalleryBreadcrumbs(
  folders: readonly GalleryFolder[],
  currentFolderId: string | null,
): GalleryFolder[] {
  if (currentFolderId === null) return []
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const chain: GalleryFolder[] = []
  const visited = new Set<string>()
  let cursor: string | null = currentFolderId
  while (cursor !== null && !visited.has(cursor)) {
    visited.add(cursor)
    const node = byId.get(cursor)
    if (node === undefined) break
    chain.unshift(node)
    cursor = node.parentId
  }
  return chain
}

export function countGalleryFolderItems(
  folders: readonly GalleryFolder[],
  projects: readonly SavedProjectEntry[],
  folderId: string,
): number {
  const subfolderCount = folders.filter((folder) => folder.parentId === folderId).length
  const projectCount = projects.filter((project) => (project.folderId ?? null) === folderId).length
  return subfolderCount + projectCount
}

export function normalizeRestoredProjectFolderId(
  folderId: string | null | undefined,
  folders: readonly GalleryFolder[],
): string | null {
  if (folderId === null || folderId === undefined) return null
  return folders.some((folder) => folder.id === folderId) ? folderId : null
}

export function deleteProjectFromGallery(id: string): SavedProjectEntry[] {
  const entries = loadGalleryEntries()
  const target = entries.find((item) => item.id === id)
  const next = entries.filter((item) => item.id !== id)
  writeGalleryList(GALLERY_KEY, next)
  if (target !== undefined) {
    const trash = [target, ...loadTrashEntries().filter((t) => t.id !== id)]
    writeGalleryList(TRASH_KEY, trash)
  }
  return next
}

export function restoreProjectFromTrash(id: string): { gallery: SavedProjectEntry[]; trash: SavedProjectEntry[] } {
  const trash = loadTrashEntries()
  const target = trash.find((item) => item.id === id)
  const nextTrash = trash.filter((item) => item.id !== id)
  writeGalleryList(TRASH_KEY, nextTrash)
  let gallery = loadGalleryEntries()
  if (target !== undefined) {
    gallery = [target, ...gallery.filter((g) => g.id !== target.id)]
    writeGalleryList(GALLERY_KEY, gallery)
  }
  return { gallery, trash: nextTrash }
}

export function permanentlyDeleteFromTrash(id: string): SavedProjectEntry[] {
  const nextTrash = loadTrashEntries().filter((item) => item.id !== id)
  writeGalleryList(TRASH_KEY, nextTrash)
  return nextTrash
}

export function emptyTrash(): SavedProjectEntry[] {
  writeGalleryList(TRASH_KEY, [])
  return []
}

export function renameProjectInGallery(id: string, nextTitle: string): SavedProjectEntry[] {
  const trimmed = nextTitle.trim()
  if (!trimmed) return loadGalleryEntries()
  const next = loadGalleryEntries().map((item) => {
    if (item.id !== id) return item
    const parsed = deserializeDocument(item.documentJson)
    const updatedDocJson = parsed
      ? serializeDocument({ ...parsed, meta: { ...parsed.meta, title: trimmed } })
      : item.documentJson
    return {
      ...item,
      title: trimmed,
      updatedAt: new Date().toISOString(),
      documentJson: updatedDocJson,
    }
  })
  writeGalleryList(GALLERY_KEY, next)
  return next
}

export function duplicateProjectInGallery(id: string): SavedProjectEntry[] {
  const entries = loadGalleryEntries()
  const src = entries.find((item) => item.id === id)
  if (!src) return entries
  const copyId = `${src.id}-copy-${Date.now().toString(36)}`
  const now = new Date().toISOString()
  const parsed = deserializeDocument(src.documentJson)
  const nextTitle = `${src.title} Copy`
  const nextDocJson = parsed
    ? serializeDocument({ ...parsed, id: copyId, meta: { ...parsed.meta, title: nextTitle, createdAt: now, updatedAt: now } })
    : src.documentJson
  const duplicated: SavedProjectEntry = {
    ...src,
    id: copyId,
    title: nextTitle,
    createdAt: now,
    updatedAt: now,
    documentJson: nextDocJson,
  }
  const next = [duplicated, ...entries]
  writeGalleryList(GALLERY_KEY, next)
  return next
}

export function loadWorkspacePrefs<T>(fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (raw === null) return fallback
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return fallback
    }
    const merged = { ...fallback, ...(parsed as Record<string, unknown>) }
    if (!('workspaceProfiles' in (parsed as Record<string, unknown>))) {
      delete merged.workspaceProfiles
    }
    if (!('workspaceProfilesVersion' in (parsed as Record<string, unknown>))) {
      delete merged.workspaceProfilesVersion
    }
    return merged as T
  } catch {
    return fallback
  }
}

export function saveWorkspacePrefs<T>(prefs: T): StorageWriteResult {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
    return { ok: true, quotaExceeded: false }
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err instanceof Error ? err.message : 'Failed to save workspace preferences',
    }
  }
}

export function loadToolPresets<T>(): T[] {
  try {
    const raw = window.localStorage.getItem(PRESETS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

export function saveToolPresets<T>(list: readonly T[]): StorageWriteResult {
  try {
    window.localStorage.setItem(PRESETS_KEY, JSON.stringify(list))
    return { ok: true, quotaExceeded: false }
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err instanceof Error ? err.message : 'Failed to save tool presets',
    }
  }
}

export function loadCustomBrushes<T>(): T[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_BRUSHES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

export function saveCustomBrushes<T>(list: readonly T[]): StorageWriteResult {
  try {
    window.localStorage.setItem(CUSTOM_BRUSHES_KEY, JSON.stringify(list))
    return { ok: true, quotaExceeded: false }
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err instanceof Error ? err.message : 'Failed to save custom brushes',
    }
  }
}

export function loadCustomObjects<T>(): T[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_OBJECTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

export function saveCustomObjects<T>(list: readonly T[]): StorageWriteResult {
  try {
    window.localStorage.setItem(CUSTOM_OBJECTS_KEY, JSON.stringify(list))
    return { ok: true, quotaExceeded: false }
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err instanceof Error ? err.message : 'Failed to save custom objects',
    }
  }
}

export interface PaletteGridState {
  readonly columns: number
  readonly slots: readonly (string | null)[]
}

export function loadPaletteGridState(): PaletteGridState | null {
  try {
    const raw = window.localStorage.getItem(PALETTE_GRID_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PaletteGridState>
    if (typeof parsed.columns === 'number' && Array.isArray(parsed.slots)) {
      return {
        columns: Math.max(4, Math.min(24, Math.round(parsed.columns))),
        slots: parsed.slots.map((s) => (typeof s === 'string' ? s : null)),
      }
    }
    return null
  } catch {
    return null
  }
}

export function savePaletteGridState(state: PaletteGridState | null): void {
  try {
    if (state === null) {
      window.localStorage.removeItem(PALETTE_GRID_KEY)
    } else {
      window.localStorage.setItem(PALETTE_GRID_KEY, JSON.stringify(state))
    }
  } catch {
    // Ignore storage error cleanly
  }
}

const CLIPBOARD_KEY = 'pxlb.studio.clipboard.v1'

export interface PersistedPixelClipboard {
  readonly version?: number
  readonly width: number
  readonly height: number
  readonly originX: number
  readonly originY: number
  readonly colorMode?: PixelColorMode
  readonly paletteId?: string
  readonly indicesBase64?: string
  readonly maskBase64?: string
  readonly rgbaBase64?: string
  readonly offCanvasPixels?: readonly PixelClipboardOffCanvasPixel[]
  readonly offCanvasCoords?: readonly Point[]
  readonly updatedAt: string
}

export function savePersistedClipboard(
  clipOrWidth: PixelClipboard | number,
  height?: number,
  originX?: number,
  originY?: number,
  rgba?: Uint8Array | Uint8ClampedArray,
): StorageWriteResult {
  try {
    const clip: PixelClipboard =
      typeof clipOrWidth === 'number'
        ? {
            width: clipOrWidth,
            height: height ?? 0,
            originX: originX ?? 0,
            originY: originY ?? 0,
            indices: new Uint8Array(Math.max(0, clipOrWidth) * Math.max(0, height ?? 0)),
            ...(rgba !== undefined
              ? { rgbaData: rgba instanceof Uint8ClampedArray ? rgba : new Uint8ClampedArray(rgba) }
              : {}),
          }
        : clipOrWidth
    if (
      !Number.isInteger(clip.width) ||
      !Number.isInteger(clip.height) ||
      clip.width <= 0 ||
      clip.height <= 0
    ) {
      return { ok: false, quotaExceeded: false, error: 'Invalid clipboard dimensions' }
    }
    const rgbaSource =
      clip.rgbaData !== undefined
        ? new Uint8Array(clip.rgbaData.buffer, clip.rgbaData.byteOffset, clip.rgbaData.byteLength)
        : undefined
    const payload: PersistedPixelClipboard = {
      version: 2,
      width: clip.width,
      height: clip.height,
      originX: clip.originX ?? 0,
      originY: clip.originY ?? 0,
      ...(clip.colorMode !== undefined ? { colorMode: clip.colorMode } : {}),
      ...(clip.paletteId !== undefined ? { paletteId: clip.paletteId } : {}),
      indicesBase64: uint8ToBase64(clip.indices),
      ...(clip.mask !== undefined ? { maskBase64: uint8ToBase64(clip.mask) } : {}),
      ...(rgbaSource !== undefined ? { rgbaBase64: uint8ToBase64(rgbaSource) } : {}),
      ...(clip.offCanvasPixels !== undefined && clip.offCanvasPixels.length > 0
        ? { offCanvasPixels: clip.offCanvasPixels }
        : {}),
      ...(clip.offCanvasCoords !== undefined && clip.offCanvasCoords.length > 0
        ? { offCanvasCoords: clip.offCanvasCoords }
        : {}),
      updatedAt: new Date().toISOString(),
    }
    window.localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(payload))
    return { ok: true, quotaExceeded: false }
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: isQuotaError(err),
      error: err instanceof Error ? err.message : 'Failed to persist clipboard',
    }
  }
}

export function loadPersistedClipboard(): (PixelClipboard & { readonly rgba?: Uint8ClampedArray }) | null {
  try {
    const raw = window.localStorage.getItem(CLIPBOARD_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedPixelClipboard> | null
    if (parsed === null || typeof parsed !== 'object') return null
    const width = parsed.width
    const height = parsed.height
    if (
      typeof width !== 'number' ||
      typeof height !== 'number' ||
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width <= 0 ||
      height <= 0 ||
      width > 4096 ||
      height > 4096
    ) {
      return null
    }
    const cellCount = width * height
    const rgbaData =
      typeof parsed.rgbaBase64 === 'string' && parsed.rgbaBase64.length > 0
        ? new Uint8ClampedArray(base64ToUint8(parsed.rgbaBase64))
        : undefined
    if (rgbaData !== undefined && rgbaData.length !== cellCount * 4) return null

    const indices =
      typeof parsed.indicesBase64 === 'string' && parsed.indicesBase64.length > 0
        ? base64ToUint8(parsed.indicesBase64)
        : new Uint8Array(cellCount)
    if (indices.length !== cellCount) return null
    if (rgbaData === undefined && typeof parsed.indicesBase64 !== 'string') return null

    let mask: Uint8Array | undefined
    if (typeof parsed.maskBase64 === 'string' && parsed.maskBase64.length > 0) {
      const decodedMask = base64ToUint8(parsed.maskBase64)
      if (decodedMask.length !== cellCount) return null
      mask = decodedMask
    }

    const offCanvasPixels = Array.isArray(parsed.offCanvasPixels)
      ? parsed.offCanvasPixels.filter(
          (p): p is PixelClipboardOffCanvasPixel =>
            p !== null &&
            typeof p === 'object' &&
            Number.isFinite(p.dx) &&
            Number.isFinite(p.dy) &&
            Number.isFinite(p.paletteIndex) &&
            Number.isFinite(p.r) &&
            Number.isFinite(p.g) &&
            Number.isFinite(p.b) &&
            Number.isFinite(p.a),
        )
      : undefined
    const offCanvasCoords = Array.isArray(parsed.offCanvasCoords)
      ? parsed.offCanvasCoords.filter(
          (p): p is Point =>
            p !== null && typeof p === 'object' && Number.isFinite(p.x) && Number.isFinite(p.y),
        )
      : undefined

    const colorMode: PixelColorMode | undefined =
      parsed.colorMode === 'indexed8' || parsed.colorMode === 'rgba8' ? parsed.colorMode : undefined

    return {
      width,
      height,
      originX: typeof parsed.originX === 'number' && Number.isFinite(parsed.originX) ? parsed.originX : 0,
      originY: typeof parsed.originY === 'number' && Number.isFinite(parsed.originY) ? parsed.originY : 0,
      ...(colorMode !== undefined ? { colorMode } : {}),
      ...(typeof parsed.paletteId === 'string' && parsed.paletteId.length > 0
        ? { paletteId: parsed.paletteId }
        : {}),
      indices,
      ...(rgbaData !== undefined ? { rgbaData, rgba: rgbaData } : {}),
      ...(mask !== undefined ? { mask } : {}),
      ...(offCanvasPixels !== undefined && offCanvasPixels.length > 0 ? { offCanvasPixels } : {}),
      ...(offCanvasCoords !== undefined && offCanvasCoords.length > 0 ? { offCanvasCoords } : {}),
    }
  } catch {
    return null
  }
}

export function clearPersistedClipboard(): void {
  try {
    window.localStorage.removeItem(CLIPBOARD_KEY)
  } catch {
    // Ignore storage removal errors cleanly.
  }
}

export function loadEffectPresets(): EffectPreset[] {
  try {
    const raw = window.localStorage.getItem(EFFECT_PRESETS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const out: EffectPreset[] = []
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      if (typeof rec.id !== 'string' || typeof rec.name !== 'string') continue
      const effects = normalizeDocumentEffects(rec.effects)
      if (effects.length === 0) continue
      out.push({
        id: rec.id,
        name: rec.name.trim() || 'Preset',
        ...(typeof rec.createdAt === 'string' ? { createdAt: rec.createdAt } : {}),
        effects,
      })
    }
    return out
  } catch {
    return []
  }
}

export function saveEffectPresets(presets: readonly EffectPreset[]): void {
  try {
    window.localStorage.setItem(EFFECT_PRESETS_KEY, JSON.stringify(presets))
  } catch {
    // Ignore quota errors cleanly.
  }
}
