/**
 * What each staff role may open in the app. The database enforces the same rules on every
 * request (see supabase/migrations); this file only decides what the screens show, so people
 * aren't offered pages and buttons that would be refused.
 */

export type Role = 'owner' | 'admin' | 'accountant' | 'teacher'

export type Ability =
  | 'money' // fees, income, expenses, SMS, admissions
  | 'teaching' // attendance, exams, marks, live classes
  | 'manage' // center profile
  | 'staff' // invite, change and remove staff
  | 'billing' // EduPilot plan and invoices

const ABILITIES: Record<Role, readonly Ability[]> = {
  owner: ['money', 'teaching', 'manage', 'staff', 'billing'],
  admin: ['money', 'teaching', 'manage'],
  accountant: ['money'],
  teacher: ['teaching'],
}

export const ROLES: readonly Role[] = ['owner', 'admin', 'accountant', 'teacher']

/** English labels, translated where shown. */
export const ROLE_LABELS: Record<Role, string> = { owner: 'Owner', admin: 'Admin', accountant: 'Accountant', teacher: 'Teacher' }

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: 'Everything, including staff and billing',
  admin: 'Everything except staff and billing',
  accountant: 'Students, fees, income, expenses and SMS',
  teacher: 'Attendance, exams, notices and live classes. Never sees money.',
}

export const can = (role: Role, ability: Ability): boolean => ABILITIES[role].includes(ability)

/** What each page needs. Pages not listed (dashboard, students, notices, settings) are open to every member. */
const PAGE_ABILITY: Record<string, Ability> = {
  '/admission': 'money',
  '/fee': 'money',
  '/income': 'money',
  '/expense': 'money',
  '/sms': 'money',
  '/sms-buy': 'money',
  '/exams': 'teaching',
  '/attendance': 'teaching',
  '/live-class': 'teaching',
  '/live-record': 'teaching',
  '/subscription': 'billing',
}

/** Whether this role may open the page at `path` (query string and hash ignored). */
export function canOpen(role: Role, path: string): boolean {
  const page = path.split(/[?#]/)[0]
  const need = PAGE_ABILITY[page]
  return !need || can(role, need)
}

/**
 * A safe place to go after signing in: only a path inside this app. Anything else (another
 * site, "//evil.example", "javascript:") falls back to the dashboard, so a crafted sign-in link
 * can't send someone elsewhere.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/'
  return next
}
