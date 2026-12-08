import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { FakeSupabase } from './fakeSupabase'

/**
 * Accounts and roles, against a build connected to a (simulated) Supabase project.
 * Runs in the "cloud" project on its own build; see playwright.config.ts.
 */

const PASSWORD = 'correct-horse-7'

async function start(page: Page) {
  const fake = new FakeSupabase()
  await fake.install(page)
  return fake
}

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.locator('#login-email').fill(email)
  await page.locator('#login-password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Main navigation' })

test('signed-out visitors are sent to sign in, and come back where they were going', async ({ page }) => {
  const fake = await start(page)
  fake.addUser({ email: 'owner@example.test', password: PASSWORD, name: 'Rahim Uddin', center: 'Alpha Coaching', role: 'owner' })

  await page.goto('/fee')
  await expect(page).toHaveURL(/\/login\?next=%2Ffee$/)

  await signIn(page, 'owner@example.test', 'wrong-password')
  await expect(page.getByRole('alert')).toHaveText('Wrong email or password.')

  await signIn(page, 'owner@example.test')
  await expect(page).toHaveURL(/\/fee$/)
  await expect(page.getByRole('button', { name: 'Account menu' })).toContainText('Rahim Uddin')
  await page.getByRole('button', { name: 'Account menu' }).click()
  await expect(page.getByRole('menu')).toContainText('Alpha Coaching')

  // Signing out ends the session: the app is closed again.
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/')
  await expect(page).toHaveURL(/\/login/)
})

test('a new owner signs up, confirms their email and sets up their center', async ({ page }) => {
  test.slow() // the whole first-day journey
  const fake = await start(page)
  await page.goto('/signup')
  await page.getByRole('button', { name: 'Create account and center' }).click()
  await expect(page.getByText('Enter your name.')).toBeVisible()

  await page.getByLabel('Your name').fill('Karim Ahmed')
  await page.getByLabel('Coaching center name').fill('Bornoayan Coaching')
  await page.getByLabel('Email').fill('karim@example.test')
  await page.locator('#su-password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account and center' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await expect(page.getByText('karim@example.test')).toBeVisible()

  // Before confirming, sign-in explains what to do.
  await page.goto('/login')
  await signIn(page, 'karim@example.test')
  await expect(page.getByRole('alert')).toContainText('confirm your email')

  // The email link brings them back to sign in; the center details they typed are remembered.
  fake.confirm('karim@example.test')
  await page.goto('/login?confirmed=1')
  await expect(page.getByRole('status')).toContainText('Your email is confirmed')
  await signIn(page, 'karim@example.test')
  await expect(page).toHaveURL(/\/create-center$/)
  await expect(page.getByLabel('Coaching center name')).toHaveValue('Bornoayan Coaching')
  await expect(page.getByLabel('Your name')).toHaveValue('Karim Ahmed')
  await page.getByRole('button', { name: 'Create center' }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('Good', { exact: false }).first()).toContainText('Karim')
  expect(fake.memberships).toMatchObject([{ role: 'owner', displayName: 'Karim Ahmed' }])
  expect(fake.centers.map((c) => c.name)).toEqual(['Bornoayan Coaching'])
})

test('teachers never see money', async ({ page }) => {
  const fake = await start(page)
  fake.addUser({ email: 'teacher@example.test', password: PASSWORD, name: 'Nasrin Akter', center: 'Alpha Coaching', role: 'teacher' })
  await page.goto('/login')
  await signIn(page, 'teacher@example.test')

  await expect(page.getByRole('heading', { name: 'Here’s how your coaching center is doing' })).toBeVisible()
  for (const hidden of ['Income', 'Expense', 'Fee', 'SMS', 'Admission', 'Subscription']) {
    await expect(sidebar(page).getByRole('link', { name: hidden, exact: true })).toHaveCount(0)
  }
  await expect(sidebar(page).getByRole('link', { name: 'Student Attendance' })).toBeVisible()
  await expect(page.getByText('Income this month')).toHaveCount(0)
  await expect(page.getByText('Income vs expense')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'New Admission' })).toHaveCount(0)

  // Typing the address of a money page doesn't open it either.
  await page.goto('/income')
  await expect(page.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible()

  // Settings shows their own account only, not the center's staff or data.
  await page.goto('/settings')
  await expect(page.getByText('Your account')).toBeVisible()
  await expect(page.locator('#main').getByText('Teacher', { exact: true })).toBeVisible()
  await expect(page.getByText('Invite a staff member')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Center profile' })).toHaveCount(0)
})

test('the owner invites a teacher, who joins with the link', async ({ page }) => {
  test.slow() // three accounts sign in and out
  const fake = await start(page)
  fake.addUser({ email: 'owner@example.test', password: PASSWORD, name: 'Rahim Uddin', center: 'Alpha Coaching', role: 'owner' })
  fake.addUser({ email: 'new.teacher@example.test', password: PASSWORD, name: 'Sumi Das' })
  fake.addUser({ email: 'someone.else@example.test', password: PASSWORD, name: 'Someone Else' })

  await page.goto('/login?next=%2Fsettings')
  await signIn(page, 'owner@example.test')
  await expect(page.getByText("It's just you so far")).toBeVisible()

  await page.getByLabel('Email').fill('new.teacher@example.test')
  await page.locator('#inv-role').selectOption('teacher')
  // Name and role are per account when signed in, not part of the center profile.
  await expect(page.locator('#s-role')).toHaveCount(0)
  await page.getByRole('button', { name: 'Create invitation link' }).click()
  await expect(page.getByText('Invitation ready for new.teacher@example.test')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Waiting to join' })).toContainText('new.teacher@example.test')
  const link = new URL(`/invite/${fake.invitations[0].token}`, page.url()).pathname

  // Someone else opening the link is told it isn't theirs.
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await page.goto(link)
  await expect(page).toHaveURL(/\/login\?next=%2Finvite%2F/)
  await signIn(page, 'someone.else@example.test')
  await page.getByRole('button', { name: 'Accept invitation' }).click()
  await expect(page.getByRole('alert')).toContainText('sent to a different email address')

  // The invited teacher accepts and lands in the center, with a teacher's menu.
  await page.getByRole('button', { name: 'Use a different account' }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.goto(link)
  await signIn(page, 'new.teacher@example.test')
  await expect(page.getByLabel('Your name')).toHaveValue('Sumi Das')
  await page.getByRole('button', { name: 'Accept invitation' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(sidebar(page).getByRole('link', { name: 'Student Attendance' })).toBeVisible()
  await expect(sidebar(page).getByRole('link', { name: 'Income', exact: true })).toHaveCount(0)
  expect(fake.memberships.find((m) => m.displayName === 'Sumi Das')).toMatchObject({ role: 'teacher' })
})

test('the owner changes a role, removes staff and withdraws an invitation', async ({ page }) => {
  const fake = await start(page)
  const owner = fake.addUser({ email: 'owner@example.test', password: PASSWORD, name: 'Rahim Uddin', center: 'Alpha Coaching', role: 'owner' })
  const teacher = fake.addUser({ email: 'teacher@example.test', password: PASSWORD })
  fake.join(teacher, 'Alpha Coaching', 'teacher', 'Nasrin Akter')
  fake.invitations.push({ id: 'inv-1', centerId: fake.memberships[0].centerId, email: 'late@example.test', role: 'accountant', token: 'tok-1', expiresAt: new Date(Date.now() + 86_400_000).toISOString(), createdAt: new Date().toISOString(), acceptedAt: null })
  void owner

  await page.goto('/login?next=%2Fsettings')
  await signIn(page, 'owner@example.test')
  await page.getByLabel('Role of Nasrin Akter').selectOption('accountant')
  await expect(page.getByText('Nasrin Akter is now Accountant.')).toBeVisible()
  expect(fake.memberships.find((m) => m.userId === teacher.id)?.role).toBe('accountant')

  await page.getByRole('button', { name: 'Cancel invitation for late@example.test' }).click()
  await expect(page.getByText('Invitation cancelled')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Waiting to join' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Remove Nasrin Akter' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText('Nasrin Akter can no longer open this center.')).toBeVisible()
  expect(fake.memberships.some((m) => m.userId === teacher.id)).toBe(false)
})

test('forgot password: the emailed link lets you choose a new one', async ({ page }) => {
  const fake = await start(page)
  fake.addUser({ email: 'owner@example.test', password: PASSWORD, name: 'Rahim Uddin', center: 'Alpha Coaching', role: 'owner' })

  await page.goto('/login')
  await page.getByRole('link', { name: 'Forgot password?' }).click()
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible()
  await page.getByLabel('Email').fill('owner@example.test')
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

  // Open the link from the email in this browser.
  expect(fake.lastResetLink).toContain('/reset-password')
  await page.goto(fake.lastResetLink!)
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible()
  await page.getByLabel('New password', { exact: true }).fill('new-password-9')
  await page.getByLabel('Repeat new password').fill('new-password-8')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByRole('alert')).toHaveText("The two passwords don't match.")
  await page.getByLabel('Repeat new password').fill('new-password-9')
  await page.getByRole('button', { name: 'Save new password' }).click()

  await expect(page).toHaveURL(/\/login\?reset=1$/)
  await signIn(page, 'owner@example.test', 'new-password-9')
  await expect(page).toHaveURL(/\/$/)
})

test('sign-in screens speak Bangla, and a used reset link explains itself', async ({ page }) => {
  await start(page)
  await page.goto('/login')
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'বাংলা' }).click()
  await expect(page.getByRole('heading', { name: 'এডুপাইলটে সাইন ইন করুন' })).toBeVisible()
  await page.getByRole('link', { name: 'অ্যাকাউন্ট খুলুন' }).click()
  await expect(page.getByRole('heading', { name: 'ফ্রি ট্রায়াল শুরু করুন' })).toBeVisible()

  await page.goto('/reset-password')
  await expect(page.getByRole('heading', { name: 'এই লিংকের মেয়াদ শেষ' })).toBeVisible()
})

test('someone who works at two centers can switch between them', async ({ page }) => {
  const fake = await start(page)
  const user = fake.addUser({ email: 'owner@example.test', password: PASSWORD, name: 'Rahim Uddin', center: 'Alpha Coaching', role: 'owner' })
  fake.join(user, 'Beta Academy', 'teacher', 'Rahim Sir')
  await page.goto('/login')
  await signIn(page, 'owner@example.test')
  await expect(sidebar(page).getByRole('link', { name: 'Income', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitemradio', { name: /Beta Academy/ }).click()
  await expect(page.getByRole('button', { name: 'Account menu' })).toContainText('Rahim Sir')
  await expect(sidebar(page).getByRole('link', { name: 'Income', exact: true })).toHaveCount(0)
})
