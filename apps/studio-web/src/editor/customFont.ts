import type { CSSProperties } from 'react'
import { translateActive } from './locale'

export type UiFontMode = 'default' | 'custom'

export interface CustomUiFont {
  readonly name: string
  readonly fileName: string
  readonly dataUrl: string
}

export const CUSTOM_UI_FONT_STORAGE_KEY = 'pxlb.studio.customUiFont.v1'
export const CUSTOM_UI_FONT_FAMILY = 'PXLB-Custom-UI-Font'
export const DEFAULT_UI_FONT_STACK =
  '"DM Sans", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif'
export const MAX_CUSTOM_FONT_BYTES = 3 * 1024 * 1024

const TTF_EXT_RE = /\.ttf$/i
const SAFE_DATA_URL_RE = /^data:font\/ttf;base64,[A-Za-z0-9+/=]+$/i

export function normalizeUiFontMode(value: unknown): UiFontMode | undefined {
  if (value === undefined) return undefined
  if (value === 'default' || value === 'custom') return value
  return 'default'
}

export function isValidTtfMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false
  const b0 = bytes[0]
  const b1 = bytes[1]
  const b2 = bytes[2]
  const b3 = bytes[3]
  // Standard TrueType sfnt (0x00010000)
  if (b0 === 0x00 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00) return true
  // Apple TrueType ('true')
  if (b0 === 0x74 && b1 === 0x72 && b2 === 0x75 && b3 === 0x65) return true
  // OpenType CFF wrapped in sfnt ('OTTO')
  if (b0 === 0x4f && b1 === 0x54 && b2 === 0x54 && b3 === 0x4f) return true
  return false
}

export function isSafeCustomFontDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (value.length > Math.ceil(MAX_CUSTOM_FONT_BYTES * 1.4) + 64) return false
  return SAFE_DATA_URL_RE.test(value)
}

export function sanitizeFontDisplayName(fileName: string): string {
  const base = fileName
    .split(/[\\/]/)
    .pop()
    ?.replace(TTF_EXT_RE, '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim()
  if (!base) return translateActive('font.customName')
  return base.slice(0, 64)
}

export function normalizeCustomUiFont(raw: unknown): CustomUiFont | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  if (!isSafeCustomFontDataUrl(record.dataUrl)) return null
  const rawFileName =
    typeof record.fileName === 'string' && record.fileName.trim().length > 0
      ? record.fileName.trim().split(/[\\/]/).pop() ?? 'custom.ttf'
      : 'custom.ttf'
  const fileName = TTF_EXT_RE.test(rawFileName) ? rawFileName.slice(0, 80) : `${rawFileName.slice(0, 76)}.ttf`
  const name =
    typeof record.name === 'string' && record.name.trim().length > 0
      ? sanitizeFontDisplayName(record.name)
      : sanitizeFontDisplayName(fileName)
  return {
    name,
    fileName,
    dataUrl: record.dataUrl,
  }
}

export function isSafeFontEntryPath(rawPath: string): {
  readonly safe: boolean
  readonly skipReason?: 'directory' | 'metadata' | 'unsafe' | 'non-ttf'
  readonly fileName: string
  readonly normalizedPath: string
  readonly inFontFolder: boolean
} {
  const normalized = rawPath.replace(/\\/g, '/')
  if (!normalized || /[\x00-\x1f\x7f]/.test(normalized)) {
    return {
      safe: false,
      skipReason: 'unsafe',
      fileName: '',
      normalizedPath: '',
      inFontFolder: false,
    }
  }
  if (normalized.endsWith('/')) {
    return {
      safe: false,
      skipReason: 'directory',
      fileName: '',
      normalizedPath: normalized,
      inFontFolder: false,
    }
  }
  if (normalized.startsWith('/') || /^[a-z]:/i.test(normalized)) {
    return {
      safe: false,
      skipReason: 'unsafe',
      fileName: '',
      normalizedPath: normalized,
      inFontFolder: false,
    }
  }
  const segments = normalized.split('/')
  if (segments.some((seg) => seg === '..' || seg === '.')) {
    return {
      safe: false,
      skipReason: 'unsafe',
      fileName: '',
      normalizedPath: normalized,
      inFontFolder: false,
    }
  }
  if (segments[0] === '__MACOSX') {
    return {
      safe: false,
      skipReason: 'metadata',
      fileName: '',
      normalizedPath: normalized,
      inFontFolder: false,
    }
  }
  const base = segments[segments.length - 1] ?? ''
  if (!base || base.startsWith('._') || base === '.DS_Store') {
    return {
      safe: false,
      skipReason: 'metadata',
      fileName: base,
      normalizedPath: normalized,
      inFontFolder: false,
    }
  }
  if (!TTF_EXT_RE.test(base)) {
    return {
      safe: false,
      skipReason: 'non-ttf',
      fileName: base,
      normalizedPath: normalized,
      inFontFolder: false,
    }
  }
  const dirSegments = segments.slice(0, -1).map((seg) => seg.toLowerCase())
  const inFontFolder = dirSegments.includes('font')
  return {
    safe: true,
    fileName: base,
    normalizedPath: normalized,
    inFontFolder,
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(bin)
}

export async function importCustomUiFontFromBytes(
  bytes: Uint8Array,
  fileName: string,
  verifyFontFace?: (family: string, buffer: ArrayBuffer) => Promise<void>,
): Promise<CustomUiFont> {
  const pathCheck = isSafeFontEntryPath(fileName)
  if (!pathCheck.safe) {
    throw new Error(translateActive('font.selectValidTtf'))
  }
  if (bytes.byteLength === 0) {
    throw new Error(translateActive('font.fileEmpty', { name: pathCheck.fileName }))
  }
  if (bytes.byteLength > MAX_CUSTOM_FONT_BYTES) {
    throw new Error(translateActive('font.fileTooLarge', { name: pathCheck.fileName }))
  }
  if (!isValidTtfMagic(bytes)) {
    throw new Error(translateActive('font.invalidTtfFile', { name: pathCheck.fileName }))
  }

  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)

  if (verifyFontFace !== undefined) {
    await verifyFontFace(CUSTOM_UI_FONT_FAMILY, copy.buffer)
  } else if (typeof FontFace === 'function') {
    const face = new FontFace(CUSTOM_UI_FONT_FAMILY, copy.buffer)
    await face.load()
  }

  const dataUrl = `data:font/ttf;base64,${bytesToBase64(copy)}`
  if (!isSafeCustomFontDataUrl(dataUrl)) {
    throw new Error(translateActive('font.encodeFailed'))
  }

  return {
    name: sanitizeFontDisplayName(pathCheck.fileName),
    fileName: pathCheck.fileName,
    dataUrl,
  }
}

export async function importCustomUiFontFromFile(
  file: File,
  verifyFontFace?: (family: string, buffer: ArrayBuffer) => Promise<void>,
): Promise<CustomUiFont> {
  if (file.size > MAX_CUSTOM_FONT_BYTES) {
    throw new Error(translateActive('font.fileTooLarge', { name: file.name }))
  }
  const buffer = await file.arrayBuffer()
  return importCustomUiFontFromBytes(new Uint8Array(buffer), file.name, verifyFontFace)
}

export interface CustomFontFolderImportResult {
  readonly font: CustomUiFont | null
  readonly skipped: number
  readonly rejected: number
  readonly error?: string
}

export async function importCustomUiFontFromFiles(
  files: readonly File[],
  verifyFontFace?: (family: string, buffer: ArrayBuffer) => Promise<void>,
): Promise<CustomFontFolderImportResult> {
  let skipped = 0
  let rejected = 0

  interface Candidate {
    readonly file: File
    readonly normalizedPath: string
    readonly fileName: string
    readonly inFontFolder: boolean
  }

  const candidates: Candidate[] = []
  for (const file of files) {
    const relPath =
      ((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name).trim()
    const pathCheck = isSafeFontEntryPath(relPath)
    if (!pathCheck.safe) {
      if (pathCheck.skipReason === 'unsafe') rejected += 1
      else skipped += 1
      continue
    }
    candidates.push({
      file,
      normalizedPath: pathCheck.normalizedPath,
      fileName: pathCheck.fileName,
      inFontFolder: pathCheck.inFontFolder,
    })
  }

  if (candidates.length === 0) {
    return {
      font: null,
      skipped,
      rejected,
      error: translateActive('font.noneInSelection'),
    }
  }

  candidates.sort((a, b) => {
    if (a.inFontFolder !== b.inFontFolder) return a.inFontFolder ? -1 : 1
    return a.normalizedPath.localeCompare(b.normalizedPath)
  })

  let lastError = translateActive('font.noValidFound')
  for (const candidate of candidates) {
    try {
      if (candidate.file.size > MAX_CUSTOM_FONT_BYTES) {
        throw new Error(translateActive('font.fileTooLarge', { name: candidate.fileName }))
      }
      const bytes = new Uint8Array(await candidate.file.arrayBuffer())
      const font = await importCustomUiFontFromBytes(bytes, candidate.fileName, verifyFontFace)
      return {
        font,
        skipped: skipped + Math.max(0, candidates.length - 1),
        rejected,
      }
    } catch (err) {
      rejected += 1
      lastError = err instanceof Error ? err.message : lastError
    }
  }

  return {
    font: null,
    skipped,
    rejected,
    error: lastError,
  }
}

export function loadCustomUiFont(): CustomUiFont | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(CUSTOM_UI_FONT_STORAGE_KEY)
    if (raw === null) return null
    return normalizeCustomUiFont(JSON.parse(raw))
  } catch {
    return null
  }
}

export function saveCustomUiFont(font: CustomUiFont | null): {
  readonly ok: boolean
  readonly error?: string
} {
  if (typeof window === 'undefined') return { ok: true }
  const normalized = normalizeCustomUiFont(font)
  try {
    if (normalized === null) {
      window.localStorage.removeItem(CUSTOM_UI_FONT_STORAGE_KEY)
    } else {
      window.localStorage.setItem(CUSTOM_UI_FONT_STORAGE_KEY, JSON.stringify(normalized))
    }
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save custom UI font',
    }
  }
}

let fontSyncSeq = 0

export async function syncCustomUiFontFace(
  font: CustomUiFont | null,
  mode: UiFontMode | undefined,
): Promise<boolean> {
  const seq = ++fontSyncSeq
  if (typeof document === 'undefined' || !('fonts' in document)) return false
  for (const existing of Array.from(document.fonts)) {
    const family = existing.family.replace(/^["']|["']$/g, '')
    if (family === CUSTOM_UI_FONT_FAMILY) {
      document.fonts.delete(existing)
    }
  }
  if (mode !== 'custom' || font === null || typeof FontFace !== 'function') {
    return false
  }
  const face = new FontFace(CUSTOM_UI_FONT_FAMILY, `url(${font.dataUrl})`)
  const loaded = await face.load()
  if (seq !== fontSyncSeq) {
    return false
  }
  document.fonts.add(loaded)
  return true
}

export function customUiFontStyle(
  mode: UiFontMode | undefined,
  font: CustomUiFont | null,
): CSSProperties | undefined {
  if (mode !== 'custom' || font === null) return undefined
  return {
    '--ui-font': `"${CUSTOM_UI_FONT_FAMILY}", ${DEFAULT_UI_FONT_STACK}`,
  } as CSSProperties
}
