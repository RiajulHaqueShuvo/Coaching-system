import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronLeft, ChevronRight, Download, Plus, Printer, Receipt, Trash2, type LucideIcon } from 'lucide-react'
import { AffixInput, Badge, Button, Card, CardHeader, EmptyState, Field, Modal, PageHeader, SearchInput, Select, StatCard } from './ui'
import { PAYMENT_METHODS } from '../data/constants'
import { addMonths, formatDate, formatMonth, monthKey, todayISO } from '../lib/dates'
import { printReceipt } from '../lib/documents'
import { downloadCsv } from '../lib/export'
import { useToast } from '../lib/toast'
import { formatNumber, formatTaka } from '../lib/utils'
import { addTransaction, deleteTransaction } from '../store/actions'
import { useSettings } from '../store/hooks'
import { monthlySeries, percentChange, sumByMonth } from '../store/selectors'
import { useDB } from '../store/store'
import type { PaymentMethod, Transaction } from '../store/types'

const METHOD_TONE = { bKash: 'red', Nagad: 'amber', Cash: 'green', Bank: 'blue' } as const
const PAGE_SIZE = 10

interface LedgerProps {
  kind: Transaction['kind']
  title: string
  description: string
  categories: string[]
  icon: LucideIcon
}

/** Shared screen for Income and Expense: same mechanics, different data and wording. */
export function Ledger({ kind, title, description, categories, icon }: LedgerProps) {
  const toast = useToast()
  const settings = useSettings()
  const allTransactions = useDB((db) => db.transactions)
  const students = useDB((db) => db.students)
  const items = useMemo(() => allTransactions.filter((t) => t.kind === kind).sort((a, b) => b.date.localeCompare(a.date)), [allTransactions, kind])

  const [month, setMonth] = useState(monthKey())
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<Transaction | null>(null)

  const monthItems = useMemo(() => items.filter((t) => monthKey(t.date) === month), [items, month])
  const visible = useMemo(
    () => monthItems.filter((t) => (!category || t.category === category) && t.title.toLowerCase().includes(query.toLowerCase())),
    [monthItems, query, category],
  )
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)

  const total = monthItems.reduce((s, t) => s + t.amount, 0)
  const previousMonth = monthKey(addMonths(new Date(`${month}-01T00:00:00`), -1))
  const previousTotal = sumByMonth(allTransactions, kind, previousMonth)
  const byCategory = categories
    .map((c) => ({ c, v: monthItems.filter((t) => t.category === c).reduce((s, t) => s + t.amount, 0) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)
  const series = useMemo(() => monthlySeries(allTransactions), [allTransactions])
  const accent = kind === 'income' ? '#4f46e5' : '#f43f5e'
  const isCurrentMonth = month === monthKey()

  const shiftMonth = (delta: number) => {
    setMonth(monthKey(addMonths(new Date(`${month}-01T00:00:00`), delta)))
    setPage(1)
  }

  const exportCsv = () => {
    downloadCsv(`${kind}-${month}.csv`, ['Reference', 'Date', 'Description', 'Category', 'Method', 'Amount', 'Recorded by'],
      visible.map((t) => [t.id, t.date, t.title, t.category, t.method, t.amount, t.by]))
    toast({ tone: 'success', title: 'Export ready', description: `${visible.length} ${kind} entries for ${formatMonth(month)}.` })
  }

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={<><Button variant="secondary" icon={Download} disabled={!visible.length} onClick={exportCsv}>Export</Button><Button icon={Plus} onClick={() => setAdding(true)}>Add {kind}</Button></>}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        <StatCard label={`Total ${kind} · ${formatMonth(month, 'short')}`} value={formatTaka(total)} icon={icon} delta={percentChange(total, previousTotal)} hint="vs previous month" tone={kind === 'income' ? 'brand' : 'rose'} />
        <StatCard label="Entries" value={String(monthItems.length)} icon={Receipt} tone="sky" hint={formatMonth(month)} />
        <StatCard label="Largest category" value={byCategory[0]?.c ?? '—'} icon={icon} tone="amber" hint={byCategory[0] ? formatTaka(byCategory[0].v) : 'No entries yet'} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={`Monthly ${kind}`} description="Last 8 months · click a bar to open that month" />
          <div className="h-64 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#eef0f4" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} dy={8} />
                <YAxis tickFormatter={(v) => `৳${Math.round(Number(v) / 1000)}k`} tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} width={56} />
                <Tooltip cursor={{ fill: '#f5f6fa' }} formatter={(v) => formatTaka(Number(v))} contentStyle={{ borderRadius: 12, border: '1px solid #e8eaf0', fontSize: 13 }} />
                <Bar dataKey={kind} name={title} fill={accent} radius={[6, 6, 0, 0]} maxBarSize={36} className="cursor-pointer" onClick={(_data, index) => { const key = series[index]?.key; if (key) { setMonth(key); setPage(1) } }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="By category" description={formatMonth(month)} />
          {byCategory.length === 0 ? (
            <p className="px-5 pb-5 text-[13px] text-muted">No {kind} recorded this month.</p>
          ) : (
            <ul className="space-y-4 px-5 pb-5">
              {byCategory.map(({ c, v }) => (
                <li key={c}>
                  <button type="button" onClick={() => setCategory(category === c ? '' : c)} className="w-full text-left">
                    <div className="mb-1.5 flex justify-between text-[13px]"><span className={category === c ? 'font-semibold text-brand-700' : 'font-medium text-ink-soft'}>{c}</span><span className="font-semibold tabular-nums">{formatTaka(v)}</span></div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full" style={{ width: `${(v / total) * 100}%`, background: accent }} /></div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)} className="grid size-9 place-items-center rounded-lg border border-line hover:bg-gray-50"><ChevronLeft className="size-4" /></button>
            <h3 className="min-w-36 text-center text-[15px] font-semibold">{formatMonth(month)}</h3>
            <button type="button" aria-label="Next month" disabled={isCurrentMonth} onClick={() => shiftMonth(1)} className="grid size-9 place-items-center rounded-lg border border-line hover:bg-gray-50 disabled:opacity-40"><ChevronRight className="size-4" /></button>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1) }} placeholder="Search entries…" />
            <div className="sm:w-44"><Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }} aria-label="Category" className="h-10"><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</Select></div>
          </div>
        </div>
        {visible.length === 0 ? (
          <EmptyState icon={Receipt} title="No entries" body={monthItems.length ? 'Nothing matches your filters.' : `No ${kind} recorded in ${formatMonth(month)}.`} action={<Button icon={Plus} onClick={() => setAdding(true)}>Add {kind}</Button>} />
        ) : (
          <>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
              <table className="table-base table-stack">
                <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th className="text-right">Amount</th><th className="w-20"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map((t) => (
                    <tr key={t.id} className="group">
                      <td data-label="Date" className="text-muted">{formatDate(t.date)}</td>
                      <td className="cell-primary"><p className="font-semibold">{t.title}</p><p className="text-xs text-muted">{t.id} · by {t.by}{t.txnId ? ` · TrxID ${t.txnId}` : ''}</p></td>
                      <td data-label="Category"><Badge tone="gray">{t.category}</Badge></td>
                      <td data-label="Method"><Badge tone={METHOD_TONE[t.method]}>{t.method}</Badge></td>
                      <td data-label="Amount" className={`text-right font-semibold tabular-nums ${kind === 'income' ? 'text-emerald-700' : 'text-red-600'}`}>{kind === 'income' ? '+' : '−'}{formatTaka(t.amount)}</td>
                      <td className="cell-check">
                        <div className="flex justify-end gap-1 transition [@media(hover:hover)_and_(width>=48rem)]:opacity-0 [@media(hover:hover)_and_(width>=48rem)]:group-hover:opacity-100 group-focus-within:opacity-100">
                          {kind === 'income' && <button type="button" aria-label="Print receipt" title="Print receipt" onClick={() => printReceipt(t, settings, students.find((s) => s.id === t.studentId))} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink md:size-8"><Printer className="size-4" /></button>}
                          <button type="button" aria-label="Delete entry" title="Delete" onClick={() => setDeleting(t)} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600 md:size-8"><Trash2 className="size-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[13px] text-muted">
              <span>{visible.length} entries · <b className="text-ink">{formatTaka(visible.reduce((s, t) => s + t.amount, 0))}</b></span>
              {pageCount > 1 && (
                <div className="flex items-center gap-2">
                  <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="grid size-8 place-items-center rounded-lg border border-line disabled:opacity-40"><ChevronLeft className="size-4" /></button>
                  <span>{currentPage} / {pageCount}</span>
                  <button type="button" aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} className="grid size-8 place-items-center rounded-lg border border-line disabled:opacity-40"><ChevronRight className="size-4" /></button>
                </div>
              )}
            </div>
          </>
        )}
      </Card>

      {adding && <AddEntryModal kind={kind} categories={categories} onClose={() => setAdding(false)} onAdded={(t) => { setAdding(false); setMonth(monthKey(t.date)); toast({ tone: 'success', title: `${kind === 'income' ? 'Income' : 'Expense'} added`, description: `${t.title} · ${formatTaka(t.amount)}` }) }} />}

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this entry?"
        description={deleting ? `${deleting.title} · ${formatTaka(deleting.amount)}` : undefined}
        footer={<><Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button><Button variant="danger" icon={Trash2} onClick={() => { if (deleting) { deleteTransaction(deleting.id); toast({ tone: 'success', title: 'Entry deleted' }) } setDeleting(null) }}>Delete</Button></>}
      >
        <p className="text-sm text-muted">{deleting?.studentId ? 'This is a student payment. Deleting it marks that month as unpaid again.' : 'This cannot be undone.'}</p>
      </Modal>
    </>
  )
}

function AddEntryModal({ kind, categories, onClose, onAdded }: { kind: Transaction['kind']; categories: string[]; onClose: () => void; onAdded: (t: Transaction) => void }) {
  const [draft, setDraft] = useState({ title: '', category: categories[0], amount: '', method: 'Cash' as PaymentMethod, date: todayISO() })
  const valid = draft.title.trim() && Number(draft.amount) > 0 && draft.date

  const add = () => {
    if (!valid) return
    onAdded(addTransaction({ kind, title: draft.title.trim(), category: draft.category, method: draft.method, amount: Number(draft.amount), date: draft.date }))
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Add ${kind}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Plus} disabled={!valid} onClick={add}>Add {kind}</Button></>}
    >
      <form onSubmit={(e) => { e.preventDefault(); add() }} className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Description" htmlFor="l-title" required className="sm:col-span-2"><input id="l-title" autoFocus className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={kind === 'income' ? 'e.g. Book sales' : 'e.g. Generator fuel'} /></Field>
        <Field label="Amount" htmlFor="l-amount" required><AffixInput id="l-amount" prefix="৳" inputMode="numeric" value={draft.amount ? formatNumber(Number(draft.amount)) : ''} onChange={(e) => setDraft({ ...draft, amount: e.target.value.replace(/\D/g, '').slice(0, 8) })} /></Field>
        <Field label="Date" htmlFor="l-date" required><input id="l-date" type="date" max={todayISO()} className="input" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></Field>
        <Field label="Category" htmlFor="l-cat"><Select id="l-cat" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>{categories.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Method" htmlFor="l-method"><Select id="l-method" value={draft.method} onChange={(e) => setDraft({ ...draft, method: e.target.value as PaymentMethod })}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}
