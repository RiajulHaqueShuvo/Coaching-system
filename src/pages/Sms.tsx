import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MessageSquare, Send, Smartphone, Users, X, Zap } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, PageHeader, Segmented, Select } from '../components/ui'
import { CLASSES } from '../data/constants'
import { formatDateTime } from '../lib/dates'
import { useToast } from '../lib/toast'
import { formatNumber } from '../lib/utils'
import { sendSms } from '../store/actions'
import { useStudentRows } from '../store/hooks'
import { useDB } from '../store/store'

const TEMPLATES = [
  { name: 'Fee reminder', body: "Dear Guardian, this month's tuition fee for your child is due. Please pay via bKash/Nagad or at the front desk. - EduPilot Coaching" },
  { name: 'Absent alert', body: 'Dear Guardian, your child was absent from class today. Please contact us if anything is wrong. - EduPilot Coaching' },
  { name: 'Exam notice', body: 'The next weekly model test is this Friday at 10:00 AM. Please arrive 15 minutes early. - EduPilot' },
  { name: 'ছুটির নোটিশ', body: 'প্রিয় অভিভাবক, আগামীকাল কোচিং বন্ধ থাকবে। পরদিন থেকে নিয়মিত ক্লাস চলবে। — এডুপাইলট কোচিং' },
]

/** Carrier rules: GSM-7 = 160 chars (153 per part when split); Unicode, e.g. Bangla = 70 (67 per part). */
export function smsParts(text: string) {
  const unicode = /[^\x00-\x7F]/.test(text)
  const single = unicode ? 70 : 160
  const multi = unicode ? 67 : 153
  const parts = text.length === 0 ? 0 : text.length <= single ? 1 : Math.ceil(text.length / multi)
  return { unicode, parts, limit: parts <= 1 ? single : parts * multi }
}

type Audience = 'due' | 'class' | 'all' | 'selected'

export default function Sms() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const rows = useStudentRows()
  const balance = useDB((db) => db.smsBalance)
  const campaigns = useDB((db) => db.smsCampaigns)

  const preselected = useMemo(() => (params.get('to') ?? '').split(',').filter(Boolean), [params])
  const [audience, setAudience] = useState<Audience>(preselected.length ? 'selected' : 'due')
  const [className, setClassName] = useState('Class 10')
  const [message, setMessage] = useState(TEMPLATES[0].body)
  const [sending, setSending] = useState(false)

  // Each recipient is a guardian's primary phone; a guardian with two children still gets two messages.
  const recipients = useMemo(() => {
    const active = rows.filter((r) => r.student.active)
    if (audience === 'selected') return active.filter((r) => preselected.includes(r.student.id))
    if (audience === 'all') return active
    if (audience === 'class') return active.filter((r) => r.student.className === className)
    return active.filter((r) => r.status !== 'paid')
  }, [rows, audience, className, preselected])

  const { unicode, parts, limit } = smsParts(message)
  const cost = recipients.length * parts
  const insufficient = cost > balance
  const audienceLabel = audience === 'selected' ? `${recipients.length} selected students` : audience === 'all' ? 'All active students' : audience === 'class' ? className : 'Fee due students'

  const send = async () => {
    setSending(true)
    await new Promise((r) => setTimeout(r, 500))
    const template = TEMPLATES.find((t) => t.body === message)
    sendSms({ title: template?.name ?? 'Custom message', audience: audienceLabel, message, recipients: recipients.length, credits: cost })
    setSending(false)
    toast({ tone: 'success', title: 'SMS sent', description: `${formatNumber(recipients.length)} guardians · ${formatNumber(cost)} credits used` })
  }

  return (
    <>
      <PageHeader title="SMS" description="Send SMS to guardians in English or বাংলা. Credits are deducted per message part." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Compose message" description="Messages go to the guardian’s primary phone number." />
          <div className="space-y-5 px-5 pb-5">
            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-soft">Recipients</p>
              <div className="flex flex-wrap items-center gap-3">
                <Segmented
                  label="Recipients"
                  value={audience}
                  onChange={setAudience}
                  options={[
                    ...(preselected.length ? [{ value: 'selected' as const, label: 'Selected', count: preselected.length }] : []),
                    { value: 'due', label: 'Fee due' },
                    { value: 'class', label: 'By class' },
                    { value: 'all', label: 'Everyone' },
                  ]}
                />
                {audience === 'class' && (
                  <div className="w-44"><Select value={className} onChange={(e) => setClassName(e.target.value)} aria-label="Class" className="h-10">{CLASSES.map((c) => <option key={c}>{c}</option>)}</Select></div>
                )}
                {preselected.length > 0 && (
                  <button type="button" onClick={() => { setParams({}); setAudience('due') }} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink"><X className="size-3.5" /> Clear selection</button>
                )}
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Users className="size-3.5" />{recipients.length} recipient{recipients.length === 1 ? '' : 's'}{recipients.length > 0 && `: ${recipients.slice(0, 3).map((r) => r.student.guardianName).join(', ')}${recipients.length > 3 ? ` +${recipients.length - 3} more` : ''}`}</p>
            </div>
            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-soft">Templates</p>
              <div className="flex flex-wrap gap-2">
                {TEMPLATES.map((t) => (
                  <button key={t.name} type="button" onClick={() => setMessage(t.body)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${message === t.body ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line text-ink-soft hover:bg-gray-50'}`}>
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Message" htmlFor="sms-body" required>
              <textarea id="sms-body" rows={5} className="input" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={670} />
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted">
                <span>{unicode ? <Badge tone="violet">Unicode · বাংলা</Badge> : <Badge tone="gray">GSM · English</Badge>}</span>
                <span className="tabular-nums">{message.length}/{limit} characters · <b className="text-ink">{parts}</b> SMS part{parts === 1 ? '' : 's'}</span>
              </div>
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3.5">
              <div className="text-[13px]">
                <p className="text-muted">Cost</p>
                <p className="font-semibold text-ink">{formatNumber(recipients.length)} × {parts} part{parts === 1 ? '' : 's'} = <span className={insufficient ? 'text-red-600' : 'text-brand-700'}>{formatNumber(cost)} credits</span></p>
              </div>
              {insufficient ? (
                <Link to="/sms-buy" className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-white hover:bg-amber-600"><Zap className="size-4" /> Need {formatNumber(cost - balance)} more credits</Link>
              ) : (
                <Button icon={Send} loading={sending} disabled={!message.trim() || recipients.length === 0} onClick={send}>Send to {recipients.length}</Button>
              )}
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-br from-brand-600 to-brand-800 p-5 text-white">
              <p className="text-[13px] text-brand-100">SMS balance</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{formatNumber(balance)}</p>
              <p className="text-xs text-brand-200">credits remaining</p>
              <div className="mt-4"><div className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${Math.min(100, (balance / 5000) * 100)}%` }} /></div></div>
            </div>
            <div className="flex items-center justify-between p-4">
              <span className={`text-xs ${balance < 500 ? 'font-semibold text-amber-700' : 'text-muted'}`}>{balance < 500 ? 'Balance is low' : 'Low balance alert at 500'}</span>
              <Link to="/sms-buy" className="text-[13px] font-semibold text-brand-600 hover:underline">Buy more</Link>
            </div>
          </Card>

          <Card>
            <CardHeader title="Phone preview" />
            <div className="px-5 pb-5">
              <div className="rounded-2xl bg-gray-100 p-4">
                <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-muted"><Smartphone className="size-3.5" /> EduPilot</div>
                <p className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap shadow-card">{message || '…'}</p>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader title="Sent messages" description={`${campaigns.length} campaigns`} />
        {campaigns.length === 0 ? (
          <EmptyState icon={MessageSquare} title="Nothing sent yet" body="Messages you send will be logged here." />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {campaigns.slice(0, 10).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><MessageSquare className="size-4.5" /></span>
                <div className="min-w-40 flex-1"><p className="text-sm font-semibold">{c.title}</p><p className="line-clamp-1 text-xs text-muted">{c.audience} · {formatDateTime(c.sentAt)}</p></div>
                <div className="text-right text-xs"><p className="font-semibold text-ink">{c.recipients} recipients</p><p className="text-muted">{c.credits} credits</p></div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
