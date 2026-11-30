import { decodeZipArchive, encodeZipArchive } from './formats'
import { ICON_NAMES, type IconName } from './icons'

export type IconPackMode = 'default' | 'custom'
export type CustomIconMap = Partial<Record<IconName, string>>

export const CUSTOM_ICONS_STORAGE_KEY = 'pxlb.studio.customIcons.v1'
export const CUSTOM_ICON_MAX_EDGE = 64
export const MAX_ICON_PACK_ENTRIES = 256
export const MAX_ICON_PACK_FILE_BYTES = 512 * 1024
export const MAX_ICON_PACK_TOTAL_BYTES = 8 * 1024 * 1024

const RASTER_ICON_EXT_RE = /\.(?:png|jpe?g|webp|gif)$/i

const ICON_NAME_SET = new Set<string>(ICON_NAMES)

const ICON_FILENAME_ALIASES: Record<string, IconName> = {
  settings: 'gear',
  preferences: 'gear',
  pan: 'hand',
  bucket: 'fill',
  fillbucket: 'fill',
  paintbucket: 'fill',
  palette: 'palette-load',
  newfile: 'new',
  'new-file': 'new',
  'new-document': 'new',
  exportstudio: 'film',
  'export-studio': 'film',
  layers: 'tiles',
  symmetry: 'mirror',
  close: 'chevron',
  delete: 'trash',
  remove: 'trash',
  copy: 'duplicate',
  eyeshut: 'eye-off',
  'eye-closed': 'eye-off',
  hidden: 'eye-off',
  visible: 'eye',
  shape: 'rect',
  circle: 'ellipse',
  picker: 'eyedropper',
  dropper: 'eyedropper',
}

export function isIconName(value: unknown): value is IconName {
  return typeof value === 'string' && ICON_NAME_SET.has(value)
}

export function normalizeIconPackMode(value: unknown): IconPackMode | undefined {
  if (value === undefined) return undefined
  if (value === 'default' || value === 'custom') return value
  return 'default'
}

export function isSafeCustomIconDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  return /^data:image\/(?:png|webp|gif|jpeg);base64,[A-Za-z0-9+/=]+$/i.test(value)
}

export function normalizeCustomIcons(raw: unknown): CustomIconMap {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const next: CustomIconMap = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isIconName(key) && isSafeCustomIconDataUrl(value)) {
      next[key] = value
    }
  }
  return next
}

export function isSafeIconPackEntryPath(rawPath: string): {
  readonly safe: boolean
  readonly skipReason?: 'directory' | 'metadata' | 'unsafe' | 'non-raster'
  readonly fileName: string
} {
  const normalized = rawPath.replace(/\\/g, '/')
  if (!normalized || /[\x00-\x1f\x7f]/.test(normalized)) {
    return { safe: false, skipReason: 'unsafe', fileName: '' }
  }
  if (normalized.endsWith('/')) {
    return { safe: false, skipReason: 'directory', fileName: '' }
  }
  if (normalized.startsWith('/') || /^[a-z]:/i.test(normalized)) {
    return { safe: false, skipReason: 'unsafe', fileName: '' }
  }
  const segments = normalized.split('/')
  if (segments.some((seg) => seg === '..' || seg === '.')) {
    return { safe: false, skipReason: 'unsafe', fileName: '' }
  }
  if (segments[0] === '__MACOSX') {
    return { safe: false, skipReason: 'metadata', fileName: '' }
  }
  const base = segments[segments.length - 1] ?? ''
  if (!base || base.startsWith('._') || base === '.DS_Store') {
    return { safe: false, skipReason: 'metadata', fileName: base }
  }
  if (!RASTER_ICON_EXT_RE.test(base)) {
    return { safe: false, skipReason: 'non-raster', fileName: base }
  }
  return { safe: true, fileName: base }
}

export function detectRasterMime(bytes: Uint8Array): 'image/png' | 'image/gif' | 'image/jpeg' | 'image/webp' | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png'
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return null
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(bin)
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i)
  }
  return out
}

export function matchIconNameFromFileName(fileName: string): IconName | null {
  const base = fileName
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[a-z0-9]+$/i, '')
    .trim()
    .toLowerCase()
  if (!base) return null
  const normalized = base.replace(/[_\s]+/g, '-').replace(/-+/g, '-')
  if (isIconName(normalized)) return normalized
  const compact = normalized.replace(/-/g, '')
  if (ICON_FILENAME_ALIASES[normalized]) return ICON_FILENAME_ALIASES[normalized]
  if (ICON_FILENAME_ALIASES[compact]) return ICON_FILENAME_ALIASES[compact]
  for (const candidate of ICON_NAMES) {
    if (candidate.replace(/-/g, '') === compact) return candidate
  }
  return null
}

export function loadCustomIcons(): CustomIconMap {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(CUSTOM_ICONS_STORAGE_KEY)
    if (raw === null) return {}
    return normalizeCustomIcons(JSON.parse(raw))
  } catch {
    return {}
  }
}

export function saveCustomIcons(icons: CustomIconMap): {
  readonly ok: boolean
  readonly error?: string
} {
  if (typeof window === 'undefined') return { ok: true }
  const normalized = normalizeCustomIcons(icons)
  try {
    if (Object.keys(normalized).length === 0) {
      window.localStorage.removeItem(CUSTOM_ICONS_STORAGE_KEY)
    } else {
      window.localStorage.setItem(CUSTOM_ICONS_STORAGE_KEY, JSON.stringify(normalized))
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save custom icons',
    }
  }
}

function loadImageElementFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Unsupported or unreadable image file'))
    }
    img.src = url
  })
}

export async function rasterizeIconFile(file: File): Promise<string> {
  if (file.size > MAX_ICON_PACK_FILE_BYTES * 8) {
    throw new Error(`Icon file "${file.name}" exceeds maximum size`)
  }
  let width = 16
  let height = 16
  let drawSource: CanvasImageSource

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    width = Math.max(1, bitmap.width)
    height = Math.max(1, bitmap.height)
    drawSource = bitmap
  } else {
    const img = await loadImageElementFromBlob(file)
    width = Math.max(1, img.naturalWidth || img.width || 16)
    height = Math.max(1, img.naturalHeight || img.height || 16)
    drawSource = img
  }

  try {
    const scale = Math.min(1, CUSTOM_ICON_MAX_EDGE / Math.max(width, height))
    const targetW = Math.max(1, Math.round(width * scale))
    const targetH = Math.max(1, Math.round(height * scale))
    const edge = Math.max(targetW, targetH)

    const canvas = document.createElement('canvas')
    canvas.width = edge
    canvas.height = edge
    const ctx = canvas.getContext('2d')
    if (ctx === null) {
      throw new Error('Unable to create 2D context for custom icon')
    }
    ctx.imageSmoothingEnabled = false
    const offsetX = Math.floor((edge - targetW) / 2)
    const offsetY = Math.floor((edge - targetH) / 2)
    ctx.drawImage(drawSource, offsetX, offsetY, targetW, targetH)
    return canvas.toDataURL('image/png')
  } finally {
    if ('close' in drawSource && typeof drawSource.close === 'function') {
      drawSource.close()
    }
  }
}

export interface IconPackImportResult {
  readonly icons: CustomIconMap
  readonly matched: number
  readonly skipped: number
  readonly rejected: number
}

export async function importCustomIconsFromFiles(
  files: readonly File[],
  currentIcons: CustomIconMap,
  rasterizeFn: (file: File) => Promise<string> = rasterizeIconFile,
): Promise<IconPackImportResult> {
  const nextIcons: Partial<Record<IconName, string>> = { ...currentIcons }
  let matched = 0
  let skipped = 0
  let rejected = 0
  let processed = 0

  for (const file of files) {
    if (processed >= MAX_ICON_PACK_ENTRIES) {
      rejected += 1
      continue
    }
    processed += 1
    const relPath =
      ((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name).trim()
    const pathCheck = isSafeIconPackEntryPath(relPath)
    if (!pathCheck.safe) {
      if (pathCheck.skipReason === 'unsafe') rejected += 1
      else skipped += 1
      continue
    }
    const iconName = matchIconNameFromFileName(pathCheck.fileName)
    if (iconName === null) {
      skipped += 1
      continue
    }
    try {
      const dataUrl = await rasterizeFn(file)
      if (isSafeCustomIconDataUrl(dataUrl)) {
        nextIcons[iconName] = dataUrl
        matched += 1
      } else {
        rejected += 1
      }
    } catch {
      rejected += 1
    }
  }

  return { icons: nextIcons, matched, skipped, rejected }
}

export async function importCustomIconsFromZip(
  zipBytes: Uint8Array,
  currentIcons: CustomIconMap,
  rasterizeBytesFn?: (bytes: Uint8Array, fileName: string, mime: string) => Promise<string>,
): Promise<IconPackImportResult> {
  const entries = decodeZipArchive(zipBytes, {
    maxEntries: MAX_ICON_PACK_ENTRIES,
    maxTotalBytes: MAX_ICON_PACK_TOTAL_BYTES,
    maxEntryBytes: MAX_ICON_PACK_FILE_BYTES,
  })
  const nextIcons: Partial<Record<IconName, string>> = { ...currentIcons }
  let matched = 0
  let skipped = 0
  let rejected = 0

  for (const entry of entries) {
    const pathCheck = isSafeIconPackEntryPath(entry.name)
    if (!pathCheck.safe) {
      if (pathCheck.skipReason === 'unsafe') rejected += 1
      else if (pathCheck.skipReason !== 'directory' && pathCheck.skipReason !== 'metadata') skipped += 1
      continue
    }
    const iconName = matchIconNameFromFileName(pathCheck.fileName)
    if (iconName === null) {
      skipped += 1
      continue
    }
    const mime = detectRasterMime(entry.data)
    if (mime === null || entry.data.length > MAX_ICON_PACK_FILE_BYTES) {
      rejected += 1
      continue
    }
    try {
      let dataUrl: string
      if (rasterizeBytesFn !== undefined) {
        dataUrl = await rasterizeBytesFn(entry.data, pathCheck.fileName, mime)
      } else if (typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
        const copy = new Uint8Array(entry.data)
        const file = new File([copy], pathCheck.fileName, { type: mime })
        dataUrl = await rasterizeIconFile(file)
      } else {
        dataUrl = `data:${mime};base64,${bytesToBase64(entry.data)}`
      }
      if (isSafeCustomIconDataUrl(dataUrl)) {
        nextIcons[iconName] = dataUrl
        matched += 1
      } else {
        rejected += 1
      }
    } catch {
      rejected += 1
    }
  }

  return { icons: nextIcons, matched, skipped, rejected }
}

export function exportCustomIconsZip(icons: CustomIconMap): Uint8Array {
  const normalized = normalizeCustomIcons(icons)
  const entries = Object.entries(normalized).flatMap(([name, url]) => {
    if (!isIconName(name) || typeof url !== 'string') return []
    const match = /^data:image\/(png|webp|gif|jpeg);base64,([A-Za-z0-9+/=]+)$/i.exec(url)
    if (!match) return []
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1]!.toLowerCase()
    const data = base64ToBytes(match[2]!)
    return [{ name: `images/${name}.${ext}`, data }]
  })
  return encodeZipArchive(entries)
}
