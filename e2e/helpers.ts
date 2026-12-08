import { expect, type Page } from '@playwright/test'
import type { Database } from '../src/store/types'

/** Reads the live store. Exposed by store.ts in dev mode only. */
export async function db(page: Page): Promise<Database> {
  return page.evaluate(() => (window as unknown as { __edupilotDB: () => Database }).__edupilotDB())
}

/** Waits until the app has written its data to localStorage (writes are batched by 150 ms). */
export async function savedDb(page: Page): Promise<Database> {
  await expect.poll(() => page.evaluate(() => localStorage.getItem('edupilot.db') !== null)).toBe(true)
  return page.evaluate(() => JSON.parse(localStorage.getItem('edupilot.db') ?? 'null') as Database)
}

export const thisMonth = () => new Date().toISOString().slice(0, 7)
export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The toast region; every flow confirms success through it. */
export const toast = (page: Page, text: string | RegExp) => page.locator('[role=status], [role=alert]').filter({ hasText: text }).first()
