import { tr } from '../lib/locale'
import { useRef, useState, type ChangeEvent } from 'react'
import { DatabaseBackup, Download, RotateCcw, Save, Upload } from 'lucide-react'
import { Button, Card, CardHeader, Field, Modal, PageHeader } from '../components/ui'
import { formatBdPhone } from '../lib/utils'
import { downloadFile } from '../lib/export'
import { useToast } from '../lib/toast'
import { updateSettings } from '../store/actions'
import { exportBackup, importBackup, resetToDemoData, useDB } from '../store/store'
import { useAuth } from '../auth/AuthProvider'
import { can } from '../auth/permissions'
import { AccountCard } from './settings/AccountCard'
import { StaffCard } from './settings/StaffCard'

export default function Settings() {
  const toast = useToast()
  const settings = useDB((db) => db.settings)
  // Select primitives: a selector returning a fresh object would re-render forever.
  const studentCount = useDB((db) => db.students.length)
  const transactionCount = useDB((db) => db.transactions.length)
  const [draft, setDraft] = useState(settings)
  const [confirmReset, setConfirmReset] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const { status, role } = useAuth()
  const cloud = status !== 'local'
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings)

  const save = () => {
    updateSettings({ ...draft, centerName: draft.centerName.trim(), adminName: draft.adminName.trim(), feeDueDay: Math.min(28, Math.max(1, Number(draft.feeDueDay) || 10)) })
    toast({ tone: 'success', title: tr("Settings saved") })
  }

  const backup = () => {
    downloadFile(`edupilot-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackup(), 'application/json')
    toast({ tone: 'success', title: tr("Backup downloaded"), description: tr("Keep this file safe. You can restore from it any time.") })
  }

  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      importBackup(await file.text())
      toast({ tone: 'success', title: tr("Backup restored"), description: file.name })
    } catch (error) {
      toast({ tone: 'error', title: tr("Could not restore"), description: tr('This file is not an EduPilot backup') })
    }
  }

  return (
    <>
      <PageHeader title={tr("Settings")} description={tr("Your coaching center profile, fee rules and data.")} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {can(role, 'manage') && <Card className="xl:col-span-2">
          <CardHeader title={tr("Center profile")} description={tr("Printed on receipts, due lists and result sheets.")} />
          <div className="grid grid-cols-1 gap-5 px-5 pb-5 sm:grid-cols-2">
            <Field label={tr("Center name")} htmlFor="s-center" required><input id="s-center" className="input" value={draft.centerName} onChange={(e) => setDraft({ ...draft, centerName: e.target.value })} /></Field>
            <Field label={tr("Branch")} htmlFor="s-branch"><input id="s-branch" className="input" value={draft.branch} onChange={(e) => setDraft({ ...draft, branch: e.target.value })} /></Field>
            {/* Signed in, each person's name and role come from their own account (see Your account). */}
            {!cloud && <>
              <Field label={tr("Admin name")} htmlFor="s-admin" required><input id="s-admin" className="input" value={draft.adminName} onChange={(e) => setDraft({ ...draft, adminName: e.target.value })} /></Field>
              <Field label={tr("Role")} htmlFor="s-role"><input id="s-role" className="input" value={draft.adminRole} onChange={(e) => setDraft({ ...draft, adminRole: e.target.value })} /></Field>
            </>}
            <Field label={tr("Phone")} htmlFor="s-phone"><input id="s-phone" inputMode="numeric" className="input" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: formatBdPhone(e.target.value) })} /></Field>
            <Field label={tr("Tuition overdue after day")} htmlFor="s-due" hint={tr("Unpaid tuition shows as Overdue after this day of the month.")}>
              <input id="s-due" type="number" min={1} max={28} className="input" value={draft.feeDueDay} onChange={(e) => setDraft({ ...draft, feeDueDay: Number(e.target.value) })} />
            </Field>
            <Field label={tr("Address")} htmlFor="s-address" className="sm:col-span-2"><input id="s-address" className="input" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} /></Field>
            <div className="flex justify-end gap-2.5 border-t border-line pt-5 sm:col-span-2">
              <Button variant="secondary" disabled={!dirty} onClick={() => setDraft(settings)}>{tr("Discard")}</Button>
              <Button icon={Save} disabled={!dirty || !draft.centerName.trim() || !draft.adminName.trim()} onClick={save}>{tr("Save settings")}</Button>
            </div>
          </div>
        </Card>}

        {cloud ? <AccountCard /> : <Card className="h-fit">
          <CardHeader title={tr("Your data")} description={tr('{n} students · {t} transactions', { n: studentCount, t: transactionCount })} />
          <div className="space-y-3 px-5 pb-5">
            <p className="flex gap-2 rounded-lg bg-brand-50/70 p-3 text-xs text-brand-800"><DatabaseBackup className="size-4 shrink-0" /> {tr("Data is saved in this browser. Download a backup regularly, or before clearing your browser.")}</p>
            <Button variant="secondary" icon={Download} className="w-full" onClick={backup}>{tr("Download backup")}</Button>
            <Button variant="secondary" icon={Upload} className="w-full" onClick={() => fileRef.current?.click()}>{tr("Restore from backup")}</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={restore} />
            <Button variant="ghost" icon={RotateCcw} className="w-full text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setConfirmReset(true)}>{tr("Reset to demo data")}</Button>
          </div>
        </Card>}

        {cloud && can(role, 'staff') && <StaffCard />}
      </div>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={tr("Reset everything to demo data?")}
        description={tr("All students, payments, exams and notices you added will be replaced.")}
        footer={<><Button variant="secondary" onClick={() => setConfirmReset(false)}>{tr("Cancel")}</Button><Button variant="danger" icon={RotateCcw} onClick={() => { resetToDemoData(); localStorage.removeItem('edupilot.admissionDraft'); setConfirmReset(false); toast({ tone: 'success', title: tr("Demo data restored") }) }}>{tr("Reset")}</Button></>}
      >
        <p className="text-sm text-muted">{tr("This cannot be undone. Download a backup first if you want to keep your current data.")}</p>
      </Modal>
    </>
  )
}
