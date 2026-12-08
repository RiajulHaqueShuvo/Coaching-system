import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Eye, EyeOff, GraduationCap } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { tr } from '../../lib/locale'
import { cn } from '../../lib/utils'

/** The frame around every sign-in screen: brand, language switch, one centered card. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const { lang, setLang } = useI18n()
  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-br from-brand-50 via-white to-canvas">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <span className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-brand"><GraduationCap className="size-5" /></span>
          <span className="text-[15px] font-bold tracking-tight">EduPilot</span>
        </span>
        <div role="group" aria-label={tr("Language")} className="flex rounded-lg border border-line bg-white p-0.5">
          {(['en', 'bn'] as const).map((code) => (
            <button key={code} type="button" onClick={() => setLang(code)} aria-pressed={lang === code}
              className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition', lang === code ? 'bg-brand-50 text-brand-700' : 'text-muted hover:text-ink')}>
              {code === 'en' ? tr("EN") : 'বাংলা'}
            </button>
          ))}
        </div>
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-12">
        <div className="w-full max-w-[420px] animate-slide-up">
          <div className="card p-6 sm:p-8">
            <h1 className="text-xl font-bold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-5 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  )
}

/** A form that blocks double submits and shows a spinner while working. */
export function AuthForm({ onSubmit, children }: { onSubmit: () => Promise<void> | void; children: ReactNode }) {
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void onSubmit()
  }
  return <form noValidate onSubmit={submit} className="space-y-4">{children}</form>
}

export function FormAlert({ tone = 'error', children }: { tone?: 'error' | 'success'; children: ReactNode }) {
  const Icon = tone === 'error' ? AlertCircle : CheckCircle2
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-relaxed',
      tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800')}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  )
}

/** A password input with a show/hide button. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className={cn('input pr-11', props.className)} />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? tr("Hide password") : tr("Show password")}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink">
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
export const MIN_PASSWORD = 8
