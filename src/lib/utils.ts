export type ClassValue = string | false | null | undefined

/** Joins truthy class names — tiny stand-in for clsx. */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ')
}

import { getLang } from './locale'

const FORMATTERS = {
  en: new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }),
  bn: new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 0 }),
}

/** ৳ amounts use the South-Asian lakh grouping (1,00,000), in Bangla digits when the app is in Bangla. */
export function formatTaka(amount: number): string {
  return `৳${FORMATTERS[getLang()].format(amount)}`
}

export function formatNumber(value: number): string {
  return FORMATTERS[getLang()].format(value)
}

/** Bangla keyboard digits (০-৯) to Latin, so typed numbers parse in either script. */
export function toLatinDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
}

/** Keeps only digits (either script), as Latin, capped at `maxLength`. For amount inputs' onChange. */
export function digitsOnly(value: string, maxLength: number): string {
  return toLatinDigits(value).replace(/\D/g, '').slice(0, maxLength)
}

/** An amount as shown inside an input: always Latin digits with lakh grouping, so it parses back. */
export function formatInputAmount(raw: string): string {
  return raw ? FORMATTERS.en.format(Number(raw)) : ''
}

export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter((p) => !/^(md\.?|mst\.?)$/i.test(p))
  return ((parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.[0] ?? '')).toUpperCase()
}

/** Bangladeshi mobile numbers: 11 digits beginning 013–019 (spaces allowed while typing). */
export function isValidBdPhone(value: string): boolean {
  return /^01[3-9]\d{8}$/.test(toLatinDigits(value).replace(/\s+/g, ''))
}

/** Formats raw digits as "01712 345 678" so long numbers stay readable. */
export function formatBdPhone(value: string): string {
  const digits = digitsOnly(value, 11)
  return [digits.slice(0, 5), digits.slice(5, 8), digits.slice(8)].filter(Boolean).join(' ')
}

/** Deterministic avatar tint from a name so the same student always gets the same colour. */
const AVATAR_TINTS = [
  'from-indigo-500 to-violet-500',
  'from-emerald-500 to-teal-500',
  'from-sky-500 to-blue-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-fuchsia-500 to-purple-500',
]
export function avatarTint(seed: string): string {
  let hash = 0
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_TINTS[hash % AVATAR_TINTS.length]
}
