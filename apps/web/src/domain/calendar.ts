/**
 * Calendar date and slot geometry — pure string / UTC date maths on `YYYY-MM-DD` and local wall-clock stamps
 * (`YYYY-MM-DDTHH:mm`). Never uses browser-local `Date` parsing, so month grids, week ranges, and period
 * shifts stay identical in every time zone. No React, no browser APIs.
 * Spec: docs/superpowers/specs/2026-11-30-reminders-calendar.md.
 */

export type CalendarScale = 'month' | 'week'
export type WeekStart = 'Monday' | 'Sunday'

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/
const STAMP_RE = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2})(?::\d{2})?)?$/
const DAY_MS = 86_400_000
const MONTH_CELLS = 42
const MINUTES_IN_DAY = 24 * 60

const pad = (n: number, width = 2): string => String(n).padStart(width, '0')

function parseDate(date: string): [year: number, month1: number, day: number] {
  const m = DATE_RE.exec(date)
  if (!m) throw new Error(`Invalid ISO date: ${date}`)
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

const formatYmd = (year: number, month1: number, day: number): string =>
  `${pad(year, 4)}-${pad(month1)}-${pad(day)}`

const daysInMonth = (year: number, month1: number): number => new Date(Date.UTC(year, month1, 0)).getUTCDate()

/** Shift an ISO date (`YYYY-MM-DD`) by `n` calendar days using UTC calendar arithmetic. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = parseDate(date)
  const dt = new Date(Date.UTC(y, m - 1, d) + n * DAY_MS)
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

/** First day of the week as `Date.prototype.getUTCDay()` index: `'Sunday'` → 0, anything else → 1 (Monday). */
export function weekStartIndex(weekStart: string): 0 | 1 {
  return weekStart === 'Sunday' ? 0 : 1
}

/** Always 42 ISO dates (`YYYY-MM-DD`, 6 weeks × 7 days) covering `anchor`'s month, starting on `weekStart`. */
export function monthGrid(anchor: string, weekStart: string): string[] {
  const [y, m] = parseDate(anchor)
  const firstOfMonth = formatYmd(y, m, 1)
  const dow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const offset = (dow - weekStartIndex(weekStart) + 7) % 7
  const start = addDays(firstOfMonth, -offset)
  return Array.from({ length: MONTH_CELLS }, (_, i) => addDays(start, i))
}

/** Seven ISO dates (`YYYY-MM-DD`) of `anchor`'s week, starting on `weekStart`. */
export function weekDays(anchor: string, weekStart: string): string[] {
  const [y, m, d] = parseDate(anchor)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  const offset = (dow - weekStartIndex(weekStart) + 7) % 7
  const start = addDays(formatYmd(y, m, d), -offset)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/**
 * Move `anchor` by `step` periods: `step` weeks (±7 days) on `week`, or `step` months on `month` with the day
 * clamped to the target month's length (e.g. `2027-01-31` + 1 month → `2027-02-28`, `2028-01-31` → `2028-02-29`).
 */
export function shiftPeriod(anchor: string, scale: CalendarScale, step: number): string {
  if (scale === 'week') return addDays(anchor, step * 7)
  const [y, m, d] = parseDate(anchor)
  const totalMonths = y * 12 + (m - 1) + step
  const ny = Math.floor(totalMonths / 12)
  const nm = (((totalMonths % 12) + 12) % 12) + 1
  const nd = Math.min(d, daysInMonth(ny, nm))
  return formatYmd(ny, nm, nd)
}

/** First and last visible ISO date (inclusive) for `anchor` at `scale` and `weekStart`. */
export function periodRange(anchor: string, scale: CalendarScale, weekStart: string): { from: string; to: string } {
  const cells = scale === 'month' ? monthGrid(anchor, weekStart) : weekDays(anchor, weekStart)
  return { from: cells[0], to: cells[cells.length - 1] }
}

/** Split a local stamp (`YYYY-MM-DDTHH:MM`) into its ISO date and minutes since midnight (`0..1439`). */
export function slotOf(stamp: string): { date: string; minutes: number } {
  const m = STAMP_RE.exec(stamp)
  if (!m) return { date: stamp.slice(0, 10), minutes: 0 }
  const hours = m[2] ? Number(m[2]) : 0
  const mins = m[3] ? Number(m[3]) : 0
  return { date: m[1], minutes: hours * 60 + mins }
}

/** Build a minute-precision local stamp (`YYYY-MM-DDTHH:MM`) on `date`, clamping `minutes` to `0..1439`. */
export function stampAt(date: string, minutes: number): string {
  const [y, m, d] = parseDate(date)
  const clamped = Math.max(0, Math.min(MINUTES_IN_DAY - 1, Math.round(minutes)))
  const hh = Math.floor(clamped / 60)
  const mm = clamped % 60
  return `${formatYmd(y, m, d)}T${pad(hh)}:${pad(mm)}`
}

/** Snap `minutes` to the nearest `step`-minute increment (default 15), bounded within the day (`0..1439`). */
export function snapMinutes(minutes: number, step = 15): number {
  const s = step > 0 ? step : 15
  const max = Math.floor((MINUTES_IN_DAY - 1) / s) * s
  return Math.max(0, Math.min(max, Math.round(minutes / s) * s))
}

/**
 * Side-by-side column layout for one day in week scale: events falling in the same `slot`-minute bucket
 * (`Math.floor(minutes / slot)`, default 30) share a group (`cols` = group size, `col` = index in id-stable order).
 */
export function layoutDay(
  events: readonly { id: string; minutes: number }[],
  slot = 30,
): Map<string, { col: number; cols: number }> {
  const size = slot > 0 ? slot : 30
  const groups = new Map<number, { id: string; minutes: number }[]>()
  for (const ev of events) {
    const bucket = Math.floor(ev.minutes / size)
    const list = groups.get(bucket)
    if (list) list.push(ev)
    else groups.set(bucket, [ev])
  }
  const out = new Map<string, { col: number; cols: number }>()
  for (const list of groups.values()) {
    list.sort((a, b) => a.minutes - b.minutes || a.id.localeCompare(b.id))
    const cols = list.length
    for (let i = 0; i < cols; i++) {
      out.set(list[i].id, { col: i, cols })
    }
  }
  return out
}
