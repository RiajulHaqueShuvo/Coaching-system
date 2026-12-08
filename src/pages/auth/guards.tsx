import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { GraduationCap, ShieldX } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { canOpen, safeNextPath } from '../../auth/permissions'
import { tr } from '../../lib/locale'

export function FullPageSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas" aria-busy="true" aria-label={tr("Loading")}>
      <span className="grid size-12 animate-pulse place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-brand"><GraduationCap className="size-6" /></span>
    </div>
  )
}

function useHere() {
  const { pathname, search } = useLocation()
  return pathname + search
}

const toLogin = (next: string) => `/login${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`

/** Sign-in and sign-up screens: only for signed-out visitors in cloud mode. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const next = safeNextPath(new URLSearchParams(useLocation().search).get('next'))
  if (status === 'local') return <Navigate to="/" replace />
  if (status === 'loading') return <FullPageSpinner />
  if (status === 'signed-in') return <Navigate to={next} replace />
  return <>{children}</>
}

/** Screens that need a signed-in account but not a center yet (create a center, accept an invitation). */
export function SignedIn({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const here = useHere()
  if (status === 'local') return <Navigate to="/" replace />
  if (status === 'loading') return <FullPageSpinner />
  if (status === 'signed-out') return <Navigate to={toLogin(here)} replace />
  return <>{children}</>
}

/** Cloud-only screens that handle their own signed-in/out states (password reset). */
export function CloudOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  if (status === 'local') return <Navigate to="/" replace />
  return <>{children}</>
}

/** The app itself: needs a signed-in person who belongs to a center (always true in local mode). */
export function RequireCenter({ children }: { children: ReactNode }) {
  const { status, center } = useAuth()
  const here = useHere()
  if (status === 'local') return <>{children}</>
  if (status === 'loading') return <FullPageSpinner />
  if (status === 'signed-out') return <Navigate to={toLogin(here)} replace />
  if (!center) return <Navigate to="/create-center" replace />
  return <>{children}</>
}

/** A page this role may not open shows why, instead of the page. */
export function RequirePage({ path, children }: { path: string; children: ReactNode }) {
  const { role } = useAuth()
  if (canOpen(role, path)) return <>{children}</>
  return (
    <div className="card flex flex-col items-center px-6 py-20 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-amber-50 text-amber-600"><ShieldX className="size-7" /></span>
      <h1 className="mt-5 text-xl font-bold">{tr("You don't have access to this page")}</h1>
      <p className="mt-1 max-w-sm text-sm text-muted">{tr("Your role at this center doesn't include it. Ask the center's owner if you need access.")}</p>
      <Link to="/" className="mt-6 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-brand hover:bg-brand-700">{tr("Back to dashboard")}</Link>
    </div>
  )
}
