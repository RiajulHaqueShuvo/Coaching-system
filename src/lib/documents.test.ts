import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Settings, Student, Transaction } from '../store/types'

const printed: string[] = []
vi.mock('./export', async (original) => ({
  ...(await original<typeof import('./export')>()),
  printHtml: (_title: string, body: string) => { printed.push(body) },
}))

const { printReceipt } = await import('./documents')
const { setCurrentLang } = await import('./locale')

const settings = { centerName: 'EduPilot Coaching', branch: 'Dhanmondi branch', address: 'Dhaka', phone: '01712345678' } as Settings
const student = { id: 'REG-1', name: 'Rahim', className: 'Class 9', guardianName: 'Karim' } as Student
const payment: Transaction = {
  id: 'INV-1', kind: 'income', title: 'Monthly tuition — Rahim', category: 'Tuition fee', method: 'Cash',
  amount: 2500, date: '2026-12-08', by: 'Arif', studentId: 'REG-1', forMonth: '2026-12',
}

afterEach(() => { printed.length = 0; setCurrentLang('en') })

describe('printed receipt', () => {
  it('is fully Bangla in Bangla mode, with data printed as entered', () => {
    setCurrentLang('bn')
    printReceipt(payment, settings, student)
    const html = printed[0]
    for (const text of ['টাকা প্রাপ্তির রসিদ', 'ধানমন্ডি শাখা', '৯ম শ্রেণি', 'টিউশন ফি', 'ক্যাশ', '৳২,৫০০', 'মোট গৃহীত', 'Rahim']) {
      expect(html).toContain(text)
    }
    expect(html).not.toMatch(/Money Receipt|Total received|Payment method/)
  })

  it('stays English in English mode', () => {
    printReceipt(payment, settings, student)
    expect(printed[0]).toContain('Money Receipt')
    expect(printed[0]).toContain('৳2,500')
  })
})
