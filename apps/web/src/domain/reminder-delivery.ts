/**
 * Pure helpers for in-app reminder delivery: multi-tab leader election, timer clamping,
 * per-tab toast deduplication keys, bell badge formatting, and copy formatting.
 * No React, no browser APIs, no storage.
 */
import type { Reminder } from '@/data/schemas'
import {
  type SnoozePreset,
  type Stamp,
  type TimedSnoozePreset,
  effectiveDue,
  stampDate,
  stampMs,
} from './reminders'

/** Another open tab that has announced itself on the reminders broadcast channel. */
export interface LeaderPeer {
  id: string
  /** Epoch milliseconds when this peer was last heard from. */
  seenAt: number
}

/** How often each tab announces itself to peers. */
export const LEADER_HEARTBEAT_MS = 5_000

/** Peers silent longer than this are assumed closed and dropped from election. */
export const LEADER_PEER_TTL_MS = 12_000

/** Largest delay `setTimeout` accepts without overflowing a signed 32-bit integer (~24.8 days). */
export const MAX_TIMER_MS = 2_147_483_647

const DAY_MS = 86_400_000
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/** Keep only peers heard from within `ttlMs` of `nowMs` (inclusive). */
export function prunePeers(
  peers: readonly LeaderPeer[],
  nowMs: number,
  ttlMs: number = LEADER_PEER_TTL_MS,
): LeaderPeer[] {
  return peers.filter((p) => nowMs - p.seenAt <= ttlMs)
}

/**
 * Whether this tab (`myId`) is the toast leader among live peers.
 * Lowest lexical id wins; peers older than `ttlMs` are ignored.
 */
export function electLeader(
  myId: string,
  peers: readonly LeaderPeer[],
  nowMs: number,
  ttlMs: number = LEADER_PEER_TTL_MS,
): boolean {
  const live = prunePeers(peers, nowMs, ttlMs)
  return !live.some((p) => p.id < myId)
}

/** Clamp a `nextDueTimer` result to `[0, 2^31 - 1]` ms; preserves `null` (nothing scheduled). */
export function clampTimer(ms: number | null): number | null {
  if (ms === null || Number.isNaN(ms)) return null
  if (ms <= 0) return 0
  if (ms >= MAX_TIMER_MS) return MAX_TIMER_MS
  return ms
}

/** Per-tab deduplication key for a delivered reminder: re-snoozing changes `effectiveDue`, giving a new key. */
export function toastKey(r: Pick<Reminder, 'no' | 'status' | 'dueAt' | 'snoozedUntil'>): string {
  return `${r.no}@${effectiveDue(r)}`
}

/** Text for the top-bar bell badge: hidden at 0, exact up to 99, `99+` above. */
export function bellBadge(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return ''
  const whole = Math.floor(count)
  return whole > 99 ? '99+' : String(whole)
}

/** The snooze presets that resolve to a concrete time (excludes `pick`). */
export function timedSnoozePresets(presets: readonly SnoozePreset[]): TimedSnoozePreset[] {
  return presets.filter((p): p is TimedSnoozePreset => p !== 'pick')
}

/**
 * The one-click snooze preset used by a reminder toast: prefers `1h` when offered by workspace settings,
 * otherwise takes the first timed preset in settings (falling back to `1h` if none exist).
 */
export function quickSnoozePreset(presets: readonly SnoozePreset[]): TimedSnoozePreset {
  if (presets.includes('1h')) return '1h'
  return timedSnoozePresets(presets)[0] ?? '1h'
}

/** One-line preview of a reminder's notes, capped to `max` characters, or `Private note` when redacted. */
export function notePreview(
  r: Pick<Reminder, 'notes'> & { notesHidden?: boolean },
  max: number = 80,
): string {
  if (r.notesHidden) return 'Private note'
  const clean = r.notes.replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  if (clean.length <= max) return clean
  return `${clean.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

const pad2 = (n: number): string => String(n).padStart(2, '0')

/** Format a wall-clock stamp as `<weekday d Mon HH:MM>`, e.g. `Mon 8 Dec 09:00` (used in *Next: …* toasts). */
export function formatNextOccurrence(stamp: Stamp): string {
  const ms = stampMs(stamp)
  if (Number.isNaN(ms)) return stamp
  const d = new Date(ms)
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`
}

/** Compact due time for the bell inbox relative to `now`: `Today 10:00`, `Yesterday 15:00`, `25 Nov 15:00`. */
export function formatDueStamp(due: Stamp, now: Stamp): string {
  const dueMs = stampMs(due)
  const nowMs = stampMs(now)
  if (Number.isNaN(dueMs)) return due
  const d = new Date(dueMs)
  const hhmm = `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`
  if (!Number.isNaN(nowMs)) {
    const dueDay = stampDate(due)
    const today = stampDate(now)
    if (dueDay === today) return `Today ${hhmm}`
    const yesterdayMs = stampMs(today) - DAY_MS
    const y = new Date(yesterdayMs)
    const yesterday = `${y.getUTCFullYear()}-${pad2(y.getUTCMonth() + 1)}-${pad2(y.getUTCDate())}`
    if (dueDay === yesterday) return `Yesterday ${hhmm}`
    if (d.getUTCFullYear() === new Date(nowMs).getUTCFullYear()) {
      return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${hhmm}`
    }
  }
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${hhmm}`
}
