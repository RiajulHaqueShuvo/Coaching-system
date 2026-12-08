import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MessageSquare, Send, Smartphone, Users, X, Zap } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, PageHeader, Segmented, Select } from '../components/ui'
import { CLASSES } from '../data/constants'
import { formatDateTime } from '../lib/dates'
import { useToast } from '../lib/toast'
import { smsParts } from '../lib/sms'
import { formatNumber } from '../lib/utils'
import { sendSms } from '../store/actions'
import { useStudentRows } from '../store/hooks'
import { useDB } from '../store/store'
import { tr, trData } from '../lib/locale'
import { campaignAudience, campaignTitle } from '../lib/campaigns'

const TEMPLATES = [
  { name: 'Fee reminder', body: "Dear Guardian, this month's tuition fee for your child is due. Please pay via bKash/Nagad or at the front desk. - EduPilot Coaching" },
  { name: 'Absent alert', body: 'Dear Guardian, your child was absent from class today. Please contact us if anything is wrong. - EduPilot Coaching' },
  { name: 'Exam notice', body: 'The next weekly model test is this Friday at 10:00 AM. Please arrive 15 minutes early. - EduPilot' },
  { name: 'ছুটির নোটিশ', body: 'প্রিয় অভিভাবক, আগামীকাল কোচিং বন্ধ থাকবে। পরদিন থেকে নিয়মিত ক্লাস চলবে। — এডুপাইলট কোচিং' },
]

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
  const [message, setMessage] = useState(() => trData(TEMPLATES[0].body))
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
    const template = TEMPLATES.find((t) => trData(t.body) === message)
    sendSms({ title: template?.name ?? 'Custom message', audience: audienceLabel, message, recipients: recipients.length, credits: cost })
    setSending(false)
    toast({ tone: 'success', title: tr("SMS sent"), description: tr('{n} guardians · {credits} credits used', { n: recipients.length, credits: cost }) })
  }

  return (
    <>
      <PageHeader title={tr("SMS")} description={tr("Send SMS to guardians in English or বাংলা. Credits are deducted per message part.")} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={tr("Compose message")} description={tr("Messages go to the guardian’s primary phone number.")} />
          <div className="space-y-5 px-5 pb-5">
            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-soft">{tr("Recipients")}</p>
              <div className="flex flex-wrap items-center gap-3">
                <Segmented
                  label={tr("Recipients")}
                  value={audience}
                  onChange={setAudience}
                  options={[
                    ...(preselected.length ? [{ value: 'selected' as const, label: tr("Selected"), count: preselected.length }] : []),
                    { value: 'due', label: tr("Fee due") },
                    { value: 'class', label: tr("By class") },
                    { value: 'all', label: tr("Everyone") },
                  ]}
                />
                {audience === 'class' && (
                  <div className="w-44"><Select value={className} onChange={(e) => setClassName(e.target.value)} aria-label={tr("Class")} className="h-10">{CLASSES.map((c) => <option key={c} value={c}>{tr(c)}</option>)}</Select></div>
                )}
                {preselected.length > 0 && (
                  <button type="button" onClick={() => { setParams({}); setAudience('due') }} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink"><X className="size-3.5" /> {tr("Clear selection")}</button>
                )}
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Users className="size-3.5" />{tr('{n} recipient(s)', { n: recipients.length })}{recipients.length > 0 && `: ${recipients.slice(0, 3).map((r) => r.student.guardianName).join(', ')}${recipients.length > 3 ? ' ' + tr('+{n} more', { n: recipients.length - 3 }) : ''}`}</p>
            </div>
            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-soft">{tr("Templates")}</p>
              <div className="flex flex-wrap gap-2">
                {TEMPLATES.map((t) => (
                  <button key={t.name} type="button" onClick={() => setMessage(trData(t.body))} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${message === trData(t.body) ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line text-ink-soft hover:bg-gray-50'}`}>
                    {tr(t.name)}
                  </button>
                ))}
              </div>
            </div>
            <Field label={tr("Message")} htmlFor="sms-body" required>
              <textarea id="sms-body" rows={5} className="input" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={670} />
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted">
                <span>{unicode ? <Badge tone="violet">{tr("Unicode · বাংলা")}</Badge> : <Badge tone="gray">{tr("GSM · English")}</Badge>}</span>
                <span className="tabular-nums">{tr('{used}/{limit} characters', { used: message.length, limit })} · <b className="text-ink">{tr('{n} SMS part(s)', { n: parts })}</b></span>
              </div>
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3.5">
              <div className="text-[13px]">
                <p className="text-muted">{tr("Cost")}</p>
                <p className="font-semibold text-ink">{formatNumber(recipients.length)} × {tr('{n} part(s)', { n: parts })} = <span className={insufficient ? 'text-red-600' : 'text-brand-700'}>{tr('{n} credits', { n: cost })}</span></p>
              </div>
              {insufficient ? (
                <Link to="/sms-buy" className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-white hover:bg-amber-600"><Zap className="size-4" /> {tr('Need {n} more credits', { n: cost - balance })}</Link>
              ) : (
                <Button icon={Send} loading={sending} disabled={!message.trim() || recipients.length === 0} onClick={send}>{tr('Send to {n}', { n: recipients.length })}</Button>
              )}
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-br from-brand-600 to-brand-800 p-5 text-white">
              <p className="text-[13px] text-brand-100">{tr("SMS balance")}</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{formatNumber(balance)}</p>
              <p className="text-xs text-brand-200">{tr("credits remaining")}</p>
              <div className="mt-4"><div className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${Math.min(100, (balance / 5000) * 100)}%` }} /></div></div>
            </div>
            <div className="flex items-center justify-between p-4">
              <span className={`text-xs ${balance < 500 ? 'font-semibold text-amber-700' : 'text-muted'}`}>{balance < 500 ? tr("Balance is low") : tr("Low balance alert at 500")}</span>
              <Link to="/sms-buy" className="text-[13px] font-semibold text-brand-600 hover:underline">{tr("Buy more")}</Link>
            </div>
          </Card>

          <Card>
            <CardHeader title={tr("Phone preview")} />
            <div className="px-5 pb-5">
              <div className="rounded-2xl bg-gray-100 p-4">
                <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-muted"><Smartphone className="size-3.5" /> {tr("EduPilot")}</div>
                <p className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap shadow-card">{message || '…'}</p>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader title={tr("Sent messages")} description={tr('{n} campaigns', { n: campaigns.length })} />
        {campaigns.length === 0 ? (
          <EmptyState icon={MessageSquare} title={tr("Nothing sent yet")} body={tr("Messages you send will be logged here.")} />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {campaigns.slice(0, 10).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><MessageSquare className="size-4.5" /></span>
                <div className="min-w-40 flex-1"><p className="text-sm font-semibold">{campaignTitle(c)}</p><p className="line-clamp-1 text-xs text-muted">{campaignAudience(c)} · {formatDateTime(c.sentAt)}</p></div>
                <div className="text-right text-xs"><p className="font-semibold text-ink">{tr('{n} recipients', { n: c.recipients })}</p><p className="text-muted">{tr('{n} credits', { n: c.credits })}</p></div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
