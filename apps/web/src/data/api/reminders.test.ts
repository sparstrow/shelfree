import { api } from '@/data/api'
import { REMINDER_SETTINGS_DEFAULTS, type ReminderActor } from '@/domain/reminders'
import { ReminderError, type ReminderInput, remindersApi } from './reminders'
import { settingsApi } from './settings'

const NOW = '2026-12-03T10:00:00'
const kavitha: ReminderActor = { id: 'USR00007', role: 'Finance' }
const bhuvaneswari: ReminderActor = { id: 'USR00006', role: 'Purchasing' }
const murugan: ReminderActor = { id: 'USR00002', role: 'Manager' }
const karthik: ReminderActor = { id: 'USR00001', role: 'Admin' }

const input = (over: Partial<ReminderInput> = {}): ReminderInput => ({
  entityType: 'purchaseOrder',
  entityNo: 'PO00001',
  notes: 'Chase the lids',
  dueAt: '2026-12-03T11:00',
  assigneeId: kavitha.id,
  delivery: 'in-app',
  repeat: 'never',
  repeatUntil: null,
  ...over,
})

beforeEach(async () => {
  localStorage.clear()
  await Promise.all([api.reminders.reset(), api.numberSequences.reset()])
  // The seeded reminders carry dates relative to today; start every test from an empty list.
  for (const r of await api.reminders.list()) await api.reminders.remove(r.no)
})

describe('create', () => {
  it('issues numbers from the reminder series, one after another', async () => {
    const a = await remindersApi.create(kavitha, input(), NOW)
    const b = await remindersApi.create(kavitha, input({ notes: 'Second' }), NOW)
    expect(a.no).toMatch(/^REM\d{5}$/)
    expect(Number(b.no.slice(3))).toBe(Number(a.no.slice(3)) + 1)
    const series = (await api.numberSequences.list()).find((s) => s.docType === 'reminder')
    expect(series?.issued).toBeGreaterThanOrEqual(2)
  })

  it('makes the actor the owner, snapshots the record title, and stamps it', async () => {
    const r = await remindersApi.create(kavitha, input({ assigneeId: bhuvaneswari.id }), NOW)
    expect(r).toMatchObject({
      ownerId: kavitha.id,
      assigneeId: bhuvaneswari.id,
      entityLabel: 'Kailash Ceramics Works',
      status: 'open',
      firedAt: null,
      createdAt: NOW,
      orphanedAt: null,
    })
  })

  it('keeps a due time in the past (it fires at once) and trims the notes', async () => {
    const r = await remindersApi.create(kavitha, input({ dueAt: '2020-01-01T09:00:30', notes: '  hi  ' }), NOW)
    expect(r.dueAt).toBe('2020-01-01T09:00')
    expect(r.notes).toBe('hi')
  })

  it('refuses a missing record, long notes and an assignment the workspace does not allow', async () => {
    await expect(remindersApi.create(kavitha, input({ entityNo: 'PO99999' }), NOW)).rejects.toMatchObject({
      errors: { entityNo: expect.stringMatching(/no longer exists/) },
    })
    await expect(remindersApi.create(kavitha, input({ notes: 'x'.repeat(1001) }), NOW)).rejects.toBeInstanceOf(ReminderError)
    await settingsApi.updateReminders({ ...REMINDER_SETTINGS_DEFAULTS, assignOthers: 'managers' })
    await expect(remindersApi.create(kavitha, input({ assigneeId: murugan.id }), NOW)).rejects.toMatchObject({
      errors: { assigneeId: expect.any(String) },
    })
    await expect(remindersApi.create(murugan, input({ assigneeId: kavitha.id }), NOW)).resolves.toBeDefined()
  })

  it('refuses email delivery while workspace email is off', async () => {
    await settingsApi.updateReminders({ ...REMINDER_SETTINGS_DEFAULTS, emailEnabled: false })
    await expect(remindersApi.create(kavitha, input({ delivery: 'both' }), NOW)).rejects.toMatchObject({
      errors: { delivery: expect.any(String) },
    })
  })

  it('works for every kind of record, including employees keyed by id', async () => {
    const emp = (await api.employees.list())[0]
    const r = await remindersApi.create(kavitha, input({ entityType: 'employee', entityNo: emp.id }), NOW)
    expect(r.entityLabel).toBe(emp.name)
  })

  it('adds the reminder series when an older store has none', async () => {
    for (const s of await api.numberSequences.list()) if (s.docType === 'reminder') await api.numberSequences.remove(s.id)
    expect((await api.numberSequences.list()).some((s) => s.docType === 'reminder')).toBe(false)
    const r = await remindersApi.create(kavitha, input(), NOW)
    expect(r.no).toMatch(/^REM\d{5}$/)
    expect((await api.numberSequences.list()).filter((s) => s.docType === 'reminder')).toHaveLength(1)
  })
})

describe('visibility', () => {
  it('lists only reminders the person owns or is assigned', async () => {
    const mine = await remindersApi.create(kavitha, input(), NOW)
    const assigned = await remindersApi.create(bhuvaneswari, input({ assigneeId: kavitha.id }), NOW)
    const other = await remindersApi.create(bhuvaneswari, input({ assigneeId: murugan.id }), NOW)
    const list = await remindersApi.list(kavitha, 'all', NOW)
    expect(list.map((r) => r.no).sort()).toEqual([mine.no, assigned.no].sort())
    expect(list.every((r) => !r.notesHidden && r.notes !== '')).toBe(true)
    expect(await remindersApi.get(kavitha, other.no)).toBeNull()
    expect((await remindersApi.get(kavitha, assigned.no))?.notes).toBe('Chase the lids')
  })

  it('shows every reminder on a record in its panel but redacts notes for people who are neither owner nor assignee', async () => {
    const mine = await remindersApi.create(kavitha, input({ notes: 'My note' }), NOW)
    const other = await remindersApi.create(bhuvaneswari, input({ notes: 'Private thing', assigneeId: murugan.id }), NOW)
    const panel = await remindersApi.forRecord(kavitha, 'purchaseOrder', 'PO00001')
    expect(panel.map((r) => r.no).sort()).toEqual([mine.no, other.no].sort())
    expect(panel.find((r) => r.no === mine.no)).toMatchObject({ notes: 'My note', notesHidden: false })
    expect(panel.find((r) => r.no === other.no)).toMatchObject({ notes: '', notesHidden: true })
    // An admin does not get other people's notes either.
    const adminPanel = await remindersApi.forRecord(karthik, 'purchaseOrder', 'PO00001')
    expect(adminPanel.every((r) => r.notesHidden)).toBe(true)
    // The assignee sees the note.
    const assigneePanel = await remindersApi.forRecord(murugan, 'purchaseOrder', 'PO00001')
    expect(assigneePanel.find((r) => r.no === other.no)?.notes).toBe('Private thing')
  })

  it('returns the bell due reminders for the assignee only', async () => {
    const due = await remindersApi.create(kavitha, input({ dueAt: '2026-12-03T09:00' }), NOW)
    await remindersApi.create(kavitha, input({ dueAt: '2026-12-04T09:00' }), NOW)
    await remindersApi.create(kavitha, input({ dueAt: '2026-12-03T09:00', assigneeId: murugan.id }), NOW)
    expect((await remindersApi.due(kavitha, NOW)).map((r) => r.no)).toEqual([due.no])
  })

  it('lets only the owner, the assignee or an admin change a reminder', async () => {
    const r = await remindersApi.create(bhuvaneswari, input({ assigneeId: murugan.id }), NOW)
    await expect(remindersApi.update(kavitha, r.no, input(), NOW)).rejects.toBeInstanceOf(ReminderError)
    await expect(remindersApi.complete(kavitha, r.no, NOW)).rejects.toBeInstanceOf(ReminderError)
    await expect(remindersApi.remove(kavitha, r.no)).rejects.toBeInstanceOf(ReminderError)
    await expect(remindersApi.update(murugan, r.no, input({ assigneeId: murugan.id }), NOW)).resolves.toBeDefined()
    await expect(remindersApi.reopen(karthik, r.no, NOW)).resolves.toBeDefined()
  })
})

describe('update, snooze, complete, reopen', () => {
  it('rescheduling reopens a snoozed reminder and lets it fire again', async () => {
    const r = await remindersApi.create(kavitha, input({ dueAt: '2026-12-03T09:00' }), NOW)
    await remindersApi.markFired([r.no], '2026-12-03T09:00:05')
    await remindersApi.snooze(kavitha, r.no, '2026-12-03T10:30', NOW)
    const edited = await remindersApi.update(kavitha, r.no, input({ dueAt: '2026-12-05T10:00', notes: 'Moved' }), NOW)
    expect(edited).toMatchObject({
      dueAt: '2026-12-05T10:00',
      status: 'open',
      snoozedUntil: null,
      firedAt: null,
      notes: 'Moved',
      ownerId: kavitha.id,
    })
  })

  it('snoozes into the future only', async () => {
    const r = await remindersApi.create(kavitha, input(), NOW)
    await expect(remindersApi.snooze(kavitha, r.no, '2026-12-03T09:00', NOW)).rejects.toBeInstanceOf(ReminderError)
    const s = await remindersApi.snooze(kavitha, r.no, '2026-12-03T11:30', NOW)
    expect(s).toMatchObject({ status: 'snoozed', snoozedUntil: '2026-12-03T11:30' })
  })

  it('reschedules a snoozed or fired reminder back to open and refuses non-editors or done ones', async () => {
    const r = await remindersApi.create(kavitha, input({ dueAt: '2026-12-03T09:00' }), NOW)
    await remindersApi.markFired([r.no], '2026-12-03T09:00:05')
    await remindersApi.snooze(kavitha, r.no, '2026-12-03T10:30', NOW)
    const moved = await remindersApi.reschedule(kavitha, r.no, '2026-12-08T14:30:20', NOW)
    expect(moved).toMatchObject({
      dueAt: '2026-12-08T14:30',
      status: 'open',
      snoozedUntil: null,
      firedAt: null,
      updatedAt: NOW,
    })

    const others = await remindersApi.create(bhuvaneswari, input({ assigneeId: murugan.id }), NOW)
    await expect(remindersApi.reschedule(kavitha, others.no, '2026-12-09T10:00', NOW)).rejects.toBeInstanceOf(ReminderError)

    await remindersApi.complete(kavitha, moved.no, NOW)
    await expect(remindersApi.reschedule(kavitha, moved.no, '2026-12-10T10:00', NOW)).rejects.toBeInstanceOf(ReminderError)
  })

  it('complete on a weekly reminder writes two rows: the done one and the next occurrence', async () => {
    const first = await remindersApi.create(kavitha, input({ dueAt: '2026-12-01T10:30', repeat: 'weekly' }), NOW)
    const before = (await api.reminders.list()).length
    const { done, next } = await remindersApi.complete(kavitha, first.no, NOW)
    expect(done).toMatchObject({ status: 'done', completedBy: kavitha.id, completedAt: NOW })
    expect(next).toMatchObject({ dueAt: '2026-12-08T10:30', status: 'open', seriesId: first.no, entityNo: 'PO00001' })
    expect(next?.no).not.toBe(first.no)
    expect((await api.reminders.list()).length).toBe(before + 1)
  })

  it('does not stack a duplicate occurrence when a reopened reminder is completed again', async () => {
    const first = await remindersApi.create(kavitha, input({ dueAt: '2026-12-01T10:30', repeat: 'weekly' }), NOW)
    await remindersApi.complete(kavitha, first.no, NOW)
    await remindersApi.reopen(kavitha, first.no, NOW)
    const again = await remindersApi.complete(kavitha, first.no, NOW)
    expect(again.next).toBeNull()
    expect((await api.reminders.list()).filter((r) => r.status === 'open')).toHaveLength(1)
  })

  it('keeps the month-end clamp from the first due date of the series across completions', async () => {
    const jan = await remindersApi.create(kavitha, input({ dueAt: '2026-01-31T09:00', repeat: 'monthly' }), NOW)
    const feb = (await remindersApi.complete(kavitha, jan.no, NOW)).next
    expect(feb?.dueAt).toBe('2026-02-28T09:00')
    const mar = (await remindersApi.complete(kavitha, feb?.no as string, NOW)).next
    expect(mar?.dueAt).toBe('2026-03-31T09:00')
  })

  it('writes no next occurrence past the end date', async () => {
    const r = await remindersApi.create(
      kavitha,
      input({ dueAt: '2026-12-01T10:30', repeat: 'weekly', repeatUntil: '2026-12-05' }),
      NOW,
    )
    expect((await remindersApi.complete(kavitha, r.no, NOW)).next).toBeNull()
  })

  it('reopens a done reminder', async () => {
    const r = await remindersApi.create(kavitha, input(), NOW)
    await remindersApi.complete(kavitha, r.no, NOW)
    expect((await remindersApi.reopen(kavitha, r.no, NOW)).status).toBe('open')
  })

  it('deletes', async () => {
    const r = await remindersApi.create(kavitha, input(), NOW)
    await remindersApi.remove(kavitha, r.no)
    expect(await api.reminders.get(r.no)).toBeNull()
  })

  it('stamps firedAt for delivered reminders and leaves done ones alone', async () => {
    const a = await remindersApi.create(kavitha, input({ dueAt: '2026-12-03T09:00' }), NOW)
    const b = await remindersApi.create(kavitha, input({ dueAt: '2026-12-03T09:00' }), NOW)
    await remindersApi.complete(kavitha, b.no, NOW)
    await remindersApi.markFired([a.no, b.no], '2026-12-03T10:00:01')
    expect((await api.reminders.get(a.no))?.firedAt).toBe('2026-12-03T10:00:01')
    expect((await api.reminders.get(b.no))?.firedAt).toBeNull()
  })
})

describe('when the linked record is deleted', () => {
  async function setup() {
    const open = await remindersApi.create(kavitha, input(), NOW)
    const snoozed = await remindersApi.create(kavitha, input(), NOW)
    await remindersApi.snooze(kavitha, snoozed.no, '2026-12-04T09:00', NOW)
    const done = await remindersApi.create(kavitha, input(), NOW)
    await remindersApi.complete(kavitha, done.no, NOW)
    const elsewhere = await remindersApi.create(kavitha, input({ entityNo: 'PO00002' }), NOW)
    return { open, snoozed, done, elsewhere }
  }

  it('Keep: orphans every reminder on the record and Undo restores them', async () => {
    const { open, done, elsewhere } = await setup()
    const before = await remindersApi.orphanFor('purchaseOrder', 'PO00001', '2026-12-03T12:00:00')
    expect(before).toHaveLength(3)
    expect((await api.reminders.get(open.no))?.orphanedAt).toBe('2026-12-03T12:00:00')
    expect((await api.reminders.get(done.no))?.orphanedAt).toBe('2026-12-03T12:00:00')
    expect((await api.reminders.get(elsewhere.no))?.orphanedAt).toBeNull()
    await remindersApi.restore(before)
    expect((await api.reminders.get(open.no))?.orphanedAt).toBeNull()
  })

  it('Delete with the record: open and snoozed go, done stays orphaned, and Undo brings it all back', async () => {
    const { open, snoozed, done } = await setup()
    const result = await remindersApi.removeFor(kavitha, 'purchaseOrder', 'PO00001', '2026-12-03T12:00:00')
    expect(result.removed.map((r) => r.no).sort()).toEqual([open.no, snoozed.no].sort())
    expect(await api.reminders.get(open.no)).toBeNull()
    expect(await api.reminders.get(snoozed.no)).toBeNull()
    expect((await api.reminders.get(done.no))?.orphanedAt).toBe('2026-12-03T12:00:00')
    await remindersApi.restore([...result.removed, ...result.orphanedBefore])
    expect((await api.reminders.get(open.no))?.status).toBe('open')
    expect((await api.reminders.get(snoozed.no))?.status).toBe('snoozed')
    expect((await api.reminders.get(done.no))?.orphanedAt).toBeNull()
  })

  it('openOn counts open and snoozed reminders on the given records, without notes', async () => {
    const { open, snoozed } = await setup()
    const found = await remindersApi.openOn(kavitha, 'purchaseOrder', ['PO00001', 'PO00009'])
    expect(found.map((r) => r.no).sort()).toEqual([open.no, snoozed.no].sort())
    expect(found.every((r) => r.entityNo === 'PO00001' && r.yours && !('notes' in r))).toBe(true)
    expect(await remindersApi.openOn(kavitha, 'vendor', ['PO00001'])).toEqual([])
  })

  it('openOn marks other people’s reminders, and Delete with the record keeps them, orphaned', async () => {
    const { open } = await setup()
    const theirs = await remindersApi.create(murugan, input({ assigneeId: murugan.id }), NOW)
    const found = await remindersApi.openOn(kavitha, 'purchaseOrder', ['PO00001'])
    expect(found.find((r) => r.no === theirs.no)?.yours).toBe(false)
    expect(found.find((r) => r.no === open.no)?.yours).toBe(true)
    const result = await remindersApi.removeFor(kavitha, 'purchaseOrder', 'PO00001', '2026-12-03T12:00:00')
    expect(result.removed.map((r) => r.no)).not.toContain(theirs.no)
    expect((await api.reminders.get(theirs.no))?.orphanedAt).toBe('2026-12-03T12:00:00')
    await remindersApi.restore([...result.removed, ...result.orphanedBefore])
    expect((await api.reminders.get(theirs.no))?.orphanedAt).toBeNull()
  })

  it('does nothing when the record has no reminders', async () => {
    expect(await remindersApi.orphanFor('purchaseOrder', 'PO00009')).toEqual([])
    expect(await remindersApi.removeFor(kavitha, 'purchaseOrder', 'PO00009')).toEqual({ removed: [], orphanedBefore: [] })
  })
})
