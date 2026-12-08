import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Clock, Copy, Mic, MicOff, MonitorPlay, Play, Square, Trash2, Users, Video, VideoOff } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal, PageHeader, ProgressBar, Select, StatCard } from '../components/ui'
import { CLASSES } from '../data/constants'
import { formatDateTime, formatDuration, todayISO } from '../lib/dates'
import { useToast } from '../lib/toast'
import { cn } from '../lib/utils'
import { deleteLiveSession, endLiveClass, scheduleLiveClass, startLiveClass } from '../store/actions'
import { useDB } from '../store/store'
import type { LiveSession } from '../store/types'

const STATUS = { live: { label: 'Live now', tone: 'red' }, scheduled: { label: 'Scheduled', tone: 'blue' }, ended: { label: 'Ended', tone: 'gray' } } as const
const joinLink = (id: string) => `https://edupilot.live/${id.toLowerCase()}`

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(t)
  }, [intervalMs])
  return now
}

export default function LiveClass() {
  const toast = useToast()
  const navigate = useNavigate()
  const sessions = useDB((db) => db.liveSessions)
  const students = useDB((db) => db.students)
  const settings = useDB((db) => db.settings)
  const [scheduling, setScheduling] = useState(false)
  const [ending, setEnding] = useState<LiveSession | null>(null)

  const live = sessions.filter((s) => s.status === 'live')
  const others = sessions.filter((s) => s.status !== 'live').sort((a, b) =>
    a.status === b.status ? (a.status === 'scheduled' ? a.startsAt.localeCompare(b.startsAt) : b.startsAt.localeCompare(a.startsAt)) : a.status === 'scheduled' ? -1 : 1)
  const ended = sessions.filter((s) => s.status === 'ended')
  const avgAttendance = ended.length ? Math.round(ended.reduce((s, x) => s + x.attendees / x.capacity, 0) / ended.length * 100) : 0

  const start = (s: LiveSession) => {
    startLiveClass(s.id)
    toast({ tone: 'success', title: 'Class is live', description: `${s.title}: students in ${s.className} can join now.` })
  }

  const confirmEnd = () => {
    if (!ending) return
    const recording = endLiveClass(ending.id)
    setEnding(null)
    toast({
      tone: 'success',
      title: 'Class ended',
      description: recording ? 'The recording was saved to Live Record Controller (hidden until you publish it).' : 'This class was not recorded.',
      action: recording ? { label: 'Open recordings', onClick: () => navigate('/live-record') } : undefined,
    })
  }

  const copyLink = async (id: string) => {
    try {
      await navigator.clipboard.writeText(joinLink(id))
      toast({ tone: 'info', title: 'Join link copied', description: joinLink(id) })
    } catch {
      toast({ tone: 'error', title: 'Could not copy', description: joinLink(id) })
    }
  }

  return (
    <>
      <PageHeader title="Live Class Controller" description="Start, schedule and monitor online classes." actions={<Button icon={CalendarDays} onClick={() => setScheduling(true)}>Schedule class</Button>} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        <StatCard label="Live right now" value={String(live.length)} icon={MonitorPlay} tone="rose" hint={`${live.reduce((s, l) => s + l.attendees, 0)} students watching`} />
        <StatCard label="Scheduled" value={String(sessions.filter((s) => s.status === 'scheduled').length)} icon={CalendarDays} />
        <StatCard label="Avg. attendance" value={ended.length ? `${avgAttendance}%` : '—'} icon={Users} tone="green" hint={`${ended.length} finished classes`} />
      </div>

      {live.map((s) => <LivePanel key={s.id} session={s} onEnd={() => setEnding(s)} onCopy={() => copyLink(s.id)} />)}

      <Card className="mt-6">
        <CardHeader title="All sessions" />
        {others.length === 0 ? (
          <EmptyState icon={MonitorPlay} title="No sessions" body="Schedule a class to see it here." />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {others.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className={cn('grid size-11 place-items-center rounded-xl', s.status === 'ended' ? 'bg-gray-100 text-muted' : 'bg-brand-50 text-brand-600')}><MonitorPlay className="size-5" /></span>
                <div className="min-w-48 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{s.title}</p><Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge></div>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted"><span>{s.className}</span><span>{s.teacher}</span><span className="inline-flex items-center gap-1"><Clock className="size-3" />{formatDateTime(s.startsAt)} · {s.durationMin} min</span></p>
                </div>
                {s.status === 'scheduled' ? (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="secondary" icon={Copy} onClick={() => copyLink(s.id)}>Link</Button>
                    <Button size="sm" icon={Play} onClick={() => start(s)}>Start now</Button>
                    <button type="button" aria-label={`Cancel ${s.title}`} onClick={() => { const undo = deleteLiveSession(s.id); toast({ tone: 'success', title: 'Class cancelled', action: { label: 'Undo', onClick: undo } }) }} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
                  </div>
                ) : (
                  <span className="text-xs text-muted">{s.attendees}/{s.capacity} attended</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {scheduling && (
        <ScheduleModal
          defaultTeacher={settings.adminName}
          classCounts={Object.fromEntries(CLASSES.map((c) => [c, students.filter((s) => s.active && s.className === c).length]))}
          onClose={() => setScheduling(false)}
          onSaved={(title) => { setScheduling(false); toast({ tone: 'success', title: 'Class scheduled', description: title }) }}
        />
      )}

      <Modal
        open={Boolean(ending)}
        onClose={() => setEnding(null)}
        title="End this class?"
        description={ending?.title}
        footer={<><Button variant="secondary" onClick={() => setEnding(null)}>Keep going</Button><Button variant="danger" icon={Square} onClick={confirmEnd}>End class</Button></>}
      >
        <p className="text-sm text-muted">Everyone will be disconnected.{ending?.record ? ' The recording will be saved to Live Record Controller.' : ''}</p>
      </Modal>
    </>
  )
}

function LivePanel({ session: s, onEnd, onCopy }: { session: LiveSession; onEnd: () => void; onCopy: () => void }) {
  const now = useNow()
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(true)
  const elapsed = s.startedAt ? Math.max(0, Math.floor((now - new Date(s.startedAt).getTime()) / 1000)) : 0

  return (
    <Card className="mt-6 overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-5">
        <div className="relative grid aspect-video place-items-center bg-gradient-to-br from-gray-900 via-brand-900 to-gray-900 lg:col-span-3 lg:aspect-auto lg:min-h-72">
          <span className="absolute top-4 left-4 inline-flex items-center gap-2 rounded-full bg-red-500 px-3 py-1 text-xs font-bold text-white tabular-nums"><span className="size-2 animate-pulse rounded-full bg-white" /> LIVE · {formatDuration(elapsed)}</span>
          <span className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-xs font-semibold text-white backdrop-blur"><Users className="size-3.5" />{s.attendees}</span>
          <div className="text-center text-white/80">
            {cam ? <Video className="mx-auto size-10" /> : <VideoOff className="mx-auto size-10" />}
            <p className="mt-2 text-sm">{s.teacher}{!mic && ' · muted'}</p>
          </div>
          <div className="absolute bottom-4 flex gap-2">
            <button type="button" aria-pressed={!mic} aria-label={mic ? 'Mute microphone' : 'Unmute microphone'} onClick={() => setMic(!mic)} className={cn('grid size-10 place-items-center rounded-full backdrop-blur', mic ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-white text-red-600')}>{mic ? <Mic className="size-4.5" /> : <MicOff className="size-4.5" />}</button>
            <button type="button" aria-pressed={!cam} aria-label={cam ? 'Turn camera off' : 'Turn camera on'} onClick={() => setCam(!cam)} className={cn('grid size-10 place-items-center rounded-full backdrop-blur', cam ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-white text-red-600')}>{cam ? <Video className="size-4.5" /> : <VideoOff className="size-4.5" />}</button>
            <button type="button" onClick={onEnd} className="inline-flex h-10 items-center gap-2 rounded-full bg-red-500 px-4 text-sm font-semibold text-white hover:bg-red-600"><Square className="size-3.5 fill-current" /> End class</button>
          </div>
        </div>
        <div className="p-5 lg:col-span-2">
          <div className="flex items-center gap-2"><Badge tone="red" dot>Live now</Badge>{s.record && <Badge tone="gray">● Recording</Badge>}</div>
          <h2 className="mt-3 text-lg font-bold">{s.title}</h2>
          <p className="text-[13px] text-muted">{s.className} · {s.teacher}</p>
          <div className="mt-5">
            <div className="mb-1.5 flex justify-between text-xs"><span className="text-muted">Joined</span><span className="font-semibold">{s.attendees}/{s.capacity}</span></div>
            <ProgressBar label="Seats filled" value={(s.attendees / s.capacity) * 100} />
          </div>
          <div className="mt-3">
            <div className="mb-1.5 flex justify-between text-xs"><span className="text-muted">Time</span><span className="font-semibold">{Math.floor(elapsed / 60)} / {s.durationMin} min</span></div>
            <ProgressBar label="Class time elapsed" value={(elapsed / 60 / s.durationMin) * 100} tone={elapsed / 60 > s.durationMin ? 'amber' : 'green'} />
          </div>
          <div className="mt-5 flex items-center gap-2 rounded-lg bg-gray-50 p-2 pl-3">
            <span className="flex-1 truncate font-mono text-xs text-muted">{joinLink(s.id).replace('https://', '')}</span>
            <Button size="sm" variant="secondary" icon={Copy} onClick={onCopy}>Copy</Button>
          </div>
        </div>
      </div>
    </Card>
  )
}

function ScheduleModal({ defaultTeacher, classCounts, onClose, onSaved }: { defaultTeacher: string; classCounts: Record<string, number>; onClose: () => void; onSaved: (title: string) => void }) {
  const [draft, setDraft] = useState({ title: '', teacher: defaultTeacher, className: 'Class 10', date: todayISO(), time: '18:00', duration: '90', record: true })
  const startsAt = new Date(`${draft.date}T${draft.time}`)
  const inPast = startsAt.getTime() < Date.now() - 60_000
  const valid = draft.title.trim() && draft.teacher.trim() && draft.date && !inPast

  const save = () => {
    if (!valid) return
    scheduleLiveClass({
      title: draft.title.trim(), teacher: draft.teacher.trim(), className: draft.className, startsAt: startsAt.toISOString(),
      durationMin: Number(draft.duration), capacity: Math.max(20, classCounts[draft.className] ?? 0), record: draft.record,
    })
    onSaved(draft.title.trim())
  }

  return (
    <Modal open onClose={onClose} title="Schedule a live class" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!valid} onClick={save}>Schedule</Button></>}>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Topic" htmlFor="lc-title" required className="sm:col-span-2"><input id="lc-title" autoFocus className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Physics — Electricity" /></Field>
        <Field label="Teacher" htmlFor="lc-teacher" required><input id="lc-teacher" className="input" value={draft.teacher} onChange={(e) => setDraft({ ...draft, teacher: e.target.value })} /></Field>
        <Field label="Class" htmlFor="lc-class" hint={`${classCounts[draft.className] ?? 0} active students`}><Select id="lc-class" value={draft.className} onChange={(e) => setDraft({ ...draft, className: e.target.value })}>{CLASSES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Date" htmlFor="lc-date" required error={inPast ? 'Pick a time in the future' : undefined}><input id="lc-date" type="date" min={todayISO()} className="input" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></Field>
        <Field label="Time" htmlFor="lc-time"><input id="lc-time" type="time" className="input" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} /></Field>
        <Field label="Duration" htmlFor="lc-dur"><Select id="lc-dur" value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: e.target.value })}>{['45', '60', '90', '120'].map((d) => <option key={d} value={d}>{d} minutes</option>)}</Select></Field>
        <label className="inline-flex cursor-pointer items-center gap-2 self-end pb-3 text-[13px] text-ink-soft"><input type="checkbox" checked={draft.record} onChange={(e) => setDraft({ ...draft, record: e.target.checked })} className="size-4 accent-brand-600" /> Record automatically</label>
      </div>
    </Modal>
  )
}
