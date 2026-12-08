import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { Button, Field } from '../../components/ui'
import { signIn } from '../../auth/api'
import { safeNextPath } from '../../auth/permissions'
import { tr } from '../../lib/locale'
import { friendlyError } from '../../lib/serverErrors'
import { AuthForm, AuthShell, EMAIL_PATTERN, FormAlert, PasswordInput } from './AuthShell'

export default function Login() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNextPath(params.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!EMAIL_PATTERN.test(email.trim()) || !password) return setError(tr("Enter your email and password."))
    setBusy(true)
    setError('')
    try {
      await signIn(email, password)
      navigate(next, { replace: true })
    } catch (e) {
      setError(tr(friendlyError(e)))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={tr("Sign in to EduPilot")}
      subtitle={tr("Welcome back. Sign in to manage your coaching center.")}
      footer={<>{tr("New to EduPilot?")} <Link to={`/signup${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-brand-600 hover:underline">{tr("Create an account")}</Link></>}
    >
      <AuthForm onSubmit={submit}>
        {params.get('confirmed') && <FormAlert tone="success">{tr("Your email is confirmed. Sign in to continue.")}</FormAlert>}
        {params.get('reset') && <FormAlert tone="success">{tr("Your password is changed. Sign in with the new one.")}</FormAlert>}
        {error && <FormAlert>{error}</FormAlert>}
        <Field label={tr("Email")} htmlFor="login-email">
          <input id="login-email" type="email" autoComplete="email" inputMode="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </Field>
        <Field label={tr("Password")} htmlFor="login-password">
          <PasswordInput id="login-password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] font-semibold text-brand-600 hover:underline">{tr("Forgot password?")}</Link>
        </div>
        <Button type="submit" icon={LogIn} loading={busy} className="w-full">{tr("Sign in")}</Button>
      </AuthForm>
    </AuthShell>
  )
}
