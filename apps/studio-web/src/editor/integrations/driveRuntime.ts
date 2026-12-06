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
