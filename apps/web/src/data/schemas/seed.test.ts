/** Proves the demo seed matches the entity schemas (the store relies on it). */
import { api } from '@/data/api'
import { NUMBER_SEQUENCE_DOC_TYPES, numberSequenceSchema, reminderSchema } from '@/data/schemas'
import { seedReminders } from '@/data/seed/reminders'
import { validateSeries } from '@/domain/number-sequences'
import { recordCode, targetFor } from '@/domain/reminder-targets'
import { isOverdue, openRemindersFor } from '@/domain/reminders'
import { workspaceNow } from '@/lib/workspace-clock'

/** Per-user collections start empty: nothing to seed. */
const startsEmpty = new Set<string>(['savedViews', 'favorites'])

describe('seed data matches the schemas', () => {
  for (const name of Object.keys(api) as (keyof typeof api)[]) {
    it(name, async () => {
      const rows = await api[name].list()
      if (startsEmpty.has(name)) return expect(rows).toEqual([])
      expect(rows.length).toBeGreaterThan(0)
    })
  }
})

describe('seeded number sequences match existing documents', () => {
  it('seeds one valid active default per docType with next past every existing number', async () => {
    const [sequences, pos, prs, sos, invs, items, boms, aos, emps, rems] = await Promise.all([
      api.numberSequences.list(),
      api.purchaseOrders.list(),
      api.purchaseReceipts.list(),
      api.salesOrders.list(),
      api.salesInvoices.list(),
      api.items.list(),
      api.boms.list(),
      api.assemblyOrders.list(),
      api.employees.list(),
      api.reminders.list(),
    ])

    expect(sequences).toHaveLength(NUMBER_SEQUENCE_DOC_TYPES.length)
    for (const s of sequences) {
      expect(() => numberSequenceSchema.parse(s)).not.toThrow()
      expect(s.active).toBe(true)
      expect(s.isDefault).toBe(true)
      expect(validateSeries(s, sequences)).toEqual({})
    }

    const docsByType: Record<string, string[]> = {
      'purchase-order': pos.map((d) => d.no),
      'purchase-receipt': prs.map((d) => d.no),
      'sales-order': sos.map((d) => d.no),
      'sales-invoice': invs.map((d) => d.no),
      item: items.map((d) => d.no),
      bom: boms.map((d) => d.no),
      'assembly-order': aos.map((d) => d.no),
      employee: emps.map((d) => d.id),
      reminder: rems.map((d) => d.no),
    }

    for (const docType of NUMBER_SEQUENCE_DOC_TYPES) {
      const matches = sequences.filter((s) => s.docType === docType)
      expect(matches).toHaveLength(1)
      const seq = matches[0]
      const re = new RegExp(`^${seq.prefix}(\\d+)$`)
      const existingNums = docsByType[docType]
        .map((no) => re.exec(no)?.[1])
        .filter((v): v is string => !!v)
        .map((v) => Number.parseInt(v, 10))
      expect(seq.issued).toBe(existingNums.length)
      for (const n of existingNums) {
        expect(seq.next).toBeGreaterThan(n)
      }
      expect(seq.next).toBeGreaterThanOrEqual(seq.issued + 1)
    }
  })
})

describe('seeded reminders', () => {
  it('parse, reference existing users and, unless orphaned, existing records', async () => {
    const [users, rows] = await Promise.all([api.users.list(), api.reminders.list()])
    const userIds = new Set(users.map((u) => u.id))
    expect(rows.length).toBeGreaterThanOrEqual(8)
    for (const r of rows) {
      expect(() => reminderSchema.parse(r)).not.toThrow()
      expect(userIds.has(r.ownerId), `${r.no} owner`).toBe(true)
      expect(userIds.has(r.assigneeId), `${r.no} assignee`).toBe(true)
      const target = targetFor(r.entityType)
      expect(target, `${r.no} type ${r.entityType}`).toBeDefined()
      if (r.orphanedAt) continue
      const collection = api[target?.collection as keyof typeof api] as { list: () => Promise<unknown[]> }
      const codes = (await collection.list()).map((row) => recordCode(r.entityType, row))
      expect(codes, `${r.no} -> ${r.entityNo}`).toContain(r.entityNo)
    }
    expect(new Set(rows.map((r) => r.no)).size).toBe(rows.length)
  })

  it('covers the demo cases: overdue and upcoming for the demo user, snoozed, done, orphaned, repeating, private', async () => {
    const rows = await api.reminders.list()
    const me = 'USR00007'
    const now = workspaceNow()
    const mine = rows.filter((r) => r.assigneeId === me)
    expect(mine.some((r) => isOverdue(r, now) && r.firedAt === null && r.status === 'open')).toBe(true)
    expect(mine.some((r) => r.status === 'open' && r.dueAt > now)).toBe(true)
    expect(rows.some((r) => r.status === 'snoozed' && (r.snoozedUntil ?? '') > now)).toBe(true)
    expect(rows.some((r) => r.status === 'done' && r.completedBy)).toBe(true)
    expect(rows.some((r) => r.orphanedAt)).toBe(true)
    expect(rows.some((r) => r.repeat === 'weekly')).toBe(true)
    expect(rows.some((r) => r.ownerId !== me && r.assigneeId === me)).toBe(true)
    expect(rows.some((r) => r.ownerId !== me && r.assigneeId !== me)).toBe(true)
    expect(rows.some((r) => r.ownerId === me && r.assigneeId !== me)).toBe(true)
    // PO00001 has two open reminders (the demo for the record panel and the delete dialog).
    expect(openRemindersFor(rows, 'purchaseOrder', 'PO00001')).toHaveLength(2)
  })

  it('moves with the date it is read on', () => {
    const a = seedReminders(new Date(2026, 11, 3, 9, 0))
    const b = seedReminders(new Date(2027, 2, 10, 9, 0))
    expect(a.find((r) => r.no === 'REM00001')?.dueAt).toBe('2026-12-08T10:00')
    expect(b.find((r) => r.no === 'REM00001')?.dueAt).toBe('2027-03-15T10:00')
    expect(a.find((r) => r.no === 'REM00002')?.dueAt).toBe('2026-12-07T10:30')
  })
})
