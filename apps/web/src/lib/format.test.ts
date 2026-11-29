import { afterEach, describe, expect, it } from 'vitest'
import { REGIONAL_DEFAULTS } from '@/domain/regional'
import { displayFormat, fmtDate, int, money, setPersonalFormats, setWorkspaceRegional, workspaceFormat } from './format'

afterEach(() => {
  setWorkspaceRegional(REGIONAL_DEFAULTS)
  setPersonalFormats({})
})

describe('display formats follow Settings', () => {
  it('prints Kanalora’s workspace defaults: DD/MM/YYYY, rupees, lakh grouping', () => {
    expect(fmtDate('2026-12-05')).toBe('05/12/2026')
    expect(fmtDate('2026-12-05T14:05:00')).toBe('05/12/2026')
    expect(money(125000)).toBe('₹1,25,000.00')
    expect(int(1234567)).toBe('12,34,567')
    expect(int(2.5)).toBe('2.5')
    expect(int(0.30479)).toBe('0.305')
    expect(fmtDate(null)).toBe('—')
    expect(fmtDate('not a date')).toBe('—')
  })

  it('follows a change to the workspace block', () => {
    setWorkspaceRegional({ ...REGIONAL_DEFAULTS, dateFmt: 'DD-MMM-YYYY', numFmt: '1,234,567.89', currency: 'USD' })
    expect(fmtDate('2026-12-05')).toBe('05-Dec-2026')
    expect(money(125000)).toBe('$125,000.00')
  })

  it('lets a person’s own format win for their screens, but never the currency', () => {
    setPersonalFormats({ dateFmt: 'YYYY-MM-DD', numFmt: '1.234.567,89' })
    expect(fmtDate('2026-12-05')).toBe('2026-12-05')
    expect(money(125000)).toBe('₹125.000,00')
    expect(displayFormat().currency).toBe('INR')
    // Documents sent outside keep the company's format.
    expect(workspaceFormat().dateFmt).toBe('DD/MM/YYYY')
  })

  it('goes back to the workspace format when the person picks Workspace default', () => {
    setPersonalFormats({ dateFmt: 'MM/DD/YYYY', numFmt: '' })
    expect(fmtDate('2026-12-05')).toBe('12/05/2026')
    setPersonalFormats({ dateFmt: '', numFmt: '' })
    expect(fmtDate('2026-12-05')).toBe('05/12/2026')
  })
})
