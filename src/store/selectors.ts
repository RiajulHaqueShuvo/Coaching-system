import { formatCount, intlLocale } from '../lib/locale'
import { monthKey, parseISODate, todayISO } from '../lib/dates'
import type { AttendanceMark, Database, FeeStatus, Student, Transaction } from './types'

/** Payments made against exactly this month ("YYYY-MM"), before any advance is applied. */
function paidDirectly(transactions: Transaction[], studentId: string, month: string): number {
  return transactions
    .filter((t) => t.kind === 'income' && t.studentId === studentId && t.forMonth === month)
    .reduce((sum, t) => sum + t.amount, 0)
}

/** "2026-12" → "2027-01". */
function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/**
 * Amount counted toward a month's tuition ("YYYY-MM"): payments for that month plus any advance.
 * Paying more than a month's fee (e.g. two months at once) carries the extra into the following
 * months, one monthly fee at a time, so the next month already shows as paid.
 * The current monthly fee is used for every month; fee history arrives with the backend.
 */
export function paidForMonth(transactions: Transaction[], studentId: string, month: string, monthlyFee = Infinity): number {
  const months = transactions
    .filter((t) => t.kind === 'income' && t.studentId === studentId && t.forMonth && t.forMonth < month)
    .map((t) => t.forMonth!)
    .sort()
  let advance = 0
  if (months.length && Number.isFinite(monthlyFee)) {
    for (let m = months[0]; m < month; m = nextMonth(m)) {
      advance = Math.max(0, advance + paidDirectly(transactions, studentId, m) - monthlyFee)
    }
  }
  return paidDirectly(transactions, studentId, month) + advance
}

/** Fee status is derived from real payments, never stored, so it can't drift out of sync. */
export function feeStatus(student: Student, transactions: Transaction[], dueDay: number, month = monthKey()): FeeStatus {
  const paid = paidForMonth(transactions, student.id, month, student.monthlyFee)
  if (paid >= student.monthlyFee) return 'paid'
  if (paid > 0) return 'partial'
  // Students admitted this month aren't overdue yet; their first fee is still "due".
  const isCurrentMonth = month === monthKey()
  const admittedThisMonth = monthKey(student.admissionDate) === month
  if (isCurrentMonth && (new Date().getDate() <= dueDay || admittedThisMonth)) return 'due'
  return 'overdue'
}

export function outstandingFor(student: Student, transactions: Transaction[], month = monthKey()): number {
  return Math.max(0, student.monthlyFee - paidForMonth(transactions, student.id, month, student.monthlyFee))
}

/**
 * Attendance % from recorded roll calls, blended with the carried-over figure while history is thin.
 * Returns null when there is nothing to go on yet (a new student before their first roll call).
 */
export function attendancePercent(student: Student, attendance: Database['attendance']): number | null {
  let present = 0
  let total = 0
  for (const [key, marks] of Object.entries(attendance)) {
    if (!key.endsWith(`|${student.className}`)) continue
    const mark: AttendanceMark | undefined = marks[student.id]
    if (!mark) continue
    total += 1
    if (mark !== 'absent') present += 1
  }
  const base = student.attendanceBase
  if (total === 0) return base ?? null
  if (base === undefined) return Math.round((present / total) * 100)
  const BASE_WEIGHT_DAYS = 20
  return Math.round(((base / 100) * BASE_WEIGHT_DAYS + present) / (BASE_WEIGHT_DAYS + total) * 100)
}

/** "87%", or an em dash when there is no attendance yet. */
export function formatAttendance(pct: number | null): string {
  return pct === null ? '—' : `${formatCount(pct)}%`
}

export function sumByMonth(transactions: Transaction[], kind: Transaction['kind'], month: string): number {
  return transactions.filter((t) => t.kind === kind && monthKey(t.date) === month).reduce((s, t) => s + t.amount, 0)
}

/** Last `count` months of income and expense, oldest first, for charts. */
export function monthlySeries(transactions: Transaction[], count = 8) {
  const now = new Date()
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1)
    const key = monthKey(d)
    return {
      key,
      label: d.toLocaleDateString(intlLocale(), { month: 'short' }),
      income: sumByMonth(transactions, 'income', key),
      expense: sumByMonth(transactions, 'expense', key),
    }
  })
}

export function percentChange(current: number, previous: number): number | undefined {
  if (!previous) return undefined
  return Math.round(((current - previous) / previous) * 1000) / 10
}

export function isUpcoming(date: string): boolean {
  return date >= todayISO()
}

export function examStatus(date: string, hasResults: boolean): 'upcoming' | 'today' | 'completed' | 'pending' {
  const today = todayISO()
  if (date > today) return 'upcoming'
  if (date === today) return 'today'
  return hasResults ? 'completed' : 'pending'
}

export function daysUntil(iso: string): number {
  const ms = parseISODate(iso).getTime() - parseISODate(todayISO()).getTime()
  return Math.round(ms / 86_400_000)
}
