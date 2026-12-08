import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KeyRound, MailCheck, Send } from 'lucide-react'
import { Button, Field } from '../../components/ui'
import { sendPasswordReset, setNewPassword } from '../../auth/api'
import { useAuth } from '../../auth/AuthProvider'
import { tr } from '../../lib/locale'
import { friendlyError } from '../../lib/serverErrors'
import { AuthForm, AuthShell, EMAIL_PATTERN, FormAlert, MIN_PASSWORD, PasswordInput } from './AuthShell'
import { FullPageSpinner } from './guards'

/** Step 1: ask for a reset link by email. */
export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async () => {
    if (!EMAIL_PATTERN.test(email.trim())) return setError(tr("Enter a valid email address."))
    setBusy(true)
    setError('')
    try {
      await sendPasswordReset(email)
      setSent(true)
    } catch (e) {
      setError(tr(friendlyError(e)))
    } finally {
      setBusy(false)
    }
  }

  const back = <Link to="/login" className="font-semibold text-brand-600 hover:underline">{tr("Back to sign in")}</Link>

  if (sent) {
    return (
      <AuthShell title={tr("Check your email")} footer={back}>
        <div className="flex flex-col items-center text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><MailCheck className="size-7" /></span>
          {/* The same message whether or not the account exists, so this can't be used to find out who has one. */}
          <p className="mt-4 text-sm text-ink-soft">{tr('If {email} has an EduPilot account, we sent it a link to choose a new password.', { email: email.trim() })}</p>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell title={tr("Forgot your password?")} subtitle={tr("Enter your email and we'll send you a link to choose a new one.")} footer={back}>
      <AuthForm onSubmit={submit}>
        {error && <FormAlert>{error}</FormAlert>}
        <Field label={tr("Email")} htmlFor="fp-email">
          <input id="fp-email" type="email" inputMode="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </Field>
        <Button type="submit" icon={Send} loading={busy} className="w-full">{tr("Send reset link")}</Button>
      </AuthForm>
    </AuthShell>
  )
}

/** Step 2: the email link signs the person in for this one purpose; they choose a new password. */
export function ResetPassword() {
  const { status, signOut } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (status === 'loading') return <FullPageSpinner />
  if (status === 'signed-out') {
    return (
      <AuthShell title={tr("This link has expired")} footer={<Link to="/login" className="font-semibold text-brand-600 hover:underline">{tr("Back to sign in")}</Link>}>
        <p className="text-sm text-ink-soft">{tr("Password reset links work once and for a limited time.")}</p>
        <Link to="/forgot-password" className="mt-5 flex h-10 w-full items-center justify-center rounded-lg bg-brand-600 text-sm font-semibold text-white shadow-brand hover:bg-brand-700">{tr("Send a new link")}</Link>
      </AuthShell>
    )
  }

  const submit = async () => {
    if (password.length < MIN_PASSWORD) return setError(tr('Use at least {n} characters.', { n: MIN_PASSWORD }))
    if (password !== confirm) return setError(tr("The two passwords don't match."))
    setBusy(true)
    setError('')
    try {
      await setNewPassword(password)
      // Sign in again with the new password, so it's proven to work.
      await signOut()
      navigate('/login?reset=1', { replace: true })
    } catch (e) {
      setError(tr(friendlyError(e)))
      setBusy(false)
    }
  }

  return (
    <AuthShell title={tr("Choose a new password")}>
      <AuthForm onSubmit={submit}>
        {error && <FormAlert>{error}</FormAlert>}
        <Field label={tr("New password")} htmlFor="rp-password" hint={tr('At least {n} characters.', { n: MIN_PASSWORD })}>
          <PasswordInput id="rp-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        </Field>
        <Field label={tr("Repeat new password")} htmlFor="rp-confirm">
          <PasswordInput id="rp-confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <Button type="submit" icon={KeyRound} loading={busy} className="w-full">{tr("Save new password")}</Button>
      </AuthForm>
    </AuthShell>
  )
}
