import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

export type Lang = 'en' | 'bn'

/** Shell-level strings. Page bodies stay English for now; extend this map as copy is translated. */
const DICTIONARY = {
  dashboard: { en: 'Dashboard', bn: 'ড্যাশবোর্ড' },
  admission: { en: 'Admission', bn: 'ভর্তি' },
  students: { en: 'Student Management', bn: 'শিক্ষার্থী ব্যবস্থাপনা' },
  fee: { en: 'Fee', bn: 'ফি' },
  exam: { en: 'Create Exam', bn: 'পরীক্ষা তৈরি' },
  attendance: { en: 'Student Attendance', bn: 'শিক্ষার্থী উপস্থিতি' },
  income: { en: 'Income', bn: 'আয়' },
  expense: { en: 'Expense', bn: 'ব্যয়' },
  sms: { en: 'SMS', bn: 'এসএমএস' },
  smsBuy: { en: 'SMS Buy', bn: 'এসএমএস কিনুন' },
  notice: { en: 'Notice', bn: 'নোটিশ' },
  liveClass: { en: 'Live Class Controller', bn: 'লাইভ ক্লাস কন্ট্রোলার' },
  liveRecord: { en: 'Live Record Controller', bn: 'লাইভ রেকর্ড কন্ট্রোলার' },
  subscription: { en: 'Subscription', bn: 'সাবস্ক্রিপশন' },
  mainMenu: { en: 'Main menu', bn: 'প্রধান মেনু' },
  coachingCenter: { en: 'Coaching center', bn: 'কোচিং সেন্টার' },
  search: { en: 'Search students, fees, reports...', bn: 'শিক্ষার্থী, ফি, রিপোর্ট খুঁজুন...' },
  needHelp: { en: 'Need some help?', bn: 'সাহায্য প্রয়োজন?' },
  helpBody: { en: 'Explore our quick setup guide.', bn: 'আমাদের দ্রুত সেটআপ গাইড দেখুন।' },
  viewGuide: { en: 'View guide', bn: 'গাইড দেখুন' },
  administrator: { en: 'Administrator', bn: 'প্রশাসক' },
} as const

export type TranslationKey = keyof typeof DICTIONARY

interface I18nValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: TranslationKey) => string
}

const I18nContext = createContext<I18nValue | null>(null)
const STORAGE_KEY = 'edupilot.lang'

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(STORAGE_KEY) === 'bn' ? 'bn' : 'en'))

  const setLang = useCallback((next: Lang) => {
    localStorage.setItem(STORAGE_KEY, next)
    document.documentElement.lang = next
    setLangState(next)
  }, [])

  const value = useMemo<I18nValue>(
    () => ({ lang, setLang, t: (key) => DICTIONARY[key][lang] }),
    [lang, setLang],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>')
  return ctx
}
