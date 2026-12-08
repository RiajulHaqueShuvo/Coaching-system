import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle, ClipboardCheck, Megaphone, MessageSquare, MonitorPlay, Plus, UserPlus, Users, Wallet,
} from 'lucide-react'
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, StatCard } from '../components/ui'
import { CLASSES, CLASS_COLORS, FEE_STATUS_META } from '../data/constants'
import { addMonths, formatDate, formatDateTime, formatMonth, formatTime24, monthKey, todayISO } from '../lib/dates'
import { formatNumber, formatTaka } from '../lib/utils'
import { attendanceKey } from '../store/actions'
import { useStudentRows } from '../store/hooks'
import { monthlySeries, percentChange, sumByMonth } from '../store/selectors'
import { useDB } from '../store/store'

const QUICK_ACTIONS = [
  { label: 'New admission', to: '/admission', icon: UserPlus, tone: 'bg-brand-50 text-brand-600' },
  { label: 'Collect fee', to: '/fee', icon: Wallet, tone: 'bg-emerald-50 text-emerald-700' },
  { label: 'Take attendance', to: '/attendance', icon: ClipboardCheck, tone: 'bg-sky-50 text-sky-700' },
  { label: 'Send SMS', to: '/sms', icon: MessageSquare, tone: 'bg-amber-50 text-amber-700' },
  { label: 'Post notice', to: '/notice', icon: Megaphone, tone: 'bg-rose-50 text-rose-600' },
  { label: 'Go live', to: '/live-class', icon: MonitorPlay, tone: 'bg-violet-50 text-violet-600' },
]

const compactTaka = (v: number) => (v >= 100000 ? `৳${(v / 100000).toFixed(1)}L` : `৳${Math.round(v / 1000)}k`)

export default function Dashboard() {
  const navigate = useNavigate()
  const rows = useStudentRows()
  const transactions = useDB((db) => db.transactions)
  const attendance = useDB((db) => db.attendance)
  const exams = useDB((db) => db.exams)
  const live = useDB((db) => db.liveSessions)
  const settings = useDB((db) => db.settings)
  const smsBalance = useDB((db) => db.smsBalance)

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
  const avgAttendance = active.length ? Math.round(active.reduce((s, r) => s + r.attendance, 0) / active.length) : 0

  const byClass = CLASSES.map((c) => ({ name: c, value: active.filter((r) => r.student.className === c).length, color: CLASS_COLORS[c] })).filter((c) => c.value > 0)
  const recent = [...rows].sort((a, b) => b.student.admissionDate.localeCompare(a.student.admissionDate)).slice(0, 5)
  const upcomingExams = exams.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)
  const upcomingLive = live.filter((l) => l.status !== 'ended').sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 2)
  const greeting = (() => {
    const h = new Date().getHours()
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  })()

  const alerts = [
    dueCount > 0 && { text: `${dueCount} students haven’t paid this month (${formatTaka(outstanding)})`, to: '/fee', action: 'Collect' },
    smsBalance < 500 && { text: `SMS balance is low: ${smsBalance} credits left`, to: '/sms-buy', action: 'Top up' },
    todayMarks.length === 0 && { text: 'Today’s attendance hasn’t been taken yet', to: '/attendance', action: 'Take now' },
  ].filter(Boolean) as { text: string; to: string; action: string }[]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-600">{greeting}, {settings.adminName.split(' ')[0]} 👋</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Here’s how your coaching center is doing</h1>
          <p className="mt-1 text-sm text-muted">{formatMonth(thisMonth)} · {settings.branch}</p>
        </div>
        <Button icon={Plus} onClick={() => navigate('/admission')}>New Admission</Button>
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

      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        <StatCard label="Active students" value={formatNumber(active.length)} icon={Users} hint={`${newThisMonth} new this month`} />
        <StatCard label="Income this month" value={formatTaka(income)} icon={Wallet} delta={percentChange(income, incomeLast)} hint="vs last month" tone="green" />
        <StatCard label="Outstanding tuition" value={formatTaka(outstanding)} icon={AlertTriangle} hint={`${dueCount} students`} tone="amber" />
        <StatCard
          label="Attendance"
          value={todayMarks.length ? `${Math.round((todayPresent / todayMarks.length) * 100)}%` : `${avgAttendance}%`}
          icon={ClipboardCheck}
          hint={todayMarks.length ? `Today · ${todayPresent}/${todayMarks.length} present` : 'Average · not taken today'}
          tone="sky"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Income vs expense"
            description="Last 8 months"
            action={
              <div className="flex items-center gap-4 text-xs font-medium text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-brand-600" />Income</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-brand-200" />Expense</span>
              </div>
            }
          />
          <div className="h-72 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#eef0f4" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} dy={8} />
                <YAxis tickFormatter={compactTaka} tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} width={56} />
                <Tooltip formatter={(v) => formatTaka(Number(v))} contentStyle={{ borderRadius: 12, border: '1px solid #e8eaf0', boxShadow: '0 12px 32px -8px rgba(16,24,40,.18)', fontSize: 13 }} />
                <Area type="monotone" dataKey="expense" name="Expense" stroke="#a5b4fc" strokeWidth={2} fill="transparent" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="income" name="Income" stroke="#4f46e5" strokeWidth={2.5} fill="url(#incomeFill)" activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Students by class" description={`${formatNumber(active.length)} active`} />
          {byClass.length === 0 ? (
            <EmptyState icon={Users} title="No students yet" body="Admitted students appear here." />
          ) : (
            <>
              <div className="relative h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={byClass} dataKey="value" innerRadius={58} outerRadius={84} paddingAngle={3} strokeWidth={0}>
                      {byClass.map((d) => <Cell key={d.name} fill={d.color} />)}
                    </Pie>
                    <Tooltip formatter={(v) => `${v} students`} contentStyle={{ borderRadius: 12, border: '1px solid #e8eaf0', fontSize: 13 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                  <div><p className="text-xl font-bold">{formatNumber(active.length)}</p><p className="text-[11px] text-muted">Students</p></div>
                </div>
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 px-5 pt-2 pb-5">
                {byClass.map((d) => (
                  <li key={d.name} className="flex items-center gap-2 text-[13px]">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
                    <span className="truncate text-muted">{d.name}</span>
                    <span className="ml-auto font-semibold tabular-nums">{d.value}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader title="Recent admissions" description="Latest students added to the system" action={<Link to="/students" className="text-[13px] font-semibold text-brand-600 hover:underline">View all</Link>} />
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
            <table className="table-base table-stack">
              <thead><tr><th>Student</th><th>Class</th><th>Admitted</th><th>Monthly fee</th><th>This month</th></tr></thead>
              <tbody>
                {recent.map(({ student: s, status }) => (
                  <tr key={s.id} className="cursor-pointer" onClick={() => navigate(`/students?q=${encodeURIComponent(s.id)}`)}>
                    <td className="cell-primary">
                      <div className="flex items-center gap-3">
                        <Avatar name={s.name} src={s.photo} size="sm" />
                        <div><p className="font-semibold text-ink">{s.name}</p><p className="text-xs text-muted">{s.id}</p></div>
                      </div>
                    </td>
                    <td data-label="Class" className="text-ink-soft">{s.className}</td>
                    <td data-label="Admitted" className="text-muted">{formatDate(s.admissionDate)}</td>
                    <td data-label="Monthly fee" className="font-semibold tabular-nums">{formatTaka(s.monthlyFee)}</td>
                    <td data-label="This month"><Badge tone={FEE_STATUS_META[status].tone} dot>{FEE_STATUS_META[status].label}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Quick actions" />
            <div className="grid grid-cols-3 gap-2 px-4 pb-5">
              {QUICK_ACTIONS.map(({ label, to, icon: Icon, tone }) => (
                <Link key={label} to={to} className="group flex flex-col items-center gap-2 rounded-xl p-3 text-center transition hover:bg-gray-50">
                  <span className={`grid size-11 place-items-center rounded-xl transition group-hover:scale-105 ${tone}`}><Icon className="size-5" /></span>
                  <span className="text-xs leading-tight font-medium text-ink-soft">{label}</span>
                </Link>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Coming up" />
            {upcomingLive.length + upcomingExams.length === 0 ? (
              <p className="px-5 pb-5 text-[13px] text-muted">Nothing scheduled.</p>
            ) : (
              <ul className="space-y-1 px-3 pb-4">
                {upcomingLive.map((l) => (
                  <li key={l.id}>
                    <Link to="/live-class" className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-gray-50">
                      <span className="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-600"><MonitorPlay className="size-4.5" /></span>
                      <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold">{l.title}</p><p className="text-xs text-muted">{l.status === 'live' ? 'Happening now' : formatDateTime(l.startsAt)}</p></div>
                      {l.status === 'live' && <Badge tone="red" dot>Live</Badge>}
                    </Link>
                  </li>
                ))}
                {upcomingExams.map((e) => (
                  <li key={e.id}>
                    <Link to="/exams" className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-gray-50">
                      <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-700"><ClipboardCheck className="size-4.5" /></span>
                      <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold">{e.name}</p><p className="text-xs text-muted">{e.date === today ? 'Today' : formatDate(e.date)} · {formatTime24(e.time)} · {e.className}</p></div>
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
