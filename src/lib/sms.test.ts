import { describe, expect, it } from 'vitest'
import { smsCredits, smsParts } from './sms'
import { isValidBdPhone } from './utils'

describe('smsParts', () => {
  it('fits 160 plain characters in one part, then 153 per part', () => {
    expect(smsParts('a'.repeat(160))).toMatchObject({ unicode: false, parts: 1 })
    expect(smsParts('a'.repeat(161)).parts).toBe(2)
    expect(smsParts('a'.repeat(306)).parts).toBe(2)
    expect(smsParts('a'.repeat(307)).parts).toBe(3)
  })

  it('treats Bangla as Unicode: 70 in one part, then 67 per part', () => {
    expect(smsParts('ক'.repeat(70))).toMatchObject({ unicode: true, parts: 1 })
    expect(smsParts('ক'.repeat(71)).parts).toBe(2)
    expect(smsParts('ক'.repeat(135)).parts).toBe(3)
  })

  it('switches to Unicode for a single curly quote or em dash', () => {
    expect(smsParts('It’s due').unicode).toBe(true)
    expect(smsParts('Due - pay now').unicode).toBe(false)
    expect(smsParts('Due — pay now').unicode).toBe(true)
  })

  it('costs nothing for an empty message', () => {
    expect(smsParts('').parts).toBe(0)
  })

  it('multiplies parts by recipients for credits', () => {
    expect(smsCredits('Hello', 12)).toBe(12)
    expect(smsCredits('a'.repeat(200), 5)).toBe(10)
  })
})

describe('isValidBdPhone', () => {
  it('accepts 11-digit Bangladeshi mobile numbers, with or without spaces', () => {
    expect(isValidBdPhone('01712345678')).toBe(true)
    expect(isValidBdPhone('01912 345 678')).toBe(true)
  })

  it('rejects wrong prefixes and lengths', () => {
    expect(isValidBdPhone('01212345678')).toBe(false)
    expect(isValidBdPhone('0171234567')).toBe(false)
    expect(isValidBdPhone('+8801712345678')).toBe(false)
  })
})
