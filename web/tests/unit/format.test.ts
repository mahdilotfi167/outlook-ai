import { describe, expect, it } from 'vitest'
import {
  formatDateLong,
  formatInteger,
  formatMessageDate,
  formatNumber,
  formatRelative,
  formatTime,
  formatDuration,
  type FormatPrefs,
} from '../../src/lib/format'

const en: FormatPrefs = { lang: 'en', calendar: 'gregory', digits: 'latn' }
const fa: FormatPrefs = { lang: 'fa', calendar: 'persian', digits: 'arabext' }

describe('format', () => {
  it('uses Latin digits and Gregorian dates for English', () => {
    expect(formatInteger(1234, en)).toBe('1,234')
    expect(formatDateLong('2026-12-03T10:32:00.000Z', en)).toContain('December')
    expect(formatTime('2026-12-03T10:32:00.000Z', en)).toBe('14:02')
  })

  it('uses Persian digits and the Jalali calendar for Persian', () => {
    const number = formatInteger(1234, fa)
    expect(number).toMatch(/[۰-۹]/)
    expect(number).not.toMatch(/[0-9]/)
    expect(formatDateLong('2026-12-03T10:32:00.000Z', fa)).toContain('آذر')
    expect(formatTime('2026-12-03T10:32:00.000Z', fa)).toMatch(/[۰-۹]/)
  })

  it('honours numeral overrides independently of language', () => {
    expect(formatNumber(12.5, { ...en, digits: 'arabext' })).toMatch(/[۰-۹]/)
    expect(formatNumber(12.5, { ...fa, digits: 'latn' })).toContain('12')
  })

  it('formats relative message dates with a today time and a full-date title', () => {
    const now = new Date('2026-12-03T18:00:00.000Z')
    expect(formatMessageDate('2026-12-03T10:32:00.000Z', en, now)).toBe('14:02')
    const older = formatMessageDate('2026-11-01T10:32:00.000Z', en, now)
    expect(older).toContain('Nov')
    expect(formatRelative('2026-12-01T10:32:00.000Z', en, now)).toMatch(/day|Tue/)
  })

  it('formats durations for tool results', () => {
    expect(formatDuration(420, en)).toContain('ms')
    expect(formatDuration(1500, en)).toBe('1.5 s')
  })
})
