// @vitest-environment node
/**
 * Proves the database rules: centers can't see each other, roles get only what they should,
 * and money changes follow the rules even if someone bypasses the app and calls the API directly.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { admit, centerWithStaff, freshDatabase, type TestDb } from './harness'

let t: TestDb
let a: Awaited<ReturnType<typeof centerWithStaff>>
let b: Awaited<ReturnType<typeof centerWithStaff>>

beforeAll(async () => {
  t = await freshDatabase()
  a = await centerWithStaff(t, 'Alpha Coaching')
  b = await centerWithStaff(t, 'Beta Academy')
}, 60_000)

describe('each center sees only its own data', () => {
  it('lists only the centers a user belongs to', async () => {
    await t.as(a.owner)
    expect((await t.rows<{ name: string }>('select name from centers')).map((c) => c.name)).toEqual(['Alpha Coaching'])
    await t.as(b.teacher)
    expect((await t.rows<{ name: string }>('select name from centers')).map((c) => c.name)).toEqual(['Beta Academy'])
  })

  it("hides another center's students and money, even when asked for by ID", async () => {
    const student = await admit(t, a.owner, a.centerId, { name: 'Alpha Student' })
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
    expect(await t.failure(`select public.collect_tuition($1, gen_random_uuid(), 500, 'Cash', '2026-12')`, [a.centerId])).toMatch(/not_allowed/)
    expect(await t.failure(`insert into transactions (center_id, ref, kind, title, category, method, amount) values ($1, 'X-1', 'expense', 'Tea', 'Other', 'Cash', 50)`, [a.centerId])).toMatch(/row-level security/)
  })

  it('teachers take attendance, set exams and enter marks; they read students but cannot admit them', async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(a.teacher)
    expect(await t.rows('select id from students where id = $1', [student.id])).toHaveLength(1)
    await t.rows(`insert into attendance (center_id, date, student_id, mark) values ($1, current_date, $2, 'present')`, [a.centerId, student.id])
    const [exam] = await t.rows<{ id: string }>(
      `insert into exams (center_id, name, class_name, subject, date, total_marks, pass_marks) values ($1, 'Weekly', 'Class 9', 'Math', current_date, 50, 17) returning id`, [a.centerId])
    await t.rows('insert into exam_results (center_id, exam_id, student_id, marks) values ($1, $2, $3, 44)', [a.centerId, exam.id, student.id])
    expect(await t.failure('insert into exam_results (center_id, exam_id, student_id, marks) values ($1, $2, $3, 51) on conflict (exam_id, student_id) do update set marks = excluded.marks', [a.centerId, exam.id, student.id])).toMatch(/invalid_marks/)
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [a.centerId, '{"name":"New One","class_name":"Class 9"}'])).toMatch(/not_allowed/)
  })

  it('accountants handle money but not exams', async () => {
    const student = await admit(t, a.accountant, a.centerId)
    await t.as(a.accountant)
    await t.rows(`select public.collect_tuition($1, $2, 1500, 'Cash', '2026-12')`, [a.centerId, student.id])
    expect(await t.failure(`insert into exams (center_id, name, class_name, subject, date, total_marks, pass_marks) values ($1, 'X', 'Class 9', 'Math', current_date, 50, 17)`, [a.centerId])).toMatch(/row-level security/)
  })

  it('only the owner manages staff', async () => {
    await t.as(a.accountant)
    expect(await t.failure(`select public.invite_staff($1, 'x@example.test', 'admin')`, [a.centerId])).toMatch(/not_allowed/)
    expect(await t.failure(`select public.set_staff_role($1, $2, 'admin')`, [a.centerId, a.teacher.id])).toMatch(/not_allowed/)
    // Nobody can give themselves a higher role by editing the staff table.
    expect(await t.failure(`update memberships set role = 'owner' where user_id = $1`, [a.accountant.id])).toMatch(/permission denied/)

    await t.as(a.owner)
    expect(await t.failure(`select public.invite_staff($1, 'x@example.test', 'owner')`, [a.centerId])).toMatch(/not_allowed|invalid input/)
  })

  it('an invitation works once, only for the invited email', async () => {
    await t.as(a.owner)
    const [{ token }] = await t.rows<{ token: string }>(`select public.invite_staff($1, 'someone@example.test', 'teacher') as token`, [a.centerId])
    const stranger = await t.createUser()
    await t.as(stranger)
    expect(await t.failure('select public.accept_invitation($1, $2)', [token, 'Stranger'])).toMatch(/invitation_wrong_email/)
    expect(await t.failure('select public.accept_invitation($1, $2)', ['not-a-token', 'Stranger'])).toMatch(/invitation_invalid/)
  })

  it('nobody in the app can change the plan or add SMS credits', async () => {
    await t.as(a.owner)
    expect(await t.failure(`update centers set plan = 'premium' where id = $1`, [a.centerId])).toMatch(/permission denied/)
    expect(await t.failure(`update centers set sms_balance = 99999 where id = $1`, [a.centerId])).toMatch(/permission denied/)
    await t.rows(`update centers set branch = 'Mirpur' where id = $1`, [a.centerId])
    expect((await t.rows<{ branch: string }>('select branch from centers where id = $1', [a.centerId]))[0].branch).toBe('Mirpur')
  })
})

describe('money rules', () => {
  it('admission saves the student and the admission fee together, with the next registration ID', async () => {
    const c = await centerWithStaff(t, 'Gamma Coaching')
    const first = await admit(t, c.owner, c.centerId, { admission_fee: 1200 })
    const second = await admit(t, c.owner, c.centerId, { admission_fee: 0 })
    expect(first.reg_id).toMatch(/^REG-\d{4}-0001$/)
    expect(second.reg_id).toMatch(/^REG-\d{4}-0002$/)

    await t.as(c.owner)
    const money = await t.rows<{ amount: number; category: string; student_id: string }>('select amount, category, student_id from transactions')
    expect(money).toEqual([{ amount: 1200, category: 'Admission fee', student_id: first.id }])
  })

  it('a failed admission leaves nothing behind', async () => {
    const c = await centerWithStaff(t, 'Delta Coaching')
    await t.as(c.owner)
    // A bad phone number fails the student check after the counter moved: all of it rolls back.
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [c.centerId, '{"name":"Bad Phone","class_name":"Class 9","phone":"12345","admission_fee":500}'])).toMatch(/check constraint/)
    expect(await t.rows('select * from students')).toEqual([])
    expect(await t.rows('select * from transactions')).toEqual([])
    expect((await t.rows<{ reg_counter: number }>('select reg_counter from centers'))[0].reg_counter).toBe(0)
  })

  it('bKash and Nagad payments need a valid TrxID, used once', async () => {
    const student = await admit(t, a.owner, a.centerId)
    await t.as(a.accountant)
    expect(await t.failure(`select public.collect_tuition($1, $2, 1500, 'bKash', '2026-12')`, [a.centerId, student.id])).toMatch(/invalid_txn_id/)
    expect(await t.failure(`select public.collect_tuition($1, $2, 1500, 'Nagad', '2026-12', 'short')`, [a.centerId, student.id])).toMatch(/invalid_txn_id/)
    await t.rows(`select public.collect_tuition($1, $2, 1500, 'bKash', '2026-12', ' 9ab3kx7q2m ')`, [a.centerId, student.id])
    expect(await t.failure(`select public.collect_tuition($1, $2, 1500, 'bKash', '2026-11', '9AB3KX7Q2M')`, [a.centerId, student.id])).toMatch(/duplicate_txn_id/)
    // Another center can receive a payment with the same ID string; uniqueness is per center.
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

describe('SMS credits', () => {
  async function giveCredits(centerId: string, credits: number) {
    await t.asAdmin()
    await t.rows('update centers set sms_balance = $1 where id = $2', [credits, centerId])
  }
  const balance = async (centerId: string) => {
    await t.asAdmin()
    return (await t.rows<{ sms_balance: number }>('select sms_balance from centers where id = $1', [centerId]))[0].sms_balance
  }

  it('charges credits worked out by the database, the same way as the app', async () => {
    const c = await centerWithStaff(t, 'Epsilon Coaching')
    const s1 = await admit(t, c.owner, c.centerId)
    const s2 = await admit(t, c.owner, c.centerId)
    const noPhone = await admit(t, c.owner, c.centerId, { guardian_phone1: '' })
    await giveCredits(c.centerId, 100)

    await t.as(c.accountant)
    // Bangla text: 71 characters is two Unicode parts; two guardians with a phone → 4 credits.
    const bangla = 'প'.repeat(71)
    const [campaign] = await t.rows<{ credits: number; recipients: number }>(
      'select credits, recipients from public.send_sms($1, $2, $3, $4, $5)', [c.centerId, 'Notice', 'All', bangla, [s1.id, s2.id, noPhone.id]])
    expect(campaign).toEqual({ credits: 4, recipients: 2 })
    expect(await balance(c.centerId)).toBe(96)

    // 160 plain characters is one part each.
    await t.as(c.accountant)
    await t.rows('select public.send_sms($1, $2, $3, $4, $5)', [c.centerId, 'Notice', 'All', 'a'.repeat(160), [s1.id, s2.id]])
    expect(await balance(c.centerId)).toBe(94)
  })

  it("refuses to send without enough credits and takes nothing", async () => {
    const c = await centerWithStaff(t, 'Zeta Coaching')
    const s1 = await admit(t, c.owner, c.centerId)
    await giveCredits(c.centerId, 1)
    await t.as(c.owner)
    expect(await t.failure('select public.send_sms($1, $2, $3, $4, $5)', [c.centerId, 'Notice', 'All', 'প'.repeat(71), [s1.id]])).toMatch(/insufficient_credits/)
    expect(await balance(c.centerId)).toBe(1)
    await t.as(c.owner)
    expect(await t.rows('select * from sms_campaigns')).toEqual([])
  })

  it("won't message another center's students", async () => {
    const theirs = await admit(t, b.owner, b.centerId)
    await giveCredits(a.centerId, 50)
    await t.as(a.owner)
    expect(await t.failure('select public.send_sms($1, $2, $3, $4, $5)', [a.centerId, 'Notice', 'All', 'Hello', [theirs.id]])).toMatch(/no_recipients/)
    expect(await balance(a.centerId)).toBe(50)
  })
})

describe('plan limits', () => {
  it('stops admissions at the plan limit', async () => {
    const c = await centerWithStaff(t, 'Eta Coaching')
    // Fill the Basic plan (200 active students) directly, then try one more through the app.
    await t.asAdmin()
    await t.rows(`insert into students (center_id, reg_id, name, class_name) select $1, 'BULK-' || g, 'Student ' || g, 'Class 9' from generate_series(1, 200) g`, [c.centerId])
    await t.as(c.owner)
    expect(await t.failure('select public.admit_student($1, $2::jsonb)', [c.centerId, '{"name":"One Too Many","class_name":"Class 9"}'])).toMatch(/plan_limit/)
  })
})
