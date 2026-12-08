import { intlLocale, localDigits, localTimeText, tr } from '../lib/locale'
import { useEffect, useMemo, useState } from 'react'
import { CheckCheck, CircleCheck, Clock, Save, UserCheck, Users, UserX } from 'lucide-react'
import { Avatar, Button, Card, EmptyState, PageHeader, SearchInput, Select, StatCard } from '../components/ui'
import { CLASSES } from '../data/constants'
import { parseISODate, todayISO } from '../lib/dates'
import { useToast } from '../lib/toast'
import { smsCredits } from '../lib/sms'
import { cn } from '../lib/utils'
import { attendanceKey, InsufficientCreditsError, saveAttendance, sendSms } from '../store/actions'
import { useStudentRows } from '../store/hooks'
import { useDB } from '../store/store'
import type { AttendanceMark } from '../store/types'

const ABSENT_MESSAGE = 'Dear Guardian, your child was absent from class today. Please contact us if anything is wrong.'

const MARKS: { value: AttendanceMark; label: string; active: string }[] = [
  { value: 'present', label: 'Present', active: 'bg-emerald-500 text-white border-emerald-500' },
  { value: 'late', label: 'Late', active: 'bg-amber-500 text-white border-amber-500' },
  { value: 'absent', label: 'Absent', active: 'bg-red-500 text-white border-red-500' },
]

export default function Attendance() {
  const toast = useToast()
  const rows = useStudentRows()
  const attendance = useDB((db) => db.attendance)
  const [className, setClassName] = useState('')
  const [date, setDate] = useState(todayISO)
  const [query, setQuery] = useState('')
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({})
  const [notifyAbsent, setNotifyAbsent] = useState(true)
  const [saving, setSaving] = useState(false)

  const roster = useMemo(
    () => rows.filter(({ student: s }) => s.active && (!className || s.className === className)),
    [rows, className],
  )
  const visible = roster.filter(({ student: s }) => s.name.toLowerCase().includes(query.toLowerCase()) || s.id.toLowerCase().includes(query.toLowerCase()))

  // Load whatever was already saved for this date so re-opening a day shows its roll call.
  const savedForDate = useMemo(() => {
    const merged: Record<string, AttendanceMark> = {}
    for (const c of CLASSES) Object.assign(merged, attendance[attendanceKey(date, c)] ?? {})
    return merged
  }, [attendance, date])
  useEffect(() => setMarks(savedForDate), [savedForDate])

  const alreadySaved = roster.some(({ student }) => savedForDate[student.id])
  const isDirty = roster.some(({ student }) => marks[student.id] !== savedForDate[student.id])

  const tally = roster.reduce((t, { student }) => {
    const m = marks[student.id]
    if (m) t[m] += 1
    else t.unmarked += 1
    return t
  }, { present: 0, absent: 0, late: 0, unmarked: 0 })

  const markAll = (mark: AttendanceMark) => setMarks((m) => ({ ...m, ...Object.fromEntries(visible.map(({ student }) => [student.id, mark])) }))

  const save = async () => {
    setSaving(true)
    await new Promise((r) => setTimeout(r, 300))
    const byClass: Record<string, Record<string, AttendanceMark>> = {}
    for (const { student } of roster) {
      const m = marks[student.id]
      if (!m) continue
      ;(byClass[student.className] ??= {})[student.id] = m
    }
    saveAttendance(date, byClass)

    const absentees = roster.filter(({ student }) => marks[student.id] === 'absent' && !(savedForDate[student.id] === 'absent'))
    let smsNote = ''
    if (notifyAbsent && absentees.length) {
      try {
        sendSms({
          // Stored in English with an ISO date; the SMS page shows it in the reader's language.
          title: 'Absent alert',
          audience: `${absentees.length} guardian(s) · ${date}`,
          message: tr(ABSENT_MESSAGE),
          recipients: absentees.length,
          credits: smsCredits(tr(ABSENT_MESSAGE), absentees.length),
        })
        smsNote = ' ' + tr('SMS sent to {n} guardian(s).', { n: absentees.length })
      } catch (error) {
        if (error instanceof InsufficientCreditsError) smsNote = ' ' + tr('SMS not sent: not enough credits.')
        else throw error
      }
    }
    setSaving(false)
    toast({ tone: 'success', title: tr("Attendance saved"), description: tr('{present} of {total} present.', { present: tally.present + tally.late, total: roster.length }) + smsNote })
  }

  return (
    <>
      <PageHeader
        title={tr("Student Attendance")}
        description={tr("Mark daily attendance by class. Guardians of absent students can be notified instantly.")}
        actions={<Button icon={Save} loading={saving} disabled={!isDirty} onClick={save}>{alreadySaved ? tr("Update attendance") : tr("Save attendance")}</Button>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        <StatCard label={tr("Present")} value={String(tally.present)} icon={UserCheck} tone="green" />
        <StatCard label={tr("Late")} value={String(tally.late)} icon={Clock} tone="amber" />
        <StatCard label={tr("Absent")} value={String(tally.absent)} icon={UserX} tone="rose" />
        <StatCard label={tr("Not marked")} value={String(tally.unmarked)} icon={CheckCheck} tone="sky" />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <div className="grid grid-cols-2 gap-3 lg:w-96">
            <Select value={className} onChange={(e) => setClassName(e.target.value)} aria-label={tr("Class")} className="h-10">
              <option value="">{tr("All classes")}</option>{CLASSES.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
            </Select>
            <input type="date" value={date} max={todayISO()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={tr("Date")} className="input h-10" />
          </div>
          <SearchInput value={query} onChange={setQuery} placeholder={tr("Find a student…")} />
          <div className="flex gap-2 lg:ml-auto">
            <Button size="sm" variant="secondary" icon={CheckCheck} onClick={() => markAll('present')} disabled={!visible.length}>{tr("Mark all present")}</Button>
            <Button size="sm" variant="ghost" onClick={() => setMarks(savedForDate)} disabled={!isDirty}>{tr("Undo changes")}</Button>
          </div>
        </div>

        {alreadySaved && (
          <p className="flex items-center gap-2 border-b border-line bg-emerald-50/60 px-5 py-2.5 text-[13px] text-emerald-700">
            <CircleCheck className="size-4" /> {tr("Attendance for this day is already saved. Changes will update it.")}
          </p>
        )}

        {visible.length === 0 ? (
          <EmptyState icon={Users} title={tr("No students")} body={roster.length ? tr("No one matches your search.") : tr("There are no active students in this class.")} />
        ) : (
          <ul className="divide-y divide-line">
            {visible.map(({ student: s, attendance: pct }, i) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition hover:bg-gray-50/60 sm:px-5">
                <span className="w-6 text-xs font-semibold text-subtle tabular-nums">{localDigits(String(i + 1).padStart(2, '0'))}</span>
                <Avatar name={s.name} src={s.photo} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{s.name}</p>
                  <p className="text-xs text-muted">{tr(s.className)} · {localTimeText(s.classTime)} · {pct === null ? tr("new student") : tr('{n}% overall', { n: pct })}</p>
                </div>
                <div role="radiogroup" aria-label={tr('Attendance for {name}', { name: s.name })} className="flex gap-1.5">
                  {MARKS.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      role="radio"
                      aria-checked={marks[s.id] === m.value}
                      onClick={() => setMarks((all) => ({ ...all, [s.id]: m.value }))}
                      className={cn('h-8 rounded-lg border px-3 text-xs font-semibold transition', marks[s.id] === m.value ? m.active : 'border-line bg-white text-muted hover:bg-gray-50 hover:text-ink')}
                    >
                      {tr(m.label)}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-gray-50/60 px-5 py-3.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-ink-soft">
            <input type="checkbox" checked={notifyAbsent} onChange={(e) => setNotifyAbsent(e.target.checked)} className="size-4 accent-brand-600" />
            {tr("Send SMS to guardians of absent students (1 credit each)")}
          </label>
          <span className="text-xs text-muted">{tr('{n} students', { n: roster.length })} · {parseISODate(date).toLocaleDateString(intlLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </div>
      </Card>
    </>
  )
}
