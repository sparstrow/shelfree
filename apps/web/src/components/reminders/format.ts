/**
 * How a reminder reads on screen: its due time and its status. Pure — `now` is always passed in (a wall-clock
 * stamp, see `domain/reminders.ts`), so the same reminder reads the same in the page, the panel, the bell and
 * the toasts. Status is colour + icon + text (the badge in `ReminderStatus.tsx` adds the icon).
 */
import type { Reminder } from '@/data/schemas'
import type { Tone } from '@/domain/status'
import {
  SNOOZE_PRESET_LABELS,
  type SnoozePreset,
  effectiveDue,
  isOverdue,
  resolveSnooze,
  stampDate,
  stampMs,
} from '@/domain/reminders'
import { EM_DASH } from '@/lib/format'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/** `Fri 5 Dec` for a date (`YYYY-MM-DD` or a stamp); the year is added when it is not `now`'s year. */
export function formatDay(date: string, now?: string): string {
  const ms = stampMs(stampDate(date))
  if (Number.isNaN(ms)) return EM_DASH
  const d = new Date(ms)
  const base = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
  const year = d.getUTCFullYear()
  const nowYear = now ? new Date(stampMs(stampDate(now))).getUTCFullYear() : year
  return year === nowYear ? base : `${base} ${year}`
}

/** `Fri 5 Dec · 10:00`; an em dash for a missing or invalid stamp. */
export function formatDue(stamp: string | null | undefined, now?: string): string {
  if (!stamp || Number.isNaN(stampMs(stamp))) return EM_DASH
  return `${formatDay(stamp, now)} · ${String(stamp).slice(11, 16)}`
}

/** `Fri 5 Dec 10:00` — the form used inside a sentence ("Snoozed until …", "Next: …"). */
export function formatWhen(stamp: string | null | undefined, now?: string): string {
  return formatDue(stamp, now).replace(' · ', ' ')
}

export type ReminderStatusKind = 'overdue' | 'open' | 'snoozed' | 'done'

export interface ReminderStatusView {
  kind: ReminderStatusKind
  /** Short name: Overdue / Open / Snoozed / Done — used for filtering. */
  name: string
  /** The text on the badge: `Snoozed until Tue 9 Dec 09:00` for a snoozed reminder. */
  label: string
  tone: Tone
}

/**
 * The status a person sees. Overdue is derived (open or snoozed, and its time has passed); otherwise the
 * stored status. A snoozed reminder names the time it rings again.
 */
export function reminderStatusView(
  r: Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>,
  now: string,
): ReminderStatusView {
  if (r.status === 'done') return { kind: 'done', name: 'Done', label: 'Done', tone: 'ok' }
  if (isOverdue(r, now)) return { kind: 'overdue', name: 'Overdue', label: 'Overdue', tone: 'bad' }
  if (r.status === 'snoozed') {
    return { kind: 'snoozed', name: 'Snoozed', label: `Snoozed until ${formatWhen(effectiveDue(r), now)}`, tone: 'warn' }
  }
  return { kind: 'open', name: 'Open', label: 'Open', tone: 'info' }
}

export const REMINDER_STATUS_NAMES = ['Open', 'Snoozed', 'Overdue', 'Done'] as const

/** What the Record column and the notes line say for a person's reminder. */
export const PRIVATE_NOTE = 'Private note'

export interface SnoozeOption {
  preset: SnoozePreset
  label: string
  /** The exact time this preset means right now; null for `pick` (the person chooses). */
  until: string | null
  /** The time spelled out for the menu: `Wed 2 Dec 09:00`; empty for `pick`. */
  hint: string
}

/** The snooze menu's rows: the workspace's presets, in order, each with the exact time it resolves to now. */
export function snoozeOptions(presets: readonly SnoozePreset[], now: string, defaultTime: string): SnoozeOption[] {
  return presets.map((preset) => {
    if (preset === 'pick') return { preset, label: SNOOZE_PRESET_LABELS.pick, until: null, hint: '' }
    const until = resolveSnooze(preset, now, defaultTime)
    return { preset, label: SNOOZE_PRESET_LABELS[preset], until, hint: formatWhen(until, now) }
  })
}
