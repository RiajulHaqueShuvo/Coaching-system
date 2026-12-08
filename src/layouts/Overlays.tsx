import { useNavigate } from 'react-router-dom'
import { Banknote, CircleCheck, ClipboardCheck, GraduationCap, LogIn, Settings, UserPlus } from 'lucide-react'
import { Button, Modal } from '../components/ui'
import { useDB } from '../store/store'
import { formatCount, tr } from '../lib/locale'

const GUIDE_STEPS = [
  { icon: Settings, title: 'Set up your center', body: 'Add your center name, phone and fee deadline. They print on every receipt.', to: '/settings' },
  { icon: UserPlus, title: 'Admit students', body: 'Fill the 4-step admission form. The admission fee is booked to Income automatically.', to: '/admission' },
  { icon: Banknote, title: 'Collect monthly fees', body: 'Use Collect on the Fee page. Status updates instantly and a receipt can be printed.', to: '/fee' },
  { icon: ClipboardCheck, title: 'Take attendance daily', body: 'Mark Present/Late/Absent per class. Absent guardians can get an SMS.', to: '/attendance' },
]

export function GuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const studentCount = useDB((db) => db.students.length)
  return (
    <Modal open={open} onClose={onClose} title={tr("Quick setup guide")} description={tr("Four steps to run your coaching center on EduPilot.")}>
      <ol className="space-y-2">
        {GUIDE_STEPS.map((step, i) => (
          <li key={step.to}>
            <button type="button" onClick={() => { onClose(); navigate(step.to) }} className="flex w-full gap-3.5 rounded-xl border border-line p-3.5 text-left transition hover:border-brand-200 hover:bg-brand-50/40">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><step.icon className="size-5" /></span>
              <span>
                <span className="block text-[13px] font-semibold text-ink">{formatCount(i + 1)}. {tr(step.title)}</span>
                <span className="mt-0.5 block text-xs text-muted">{tr(step.body)}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-4 flex items-center gap-2 text-xs text-muted"><CircleCheck className="size-4 text-emerald-500" /> {tr('{n} students in the system. Everything you enter is saved automatically.', { n: studentCount })}</p>
    </Modal>
  )
}

export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const settings = useDB((db) => db.settings)
  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-br from-brand-50 via-white to-canvas p-6">
      <div className="card w-full max-w-sm animate-slide-up p-8 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-brand"><GraduationCap className="size-7" /></span>
        <h1 className="mt-5 text-xl font-bold">{tr("You’re signed out")}</h1>
        <p className="mt-1 text-sm text-muted">{settings.centerName}</p>
        <Button icon={LogIn} className="mt-6 w-full" onClick={onUnlock}>{tr('Sign in as {name}', { name: settings.adminName })}</Button>
        <p className="mt-4 text-xs text-subtle">{tr("Accounts and passwords come with the backend.")}</p>
      </div>
    </div>
  )
}
