/**
 * Reminders: a dated follow-up tied to a record (type + number), fired for one assignee.
 * Spec: docs/superpowers/specs/2026-11-28-reminders.md. Business rules live in `domain/reminders.ts`.
 *
 * Every date-time here is a wall-clock string in the workspace's time zone, `YYYY-MM-DDTHH:mm` (minute
 * precision: `dueAt`, `snoozedUntil`) or with seconds (`firedAt`, `completedAt`, `createdAt`, `updatedAt`).
 * Wall-clock strings sort and compare as text, which is how the domain rules use them.
 */
import { z } from 'zod'

const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, 'Expected YYYY-MM-DDTHH:mm')
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')

export const REMINDER_DELIVERIES = ['in-app', 'email', 'both'] as const
export const reminderDeliverySchema = z.enum(REMINDER_DELIVERIES)
export type ReminderDelivery = z.infer<typeof reminderDeliverySchema>

export const REMINDER_REPEATS = ['never', 'daily', 'weekly', 'monthly', 'yearly'] as const
export const reminderRepeatSchema = z.enum(REMINDER_REPEATS)
export type ReminderRepeat = z.infer<typeof reminderRepeatSchema>

export const REMINDER_STATUSES = ['open', 'snoozed', 'done'] as const
export const reminderStatusSchema = z.enum(REMINDER_STATUSES)
export type ReminderStatus = z.infer<typeof reminderStatusSchema>

/** Longest note a reminder carries. */
export const REMINDER_NOTES_MAX = 1000

export const reminderSchema = z.object({
  /** `REM00001` — number series `reminder`. */
  no: z.string(),
  /** Key of the linkable-types registry (`domain/reminder-targets.ts`), e.g. `purchaseOrder`. */
  entityType: z.string(),
  /** The linked record's own primary code, e.g. `PO00001`. */
  entityNo: z.string(),
  /** Snapshot of the record's title at create / edit, so an orphan still reads well. */
  entityLabel: z.string(),
  /** Up to 1000 characters; may contain personal data. Visible to owner and assignee only. */
  notes: z.string(),
  dueAt: localDateTime,
  /** The creator; immutable. */
  ownerId: z.string(),
  /** Who the reminder fires for. */
  assigneeId: z.string(),
  delivery: reminderDeliverySchema,
  repeat: reminderRepeatSchema,
  repeatUntil: isoDate.nullable(),
  /** `no` of the first reminder of a repeating chain. Null for a one-off and for the chain's own first reminder. */
  seriesId: z.string().nullable(),
  status: reminderStatusSchema,
  snoozedUntil: localDateTime.nullable(),
  /** In-app delivery has happened for the current due time. Cleared by snooze. */
  firedAt: localDateTime.nullable(),
  completedAt: localDateTime.nullable(),
  completedBy: z.string().nullable(),
  /** The linked record was deleted and the reminder kept. */
  orphanedAt: localDateTime.nullable(),
  createdAt: localDateTime,
  updatedAt: localDateTime,
})
export type Reminder = z.infer<typeof reminderSchema>
