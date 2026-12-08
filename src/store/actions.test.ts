import { beforeEach, describe, expect, it } from 'vitest'
import { monthKey } from '../lib/dates'
import {
  admitStudent, buySmsCredits, collectTuition, deleteExam, deleteStudent, deleteTransaction, InsufficientCreditsError, saveResults, sendSms,
  type NewStudent,
} from './actions'
import { feeStatus } from './selectors'
import { getState, resetToDemoData } from './store'

const newStudent = (patch: Partial<NewStudent> = {}): NewStudent => ({
  name: 'Rafsan Chowdhury', className: 'Class 9', subjects: ['Physics'], classTime: '04:00 PM – 06:00 PM',
  school: 'Test School', dateOfBirth: '2011-03-14', gender: 'male', religion: 'Islam', bloodGroup: 'B+',
  phone: '01712345678', whatsapp: '01712345678', presentAddress: 'Dhaka', permanentAddress: 'Dhaka',
  guardianName: 'Kamal Chowdhury', guardianPhone1: '01812345678', guardianPhone2: '',
  admissionFee: 2000, monthlyFee: 3000, admissionDate: '2026-12-08', referredBy: '', course: 'SSC', courseClass: 'Class 9',
  ...patch,
})

beforeEach(() => resetToDemoData())

describe('admitStudent', () => {
  it('adds the student with the next registration ID and books the admission fee', () => {
    const before = getState()
    const student = admitStudent(newStudent(), 'bKash')
    const after = getState()

    expect(after.students[0]).toBe(student)
    expect(after.students).toHaveLength(before.students.length + 1)
    expect(after.regCounter).toBe(before.regCounter + 1)
    expect(student.id).toMatch(/^REG-\d{4}-\d{4}$/)
    expect(student.attendanceBase).toBeUndefined()

    const fee = after.transactions.find((t) => t.studentId === student.id)
    expect(fee).toMatchObject({ kind: 'income', category: 'Admission fee', amount: 2000, method: 'bKash' })
  })

  it('books nothing when there is no admission fee', () => {
    const before = getState().transactions.length
    admitStudent(newStudent({ admissionFee: 0 }))
    expect(getState().transactions).toHaveLength(before)
  })
})

describe('collectTuition', () => {
  it('records income for the month and flips the student to paid', () => {
    const student = admitStudent(newStudent())
    const month = monthKey()

    collectTuition({ student, amount: 1000, method: 'Cash', forMonth: month })
    expect(feeStatus(student, getState().transactions, 10, month)).toBe('partial')

    const t = collectTuition({ student, amount: 2000, method: 'Nagad', forMonth: month, txnId: ' ab12cd34ef ' })
    expect(t.txnId).toBe('AB12CD34EF')
    expect(feeStatus(student, getState().transactions, 10, month)).toBe('paid')
  })
})

describe('undoable deletes', () => {
  it('removes an entry and Undo puts it back in its original place', () => {
    const original = getState().transactions
    const target = original[3]

    const undo = deleteTransaction(target.id)
    expect(getState().transactions.find((t) => t.id === target.id)).toBeUndefined()

    undo()
    expect(getState().transactions).toEqual(original)
    undo() // a second click must not duplicate it
    expect(getState().transactions).toEqual(original)
  })

  it('restores a deleted student', () => {
    const original = getState().students
    const undo = deleteStudent(original[0].id)
    expect(getState().students).toHaveLength(original.length - 1)
    undo()
    expect(getState().students).toEqual(original)
  })

  it('brings an exam back together with its marks', () => {
    const exam = getState().exams[0]
    saveResults(exam.id, { 'REG-X': 77 })
    const undo = deleteExam(exam.id)
    expect(getState().results[exam.id]).toBeUndefined()
    undo()
    expect(getState().exams.find((e) => e.id === exam.id)).toEqual(exam)
    expect(getState().results[exam.id]).toEqual({ 'REG-X': 77 })
  })

  it('does nothing for an unknown id', () => {
    const before = getState()
    deleteTransaction('NOPE')()
    expect(getState().transactions).toEqual(before.transactions)
  })
})

describe('SMS credits', () => {
  it('deducts credits and logs the campaign', () => {
    const before = getState().smsBalance
    sendSms({ title: 'Test', audience: 'All', message: 'Hello', recipients: 10, credits: 10 })
    expect(getState().smsBalance).toBe(before - 10)
    expect(getState().smsCampaigns[0]).toMatchObject({ title: 'Test', credits: 10 })
  })

  it('refuses to send without enough credits and changes nothing', () => {
    const before = getState()
    expect(() => sendSms({ title: 'Too big', audience: 'All', message: 'Hi', recipients: 1, credits: before.smsBalance + 1 }))
      .toThrow(InsufficientCreditsError)
    expect(getState()).toBe(before)
  })

  it('adds purchased credits and books the cost as an expense', () => {
    const before = getState()
    buySmsCredits({ name: 'Starter', credits: 1000, price: 350 }, 'Card')
    const after = getState()
    expect(after.smsBalance).toBe(before.smsBalance + 1000)
    expect(after.transactions[0]).toMatchObject({ kind: 'expense', amount: 350, method: 'Bank' })
  })
})
