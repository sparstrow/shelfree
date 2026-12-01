/**
 * Reminders — the data seam. Every call is one future endpoint (see docs/superpowers/specs/2026-11-28-reminders.md):
 * `GET /reminders?view=&entity_type=&entity_no=`, `POST /reminders`, `PATCH /reminders/:no`,
 * `POST /reminders/:no/snooze|complete|reopen`, `DELETE /reminders/:no`.
 *
 * The caller (the signed-in person) is passed as `actor`; on the backend it comes from the session and never
 * from the request. Visibility lives HERE and not in the screens, so the backend swap keeps it: lists return
 * only reminders the actor owns or is assigned, and a record's panel returns every reminder on the record
 * with the notes removed for people who are neither (admins included). Business rules are the pure
 * functions in `domain/reminders.ts`. Times are wall-clock strings in the workspace time zone (`workspaceNow`).
 */
import type { Reminder, ReminderRepeat } from '@/data/schemas'
import { numberSequenceSchema } from '@/data/schemas'
import { seedNumberSequences } from '@/data/seed/number-sequences'
import { nextSequenceId } from '@/domain/number-sequences'
import { targetFor, recordTitle } from '@/domain/reminder-targets'
import {
  type NewReminder,
  type ReminderActor,
  type ReminderDraft,
  type ReminderRow,
  type ReminderViewId,
  type Stamp,
  canEdit,
  complete,
  remindersForView,
  remindersOn,
  reopen,
  reschedule,
  snooze,
  toMinute,
  validateReminder,
  withNotesAccess,
  canSeeNotes,
  cascadeOnDelete,
  orphanOnDelete,
  isDue,
  openRemindersFor,
  sortReminders,
} from '@/domain/reminders'
import { CommandError, issueNumber } from './commands'
import { type CollectionName, api } from './index'
import { settingsApi } from './settings'
import { workspaceNow } from '@/lib/workspace-clock'

/** A refused save: `errors` maps a field (`entityNo`, `dueAt`, `notes`, `assigneeId`, `delivery`, `repeatUntil`) to its message. */
export class ReminderError extends CommandError {
  readonly errors: Record<string, string>
  constructor(message: string, errors: Record<string, string> = {}) {
    super(message)
    this.name = 'ReminderError'
    this.errors = errors
  }
}

/** The fields a person fills in when creating or editing a reminder. */
export type ReminderInput = Omit<ReminderDraft, 'orphanedAt'>

const nowStamp = (): Stamp => workspaceNow()

/** Number series for reminders from an older browser store may be missing: add the default one. */
async function ensureSeries(): Promise<void> {
  const all = await api.numberSequences.list()
  if (all.some((s) => s.docType === 'reminder')) return
  const seeded = seedNumberSequences().find((s) => s.docType === 'reminder')
  if (!seeded) return
  await api.numberSequences.upsert(numberSequenceSchema.parse({ ...seeded, id: nextSequenceId(all) }))
}

async function issueReminderNumber(): Promise<string> {
  await ensureSeries()
  return issueNumber('reminder')
}

/** The linked record, read from its own collection, and its one-line title. */
async function readRecord(entityType: string, entityNo: string): Promise<{ exists: boolean; title: string }> {
  const target = targetFor(entityType)
  if (!target || !entityNo) return { exists: false, title: '' }
  const collection = api[target.collection as CollectionName] as { get: (id: string) => Promise<unknown> }
  const row = await collection.get(entityNo)
  if (!row) return { exists: false, title: '' }
  const vendors =
    target.type === 'purchaseOrder' || target.type === 'purchaseReceipt' ? await api.vendors.list() : []
  const title = recordTitle(entityType, row, { vendor: (no) => vendors.find((v) => v.no === no)?.name })
  return { exists: true, title }
}

async function validate(draft: ReminderDraft, actor: ReminderActor): Promise<{ title: string }> {
  const [settings, record] = await Promise.all([settingsApi.get(), readRecord(draft.entityType, draft.entityNo)])
  const errors = validateReminder(draft, {
    settings: settings.reminders,
    actor,
    recordExists: () => record.exists,
    knownType: (type) => !!targetFor(type),
  })
  const first = Object.values(errors)[0]
  if (first) throw new ReminderError(first, errors)
  return { title: record.title }
}

function normalize(input: ReminderInput): ReminderInput {
  const repeat: ReminderRepeat = input.repeat
  return {
    ...input,
    notes: input.notes.trim(),
    dueAt: toMinute(input.dueAt),
    repeatUntil: repeat === 'never' ? null : input.repeatUntil || null,
  }
}

async function load(no: string): Promise<Reminder> {
  const found = await api.reminders.get(no)
  if (!found) throw new ReminderError(`Reminder ${no} not found.`)
  return found
}

function requireEdit(r: Reminder, actor: ReminderActor): void {
  if (!canEdit(r, actor)) throw new ReminderError('You can only change reminders you own or that are assigned to you.')
}

export const remindersApi = {
  /**
   * My reminders in one of the page's views (default: everything I own or am assigned).
   * `GET /reminders?view=`. Only reminders the actor owns or is assigned come back, notes intact.
   */
  list: async (actor: ReminderActor, view: ReminderViewId = 'all', now: Stamp = nowStamp()): Promise<ReminderRow[]> => {
    const all = await api.reminders.list()
    return remindersForView(all, view, actor.id, now).map((r) => withNotesAccess(r, actor.id))
  },

  /**
   * Every reminder on a record, open first, for the record's Reminders panel.
   * `GET /reminders?entity_type=&entity_no=`. Notes are removed (`notesHidden`) unless the actor owns the
   * reminder or is its assignee — an admin does not get others' notes.
   */
  forRecord: async (actor: ReminderActor, entityType: string, entityNo: string): Promise<ReminderRow[]> => {
    const all = await api.reminders.list()
    return remindersOn(all, entityType, entityNo).map((r) => withNotesAccess(r, actor.id))
  },

  /**
   * My reminders that are waiting to be acted on and whose time has come (the bell's overdue + due),
   * earliest first. `GET /reminders?view=due`.
   */
  due: async (actor: ReminderActor, now: Stamp = nowStamp()): Promise<ReminderRow[]> => {
    const all = await api.reminders.list()
    const mine = all.filter((r) => r.assigneeId === actor.id && isDue(r, now))
    return sortReminders(mine).map((r) => withNotesAccess(r, actor.id))
  },

  /** One reminder, or null when it does not exist or the actor neither owns it nor is assigned. */
  get: async (actor: ReminderActor, no: string): Promise<ReminderRow | null> => {
    const r = await api.reminders.get(no)
    return r && canSeeNotes(r, actor.id) ? withNotesAccess(r, actor.id) : null
  },

  /** `POST /reminders`. The actor becomes the owner; the number comes from the `reminder` series. */
  create: async (actor: ReminderActor, input: ReminderInput, now: Stamp = nowStamp()): Promise<Reminder> => {
    const clean = normalize(input)
    const { title } = await validate(clean, actor)
    const no = await issueReminderNumber()
    const created: Reminder = {
      no,
      entityType: clean.entityType,
      entityNo: clean.entityNo,
      entityLabel: title,
      notes: clean.notes,
      dueAt: clean.dueAt,
      ownerId: actor.id,
      assigneeId: clean.assigneeId,
      delivery: clean.delivery,
      repeat: clean.repeat,
      repeatUntil: clean.repeatUntil,
      seriesId: null,
      status: 'open',
      snoozedUntil: null,
      firedAt: null,
      completedAt: null,
      completedBy: null,
      orphanedAt: null,
      createdAt: now,
      updatedAt: now,
    }
    return api.reminders.upsert(created)
  },

  /**
   * `PATCH /reminders/:no`. Owner, assignee or an admin. Changing the due time reopens a snoozed reminder and
   * lets it fire again at the new time; the owner never changes.
   */
  update: async (actor: ReminderActor, no: string, input: ReminderInput, now: Stamp = nowStamp()): Promise<Reminder> => {
    const current = await load(no)
    requireEdit(current, actor)
    const clean = normalize(input)
    const { title } = await validate({ ...clean, orphanedAt: current.orphanedAt }, actor)
    const dueChanged = clean.dueAt !== current.dueAt
    const rescheduled = dueChanged && current.status !== 'done'
    const next: Reminder = {
      ...current,
      entityType: clean.entityType,
      entityNo: clean.entityNo,
      // An orphan keeps the label it had; a live record's title is read again.
      entityLabel: current.orphanedAt ? current.entityLabel : title || current.entityLabel,
      notes: clean.notes,
      dueAt: clean.dueAt,
      assigneeId: clean.assigneeId,
      delivery: clean.delivery,
      repeat: clean.repeat,
      repeatUntil: clean.repeatUntil,
      ...(rescheduled ? { status: 'open' as const, snoozedUntil: null, firedAt: null } : {}),
      updatedAt: now,
    }
    return api.reminders.upsert(next)
  },

  /** `POST /reminders/:no/snooze`. `until` must be in the future. */
  snooze: async (actor: ReminderActor, no: string, until: Stamp, now: Stamp = nowStamp()): Promise<Reminder> => {
    const current = await load(no)
    requireEdit(current, actor)
    try {
      return await api.reminders.upsert(snooze(current, until, now))
    } catch (e) {
      throw e instanceof ReminderError ? e : new ReminderError(e instanceof Error ? e.message : 'Cannot snooze this reminder.')
    }
  },

  /** `POST /reminders/:no/reschedule`. Moves the due time, clears snooze and `firedAt`; refuses done reminders. */
  reschedule: async (actor: ReminderActor, no: string, dueAt: Stamp, now: Stamp = nowStamp()): Promise<Reminder> => {
    const current = await load(no)
    requireEdit(current, actor)
    try {
      return await api.reminders.upsert(reschedule(current, dueAt, now))
    } catch (e) {
      throw e instanceof ReminderError ? e : new ReminderError(e instanceof Error ? e.message : 'Cannot reschedule this reminder.')
    }
  },

  /**
   * `POST /reminders/:no/complete`. Marks it done and, for a repeating reminder, writes the next occurrence
   * (numbered, same series) in the same call — unless it would pass the end date or that occurrence already exists.
   */
  complete: async (
    actor: ReminderActor,
    no: string,
    now: Stamp = nowStamp(),
  ): Promise<{ done: Reminder; next: Reminder | null }> => {
    const all = await api.reminders.list()
    const current = all.find((r) => r.no === no)
    if (!current) throw new ReminderError(`Reminder ${no} not found.`)
    requireEdit(current, actor)
    const seriesNo = current.seriesId ?? current.no
    const anchor = all.find((r) => r.no === seriesNo)?.dueAt
    const result = complete(current, actor.id, now, anchor)
    let next: NewReminder | null = result.next
    // Reopening and completing again must not stack a second copy of the same occurrence.
    if (next && all.some((r) => r.no !== no && (r.seriesId ?? r.no) === seriesNo && r.dueAt === next?.dueAt && r.status !== 'done')) {
      next = null
    }
    const done = await api.reminders.upsert(result.done)
    const created = next ? await api.reminders.upsert({ ...next, no: await issueReminderNumber() }) : null
    return { done, next: created }
  },

  /** `POST /reminders/:no/reopen`. A next occurrence already created is left alone. */
  reopen: async (actor: ReminderActor, no: string, now: Stamp = nowStamp()): Promise<Reminder> => {
    const current = await load(no)
    requireEdit(current, actor)
    return api.reminders.upsert(reopen(current, now))
  },

  /** `DELETE /reminders/:no`. */
  remove: async (actor: ReminderActor, no: string): Promise<void> => {
    const current = await load(no)
    requireEdit(current, actor)
    await api.reminders.remove(no)
  },

  /**
   * In-app delivery has happened (toast shown, or email-only counted): stamp `firedAt` so a reload does not
   * deliver again. Written BEFORE the toast. Done reminders are ignored. Returns the updated rows.
   */
  markFired: async (nos: readonly string[], now: Stamp = nowStamp()): Promise<Reminder[]> => {
    if (nos.length === 0) return []
    const all = await api.reminders.list()
    const rows = all.filter((r) => nos.includes(r.no) && r.status !== 'done').map((r) => ({ ...r, firedAt: now }))
    return rows.length ? api.reminders.upsertMany(rows) : []
  },

  /**
   * The record is being deleted and its reminders are kept: every reminder on it is marked orphaned.
   * Returns the rows as they were before, for Undo (`restore`).
   */
  orphanFor: async (entityType: string, entityNo: string, now: Stamp = nowStamp()): Promise<Reminder[]> => {
    const all = await api.reminders.list()
    const orphaned = orphanOnDelete(all, entityType, entityNo, now)
    if (orphaned.length === 0) return []
    const before = orphaned.map((o) => all.find((r) => r.no === o.no) as Reminder)
    await api.reminders.upsertMany(orphaned)
    return before
  },

  /**
   * The open and snoozed reminders (not orphaned) on any of these records — what the delete dialog counts.
   * `yours` marks the ones the actor may change (`canEdit`); only those are decided by the delete question, the
   * rest always stay, orphaned. Only the number and record come back, never the notes.
   * `GET /reminders?entity_type=&entity_no[]=&open=true`.
   */
  openOn: async (
    actor: ReminderActor,
    entityType: string,
    entityNos: readonly string[],
  ): Promise<{ no: string; entityNo: string; yours: boolean }[]> => {
    const all = await api.reminders.list()
    return entityNos.flatMap((entityNo) =>
      openRemindersFor(all, entityType, entityNo).map((r) => ({ no: r.no, entityNo, yours: canEdit(r, actor) })),
    )
  },

  /**
   * The record is being deleted and the actor's open reminders on it go with it (`canEdit`); other people's open
   * reminders and done ones stay as orphaned history. Returns the removed rows and the orphaned rows as they were
   * before; Undo is `restore([...removed, ...orphanedBefore])`.
   */
  removeFor: async (
    actor: ReminderActor,
    entityType: string,
    entityNo: string,
    now: Stamp = nowStamp(),
  ): Promise<{ removed: Reminder[]; orphanedBefore: Reminder[] }> => {
    const all = await api.reminders.list()
    const { remove, orphan } = cascadeOnDelete(all, entityType, entityNo, now, actor)
    const orphanedBefore = orphan.map((o) => all.find((r) => r.no === o.no) as Reminder)
    for (const r of remove) await api.reminders.remove(r.no)
    if (orphan.length) await api.reminders.upsertMany(orphan)
    return { removed: remove, orphanedBefore }
  },

  /** Put reminders back exactly as given (Undo of a record delete). Rows that no longer exist are re-created. */
  restore: async (rows: readonly Reminder[]): Promise<Reminder[]> =>
    rows.length ? api.reminders.upsertMany([...rows]) : [],
}
