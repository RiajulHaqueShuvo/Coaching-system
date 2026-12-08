import { formatCount, tr, trData } from '../lib/locale'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle, ClipboardCheck, Megaphone, MessageSquare, MonitorPlay, Plus, UserPlus, Users, Wallet,
} from 'lucide-react'
import { LineChart, RankedBars } from '../components/charts'
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, StatCard } from '../components/ui'
import { CLASSES, FEE_STATUS_META } from '../data/constants'
import { addMonths, formatDate, formatDateTime, formatMonth, formatTime24, monthKey, todayISO } from '../lib/dates'
import { cn, formatNumber, formatTaka } from '../lib/utils'
import { attendanceKey } from '../store/actions'
import { useStudentRows } from '../store/hooks'
import { monthlySeries, percentChange, sumByMonth } from '../store/selectors'
import { useDB } from '../store/store'
import { useAuth } from '../auth/AuthProvider'
import { can, canOpen } from '../auth/permissions'

const QUICK_ACTIONS = [
  { label: 'New admission', to: '/admission', icon: UserPlus, tone: 'bg-brand-50 text-brand-600' },
  { label: 'Collect fee', to: '/fee', icon: Wallet, tone: 'bg-emerald-50 text-emerald-700' },
  { label: 'Take attendance', to: '/attendance', icon: ClipboardCheck, tone: 'bg-sky-50 text-sky-700' },
  { label: 'Send SMS', to: '/sms', icon: MessageSquare, tone: 'bg-amber-50 text-amber-700' },
  { label: 'Post notice', to: '/notice', icon: Megaphone, tone: 'bg-rose-50 text-rose-600' },
  { label: 'Go live', to: '/live-class', icon: MonitorPlay, tone: 'bg-violet-50 text-violet-600' },
]

const compactTaka = (v: number) => (v === 0 ? '৳' + formatCount(0) : v >= 100000 ? tr('৳{n}L', { n: Math.round(v / 10000) / 10 }) : tr('৳{n}k', { n: Math.round(v / 1000) }))
// Two series, validated for colour-vision deficiency (adjacent CVD ΔE 32).
const INCOME_COLOR = '#4f46e5'
const EXPENSE_COLOR = '#e8590c'

export default function Dashboard() {
  const navigate = useNavigate()
  const rows = useStudentRows()
  const transactions = useDB((db) => db.transactions)
  const attendance = useDB((db) => db.attendance)
  const exams = useDB((db) => db.exams)
  const live = useDB((db) => db.liveSessions)
  const settings = useDB((db) => db.settings)
  const smsBalance = useDB((db) => db.smsBalance)
  const { role, center } = useAuth()
  // Teachers never see money: no income, dues or fees on their dashboard.
  const seesMoney = can(role, 'money')
  const firstName = (center?.displayName || settings.adminName).split(' ')[0]

  const thisMonth = monthKey()
  const lastMonth = monthKey(addMonths(new Date(), -1))
  const active = rows.filter((r) => r.student.active)
  const newThisMonth = active.filter((r) => monthKey(r.student.admissionDate) === thisMonth).length
  const income = sumByMonth(transactions, 'income', thisMonth)
  const incomeLast = sumByMonth(transactions, 'income', lastMonth)
  const outstanding = active.reduce((s, r) => s + r.due, 0)
  const dueCount = active.filter((r) => r.status !== 'paid').length
  const series = useMemo(() => monthlySeries(transactions), [transactions])

  // Today's attendance from the saved roll call, if one has been taken.
  const today = todayISO()
  const todayMarks = CLASSES.flatMap((c) => Object.values(attendance[attendanceKey(today, c)] ?? {}))
  const todayPresent = todayMarks.filter((m) => m !== 'absent').length
  const withAttendance = active.flatMap((r) => (r.attendance === null ? [] : [r.attendance]))
  const avgAttendance = withAttendance.length ? Math.round(withAttendance.reduce((s, a) => s + a, 0) / withAttendance.length) : 0

  const byClass = CLASSES.map((c) => ({ name: tr(c), value: active.filter((r) => r.student.className === c).length })).filter((c) => c.value > 0)
  const recent = [...rows].sort((a, b) => b.student.admissionDate.localeCompare(a.student.admissionDate)).slice(0, 5)
  const upcomingExams = exams.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)
  const upcomingLive = live.filter((l) => l.status !== 'ended').sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 2)
  const greeting = (() => {
    const h = new Date().getHours()
    return tr(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening')
  })()

  const alerts = [
    dueCount > 0 && { text: tr('{n} students haven’t paid this month ({amount})', { n: dueCount, amount: formatTaka(outstanding) }), to: '/fee', action: tr("Collect") },
    smsBalance < 500 && { text: tr('SMS balance is low: {n} credits left', { n: smsBalance }), to: '/sms-buy', action: tr("Top up") },
    todayMarks.length === 0 && { text: tr("Today’s attendance hasn’t been taken yet"), to: '/attendance', action: tr("Take now") },
  ].filter((a): a is { text: string; to: string; action: string } => Boolean(a) && canOpen(role, (a as { to: string }).to))

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-600">{greeting}, {firstName} 👋</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{tr("Here’s how your coaching center is doing")}</h1>
          <p className="mt-1 text-sm text-muted">{formatMonth(thisMonth)} · {trData(settings.branch)}</p>
        </div>
        {canOpen(role, '/admission') && <Button icon={Plus} onClick={() => navigate('/admission')}>{tr("New Admission")}</Button>}
      </div>

      {alerts.length > 0 && (
        <div className="mb-6 space-y-2">
          {alerts.map((a) => (
            <div key={a.text} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">
              <span className="flex items-center gap-2"><AlertTriangle className="size-4 text-amber-700" />{a.text}</span>
              <Link to={a.to} className="font-semibold text-amber-700 hover:underline">{a.action} →</Link>
            </div>
          ))}
        </div>
      )}

      <div className={cn('grid grid-cols-2 gap-3 sm:gap-5', seesMoney ? 'xl:grid-cols-4' : 'xl:grid-cols-2')}>
        <StatCard label={tr("Active students")} value={formatNumber(active.length)} icon={Users} hint={tr('{n} new this month', { n: newThisMonth })} />
        {seesMoney && <StatCard label={tr("Income this month")} value={formatTaka(income)} icon={Wallet} delta={percentChange(income, incomeLast)} hint={tr("vs last month")} tone="green" />}
        {seesMoney && <StatCard label={tr("Outstanding tuition")} value={formatTaka(outstanding)} icon={AlertTriangle} hint={tr('{n} students', { n: dueCount })} tone="amber" />}
        <StatCard
          label={tr("Attendance")}
          value={`${formatCount(todayMarks.length ? Math.round((todayPresent / todayMarks.length) * 100) : avgAttendance)}%`}
          icon={ClipboardCheck}
          hint={todayMarks.length ? tr('Today · {present}/{total} present', { present: todayPresent, total: todayMarks.length }) : tr("Average · not taken today")}
          tone="sky"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        {seesMoney && <Card className="xl:col-span-2">
          <CardHeader
            title={tr("Income vs expense")}
            description={tr("Last 8 months")}
            action={
              <div className="flex items-center gap-4 text-xs font-medium text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3.5 rounded-full" style={{ background: INCOME_COLOR }} />{tr("Income")}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3.5 rounded-full" style={{ background: EXPENSE_COLOR }} />{tr("Expense")}</span>
              </div>
            }
          />
          <div className="px-3 pb-4">
            <LineChart
              data={series}
              series={[
                { key: 'income', name: tr('Income'), color: INCOME_COLOR, area: true },
                { key: 'expense', name: tr('Expense'), color: EXPENSE_COLOR },
              ]}
              label={tr("Income and expense by month, last 8 months")}
              formatValue={formatTaka}
              formatAxis={compactTaka}
            />
          </div>
        </Card>}

        <Card className={seesMoney ? undefined : 'xl:col-span-3'}>
          <CardHeader title={tr("Students by class")} description={tr('{n} active', { n: active.length })} />
          {byClass.length === 0 ? (
            <EmptyState icon={Users} title={tr("No students yet")} body={tr("Admitted students appear here.")} />
          ) : (
            <>
              <div className="px-5 pt-1 pb-5">
                <RankedBars items={byClass} color={INCOME_COLOR} label={tr("Active students by class")} unit={tr("students")} />
              </div>
            </>
          )}
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader title={tr("Recent admissions")} description={tr("Latest students added to the system")} action={<Link to="/students" className="text-[13px] font-semibold text-brand-600 hover:underline">{tr("View all")}</Link>} />
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={tr("Table")}>
            <table className="table-base table-stack">
              <thead><tr><th>{tr("Student")}</th><th>{tr("Class")}</th><th>{tr("Admitted")}</th>{seesMoney && <><th>{tr("Monthly fee")}</th><th>{tr("This month")}</th></>}</tr></thead>
              <tbody>
                {recent.map(({ student: s, status }) => (
                  <tr key={s.id} className="cursor-pointer" onClick={() => navigate(`/students?q=${encodeURIComponent(s.id)}`)}>
                    <td className="cell-primary">
                      <div className="flex items-center gap-3">
                        <Avatar name={s.name} src={s.photo} size="sm" />
                        <div><p className="font-semibold text-ink">{s.name}</p><p className="text-xs text-muted">{s.id}</p></div>
                      </div>
                    </td>
                    <td data-label={tr("Class")} className="text-ink-soft">{tr(s.className)}</td>
                    <td data-label={tr("Admitted")} className="text-muted">{formatDate(s.admissionDate)}</td>
                    {seesMoney && <td data-label={tr("Monthly fee")} className="font-semibold tabular-nums">{formatTaka(s.monthlyFee)}</td>}
                    {seesMoney && <td data-label={tr("This month")}><Badge tone={FEE_STATUS_META[status].tone} dot>{tr(FEE_STATUS_META[status].label)}</Badge></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={tr("Quick actions")} />
            <div className="grid grid-cols-3 gap-2 px-4 pb-5">
              {QUICK_ACTIONS.filter((a) => canOpen(role, a.to)).map(({ label, to, icon: Icon, tone }) => (
                <Link key={label} to={to} className="group flex flex-col items-center gap-2 rounded-xl p-3 text-center transition hover:bg-gray-50">
                  <span className={`grid size-11 place-items-center rounded-xl transition group-hover:scale-105 ${tone}`}><Icon className="size-5" /></span>
                  <span className="text-xs leading-tight font-medium text-ink-soft">{tr(label)}</span>
                </Link>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title={tr("Coming up")} />
            {upcomingLive.length + upcomingExams.length === 0 ? (
              <p className="px-5 pb-5 text-[13px] text-muted">{tr("Nothing scheduled.")}</p>
            ) : (
              <ul className="space-y-1 px-3 pb-4">
                {upcomingLive.map((l) => (
                  <li key={l.id}>
                    <Link to="/live-class" className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-gray-50">
                      <span className="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-600"><MonitorPlay className="size-4.5" /></span>
                      <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold">{l.title}</p><p className="text-xs text-muted">{l.status === 'live' ? tr("Happening now") : formatDateTime(l.startsAt)}</p></div>
                      {l.status === 'live' && <Badge tone="red" dot>{tr("Live")}</Badge>}
                    </Link>
                  </li>
                ))}
                {upcomingExams.map((e) => (
                  <li key={e.id}>
                    <Link to="/exams" className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-gray-50">
                      <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-700"><ClipboardCheck className="size-4.5" /></span>
                      <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold">{e.name}</p><p className="text-xs text-muted">{e.date === today ? tr("Today") : formatDate(e.date)} · {formatTime24(e.time)} · {tr(e.className)}</p></div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
