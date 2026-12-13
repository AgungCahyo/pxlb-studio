import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import {
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import firebaseConfig from '../../../../../firebase-applet-config.json'
import { resolveDriveFirebaseConfig } from '../integrations/driveRuntime'
import {
  buildFeedbackPayloadBundle,
  validateFeedbackDraft,
  type FeedbackDraftInput,
  type ProcessedFeedbackAttachment,
} from './feedbackSchema'

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  readonly error: string
  readonly operationType: OperationType
  readonly path: string | null
  readonly authInfo: {
    readonly userId?: string | null
    readonly email?: string | null
    readonly emailVerified?: boolean | null
    readonly isAnonymous?: boolean | null
    readonly tenantId?: string | null
    readonly providerInfo?: readonly {
      readonly providerId?: string | null
      readonly email?: string | null
    }[]
  }
}

export interface SubmitFeedbackResult {
  readonly feedbackId: string
  readonly attachmentCount: number
  readonly submittedAtIso: string
}

export type FeedbackSubmitErrorKind =
  | 'validation'
  | 'permission-denied'
  | 'offline'
  | 'quota'
  | 'unknown'

let cachedApp: FirebaseApp | null = null
let cachedAuth: Auth | null = null
let cachedDb: Firestore | null = null
let connectionProbePromise: Promise<void> | null = null

function getOrInitFirebaseServices(): {
  readonly app: FirebaseApp
  readonly auth: Auth
  readonly db: Firestore
} {
  if (!cachedApp) {
    const resolved = resolveDriveFirebaseConfig(
      import.meta.env as Readonly<Record<string, string | boolean | undefined>>,
      firebaseConfig,
    )
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(resolved)
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp)
  }
  if (!cachedDb) {
    // Pass named Firestore database ID explicitly — never rely on (default).
    cachedDb = firebaseConfig.firestoreDatabaseId
      ? getFirestore(cachedApp, firebaseConfig.firestoreDatabaseId)
      : getFirestore(cachedApp)
  }
  return { app: cachedApp, auth: cachedAuth, db: cachedDb }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  let auth: Auth | null = null
  try {
    auth = getOrInitFirebaseServices().auth
  } catch {
    auth = null
  }
  const currentUser = auth?.currentUser ?? null
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo))
  throw new Error(JSON.stringify(errInfo))
}

/**
 * Startup connection probe executed once when feedback surface mounts.
 */
export function testFeedbackFirestoreConnection(): Promise<void> {
  if (connectionProbePromise) return connectionProbePromise
  connectionProbePromise = (async () => {
    try {
      const { db } = getOrInitFirebaseServices()
      await getDocFromServer(doc(db, 'test', 'connection'))
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
        console.error('Please check your Firebase configuration (client appears offline).')
      }
    }
  })()
  return connectionProbePromise
}

export function classifyFeedbackSubmissionError(error: unknown): {
  readonly kind: FeedbackSubmitErrorKind
  readonly rawMessage: string
} {
  const rawMessage = error instanceof Error ? error.message : String(error)
  let detailMessage = rawMessage
  try {
    const parsed = JSON.parse(rawMessage) as Partial<FirestoreErrorInfo>
    if (typeof parsed.error === 'string' && parsed.error.length > 0) {
      detailMessage = parsed.error
    }
  } catch {
    // Plain Error message
  }

  const lower = detailMessage.toLowerCase()
  if (lower.includes('validation_failed')) {
    return { kind: 'validation', rawMessage: detailMessage }
  }
  if (
    lower.includes('permission-denied') ||
    lower.includes('permission_denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return { kind: 'permission-denied', rawMessage: detailMessage }
  }
  if (lower.includes('quota exceeded')) {
    return { kind: 'quota', rawMessage: detailMessage }
  }
  if (
    lower.includes('offline') ||
    lower.includes('network') ||
    lower.includes('unavailable') ||
    lower.includes('failed to fetch')
  ) {
    return { kind: 'offline', rawMessage: detailMessage }
  }
  return { kind: 'unknown', rawMessage: detailMessage }
}

export async function submitPreviewFeedback(
  draft: FeedbackDraftInput,
  attachments: readonly ProcessedFeedbackAttachment[],
): Promise<SubmitFeedbackResult> {
  const issues = validateFeedbackDraft(draft, attachments)
  if (issues.length > 0) {
    throw new Error(`validation_failed:${issues[0]!.field}:${issues[0]!.code}`)
  }

  const bundle = buildFeedbackPayloadBundle(draft, attachments)
  const feedbackPath = `feedback/${bundle.feedback.feedbackId}`
  const { db } = getOrInitFirebaseServices()

  try {
    const batch = writeBatch(db)
    const feedbackRef = doc(db, 'feedback', bundle.feedback.feedbackId)
    batch.set(feedbackRef, {
      ...bundle.feedback,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

    for (const att of bundle.attachments) {
      const attRef = doc(db, 'feedback', bundle.feedback.feedbackId, 'attachments', att.attachmentId)
      batch.set(attRef, {
        ...att,
        createdAt: serverTimestamp(),
      })
    }

    await batch.commit()

    return {
      feedbackId: bundle.feedback.feedbackId,
      attachmentCount: bundle.attachments.length,
      submittedAtIso: new Date().toISOString(),
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, feedbackPath)
  }
}

export function buildLocalFeedbackExportJson(
  draft: FeedbackDraftInput,
  attachments: readonly ProcessedFeedbackAttachment[],
): string {
  const bundle = buildFeedbackPayloadBundle(draft, attachments)
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      feedback: bundle.feedback,
      attachments: bundle.attachments.map((att) => ({
        attachmentId: att.attachmentId,
        fileName: att.fileName,
        mimeType: att.mimeType,
        byteSize: att.byteSize,
        width: att.width,
        height: att.height,
      })),
    },
    null,
    2,
  )
}
