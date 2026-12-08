import { useMemo } from 'react'
import { monthKey } from '../lib/dates'
import { attendancePercent, feeStatus, outstandingFor, paidForMonth } from './selectors'
import { useDB } from './store'
import type { FeeStatus, Student } from './types'

export interface StudentRow {
  student: Student
  status: FeeStatus
  paid: number
  due: number
  attendance: number | null
}

/** Students joined with their live fee status and attendance for a month. */
export function useStudentRows(month = monthKey()): StudentRow[] {
  const students = useDB((db) => db.students)
  const transactions = useDB((db) => db.transactions)
  const attendance = useDB((db) => db.attendance)
  const dueDay = useDB((db) => db.settings.feeDueDay)

  return useMemo(
    () =>
      students.map((student) => ({
        student,
        status: feeStatus(student, transactions, dueDay, month),
        paid: paidForMonth(transactions, student.id, month, student.monthlyFee),
        due: outstandingFor(student, transactions, month),
        attendance: attendancePercent(student, attendance),
      })),
    [students, transactions, attendance, dueDay, month],
  )
}

export function useSettings() {
  return useDB((db) => db.settings)
}
