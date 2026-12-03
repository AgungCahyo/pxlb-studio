import type { WorkspacePreferences } from './components/SettingsModal'
import { importCustomUiFontFromBytes, normalizeCustomUiFont, type CustomUiFont } from './customFont'
import { decodeZipArchive } from './formats'
import {
  detectRasterMime,
  isIconName,
  isSafeIconPackEntryPath,
  matchIconNameFromFileName,
  normalizeCustomIcons,
  type CustomIconMap,
} from './iconPacks'
import { translateActive } from './locale'
import {
  BUILTIN_THEME_COLORS,
  THEME_COLOR_KEYS,
  normalizeCustomThemeColors,
  normalizeHexColor,
  themeColorScheme,
  type ThemeColorTokens,
} from './themeColors'

export const COMMUNITY_THEME_CATALOG_URL = '/community-themes/catalog.json'
export const DOWNLOADED_THEMES_STORAGE_KEY = 'pxlb.studio.communityThemes.v1'
export const MAX_DOWNLOADED_THEMES = 24
export const MAX_COMMUNITY_PACK_BYTES = 4 * 1024 * 1024

export interface CommunityThemeCatalogEntry {
  readonly id: string
  readonly name: string
  readonly author: string
  readonly description: string
  readonly version: string
  readonly colorScheme: 'dark' | 'light'
  readonly previewColors: ThemeColorTokens
  readonly hasIcons: boolean
  readonly hasFont: boolean
  readonly packUrl: string
}

export interface DownloadedCommunityTheme {
  readonly id: string
  readonly name: string
  readonly author: string
  readonly description: string
  readonly version: string
  readonly colorScheme: 'dark' | 'light'
  readonly colors: ThemeColorTokens
  readonly icons?: CustomIconMap
  readonly font?: CustomUiFont | null
  readonly downloadedAt: string
  readonly source: 'catalog' | 'zip'
}

export interface ApplyCommunityThemeResult {
  readonly prefsPatch: Partial<WorkspacePreferences>
  readonly nextCustomIcons?: CustomIconMap
  readonly nextCustomUiFont?: CustomUiFont | null
}

function sanitizeLabel(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, maxLen)
}

export function sanitizeCommunityThemeId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  if (!normalized || !/^[a-z0-9][a-z0-9_-]*$/.test(normalized)) return null
  return normalized
}

export function isSafeCommunityPackUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed || /[\x00-\x1f\x7f\\]/.test(trimmed)) return null
  if (trimmed.startsWith('/community-themes/')) {
    if (trimmed.startsWith('//') || trimmed.includes('..')) return null
    return trimmed
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null
    return parsed.toString()
  } catch {
    return null
  }
}

export function parseThemeColorTokensStrict(raw: unknown): ThemeColorTokens | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const source = raw as Record<string, unknown>
  let validCount = 0
  for (const key of THEME_COLOR_KEYS) {
    const candidate = source[key]
    if (typeof candidate === 'string' && normalizeHexColor(candidate) !== null) {
      validCount += 1
    }
  }
  if (validCount < 4) return null
  const normalized = normalizeCustomThemeColors(source)
  return normalized ? { ...normalized } : { ...BUILTIN_THEME_COLORS['retro-dark'] }
}

function normalizeColorSchemeField(value: unknown, colors: ThemeColorTokens): 'dark' | 'light' {
  if (value === 'dark' || value === 'light') return value
  return themeColorScheme(colors)
}

export function parseCommunityCatalog(raw: unknown): CommunityThemeCatalogEntry[] {
  const list = Array.isArray(raw)
    ? raw
    : raw !== null && typeof raw === 'object' && Array.isArray((raw as { themes?: unknown }).themes)
      ? (raw as { themes: unknown[] }).themes
      : []

  const seen = new Set<string>()
  const entries: CommunityThemeCatalogEntry[] = []
  for (const item of list) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue
    const rec = item as Record<string, unknown>
    const id = sanitizeCommunityThemeId(rec.id)
    const name = sanitizeLabel(rec.name, 64)
    const packUrl = isSafeCommunityPackUrl(rec.packUrl)
    const previewColors = parseThemeColorTokensStrict(rec.previewColors ?? rec.colors)
    if (!id || !name || !packUrl || !previewColors || seen.has(id)) continue
    seen.add(id)
    entries.push({
      id,
      name,
      author: sanitizeLabel(rec.author, 48) || 'PXLB Community',
      description: sanitizeLabel(rec.description, 180),
      version: sanitizeLabel(rec.version, 24) || '1.0.0',
      colorScheme: normalizeColorSchemeField(rec.colorScheme ?? rec.scheme, previewColors),
      previewColors,
      hasIcons: Boolean(rec.hasIcons),
      hasFont: Boolean(rec.hasFont),
      packUrl,
    })
  }
  return entries
}

function parsePackIcons(raw: unknown): CustomIconMap | undefined {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const normalized = normalizeCustomIcons(raw)
  return Object.keys(normalized).length > 0 ? normalized : undefined
}

export function parseCommunityThemePack(
  raw: unknown,
  fallbackEntry?: Partial<CommunityThemeCatalogEntry>,
  source: 'catalog' | 'zip' = 'catalog',
  nowIso = new Date().toISOString(),
): DownloadedCommunityTheme | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const rec = raw as Record<string, unknown>
  const colors = parseThemeColorTokensStrict(rec.colors ?? rec.previewColors)
  if (!colors) return null
  const name = sanitizeLabel(rec.name, 64) || sanitizeLabel(fallbackEntry?.name, 64)
  const id = sanitizeCommunityThemeId(rec.id ?? fallbackEntry?.id ?? name)
  if (!id || !name) return null
  const icons = parsePackIcons(rec.icons)
  const font = normalizeCustomUiFont(rec.font)
  const downloadedAt =
    typeof rec.downloadedAt === 'string' && rec.downloadedAt.trim().length > 0
      ? rec.downloadedAt.trim().slice(0, 40)
      : nowIso

  return {
    id,
    name,
    author:
      sanitizeLabel(rec.author, 48) ||
      sanitizeLabel(fallbackEntry?.author, 48) ||
      'PXLB Community',
    description: sanitizeLabel(rec.description, 180) || sanitizeLabel(fallbackEntry?.description, 180),
    version: sanitizeLabel(rec.version, 24) || sanitizeLabel(fallbackEntry?.version, 24) || '1.0.0',
    colorScheme: normalizeColorSchemeField(rec.colorScheme ?? rec.scheme, colors),
    colors,
    ...(icons !== undefined ? { icons } : {}),
    ...(font !== null ? { font } : {}),
    downloadedAt,
    source: rec.source === 'zip' || rec.source === 'catalog' ? rec.source : source,
  }
}

export async function fetchCommunityThemeCatalog(
  signal?: AbortSignal,
): Promise<CommunityThemeCatalogEntry[]> {
  if (signal?.aborted) {
    throw new DOMException('Community themes fetch aborted', 'AbortError')
  }
  const response = await fetch(COMMUNITY_THEME_CATALOG_URL, signal ? { signal } : undefined)
  if (!response.ok) {
    throw new Error(`Failed to load community theme catalog (HTTP ${response.status})`)
  }
  const payload = (await response.json()) as unknown
  const entries = parseCommunityCatalog(payload)
  if (entries.length === 0) {
    throw new Error('Community theme catalog contained no valid themes')
  }
  return entries
}

export async function downloadCommunityThemePack(
  entry: CommunityThemeCatalogEntry,
  signal?: AbortSignal,
): Promise<DownloadedCommunityTheme> {
  const safeUrl = isSafeCommunityPackUrl(entry.packUrl)
  if (!safeUrl) {
    throw new Error(`Unsafe community theme pack URL for "${entry.name}"`)
  }
  const response = await fetch(safeUrl, signal ? { signal } : undefined)
  if (!response.ok) {
    throw new Error(`Failed to download "${entry.name}" (HTTP ${response.status})`)
  }
  const text = await response.text()
  if (text.length > MAX_COMMUNITY_PACK_BYTES) {
    throw new Error(`Community theme "${entry.name}" exceeds size limit`)
  }
  const json = JSON.parse(text) as unknown
  const parsed = parseCommunityThemePack(json, entry, 'catalog')
  if (!parsed) {
    throw new Error(`Community theme "${entry.name}" has an invalid theme payload`)
  }
  return parsed
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(bin)
}

function isSafeArchiveTextPath(rawPath: string): { readonly safe: boolean; readonly fileName: string } {
  const normalized = rawPath.replace(/\\/g, '/')
  if (!normalized || /[\x00-\x1f\x7f]/.test(normalized)) return { safe: false, fileName: '' }
  if (normalized.endsWith('/') || normalized.startsWith('/') || /^[a-z]:/i.test(normalized)) {
    return { safe: false, fileName: '' }
  }
  const segments = normalized.split('/')
  if (segments.some((seg) => seg === '..' || seg === '.') || segments[0] === '__MACOSX') {
    return { safe: false, fileName: '' }
  }
  const base = segments[segments.length - 1] ?? ''
  if (!base || base.startsWith('._') || base === '.DS_Store') return { safe: false, fileName: '' }
  return { safe: true, fileName: base.toLowerCase() }
}

export async function importCommunityThemeZip(
  bytes: Uint8Array,
  fileName = 'community-theme.zip',
  verifyFontFace?: (family: string, buffer: ArrayBuffer) => Promise<void>,
): Promise<DownloadedCommunityTheme> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_COMMUNITY_PACK_BYTES * 2) {
    throw new Error(translateActive('settings.communityThemes.invalidArchive'))
  }
  const entries = decodeZipArchive(bytes, {
    maxEntries: 300,
    maxTotalBytes: MAX_COMMUNITY_PACK_BYTES * 2,
    maxEntryBytes: MAX_COMMUNITY_PACK_BYTES,
  })

  let themeJsonPayload: Record<string, unknown> | null = null
  let colorsPayload: unknown = null
  const rawIcons: CustomIconMap = {}
  let importedFont: CustomUiFont | null = null

  for (const entry of entries) {
    const textPath = isSafeArchiveTextPath(entry.name)
    if (textPath.safe && (textPath.fileName === 'theme.json' || textPath.fileName === 'colors.json')) {
      try {
        const parsedJson = JSON.parse(new TextDecoder().decode(entry.data)) as unknown
        if (parsedJson !== null && typeof parsedJson === 'object' && !Array.isArray(parsedJson)) {
          if (textPath.fileName === 'theme.json') {
            themeJsonPayload = parsedJson as Record<string, unknown>
          } else {
            colorsPayload = parsedJson
          }
        }
      } catch {
        // Ignore malformed optional json and let overall validation catch missing colors
      }
      continue
    }

    const iconCheck = isSafeIconPackEntryPath(entry.name)
    if (iconCheck.safe) {
      const iconName = matchIconNameFromFileName(iconCheck.fileName)
      const mime = detectRasterMime(entry.data)
      if (iconName !== null && isIconName(iconName) && mime !== null) {
        rawIcons[iconName] = `data:${mime};base64,${bytesToBase64(entry.data)}`
      }
      continue
    }

    if (importedFont === null && /\.ttf$/i.test(entry.name)) {
      try {
        importedFont = await importCustomUiFontFromBytes(entry.data, entry.name, verifyFontFace)
      } catch {
        // Ignore invalid optional font in zip archive
      }
    }
  }

  const baseName = fileName.replace(/\.zip$/i, '').trim() || 'Imported Theme'
  const mergedRaw: Record<string, unknown> = {
    ...(themeJsonPayload ?? {}),
    name: themeJsonPayload?.name ?? baseName,
    colors: themeJsonPayload?.colors ?? themeJsonPayload?.previewColors ?? colorsPayload,
    ...(Object.keys(rawIcons).length > 0 ? { icons: rawIcons } : {}),
    ...(importedFont !== null ? { font: importedFont } : {}),
    source: 'zip',
  }

  const parsed = parseCommunityThemePack(mergedRaw, { name: baseName }, 'zip')
  if (!parsed) {
    throw new Error(translateActive('settings.communityThemes.invalidArchive'))
  }
  return parsed
}

export function normalizeDownloadedThemes(raw: unknown): DownloadedCommunityTheme[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const list: DownloadedCommunityTheme[] = []
  for (const item of raw) {
    const parsed = parseCommunityThemePack(item, undefined, 'catalog')
    if (parsed && !seen.has(parsed.id)) {
      seen.add(parsed.id)
      list.push(parsed)
    }
    if (list.length >= MAX_DOWNLOADED_THEMES) break
  }
  return list
}

export function loadDownloadedThemes(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): DownloadedCommunityTheme[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(DOWNLOADED_THEMES_STORAGE_KEY)
    if (!raw) return []
    return normalizeDownloadedThemes(JSON.parse(raw))
  } catch {
    return []
  }
}

export function saveDownloadedThemes(
  themes: readonly DownloadedCommunityTheme[],
  storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) return
  try {
    const normalized = normalizeDownloadedThemes(themes)
    if (normalized.length === 0) {
      storage.removeItem(DOWNLOADED_THEMES_STORAGE_KEY)
    } else {
      storage.setItem(DOWNLOADED_THEMES_STORAGE_KEY, JSON.stringify(normalized))
    }
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function upsertDownloadedTheme(
  current: readonly DownloadedCommunityTheme[],
  theme: DownloadedCommunityTheme,
): DownloadedCommunityTheme[] {
  const filtered = current.filter((item) => item.id !== theme.id)
  return [theme, ...filtered].slice(0, MAX_DOWNLOADED_THEMES)
}

export function removeDownloadedTheme(
  current: readonly DownloadedCommunityTheme[],
  themeId: string,
): DownloadedCommunityTheme[] {
  const cleanId = sanitizeCommunityThemeId(themeId)
  if (!cleanId) return [...current]
  return current.filter((item) => item.id !== cleanId)
}

export function buildApplyCommunityThemeResult(
  theme: DownloadedCommunityTheme,
  mode: 'full' | 'colors-only',
): ApplyCommunityThemeResult {
  if (mode === 'colors-only') {
    return {
      prefsPatch: {
        theme: 'custom',
        customThemeColors: { ...theme.colors },
        activeCommunityThemeId: theme.id,
      },
    }
  }

  const hasIcons = Boolean(theme.icons && Object.keys(theme.icons).length > 0)
  const hasFont = theme.font !== undefined && theme.font !== null

  return {
    prefsPatch: {
      theme: 'custom',
      customThemeColors: { ...theme.colors },
      activeCommunityThemeId: theme.id,
      iconPack: hasIcons ? 'custom' : 'default',
      uiFontMode: hasFont ? 'custom' : 'default',
    },
    ...(hasIcons ? { nextCustomIcons: { ...theme.icons } } : {}),
    ...(hasFont && theme.font ? { nextCustomUiFont: { ...theme.font } } : {}),
  }
}
