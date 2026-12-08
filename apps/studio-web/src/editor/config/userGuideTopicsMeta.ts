import type { MessageId } from '../locale'
import type { UserGuideTopicId } from '../locales/userGuide'

export type { UserGuideTopicId }

export interface UserGuideTopicMeta {
  readonly id: UserGuideTopicId
  readonly labelKey: MessageId
  readonly summaryKey: MessageId
  readonly codeSample?: string
  readonly hasShortcutsAction?: boolean
}

export const DEFAULT_USER_GUIDE_TOPIC: UserGuideTopicId = 'tools'

export const USER_GUIDE_TOPIC_DEFS: readonly UserGuideTopicMeta[] = [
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
