import { formatCount, intlLocale, localDigits, tr } from '../lib/locale'
import { useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, ClipboardList, Clock, FileText, Pencil, Plus, Printer, Trash2, Users } from 'lucide-react'
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Modal, PageHeader, Segmented, Select } from '../components/ui'
import { CLASSES, SUBJECTS } from '../data/constants'
import { printResults } from '../lib/documents'
import { formatDate, formatTime24, parseISODate } from '../lib/dates'
import { useToast } from '../lib/toast'
import { createExam, deleteExam, saveResults, updateExam } from '../store/actions'
import { useSettings } from '../store/hooks'
import { examStatus } from '../store/selectors'
import { useDB } from '../store/store'
import type { Exam } from '../store/types'

const STATUS_META = {
  upcoming: { label: 'Upcoming', tone: 'blue' },
  today: { label: 'Today', tone: 'amber' },
  pending: { label: 'Marks pending', tone: 'red' },
  completed: { label: 'Completed', tone: 'green' },
} as const

interface ExamDraft { name: string; className: string; subject: string; date: string; time: string; totalMarks: string; passMarks: string; type: string }
const EMPTY: ExamDraft = { name: '', className: '', subject: '', date: '', time: '10:00', totalMarks: '100', passMarks: '33', type: 'Written' }

function validate(d: ExamDraft) {
  const errors: Partial<Record<keyof ExamDraft, string>> = {}
  if (!d.name.trim()) errors.name = 'Give the exam a name'
  if (!d.className) errors.className = 'Select a class'
  if (!d.subject) errors.subject = 'Select a subject'
  if (!d.date) errors.date = 'Pick a date'
  if (!(Number(d.totalMarks) > 0)) errors.totalMarks = 'Must be more than 0'
  if (Number(d.passMarks) < 0 || Number(d.passMarks) >= Number(d.totalMarks)) errors.passMarks = 'Must be less than total marks'
  return errors
}

const toExam = (d: ExamDraft): Omit<Exam, 'id'> => ({
  name: d.name.trim(), className: d.className, subject: d.subject, date: d.date, time: d.time,
  totalMarks: Number(d.totalMarks), passMarks: Number(d.passMarks), type: d.type,
})

export default function Exams() {
  const toast = useToast()
  const exams = useDB((db) => db.exams)
  const results = useDB((db) => db.results)
  const students = useDB((db) => db.students)
  const [draft, setDraft] = useState<ExamDraft>(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [tab, setTab] = useState<'all' | 'upcoming' | 'pending' | 'completed'>('all')
  const [marksFor, setMarksFor] = useState<Exam | null>(null)
  const [deleting, setDeleting] = useState<Exam | null>(null)

  const errors = validate(draft)
  const show = (k: keyof ExamDraft) => (submitted && errors[k] ? tr(errors[k]) : undefined)
  const set = (k: keyof ExamDraft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }))

  const withStatus = useMemo(
    () => [...exams]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((e) => ({ exam: e, status: examStatus(e.date, Boolean(results[e.id] && Object.keys(results[e.id]).length)) })),
    [exams, results],
  )
  const visible = withStatus.filter(({ status }) =>
    tab === 'all' || (tab === 'upcoming' ? status === 'upcoming' || status === 'today' : status === tab))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.keys(errors).length) return
    if (editingId) {
      updateExam(editingId, toExam(draft))
      toast({ tone: 'success', title: tr("Exam updated"), description: draft.name })
    } else {
      const exam = createExam(toExam(draft))
      toast({ tone: 'success', title: tr("Exam created"), description: `${exam.name} · ${formatDate(exam.date)}` })
    }
    setDraft(EMPTY)
    setEditingId(null)
    setSubmitted(false)
  }

  const startEdit = (exam: Exam) => {
    setEditingId(exam.id)
    setSubmitted(false)
    setDraft({ name: exam.name, className: exam.className, subject: exam.subject, date: exam.date, time: exam.time, totalMarks: String(exam.totalMarks), passMarks: String(exam.passMarks), type: exam.type })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <PageHeader title={tr("Create Exam")} description={tr("Schedule exams, enter marks and print result sheets.")} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <Card className="h-fit xl:col-span-2">
          <CardHeader title={editingId ? tr("Edit exam") : tr("New exam")} description={editingId ? tr("Changes save to the schedule immediately.") : tr("Appears in the schedule as soon as you create it.")} />
          <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-5 px-5 pb-5 sm:grid-cols-2">
            <Field label={tr("Exam name")} htmlFor="ex-name" required error={show('name')} className="sm:col-span-2">
              <input id="ex-name" className="input" value={draft.name} onChange={set('name')} placeholder={tr("e.g. Weekly Model Test 09")} aria-invalid={show('name') ? true : undefined} />
            </Field>
            <Field label={tr("Class")} htmlFor="ex-class" required error={show('className')}>
              <Select id="ex-class" value={draft.className} onChange={set('className')} aria-invalid={show('className') ? true : undefined}>
                <option value="" disabled>{tr("Select")}</option>{CLASSES.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
              </Select>
            </Field>
            <Field label={tr("Subject")} htmlFor="ex-subject" required error={show('subject')}>
              <Select id="ex-subject" value={draft.subject} onChange={set('subject')} aria-invalid={show('subject') ? true : undefined}>
                <option value="" disabled>{tr("Select")}</option>{SUBJECTS.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
              </Select>
            </Field>
            <Field label={tr("Date")} htmlFor="ex-date" required error={show('date')}>
              <input id="ex-date" type="date" className="input" value={draft.date} onChange={set('date')} aria-invalid={show('date') ? true : undefined} />
            </Field>
            <Field label={tr("Start time")} htmlFor="ex-time" required>
              <input id="ex-time" type="time" className="input" value={draft.time} onChange={set('time')} />
            </Field>
            <Field label={tr("Total marks")} htmlFor="ex-total" required error={show('totalMarks')}>
              <input id="ex-total" type="number" min={1} className="input" value={draft.totalMarks} onChange={set('totalMarks')} />
            </Field>
            <Field label={tr("Pass marks")} htmlFor="ex-pass" required error={show('passMarks')}>
              <input id="ex-pass" type="number" min={0} className="input" value={draft.passMarks} onChange={set('passMarks')} aria-invalid={show('passMarks') ? true : undefined} />
            </Field>
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-[13px] font-semibold text-ink-soft">{tr("Exam type")}</legend>
              <Segmented label={tr("Exam type")} value={draft.type} onChange={(v) => setDraft((d) => ({ ...d, type: v }))} options={['Written', 'MCQ', 'Written + MCQ'].map((v) => ({ value: v, label: tr(v) }))} />
            </fieldset>
            <div className="flex justify-end gap-2.5 border-t border-line pt-5 sm:col-span-2">
              <Button variant="secondary" onClick={() => { setDraft(EMPTY); setEditingId(null); setSubmitted(false) }}>{editingId ? tr("Cancel edit") : tr("Reset")}</Button>
              <Button type="submit" icon={editingId ? Pencil : Plus}>{editingId ? tr("Save changes") : tr("Create exam")}</Button>
            </div>
          </form>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader
            title={tr("Exam schedule")}
            description={tr('{upcoming} upcoming · {pending} need marks', { upcoming: withStatus.filter((x) => x.status === 'upcoming' || x.status === 'today').length, pending: withStatus.filter((x) => x.status === 'pending').length })}
            action={<Segmented label={tr("Exam status")} value={tab} onChange={setTab} options={[{ value: 'all', label: tr("All") }, { value: 'upcoming', label: tr("Upcoming") }, { value: 'pending', label: tr("Needs marks") }, { value: 'completed', label: tr("Done") }]} />}
          />
          {visible.length === 0 ? (
            <EmptyState icon={ClipboardList} title={tr("No exams here")} body={tr("Create an exam with the form, or pick another tab.")} />
          ) : (
            <ul className="space-y-3 px-5 pb-5">
              {visible.map(({ exam, status }) => {
                const d = parseISODate(exam.date)
                const examinees = students.filter((s) => s.active && s.className === exam.className).length
                const entered = Object.keys(results[exam.id] ?? {}).length
                return (
                  <li key={exam.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-line p-4 transition hover:border-brand-200 hover:shadow-card">
                    <div className="grid w-14 shrink-0 place-items-center rounded-xl bg-brand-50 py-2 text-center text-brand-700">
                      <span className="text-lg leading-none font-bold">{formatCount(d.getDate())}</span>
                      <span className="text-[11px] font-semibold uppercase">{d.toLocaleDateString(intlLocale(), { month: 'short' })}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{exam.name}</p>
                        <Badge tone={STATUS_META[status].tone}>{tr(STATUS_META[status].label)}</Badge>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1"><FileText className="size-3.5" />{tr(exam.className)} · {tr(exam.subject)}</span>
                        <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{formatTime24(exam.time)}</span>
                        <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{tr('{n} marks', { n: exam.totalMarks })} · {tr(exam.type)}</span>
                        <span className="inline-flex items-center gap-1"><Users className="size-3.5" />{entered ? tr('{entered}/{total} marked', { entered, total: examinees }) : tr('{n} examinees', { n: examinees })}</span>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {status !== 'upcoming' && <Button size="sm" variant={status === 'pending' ? 'primary' : 'secondary'} onClick={() => setMarksFor(exam)}>{entered ? tr("Results") : tr("Enter marks")}</Button>}
                      <button type="button" aria-label={tr('Edit {name}', { name: exam.name })} onClick={() => startEdit(exam)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink"><Pencil className="size-4" /></button>
                      <button type="button" aria-label={tr('Delete {name}', { name: exam.name })} onClick={() => setDeleting(exam)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      {marksFor && <MarksModal key={marksFor.id} exam={marksFor} onClose={() => setMarksFor(null)} />}

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={tr("Delete this exam?")}
        description={deleting ? tr('{name} and any marks entered for it will be removed.', { name: deleting.name }) : undefined}
        footer={<><Button variant="secondary" onClick={() => setDeleting(null)}>{tr("Cancel")}</Button><Button variant="danger" icon={Trash2} onClick={() => { if (deleting) { const undo = deleteExam(deleting.id); toast({ tone: 'success', title: tr("Exam deleted"), action: { label: tr("Undo"), onClick: undo } }) } setDeleting(null) }}>{tr("Delete")}</Button></>}
      >
        <p className="text-sm text-muted">{tr("This cannot be undone.")}</p>
      </Modal>
    </>
  )
}

function MarksModal({ exam, onClose }: { exam: Exam; onClose: () => void }) {
  const toast = useToast()
  const settings = useSettings()
  const allStudents = useDB((db) => db.students)
  const saved = useDB((db) => db.results[exam.id])
  const students = useMemo(() => allStudents.filter((s) => s.active && s.className === exam.className), [allStudents, exam.className])
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    Object.fromEntries(students.map((s) => [s.id, saved?.[s.id] != null ? String(saved[s.id]) : ''])))

  const invalid = Object.values(marks).some((v) => v !== '' && (Number(v) < 0 || Number(v) > exam.totalMarks))
  const entered = Object.values(marks).filter((v) => v !== '')
  const passed = entered.filter((v) => Number(v) >= exam.passMarks).length
  const average = entered.length ? Math.round(entered.reduce((s, v) => s + Number(v), 0) / entered.length) : 0

  const save = () => {
    const clean = Object.fromEntries(Object.entries(marks).filter(([, v]) => v !== '').map(([k, v]) => [k, Number(v)]))
    saveResults(exam.id, clean)
    toast({ tone: 'success', title: tr("Marks saved"), description: tr('{n} students · {passed} passed', { n: entered.length, passed }) })
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={tr('Marks — {name}', { name: exam.name })}
      description={`${tr(exam.className)} · ${tr(exam.subject)} · ${tr('out of {total} (pass {pass})', { total: exam.totalMarks, pass: exam.passMarks })}`}
      footer={
        <>
          <Button variant="secondary" icon={Printer} disabled={!entered.length} onClick={() => printResults(exam, students.map((s) => ({ student: s, marks: marks[s.id] === '' ? undefined : Number(marks[s.id]) })), settings)}>{tr("Print")}</Button>
          <Button disabled={invalid} onClick={save}>{tr("Save marks")}</Button>
        </>
      }
    >
      {students.length === 0 ? (
        <EmptyState icon={Users} title={tr("No students in this class")} body={tr('Admit students to {className} to enter marks.', { className: tr(exam.className) })} />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-3 rounded-xl bg-gray-50 p-3 text-center text-[13px]">
            <div><p className="text-muted">{tr("Entered")}</p><p className="font-semibold">{formatCount(entered.length)}/{formatCount(students.length)}</p></div>
            <div><p className="text-muted">{tr("Passed")}</p><p className="font-semibold text-emerald-700">{formatCount(passed)}</p></div>
            <div><p className="text-muted">{tr("Average")}</p><p className="font-semibold">{localDigits(String(average))}</p></div>
          </div>
          <ul className="divide-y divide-line">
            {students.map((s) => {
              const value = marks[s.id]
              const bad = value !== '' && (Number(value) < 0 || Number(value) > exam.totalMarks)
              return (
                <li key={s.id} className="flex items-center gap-3 py-2.5">
                  <Avatar name={s.name} src={s.photo} size="sm" />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{s.name}</p><p className="text-xs text-muted">{s.id}</p></div>
                  {value !== '' && !bad && <Badge tone={Number(value) >= exam.passMarks ? 'green' : 'red'}>{Number(value) >= exam.passMarks ? tr("Pass") : tr("Fail")}</Badge>}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={exam.totalMarks}
                    aria-label={tr('Marks for {name}', { name: s.name })}
                    aria-invalid={bad || undefined}
                    placeholder="—"
                    value={value}
                    onChange={(e) => setMarks((m) => ({ ...m, [s.id]: e.target.value }))}
                    className="input h-9 w-20 text-center"
                  />
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Modal>
  )
}
