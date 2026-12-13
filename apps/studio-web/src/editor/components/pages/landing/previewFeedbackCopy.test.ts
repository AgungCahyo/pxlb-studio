import { describe, expect, it } from 'vitest'
import { STUDIO_LOCALES } from '../../../locale'
import { getPreviewFeedbackCopy } from './previewFeedbackCopy'

describe('Development Preview Status & Feedback localized copy', () => {
  it('provides complete localized copy across all 14 supported locales without forbidden terms', () => {
    const en = getPreviewFeedbackCopy('en')
    expect(en.statusSection.columns.map((c) => c.id)).toEqual([
      'stable',
      'experimental',
      'in-progress',
      'planned',
    ])

    for (const locale of STUDIO_LOCALES) {
      const copy = getPreviewFeedbackCopy(locale.id)
      expect(copy.navFeedback.trim().length).toBeGreaterThan(0)
      expect(copy.heroFeedbackCta.trim().length).toBeGreaterThan(0)
      expect(copy.statusSection.columns).toHaveLength(4)
      expect(copy.statusSection.limitations.length).toBeGreaterThanOrEqual(4)
      expect(Object.keys(copy.feedbackSection.categories)).toHaveLength(5)
      expect(copy.feedbackSection.privacyBody.trim().length).toBeGreaterThan(20)
      expect(copy.feedbackSection.submitLabel.trim().length).toBeGreaterThan(0)
      expect(copy.feedbackSection.successHeading.trim().length).toBeGreaterThan(0)

      if (locale.id !== 'en') {
        expect(copy.feedbackSection.title).not.toBe(en.feedbackSection.title)
        expect(copy.statusSection.title).not.toBe(en.statusSection.title)
      }

      const serialized = JSON.stringify(copy).toLowerCase()
      expect(serialized).not.toContain('voxel')
      expect(serialized).not.toContain('.glb')
    }
  })
})
