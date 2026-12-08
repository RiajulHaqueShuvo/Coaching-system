import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Role } from './permissions'

/** One center the signed-in person works at, and their role there. */
export interface CenterMembership {
  centerId: string
  centerName: string
  role: Role
  displayName: string
}

/**
 * - local: no cloud configured; the single-device app, which acts as the owner
 * - loading: checking the saved sign-in or loading the person's centers
 * - signed-out / signed-in: cloud mode
 */
export type AuthStatus = 'local' | 'loading' | 'signed-out' | 'signed-in'

interface AuthValue {
  status: AuthStatus
  user: User | null
  memberships: CenterMembership[]
  /** The center being worked on; null when signed out or before creating/joining one. */
  center: CenterMembership | null
  /** The role at the current center ('owner' in local mode). */
  role: Role
  selectCenter: (centerId: string) => void
  reloadMemberships: () => Promise<CenterMembership[]>
  signOut: () => Promise<void>
}

const CENTER_KEY = 'edupilot.centerId'

const AuthContext = createContext<AuthValue | null>(null)

interface MembershipRow { center_id: string; role: Role; display_name: string; centers: { name: string } | { name: string }[] | null }

async function fetchMemberships(userId: string): Promise<CenterMembership[]> {
  const { data, error } = await supabase!
    .from('memberships')
    .select('center_id, role, display_name, centers(name)')
    .eq('user_id', userId)
    .order('created_at')
  if (error) throw error
  return (data as MembershipRow[]).map((row) => {
    const center = Array.isArray(row.centers) ? row.centers[0] : row.centers
    return { centerId: row.center_id, centerName: center?.name ?? '', role: row.role, displayName: row.display_name }
  })
}

function readStoredCenter(): string | null {
  try { return localStorage.getItem(CENTER_KEY) } catch { return null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionChecked, setSessionChecked] = useState(!supabase)
  const [memberships, setMemberships] = useState<CenterMembership[] | null>(null)
  const [centerId, setCenterId] = useState<string | null>(readStoredCenter)
  const userId = session?.user.id ?? null

  // Follow sign-in, sign-out, token refresh and email-link sign-ins.
  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setSessionChecked(true)
    })
    // Keep this callback synchronous: Supabase warns against awaiting its own calls in here.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setSessionChecked(true)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const reloadMemberships = useCallback(async () => {
    if (!supabase || !userId) return []
    const list = await fetchMemberships(userId)
    setMemberships(list)
    return list
  }, [userId])

  // Load the person's centers whenever a different person signs in.
  useEffect(() => {
    setMemberships(null)
    if (!userId) return
    let active = true
    fetchMemberships(userId)
      .then((list) => active && setMemberships(list))
      // Offline or a server hiccup: treat as no centers known yet rather than hanging on a spinner.
      .catch(() => active && setMemberships([]))
    return () => { active = false }
  }, [userId])

  const selectCenter = useCallback((id: string) => {
    setCenterId(id)
    try { localStorage.setItem(CENTER_KEY, id) } catch { /* private mode: remembered for this visit only */ }
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    // Sign out of this device only; other devices stay signed in.
    await supabase.auth.signOut({ scope: 'local' })
    setMemberships(null)
  }, [])

  const value = useMemo<AuthValue>(() => {
    if (!supabase) {
      return { status: 'local', user: null, memberships: [], center: null, role: 'owner', selectCenter, reloadMemberships, signOut }
    }
    const status: AuthStatus = !sessionChecked ? 'loading' : !session ? 'signed-out' : memberships === null ? 'loading' : 'signed-in'
    const list = memberships ?? []
    const center = list.find((m) => m.centerId === centerId) ?? list[0] ?? null
    // Teacher until known: never show more than the person may see.
    return { status, user: session?.user ?? null, memberships: list, center, role: center?.role ?? 'teacher', selectCenter, reloadMemberships, signOut }
  }, [session, sessionChecked, memberships, centerId, selectCenter, reloadMemberships, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
