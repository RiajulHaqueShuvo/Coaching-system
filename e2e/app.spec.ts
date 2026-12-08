import { expect, test } from './fixtures'
import { db } from './helpers'

test('Bangla mode translates the interface and uses Bangla digits', async ({ page }) => {
  test.setTimeout(120_000) // visits all 15 pages
  await page.goto('/')
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'বাংলা' }).click()
  await expect(page.getByRole('heading', { name: 'আপনার কোচিং সেন্টারের আজকের অবস্থা' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn')
  // Money on the dashboard is written with Bangla digits.
  await expect(page.locator('main').getByText(/৳[০-৯]/).first()).toBeVisible()

  // Every page renders (the shared fixture then checks nothing shown lacks Bangla).
  for (const path of ['/admission', '/students', '/fee', '/exams', '/attendance', '/income', '/expense', '/sms', '/sms-buy', '/notice', '/live-class', '/live-record', '/subscription', '/settings']) {
    await page.goto(path)
    await expect(page.locator('main h1')).toBeVisible()
  }
})

test('amounts typed with a Bangla keyboard are saved as numbers', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('edupilot.lang', 'bn'))
  await page.goto('/fee')
  const before = await db(page)
  await page.locator('tbody tr').getByRole('button', { name: 'আদায়' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('ক্যাশ', { exact: true }).click()
  const amount = dialog.getByRole('textbox', { name: 'পরিমাণ' })
  await amount.fill('')
  await amount.pressSequentially('৫০০')
  await expect(amount).toHaveValue('500')
  await dialog.getByRole('button', { name: /রেকর্ড করুন/ }).click()
  await expect(page.locator('[role=status]').filter({ hasText: 'পেমেন্ট রেকর্ড হয়েছে' })).toBeVisible()

  const after = await db(page)
  const added = after.transactions.filter((t) => !before.transactions.some((b) => b.id === t.id))
  expect(added).toHaveLength(1)
  expect(added[0]).toMatchObject({ amount: 500, method: 'Cash' })
})

test('a crashing page shows the recovery screen and the rest of the app keeps working', async ({ page }) => {
  await page.goto('/__crash')
  await expect(page.getByRole('alert').getByRole('heading', { name: 'Something went wrong' })).toBeVisible()
  await expect(page.getByText('Your data is safe')).toBeVisible()
  await page.getByRole('link', { name: 'Student Management' }).click()
  await expect(page.locator('main h1')).toHaveText('Student Management')
})

test("the site is served with the live security headers, and printing still works under them", async ({ page }) => {
  const response = await page.goto('/income')
  const headers = response!.headers()
  expect(headers['content-security-policy']).toContain("script-src 'self'")
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['x-frame-options']).toBe('DENY')
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['strict-transport-security']).toContain('max-age=')

  // Printing builds the receipt in a hidden frame, with its own fonts and styles: the policy must allow it.
  // The app removes its hidden print frame a second after printing; keep it so the test can read it.
  await page.evaluate(() => {
    const remove = Element.prototype.remove
    Element.prototype.remove = function (this: Element) { if (!(this instanceof HTMLIFrameElement)) remove.call(this) }
  })
  await page.getByRole('button', { name: 'Print receipt' }).first().click()
  const receipt = page.frameLocator('iframe').first()
  await expect(receipt.locator('body')).toContainText('Money Receipt')
  await expect(receipt.locator('body')).toContainText('Received by')
  // The shared fixture then fails the test if the policy blocked anything along the way.
})
