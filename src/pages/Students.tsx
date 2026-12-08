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
    toast({ tone: 'success', title: 'Export ready', description: `${list.length} students saved as a CSV file (opens in Excel).` })
  }

  const confirmDelete = () => {
    if (!deleting) return
    const undo = deleteStudent(deleting.student.id)
    setSelected((prev) => { const next = new Set(prev); next.delete(deleting.student.id); return next })
    toast({ tone: 'success', title: 'Student deleted', description: `${deleting.student.name}. Their payments stay in Income.`, action: { label: 'Undo', onClick: undo } })
    setDeleting(null)
  }

  const bulkSetActive = (active: boolean) => {
    selected.forEach((id) => setStudentActive(id, active))
    toast({ tone: 'success', title: active ? 'Students activated' : 'Students deactivated', description: `${selected.size} student(s) updated.` })
    setSelected(new Set())
  }

  return (
    <>
      <PageHeader
        title="Student Management"
        description="Search, filter and manage every enrolled student."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={() => exportCsv(filtered)} disabled={!filtered.length}>Export</Button>
            <Button icon={UserPlus} onClick={() => navigate('/admission')}>Add student</Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label="Filter by status"
            value={status}
            onChange={(v) => { setStatus(v); setPage(1) }}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'active', label: 'Active', count: counts.active },
              { value: 'due', label: 'Fee due', count: counts.due },
              { value: 'inactive', label: 'Inactive', count: counts.inactive },
            ]}
          />
          <div className="flex flex-col gap-3 sm:flex-row">
            <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1) }} placeholder="Search name, ID, phone…" />
            <div className="sm:w-44">
              <Select value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setPage(1) }} aria-label="Filter by class" className="h-10">
                <option value="">All classes</option>
                {CLASSES.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </div>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-brand-50/60 px-4 py-2.5 text-[13px]">
            <span className="font-semibold text-brand-700">{selected.size} selected</span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={MessageSquare} onClick={() => navigate(`/sms?to=${[...selected].join(',')}`)}>Send SMS</Button>
              <Button size="sm" variant="secondary" icon={Download} onClick={() => exportCsv(rowsAll.filter((r) => selected.has(r.student.id)))}>Export</Button>
              <Button size="sm" variant="secondary" icon={UserX} onClick={() => bulkSetActive(false)}>Deactivate</Button>
              <Button size="sm" variant="secondary" icon={UserCheck} onClick={() => bulkSetActive(true)}>Activate</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
            </div>
          </div>
        )}

        {rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title={rowsAll.length ? 'No students found' : 'No students yet'}
            body={rowsAll.length ? 'Try a different search term or clear the filters.' : 'Admit your first student to get started.'}
            action={rowsAll.length
              ? <Button variant="secondary" onClick={() => { setQuery(''); setClassFilter(''); setStatus('all') }}>Clear filters</Button>
              : <Button icon={UserPlus} onClick={() => navigate('/admission')}>New admission</Button>}
          />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
            <table className="table-base table-stack">
              <thead>
                <tr>
                  <th className="w-10"><input type="checkbox" aria-label="Select all on page" checked={allOnPageSelected} onChange={toggleAll} className="size-4 accent-brand-600" /></th>
                  <th>Student</th><th>Class / time</th><th>Guardian</th><th>Attendance</th><th>This month</th><th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ student: s, status: fee, attendance, due }) => (
                  <tr key={s.id} className={selected.has(s.id) ? 'bg-brand-50/50' : undefined}>
                    <td className="cell-check"><input type="checkbox" aria-label={`Select ${s.name}`} checked={selected.has(s.id)} onChange={() => toggleRow(s.id)} className="size-5 accent-brand-600 md:size-4" /></td>
                    <td className="cell-primary">
                      <button type="button" onClick={() => setViewingId(s.id)} className="flex items-center gap-3 text-left">
                        <Avatar name={s.name} src={s.photo} />
                        <div>
                          <p className="flex items-center gap-2 font-semibold text-ink hover:text-brand-600">{s.name}{!s.active && <Badge tone="gray">Inactive</Badge>}</p>
                          <p className="text-xs text-muted">{s.id}</p>
                        </div>
                      </button>
                    </td>
                    <td data-label="Class / time"><p className="text-ink-soft">{s.className}</p><p className="text-xs text-muted">{s.classTime}</p></td>
                    <td data-label="Guardian"><p className="text-ink-soft">{s.guardianName}</p><p className="text-xs text-muted">{s.guardianPhone1}</p></td>
                    <td data-label="Attendance" className="min-w-32">
                      <div className="flex items-center gap-2">
                        {attendance === null ? (
                          <span className="text-xs text-muted">No roll call yet</span>
                        ) : (
                          <>
                            <ProgressBar label={`${s.name} attendance`} value={attendance} tone={attendance >= 85 ? 'green' : attendance >= 75 ? 'amber' : 'red'} />
                            <span className="w-9 text-xs font-semibold tabular-nums">{attendance}%</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td data-label="This month">
                      <Badge tone={FEE_STATUS_META[fee].tone} dot>{FEE_STATUS_META[fee].label}</Badge>
                      <p className="mt-1 text-xs text-muted">{due ? `${formatTaka(due)} due` : `${formatTaka(s.monthlyFee)}/mo`}</p>
                    </td>
                    <td className="cell-actions">
                      <div className="flex justify-end gap-1">
                        <IconAction label={`View ${s.name}`} icon={Eye} onClick={() => setViewingId(s.id)} />
                        <IconAction label={`Edit ${s.name}`} icon={Pencil} onClick={() => navigate(`/admission?edit=${s.id}`)} />
                        <IconAction label={`Delete ${s.name}`} icon={Trash2} danger onClick={() => setDeleting(rowsAll.find((r) => r.student.id === s.id) ?? null)} />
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
            Showing <b className="text-ink">{filtered.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, filtered.length)}</b> of <b className="text-ink">{filtered.length}</b>
          </span>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="grid size-8 place-items-center rounded-lg border border-line bg-white hover:bg-gray-50 disabled:opacity-40"><ChevronLeft className="size-4" /></button>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" onClick={() => setPage(n)} aria-current={n === currentPage ? 'page' : undefined} className={n === currentPage ? 'size-8 rounded-lg bg-brand-600 font-semibold text-white' : 'size-8 rounded-lg font-semibold hover:bg-gray-100'}>{n}</button>
            ))}
            <button type="button" aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} className="grid size-8 place-items-center rounded-lg border border-line bg-white hover:bg-gray-50 disabled:opacity-40"><ChevronRight className="size-4" /></button>
          </div>
        </div>
      </Card>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewingId(null)}
        title="Student profile"
        footer={viewing && (
          <>
            <Button variant="secondary" icon={viewing.student.active ? UserX : UserCheck} onClick={() => { setStudentActive(viewing.student.id, !viewing.student.active); toast({ tone: 'success', title: viewing.student.active ? 'Student deactivated' : 'Student activated' }) }}>
              {viewing.student.active ? 'Deactivate' : 'Activate'}
            </Button>
            {viewing.status !== 'paid' && <Button variant="secondary" icon={Banknote} onClick={() => navigate(`/fee?collect=${viewing.student.id}`)}>Collect fee</Button>}
            <Button icon={Pencil} onClick={() => navigate(`/admission?edit=${viewing.student.id}`)}>Edit</Button>
          </>
        )}
      >
        {viewing && <StudentProfile row={viewing} results={results} exams={exams} />}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this student?"
        description={deleting ? `${deleting.student.name} (${deleting.student.id}) will be removed permanently.` : undefined}
        footer={<><Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button><Button variant="danger" icon={Trash2} onClick={confirmDelete}>Delete</Button></>}
      >
        <p className="text-sm text-muted">This cannot be undone. Payments they already made stay in your Income records. To keep the record but hide it, use <b>Deactivate</b> instead.</p>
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
          <p className="text-[13px] text-muted">{s.id} · {s.className} · {s.classTime}</p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-gray-50 p-4 text-[13px]">
        {[
          ['Guardian', s.guardianName], ['Guardian phone', s.guardianPhone1], ['Student phone', s.phone], ['School', s.school],
          ['Subjects', s.subjects.join(', ')], ['Course', s.course], ['Admitted', formatDate(s.admissionDate)], ['Monthly fee', formatTaka(s.monthlyFee)],
          ['This month', `${FEE_STATUS_META[status].label}${due ? ` · ${formatTaka(due)} due` : ''}`], ['Attendance', formatAttendance(attendance)],
        ].map(([k, v]) => (
          <div key={k}><dt className="text-muted">{k}</dt><dd className="mt-0.5 font-semibold break-words text-ink">{v || '—'}</dd></div>
        ))}
      </dl>
      {examResults.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-[13px] font-semibold">Recent results</p>
          <ul className="space-y-1.5">
            {examResults.map((e) => (
              <li key={e.id} className="flex justify-between text-[13px]"><span className="text-muted">{e.name}</span><b>{results[e.id][s.id]}/{e.totalMarks}</b></li>
            ))}
          </ul>
        </div>
      )}
      <a href={`tel:${s.guardianPhone1.replace(/\s/g, '')}`} className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-brand-600 hover:underline"><Phone className="size-4" /> Call guardian</a>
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
