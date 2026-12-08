import { useState } from 'react'
import { KeyRound, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, CardHeader } from '../../components/ui'
import { sendPasswordReset } from '../../auth/api'
import { useAuth } from '../../auth/AuthProvider'
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../auth/permissions'
import { tr } from '../../lib/locale'
import { friendlyError } from '../../lib/serverErrors'
import { useToast } from '../../lib/toast'

/** The signed-in person: who they are, their role here, password and sign-out. */
export function AccountCard() {
  const { user, center, role, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const email = user?.email ?? ''

  const changePassword = async () => {
    setBusy(true)
    try {
      await sendPasswordReset(email)
      toast({ tone: 'success', title: tr("Check your email"), description: tr('We sent a link to {email} to choose a new password.', { email }) })
    } catch (e) {
      toast({ tone: 'error', title: tr("Could not send the link"), description: tr(friendlyError(e)) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="h-fit">
      <CardHeader title={tr("Your account")} />
      <dl className="space-y-3 px-5 text-sm">
        <div><dt className="text-xs text-muted">{tr("Name")}</dt><dd className="font-semibold">{center?.displayName}</dd></div>
        <div><dt className="text-xs text-muted">{tr("Email")}</dt><dd className="break-all">{email}</dd></div>
        <div>
          <dt className="text-xs text-muted">{tr("Role at {center}", { center: center?.centerName ?? '' })}</dt>
          <dd className="mt-1 flex flex-col items-start gap-1"><Badge tone="violet">{tr(ROLE_LABELS[role])}</Badge><span className="text-xs text-muted">{tr(ROLE_DESCRIPTIONS[role])}</span></dd>
        </div>
      </dl>
      <div className="mt-5 space-y-2.5 border-t border-line p-5">
        <Button variant="secondary" icon={KeyRound} loading={busy} className="w-full" onClick={() => void changePassword()}>{tr("Change password")}</Button>
        <Button variant="ghost" icon={LogOut} className="w-full text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => void signOut().then(() => navigate('/login', { replace: true }))}>{tr("Sign out")}</Button>
      </div>
    </Card>
  )
}
