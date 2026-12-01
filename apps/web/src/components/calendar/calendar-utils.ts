import type { CalendarTone } from '@/domain/reminders'

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

export const WEEKDAY_HEADERS_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const WEEKDAY_HEADERS_SUN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

const pad2 = (n: number): string => String(n).padStart(2, '0')

function parseIsoDate(date: string): { year: number; month: number; day: number; dow: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const d = new Date(Date.UTC(year, month - 1, day))
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null
  return { year, month, day, dow: d.getUTCDay() }
}

/** Extract `YYYY-MM-DD` from a stamp (`YYYY-MM-DD` or `YYYY-MM-DDTHH:MM...`). */
export function stampDateSafe(stamp: string): string {
  return String(stamp).slice(0, 10)
}

/** `'2026-12-03'` → `'3 December 2026'` (day cell `aria-label`). */
export function formatDayAriaLabel(date: string): string {
  const p = parseIsoDate(date)
  if (!p) return date
  return `${p.day} ${FULL_MONTHS[p.month - 1]} ${p.year}`
}

/** `'2026-12-03'` → `'December 2026'` (month header title). */
export function formatMonthTitle(anchor: string): string {
  const p = parseIsoDate(anchor)
  if (!p) return anchor
  return `${FULL_MONTHS[p.month - 1]} ${p.year}`
}

/** `'2026-12-03'` → `'3 Dec'` (adds year when it differs from `nowDate`'s year). */
export function formatShortDay(date: string, nowDate?: string): string {
  const p = parseIsoDate(date)
  if (!p) return date
  const base = `${p.day} ${SHORT_MONTHS[p.month - 1]}`
  const nowYear = nowDate ? parseIsoDate(nowDate)?.year : p.year
  return nowYear && p.year !== nowYear ? `${base} ${p.year}` : base
}

/** `'2026-12-03'` → `'Thu 3 Dec'` (phone agenda & popover day headings). */
export function formatWeekdayDay(date: string, nowDate?: string): string {
  const p = parseIsoDate(date)
  if (!p) return date
  const base = `${SHORT_WEEKDAYS[p.dow]} ${p.day} ${SHORT_MONTHS[p.month - 1]}`
  const nowYear = nowDate ? parseIsoDate(nowDate)?.year : p.year
  return nowYear && p.year !== nowYear ? `${base} ${p.year}` : base
}

/** `'2026-12-03'` → `'Thu'`. */
export function formatWeekdayShort(date: string): string {
  const p = parseIsoDate(date)
  return p ? SHORT_WEEKDAYS[p.dow] : ''
}

/** `540` → `'09:00'`. */
export function formatMinutes(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(minutes)))
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`
}

const TONE_RANK: Record<CalendarTone, number> = {
  overdue: 4,
  open: 3,
  snoozed: 2,
  done: 1,
}

/** Highest-severity status among a day's events (overdue > open > snoozed > done), or null when empty. */
export function worstCalendarTone(events: readonly { tone: CalendarTone }[]): CalendarTone | null {
  let best: CalendarTone | null = null
  let bestRank = 0
  for (const e of events) {
    const rank = TONE_RANK[e.tone]
    if (rank > bestRank) {
      best = e.tone
      bestRank = rank
    }
  }
  return best
}

/** Human-readable status word for chip `sr-only` text and labels. */
export function toneStatusWord(tone: CalendarTone, projected?: boolean): string {
  if (projected) return 'Projected'
  switch (tone) {
    case 'overdue':
      return 'Overdue'
    case 'open':
      return 'Open'
    case 'snoozed':
      return 'Snoozed'
    case 'done':
      return 'Done'
  }
}
