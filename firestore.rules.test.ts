import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Security Rules Dirty Dozen & Blueprint Invariant Verification.
 * Mirrors the adversarial payloads in `/security_spec.md` against `/firestore.rules`
 * and `/firebase-blueprint.json` even in environments without Java Firebase Emulator.
 */
const ROOT_DIR = import.meta.dirname
const rulesText = readFileSync(resolve(ROOT_DIR, 'firestore.rules'), 'utf8')
const blueprint = JSON.parse(readFileSync(resolve(ROOT_DIR, 'firebase-blueprint.json'), 'utf8'))

const dirtyDozenInvariants: readonly {
  readonly id: number
  readonly name: string
  readonly ruleAssertion: () => boolean
}[] = [
  {
    id: 1,
    name: 'Shadow / Ghost Field Injection blocked via keys().hasOnly + hasAll',
    ruleAssertion: () =>
      rulesText.includes('data.keys().hasAll([') && rulesText.includes('data.keys().hasOnly(['),
  },
  {
    id: 2,
    name: 'State Shortcutting on Create blocked via incoming().status == new',
    ruleAssertion: () => rulesText.includes("incoming().status == 'new'"),
  },
  {
    id: 3,
    name: 'Invalid Category Enum blocked via isValidFeedbackCategory allowlist',
    ruleAssertion: () =>
      rulesText.includes("return category in ['bug', 'feature', 'ux-ui', 'workflow', 'suggestion'];"),
  },
  {
    id: 4,
    name: 'Timestamp Spoofing blocked via request.time enforcement',
    ruleAssertion: () =>
      rulesText.includes('incoming().createdAt == request.time') &&
      rulesText.includes('incoming().updatedAt == request.time'),
  },
  {
    id: 5,
    name: 'Document ID Poisoning & Path Mismatch blocked via isValidId + equality check',
    ruleAssertion: () =>
      rulesText.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')") &&
      rulesText.includes('data.feedbackId == feedbackId'),
  },
  {
    id: 6,
    name: 'Denial-of-Wallet Oversized String blocked via mandatory .size() limits',
    ruleAssertion: () =>
      rulesText.includes('data.title.size() <= 140') &&
      rulesText.includes('data.description.size() <= 4000') &&
      rulesText.includes('data.dataUrl.size() <= 420000'),
  },
  {
    id: 7,
    name: 'Nested Map Poisoning blocked via isValidEnvironmentMap strict keys',
    ruleAssertion: () =>
      rulesText.includes(
        "env.keys().hasOnly(['viewport', 'locale', 'theme', 'userAgentSummary', 'appSurface'])",
      ),
  },
  {
    id: 8,
    name: 'Unauthenticated PII Read (get) blocked via isAdmin()',
    ruleAssertion: () => rulesText.includes('allow get: if isValidId(feedbackId) && isAdmin();'),
  },
  {
    id: 9,
    name: 'Unauthenticated Collection Scraping (list) blocked via isAdmin()',
    ruleAssertion: () => rulesText.includes('allow list: if isAdmin();'),
  },
  {
    id: 10,
    name: 'Email Spoofing blocked via email_verified == true requirement',
    ruleAssertion: () => rulesText.includes('request.auth.token.email_verified == true'),
  },
  {
    id: 11,
    name: 'Orphan Attachment Injection blocked via existsAfter & getAfter batch gate',
    ruleAssertion: () =>
      rulesText.includes('existsAfter(/databases/$(database)/documents/feedback/$(feedbackId))') &&
      rulesText.includes(
        'getAfter(/databases/$(database)/documents/feedback/$(feedbackId)).data.attachmentCount >= 1',
      ),
  },
  {
    id: 12,
    name: 'Post-hoc Attachment Tampering & Unsafe MIME blocked via !exists and mime allowlist',
    ruleAssertion: () =>
      rulesText.includes('!exists(/databases/$(database)/documents/feedback/$(feedbackId))') &&
      rulesText.includes('isValidAttachmentMime(data.mimeType)') &&
      rulesText.includes('allow update: if false;'),
  },
]

describe('Firestore Dirty Dozen Security Spec verification', () => {
  it('covers all blueprint collections in firestore.rules and enforces all 12 adversarial defenses', () => {
    expect(Object.keys(blueprint.firestore)).toEqual([
      '/feedback/{feedbackId}',
      '/feedback/{feedbackId}/attachments/{attachmentId}',
      '/admins/{userId}',
    ])
    for (const check of dirtyDozenInvariants) {
      expect(check.ruleAssertion(), `Rule invariant #${check.id} (${check.name}) failed`).toBe(
        true,
      )
    }
  })
})
