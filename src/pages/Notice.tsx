import { tr } from '../lib/locale'
import { useEffect, useMemo, useState } from 'react'
import { Megaphone, Pencil, Pin, PinOff, Plus, Trash2, Users } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Segmented, Select } from '../components/ui'
import { timeAgo } from '../lib/dates'
import { useToast } from '../lib/toast'
import { cn } from '../lib/utils'
import { smsCredits } from '../lib/sms'
import { deleteNotice, InsufficientCreditsError, markAllNoticesRead, publishNotice, sendSms, updateNotice } from '../store/actions'
import { useDB } from '../store/store'
import type { Notice as NoticeItem, Student } from '../store/types'

const PRIORITY = {
  high: { label: 'Important', tone: 'red', bar: 'bg-red-500' },
  normal: { label: 'General', tone: 'blue', bar: 'bg-brand-500' },
  low: { label: 'Info', tone: 'gray', bar: 'bg-gray-300' },
} as const

/** Each audience maps to the students whose guardians should receive the notice by SMS. */
const AUDIENCES: { label: string; match: (s: Student) => boolean }[] = [
  { label: 'All students & guardians', match: () => true },
  { label: 'Class 10', match: (s) => s.className === 'Class 10' },
  { label: 'Class 9 & 10', match: (s) => s.className === 'Class 9' || s.className === 'Class 10' },
  { label: 'HSC 1st & 2nd Year', match: (s) => s.className.startsWith('HSC') },
  { label: 'Class 6–8', match: (s) => ['Class 6', 'Class 7', 'Class 8'].includes(s.className) },
]

interface Draft { title: string; body: string; audience: string; priority: NoticeItem['priority']; sms: boolean }
const EMPTY: Draft = { title: '', body: '', audience: AUDIENCES[0].label, priority: 'normal', sms: false }

export default function Notice() {
  const toast = useToast()
  const notices = useDB((db) => db.notices)
  const students = useDB((db) => db.students)
  const [filter, setFilter] = useState<'all' | NoticeItem['priority']>('all')
  const [editor, setEditor] = useState<{ id?: string; draft: Draft } | null>(null)
  const [deleting, setDeleting] = useState<NoticeItem | null>(null)

  // Unread notices are what drive the sidebar badge; opening this page means the admin has seen them.
  const unreadIds = useMemo(() => new Set(notices.filter((n) => !n.read).map((n) => n.id)), [notices])
  const [newIds] = useState(unreadIds)
  useEffect(() => {
    const t = window.setTimeout(markAllNoticesRead, 1500)
    return () => window.clearTimeout(t)
  }, [])

  const visible = notices
    .filter((n) => filter === 'all' || n.priority === filter)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))

  const save = () => {
    if (!editor) return
    const { id, draft } = editor
    if (id) {
      updateNotice(id, { title: draft.title.trim(), body: draft.body.trim(), audience: draft.audience, priority: draft.priority })
      toast({ tone: 'success', title: tr("Notice updated") })
      setEditor(null)
      return
    }
    publishNotice({ title: draft.title.trim(), body: draft.body.trim(), audience: draft.audience, priority: draft.priority })
    let smsNote = ''
    if (draft.sms) {
      const match = AUDIENCES.find((a) => a.label === draft.audience)?.match ?? (() => true)
      const recipients = students.filter((s) => s.active && match(s)).length
      try {
        sendSms({ title: `Notice: ${draft.title.trim()}`, audience: draft.audience, message: draft.title.trim(), recipients, credits: smsCredits(draft.title.trim(), recipients) })
        smsNote = ' ' + tr('SMS sent to {n} guardian(s).', { n: recipients })
      } catch (error) {
        if (error instanceof InsufficientCreditsError) smsNote = ' ' + tr('SMS not sent: not enough credits.')
        else throw error
      }
    }
    toast({ tone: 'success', title: tr("Notice published"), description: tr(draft.audience) + '.' + smsNote })
    setEditor(null)
  }

  const draft = editor?.draft
  const setDraft = (patch: Partial<Draft>) => setEditor((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e))

  return (
    <>
      <PageHeader title={tr("Notice Board")} crumb={tr("Notice")} description={tr("Publish announcements to students and guardians.")} actions={<Button icon={Plus} onClick={() => setEditor({ draft: EMPTY })}>{tr("New notice")}</Button>} />

      <div className="mb-5">
        <Segmented label={tr("Priority")} value={filter} onChange={setFilter} options={[
          { value: 'all', label: tr("All"), count: notices.length },
          { value: 'high', label: tr("Important"), count: notices.filter((n) => n.priority === 'high').length },
          { value: 'normal', label: tr("General") },
          { value: 'low', label: tr("Info") },
        ]} />
      </div>

      {visible.length === 0 ? (
        <Card><EmptyState icon={Megaphone} title={tr("No notices")} body={tr("Published notices will appear here.")} action={<Button icon={Plus} onClick={() => setEditor({ draft: EMPTY })}>{tr("New notice")}</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visible.map((n) => (
            <article key={n.id} className="card group relative overflow-hidden p-5 pl-6 transition hover:shadow-pop">
              <span className={cn('absolute inset-y-0 left-0 w-1', PRIORITY[n.priority].bar)} aria-hidden />
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={PRIORITY[n.priority].tone}>{tr(PRIORITY[n.priority].label)}</Badge>
                  {newIds.has(n.id) && <Badge tone="green" dot>{tr("New")}</Badge>}
                  {n.pinned && <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700"><Pin className="size-3.5" /> {tr("Pinned")}</span>}
                </div>
                <div className="flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                  <button type="button" aria-label={n.pinned ? tr("Unpin notice") : tr("Pin notice")} onClick={() => updateNotice(n.id, { pinned: !n.pinned })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink">{n.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}</button>
                  <button type="button" aria-label={tr("Edit notice")} onClick={() => setEditor({ id: n.id, draft: { title: n.title, body: n.body, audience: n.audience, priority: n.priority, sms: false } })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-gray-100 hover:text-ink"><Pencil className="size-4" /></button>
                  <button type="button" aria-label={tr("Delete notice")} onClick={() => setDeleting(n)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
                </div>
              </div>
              <h2 className="mt-3 text-[15px] font-semibold text-ink">{n.title}</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed whitespace-pre-line text-muted">{n.body}</p>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5"><Users className="size-3.5" />{tr(n.audience)}</span>
                <span>{timeAgo(n.createdAt)}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(editor)}
        onClose={() => setEditor(null)}
        title={editor?.id ? tr("Edit notice") : tr("New notice")}
        description={tr("Shown on the notice board straight away.")}
        footer={<><Button variant="secondary" onClick={() => setEditor(null)}>{tr("Cancel")}</Button><Button icon={Megaphone} disabled={!draft?.title.trim() || !draft?.body.trim()} onClick={save}>{editor?.id ? tr("Save") : tr("Publish")}</Button></>}
      >
        {draft && (
          <div className="space-y-5">
            <Field label={tr("Title")} htmlFor="n-title" required><input id="n-title" autoFocus className="input" value={draft.title} onChange={(e) => setDraft({ title: e.target.value })} placeholder={tr("e.g. Class rescheduled on Friday")} maxLength={120} /></Field>
            <Field label={tr("Details")} htmlFor="n-body" required><textarea id="n-body" rows={4} className="input" value={draft.body} onChange={(e) => setDraft({ body: e.target.value })} /></Field>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label={tr("Audience")} htmlFor="n-aud"><Select id="n-aud" value={draft.audience} onChange={(e) => setDraft({ audience: e.target.value })}>{AUDIENCES.map((a) => <option key={a.label} value={a.label}>{tr(a.label)}</option>)}</Select></Field>
              <Field label={tr("Priority")} htmlFor="n-pri"><Select id="n-pri" value={draft.priority} onChange={(e) => setDraft({ priority: e.target.value as NoticeItem['priority'] })}><option value="high">{tr("Important")}</option><option value="normal">{tr("General")}</option><option value="low">{tr("Info")}</option></Select></Field>
            </div>
            {!editor?.id && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-ink-soft"><input type="checkbox" checked={draft.sms} onChange={(e) => setDraft({ sms: e.target.checked })} className="size-4 accent-brand-600" /> {tr("Also send the title as SMS to guardians (uses credits)")}</label>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={tr("Delete this notice?")}
        description={deleting?.title}
        footer={<><Button variant="secondary" onClick={() => setDeleting(null)}>{tr("Cancel")}</Button><Button variant="danger" icon={Trash2} onClick={() => { if (deleting) { const undo = deleteNotice(deleting.id); toast({ tone: 'success', title: tr("Notice deleted"), action: { label: tr("Undo"), onClick: undo } }) } setDeleting(null) }}>{tr("Delete")}</Button></>}
      >
        <p className="text-sm text-muted">{tr("It will be removed from the notice board. This cannot be undone.")}</p>
      </Modal>
    </>
  )
}
