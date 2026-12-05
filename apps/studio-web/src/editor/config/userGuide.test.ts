import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { STUDIO_LOCALES, translate, type MessageId, type StudioLocale } from '../locale'
import {
  DEFAULT_USER_GUIDE_TOPIC,
  USER_GUIDE_TOPICS,
  articleMatchesUserGuideQuery,
  filterUserGuideTopics,
  getUserGuideThreeDStatus,
  getUserGuideTopics,
  isValidUserGuideTopicId,
  resolveUserGuideTopic,
} from './userGuide'

describe('UIW-LOC-002 userGuide', () => {
  it('ships complete in-app PXLB Studio User Guide topics with deep workflows and safe topic resolution', () => {
    expect(USER_GUIDE_TOPICS.map((t) => t.id)).toEqual([
      'tools',
      'gestures',
      'timeline',
      'palette',
      'export',
      'themes',
      'shortcuts',
      'workflows3d',
    ])

    for (const topic of USER_GUIDE_TOPICS) {
      expect(topic.labelKey.startsWith('settings.userGuide.topic')).toBe(true)
      expect(topic.summaryKey.startsWith('userGuide.topic.')).toBe(true)
      expect(topic.articles.length).toBeGreaterThanOrEqual(3)
      for (const article of topic.articles) {
        expect(article.location?.trim().length ?? 0).toBeGreaterThan(0)
        expect(article.items.length).toBeGreaterThanOrEqual(2)
        expect(article.steps?.length ?? 0).toBeGreaterThanOrEqual(2)
        expect(article.tip?.trim().length ?? 0).toBeGreaterThan(0)
      }
      expect(isValidUserGuideTopicId(topic.id)).toBe(true)
      expect(resolveUserGuideTopic(topic.id).id).toBe(topic.id)
    }

    expect(resolveUserGuideTopic(undefined).id).toBe(DEFAULT_USER_GUIDE_TOPIC)
    expect(resolveUserGuideTopic(null).id).toBe(DEFAULT_USER_GUIDE_TOPIC)
    expect(resolveUserGuideTopic('../evil').id).toBe(DEFAULT_USER_GUIDE_TOPIC)
    expect(resolveUserGuideTopic('unknown-topic').id).toBe(DEFAULT_USER_GUIDE_TOPIC)
    expect(isValidUserGuideTopicId('https://docs.pixquare.art/')).toBe(false)
  })

  it('provides full native translations across all 14 locales for all 8 topics and 25 articles', () => {
    const englishTopics = getUserGuideTopics('en')
    const expectedArticleCounts = englishTopics.map((topic) => topic.articles.length)
    expect(expectedArticleCounts.reduce((sum, count) => sum + count, 0)).toBe(26)

    for (const locale of STUDIO_LOCALES) {
      const topics = getUserGuideTopics(locale.id)
      expect(topics.map((t) => t.id)).toEqual(englishTopics.map((t) => t.id))
      expect(topics.map((t) => t.articles.length)).toEqual(expectedArticleCounts)

      for (let tIdx = 0; tIdx < topics.length; tIdx += 1) {
        const topic = topics[tIdx]!
        const enTopic = englishTopics[tIdx]!
        expect(resolveUserGuideTopic(topic.id, locale.id).articles[0]?.heading).toBe(
          topic.articles[0]?.heading,
        )

        for (let aIdx = 0; aIdx < topic.articles.length; aIdx += 1) {
          const article = topic.articles[aIdx]!
          const enArticle = enTopic.articles[aIdx]!

          expect(article.heading.trim().length, `${locale.id}:${topic.id}[${aIdx}].heading`).toBeGreaterThan(0)
          expect(article.location?.trim().length ?? 0, `${locale.id}:${topic.id}[${aIdx}].location`).toBeGreaterThan(0)
          expect(article.body.trim().length, `${locale.id}:${topic.id}[${aIdx}].body`).toBeGreaterThan(0)
          expect(article.items.length, `${locale.id}:${topic.id}[${aIdx}].items`).toBe(enArticle.items.length)
          expect(article.steps?.length ?? 0, `${locale.id}:${topic.id}[${aIdx}].steps`).toBe(
            enArticle.steps?.length ?? 0,
          )
          expect(article.tip?.trim().length ?? 0, `${locale.id}:${topic.id}[${aIdx}].tip`).toBeGreaterThan(0)

          if (locale.id !== 'en') {
            expect(
              article.heading,
              `Untranslated heading for ${locale.id}:${topic.id}[${aIdx}]`,
            ).not.toBe(enArticle.heading)
            expect(
              article.body,
              `Untranslated body for ${locale.id}:${topic.id}[${aIdx}]`,
            ).not.toBe(enArticle.body)
          }
        }
      }

      const serialized = JSON.stringify(topics)
      expect(serialized, `Range mismatch in ${locale.id}`).not.toContain('1–64px')
      expect(serialized, `Missing 1–32px in ${locale.id}`).toContain('1–32px')
      expect(serialized, `Space binding leak in ${locale.id}`).not.toContain('Space play/pause')
      expect(serialized, `Missing support email in ${locale.id}`).toContain('support@pxlb.fun')
      expect(serialized, `Missing website in ${locale.id}`).toContain('https://pxlb.fun')
      expect(serialized, `Leaked docs.pixquare.art in ${locale.id}`).not.toContain('docs.pixquare.art')
      expect(serialized, `Leaked info@pixquare.art in ${locale.id}`).not.toContain('info@pixquare.art')
      expect(serialized, `Leaked discord in ${locale.id}`).not.toContain('discord.gg/5stJz4cDGM')
      expect(serialized, `Leaked github.com/pixquare in ${locale.id}`).not.toContain('github.com/pixquare')
    }
  })

  it('maintains code-verified binding and range accuracy without known inaccuracies', () => {
    const serialized = JSON.stringify(USER_GUIDE_TOPICS)
    expect(serialized).not.toContain('Space play/pause')
    expect(serialized).not.toContain('1–64px')
    expect(serialized).toContain('1–32px')
    expect(serialized).toContain('P (Play / Pause animation)')
    expect(serialized).toContain('Hold Space')
  })

  it('filters topics and articles by localized title, summary, location, bullets, workflows, or tips across languages', () => {
    const tEn = (id: MessageId) => translate('en', id)
    expect(filterUserGuideTopics('', tEn, 'en')).toHaveLength(USER_GUIDE_TOPICS.length)
    expect(filterUserGuideTopics('onion skinning', tEn, 'en').map((t) => t.id)).toContain('timeline')
    expect(filterUserGuideTopics('RotSprite', tEn, 'en').map((t) => t.id)).toContain('tools')
    expect(filterUserGuideTopics('Bayer 4×4', tEn, 'en').map((t) => t.id)).toContain('tools')
    expect(filterUserGuideTopics('Multi-Level Bevel', tEn, 'en').map((t) => t.id)).toContain('workflows3d')
    expect(filterUserGuideTopics('support@pxlb.fun', tEn, 'en').map((t) => t.id)).toContain('themes')
    expect(filterUserGuideTopics('theme.json', tEn, 'en').map((t) => t.id)).toContain('themes')
    expect(filterUserGuideTopics('no-such-topic-xyz', tEn, 'en')).toHaveLength(0)

    const localizedQueries: ReadonlyArray<readonly [StudioLocale, string, string]> = [
      ['id', 'Kulit Bawang', 'timeline'],
      ['id', 'Rel Penggeser Kiri', 'tools'],
      ['ja', 'オニオンスキン', 'timeline'],
      ['ja', 'ショートカット', 'shortcuts'],
      ['ko', '어니언 스킨', 'timeline'],
      ['zh-Hans', '洋葱皮', 'timeline'],
      ['zh-Hant', '洋蔥皮', 'timeline'],
      ['th', 'ภาพซ้อนจาง', 'timeline'],
      ['de', 'Zwiebelschalen', 'timeline'],
      ['es', 'Papel cebolla', 'timeline'],
      ['fr', 'Pelure d’oignon', 'timeline'],
      ['it', 'Smusso Multi-Livello', 'workflows3d'],
      ['nl', 'Linkshandige werkruimte', 'gestures'],
      ['pl', 'Arkusze duszków', 'export'],
      ['pt', 'Chanfro Multi-Nível', 'workflows3d'],
    ]

    for (const [localeId, query, expectedTopicId] of localizedQueries) {
      const tLocale = (id: MessageId) => translate(localeId, id)
      const hits = filterUserGuideTopics(query, tLocale, localeId).map((t) => t.id)
      expect(hits, `Expected localized query "${query}" in ${localeId} to match ${expectedTopicId}`).toContain(
        expectedTopicId,
      )
    }

    const toolsTopic = resolveUserGuideTopic('tools', 'en')
    const matchingToolsArticles = toolsTopic.articles.filter((a) =>
      articleMatchesUserGuideQuery(a, 'RotSprite'),
    )
    expect(matchingToolsArticles).toHaveLength(1)
    expect(matchingToolsArticles[0]?.heading).toContain('RotSprite')
  })

  it('reports 3D workflow visibility status accurately from feature gating', () => {
    expect(getUserGuideThreeDStatus(true)).toBe('enabled')
    expect(getUserGuideThreeDStatus(false)).toBe('hidden')
  })

  it('keeps in-app User Guide, community theme catalog, and user-facing branding free of Pixquare identity leaks', () => {
    const catalogJson = readFileSync(
      fileURLToPath(new URL('../../../public/community-themes/catalog.json', import.meta.url)),
      'utf8',
    )
    expect(catalogJson).toContain('PXLB Community')
    expect(catalogJson.toLowerCase()).not.toContain('pixquare')

    const userFacingBrandKeys: readonly MessageId[] = [
      'settings.theme.dark',
      'settings.theme.classic',
      'hud.more.title',
      'gallery.extra.windowAria',
      'settings.uiFont.note',
      'settings.userGuide.title',
      'settings.userGuide.desc',
      'settings.communityThemes.contributeChannelsHint',
      'settings.communityThemes.contributeLinkCommunity',
      'userGuide.modal.aria',
      'userGuide.modal.title',
      'userGuide.modal.subtitle',
      'userGuide.topic.workflows3d.statusEnabled',
      'userGuide.topic.workflows3d.statusHidden',
      'userGuide.article.where',
      'userGuide.article.workflow',
      'userGuide.article.tip',
      'userGuide.article.sectionsAria',
    ]

    for (const locale of STUDIO_LOCALES) {
      for (const key of userFacingBrandKeys) {
        const text = translate(locale.id, key)
        expect(text, `Found Pixquare leak in ${locale.id}:${key}`).not.toMatch(/pixquare/i)
        expect(text, `Found docs.pixquare.art in ${locale.id}:${key}`).not.toContain(
          'docs.pixquare.art',
        )
        expect(text, `Found info@pixquare.art in ${locale.id}:${key}`).not.toContain(
          'info@pixquare.art',
        )
        expect(text, `Found discord.gg/5stJz4cDGM in ${locale.id}:${key}`).not.toContain(
          'discord.gg/5stJz4cDGM',
        )
      }
    }
  })
})
