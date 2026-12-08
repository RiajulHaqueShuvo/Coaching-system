import { describe, expect, it } from 'vitest'
import { SECURITY_HEADERS } from '../../security-headers'
import vercel from '../../vercel.json'
import netlifyHeaders from '../../public/_headers?raw'
import netlifyRedirects from '../../public/_redirects?raw'

/** The hosting configs carry the same security headers as security-headers.ts, wherever the app is deployed. */
describe('deploy configs', () => {
  it('Vercel sends every security header on every page', () => {
    const rule = vercel.headers.find((h) => h.source === '/(.*)')
    expect(Object.fromEntries((rule?.headers ?? []).map((h) => [h.key, h.value]))).toEqual(SECURITY_HEADERS)
  })

  it('Netlify sends every security header on every page', () => {
    const [path, ...lines] = netlifyHeaders.trim().split('\n')
    expect(path).toBe('/*')
    const parsed = Object.fromEntries(lines.map((line) => {
      const at = line.indexOf(':')
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()]
    }))
    expect(parsed).toEqual(SECURITY_HEADERS)
  })

  it('both send unknown paths to the app, so page links and refreshes work', () => {
    expect(vercel.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }])
    expect(netlifyRedirects.trim()).toBe('/*  /index.html  200')
  })

  it('the policy allows no inline or outside scripts and no framing', () => {
    const csp = SECURITY_HEADERS['Content-Security-Policy']
    expect(csp).toContain("script-src 'self';")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
  })
})
