import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  adoptCommunitySearch,
  adoptCommunityState,
  communityRefreshEnv,
  currentCommunitySession,
  loadCommunityLaunchContext,
  loadCommunitySession,
  storeCommunitySession,
  verifyCommunitySession,
} from './browser'

const NONCE = '11111111-1111-4111-8111-111111111111'

function installBrowser() {
  const memory = new Map<string, string>()
  const location = {
    pathname: '/',
    search: `?pxlb_code=sealed-token&tool=brush`,
    hash: `#pxlb_nonce=${NONCE}`,
    origin: 'http://127.0.0.1:3000',
  }
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value)
    },
    removeItem: (key: string) => {
      memory.delete(key)
    },
  })
  vi.stubGlobal('window', {
    location,
    history: {
      replaceState: (_state: unknown, _title: string, url: string) => {
        const next = new URL(url, 'http://127.0.0.1:3000')
        location.pathname = next.pathname
        location.search = next.search
        location.hash = next.hash
      },
    },
  })
  return location
}

describe('community session lifecycle', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('strips the nonce before redeeming it and keeps the rotated refresh token', async () => {
    const location = installBrowser()
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(location.hash).toBe('')
      expect(location.search).toBe('?tool=brush')
      expect(String(url)).toContain('/api/studio/session')
      expect(init?.referrerPolicy).toBe('no-referrer')
      expect(String(init?.body)).not.toMatch(/access|refresh/)
      return new Response(
        JSON.stringify({
          user: { id: 'user-1', username: 'ada', displayName: 'Ada', avatarUrl: null, role: 'member' },
          accessToken: 'access-1',
          refreshToken: 'refresh-1',
          sessionMode: 'refresh_token',
          reauthPath: '/api/studio/handoff',
          expiresAt: Date.now() + 10_000,
          epoch: 3,
        }),
        { status: 200 },
      )
    })
    communityRefreshEnv.url = () => 'https://example.supabase.co'
    communityRefreshEnv.anon = () => 'anon-key'
    vi.stubGlobal('fetch', fetchMock)
    const session = await adoptCommunitySearch(location.search, `#pxlb_nonce=${NONCE}`)
    expect(session?.user.username).toBe('ada')
    expect(session?.epoch).toBe(3)

    vi.stubGlobal('fetch', async () =>
      new Response(JSON.stringify({ access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 30 }), {
        status: 200,
      }),
    )
    const refreshed = await currentCommunitySession()
    expect(refreshed?.accessToken).toBe('access-2')
    expect(refreshed?.refreshToken).toBe('refresh-2')
    expect(refreshed?.epoch).toBe(3)
  })

  it('supports access_token_only session handoff with launch context and clean hash stripping', async () => {
    const location = installBrowser()
    location.search = '?tool=brush'
    location.hash = `#pxlb_nonce=${NONCE}&challenge=spring-jam&canvas=16x16&palette=pico-8&return_to=/challenges/spring-jam&panel=1`
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          user: { id: 'user-9', username: 'cahyo', displayName: 'Cahyo', avatarUrl: null, role: 'member' },
          accessToken: 'access-only-token',
          refreshToken: null,
          sessionMode: 'access_token_only',
          reauthPath: '/api/studio/handoff',
          expiresAt: Date.now() + 120_000,
          epoch: 5,
        }),
        { status: 200 },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)
    const state = await adoptCommunityState(location.search, location.hash)
    expect(state.session?.sessionMode).toBe('access_token_only')
    expect(state.session?.refreshToken).toBeNull()
    expect(state.reauthRequired).toBeNull()
    expect(location.hash).toBe('#panel=1')
    expect(state.context?.challenge).toBe('spring-jam')
    expect(state.context?.canvasWidth).toBe(16)
    expect(loadCommunityLaunchContext()?.returnTo).toBe('/challenges/spring-jam')

    // Expired access_token_only triggers reauthRequired='expired' without calling Supabase refresh
    storeCommunitySession({
      user: { id: 'user-9', username: 'cahyo', displayName: 'Cahyo', avatarUrl: null, role: 'member' },
      accessToken: 'access-only-token',
      refreshToken: null,
      sessionMode: 'access_token_only',
      reauthPath: '/api/studio/handoff',
      expiresAt: Date.now() + 5_000,
      epoch: 5,
    })
    const expired = await verifyCommunitySession()
    expect(expired.session).toBeNull()
    expect(expired.reauthRequired).toBe('expired')
    expect(expired.reauthPath).toBe('/api/studio/handoff')
  })

  it('clears a stored session when refresh fails, the session is expired, or Community logs out', async () => {
    installBrowser()
    storeCommunitySession({
      user: { id: 'user-1', username: 'ada', displayName: 'Ada', avatarUrl: null, role: 'member' },
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      sessionMode: 'refresh_token',
      reauthPath: '/api/studio/handoff',
      expiresAt: Date.now() + 1_000,
      epoch: 1,
    })
    vi.stubGlobal('fetch', async () => new Response('no', { status: 401 }))
    expect(await currentCommunitySession()).toBeNull()
    expect(loadCommunitySession()).toBeNull()

    storeCommunitySession({
      user: { id: 'user-1', username: 'ada', displayName: null, avatarUrl: null, role: 'member' },
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      sessionMode: 'refresh_token',
      reauthPath: '/api/studio/handoff',
      expiresAt: Date.now() - 1_000,
      epoch: 1,
    })
    communityRefreshEnv.url = () => ''
    communityRefreshEnv.anon = () => ''
    expect(await currentCommunitySession()).toBeNull()

    storeCommunitySession({
      user: { id: 'user-1', username: 'ada', displayName: null, avatarUrl: null, role: 'member' },
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      sessionMode: 'refresh_token',
      reauthPath: '/api/studio/handoff',
      expiresAt: Date.now() + 120_000,
      epoch: 1,
    })
    expect(await adoptCommunitySearch('?pxlb_logged_out=1', '')).toBeNull()
    expect(loadCommunitySession()).toBeNull()
  })

  it('drops a stored session and flags reauthRequired when Community has bumped the epoch', async () => {
    installBrowser()
    storeCommunitySession({
      user: { id: 'user-1', username: 'ada', displayName: null, avatarUrl: null, role: 'member' },
      accessToken: 'access-1',
      refreshToken: null,
      sessionMode: 'access_token_only',
      reauthPath: '/api/studio/handoff',
      expiresAt: Date.now() + 120_000,
      epoch: 1,
    })
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ enforced: true, epoch: 2 }), { status: 200 }))
    const verified = await verifyCommunitySession()
    expect(verified.session).toBeNull()
    expect(verified.reauthRequired).toBe('revoked')
    expect(loadCommunitySession()).toBeNull()
  })

  it('reuses the in-flight nonce exchange across StrictMode double mounts', async () => {
    const location = installBrowser()
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          user: { id: 'user-2', username: 'strict', displayName: 'Strict User', avatarUrl: null, role: 'member' },
          accessToken: 'access-strict',
          refreshToken: null,
          sessionMode: 'access_token_only',
          reauthPath: '/api/studio/handoff',
          expiresAt: Date.now() + 60_000,
          epoch: 4,
        }),
        { status: 200 },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const first = adoptCommunitySearch(location.search, `#pxlb_nonce=${NONCE}`)
    const second = adoptCommunitySearch(location.search, location.hash)

    const [firstResult, secondResult] = await Promise.all([first, second])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(firstResult?.user.displayName).toBe('Strict User')
    expect(secondResult?.user.displayName).toBe('Strict User')
  })

  it('puts the nonce back when the session exchange never reaches Community', async () => {
    const location = installBrowser()
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline')
    })
    const session = await adoptCommunitySearch(location.search, `#pxlb_nonce=${NONCE}`)
    expect(session).toBeNull()
    expect(location.hash).toContain(`pxlb_nonce=${NONCE}`)
    expect(loadCommunitySession()).toBeNull()
  })

  it('drops an expired stored session immediately on reload and signals reauthRequired=expired', async () => {
    installBrowser()
    storeCommunitySession({
      user: { id: 'user-9', username: 'cahyo', displayName: 'Cahyo', avatarUrl: null, role: 'member' },
      accessToken: 'expired-token',
      refreshToken: null,
      sessionMode: 'access_token_only',
      reauthPath: '/api/studio/handoff',
      expiresAt: Date.now() - 10_000,
      epoch: 1,
    })
    const state = await adoptCommunityState('', '')
    expect(state.session).toBeNull()
    expect(state.reauthRequired).toBe('expired')
    expect(loadCommunitySession()).toBeNull()
  })
})
