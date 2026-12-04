import { describe, expect, it } from 'vitest'
import { isRtlText } from '../../src/lib/bidi'

describe('bidi', () => {
  it('detects Persian text', () => {
    expect(isRtlText('قرارداد نگهداری سرور')).toBe(true)
  })

  it('does not treat English, numbers or email addresses as RTL', () => {
    expect(isRtlText('Invoice INV-2026-0412 from Ali')).toBe(false)
    expect(isRtlText('ali.rezaei@bluteam.ir')).toBe(false)
    expect(isRtlText('148,500,000 IRR')).toBe(false)
  })

  it('handles a Persian sentence containing an English email address', () => {
    expect(isRtlText('لطفاً به ali@bluteam.ir بنویسید')).toBe(true)
  })
})
