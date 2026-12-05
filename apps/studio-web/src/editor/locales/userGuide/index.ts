import type { StudioLocale } from '../../locale'
import { USER_GUIDE_DE } from './de'
import { USER_GUIDE_EN } from './en'
import { USER_GUIDE_ES } from './es'
import { USER_GUIDE_FR } from './fr'
import { USER_GUIDE_ID } from './id'
import { USER_GUIDE_IT } from './it'
import { USER_GUIDE_JA } from './ja'
import { USER_GUIDE_KO } from './ko'
import { USER_GUIDE_NL } from './nl'
import { USER_GUIDE_PL } from './pl'
import { USER_GUIDE_PT } from './pt'
import { USER_GUIDE_TH } from './th'
import type { UserGuideLocalizedContent } from './types'
import { USER_GUIDE_ZH_HANS } from './zhHans'
import { USER_GUIDE_ZH_HANT } from './zhHant'

export type {
  UserGuideArticle,
  UserGuideLocalizedContent,
  UserGuideTopicId,
} from './types'

export const USER_GUIDE_CONTENT_BY_LOCALE: Record<StudioLocale, UserGuideLocalizedContent> = {
  en: USER_GUIDE_EN,
  nl: USER_GUIDE_NL,
  fr: USER_GUIDE_FR,
  de: USER_GUIDE_DE,
  id: USER_GUIDE_ID,
  it: USER_GUIDE_IT,
  ja: USER_GUIDE_JA,
  ko: USER_GUIDE_KO,
  pl: USER_GUIDE_PL,
  pt: USER_GUIDE_PT,
  'zh-Hans': USER_GUIDE_ZH_HANS,
  es: USER_GUIDE_ES,
  th: USER_GUIDE_TH,
  'zh-Hant': USER_GUIDE_ZH_HANT,
}
