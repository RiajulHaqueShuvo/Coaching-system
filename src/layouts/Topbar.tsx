import { tr, trData } from '../lib/locale'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Banknote, Bell, ChevronDown, ClipboardList, LogOut, Megaphone, Menu, MessageSquare, MonitorPlay, Search, Settings, User, UserPlus, type LucideIcon,
} from 'lucide-react'
import { NAV_ITEMS } from './navigation'
import { Avatar } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { timeAgo } from '../lib/dates'
import { cn, formatTaka, initials } from '../lib/utils'
import { markNotificationsSeen } from '../store/actions'
import { useDB } from '../store/store'
import { useAuth } from '../auth/AuthProvider'
import { canOpen, ROLE_LABELS } from '../auth/permissions'

export function Topbar({ onOpenMenu, onSignOut }: { onOpenMenu: () => void; onSignOut: () => void }) {
  const { lang, setLang } = useI18n()

  return (
    <header className="sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <button type="button" onClick={onOpenMenu} aria-label={tr("Open menu")} className="-ml-1 rounded-lg p-2 text-ink-soft hover:bg-gray-100 lg:hidden">
        <Menu className="size-5" />
      </button>

      <GlobalSearch />

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div role="group" aria-label={tr("Language")} className="flex rounded-lg border border-line bg-gray-50 p-0.5">
          {(['en', 'bn'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              aria-pressed={lang === code}
              className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition', lang === code ? 'bg-white text-brand-600 shadow-card' : 'text-muted hover:text-ink')}
            >
              {code === 'en' ? tr("EN") : 'বাংলা'}
            </button>
          ))}
        </div>

        <NotificationsMenu />
        <span className="hidden h-8 w-px bg-line sm:block" aria-hidden />
        <ProfileMenu onSignOut={onSignOut} />
      </div>
    </header>
  )
}

/** Closes a popover on outside click or Escape. */
function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return { open, setOpen, ref }
}

/* ───────────────────────── Global search ───────────────────────── */

interface SearchResult { id: string; group: string; title: string; subtitle: string; to: string; icon?: LucideIcon; avatar?: { name: string; src?: string } }

function GlobalSearch() {
  const { t } = useI18n()
  const { role } = useAuth()
  const navigate = useNavigate()
  const students = useDB((db) => db.students)
  const exams = useDB((db) => db.exams)
  const notices = useDB((db) => db.notices)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const { open, setOpen, ref } = usePopover()
  const inputRef = useRef<HTMLInputElement>(null)

  // ⌘K / Ctrl+K focuses global search, the convention admins expect from SaaS tools.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [setOpen])

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const digits = q.replace(/\D/g, '')
    const studentHits = students
      .filter((s) => s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q) || s.guardianName.toLowerCase().includes(q)
        || (digits.length >= 4 && (s.phone.replace(/\D/g, '').includes(digits) || s.guardianPhone1.replace(/\D/g, '').includes(digits))))
      .slice(0, 5)
      .map((s) => ({ id: s.id, group: 'Students', title: s.name, subtitle: `${s.id} · ${tr(s.className)}`, to: `/students?q=${encodeURIComponent(s.id)}`, avatar: { name: s.name, src: s.photo } }))
    const pageHits = NAV_ITEMS.filter((n) => (tr(n.label).toLowerCase().includes(q) || n.label.toLowerCase().includes(q)) || n.to.includes(q))
      .slice(0, 3).map((n) => ({ id: n.to, group: 'Pages', title: tr(n.label), subtitle: tr('Go to page'), to: n.to, icon: n.icon }))
    const examHits = exams.filter((e) => e.name.toLowerCase().includes(q) || e.subject.toLowerCase().includes(q))
      .slice(0, 3).map((e) => ({ id: e.id, group: 'Exams', title: e.name, subtitle: `${tr(e.className)} · ${tr(e.subject)}`, to: '/exams', icon: ClipboardList }))
    const noticeHits = notices.filter((n) => n.title.toLowerCase().includes(q))
      .slice(0, 3).map((n) => ({ id: n.id, group: 'Notices', title: n.title, subtitle: tr(n.audience), to: '/notice', icon: Megaphone }))
    return [...studentHits, ...pageHits, ...examHits, ...noticeHits].filter((r) => canOpen(role, r.to))
  }, [query, students, exams, notices, t, role])

  useEffect(() => setActive(0), [query])

  const go = (r: SearchResult) => {
    navigate(r.to)
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (results[active]) go(results[active])
      else if (query.trim()) { navigate(`/students?q=${encodeURIComponent(query.trim())}`); setOpen(false) }
    }
  }

  let lastGroup = ''
  return (
    <div ref={ref} className="relative hidden w-full max-w-sm sm:block">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" aria-hidden />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={open && Boolean(query)}
        aria-controls="global-search-results"
        aria-activedescendant={results[active] ? `gs-${results[active].id}` : undefined}
        placeholder={t('Search students, fees, reports...')}
        aria-label={t('Search students, fees, reports...')}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="input h-10 bg-gray-50/80 pr-14 pl-10"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-line bg-white px-1.5 py-0.5 font-sans text-[11px] text-muted">{tr("Ctrl K")}</kbd>

      {open && query.trim() && (
        <div id="global-search-results" role="listbox" className="absolute top-full left-0 mt-2 w-[min(28rem,calc(100vw-2rem))] animate-slide-up overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          {results.length === 0 ? (
            <p className="px-4 py-6 text-center text-[13px] text-muted">{tr('No results for “{query}”', { query })}</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto p-1.5 scrollbar-thin">
              {results.map((r, i) => {
                const showGroup = r.group !== lastGroup
                lastGroup = r.group
                const Icon = r.icon
                return (
                  <li key={`${r.group}-${r.id}`}>
                    {showGroup && <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-subtle uppercase">{tr(r.group)}</p>}
                    <button
                      id={`gs-${r.id}`}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(r)}
                      className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left', i === active && 'bg-brand-50')}
                    >
                      {r.avatar ? <Avatar name={r.avatar.name} src={r.avatar.src} size="sm" /> : Icon && <span className="grid size-8 place-items-center rounded-lg bg-gray-100 text-muted"><Icon className="size-4" /></span>}
                      <span className="min-w-0"><span className="block truncate text-[13px] font-semibold text-ink">{r.title}</span><span className="block truncate text-xs text-muted">{r.subtitle}</span></span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── Notifications ───────────────────────── */

interface Notification { id: string; icon: LucideIcon; tone: string; title: string; body: string; at: string; to: string }

function NotificationsMenu() {
  const { role } = useAuth()
  const { open, setOpen, ref } = usePopover()
  const navigate = useNavigate()
  const transactions = useDB((db) => db.transactions)
  const students = useDB((db) => db.students)
  const smsBalance = useDB((db) => db.smsBalance)
  const live = useDB((db) => db.liveSessions)
  const seenAt = useDB((db) => db.notificationsSeenAt)

  // Built from real activity, newest first.
  const items = useMemo<Notification[]>(() => {
    const list: Notification[] = []
    transactions.filter((t) => t.kind === 'income' && t.studentId).slice(0, 4).forEach((t) => list.push({
      id: t.id, icon: Banknote, tone: 'bg-emerald-50 text-emerald-700', title: t.category === 'Admission fee' ? tr("Admission fee received") : tr("Fee payment received"),
      body: tr('{name} paid {amount} via {method}', { name: t.title.split('— ')[1] ?? '', amount: formatTaka(t.amount), method: tr(t.method) }), at: `${t.date}T12:00:00`, to: '/income',
    }))
    ;[...students].sort((a, b) => b.admissionDate.localeCompare(a.admissionDate)).slice(0, 2).forEach((s) => list.push({
      id: `adm-${s.id}`, icon: UserPlus, tone: 'bg-brand-50 text-brand-600', title: tr("New admission"), body: tr('{name} joined {className}', { name: s.name, className: tr(s.className) }), at: `${s.admissionDate}T10:00:00`, to: `/students?q=${s.id}`,
    }))
    live.filter((l) => l.status === 'live').forEach((l) => list.push({
      id: `live-${l.id}`, icon: MonitorPlay, tone: 'bg-red-50 text-red-600', title: tr("Class is live"), body: l.title, at: l.startedAt ?? l.startsAt, to: '/live-class',
    }))
    if (smsBalance < 500) list.push({ id: 'sms-low', icon: MessageSquare, tone: 'bg-amber-50 text-amber-700', title: tr("SMS balance low"), body: tr('Only {n} credits remaining', { n: smsBalance }), at: new Date().toISOString(), to: '/sms-buy' })
    // Only what this role may open: a teacher never sees payment notifications.
    return list.filter((n) => canOpen(role, n.to)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 7)
  }, [transactions, students, smsBalance, live, role])

  const unread = items.filter((n) => new Date(n.at) > new Date(seenAt)).length

  const toggle = () => {
    // Opening the panel counts as reading; the dot clears on the next render.
    if (!open && unread) markNotificationsSeen()
    setOpen(!open)
  }

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={toggle} aria-label={unread ? tr('Notifications, {n} new', { n: unread }) : tr('Notifications')} aria-expanded={open} className="relative grid size-10 place-items-center rounded-lg text-ink-soft transition hover:bg-gray-100">
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute top-2 right-2.5 size-2 rounded-full bg-red-500 ring-2 ring-white" aria-hidden />}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] animate-slide-up overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">{tr("Notifications")}</p>
            {unread > 0 && <span className="text-xs font-semibold text-brand-600">{tr('{n} new', { n: unread })}</span>}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-muted">{tr("You’re all caught up.")}</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto scrollbar-thin">
              {items.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => { setOpen(false); navigate(n.to) }} className="flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-gray-50">
                    <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', n.tone)}><n.icon className="size-4" /></span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-ink">{n.title}</span>
                      <span className="block truncate text-xs text-muted">{n.body}</span>
                      <span className="mt-0.5 block text-[11px] text-subtle">{timeAgo(n.at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── Profile ───────────────────────── */

function ProfileMenu({ onSignOut }: { onSignOut: () => void }) {
  const navigate = useNavigate()
  const settings = useDB((db) => db.settings)
  const { status, user, center, memberships, role, selectCenter } = useAuth()
  const { open, setOpen, ref } = usePopover()
  const go = (to: string) => { setOpen(false); navigate(to) }
  const cloud = status !== 'local'
  // Cloud: the signed-in person at the current center. Single-device: the profile in Settings.
  const name = cloud ? center?.displayName || user?.email || '' : settings.adminName
  const roleLabel = cloud ? tr(ROLE_LABELS[role]) : trData(settings.adminRole)
  const centerName = cloud ? center?.centerName ?? '' : settings.centerName

  const switchTo = (centerId: string) => {
    selectCenter(centerId)
    setOpen(false)
    navigate('/')
  }

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" className="flex items-center gap-2.5 rounded-lg p-1 pr-2 transition hover:bg-gray-100">
        <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-xs font-bold text-white">{initials(name)}</span>
        <span className="sr-only">{tr("Account menu")}</span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-40 truncate text-[13px] font-semibold text-ink">{name}</span>
          <span className="block text-[11px] text-muted">{roleLabel}</span>
        </span>
        <ChevronDown className={cn('hidden size-4 text-muted transition-transform md:block', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-64 animate-slide-up rounded-xl border border-line bg-white p-1.5 shadow-pop">
          <div className="border-b border-line px-3 pt-1.5 pb-2.5">
            <p className="truncate text-[13px] font-semibold">{centerName}</p>
            <p className="truncate text-xs text-muted">{cloud ? user?.email : trData(settings.branch)}</p>
          </div>
          {cloud && memberships.length > 1 && (
            <div className="border-b border-line py-1">
              <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-subtle uppercase">{tr("Switch center")}</p>
              {memberships.map((m) => (
                <button key={m.centerId} role="menuitemradio" aria-checked={m.centerId === center?.centerId} type="button" onClick={() => switchTo(m.centerId)}
                  className={cn('flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-gray-50', m.centerId === center?.centerId ? 'font-semibold text-brand-700' : 'text-ink-soft')}>
                  <span className="truncate">{m.centerName}</span>
                  <span className="shrink-0 text-[11px] text-muted">{tr(ROLE_LABELS[m.role])}</span>
                </button>
              ))}
            </div>
          )}
          {[
            { icon: User, label: tr("My profile"), to: '/settings' },
            { icon: Settings, label: cloud ? tr("Settings") : tr("Settings & backup"), to: '/settings' },
          ].map(({ icon: Icon, label, to }) => (
            <button key={label} role="menuitem" type="button" onClick={() => go(to)} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-ink-soft hover:bg-gray-50">
              <Icon className="size-4 text-muted" /> {label}
            </button>
          ))}
          <div className="my-1 h-px bg-line" />
          <button role="menuitem" type="button" onClick={() => { setOpen(false); onSignOut() }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-red-600 hover:bg-red-50">
            <LogOut className="size-4" /> {tr("Sign out")}
          </button>
        </div>
      )}
    </div>
  )
}
