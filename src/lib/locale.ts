import { BN } from './bn'

export type Lang = 'en' | 'bn'

/**
 * Translation works on the English text itself: `t('Collect payment')` returns the Bangla
 * from `bn.ts`, or the English when no translation exists yet. Placeholders use braces:
 * `t('{n} students', { n: 5 })`. Numbers passed as placeholders are shown in the reader's digits.
 *
 * The language is module state (no React here) so formatters and event handlers can use it.
 * `I18nProvider` remounts the app when it changes, so every screen re-renders in the new language.
 */
export const LANG_STORAGE_KEY = 'edupilot.lang'
let currentLang: Lang = readStoredLang()

function readStoredLang(): Lang {
  try {
    return globalThis.localStorage?.getItem(LANG_STORAGE_KEY) === 'bn' ? 'bn' : 'en'
  } catch {
    return 'en'
  }
}

export function getLang(): Lang {
  return currentLang
}

export function setCurrentLang(lang: Lang): void {
  currentLang = lang
}

/** BCP-47 locale for Intl formatting: Bangla digits and month names in Bangla mode. */
export function intlLocale(): string {
  return currentLang === 'bn' ? 'bn-BD' : 'en-GB'
}

/**
 * In development and end-to-end test builds, every string shown that has no Bangla yet is collected
 * in `window.__i18nMissing`, in either language, so English-mode tests catch untranslated popups too.
 */
const trackMissing = Boolean(import.meta.env?.DEV || import.meta.env?.MODE?.startsWith('e2e'))
const MISSING_KEY = 'edupilot.i18nMissing'
const missing: Set<string> | undefined = trackMissing ? new Set(readMissing()) : undefined
if (missing && typeof window !== 'undefined') (window as unknown as { __i18nMissing: Set<string> }).__i18nMissing = missing

/** Kept in sessionStorage so the list survives page reloads within a test. */
function readMissing(): string[] {
  try {
    return JSON.parse(globalThis.sessionStorage?.getItem(MISSING_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

function noteMissing(text: string): void {
  if (!missing || missing.has(text)) return
  missing.add(text)
  try {
    globalThis.sessionStorage?.setItem(MISSING_KEY, JSON.stringify([...missing]))
  } catch {
    // Storage unavailable: the in-memory list still works for this page.
  }
}

export function t(text: string, vars?: Record<string, string | number>): string {
  let out = text
  const bn = BN[text]
  if (bn === undefined) noteMissing(text)
  else if (currentLang === 'bn') out = bn
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      out = out.replaceAll(`{${name}}`, typeof value === 'number' ? formatCount(value) : value)
    }
  }
  return out
}

/**
 * For text the admin can edit (branch, role, saved SMS labels): shows the Bangla only when the
 * value is still one of the built-in defaults; anything the admin typed is shown exactly as typed.
 */
export function trData(value: string): string {
  return currentLang === 'bn' ? BN[value] ?? value : value
}

/** A count in the reader's digits, with South-Asian grouping. */
export function formatCount(value: number): string {
  return value.toLocaleString(currentLang === 'bn' ? 'bn-BD' : 'en-IN', { maximumFractionDigits: 1 })
}

/** Converts any Latin digits in a string to Bangla digits in Bangla mode (for IDs shown as text, never for inputs). */
export function localDigits(text: string): string {
  if (currentLang !== 'bn') return text
  return text.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])
}

/** Alias used in components, where `t` is often already taken by a transaction or timer variable. */
export const tr = t

/** "04:00 PM – 06:00 PM" in the reader's digits and AM/PM words. */
export function localTimeText(text: string): string {
  if (currentLang !== 'bn') return text
  return localDigits(text.replace(/\b(AM|PM)\b/g, (m) => t(m)))
}
