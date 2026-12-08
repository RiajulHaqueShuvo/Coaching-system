import { useCallback, useEffect, useState } from 'react'
import { Copy, MailPlus, MessageCircle, Trash2, UserMinus, Users } from 'lucide-react'
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal, Select } from '../../components/ui'
import {
  cancelInvitation, inviteStaff, listInvitations, listStaff, removeStaff, setStaffRole,
  type PendingInvitation, type StaffMember,
} from '../../auth/api'
import { useAuth } from '../../auth/AuthProvider'
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from '../../auth/permissions'
import { formatDate } from '../../lib/dates'
import { tr } from '../../lib/locale'
import { friendlyError } from '../../lib/serverErrors'
import { useToast } from '../../lib/toast'
import { EMAIL_PATTERN } from '../auth/AuthShell'

const INVITABLE: Role[] = ['teacher', 'accountant', 'admin']

/** Owner only: who works at this center, their roles, and invitations not yet accepted. */
export function StaffCard() {
  const toast = useToast()
  const { center, user } = useAuth()
  const centerId = center!.centerId
  const [staff, setStaff] = useState<StaffMember[] | null>(null)
  const [invites, setInvites] = useState<PendingInvitation[]>([])
  const [loadError, setLoadError] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('teacher')
  const [inviteError, setInviteError] = useState('')
  const [busy, setBusy] = useState(false)
  const [newLink, setNewLink] = useState<{ email: string; link: string } | null>(null)
  const [removing, setRemoving] = useState<StaffMember | null>(null)

  const load = useCallback(async () => {
    try {
      const [members, pending] = await Promise.all([listStaff(centerId), listInvitations(centerId)])
      setStaff(members)
      setInvites(pending)
      setLoadError('')
    } catch (e) {
      setLoadError(tr(friendlyError(e)))
    }
  }, [centerId])

  useEffect(() => { void load() }, [load])

  const fail = (e: unknown) => toast({ tone: 'error', title: tr("Could not save"), description: tr(friendlyError(e)) })

  const invite = async () => {
    if (!EMAIL_PATTERN.test(email.trim())) return setInviteError(tr("Enter a valid email address."))
    setBusy(true)
    setInviteError('')
    try {
      const link = await inviteStaff(centerId, email, role)
      setNewLink({ email: email.trim().toLowerCase(), link })
      setEmail('')
      await load()
    } catch (e) {
      setInviteError(tr(friendlyError(e)))
    } finally {
      setBusy(false)
    }
  }

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      toast({ tone: 'success', title: tr("Link copied"), description: tr("Send it to your staff member by WhatsApp, SMS or email.") })
    } catch {
      toast({ tone: 'error', title: tr("Could not copy"), description: link })
    }
  }

  const whatsapp = (link: string) => `https://wa.me/?text=${encodeURIComponent(tr('You are invited to join {center} on EduPilot: {link}', { center: center!.centerName, link }))}`

  const changeRole = async (member: StaffMember, next: Role) => {
    try {
      await setStaffRole(centerId, member.userId, next)
      await load()
      toast({ tone: 'success', title: tr("Role changed"), description: tr('{name} is now {role}.', { name: member.displayName, role: tr(ROLE_LABELS[next]) }) })
    } catch (e) { fail(e) }
  }

  const confirmRemove = async () => {
    if (!removing) return
    try {
      await removeStaff(centerId, removing.userId)
      toast({ tone: 'success', title: tr("Staff member removed"), description: tr('{name} can no longer open this center.', { name: removing.displayName }) })
      setRemoving(null)
      await load()
    } catch (e) { fail(e) }
  }

  const cancel = async (invite: PendingInvitation) => {
    try {
      await cancelInvitation(invite.id)
      toast({ tone: 'success', title: tr("Invitation cancelled"), description: tr("The link no longer works.") })
      await load()
    } catch (e) { fail(e) }
  }

  return (
    <Card className="xl:col-span-3">
      <CardHeader title={tr("Staff")} description={tr("Everyone who can sign in to this center, and what they can do.")} />
      <div className="grid grid-cols-1 gap-6 px-5 pb-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          {loadError && <p role="alert" className="mb-3 text-sm text-red-600">{loadError}</p>}
          {staff === null && !loadError && <div className="h-24 animate-pulse rounded-xl bg-gray-50" aria-busy="true" aria-label={tr("Loading")} />}
          {staff && (
            <ul className="divide-y divide-line rounded-xl border border-line" aria-label={tr("Staff")}>
              {staff.map((m) => {
                const isOwner = m.role === 'owner'
                const isMe = m.userId === user?.id
                return (
                  <li key={m.userId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{m.displayName || tr("Staff")}{isMe && <span className="ml-1.5 text-xs font-normal text-muted">({tr("you")})</span>}</p>
                      <p className="text-xs text-muted">{tr('Joined {date}', { date: formatDate(m.joinedAt.slice(0, 10)) })}</p>
                    </div>
                    {isOwner ? (
                      <Badge tone="violet">{tr("Owner")}</Badge>
                    ) : (
                      <>
                        <Select aria-label={tr('Role of {name}', { name: m.displayName })} value={m.role} onChange={(e) => void changeRole(m, e.target.value as Role)} className="w-36">
                          {INVITABLE.map((r) => <option key={r} value={r}>{tr(ROLE_LABELS[r])}</option>)}
                        </Select>
                        <Button variant="ghost" size="sm" icon={UserMinus} aria-label={tr('Remove {name}', { name: m.displayName })} onClick={() => setRemoving(m)} />
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {invites.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 text-[13px] font-semibold text-ink-soft">{tr("Waiting to join")}</h3>
              <ul className="divide-y divide-line rounded-xl border border-dashed border-line" aria-label={tr("Waiting to join")}>
                {invites.map((inv) => {
                  const expired = new Date(inv.expiresAt) < new Date()
                  return (
                    <li key={inv.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{inv.email}</p>
                        <p className="text-xs text-muted">{tr(ROLE_LABELS[inv.role])} · {expired ? tr("Expired") : tr('Link works until {date}', { date: formatDate(inv.expiresAt.slice(0, 10)) })}</p>
                      </div>
                      {!expired && <Button variant="secondary" size="sm" icon={Copy} onClick={() => void copy(inv.link)}>{tr("Copy link")}</Button>}
                      <Button variant="ghost" size="sm" icon={Trash2} aria-label={tr('Cancel invitation for {email}', { email: inv.email })} onClick={() => void cancel(inv)} />
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {staff && staff.length === 1 && invites.length === 0 && (
            <div className="mt-4"><EmptyState icon={Users} title={tr("It's just you so far")} body={tr("Invite teachers and accountants so they can sign in with their own accounts.")} /></div>
          )}
        </div>

        <div className="lg:col-span-2">
          <div className="rounded-xl bg-gray-50 p-4">
            <h3 className="text-sm font-semibold">{tr("Invite a staff member")}</h3>
            <p className="mt-0.5 text-xs text-muted">{tr("They get a link to create an account with this email and join your center.")}</p>
            <form noValidate className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); void invite() }}>
              <Field label={tr("Email")} htmlFor="inv-email" error={inviteError}>
                <input id="inv-email" type="email" inputMode="email" className="input" aria-invalid={Boolean(inviteError)} value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label={tr("Role")} htmlFor="inv-role" hint={tr(ROLE_DESCRIPTIONS[role])}>
                <Select id="inv-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  {INVITABLE.map((r) => <option key={r} value={r}>{tr(ROLE_LABELS[r])}</option>)}
                </Select>
              </Field>
              <Button type="submit" icon={MailPlus} loading={busy} className="w-full">{tr("Create invitation link")}</Button>
            </form>
            {newLink && (
              <div role="status" className="mt-4 rounded-lg border border-emerald-200 bg-white p-3">
                <p className="text-xs font-semibold text-emerald-800">{tr('Invitation ready for {email}', { email: newLink.email })}</p>
                <p className="mt-1.5 truncate rounded bg-gray-50 px-2 py-1.5 font-mono text-[11px] text-ink-soft" title={newLink.link}>{newLink.link}</p>
                <div className="mt-2.5 flex gap-2">
                  <Button variant="secondary" size="sm" icon={Copy} className="flex-1" onClick={() => void copy(newLink.link)}>{tr("Copy link")}</Button>
                  <a href={whatsapp(newLink.link)} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[13px] font-semibold text-white hover:bg-emerald-700">
                    <MessageCircle className="size-4" />{tr("WhatsApp")}
                  </a>
                </div>
                <p className="mt-2 text-[11px] text-muted">{tr("The link works for 7 days, once, and only for this email.")}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={tr('Remove {name}?', { name: removing?.displayName ?? '' })}
        description={tr("They will no longer be able to open this center. Records they made stay.")}
        footer={<><Button variant="secondary" onClick={() => setRemoving(null)}>{tr("Cancel")}</Button><Button variant="danger" icon={UserMinus} onClick={() => void confirmRemove()}>{tr("Remove")}</Button></>}
      >
        <p className="text-sm text-muted">{tr("You can invite them again later.")}</p>
      </Modal>
    </Card>
  )
}
