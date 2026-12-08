import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { MailCheck, UserPlus } from 'lucide-react'
import { Button, Field } from '../../components/ui'
import { signUp } from '../../auth/api'
import { safeNextPath } from '../../auth/permissions'
import { tr } from '../../lib/locale'
import { friendlyError } from '../../lib/serverErrors'
import { AuthForm, AuthShell, EMAIL_PATTERN, FormAlert, MIN_PASSWORD, PasswordInput } from './AuthShell'

type Errors = Partial<Record<'name' | 'email' | 'password' | 'centerName', string>>

/**
 * Creates the owner's account. The center itself is created after sign-in (on the next screen),
 * so it works the same whether or not Supabase asks for email confirmation first.
 * Someone joining through an invitation skips the center name.
 */
export default function Signup() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNextPath(params.get('next'))
  const joining = next.startsWith('/invite/')
  const [form, setForm] = useState({ name: '', email: '', password: '', centerName: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })

  const validate = (): Errors => {
    const found: Errors = {}
    if (form.name.trim().length < 2) found.name = tr("Enter your name.")
    if (!EMAIL_PATTERN.test(form.email.trim())) found.email = tr("Enter a valid email address.")
    if (form.password.length < MIN_PASSWORD) found.password = tr('Use at least {n} characters.', { n: MIN_PASSWORD })
    if (!joining && form.centerName.trim().length < 2) found.centerName = tr("Enter your coaching center's name.")
    return found
  }

  const submit = async () => {
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    setServerError('')
    try {
      const signedIn = await signUp({ ...form, next })
      if (signedIn) navigate(joining ? next : '/create-center', { replace: true })
      else setSentTo(form.email.trim())
    } catch (e) {
      setServerError(tr(friendlyError(e)))
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <AuthShell title={tr("Check your email")} footer={<Link to="/login" className="font-semibold text-brand-600 hover:underline">{tr("Back to sign in")}</Link>}>
        <div className="flex flex-col items-center text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><MailCheck className="size-7" /></span>
          <p className="mt-4 text-sm text-ink-soft">{tr('We sent a confirmation link to {email}. Open it to activate your account, then sign in.', { email: sentTo })}</p>
          <p className="mt-3 text-xs text-muted">{tr("Can't find it? Check your spam folder.")}</p>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={joining ? tr("Create your account") : tr("Start your free trial")}
      subtitle={joining ? tr("Create an account to accept your invitation.") : tr("14 days free. No card needed.")}
      footer={<>{tr("Already have an account?")} <Link to={`/login${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-brand-600 hover:underline">{tr("Sign in")}</Link></>}
    >
      <AuthForm onSubmit={submit}>
        {serverError && <FormAlert>{serverError}</FormAlert>}
        <Field label={tr("Your name")} htmlFor="su-name" required error={errors.name}>
          <input id="su-name" autoComplete="name" className="input" aria-invalid={Boolean(errors.name)} value={form.name} onChange={set('name')} autoFocus />
        </Field>
        {!joining && (
          <Field label={tr("Coaching center name")} htmlFor="su-center" required error={errors.centerName}>
            <input id="su-center" autoComplete="organization" className="input" aria-invalid={Boolean(errors.centerName)} value={form.centerName} onChange={set('centerName')} />
          </Field>
        )}
        <Field label={tr("Email")} htmlFor="su-email" required error={errors.email}>
          <input id="su-email" type="email" inputMode="email" autoComplete="email" className="input" aria-invalid={Boolean(errors.email)} value={form.email} onChange={set('email')} />
        </Field>
        <Field label={tr("Password")} htmlFor="su-password" required error={errors.password} hint={tr('At least {n} characters.', { n: MIN_PASSWORD })}>
          <PasswordInput id="su-password" autoComplete="new-password" aria-invalid={Boolean(errors.password)} value={form.password} onChange={set('password')} />
        </Field>
        <Button type="submit" icon={UserPlus} loading={busy} className="w-full">{joining ? tr("Create account") : tr("Create account and center")}</Button>
      </AuthForm>
    </AuthShell>
  )
}
