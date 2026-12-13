import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  ensureLocaleLoaded,
  isLocaleLoaded,
  setActiveStudioLocale,
  studioHtmlLang,
  subscribeLocaleLoaded,
  translate,
  type MessageId,
  type StudioLocale,
} from './locale'

interface LocaleContextValue {
  readonly locale: StudioLocale
  readonly revision: number
}

const LocaleContext = createContext<LocaleContextValue>({ locale: 'en', revision: 0 })

export function LocaleProvider({
  locale,
  children,
}: {
  readonly locale: StudioLocale
  readonly children: ReactNode
}) {
  const [revision, setRevision] = useState(0)

  setActiveStudioLocale(locale)

  useEffect(() => {
    setActiveStudioLocale(locale)
    document.documentElement.lang = studioHtmlLang(locale)
    if (!isLocaleLoaded(locale)) {
      void ensureLocaleLoaded(locale).catch(() => {
        // Keep instant English fallback when offline and chunk was not cached yet
      })
    }
  }, [locale])

  useEffect(() => {
    return subscribeLocaleLoaded((loadedLocale) => {
      if (loadedLocale === locale) {
        setRevision((prev) => prev + 1)
      }
    })
  }, [locale])

  return (
    <LocaleContext.Provider value={{ locale, revision }}>
      {children}
    </LocaleContext.Provider>
  )
}

export function useStudioLocale(): StudioLocale {
  return useContext(LocaleContext).locale
}

export function useStudioText(): (id: MessageId, vars?: Record<string, string | number>) => string {
  const { locale, revision } = useContext(LocaleContext)
  return (id, vars) => {
    void revision
    return translate(locale, id, vars)
  }
}
