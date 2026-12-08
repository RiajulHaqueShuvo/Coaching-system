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

/** In development, every string still missing Bangla is collected in `window.__i18nMissing`. */
const missing: Set<string> | undefined = import.meta.env?.DEV ? new Set() : undefined
if (missing && typeof window !== 'undefined') (window as unknown as { __i18nMissing: Set<string> }).__i18nMissing = missing

export function t(text: string, vars?: Record<string, string | number>): string {
  let out = text
  if (currentLang === 'bn') {
    const bn = BN[text]
    if (bn !== undefined) out = bn
    else missing?.add(text)
  }
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      out = out.replaceAll(`{${name}}`, typeof value === 'number' ? formatCount(value) : value)
    }
  }
  return out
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
