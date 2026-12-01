# Spec — Reminders calendar view

**Date:** 2026-11-30
**Status:** Approved 2026-11-30 (the user handed spec, plan and build to Claude: "I'll leave you with the spec,
and planning, orchestrating the task with agy"). Plan: `docs/superpowers/plans/2026-11-30-reminders-calendar.md`.
**Extends:** `docs/superpowers/specs/2026-11-28-reminders.md` (shipped). Page doc: `docs/reminders/README.md`.

## Problem

The Reminders page is a grid sorted by due time. It answers "what's next", but not "what does my week look like",
"how busy is the run-up to Pournami", or "is anything piled on the same morning". Kanalora's work comes in waves
(monthly full moon, Karthigai Deepam), so people plan by the calendar. A list can't show spacing, clusters or
gaps, and it can't let you move a reminder to another day by dragging it.

## Decisions

1. **Same page, second layout.** Reminders gets a **List | Calendar** switch in its top bar, in the URL
   (`?layout=calendar`, absent = list). The existing views (Mine, Overdue, Upcoming, Snoozed, Done, Assigned by
   me, All I can see) keep working in both layouts, so *Calendar + Mine* shows my reminders on a calendar. No new
   route, sidebar entry or module.
2. **The calendar is a template, not a page-only build.** `components/calendar/CalendarView.tsx` takes generic
   events (`{ id, start, title, subtitle?, tone, muted?, projected?, draggable? }`) and render/handler props.
   Reminders is its first user; production schedules, deliveries and sales follow-ups can reuse it later. Date
   maths lives in pure `domain/calendar.ts`.
3. **Two scales: Month (default) and Week.** `?scale=week` (absent = month).
   - **Month:** 6×7 grid starting on the workspace's **Week starts on** (Regional & format, Monday by default).
     This is the first screen to use that setting. Each day shows up to 3 event chips (time + record code +
     title, truncated), then *+N more*, which opens a popover with that day's full list. Days outside the month
     are dimmed, today is ringed.
   - **Week:** seven day columns × 24 hourly rows (48 px per hour). It opens scrolled so the person's default
     reminder time (personal, else workspace, 09:00) is near the top. Events sit in their 30-minute slot, and
     events in the same slot sit side by side. A line marks "now" in today's column.
   - Header: *‹ Today ›*, the period title (*December 2026* / *30 Nov – 6 Dec 2026*, dates in the display
     format), and a Month | Week switch. The period is in the URL (`?date=2026-12-01`, absent = today) so a
     calendar position can be shared.
4. **What an event shows.** One chip per reminder at its **effective due** (snoozed until, else due).
   - **Colour + icon + text**, same as the grid's Status: Open (neutral), Overdue (bad tone), Snoozed
     (bell-off icon), Done (check, muted, struck through).
   - Orphaned reminders read *PO-0051 · deleted*.
   - Notes I can't read are never shown; the chip shows the record only.
5. **Repeats are projected.** A repeating, not-done reminder also shows its future occurrences in the visible
   range as **projected** chips (dashed border, no status icon), computed with `nextDueAt` from the series'
   current due date and stopping at `repeatUntil`. They're read-only: clicking one opens the real (current)
   reminder; they can't be dragged or completed. They exist only in the view and are never stored. A projection
   cap of 62 per series per range guards a daily repeat on a long range.
6. **Click → popover, not drawer.** Clicking a chip (or Enter on a focused chip) opens a small popover:
   - The record (code, title, type, linked), due date and time, notes (or *Private note*), assignee, repeat.
   - Actions as on the list: **Open record**, **Edit**, **Done** / **Reopen**, **Snooze…**, **Delete**, with
     Undo on delete via the same mutations.
   - Right-click a chip gives the same actions as a context menu.
   - Edit and Snooze use the existing `ReminderDialog` and `SnoozeDialog`.
7. **Create from a day.**
   - Click empty space in a month day, or press Enter on a focused day, to open *New reminder* with that date
     and the default time.
   - In week, click a slot to get that date and the slot's time.
   - Right-click a day or slot ▸ *New reminder on 3 Dec*.
   - `N` uses the focused day.
   - `ReminderDialog` gains an optional `initialDue` (local stamp) prop. The record still has to be picked.
8. **Drag to reschedule.** Drag a chip you may edit (`canEdit`, not done, not projected) to another day (month:
   keeps its time) or slot (week: takes the slot's time, 15-minute snap). Dropping:
   - writes `dueAt`;
   - if it was snoozed, clears the snooze (status back to Open), because a new due time replaces the snooze;
   - clears `firedAt` so it fires again at the new time;
   - shows a toast *"REM00004 moved to 3 Dec, 10:00"* with **Undo**.
   A drop in the past is allowed (consistent with the editor: it fires at once). Dragging uses pointer events
   (mouse and touch, 6 px threshold) with a lifted chip and a highlighted target cell; Esc cancels. Keyboard
   equivalent: `Alt+←/→` moves the focused chip a day, `Alt+↑/↓` 15 minutes (week only).
9. **Phone width (< 768 px).** Month shows a dot per day with events (colour of the worst status: overdue >
   open > snoozed > done) and an agenda list of the selected day under the grid. Week becomes a 7-day agenda
   list. Drag is off; Edit changes the date instead.
10. **Personal settings, off by default.** Personal ▸ Notifications ▸ Reminders gets two rows:
    - **Reminders opens in** (List / Calendar, default List);
    - **Calendar shows** (Month / Week, default Month).
    The URL wins when present. Workspace: none new (Week starts on and default time already exist). Module: the
    existing *Reminders* switch covers it. Terminology: none new. Per CLAUDE.md, it's built for 1 to 1,000
    reminders: month caps chips per day, week stacks side by side up to 3 then *+N*, and projections are capped.

Tier note (parked): Starter base, on by default, the same as Reminders.

## Pure functions — `src/domain/calendar.ts` (Vitest)

- `weekStartIndex(weekStart: 'Monday' | 'Sunday')` → 1 | 0.
- `monthGrid(anchor: 'YYYY-MM-DD', weekStart)` → 42 ISO dates (6 weeks) covering the anchor's month.
- `weekDays(anchor, weekStart)` → 7 ISO dates of the anchor's week.
- `shiftPeriod(anchor, scale, step)` → the anchor moved ±1 month (day clamped: 31 Jan + 1 month → 28/29 Feb) or
  ±7 days.
- `periodRange(anchor, scale, weekStart)` → `{ from, to }` (inclusive dates) of what is visible.
- `slotOf(stamp)` → `{ date, minutes }`; `stampAt(date, minutes)` → local stamp; `snapMinutes(m, 15)`.
- `layoutDay(events)` → side-by-side columns for overlapping 30-minute slots (`{ id, col, cols }`).

In `src/domain/reminders.ts` (extends it):
- `occurrencesInRange(r, from, to, cap = 62)` → projected due stamps after the current one, within the range,
  up to `repeatUntil` (uses `nextDueAt`, so the month-end clamp holds: 31 Jan monthly → 28 Feb → 31 Mar).
- `reschedule(r, dueAt, now)` → `dueAt` set, snooze cleared (status open), `firedAt` cleared, `updatedAt` set;
  refuses a done reminder.
- `calendarTone(r, now)` → `'overdue' | 'open' | 'snoozed' | 'done'`; `worstTone(list, now)` for the phone dots.

## Data seam

- No new storage. The calendar reads the same `useReminders(view)` query and filters to `periodRange` on the
  client. Drag uses a new `useRescheduleReminder()` mutation in `data/queries/reminders.ts` → `remindersApi.
  reschedule(no, dueAt)` in `data/api/` (applies `reschedule` from the domain), with optimistic update and the
  undo writing the previous row back (same pattern as snooze).
- Seed: add 4–6 reminders spread over the next 5 weeks so the month view isn't empty (a cluster on the
  Pournami week, two on the same morning to show side-by-side, one monthly repeat). Kanalora-shaped, dates
  relative to "now" like the existing seed.
- `Me` gets `remindersLayout: 'list' | 'calendar'` (default `'list'`) and `remindersScale: 'month' | 'week'`
  (default `'month'`), zod defaults so stored profiles still parse.

## Screens & states

- Loading: skeleton grid (the template's). Error: the page's error state with Retry. Empty period: the grid still
  renders, with a quiet line under the header *No reminders in December. Click a day to add one.*
- The views tab strip, New reminder button and the List | Calendar switch sit in the same top bar in both
  layouts, so switching moves nothing. Calendar mode hides the grid's search/filter/columns controls, since
  the views filter it.
- Motion: period change slides 12 px in the direction of travel (150 ms); chip hover lifts (`hover-lift`); the
  dragged chip follows the pointer with a shadow; the target cell tints; the popover fades/scales as other
  popovers do. Respect `prefers-reduced-motion`.
- Quiet pages: `HelpTarget` on the switch label *Layout* and on the two new personal rows (help map entries in
  `REMINDER_HELP` / personal help); no inline descriptions.

## Keyboard & mouse (add to `src/app/shortcuts.ts` → Settings ▸ Keyboard shortcuts in the same turn)

Template keys (`components/calendar/shortcut-meta.ts`, group **Calendar**):

| Key / gesture | Does |
|---|---|
| `←` `→` `↑` `↓` | Move the focused day (month) / day and hour (week) |
| `PageUp` / `PageDown` | Previous / next month or week |
| `T` | Today |
| `M` / `W` | Month / Week |
| `Enter` | On a day or slot: new reminder there. On a chip: open its popover |
| `Alt+←/→`, `Alt+↑/↓` | Move the focused chip a day / 15 minutes (week) |
| Drag a chip | Reschedule (Esc cancels) |
| Right-click a chip / a day | Chip actions / *New reminder on …* |

Reminders page key: **`L`** toggles List / Calendar (added to the page's `shortcuts.ts` group). The existing `N`,
`E`, `D`, `Z`, `O` act on the focused chip in calendar mode. All of these are guarded by the existing typing and
open-layer checks.

## Security & compliance

- No new data or PII fields. Notes stay redacted in chips and popovers exactly as in the grid (`notesHidden`).
- Reschedule is an update: the backend emits `reminder.updated` with old/new `dueAt` (and `reminder.snoozed`
  is not emitted, because snooze is cleared). Permission is the same as edit (`canEdit`), enforced server-side.
- Projected occurrences are view-only; no endpoint creates them.

## Backend handoff (into `docs/reminders/README.md`)

- `GET /reminders?view=&from=&to=` gets a date range (by effective due) so a calendar loads one period; the
  server may also return `projected[]` per series, or leave it to the client (same rule as
  `occurrencesInRange`).
- `POST /reminders/:no/reschedule { dueAt }` (or PATCH `dueAt`): clears snooze and fired state in the same
  write.
- Users: `reminders_layout`, `reminders_scale` preferences.

## Docs & gaps (same turn as the build)

- `docs/reminders/README.md`: Calendar layout section, functions, URL params, keys, backend notes.
- `docs/personal-settings/README.md`: the two rows. `docs/regional/README.md`: Week starts on is now read by
  the calendar. Shortcuts catalogue: Calendar group + `L`.
- `docs/gaps.md`: note on the G-029 closure that week start is now applied (no longer unused).

## Testing

- **Vitest:**
  - `domain/calendar.ts`: month grid for Monday and Sunday starts, including a month starting on the week's
    first day, Feb in a leap year, month shift clamp, week range across a year end, layoutDay overlaps.
  - `occurrencesInRange`: daily/weekly/monthly with clamp, `repeatUntil`, cap, done → none.
  - `reschedule`: snoozed → open, firedAt cleared, done refused.
  - `calendarTone` / `worstTone`.
- **Playwright** (`e2e/reminders-calendar.spec.ts`):
  - switch to Calendar (URL `layout=calendar`), see a seeded reminder on its day;
  - next/previous/Today;
  - Week scale shows it in its hour;
  - click a day → dialog pre-filled with that date;
  - chip popover → Done updates the chip;
  - drag a chip to another day → toast + Undo restores;
  - a weekly repeat shows projected chips;
  - Week starts on = Sunday (Regional & format) puts Sunday first;
  - `L` toggles;
  - personal *Reminders opens in = Calendar* opens the calendar;
  - phone width shows dots + agenda.

## Out of scope

- Full-moon / Karthigai Deepam markers on the calendar (needs a lunar calendar source; Pournami repeat is
  already out of scope).
- Day scale and year scale.
- Multi-person side-by-side (team) calendar.
- ICS export / calendar sync.
- Showing other records (POs' expected dates) on the same calendar. The template allows it later.
