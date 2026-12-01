import type { Reminder } from '@/data/schemas'
import {
  type ReminderActor,
  type ReminderSettings,
  REMINDER_SETTINGS_DEFAULTS,
  batchForToast,
  bulkDeleteDialogText,
  calendarTone,
  canAssignTo,
  canEdit,
  canSeeNotes,
  cascadeOnDelete,
  othersKeptText,
  complete,
  deleteDialogText,
  dueToFire,
  effectiveDelivery,
  effectiveDue,
  isDue,
  isOverdue,
  nextDueAt,
  nextDueTimer,
  occurrencesInRange,
  openRemindersFor,
  orphanOnDelete,
  remindersForView,
  remindersOn,
  reminderDeliveryFromChannel,
  reopen,
  reschedule,
  resolveDefaultTime,
  resolveSnooze,
  snooze,
  snoozeError,
  toLocalStamp,
  toZoneStamp,
  zoneId,
  validateReminder,
  withNotesAccess,
  worstTone,
} from './reminders'

const KAVITHA = 'USR00007'
const BHUVANESWARI = 'USR00006'
const MURUGAN = 'USR00002'

function rem(over: Partial<Reminder> = {}): Reminder {
  return {
    no: 'REM00001',
    entityType: 'purchaseOrder',
    entityNo: 'PO00001',
    entityLabel: 'Kailash Ceramics Works',
    notes: 'Delayed lids — confirm new dispatch date',
    dueAt: '2026-12-03T10:00',
    ownerId: KAVITHA,
    assigneeId: KAVITHA,
    delivery: 'in-app',
    repeat: 'never',
    repeatUntil: null,
    seriesId: null,
    status: 'open',
    snoozedUntil: null,
    firedAt: null,
    completedAt: null,
    completedBy: null,
    orphanedAt: null,
    createdAt: '2026-11-28T09:00:00',
    updatedAt: '2026-11-28T09:00:00',
    ...over,
  }
}

const settings: ReminderSettings = { ...REMINDER_SETTINGS_DEFAULTS }
const kavitha: ReminderActor = { id: KAVITHA, role: 'Finance' }

describe('wall-clock stamps', () => {
  it('formats a Date in local time with seconds', () => {
    expect(toLocalStamp(new Date(2026, 11, 3, 9, 5, 7))).toBe('2026-12-03T09:05:07')
  })

  it('formats a Date in the workspace zone, whatever the browser zone is', () => {
    const instant = new Date(Date.UTC(2026, 11, 3, 20, 5, 7))
    expect(toZoneStamp(instant, 'Asia/Kolkata (IST)')).toBe('2026-12-04T01:35:07')
    expect(toZoneStamp(instant, 'America/New_York (ET)')).toBe('2026-12-03T15:05:07')
    expect(toZoneStamp(instant, 'Asia/Kolkata')).toBe('2026-12-04T01:35:07')
  })

  it('falls back to the browser clock for an unknown or empty zone', () => {
    const d = new Date(2026, 11, 3, 9, 5, 7)
    expect(toZoneStamp(d, 'Mars/Olympus')).toBe(toLocalStamp(d))
    expect(toZoneStamp(d, '')).toBe(toLocalStamp(d))
  })

  it('reads the IANA id out of a Regional & format option', () => {
    expect(zoneId('Asia/Kolkata (IST)')).toBe('Asia/Kolkata')
    expect(zoneId('Europe/London')).toBe('Europe/London')
    expect(zoneId(undefined)).toBe('')
  })
})

describe('effective due, due and overdue', () => {
  it('uses the snooze time while snoozed and the due time otherwise', () => {
    expect(effectiveDue(rem())).toBe('2026-12-03T10:00')
    expect(effectiveDue(rem({ status: 'snoozed', snoozedUntil: '2026-12-03T11:00' }))).toBe('2026-12-03T11:00')
    expect(effectiveDue(rem({ status: 'open', snoozedUntil: '2026-12-03T11:00' }))).toBe('2026-12-03T10:00')
  })

  it('treats a reminder due exactly now as due but not yet overdue', () => {
    const r = rem({ dueAt: '2026-12-03T10:00' })
    expect(isDue(r, '2026-12-03T09:59:59')).toBe(false)
    expect(isDue(r, '2026-12-03T10:00')).toBe(true)
    expect(isOverdue(r, '2026-12-03T10:00')).toBe(false)
    expect(isOverdue(r, '2026-12-03T10:00:30')).toBe(true)
  })

  it('never counts a done reminder', () => {
    const r = rem({ status: 'done', dueAt: '2026-11-01T10:00' })
    expect(isDue(r, '2026-12-03T10:00')).toBe(false)
    expect(isOverdue(r, '2026-12-03T10:00')).toBe(false)
  })

  it('judges a snoozed reminder by its snooze time', () => {
    const r = rem({ status: 'snoozed', dueAt: '2026-11-01T10:00', snoozedUntil: '2026-12-04T09:00' })
    expect(isOverdue(r, '2026-12-03T10:00')).toBe(false)
    expect(isOverdue(r, '2026-12-04T09:01')).toBe(true)
  })
})

describe('dueToFire', () => {
  const now = '2026-12-03T10:00:20'

  it('returns the assignee’s due, unfired reminders earliest first', () => {
    const list = [
      rem({ no: 'REM00002', dueAt: '2026-12-03T09:30' }),
      rem({ no: 'REM00001', dueAt: '2026-12-03T09:00' }),
      rem({ no: 'REM00003', dueAt: '2026-12-03T10:30' }),
      rem({ no: 'REM00004', assigneeId: MURUGAN, ownerId: MURUGAN }),
      rem({ no: 'REM00005', status: 'done' }),
    ]
    expect(dueToFire(list, KAVITHA, now).map((r) => r.no)).toEqual(['REM00001', 'REM00002'])
  })

  it('fires once: not again after firedAt is stamped, again after a snooze', () => {
    const open = rem({ dueAt: '2026-12-03T10:00' })
    expect(dueToFire([open], KAVITHA, now)).toHaveLength(1)
    const fired = { ...open, firedAt: '2026-12-03T10:00:20' }
    expect(dueToFire([fired], KAVITHA, now)).toHaveLength(0)

    const snoozed = snooze(fired, '2026-12-03T10:15', now)
    expect(snoozed.firedAt).toBeNull()
    expect(dueToFire([snoozed], KAVITHA, '2026-12-03T10:10')).toHaveLength(0)
    expect(dueToFire([snoozed], KAVITHA, '2026-12-03T10:15')).toHaveLength(1)
    const firedAgain = { ...snoozed, firedAt: '2026-12-03T10:15:02' }
    expect(dueToFire([firedAgain], KAVITHA, '2026-12-03T10:16')).toHaveLength(0)
  })

  it('fires an overdue reminder that was never delivered (the app was closed)', () => {
    expect(dueToFire([rem({ dueAt: '2026-11-20T10:00' })], KAVITHA, now)).toHaveLength(1)
  })

  it('fires an orphaned reminder like any other', () => {
    expect(dueToFire([rem({ orphanedAt: '2026-12-01T08:00:00' })], KAVITHA, now)).toHaveLength(1)
  })
})

describe('nextDueTimer', () => {
  const now = '2026-12-03T09:00'

  it('is the wait until the assignee’s next due time', () => {
    const list = [rem({ dueAt: '2026-12-03T10:00' }), rem({ no: 'REM00002', dueAt: '2026-12-03T09:30' })]
    expect(nextDueTimer(list, KAVITHA, now)).toBe(30 * 60_000)
  })

  it('is 0 when something is due to fire now', () => {
    expect(nextDueTimer([rem({ dueAt: '2026-12-03T08:00' })], KAVITHA, now)).toBe(0)
  })

  it('ignores overdue reminders that already fired, done ones and other people’s', () => {
    const list = [
      rem({ dueAt: '2026-12-03T08:00', firedAt: '2026-12-03T08:00:01' }),
      rem({ no: 'REM00002', status: 'done', dueAt: '2026-12-03T09:30' }),
      rem({ no: 'REM00003', assigneeId: MURUGAN, dueAt: '2026-12-03T09:30' }),
    ]
    expect(nextDueTimer(list, KAVITHA, now)).toBeNull()
  })

  it('uses the snooze time of a snoozed reminder', () => {
    const list = [rem({ status: 'snoozed', dueAt: '2026-12-03T08:00', snoozedUntil: '2026-12-03T09:15' })]
    expect(nextDueTimer(list, KAVITHA, now)).toBe(15 * 60_000)
  })
})

describe('batchForToast (first-load summary)', () => {
  const now = '2026-12-03T10:00:30'

  it('toasts reminders that fire on time one by one', () => {
    const list = [rem({ dueAt: '2026-12-03T10:00' }), rem({ no: 'REM00002', dueAt: '2026-12-03T09:59' })]
    const batch = batchForToast(list, KAVITHA, now)
    expect(batch.summaryCount).toBe(0)
    expect(batch.single.map((r) => r.no)).toEqual(['REM00002', 'REM00001'])
  })

  it('collapses two or more missed reminders into one summary', () => {
    const list = [
      rem({ no: 'REM00001', dueAt: '2026-12-01T10:00' }),
      rem({ no: 'REM00002', dueAt: '2026-12-02T10:00' }),
      rem({ no: 'REM00003', dueAt: '2026-12-03T10:00' }),
    ]
    expect(batchForToast(list, KAVITHA, now)).toMatchObject({ summaryCount: 2, single: [{ no: 'REM00003' }] })
  })

  it('toasts a single missed reminder normally', () => {
    const batch = batchForToast([rem({ dueAt: '2026-12-01T10:00' })], KAVITHA, now)
    expect(batch.summaryCount).toBe(0)
    expect(batch.single).toHaveLength(1)
  })

  it('leaves email-only reminders out (they only raise the badge) and ignores fired ones', () => {
    const list = [
      rem({ no: 'REM00001', delivery: 'email', dueAt: '2026-12-01T10:00' }),
      rem({ no: 'REM00002', dueAt: '2026-12-01T11:00', firedAt: '2026-12-01T11:00:03' }),
      rem({ no: 'REM00003', delivery: 'both', dueAt: '2026-12-02T10:00' }),
    ]
    expect(batchForToast(list, KAVITHA, now)).toEqual({ single: [expect.objectContaining({ no: 'REM00003' })], summaryCount: 0 })
  })
})

describe('resolveSnooze', () => {
  it('counts minutes from now and drops the seconds', () => {
    expect(resolveSnooze('15m', '2026-12-03T10:07:45', '09:00')).toBe('2026-12-03T10:22')
    expect(resolveSnooze('1h', '2026-12-03T10:07:45', '09:00')).toBe('2026-12-03T11:07')
  })

  it('rolls over midnight late in the evening', () => {
    expect(resolveSnooze('15m', '2026-12-03T23:50', '09:00')).toBe('2026-12-04T00:05')
    expect(resolveSnooze('1h', '2026-12-31T23:30', '09:00')).toBe('2027-01-01T00:30')
  })

  it('puts Tomorrow on the default time of the next day, even late in the evening', () => {
    expect(resolveSnooze('tomorrow', '2026-12-03T23:50', '09:00')).toBe('2026-12-04T09:00')
    expect(resolveSnooze('tomorrow', '2026-12-31T08:00', '07:30')).toBe('2027-01-01T07:30')
  })

  it('finds the next Monday: from a Saturday and a Sunday it is the coming Monday', () => {
    expect(resolveSnooze('nextMonday', '2026-11-28T10:00', '09:00')).toBe('2026-11-30T09:00') // Sat
    expect(resolveSnooze('nextMonday', '2026-11-29T22:00', '09:00')).toBe('2026-11-30T09:00') // Sun
    expect(resolveSnooze('nextMonday', '2026-12-02T10:00', '09:00')).toBe('2026-12-07T09:00') // Wed
  })

  it('from a Monday, Next Monday is a week later', () => {
    expect(resolveSnooze('nextMonday', '2026-11-30T08:00', '09:00')).toBe('2026-12-07T09:00')
  })

  it('falls back to 09:00 when the default time is not valid', () => {
    expect(resolveSnooze('tomorrow', '2026-12-03T10:00', 'late')).toBe('2026-12-04T09:00')
  })

  it('picks the personal default time over the workspace one', () => {
    expect(resolveDefaultTime('08:15', '09:00')).toBe('08:15')
    expect(resolveDefaultTime(null, '09:30')).toBe('09:30')
    expect(resolveDefaultTime('25:99', '09:30')).toBe('09:30')
  })
})

describe('snooze', () => {
  it('sets the snooze time, status and clears firedAt', () => {
    const r = snooze(rem({ firedAt: '2026-12-03T10:00:02' }), '2026-12-03T11:00:40', '2026-12-03T10:05:00')
    expect(r).toMatchObject({ status: 'snoozed', snoozedUntil: '2026-12-03T11:00', firedAt: null, updatedAt: '2026-12-03T10:05:00' })
  })

  it('needs a future time', () => {
    expect(snoozeError('2026-12-03T10:05', '2026-12-03T10:05')).toBe('Snooze until a time in the future.')
    expect(snoozeError('', '2026-12-03T10:05')).toBe('Pick a date and time.')
    expect(snoozeError('2026-12-03T10:06', '2026-12-03T10:05')).toBeNull()
    expect(() => snooze(rem(), '2026-12-01T10:00', '2026-12-03T10:05')).toThrow('future')
  })

  it('refuses a done reminder', () => {
    expect(() => snooze(rem({ status: 'done' }), '2026-12-05T10:00', '2026-12-03T10:05')).toThrow('Reopen')
  })
})

describe('complete and repeat', () => {
  const now = '2026-12-03T10:30:00'

  it('marks a one-off done with who and when, and returns no next occurrence', () => {
    const { done, next } = complete(rem({ status: 'snoozed', snoozedUntil: '2026-12-03T11:00' }), KAVITHA, now)
    expect(done).toMatchObject({ status: 'done', completedAt: now, completedBy: KAVITHA, snoozedUntil: null })
    expect(next).toBeNull()
  })

  it('completing a done reminder changes nothing', () => {
    const d = rem({ status: 'done' })
    expect(complete(d, KAVITHA, now)).toEqual({ done: d, next: null })
  })

  it('repeats daily', () => {
    expect(nextDueAt(rem({ repeat: 'daily', dueAt: '2026-12-31T10:00' }))).toBe('2027-01-01T10:00')
  })

  it('repeats weekly', () => {
    expect(nextDueAt(rem({ repeat: 'weekly', dueAt: '2026-12-01T10:30' }))).toBe('2026-12-08T10:30')
  })

  it('creates the next occurrence in the same series, open and unfired', () => {
    const first = rem({ repeat: 'weekly', dueAt: '2026-12-01T10:30', firedAt: '2026-12-01T10:30:02', notes: 'Call' })
    const { done, next } = complete(first, KAVITHA, now)
    expect(done.status).toBe('done')
    expect(next).toMatchObject({
      dueAt: '2026-12-08T10:30',
      seriesId: 'REM00001',
      status: 'open',
      firedAt: null,
      snoozedUntil: null,
      completedAt: null,
      completedBy: null,
      notes: 'Call',
      ownerId: KAVITHA,
      createdAt: now,
    })
    expect(next).not.toHaveProperty('no')
    // The occurrence after that stays in the same series.
    const second = { ...(next as object), no: 'REM00002' } as Reminder
    expect(complete(second, KAVITHA, now).next?.seriesId).toBe('REM00001')
  })

  it('clamps a monthly 31st to the end of short months and returns to the 31st', () => {
    const anchor = '2026-01-31T09:00'
    const feb = nextDueAt(rem({ repeat: 'monthly', dueAt: anchor }), anchor)
    expect(feb).toBe('2026-02-28T09:00')
    const mar = nextDueAt(rem({ repeat: 'monthly', dueAt: feb as string }), anchor)
    expect(mar).toBe('2026-03-31T09:00')
    const apr = nextDueAt(rem({ repeat: 'monthly', dueAt: mar as string }), anchor)
    expect(apr).toBe('2026-04-30T09:00')
  })

  it('clamps to 29 February in a leap year', () => {
    const anchor = '2028-01-31T09:00'
    expect(nextDueAt(rem({ repeat: 'monthly', dueAt: anchor }), anchor)).toBe('2028-02-29T09:00')
  })

  it('steps monthly across the year end', () => {
    expect(nextDueAt(rem({ repeat: 'monthly', dueAt: '2026-12-15T09:00' }))).toBe('2027-01-15T09:00')
  })

  it('steps from the reminder’s own day when its date was edited away from the pattern', () => {
    const anchor = '2026-01-31T09:00'
    expect(nextDueAt(rem({ repeat: 'monthly', dueAt: '2026-03-15T09:00' }), anchor)).toBe('2026-04-15T09:00')
  })

  it('repeats yearly, with 29 February going 28 Feb, 28 Feb, 29 Feb', () => {
    const anchor = '2028-02-29T09:00'
    const y1 = nextDueAt(rem({ repeat: 'yearly', dueAt: anchor }), anchor)
    expect(y1).toBe('2029-02-28T09:00')
    const y2 = nextDueAt(rem({ repeat: 'yearly', dueAt: y1 as string }), anchor)
    expect(y2).toBe('2030-02-28T09:00')
    const y3 = nextDueAt(rem({ repeat: 'yearly', dueAt: '2031-02-28T09:00' }), anchor)
    expect(y3).toBe('2032-02-29T09:00')
  })

  it('stops after repeatUntil (inclusive)', () => {
    expect(nextDueAt(rem({ repeat: 'daily', dueAt: '2026-12-03T10:00', repeatUntil: '2026-12-04' }))).toBe('2026-12-04T10:00')
    expect(nextDueAt(rem({ repeat: 'daily', dueAt: '2026-12-04T10:00', repeatUntil: '2026-12-04' }))).toBeNull()
    const { next } = complete(rem({ repeat: 'weekly', dueAt: '2026-12-01T10:00', repeatUntil: '2026-12-05' }), KAVITHA, now)
    expect(next).toBeNull()
  })

  it('never repeats a Never reminder', () => {
    expect(nextDueAt(rem({ repeat: 'never' }))).toBeNull()
  })

  it('steps from the due time, not from when it was completed', () => {
    const late = rem({ repeat: 'daily', dueAt: '2026-11-20T10:00' })
    expect(complete(late, KAVITHA, now).next?.dueAt).toBe('2026-11-21T10:00')
  })
})

describe('reopen', () => {
  it('opens a done reminder, clears completion, and fires again if it is past due', () => {
    const done = rem({ status: 'done', completedAt: '2026-12-03T10:30:00', completedBy: KAVITHA, firedAt: '2026-12-03T10:00:02' })
    expect(reopen(done, '2026-12-03T11:00:00')).toMatchObject({
      status: 'open',
      completedAt: null,
      completedBy: null,
      firedAt: null,
      updatedAt: '2026-12-03T11:00:00',
    })
  })

  it('leaves an open reminder alone, and does not touch an occurrence created by completing it', () => {
    const open = rem()
    expect(reopen(open, '2026-12-03T11:00:00')).toBe(open)
    // reopen() works on one reminder; the already created next occurrence is a separate row nothing here removes.
    const weekly = rem({ repeat: 'weekly' })
    const { done, next } = complete(weekly, KAVITHA, '2026-12-03T10:30:00')
    const reopened = reopen(done, '2026-12-03T11:00:00')
    expect(reopened.status).toBe('open')
    expect(next).not.toBeNull()
  })
})

describe('who can see, edit and assign', () => {
  const r = rem({ ownerId: BHUVANESWARI, assigneeId: KAVITHA })

  it('shows notes to the owner and the assignee only', () => {
    expect(canSeeNotes(r, BHUVANESWARI)).toBe(true)
    expect(canSeeNotes(r, KAVITHA)).toBe(true)
    expect(canSeeNotes(r, MURUGAN)).toBe(false)
  })

  it('redacts notes for everyone else, admins included', () => {
    expect(withNotesAccess(r, KAVITHA)).toMatchObject({ notes: r.notes, notesHidden: false })
    expect(withNotesAccess(r, MURUGAN)).toMatchObject({ notes: '', notesHidden: true })
  })

  it('lets the owner, the assignee and an admin edit; nobody else', () => {
    expect(canEdit(r, { id: BHUVANESWARI, role: 'Purchasing' })).toBe(true)
    expect(canEdit(r, { id: KAVITHA, role: 'Finance' })).toBe(true)
    expect(canEdit(r, { id: MURUGAN, role: 'Admin' })).toBe(true)
    expect(canEdit(r, { id: MURUGAN, role: 'Manager' })).toBe(false)
    expect(canEdit(r, { id: MURUGAN, role: 'Viewer' })).toBe(false)
  })

  it('always lets you assign to yourself', () => {
    expect(canAssignTo(kavitha, KAVITHA, { assignOthers: 'managers' })).toBe(true)
  })

  it('lets everyone assign to others when the workspace says everyone', () => {
    expect(canAssignTo(kavitha, MURUGAN, { assignOthers: 'everyone' })).toBe(true)
  })

  it('limits assigning to others to managers and admins when the workspace says managers', () => {
    expect(canAssignTo(kavitha, MURUGAN, { assignOthers: 'managers' })).toBe(false)
    expect(canAssignTo({ id: MURUGAN, role: 'Manager' }, KAVITHA, { assignOthers: 'managers' })).toBe(true)
    expect(canAssignTo({ id: 'USR00001', role: 'Admin' }, KAVITHA, { assignOthers: 'managers' })).toBe(true)
    expect(canAssignTo({ id: 'USR00001', role: 'Owner' }, KAVITHA, { assignOthers: 'managers' })).toBe(true)
  })
})

describe('views', () => {
  const now = '2026-12-03T10:00'
  const list = [
    rem({ no: 'REM00001', dueAt: '2026-12-02T10:00' }), // mine, overdue
    rem({ no: 'REM00002', dueAt: '2026-12-05T10:00' }), // mine, upcoming
    rem({ no: 'REM00003', status: 'snoozed', dueAt: '2026-12-01T10:00', snoozedUntil: '2026-12-04T09:00' }), // mine, snoozed (upcoming)
    rem({ no: 'REM00004', status: 'done', completedAt: '2026-12-02T09:00:00' }), // mine, done
    rem({ no: 'REM00005', ownerId: BHUVANESWARI, assigneeId: KAVITHA, dueAt: '2026-12-06T10:00' }), // assigned to me
    rem({ no: 'REM00006', ownerId: KAVITHA, assigneeId: MURUGAN, dueAt: '2026-12-06T10:00' }), // assigned by me
    rem({ no: 'REM00007', ownerId: BHUVANESWARI, assigneeId: MURUGAN }), // not mine at all
  ]
  const nos = (view: Parameters<typeof remindersForView>[1]) => remindersForView(list, view, KAVITHA, now).map((r) => r.no)

  it('Mine: assigned to me, not done, earliest first', () => {
    expect(nos('mine')).toEqual(['REM00001', 'REM00003', 'REM00002', 'REM00005'])
  })
  it('Overdue', () => expect(nos('overdue')).toEqual(['REM00001']))
  it('Upcoming', () => expect(nos('upcoming')).toEqual(['REM00003', 'REM00002', 'REM00005']))
  it('Snoozed', () => expect(nos('snoozed')).toEqual(['REM00003']))
  it('Done', () => expect(nos('done')).toEqual(['REM00004']))
  it('Assigned by me', () => expect(nos('assignedByMe')).toEqual(['REM00006']))
  it('All I can see leaves out other people’s reminders', () => {
    expect(nos('all')).not.toContain('REM00007')
    expect(nos('all')).toHaveLength(6)
  })
})

describe('delivery helpers', () => {
  it('derives the default delivery from the notification channel', () => {
    expect(reminderDeliveryFromChannel('In-app only')).toBe('in-app')
    expect(reminderDeliveryFromChannel('Email only')).toBe('email')
    expect(reminderDeliveryFromChannel('In-app + email')).toBe('both')
    expect(reminderDeliveryFromChannel(undefined)).toBe('both')
  })
  it('forces in-app while workspace email is off', () => {
    expect(effectiveDelivery('both', false)).toBe('in-app')
    expect(effectiveDelivery('both', true)).toBe('both')
  })
})

describe('validateReminder', () => {
  const exists = () => true
  const draft = {
    entityType: 'purchaseOrder',
    entityNo: 'PO00001',
    notes: 'Confirm dispatch',
    dueAt: '2026-12-03T10:00',
    assigneeId: KAVITHA,
    delivery: 'in-app' as const,
    repeat: 'never' as const,
    repeatUntil: null,
  }
  const ctx = { settings, actor: kavitha, recordExists: exists, knownType: () => true }

  it('accepts a complete draft, and a due time in the past', () => {
    expect(validateReminder(draft, ctx)).toEqual({})
    expect(validateReminder({ ...draft, dueAt: '2020-01-01T09:00' }, ctx)).toEqual({})
  })

  it('needs a linked record that exists', () => {
    expect(validateReminder({ ...draft, entityNo: '' }, ctx).entityNo).toMatch(/Choose the record/)
    expect(validateReminder({ ...draft, entityType: '' }, ctx).entityNo).toMatch(/Choose the record/)
    expect(validateReminder(draft, { ...ctx, recordExists: () => false }).entityNo).toMatch(/no longer exists/)
    expect(validateReminder(draft, { ...ctx, knownType: () => false }).entityNo).toMatch(/cannot have reminders/)
  })

  it('does not look for the record of an orphaned reminder', () => {
    expect(validateReminder({ ...draft, orphanedAt: '2026-12-01T08:00:00' }, { ...ctx, recordExists: () => false })).toEqual({})
  })

  it('needs a due date and time', () => {
    expect(validateReminder({ ...draft, dueAt: '' }, ctx).dueAt).toBeTruthy()
    expect(validateReminder({ ...draft, dueAt: '2026-12-03' }, ctx).dueAt).toBeTruthy()
  })

  it('limits notes to 1000 characters', () => {
    expect(validateReminder({ ...draft, notes: 'x'.repeat(1000) }, ctx).notes).toBeUndefined()
    expect(validateReminder({ ...draft, notes: 'x'.repeat(1001) }, ctx).notes).toMatch(/1000/)
  })

  it('refuses Email and Both when workspace email is off', () => {
    const off = { ...ctx, settings: { ...settings, emailEnabled: false } }
    expect(validateReminder({ ...draft, delivery: 'email' }, off).delivery).toMatch(/off/)
    expect(validateReminder({ ...draft, delivery: 'both' }, off).delivery).toMatch(/off/)
    expect(validateReminder({ ...draft, delivery: 'in-app' }, off).delivery).toBeUndefined()
    expect(validateReminder({ ...draft, delivery: 'both' }, ctx).delivery).toBeUndefined()
  })

  it('checks the end date against the first reminder, only when it repeats', () => {
    expect(validateReminder({ ...draft, repeat: 'weekly', repeatUntil: '2026-12-02' }, ctx).repeatUntil).toMatch(/before/)
    expect(validateReminder({ ...draft, repeat: 'weekly', repeatUntil: '2026-12-03' }, ctx).repeatUntil).toBeUndefined()
    expect(validateReminder({ ...draft, repeat: 'never', repeatUntil: '2026-12-02' }, ctx).repeatUntil).toBeUndefined()
  })

  it('checks who the reminder is assigned to', () => {
    expect(validateReminder({ ...draft, assigneeId: '' }, ctx).assigneeId).toBeTruthy()
    const managersOnly = { ...ctx, settings: { ...settings, assignOthers: 'managers' as const } }
    expect(validateReminder({ ...draft, assigneeId: MURUGAN }, managersOnly).assigneeId).toMatch(/managers and admins/)
    expect(validateReminder({ ...draft, assigneeId: MURUGAN }, ctx).assigneeId).toBeUndefined()
  })
})

describe('deleting a linked record', () => {
  const now = '2026-12-03T12:00:00'
  const list = [
    rem({ no: 'REM00001' }),
    rem({ no: 'REM00002', status: 'snoozed', snoozedUntil: '2026-12-04T09:00' }),
    rem({ no: 'REM00003', status: 'done' }),
    rem({ no: 'REM00004', orphanedAt: '2026-11-30T09:00:00' }),
    rem({ no: 'REM00005', entityNo: 'PO00002' }),
    rem({ no: 'REM00006', entityType: 'vendor', entityNo: 'PO00001' }),
  ]

  it('counts the record’s open and snoozed reminders, not done, orphaned or other records’', () => {
    expect(openRemindersFor(list, 'purchaseOrder', 'PO00001').map((r) => r.no)).toEqual(['REM00001', 'REM00002'])
    expect(openRemindersFor(list, 'purchaseOrder', 'PO00099')).toEqual([])
  })

  it('lists every reminder on a record, open first', () => {
    expect(remindersOn(list, 'purchaseOrder', 'PO00001').map((r) => r.no)).toEqual(['REM00001', 'REM00004', 'REM00002', 'REM00003'])
  })

  it('Keep: orphans every reminder on the record that is not orphaned yet', () => {
    const rows = orphanOnDelete(list, 'purchaseOrder', 'PO00001', now)
    expect(rows.map((r) => r.no)).toEqual(['REM00001', 'REM00002', 'REM00003'])
    for (const r of rows) expect(r).toMatchObject({ orphanedAt: now, updatedAt: now })
  })

  it('Delete with the record: open and snoozed are removed, done ones stay as orphaned history', () => {
    const { remove, orphan } = cascadeOnDelete(list, 'purchaseOrder', 'PO00001', now, kavitha)
    expect(remove.map((r) => r.no)).toEqual(['REM00001', 'REM00002'])
    expect(orphan.map((r) => r.no)).toEqual(['REM00003'])
    expect(orphan[0].orphanedAt).toBe(now)
  })

  it('Delete with the record never removes other people’s open reminders: they stay, orphaned', () => {
    const theirs = rem({ no: 'REM00007', ownerId: MURUGAN, assigneeId: MURUGAN })
    const withTheirs = [...list, theirs]
    const { remove, orphan } = cascadeOnDelete(withTheirs, 'purchaseOrder', 'PO00001', now, kavitha)
    expect(remove.map((r) => r.no)).toEqual(['REM00001', 'REM00002'])
    expect(orphan.map((r) => r.no).sort()).toEqual(['REM00003', 'REM00007'])
    // An admin decides for everyone's.
    const admin = cascadeOnDelete(withTheirs, 'purchaseOrder', 'PO00001', now, { id: 'USR00001', role: 'Admin' })
    expect(admin.remove.map((r) => r.no).sort()).toEqual(['REM00001', 'REM00002', 'REM00007'])
  })

  it('words the note about other people’s reminders', () => {
    expect(othersKeptText(0)).toBeNull()
    expect(othersKeptText(1)).toBe("1 reminder of other people's stays, marked deleted.")
    expect(othersKeptText(2)).toBe("2 reminders of other people's stay, marked deleted.")
  })

  it('words the dialog for one and for many', () => {
    expect(deleteDialogText('PO00051', 1)).toBe('PO00051 has 1 open reminder. What should happen to it?')
    expect(deleteDialogText('PO00051', 3)).toBe('PO00051 has 3 open reminders. What should happen to them?')
  })

  it('words the dialog for several records at once', () => {
    expect(bulkDeleteDialogText(['PO00051'], 2, 'purchase orders')).toBe('PO00051 has 2 open reminders. What should happen to them?')
    expect(bulkDeleteDialogText(['PO00051', 'PO00052', 'PO00053'], 5, 'purchase orders')).toBe(
      '3 purchase orders have 5 open reminders. What should happen to them?',
    )
  })
})

describe('occurrencesInRange', () => {
  it('returns nothing for non-repeating or done reminders', () => {
    expect(occurrencesInRange(rem({ repeat: 'never', dueAt: '2026-12-01T09:00' }), '2026-12-01', '2026-12-31')).toEqual([])
    expect(occurrencesInRange(rem({ repeat: 'daily', status: 'done', dueAt: '2026-12-01T09:00' }), '2026-12-01', '2026-12-31')).toEqual([])
  })

  it('projects daily and weekly occurrences inside [from, to], excluding the current one', () => {
    const daily = rem({ repeat: 'daily', dueAt: '2026-12-01T09:00' })
    expect(occurrencesInRange(daily, '2026-12-01', '2026-12-04')).toEqual([
      '2026-12-02T09:00',
      '2026-12-03T09:00',
      '2026-12-04T09:00',
    ])

    const weekly = rem({ repeat: 'weekly', dueAt: '2026-12-01T10:30' })
    expect(occurrencesInRange(weekly, '2026-12-10', '2026-12-29')).toEqual([
      '2026-12-15T10:30',
      '2026-12-22T10:30',
      '2026-12-29T10:30',
    ])
  })

  it('steps from dueAt even while snoozed and holds the month-end clamp from the original dueAt', () => {
    const snoozedWeekly = rem({
      repeat: 'weekly',
      dueAt: '2026-12-01T09:00',
      status: 'snoozed',
      snoozedUntil: '2026-12-03T11:00',
    })
    expect(occurrencesInRange(snoozedWeekly, '2026-12-01', '2026-12-16')).toEqual([
      '2026-12-08T09:00',
      '2026-12-15T09:00',
    ])

    const monthEnd = rem({ repeat: 'monthly', dueAt: '2026-01-31T09:00' })
    expect(occurrencesInRange(monthEnd, '2026-01-01', '2026-05-01')).toEqual([
      '2026-02-28T09:00',
      '2026-03-31T09:00',
      '2026-04-30T09:00',
    ])
  })

  it('stops at repeatUntil (inclusive) and enforces the cap (default 62)', () => {
    const bounded = rem({ repeat: 'daily', dueAt: '2026-12-01T09:00', repeatUntil: '2026-12-03' })
    expect(occurrencesInRange(bounded, '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-02T09:00',
      '2026-12-03T09:00',
    ])

    const daily = rem({ repeat: 'daily', dueAt: '2026-12-01T09:00' })
    expect(occurrencesInRange(daily, '2026-12-01', '2027-12-31')).toHaveLength(62)
    expect(occurrencesInRange(daily, '2026-12-01', '2027-12-31', 4)).toEqual([
      '2026-12-02T09:00',
      '2026-12-03T09:00',
      '2026-12-04T09:00',
      '2026-12-05T09:00',
    ])
  })
})

describe('reschedule', () => {
  it('moves dueAt, clears snooze and firedAt, and drops seconds', () => {
    const snoozed = rem({
      status: 'snoozed',
      dueAt: '2026-12-03T10:00',
      snoozedUntil: '2026-12-04T09:00',
      firedAt: '2026-12-03T10:00:05',
    })
    const moved = reschedule(snoozed, '2026-12-06T14:30:45', '2026-12-03T11:00:00')
    expect(moved).toMatchObject({
      dueAt: '2026-12-06T14:30',
      status: 'open',
      snoozedUntil: null,
      firedAt: null,
      updatedAt: '2026-12-03T11:00:00',
    })
  })

  it('refuses a done reminder', () => {
    expect(() => reschedule(rem({ status: 'done' }), '2026-12-06T10:00', '2026-12-03T11:00:00')).toThrow('can’t be moved')
    expect(() => reschedule(rem({ status: 'done' }), '2026-12-06T10:00', '2026-12-03T11:00:00')).toThrow('A done reminder can’t be moved.')
  })
})

describe('calendarTone and worstTone', () => {
  const now = '2026-12-03T10:00'

  it('maps each reminder state to its calendar tone', () => {
    expect(calendarTone(rem({ status: 'done', dueAt: '2026-11-01T09:00' }), now)).toBe('done')
    expect(calendarTone(rem({ status: 'open', dueAt: '2026-12-03T09:59' }), now)).toBe('overdue')
    expect(calendarTone(rem({ status: 'snoozed', dueAt: '2026-12-01T09:00', snoozedUntil: '2026-12-03T09:59' }), now)).toBe('overdue')
    expect(calendarTone(rem({ status: 'snoozed', dueAt: '2026-12-01T09:00', snoozedUntil: '2026-12-03T10:00' }), now)).toBe('snoozed')
    expect(calendarTone(rem({ status: 'open', dueAt: '2026-12-03T10:00' }), now)).toBe('open')
  })

  it('picks the worst tone in order overdue > open > snoozed > done, and null for empty', () => {
    expect(worstTone([], now)).toBeNull()
    const done = rem({ status: 'done', dueAt: '2026-11-01T09:00' })
    const snoozed = rem({ status: 'snoozed', snoozedUntil: '2026-12-04T09:00' })
    const open = rem({ status: 'open', dueAt: '2026-12-04T09:00' })
    const overdue = rem({ status: 'open', dueAt: '2026-12-02T09:00' })

    expect(worstTone([done], now)).toBe('done')
    expect(worstTone([done, snoozed], now)).toBe('snoozed')
    expect(worstTone([done, snoozed, open], now)).toBe('open')
    expect(worstTone([done, snoozed, open, overdue], now)).toBe('overdue')
  })
})
