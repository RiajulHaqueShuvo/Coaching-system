import { expect, test } from '@playwright/test'

// Runs in the "phone" project (Pixel 7 size, touch). Most center owners run the app from a phone.

test('phone: menu opens, pages fit the screen and fees can be collected', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('link', { name: 'Fee', exact: true }).click()
  await expect(page.locator('main h1')).toBeVisible()

  for (const path of ['/', '/students', '/fee', '/attendance', '/income', '/sms']) {
    await page.goto(path)
    await expect(page.locator('main h1')).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `${path} must not scroll sideways`).toBeLessThanOrEqual(1)
  }

  await page.goto('/fee')
  await page.getByRole('button', { name: 'Collect' }).first().tap()
  await page.getByRole('dialog').getByText('Cash', { exact: true }).tap()
  await page.getByRole('dialog').getByRole('button', { name: /^Record/ }).tap()
  await expect(page.locator('[role=status]').filter({ hasText: 'Payment recorded' })).toBeVisible()
})
