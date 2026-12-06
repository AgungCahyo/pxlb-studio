export type CommunityIdentity = {
  readonly id: string
  readonly username: string | null
  readonly displayName: string | null
  readonly avatarUrl: string | null
  readonly role: 'member' | 'admin'
}

export type CommunitySessionMode = 'access_token_only' | 'refresh_token'

export interface CommunityLaunchContext {
  readonly challenge?: string | null
  readonly group?: string | null
  readonly canvasWidth?: number | null
  readonly canvasHeight?: number | null
  readonly canvasLabel?: string | null
  readonly palette?: string | null
  readonly paletteColors?: readonly string[] | null
  readonly theme?: string | null
  readonly returnTo?: string | null
  readonly projectId?: string | null
  readonly remixFrom?: string | null
}

export type CommunitySession = {
  readonly user: CommunityIdentity
  readonly accessToken: string
  readonly refreshToken?: string | null
  readonly expiresAt: number
  readonly epoch: number
  readonly sessionMode: CommunitySessionMode
  readonly reauthPath: string
  readonly context?: CommunityLaunchContext | null
}

export interface CommunityPublishResponse {
  readonly id?: string | null
  readonly url: string
  readonly challengeUrl?: string | null
  readonly groupUrl?: string | null
}

export const PRODUCTION_COMMUNITY_ORIGIN = 'https://pxlb.fun'
export const PRODUCTION_STUDIO_ORIGIN = 'https://studio.pxlb.fun'
const DEVELOPMENT_COMMUNITY_ORIGIN = 'http://127.0.0.1:3001'
const DEVELOPMENT_STUDIO_ORIGIN = 'http://127.0.0.1:3000'
const DEFAULT_REAUTH_PATH = '/api/studio/handoff'

function isLocalHost(value: string): boolean {
  try {
    const host = new URL(value).hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '::1'
  } catch {
    return false
  }
}

/** Development stays on port 3001. A production build never falls back to localhost. */
export function resolveCommunityOrigin(configured: string | undefined, production: boolean): string {
  const value = configured?.trim().replace(/\/$/, '') ?? ''
  if (production) {
    if (value.length > 0 && !isLocalHost(value)) return value
    return PRODUCTION_COMMUNITY_ORIGIN
  }
  return value.length > 0 ? value : DEVELOPMENT_COMMUNITY_ORIGIN
}

export function resolveStudioOrigin(configured: string | undefined, production: boolean): string {
  const value = configured?.trim().replace(/\/$/, '') ?? ''
  if (production) {
    if (value.length > 0 && !isLocalHost(value)) return value
    return PRODUCTION_STUDIO_ORIGIN
  }
  return value.length > 0 ? value : DEVELOPMENT_STUDIO_ORIGIN
}

export function communityOrigin(): string {
  const configured = import.meta.env.VITE_COMMUNITY_ORIGIN
  if (import.meta.env.PROD) {
    return resolveCommunityOrigin(configured, true)
  }
  return resolveCommunityOrigin(configured, false)
}

export function studioOrigin(): string {
  const configured = import.meta.env.VITE_STUDIO_ORIGIN
  if (import.meta.env.PROD) {
    return resolveStudioOrigin(configured, true)
  }
  return resolveStudioOrigin(configured, false)
}

const HANDOFF_NONCE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/
const SAFE_HEX = /^#?([0-9a-f]{6})$/i

const CONSUMED_HASH_KEYS = [
  'pxlb_nonce',
  'pxlb_code',
  'challenge',
  'challengeId',
  'group',
  'groupId',
  'canvas',
  'palette',
  'theme',
  'return_to',
  'returnTo',
  'project',
  'remix_from',
  'remixFrom',
] as const

function readSafeString(raw: unknown, maxLength = 128): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed.length === 0 || trimmed.length > maxLength || CONTROL_CHARS.test(trimmed)) {
    return null
  }
  return trimmed
}

export function sanitizeReauthPath(raw: unknown): string {
  const value = readSafeString(raw, 256)
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return DEFAULT_REAUTH_PATH
  }
  return value
}

export function sanitizeCommunityReturnTo(
  raw: string | null | undefined,
  originOverride?: string,
): string | null {
  const value = readSafeString(raw, 512)
  if (!value || value.includes('\\')) return null
  const targetOrigin = (originOverride ?? communityOrigin()).replace(/\/$/, '')
  if (value.startsWith('/')) {
    if (value.startsWith('//')) return null
    try {
      const resolved = new URL(value, targetOrigin)
      if (resolved.origin !== targetOrigin) return null
      return `${resolved.pathname}${resolved.search}${resolved.hash}`
    } catch {
      return null
    }
  }
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (parsed.username !== '' || parsed.password !== '') return null
    if (parsed.origin !== targetOrigin) return null
    return parsed.toString()
  } catch {
    return null
  }
}

export function communityReturnUrl(
  returnTo: string | null | undefined,
  originOverride?: string,
): string | null {
  const safe = sanitizeCommunityReturnTo(returnTo, originOverride)
  if (!safe) return null
  const targetOrigin = (originOverride ?? communityOrigin()).replace(/\/$/, '')
  return safe.startsWith('/') ? `${targetOrigin}${safe}` : safe
}

export function resolveCommunityResultUrl(
  raw: string | null | undefined,
  originOverride?: string,
): string | null {
  const value = readSafeString(raw, 1024)
  if (!value || value.includes('\\')) return null
  const targetOrigin = (originOverride ?? communityOrigin()).replace(/\/$/, '')
  if (value.startsWith('/')) {
    if (value.startsWith('//')) return null
    try {
      const resolved = new URL(value, targetOrigin)
      if (resolved.origin !== targetOrigin) return null
      return resolved.toString()
    } catch {
      return null
    }
  }
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (parsed.username !== '' || parsed.password !== '') return null
    if (parsed.origin !== targetOrigin) return null
    return parsed.toString()
  } catch {
    return null
  }
}

function parseCanvasSize(
  raw: string | null | undefined,
): { width: number; height: number; label: string } | null {
  const value = readSafeString(raw, 32)
  if (!value) return null
  const match = /^(\d{1,4})\s*[x×]\s*(\d{1,4})$/i.exec(value)
  if (!match) return null
  const width = Number(match[1])
  const height = Number(match[2])
  if (!Number.isInteger(width) || !Number.isInteger(height)) return null
  if (width < 8 || width > 2048 || height < 8 || height > 2048) return null
  return { width, height, label: `${width}×${height}` }
}

function parsePaletteParam(
  raw: string | null | undefined,
): { palette: string | null; paletteColors: readonly string[] | null } {
  const value = readSafeString(raw, 1024)
  if (!value) return { palette: null, paletteColors: null }
  if (value.includes(',')) {
    const parts = value
      .split(',')
      .map((part) => {
        const match = SAFE_HEX.exec(part.trim())
        return match ? `#${match[1]!.toLowerCase()}` : null
      })
      .filter((color): color is string => color !== null)
    if (parts.length >= 2) {
      return { palette: `Custom (${parts.length})`, paletteColors: parts.slice(0, 256) }
    }
  }
  return { palette: value, paletteColors: null }
}

function normalizeContextRecord(
  record: Record<string, unknown>,
  originOverride?: string,
): CommunityLaunchContext | null {
  const readStr = (...keys: string[]): string | null => {
    for (const key of keys) {
      const val = record[key]
      if (typeof val === 'string') {
        const safe = readSafeString(val)
        if (safe !== null) return safe
      }
    }
    return null
  }

  const challenge = readStr('challenge', 'challengeId')
  const group = readStr('group', 'groupId')
  const canvasRaw = readStr('canvas')
  const parsedCanvas = parseCanvasSize(canvasRaw)
  const rawW = typeof record.canvasWidth === 'number' ? record.canvasWidth : null
  const rawH = typeof record.canvasHeight === 'number' ? record.canvasHeight : null
  const canvasWidth =
    parsedCanvas?.width ??
    (rawW !== null && Number.isInteger(rawW) && rawW >= 8 && rawW <= 2048 ? rawW : null)
  const canvasHeight =
    parsedCanvas?.height ??
    (rawH !== null && Number.isInteger(rawH) && rawH >= 8 && rawH <= 2048 ? rawH : null)
  const canvasLabel =
    parsedCanvas?.label ??
    (canvasWidth !== null && canvasHeight !== null ? `${canvasWidth}×${canvasHeight}` : null)

  let paletteColors: readonly string[] | null = null
  if (Array.isArray(record.paletteColors)) {
    const valid = record.paletteColors
      .map((c) => (typeof c === 'string' ? SAFE_HEX.exec(c.trim()) : null))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => `#${m[1]!.toLowerCase()}`)
    if (valid.length >= 2) paletteColors = valid.slice(0, 256)
  }
  const parsedPalette = parsePaletteParam(readStr('palette'))
  const palette = parsedPalette.palette
  if (paletteColors === null) paletteColors = parsedPalette.paletteColors

  const theme = readStr('theme')
  const returnTo = sanitizeCommunityReturnTo(readStr('return_to', 'returnTo'), originOverride)
  const projectId = readStr('project', 'projectId')
  const remixFrom = readStr('remix_from', 'remixFrom')

  if (
    !challenge &&
    !group &&
    canvasWidth === null &&
    !palette &&
    !paletteColors &&
    !theme &&
    !returnTo &&
    !projectId &&
    !remixFrom
  ) {
    return null
  }

  return {
    ...(challenge ? { challenge } : {}),
    ...(group ? { group } : {}),
    ...(canvasWidth !== null && canvasHeight !== null
      ? { canvasWidth, canvasHeight, canvasLabel }
      : {}),
    ...(palette ? { palette } : {}),
    ...(paletteColors ? { paletteColors } : {}),
    ...(theme ? { theme } : {}),
    ...(returnTo ? { returnTo } : {}),
    ...(projectId ? { projectId } : {}),
    ...(remixFrom ? { remixFrom } : {}),
  }
}

export function readCommunityLaunchContext(
  hash: string,
  search = '',
  originOverride?: string,
): CommunityLaunchContext | null {
  const hashRaw = hash.startsWith('#') ? hash.slice(1) : hash
  const searchRaw = search.startsWith('?') ? search.slice(1) : search
  const hashParams = new URLSearchParams(hashRaw)
  const searchParams = new URLSearchParams(searchRaw)
  const combined: Record<string, string> = {}
  for (const [key, value] of searchParams.entries()) {
    if (!(key in combined) && value.trim().length > 0) {
      combined[key] = value
    }
  }
  for (const [key, value] of hashParams.entries()) {
    if (value.trim().length > 0) {
      combined[key] = value
    }
  }
  return normalizeContextRecord(combined, originOverride)
}

export function hasCommunityCreationContext(
  context: CommunityLaunchContext | null | undefined,
): boolean {
  if (!context) return false
  return Boolean(
    context.challenge ||
      context.group ||
      context.canvasWidth ||
      context.palette ||
      context.paletteColors ||
      context.theme ||
      context.projectId ||
      context.remixFrom,
  )
}

export function mergeCommunityLaunchContext(
  base: CommunityLaunchContext | null,
  incoming: CommunityLaunchContext | null,
): CommunityLaunchContext | null {
  if (!base && !incoming) return null
  if (!base) return incoming
  if (!incoming) return base
  return {
    ...base,
    ...incoming,
  }
}

/** Nonce from the URL fragment. Query-string codes are ignored so tokens are not redeemed from history. */
export function readHandoffNonce(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  const nonce = new URLSearchParams(raw).get('pxlb_nonce')
  if (!nonce || !HANDOFF_NONCE.test(nonce)) return null
  return nonce.toLowerCase()
}

export function stripCommunityHash(hash: string): string {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(raw)
  for (const key of CONSUMED_HASH_KEYS) {
    params.delete(key)
  }
  const next = params.toString()
  return next.length > 0 ? `#${next}` : ''
}

export function readLoggedOut(search: string): boolean {
  return new URLSearchParams(search).get('pxlb_logged_out') === '1'
}

export function stripCommunityParams(search: string): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  params.delete('pxlb_code')
  params.delete('pxlb_nonce')
  params.delete('pxlb_logged_out')
  const next = params.toString()
  return next.length > 0 ? `?${next}` : ''
}

export function communityHomeUrl(): string {
  return `${communityOrigin()}/`
}

export function communityLoginUrl(): string {
  return `${communityOrigin()}/en/login?next=${encodeURIComponent('/api/studio/handoff')}`
}

export function communityReauthUrl(
  session?: Pick<CommunitySession, 'reauthPath'> | null,
  context?: CommunityLaunchContext | null,
): string {
  const path = sanitizeReauthPath(session?.reauthPath)
  const url = new URL(`${communityOrigin()}${path}`)
  if (context?.challenge) url.searchParams.set('challenge', context.challenge)
  if (context?.group) url.searchParams.set('group', context.group)
  if (context?.canvasWidth && context?.canvasHeight) {
    url.searchParams.set('canvas', `${context.canvasWidth}x${context.canvasHeight}`)
  }
  if (context?.palette) url.searchParams.set('palette', context.palette)
  if (context?.theme) url.searchParams.set('theme', context.theme)
  if (context?.returnTo) url.searchParams.set('return_to', context.returnTo)
  if (context?.projectId) url.searchParams.set('project', context.projectId)
  if (context?.remixFrom) url.searchParams.set('remix_from', context.remixFrom)
  return url.toString()
}

export function communityLogoutUrl(): string {
  const returnTo = typeof window !== 'undefined' ? window.location.origin : studioOrigin()
  return `${communityOrigin()}/api/studio/logout?return_to=${encodeURIComponent(returnTo)}`
}

export function epochStillValid(
  sessionEpoch: number,
  status: number,
  body: { enforced?: boolean; epoch?: number } | null,
): boolean {
  if (status === 401) return false
  if (status !== 200 || !body) return false
  if (!body.enforced) return true
  return body.epoch === sessionEpoch
}

export function parseCommunitySession(value: unknown): CommunitySession | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<CommunitySession> & {
    user?: Partial<CommunityIdentity>
    context?: Record<string, unknown> | null
  }
  if (!row.user || typeof row.user.id !== 'string') return null
  if (typeof row.accessToken !== 'string' || row.accessToken.length === 0) return null
  if (typeof row.expiresAt !== 'number' || !Number.isFinite(row.expiresAt)) return null
  const refreshToken =
    typeof row.refreshToken === 'string' && row.refreshToken.length > 0 ? row.refreshToken : null
  const sessionMode: CommunitySessionMode =
    row.sessionMode === 'access_token_only' || refreshToken === null
      ? 'access_token_only'
      : 'refresh_token'
  const reauthPath = sanitizeReauthPath(row.reauthPath)
  const epoch =
    typeof row.epoch === 'number' && Number.isInteger(row.epoch) && row.epoch >= 0 ? row.epoch : 0
  const context =
    row.context && typeof row.context === 'object' ? normalizeContextRecord(row.context) : null
  return {
    user: {
      id: row.user.id,
      username: row.user.username ?? null,
      displayName: row.user.displayName ?? null,
      avatarUrl: row.user.avatarUrl ?? null,
      role: row.user.role === 'admin' ? 'admin' : 'member',
    },
    accessToken: row.accessToken,
    refreshToken,
    expiresAt: row.expiresAt,
    epoch,
    sessionMode,
    reauthPath,
    ...(context ? { context } : {}),
  }
}
