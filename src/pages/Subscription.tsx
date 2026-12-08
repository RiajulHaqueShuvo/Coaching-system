import { useState } from 'react'
import { Check, Crown, Download, Info } from 'lucide-react'
import { Badge, Button, Card, CardHeader, Modal, PageHeader, ProgressBar, Segmented } from '../components/ui'
import { ANNUAL_MONTHS_CHARGED, PLANS } from '../data/constants'
import { addMonths, formatDate, parseISODate } from '../lib/dates'
import { printInvoice } from '../lib/documents'
import { useToast } from '../lib/toast'
import { cn, formatNumber, formatTaka } from '../lib/utils'
import { changePlan } from '../store/actions'
import { useDB } from '../store/store'
import { tr } from '../lib/locale'

type Plan = (typeof PLANS)[number]
const priceFor = (p: Plan, cycle: 'monthly' | 'annual') => (cycle === 'monthly' ? p.monthly : p.monthly * ANNUAL_MONTHS_CHARGED)
const limit = (n: number) => (Number.isFinite(n) ? formatNumber(n) : '∞')

export default function Subscription() {
  const toast = useToast()
  const settings = useDB((db) => db.settings)
  const invoices = useDB((db) => db.invoices)
  const students = useDB((db) => db.students)
  const recordings = useDB((db) => db.recordings)
  const [cycle, setCycle] = useState<'monthly' | 'annual'>(settings.billingCycle)
  const [switchTo, setSwitchTo] = useState<Plan | null>(null)

  const current = PLANS.find((p) => p.id === settings.plan) ?? PLANS[1]
  const activeStudents = students.filter((s) => s.active).length
  const liveHours = Math.round(recordings.reduce((s, r) => s + r.durationSec, 0) / 3600)
  const lastInvoice = invoices[0]
  const renewsOn = lastInvoice ? addMonths(parseISODate(lastInvoice.date), lastInvoice.cycle === 'annual' ? 12 : 1) : new Date()
  const usage: [string, number, number][] = [['Active students', activeStudents, current.studentLimit], ['Live class hours', liveHours, current.liveHours], ['Staff accounts', 2, current.staff]]

  const confirmSwitch = () => {
    if (!switchTo) return
    if (Number.isFinite(switchTo.studentLimit) && activeStudents > switchTo.studentLimit) {
      toast({ tone: 'error', title: tr("Too many students for this plan"), description: tr('{plan} allows {limit} students; you have {n}.', { plan: switchTo.name, limit: limit(switchTo.studentLimit), n: activeStudents }) })
      setSwitchTo(null)
      return
    }
    changePlan(switchTo.id, cycle, priceFor(switchTo, cycle), switchTo.name)
    toast({ tone: 'success', title: tr('You’re on {plan}', { plan: switchTo.name }), description: `${cycle === 'annual' ? tr('Annual billing') : tr('Monthly billing')} · ${formatTaka(priceFor(switchTo, cycle))}` })
    setSwitchTo(null)
  }

  return (
    <>
      <PageHeader title={tr("Subscription")} description={tr("Manage your EduPilot plan and billing.")} />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-6 bg-gradient-to-r from-brand-600 to-brand-800 p-6 text-white">
          <span className="grid size-14 place-items-center rounded-2xl bg-white/15"><Crown className="size-7" /></span>
          <div className="flex-1">
            <p className="text-sm text-brand-100">{tr("Current plan")}</p>
            <p className="text-2xl font-bold">{current.name} · {formatTaka(priceFor(current, settings.billingCycle))}/{settings.billingCycle === 'annual' ? tr("year") : tr("month")}</p>
            <p className="mt-1 text-[13px] text-brand-100">{tr("Renews on")} {formatDate(renewsOn.toISOString().slice(0, 10))}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-3">
          {usage.map(([label, used, max]) => (
            <div key={label}>
              <div className="mb-1.5 flex justify-between text-[13px]"><span className="font-medium text-ink-soft">{tr(label)}</span><span className="text-muted"><b className="text-ink">{formatNumber(used)}</b> / {limit(max)}</span></div>
              <ProgressBar label={tr('{label} used', { label: tr(label) })} value={Number.isFinite(max) && max > 0 ? (used / max) * 100 : max === 0 ? 100 : 5} tone={Number.isFinite(max) && used / max > 0.8 ? 'amber' : 'brand'} />
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-8 mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{tr("Plans")}</h2>
        <div className="flex items-center gap-3">
          <Segmented label={tr("Billing cycle")} value={cycle} onChange={setCycle} options={[{ value: 'monthly', label: tr("Monthly") }, { value: 'annual', label: tr("Annual") }]} />
          <Badge tone="green">{tr("Annual: 2 months free")}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {PLANS.map((p) => {
          const isCurrent = p.id === current.id && cycle === settings.billingCycle
          const isUpgrade = p.monthly > current.monthly
          return (
            <div key={p.id} className={cn('card flex flex-col p-6', p.id === current.id && 'border-brand-500 ring-4 ring-brand-500/12')}>
              <div className="flex items-center justify-between"><p className="text-base font-semibold">{p.name}</p>{p.id === current.id && <Badge tone="blue">{tr("Current plan")}</Badge>}</div>
              <p className="mt-4"><span className="text-3xl font-bold tabular-nums">{formatTaka(priceFor(p, cycle))}</span><span className="text-sm text-muted">/{cycle === 'monthly' ? tr("month") : tr("year")}</span></p>
              <ul className="mt-6 flex-1 space-y-3">
                {p.features.map((f) => <li key={f} className="flex items-start gap-2.5 text-[13px] text-ink-soft"><span className="mt-0.5 grid size-4 place-items-center rounded-full bg-emerald-50 text-emerald-700"><Check className="size-3" strokeWidth={3} /></span>{tr(f)}</li>)}
              </ul>
              <Button className="mt-6 w-full" variant={isCurrent ? 'secondary' : 'primary'} disabled={isCurrent} onClick={() => setSwitchTo(p)}>
                {isCurrent ? tr("Your plan") : p.id === current.id ? (cycle === 'annual' ? tr('Switch to annual') : tr('Switch to monthly')) : isUpgrade ? tr("Upgrade") : tr("Downgrade")}
              </Button>
            </div>
          )
        })}
      </div>

      <Card className="mt-8 overflow-hidden">
        <CardHeader title={tr("Billing history")} />
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={tr("Table")}>
          <table className="table-base table-stack">
            <thead><tr><th>{tr("Invoice")}</th><th>{tr("Date")}</th><th>{tr("Plan")}</th><th>{tr("Amount")}</th><th>{tr("Status")}</th><th className="text-right">{tr("Invoice")}</th></tr></thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="cell-primary font-mono text-xs">{i.id}</td><td data-label={tr("Date")} className="text-muted">{formatDate(i.date)}</td><td data-label={tr("Plan")}>{i.plan} · {i.cycle === 'annual' ? tr("Annual") : tr("Monthly")}</td>
                  <td data-label={tr("Amount")} className="font-semibold tabular-nums">{formatTaka(i.amount)}</td><td data-label={tr("Status")}><Badge tone="green" dot>{tr("Paid")}</Badge></td>
                  <td className="cell-check"><Button size="sm" variant="ghost" icon={Download} onClick={() => printInvoice(i, settings)}>{tr("PDF")}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(switchTo)}
        onClose={() => setSwitchTo(null)}
        title={switchTo ? tr('Switch to {plan}?', { plan: switchTo.name }) : ''}
        footer={<><Button variant="secondary" onClick={() => setSwitchTo(null)}>{tr("Cancel")}</Button><Button onClick={confirmSwitch}>{tr('Confirm')} · {switchTo && formatTaka(priceFor(switchTo, cycle))}</Button></>}
      >
        {switchTo && (
          <>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-muted">{tr("New plan")}</dt><dd className="font-semibold">{switchTo.name} · {cycle === 'annual' ? tr('Annual') : tr('Monthly')}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{tr("Student limit")}</dt><dd className="font-semibold">{limit(switchTo.studentLimit)} ({tr('you have {n}', { n: activeStudents })})</dd></div>
              <div className="flex justify-between border-t border-line pt-3"><dt className="font-semibold">{tr("Charged today")}</dt><dd className="text-lg font-bold text-brand-700">{formatTaka(priceFor(switchTo, cycle))}</dd></div>
            </dl>
            <p className="mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800"><Info className="size-4 shrink-0" /> {tr("Demo mode: the plan changes and an invoice is created, but no payment is taken.")}</p>
          </>
        )}
      </Modal>
    </>
  )
}
