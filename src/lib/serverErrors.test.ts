import { describe, expect, it } from 'vitest'
import { friendlyError, GENERIC_ERROR } from './serverErrors'

describe('friendlyError', () => {
  it('explains database rule errors by their code', () => {
    expect(friendlyError({ message: 'subscription_expired', code: '42501' })).toMatch(/plan has expired/)
    expect(friendlyError({ message: 'duplicate_txn_id: 9AB3KX7Q2M is already recorded', code: 'P0001' })).toBe('This transaction ID is already recorded.')
    expect(friendlyError({ message: 'insufficient_credits: 4 needed' })).toMatch(/Not enough SMS credits/)
    expect(friendlyError({ message: 'invitation_wrong_email' })).toMatch(/different email/)
  })

  it('explains sign-in errors, old and new style', () => {
    expect(friendlyError({ code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 })).toBe('Wrong email or password.')
    expect(friendlyError({ message: 'Invalid login credentials' })).toBe('Wrong email or password.')
    expect(friendlyError({ message: 'Email not confirmed' })).toMatch(/confirm your email/)
    expect(friendlyError({ message: 'Request rate limit reached', status: 429 })).toMatch(/Too many attempts/)
  })

  it('recognises a lost connection', () => {
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/internet connection/)
  })

  it('never shows raw technical text', () => {
    expect(friendlyError({ message: 'relation "x" does not exist', code: '42P01' })).toBe(GENERIC_ERROR)
    expect(friendlyError(undefined)).toBe(GENERIC_ERROR)
    expect(friendlyError({ message: 'new row violates check constraint "students_text_lengths"', code: '23514' })).toMatch(/too long/)
  })
})
