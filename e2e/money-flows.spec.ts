import { expect, test } from '@playwright/test'
import { db, thisMonth, todayISO, toast } from './helpers'

// Each test gets a fresh browser profile, so it starts from the same demo data.

test('admission saves the student and books the admission fee to Income', async ({ page }) => {
  await page.goto('/admission')

  await page.locator('#className').selectOption('Class 9')
  await page.locator('#subjects').click()
  await page.getByRole('option', { name: 'Physics' }).click()
  await page.getByRole('option', { name: 'Chemistry' }).click()
  await page.keyboard.press('Escape')
  await page.locator('#classTime').selectOption({ index: 1 })

  await page.locator('#studentName').fill('E2E Rahim Uddin')
  await page.locator('#school').fill('Test High School')
  await page.locator('#dateOfBirth').fill('2011-05-10')
  await page.getByLabel('Male', { exact: true }).check()
  await page.locator('#religion').selectOption('Islam')
  await page.locator('#phone').fill('01712345678')
  await page.getByLabel('Same as phone number').check()
  await page.locator('#presentAddress').fill('House 1, Road 2, Dhanmondi, Dhaka')
  await page.getByLabel('Same as present address').check()

  await page.locator('#guardianName').fill('Karim Uddin')
  await page.locator('#guardianPhone1').fill('01812345678')

  await page.locator('#admissionFee').fill('1500')
  await page.locator('#monthlyFee').fill('2500')
  await page.locator('#course').selectOption({ index: 1 })
  await page.locator('#courseClass').selectOption({ index: 1 })
  await page.locator('#paymentMethod').selectOption('Cash')

  const before = await db(page)
  await page.getByRole('button', { name: 'Save Admission' }).click()
  await expect(toast(page, 'Admission saved')).toBeVisible()

  const after = await db(page)
  const student = after.students.find((s) => s.name === 'E2E Rahim Uddin')
  expect(student, 'student is saved').toBeTruthy()
  expect(after.students).toHaveLength(before.students.length + 1)
  expect(student!.monthlyFee).toBe(2500)
  expect(student!.phone.replace(/\D/g, '')).toBe('01712345678')

  const fee = after.transactions.filter((t) => t.studentId === student!.id)
  expect(fee).toHaveLength(1)
  expect(fee[0]).toMatchObject({ kind: 'income', category: 'Admission fee', amount: 1500, method: 'Cash' })
})

test('admission blocks saving until required fields are valid', async ({ page }) => {
  await page.goto('/admission')
  const before = await db(page)
  await page.getByRole('button', { name: 'Save Admission' }).click()
  await expect(toast(page, 'Please fix the highlighted fields')).toBeVisible()
  await expect(page.getByText('This field is required').first()).toBeVisible()
  expect((await db(page)).students).toHaveLength(before.students.length)
})

test('fee collection records the exact amount once and marks the month paid', async ({ page }) => {
  await page.goto('/fee')
  const month = thisMonth()
  const before = await db(page)

  const row = page.locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Collect' }) }).first()
  const studentId = (await row.locator('.cell-primary p.text-xs').innerText()).trim()
  const student = before.students.find((s) => s.id === studentId)!
  const paidBefore = before.transactions
    .filter((t) => t.studentId === studentId && t.forMonth === month)
    .reduce((sum, t) => sum + t.amount, 0)
  const due = student.monthlyFee - paidBefore

  await row.getByRole('button', { name: 'Collect' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('#amount, input[inputmode=numeric]').first()).toHaveValue(due.toLocaleString('en-IN'))

  // bKash needs a valid TrxID before the button unlocks.
  await dialog.getByText('bKash', { exact: true }).click()
  const record = dialog.getByRole('button', { name: /^Record/ })
  await expect(record).toBeDisabled()
  await dialog.locator('#txn').fill('9KF27XQ1ML')
  await expect(record).toBeEnabled()
  await record.click()
  await expect(toast(page, 'Payment recorded')).toBeVisible()

  const after = await db(page)
  const added = after.transactions.filter((t) => !before.transactions.some((b) => b.id === t.id))
  expect(added).toHaveLength(1)
  expect(added[0]).toMatchObject({ kind: 'income', studentId, forMonth: month, amount: due, method: 'bKash', txnId: '9KF27XQ1ML' })
  await expect(page.locator('tbody tr').filter({ hasText: studentId }).getByText('Paid', { exact: true })).toBeVisible()
})

test('SMS to fee-due guardians deducts exactly recipients × parts credits', async ({ page }) => {
  await page.goto('/sms')
  const before = await db(page)
  const send = page.getByRole('button', { name: /^Send to \d+/ })
  const recipients = Number((await send.innerText()).match(/\d+/)![0])
  expect(recipients).toBeGreaterThan(0)

  await send.click()
  await expect(toast(page, 'SMS sent')).toBeVisible()

  const after = await db(page)
  const campaign = after.smsCampaigns[0]
  expect(after.smsCampaigns).toHaveLength(before.smsCampaigns.length + 1)
  expect(campaign.recipients).toBe(recipients)
  expect(before.smsBalance - after.smsBalance).toBe(campaign.credits)
  expect(campaign.credits % recipients).toBe(0)
})

test('attendance saves marks and texts guardians of absent students', async ({ page }) => {
  await page.goto('/attendance')
  const before = await db(page)

  await page.getByRole('button', { name: 'Mark all present' }).click()
  const groups = page.getByRole('radiogroup', { name: /^Attendance for / })
  await groups.nth(0).getByRole('radio', { name: 'Absent' }).click()
  await groups.nth(1).getByRole('radio', { name: 'Late' }).click()
  await page.getByLabel(/Send SMS to guardians of absent students/).check()
  await page.getByRole('button', { name: 'Save attendance' }).click()
  await expect(toast(page, 'Attendance saved')).toBeVisible()

  const after = await db(page)
  // Registers are stored per class: "YYYY-MM-DD|Class".
  const todayKeys = Object.keys(after.attendance).filter((k) => k.startsWith(`${todayISO()}|`))
  expect(todayKeys.length, 'today’s register is saved').toBeGreaterThan(0)
  const marks = todayKeys.flatMap((k) => Object.values(after.attendance[k]))
  expect(marks.filter((m) => m === 'absent')).toHaveLength(1)
  expect(marks.filter((m) => m === 'late')).toHaveLength(1)
  expect(before.smsBalance - after.smsBalance).toBe(1)
})

test('undo brings back a deleted student and a deleted payment', async ({ page }) => {
  await page.goto('/students')
  const before = await db(page)
  const target = before.students[0]

  await page.getByRole('button', { name: `Delete ${target.name}` }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect.poll(async () => (await db(page)).students.some((s) => s.id === target.id)).toBe(false)
  await toast(page, 'Student deleted').getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await db(page)).students.some((s) => s.id === target.id)).toBe(true)

  await page.goto('/income')
  const income = await db(page)
  await page.getByRole('button', { name: 'Delete entry' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect.poll(async () => (await db(page)).transactions.length).toBe(income.transactions.length - 1)
  await toast(page, 'Entry deleted').getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await db(page)).transactions.length).toBe(income.transactions.length)
  const totalAfter = (await db(page)).transactions.reduce((s, t) => s + t.amount, 0)
  expect(totalAfter).toBe(income.transactions.reduce((s, t) => s + t.amount, 0))
})
