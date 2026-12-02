import { createContext, useContext, useEffect, type ReactNode } from 'react'
import {
  setActiveStudioLocale,
  studioHtmlLang,
  translate,
  type MessageId,
  type StudioLocale,
} from './locale'

const LocaleContext = createContext<StudioLocale>('en')

export function LocaleProvider({
  locale,
  children,
}: {
  readonly locale: StudioLocale
  readonly children: ReactNode
}) {
  setActiveStudioLocale(locale)

  useEffect(() => {
    setActiveStudioLocale(locale)
    document.documentElement.lang = studioHtmlLang(locale)
  }, [locale])

  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

export function useStudioLocale(): StudioLocale {
  return useContext(LocaleContext)
}

export function useStudioText(): (id: MessageId, vars?: Record<string, string | number>) => string {
  const locale = useContext(LocaleContext)
  return (id, vars) => translate(locale, id, vars)
}


