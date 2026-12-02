import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import firebaseConfig from '../../../../../firebase-applet-config.json'
import { computeProjectContentHash, isProjectEnvelope } from '../storage/projectSyncService'
import type {
  DriveConnectionState,
  DriveErrorCode,
  ProjectDeleteOptions,
  ProjectDeleteResult,
  ProjectEnvelope,
  ProjectRef,
  ProjectStorageAdapter,
  ProjectStorageWriteOptions,
  ProjectStorageWriteResult,
  StoredProject,
} from '../storage/storageContracts'

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files'
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files'
const PXLB_DRIVE_FOLDER_NAME = 'PXLB Studio'
const DRIVE_FILE_MIME = 'application/json'
export const DRIVE_SESSION_HINT_KEY = 'pxlb.studio.driveSession.v1'
const DRIVE_BROADCAST_CHANNEL = 'pxlb-drive-auth-sync'
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client'
const TOKEN_EXPIRY_SKEW_MS = 60_000
const DEFAULT_TOKEN_TTL_MS = 55 * 60_000
const GIS_SILENT_TIMEOUT_MS = 6_500

export interface DriveAuthUserSummary {
  readonly uid: string
  readonly email: string | null
  readonly displayName: string | null
}

export interface DriveAuthSnapshot {
  readonly state: DriveConnectionState
  readonly user: DriveAuthUserSummary | null
  readonly hasToken: boolean
  readonly accountSwitched: boolean
  readonly reason?: string
}

export interface DriveAuthOverride {
  readonly signedIn: boolean
  readonly email?: string
  readonly displayName?: string
  readonly uid?: string
  readonly connectionState?: DriveConnectionState
  readonly tokenExpiresAt?: number
  readonly reason?: string
  readonly onSilentRefresh?: () => Promise<{
    readonly ok: boolean
    readonly token?: string
    readonly expiresInSec?: number
    readonly errorState?: Exclude<DriveConnectionState, 'connected' | 'syncing' | 'restoring'>
    readonly reason?: string
  }>
  readonly onInteractiveSignIn?: (options?: {
    readonly forceConsent?: boolean
    readonly selectAccount?: boolean
  }) => Promise<{
    readonly uid?: string
    readonly email?: string
    readonly displayName?: string
  } | null>
}

interface GisTokenResponse {
  readonly access_token?: string
  readonly expires_in?: number | string
  readonly scope?: string
  readonly error?: string
  readonly error_description?: string
}

interface GisErrorCallbackPayload {
  readonly type?: string
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void
}

interface GoogleIdentityOAuth2Api {
  initTokenClient: (config: {
    client_id: string
    scope: string
    hint?: string
    prompt?: string
    callback: (response: GisTokenResponse) => void
    error_callback?: (err: GisErrorCallbackPayload) => void
  }) => GisTokenClient
}

interface DriveSessionHint {
  readonly uid: string
  readonly connectedAt: string
}

type DriveBroadcastMessage =
  | { readonly type: 'signed-out' }
  | {
      readonly type: 'auth-updated'
      readonly uid: string
      readonly email: string | null
      readonly displayName: string | null
    }
  | {
      readonly type: 'auth-error'
      readonly state: 'auth-expired' | 'permission-required' | 'access-denied'
      readonly reason?: string
    }

declare global {
  interface Window {
    __pxlbDriveAdapterOverride?: ProjectStorageAdapter | null
    __pxlbDriveAuthOverride?: DriveAuthOverride | null
    google?: {
      accounts?: {
        oauth2?: GoogleIdentityOAuth2Api
      }
    }
  }
}

export class DriveApiError extends Error {
  readonly code: DriveErrorCode
  readonly httpStatus: number | undefined
  readonly reason: string | undefined

  constructor(
    code: DriveErrorCode,
    message: string,
    options?: { readonly httpStatus?: number; readonly reason?: string },
  ) {
    super(message)
    this.name = 'DriveApiError'
    this.code = code
    this.httpStatus = options?.httpStatus
    this.reason = options?.reason
  }
}

let firebaseAppInstance: FirebaseApp | null = null
let firebaseAuthInstance: Auth | null = null
let persistenceInitPromise: Promise<void> | null = null
let persistenceInitialized = false
let isSigningIn = false

// Strict workspace-integration security requirement: OAuth access token is kept ONLY in JS memory.
let cachedAccessToken: string | null = null
let cachedTokenExpiresAt = 0
let cachedTokenUid: string | null = null
let cachedAppFolderId: string | null = null
let inFlightAppFolderPromise: Promise<string> | null = null
let inFlightSilentRefreshPromise: Promise<{
  readonly ok: boolean
  readonly token: string | null
  readonly state: DriveConnectionState
  readonly reason?: string
}> | null = null
let gisScriptLoadPromise: Promise<boolean> | null = null
let lastActiveUid: string | null = null
let currentAuthState: DriveConnectionState = 'not-connected'

const authListeners = new Set<(snapshot: DriveAuthSnapshot) => void>()

const resolvedFirebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined) || firebaseConfig.apiKey,
  authDomain:
    (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) || firebaseConfig.authDomain,
  projectId:
    (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) || firebaseConfig.projectId,
  storageBucket:
    (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) ||
    firebaseConfig.storageBucket,
  messagingSenderId:
    (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) ||
    firebaseConfig.messagingSenderId,
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined) || firebaseConfig.appId,
}

function resolveOAuthClientId(): string {
  const envClientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID as string | undefined
  const cfgClientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId
  return envClientId || cfgClientId || ''
}

function readDriveSessionHint(): DriveSessionHint | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(DRIVE_SESSION_HINT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<DriveSessionHint>
    if (typeof parsed.uid !== 'string' || parsed.uid.length === 0) return null
    return {
      uid: parsed.uid,
      connectedAt: typeof parsed.connectedAt === 'string' ? parsed.connectedAt : new Date().toISOString(),
    }
  } catch {
    return null
  }
}

export function hasStoredDriveSessionHint(): boolean {
  return readDriveSessionHint() !== null
}

function writeDriveSessionHint(uid: string | null): void {
  if (typeof window === 'undefined') return
  try {
    if (uid === null) {
      window.localStorage.removeItem(DRIVE_SESSION_HINT_KEY)
      return
    }
    const payload: DriveSessionHint = {
      uid,
      connectedAt: new Date().toISOString(),
    }
    window.localStorage.setItem(DRIVE_SESSION_HINT_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage access errors in locked-down browser modes.
  }
}

function summarizeFirebaseUser(user: User | null): DriveAuthUserSummary | null {
  if (user === null) return null
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  }
}

function setInMemoryToken(token: string | null, uid: string | null, expiresInSec?: number): void {
  cachedAccessToken = token
  cachedTokenUid = token !== null ? uid : null
  if (token === null) {
    cachedTokenExpiresAt = 0
  } else {
    const ttlMs =
      expiresInSec !== undefined && Number.isFinite(expiresInSec) && expiresInSec > 60
        ? expiresInSec * 1000
        : DEFAULT_TOKEN_TTL_MS
    cachedTokenExpiresAt = Date.now() + ttlMs
  }
}

export function hasValidInMemoryDriveToken(expectedUid?: string | null): boolean {
  if (cachedAccessToken === null) return false
  if (Date.now() >= cachedTokenExpiresAt - TOKEN_EXPIRY_SKEW_MS) return false
  if (expectedUid !== undefined && expectedUid !== null && cachedTokenUid !== expectedUid) {
    return false
  }
  return true
}

function emitAuthSnapshot(snapshot: DriveAuthSnapshot): void {
  currentAuthState = snapshot.state
  for (const listener of authListeners) {
    listener(snapshot)
  }
}

function broadcastAuthMessage(msg: DriveBroadcastMessage): void {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    const ch = new BroadcastChannel(DRIVE_BROADCAST_CHANNEL)
    ch.postMessage(msg)
    ch.close()
  } catch {
    // Ignore environments without working BroadcastChannel.
  }
}

function getDriveAuthResources(): { readonly auth: Auth } {
  if (firebaseAppInstance === null) {
    firebaseAppInstance = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig)
  }
  if (firebaseAuthInstance === null) {
    firebaseAuthInstance = getAuth(firebaseAppInstance)
    persistenceInitPromise = setPersistence(firebaseAuthInstance, browserLocalPersistence)
      .catch(() => setPersistence(firebaseAuthInstance!, browserSessionPersistence))
      .catch(() => setPersistence(firebaseAuthInstance!, inMemoryPersistence))
      .catch(() => undefined)
      .finally(() => {
        persistenceInitialized = true
      })
  }
  return { auth: firebaseAuthInstance }
}

function createGoogleDriveProvider(options?: {
  readonly loginHint?: string | null
  readonly forceConsent?: boolean
  readonly selectAccount?: boolean
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider()
  for (const scope of DRIVE_SCOPES) {
    provider.addScope(scope)
  }
  const params: Record<string, string> = {}
  if (options?.loginHint) {
    params.login_hint = options.loginHint
  }
  if (options?.forceConsent) {
    params.prompt = options.selectAccount ? 'consent select_account' : 'consent'
  } else if (options?.selectAccount) {
    params.prompt = 'select_account'
  }
  if (Object.keys(params).length > 0) {
    provider.setCustomParameters(params)
  }
  return provider
}

async function ensureGisScriptLoaded(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (window.google?.accounts?.oauth2?.initTokenClient !== undefined) return true
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  if (gisScriptLoadPromise !== null) return gisScriptLoadPromise

  gisScriptLoadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    )
    if (existing !== null) {
      if (window.google?.accounts?.oauth2?.initTokenClient !== undefined) {
        resolve(true)
        return
      }
      const timer = window.setTimeout(() => resolve(false), 5000)
      existing.addEventListener(
        'load',
        () => {
          window.clearTimeout(timer)
          resolve(window.google?.accounts?.oauth2?.initTokenClient !== undefined)
        },
        { once: true },
      )
      existing.addEventListener(
        'error',
        () => {
          window.clearTimeout(timer)
          resolve(false)
        },
        { once: true },
      )
      return
    }

    const script = document.createElement('script')
    script.src = GIS_SCRIPT_URL
    script.async = true
    script.defer = true
    const timer = window.setTimeout(() => {
      resolve(window.google?.accounts?.oauth2?.initTokenClient !== undefined)
    }, 5000)
    script.onload = () => {
      window.clearTimeout(timer)
      resolve(window.google?.accounts?.oauth2?.initTokenClient !== undefined)
    }
    script.onerror = () => {
      window.clearTimeout(timer)
      resolve(false)
    }
    document.head.appendChild(script)
  }).finally(() => {
    if (window.google?.accounts?.oauth2?.initTokenClient === undefined) {
      gisScriptLoadPromise = null
    }
  })

  return gisScriptLoadPromise
}

function scopeIncludesDriveFile(scopeStr: string | undefined): boolean {
  if (!scopeStr) return true
  const scopes = scopeStr.split(/\s+/)
  return (
    scopes.includes('https://www.googleapis.com/auth/drive.file') ||
    scopes.includes('https://www.googleapis.com/auth/drive')
  )
}

export async function refreshDriveTokenSilently(userSummary?: DriveAuthUserSummary | null): Promise<{
  readonly ok: boolean
  readonly token: string | null
  readonly state: DriveConnectionState
  readonly reason?: string
}> {
  const override = getDriveTestAuthOverride()
  if (override !== null) {
    if (override.onSilentRefresh) {
      const res = await override.onSilentRefresh()
      if (res.ok && res.token) {
        setInMemoryToken(res.token, override.uid ?? 'test-drive-user', res.expiresInSec)
        if (typeof window !== 'undefined') {
          window.__pxlbDriveAuthOverride = {
            ...override,
            signedIn: true,
            connectionState: 'connected',
            ...(res.expiresInSec !== undefined
              ? { tokenExpiresAt: Date.now() + res.expiresInSec * 1000 }
              : { tokenExpiresAt: Date.now() + DEFAULT_TOKEN_TTL_MS }),
          }
        }
        return { ok: true, token: res.token, state: 'connected' }
      }
      const failState = res.errorState ?? 'auth-expired'
      if (typeof window !== 'undefined') {
        window.__pxlbDriveAuthOverride = {
          ...override,
          signedIn: false,
          connectionState: failState,
          ...(res.reason !== undefined ? { reason: res.reason } : {}),
        }
      }
      return {
        ok: false,
        token: null,
        state: failState,
        ...(res.reason !== undefined ? { reason: res.reason } : {}),
      }
    }
    return override.signedIn
      ? { ok: true, token: 'test-in-memory-token', state: 'connected' }
      : {
          ok: false,
          token: null,
          state: override.connectionState ?? (override.email ? 'auth-expired' : 'not-connected'),
        }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      token: null,
      state: 'temporarily-unavailable',
      reason: 'offline',
    }
  }

  const { auth } = getDriveAuthResources()
  const activeUser = userSummary ?? summarizeFirebaseUser(auth.currentUser)
  if (activeUser === null) {
    return { ok: false, token: null, state: 'not-connected', reason: 'no_firebase_user' }
  }

  if (hasValidInMemoryDriveToken(activeUser.uid) && cachedAccessToken !== null) {
    return { ok: true, token: cachedAccessToken, state: 'connected' }
  }

  if (inFlightSilentRefreshPromise !== null) {
    return inFlightSilentRefreshPromise
  }

  const clientId = resolveOAuthClientId()
  if (!clientId) {
    return { ok: false, token: null, state: 'auth-expired', reason: 'missing_oauth_client_id' }
  }

  inFlightSilentRefreshPromise = (async () => {
    const gisLoaded = await ensureGisScriptLoaded()
    const oauth2 = typeof window !== 'undefined' ? window.google?.accounts?.oauth2 : undefined
    if (!gisLoaded || oauth2?.initTokenClient === undefined) {
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false
      return {
        ok: false,
        token: null,
        state: isOffline ? 'temporarily-unavailable' : 'auth-expired',
        reason: isOffline ? 'network_unavailable' : 'gis_unavailable',
      } as const
    }

    return new Promise<{
      readonly ok: boolean
      readonly token: string | null
      readonly state: DriveConnectionState
      readonly reason?: string
    }>((resolve) => {
      let settled = false
      const timer = window.setTimeout(() => {
        if (settled) return
        settled = true
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false
        resolve({
          ok: false,
          token: null,
          state: isOffline ? 'temporarily-unavailable' : 'auth-expired',
          reason: isOffline ? 'network_unavailable' : 'silent_timeout',
        })
      }, GIS_SILENT_TIMEOUT_MS)

      const finish = (result: {
        readonly ok: boolean
        readonly token: string | null
        readonly state: DriveConnectionState
        readonly reason?: string
      }) => {
        if (settled) return
        settled = true
        window.clearTimeout(timer)
        resolve(result)
      }

      try {
        const client = oauth2.initTokenClient({
          client_id: clientId,
          scope: DRIVE_SCOPES.join(' '),
          ...(activeUser.email ? { hint: activeUser.email } : {}),
          prompt: '',
          callback: (resp: GisTokenResponse) => {
            if (resp.error) {
              if (
                resp.error === 'consent_required' ||
                resp.error === 'access_denied' ||
                resp.error === 'admin_policy_enforced'
              ) {
                setInMemoryToken(null, null)
                finish({
                  ok: false,
                  token: null,
                  state: 'permission-required',
                  reason: resp.error,
                })
                return
              }
              setInMemoryToken(null, null)
              finish({
                ok: false,
                token: null,
                state: 'auth-expired',
                reason: resp.error,
              })
              return
            }

            if (!resp.access_token) {
              setInMemoryToken(null, null)
              finish({
                ok: false,
                token: null,
                state: 'auth-expired',
                reason: 'empty_access_token',
              })
              return
            }

            if (!scopeIncludesDriveFile(resp.scope)) {
              setInMemoryToken(null, null)
              finish({
                ok: false,
                token: null,
                state: 'permission-required',
                reason: 'insufficient_scope',
              })
              return
            }

            const expiresInSec =
              typeof resp.expires_in === 'number'
                ? resp.expires_in
                : typeof resp.expires_in === 'string'
                  ? Number(resp.expires_in)
                  : undefined
            setInMemoryToken(resp.access_token, activeUser.uid, expiresInSec)
            finish({
              ok: true,
              token: resp.access_token,
              state: 'connected',
            })
          },
          error_callback: (err: GisErrorCallbackPayload) => {
            setInMemoryToken(null, null)
            const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false
            finish({
              ok: false,
              token: null,
              state: isOffline ? 'temporarily-unavailable' : 'auth-expired',
              reason: isOffline ? 'network_unavailable' : err?.type || 'silent_error',
            })
          },
        })
        client.requestAccessToken({
          prompt: '',
          ...(activeUser.email ? { hint: activeUser.email } : {}),
        })
      } catch {
        setInMemoryToken(null, null)
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false
        finish({
          ok: false,
          token: null,
          state: isOffline ? 'temporarily-unavailable' : 'auth-expired',
          reason: isOffline ? 'network_unavailable' : 'gis_exception',
        })
      }
    })
  })().finally(() => {
    inFlightSilentRefreshPromise = null
  })

  return inFlightSilentRefreshPromise
}

export function getDriveTestAdapterOverride(): ProjectStorageAdapter | null {
  if (typeof window === 'undefined') return null
  return window.__pxlbDriveAdapterOverride ?? null
}

export function getDriveTestAuthOverride(): DriveAuthOverride | null {
  if (typeof window === 'undefined') return null
  return window.__pxlbDriveAuthOverride ?? null
}

export function initDriveAuth(
  onSnapshot?: (snapshot: DriveAuthSnapshot) => void,
): () => void {
  if (onSnapshot !== undefined) {
    authListeners.add(onSnapshot)
  }

  const override = getDriveTestAuthOverride()
  if (override !== null) {
    const expiredInTest =
      override.tokenExpiresAt !== undefined && Date.now() >= override.tokenExpiresAt
    const resolvedState: DriveConnectionState =
      override.connectionState ??
      (override.signedIn && !expiredInTest
        ? 'connected'
        : override.email || expiredInTest
          ? 'auth-expired'
          : 'not-connected')
    const userSummary: DriveAuthUserSummary | null =
      resolvedState === 'not-connected' && !override.email
        ? null
        : {
            uid: override.uid ?? 'test-drive-user',
            email: override.email ?? 'artist@example.com',
            displayName: override.displayName ?? 'Pixel Artist',
          }
    const snap: DriveAuthSnapshot = {
      state: resolvedState,
      user: userSummary,
      hasToken: resolvedState === 'connected' || resolvedState === 'syncing',
      accountSwitched: false,
      ...(override.reason !== undefined ? { reason: override.reason } : {}),
    }

    if (resolvedState === 'connected' && userSummary) {
      writeDriveSessionHint(userSummary.uid)
    }

    if ((resolvedState === 'restoring' || expiredInTest) && override.onSilentRefresh) {
      emitAuthSnapshot({
        ...snap,
        state: 'restoring',
        hasToken: false,
      })
      void refreshDriveTokenSilently(userSummary).then((res) => {
        emitAuthSnapshot({
          state: res.ok ? 'connected' : res.state,
          user: userSummary,
          hasToken: res.ok,
          accountSwitched: false,
          ...(res.reason !== undefined ? { reason: res.reason } : {}),
        })
      })
    } else {
      emitAuthSnapshot(snap)
    }

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(DRIVE_BROADCAST_CHANNEL)
        channel.onmessage = (event: MessageEvent<DriveBroadcastMessage>) => {
          const msg = event.data
          if (msg?.type === 'signed-out') {
            if (typeof window !== 'undefined' && window.__pxlbDriveAuthOverride) {
              window.__pxlbDriveAuthOverride = {
                ...window.__pxlbDriveAuthOverride,
                signedIn: false,
                connectionState: 'not-connected',
              }
            }
            emitAuthSnapshot({
              state: 'not-connected',
              user: null,
              hasToken: false,
              accountSwitched: false,
            })
          } else if (msg?.type === 'auth-updated') {
            const nextUser: DriveAuthUserSummary = {
              uid: msg.uid,
              email: msg.email,
              displayName: msg.displayName,
            }
            if (typeof window !== 'undefined' && window.__pxlbDriveAuthOverride) {
              window.__pxlbDriveAuthOverride = {
                ...window.__pxlbDriveAuthOverride,
                signedIn: true,
                uid: msg.uid,
                ...(msg.email ? { email: msg.email } : {}),
                ...(msg.displayName ? { displayName: msg.displayName } : {}),
                connectionState: 'connected',
                tokenExpiresAt: Date.now() + DEFAULT_TOKEN_TTL_MS,
              }
            }
            emitAuthSnapshot({
              state: 'connected',
              user: nextUser,
              hasToken: true,
              accountSwitched: userSummary !== null && userSummary.uid !== msg.uid,
            })
          } else if (msg?.type === 'auth-error') {
            if (typeof window !== 'undefined' && window.__pxlbDriveAuthOverride) {
              window.__pxlbDriveAuthOverride = {
                ...window.__pxlbDriveAuthOverride,
                signedIn: false,
                connectionState: msg.state,
                ...(msg.reason !== undefined ? { reason: msg.reason } : {}),
              }
            }
            emitAuthSnapshot({
              state: msg.state,
              user: userSummary,
              hasToken: false,
              accountSwitched: false,
              ...(msg.reason !== undefined ? { reason: msg.reason } : {}),
            })
          }
        }
      } catch {
        channel = null
      }
    }

    return () => {
      if (onSnapshot !== undefined) {
        authListeners.delete(onSnapshot)
      }
      channel?.close()
    }
  }

  let disposed = false
  let unsubFirebase: (() => void) | null = null
  let channel: BroadcastChannel | null = null

  try {
    const { auth } = getDriveAuthResources()
    void ensureGisScriptLoaded()
    const currentUser = summarizeFirebaseUser(auth.currentUser)
    const previousHint = readDriveSessionHint()
    if (currentUser !== null && hasValidInMemoryDriveToken(currentUser.uid)) {
      lastActiveUid = currentUser.uid
      writeDriveSessionHint(currentUser.uid)
      emitAuthSnapshot({
        state: 'connected',
        user: currentUser,
        hasToken: true,
        accountSwitched: false,
      })
    } else if (currentUser !== null) {
      lastActiveUid = currentUser.uid
      emitAuthSnapshot({
        state: 'restoring',
        user: currentUser,
        hasToken: false,
        accountSwitched: false,
      })
    } else if (previousHint !== null) {
      lastActiveUid = previousHint.uid
      emitAuthSnapshot({
        state: 'restoring',
        user: null,
        hasToken: false,
        accountSwitched: false,
      })
    }

    const handleUser = async (user: User | null) => {
      if (disposed) return
      if (user === null) {
        setInMemoryToken(null, null)
        cachedAppFolderId = null
        lastActiveUid = null
        writeDriveSessionHint(null)
        emitAuthSnapshot({
          state: 'not-connected',
          user: null,
          hasToken: false,
          accountSwitched: false,
        })
        return
      }

      const summary = summarizeFirebaseUser(user)!
      const knownPreviousUid = lastActiveUid ?? readDriveSessionHint()?.uid ?? null
      const accountSwitched = knownPreviousUid !== null && knownPreviousUid !== summary.uid
      if (accountSwitched) {
        cachedAppFolderId = null
        if (cachedTokenUid !== summary.uid) {
          setInMemoryToken(null, null)
        }
      }
      lastActiveUid = summary.uid

      if (hasValidInMemoryDriveToken(summary.uid)) {
        writeDriveSessionHint(summary.uid)
        emitAuthSnapshot({
          state: 'connected',
          user: summary,
          hasToken: true,
          accountSwitched,
        })
        return
      }

      if (isSigningIn) return

      emitAuthSnapshot({
        state: 'restoring',
        user: summary,
        hasToken: false,
        accountSwitched,
      })

      const refresh = await refreshDriveTokenSilently(summary)
      if (disposed) return
      if (hasValidInMemoryDriveToken(summary.uid)) {
        writeDriveSessionHint(summary.uid)
        emitAuthSnapshot({
          state: 'connected',
          user: summary,
          hasToken: true,
          accountSwitched,
        })
        return
      }

      if (refresh.ok && refresh.token !== null) {
        writeDriveSessionHint(summary.uid)
        emitAuthSnapshot({
          state: 'connected',
          user: summary,
          hasToken: true,
          accountSwitched,
        })
        return
      }

      emitAuthSnapshot({
        state: refresh.state,
        user: summary,
        hasToken: false,
        accountSwitched,
        ...(refresh.reason !== undefined ? { reason: refresh.reason } : {}),
      })
    }

    void (async () => {
      await persistenceInitPromise
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady()
      }
      if (disposed) return
      unsubFirebase = onAuthStateChanged(auth, (user) => {
        void handleUser(user)
      })
    })()

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(DRIVE_BROADCAST_CHANNEL)
        channel.onmessage = (event: MessageEvent<DriveBroadcastMessage>) => {
          if (disposed) return
          const msg = event.data
          if (msg?.type === 'signed-out') {
            setInMemoryToken(null, null)
            cachedAppFolderId = null
            lastActiveUid = null
            writeDriveSessionHint(null)
            emitAuthSnapshot({
              state: 'not-connected',
              user: null,
              hasToken: false,
              accountSwitched: false,
            })
          } else if (msg?.type === 'auth-updated') {
            void (async () => {
              if (typeof auth.authStateReady === 'function') {
                await auth.authStateReady()
              }
              if (disposed) return
              const current = summarizeFirebaseUser(auth.currentUser)
              if (current !== null && current.uid === msg.uid) {
                void handleUser(auth.currentUser)
              }
            })()
          } else if (msg?.type === 'auth-error') {
            setInMemoryToken(null, null)
            const current = summarizeFirebaseUser(auth.currentUser)
            emitAuthSnapshot({
              state: msg.state,
              user: current,
              hasToken: false,
              accountSwitched: false,
              ...(msg.reason !== undefined ? { reason: msg.reason } : {}),
            })
          }
        }
      } catch {
        channel = null
      }
    }
  } catch {
    setInMemoryToken(null, null)
    emitAuthSnapshot({
      state: 'not-connected',
      user: null,
      hasToken: false,
      accountSwitched: false,
    })
  }

  return () => {
    disposed = true
    if (onSnapshot !== undefined) {
      authListeners.delete(onSnapshot)
    }
    unsubFirebase?.()
    channel?.close()
  }
}

export async function googleDriveSignIn(options?: {
  readonly forceConsent?: boolean
  readonly selectAccount?: boolean
}): Promise<{
  readonly user: DriveAuthUserSummary
  readonly accessToken: string
  readonly accountSwitched: boolean
} | null> {
  const override = getDriveTestAuthOverride()
  if (override !== null) {
    const prevUid = lastActiveUid ?? (override.signedIn ? (override.uid ?? 'test-drive-user') : null)
    let resolvedUid = override.uid ?? 'test-drive-user'
    let resolvedEmail = override.email ?? 'artist@example.com'
    let resolvedDisplay = override.displayName ?? 'Pixel Artist'
    if (override.onInteractiveSignIn) {
      const custom = await override.onInteractiveSignIn(options)
      if (custom === null) return null
      if (custom.uid) resolvedUid = custom.uid
      if (custom.email) resolvedEmail = custom.email
      if (custom.displayName) resolvedDisplay = custom.displayName
    }
    const accountSwitched = prevUid !== null && prevUid !== resolvedUid
    if (accountSwitched) {
      cachedAppFolderId = null
    }
    lastActiveUid = resolvedUid
    const nextUser: DriveAuthUserSummary = {
      uid: resolvedUid,
      email: resolvedEmail,
      displayName: resolvedDisplay,
    }
    if (typeof window !== 'undefined') {
      window.__pxlbDriveAuthOverride = {
        ...override,
        signedIn: true,
        uid: resolvedUid,
        email: resolvedEmail,
        displayName: resolvedDisplay,
        connectionState: 'connected',
        tokenExpiresAt: Date.now() + DEFAULT_TOKEN_TTL_MS,
      }
    }
    emitAuthSnapshot({
      state: 'connected',
      user: nextUser,
      hasToken: true,
      accountSwitched,
    })
    broadcastAuthMessage({
      type: 'auth-updated',
      uid: resolvedUid,
      email: resolvedEmail,
      displayName: resolvedDisplay,
    })
    return {
      user: nextUser,
      accessToken: 'test-in-memory-token',
      accountSwitched,
    }
  }

  const { auth } = getDriveAuthResources()
  if (!persistenceInitialized && persistenceInitPromise !== null) {
    await persistenceInitPromise
  }
  const currentUser = auth.currentUser
  const knownPrevUid = lastActiveUid ?? readDriveSessionHint()?.uid ?? currentUser?.uid ?? null
  const forceConsent =
    options?.forceConsent ?? currentAuthState === 'permission-required'
  const selectAccount =
    options?.selectAccount ?? (currentUser === null || !forceConsent)
  const provider = createGoogleDriveProvider({
    ...(currentUser?.email && !selectAccount ? { loginHint: currentUser.email } : {}),
    forceConsent,
    selectAccount,
  })

  try {
    isSigningIn = true
    const result = await signInWithPopup(auth, provider)
    const credential = GoogleAuthProvider.credentialFromResult(result)
    const summary = summarizeFirebaseUser(result.user)!
    const accountSwitched = knownPrevUid !== null && knownPrevUid !== summary.uid
    if (accountSwitched) {
      cachedAppFolderId = null
    }
    lastActiveUid = summary.uid

    let accessToken = credential?.accessToken ?? null
    if (!accessToken) {
      const silent = await refreshDriveTokenSilently(summary)
      accessToken = silent.token
    }
    if (!accessToken) {
      throw new DriveApiError(
        'permission-required',
        'Google Drive authorization did not grant a file access token.',
      )
    }

    setInMemoryToken(accessToken, summary.uid)
    writeDriveSessionHint(summary.uid)
    emitAuthSnapshot({
      state: 'connected',
      user: summary,
      hasToken: true,
      accountSwitched,
    })
    broadcastAuthMessage({
      type: 'auth-updated',
      uid: summary.uid,
      email: summary.email,
      displayName: summary.displayName,
    })
    return {
      user: summary,
      accessToken,
      accountSwitched,
    }
  } finally {
    isSigningIn = false
  }
}

export async function googleDriveReconnect(options?: {
  readonly switchAccount?: boolean
}): Promise<{
  readonly user: DriveAuthUserSummary
  readonly accessToken: string
  readonly accountSwitched: boolean
} | null> {
  const override = getDriveTestAuthOverride()
  if (override !== null && override.onSilentRefresh && !options?.switchAccount) {
    const res = await refreshDriveTokenSilently()
    if (res.ok && res.token) {
      const user: DriveAuthUserSummary = {
        uid: override.uid ?? 'test-drive-user',
        email: override.email ?? 'artist@example.com',
        displayName: override.displayName ?? 'Pixel Artist',
      }
      emitAuthSnapshot({
        state: 'connected',
        user,
        hasToken: true,
        accountSwitched: false,
      })
      return { user, accessToken: res.token, accountSwitched: false }
    }
  }
  return googleDriveSignIn({
    forceConsent: currentAuthState === 'permission-required',
    selectAccount: Boolean(options?.switchAccount),
  })
}

export async function getDriveAccessToken(options?: {
  readonly allowSilentRefresh?: boolean
}): Promise<string | null> {
  const override = getDriveTestAuthOverride()
  if (override !== null) {
    const expired =
      override.tokenExpiresAt !== undefined && Date.now() >= override.tokenExpiresAt
    if (override.signedIn && !expired) {
      return cachedAccessToken ?? 'test-in-memory-token'
    }
    if (options?.allowSilentRefresh !== false && override.onSilentRefresh) {
      const refreshed = await refreshDriveTokenSilently()
      if (refreshed.ok && refreshed.token) return refreshed.token
    }
    return cachedAccessToken ?? null
  }

  const { auth } = getDriveAuthResources()
  const activeUser = summarizeFirebaseUser(auth.currentUser)
  if (activeUser === null) {
    setInMemoryToken(null, null)
    return null
  }

  if (hasValidInMemoryDriveToken(activeUser.uid)) {
    return cachedAccessToken
  }

  setInMemoryToken(null, null)
  if (options?.allowSilentRefresh === false) {
    return null
  }

  const refreshed = await refreshDriveTokenSilently(activeUser)
  if (refreshed.ok && refreshed.token !== null) {
    emitAuthSnapshot({
      state: 'connected',
      user: activeUser,
      hasToken: true,
      accountSwitched: false,
    })
    return refreshed.token
  }

  emitAuthSnapshot({
    state: refreshed.state,
    user: activeUser,
    hasToken: false,
    accountSwitched: false,
    ...(refreshed.reason !== undefined ? { reason: refreshed.reason } : {}),
  })
  return null
}

export async function googleDriveSignOut(): Promise<void> {
  setInMemoryToken(null, null)
  cachedAppFolderId = null
  inFlightAppFolderPromise = null
  lastActiveUid = null
  writeDriveSessionHint(null)

  const override = getDriveTestAuthOverride()
  if (override !== null && typeof window !== 'undefined') {
    window.__pxlbDriveAuthOverride = {
      ...override,
      signedIn: false,
      connectionState: 'not-connected',
    }
    emitAuthSnapshot({
      state: 'not-connected',
      user: null,
      hasToken: false,
      accountSwitched: false,
    })
    broadcastAuthMessage({ type: 'signed-out' })
    return
  }

  try {
    const { auth } = getDriveAuthResources()
    await signOut(auth)
  } catch {
    // Ignore signOut failures when Firebase auth is uninitialized.
  }
  emitAuthSnapshot({
    state: 'not-connected',
    user: null,
    hasToken: false,
    accountSwitched: false,
  })
  broadcastAuthMessage({ type: 'signed-out' })
}

export function resetDriveSyncStateForTests(): void {
  setInMemoryToken(null, null)
  cachedAppFolderId = null
  inFlightAppFolderPromise = null
  inFlightSilentRefreshPromise = null
  lastActiveUid = null
  currentAuthState = 'not-connected'
  isSigningIn = false
}

interface DriveFileMetadataResponse {
  readonly id: string
  readonly name?: string
  readonly modifiedTime?: string
  readonly version?: string
  readonly md5Checksum?: string
  readonly headRevisionId?: string
  readonly appProperties?: Readonly<Record<string, string>>
}

interface GoogleErrorPayload {
  readonly error?: {
    readonly code?: number
    readonly status?: string
    readonly message?: string
    readonly errors?: ReadonlyArray<{ readonly reason?: string; readonly message?: string }>
  }
}

async function classifyDriveHttpFailure(res: Response): Promise<DriveApiError> {
  let reason: string | undefined
  let apiStatus: string | undefined
  let apiMessage: string | undefined
  try {
    const body = (await res.json()) as GoogleErrorPayload
    reason = body.error?.errors?.[0]?.reason
    apiStatus = body.error?.status
    apiMessage = body.error?.message
  } catch {
    // Ignore unparseable error payloads cleanly.
  }

  if (res.status === 401) {
    return new DriveApiError('auth-expired', 'Google Drive authorization expired.', {
      httpStatus: 401,
      reason: reason ?? apiStatus ?? 'authError',
    })
  }

  if (res.status === 403) {
    const normalizedReason = reason ?? apiStatus ?? ''
    if (
      normalizedReason === 'insufficientPermissions' ||
      normalizedReason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' ||
      normalizedReason === 'insufficientFilePermissions'
    ) {
      return new DriveApiError(
        'permission-required',
        'Google Drive file permission is missing or was revoked.',
        { httpStatus: 403, reason: normalizedReason },
      )
    }
    if (
      normalizedReason === 'rateLimitExceeded' ||
      normalizedReason === 'userRateLimitExceeded' ||
      normalizedReason === 'quotaExceeded' ||
      normalizedReason === 'dailyLimitExceeded' ||
      normalizedReason === 'sharingRateLimitExceeded'
    ) {
      return new DriveApiError(
        'temporarily-unavailable',
        'Google Drive request rate limit reached. Try again shortly.',
        { httpStatus: 403, reason: normalizedReason },
      )
    }
    if (
      normalizedReason === 'accessNotConfigured' ||
      normalizedReason === 'API_KEY_SERVICE_BLOCKED' ||
      normalizedReason === 'PERMISSION_DENIED'
    ) {
      return new DriveApiError(
        'access-denied',
        apiMessage
          ? `Google Drive access denied (${res.status}): ${apiMessage}`
          : `Google Drive access denied (${res.status}).`,
        {
          httpStatus: 403,
          reason:
            normalizedReason === 'accessNotConfigured' ||
            normalizedReason === 'API_KEY_SERVICE_BLOCKED'
              ? 'accessNotConfigured'
              : normalizedReason,
        },
      )
    }
    return new DriveApiError(
      'access-denied',
      apiMessage
        ? `Google Drive access denied (${res.status}): ${apiMessage}`
        : `Google Drive access denied (${res.status}).`,
      { httpStatus: 403, reason: normalizedReason || 'access_denied' },
    )
  }

  if (res.status === 429 || res.status >= 500) {
    return new DriveApiError(
      'temporarily-unavailable',
      `Google Drive service temporarily unavailable (${res.status}).`,
      { httpStatus: res.status, reason: reason ?? apiStatus ?? 'service_unavailable' },
    )
  }

  return new DriveApiError(
    'temporarily-unavailable',
    `Google Drive request failed (${res.status}).`,
    { httpStatus: res.status, ...(reason ? { reason } : {}) },
  )
}

function buildDriveRevision(meta: DriveFileMetadataResponse): string {
  if (meta.headRevisionId) return meta.headRevisionId
  if (meta.version && meta.modifiedTime) return `${meta.version}:${meta.modifiedTime}`
  if (meta.version) return meta.version
  if (meta.modifiedTime) return meta.modifiedTime
  return meta.id
}

function escapeDriveQueryValue(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

function driveFilenameForProject(envelope: ProjectEnvelope): string {
  const cleanTitle =
    envelope.title
      .trim()
      .replace(/[\\/:*?"<>|]/g, '-')
      .slice(0, 64) || 'Untitled'
  return `${cleanTitle}--${envelope.projectId}.pxlb.json`
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  contentJson: string,
): { readonly contentType: string; readonly body: string } {
  const boundary = `pxlb_drive_boundary_${Date.now().toString(36)}`
  const delimiter = `\r\n--${boundary}\r\n`
  const closeDelimiter = `\r\n--${boundary}--`
  const body =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    `Content-Type: ${DRIVE_FILE_MIME}\r\n\r\n` +
    contentJson +
    closeDelimiter
  return {
    contentType: `multipart/related; boundary=${boundary}`,
    body,
  }
}

export class GoogleDriveProjectStorageAdapter implements ProjectStorageAdapter {
  readonly kind = 'google-drive' as const
  readonly capabilities = { revisions: true, watch: false, autosave: true }

  private notifyAuthStateFailure(code: DriveErrorCode, reason?: string): void {
    const override = getDriveTestAuthOverride()
    let user: DriveAuthUserSummary | null = null
    if (override !== null) {
      user = override.email
        ? {
            uid: override.uid ?? 'test-drive-user',
            email: override.email,
            displayName: override.displayName ?? 'Pixel Artist',
          }
        : null
    } else {
      try {
        const { auth } = getDriveAuthResources()
        user = summarizeFirebaseUser(auth.currentUser)
      } catch {
        user = null
      }
    }
    const targetState: DriveConnectionState =
      user === null && code === 'auth-expired' ? 'not-connected' : code
    emitAuthSnapshot({
      state: targetState,
      user,
      hasToken: false,
      accountSwitched: false,
      ...(reason !== undefined ? { reason } : {}),
    })
    if (
      targetState === 'auth-expired' ||
      targetState === 'permission-required' ||
      targetState === 'access-denied'
    ) {
      broadcastAuthMessage({
        type: 'auth-error',
        state: targetState,
        ...(reason !== undefined ? { reason } : {}),
      })
    }
  }

  private async executeDriveFetch(
    buildRequest: (token: string) => { readonly url: string; readonly init?: RequestInit },
    options?: { readonly allow404?: boolean },
  ): Promise<Response> {
    const initialToken = await getDriveAccessToken({ allowSilentRefresh: true })
    if (initialToken === null) {
      const code: DriveErrorCode =
        currentAuthState === 'permission-required'
          ? 'permission-required'
          : currentAuthState === 'access-denied'
            ? 'access-denied'
            : currentAuthState === 'temporarily-unavailable'
              ? 'temporarily-unavailable'
              : 'auth-expired'
      throw new DriveApiError(code, 'Google Drive authorization required.')
    }

    let token = initialToken
    let retriedAfterRefresh = false

    while (true) {
      const req = buildRequest(token)
      let res: Response
      try {
        res = await fetch(req.url, {
          ...req.init,
          headers: {
            ...(req.init?.headers ?? {}),
            Authorization: `Bearer ${token}`,
          },
        })
      } catch {
        throw new DriveApiError(
          'temporarily-unavailable',
          'Network error contacting Google Drive.',
        )
      }

      if (res.ok || (options?.allow404 && res.status === 404)) {
        return res
      }

      if (res.status === 401 && !retriedAfterRefresh) {
        retriedAfterRefresh = true
        setInMemoryToken(null, null)
        const refreshed = await refreshDriveTokenSilently()
        if (refreshed.ok && refreshed.token !== null) {
          token = refreshed.token
          continue
        }
        const failCode: DriveErrorCode =
          refreshed.state === 'permission-required'
            ? 'permission-required'
            : refreshed.state === 'temporarily-unavailable'
              ? 'temporarily-unavailable'
              : 'auth-expired'
        this.notifyAuthStateFailure(failCode, refreshed.reason)
        throw new DriveApiError(
          failCode,
          failCode === 'permission-required'
            ? 'Google Drive permission required.'
            : 'Google Drive session expired.',
          { httpStatus: 401, ...(refreshed.reason ? { reason: refreshed.reason } : {}) },
        )
      }

      const apiErr = await classifyDriveHttpFailure(res)
      if (apiErr.code === 'auth-expired') {
        setInMemoryToken(null, null)
        this.notifyAuthStateFailure('auth-expired', apiErr.reason)
      } else if (apiErr.code === 'permission-required') {
        setInMemoryToken(null, null)
        this.notifyAuthStateFailure('permission-required', apiErr.reason)
      } else if (apiErr.code === 'access-denied') {
        this.notifyAuthStateFailure('access-denied', apiErr.reason)
      }
      throw apiErr
    }
  }

  private async ensureAppFolder(): Promise<string> {
    if (cachedAppFolderId !== null) return cachedAppFolderId
    if (inFlightAppFolderPromise !== null) return inFlightAppFolderPromise

    inFlightAppFolderPromise = (async () => {
      if (cachedAppFolderId !== null) return cachedAppFolderId
      const q = encodeURIComponent(
        `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQueryValue(PXLB_DRIVE_FOLDER_NAME)}' and trashed=false and appProperties has { key='pxlbRoot' and value='true' }`,
      )
      const searchRes = await this.executeDriveFetch(() => ({
        url: `${DRIVE_API_BASE}?q=${q}&fields=files(id,name)&pageSize=1`,
      }))
      const parsed = (await searchRes.json()) as { files?: Array<{ id: string }> }
      const existingId = parsed.files?.[0]?.id
      if (existingId) {
        cachedAppFolderId = existingId
        return existingId
      }

      const createRes = await this.executeDriveFetch(() => ({
        url: `${DRIVE_API_BASE}?fields=id`,
        init: {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: PXLB_DRIVE_FOLDER_NAME,
            mimeType: 'application/vnd.google-apps.folder',
            appProperties: { pxlbRoot: 'true' },
          }),
        },
      }))
      const created = (await createRes.json()) as { id: string }
      cachedAppFolderId = created.id
      return created.id
    })().finally(() => {
      inFlightAppFolderPromise = null
    })

    return inFlightAppFolderPromise
  }

  private async findRemoteFileMeta(ref: ProjectRef): Promise<DriveFileMetadataResponse | null> {
    if (ref.remoteFileId) {
      const res = await this.executeDriveFetch(
        () => ({
          url: `${DRIVE_API_BASE}/${encodeURIComponent(ref.remoteFileId!)}?fields=id,name,modifiedTime,version,md5Checksum,headRevisionId,appProperties,trashed`,
        }),
        { allow404: true },
      )
      if (res.ok) {
        const meta = (await res.json()) as DriveFileMetadataResponse & { trashed?: boolean }
        if (!meta.trashed) return meta
      }
    }

    const q = encodeURIComponent(
      `trashed=false and appProperties has { key='pxlbProjectId' and value='${escapeDriveQueryValue(ref.projectId)}' }`,
    )
    const searchRes = await this.executeDriveFetch(() => ({
      url: `${DRIVE_API_BASE}?q=${q}&fields=files(id,name,modifiedTime,version,md5Checksum,headRevisionId,appProperties)&pageSize=1`,
    }))
    const body = (await searchRes.json()) as { files?: DriveFileMetadataResponse[] }
    return body.files?.[0] ?? null
  }

  async readProjectMeta(ref: ProjectRef): Promise<ProjectRef | null> {
    const meta = await this.findRemoteFileMeta(ref)
    if (meta === null) return null
    const projectId = meta.appProperties?.pxlbProjectId || ref.projectId
    return {
      projectId,
      title: meta.appProperties?.pxlbTitle ?? meta.name ?? ref.title,
      folderId:
        meta.appProperties?.pxlbFolderId !== undefined
          ? meta.appProperties.pxlbFolderId || null
          : (ref.folderId ?? null),
      remoteFileId: meta.id,
      revision: buildDriveRevision(meta),
      ...(meta.md5Checksum !== undefined ? { contentChecksum: meta.md5Checksum } : {}),
      updatedAt: meta.modifiedTime ?? ref.updatedAt,
    }
  }

  async readProject(ref: ProjectRef): Promise<StoredProject | null> {
    const meta = await this.findRemoteFileMeta(ref)
    if (meta === null) return null
    const mediaRes = await this.executeDriveFetch(
      () => ({
        url: `${DRIVE_API_BASE}/${encodeURIComponent(meta.id)}?alt=media`,
      }),
      { allow404: true },
    )
    if (mediaRes.status === 404) return null
    const json: unknown = await mediaRes.json()
    if (!isProjectEnvelope(json)) return null
    const revision = buildDriveRevision(meta)
    return {
      ref: {
        projectId: json.projectId,
        title: json.title,
        folderId: json.folderId,
        remoteFileId: meta.id,
        revision,
        ...(meta.md5Checksum !== undefined ? { contentChecksum: meta.md5Checksum } : {}),
        updatedAt: meta.modifiedTime ?? json.updatedAt,
      },
      envelope: json,
      revision,
    }
  }

  async listProjects(): Promise<ProjectRef[]> {
    const q = encodeURIComponent(
      `trashed=false and appProperties has { key='pxlbProjectKind' and value='artwork' }`,
    )
    const res = await this.executeDriveFetch(() => ({
      url: `${DRIVE_API_BASE}?q=${q}&fields=files(id,name,modifiedTime,version,md5Checksum,headRevisionId,appProperties)&orderBy=modifiedTime desc&pageSize=100`,
    }))
    const data = (await res.json()) as { files?: DriveFileMetadataResponse[] }
    return (data.files ?? [])
      .map((file): ProjectRef | null => {
        const projectId = file.appProperties?.pxlbProjectId
        if (!projectId) return null
        return {
          projectId,
          title: file.appProperties?.pxlbTitle ?? file.name ?? 'Untitled',
          folderId: file.appProperties?.pxlbFolderId || null,
          remoteFileId: file.id,
          revision: buildDriveRevision(file),
          ...(file.md5Checksum !== undefined ? { contentChecksum: file.md5Checksum } : {}),
          updatedAt: file.modifiedTime ?? new Date().toISOString(),
        }
      })
      .filter((item): item is ProjectRef => item !== null)
  }

  async writeProject(
    ref: ProjectRef,
    envelope: ProjectEnvelope,
    options: ProjectStorageWriteOptions,
  ): Promise<ProjectStorageWriteResult> {
    try {
      const existingMeta = await this.findRemoteFileMeta(ref)
      if (existingMeta !== null) {
        const remoteRevision = buildDriveRevision(existingMeta)
        const checksumMatchesBaseline =
          options.expectedRemoteChecksum !== undefined &&
          existingMeta.md5Checksum !== undefined &&
          options.expectedRemoteChecksum === existingMeta.md5Checksum

        if (
          options.expectedRevision !== undefined &&
          options.expectedRevision !== remoteRevision &&
          !checksumMatchesBaseline
        ) {
          const remoteProject = await this.readProject({
            ...ref,
            remoteFileId: existingMeta.id,
          })
          if (remoteProject !== null) {
            const remoteHash = computeProjectContentHash(remoteProject.envelope)
            const localHash = computeProjectContentHash(envelope)
            if (remoteHash === localHash) {
              return {
                status: 'written',
                ref: remoteProject.ref,
                revision: remoteProject.revision,
              }
            }
            const baselineMatchesRemote =
              !options.confirmedMutation &&
              options.expectedContentHash !== undefined &&
              remoteHash === options.expectedContentHash
            if (!baselineMatchesRemote) {
              return {
                status: 'conflict',
                ref: remoteProject.ref,
                remoteProject,
              }
            }
          }
        }
        const multipart = buildMultipartBody(
          {
            name: driveFilenameForProject(envelope),
            mimeType: DRIVE_FILE_MIME,
            appProperties: {
              pxlbProjectKind: 'artwork',
              pxlbProjectId: envelope.projectId,
              pxlbTitle: envelope.title.slice(0, 100),
              pxlbFolderId: envelope.folderId ?? '',
            },
          },
          JSON.stringify(envelope),
        )
        const patchRes = await this.executeDriveFetch(() => ({
          url: `${DRIVE_UPLOAD_BASE}/${encodeURIComponent(existingMeta.id)}?uploadType=multipart&fields=id,name,modifiedTime,version,md5Checksum,headRevisionId,appProperties`,
          init: {
            method: 'PATCH',
            headers: {
              'Content-Type': multipart.contentType,
            },
            body: multipart.body,
          },
        }))
        const updatedMeta = (await patchRes.json()) as DriveFileMetadataResponse
        const nextRevision = buildDriveRevision(updatedMeta)
        return {
          status: 'written',
          ref: {
            projectId: envelope.projectId,
            title: envelope.title,
            folderId: envelope.folderId,
            remoteFileId: updatedMeta.id,
            revision: nextRevision,
            ...(updatedMeta.md5Checksum !== undefined
              ? { contentChecksum: updatedMeta.md5Checksum }
              : {}),
            updatedAt: updatedMeta.modifiedTime ?? envelope.updatedAt,
          },
          revision: nextRevision,
        }
      }

      if (options.createIfMissing === false) {
        return { status: 'error', message: 'Remote project does not exist on Google Drive.' }
      }

      const folderId = await this.ensureAppFolder()
      const multipart = buildMultipartBody(
        {
          name: driveFilenameForProject(envelope),
          mimeType: DRIVE_FILE_MIME,
          parents: [folderId],
          appProperties: {
            pxlbProjectKind: 'artwork',
            pxlbProjectId: envelope.projectId,
            pxlbTitle: envelope.title.slice(0, 100),
            pxlbFolderId: envelope.folderId ?? '',
          },
        },
        JSON.stringify(envelope),
      )
      const createRes = await this.executeDriveFetch(() => ({
        url: `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,name,modifiedTime,version,md5Checksum,headRevisionId,appProperties`,
        init: {
          method: 'POST',
          headers: {
            'Content-Type': multipart.contentType,
          },
          body: multipart.body,
        },
      }))
      const createdMeta = (await createRes.json()) as DriveFileMetadataResponse
      const revision = buildDriveRevision(createdMeta)
      return {
        status: 'written',
        ref: {
          projectId: envelope.projectId,
          title: envelope.title,
          folderId: envelope.folderId,
          remoteFileId: createdMeta.id,
          revision,
          ...(createdMeta.md5Checksum !== undefined
            ? { contentChecksum: createdMeta.md5Checksum }
            : {}),
          updatedAt: createdMeta.modifiedTime ?? envelope.updatedAt,
        },
        revision,
      }
    } catch (err) {
      if (err instanceof DriveApiError) {
        if (err.code === 'auth-expired' || err.code === 'permission-required') {
          return {
            status: 'auth-required',
            reason: err.message,
            errorCode: err.code,
          }
        }
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false
        return {
          status: 'error',
          message: err.message,
          offline,
          errorCode: err.code,
        }
      }
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Google Drive sync error',
        offline,
        errorCode: 'temporarily-unavailable',
      }
    }
  }

  async deleteProject(
    ref: ProjectRef,
    options?: ProjectDeleteOptions,
  ): Promise<ProjectDeleteResult> {
    if (!options?.confirmedMutation) {
      return { deleted: false, error: 'Explicit user confirmation required.' }
    }
    try {
      const meta = await this.findRemoteFileMeta(ref)
      if (meta === null) return { deleted: true }
      await this.executeDriveFetch(
        () => ({
          url: `${DRIVE_API_BASE}/${encodeURIComponent(meta.id)}`,
          init: { method: 'DELETE' },
        }),
        { allow404: true },
      )
      return { deleted: true }
    } catch (err) {
      if (err instanceof DriveApiError) {
        if (err.code === 'auth-expired' || err.code === 'permission-required') {
          return {
            deleted: false,
            authRequired: true,
            error: err.message,
            errorCode: err.code,
          }
        }
        return {
          deleted: false,
          error: err.message,
          errorCode: err.code,
        }
      }
      return {
        deleted: false,
        error: err instanceof Error ? err.message : 'Google Drive delete failed',
        errorCode: 'temporarily-unavailable',
      }
    }
  }
}
