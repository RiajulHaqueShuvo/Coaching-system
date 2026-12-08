import { createContext, Fragment, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { getLang, LANG_STORAGE_KEY, setCurrentLang, t, type Lang } from './locale'

export { t, type Lang }

interface I18nValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: typeof t
}

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(getLang)

  const setLang = useCallback((next: Lang) => {
    localStorage.setItem(LANG_STORAGE_KEY, next)
    setCurrentLang(next)
    setLangState(next)
  }, [])

  const value = useMemo<I18nValue>(() => ({ lang, setLang, t }), [lang, setLang])
  document.documentElement.lang = lang
  // Keyed on the language: switching remounts the app so every string and number re-renders.
  return (
    <I18nContext.Provider value={value}>
      <Fragment key={lang}>{children}</Fragment>
    </I18nContext.Provider>
  )
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>')
  return ctx
}
