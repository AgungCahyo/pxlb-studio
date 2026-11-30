import { ICON_NAMES, type IconName } from './icons'

export type IconPackMode = 'default' | 'custom'
export type CustomIconMap = Partial<Record<IconName, string>>

export const CUSTOM_ICONS_STORAGE_KEY = 'pxlb.studio.customIcons.v1'
export const CUSTOM_ICON_MAX_EDGE = 64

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
