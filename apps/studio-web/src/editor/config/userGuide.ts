import type { MessageId, StudioLocale } from '../locale'
import {
  USER_GUIDE_CONTENT_BY_LOCALE,
  type UserGuideArticle,
  type UserGuideTopicId,
} from '../locales/userGuide'
import { isThreeDEnabled } from './featureFlags'

export type { UserGuideArticle, UserGuideTopicId }

export interface UserGuideTopic {
  readonly id: UserGuideTopicId
  readonly labelKey: MessageId
  readonly summaryKey: MessageId
  readonly articles: readonly UserGuideArticle[]
  readonly codeSample?: string
  readonly hasShortcutsAction?: boolean
}

interface UserGuideTopicMeta {
  readonly id: UserGuideTopicId
  readonly labelKey: MessageId
  readonly summaryKey: MessageId
  readonly codeSample?: string
  readonly hasShortcutsAction?: boolean
}

export const DEFAULT_USER_GUIDE_TOPIC: UserGuideTopicId = 'tools'

const USER_GUIDE_TOPIC_DEFS: readonly UserGuideTopicMeta[] = [
  {
    id: 'tools',
    labelKey: 'settings.userGuide.topicTools',
    summaryKey: 'userGuide.topic.tools.summary',
  },
  {
    id: 'gestures',
    labelKey: 'settings.userGuide.topicGestures',
    summaryKey: 'userGuide.topic.gestures.summary',
  },
  {
    id: 'timeline',
    labelKey: 'settings.userGuide.topicTimeline',
    summaryKey: 'userGuide.topic.timeline.summary',
  },
  {
    id: 'palette',
    labelKey: 'settings.userGuide.topicPalette',
    summaryKey: 'userGuide.topic.palette.summary',
  },
  {
    id: 'export',
    labelKey: 'settings.userGuide.topicExport',
    summaryKey: 'userGuide.topic.export.summary',
  },
  {
    id: 'themes',
    labelKey: 'settings.userGuide.topicThemes',
    summaryKey: 'userGuide.topic.themes.summary',
    codeSample:
      '<id>/\n  theme.json\n  colors.json\n  images/\n    brush.png\n  font/\n    custom.ttf\n  README.md',
  },
  {
    id: 'shortcuts',
    labelKey: 'settings.userGuide.topicShortcuts',
    summaryKey: 'userGuide.topic.shortcuts.summary',
    hasShortcutsAction: true,
  },
  {
    id: 'workflows3d',
    labelKey: 'settings.userGuide.topicWorkflows3d',
    summaryKey: 'userGuide.topic.workflows3d.summary',
  },
]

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
