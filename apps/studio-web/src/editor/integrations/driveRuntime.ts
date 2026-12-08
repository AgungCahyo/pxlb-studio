import type {
  DriveConnectionState,
  DriveErrorCode,
  ProjectStorageAdapter,
} from '../storage/storageContracts'

export const DRIVE_SESSION_HINT_KEY = 'pxlb.studio.driveSession.v1'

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

interface DriveSessionHint {
  readonly uid: string
  readonly connectedAt: string
}

declare global {
  interface Window {
    __pxlbDriveAdapterOverride?: ProjectStorageAdapter | null
    __pxlbDriveAuthOverride?: DriveAuthOverride | null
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

export function readDriveSessionHint(): DriveSessionHint | null {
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

export function writeDriveSessionHint(uid: string | null): void {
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

export function getDriveTestAdapterOverride(): ProjectStorageAdapter | null {
  if (typeof window === 'undefined') return null
  return window.__pxlbDriveAdapterOverride ?? null
}

export function getDriveTestAuthOverride(): DriveAuthOverride | null {
  if (typeof window === 'undefined') return null
  return window.__pxlbDriveAuthOverride ?? null
}

export interface FirebaseDriveConfig {
  readonly apiKey: string
  readonly authDomain: string
  readonly projectId: string
  readonly storageBucket: string
  readonly messagingSenderId: string
  readonly appId: string
}

export interface ResolvedDriveFirebaseConfig extends FirebaseDriveConfig {
  readonly source: 'env' | 'fallback'
}

export function resolveDriveFirebaseConfig(
  env: Readonly<Record<string, string | boolean | undefined>>,
  fallback: FirebaseDriveConfig,
): ResolvedDriveFirebaseConfig {
  const apiKey = typeof env.VITE_FIREBASE_API_KEY === 'string' ? env.VITE_FIREBASE_API_KEY.trim() : ''
  const authDomain =
    typeof env.VITE_FIREBASE_AUTH_DOMAIN === 'string' ? env.VITE_FIREBASE_AUTH_DOMAIN.trim() : ''
  const projectId =
    typeof env.VITE_FIREBASE_PROJECT_ID === 'string' ? env.VITE_FIREBASE_PROJECT_ID.trim() : ''
  const appId = typeof env.VITE_FIREBASE_APP_ID === 'string' ? env.VITE_FIREBASE_APP_ID.trim() : ''
  const storageBucket =
    typeof env.VITE_FIREBASE_STORAGE_BUCKET === 'string'
      ? env.VITE_FIREBASE_STORAGE_BUCKET.trim()
      : ''
  const messagingSenderId =
    typeof env.VITE_FIREBASE_MESSAGING_SENDER_ID === 'string'
      ? env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim()
      : ''

  if (apiKey && authDomain && projectId && appId) {
    return {
      source: 'env',
      apiKey,
      authDomain,
      projectId,
      storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
      messagingSenderId,
      appId,
    }
  }

  return {
    source: 'fallback',
    apiKey: fallback.apiKey,
    authDomain: fallback.authDomain,
    projectId: fallback.projectId,
    storageBucket: fallback.storageBucket,
    messagingSenderId: fallback.messagingSenderId,
    appId: fallback.appId,
  }
}

export interface ClassifiedDriveSignInError {
  readonly kind:
    | 'cancelled'
    | 'popup-blocked'
    | 'unauthorized-domain'
    | 'auth-config'
    | 'network'
    | 'permission-required'
    | 'access-denied'
    | 'unknown'
  readonly reason: string
  readonly domain?: string
  readonly detail?: string
}

export function classifyDriveSignInError(
  err: unknown,
  hostname?: string,
): ClassifiedDriveSignInError {
  if (err instanceof DriveApiError) {
    if (err.code === 'permission-required') {
      return {
        kind: 'permission-required',
        reason: err.reason ?? 'permission_required',
        detail: err.message,
      }
    }
    if (err.code === 'access-denied') {
      return {
        kind: 'access-denied',
        reason: err.reason ?? 'access_denied',
        detail: err.message,
      }
    }
    if (err.code === 'temporarily-unavailable') {
      return {
        kind: 'network',
        reason: err.reason ?? 'network_error',
        detail: err.message,
      }
    }
    return {
      kind: 'unknown',
      reason: err.reason ?? 'auth_expired',
      detail: err.message,
    }
  }

  const firebaseCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : ''
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : ''

  if (
    firebaseCode === 'auth/popup-closed-by-user' ||
    firebaseCode === 'auth/cancelled-popup-request' ||
    firebaseCode === 'auth/user-cancelled'
  ) {
    return {
      kind: 'cancelled',
      reason: 'popup_cancelled',
    }
  }

  if (firebaseCode === 'auth/popup-blocked') {
    return {
      kind: 'popup-blocked',
      reason: 'popup_blocked',
    }
  }

  if (firebaseCode === 'auth/unauthorized-domain') {
    const resolvedHost =
      hostname?.trim() ||
      (typeof window !== 'undefined' ? window.location.hostname : '') ||
      'unknown'
    return {
      kind: 'unauthorized-domain',
      reason: `unauthorized_domain:${resolvedHost}`,
      domain: resolvedHost,
    }
  }

  if (
    firebaseCode === 'auth/operation-not-allowed' ||
    firebaseCode === 'auth/invalid-api-key' ||
    firebaseCode === 'auth/app-not-authorized' ||
    firebaseCode === 'auth/unauthorized-continue-uri'
  ) {
    return {
      kind: 'auth-config',
      reason: 'auth_config_error',
      detail: firebaseCode,
    }
  }

  if (firebaseCode === 'auth/network-request-failed') {
    return {
      kind: 'network',
      reason: 'network_error',
      detail: firebaseCode,
    }
  }

  const detail = firebaseCode || rawMessage.slice(0, 120) || 'unknown'
  return {
    kind: 'unknown',
    reason: `sign_in_error:${detail}`,
    detail,
  }
}

export type ParsedDriveConnectionReason =
  | { readonly kind: 'none' }
  | { readonly kind: 'popup-blocked' }
  | { readonly kind: 'popup-cancelled' }
  | { readonly kind: 'api-disabled' }
  | { readonly kind: 'auth-config' }
  | { readonly kind: 'network' }
  | { readonly kind: 'unauthorized-domain'; readonly domain: string }
  | { readonly kind: 'sign-in-error'; readonly detail: string }

export function parseDriveConnectionReason(
  reason: string | null | undefined,
): ParsedDriveConnectionReason {
  if (!reason) return { kind: 'none' }
  if (reason === 'popup_blocked') return { kind: 'popup-blocked' }
  if (reason === 'popup_cancelled') return { kind: 'popup-cancelled' }
  if (reason === 'accessNotConfigured' || reason === 'apiDisabled') {
    return { kind: 'api-disabled' }
  }
  if (reason === 'auth_config_error') return { kind: 'auth-config' }
  if (reason === 'network_error' || reason === 'offline') return { kind: 'network' }
  if (reason.startsWith('unauthorized_domain:')) {
    return {
      kind: 'unauthorized-domain',
      domain: reason.slice('unauthorized_domain:'.length) || 'unknown',
    }
  }
  if (reason.startsWith('sign_in_error:')) {
    return {
      kind: 'sign-in-error',
      detail: reason.slice('sign_in_error:'.length) || 'unknown',
    }
  }
  if (reason === 'missing_access_token') {
    return { kind: 'sign-in-error', detail: 'missing_access_token' }
  }
  return { kind: 'none' }
}


