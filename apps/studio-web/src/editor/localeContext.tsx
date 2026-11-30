import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { studioHtmlLang, translate, type MessageId, type StudioLocale } from './locale'

const LocaleContext = createContext<StudioLocale>('en')

export function LocaleProvider({
  locale,
  children,
}: {
  readonly locale: StudioLocale
  readonly children: ReactNode
}) {
  useEffect(() => {
    document.documentElement.lang = studioHtmlLang(locale)
  }, [locale])
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

export function useStudioText(): (id: MessageId) => string {
  const locale = useContext(LocaleContext)
  return (id) => translate(locale, id)
}
