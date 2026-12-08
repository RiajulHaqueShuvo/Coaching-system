import { tr } from '../lib/locale'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, ChevronLeft, CircleHelp, GraduationCap, X } from 'lucide-react'
import { NAV_ITEMS } from './navigation'
import { Topbar } from './Topbar'
import { GuideModal, LockScreen } from './Overlays'
import { useI18n } from '../lib/i18n'
import { cn } from '../lib/utils'
import { useDB } from '../store/store'
import { useAuth } from '../auth/AuthProvider'
import { canOpen } from '../auth/permissions'

const COLLAPSE_KEY = 'edupilot.sidebarCollapsed'
const LOCK_KEY = 'edupilot.signedOut'

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [locked, setLocked] = useState(() => sessionStorage.getItem(LOCK_KEY) === '1')
  const location = useLocation()
  const navigate = useNavigate()
  const { status, signOut } = useAuth()

  const lock = (value: boolean) => {
    sessionStorage.setItem(LOCK_KEY, value ? '1' : '0')
    setLocked(value)
  }

  useEffect(() => localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0'), [collapsed])
  // Close the mobile drawer and reset scroll whenever the route changes.
  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  // After all hooks, so the hook order never changes between renders.
  if (locked) return <LockScreen onUnlock={() => lock(false)} />

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-pop">
        {tr("Skip to content")}
      </a>

      {/* Mobile scrim */}
      {mobileOpen && <div className="fixed inset-0 z-40 animate-fade-in bg-gray-900/40 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden />}

      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onToggleCollapse={() => setCollapsed((c) => !c)} onCloseMobile={() => setMobileOpen(false)} onOpenGuide={() => setGuideOpen(true)} />

      <div className={cn('transition-[padding] duration-300', collapsed ? 'lg:pl-[84px]' : 'lg:pl-[248px]')}>
        <Topbar
          onOpenMenu={() => setMobileOpen(true)}
          // Cloud: a real sign-out. Single-device mode has no accounts, so it just locks the screen.
          onSignOut={status === 'local' ? () => lock(true) : () => void signOut().then(() => navigate('/login', { replace: true }))}
        />
        <main id="main" className="mx-auto w-full max-w-[1280px] px-4 pt-6 pb-28 sm:px-6 lg:px-8">
          <div key={location.pathname} className="animate-slide-up">
            <Outlet />
          </div>
        </main>
      </div>
      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  )
}

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])
  return matches
}

/* ───────────────────────── Sidebar ───────────────────────── */

interface SidebarProps {
  collapsed: boolean
  mobileOpen: boolean
  onToggleCollapse: () => void
  onCloseMobile: () => void
  onOpenGuide: () => void
}

function Sidebar({ collapsed, mobileOpen, onToggleCollapse, onCloseMobile, onOpenGuide }: SidebarProps) {
  const { t } = useI18n()
  const unreadNotices = useDB((db) => db.notices.filter((n) => !n.read).length)
  const { role } = useAuth()
  const items = NAV_ITEMS.filter((item) => canOpen(role, item.to))
  // On mobile the drawer always shows the full, labelled sidebar.
  const isCompact = collapsed && !mobileOpen
  const isDesktop = useMediaQuery('(min-width: 64rem)')
  const asideRef = useRef<HTMLElement>(null)
  // Off-screen drawer must not be reachable with Tab; when it opens, move focus into it.
  const hidden = !isDesktop && !mobileOpen
  useEffect(() => {
    if (mobileOpen) asideRef.current?.querySelector<HTMLElement>('a[aria-current="page"], a')?.focus()
  }, [mobileOpen])

  return (
    <aside
      ref={asideRef}
      inert={hidden}
      aria-label={tr("Main navigation")}
      className={cn(
        'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line bg-white transition-[width,transform] duration-300',
        isCompact ? 'w-[84px]' : 'w-[248px]',
        mobileOpen ? 'translate-x-0 shadow-pop' : '-translate-x-full lg:translate-x-0',
      )}
    >
      <div className={cn('flex h-[72px] shrink-0 items-center gap-3', isCompact ? 'justify-center px-0' : 'px-5')}>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-brand">
          <GraduationCap className="size-5" aria-hidden />
        </span>
        {!isCompact && (
          <div className="min-w-0 leading-tight">
            <p className="text-[17px] font-bold text-ink">{tr("EduPilot")}</p>
            <p className="text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">{t('Coaching center')}</p>
          </div>
        )}
        <button type="button" onClick={onCloseMobile} aria-label={tr("Close menu")} className="ml-auto rounded-lg p-1.5 text-muted hover:bg-gray-100 lg:hidden">
          <X className="size-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto pb-4 scrollbar-thin">
        {!isCompact && <p className="px-5 pt-3 pb-2 text-[11px] font-semibold tracking-[0.08em] text-subtle uppercase">{t('Main menu')}</p>}
        <ul className={cn('space-y-0.5', isCompact ? 'px-3 pt-3' : 'px-3')}>
          {items.map(({ to, label, icon: Icon }) => {
            const badge = to === '/notice' && unreadNotices > 0 ? unreadNotices : undefined
            return (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                title={isCompact ? t(label) : undefined}
                aria-label={isCompact ? t(label) : undefined}
                className={({ isActive }) =>
                  cn(
                    'group relative flex h-10 items-center gap-3 rounded-lg text-[14px] font-medium transition-colors',
                    isCompact ? 'justify-center' : 'px-3',
                    isActive ? 'bg-brand-50 text-brand-600' : 'text-ink-soft hover:bg-gray-50 hover:text-ink',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute top-1/2 -left-3 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-600" aria-hidden />}
                    <Icon className={cn('size-[18px] shrink-0', isActive ? 'text-brand-600' : 'text-gray-500 group-hover:text-ink')} aria-hidden />
                    {!isCompact && <span className="truncate">{t(label)}</span>}
                    {badge !== undefined && (
                      <span
                        aria-label={tr('{n} new', { n: badge })}
                        className={cn(
                          'grid min-w-5 place-items-center rounded-md bg-red-500 px-1 text-[11px] leading-5 font-bold text-white',
                          isCompact ? 'absolute top-1 right-1 min-w-4 text-[10px] leading-4' : 'ml-auto',
                        )}
                      >
                        {badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </li>
            )
          })}
        </ul>
      </nav>

      <div className="relative shrink-0 p-3">
        {!isCompact ? (
          <div className="rounded-xl bg-brand-50/70 p-4 ring-1 ring-brand-100">
            <span className="grid size-8 place-items-center rounded-lg bg-white text-brand-600 shadow-card">
              <BookOpen className="size-4" aria-hidden />
            </span>
            <p className="mt-3 text-[13px] font-semibold text-ink">{t('Need some help?')}</p>
            <p className="mt-0.5 text-xs text-muted">{t('Explore our quick setup guide.')}</p>
            <button type="button" onClick={onOpenGuide} className="mt-2.5 inline-block text-xs font-semibold text-brand-600 hover:underline">{t('View guide')}</button>
          </div>
        ) : (
          <button type="button" title={t('Need some help?')} aria-label={t('Need some help?')} onClick={onOpenGuide} className="mx-auto grid size-10 place-items-center rounded-lg text-brand-600 hover:bg-brand-50">
            <CircleHelp className="size-5" aria-hidden />
          </button>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? tr("Expand sidebar") : tr("Collapse sidebar")}
          className="absolute -right-3.5 bottom-6 hidden size-7 place-items-center rounded-full border border-line bg-white text-muted shadow-card transition hover:text-brand-600 lg:grid"
        >
          <ChevronLeft className={cn('size-4 transition-transform', collapsed && 'rotate-180')} />
        </button>
      </div>
    </aside>
  )
}

