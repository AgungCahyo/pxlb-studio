import type { WorkspacePreferences } from './components/SettingsModal'
import { importCustomUiFontFromBytes, normalizeCustomUiFont, type CustomUiFont } from './customFont'
import { decodeZipArchive, encodeZipArchive } from './formats'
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

export const COMMUNITY_THEME_PORTAL_URL = 'https://pxlb.fun'
export const COMMUNITY_THEME_SUBMISSION_EMAIL = 'support@pxlb.fun'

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

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i)
  }
  return out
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

function getSafeLocalStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

export function loadDownloadedThemes(
  storage: Pick<Storage, 'getItem'> | undefined = getSafeLocalStorage(),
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
  storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = getSafeLocalStorage(),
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

export type CommunityThemeContributionIssue =
  | 'missingName'
  | 'invalidId'
  | 'missingAuthor'
  | 'invalidVersion'
  | 'invalidColors'
  | 'archiveTooLarge'

export interface CommunityThemeContributionInput {
  readonly id?: string
  readonly name: string
  readonly author: string
  readonly description?: string
  readonly version: string
  readonly colors: ThemeColorTokens
  readonly includeIcons?: boolean
  readonly customIcons?: CustomIconMap
  readonly includeFont?: boolean
  readonly customUiFont?: CustomUiFont | null
}

export interface CommunityThemePackagePreflight {
  readonly ready: boolean
  readonly sanitizedId: string | null
  readonly name: string
  readonly author: string
  readonly description: string
  readonly version: string
  readonly colorScheme: 'dark' | 'light'
  readonly iconCount: number
  readonly hasFont: boolean
  readonly estimatedBytes: number
  readonly issues: readonly CommunityThemeContributionIssue[]
}

export interface BuiltCommunityThemeArchive {
  readonly fileName: string
  readonly manifest: {
    readonly schemaVersion: 1
    readonly id: string
    readonly name: string
    readonly author: string
    readonly description: string
    readonly version: string
    readonly colorScheme: 'dark' | 'light'
    readonly hasIcons: boolean
    readonly iconCount: number
    readonly hasFont: boolean
    readonly colors: ThemeColorTokens
  }
  readonly catalogEntrySnippet: CommunityThemeCatalogEntry
  readonly zipBytes: Uint8Array
  readonly entryPaths: readonly string[]
  readonly theme: DownloadedCommunityTheme
}

const SEMVER_RE = /^\d+\.\d+(?:\.\d+)?$/

export function isValidCommunityThemeVersion(raw: string): boolean {
  return SEMVER_RE.test(raw.trim())
}

function sanitizeSafeFontFileName(rawFileName: string): string {
  const leaf = rawFileName.split(/[\\/]/).pop() ?? 'custom.ttf'
  const cleaned = leaf
    .replace(/[\x00-\x1f\x7f"<>:|?*]+/g, '')
    .replace(/\s+/g, '-')
    .trim()
  const base = cleaned.replace(/\.ttf$/i, '').slice(0, 64) || 'custom'
  return `${base}.ttf`
}

function estimateBase64Bytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  if (comma === -1) return 0
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4)
}

export function validateCommunityThemeContribution(
  input: CommunityThemeContributionInput,
): CommunityThemePackagePreflight {
  const name = sanitizeLabel(input.name, 64)
  const author = sanitizeLabel(input.author, 48)
  const description = sanitizeLabel(input.description ?? '', 180)
  const version = sanitizeLabel(input.version, 24)
  const idSource = input.id !== undefined && input.id.trim().length > 0 ? input.id : name
  const sanitizedId = sanitizeCommunityThemeId(idSource)
  const validColors = parseThemeColorTokensStrict(input.colors)

  const normalizedIcons = input.includeIcons ? normalizeCustomIcons(input.customIcons) : {}
  const iconEntries = Object.entries(normalizedIcons)
  const normalizedFont = input.includeFont ? normalizeCustomUiFont(input.customUiFont) : null

  let estimatedBytes = 1024
  for (const [, url] of iconEntries) {
    if (typeof url === 'string') estimatedBytes += estimateBase64Bytes(url)
  }
  if (normalizedFont !== null) {
    estimatedBytes += estimateBase64Bytes(normalizedFont.dataUrl)
  }

  const issues: CommunityThemeContributionIssue[] = []
  if (!name) issues.push('missingName')
  if (!sanitizedId) issues.push('invalidId')
  if (!author) issues.push('missingAuthor')
  if (!isValidCommunityThemeVersion(version)) issues.push('invalidVersion')
  if (!validColors) issues.push('invalidColors')
  if (estimatedBytes > MAX_COMMUNITY_PACK_BYTES * 2) issues.push('archiveTooLarge')

  const effectiveColors = validColors ?? { ...BUILTIN_THEME_COLORS['retro-dark'] }

  return {
    ready: issues.length === 0,
    sanitizedId,
    name,
    author,
    description,
    version: version || '1.0.0',
    colorScheme: themeColorScheme(effectiveColors),
    iconCount: iconEntries.length,
    hasFont: normalizedFont !== null,
    estimatedBytes,
    issues,
  }
}

export function buildCommunityThemeContributionArchive(
  input: CommunityThemeContributionInput,
): BuiltCommunityThemeArchive {
  const preflight = validateCommunityThemeContribution(input)
  if (!preflight.ready || !preflight.sanitizedId) {
    throw new Error(`Invalid community theme package: ${preflight.issues.join(', ')}`)
  }
  const id = preflight.sanitizedId
  const colors = parseThemeColorTokensStrict(input.colors)!
  const normalizedIcons = input.includeIcons ? normalizeCustomIcons(input.customIcons) : {}
  const iconEntries = Object.entries(normalizedIcons).filter(
    (pair): pair is [string, string] => typeof pair[1] === 'string',
  )
  const normalizedFont = input.includeFont ? normalizeCustomUiFont(input.customUiFont) : null

  const manifest = {
    schemaVersion: 1 as const,
    id,
    name: preflight.name,
    author: preflight.author,
    description: preflight.description,
    version: preflight.version,
    colorScheme: preflight.colorScheme,
    hasIcons: iconEntries.length > 0,
    iconCount: iconEntries.length,
    hasFont: normalizedFont !== null,
    colors,
  }

  const catalogEntrySnippet: CommunityThemeCatalogEntry = {
    id,
    name: preflight.name,
    author: preflight.author,
    description: preflight.description,
    version: preflight.version,
    colorScheme: preflight.colorScheme,
    previewColors: colors,
    hasIcons: iconEntries.length > 0,
    hasFont: normalizedFont !== null,
    packUrl: `/community-themes/packs/${id}.json`,
  }

  const readmeLines = [
    `# ${preflight.name}`,
    '',
    `- **Theme ID**: \`${id}\``,
    `- **Author**: ${preflight.author}`,
    `- **Version**: ${preflight.version}`,
    `- **Color Scheme**: ${preflight.colorScheme}`,
    `- **Bundled Assets**: Colors (12 tokens)${iconEntries.length > 0 ? `, Custom Icons (${iconEntries.length})` : ''}${normalizedFont ? `, Custom Font (${normalizedFont.fileName})` : ''}`,
    ...(preflight.description ? ['', preflight.description] : []),
    '',
    '## Package Structure',
    '',
    `- \`${id}/theme.json\` — Theme manifest and 12 color tokens`,
    `- \`${id}/colors.json\` — Standalone color token map`,
    ...(iconEntries.length > 0 ? [`- \`${id}/images/*.png\` — Custom UI icon overrides`] : []),
    ...(normalizedFont ? [`- \`${id}/font/${sanitizeSafeFontFileName(normalizedFont.fileName)}\` — Custom UI font (.ttf)`] : []),
    '',
    '## How to Submit',
    '',
    '1. Follow the PXLB Studio Theme Structure specification in the in-app User Guide (Themes).',
    `2. Send this .zip bundle to ${COMMUNITY_THEME_SUBMISSION_EMAIL} or share via PXLB Community (${COMMUNITY_THEME_PORTAL_URL}).`,
    '',
    '## Catalog Entry Snippet',
    '',
    '```json',
    JSON.stringify(catalogEntrySnippet, null, 2),
    '```',
    '',
  ]

  const encoder = new TextEncoder()
  const zipEntries: { readonly name: string; readonly data: Uint8Array }[] = [
    {
      name: `${id}/theme.json`,
      data: encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
    },
    {
      name: `${id}/colors.json`,
      data: encoder.encode(`${JSON.stringify(colors, null, 2)}\n`),
    },
    {
      name: `${id}/README.md`,
      data: encoder.encode(readmeLines.join('\n')),
    },
  ]

  for (const [iconName, url] of iconEntries) {
    if (!isIconName(iconName)) continue
    const match = /^data:image\/(png|webp|gif|jpeg);base64,([A-Za-z0-9+/=]+)$/i.exec(url)
    if (!match) continue
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1]!.toLowerCase()
    zipEntries.push({
      name: `${id}/images/${iconName}.${ext}`,
      data: base64ToBytes(match[2]!),
    })
  }

  if (normalizedFont !== null) {
    const match = /^data:font\/ttf;base64,([A-Za-z0-9+/=]+)$/i.exec(normalizedFont.dataUrl)
    if (match) {
      zipEntries.push({
        name: `${id}/font/${sanitizeSafeFontFileName(normalizedFont.fileName)}`,
        data: base64ToBytes(match[1]!),
      })
    }
  }

  const zipBytes = encodeZipArchive(zipEntries)
  if (zipBytes.byteLength > MAX_COMMUNITY_PACK_BYTES * 2) {
    throw new Error('Packaged theme bundle exceeds size limit')
  }

  const theme: DownloadedCommunityTheme = {
    id,
    name: preflight.name,
    author: preflight.author,
    description: preflight.description,
    version: preflight.version,
    colorScheme: preflight.colorScheme,
    colors: { ...colors },
    ...(iconEntries.length > 0 ? { icons: { ...normalizedIcons } } : {}),
    ...(normalizedFont !== null ? { font: { ...normalizedFont } } : {}),
    downloadedAt: new Date().toISOString(),
    source: 'zip',
  }

  return {
    fileName: `${id}-theme.zip`,
    manifest,
    catalogEntrySnippet,
    zipBytes,
    entryPaths: zipEntries.map((entry) => entry.name),
    theme,
  }
}

export function buildCommunityThemeSubmissionMailto(
  preflight: CommunityThemePackagePreflight,
): string {
  const themeLabel = preflight.name || 'Custom Studio Theme'
  const subject = `Community Theme Submission: ${themeLabel}${preflight.sanitizedId ? ` (${preflight.sanitizedId})` : ''}`
  const assets = [
    'Colors (12 tokens)',
    ...(preflight.iconCount > 0 ? [`Icons (${preflight.iconCount})`] : []),
    ...(preflight.hasFont ? ['Custom UI Font (.ttf)'] : []),
  ].join(', ')
  const body = [
    `Theme Name: ${themeLabel}`,
    `Theme ID: ${preflight.sanitizedId ?? 'custom-theme'}`,
    `Author: ${preflight.author || 'Anonymous'}`,
    `Version: ${preflight.version}`,
    `Scheme: ${preflight.colorScheme}`,
    `Bundled Assets: ${assets}`,
    ...(preflight.description ? [`Description: ${preflight.description}`] : []),
    '',
    'Please find the packaged <id>-theme.zip bundle attached.',
  ].join('\n')
  return `mailto:${COMMUNITY_THEME_SUBMISSION_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

