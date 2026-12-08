import { describe, expect, it } from 'vitest'
import { can, canOpen, ROLES, safeNextPath } from './permissions'
import { NAV_ITEMS } from '../layouts/navigation'

describe('what each role can open', () => {
  it('teachers never get a money page', () => {
    for (const page of ['/admission', '/fee', '/income', '/expense', '/sms', '/sms-buy', '/subscription']) {
      expect(canOpen('teacher', page), page).toBe(false)
    }
    for (const page of ['/', '/students', '/attendance', '/exams', '/notice', '/live-class', '/settings']) {
      expect(canOpen('teacher', page), page).toBe(true)
    }
  })

  it('accountants handle money but not teaching', () => {
    expect(canOpen('accountant', '/fee')).toBe(true)
    expect(canOpen('accountant', '/income?month=2026-12')).toBe(true)
    expect(canOpen('accountant', '/exams')).toBe(false)
    expect(canOpen('accountant', '/subscription')).toBe(false)
  })

  it('only the owner manages staff and billing', () => {
    for (const role of ROLES) {
      expect(can(role, 'staff'), role).toBe(role === 'owner')
      expect(can(role, 'billing'), role).toBe(role === 'owner')
    }
    expect(canOpen('admin', '/subscription')).toBe(false)
  })

  it('the owner can open every page in the menu', () => {
    for (const item of NAV_ITEMS) expect(canOpen('owner', item.to), item.to).toBe(true)
  })
})

describe('where to go after signing in', () => {
  it('only follows paths inside the app', () => {
    expect(safeNextPath('/invite/abc')).toBe('/invite/abc')
    expect(safeNextPath('/fee?month=2026-12')).toBe('/fee?month=2026-12')
    for (const bad of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) {
      expect(safeNextPath(bad), String(bad)).toBe('/')
    }
  })
})
