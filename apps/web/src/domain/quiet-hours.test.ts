import { describe, expect, it } from 'vitest'
import type { Reminder } from '@/data/schemas'
import { batchForToast, dueToFire, nextDueTimer } from './reminders'
import {
  QUIET_HOURS_DEFAULTS,
  deliverAt,
  deliveryTime,
  heldLabel,
  inQuietHours,
  isHeld,
  quietHoursError,
  quietHoursOf,
} from './quiet-hours'

const night = { start: '20:00', end: '08:00' } // crosses midnight
const lunch = { start: '13:00', end: '14:30' } // same day

const ME = 'USR00007'
const base: Reminder = {
  no: 'REM00001',
  entityType: 'purchaseOrder',
  entityNo: 'PO00042',
  notes: 'Call Kailash Ceramics Works',
  dueAt: '2026-12-07T22:00',
  status: 'open',
  snoozedUntil: null,
  firedAt: null,
  completedAt: null,
  completedBy: null,
  ownerId: 'USR00006',
  assigneeId: ME,
  delivery: 'in-app',
  repeat: 'never',
  repeatUntil: null,
  orphanedAt: null,
  createdAt: '2026-12-07T09:00:00',
  updatedAt: '2026-12-07T09:00:00',
} as Reminder

const rem = (over: { status?: 'open' | 'snoozed' | 'done'; dueAt?: string; snoozedUntil?: string | null } = {}) => ({
  status: 'open' as 'open' | 'snoozed' | 'done',
  dueAt: '2026-12-07T22:00',
  snoozedUntil: null as string | null,
  ...over,
})

describe('deliveryTime', () => {
  it('delivers on time when quiet hours are off (null)', () => {
    expect(deliveryTime('2026-12-07T22:00', null)).toBe('2026-12-07T22:00')
  })

  it('holds a reminder inside a window that crosses midnight until the next morning', () => {
    // Bhuvaneswari: "Call Kailash Ceramics Works, PO-0042" at 22:00 Monday → 08:00 Tuesday.
    expect(deliveryTime('2026-12-07T22:00', night)).toBe('2026-12-08T08:00')
    // After midnight, still inside the window: the same morning.
    expect(deliveryTime('2026-12-08T06:15', night)).toBe('2026-12-08T08:00')
    // Outside the window: on time.
    expect(deliveryTime('2026-12-07T19:59', night)).toBe('2026-12-07T19:59')
    expect(deliveryTime('2026-12-08T12:00', night)).toBe('2026-12-08T12:00')
  })

  it('holds a reminder inside a same-day window until the window ends', () => {
    expect(deliveryTime('2026-12-07T13:45', lunch)).toBe('2026-12-07T14:30')
    expect(deliveryTime('2026-12-07T12:59', lunch)).toBe('2026-12-07T12:59')
    expect(deliveryTime('2026-12-07T21:00', lunch)).toBe('2026-12-07T21:00')
  })

  it('treats the start as inside and the end as outside', () => {
    expect(deliveryTime('2026-12-07T20:00', night)).toBe('2026-12-08T08:00')
    expect(deliveryTime('2026-12-08T08:00', night)).toBe('2026-12-08T08:00')
    expect(deliveryTime('2026-12-07T13:00', lunch)).toBe('2026-12-07T14:30')
    expect(deliveryTime('2026-12-07T14:30', lunch)).toBe('2026-12-07T14:30')
    expect(inQuietHours('2026-12-07T07:59', night)).toBe(true)
    expect(inQuietHours('2026-12-07T08:00', night)).toBe(false)
  })

  it('ignores an empty or invalid window', () => {
    expect(deliveryTime('2026-12-07T22:00', { start: '08:00', end: '08:00' })).toBe('2026-12-07T22:00')
    expect(deliveryTime('2026-12-07T22:00', { start: '25:00', end: '08:00' })).toBe('2026-12-07T22:00')
  })
})

describe('whose window, and when it applies', () => {
  it('reads the person’s window only when quiet hours are on', () => {
    expect(quietHoursOf({ quietHoursOn: false, quietStart: '20:00', quietEnd: '08:00' })).toBeNull()
    expect(quietHoursOf({ quietHoursOn: true, quietStart: '20:00', quietEnd: '08:00' })).toEqual(night)
    expect(quietHoursOf(undefined)).toBeNull()
    expect(QUIET_HOURS_DEFAULTS).toEqual(night)
  })

  it('holds a reminder snoozed into the window the same way', () => {
    const snoozed = rem({ status: 'snoozed', dueAt: '2026-12-07T10:00', snoozedUntil: '2026-12-07T23:30' })
    expect(deliverAt(snoozed, night)).toBe('2026-12-08T08:00')
  })

  it('does not hold a reminder that was already overdue when the app loaded', () => {
    expect(deliverAt(rem(), night, '2026-12-07T23:00:00')).toBe('2026-12-07T22:00')
    expect(deliverAt(rem(), night, '2026-12-07T21:00:00')).toBe('2026-12-08T08:00')
  })

  it('reports a due reminder as held until the window ends', () => {
    expect(isHeld(rem(), '2026-12-07T22:00:00', night, '2026-12-07T18:00:00')).toBe(true)
    expect(isHeld(rem(), '2026-12-08T08:00:00', night, '2026-12-07T18:00:00')).toBe(false)
    expect(isHeld(rem(), '2026-12-07T21:00:00', night)).toBe(false) // not due yet
    // Kavitha leaves quiet hours off: her 21:00 reminder is never held.
    expect(isHeld(rem({ dueAt: '2026-12-07T21:00' }), '2026-12-07T21:00:00', null)).toBe(false)
    expect(isHeld(rem({ status: 'done' }), '2026-12-07T22:00:00', night)).toBe(false)
  })
})

describe('heldLabel and validation', () => {
  it('labels a held reminder with its original time', () => {
    expect(heldLabel('2026-12-07T22:00', '2026-12-08T08:00')).toBe('Due 22:00 yesterday')
    expect(heldLabel('2026-12-07T13:45', '2026-12-07T14:30')).toBe('Due 13:45')
    expect(heldLabel('2026-12-05T22:00', '2026-12-08T08:00')).toBe('Due 5 Dec 22:00')
    expect(heldLabel('2026-12-07T22:00', '2026-12-07T22:00')).toBeNull()
  })

  it('refuses a missing or empty window', () => {
    expect(quietHoursError({ start: '20:00', end: '08:00' })).toBeNull()
    expect(quietHoursError({ start: '20:00', end: '20:00' })).toMatch(/different/)
    expect(quietHoursError({ start: '', end: '08:00' })).toMatch(/start and end/)
  })
})

describe('the scheduler with quiet hours', () => {
  const r = (no: string, dueAt: string): Reminder => ({ ...base, no, dueAt })
  const when = (x: Reminder) => deliverAt(x, night, '2026-12-07T18:00:00')

  it('fires nothing inside the window and wakes at its end', () => {
    const list = [r('REM00001', '2026-12-07T22:00')]
    expect(dueToFire(list, ME, '2026-12-07T22:00:00', when)).toHaveLength(0)
    expect(nextDueTimer(list, ME, '2026-12-07T22:00:00', when)).toBe(10 * 60 * 60_000)
    expect(dueToFire(list, ME, '2026-12-08T08:00:00', when)).toHaveLength(1)
  })

  it('does not count a held reminder as missed when the window ends', () => {
    const list = [r('REM00001', '2026-12-07T22:00'), r('REM00002', '2026-12-07T23:00')]
    expect(batchForToast(list, ME, '2026-12-08T08:00:30', when)).toEqual({ single: list, summaryCount: 0 })
  })
})
