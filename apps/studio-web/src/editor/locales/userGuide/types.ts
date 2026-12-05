export type UserGuideTopicId =
  | 'tools'
  | 'gestures'
  | 'timeline'
  | 'palette'
  | 'export'
  | 'themes'
  | 'shortcuts'
  | 'workflows3d'

export interface UserGuideArticle {
  readonly heading: string
  readonly location?: string
  readonly body: string
  readonly items: readonly string[]
  readonly steps?: readonly string[]
  readonly tip?: string
}

export type UserGuideLocalizedContent = Record<UserGuideTopicId, readonly UserGuideArticle[]>
