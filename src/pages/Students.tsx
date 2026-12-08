import { formatCount, localTimeText, tr } from '../lib/locale'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Banknote, ChevronLeft, ChevronRight, Download, Eye, MessageSquare, Pencil, Phone, Trash2, UserCheck, UserPlus, Users, UserX,
} from 'lucide-react'
import { Avatar, Badge, Button, Card, EmptyState, Modal, PageHeader, ProgressBar, SearchInput, Segmented, Select } from '../components/ui'
import { CLASSES, FEE_STATUS_META } from '../data/constants'
import { formatDate } from '../lib/dates'
import { downloadCsv } from '../lib/export'
import { useToast } from '../lib/toast'
import { cn, formatTaka } from '../lib/utils'
import { deleteStudent, setStudentActive } from '../store/actions'
import { useStudentRows, type StudentRow } from '../store/hooks'
import { formatAttendance } from '../store/selectors'
import { useDB } from '../store/store'

type StatusFilter = 'all' | 'active' | 'inactive' | 'due'
const PAGE_SIZE = 8

export default function Students() {
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const rowsAll = useStudentRows()
  const results = useDB((db) => db.results)
  const exams = useDB((db) => db.exams)

  const query = params.get('q') ?? ''
  const setQuery = (q: string) => setParams(q ? { q } : {}, { replace: true })
  const [classFilter, setClassFilter] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<StudentRow | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rowsAll.filter(({ student: s, status: fee }) => {
      if (classFilter && s.className !== classFilter) return false
      if (status === 'active' && !s.active) return false
      if (status === 'inactive' && s.active) return false
      if (status === 'due' && (fee === 'paid' || !s.active)) return false
      return !q || [s.name, s.id, s.phone, s.guardianName, s.guardianPhone1].some((v) => v.toLowerCase().includes(q))
    })
  }, [rowsAll, query, classFilter, status])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.has(r.student.id))
  const viewing = rowsAll.find((r) => r.student.id === viewingId)

  const toggleRow = (id: string) => setSelected((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const toggleAll = () => setSelected((prev) => {
    const next = new Set(prev)
    rows.forEach((r) => (allOnPageSelected ? next.delete(r.student.id) : next.add(r.student.id)))
    return next
  })

  const counts = {
    all: rowsAll.length,
    active: rowsAll.filter((r) => r.student.active).length,
    inactive: rowsAll.filter((r) => !r.student.active).length,
    due: rowsAll.filter((r) => r.status !== 'paid' && r.student.active).length,
  }

  const exportCsv = (list: StudentRow[]) => {
    downloadCsv(
      `students-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Registration ID', 'Name', 'Class', 'Class time', 'Subjects', 'Phone', 'Guardian', 'Guardian phone', 'School', 'Monthly fee', 'Fee status', 'Attendance %', 'Admitted', 'Active'],
      list.map(({ student: s, status: fee, attendance }) => [
        s.id, s.name, s.className, s.classTime, s.subjects.join(' / '), s.phone, s.guardianName, s.guardianPhone1, s.school,
        s.monthlyFee, FEE_STATUS_META[fee].label, attendance ?? '', s.admissionDate, s.active ? 'Yes' : 'No',
      ]),
    )
    toast({ tone: 'success', title: tr("Export ready"), description: tr('{n} students saved as a CSV file (opens in Excel).', { n: list.length }) })
  }

  const confirmDelete = () => {
    if (!deleting) return
    const undo = deleteStudent(deleting.student.id)
    setSelected((prev) => { const next = new Set(prev); next.delete(deleting.student.id); return next })
    toast({ tone: 'success', title: tr("Student deleted"), description: tr('{name}. Their payments stay in Income.', { name: deleting.student.name }), action: { label: tr("Undo"), onClick: undo } })
    setDeleting(null)
  }

  const bulkSetActive = (active: boolean) => {
    selected.forEach((id) => setStudentActive(id, active))
    toast({ tone: 'success', title: active ? tr("Students activated") : tr("Students deactivated"), description: tr('{n} student(s) updated.', { n: selected.size }) })
    setSelected(new Set())
  }

  return (
    <>
      <PageHeader
        title={tr("Student Management")}
        description={tr("Search, filter and manage every enrolled student.")}
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={() => exportCsv(filtered)} disabled={!filtered.length}>{tr("Export")}</Button>
            <Button icon={UserPlus} onClick={() => navigate('/admission')}>{tr("Add student")}</Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label={tr("Filter by status")}
            value={status}
            onChange={(v) => { setStatus(v); setPage(1) }}
            options={[
              { value: 'all', label: tr("All"), count: counts.all },
              { value: 'active', label: tr("Active"), count: counts.active },
              { value: 'due', label: tr("Fee due"), count: counts.due },
              { value: 'inactive', label: tr("Inactive"), count: counts.inactive },
            ]}
          />
          <div className="flex flex-col gap-3 sm:flex-row">
            <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1) }} placeholder={tr("Search name, ID, phone…")} />
            <div className="sm:w-44">
              <Select value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setPage(1) }} aria-label={tr("Filter by class")} className="h-10">
                <option value="">{tr("All classes")}</option>
                {CLASSES.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
              </Select>
            </div>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-brand-50/60 px-4 py-2.5 text-[13px]">
            <span className="font-semibold text-brand-700">{tr('{n} selected', { n: selected.size })}</span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={MessageSquare} onClick={() => navigate(`/sms?to=${[...selected].join(',')}`)}>{tr("Send SMS")}</Button>
              <Button size="sm" variant="secondary" icon={Download} onClick={() => exportCsv(rowsAll.filter((r) => selected.has(r.student.id)))}>{tr("Export")}</Button>
              <Button size="sm" variant="secondary" icon={UserX} onClick={() => bulkSetActive(false)}>{tr("Deactivate")}</Button>
              <Button size="sm" variant="secondary" icon={UserCheck} onClick={() => bulkSetActive(true)}>{tr("Activate")}</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>{tr("Clear")}</Button>
            </div>
          </div>
        )}

        {rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title={rowsAll.length ? tr("No students found") : tr("No students yet")}
            body={rowsAll.length ? tr("Try a different search term or clear the filters.") : tr("Admit your first student to get started.")}
            action={rowsAll.length
              ? <Button variant="secondary" onClick={() => { setQuery(''); setClassFilter(''); setStatus('all') }}>{tr("Clear filters")}</Button>
              : <Button icon={UserPlus} onClick={() => navigate('/admission')}>{tr("New admission")}</Button>}
          />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={tr("Table")}>
            <table className="table-base table-stack">
              <thead>
                <tr>
                  <th className="w-10"><input type="checkbox" aria-label={tr("Select all on page")} checked={allOnPageSelected} onChange={toggleAll} className="size-4 accent-brand-600" /></th>
                  <th>{tr("Student")}</th><th>{tr("Class / time")}</th><th>{tr("Guardian")}</th><th>{tr("Attendance")}</th><th>{tr("This month")}</th><th className="text-right">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ student: s, status: fee, attendance, due }) => (
                  <tr key={s.id} className={selected.has(s.id) ? 'bg-brand-50/50' : undefined}>
                    <td className="cell-check"><input type="checkbox" aria-label={tr('Select {name}', { name: s.name })} checked={selected.has(s.id)} onChange={() => toggleRow(s.id)} className="size-5 accent-brand-600 md:size-4" /></td>
                    <td className="cell-primary">
                      <button type="button" onClick={() => setViewingId(s.id)} className="flex items-center gap-3 text-left">
                        <Avatar name={s.name} src={s.photo} />
                        <div>
                          <p className="flex items-center gap-2 font-semibold text-ink hover:text-brand-600">{s.name}{!s.active && <Badge tone="gray">{tr("Inactive")}</Badge>}</p>
                          <p className="text-xs text-muted">{s.id}</p>
                        </div>
                      </button>
                    </td>
                    <td data-label={tr("Class / time")}><p className="text-ink-soft">{tr(s.className)}</p><p className="text-xs text-muted">{localTimeText(s.classTime)}</p></td>
                    <td data-label={tr("Guardian")}><p className="text-ink-soft">{s.guardianName}</p><p className="text-xs text-muted">{s.guardianPhone1}</p></td>
                    <td data-label={tr("Attendance")} className="min-w-32">
                      <div className="flex items-center gap-2">
                        {attendance === null ? (
                          <span className="text-xs text-muted">{tr("No roll call yet")}</span>
                        ) : (
                          <>
                            <ProgressBar label={tr('{name} attendance', { name: s.name })} value={attendance} tone={attendance >= 85 ? 'green' : attendance >= 75 ? 'amber' : 'red'} />
                            <span className="w-9 text-xs font-semibold tabular-nums">{formatCount(attendance)}%</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td data-label={tr("This month")}>
                      <Badge tone={FEE_STATUS_META[fee].tone} dot>{tr(FEE_STATUS_META[fee].label)}</Badge>
                      <p className="mt-1 text-xs text-muted">{due ? tr('{amount} due', { amount: formatTaka(due) }) : tr('{amount}/mo', { amount: formatTaka(s.monthlyFee) })}</p>
                    </td>
                    <td className="cell-actions">
                      <div className="flex justify-end gap-1">
                        <IconAction label={tr('View {name}', { name: s.name })} icon={Eye} onClick={() => setViewingId(s.id)} />
                        <IconAction label={tr('Edit {name}', { name: s.name })} icon={Pencil} onClick={() => navigate(`/admission?edit=${s.id}`)} />
                        <IconAction label={tr('Delete {name}', { name: s.name })} icon={Trash2} danger onClick={() => setDeleting(rowsAll.find((r) => r.student.id === s.id) ?? null)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span>
            {tr('Showing {from}–{to} of {total}', { from: filtered.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0, to: Math.min(currentPage * PAGE_SIZE, filtered.length), total: filtered.length })}
          </span>
          <div className="flex items-center gap-1">
            <button type="button" aria-label={tr("Previous page")} disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="grid size-8 place-items-center rounded-lg border border-line bg-white hover:bg-gray-50 disabled:opacity-40"><ChevronLeft className="size-4" /></button>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" onClick={() => setPage(n)} aria-current={n === currentPage ? 'page' : undefined} className={n === currentPage ? 'size-8 rounded-lg bg-brand-600 font-semibold text-white' : 'size-8 rounded-lg font-semibold hover:bg-gray-100'}>{formatCount(n)}</button>
            ))}
            <button type="button" aria-label={tr("Next page")} disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} className="grid size-8 place-items-center rounded-lg border border-line bg-white hover:bg-gray-50 disabled:opacity-40"><ChevronRight className="size-4" /></button>
          </div>
        </div>
      </Card>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewingId(null)}
        title={tr("Student profile")}
        footer={viewing && (
          <>
            <Button variant="secondary" icon={viewing.student.active ? UserX : UserCheck} onClick={() => { setStudentActive(viewing.student.id, !viewing.student.active); toast({ tone: 'success', title: viewing.student.active ? tr("Student deactivated") : tr("Student activated") }) }}>
              {viewing.student.active ? tr("Deactivate") : tr("Activate")}
            </Button>
            {viewing.status !== 'paid' && <Button variant="secondary" icon={Banknote} onClick={() => navigate(`/fee?collect=${viewing.student.id}`)}>{tr("Collect fee")}</Button>}
            <Button icon={Pencil} onClick={() => navigate(`/admission?edit=${viewing.student.id}`)}>{tr("Edit")}</Button>
          </>
        )}
      >
        {viewing && <StudentProfile row={viewing} results={results} exams={exams} />}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={tr("Delete this student?")}
        description={deleting ? tr('{name} ({id}) will be removed permanently.', { name: deleting.student.name, id: deleting.student.id }) : undefined}
        footer={<><Button variant="secondary" onClick={() => setDeleting(null)}>{tr("Cancel")}</Button><Button variant="danger" icon={Trash2} onClick={confirmDelete}>{tr("Delete")}</Button></>}
      >
        <p className="text-sm text-muted">{tr('This cannot be undone. Payments they already made stay in your Income records. To keep the record but hide it, use Deactivate instead.')}</p>
      </Modal>
    </>
  )
}

function StudentProfile({ row, results, exams }: { row: StudentRow; results: Record<string, Record<string, number>>; exams: { id: string; name: string; totalMarks: number }[] }) {
  const { student: s, status, attendance, due } = row
  const examResults = exams.filter((e) => results[e.id]?.[s.id] != null).slice(0, 4)
  return (
    <div>
      <div className="flex items-center gap-4">
        <Avatar name={s.name} src={s.photo} size="lg" />
        <div>
          <p className="text-base font-semibold">{s.name}</p>
          <p className="text-[13px] text-muted">{s.id} · {tr(s.className)} · {localTimeText(s.classTime)}</p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-gray-50 p-4 text-[13px]">
        {[
          ['Guardian', s.guardianName], ['Guardian phone', s.guardianPhone1], ['Student phone', s.phone], ['School', s.school],
          ['Subjects', s.subjects.map((x) => tr(x)).join(', ')], ['Course', tr(s.course)], ['Admitted', formatDate(s.admissionDate)], ['Monthly fee', formatTaka(s.monthlyFee)],
          ['This month', `${tr(FEE_STATUS_META[status].label)}${due ? ` · ${tr('{amount} due', { amount: formatTaka(due) })}` : ''}`], ['Attendance', formatAttendance(attendance)],
        ].map(([k, v]) => (
          <div key={k}><dt className="text-muted">{tr(k)}</dt><dd className="mt-0.5 font-semibold break-words text-ink">{v || '—'}</dd></div>
        ))}
      </dl>
      {examResults.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-[13px] font-semibold">{tr("Recent results")}</p>
          <ul className="space-y-1.5">
            {examResults.map((e) => (
              <li key={e.id} className="flex justify-between text-[13px]"><span className="text-muted">{e.name}</span><b>{formatCount(results[e.id][s.id])}/{formatCount(e.totalMarks)}</b></li>
            ))}
          </ul>
        </div>
      )}
      <a href={`tel:${s.guardianPhone1.replace(/\s/g, '')}`} className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-brand-600 hover:underline"><Phone className="size-4" /> {tr("Call guardian")}</a>
    </div>
  )
}

function IconAction({ label, icon: Icon, onClick, danger }: { label: string; icon: typeof Eye; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={cn('grid size-10 place-items-center rounded-lg text-muted md:size-8', danger ? 'hover:bg-red-50 hover:text-red-600' : 'hover:bg-gray-100 hover:text-ink')}>
      <Icon className="size-4" />
    </button>
  )
}
