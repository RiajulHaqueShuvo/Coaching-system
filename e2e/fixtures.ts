import { expect, test as base } from '@playwright/test'

/**
 * Every test also checks translations: after it runs, no text shown during the test (pages,
 * dialogs, toasts, errors) may be missing from the Bangla dictionary. The app collects such text
 * in `window.__i18nMissing` in the e2e build, in English mode too.
 */
export const test = base.extend<{ bnCoverage: void; cspClean: void }>({
  /**
   * The tests run with the live site's security headers. If the Content-Security-Policy blocks
   * anything the app needs (a script, style, font or image), the browser logs it and the test fails.
   */
  cspClean: [
    async ({ page }, use) => {
      const blocked: string[] = []
      page.on('console', (message) => {
        if (/Content Security Policy|Refused to (load|apply|execute|connect|frame)/i.test(message.text())) blocked.push(message.text())
      })
      await use()
      expect(blocked, 'the security policy blocked something the app uses (see security-headers.ts)').toEqual([])
    },
    { auto: true },
  ],

  bnCoverage: [
    async ({ page }, use) => {
      await use()
      if (page.isClosed() || !page.url().startsWith('http')) return
      const missing = await page.evaluate(() => {
        const list = (window as unknown as { __i18nMissing?: Iterable<string> }).__i18nMissing
        return list ? [...list] : null
      })
      expect(missing, 'the e2e build must expose window.__i18nMissing').not.toBeNull()
      expect(missing, 'text shown without a Bangla translation (add it to src/lib/bn.ts)').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
