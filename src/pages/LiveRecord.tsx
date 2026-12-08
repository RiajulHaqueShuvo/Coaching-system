import { localDigits, tr } from '../lib/locale'
import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Eye, EyeOff, Film, HardDrive, Pencil, PlayCircle, Trash2, Upload } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, ProgressBar, SearchInput, Segmented, Select } from '../components/ui'
import { CLASSES } from '../data/constants'
import { formatDate, formatDuration, todayISO } from '../lib/dates'
import { useToast } from '../lib/toast'
import { cn } from '../lib/utils'
import { addRecording, deleteRecording, updateRecording } from '../store/actions'
import { useDB } from '../store/store'
import type { Recording } from '../store/types'

const STORAGE_LIMIT_MB = 100 * 1024
const formatSize = (mb: number) => localDigits(mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`)

/** Reads a video's length from the file itself, without uploading it. */
function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(Math.round(video.duration) || 0) }
    video.onerror = () => { URL.revokeObjectURL(url); resolve(0) }
    video.src = url
  })
}

export default function LiveRecord() {
  const toast = useToast()
  const items = useDB((db) => db.recordings)
  const adminName = useDB((db) => db.settings.adminName)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all')
  const [editing, setEditing] = useState<Recording | null>(null)
  const [deleting, setDeleting] = useState<Recording | null>(null)
  const [playing, setPlaying] = useState<Recording | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const visible = useMemo(() => items.filter((r) =>
    (filter === 'all' || (filter === 'published') === r.published) &&
    (r.title.toLowerCase().includes(query.toLowerCase()) || r.teacher.toLowerCase().includes(query.toLowerCase())),
  ), [items, query, filter])
  const usedMb = items.reduce((s, r) => s + r.sizeMb, 0)

  const togglePublish = (r: Recording) => {
    updateRecording(r.id, { published: !r.published })
    toast({ tone: 'success', title: r.published ? tr("Hidden from students") : tr("Published to students"), description: r.title })
  }

  const onUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('video/')) return toast({ tone: 'error', title: tr("Not a video file"), description: tr("Choose an MP4, WebM or MOV file.") })
    const sizeMb = Math.max(1, Math.round(file.size / 1024 / 1024))
    if (usedMb + sizeMb > STORAGE_LIMIT_MB) return toast({ tone: 'error', title: tr("Storage full"), description: tr("Delete old recordings or upgrade your plan.") })
    const durationSec = await readVideoDuration(file)
    addRecording({ title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), teacher: adminName, className: 'Class 10', durationSec, date: todayISO(), sizeMb, published: false })
    toast({ tone: 'success', title: tr("Video added"), description: tr("It is hidden until you publish it. Edit it to set the title and class.") })
  }

  return (
    <>
      <PageHeader title={tr("Live Record Controller")} description={tr("Manage class recordings students can re-watch.")} actions={<><Button icon={Upload} onClick={() => fileRef.current?.click()}>{tr("Upload video")}</Button><input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={onUpload} /></>} />

      <Card className="mb-6 flex flex-wrap items-center gap-5 p-5">
        <span className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600"><HardDrive className="size-5" /></span>
        <div className="min-w-48 flex-1">
          <div className="mb-1.5 flex justify-between text-[13px]"><span className="font-semibold">{tr("Storage used")}</span><span className="text-muted"><b className="text-ink">{formatSize(usedMb)}</b> {tr("of 100 GB")}</span></div>
          <ProgressBar label={tr("Storage used")} value={(usedMb / STORAGE_LIMIT_MB) * 100} />
        </div>
        <div className="flex gap-6 text-center">
          <div><p className="text-lg font-bold">{items.length}</p><p className="text-xs text-muted">{tr("Videos")}</p></div>
          <div><p className="text-lg font-bold">{items.filter((r) => r.published).length}</p><p className="text-xs text-muted">{tr("Published")}</p></div>
          <div><p className="text-lg font-bold">{items.reduce((s, r) => s + r.views, 0)}</p><p className="text-xs text-muted">{tr("Total views")}</p></div>
        </div>
      </Card>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented label={tr("Visibility")} value={filter} onChange={setFilter} options={[{ value: 'all', label: tr("All"), count: items.length }, { value: 'published', label: tr("Published") }, { value: 'draft', label: tr("Hidden"), count: items.filter((r) => !r.published).length }]} />
        <SearchInput value={query} onChange={setQuery} placeholder={tr("Search recordings…")} />
      </div>

      {visible.length === 0 ? (
        <Card><EmptyState icon={Film} title={tr("No recordings")} body={tr("Recorded live classes and uploaded videos show up here.")} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((r) => (
            <article key={r.id} className="card group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-pop">
              <button type="button" onClick={() => setPlaying(r)} className={cn('relative grid aspect-video w-full place-items-center bg-gradient-to-br', r.hue)}>
                <PlayCircle className="size-12 text-white/90 transition group-hover:scale-110" strokeWidth={1.5} aria-hidden />
                <span className="sr-only">{tr('Play {name}', { name: r.title })}</span>
                <span className="absolute right-3 bottom-3 rounded-md bg-black/55 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">{formatDuration(r.durationSec)}</span>
                {!r.published && <span className="absolute top-3 left-3"><Badge tone="gray">{tr("Hidden")}</Badge></span>}
              </button>
              <div className="p-4">
                <h2 className="line-clamp-1 text-sm font-semibold">{r.title}</h2>
                <p className="mt-0.5 text-xs text-muted">{r.teacher} · {tr(r.className)} · {formatDate(r.date)}</p>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                  <span>{tr('{n} views', { n: r.views })} · {formatSize(r.sizeMb)}</span>
                  <div className="flex items-center gap-0.5">
                    <button type="button" aria-label={tr("Edit details")} onClick={() => setEditing(r)} className="grid size-7 place-items-center rounded-md hover:bg-gray-100 hover:text-ink"><Pencil className="size-3.5" /></button>
                    <button type="button" aria-label={tr("Delete recording")} onClick={() => setDeleting(r)} className="grid size-7 place-items-center rounded-md hover:bg-red-50 hover:text-red-600"><Trash2 className="size-3.5" /></button>
                    <button type="button" onClick={() => togglePublish(r)} className={cn('ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold', r.published ? 'text-muted hover:bg-gray-100' : 'text-brand-600 hover:bg-brand-50')}>
                      {r.published ? <><EyeOff className="size-3.5" /> {tr("Hide")}</> : <><Eye className="size-3.5" /> {tr("Publish")}</>}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && <EditModal recording={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast({ tone: 'success', title: tr("Recording updated") }) }} />}

      <Modal open={Boolean(playing)} onClose={() => setPlaying(null)} title={playing?.title ?? ''} description={playing ? `${playing.teacher} · ${tr(playing.className)}` : undefined}>
        {playing && (
          <div className={cn('grid aspect-video place-items-center rounded-xl bg-gradient-to-br text-center text-white', playing.hue)}>
            <div><PlayCircle className="mx-auto size-12" strokeWidth={1.5} /><p className="mt-2 text-sm">{formatDuration(playing.durationSec)} · {formatSize(playing.sizeMb)}</p><p className="mt-1 text-xs text-white/80">{tr("Playback starts once video hosting is connected.")}</p></div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={tr("Delete this recording?")}
        description={deleting?.title}
        footer={<><Button variant="secondary" onClick={() => setDeleting(null)}>{tr("Cancel")}</Button><Button variant="danger" icon={Trash2} onClick={() => { if (deleting) { const undo = deleteRecording(deleting.id); toast({ tone: 'success', title: tr("Recording deleted"), description: tr('{size} freed', { size: formatSize(deleting.sizeMb) }), action: { label: tr("Undo"), onClick: undo } }) } setDeleting(null) }}>{tr("Delete")}</Button></>}
      >
        <p className="text-sm text-muted">{tr("Students will no longer be able to watch it. This cannot be undone.")}</p>
      </Modal>
    </>
  )
}

function EditModal({ recording, onClose, onSaved }: { recording: Recording; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState({ title: recording.title, teacher: recording.teacher, className: recording.className })
  return (
    <Modal open onClose={onClose} title={tr("Edit recording")} footer={<><Button variant="secondary" onClick={onClose}>{tr("Cancel")}</Button><Button disabled={!draft.title.trim()} onClick={() => { updateRecording(recording.id, { ...draft, title: draft.title.trim() }); onSaved() }}>{tr("Save")}</Button></>}>
      <div className="space-y-5">
        <Field label={tr("Title")} htmlFor="r-title" required><input id="r-title" className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label={tr("Teacher")} htmlFor="r-teacher"><input id="r-teacher" className="input" value={draft.teacher} onChange={(e) => setDraft({ ...draft, teacher: e.target.value })} /></Field>
          <Field label={tr("Class")} htmlFor="r-class"><Select id="r-class" value={draft.className} onChange={(e) => setDraft({ ...draft, className: e.target.value })}>{CLASSES.map((c) => <option key={c} value={c}>{tr(c)}</option>)}</Select></Field>
        </div>
      </div>
    </Modal>
  )
}
