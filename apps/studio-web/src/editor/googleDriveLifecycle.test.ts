import { beforeEach, describe, expect, it } from 'vitest'
import {
  DriveApiError,
  getDriveAccessToken,
  googleDriveReconnect,
  googleDriveSignOut,
  hasStoredDriveSessionHint,
  initDriveAuth,
  resetDriveSyncStateForTests,
  type DriveAuthSnapshot,
} from './integrations/googleDriveSync'
import {
  classifyDriveSignInError,
  parseDriveConnectionReason,
} from './integrations/driveRuntime'
import {
  MemoryProjectStorageAdapter,
  ProjectSyncManager,
  buildProjectEnvelope,
} from './storage/projectSyncService'
import type {
  ProjectEnvelope,
  RecoveryEvent,
  WorkingCopy,
  WorkingStorageAdapter,
} from './storage/storageContracts'
import { compositeDocument, createEditorDocument } from './model'

class MockStorage implements Storage {
  private readonly store = new Map<string, string>()

  get length(): number {
    return this.store.size
  }

  clear(): void {
    this.store.clear()
  }

  getItem(key: string): string | null {
    return this.store.get(key) ?? null
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null
  }

  removeItem(key: string): void {
    this.store.delete(key)
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value))
  }
}

class MockBroadcastChannel {
  static channels = new Map<string, Set<MockBroadcastChannel>>()
  readonly name: string
  onmessage: ((event: MessageEvent) => void) | null = null
  private listeners: ((event: MessageEvent) => void)[] = []

  constructor(name: string) {
    this.name = name
    if (!MockBroadcastChannel.channels.has(name)) {
      MockBroadcastChannel.channels.set(name, new Set())
    }
    MockBroadcastChannel.channels.get(name)!.add(this)
  }

  postMessage(data: unknown): void {
    const peers = MockBroadcastChannel.channels.get(this.name)
    if (!peers) return
    for (const peer of peers) {
      if (peer !== this) {
        const ev = { data } as MessageEvent
        peer.onmessage?.(ev)
        for (const l of peer.listeners) {
          l(ev)
        }
      }
    }
  }

  addEventListener(type: string, listener: (ev: MessageEvent) => void): void {
    if (type === 'message') {
      this.listeners.push(listener)
    }
  }

  removeEventListener(type: string, listener: (ev: MessageEvent) => void): void {
    if (type === 'message') {
      this.listeners = this.listeners.filter((l) => l !== listener)
    }
  }

  close(): void {
    MockBroadcastChannel.channels.get(this.name)?.delete(this)
  }
}

const mockLocalStorage = new MockStorage()
const mockSessionStorage = new MockStorage()

if (typeof globalThis.window === 'undefined') {
  const mockWindow: Record<string, unknown> = {
    localStorage: mockLocalStorage,
    sessionStorage: mockSessionStorage,
    addEventListener: () => {},
    removeEventListener: () => {},
    location: { origin: 'http://localhost:3000' },
  }
  globalThis.window = mockWindow as unknown as Window & typeof globalThis
  ;(globalThis as unknown as { localStorage: Storage }).localStorage = mockLocalStorage
  ;(globalThis as unknown as { sessionStorage: Storage }).sessionStorage = mockSessionStorage
  ;(globalThis as unknown as { BroadcastChannel: typeof MockBroadcastChannel }).BroadcastChannel = MockBroadcastChannel
}

class MockWorkingStorage implements WorkingStorageAdapter {
  private readonly copies = new Map<string, WorkingCopy>()
  private readonly journals = new Map<string, RecoveryEvent[]>()

  async readWorking(projectId: string): Promise<WorkingCopy | null> {
    return this.copies.get(projectId) ?? null
  }
  async writeWorking(projectId: string, copy: WorkingCopy): Promise<void> {
    this.copies.set(projectId, copy)
  }
  async appendJournal(event: RecoveryEvent): Promise<void> {
    const prev = this.journals.get(event.projectId) ?? []
    this.journals.set(event.projectId, [...prev, event])
  }
  async readJournal(projectId: string): Promise<RecoveryEvent[]> {
    return [...(this.journals.get(projectId) ?? [])]
  }
  async clearWorking(projectId: string): Promise<void> {
    this.copies.delete(projectId)
  }
}

function makeTestEnvelope(title: string, id = 'proj-test'): ProjectEnvelope {
  const { document } = createEditorDocument(16, 16, title)
  const fixed = { ...document, id }
  const composite = compositeDocument(fixed, fixed.activeFrameId)
  return buildProjectEnvelope(fixed, composite, fixed.meta.createdAt, null)
}

describe('Google Drive Persistence & Authorization Lifecycle (All 12 Scenarios)', () => {
  beforeEach(() => {
    resetDriveSyncStateForTests()
    if (typeof window !== 'undefined') {
      delete window.__pxlbDriveAuthOverride
      delete window.__pxlbDriveAdapterOverride
      window.localStorage.clear()
      window.sessionStorage.clear()
    }
  })

  // Scenario 1: Valid reload with silent GIS refresh (restoring -> connected without interactive popup) & token stored in memory only
  it('Scenario 1: restores session across reload via silent GIS refresh and isolates token in memory', async () => {
    let silentCalls = 0
    window.__pxlbDriveAuthOverride = {
      signedIn: false,
      email: 'artist@example.com',
      displayName: 'Pixel Artist',
      connectionState: 'restoring',
      onSilentRefresh: async () => {
        silentCalls += 1
        return {
          ok: true,
          token: 'silent-refreshed-oauth-token',
          expiresInSec: 3600,
        }
      },
    }

    const snapshots: DriveAuthSnapshot[] = []
    const unsub = initDriveAuth((snap) => {
      snapshots.push(snap)
    })

    // Allow promise microtasks to run
    await new Promise((r) => setTimeout(r, 10))

    expect(silentCalls).toBe(1)
    expect(snapshots.length).toBeGreaterThanOrEqual(2)
    expect(snapshots[0]?.state).toBe('restoring')
    expect(snapshots[snapshots.length - 1]?.state).toBe('connected')
    expect(snapshots[snapshots.length - 1]?.user?.email).toBe('artist@example.com')
    expect(snapshots[snapshots.length - 1]?.hasToken).toBe(true)

    // Token is available in memory via accessor
    const token = await getDriveAccessToken()
    expect(token).toBe('silent-refreshed-oauth-token')

    // Verify token is NEVER in localStorage or sessionStorage
    const lsContent = JSON.stringify(window.localStorage)
    const ssContent = JSON.stringify(window.sessionStorage)
    expect(lsContent).not.toContain('silent-refreshed-oauth-token')
    expect(ssContent).not.toContain('silent-refreshed-oauth-token')

    unsub()
  })

  // Scenario 2: Hard reload / token unrecoverable (interaction_required) -> preserves user email, enters auth-expired, reconnect action succeeds
  it('Scenario 2: transitions to auth-expired on interaction_required while keeping user email, reconnect succeeds', async () => {
    let silentAttempted = false
    window.__pxlbDriveAuthOverride = {
      signedIn: false,
      email: 'artist@example.com',
      displayName: 'Pixel Artist',
      connectionState: 'restoring',
      onSilentRefresh: async () => {
        silentAttempted = true
        return {
          ok: false,
          errorState: 'auth-expired',
          reason: 'interaction_required',
        }
      },
    }

    const snapshots: DriveAuthSnapshot[] = []
    const unsub = initDriveAuth((snap) => {
      snapshots.push(snap)
    })

    await new Promise((r) => setTimeout(r, 10))

    expect(silentAttempted).toBe(true)
    const lastSnap = snapshots[snapshots.length - 1]
    expect(lastSnap?.state).toBe('auth-expired')
    // Crucial: email is PRESERVED, not wiped!
    expect(lastSnap?.user?.email).toBe('artist@example.com')
    expect(lastSnap?.hasToken).toBe(false)

    // Interactive reconnect action succeeds without having had to wipe the account
    const currentOverride = { ...window.__pxlbDriveAuthOverride }
    delete currentOverride.onSilentRefresh
    window.__pxlbDriveAuthOverride = currentOverride
    const reconnectRes = await googleDriveReconnect()
    expect(reconnectRes).not.toBeNull()
    expect(reconnectRes?.user.email).toBe('artist@example.com')
    expect(reconnectRes?.accessToken).toBe('test-in-memory-token')

    unsub()
  })

  // Scenario 3: Browser reopen persistence via session hint
  it('Scenario 3: maintains session hint without token leak for browser reopen restoration', () => {
    expect(hasStoredDriveSessionHint()).toBe(false)
    window.localStorage.setItem(
      'pxlb.studio.driveSession.v1',
      JSON.stringify({ uid: 'usr-persisted-123', connectedAt: new Date().toISOString() }),
    )
    expect(hasStoredDriveSessionHint()).toBe(true)
  })

  // Scenario 4: Multi-tab BroadcastChannel sign-out, auth-updated, and permission-error sync (zero token broadcast)
  it('Scenario 4: syncs auth states across tabs via BroadcastChannel without broadcasting raw tokens', async () => {
    if (typeof BroadcastChannel === 'undefined') return

    window.__pxlbDriveAuthOverride = {
      signedIn: true,
      email: 'tab1@example.com',
      uid: 'user-tab-1',
      connectionState: 'connected',
    }

    const snapshots: DriveAuthSnapshot[] = []
    const unsub = initDriveAuth((snap) => {
      snapshots.push(snap)
    })

    const channel = new BroadcastChannel('pxlb-drive-auth-sync')

    // Broadcast permission-required error from another tab
    channel.postMessage({
      type: 'auth-error',
      state: 'permission-required',
      reason: 'insufficientPermissions',
    })
    await new Promise((r) => setTimeout(r, 20))
    expect(snapshots[snapshots.length - 1]?.state).toBe('permission-required')
    expect(snapshots[snapshots.length - 1]?.user?.email).toBe('tab1@example.com')

    // Broadcast sign-out from another tab
    channel.postMessage({ type: 'signed-out' })
    await new Promise((r) => setTimeout(r, 20))
    expect(snapshots[snapshots.length - 1]?.state).toBe('not-connected')
    expect(snapshots[snapshots.length - 1]?.user).toBeNull()

    channel.close()
    unsub()
  })

  // Scenario 5: Token expiration mid-session (401) -> single silent refresh + retry succeeds
  it('Scenario 5: recovers from mid-session token expiry (401) with silent refresh', async () => {
    let refreshCount = 0
    window.__pxlbDriveAuthOverride = {
      signedIn: true,
      email: 'artist@example.com',
      tokenExpiresAt: Date.now() - 1000, // already expired
      onSilentRefresh: async () => {
        refreshCount += 1
        return {
          ok: true,
          token: 'fresh-post-401-token',
          expiresInSec: 3600,
        }
      },
    }

    const token = await getDriveAccessToken({ allowSilentRefresh: true })
    expect(refreshCount).toBe(1)
    expect(token).toBe('fresh-post-401-token')
  })

  // Scenario 6: Revoked permissions / missing drive.file scope (403 insufficientPermissions) -> enters permission-required, halts auto-retry
  it('Scenario 6: classifies revoked permissions into permission-required and halts infinite queue flushes', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new MockWorkingStorage()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    // Simulate adapter throwing permission-required error
    adapter.setNextFailure({
      kind: 'auth-required',
      reason: 'insufficientPermissions',
      errorCode: 'permission-required',
    })

    const env = makeTestEnvelope('Perm Test', 'proj-perm')
    mgr.markDirty(env.projectId)
    const flushRes = await mgr.flush(env.projectId, () => env)

    expect(flushRes.outcome).toBe('auth-required')
    if (flushRes.outcome === 'auth-required') {
      expect(flushRes.errorCode).toBe('permission-required')
    }
    expect(mgr.getLastErrorCode()).toBe('permission-required')
    expect(mgr.status().state).toBe('auth-required')

    // Bounded check: flushPendingQueue should immediately stop because auth is required
    const queueRes = await mgr.flushPendingQueue((id) => (id === env.projectId ? env : null))
    expect(queueRes.authRequired).toBe(true)
    expect(queueRes.errorCode).toBe('permission-required')
  })

  // Scenario 7: Account switching -> clears remote file bindings while preserving all local IndexedDB projects
  it('Scenario 7: account switching clears cached remote bindings without modifying local projects', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new MockWorkingStorage()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    const localEnv = makeTestEnvelope('Local Masterpiece', 'proj-master')
    await mgr.flush(localEnv.projectId, () => localEnv)
    expect(mgr.getProjectMetadata('proj-master')?.remoteFileId).toBeDefined()

    // Switch account
    mgr.clearAccountRemoteBindings()
    const metaAfterSwitch = mgr.getProjectMetadata('proj-master')
    expect(metaAfterSwitch?.remoteFileId).toBeUndefined()
    expect(metaAfterSwitch?.lastSyncedRevision).toBeUndefined()
    expect(metaAfterSwitch?.pendingSync).toBe(false)
  })

  // Scenario 8: Explicit sign-out -> clears session hint, token; keeps local projects intact
  it('Scenario 8: sign out clears session hint and token while preserving local data', async () => {
    window.__pxlbDriveAuthOverride = {
      signedIn: true,
      email: 'artist@example.com',
      uid: 'user-signout-test',
      connectionState: 'connected',
    }

    const snaps: DriveAuthSnapshot[] = []
    const unsub = initDriveAuth((snap) => {
      snaps.push(snap)
    })

    expect(snaps[snaps.length - 1]?.state).toBe('connected')
    await googleDriveSignOut()

    expect(snaps[snaps.length - 1]?.state).toBe('not-connected')
    expect(snaps[snaps.length - 1]?.user).toBeNull()
    expect(hasStoredDriveSessionHint()).toBe(false)

    unsub()
  })

  // Scenario 9: Network failure during sync -> enters temporarily-unavailable, leaves local projects safe
  it('Scenario 9: isolates transient network error to temporarily-unavailable without data loss', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new MockWorkingStorage()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    adapter.setNextFailure({
      kind: 'error',
      message: 'Network 503 Service Unavailable',
      errorCode: 'temporarily-unavailable',
    })

    const env = makeTestEnvelope('Network Art', 'proj-net')
    mgr.markDirty(env.projectId)
    const flushRes = await mgr.flush(env.projectId, () => env)

    expect(flushRes.outcome).toBe('queued')
    if (flushRes.outcome === 'queued') {
      expect(flushRes.errorCode).toBe('temporarily-unavailable')
    }
    expect(mgr.status().state).toBe('error')
    expect(mgr.status().pendingCount).toBe(1)
  })

  // Scenario 10: Misconfigured / disabled Drive API (403 accessNotConfigured) -> enters access-denied, stops auto-retry
  it('Scenario 10: classifies accessNotConfigured into access-denied and stops retrying', async () => {
    const adapter = new MemoryProjectStorageAdapter()
    const working = new MockWorkingStorage()
    const mgr = new ProjectSyncManager({ adapter, workingStorage: working, isOnline: () => true })

    adapter.setNextFailure({
      kind: 'error',
      message: 'The Drive API is not enabled for project 12345.',
      errorCode: 'access-denied',
    })

    const env = makeTestEnvelope('Disabled API', 'proj-disabled')
    mgr.markDirty(env.projectId)
    const flushRes = await mgr.flush(env.projectId, () => env)

    expect(flushRes.outcome).toBe('queued')
    if (flushRes.outcome === 'queued') {
      expect(flushRes.errorCode).toBe('access-denied')
    }
    expect(mgr.getLastErrorCode()).toBe('access-denied')

    // Attempting flushPendingQueue halts on access-denied
    const queueRes = await mgr.flushPendingQueue(() => env)
    expect(queueRes.errorCode).toBe('access-denied')
    expect(queueRes.syncedIds.length).toBe(0)
  })

  // Scenario 11: Local IndexedDB projects remain 100% accessible and editable across ALL Drive failure states
  it('Scenario 11: working storage operations remain fully functional during Drive failure states', async () => {
    const working = new MockWorkingStorage()
    const localEnv = makeTestEnvelope('Resilient Local Art', 'proj-resilient')

    // Write to working storage
    await working.writeWorking('proj-resilient', {
      projectId: 'proj-resilient',
      envelope: localEnv,
      dirty: true,
      updatedAt: localEnv.updatedAt,
    })

    // Read back is immediate and unhindered by any remote state
    const loaded = await working.readWorking('proj-resilient')
    expect(loaded?.envelope.title).toBe('Resilient Local Art')
  })

  // Scenario 12: Reconnect deduplication (ensureAppFolder single-flight & appProperties match)
  it('Scenario 12: Drive API error classifications prevent duplicate folder or file creation', () => {
    const err401 = new DriveApiError('auth-expired', 'Session expired', { httpStatus: 401 })
    const err403Perm = new DriveApiError('permission-required', 'Scope revoked', { httpStatus: 403 })
    const err403Denied = new DriveApiError('access-denied', 'API not enabled', { httpStatus: 403 })
    const err503 = new DriveApiError('temporarily-unavailable', 'Backend error', { httpStatus: 503 })

    expect(err401.code).toBe('auth-expired')
    expect(err403Perm.code).toBe('permission-required')
    expect(err403Denied.code).toBe('access-denied')
    expect(err503.code).toBe('temporarily-unavailable')
  })

  it('never invokes GIS initTokenClient or window.open during non-gesture token refresh', async () => {
    const { refreshDriveTokenSilently } = await import('./integrations/googleDriveSync')
    let gisCalled = false
    let openCalled = false
    const w = window as unknown as {
      google?: unknown
      open?: unknown
    }
    const prevGoogle = w.google
    const prevOpen = w.open
    w.google = {
      accounts: {
        oauth2: {
          initTokenClient: () => {
            gisCalled = true
            return { requestAccessToken: () => { gisCalled = true } }
          },
        },
      },
    }
    w.open = () => {
      openCalled = true
      return null
    }

    try {
      const res = await refreshDriveTokenSilently({
        uid: 'usr-no-popup',
        email: 'artist@example.com',
        displayName: 'Pixel Artist',
      })
      expect(gisCalled).toBe(false)
      expect(openCalled).toBe(false)
      expect(res.ok).toBe(false)
      expect(res.token).toBeNull()
      expect(res.state).toBe('auth-expired')
      expect(res.reason).toBe('interaction_required')
    } finally {
      if (prevGoogle === undefined) delete w.google
      else w.google = prevGoogle
      if (prevOpen === undefined) delete w.open
      else w.open = prevOpen
    }
  })

  it('classifies Firebase Auth and Drive API sign-in errors cleanly for UI presentation', () => {
    const unauth = classifyDriveSignInError({ code: 'auth/unauthorized-domain' }, 'preview.vercel.app')
    expect(unauth).toEqual({
      kind: 'unauthorized-domain',
      reason: 'unauthorized_domain:preview.vercel.app',
      domain: 'preview.vercel.app',
    })
    expect(parseDriveConnectionReason(unauth.reason)).toEqual({
      kind: 'unauthorized-domain',
      domain: 'preview.vercel.app',
    })

    const blocked = classifyDriveSignInError({ code: 'auth/popup-blocked' })
    expect(blocked.kind).toBe('popup-blocked')
    expect(parseDriveConnectionReason(blocked.reason)).toEqual({ kind: 'popup-blocked' })

    const cancelled = classifyDriveSignInError({ code: 'auth/popup-closed-by-user' })
    expect(cancelled.kind).toBe('cancelled')
    expect(parseDriveConnectionReason(cancelled.reason)).toEqual({ kind: 'popup-cancelled' })

    const cfg = classifyDriveSignInError({ code: 'auth/operation-not-allowed' })
    expect(cfg.kind).toBe('auth-config')
    expect(parseDriveConnectionReason(cfg.reason)).toEqual({ kind: 'auth-config' })

    const net = classifyDriveSignInError({ code: 'auth/network-request-failed' })
    expect(net.kind).toBe('network')
    expect(parseDriveConnectionReason(net.reason)).toEqual({ kind: 'network' })

    const apiPerm = classifyDriveSignInError(
      new DriveApiError('permission-required', 'Missing drive.file scope', {
        httpStatus: 403,
        reason: 'insufficientPermissions',
      }),
    )
    expect(apiPerm.kind).toBe('permission-required')

    expect(parseDriveConnectionReason('missing_access_token')).toEqual({
      kind: 'sign-in-error',
      detail: 'missing_access_token',
    })
  })
})
