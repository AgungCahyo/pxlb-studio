import { createPixelBufferFromBytes, type ProjectDocument } from '@pxlb/document'

const GALLERY_KEY = 'pxlb.studio.gallery.v1'
const TRASH_KEY = 'pxlb.studio.trash.v1'
const PREFS_KEY = 'pxlb.studio.prefs.v1'
const PRESETS_KEY = 'pxlb.studio.presets.v1'
const CUSTOM_BRUSHES_KEY = 'pxlb.studio.cbrushes.v1'
const CUSTOM_OBJECTS_KEY = 'pxlb.studio.cobjects.v1'
const PALETTE_GRID_KEY = 'pxlb.studio.palgrid.v1'

export interface SavedProjectEntry {
  readonly id: string
  readonly title: string
  readonly width: number
  readonly height: number
  readonly layerCount: number
  readonly frameCount: number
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
  return JSON.stringify({ ...doc, cels })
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
    return { ...parsed, cels }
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

export function buildSavedProjectEntry(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
  existingCreatedAt?: string,
): SavedProjectEntry {
  const now = new Date().toISOString()
  return {
    id: doc.id,
    title: doc.meta.title,
    width: doc.canvas.width,
    height: doc.canvas.height,
    layerCount: doc.rootLayerIds.length,
    frameCount: doc.frames.length,
    createdAt: existingCreatedAt ?? doc.meta.createdAt ?? now,
    updatedAt: now,
    thumbnailUrl: renderThumbnailUrl(composite, doc.canvas.width, doc.canvas.height),
    documentJson: serializeDocument(doc),
  }
}

export function saveProjectToGalleryChecked(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
): { readonly entries: SavedProjectEntry[]; readonly writeResult: StorageWriteResult } {
  const entries = loadGalleryEntries()
  const existing = entries.find((item) => item.id === doc.id)
  const nextEntry = buildSavedProjectEntry(doc, composite, existing?.createdAt)
  const filtered = entries.filter((item) => item.id !== doc.id)
  const next = [nextEntry, ...filtered]
  const writeResult = writeGalleryList(GALLERY_KEY, next)
  return { entries: next, writeResult }
}

export function saveProjectToGallery(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
): SavedProjectEntry[] {
  return saveProjectToGalleryChecked(doc, composite).entries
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
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) }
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
  readonly width: number
  readonly height: number
  readonly originX: number
  readonly originY: number
  readonly rgbaBase64: string
  readonly updatedAt: string
}

export function savePersistedClipboard(
  width: number,
  height: number,
  originX: number,
  originY: number,
  rgba: Uint8Array | Uint8ClampedArray,
): StorageWriteResult {
  try {
    const payload: PersistedPixelClipboard = {
      width,
      height,
      originX,
      originY,
      rgbaBase64: uint8ToBase64(rgba instanceof Uint8Array ? rgba : new Uint8Array(rgba)),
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

export function loadPersistedClipboard(): {
  readonly width: number
  readonly height: number
  readonly originX: number
  readonly originY: number
  readonly rgba: Uint8ClampedArray
} | null {
  try {
    const raw = window.localStorage.getItem(CLIPBOARD_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PersistedPixelClipboard
    if (!parsed.rgbaBase64 || parsed.width <= 0 || parsed.height <= 0) return null
    const bytes = base64ToUint8(parsed.rgbaBase64)
    if (bytes.length !== parsed.width * parsed.height * 4) return null
    return {
      width: parsed.width,
      height: parsed.height,
      originX: parsed.originX ?? 0,
      originY: parsed.originY ?? 0,
      rgba: new Uint8ClampedArray(bytes),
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
