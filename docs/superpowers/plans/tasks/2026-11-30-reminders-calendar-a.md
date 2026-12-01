# Brief — Reminders calendar A: domain, data, settings

Worktree: `D:\Sparstrow\shelfree-cal-a` (branch `cal/a`). **Do not run any shell commands** — read and search with
your built-in file tools only, write with your edit tools. The reviewer runs every check. Do not commit.

## Read first
1. `CLAUDE.md` (data seam, pure domain + Vitest, quiet pages, settings section template).
2. `docs/superpowers/specs/2026-11-30-reminders-calendar.md` — whole spec.
3. `docs/superpowers/plans/2026-11-30-reminders-calendar.md` — **Fixed names** (use them exactly) and tasks 1–6.
4. `apps/web/src/domain/reminders.ts` (+ `reminders.test.ts`) — `Stamp`, `stampMs`, `msToStamp`, `nextDueAt`,
   `effectiveDue`, `isOverdue`, `snooze`, `ReminderError`. Follow its style (doc comment per export).
5. `apps/web/src/data/api/reminders.ts` — `remindersApi.update` (how a due change clears snooze + `firedAt`) and
   `snooze` (load → domain → upsert, error wrapping). `apps/web/src/data/queries/reminders.ts` —
   `useSnoozeReminder` (copy its shape and invalidation).
6. `apps/web/src/data/seed/reminders.ts` — the `at(days, time)` helper and Kanalora tone.
7. `apps/web/src/data/api/session.ts` (`meSchema`, defaults), `features/settings/personal/NotificationsSection.tsx`
   + `personal/help.ts` (the *Reminders* group).
8. `apps/web/src/components/reminders/ReminderDialog.tsx`.

## Files you own (touch nothing else)
| File | Change |
|---|---|
| `apps/web/src/domain/calendar.ts` (new) + `calendar.test.ts` | All functions under *Fixed names*. Pure string date maths on `YYYY-MM-DD` (use `Date.UTC`, never local `Date` parsing). `monthGrid`: first cell = the week-start day on/before the 1st; always 42 cells. `shiftPeriod` month: clamp day (2027-01-31 +1 → 2027-02-28; 2028-01-31 → 2028-02-29). `periodRange` = first..last visible cell. `layoutDay`: events in the same 30-min slot (`Math.floor(minutes/slot)`) share a group; `cols` = group size, `col` = index in id-stable order. |
| `apps/web/src/domain/reminders.ts` (+ test) | `occurrencesInRange`, `reschedule`, `calendarTone`, `worstTone`, type `CalendarTone`. `occurrencesInRange`: none when `repeat==='never'` or status done; iterate `nextDueAt` from `effectiveDue`-independent **`dueAt`** (anchor = original `dueAt`, so month-end clamp holds), include stamps whose date is within `[from,to]`, stop past `to`, past `repeatUntil`, or at `cap` (default 62). `reschedule`: throw `ReminderError('A done reminder can’t be moved.')` when done; else `{...r, dueAt: toMinute(dueAt), status:'open', snoozedUntil:null, firedAt:null, updatedAt: now}`. `calendarTone`: done → `done`; overdue (`isOverdue`) → `overdue`; snoozed → `snoozed`; else `open`. `worstTone`: overdue > open > snoozed > done, null for empty. Tests per spec *Testing*. |
| `apps/web/src/data/api/reminders.ts` (+ `reminders.test.ts`) | `reschedule(actor, no, dueAt, now = nowStamp())` — `canEdit` check (same error as `update`), domain `reschedule`, upsert. Doc comment `POST /reminders/:no/reschedule`. One test. |
| `apps/web/src/data/queries/reminders.ts` | `useRescheduleReminder()` — `mutationFn({ no, dueAt })`, invalidates like snooze. |
| `apps/web/src/data/seed/reminders.ts` | 5 more reminders (continue the numbering), for the actor seeded as "me" unless noted: a cluster of two at the same morning (`at(7,'10:00')`, `at(7,'10:00')` — e.g. kiln batch check with Kailash Ceramics Works, confirm cone packs with the cone vendor), one at `at(10,'16:30')` on a customer (pooja store Pournami order), one monthly repeat at `at(4,'09:00')` (*Monthly stock count of finished holders*, on an Item), one at `at(21,'11:00')` on an assembly order. Use only record numbers that exist in seed data (search `seed-data.js`). Update the header comment list. Fix any seed-count assertion in tests you can find with search (`reminders.test.ts`, e2e files: search for `REM0001` / counts like `toHaveCount(` near reminders) — list them in your final message if you cannot fix them. |
| `apps/web/src/data/api/session.ts` | `remindersLayout: z.enum(['list','calendar']).default('list')`, `remindersScale: z.enum(['month','week']).default('month')` + defaults object entries + doc comments. |
| `features/settings/personal/NotificationsSection.tsx`, `personal/help.ts` | Two rows in the *Reminders* group, after the existing rows: *Reminders opens in* (select List / Calendar), *Calendar shows* (select Month / Week). Add both keys to `KEYS`. Help entries (quiet page: one-line description + options). |
| `apps/web/src/components/reminders/ReminderDialog.tsx` | `initialDue?: string` prop: when creating (no `reminder`), the date and time fields start from it instead of today/default time. Doc comment. |

## Out of scope
`components/calendar/`, `features/reminders/`, routes, `app/shortcuts.ts`, e2e, docs — run B and the reviewer own those.

## Acceptance (reviewer checks)
- `pnpm typecheck`, `pnpm lint`, `pnpm test` pass; every new export has a test.
- Personal ▸ Notifications shows the two rows; saving persists.
- Your final message lists every file changed and anything you could not finish.
