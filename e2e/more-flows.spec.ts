import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { db, thisMonth, toast } from './helpers'

const nextMonth = () => {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** A student with nothing paid this month, and their row on the Fee page. */
async function unpaidStudent(page: Page) {
  const data = await db(page)
  const month = thisMonth()
  const student = data.students.find((s) => s.active && s.monthlyFee > 0
    && !data.transactions.some((t) => t.studentId === s.id && t.forMonth && t.forMonth >= month.slice(0, 4)))
  expect(student, 'demo data has a student with no payments this year').toBeTruthy()
  return { student: student!, row: page.locator('tbody tr').filter({ hasText: student!.id }) }
}

async function collect(page: Page, row: ReturnType<Page['locator']>, amount: number) {
  await row.getByRole('button', { name: 'Collect' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Cash', { exact: true }).click()
  const input = dialog.getByRole('textbox', { name: 'Amount' })
  await input.fill(String(amount))
  await dialog.getByRole('button', { name: /^Record/ }).click()
  await expect(toast(page, 'Payment recorded').last()).toBeVisible()
  await expect(dialog).toBeHidden()
}

test('a partial payment leaves the rest due, and a second payment clears it', async ({ page }) => {
  await page.goto('/fee')
  const { student, row } = await unpaidStudent(page)
  const half = Math.floor(student.monthlyFee / 2)

  await collect(page, row, half)
  await expect(row.getByText('Partial', { exact: true })).toBeVisible()

  await collect(page, row, student.monthlyFee - half)
  await expect(row.getByText('Paid', { exact: true })).toBeVisible()

  const payments = (await db(page)).transactions.filter((t) => t.studentId === student.id && t.forMonth === thisMonth())
  expect(payments.map((t) => t.amount).sort((a, b) => a - b)).toEqual([half, student.monthlyFee - half].sort((a, b) => a - b))
})

test('paying two months at once marks next month as paid (advance)', async ({ page }) => {
  await page.goto('/fee')
  const { student, row } = await unpaidStudent(page)

  await row.getByRole('button', { name: 'Collect' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Cash', { exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Amount' }).fill(String(student.monthlyFee * 2))
  await expect(dialog.getByText('The extra is recorded as an advance')).toBeVisible()
  await dialog.getByRole('button', { name: /^Record/ }).click()
  await expect(toast(page, 'Payment recorded')).toBeVisible()

  // One payment, for this month, for the full amount received.
  const payments = (await db(page)).transactions.filter((t) => t.studentId === student.id && t.forMonth === thisMonth())
  expect(payments).toHaveLength(1)
  expect(payments[0].amount).toBe(student.monthlyFee * 2)

  await page.getByRole('combobox', { name: 'Month' }).selectOption(nextMonth())
  await expect(page.locator('tbody tr').filter({ hasText: student.id }).getByText('Paid', { exact: true })).toBeVisible()
})

test('editing a student changes their details without adding or charging anything', async ({ page }) => {
  await page.goto('/students')
  const before = await db(page)
  const target = before.students[0]

  await page.getByRole('button', { name: `Edit ${target.name}` }).first().click()
  await expect(page).toHaveURL(new RegExp(`edit=${target.id}`))
  await expect(page.locator('#studentName')).toHaveValue(target.name)
  await page.locator('#monthlyFee').fill('3333')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(toast(page, 'Student updated')).toBeVisible()

  const after = await db(page)
  expect(after.students).toHaveLength(before.students.length)
  expect(after.transactions).toHaveLength(before.transactions.length)
  const updated = after.students.find((s) => s.id === target.id)!
  expect(updated.monthlyFee).toBe(3333)
  expect(updated.name).toBe(target.name)
})

test('exam marks: out-of-range marks are blocked, valid marks are saved', async ({ page }) => {
  await page.goto('/exams')
  const before = await db(page)
  await page.getByRole('button', { name: 'Enter marks' }).first().click()
  const dialog = page.getByRole('dialog')
  const examName = (await dialog.getByRole('heading').first().innerText()).replace(/^Marks — /, '')
  const target = before.exams.find((e) => e.name === examName)!
  expect(target, `exam "${examName}" exists`).toBeTruthy()

  const inputs = dialog.getByRole('spinbutton')
  await inputs.nth(0).fill(String(target.totalMarks + 1))
  const save = dialog.getByRole('button', { name: 'Save marks' })
  await expect(save).toBeDisabled()

  await inputs.nth(0).fill(String(target.passMarks))
  await inputs.nth(1).fill(String(Math.max(0, target.passMarks - 1)))
  await expect(dialog.getByText('Pass', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Fail', { exact: true })).toBeVisible()
  await save.click()
  await expect(toast(page, 'Marks saved')).toBeVisible()

  const saved = Object.values((await db(page)).results[target.id] ?? {})
  expect(saved.sort((a, b) => a - b)).toEqual([Math.max(0, target.passMarks - 1), target.passMarks])
})

test('publishing a notice with SMS charges one credit per guardian in that class', async ({ page }) => {
  await page.goto('/notice')
  const before = await db(page)
  const classTen = before.students.filter((s) => s.active && s.className === 'Class 10').length

  await page.getByRole('button', { name: 'New notice' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#n-title').fill('Class 10 test on Sunday')
  await dialog.locator('#n-body').fill('Bring your calculator.')
  await dialog.locator('#n-aud').selectOption('Class 10')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Publish' }).click()
  await expect(toast(page, 'Notice published')).toBeVisible()

  const after = await db(page)
  expect(after.notices).toHaveLength(before.notices.length + 1)
  expect(after.notices.some((n) => n.title === 'Class 10 test on Sunday' && n.audience === 'Class 10')).toBe(true)
  const campaign = after.smsCampaigns[0]
  expect(campaign).toMatchObject({ title: 'Notice: Class 10 test on Sunday', audience: 'Class 10', recipients: classTen })
  expect(before.smsBalance - after.smsBalance).toBe(campaign.credits)
  expect(campaign.credits).toBe(classTen) // a short English title fits in one SMS
})

test('Bangla mode shows saved SMS history and templates in Bangla', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('edupilot.lang', 'bn'))
  await page.goto('/sms')
  await expect(page.getByText('ফি রিমাইন্ডার').first()).toBeVisible()
  await expect(page.getByText('ফি বকেয়া শিক্ষার্থী').first()).toBeVisible()
  // The Fee reminder template opens in Bangla for a Bangla-mode admin.
  await expect(page.getByRole('textbox').first()).toHaveValue(/প্রিয় অভিভাবক/)
})
