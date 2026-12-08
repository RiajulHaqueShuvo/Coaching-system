// @vitest-environment node
/**
 * Proves the database rules: centers can't see each other, roles get only what they should,
 * and money changes follow the rules even if someone bypasses the app and calls the API directly.
 *
 * The database is built once; every test gets brand-new centers and people, so no test
 * depends on what another one did.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { admit, centerWithStaff, freshDatabase, type TestDb } from './harness'

let t: TestDb
let a: Awaited<ReturnType<typeof centerWithStaff>>
let b: Awaited<ReturnType<typeof centerWithStaff>>

beforeAll(async () => { t = await freshDatabase() }, 60_000)
beforeEach(async () => {
  a = await centerWithStaff(t, 'Alpha Coaching')
  b = await centerWithStaff(t, 'Beta Academy')
})

const newId = () => crypto.randomUUID()

/** Sets a center's subscription as the payment system would. */
async function setBilling(centerId: string, values: { paidUntilDaysFromToday?: number; trial?: boolean; smsBalance?: number }) {
  await t.asAdmin()
  if (values.paidUntilDaysFromToday !== undefined) {
    await t.rows('update centers set paid_until = app.today() + $1::int where id = $2', [values.paidUntilDaysFromToday, centerId])
  }
  if (values.trial !== undefined) await t.rows('update centers set trial = $1 where id = $2', [values.trial, centerId])
  if (values.smsBalance !== undefined) await t.rows('update centers set sms_balance = $1 where id = $2', [values.smsBalance, centerId])
}

async function smsBalance(centerId: string) {
  await t.asAdmin()
  return (await t.rows<{ sms_balance: number }>('select sms_balance from centers where id = $1', [centerId]))[0].sms_balance
}

describe('each center sees only its own data', () => {
  it('lists only the centers a user belongs to', async () => {
    await t.as(a.owner)
    expect((await t.rows<{ id: string }>('select id from centers')).map((c) => c.id)).toEqual([a.centerId])
    await t.as(b.teacher)
    expect((await t.rows<{ id: string }>('select id from centers')).map((c) => c.id)).toEqual([b.centerId])
  })

  it("hides another center's students, money and staff, even when asked for by ID", async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(b.owner)
    expect(await t.rows('select * from students where id = $1', [student.id])).toEqual([])
    expect(await t.rows('select * from transactions where center_id = $1', [a.centerId])).toEqual([])
    expect(await t.rows('select * from memberships where center_id = $1', [a.centerId])).toEqual([])
  })

  it("can't write into another center", async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(b.owner)
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [a.centerId, '{"name":"Intruder","class_name":"Class 9"}'])).toMatch(/not_allowed/)
    expect(await t.failure(`select public.collect_tuition($1, $2, 500, 'Cash', '2026-12')`, [a.centerId, student.id])).toMatch(/not_allowed/)
    expect(await t.failure(`insert into notices (center_id, title, body, audience) values ($1, 'x', 'y', 'All')`, [a.centerId])).toMatch(/row-level security/)

    // Updating a row you can't see changes nothing.
    await t.rows(`update students set name = 'Hacked' where id = $1`, [student.id])
    await t.as(a.owner)
    expect((await t.rows<{ name: string }>('select name from students where id = $1', [student.id]))[0].name).toBe('Rahim Uddin')
  })

  it("can't charge a payment in its own center to another center's student", async () => {
    const theirs = await admit(t, a.owner, a.centerId)
    await t.as(b.owner)
    expect(await t.failure(`select public.collect_tuition($1, $2, 500, 'Cash', '2026-12')`, [b.centerId, theirs.id])).toMatch(/student_not_found/)
  })

  it("can't move a row to another center", async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(a.owner)
    expect(await t.failure('update students set center_id = $1 where id = $2', [b.centerId, student.id])).toMatch(/permission denied/)
  })

  it("can't reuse another center's record ID to read its data through a retry", async () => {
    const theirs = await admit(t, a.owner, a.centerId)
    await t.as(b.owner)
    expect(await t.failure('select * from public.admit_student($1, $2::jsonb, $3, $4)', [b.centerId, '{"name":"Copy","class_name":"Class 9"}', 'Cash', theirs.id])).toMatch(/not_allowed/)
  })

  it('gives signed-out visitors nothing', async () => {
    await t.asAnonymous()
    expect(await t.failure('select * from students')).toMatch(/permission denied/)
    expect(await t.failure('select * from transactions')).toMatch(/permission denied/)
    expect(await t.failure(`select public.create_center('Anon', 'Anon')`)).toMatch(/permission denied/)
  })
})

describe('roles', () => {
  it('teachers never see money', async () => {
    await admit(t, a.owner, a.centerId)
    await t.as(a.teacher)
    expect(await t.rows('select * from transactions')).toEqual([])
    expect(await t.rows('select * from sms_campaigns')).toEqual([])
    expect(await t.rows('select * from audit_log')).toEqual([])
    expect(await t.failure(`select public.collect_tuition($1, gen_random_uuid(), 500, 'Cash', '2026-12')`, [a.centerId])).toMatch(/not_allowed/)
    expect(await t.failure(`insert into transactions (center_id, ref, kind, title, category, method, amount) values ($1, 'X-1', 'expense', 'Tea', 'Other', 'Cash', 50)`, [a.centerId])).toMatch(/row-level security/)
  })

  it("teachers can't see student fees or guardian phone numbers", async () => {
    const student = await admit(t, a.owner, a.centerId, { monthly_fee: 1500, guardian_phone1: '01711000000', guardian_phone2: '01811000000' })
    await t.as(a.teacher)
    // They still see the student's profile...
    expect((await t.rows<{ name: string }>('select name from students where id = $1', [student.id]))[0].name).toBe('Rahim Uddin')
    // ...but the fields aren't on it, and the table that holds them is empty for them.
    expect(await t.failure('select monthly_fee from students')).toMatch(/does not exist/)
    expect(await t.failure('select guardian_phone1 from students')).toMatch(/does not exist/)
    expect(await t.rows('select * from student_private')).toEqual([])
    await t.rows('update student_private set monthly_fee = 1 where student_id = $1', [student.id])
    // Teachers can still send the absent alert; the phone number never reaches them.
    await t.asAdmin()
    await t.rows('update centers set sms_balance = 10 where id = $1', [a.centerId])
    await t.as(a.teacher)
    const [sent] = await t.rows<{ recipients: number }>('select recipients from public.send_sms($1, $2, $3, $4, $5)', [a.centerId, 'Absent alert', 'Class 9', 'Absent today', [student.id]])
    expect(sent.recipients).toBe(1)
    expect(await t.rows('select * from sms_campaign_recipients')).toEqual([])

    await t.as(a.accountant)
    expect(await t.rows('select monthly_fee, guardian_phone1, guardian_phone2 from student_private where student_id = $1', [student.id]))
      .toEqual([{ monthly_fee: 1500, guardian_phone1: '01711000000', guardian_phone2: '01811000000' }])
  })

  it('money roles change the monthly fee and guardian phones, but never the admission fee already charged', async () => {
    const student = await admit(t, a.owner, a.centerId, { admission_fee: 1000, monthly_fee: 1500 })
    await t.as(a.accountant)
    await t.rows(`update student_private set monthly_fee = 1800, guardian_phone2 = '01911000000' where student_id = $1`, [student.id])
    expect(await t.failure('update student_private set admission_fee = 0 where student_id = $1', [student.id])).toMatch(/permission denied/)
    expect(await t.failure(`update student_private set guardian_phone1 = '12345' where student_id = $1`, [student.id])).toMatch(/check constraint/)
    expect(await t.rows('select admission_fee, monthly_fee from student_private where student_id = $1', [student.id])).toEqual([{ admission_fee: 1000, monthly_fee: 1800 }])
  })

  it('teachers take attendance, set exams and enter marks; they read students but cannot admit them', async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(a.teacher)
    expect(await t.rows('select id from students where id = $1', [student.id])).toHaveLength(1)
    await t.rows(`insert into attendance (center_id, date, student_id, mark) values ($1, app.today(), $2, 'present')`, [a.centerId, student.id])
    const [exam] = await t.rows<{ id: string }>(
      `insert into exams (center_id, name, class_name, subject, date, total_marks, pass_marks) values ($1, 'Weekly', 'Class 9', 'Math', app.today(), 50, 17) returning id`, [a.centerId])
    await t.rows('insert into exam_results (center_id, exam_id, student_id, marks) values ($1, $2, $3, 44)', [a.centerId, exam.id, student.id])
    expect(await t.failure('update exam_results set marks = 51 where exam_id = $1', [exam.id])).toMatch(/invalid_marks/)
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [a.centerId, '{"name":"New One","class_name":"Class 9"}'])).toMatch(/not_allowed/)
  })

  it('accountants handle money but not exams', async () => {
    const student = await admit(t, a.accountant, a.centerId)
    await t.as(a.accountant)
    await t.rows(`select public.collect_tuition($1, $2, 1500, 'Cash', '2026-12')`, [a.centerId, student.id])
    expect(await t.failure(`insert into exams (center_id, name, class_name, subject, date, total_marks, pass_marks) values ($1, 'X', 'Class 9', 'Math', app.today(), 50, 17)`, [a.centerId])).toMatch(/row-level security/)
  })

  it('only the owner reads the audit trail', async () => {
    await admit(t, a.owner, a.centerId)
    await t.as(a.accountant)
    expect(await t.rows('select * from audit_log')).toEqual([])
    await t.as(a.owner)
    expect((await t.rows('select * from audit_log')).length).toBeGreaterThan(0)
  })
})

describe('staff management', () => {
  it('only the owner invites, changes roles and removes staff', async () => {
    await t.as(a.accountant)
    expect(await t.failure(`select public.invite_staff($1, 'x@example.test', 'admin')`, [a.centerId])).toMatch(/not_allowed/)
    expect(await t.failure(`select public.set_staff_role($1, $2, 'admin')`, [a.centerId, a.teacher.id])).toMatch(/not_allowed/)
    expect(await t.failure('select public.remove_staff($1, $2)', [a.centerId, a.teacher.id])).toMatch(/not_allowed/)
    // Nobody can give themselves a higher role by editing the staff table.
    expect(await t.failure(`update memberships set role = 'owner' where user_id = $1`, [a.accountant.id])).toMatch(/permission denied/)

    await t.as(a.owner)
    expect(await t.failure(`select public.invite_staff($1, 'x@example.test', 'owner')`, [a.centerId])).toMatch(/not_allowed|invalid input/)
    expect(await t.failure('select public.remove_staff($1, $2)', [a.centerId, a.owner.id])).toMatch(/not_allowed/)
  })

  it('a new role takes effect at once', async () => {
    await admit(t, a.owner, a.centerId)
    await t.as(a.owner)
    await t.rows(`select public.set_staff_role($1, $2, 'accountant')`, [a.centerId, a.teacher.id])
    await t.as(a.teacher)
    expect((await t.rows('select * from transactions')).length).toBeGreaterThan(0)
  })

  it('removed staff lose access to everything', async () => {
    await admit(t, a.owner, a.centerId)
    await t.as(a.owner)
    await t.rows('select public.remove_staff($1, $2)', [a.centerId, a.accountant.id])
    await t.as(a.accountant)
    expect(await t.rows('select * from centers')).toEqual([])
    expect(await t.rows('select * from students')).toEqual([])
    expect(await t.rows('select * from transactions')).toEqual([])
  })

  it('an invitation works only for the invited email, before it expires, and can be withdrawn', async () => {
    const person = await t.createUser()
    const stranger = await t.createUser()
    const invite = async (email: string) => (await t.rows<{ token: string }>(`select public.invite_staff($1, $2, 'teacher') as token`, [a.centerId, email]))[0].token
    await t.as(a.owner)
    const token = await invite(person.email)
    await t.as(stranger)
    expect(await t.failure('select public.accept_invitation($1, $2)', [token, 'Stranger'])).toMatch(/invitation_wrong_email/)
    expect(await t.failure('select public.accept_invitation($1, $2)', ['not-a-token', 'Stranger'])).toMatch(/invitation_invalid/)

    // Expired
    await t.asAdmin()
    await t.rows(`update invitations set expires_at = now() - interval '1 minute' where token = $1`, [token])
    await t.as(person)
    expect(await t.failure('select public.accept_invitation($1, $2)', [token, 'Person'])).toMatch(/invitation_invalid/)

    // Withdrawn: only the owner can, and then it no longer works.
    await t.as(a.owner)
    const second = await invite(person.email)
    const [{ id }] = await t.rows<{ id: string }>('select id from invitations where token = $1', [second])
    await t.as(a.accountant)
    expect(await t.failure('select public.cancel_invitation($1)', [id])).toMatch(/not_allowed/)
    await t.as(a.owner)
    await t.rows('select public.cancel_invitation($1)', [id])
    await t.as(person)
    expect(await t.failure('select public.accept_invitation($1, $2)', [second, 'Person'])).toMatch(/invitation_invalid/)
  })
})

describe('plans and billing', () => {
  it('nobody in the app can change the plan, the paid-until date or SMS credits', async () => {
    await t.as(a.owner)
    expect(await t.failure(`update centers set plan = 'premium' where id = $1`, [a.centerId])).toMatch(/permission denied/)
    expect(await t.failure(`update centers set paid_until = '2099-01-01' where id = $1`, [a.centerId])).toMatch(/permission denied/)
    expect(await t.failure(`update centers set sms_balance = 99999 where id = $1`, [a.centerId])).toMatch(/permission denied/)
    await t.rows(`update centers set branch = 'Mirpur' where id = $1`, [a.centerId])
    expect((await t.rows<{ branch: string }>('select branch from centers where id = $1', [a.centerId]))[0].branch).toBe('Mirpur')
  })

  it('a new center starts a 14-day trial', async () => {
    await t.as(a.owner)
    const [center] = await t.rows<{ trial: boolean; days: number }>('select trial, paid_until - app.today() as days from centers where id = $1', [a.centerId])
    expect(center).toEqual({ trial: true, days: 14 })
  })

  it('allows one free trial at a time', async () => {
    await t.as(a.owner)
    expect(await t.failure(`select public.create_center('Second Branch', 'Owner')`)).toMatch(/trial_in_use/)
    await setBilling(a.centerId, { trial: false })
    await t.as(a.owner)
    await t.rows(`select public.create_center('Second Branch', 'Owner')`)
  })

  it('after the plan expires (and 7 days of grace) the center can read but not change anything', async () => {
    const student = await admit(t, a.owner, a.centerId)

    // Last day of grace: still works.
    await setBilling(a.centerId, { paidUntilDaysFromToday: -7 })
    await admit(t, a.owner, a.centerId)

    await setBilling(a.centerId, { paidUntilDaysFromToday: -8, smsBalance: 100 })
    await t.as(a.owner)
    expect((await t.rows('select * from students')).length).toBe(2)
    expect((await t.rows('select * from transactions')).length).toBe(2)
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [a.centerId, '{"name":"Late","class_name":"Class 9"}'])).toMatch(/subscription_expired/)
    expect(await t.failure(`select public.collect_tuition($1, $2, 500, 'Cash', '2026-12')`, [a.centerId, student.id])).toMatch(/subscription_expired/)
    expect(await t.failure('select public.send_sms($1, $2, $3, $4, $5)', [a.centerId, 'N', 'All', 'Hi', [student.id]])).toMatch(/subscription_expired/)
    expect(await t.failure(`insert into notices (center_id, title, body, audience) values ($1, 'x', 'y', 'All')`, [a.centerId])).toMatch(/row-level security/)
    await t.rows(`update students set name = 'Changed' where id = $1`, [student.id])
    expect((await t.rows<{ name: string }>('select name from students where id = $1', [student.id]))[0].name).toBe('Rahim Uddin')
  })

  it('stops admissions at the plan limit', async () => {
    await t.asAdmin()
    // Fill the Basic plan (200 active students) directly, then try one more through the app.
    await t.rows(`insert into students (center_id, reg_id, name, class_name) select $1, 'BULK-' || g, 'Student ' || g, 'Class 9' from generate_series(1, 200) g`, [a.centerId])
    await t.as(a.owner)
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [a.centerId, '{"name":"One Too Many","class_name":"Class 9"}'])).toMatch(/plan_limit/)
  })
})

describe('money rules', () => {
  it('admission saves the student and the admission fee together, with the next registration ID', async () => {
    const first = await admit(t, a.owner, a.centerId, { admission_fee: 1200 })
    const second = await admit(t, a.owner, a.centerId, { admission_fee: 0 })
    expect(first.reg_id).toMatch(/^REG-\d{4}-0001$/)
    expect(second.reg_id).toMatch(/^REG-\d{4}-0002$/)

    await t.as(a.owner)
    const money = await t.rows<{ amount: number; category: string; student_id: string }>('select amount, category, student_id from transactions')
    expect(money).toEqual([{ amount: 1200, category: 'Admission fee', student_id: first.id }])
  })

  it('a failed admission leaves nothing behind', async () => {
    await t.as(a.owner)
    // A bad phone number fails the student check after the counter moved: all of it rolls back.
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [a.centerId, '{"name":"Bad Phone","class_name":"Class 9","phone":"12345","admission_fee":500}'])).toMatch(/check constraint/)
    expect(await t.rows('select * from students')).toEqual([])
    expect(await t.rows('select * from transactions')).toEqual([])
    expect((await t.rows<{ reg_counter: number }>('select reg_counter from centers')).map((c) => c.reg_counter)).toEqual([0])
  })

  it('bKash and Nagad payments need a valid TrxID, used once per center', async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(a.accountant)
    expect(await t.failure(`select public.collect_tuition($1, $2, 1500, 'bKash', '2026-12')`, [a.centerId, student.id])).toMatch(/invalid_txn_id/)
    expect(await t.failure(`select public.collect_tuition($1, $2, 1500, 'Nagad', '2026-12', 'short')`, [a.centerId, student.id])).toMatch(/invalid_txn_id/)
    await t.rows(`select public.collect_tuition($1, $2, 1500, 'bKash', '2026-12', ' 9ab3kx7q2m ')`, [a.centerId, student.id])
    expect(await t.failure(`select public.collect_tuition($1, $2, 1500, 'bKash', '2026-11', '9AB3KX7Q2M')`, [a.centerId, student.id])).toMatch(/duplicate_txn_id/)

    const other = await admit(t, b.owner, b.centerId)
    await t.as(b.owner)
    await t.rows(`select public.collect_tuition($1, $2, 1500, 'bKash', '2026-12', '9AB3KX7Q2M')`, [b.centerId, other.id])
  })

  it('rejects zero, negative and absurd amounts', async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(a.owner)
    for (const amount of [0, -500, 20_000_000]) {
      expect(await t.failure(`select public.collect_tuition($1, $2, $3, 'Cash', '2026-12')`, [a.centerId, student.id, amount])).toMatch(/invalid_amount/)
    }
    expect(await t.failure(`insert into transactions (center_id, ref, kind, title, category, method, amount) values ($1, 'E-NEG', 'expense', 'Tea', 'Other', 'Cash', -50)`, [a.centerId])).toMatch(/check constraint/)
  })

  it('"recorded by" always comes from the signed-in account', async () => {
    await t.as(a.accountant)
    expect(await t.failure(`insert into transactions (center_id, ref, kind, title, category, method, amount, created_by_name) values ($1, 'E-1', 'expense', 'Tea', 'Other', 'Cash', 50, 'Owner')`, [a.centerId])).toMatch(/permission denied/)
    await t.rows(`insert into transactions (center_id, ref, kind, title, category, method, amount) values ($1, 'E-2', 'expense', 'Tea', 'Other', 'Cash', 50)`, [a.centerId])
    const [row] = await t.rows<{ created_by: string; created_by_name: string }>(`select created_by, created_by_name from transactions where ref = 'E-2'`)
    expect(row).toEqual({ created_by: a.accountant.id, created_by_name: 'accountant person' })
  })

  it('a person working at two centers is named as they are known at each', async () => {
    await t.as(b.owner)
    const [{ token }] = await t.rows<{ token: string }>(`select public.invite_staff($1, $2, 'accountant') as token`, [b.centerId, a.accountant.email])
    await t.as(a.accountant)
    await t.rows('select public.accept_invitation($1, $2)', [token, 'Part-time cashier'])
    await t.rows(`insert into transactions (center_id, ref, kind, title, category, method, amount) values ($1, 'E-B', 'expense', 'Tea', 'Other', 'Cash', 50)`, [b.centerId])
    await t.rows(`insert into transactions (center_id, ref, kind, title, category, method, amount) values ($1, 'E-A', 'expense', 'Tea', 'Other', 'Cash', 50)`, [a.centerId])
    const names = await t.rows<{ ref: string; created_by_name: string }>(`select ref, created_by_name from transactions where ref in ('E-A', 'E-B') order by ref`)
    expect(names).toEqual([{ ref: 'E-A', created_by_name: 'accountant person' }, { ref: 'E-B', created_by_name: 'Part-time cashier' }])
  })

  it('payments are never deleted: voiding keeps them in the trail, and they can be restored', async () => {
    const student = await admit(t, a.owner, a.centerId, { admission_fee: 0 })
    await t.as(a.accountant)
    const [paid] = await t.rows<{ id: string }>(`select id from public.collect_tuition($1, $2, 1500, 'Cash', '2026-12')`, [a.centerId, student.id])

    expect(await t.failure('delete from transactions where id = $1', [paid.id])).toMatch(/permission denied/)
    expect(await t.failure('update transactions set amount = 1 where id = $1', [paid.id])).toMatch(/permission denied/)

    await t.rows(`select public.void_transaction($1, 'Entered twice')`, [paid.id])
    const [voided] = await t.rows<{ voided_at: string | null; void_reason: string }>('select voided_at, void_reason from transactions where id = $1', [paid.id])
    expect(voided.voided_at).not.toBeNull()
    expect(voided.void_reason).toBe('Entered twice')

    await t.rows('select public.restore_transaction($1)', [paid.id])
    expect((await t.rows<{ voided_at: string | null }>('select voided_at from transactions where id = $1', [paid.id]))[0].voided_at).toBeNull()

    await t.as(a.owner)
    const trail = await t.rows<{ action: string }>(`select action from audit_log where table_name = 'transactions' and row_id = $1 order by id`, [paid.id])
    expect(trail.map((r) => r.action)).toEqual(['insert', 'update', 'update'])
  })

  it('a teacher cannot void a payment', async () => {
    const student = await admit(t, a.owner, a.centerId, { admission_fee: 0 })
    await t.as(a.owner)
    const [paid] = await t.rows<{ id: string }>(`select id from public.collect_tuition($1, $2, 1500, 'Cash', '2026-12')`, [a.centerId, student.id])
    await t.as(a.teacher)
    expect(await t.failure('select public.void_transaction($1)', [paid.id])).toMatch(/not_allowed/)
  })
})

describe('Bangladesh dates', () => {
  it('works out the date in Dhaka time, not the server’s UTC', async () => {
    await t.as(a.owner)
    const cases = await t.rows<{ late_evening_utc: string; new_year_utc: string; midday: string }>(`
      select app.local_date('2026-12-08 17:59:00+00')::text as late_evening_utc,
             app.local_date('2026-12-31 18:30:00+00')::text as new_year_utc,
             app.local_date('2026-12-08 06:00:00+00')::text as midday`)
    // 17:59 UTC is 11:59 PM in Dhaka (same day); 18:30 UTC on 31 Dec is already 1 January there.
    expect(cases[0]).toEqual({ late_evening_utc: '2026-12-08', new_year_utc: '2027-01-01', midday: '2026-12-08' })
  })

  it("dates payments and admissions by today's date in Dhaka", async () => {
    const student = await admit(t, a.owner, a.centerId, { admission_fee: 0 })
    await t.as(a.owner)
    const [paid] = await t.rows<{ date: string; today: string }>(
      `select p.date::text as date, app.local_date(now())::text as today from public.collect_tuition($1, $2, 500, 'Cash', '2026-12') p`, [a.centerId, student.id])
    expect(paid.date).toBe(paid.today)
    const [s] = await t.rows<{ admission_date: string }>('select admission_date::text from students where id = $1', [student.id])
    expect(s.admission_date).toBe(paid.today)
  })
})

describe('safe retries after a dropped connection', () => {
  it('the same fee sent twice is recorded once', async () => {
    const student = await admit(t, a.owner, a.centerId, { admission_fee: 0 })
    const requestId = newId()
    await t.as(a.accountant)
    const collect = () => t.rows<{ id: string }>(`select id from public.collect_tuition($1, $2, 1500, 'bKash', '2026-12', 'AB12CD34EF', $3)`, [a.centerId, student.id, requestId])
    const [first] = await collect()
    const [again] = await collect()
    expect(again.id).toBe(first.id)
    expect(await t.rows('select * from transactions')).toHaveLength(1)
  })

  it('the same admission sent twice creates one student', async () => {
    const requestId = newId()
    await t.as(a.owner)
    const send = () => t.rows<{ id: string; reg_id: string }>('select * from public.admit_student($1, $2::jsonb, $3, $4)',
      [a.centerId, '{"name":"Karim","class_name":"Class 8","admission_fee":800}', 'Cash', requestId])
    const [first] = await send()
    const [again] = await send()
    expect(again).toMatchObject({ id: first.id, reg_id: first.reg_id })
    expect(await t.rows('select * from students')).toHaveLength(1)
    expect(await t.rows('select * from transactions')).toHaveLength(1)
  })

  it('the same SMS sent twice is charged once', async () => {
    const student = await admit(t, a.owner, a.centerId)
    await setBilling(a.centerId, { smsBalance: 10 })
    const requestId = newId()
    await t.as(a.owner)
    for (let i = 0; i < 2; i += 1) {
      await t.rows('select public.send_sms($1, $2, $3, $4, $5, $6)', [a.centerId, 'Notice', 'All', 'Hello', [student.id], requestId])
    }
    expect(await smsBalance(a.centerId)).toBe(9)
  })

  it('an expense saved with the app’s own ID cannot be saved twice', async () => {
    const id = newId()
    await t.as(a.accountant)
    const save = `insert into transactions (id, center_id, ref, kind, title, category, method, amount) values ($1, $2, $3, 'expense', 'Tea', 'Other', 'Cash', 50) on conflict (id) do nothing`
    await t.rows(save, [id, a.centerId, 'E-R1'])
    await t.rows(save, [id, a.centerId, 'E-R2'])
    expect(await t.rows('select * from transactions where id = $1', [id])).toHaveLength(1)
  })
})

describe('SMS credits', () => {
  it('charges credits worked out by the database, the same way as the app', async () => {
    const s1 = await admit(t, a.owner, a.centerId)
    const s2 = await admit(t, a.owner, a.centerId)
    const noPhone = await admit(t, a.owner, a.centerId, { guardian_phone1: '' })
    await setBilling(a.centerId, { smsBalance: 100 })

    await t.as(a.accountant)
    // Bangla text: 71 characters is two Unicode parts; two guardians with a phone → 4 credits.
    const [campaign] = await t.rows<{ credits: number; recipients: number }>(
      'select credits, recipients from public.send_sms($1, $2, $3, $4, $5)', [a.centerId, 'Notice', 'All', 'প'.repeat(71), [s1.id, s2.id, noPhone.id]])
    expect(campaign).toEqual({ credits: 4, recipients: 2 })
    expect(await smsBalance(a.centerId)).toBe(96)

    // 160 plain characters is one part each.
    await t.as(a.accountant)
    await t.rows('select public.send_sms($1, $2, $3, $4, $5)', [a.centerId, 'Notice', 'All', 'a'.repeat(160), [s1.id, s2.id]])
    expect(await smsBalance(a.centerId)).toBe(94)
  })

  it('refuses to send without enough credits and takes nothing', async () => {
    const s1 = await admit(t, a.owner, a.centerId)
    await setBilling(a.centerId, { smsBalance: 1 })
    await t.as(a.owner)
    expect(await t.failure('select public.send_sms($1, $2, $3, $4, $5)', [a.centerId, 'Notice', 'All', 'প'.repeat(71), [s1.id]])).toMatch(/insufficient_credits/)
    expect(await smsBalance(a.centerId)).toBe(1)
    await t.as(a.owner)
    expect(await t.rows('select * from sms_campaigns')).toEqual([])
  })

  it("won't message another center's students", async () => {
    const theirs = await admit(t, b.owner, b.centerId)
    await setBilling(a.centerId, { smsBalance: 50 })
    await t.as(a.owner)
    expect(await t.failure('select public.send_sms($1, $2, $3, $4, $5)', [a.centerId, 'Notice', 'All', 'Hello', [theirs.id]])).toMatch(/no_recipients/)
    expect(await smsBalance(a.centerId)).toBe(50)
  })
})

describe('student photos and recordings', () => {
  const upload = (bucket: string, path: string) => t.rows('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, path])
  const uploadFails = (bucket: string, path: string) => t.failure('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, path])

  it("files are visible only inside their own center", async () => {
    await t.as(a.owner)
    await upload('student-photos', `${a.centerId}/rahim.jpg`)
    await t.as(a.teacher)
    expect(await t.rows('select name from storage.objects')).toEqual([{ name: `${a.centerId}/rahim.jpg` }])
    await t.as(b.owner)
    expect(await t.rows('select name from storage.objects')).toEqual([])
    expect(await uploadFails('student-photos', `${a.centerId}/fake.jpg`)).toMatch(/row-level security/)
    await t.rows(`delete from storage.objects where name = $1`, [`${a.centerId}/rahim.jpg`])
    await t.as(a.owner)
    expect(await t.rows('select name from storage.objects')).toHaveLength(1)
  })

  it('photos are added by money roles, recordings by teaching roles', async () => {
    await t.as(a.teacher)
    expect(await uploadFails('student-photos', `${a.centerId}/x.jpg`)).toMatch(/row-level security/)
    await upload('recordings', `${a.centerId}/physics-1.mp4`)
    await t.as(a.accountant)
    await upload('student-photos', `${a.centerId}/y.jpg`)
    expect(await uploadFails('recordings', `${a.centerId}/z.mp4`)).toMatch(/row-level security/)
  })

  it('rejects files outside a center folder and uploads after the plan expires', async () => {
    await t.as(a.owner)
    expect(await uploadFails('student-photos', 'loose.jpg')).toMatch(/row-level security/)
    expect(await uploadFails('student-photos', 'not-a-center/x.jpg')).toMatch(/row-level security/)
    await setBilling(a.centerId, { paidUntilDaysFromToday: -8 })
    await t.as(a.owner)
    expect(await uploadFails('student-photos', `${a.centerId}/late.jpg`)).toMatch(/row-level security/)
  })
})

describe('nothing is left open by accident', () => {
  it('every table has row-level security, and signed-out visitors reach no table or function', async () => {
    await t.asAdmin()
    expect(await t.rows(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)).toEqual([])
    expect(await t.rows(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'v', 'm')
        and has_table_privilege('anon', c.oid, 'select, insert, update, delete')`)).toEqual([])
    expect(await t.rows(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'app') and has_function_privilege('anon', p.oid, 'execute')`)).toEqual([])
    expect((await t.rows<{ ok: boolean }>(`select has_schema_privilege('anon', 'app', 'usage') as ok`))[0].ok).toBe(false)
  })

  it('a table or function added later starts closed, even though Supabase opens new ones by default', async () => {
    await t.asAdmin()
    await t.rows('create table public.added_later (id int)')
    await t.rows('create function public.added_later_fn() returns int language sql as $$ select 1 $$')
    const [access] = await t.rows(`select
      has_table_privilege('anon', 'public.added_later', 'select') as anon_table,
      has_table_privilege('authenticated', 'public.added_later', 'select') as signed_in_table,
      has_function_privilege('anon', 'public.added_later_fn()', 'execute') as anon_fn`)
    await t.rows('drop function public.added_later_fn()')
    await t.rows('drop table public.added_later')
    expect(access).toEqual({ anon_table: false, signed_in_table: false, anon_fn: false })
  })
})

describe('input limits', () => {
  it('refuses oversized text', async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(a.accountant)
    expect(await t.failure('update students set school = $1 where id = $2', ['x'.repeat(10_000), student.id])).toMatch(/check constraint/)
    expect(await t.failure('update students set subjects = $1 where id = $2', [Array.from({ length: 50 }, (_, i) => `S${i}`), student.id])).toMatch(/check constraint/)
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [a.centerId, JSON.stringify({ name: 'Long Address', class_name: 'Class 9', present_address: 'x'.repeat(5000) })])).toMatch(/check constraint/)
    await t.as(a.teacher)
    expect(await t.failure(`insert into notices (center_id, title, body, audience) values ($1, 'x', 'y', $2)`, [a.centerId, 'x'.repeat(1000)])).toMatch(/check constraint/)
  })

  it('limits invitations to 20 a day per center', async () => {
    await t.as(a.owner)
    // Two were sent when the test center was set up.
    for (let i = 0; i < 18; i += 1) await t.rows(`select public.invite_staff($1, $2, 'teacher')`, [a.centerId, `bulk${i}@example.test`])
    expect(await t.failure(`select public.invite_staff($1, 'one-more@example.test', 'teacher')`, [a.centerId])).toMatch(/too_many_invitations/)
  })

  it('the storage server only accepts the right file types and sizes', async () => {
    await t.asAdmin()
    expect(await t.rows('select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id')).toEqual([
      { id: 'recordings', public: false, file_size_limit: 1024 * 1024 * 1024, allowed_mime_types: ['video/mp4', 'video/webm', 'video/quicktime'] },
      { id: 'student-photos', public: false, file_size_limit: 2 * 1024 * 1024, allowed_mime_types: ['image/jpeg', 'image/png'] },
    ])
  })
})

describe('audit trail', () => {
  it('records changed exam marks, with the old and new mark and who changed them', async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(a.teacher)
    const [exam] = await t.rows<{ id: string }>(
      `insert into exams (center_id, name, class_name, subject, date, total_marks, pass_marks) values ($1, 'Weekly', 'Class 9', 'Math', app.today(), 50, 17) returning id`, [a.centerId])
    await t.rows('insert into exam_results (center_id, exam_id, student_id, marks) values ($1, $2, $3, 20)', [a.centerId, exam.id, student.id])
    await t.rows('update exam_results set marks = 45 where exam_id = $1', [exam.id])
    await t.as(a.owner)
    const trail = await t.rows<{ action: string; actor: string; old_marks: number | null; new_marks: number }>(
      `select action, actor, (old_row ->> 'marks')::int as old_marks, (new_row ->> 'marks')::int as new_marks
       from audit_log where table_name = 'exam_results' and center_id = $1 order by id`, [a.centerId])
    expect(trail).toEqual([
      { action: 'insert', actor: a.teacher.id, old_marks: null, new_marks: 20 },
      { action: 'update', actor: a.teacher.id, old_marks: 20, new_marks: 45 },
    ])
  })

  it('records center settings changes, but not every admission or SMS counter tick', async () => {
    await admit(t, a.owner, a.centerId)
    await t.as(a.owner)
    await t.rows(`update centers set name = 'Alpha Coaching Center' where id = $1`, [a.centerId])
    const rows = await t.rows<{ old_name: string; new_name: string }>(
      `select old_row ->> 'name' as old_name, new_row ->> 'name' as new_name from audit_log where table_name = 'centers' and center_id = $1`, [a.centerId])
    expect(rows).toEqual([{ old_name: 'Alpha Coaching', new_name: 'Alpha Coaching Center' }])
  })

  it('records invitations without their secret token', async () => {
    await t.as(a.owner)
    const rows = await t.rows<{ action: string; has_token: boolean; email: string }>(
      `select action, (coalesce(new_row, old_row) ? 'token') as has_token, coalesce(new_row, old_row) ->> 'email' as email
       from audit_log where table_name = 'invitations' and center_id = $1 order by id`, [a.centerId])
    // Setting up the center invited an accountant and a teacher, who then accepted.
    expect(rows.map((r) => r.action)).toEqual(['insert', 'update', 'insert', 'update'])
    expect(rows.every((r) => !r.has_token)).toBe(true)
    expect(rows[0].email).toBe(a.accountant.email)
  })
})
