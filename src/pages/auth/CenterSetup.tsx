import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Building2, LogOut, UserCheck } from 'lucide-react'
import { Button, Field } from '../../components/ui'
import { acceptInvitation, createCenter } from '../../auth/api'
import { useAuth } from '../../auth/AuthProvider'
import { tr } from '../../lib/locale'
import { friendlyError } from '../../lib/serverErrors'
import { AuthForm, AuthShell, FormAlert } from './AuthShell'

const metadataText = (value: unknown) => (typeof value === 'string' ? value : '')

/** Signed in, but not part of any center yet: create one (the person becomes its owner). */
export function CreateCenter() {
  const { user, reloadMemberships, selectCenter, signOut } = useAuth()
  const navigate = useNavigate()
  const [centerName, setCenterName] = useState(metadataText(user?.user_metadata.center_name))
  const [ownerName, setOwnerName] = useState(metadataText(user?.user_metadata.full_name))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (centerName.trim().length < 2 || ownerName.trim().length < 2) return setError(tr("Enter the center's name and your name."))
    setBusy(true)
    setError('')
    try {
      const id = await createCenter(centerName, ownerName)
      await reloadMemberships()
      selectCenter(id)
      navigate('/', { replace: true })
    } catch (e) {
      setError(tr(friendlyError(e)))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={tr("Set up your coaching center")}
      subtitle={tr("Your 14-day free trial starts now. You can change these details later in Settings.")}
      footer={<button type="button" onClick={() => void signOut()} className="inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:underline"><LogOut className="size-4" />{tr('Not {email}? Sign out', { email: user?.email ?? '' })}</button>}
    >
      <AuthForm onSubmit={submit}>
        {error && <FormAlert>{error}</FormAlert>}
        <Field label={tr("Coaching center name")} htmlFor="cc-name" required>
          <input id="cc-name" className="input" value={centerName} onChange={(e) => setCenterName(e.target.value)} autoFocus />
        </Field>
        <Field label={tr("Your name")} htmlFor="cc-owner" required hint={tr("Shown to your staff and on receipts you sign.")}>
          <input id="cc-owner" autoComplete="name" className="input" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
        </Field>
        <Button type="submit" icon={Building2} loading={busy} className="w-full">{tr("Create center")}</Button>
        <p className="text-center text-xs text-muted">{tr("Joining someone else's center? Open the invitation link they sent you.")}</p>
      </AuthForm>
    </AuthShell>
  )
}

/** /invite/:token — a staff member accepts an invitation, signed in with the invited email. */
export function AcceptInvite() {
  const { token = '' } = useParams()
  const { user, reloadMemberships, selectCenter, signOut } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState(metadataText(user?.user_metadata.full_name))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (name.trim().length < 2) return setError(tr("Enter your name."))
    setBusy(true)
    setError('')
    try {
      const centerId = await acceptInvitation(token, name)
      await reloadMemberships()
      selectCenter(centerId)
      navigate('/', { replace: true })
    } catch (e) {
      setError(tr(friendlyError(e)))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={tr("Join your coaching center")}
      subtitle={tr('You were invited to work on EduPilot. You are signed in as {email}.', { email: user?.email ?? '' })}
      footer={<button type="button" onClick={() => void signOut()} className="inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:underline"><LogOut className="size-4" />{tr("Use a different account")}</button>}
    >
      <AuthForm onSubmit={submit}>
        {error && <FormAlert>{error}</FormAlert>}
        <Field label={tr("Your name")} htmlFor="inv-name" required hint={tr("How your colleagues and receipts will show you.")}>
          <input id="inv-name" autoComplete="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Button type="submit" icon={UserCheck} loading={busy} className="w-full">{tr("Accept invitation")}</Button>
      </AuthForm>
    </AuthShell>
  )
}
