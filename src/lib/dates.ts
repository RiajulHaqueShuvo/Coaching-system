/** Date helpers. All storage uses local-time ISO dates ("YYYY-MM-DD") so a day never shifts across time zones. */
import { intlLocale, localDigits, localTimeText, t } from './locale'

const pad = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

/** "YYYY-MM" key for a date (defaults to the current month). */
export function monthKey(date: Date | string = new Date()): string {
  const d = typeof date === 'string' ? parseISODate(date) : date
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1)
}

export function formatDate(iso: string): string {
  if (!iso) return '—'
  return parseISODate(iso).toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatMonth(key: string, style: 'short' | 'long' = 'long'): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(intlLocale(), { month: style, year: style === 'long' ? 'numeric' : undefined })
}

/** "14:30" → "02:30 PM" */
export function formatTime24(time: string): string {
  const [h, m] = time.split(':').map(Number)
  return localDigits(`${pad(h % 12 || 12)}:${pad(m || 0)} `) + t(h < 12 ? 'AM' : 'PM')
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return localTimeText(d.toLocaleString(intlLocale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }))
}

export function timeAgo(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return t('just now')
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return t('{n} min ago', { n: minutes })
  const hours = Math.round(minutes / 60)
  if (hours < 24) return t(hours === 1 ? '1 hour ago' : '{n} hours ago', { n: hours })
  const days = Math.round(hours / 24)
  if (days === 1) return t('Yesterday')
  if (days < 7) return t('{n} days ago', { n: days })
  return formatDate(iso)
}

export function formatDuration(totalSec: number): string {
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = Math.floor(totalSec % 60)
  return localDigits(h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`)
}
