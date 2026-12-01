import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import firebaseConfig from '../../../../../firebase-applet-config.json'
import { isProjectEnvelope } from '../storage/projectSyncService'
import type {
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

export interface DriveAuthUserSummary {
  readonly uid: string
  readonly email: string | null
  readonly displayName: string | null
}

export interface DriveAuthOverride {
  readonly signedIn: boolean
  readonly email?: string
  readonly displayName?: string
}

declare global {
  interface Window {
    __pxlbDriveAdapterOverride?: ProjectStorageAdapter | null
    __pxlbDriveAuthOverride?: DriveAuthOverride | null
  }
}

let firebaseAppInstance: FirebaseApp | null = null
let firebaseAuthInstance: Auth | null = null
let googleProviderInstance: GoogleAuthProvider | null = null

// Strict workspace-integration security requirement: access token is cached ONLY in memory.
let cachedAccessToken: string | null = null
let isSigningIn = false
let cachedAppFolderId: string | null = null

const resolvedFirebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined) || firebaseConfig.apiKey,
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) || firebaseConfig.authDomain,
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) || firebaseConfig.projectId,
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) || firebaseConfig.storageBucket,
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) || firebaseConfig.messagingSenderId,
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined) || firebaseConfig.appId,
}

function getDriveAuthResources(): { readonly auth: Auth; readonly provider: GoogleAuthProvider } {
  if (firebaseAppInstance === null) {
    firebaseAppInstance = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig)
  }
  if (firebaseAuthInstance === null) {
    firebaseAuthInstance = getAuth(firebaseAppInstance)
  }
  if (googleProviderInstance === null) {
    googleProviderInstance = new GoogleAuthProvider()
    for (const scope of DRIVE_SCOPES) {
      googleProviderInstance.addScope(scope)
    }
  }
  return { auth: firebaseAuthInstance, provider: googleProviderInstance }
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
  onAuthSuccess?: (user: DriveAuthUserSummary, token: string) => void,
  onAuthFailure?: () => void,
): () => void {
  const override = getDriveTestAuthOverride()
  if (override !== null) {
    if (override.signedIn) {
      onAuthSuccess?.(
        {
          uid: 'test-drive-user',
          email: override.email ?? 'artist@example.com',
          displayName: override.displayName ?? 'Pixel Artist',
        },
        'test-in-memory-token',
      )
    } else {
      onAuthFailure?.()
    }
    return () => undefined
  }

  try {
    const { auth } = getDriveAuthResources()
    return onAuthStateChanged(auth, (user: User | null) => {
      if (user !== null) {
        if (cachedAccessToken !== null) {
          onAuthSuccess?.(
            {
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
            },
            cachedAccessToken,
          )
        } else if (!isSigningIn) {
          cachedAccessToken = null
          onAuthFailure?.()
        }
      } else {
        cachedAccessToken = null
        cachedAppFolderId = null
        onAuthFailure?.()
      }
    })
  } catch {
    cachedAccessToken = null
    onAuthFailure?.()
    return () => undefined
  }
}

export async function googleDriveSignIn(): Promise<{
  readonly user: DriveAuthUserSummary
  readonly accessToken: string
} | null> {
  const override = getDriveTestAuthOverride()
  if (override !== null) {
    if (typeof window !== 'undefined') {
      window.__pxlbDriveAuthOverride = {
        signedIn: true,
        email: override.email ?? 'artist@example.com',
        displayName: override.displayName ?? 'Pixel Artist',
      }
    }
    return {
      user: {
        uid: 'test-drive-user',
        email: override.email ?? 'artist@example.com',
        displayName: override.displayName ?? 'Pixel Artist',
      },
      accessToken: 'test-in-memory-token',
    }
  }

  const { auth, provider } = getDriveAuthResources()
  try {
    isSigningIn = true
    const result = await signInWithPopup(auth, provider)
    const credential = GoogleAuthProvider.credentialFromResult(result)
    if (!credential?.accessToken) {
      throw new Error('Google Drive authorization did not return an access token.')
    }
    cachedAccessToken = credential.accessToken
    cachedAppFolderId = null
    return {
      user: {
        uid: result.user.uid,
        email: result.user.email,
        displayName: result.user.displayName,
      },
      accessToken: cachedAccessToken,
    }
  } finally {
    isSigningIn = false
  }
}

export async function getDriveAccessToken(): Promise<string | null> {
  const override = getDriveTestAuthOverride()
  if (override !== null) {
    return override.signedIn ? 'test-in-memory-token' : null
  }
  return cachedAccessToken
}

export async function googleDriveSignOut(): Promise<void> {
  cachedAccessToken = null
  cachedAppFolderId = null
  const override = getDriveTestAuthOverride()
  if (override !== null && typeof window !== 'undefined') {
    window.__pxlbDriveAuthOverride = { ...override, signedIn: false }
    return
  }
  try {
    const { auth } = getDriveAuthResources()
    await signOut(auth)
  } catch {
    // Ignore signOut failures when Firebase auth is uninitialized.
  }
}

interface DriveFileMetadataResponse {
  readonly id: string
  readonly name?: string
  readonly modifiedTime?: string
  readonly version?: string
  readonly appProperties?: Readonly<Record<string, string>>
}

function buildDriveRevision(meta: DriveFileMetadataResponse): string {
  if (meta.version && meta.modifiedTime) return `${meta.version}:${meta.modifiedTime}`
  if (meta.version) return meta.version
  if (meta.modifiedTime) return meta.modifiedTime
  return meta.id
}

function escapeDriveQueryValue(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

function driveFilenameForProject(envelope: ProjectEnvelope): string {
  const cleanTitle = envelope.title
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

  private async getTokenOrFail(): Promise<string | null> {
    return getDriveAccessToken()
  }

  private async ensureAppFolder(token: string): Promise<string> {
    if (cachedAppFolderId !== null) return cachedAppFolderId
    const q = encodeURIComponent(
      `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQueryValue(PXLB_DRIVE_FOLDER_NAME)}' and trashed=false and appProperties has { key='pxlbRoot' and value='true' }`,
    )
    const searchRes = await fetch(
      `${DRIVE_API_BASE}?q=${q}&fields=files(id,name)&pageSize=1`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    )
    if (searchRes.status === 401) {
      cachedAccessToken = null
      throw new Error('AUTH_REQUIRED')
    }
    if (searchRes.ok) {
      const parsed = (await searchRes.json()) as { files?: Array<{ id: string }> }
      const existingId = parsed.files?.[0]?.id
      if (existingId) {
        cachedAppFolderId = existingId
        return existingId
      }
    }

    const createRes = await fetch(`${DRIVE_API_BASE}?fields=id`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: PXLB_DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
        appProperties: { pxlbRoot: 'true' },
      }),
    })
    if (createRes.status === 401) {
      cachedAccessToken = null
      throw new Error('AUTH_REQUIRED')
    }
    if (!createRes.ok) {
      throw new Error(`Could not create Google Drive folder (${createRes.status})`)
    }
    const created = (await createRes.json()) as { id: string }
    cachedAppFolderId = created.id
    return created.id
  }

  private async findRemoteFileMeta(
    token: string,
    ref: ProjectRef,
  ): Promise<DriveFileMetadataResponse | null> {
    if (ref.remoteFileId) {
      const res = await fetch(
        `${DRIVE_API_BASE}/${encodeURIComponent(ref.remoteFileId)}?fields=id,name,modifiedTime,version,appProperties,trashed`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      if (res.status === 401) {
        cachedAccessToken = null
        throw new Error('AUTH_REQUIRED')
      }
      if (res.ok) {
        const meta = (await res.json()) as DriveFileMetadataResponse & { trashed?: boolean }
        if (!meta.trashed) return meta
      }
    }

    const q = encodeURIComponent(
      `trashed=false and appProperties has { key='pxlbProjectId' and value='${escapeDriveQueryValue(ref.projectId)}' }`,
    )
    const searchRes = await fetch(
      `${DRIVE_API_BASE}?q=${q}&fields=files(id,name,modifiedTime,version,appProperties)&pageSize=1`,
      { headers: { Authorization: `Bearer ${token}` } },
    )
    if (searchRes.status === 401) {
      cachedAccessToken = null
      throw new Error('AUTH_REQUIRED')
    }
    if (!searchRes.ok) return null
    const body = (await searchRes.json()) as { files?: DriveFileMetadataResponse[] }
    return body.files?.[0] ?? null
  }

  async readProject(ref: ProjectRef): Promise<StoredProject | null> {
    const token = await this.getTokenOrFail()
    if (token === null) return null
    try {
      const meta = await this.findRemoteFileMeta(token, ref)
      if (meta === null) return null
      const mediaRes = await fetch(
        `${DRIVE_API_BASE}/${encodeURIComponent(meta.id)}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      if (mediaRes.status === 401) {
        cachedAccessToken = null
        return null
      }
      if (!mediaRes.ok) return null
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
          updatedAt: meta.modifiedTime ?? json.updatedAt,
        },
        envelope: json,
        revision,
      }
    } catch {
      return null
    }
  }

  async listProjects(): Promise<ProjectRef[]> {
    const token = await this.getTokenOrFail()
    if (token === null) return []
    try {
      const q = encodeURIComponent(
        `trashed=false and appProperties has { key='pxlbProjectKind' and value='artwork' }`,
      )
      const res = await fetch(
        `${DRIVE_API_BASE}?q=${q}&fields=files(id,name,modifiedTime,version,appProperties)&orderBy=modifiedTime desc&pageSize=100`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      if (res.status === 401) {
        cachedAccessToken = null
        return []
      }
      if (!res.ok) return []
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
            updatedAt: file.modifiedTime ?? new Date().toISOString(),
          }
        })
        .filter((item): item is ProjectRef => item !== null)
    } catch {
      return []
    }
  }

  async writeProject(
    ref: ProjectRef,
    envelope: ProjectEnvelope,
    options: ProjectStorageWriteOptions,
  ): Promise<ProjectStorageWriteResult> {
    const token = await this.getTokenOrFail()
    if (token === null) {
      return { status: 'auth-required', reason: 'Sign in with Google to sync with Google Drive.' }
    }
    try {
      const existingMeta = await this.findRemoteFileMeta(token, ref)
      if (existingMeta !== null) {
        const remoteRevision = buildDriveRevision(existingMeta)
        if (
          options.expectedRevision !== undefined &&
          options.expectedRevision !== remoteRevision
        ) {
          const remoteProject = await this.readProject({
            ...ref,
            remoteFileId: existingMeta.id,
          })
          if (remoteProject !== null) {
            return {
              status: 'conflict',
              ref: remoteProject.ref,
              remoteProject,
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
        const patchRes = await fetch(
          `${DRIVE_UPLOAD_BASE}/${encodeURIComponent(existingMeta.id)}?uploadType=multipart&fields=id,name,modifiedTime,version,appProperties`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': multipart.contentType,
            },
            body: multipart.body,
          },
        )
        if (patchRes.status === 401) {
          cachedAccessToken = null
          return { status: 'auth-required', reason: 'Google Drive session expired.' }
        }
        if (!patchRes.ok) {
          return {
            status: 'error',
            message: `Google Drive update failed (${patchRes.status})`,
          }
        }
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
            updatedAt: updatedMeta.modifiedTime ?? envelope.updatedAt,
          },
          revision: nextRevision,
        }
      }

      if (options.createIfMissing === false) {
        return { status: 'error', message: 'Remote project does not exist on Google Drive.' }
      }

      const folderId = await this.ensureAppFolder(token)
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
      const createRes = await fetch(
        `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,name,modifiedTime,version,appProperties`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': multipart.contentType,
          },
          body: multipart.body,
        },
      )
      if (createRes.status === 401) {
        cachedAccessToken = null
        return { status: 'auth-required', reason: 'Google Drive session expired.' }
      }
      if (!createRes.ok) {
        return {
          status: 'error',
          message: `Google Drive upload failed (${createRes.status})`,
        }
      }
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
          updatedAt: createdMeta.modifiedTime ?? envelope.updatedAt,
        },
        revision,
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        return { status: 'auth-required', reason: 'Google Drive authorization required.' }
      }
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Google Drive sync error',
        offline,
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
    const token = await this.getTokenOrFail()
    if (token === null) {
      return { deleted: false, authRequired: true, error: 'Google Drive sign-in required.' }
    }
    try {
      const meta = await this.findRemoteFileMeta(token, ref)
      if (meta === null) return { deleted: true }
      const delRes = await fetch(`${DRIVE_API_BASE}/${encodeURIComponent(meta.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (delRes.status === 401) {
        cachedAccessToken = null
        return { deleted: false, authRequired: true, error: 'Google Drive session expired.' }
      }
      if (!delRes.ok && delRes.status !== 404) {
        return { deleted: false, error: `Google Drive delete failed (${delRes.status})` }
      }
      return { deleted: true }
    } catch (err) {
      return {
        deleted: false,
        error: err instanceof Error ? err.message : 'Google Drive delete failed',
      }
    }
  }
}
