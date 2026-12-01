# Plan — Reminders calendar view

Spec: `docs/superpowers/specs/2026-11-30-reminders-calendar.md`. Branch `claude/reminders-calendar`.
Orchestration: Claude plans and reviews; two `agy` runs build in parallel worktrees (files split so none overlap);
Claude merges, runs every check, verifies in the browser, writes docs, opens the PR.

## Fixed names (both runs code against these)

```ts
// domain/calendar.ts
export type CalendarScale = 'month' | 'week'
export type WeekStart = 'Monday' | 'Sunday'
export function weekStartIndex(weekStart: string): 0 | 1            // 'Sunday' → 0, anything else → 1
export function monthGrid(anchor: string, weekStart: string): string[]   // 42 'YYYY-MM-DD'
export function weekDays(anchor: string, weekStart: string): string[]    // 7
export function shiftPeriod(anchor: string, scale: CalendarScale, step: number): string
export function periodRange(anchor: string, scale: CalendarScale, weekStart: string): { from: string; to: string }
export function slotOf(stamp: string): { date: string; minutes: number }   // 'YYYY-MM-DDTHH:MM'
export function stampAt(date: string, minutes: number): string
export function snapMinutes(minutes: number, step?: number): number      // default 15
export function layoutDay(events: readonly { id: string; minutes: number }[], slot?: number): Map<string, { col: number; cols: number }>
export function addDays(date: string, n: number): string

// domain/reminders.ts (additions)
export type CalendarTone = 'overdue' | 'open' | 'snoozed' | 'done'
export function occurrencesInRange(r: Reminder, from: string, to: string, cap?: number): string[] // stamps, excl. current
export function reschedule(r: Reminder, dueAt: string, now: string): Reminder  // throws on done
export function calendarTone(r: Pick<Reminder, 'status'|'dueAt'|'snoozedUntil'>, now: string): CalendarTone
export function worstTone(list: readonly Pick<Reminder, 'status'|'dueAt'|'snoozedUntil'>[], now: string): CalendarTone | null

// data
remindersApi.reschedule(no: string, dueAt: string): Promise<Reminder>
useRescheduleReminder(): mutation { no, dueAt } — optimistic; returns previous row for undo
useRestoreReminders() (exists) — undo writes the previous row back
Me.remindersLayout: 'list' | 'calendar' (default 'list'); Me.remindersScale: 'month' | 'week' (default 'month')

// ReminderDialog
initialDue?: string   // local stamp 'YYYY-MM-DDTHH:MM', used only when creating

// components/calendar (template)
export interface CalendarEvent { id: string; start: string; title: string; code?: string; tone: CalendarTone;
  muted?: boolean; projected?: boolean; draggable?: boolean; ariaLabel: string }
export interface CalendarViewProps {
  events: readonly CalendarEvent[]; scale: CalendarScale; anchor: string; weekStart: string; now: string;
  scrollToMinutes?: number; isLoading?: boolean; error?: unknown; onRetry?: () => void; emptyText?: string;
  onScaleChange(scale): void; onAnchorChange(anchor): void;
  onCreate(stamp: string): void;            // day/slot click, Enter, right-click ▸ New
  onOpen(id: string): void | renderPopover(id, close): ReactNode   // chip click / Enter
  renderMenu?(id): ReactNode                // right-click chip (ContextMenu items)
  onMove?(id: string, stamp: string): void  // drop / Alt+arrows
  focusedId / onFocusChange                  // so page keys E/D/Z/O act on the focused chip
}
```

## Tasks

| # | Task | Owner |
|---|---|---|
| 1 | `domain/calendar.ts` + tests | agy A |
| 2 | `domain/reminders.ts` additions + tests | agy A |
| 3 | `remindersApi.reschedule` + `useRescheduleReminder` | agy A |
| 4 | Seed: 5 more reminders across the next 5 weeks | agy A |
| 5 | `Me.remindersLayout/remindersScale` + Personal ▸ Notifications rows + help | agy A |
| 6 | `ReminderDialog.initialDue` | agy A |
| 7 | `components/calendar/` template: `CalendarView.tsx`, `MonthGrid`, `WeekGrid`, `CalendarHeader`, drag, keys, phone agenda, `shortcut-meta.ts` | agy B |
| 8 | Reminders page: List / Calendar switch, `?layout` `?scale` `?date`, chips, popover, menu, drag → reschedule + Undo, `L` key, personal default | agy B |
| 9 | Shortcuts catalogue: Calendar group + `L` | agy B |
| 10 | `e2e/reminders-calendar.spec.ts` | agy B |
| 11 | Merge, typecheck / lint / unit / build / e2e, browser check, fixes | Claude |
| 12 | Docs: reminders, personal-settings, regional, gaps; PR + auto-merge | Claude |

Briefs (kept in the tree, like earlier runs): `docs/superpowers/plans/tasks/2026-11-30-reminders-calendar-a.md`, `…-b.md`.
