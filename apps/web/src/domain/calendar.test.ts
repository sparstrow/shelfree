import { describe, expect, it } from 'vitest'
import {
  addDays,
  layoutDay,
  monthGrid,
  periodRange,
  shiftPeriod,
  slotOf,
  snapMinutes,
  stampAt,
  weekDays,
  weekStartIndex,
} from './calendar'

describe('weekStartIndex and addDays', () => {
  it('maps Sunday to 0 and Monday or anything else to 1', () => {
    expect(weekStartIndex('Sunday')).toBe(0)
    expect(weekStartIndex('Monday')).toBe(1)
    expect(weekStartIndex('')).toBe(1)
    expect(weekStartIndex('Friday')).toBe(1)
  })

  it('adds and subtracts days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2026-12-03T15:00', 7)).toBe('2026-12-10')
  })
})

describe('monthGrid', () => {
  it('always returns 42 cells starting on the week-start day on or before the 1st', () => {
    // Dec 2026: 1 Dec is Tuesday.
    const mon = monthGrid('2026-12-15', 'Monday')
    expect(mon).toHaveLength(42)
    expect(mon[0]).toBe('2026-11-30')
    expect(mon[41]).toBe('2027-01-10')

    const sun = monthGrid('2026-12-15', 'Sunday')
    expect(sun).toHaveLength(42)
    expect(sun[0]).toBe('2026-11-29')
    expect(sun[41]).toBe('2027-01-09')
  })

  it('starts directly on the 1st when the month begins on the week-start day', () => {
    // Feb 2027 begins on Monday; Nov 2026 begins on Sunday.
    const febMon = monthGrid('2027-02-20', 'Monday')
    expect(febMon).toHaveLength(42)
    expect(febMon[0]).toBe('2027-02-01')
    expect(febMon[41]).toBe('2027-03-14')

    const novSun = monthGrid('2026-11-10', 'Sunday')
    expect(novSun).toHaveLength(42)
    expect(novSun[0]).toBe('2026-11-01')
    expect(novSun[41]).toBe('2026-12-12')
  })

  it('includes 29 February in a leap year', () => {
    // Feb 2028: 1 Feb is Tuesday, 29 Feb is Tuesday.
    const mon = monthGrid('2028-02-10', 'Monday')
    expect(mon).toHaveLength(42)
    expect(mon[0]).toBe('2028-01-31')
    expect(mon).toContain('2028-02-29')
    expect(mon[41]).toBe('2028-03-12')

    const sun = monthGrid('2028-02-10', 'Sunday')
    expect(sun[0]).toBe('2028-01-30')
    expect(sun).toContain('2028-02-29')
    expect(sun[41]).toBe('2028-03-11')
  })
})

describe('weekDays and periodRange', () => {
  it('returns the 7 dates of the anchor week across a year end for Monday and Sunday starts', () => {
    // 2026-12-31 is Thursday.
    expect(weekDays('2026-12-31', 'Monday')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
    expect(weekDays('2026-12-31', 'Sunday')).toEqual([
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
  })

  it('computes periodRange from the first to last visible cell', () => {
    expect(periodRange('2026-12-15', 'month', 'Monday')).toEqual({ from: '2026-11-30', to: '2027-01-10' })
    expect(periodRange('2026-12-15', 'month', 'Sunday')).toEqual({ from: '2026-11-29', to: '2027-01-09' })
    expect(periodRange('2026-12-31', 'week', 'Monday')).toEqual({ from: '2026-12-28', to: '2027-01-03' })
    expect(periodRange('2026-12-31', 'week', 'Sunday')).toEqual({ from: '2026-12-27', to: '2027-01-02' })
  })
})

describe('shiftPeriod', () => {
  it('shifts weeks by ±7 days', () => {
    expect(shiftPeriod('2026-12-28', 'week', 1)).toBe('2027-01-04')
    expect(shiftPeriod('2027-01-04', 'week', -1)).toBe('2026-12-28')
    expect(shiftPeriod('2026-12-01', 'week', 2)).toBe('2026-12-15')
  })

  it('shifts months across year ends and clamps to the end of shorter months', () => {
    expect(shiftPeriod('2027-01-31', 'month', 1)).toBe('2027-02-28')
    expect(shiftPeriod('2028-01-31', 'month', 1)).toBe('2028-02-29')
    expect(shiftPeriod('2026-12-15', 'month', 1)).toBe('2027-01-15')
    expect(shiftPeriod('2027-01-15', 'month', -1)).toBe('2026-12-15')
    expect(shiftPeriod('2027-03-31', 'month', -1)).toBe('2027-02-28')
  })
})

describe('slotOf, stampAt and snapMinutes', () => {
  it('splits a stamp into date and minutes since midnight and builds it back', () => {
    expect(slotOf('2026-12-03T09:30')).toEqual({ date: '2026-12-03', minutes: 570 })
    expect(slotOf('2026-12-03T00:00:45')).toEqual({ date: '2026-12-03', minutes: 0 })
    expect(slotOf('2026-12-03')).toEqual({ date: '2026-12-03', minutes: 0 })

    expect(stampAt('2026-12-03', 570)).toBe('2026-12-03T09:30')
    expect(stampAt('2026-12-03', 0)).toBe('2026-12-03T00:00')
    expect(stampAt('2026-12-03', -15)).toBe('2026-12-03T00:00')
    expect(stampAt('2026-12-03', 1440)).toBe('2026-12-03T23:59')
  })

  it('snaps minutes to 15-minute increments by default and stays within the day', () => {
    expect(snapMinutes(540)).toBe(540)
    expect(snapMinutes(547)).toBe(540)
    expect(snapMinutes(548)).toBe(555)
    expect(snapMinutes(-10)).toBe(0)
    expect(snapMinutes(1435)).toBe(1425)
    expect(snapMinutes(560, 30)).toBe(570)
  })
})

describe('layoutDay', () => {
  it('gives solo events col 0 of cols 1', () => {
    const map = layoutDay([
      { id: 'REM00001', minutes: 9 * 60 },
      { id: 'REM00002', minutes: 10 * 60 },
    ])
    expect(map.get('REM00001')).toEqual({ col: 0, cols: 1 })
    expect(map.get('REM00002')).toEqual({ col: 0, cols: 1 })
  })

  it('places events in the same 30-minute bucket side by side in id-stable order', () => {
    const map = layoutDay([
      { id: 'REM00012', minutes: 10 * 60 },
      { id: 'REM00011', minutes: 10 * 60 },
      { id: 'REM00013', minutes: 10 * 60 + 29 },
      { id: 'REM00014', minutes: 10 * 60 + 30 },
    ])
    expect(map.get('REM00011')).toEqual({ col: 0, cols: 3 })
    expect(map.get('REM00012')).toEqual({ col: 1, cols: 3 })
    expect(map.get('REM00013')).toEqual({ col: 2, cols: 3 })
    expect(map.get('REM00014')).toEqual({ col: 0, cols: 1 })
  })

  it('keeps the same column assignment regardless of input order', () => {
    const forward = layoutDay([
      { id: 'a', minutes: 615 },
      { id: 'b', minutes: 600 },
    ])
    const reversed = layoutDay([
      { id: 'b', minutes: 600 },
      { id: 'a', minutes: 615 },
    ])
    expect(forward.get('b')).toEqual({ col: 0, cols: 2 })
    expect(forward.get('a')).toEqual({ col: 1, cols: 2 })
    expect(reversed.get('b')).toEqual(forward.get('b'))
    expect(reversed.get('a')).toEqual(forward.get('a'))
  })

  it('supports a custom slot size and handles an empty list', () => {
    expect(layoutDay([]).size).toBe(0)
    const map = layoutDay(
      [
        { id: 'a', minutes: 600 },
        { id: 'b', minutes: 645 },
      ],
      60,
    )
    expect(map.get('a')).toEqual({ col: 0, cols: 2 })
    expect(map.get('b')).toEqual({ col: 1, cols: 2 })
  })
})
