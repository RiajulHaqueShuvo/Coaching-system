import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronRight, X, type LucideIcon } from 'lucide-react'
import { avatarTint, cn, initials } from '../../lib/utils'
import { formatCount, localDigits, tr } from '../../lib/locale'

/* ───────────────────────── Button ───────────────────────── */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md'

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-600 text-white shadow-brand hover:bg-brand-700 active:bg-brand-800',
  secondary: 'bg-white text-ink border border-line shadow-card hover:bg-gray-50 hover:border-gray-300',
  ghost: 'text-muted hover:bg-gray-100 hover:text-ink',
  danger: 'bg-red-600 text-white hover:bg-red-700',
}
const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-[13px] gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: LucideIcon
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon: Icon, loading, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />
      ) : (
        Icon && <Icon className="size-4" aria-hidden />
      )}
      {children}
    </button>
  )
})

/* ───────────────────────── Form primitives ───────────────────────── */

interface FieldProps {
  label: string
  htmlFor?: string
  required?: boolean
  hint?: ReactNode
  error?: string
  className?: string
  children: ReactNode
}

export function Field({ label, htmlFor, required, hint, error, className, children }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} id={htmlFor ? `${htmlFor}-label` : undefined} className="mb-2 block text-[13px] font-semibold text-ink-soft">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>
      )}
    </div>
  )
}

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref,
) {
  return (
    <div className="relative">
      <select ref={ref} className={cn('input cursor-pointer appearance-none pr-10', className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  )
})

interface AffixInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  prefix?: ReactNode
  suffix?: ReactNode
}

/** Input with a fixed prefix cell (e.g. "+88", "৳") and/or trailing icon. */
export const AffixInput = forwardRef<HTMLInputElement, AffixInputProps>(function AffixInput(
  { prefix, suffix, className, ...rest },
  ref,
) {
  return (
    <div className="relative">
      {prefix && (
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center border-r border-line pr-3 pl-3.5 text-[13px] font-medium text-muted">
          {prefix}
        </span>
      )}
      <input ref={ref} className={cn('input', prefix ? 'pl-16' : undefined, suffix ? 'pr-10' : undefined, className)} {...rest} />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted">{suffix}</span>}
    </div>
  )
})

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-muted select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 cursor-pointer rounded border-gray-300 accent-brand-600"
      />
      {label}
    </label>
  )
}

/* ───────────────────────── Surfaces ───────────────────────── */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('card', className)}>{children}</div>
}

interface CardHeaderProps { title: string; description?: string; action?: ReactNode; className?: string }

export function CardHeader({ title, description, action, className }: CardHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4', className)}>
      <div>
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}

/** Numbered form section matching the Figma "01 Registration Details" blocks. */
export function FormSection({
  id, step, title, description, children,
}: { id: string; step: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="card scroll-mt-40">
      <header className="flex items-center gap-4 rounded-t-2xl border-b border-line bg-gradient-to-r from-brand-50/50 to-white px-5 py-4 sm:px-6">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-xs font-bold text-brand-600 ring-1 ring-brand-100">
          {localDigits(step)}
        </span>
        <div>
          <h2 id={`${id}-title`} className="text-[15px] font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-xs text-muted">{description}</p>
        </div>
      </header>
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 p-5 sm:p-6 md:grid-cols-2">{children}</div>
    </section>
  )
}

/* ───────────────────────── Page chrome ───────────────────────── */

interface PageHeaderProps { title: string; description?: string; crumb?: string; actions?: ReactNode }

export function PageHeader({ title, description, crumb, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <nav aria-label={tr("Breadcrumb")} className="mb-2 flex items-center gap-1.5 text-xs">
          <Link to="/" className="font-medium text-brand-600 hover:underline">{tr("Dashboard")}</Link>
          <ChevronRight className="size-3 text-subtle" aria-hidden />
          <span className="text-muted">{crumb ?? title}</span>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}

/* ───────────────────────── Data display ───────────────────────── */

type BadgeTone = 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'violet'
const BADGE_TONES: Record<BadgeTone, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/15',
  red: 'bg-red-50 text-red-700 ring-red-600/15',
  blue: 'bg-brand-50 text-brand-700 ring-brand-600/15',
  gray: 'bg-gray-100 text-gray-700 ring-gray-500/15',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/15',
}

export function Badge({ tone = 'gray', dot, children }: { tone?: BadgeTone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', BADGE_TONES[tone])}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  )
}

export function Avatar({ name, size = 'md', src }: { name: string; size?: 'sm' | 'md' | 'lg'; src?: string }) {
  const sizes = { sm: 'size-8 text-[11px]', md: 'size-9 text-xs', lg: 'size-12 text-sm' }
  if (src) return <img src={src} alt="" className={cn('shrink-0 rounded-full object-cover', sizes[size])} />
  return (
    <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-semibold text-white', avatarTint(name), sizes[size])}>
      {initials(name)}
    </span>
  )
}

interface StatCardProps {
  label: string
  value: string
  icon: LucideIcon
  delta?: number
  hint?: string
  tone?: 'brand' | 'green' | 'amber' | 'rose' | 'sky'
}
const STAT_TONES = {
  brand: 'bg-brand-50 text-brand-600',
  green: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-600',
  sky: 'bg-sky-50 text-sky-700',
}

export function StatCard({ label, value, icon: Icon, delta, hint, tone = 'brand' }: StatCardProps) {
  const isUp = (delta ?? 0) >= 0
  return (
    <div className="card p-4 transition-shadow hover:shadow-pop sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        <span className={cn('grid size-8 shrink-0 place-items-center rounded-xl sm:size-10', STAT_TONES[tone])}>
          <Icon className="size-4 sm:size-5" aria-hidden />
        </span>
      </div>
      <p className="mt-2 text-xl font-bold tracking-tight text-ink tabular-nums sm:text-2xl">{localDigits(value)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
        {delta !== undefined && (
          <span className={cn('inline-flex items-center gap-0.5 font-semibold', isUp ? 'text-emerald-700' : 'text-red-600')}>
            {isUp ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {formatCount(Math.abs(delta))}%
          </span>
        )}
        {hint && <span className="text-muted">{hint}</span>}
      </div>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Icon className="size-6" aria-hidden />
      </span>
      <p className="mt-4 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-xs text-[13px] text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/** Pill-style segmented control used for tab filters. */
export function Segmented<T extends string>({
  options, value, onChange, label,
}: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-lg bg-gray-100 p-1 [scrollbar-width:none]">
      {options.map((opt) => (
        <button
          key={opt.value}
          role="tab"
          type="button"
          aria-selected={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition-all',
            value === opt.value ? 'bg-white text-ink shadow-card' : 'text-muted hover:text-ink',
          )}
        >
          {opt.label}
          {opt.count !== undefined && (
            <span className={cn('rounded-full px-1.5 text-[11px]', value === opt.value ? 'bg-brand-50 text-brand-600' : 'bg-gray-200 text-muted')}>
              {formatCount(opt.count)}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

/* ───────────────────────── Modal ───────────────────────── */

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

export function Modal({ open, onClose, title, description, children, footer }: ModalProps) {
  const titleId = useId()

  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  useEffect(() => {
    if (!open) return
    const returnFocusTo = document.activeElement as HTMLElement | null
    const dialog = dialogRef.current
    // Focus the dialog itself (not its first input) so phones don't pop the keyboard open.
    dialog?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
      if (e.key === 'Tab' && dialog) trapTab(e, dialog)
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      returnFocusTo?.focus?.()
    }
  }, [open])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-gray-900/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative w-full outline-none max-w-lg animate-slide-up rounded-t-2xl bg-white shadow-pop sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={tr("Close dialog")} className="-m-1 rounded-lg p-1.5 text-subtle hover:bg-gray-100 hover:text-ink">
            <X className="size-5" />
          </button>
        </div>
        <div className="max-h-[65vh] overflow-y-auto px-6 py-5 scrollbar-thin">{children}</div>
        {footer && <div className="flex justify-end gap-2.5 border-t border-line bg-gray-50/60 px-6 py-4 rounded-b-2xl">{footer}</div>}
      </div>
    </div>
  )
}

/** Keep Tab / Shift+Tab cycling inside the open dialog. */
function trapTab(e: KeyboardEvent, container: HTMLElement) {
  const focusable = [...container.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((el) => el.offsetParent !== null)
  if (focusable.length === 0) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
}

/* ───────────────────────── Misc ───────────────────────── */

export function ProgressBar({ value, tone = 'brand', label }: { value: number; tone?: 'brand' | 'green' | 'amber' | 'red'; label: string }) {
  const colors = { brand: 'bg-brand-600', green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500' }
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-label={label} aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-[width] duration-500', colors[tone])} style={{ width: `${clamped}%` }} />
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-xs">
      <svg className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="input h-10 pl-9"
      />
    </div>
  )
}
