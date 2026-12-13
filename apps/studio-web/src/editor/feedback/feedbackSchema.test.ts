import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FEEDBACK_LIMITS,
  buildFeedbackPayloadBundle,
  createSafeDocumentId,
  sanitizeFileName,
  validateFeedbackDraft,
  type FeedbackDraftInput,
  type ProcessedFeedbackAttachment,
} from './feedbackSchema'

const ROOT_DIR = resolve(import.meta.dirname, '../../../../..')

function makeValidDraft(overrides: Partial<FeedbackDraftInput> = {}): FeedbackDraftInput {
  return {
    category: 'bug',
    title: 'Onion skin toggles flicker after resizing canvas',
    description:
      'When switching from 64x64 to 128x128 while onion skinning is active, previous frames briefly render misaligned until next stroke.',
    area: 'timeline-animation',
    reproSteps: '1. Enable onion skinning\n2. Resize canvas\n3. Scrub timeline frame',
    expectedBehavior: 'Ghost frames align cleanly to the resized center.',
    actualBehavior: 'Ghost frames jump 16px right for one frame.',
    contact: 'tester@example.com',
    includeEnvironment: true,
    environment: {
      viewport: '1440x900',
      locale: 'en',
      theme: 'retro-dark',
      userAgentSummary: 'Chromium / Linux',
      appSurface: 'landing',
    },
    previewVersion: 'dev-preview-2026.12',
    sourceRoute: '/',
    ...overrides,
  }
}

function makeValidAttachment(
  overrides: Partial<ProcessedFeedbackAttachment> = {},
): ProcessedFeedbackAttachment {
  return {
    attachmentId: createSafeDocumentId('att'),
    fileName: 'onion-skin-repro.png',
    mimeType: 'image/png',
    byteSize: 128,
    width: 320,
    height: 180,
    dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    compressed: false,
    ...overrides,
  }
}

describe('PXLB Development Preview feedback schema & Firestore blueprint parity', () => {
  it('accepts valid anonymous feedback with optional attachments and builds exact closed-key records', () => {
    const draft = makeValidDraft()
    const att = makeValidAttachment()
    expect(validateFeedbackDraft(draft, [att])).toEqual([])

    const bundle = buildFeedbackPayloadBundle(draft, [att], 'pxfb_test_record_01')
    expect(bundle.feedback.feedbackId).toBe('pxfb_test_record_01')
    expect(bundle.feedback.status).toBe('new')
    expect(bundle.feedback.attachmentCount).toBe(1)
    expect(Object.keys(bundle.feedback).sort()).toEqual([
      'actualBehavior',
      'area',
      'attachmentCount',
      'category',
      'contact',
      'description',
      'environment',
      'expectedBehavior',
      'feedbackId',
      'includeEnvironment',
      'previewVersion',
      'reproSteps',
      'sourceRoute',
      'status',
      'title',
    ])
    expect(bundle.attachments).toHaveLength(1)
    expect(bundle.attachments[0]?.feedbackId).toBe('pxfb_test_record_01')
  })

  it('rejects missing, short, oversized, invalid-category, and unsafe attachment inputs', () => {
    expect(validateFeedbackDraft(makeValidDraft({ title: 'ab' }), [])).toContainEqual({
      field: 'title',
      code: 'too_short',
    })
    expect(
      validateFeedbackDraft(
        makeValidDraft({ title: 'x'.repeat(FEEDBACK_LIMITS.titleMaxLength + 1) }),
        [],
      ),
    ).toContainEqual({
      field: 'title',
      code: 'too_long',
    })
    expect(validateFeedbackDraft(makeValidDraft({ description: 'too short' }), [])).toContainEqual({
      field: 'description',
      code: 'too_short',
    })
    expect(
      validateFeedbackDraft(
        makeValidDraft({ category: 'marketing-spam' as FeedbackDraftInput['category'] }),
        [],
      ),
    ).toContainEqual({
      field: 'category',
      code: 'invalid_category',
    })
    expect(
      validateFeedbackDraft(makeValidDraft(), [
        makeValidAttachment({ attachmentId: 'att_1' }),
        makeValidAttachment({ attachmentId: 'att_2' }),
        makeValidAttachment({ attachmentId: 'att_3' }),
      ]),
    ).toContainEqual({
      field: 'attachments',
      code: 'too_many_attachments',
    })
    expect(
      validateFeedbackDraft(makeValidDraft(), [
        makeValidAttachment({
          mimeType: 'application/x-msdownload' as ProcessedFeedbackAttachment['mimeType'],
        }),
      ]),
    ).toContainEqual({
      field: 'attachments',
      code: 'invalid_attachment',
    })
  })

  it('sanitizes filenames and strips PII/environment metadata when includeEnvironment is false', () => {
    expect(sanitizeFileName('../../evil\nfile.png')).toBe('.._.._evil_file.png')

    const bundle = buildFeedbackPayloadBundle(
      makeValidDraft({ includeEnvironment: false, contact: '' }),
      [],
    )
    expect(bundle.feedback.includeEnvironment).toBe(false)
    expect(bundle.feedback.environment).toEqual({
      viewport: '',
      locale: 'en',
      theme: '',
      userAgentSummary: '',
      appSurface: 'landing',
    })
  })

  it('keeps firestore.rules, firebase-blueprint.json, and TypeScript schema constants synchronized', () => {
    const blueprint = JSON.parse(readFileSync(resolve(ROOT_DIR, 'firebase-blueprint.json'), 'utf8')) as {
      entities: {
        Feedback: { properties: Record<string, { minLength?: number; maxLength?: number; enum?: string[] }>; required: string[] }
        FeedbackAttachment: { properties: Record<string, { maxLength?: number; enum?: string[] }>; required: string[] }
      }
      firestore: Record<string, unknown>
    }
    const rules = readFileSync(resolve(ROOT_DIR, 'firestore.rules'), 'utf8')

    expect(Object.keys(blueprint.firestore)).toEqual([
      '/feedback/{feedbackId}',
      '/feedback/{feedbackId}/attachments/{attachmentId}',
      '/admins/{userId}',
    ])
    expect(blueprint.entities.Feedback.properties.title?.maxLength).toBe(FEEDBACK_LIMITS.titleMaxLength)
    expect(blueprint.entities.Feedback.properties.description?.maxLength).toBe(
      FEEDBACK_LIMITS.descriptionMaxLength,
    )
    expect(blueprint.entities.FeedbackAttachment.properties.dataUrl?.maxLength).toBe(
      FEEDBACK_LIMITS.attachmentDataUrlMaxLength,
    )

    // Verify Eight Pillars critical guards in firestore.rules
    expect(rules).toContain("rules_version = '2';")
    expect(rules).toContain('allow read, write: if false;')
    expect(rules).toContain('request.auth.token.email_verified == true')
    expect(rules).toContain("incoming().status == 'new'")
    expect(rules).toContain('incoming().createdAt == request.time')
    expect(rules).toContain('existsAfter(/databases/$(database)/documents/feedback/$(feedbackId))')
    expect(rules).toContain('!exists(/databases/$(database)/documents/feedback/$(feedbackId))')
    expect(rules).toContain('allow get: if isValidId(feedbackId) && isAdmin();')
    expect(rules).toContain('allow list: if isAdmin();')
  })
})
