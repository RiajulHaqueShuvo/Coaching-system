import type { Page, Route } from '@playwright/test'

/**
 * A stand-in for Supabase (sign-in service + database API) inside the browser tests. The app
 * talks to it through the real supabase-js client, so the tests cover the app's actual
 * requests: sign-up, sign-in, email links, sessions, and the staff functions.
 *
 * It keeps only what these screens need and does not repeat the database's security rules;
 * those are tested against real Postgres in supabase/tests.
 */

export const FAKE_SUPABASE_URL = 'https://e2e-test.supabase.co'

type Role = 'owner' | 'admin' | 'accountant' | 'teacher'
interface FakeUser { id: string; email: string; password: string; confirmed: boolean; metadata: Record<string, unknown> }
interface FakeMembership { centerId: string; userId: string; role: Role; displayName: string; createdAt: string }
interface FakeInvitation { id: string; centerId: string; email: string; role: Role; token: string; expiresAt: string; createdAt: string; acceptedAt: string | null }

const base64url = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const iso = () => new Date().toISOString()

export class FakeSupabase {
  users: FakeUser[] = []
  centers: { id: string; name: string }[] = []
  memberships: FakeMembership[] = []
  invitations: FakeInvitation[] = []
  /** The link the last password-reset email would contain. */
  lastResetLink: string | null = null
  private sessions = new Map<string, string>() // access token → user id
  private refreshTokens = new Map<string, string>() // refresh token → user id
  private resetCodes = new Map<string, string>() // one-time code → user id

  /** Adds an account (confirmed), optionally already working at a center. */
  addUser(input: { email: string; password: string; name?: string; center?: string; role?: Role; confirmed?: boolean }): FakeUser {
    const user: FakeUser = { id: crypto.randomUUID(), email: input.email, password: input.password, confirmed: input.confirmed ?? true, metadata: { full_name: input.name ?? '' } }
    this.users.push(user)
    if (input.center) this.join(user, input.center, input.role ?? 'owner', input.name ?? '')
    return user
  }

  join(user: FakeUser, centerName: string, role: Role, displayName: string) {
    let center = this.centers.find((c) => c.name === centerName)
    if (!center) this.centers.push(center = { id: crypto.randomUUID(), name: centerName })
    this.memberships.push({ centerId: center.id, userId: user.id, role, displayName, createdAt: iso() })
    return center
  }

  confirm(email: string) {
    this.users.find((u) => u.email === email)!.confirmed = true
  }

  async install(page: Page) {
    await page.route(`${FAKE_SUPABASE_URL}/**`, (route) => this.handle(route))
  }

  private session(user: FakeUser) {
    const now = Math.floor(Date.now() / 1000)
    const accessToken = `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600, session_id: crypto.randomUUID() })}.fake-signature`
    const refreshToken = crypto.randomUUID()
    this.sessions.set(accessToken, user.id)
    this.refreshTokens.set(refreshToken, user.id)
    return { access_token: accessToken, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: refreshToken, user: this.publicUser(user) }
  }

  private publicUser(user: FakeUser) {
    return {
      id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email,
      email_confirmed_at: user.confirmed ? iso() : null, user_metadata: user.metadata,
      app_metadata: { provider: 'email', providers: ['email'] }, identities: [], created_at: iso(), updated_at: iso(),
    }
  }

  private signedInUser(route: Route): FakeUser | undefined {
    const token = route.request().headers().authorization?.replace(/^Bearer /, '') ?? ''
    const id = this.sessions.get(token)
    return this.users.find((u) => u.id === id)
  }

  private async handle(route: Route) {
    const request = route.request()
    const url = new URL(request.url())
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
    const json = (status: number, body: unknown) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const authError = (status: number, code: string, msg: string) => json(status, { code: status, error_code: code, msg })
    const dbError = (status: number, message: string) => json(status, { code: 'P0001', message, details: null, hint: null })

    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const body = (request.postDataJSON() ?? {}) as Record<string, string>
    const path = url.pathname
    const me = this.signedInUser(route)

    /* ── Sign-in service ── */
    if (path === '/auth/v1/token') {
      const grant = url.searchParams.get('grant_type')
      if (grant === 'password') {
        const user = this.users.find((u) => u.email === body.email?.toLowerCase())
        if (!user || user.password !== body.password) return authError(400, 'invalid_credentials', 'Invalid login credentials')
        if (!user.confirmed) return authError(400, 'email_not_confirmed', 'Email not confirmed')
        return json(200, this.session(user))
      }
      if (grant === 'refresh_token') {
        const user = this.users.find((u) => u.id === this.refreshTokens.get(body.refresh_token))
        return user ? json(200, this.session(user)) : authError(400, 'refresh_token_not_found', 'Invalid Refresh Token')
      }
      if (grant === 'pkce') {
        const user = this.users.find((u) => u.id === this.resetCodes.get(body.auth_code))
        if (!user) return authError(400, 'flow_state_not_found', 'invalid flow state')
        this.resetCodes.delete(body.auth_code)
        return json(200, this.session(user))
      }
    }
    if (path === '/auth/v1/signup') {
      const email = body.email.toLowerCase()
      if (this.users.some((u) => u.email === email)) return authError(422, 'user_already_exists', 'User already registered')
      const user: FakeUser = { id: crypto.randomUUID(), email, password: body.password, confirmed: false, metadata: (body.data ?? {}) as unknown as Record<string, unknown> }
      this.users.push(user)
      // Email confirmation is on (Supabase's default): an account but no session yet.
      return json(200, this.publicUser(user))
    }
    if (path === '/auth/v1/recover') {
      const user = this.users.find((u) => u.email === body.email.toLowerCase())
      if (user) {
        const code = crypto.randomUUID()
        this.resetCodes.set(code, user.id)
        const redirect = url.searchParams.get('redirect_to') ?? '/'
        this.lastResetLink = `${redirect}${redirect.includes('?') ? '&' : '?'}code=${code}`
      }
      return json(200, {})
    }
    if (path === '/auth/v1/user') {
      if (!me) return authError(401, 'bad_jwt', 'invalid JWT')
      if (request.method() === 'PUT' && typeof body.password === 'string') {
        if (body.password === me.password) return authError(422, 'same_password', 'New password should be different from the old password.')
        me.password = body.password
      }
      return json(200, this.publicUser(me))
    }
    if (path === '/auth/v1/logout') {
      this.sessions.delete(request.headers().authorization?.replace(/^Bearer /, '') ?? '')
      return route.fulfill({ status: 204, headers: cors })
    }

    /* ── Database ── */
    if (!me) return dbError(401, 'not signed in')
    const eq = (name: string) => url.searchParams.get(name)?.replace(/^eq\./, '')

    if (path === '/rest/v1/memberships' && request.method() === 'GET') {
      const select = url.searchParams.get('select') ?? ''
      const rows = this.memberships
        .filter((m) => (eq('user_id') ? m.userId === eq('user_id') : true) && (eq('center_id') ? m.centerId === eq('center_id') : true))
        .map((m) => ({
          center_id: m.centerId, user_id: m.userId, role: m.role, display_name: m.displayName, created_at: m.createdAt,
          ...(select.includes('centers(') ? { centers: { name: this.centers.find((c) => c.id === m.centerId)?.name ?? '' } } : {}),
        }))
      return json(200, rows)
    }
    if (path === '/rest/v1/invitations' && request.method() === 'GET') {
      const rows = this.invitations.filter((i) => i.centerId === eq('center_id') && i.acceptedAt === null)
        .map((i) => ({ id: i.id, email: i.email, role: i.role, token: i.token, expires_at: i.expiresAt, created_at: i.createdAt }))
      return json(200, rows)
    }

    const rpc = path.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1]
    const ownerOf = (centerId: string) => this.memberships.some((m) => m.centerId === centerId && m.userId === me.id && m.role === 'owner')
    switch (rpc) {
      case 'create_center': {
        const center = this.join(me, body.p_name, 'owner', body.p_owner_name)
        return json(200, center.id)
      }
      case 'invite_staff': {
        if (!ownerOf(body.p_center)) return dbError(403, 'not_allowed')
        const invitation: FakeInvitation = {
          id: crypto.randomUUID(), centerId: body.p_center, email: body.p_email, role: body.p_role as Role, token: crypto.randomUUID().replace(/-/g, ''),
          expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(), createdAt: iso(), acceptedAt: null,
        }
        this.invitations.push(invitation)
        return json(200, invitation.token)
      }
      case 'accept_invitation': {
        const invitation = this.invitations.find((i) => i.token === body.p_token && i.acceptedAt === null)
        if (!invitation) return dbError(400, 'invitation_invalid')
        if (invitation.email !== me.email) return dbError(400, 'invitation_wrong_email')
        invitation.acceptedAt = iso()
        this.memberships.push({ centerId: invitation.centerId, userId: me.id, role: invitation.role, displayName: body.p_display_name, createdAt: iso() })
        return json(200, invitation.centerId)
      }
      case 'cancel_invitation': {
        this.invitations = this.invitations.filter((i) => i.id !== body.p_invitation)
        return route.fulfill({ status: 204, headers: cors })
      }
      case 'set_staff_role': {
        const member = this.memberships.find((m) => m.centerId === body.p_center && m.userId === body.p_user)
        if (member) member.role = body.p_role as Role
        return route.fulfill({ status: 204, headers: cors })
      }
      case 'remove_staff': {
        this.memberships = this.memberships.filter((m) => !(m.centerId === body.p_center && m.userId === body.p_user))
        return route.fulfill({ status: 204, headers: cors })
      }
    }
    return dbError(404, `fake Supabase: no handler for ${request.method()} ${path}`)
  }
}
