import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { cn } from './utils'

type ToastTone = 'success' | 'error' | 'info'
interface Toast { id: number; tone: ToastTone; title: string; description?: string; action?: { label: string; onClick: () => void } }
type ShowToast = (toast: Omit<Toast, 'id'>) => void

const ToastContext = createContext<ShowToast | null>(null)
const TOAST_LIFETIME_MS = 4200
// Toasts with a button stay longer so there is time to use it.
const ACTION_TOAST_LIFETIME_MS = 8000

const TONE_STYLES: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: { icon: CircleCheck, className: 'text-emerald-700 bg-emerald-50' },
  error: { icon: CircleAlert, className: 'text-red-600 bg-red-50' },
  info: { icon: Info, className: 'text-brand-600 bg-brand-50' },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), [])

  const show = useCallback<ShowToast>(
    (toast) => {
      const id = Date.now() + Math.random()
      setToasts((all) => [...all.slice(-2), { ...toast, id }])
      window.setTimeout(() => dismiss(id), toast.action ? ACTION_TOAST_LIFETIME_MS : TOAST_LIFETIME_MS)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed top-4 right-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
        {toasts.map((toast) => {
          const { icon: Icon, className } = TONE_STYLES[toast.tone]
          return (
            <div key={toast.id} role="status" className="pointer-events-auto flex animate-slide-up items-start gap-3 rounded-xl border border-line bg-white p-3.5 shadow-pop">
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', className)}>
                <Icon className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-sm font-semibold text-ink">{toast.title}</p>
                {toast.description && <p className="mt-0.5 text-[13px] text-muted">{toast.description}</p>}
                {toast.action && (
                  <button type="button" onClick={() => { toast.action!.onClick(); dismiss(toast.id) }} className="mt-2 text-[13px] font-semibold text-brand-600 hover:underline">
                    {toast.action.label}
                  </button>
                )}
              </div>
              <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss notification" className="rounded-md p-1 text-subtle hover:bg-gray-100 hover:text-ink">
                <X className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ShowToast {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
