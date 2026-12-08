import { afterEach, describe, expect, it } from 'vitest'
import { campaignAudience, campaignTitle } from './campaigns'
import { setCurrentLang, trData } from './locale'

afterEach(() => setCurrentLang('en'))

describe('saved SMS history', () => {
  it('stays as stored in English mode', () => {
    expect(campaignTitle({ title: 'Notice: Exam postponed' })).toBe('Notice: Exam postponed')
    expect(campaignAudience({ audience: '3 selected students' })).toBe('3 selected students')
  })

  it('is shown in Bangla in Bangla mode, keeping typed text as typed', () => {
    setCurrentLang('bn')
    expect(campaignTitle({ title: 'Notice: Exam postponed' })).toBe('নোটিশ: Exam postponed')
    expect(campaignTitle({ title: 'Fee reminder' })).toBe('ফি রিমাইন্ডার')
    expect(campaignAudience({ audience: '3 selected students' })).toBe('৩ জন বাছাইকৃত শিক্ষার্থী')
    expect(campaignAudience({ audience: '2 guardian(s) · 2026-12-08' })).toBe('২ জন অভিভাবক · ০৮ ডিসে, ২০২৬')
    expect(campaignAudience({ audience: 'Class 10' })).toBe('১০ম শ্রেণি')
  })

  it('reads records saved before this change (English date text)', () => {
    setCurrentLang('bn')
    expect(campaignAudience({ audience: '2 guardian(s) · 8 Dec' })).toBe('২ জন অভিভাবক · 8 Dec')
  })
})

describe('trData', () => {
  it('translates built-in defaults but never changes what the admin typed', () => {
    setCurrentLang('bn')
    expect(trData('Dhanmondi branch')).toBe('ধানমন্ডি শাখা')
    expect(trData('Mirpur 10 branch')).toBe('Mirpur 10 branch')
  })
})
