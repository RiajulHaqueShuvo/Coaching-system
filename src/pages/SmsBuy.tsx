import { useState } from 'react'
import { Check, Info, ShieldCheck, Sparkles } from 'lucide-react'
import { Badge, Button, Card, CardHeader, Modal, PageHeader } from '../components/ui'
import { SMS_PACKAGES } from '../data/constants'
import { formatDate } from '../lib/dates'
import { useToast } from '../lib/toast'
import { cn, formatNumber, formatTaka } from '../lib/utils'
import { buySmsCredits } from '../store/actions'
import { useDB } from '../store/store'
import { localDigits, tr } from '../lib/locale'

const GATEWAYS = [
  { id: 'bKash', className: 'text-[#c8105f]' },
  { id: 'Nagad', className: 'text-[#a14a06]' },
  { id: 'Card', className: 'text-brand-600' },
]

export default function SmsBuy() {
  const toast = useToast()
  const balance = useDB((db) => db.smsBalance)
  const purchases = useDB((db) => db.smsPurchases)
  const [selected, setSelected] = useState('growth')
  const [gateway, setGateway] = useState('bKash')
  const [confirming, setConfirming] = useState(false)
  const [processing, setProcessing] = useState(false)
  const pack = SMS_PACKAGES.find((p) => p.id === selected)!

  const purchase = async () => {
    setProcessing(true)
    await new Promise((r) => setTimeout(r, 900))
    buySmsCredits(pack, gateway)
    setProcessing(false)
    setConfirming(false)
    toast({ tone: 'success', title: tr('{n} credits added', { n: pack.credits }), description: tr('New balance: {n} · cost added to Expense', { n: balance + pack.credits }) })
  }

  return (
    <>
      <PageHeader title={tr("Buy SMS")} crumb={tr("SMS Buy")} description={tr('Current balance: {n} credits. Credits are added as soon as payment completes.', { n: balance })} />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {SMS_PACKAGES.map((p) => {
          const active = selected === p.id
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelected(p.id)}
              aria-pressed={active}
              className={cn('card relative flex flex-col p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-pop', active && 'border-brand-500 ring-4 ring-brand-500/12')}
            >
              {p.popular && <span className="absolute -top-2.5 right-4"><Badge tone="blue"><Sparkles className="size-3" /> {tr("Most popular")}</Badge></span>}
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-muted">{p.name}</p>
                <span className={cn('grid size-5 place-items-center rounded-full border-2', active ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-300')}>{active && <Check className="size-3" strokeWidth={3} />}</span>
              </div>
              <p className="mt-3 text-3xl font-bold tabular-nums">{formatNumber(p.credits)}</p>
              <p className="text-xs text-muted">{tr("SMS credits")}</p>
              <p className="mt-4 text-lg font-bold text-brand-700">{formatTaka(p.price)}</p>
              <p className="text-xs text-muted">{tr('৳{n} per SMS', { n: localDigits((p.price / p.credits).toFixed(2)) })}</p>
              <ul className="mt-4 space-y-2 border-t border-line pt-4">
                {p.perks.map((perk) => <li key={perk} className="flex items-center gap-2 text-[13px] text-ink-soft"><Check className="size-3.5 text-emerald-500" />{tr(perk)}</li>)}
              </ul>
            </button>
          )
        })}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={tr("Payment method")} />
          <div className="grid grid-cols-3 gap-3 px-5">
            {GATEWAYS.map((g) => (
              <button key={g.id} type="button" onClick={() => setGateway(g.id)} aria-pressed={gateway === g.id} className={cn('rounded-xl border py-4 text-base font-bold transition', g.className, gateway === g.id ? 'border-brand-500 bg-brand-50/40 ring-4 ring-brand-500/10' : 'border-line hover:bg-gray-50')}>
                {tr(g.id)}
              </button>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
            <p className="flex items-center gap-2 text-xs text-muted"><ShieldCheck className="size-4 text-emerald-500" /> {tr("Payments are processed securely by the gateway.")}</p>
            <Button onClick={() => setConfirming(true)}>{tr('Buy {name}', { name: pack.name })} · {formatTaka(pack.price)}</Button>
          </div>
        </Card>
        <Card>
          <CardHeader title={tr("Purchase history")} />
          <ul className="divide-y divide-line border-t border-line">
            {purchases.map((p) => (
              <li key={p.id} className="flex items-center justify-between px-5 py-3.5">
                <div><p className="text-[13px] font-semibold">{p.pack} · {formatNumber(p.credits)}</p><p className="text-xs text-muted">{formatDate(p.date)} · {tr(p.via)}</p></div>
                <span className="text-sm font-semibold tabular-nums">{formatTaka(p.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Modal
        open={confirming}
        onClose={() => !processing && setConfirming(false)}
        title={tr("Confirm purchase")}
        footer={<><Button variant="secondary" disabled={processing} onClick={() => setConfirming(false)}>{tr("Cancel")}</Button><Button loading={processing} onClick={purchase}>{tr('Pay {amount} with {gateway}', { amount: formatTaka(pack.price), gateway: tr(gateway) })}</Button></>}
      >
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted">{tr("Package")}</dt><dd className="font-semibold">{pack.name}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">{tr("Credits")}</dt><dd className="font-semibold">{formatNumber(pack.credits)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">{tr("Balance after")}</dt><dd className="font-semibold">{formatNumber(balance + pack.credits)}</dd></div>
          <div className="flex justify-between border-t border-line pt-3"><dt className="font-semibold">{tr("Total")}</dt><dd className="text-lg font-bold text-brand-700">{formatTaka(pack.price)}</dd></div>
        </dl>
        <p className="mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800"><Info className="size-4 shrink-0" /> {tr('Demo mode: no real money is charged. Credits are added and the cost is recorded in Expense. Connect the {gateway} merchant API to take real payments.', { gateway: tr(gateway) })}</p>
      </Modal>
    </>
  )
}
