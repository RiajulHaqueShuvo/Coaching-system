/**
 * Calls to Supabase for accounts, centers and staff. Each throws the service's error on
 * failure; screens show it with friendlyError(). Server-side rules (who may invite, plan
 * limits, one trial at a time...) live in the database functions these call.
 */
import { cloud } from '../lib/supabase'
import type { Role } from './permissions'

/** Supabase answers { data, error }: return the data of a success, throw the error otherwise. */
function check<R extends { data: unknown; error: unknown }>(result: R): Extract<R, { error: null }>['data'] {
  if (result.error) throw result.error
  return result.data as Extract<R, { error: null }>['data']
}

const appUrl = (path: string) => `${window.location.origin}${path}`

/* ── Accounts ── */

export async function signIn(email: string, password: string) {
  check(await cloud().auth.signInWithPassword({ email: email.trim(), password }))
}

/**
 * Creates an account. Returns true when the person is signed in straight away, false when
 * they must confirm their email first (the usual setting).
 */
export async function signUp(input: { email: string; password: string; name: string; centerName: string; next?: string }): Promise<boolean> {
  const data = check(await cloud().auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      // Remembered so the center can be created after the email is confirmed, on any device.
      data: { full_name: input.name.trim(), center_name: input.centerName.trim() },
      // Back to sign-in after confirming, then on to where they were going (an invitation, say).
      emailRedirectTo: appUrl(`/login?confirmed=1${input.next && input.next !== '/' ? `&next=${encodeURIComponent(input.next)}` : ''}`),
    },
  }))
  return data.session !== null
}

export async function sendPasswordReset(email: string) {
  check(await cloud().auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl('/reset-password') }))
}

export async function setNewPassword(password: string) {
  check(await cloud().auth.updateUser({ password }))
}

/* ── Centers ── */

export async function createCenter(centerName: string, ownerName: string): Promise<string> {
  return check(await cloud().rpc('create_center', { p_name: centerName.trim(), p_owner_name: ownerName.trim() })) as string
}

export async function acceptInvitation(token: string, displayName: string): Promise<string> {
  return check(await cloud().rpc('accept_invitation', { p_token: token, p_display_name: displayName.trim() })) as string
}

/* ── Staff (owner) ── */

export interface StaffMember { userId: string; displayName: string; role: Role; joinedAt: string }
export interface PendingInvitation { id: string; email: string; role: Role; expiresAt: string; createdAt: string; link: string }

export async function listStaff(centerId: string): Promise<StaffMember[]> {
  const rows = check(await cloud().from('memberships').select('user_id, display_name, role, created_at').eq('center_id', centerId).order('created_at')) as
    { user_id: string; display_name: string; role: Role; created_at: string }[]
  return rows.map((r) => ({ userId: r.user_id, displayName: r.display_name, role: r.role, joinedAt: r.created_at }))
}

export async function listInvitations(centerId: string): Promise<PendingInvitation[]> {
  const rows = check(await cloud().from('invitations').select('id, email, role, token, expires_at, created_at')
    .eq('center_id', centerId).is('accepted_at', null).order('created_at', { ascending: false })) as
    { id: string; email: string; role: Role; token: string; expires_at: string; created_at: string }[]
  return rows.map((r) => ({ id: r.id, email: r.email, role: r.role, expiresAt: r.expires_at, createdAt: r.created_at, link: invitationLink(r.token) }))
}

/** Creates an invitation and returns the link to send to the new staff member. */
export async function inviteStaff(centerId: string, email: string, role: Role): Promise<string> {
  const token = check(await cloud().rpc('invite_staff', { p_center: centerId, p_email: email.trim().toLowerCase(), p_role: role })) as string
  return invitationLink(token)
}

export const invitationLink = (token: string) => appUrl(`/invite/${encodeURIComponent(token)}`)

export async function cancelInvitation(invitationId: string) {
  check(await cloud().rpc('cancel_invitation', { p_invitation: invitationId }))
}

export async function setStaffRole(centerId: string, userId: string, role: Role) {
  check(await cloud().rpc('set_staff_role', { p_center: centerId, p_user: userId, p_role: role }))
}

export async function removeStaff(centerId: string, userId: string) {
  check(await cloud().rpc('remove_staff', { p_center: centerId, p_user: userId }))
}
