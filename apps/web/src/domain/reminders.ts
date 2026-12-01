/**
 * Reminders — the pure rules: when a reminder is due, who fires, snoozing, repeating, who may see or change
 * one, validation, and what happens to the reminders of a record that is deleted. No React, no browser APIs,
 * no storage: the clock (`now`) and the workspace settings are always passed in, and the backend enforces the
 * same rules. Spec: docs/superpowers/specs/2026-11-28-reminders.md.
 *
 * Time. Every date-time is a wall-clock string in the workspace's time zone — `YYYY-MM-DDTHH:mm`, optionally
 * `:ss` (see `data/schemas/reminder.ts`). They compare as text and are converted to milliseconds only to take
 * differences (a timer) or to add days / minutes, always as plain wall-clock arithmetic. A caller turns the
 * clock into `now` with `workspaceNow()` (`lib/workspace-clock.ts`, the workspace zone) — `toZoneStamp` here.
 */
import type {
  Reminder,
  ReminderDelivery,
  ReminderRepeat,
} from '@/data/schemas'
import { REMINDER_NOTES_MAX } from '@/data/schemas'

// ── Types ────────────────────────────────────────────────────────────────────

/** A wall-clock date-time, `YYYY-MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm:ss`. */
export type Stamp = string

/** The signed-in person as the rules see them (a `User` record's id and role). */
export interface ReminderActor {
  id: string
  /** `Admin`, `Manager`, … — the role name of the user record (`Owner` is treated like `Admin`). */
  role: string
}

export const SNOOZE_PRESETS = ['15m', '1h', 'tomorrow', 'nextMonday', 'pick'] as const
export type SnoozePreset = (typeof SNOOZE_PRESETS)[number]
/** The presets that resolve to a fixed time; `pick` is chosen by the person. */
export type TimedSnoozePreset = Exclude<SnoozePreset, 'pick'>

export const SNOOZE_PRESET_LABELS: Readonly<Record<SnoozePreset, string>> = {
  '15m': '15 minutes',
  '1h': '1 hour',
  tomorrow: 'Tomorrow',
  nextMonday: 'Next Monday',
  pick: 'Pick date & time',
}

export const ASSIGN_OTHERS_OPTIONS = ['everyone', 'managers'] as const
export type AssignOthers = (typeof ASSIGN_OTHERS_OPTIONS)[number]

export const ASSIGN_OTHERS_LABELS: Readonly<Record<AssignOthers, string>> = {
  everyone: 'Everyone',
  managers: 'Managers & admins',
}

/** Workspace ▸ Reminders (`settings.reminders`). */
export interface ReminderSettings {
  /** Whether reminder emails may be sent at all. Off: `email` and `both` are refused. */
  emailEnabled: boolean
  /** `HH:MM` used by Tomorrow / Next Monday and for new reminders. */
  defaultTime: string
  /** Presets offered in the snooze menu, in this order. */
  snoozePresets: SnoozePreset[]
  assignOthers: AssignOthers
}

export const REMINDER_SETTINGS_DEFAULTS: ReminderSettings = {
  emailEnabled: true,
  defaultTime: '09:00',
  snoozePresets: ['15m', '1h', 'tomorrow', 'nextMonday', 'pick'],
  assignOthers: 'everyone',
}

export const REMINDER_DELIVERY_LABELS: Readonly<Record<ReminderDelivery, string>> = {
  'in-app': 'In-app',
  email: 'Email',
  both: 'In-app + email',
}

export const REMINDER_REPEAT_LABELS: Readonly<Record<ReminderRepeat, string>> = {
  never: 'Never',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
}

/** A reminder as a person may see it: `notesHidden` means the notes were removed (shown as *Private note*). */
export type ReminderRow = Reminder & { notesHidden: boolean }

/** A reminder that has not been numbered yet (the data layer issues the `no`). */
export type NewReminder = Omit<Reminder, 'no'>

// ── Wall-clock time ──────────────────────────────────────────────────────────

const STAMP_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const MINUTE = 60_000
const DAY = 86_400_000

const pad = (n: number, width = 2): string => String(n).padStart(width, '0')

/** Wall-clock milliseconds (as if UTC) of a stamp or date; `NaN` when it is not one. */
export function stampMs(stamp: Stamp | null | undefined): number {
  const m = STAMP_RE.exec(String(stamp ?? ''))
  if (!m) return Number.NaN
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0))
}

function msToStamp(ms: number, seconds = false): Stamp {
  const d = new Date(ms)
  const base = `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
  return seconds ? `${base}:${pad(d.getUTCSeconds())}` : base
}

/** The wall-clock stamp for a `Date` in the browser's local time: `YYYY-MM-DDTHH:mm:ss`. */
export function toLocalStamp(d: Date): Stamp {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** The IANA zone of a Regional & format option: `'Asia/Kolkata (IST)'` → `'Asia/Kolkata'`. */
export function zoneId(option: string | null | undefined): string {
  return String(option ?? '').replace(/\s*\(.*\)\s*$/, '').trim()
}

/**
 * The wall-clock stamp for a `Date` in a time zone (an IANA id or a Regional & format option). Reminder times are
 * wall-clock in the workspace zone, so "now" must be too. An unknown zone falls back to the browser's clock.
 */
export function toZoneStamp(d: Date, zone: string | null | undefined): Stamp {
  const timeZone = zoneId(zone)
  if (!timeZone) return toLocalStamp(d)
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(d)
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00'
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`
  } catch {
    return toLocalStamp(d)
  }
}

/** `YYYY-MM-DDTHH:mm` (minute precision) of any stamp. */
export const toMinute = (stamp: Stamp): Stamp => msToStamp(stampMs(stamp))

/** The date part, `YYYY-MM-DD`. */
export const stampDate = (stamp: Stamp): string => String(stamp).slice(0, 10)

/** `HH:MM` when valid, else the built-in default. */
function safeTime(time: string | null | undefined): string {
  return time && TIME_RE.test(time) ? time : REMINDER_SETTINGS_DEFAULTS.defaultTime
}

function addDays(date: string, days: number): string {
  return msToStamp(stampMs(date) + days * DAY).slice(0, 10)
}

const daysInMonth = (year: number, month1: number): number => new Date(Date.UTC(year, month1, 0)).getUTCDate()

// ── Due / overdue ────────────────────────────────────────────────────────────

/** The time the reminder is waiting for: the snooze time while snoozed, else its due time. */
export function effectiveDue(r: Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>): Stamp {
  return r.status === 'snoozed' && r.snoozedUntil ? r.snoozedUntil : r.dueAt
}

/** Not done and its time has come (equal to `now` counts). */
export function isDue(r: Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>, now: Stamp): boolean {
  return r.status !== 'done' && stampMs(effectiveDue(r)) <= stampMs(now)
}

/** Open or snoozed and past its time (a reminder due exactly now is due, not yet overdue). */
export function isOverdue(r: Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>, now: Stamp): boolean {
  return r.status !== 'done' && stampMs(effectiveDue(r)) < stampMs(now)
}

/** Whether in-app delivery for the current effective due time has already happened. */
function hasFired(r: Reminder): boolean {
  return r.firedAt !== null && stampMs(r.firedAt) >= stampMs(effectiveDue(r))
}

/** Whether a reminder shows a toast (email alone never does; the bell still counts it). */
export const wantsToast = (r: Pick<Reminder, 'delivery'>): boolean => r.delivery !== 'email'

/**
 * When a reminder is delivered to its assignee. Default: its effective due time. The scheduler passes the
 * assignee's quiet-hours rule (`deliverAt` in `domain/quiet-hours.ts`) so a reminder due inside the window waits.
 */
export type DeliverWhen = (r: Reminder) => Stamp

/** The assignee's reminders that are ready to deliver and not yet delivered for the current due time, earliest first. */
export function dueToFire(list: readonly Reminder[], userId: string, now: Stamp, when: DeliverWhen = effectiveDue): Reminder[] {
  const nowMs = stampMs(now)
  return list
    .filter((r) => r.assigneeId === userId && isDue(r, now) && stampMs(when(r)) <= nowMs && !hasFired(r))
    .sort(byDue)
}

/**
 * Milliseconds until the scheduler should look again: 0 when something is due to fire now, else the wait
 * until the assignee's next effective due time, or `null` when nothing is waiting.
 */
export function nextDueTimer(
  list: readonly Reminder[],
  userId: string,
  now: Stamp,
  when: DeliverWhen = effectiveDue,
): number | null {
  let soonest = Number.POSITIVE_INFINITY
  const nowMs = stampMs(now)
  for (const r of list) {
    if (r.assigneeId !== userId || r.status === 'done') continue
    const due = stampMs(when(r))
    if (Number.isNaN(due)) continue
    if (due <= nowMs) {
      if (!hasFired(r)) return 0
    } else if (due < soonest) {
      soonest = due
    }
  }
  return Number.isFinite(soonest) ? soonest - nowMs : null
}

/** How long (ms) a reminder may be late and still toast on its own; older ones are "missed". */
export const MISSED_GRACE_MS = 2 * MINUTE

/**
 * Splits what is due to fire into toasts. A reminder that fires on time toasts on its own. Reminders that were
 * missed while the app was closed (more than two minutes late) collapse into ONE summary toast
 * ("3 reminders overdue") when there are two or more; a single missed one toasts normally. Email-only
 * reminders are left out (they only raise the badge). `single` is earliest first.
 */
export function batchForToast(
  list: readonly Reminder[],
  userId: string,
  now: Stamp,
  when: DeliverWhen = effectiveDue,
): { single: Reminder[]; summaryCount: number } {
  const nowMs = stampMs(now)
  const ready = dueToFire(list, userId, now, when).filter(wantsToast)
  // Lateness counts from delivery time: reminders held by quiet hours arrive on time at the window's end.
  const missed = ready.filter((r) => nowMs - stampMs(when(r)) > MISSED_GRACE_MS)
  if (missed.length < 2) return { single: ready, summaryCount: 0 }
  const fresh = ready.filter((r) => !missed.includes(r))
  return { single: fresh, summaryCount: missed.length }
}

const byDue = (a: Reminder, b: Reminder): number =>
  effectiveDue(a).localeCompare(effectiveDue(b)) || a.no.localeCompare(b.no)

/** Open and snoozed first (earliest due first), then done (latest completed first). */
export function sortReminders(list: readonly Reminder[]): Reminder[] {
  const live = list.filter((r) => r.status !== 'done').sort(byDue)
  const done = list.filter((r) => r.status === 'done').sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)))
  return [...live, ...done]
}

// ── Snooze ───────────────────────────────────────────────────────────────────

/** `HH:MM` to use: the person's own default when set, else the workspace's. */
export function resolveDefaultTime(personal: string | null | undefined, workspace: string): string {
  return personal && TIME_RE.test(personal) ? personal : safeTime(workspace)
}

/**
 * The exact time for a snooze preset. Minutes are counted from `now` (seconds dropped); Tomorrow and Next
 * Monday land on `defaultTime` of that day. Next Monday is always after today: from a Monday it is +7 days.
 */
export function resolveSnooze(preset: TimedSnoozePreset, now: Stamp, defaultTime: string): Stamp {
  const nowMs = stampMs(now)
  const minute = nowMs - (nowMs % MINUTE)
  const time = safeTime(defaultTime)
  const today = stampDate(msToStamp(nowMs))
  switch (preset) {
    case '15m':
      return msToStamp(minute + 15 * MINUTE)
    case '1h':
      return msToStamp(minute + 60 * MINUTE)
    case 'tomorrow':
      return `${addDays(today, 1)}T${time}`
    case 'nextMonday': {
      const dow = new Date(stampMs(today)).getUTCDay()
      return `${addDays(today, ((1 - dow + 7) % 7) || 7)}T${time}`
    }
  }
}

/** Why `until` cannot be a snooze time, or null. A snooze must end in the future. */
export function snoozeError(until: Stamp, now: Stamp): string | null {
  if (Number.isNaN(stampMs(until))) return 'Pick a date and time.'
  if (stampMs(until) <= stampMs(now)) return 'Snooze until a time in the future.'
  return null
}

/** Snooze an open or snoozed reminder until `until`; clears `firedAt` so it fires again then. */
export function snooze(r: Reminder, until: Stamp, now: Stamp): Reminder {
  const error = snoozeError(until, now)
  if (error) throw new Error(error)
  if (r.status === 'done') throw new Error('A done reminder cannot be snoozed. Reopen it first.')
  return { ...r, status: 'snoozed', snoozedUntil: toMinute(until), firedAt: null, updatedAt: now }
}

// ── Complete, repeat, reopen ─────────────────────────────────────────────────

/**
 * The due time of the next occurrence of a repeating reminder, or null for `never` or once it would pass
 * `repeatUntil`. `anchorDueAt` is the first due time of the series: monthly / yearly steps clamp to the end
 * of a short month but always return to the ORIGINAL day (31 Jan monthly → 28 Feb → 31 Mar; 29 Feb yearly →
 * 28 Feb → 28 Feb → 29 Feb). A reminder whose date was edited away from the pattern steps from its own day.
 */
export function nextDueAt(r: Pick<Reminder, 'dueAt' | 'repeat' | 'repeatUntil'>, anchorDueAt?: Stamp): Stamp | null {
  if (r.repeat === 'never') return null
  const date = stampDate(r.dueAt)
  const time = String(r.dueAt).slice(11, 16)
  const [y, m, d] = date.split('-').map(Number)
  let next: string
  if (r.repeat === 'daily') next = addDays(date, 1)
  else if (r.repeat === 'weekly') next = addDays(date, 7)
  else {
    const anchorDay = Number((anchorDueAt ?? r.dueAt).slice(8, 10))
    // Follow the anchor only while this occurrence is where the anchor would have put it.
    const followsAnchor = d === Math.min(anchorDay, daysInMonth(y, m))
    const day = followsAnchor ? anchorDay : d
    const [ny, nm] = r.repeat === 'monthly' ? (m === 12 ? [y + 1, 1] : [y, m + 1]) : [y + 1, m]
    next = `${pad(ny, 4)}-${pad(nm)}-${pad(Math.min(day, daysInMonth(ny, nm)))}`
  }
  if (r.repeatUntil && next > r.repeatUntil) return null
  return `${next}T${time}`
}

/**
 * Mark a reminder done. A repeating one also returns the next occurrence (same series, open, unfired),
 * unless it would pass `repeatUntil`; the data layer numbers it. Completing a done reminder changes nothing.
 */
export function complete(
  r: Reminder,
  by: string,
  now: Stamp,
  anchorDueAt?: Stamp,
): { done: Reminder; next: NewReminder | null } {
  if (r.status === 'done') return { done: r, next: null }
  const done: Reminder = {
    ...r,
    status: 'done',
    snoozedUntil: null,
    completedAt: now,
    completedBy: by,
    updatedAt: now,
  }
  const dueAt = nextDueAt(r, anchorDueAt)
  if (!dueAt) return { done, next: null }
  const { no: firstNo, ...rest } = r
  const next: NewReminder = {
    ...rest,
    dueAt,
    seriesId: r.seriesId ?? firstNo,
    status: 'open',
    snoozedUntil: null,
    firedAt: null,
    completedAt: null,
    completedBy: null,
    createdAt: now,
    updatedAt: now,
  }
  return { done, next }
}

/** Open a done reminder again. An occurrence already created by completing it is not removed. */
export function reopen(r: Reminder, now: Stamp): Reminder {
  if (r.status !== 'done') return r
  return { ...r, status: 'open', completedAt: null, completedBy: null, firedAt: null, updatedAt: now }
}

/**
 * Move a reminder to a new due time (`YYYY-MM-DDTHH:mm`), clearing any active snooze (`status: 'open'`) and
 * `firedAt` so it fires again at the new time. Refuses a done reminder.
 */
export function reschedule(r: Reminder, dueAt: Stamp, now: Stamp): Reminder {
  if (r.status === 'done') throw new Error('A done reminder can’t be moved.')
  if (Number.isNaN(stampMs(dueAt)) || !String(dueAt).includes('T')) {
    throw new Error('Enter a date and time.')
  }
  return {
    ...r,
    dueAt: toMinute(dueAt),
    status: 'open',
    snoozedUntil: null,
    firedAt: null,
    updatedAt: now,
  }
}

// ── Calendar ─────────────────────────────────────────────────────────────────

/** Status tone of a reminder on a calendar chip or day dot. */
export type CalendarTone = 'overdue' | 'open' | 'snoozed' | 'done'

const CALENDAR_TONE_RANK: Readonly<Record<CalendarTone, number>> = {
  overdue: 3,
  open: 2,
  snoozed: 1,
  done: 0,
}

/**
 * Projected future due stamps for a repeating reminder whose date falls within `[from, to]` (inclusive),
 * excluding the current occurrence. Iterates `nextDueAt` from `r.dueAt` (independent of `snoozedUntil`), using
 * `r.dueAt` as the series anchor so month-end clamps hold. Returns `[]` when `repeat === 'never'` or done, and
 * stops past `to`, past `repeatUntil`, or at `cap` occurrences (default 62).
 */
export function occurrencesInRange(r: Reminder, from: string, to: string, cap = 62): string[] {
  if (r.repeat === 'never' || r.status === 'done' || cap <= 0) return []
  const fromDate = stampDate(from)
  const toDate = stampDate(to)
  if (!fromDate || !toDate || fromDate > toDate || Number.isNaN(stampMs(r.dueAt))) return []

  const anchor = r.dueAt
  const out: string[] = []
  let cur: Pick<Reminder, 'dueAt' | 'repeat' | 'repeatUntil'> = {
    dueAt: r.dueAt,
    repeat: r.repeat,
    repeatUntil: r.repeatUntil,
  }

  const maxSteps = 20_000
  for (let step = 0; step < maxSteps && out.length < cap; step++) {
    const next = nextDueAt(cur, anchor)
    if (!next) break
    const date = stampDate(next)
    if (date > toDate) break
    if (date >= fromDate) out.push(next)
    cur = { ...cur, dueAt: next }
  }
  return out
}

/** Calendar tone for one reminder: `done`, `overdue` (derived), `snoozed`, else `open`. */
export function calendarTone(r: Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>, now: Stamp): CalendarTone {
  if (r.status === 'done') return 'done'
  if (isOverdue(r, now)) return 'overdue'
  if (r.status === 'snoozed') return 'snoozed'
  return 'open'
}

/** Highest-priority tone in a list (`overdue > open > snoozed > done`), or `null` for an empty list. */
export function worstTone(
  list: readonly Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>[],
  now: Stamp,
): CalendarTone | null {
  let best: CalendarTone | null = null
  for (const r of list) {
    const tone = calendarTone(r, now)
    if (best === null || CALENDAR_TONE_RANK[tone] > CALENDAR_TONE_RANK[best]) {
      best = tone
      if (best === 'overdue') break
    }
  }
  return best
}

// ── Who may see / change ─────────────────────────────────────────────────────

/** Owner or assignee: the people who see a reminder's notes and have it in their lists. */
export const canSeeNotes = (r: Pick<Reminder, 'ownerId' | 'assigneeId'>, userId: string): boolean =>
  r.ownerId === userId || r.assigneeId === userId

/** Reminders a person has in their own lists (they own or are assigned). */
export const visibleReminders = (list: readonly Reminder[], userId: string): Reminder[] =>
  list.filter((r) => canSeeNotes(r, userId))

/** The reminder with its notes removed unless the person may see them. */
export function withNotesAccess(r: Reminder, userId: string): ReminderRow {
  return canSeeNotes(r, userId) ? { ...r, notesHidden: false } : { ...r, notes: '', notesHidden: true }
}

const isAdmin = (actor: ReminderActor): boolean => actor.role === 'Admin' || actor.role === 'Owner'

/** Owner, assignee, or an admin may change, snooze, complete or delete a reminder. */
export const canEdit = (r: Pick<Reminder, 'ownerId' | 'assigneeId'>, actor: ReminderActor): boolean =>
  r.ownerId === actor.id || r.assigneeId === actor.id || isAdmin(actor)

/** Yourself always; someone else per Workspace ▸ Reminders (everyone, or managers and admins). */
export function canAssignTo(actor: ReminderActor, assigneeId: string, settings: Pick<ReminderSettings, 'assignOthers'>): boolean {
  if (assigneeId === actor.id) return true
  if (settings.assignOthers === 'everyone') return true
  return isAdmin(actor) || actor.role === 'Manager'
}

// ── Views ────────────────────────────────────────────────────────────────────

export const REMINDER_VIEWS = ['mine', 'overdue', 'upcoming', 'snoozed', 'done', 'assignedByMe', 'all'] as const
export type ReminderViewId = (typeof REMINDER_VIEWS)[number]

export const REMINDER_VIEW_LABELS: Readonly<Record<ReminderViewId, string>> = {
  mine: 'Mine',
  overdue: 'Overdue',
  upcoming: 'Upcoming',
  snoozed: 'Snoozed',
  done: 'Done',
  assignedByMe: 'Assigned by me',
  all: 'All I can see',
}

/** The reminders in one of the page's views, for this person, in list order. */
export function remindersForView(list: readonly Reminder[], view: ReminderViewId, userId: string, now: Stamp): Reminder[] {
  const seen = visibleReminders(list, userId)
  const mine = seen.filter((r) => r.assigneeId === userId)
  switch (view) {
    case 'mine':
      return sortReminders(mine.filter((r) => r.status !== 'done'))
    case 'overdue':
      return sortReminders(mine.filter((r) => isOverdue(r, now)))
    case 'upcoming':
      return sortReminders(mine.filter((r) => r.status !== 'done' && !isOverdue(r, now)))
    case 'snoozed':
      return sortReminders(mine.filter((r) => r.status === 'snoozed'))
    case 'done':
      return sortReminders(seen.filter((r) => r.status === 'done'))
    case 'assignedByMe':
      return sortReminders(seen.filter((r) => r.ownerId === userId && r.assigneeId !== userId))
    case 'all':
      return sortReminders(seen)
  }
}

// ── Delivery ─────────────────────────────────────────────────────────────────

/** Personal ▸ Notifications' channel as the default reminder delivery. */
export function reminderDeliveryFromChannel(channel: string | null | undefined): ReminderDelivery {
  if (channel === 'Email only') return 'email'
  if (channel === 'In-app only') return 'in-app'
  return 'both'
}

/** What a reminder is actually sent by: with workspace email off, everything is in-app. */
export const effectiveDelivery = (delivery: ReminderDelivery, emailEnabled: boolean): ReminderDelivery =>
  emailEnabled ? delivery : 'in-app'

// ── Validation ───────────────────────────────────────────────────────────────

/** The fields a person fills in. */
export type ReminderDraft = Pick<
  Reminder,
  'entityType' | 'entityNo' | 'notes' | 'dueAt' | 'assigneeId' | 'delivery' | 'repeat' | 'repeatUntil'
> & { orphanedAt?: string | null }

export interface ReminderValidationContext {
  settings: Pick<ReminderSettings, 'emailEnabled' | 'assignOthers'>
  /** The person saving (the owner when creating). */
  actor: ReminderActor
  /** Whether the record exists now (the data layer reads the record's collection). */
  recordExists: (entityType: string, entityNo: string) => boolean
  /** Whether the type is one of the linkable types. */
  knownType?: (entityType: string) => boolean
}

/** Field errors by key (`entityNo`, `dueAt`, `notes`, `assigneeId`, `delivery`, `repeat`, `repeatUntil`); empty when valid. */
export function validateReminder(draft: ReminderDraft, ctx: ReminderValidationContext): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!draft.entityType || !draft.entityNo.trim()) {
    errors.entityNo = 'Choose the record this reminder is about.'
  } else if (ctx.knownType && !ctx.knownType(draft.entityType)) {
    errors.entityNo = 'That kind of record cannot have reminders.'
  } else if (!draft.orphanedAt && !ctx.recordExists(draft.entityType, draft.entityNo)) {
    errors.entityNo = 'That record no longer exists.'
  }

  if (Number.isNaN(stampMs(draft.dueAt)) || !String(draft.dueAt).includes('T')) {
    errors.dueAt = 'Enter a date and time.'
  }

  if (draft.notes.length > REMINDER_NOTES_MAX) {
    errors.notes = `Keep notes to ${REMINDER_NOTES_MAX} characters (now ${draft.notes.length}).`
  }

  if (!draft.assigneeId) {
    errors.assigneeId = 'Choose who this reminder is for.'
  } else if (!canAssignTo(ctx.actor, draft.assigneeId, ctx.settings)) {
    errors.assigneeId = 'Only managers and admins can assign reminders to other people.'
  }

  if (!ctx.settings.emailEnabled && draft.delivery !== 'in-app') {
    errors.delivery = 'Reminder emails are off for this workspace. Use In-app.'
  }

  if (draft.repeat !== 'never' && draft.repeatUntil) {
    if (Number.isNaN(stampMs(draft.repeatUntil))) errors.repeatUntil = 'Enter an end date.'
    else if (!errors.dueAt && draft.repeatUntil < stampDate(draft.dueAt)) {
      errors.repeatUntil = 'The end date cannot be before the first reminder.'
    }
  }

  return errors
}

// ── Deleting a linked record ─────────────────────────────────────────────────

const onRecord = (r: Pick<Reminder, 'entityType' | 'entityNo'>, entityType: string, entityNo: string): boolean =>
  r.entityType === entityType && r.entityNo === entityNo

/** The record's open and snoozed reminders (not already orphaned): what the delete dialog counts. */
export function openRemindersFor(list: readonly Reminder[], entityType: string, entityNo: string): Reminder[] {
  return list.filter((r) => onRecord(r, entityType, entityNo) && r.status !== 'done' && !r.orphanedAt).sort(byDue)
}

/** Every reminder on the record, newest information first for the panel: open then done. */
export function remindersOn(list: readonly Reminder[], entityType: string, entityNo: string): Reminder[] {
  return sortReminders(list.filter((r) => onRecord(r, entityType, entityNo)))
}

/**
 * Keep reminders after the record is deleted: every reminder on it that is not orphaned yet is returned
 * marked orphaned (open ones keep firing, done ones stay as history). Rows to write back.
 */
export function orphanOnDelete(list: readonly Reminder[], entityType: string, entityNo: string, now: Stamp): Reminder[] {
  return list
    .filter((r) => onRecord(r, entityType, entityNo) && !r.orphanedAt)
    .map((r) => ({ ...r, orphanedAt: now, updatedAt: now }))
}

/**
 * Delete reminders with the record. The open and snoozed ones the person deleting may change (`canEdit`: their own,
 * assigned to them, or any for an admin) are removed (`remove`). Everyone else's open reminders are never decided
 * for them: they stay, orphaned, like done ones, which always stay as history (`orphan`, rows to write back).
 */
export function cascadeOnDelete(
  list: readonly Reminder[],
  entityType: string,
  entityNo: string,
  now: Stamp,
  actor: ReminderActor,
): { remove: Reminder[]; orphan: Reminder[] } {
  const open = openRemindersFor(list, entityType, entityNo)
  const remove = open.filter((r) => canEdit(r, actor))
  const kept = list.filter((r) => onRecord(r, entityType, entityNo) && !r.orphanedAt && !remove.includes(r))
  return {
    remove,
    orphan: kept.map((r) => ({ ...r, orphanedAt: now, updatedAt: now })),
  }
}

/**
 * The delete question asks only about the open reminders the person may change; the rest stay, orphaned. With
 * `others` > 0 the dialog adds `1 reminder of other people's stays, marked deleted.`
 */
export function othersKeptText(others: number): string | null {
  if (others <= 0) return null
  return others === 1
    ? "1 reminder of other people's stays, marked deleted."
    : `${others} reminders of other people's stay, marked deleted.`
}

/** The delete dialog's question: `PO00051 has 1 open reminder. What should happen to it?` */
export function deleteDialogText(entityNo: string, count: number): string {
  return count === 1
    ? `${entityNo} has 1 open reminder. What should happen to it?`
    : `${entityNo} has ${count} open reminders. What should happen to them?`
}

/**
 * The delete dialog's question for several records at once. `withOpen` lists the record numbers that have open
 * reminders (a record may appear once); `count` is how many open reminders they hold in all. One record reads like
 * `deleteDialogText`; several read `3 purchase orders have 5 open reminders. What should happen to them?`
 */
export function bulkDeleteDialogText(withOpen: readonly string[], count: number, nounPlural: string): string {
  if (withOpen.length === 1) return deleteDialogText(withOpen[0], count)
  return `${withOpen.length} ${nounPlural} have ${count} open reminders. What should happen to them?`
}
