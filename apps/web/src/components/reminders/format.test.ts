import { describe, expect, it } from 'vitest'
import { formatDay, formatDue, formatWhen, reminderStatusView, snoozeOptions } from './format'

const NOW = '2026-12-01T09:30:00'

describe('formatDue', () => {
  it('reads weekday, day, month and time', () => {
    expect(formatDue('2026-12-05T10:00', NOW)).toBe('Sat 5 Dec · 10:00')
    expect(formatWhen('2026-12-09T09:00', NOW)).toBe('Wed 9 Dec 09:00')
  })
  it('adds the year only when it is not this year', () => {
    expect(formatDay('2027-01-04', NOW)).toBe('Mon 4 Jan 2027')
    expect(formatDay('2026-01-04', NOW)).toBe('Sun 4 Jan')
  })
  it('gives an em dash for nothing or nonsense', () => {
    expect(formatDue(null)).toBe('—')
    expect(formatDue('soon')).toBe('—')
  })
})

describe('reminderStatusView', () => {
  const base = { dueAt: '2026-12-05T10:00', snoozedUntil: null }
  it('open and upcoming is Open', () => {
    expect(reminderStatusView({ ...base, status: 'open' }, NOW)).toMatchObject({ kind: 'open', label: 'Open', tone: 'info' })
  })
  it('open and past its time is Overdue, but exactly now is not yet', () => {
    expect(reminderStatusView({ ...base, dueAt: '2026-11-30T10:00', status: 'open' }, NOW).kind).toBe('overdue')
    expect(reminderStatusView({ ...base, dueAt: '2026-12-01T09:30', status: 'open' }, NOW).kind).toBe('open')
  })
  it('snoozed names the time it rings again; a lapsed snooze is Overdue', () => {
    const snoozed = { ...base, status: 'snoozed' as const, snoozedUntil: '2026-12-02T09:00' }
    expect(reminderStatusView(snoozed, NOW)).toMatchObject({ kind: 'snoozed', label: 'Snoozed until Wed 2 Dec 09:00' })
    expect(reminderStatusView({ ...snoozed, snoozedUntil: '2026-12-01T09:00' }, NOW).kind).toBe('overdue')
  })
  it('done is Done whatever the date', () => {
    expect(reminderStatusView({ ...base, dueAt: '2026-01-01T09:00', status: 'done' }, NOW)).toMatchObject({ kind: 'done', tone: 'ok' })
  })
})

describe('snoozeOptions', () => {
  it('lists the presets in order with the exact time each means now', () => {
    const opts = snoozeOptions(['15m', '1h', 'tomorrow', 'nextMonday', 'pick'], NOW, '09:00')
    expect(opts.map((o) => o.preset)).toEqual(['15m', '1h', 'tomorrow', 'nextMonday', 'pick'])
    expect(opts[0]).toMatchObject({ label: '15 minutes', until: '2026-12-01T09:45', hint: 'Tue 1 Dec 09:45' })
    expect(opts[2]).toMatchObject({ label: 'Tomorrow', until: '2026-12-02T09:00' })
    expect(opts[3]).toMatchObject({ label: 'Next Monday', until: '2026-12-07T09:00' })
    expect(opts[4]).toEqual({ preset: 'pick', label: 'Pick date & time', until: null, hint: '' })
  })
  it('follows the presets the workspace switched on', () => {
    expect(snoozeOptions(['1h', 'pick'], NOW, '09:00').map((o) => o.preset)).toEqual(['1h', 'pick'])
  })
})
