import { describe, expect, it } from 'vitest'
import { csvCell } from './export'

describe('csvCell', () => {
  it('stops text from running as an Excel formula', () => {
    expect(csvCell('=HYPERLINK("http://evil.example","Click")')).toBe(`"'=HYPERLINK(""http://evil.example"",""Click"")"`)
    expect(csvCell('+8801711000000')).toBe("'+8801711000000")
    expect(csvCell('-2+3')).toBe("'-2+3")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
  })

  it('leaves normal text and numbers alone', () => {
    expect(csvCell('Rahim Uddin')).toBe('Rahim Uddin')
    expect(csvCell('রহিম উদ্দিন')).toBe('রহিম উদ্দিন')
    expect(csvCell(-500)).toBe('-500')
    expect(csvCell(1500)).toBe('1500')
    expect(csvCell(null)).toBe('')
  })

  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Dhanmondi, Dhaka')).toBe('"Dhanmondi, Dhaka"')
    expect(csvCell('He said "hi"')).toBe('"He said ""hi"""')
    expect(csvCell('line 1\nline 2')).toBe('"line 1\nline 2"')
  })
})
