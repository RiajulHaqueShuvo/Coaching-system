import { todayISO } from '../lib/dates'
import { getState, setState } from './store'
import type {
  AttendanceMark, Database, Exam, LiveSession, Notice, PaymentMethod, Recording, Settings, SmsCampaign, Student, Transaction,
} from './types'
import { RECORDING_HUES } from '../data/constants'

/** All writes go through these functions — the one place to swap in real API calls later. */

const uid = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 36 ** 2).toString(36).toUpperCase()}`
const adminName = () => getState().settings.adminName

/* ───────────────────────── Undoable deletes ───────────────────────── */

/** Puts a deleted record back exactly where it was. Calling it twice is harmless. */
export type Undo = () => void

type ListKey = 'students' | 'transactions' | 'exams' | 'notices' | 'liveSessions' | 'recordings'
type Item<K extends ListKey> = Database[K][number]

function removeItem<K extends ListKey>(key: K, id: string): { item?: Item<K>; undo: Undo } {
  const list = getState()[key] as Item<K>[]
  const index = list.findIndex((x) => x.id === id)
  if (index === -1) return { undo: () => {} }
  const item = list[index]
  setState((db) => ({ ...db, [key]: (db[key] as Item<K>[]).filter((x) => x.id !== id) }))
  const undo = () => setState((db) => {
    const current = db[key] as Item<K>[]
    if (current.some((x) => x.id === id)) return db
    const at = Math.min(index, current.length)
    return { ...db, [key]: [...current.slice(0, at), item, ...current.slice(at)] }
  })
  return { item, undo }
}

/* ───────────────────────── Students & admission ───────────────────────── */

export function nextRegistrationId(): string {
  return `REG-${new Date().getFullYear()}-${String(getState().regCounter).padStart(4, '0')}`
}

export type NewStudent = Omit<Student, 'id' | 'active' | 'attendanceBase'>

/** Creates the student and books the admission fee as income in one step. */
export function admitStudent(input: NewStudent, method: PaymentMethod = 'Cash'): Student {
  const id = nextRegistrationId()
  const student: Student = { ...input, id, active: true }
  setState((db) => ({
    ...db,
    regCounter: db.regCounter + 1,
    students: [student, ...db.students],
    transactions: input.admissionFee > 0
      ? [{ id: uid('INV'), kind: 'income', title: `Admission fee — ${student.name}`, category: 'Admission fee', method, amount: input.admissionFee, date: input.admissionDate || todayISO(), by: adminName(), studentId: id }, ...db.transactions]
      : db.transactions,
  }))
  return student
}

export function updateStudent(id: string, patch: Partial<Student>): void {
  setState((db) => ({ ...db, students: db.students.map((s) => (s.id === id ? { ...s, ...patch } : s)) }))
}

export function setStudentActive(id: string, active: boolean): void {
  updateStudent(id, { active })
}

/** Hard delete keeps payments (they are part of the accounts) but removes the student record. */
export function deleteStudent(id: string): Undo {
  return removeItem('students', id).undo
}

/* ───────────────────────── Money ───────────────────────── */

export function collectTuition(args: { student: Student; amount: number; method: PaymentMethod; forMonth: string; txnId?: string }): Transaction {
  const t: Transaction = {
    id: uid('INV'), kind: 'income', title: `Monthly tuition — ${args.student.name}`, category: 'Tuition fee',
    method: args.method, amount: args.amount, date: todayISO(), by: adminName(), studentId: args.student.id,
    forMonth: args.forMonth, txnId: args.txnId?.trim().toUpperCase() || undefined,
  }
  setState((db) => ({ ...db, transactions: [t, ...db.transactions] }))
  return t
}

export function addTransaction(input: Omit<Transaction, 'id' | 'by'>): Transaction {
  const t: Transaction = { ...input, id: uid(input.kind === 'income' ? 'INV' : 'EXP'), by: adminName() }
  setState((db) => ({ ...db, transactions: [t, ...db.transactions] }))
  return t
}

export function deleteTransaction(id: string): Undo {
  return removeItem('transactions', id).undo
}

/* ───────────────────────── Exams ───────────────────────── */

export function createExam(input: Omit<Exam, 'id'>): Exam {
  const exam = { ...input, id: uid('EX') }
  setState((db) => ({ ...db, exams: [exam, ...db.exams] }))
  return exam
}

export function updateExam(id: string, patch: Partial<Exam>): void {
  setState((db) => ({ ...db, exams: db.exams.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
}

export function deleteExam(id: string): Undo {
  const savedResults = getState().results[id]
  const { undo } = removeItem('exams', id)
  setState((db) => {
    const { [id]: _removed, ...results } = db.results
    return { ...db, results }
  })
  return () => {
    undo()
    if (savedResults) setState((db) => ({ ...db, results: { ...db.results, [id]: savedResults } }))
  }
}

export function saveResults(examId: string, marks: Record<string, number>): void {
  setState((db) => ({ ...db, results: { ...db.results, [examId]: marks } }))
}

/* ───────────────────────── Attendance ───────────────────────── */

export const attendanceKey = (date: string, className: string) => `${date}|${className}`

export function saveAttendance(date: string, marksByClass: Record<string, Record<string, AttendanceMark>>): void {
  setState((db) => {
    const attendance = { ...db.attendance }
    for (const [className, marks] of Object.entries(marksByClass)) {
      if (Object.keys(marks).length) attendance[attendanceKey(date, className)] = marks
    }
    return { ...db, attendance }
  })
}

/* ───────────────────────── SMS ───────────────────────── */

export class InsufficientCreditsError extends Error {}

export function sendSms(campaign: Omit<SmsCampaign, 'id' | 'sentAt'>): SmsCampaign {
  if (campaign.credits > getState().smsBalance) throw new InsufficientCreditsError('Not enough SMS credits')
  const sent: SmsCampaign = { ...campaign, id: uid('C'), sentAt: new Date().toISOString() }
  setState((db) => ({ ...db, smsBalance: db.smsBalance - campaign.credits, smsCampaigns: [sent, ...db.smsCampaigns] }))
  return sent
}

export function buySmsCredits(pack: { name: string; credits: number; price: number }, via: string): void {
  setState((db) => ({
    ...db,
    smsBalance: db.smsBalance + pack.credits,
    smsPurchases: [{ id: uid('SMSP'), pack: pack.name, credits: pack.credits, amount: pack.price, via, date: todayISO() }, ...db.smsPurchases],
    transactions: [{ id: uid('EXP'), kind: 'expense', title: `SMS credits — ${pack.name} pack`, category: 'Marketing', method: via === 'Card' ? 'Bank' : (via as PaymentMethod), amount: pack.price, date: todayISO(), by: db.settings.adminName }, ...db.transactions],
  }))
}

/* ───────────────────────── Notices ───────────────────────── */

export function publishNotice(input: Pick<Notice, 'title' | 'body' | 'audience' | 'priority'>): Notice {
  const notice: Notice = { ...input, id: uid('N'), createdAt: new Date().toISOString(), pinned: false, read: true }
  setState((db) => ({ ...db, notices: [notice, ...db.notices] }))
  return notice
}

export function updateNotice(id: string, patch: Partial<Notice>): void {
  setState((db) => ({ ...db, notices: db.notices.map((n) => (n.id === id ? { ...n, ...patch } : n)) }))
}

export function deleteNotice(id: string): Undo {
  return removeItem('notices', id).undo
}

export function markAllNoticesRead(): void {
  if (getState().notices.every((n) => n.read)) return
  setState((db) => ({ ...db, notices: db.notices.map((n) => ({ ...n, read: true })) }))
}

/* ───────────────────────── Live classes & recordings ───────────────────────── */

export function scheduleLiveClass(input: Omit<LiveSession, 'id' | 'status' | 'attendees'>): void {
  setState((db) => ({ ...db, liveSessions: [...db.liveSessions, { ...input, id: uid('L'), status: 'scheduled', attendees: 0 }] }))
}

export function startLiveClass(id: string): void {
  const now = new Date().toISOString()
  setState((db) => ({
    ...db,
    liveSessions: db.liveSessions.map((s) => (s.id === id ? { ...s, status: 'live', startedAt: now, startsAt: now } : s)),
  }))
}

/** Ending a recorded class files its recording in the library automatically. */
export function endLiveClass(id: string): Recording | undefined {
  const session = getState().liveSessions.find((s) => s.id === id)
  if (!session) return undefined
  const elapsedSec = session.startedAt ? Math.max(60, Math.round((Date.now() - new Date(session.startedAt).getTime()) / 1000)) : session.durationMin * 60
  const attendees = session.attendees || Math.round(session.capacity * 0.8)
  const recording: Recording | undefined = session.record
    ? {
        id: uid('R'), title: session.title, teacher: session.teacher, className: session.className,
        durationSec: elapsedSec, views: 0, date: todayISO(), sizeMb: Math.round(elapsedSec * 0.18),
        published: false, hue: RECORDING_HUES[getState().recordings.length % RECORDING_HUES.length],
      }
    : undefined
  setState((db) => ({
    ...db,
    liveSessions: db.liveSessions.map((s) => (s.id === id ? { ...s, status: 'ended', attendees } : s)),
    recordings: recording ? [recording, ...db.recordings] : db.recordings,
  }))
  return recording
}

export function deleteLiveSession(id: string): Undo {
  return removeItem('liveSessions', id).undo
}

export function addRecording(input: Omit<Recording, 'id' | 'hue' | 'views'>): void {
  setState((db) => ({
    ...db,
    recordings: [{ ...input, id: uid('R'), views: 0, hue: RECORDING_HUES[db.recordings.length % RECORDING_HUES.length] }, ...db.recordings],
  }))
}

export function updateRecording(id: string, patch: Partial<Recording>): void {
  setState((db) => ({ ...db, recordings: db.recordings.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
}

export function deleteRecording(id: string): Undo {
  return removeItem('recordings', id).undo
}

/* ───────────────────────── Settings & subscription ───────────────────────── */

export function updateSettings(patch: Partial<Settings>): void {
  setState((db) => ({ ...db, settings: { ...db.settings, ...patch } }))
}

export function changePlan(plan: Settings['plan'], cycle: Settings['billingCycle'], amount: number, planName: string): void {
  setState((db) => ({
    ...db,
    settings: { ...db.settings, plan, billingCycle: cycle },
    invoices: [{ id: uid('INV'), date: todayISO(), plan: planName, cycle, amount }, ...db.invoices],
  }))
}

export function markNotificationsSeen(): void {
  setState((db) => ({ ...db, notificationsSeenAt: new Date().toISOString() }))
}

