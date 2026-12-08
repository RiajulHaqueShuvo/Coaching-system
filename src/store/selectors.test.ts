import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  attendancePercent, examStatus, feeStatus, formatAttendance, outstandingFor, paidForMonth, percentChange, sumByMonth,
} from './selectors'
import type { Database, Student, Transaction } from './types'

const student = (patch: Partial<Student> = {}): Student => ({
  id: 'REG-1', name: 'Test Student', className: 'Class 9', subjects: [], classTime: '', school: '', dateOfBirth: '',
  gender: 'male', religion: '', bloodGroup: '', phone: '', whatsapp: '', presentAddress: '', permanentAddress: '',
  guardianName: '', guardianPhone1: '', guardianPhone2: '', admissionFee: 2000, monthlyFee: 3000,
  admissionDate: '2026-01-10', referredBy: '', course: '', courseClass: '', active: true, attendanceBase: 90,
  ...patch,
})

const payment = (patch: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36), kind: 'income', title: 'Tuition', category: 'Tuition fee', method: 'Cash',
  amount: 0, date: '2026-12-05', by: 'Admin', studentId: 'REG-1', forMonth: '2026-12', ...patch,
})

/** Pin "today" so due/overdue rules are deterministic. */
function setToday(iso: string) {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(`${iso}T10:00:00`))
}
afterEach(() => vi.useRealTimers())

describe('paidForMonth', () => {
  it('adds only this student’s tuition income for that month', () => {
    const txns = [
      payment({ amount: 1000 }),
      payment({ amount: 500 }),
      payment({ amount: 3000, forMonth: '2026-11' }),          // another month
      payment({ amount: 9999, studentId: 'REG-2' }),           // another student
      payment({ amount: 700, kind: 'expense' }),               // not income
    ]
    expect(paidForMonth(txns, 'REG-1', '2026-12')).toBe(1500)
  })
})

describe('advance payments', () => {
  it('carries an overpayment into the next months, one fee at a time', () => {
    const txns = [payment({ amount: 7500, forMonth: '2026-10' })] // monthly fee is 3,000
    expect(paidForMonth(txns, 'REG-1', '2026-10', 3000)).toBe(7500)
    expect(paidForMonth(txns, 'REG-1', '2026-11', 3000)).toBe(4500)
    expect(paidForMonth(txns, 'REG-1', '2026-12', 3000)).toBe(1500)
    expect(paidForMonth(txns, 'REG-1', '2027-01', 3000)).toBe(0)
  })

  it('marks the next month paid when two months were paid at once', () => {
    const fee = student().monthlyFee
    const txns = [payment({ amount: fee * 2, forMonth: '2026-11' })]
    expect(feeStatus(student(), txns, 10, '2026-12')).toBe('paid')
    expect(outstandingFor(student(), txns, '2026-12')).toBe(0)
    expect(outstandingFor(student(), txns, '2027-01')).toBe(fee)
  })

  it('uses a partial advance and leaves the rest due', () => {
    const fee = student().monthlyFee
    const txns = [payment({ amount: fee + 1000, forMonth: '2026-11' })]
    expect(feeStatus(student(), txns, 10, '2026-12')).toBe('partial')
    expect(outstandingFor(student(), txns, '2026-12')).toBe(fee - 1000)
  })

  it('does not create an advance when an earlier month was underpaid', () => {
    const fee = student().monthlyFee
    const txns = [payment({ amount: 500, forMonth: '2026-10' }), payment({ amount: fee, forMonth: '2026-11' })]
    expect(outstandingFor(student(), txns, '2026-12')).toBe(fee)
  })

  it('crosses the year end', () => {
    const fee = student().monthlyFee
    const txns = [payment({ amount: fee * 2, forMonth: '2026-12' })]
    expect(outstandingFor(student(), txns, '2027-01')).toBe(0)
  })
})

describe('feeStatus', () => {
  it('is paid once payments reach the monthly fee', () => {
    expect(feeStatus(student(), [payment({ amount: 3000 })], 10, '2026-12')).toBe('paid')
  })

  it('is partial when something but not everything is paid', () => {
    expect(feeStatus(student(), [payment({ amount: 1000 })], 10, '2026-12')).toBe('partial')
  })

  it('is due (not overdue) on or before the due day of the current month', () => {
    setToday('2026-12-10')
    expect(feeStatus(student(), [], 10, '2026-12')).toBe('due')
  })

  it('is overdue after the due day', () => {
    setToday('2026-12-11')
    expect(feeStatus(student(), [], 10, '2026-12')).toBe('overdue')
  })

  it('never marks a student admitted this month as overdue', () => {
    setToday('2026-12-20')
    expect(feeStatus(student({ admissionDate: '2026-12-15' }), [], 10, '2026-12')).toBe('due')
  })

  it('treats an unpaid past month as overdue', () => {
    setToday('2026-12-02')
    expect(feeStatus(student(), [], 10, '2026-11')).toBe('overdue')
  })
})

describe('outstandingFor', () => {
  it('is the unpaid remainder and never negative', () => {
    expect(outstandingFor(student(), [payment({ amount: 1200 })], '2026-12')).toBe(1800)
    expect(outstandingFor(student(), [payment({ amount: 5000 })], '2026-12')).toBe(0)
  })
})

describe('attendancePercent', () => {
  const roll = (entries: Record<string, 'present' | 'absent' | 'late'>[]): Database['attendance'] =>
    Object.fromEntries(entries.map((marks, i) => [`2026-12-${String(i + 1).padStart(2, '0')}|Class 9`, marks]))

  it('shows the carried-over figure before any roll call', () => {
    expect(attendancePercent(student({ attendanceBase: 82 }), {})).toBe(82)
  })

  it('returns null for a new student with no roll call yet', () => {
    expect(attendancePercent(student({ attendanceBase: undefined }), {})).toBeNull()
  })

  it('uses only real roll calls for a new student; late counts as present', () => {
    const attendance = roll([{ 'REG-1': 'present' }, { 'REG-1': 'late' }, { 'REG-1': 'absent' }, { 'REG-1': 'present' }])
    expect(attendancePercent(student({ attendanceBase: undefined }), attendance)).toBe(75)
  })

  it('blends roll calls with the carried-over figure', () => {
    // 20 "days" at 100% + 1 absence → 20 / 21 ≈ 95%
    expect(attendancePercent(student({ attendanceBase: 100 }), roll([{ 'REG-1': 'absent' }]))).toBe(95)
  })

  it('ignores other classes and days the student was not on the roll', () => {
    const attendance = { '2026-12-01|Class 10': { 'REG-1': 'absent' as const }, '2026-12-02|Class 9': { 'REG-2': 'absent' as const } }
    expect(attendancePercent(student({ attendanceBase: 88 }), attendance)).toBe(88)
  })

  it('formats null as a dash', () => {
    expect(formatAttendance(null)).toBe('—')
    expect(formatAttendance(91)).toBe('91%')
  })
})

describe('money summaries', () => {
  it('sums income and expense separately by calendar month', () => {
    const txns = [
      payment({ amount: 100, date: '2026-12-01' }),
      payment({ amount: 200, date: '2026-12-31' }),
      payment({ amount: 400, date: '2026-11-30' }),
      payment({ amount: 50, date: '2026-12-15', kind: 'expense' }),
    ]
    expect(sumByMonth(txns, 'income', '2026-12')).toBe(300)
    expect(sumByMonth(txns, 'expense', '2026-12')).toBe(50)
  })

  it('reports percent change to one decimal, or nothing without a baseline', () => {
    expect(percentChange(110, 100)).toBe(10)
    expect(percentChange(50, 200)).toBe(-75)
    expect(percentChange(1, 3)).toBe(-66.7)
    expect(percentChange(100, 0)).toBeUndefined()
  })
})

describe('examStatus', () => {
  it('classifies exams around today', () => {
    setToday('2026-12-08')
    expect(examStatus('2026-12-09', false)).toBe('upcoming')
    expect(examStatus('2026-12-08', false)).toBe('today')
    expect(examStatus('2026-12-01', true)).toBe('completed')
    expect(examStatus('2026-12-01', false)).toBe('pending')
  })
})
