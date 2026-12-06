import {
  communityLogoutUrl,
  communityOrigin,
  epochStillValid,
  mergeCommunityLaunchContext,
  parseCommunitySession,
  readCommunityLaunchContext,
  readHandoffNonce,
  readLoggedOut,
  stripCommunityHash,
  stripCommunityParams,
  type CommunityLaunchContext,
  type CommunitySession,
} from './contract'

const STORAGE_KEY = 'pxlb.community.session.v1'
const CONTEXT_STORAGE_KEY = 'pxlb.community.context.v1'

export type CommunityReauthReason = 'revoked' | 'expired'

export const communityRefreshEnv = {
  url: (): string => import.meta.env.VITE_SUPABASE_URL?.trim() ?? '',
  anon: (): string => import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '',
}

export function loadCommunitySession(): CommunitySession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? parseCommunitySession(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function storeCommunitySession(session: CommunitySession | null): void {
  try {
    if (session === null) sessionStorage.removeItem(STORAGE_KEY)
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage unavailability cleanly
  }
}

export function loadCommunityLaunchContext(): CommunityLaunchContext | null {
  try {
    const raw = sessionStorage.getItem(CONTEXT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CommunityLaunchContext | null
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function storeCommunityLaunchContext(context: CommunityLaunchContext | null): void {
  try {
    if (context === null) sessionStorage.removeItem(CONTEXT_STORAGE_KEY)
    else sessionStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(context))
  } catch {
    // Ignore storage unavailability cleanly
  }
}

export async function exchangeHandoffNonce(nonce: string): Promise<CommunitySession | null> {
  const response = await fetch(`${communityOrigin()}/api/studio/session`, {
    method: 'POST',
    referrerPolicy: 'no-referrer',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nonce }),
  })
  if (!response.ok) return null
  return parseCommunitySession(await response.json())
}

async function refreshCommunitySession(session: CommunitySession): Promise<CommunitySession | null> {
  if (session.sessionMode === 'access_token_only' || !session.refreshToken) {
    return session.expiresAt > Date.now() + 15_000 ? session : null
  }
  const url = communityRefreshEnv.url()
  const anon = communityRefreshEnv.anon()
  if (!url || !anon) return session.expiresAt > Date.now() + 15_000 ? session : null
  const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: anon, 'content-type': 'application/json' },
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  })
  if (!response.ok) return null
  const body = (await response.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
  }
  if (!body.access_token || !body.refresh_token) return null
  return {
    ...session,
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
  }
}

async function sessionStillCurrent(session: CommunitySession): Promise<CommunitySession | null> {
  try {
    const response = await fetch(`${communityOrigin()}/api/studio/epoch`, {
      method: 'POST',
      referrerPolicy: 'no-referrer',
      headers: { authorization: `Bearer ${session.accessToken}` },
    })
    const body = (await response.json().catch(() => null)) as { enforced?: boolean; epoch?: number } | null
    if (!epochStillValid(session.epoch, response.status, body)) return null
    return session
  } catch {
    return session
  }
}

export async function verifyCommunitySession(): Promise<{
  readonly session: CommunitySession | null
  readonly reauthRequired: CommunityReauthReason | null
  readonly reauthPath?: string
}> {
  const existing = loadCommunitySession()
  if (!existing) return { session: null, reauthRequired: null }
  const alive = existing.expiresAt > Date.now() + 60_000 ? existing : await refreshCommunitySession(existing)
  if (!alive) {
    storeCommunitySession(null)
    return { session: null, reauthRequired: 'expired', reauthPath: existing.reauthPath }
  }
  const current = await sessionStillCurrent(alive)
  storeCommunitySession(current)
  if (!current) {
    return { session: null, reauthRequired: 'revoked', reauthPath: existing.reauthPath }
  }
  return { session: current, reauthRequired: null }
}

export async function currentCommunitySession(): Promise<CommunitySession | null> {
  const result = await verifyCommunitySession()
  return result.session
}

let pendingNonceExchange: Promise<CommunitySession | null> | null = null

export async function adoptCommunitySearch(search: string, hash = ''): Promise<CommunitySession | null> {
  const urlContext = readCommunityLaunchContext(hash, search)
  if (urlContext) {
    storeCommunityLaunchContext(mergeCommunityLaunchContext(loadCommunityLaunchContext(), urlContext))
  }
  const nonce = readHandoffNonce(hash)
  const loggedOut = readLoggedOut(search)
  replaceCommunitySearch()
  if (loggedOut) {
    pendingNonceExchange = null
    storeCommunitySession(null)
    return null
  }
  if (!nonce) {
    if (pendingNonceExchange !== null) {
      return pendingNonceExchange
    }
    const existing = loadCommunitySession()
    if (!existing) return null
    const current = await sessionStillCurrent(existing)
    storeCommunitySession(current)
    return current
  }
  const task = (async (): Promise<CommunitySession | null> => {
    try {
      const session = await exchangeHandoffNonce(nonce)
      storeCommunitySession(session)
      if (session?.context) {
        storeCommunityLaunchContext(
          mergeCommunityLaunchContext(loadCommunityLaunchContext(), session.context),
        )
      }
      return session
    } catch {
      restoreHandoffNonce(nonce)
      storeCommunitySession(null)
      return null
    }
  })()
  pendingNonceExchange = task
  task.finally(() => {
    if (pendingNonceExchange === task) {
      pendingNonceExchange = null
    }
  })
  return task
}

export async function adoptCommunityState(
  search: string,
  hash = '',
): Promise<{
  readonly session: CommunitySession | null
  readonly context: CommunityLaunchContext | null
  readonly reauthRequired: CommunityReauthReason | null
  readonly reauthPath?: string
}> {
  const previous = loadCommunitySession()
  const hadNonce = readHandoffNonce(hash) !== null
  const loggedOut = readLoggedOut(search)
  const session = await adoptCommunitySearch(search, hash)
  const context = loadCommunityLaunchContext()
  if (!loggedOut && !hadNonce && previous !== null && session === null) {
    return {
      session: null,
      context,
      reauthRequired: previous.expiresAt <= Date.now() + 15_000 ? 'expired' : 'revoked',
      reauthPath: previous.reauthPath,
    }
  }
  return { session, context, reauthRequired: null }
}

export function replaceCommunitySearch(): void {
  const next = stripCommunityParams(window.location.search)
  const hash = stripCommunityHash(window.location.hash)
  window.history.replaceState(null, '', `${window.location.pathname}${next}${hash}`)
}

function restoreHandoffNonce(nonce: string): void {
  const raw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash
  const params = new URLSearchParams(raw)
  params.set('pxlb_nonce', nonce)
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}#${params.toString()}`,
  )
}

export function leaveToCommunityLogout(): void {
  storeCommunitySession(null)
  window.location.assign(communityLogoutUrl())
}
