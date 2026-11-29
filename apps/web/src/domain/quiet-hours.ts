/**
 * QUIET HOURS — a personal window (Settings ▸ Personal ▸ Notifications, off by default) in which a person's
 * reminders are not delivered. A reminder that falls due inside the assignee's window — or is snoozed into it — is
 * held and delivered when the window ends (in-app, and by email if chosen), labelled with its original time.
 * Quiet hours follow the assignee, never the creator. Reminders already overdue when the app loads are not held.
 *
 * Times are wall-clock `HH:MM` in the workspace time zone, like every reminder time. Pure: the backend scheduler
 * applies the same rule (in the assignee's zone) so email is never sent inside the window.
 */
import type { Reminder } from '@/data/schemas'
import { type Stamp, effectiveDue, stampMs } from './reminders'

export interface QuietHours {
  /** `HH:MM`, inclusive: a reminder due exactly at the start is held. */
  start: string
  /** `HH:MM`, exclusive: a reminder due exactly at the end is delivered on time. */
  end: string
}

/** The window a person gets when they first turn quiet hours on. */
export const QUIET_HOURS_DEFAULTS: QuietHours = { start: '20:00', end: '08:00' }

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const pad = (n: number, width = 2): string => String(n).padStart(width, '0')

function msToMinuteStamp(ms: number): Stamp {
  const d = new Date(ms)
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

/** A usable window (two different valid `HH:MM` times), or null. */
export function validQuietHours(q: Partial<QuietHours> | null | undefined): QuietHours | null {
  if (!q?.start || !q.end || !TIME_RE.test(q.start) || !TIME_RE.test(q.end) || q.start === q.end) return null
  return { start: q.start, end: q.end }
}

/** The person's window when quiet hours are on, else null (user fields `quietHoursOn`, `quietStart`, `quietEnd`). */
export function quietHoursOf(
  me: { quietHoursOn?: boolean; quietStart?: string; quietEnd?: string } | null | undefined,
): QuietHours | null {
  if (!me?.quietHoursOn) return null
  return validQuietHours({ start: me.quietStart, end: me.quietEnd })
}

/** Why a window can't be saved, or null. */
export function quietHoursError(q: Partial<QuietHours>): string | null {
  if (!q.start || !TIME_RE.test(q.start) || !q.end || !TIME_RE.test(q.end)) return 'Enter a start and end time.'
  if (q.start === q.end) return 'Start and end must be different times.'
  return null
}

/** Whether a stamp's time of day falls inside the window (start inclusive, end exclusive; may cross midnight). */
export function inQuietHours(stamp: Stamp, q: QuietHours | null): boolean {
  const window = validQuietHours(q)
  const ms = stampMs(stamp)
  if (!window || Number.isNaN(ms)) return false
  const t = Math.floor((ms % DAY) / MINUTE)
  const s = minutesOf(window.start)
  const e = minutesOf(window.end)
  return s < e ? t >= s && t < e : t >= s || t < e
}

/**
 * When a reminder due at `dueAt` is delivered: `dueAt` itself when quiet hours are off (null) or it falls outside
 * the window, else the window's end — the same day, or the next morning for a window that crosses midnight.
 * `deliveryTime('2026-12-07T22:00', { start: '20:00', end: '08:00' })` → `'2026-12-08T08:00'`.
 */
export function deliveryTime(dueAt: Stamp, quiet: QuietHours | null): Stamp {
  const window = validQuietHours(quiet)
  if (!window || !inQuietHours(dueAt, window)) return dueAt
  const ms = stampMs(dueAt)
  let end = ms - (ms % DAY) + minutesOf(window.end) * MINUTE
  if (end <= ms) end += DAY
  return msToMinuteStamp(end)
}

/**
 * When the scheduler delivers this reminder to its assignee: held by the assignee's quiet hours (`deliveryTime`),
 * except a reminder already overdue when the app loaded (`loadedAt`) — that one is not held and goes to the bell.
 */
export function deliverAt(
  r: Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>,
  quiet: QuietHours | null,
  loadedAt?: Stamp | null,
): Stamp {
  const due = effectiveDue(r)
  if (loadedAt && stampMs(due) < stampMs(loadedAt)) return due
  return deliveryTime(due, quiet)
}

/** Due, but held by quiet hours right now: not in the bell yet, no toast, no email. */
export function isHeld(
  r: Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>,
  now: Stamp,
  quiet: QuietHours | null,
  loadedAt?: Stamp | null,
): boolean {
  if (r.status === 'done') return false
  const nowMs = stampMs(now)
  return stampMs(effectiveDue(r)) <= nowMs && stampMs(deliverAt(r, quiet, loadedAt)) > nowMs
}

/**
 * The label a held reminder is delivered with, so its original time is not lost: `Due 13:45`, `Due 22:00 yesterday`,
 * or `Due 5 Dec 22:00` for an older day. Null when it was delivered at its own time.
 */
export function heldLabel(dueAt: Stamp, deliveredAt: Stamp): string | null {
  const due = stampMs(dueAt)
  const at = stampMs(deliveredAt)
  if (Number.isNaN(due) || Number.isNaN(at) || at <= due) return null
  const time = msToMinuteStamp(due).slice(11, 16)
  const gap = Math.floor(at / DAY) - Math.floor(due / DAY)
  if (gap === 0) return `Due ${time}`
  if (gap === 1) return `Due ${time} yesterday`
  const d = new Date(due)
  return `Due ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${time}`
}
