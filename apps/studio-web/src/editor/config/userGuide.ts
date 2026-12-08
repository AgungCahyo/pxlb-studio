import type { MessageId, StudioLocale } from '../locale'
import {
  USER_GUIDE_CONTENT_BY_LOCALE,
  type UserGuideArticle,
} from '../locales/userGuide'
import { isThreeDEnabled } from './featureFlags'
import {
  DEFAULT_USER_GUIDE_TOPIC,
  USER_GUIDE_TOPIC_DEFS,
  type UserGuideTopicId,
} from './userGuideTopicsMeta'

export { DEFAULT_USER_GUIDE_TOPIC }
export type { UserGuideArticle, UserGuideTopicId }

export interface UserGuideTopic {
  readonly id: UserGuideTopicId
  readonly labelKey: MessageId
  readonly summaryKey: MessageId
  readonly articles: readonly UserGuideArticle[]
  readonly codeSample?: string
  readonly hasShortcutsAction?: boolean
}

export function getUserGuideTopics(locale: StudioLocale = 'en'): readonly UserGuideTopic[] {
  const content = USER_GUIDE_CONTENT_BY_LOCALE[locale] ?? USER_GUIDE_CONTENT_BY_LOCALE.en
  return USER_GUIDE_TOPIC_DEFS.map((def) => ({
    ...def,
    articles: content[def.id],
  }))
}

export const USER_GUIDE_TOPICS: readonly UserGuideTopic[] = getUserGuideTopics('en')

export function isValidUserGuideTopicId(value: unknown): value is UserGuideTopicId {
  return (
    value === 'tools' ||
    value === 'gestures' ||
    value === 'timeline' ||
    value === 'palette' ||
    value === 'export' ||
    value === 'themes' ||
    value === 'shortcuts' ||
    value === 'workflows3d'
  )
}

export function resolveUserGuideTopic(
  topicId: string | null | undefined,
  locale: StudioLocale = 'en',
): UserGuideTopic {
  const safeId = isValidUserGuideTopicId(topicId) ? topicId : DEFAULT_USER_GUIDE_TOPIC
  const topics = getUserGuideTopics(locale)
  return topics.find((t) => t.id === safeId) ?? topics[0]!
}

export function articleMatchesUserGuideQuery(
  article: UserGuideArticle,
  rawQuery: string,
): boolean {
  const query = rawQuery.trim().toLowerCase()
  if (query === '') return true
  if (article.heading.toLowerCase().includes(query)) return true
  if (article.location?.toLowerCase().includes(query)) return true
  if (article.body.toLowerCase().includes(query)) return true
  if (article.items.some((item) => item.toLowerCase().includes(query))) return true
  if (article.steps?.some((step) => step.toLowerCase().includes(query))) return true
  if (article.tip?.toLowerCase().includes(query)) return true
  return false
}

export function filterUserGuideTopics(
  rawQuery: string,
  translateFn: (id: MessageId) => string,
  locale: StudioLocale = 'en',
): readonly UserGuideTopic[] {
  const topics = getUserGuideTopics(locale)
  const query = rawQuery.trim().toLowerCase()
  if (query === '') return topics
  return topics.filter((topic) => {
    const label = translateFn(topic.labelKey).toLowerCase()
    const summary = translateFn(topic.summaryKey).toLowerCase()
    if (label.includes(query) || summary.includes(query)) return true
    return topic.articles.some((article) => articleMatchesUserGuideQuery(article, query))
  })
}

export function getUserGuideThreeDStatus(envFlag?: boolean): 'enabled' | 'hidden' {
  const enabled = envFlag ?? isThreeDEnabled()
  return enabled ? 'enabled' : 'hidden'
}
