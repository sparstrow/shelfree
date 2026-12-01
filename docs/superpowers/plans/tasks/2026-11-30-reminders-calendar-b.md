# Brief — Reminders calendar B: calendar template + Reminders page

Worktree: `D:\Sparstrow\shelfree-cal-b` (branch `cal/b`). **Do not run any shell commands** — read and search with
your built-in file tools only, write with your edit tools. The reviewer runs every check. Do not commit.

Run A is building, in parallel, the pure functions and data hooks listed under **Fixed names** in the plan. They do
not exist in your tree yet: **import and call them by exactly those names and signatures** (`@/domain/calendar`,
`occurrencesInRange` / `reschedule` / `calendarTone` / `worstTone` / `CalendarTone` from `@/domain/reminders`,
`useRescheduleReminder` from `@/data/queries/reminders`, `me.remindersLayout` / `me.remindersScale`,
`ReminderDialog`'s `initialDue` prop). Type errors from their absence are expected; the reviewer merges both runs.

## Read first
1. `CLAUDE.md` — page templates, tokens, motion/hover, full input model, quiet pages, keyboard shortcuts.
2. `docs/superpowers/specs/2026-11-30-reminders-calendar.md` — whole spec (the source of truth for behaviour).
3. `docs/superpowers/plans/2026-11-30-reminders-calendar.md` — **Fixed names**, tasks 7–10.
4. `apps/web/src/features/reminders/RemindersPage.tsx`, `dataset.ts`, `cells.tsx`, `shortcuts.ts`;
   `apps/web/src/routes/reminders/index.tsx` and `reminders.tsx` (both routes render the page — change both).
5. `apps/web/src/components/list-page/ListPage.tsx` (how it renders `TopBar` + `topBarExtra`; `OPEN_LAYER_SELECTOR`
   / `isTypingTarget` from `lib/keyboard.ts`), `apps/web/src/app/shell/TopBar.tsx`.
6. `apps/web/src/components/reminders/` — `format.ts` (`formatDue`, `reminderStatusView`, `PRIVATE_NOTE`),
   `ReminderStatus.tsx`, `SnoozeMenu.tsx` (`SnoozeDialog`), `use-reminder-actions.ts`, `ReminderDialog.tsx`.
7. UI primitives: `components/ui/popover.tsx`, `context-menu.tsx`, `button.tsx`, `skeleton.tsx`; `lib/utils.ts` `cn`;
   tokens in `styles/tokens.css` (`bg-panel`, `bg-card`, `text-muted-foreground`, `text-bad-fg`, `bg-bad-bg`,
   `border-border`, `hover-lift`, `shadow-base` — search for the tone classes `ReminderStatus.tsx` uses and reuse them).
8. `apps/web/src/app/shortcuts.ts` + `components/list-page/shortcut-meta.ts` (format of a template's `ShortcutEntry[]`).
9. Workspace week start: `useSettings()` (`data/queries/settings.ts`) → `.data.regional.weekStart`. Personal default
   time: `resolveDefaultTime(me.reminderDefaultTime, useReminderSettings().defaultTime)`. Dates in titles use
   `fmtDate` / month names; times are `HH:MM`.
10. An existing e2e for reminders: `apps/web/e2e/reminders*.spec.ts` (sign-in/setup helpers, how seeded reminders are
    found), `e2e/settings-regional*.spec.ts` or similar for changing Week starts on.

## Files you own (touch nothing else)
| File | Change |
|---|---|
| `apps/web/src/components/calendar/CalendarView.tsx` (new) | The template (props per *Fixed names*). Header (‹ Today › + period title + Month/Week segmented switch, same look as `ViewTabs` in RemindersPage), body = `MonthGrid` or `WeekGrid`, phone layout (< 768 px via `matchMedia`) = dots + agenda. Owns focus (roving tabindex on days/slots and chips), keys, drag, empty line, loading skeleton, error + Retry. Doc comment: what a page gives, what the template owns. |
| `components/calendar/MonthGrid.tsx`, `WeekGrid.tsx`, `CalendarChip.tsx`, `use-calendar-drag.ts`, `use-calendar-keys.ts` (new) | Split as you see fit; keep each focused. Chip: time (mono, tabular) + code (mono) + title, truncated; tone classes; projected = dashed border, no icon, `aria-disabled` drag; done = muted + line-through + check icon; snoozed = `BellOff` icon; overdue = bad tone + `AlertCircle`. Month: ≤ 3 chips then *+N more* button → Popover listing all chips of that day. Week: 24 × 48 px rows, scroll to `scrollToMinutes` on mount and on scale change, now-line in today's column, `layoutDay` for side-by-side (max 3 then *+N*). Drag: pointer events, 6 px threshold, ghost follows pointer, target cell tinted, Esc cancels, month keeps time / week snaps to 15 min via `snapMinutes`; touch drag off on phone. Motion 150 ms; `motion-reduce:` variants. |
| `components/calendar/shortcut-meta.ts` (new) | `CALENDAR_SHORTCUTS: readonly ShortcutEntry[]` — every key in the spec table. |
| `apps/web/src/features/reminders/RemindersPage.tsx` | Props gain `layout: 'list' | 'calendar'`, `onLayoutChange`, `scale`, `anchor`, `onCalendarChange({ scale?, anchor? })`. A `LayoutSwitch` (List / Calendar, `HelpTarget` label *Layout*) in the top bar next to `ViewTabs`, in both layouts. Calendar layout renders `TopBar` (same props as ListPage passes: pageLabel, count, New) with the same extras, then `CalendarView`. Events: one per reminder at `effectiveDue` + projected via `occurrencesInRange(r, from, to)` (`id` = `${no}@${stamp}` for projected; clicking one opens the real reminder). Chip popover: record (link via `recordPath`, *· deleted* when orphaned), due (`formatDue`), notes or `PRIVATE_NOTE`, assignee, repeat, and the same actions as `pageActions` + Delete with Undo (reuse `deleteReminder` / `restoreReminders` like the list's `remove`). Right-click chip = same actions in a ContextMenu. `onCreate(stamp)` opens `ReminderDialog` with `initialDue`. `onMove` → `useRescheduleReminder`, then `toast(\`${no} moved to ${date}, ${time}\`, { action: { label: 'Undo', onClick: restore previous row } })`; refuse (toast error) when not `may(r)`. Page keys `E D Z O` act on the focused chip in calendar mode; `N` uses the focused day (`initialDue`). New key **`L`** toggles layout (guarded like `N`). |
| `apps/web/src/features/reminders/shortcuts.ts` | `REMINDER_LAYOUT_SHORTCUT` (`l`, *Switch between list and calendar*). |
| `apps/web/src/routes/reminders/index.tsx`, `reminders.tsx` | `validateSearch` adds `layout: z.enum(['list','calendar'])`, `scale: z.enum(['month','week'])`, `date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)` — all `.optional().catch(undefined)`. Absent `layout` → `me.remindersLayout`; absent `scale` → `me.remindersScale`; absent `date` → today (`workspaceNow().slice(0,10)`). Navigate with `replace: true`, keep the other params. |
| `apps/web/src/app/shortcuts.ts` | A **Calendar** group from `CALENDAR_SHORTCUTS`; add `REMINDER_LAYOUT_SHORTCUT` to the Reminders group. Update its test if it counts groups. |
| `apps/web/e2e/reminders-calendar.spec.ts` (new) | The Playwright list in the spec's *Testing*. Use roles/labels (`getByRole('button', { name: … , exact: true })`); give chips `aria-label` like `REM00001 · PO-0042 · 3 Dec 10:00` and day cells `aria-label` like `3 December 2026` so tests can target them. Today in tests is the machine's date — compute expected cells from seed offsets, never hard-code a date. |

## Rules that differ from a naive build
- No hardcoded colours or spacing values outside the token scale; dynamic positions (top/height/left/width of week
  chips, drag ghost) may use inline `style`.
- Never import seed data or touch localStorage in components.
- The calendar template must not import anything from `features/` or reminder-specific modules (except the
  `CalendarTone` type) — Reminders adapts its rows to `CalendarEvent`.
- Status = colour + icon + text (the chip's `aria-label` and a visually hidden status word).
- Everything keyboard-reachable; popovers stay on-screen (Radix collision handling).

## Out of scope
`domain/`, `data/`, seed, personal settings, `ReminderDialog.tsx`, docs — run A and the reviewer own those.

## Acceptance (reviewer checks)
Typecheck / lint / unit / build / e2e after merging with run A; the page verified in the browser at 1440 px and
375 px. Your final message lists every file changed and anything you could not finish.
