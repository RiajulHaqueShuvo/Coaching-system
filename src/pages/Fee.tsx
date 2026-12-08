import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Banknote, CircleCheck, Clock, Printer, Wallet } from 'lucide-react'
import { AffixInput, Avatar, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, SearchInput, Segmented, Select, StatCard } from '../components/ui'
import { FEE_STATUS_META, PAYMENT_METHODS } from '../data/constants'
import { printDueList, printReceipt } from '../lib/documents'
import { addMonths, formatMonth, monthKey } from '../lib/dates'
import { useToast } from '../lib/toast'
import { formatNumber, formatTaka } from '../lib/utils'
import { collectTuition } from '../store/actions'
import { useStudentRows, useSettings, type StudentRow } from '../store/hooks'
import { getState, useDB } from '../store/store'
import type { FeeStatus, PaymentMethod } from '../store/types'

const MONTH_OPTIONS = Array.from({ length: 6 }, (_, i) => monthKey(addMonths(new Date(), -i)))

export default function Fee() {
  const toast = useToast()
  const settings = useSettings()
  const transactions = useDB((db) => db.transactions)
  const [params, setParams] = useSearchParams()
  const [month, setMonth] = useState(MONTH_OPTIONS[0])
  const rowsAll = useStudentRows(month)
  const [filter, setFilter] = useState<'all' | FeeStatus | 'unpaid'>('all')
  const [query, setQuery] = useState('')
  const [collectingId, setCollectingId] = useState<string | null>(null)

  // Only active students owe tuition; inactive ones still show if they paid.
  const billable = useMemo(() => rowsAll.filter((r) => r.student.active || r.paid > 0), [rowsAll])
  const rows = useMemo(() => billable.filter((r) => {
    if (filter === 'unpaid' ? r.status === 'paid' : filter !== 'all' && r.status !== filter) return false
    const q = query.toLowerCase()
    return !q || r.student.name.toLowerCase().includes(q) || r.student.id.toLowerCase().includes(q)
  }), [billable, filter, query])

  const totals = useMemo(() => {
    const expected = billable.reduce((s, r) => s + r.student.monthlyFee, 0)
    const collected = billable.reduce((s, r) => s + Math.min(r.paid, r.student.monthlyFee), 0)
    return { expected, collected, outstanding: expected - collected, dueCount: billable.filter((r) => r.status !== 'paid').length }
  }, [billable])

  // Deep link from the student profile: /fee?collect=REG-…
  useEffect(() => {
    const id = params.get('collect')
    if (id) {
      setCollectingId(id)
      setParams({}, { replace: true })
    }
  }, [params, setParams])

  const collecting = rowsAll.find((r) => r.student.id === collectingId)

  const printReceiptFor = (row: StudentRow) => {
    const payment = transactions.find((t) => t.studentId === row.student.id && t.forMonth === month)
    if (payment) printReceipt(payment, settings, row.student)
  }

  return (
    <>
      <PageHeader
        title="Fee Collection"
        crumb="Fee"
        description="Collect monthly tuition, print receipts and follow up on dues."
        actions={
          <>
            <div className="w-40">
              <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" className="h-10">
                {MONTH_OPTIONS.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
              </Select>
            </div>
            <Button
              variant="secondary"
              icon={Printer}
              disabled={!totals.dueCount}
              onClick={() => printDueList(billable.filter((r) => r.status !== 'paid').map((r) => ({ student: r.student, due: r.due, status: FEE_STATUS_META[r.status].label })), month, settings)}
            >
              Print due list
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        <StatCard label="Expected" value={formatTaka(totals.expected)} icon={Wallet} hint={formatMonth(month)} />
        <StatCard label="Collected" value={formatTaka(totals.collected)} icon={CircleCheck} tone="green" hint={totals.expected ? `${Math.round((totals.collected / totals.expected) * 100)}% of target` : undefined} />
        <StatCard label="Outstanding" value={formatTaka(totals.outstanding)} icon={AlertTriangle} tone="rose" hint={`${totals.dueCount} students`} />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label="Fee status"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: billable.length },
              { value: 'unpaid', label: 'Unpaid', count: totals.dueCount },
              { value: 'partial', label: 'Partial' },
              { value: 'overdue', label: 'Overdue' },
              { value: 'paid', label: 'Paid' },
            ]}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="Search student or ID…" />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Wallet} title={filter === 'unpaid' ? 'Everyone has paid 🎉' : 'Nothing here'} body="No students match this filter." />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
            <table className="table-base table-stack">
              <thead><tr><th>Student</th><th>Class</th><th>Monthly fee</th><th>Paid</th><th>Due</th><th>Status</th><th className="text-right">Action</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.student.id}>
                    <td className="cell-primary"><div className="flex items-center gap-3"><Avatar name={r.student.name} src={r.student.photo} size="sm" /><div><p className="font-semibold">{r.student.name}</p><p className="text-xs text-muted">{r.student.id}</p></div></div></td>
                    <td data-label="Class" className="text-ink-soft">{r.student.className}</td>
                    <td data-label="Monthly fee" className="tabular-nums">{formatTaka(r.student.monthlyFee)}</td>
                    <td data-label="Paid" className="font-semibold text-emerald-700 tabular-nums">{r.paid ? formatTaka(r.paid) : '—'}</td>
                    <td data-label="Due" className="font-semibold tabular-nums">{r.due ? formatTaka(r.due) : '—'}</td>
                    <td data-label="Status"><Badge tone={FEE_STATUS_META[r.status].tone} dot>{FEE_STATUS_META[r.status].label}</Badge></td>
                    <td className="cell-actions text-right">
                      <div className="flex justify-end gap-1.5">
                        {r.paid > 0 && <Button size="sm" variant="ghost" icon={Printer} onClick={() => printReceiptFor(r)}>Receipt</Button>}
                        {r.status !== 'paid' && <Button size="sm" icon={Banknote} onClick={() => setCollectingId(r.student.id)}>Collect</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {collecting && (
        <CollectModal
          key={collecting.student.id + month}
          row={collecting}
          month={month}
          onClose={() => setCollectingId(null)}
          onDone={(amount, method, receiptId) => {
            setCollectingId(null)
            const payment = findTransaction(receiptId)
            toast({
              tone: 'success',
              title: 'Payment recorded',
              description: `${formatTaka(amount)} from ${collecting.student.name} via ${method}`,
              action: payment ? { label: 'Print receipt', onClick: () => printReceipt(payment, settings, collecting.student) } : undefined,
            })
          }}
        />
      )}
    </>
  )
}

/** Reads a just-created payment straight from the store (the hook's copy updates on the next render). */
const findTransaction = (id: string) => getState().transactions.find((t) => t.id === id)

function CollectModal({ row, month, onClose, onDone }: {
  row: StudentRow
  month: string
  onClose: () => void
  onDone: (amount: number, method: PaymentMethod, receiptId: string) => void
}) {
  const [amount, setAmount] = useState(String(row.due || row.student.monthlyFee))
  const [method, setMethod] = useState<PaymentMethod>('bKash')
  const [txnId, setTxnId] = useState('')
  const [saving, setSaving] = useState(false)

  const needsTxn = method === 'bKash' || method === 'Nagad'
  const amountValue = Number(amount || 0)
  const txnValid = !needsTxn || /^[A-Z0-9]{8,12}$/i.test(txnId.trim())
  const canSubmit = amountValue > 0 && txnValid

  const submit = async () => {
    if (!canSubmit) return
    setSaving(true)
    await new Promise((r) => setTimeout(r, 300))
    const t = collectTuition({ student: row.student, amount: amountValue, method, forMonth: month, txnId })
    onDone(amountValue, method, t.id)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Collect payment"
      description={`${row.student.name} · ${row.student.className} · ${formatMonth(month)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={CircleCheck} loading={saving} disabled={!canSubmit} onClick={submit}>Record {amountValue ? formatTaka(amountValue) : 'payment'}</Button></>}
    >
      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-3 rounded-xl bg-gray-50 p-3.5 text-center text-[13px]">
          <div><p className="text-muted">Monthly fee</p><p className="font-semibold">{formatTaka(row.student.monthlyFee)}</p></div>
          <div><p className="text-muted">Already paid</p><p className="font-semibold text-emerald-700">{formatTaka(row.paid)}</p></div>
          <div><p className="text-muted">Due</p><p className="font-semibold text-red-600">{formatTaka(row.due)}</p></div>
        </div>
        <Field label="Amount" htmlFor="pay-amount" required hint={amountValue > row.due && row.due > 0 ? 'More than the amount due. The extra is recorded as an advance.' : undefined}>
          <AffixInput id="pay-amount" prefix="৳" inputMode="numeric" value={amount ? formatNumber(Number(amount)) : ''} onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 7))} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold text-ink-soft">Payment method</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PAYMENT_METHODS.map((m) => (
              <label key={m} className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2.5 text-[13px] font-semibold transition ${method === m ? 'border-brand-500 bg-brand-50 text-brand-700 ring-4 ring-brand-500/10' : 'border-line text-ink-soft hover:bg-gray-50'}`}>
                <input type="radio" name="method" className="sr-only" checked={method === m} onChange={() => setMethod(m)} />{m}
              </label>
            ))}
          </div>
        </fieldset>
        {needsTxn && (
          <Field label="Transaction ID" htmlFor="txn" required error={txnId && !txnValid ? 'TrxID is 8–12 letters or digits' : undefined} hint={`Copy the TrxID from the ${method} confirmation SMS`}>
            <input id="txn" className="input uppercase" value={txnId} onChange={(e) => setTxnId(e.target.value.replace(/\s/g, ''))} placeholder="e.g. 9KF27XQ1ML" aria-invalid={txnId && !txnValid ? true : undefined} />
          </Field>
        )}
        <p className="flex items-center gap-2 text-xs text-muted"><Clock className="size-3.5" /> The payment is added to Income and a receipt can be printed right after.</p>
      </div>
    </Modal>
  )
}
