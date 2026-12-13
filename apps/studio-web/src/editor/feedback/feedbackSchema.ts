export const FEEDBACK_CATEGORIES = ['bug', 'feature', 'ux-ui', 'workflow', 'suggestion'] as const
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]

export const FEEDBACK_AREAS = [
  'general',
  '2d-canvas',
  'timeline-animation',
  'tilemap-tileset',
  '3d-volumetric',
  'export-interop',
  'drive-sync',
  'community',
  'mobile-ui',
] as const
export type FeedbackArea = (typeof FEEDBACK_AREAS)[number]

export const FEEDBACK_ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'application/json',
] as const
export type FeedbackAttachmentMimeType = (typeof FEEDBACK_ALLOWED_MIME_TYPES)[number]

/**
 * Verbatim schema limits synchronized with `/firebase-blueprint.json` and `/firestore.rules`.
 */
export const FEEDBACK_LIMITS = {
  idMinLength: 8,
  idMaxLength: 64,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  categoryMaxLength: 24,
  statusMaxLength: 24,
  titleMinLength: 3,
  titleMaxLength: 140,
  descriptionMinLength: 10,
  descriptionMaxLength: 4000,
  areaMaxLength: 80,
  reproStepsMaxLength: 2000,
  expectedBehaviorMaxLength: 1000,
  actualBehaviorMaxLength: 1000,
  contactMaxLength: 160,
  viewportMaxLength: 64,
  localeMaxLength: 32,
  themeMaxLength: 64,
  userAgentSummaryMaxLength: 160,
  appSurfaceMaxLength: 64,
  previewVersionMaxLength: 40,
  sourceRouteMaxLength: 64,
  maxAttachments: 2,
  fileNameMinLength: 1,
  fileNameMaxLength: 140,
  attachmentMimeMaxLength: 48,
  attachmentByteSizeMin: 1,
  attachmentByteSizeMax: 400_000,
  attachmentImageMaxDimension: 4096,
  attachmentDataUrlMinLength: 26,
  attachmentDataUrlMaxLength: 420_000,
  maxRawInputFileBytes: 8 * 1024 * 1024,
} as const

export interface FeedbackEnvironmentSummary {
  readonly viewport: string
  readonly locale: string
  readonly theme: string
  readonly userAgentSummary: string
  readonly appSurface: string
}

export interface FeedbackDraftInput {
  readonly category: FeedbackCategory
  readonly title: string
  readonly description: string
  readonly area: FeedbackArea | string
  readonly reproSteps?: string
  readonly expectedBehavior?: string
  readonly actualBehavior?: string
  readonly contact?: string
  readonly includeEnvironment: boolean
  readonly environment: FeedbackEnvironmentSummary
  readonly previewVersion?: string
  readonly sourceRoute?: string
}

export interface ProcessedFeedbackAttachment {
  readonly attachmentId: string
  readonly fileName: string
  readonly mimeType: FeedbackAttachmentMimeType
  readonly byteSize: number
  readonly width: number
  readonly height: number
  readonly dataUrl: string
  readonly compressed: boolean
}

export interface FeedbackValidationIssue {
  readonly field: 'title' | 'description' | 'category' | 'contact' | 'attachments' | 'reproSteps'
  readonly code:
    | 'required'
    | 'too_short'
    | 'too_long'
    | 'invalid_category'
    | 'too_many_attachments'
    | 'invalid_attachment'
}

export interface SerializedFeedbackDocument {
  readonly feedbackId: string
  readonly category: FeedbackCategory
  readonly status: 'new'
  readonly title: string
  readonly description: string
  readonly area: string
  readonly reproSteps: string
  readonly expectedBehavior: string
  readonly actualBehavior: string
  readonly contact: string
  readonly includeEnvironment: boolean
  readonly environment: FeedbackEnvironmentSummary
  readonly attachmentCount: number
  readonly previewVersion: string
  readonly sourceRoute: string
}

export interface SerializedAttachmentDocument {
  readonly attachmentId: string
  readonly feedbackId: string
  readonly fileName: string
  readonly mimeType: FeedbackAttachmentMimeType
  readonly byteSize: number
  readonly width: number
  readonly height: number
  readonly dataUrl: string
}

function clampString(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen)
}

export function createSafeDocumentId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'fb'
  const randomPart =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 20)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
  const candidate = `${cleanPrefix}_${randomPart}`.slice(0, FEEDBACK_LIMITS.idMaxLength)
  if (candidate.length >= FEEDBACK_LIMITS.idMinLength && FEEDBACK_LIMITS.idPattern.test(candidate)) {
    return candidate
  }
  return `${cleanPrefix}_${Date.now().toString(36)}0000`.slice(0, 24)
}

export function sanitizeFileName(rawName: string): string {
  const stripped = rawName
    .trim()
    .replace(/[\r\n\t/\\]/g, '_')
    .replace(/\s+/g, ' ')
  return (stripped || 'attachment.png').slice(0, FEEDBACK_LIMITS.fileNameMaxLength)
}

export function isAllowedFeedbackCategory(value: string): value is FeedbackCategory {
  return (FEEDBACK_CATEGORIES as readonly string[]).includes(value)
}

export function isAllowedAttachmentMime(value: string): value is FeedbackAttachmentMimeType {
  return (FEEDBACK_ALLOWED_MIME_TYPES as readonly string[]).includes(value)
}

export function isValidFeedbackDataUrl(dataUrl: string, mimeType: string): boolean {
  if (
    dataUrl.length < FEEDBACK_LIMITS.attachmentDataUrlMinLength ||
    dataUrl.length > FEEDBACK_LIMITS.attachmentDataUrlMaxLength
  ) {
    return false
  }
  const expectedPrefix = `data:${mimeType};base64,`
  return dataUrl.startsWith(expectedPrefix) && dataUrl.length >= expectedPrefix.length + 4
}

export function validateFeedbackDraft(
  draft: FeedbackDraftInput,
  attachments: readonly ProcessedFeedbackAttachment[],
): readonly FeedbackValidationIssue[] {
  const issues: FeedbackValidationIssue[] = []
  const title = clampString(draft.title, FEEDBACK_LIMITS.titleMaxLength + 10)
  const description = clampString(draft.description, FEEDBACK_LIMITS.descriptionMaxLength + 10)
  const contact = (draft.contact ?? '').trim()
  const reproSteps = (draft.reproSteps ?? '').trim()

  if (!isAllowedFeedbackCategory(draft.category)) {
    issues.push({ field: 'category', code: 'invalid_category' })
  }
  if (!title) {
    issues.push({ field: 'title', code: 'required' })
  } else if (title.length < FEEDBACK_LIMITS.titleMinLength) {
    issues.push({ field: 'title', code: 'too_short' })
  } else if (title.length > FEEDBACK_LIMITS.titleMaxLength) {
    issues.push({ field: 'title', code: 'too_long' })
  }

  if (!description) {
    issues.push({ field: 'description', code: 'required' })
  } else if (description.length < FEEDBACK_LIMITS.descriptionMinLength) {
    issues.push({ field: 'description', code: 'too_short' })
  } else if (description.length > FEEDBACK_LIMITS.descriptionMaxLength) {
    issues.push({ field: 'description', code: 'too_long' })
  }

  if (contact.length > FEEDBACK_LIMITS.contactMaxLength) {
    issues.push({ field: 'contact', code: 'too_long' })
  }
  if (reproSteps.length > FEEDBACK_LIMITS.reproStepsMaxLength) {
    issues.push({ field: 'reproSteps', code: 'too_long' })
  }

  if (attachments.length > FEEDBACK_LIMITS.maxAttachments) {
    issues.push({ field: 'attachments', code: 'too_many_attachments' })
  }

  for (const att of attachments) {
    if (
      !FEEDBACK_LIMITS.idPattern.test(att.attachmentId) ||
      att.attachmentId.length < FEEDBACK_LIMITS.idMinLength ||
      att.attachmentId.length > FEEDBACK_LIMITS.idMaxLength ||
      !isAllowedAttachmentMime(att.mimeType) ||
      att.byteSize < FEEDBACK_LIMITS.attachmentByteSizeMin ||
      att.byteSize > FEEDBACK_LIMITS.attachmentByteSizeMax ||
      !isValidFeedbackDataUrl(att.dataUrl, att.mimeType)
    ) {
      issues.push({ field: 'attachments', code: 'invalid_attachment' })
      break
    }
  }

  return issues
}

export function buildFeedbackPayloadBundle(
  draft: FeedbackDraftInput,
  attachments: readonly ProcessedFeedbackAttachment[],
  explicitFeedbackId?: string,
): {
  readonly feedback: SerializedFeedbackDocument
  readonly attachments: readonly SerializedAttachmentDocument[]
} {
  const feedbackId =
    explicitFeedbackId &&
    explicitFeedbackId.length >= FEEDBACK_LIMITS.idMinLength &&
    explicitFeedbackId.length <= FEEDBACK_LIMITS.idMaxLength &&
    FEEDBACK_LIMITS.idPattern.test(explicitFeedbackId)
      ? explicitFeedbackId
      : createSafeDocumentId('pxfb')

  const includeEnv = Boolean(draft.includeEnvironment)
  const environment: FeedbackEnvironmentSummary = includeEnv
    ? {
        viewport: clampString(draft.environment.viewport, FEEDBACK_LIMITS.viewportMaxLength),
        locale: clampString(draft.environment.locale, FEEDBACK_LIMITS.localeMaxLength),
        theme: clampString(draft.environment.theme, FEEDBACK_LIMITS.themeMaxLength),
        userAgentSummary: clampString(
          draft.environment.userAgentSummary,
          FEEDBACK_LIMITS.userAgentSummaryMaxLength,
        ),
        appSurface: clampString(
          draft.environment.appSurface || 'landing',
          FEEDBACK_LIMITS.appSurfaceMaxLength,
        ),
      }
    : {
        viewport: '',
        locale: clampString(draft.environment.locale, FEEDBACK_LIMITS.localeMaxLength),
        theme: '',
        userAgentSummary: '',
        appSurface: clampString(
          draft.environment.appSurface || 'landing',
          FEEDBACK_LIMITS.appSurfaceMaxLength,
        ),
      }

  const trimmedAttachments = attachments.slice(0, FEEDBACK_LIMITS.maxAttachments)

  const feedback: SerializedFeedbackDocument = {
    feedbackId,
    category: isAllowedFeedbackCategory(draft.category) ? draft.category : 'suggestion',
    status: 'new',
    title: clampString(draft.title, FEEDBACK_LIMITS.titleMaxLength),
    description: clampString(draft.description, FEEDBACK_LIMITS.descriptionMaxLength),
    area: clampString(draft.area || 'general', FEEDBACK_LIMITS.areaMaxLength),
    reproSteps: clampString(draft.reproSteps, FEEDBACK_LIMITS.reproStepsMaxLength),
    expectedBehavior: clampString(
      draft.expectedBehavior,
      FEEDBACK_LIMITS.expectedBehaviorMaxLength,
    ),
    actualBehavior: clampString(draft.actualBehavior, FEEDBACK_LIMITS.actualBehaviorMaxLength),
    contact: clampString(draft.contact, FEEDBACK_LIMITS.contactMaxLength),
    includeEnvironment: includeEnv,
    environment,
    attachmentCount: trimmedAttachments.length,
    previewVersion: clampString(
      draft.previewVersion || 'dev-preview-2026.12',
      FEEDBACK_LIMITS.previewVersionMaxLength,
    ),
    sourceRoute: clampString(draft.sourceRoute || '/', FEEDBACK_LIMITS.sourceRouteMaxLength),
  }

  const attachmentDocs: SerializedAttachmentDocument[] = trimmedAttachments.map((att) => ({
    attachmentId: att.attachmentId,
    feedbackId,
    fileName: sanitizeFileName(att.fileName),
    mimeType: att.mimeType,
    byteSize: Math.min(FEEDBACK_LIMITS.attachmentByteSizeMax, Math.max(1, Math.round(att.byteSize))),
    width: Math.min(FEEDBACK_LIMITS.attachmentImageMaxDimension, Math.max(0, Math.round(att.width))),
    height: Math.min(
      FEEDBACK_LIMITS.attachmentImageMaxDimension,
      Math.max(0, Math.round(att.height)),
    ),
    dataUrl: att.dataUrl,
  }))

  return {
    feedback,
    attachments: attachmentDocs,
  }
}

export function estimateDataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',')
  if (commaIdx === -1) return dataUrl.length
  const b64 = dataUrl.slice(commaIdx + 1)
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.max(1, Math.floor((b64.length * 3) / 4) - padding)
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

function inferMimeFromFile(file: File): FeedbackAttachmentMimeType | null {
  const rawType = file.type.toLowerCase().trim()
  if (isAllowedAttachmentMime(rawType)) return rawType
  const lowerName = file.name.toLowerCase()
  if (lowerName.endsWith('.png')) return 'image/png'
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg'
  if (lowerName.endsWith('.webp')) return 'image/webp'
  if (lowerName.endsWith('.gif')) return 'image/gif'
  if (lowerName.endsWith('.json')) return 'application/json'
  if (lowerName.endsWith('.txt') || lowerName.endsWith('.log')) return 'text/plain'
  return null
}

async function decodeImageDimensionsAndCanvas(file: File): Promise<{
  readonly width: number
  readonly height: number
  readonly renderToDataUrl: (
    targetMaxEdge: number,
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
    quality?: number,
  ) => { readonly dataUrl: string; readonly width: number; readonly height: number }
}> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Image decode failed'))
      el.src = objectUrl
    })
    const naturalWidth = Math.max(1, img.naturalWidth || img.width || 1)
    const naturalHeight = Math.max(1, img.naturalHeight || img.height || 1)
    return {
      width: naturalWidth,
      height: naturalHeight,
      renderToDataUrl: (targetMaxEdge, mimeType, quality) => {
        const scale = Math.min(1, targetMaxEdge / Math.max(naturalWidth, naturalHeight))
        const targetW = Math.max(1, Math.round(naturalWidth * scale))
        const targetH = Math.max(1, Math.round(naturalHeight * scale))
        const canvas = document.createElement('canvas')
        canvas.width = targetW
        canvas.height = targetH
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          throw new Error('2D canvas unavailable for image compression')
        }
        ctx.imageSmoothingEnabled = scale < 1
        ctx.drawImage(img, 0, 0, targetW, targetH)
        return {
          dataUrl: canvas.toDataURL(mimeType, quality),
          width: targetW,
          height: targetH,
        }
      },
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export type AttachmentProcessResult =
  | { readonly ok: true; readonly attachment: ProcessedFeedbackAttachment }
  | {
      readonly ok: false
      readonly reason: 'unsupported_type' | 'file_too_large' | 'decode_failed'
    }

export async function processFeedbackAttachmentFile(
  file: File,
): Promise<AttachmentProcessResult> {
  if (file.size <= 0) {
    return { ok: false, reason: 'decode_failed' }
  }
  if (file.size > FEEDBACK_LIMITS.maxRawInputFileBytes) {
    return { ok: false, reason: 'file_too_large' }
  }
  const mimeType = inferMimeFromFile(file)
  if (!mimeType) {
    return { ok: false, reason: 'unsupported_type' }
  }

  const fileName = sanitizeFileName(file.name)
  const attachmentId = createSafeDocumentId('att')

  if (mimeType === 'text/plain' || mimeType === 'application/json' || mimeType === 'image/gif') {
    const buffer = await file.arrayBuffer()
    const base64 = arrayBufferToBase64(buffer)
    const dataUrl = `data:${mimeType};base64,${base64}`
    if (
      dataUrl.length > FEEDBACK_LIMITS.attachmentDataUrlMaxLength ||
      buffer.byteLength > FEEDBACK_LIMITS.attachmentByteSizeMax
    ) {
      return { ok: false, reason: 'file_too_large' }
    }
    return {
      ok: true,
      attachment: {
        attachmentId,
        fileName,
        mimeType,
        byteSize: Math.max(1, buffer.byteLength),
        width: 0,
        height: 0,
        dataUrl,
        compressed: false,
      },
    }
  }

  // Raster screenshots (png / jpeg / webp): preserve crisp pixels if already compact, else rescale/compress safely.
  try {
    const decoded = await decodeImageDimensionsAndCanvas(file)
    const rawBuffer = await file.arrayBuffer()
    const rawDataUrl = `data:${mimeType};base64,${arrayBufferToBase64(rawBuffer)}`
    if (
      rawDataUrl.length <= FEEDBACK_LIMITS.attachmentDataUrlMaxLength &&
      rawBuffer.byteLength <= FEEDBACK_LIMITS.attachmentByteSizeMax &&
      decoded.width <= FEEDBACK_LIMITS.attachmentImageMaxDimension &&
      decoded.height <= FEEDBACK_LIMITS.attachmentImageMaxDimension
    ) {
      return {
        ok: true,
        attachment: {
          attachmentId,
          fileName,
          mimeType,
          byteSize: Math.max(1, rawBuffer.byteLength),
          width: decoded.width,
          height: decoded.height,
          dataUrl: rawDataUrl,
          compressed: false,
        },
      }
    }

    const candidates: readonly {
      readonly edge: number
      readonly outMime: 'image/webp' | 'image/jpeg' | 'image/png'
      readonly quality?: number
    }[] = [
      { edge: 1600, outMime: 'image/png' },
      { edge: 1600, outMime: 'image/webp', quality: 0.86 },
      { edge: 1280, outMime: 'image/webp', quality: 0.78 },
      { edge: 1024, outMime: 'image/jpeg', quality: 0.76 },
      { edge: 800, outMime: 'image/jpeg', quality: 0.68 },
    ]

    for (const candidate of candidates) {
      const rendered = decoded.renderToDataUrl(
        candidate.edge,
        candidate.outMime,
        candidate.quality,
      )
      const actualOutMime = rendered.dataUrl.startsWith(`data:${candidate.outMime};base64,`)
        ? candidate.outMime
        : 'image/png'
      const byteSize = estimateDataUrlByteSize(rendered.dataUrl)
      if (
        rendered.dataUrl.length <= FEEDBACK_LIMITS.attachmentDataUrlMaxLength &&
        byteSize <= FEEDBACK_LIMITS.attachmentByteSizeMax
      ) {
        return {
          ok: true,
          attachment: {
            attachmentId,
            fileName,
            mimeType: actualOutMime,
            byteSize,
            width: rendered.width,
            height: rendered.height,
            dataUrl: rendered.dataUrl,
            compressed: true,
          },
        }
      }
    }
    return { ok: false, reason: 'file_too_large' }
  } catch {
    return { ok: false, reason: 'decode_failed' }
  }
}
