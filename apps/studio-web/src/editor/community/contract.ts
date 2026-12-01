export type CommunityIdentity = {
  readonly id: string
  readonly username: string | null
  readonly displayName: string | null
  readonly avatarUrl: string | null
  readonly role: 'member' | 'admin'
}

export type CommunitySession = {
  readonly user: CommunityIdentity
  readonly accessToken: string
  readonly refreshToken: string
  readonly expiresAt: number
  readonly epoch: number
}

export const PRODUCTION_COMMUNITY_ORIGIN = 'https://pxlb.fun'
export const PRODUCTION_STUDIO_ORIGIN = 'https://studio.pxlb.fun'
const DEVELOPMENT_COMMUNITY_ORIGIN = 'http://127.0.0.1:3001'
const DEVELOPMENT_STUDIO_ORIGIN = 'http://127.0.0.1:3000'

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
  params.delete('pxlb_nonce')
  params.delete('pxlb_code')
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
  if (status !== 200 || !body) return true
  if (!body.enforced) return true
  return body.epoch === sessionEpoch
}

export function parseCommunitySession(value: unknown): CommunitySession | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<CommunitySession> & { user?: Partial<CommunityIdentity> }
  if (!row.user || typeof row.user.id !== 'string') return null
  if (typeof row.accessToken !== 'string' || typeof row.refreshToken !== 'string') return null
  if (typeof row.expiresAt !== 'number') return null
  const epoch = typeof row.epoch === 'number' && Number.isInteger(row.epoch) && row.epoch >= 0 ? row.epoch : 0
  return {
    user: {
      id: row.user.id,
      username: row.user.username ?? null,
      displayName: row.user.displayName ?? null,
      avatarUrl: row.user.avatarUrl ?? null,
      role: row.user.role === 'admin' ? 'admin' : 'member',
    },
    accessToken: row.accessToken,
    refreshToken: row.refreshToken,
    expiresAt: row.expiresAt,
    epoch,
  }
}
