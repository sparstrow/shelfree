# Brief — Reminders R3: scheduler, bell inbox, toasts

Worktree: `D:\Sparstrow\shelfree-rem-r3` (branch `rem/r3`). **Do not run any shell commands** — read and search with
your built-in file tools only, and write files with your edit tools. The reviewer runs typecheck, lint, tests,
build and the browser checks. Do not commit.

## Read first
1. `CLAUDE.md` (tokens, hover states, keyboard rules, quiet pages, data seam).
2. `docs/superpowers/specs/2026-11-28-reminders.md` — sections *Bell inbox*, *Toasts*, *Firing in the prototype*.
3. `docs/superpowers/plans/2026-11-28-reminders.md` — **Task 6 only**.
4. Foundation already built (read the source, use exactly these names):
   - `apps/web/src/domain/reminders.ts` — `toLocalStamp`, `effectiveDue`, `isOverdue`, `isDue`, `wantsToast`,
     `dueToFire(list, userId, now)`, `nextDueTimer(list, userId, now): number | null` (0 = something due now),
     `batchForToast(list, userId, now) => { single, summaryCount }`, `resolveSnooze(preset, now, defaultTime)`,
     `resolveDefaultTime(personal, workspace)`, `SNOOZE_PRESETS`, `SNOOZE_PRESET_LABELS`, `sortReminders`,
     `MISSED_GRACE_MS`.
   - `apps/web/src/domain/reminder-targets.ts` — `targetLabel(type)`, `recordPath(type, no)`.
   - `apps/web/src/data/queries/reminders.ts` — `useReminderActor()`, `useReminders(view)`, `useDueReminders()`,
     `useSnoozeReminder()` (`{ no, until }`), `useCompleteReminder()` (`no`, returns `{ done, next }`),
     `useMarkRemindersFired()` (`nos[]`).
   - `apps/web/src/data/queries/settings.ts` — `useReminderSettings()` (`snoozePresets`, `defaultTime`).
   - `apps/web/src/data/queries/session.ts` `useMe()` — `me.reminderToasts`, `me.reminderDefaultTime`.
5. Shell: `apps/web/src/app/shell/AppShell.tsx`, `apps/web/src/app/shell/TopBar.tsx` (the bell button at ~line 102
   is inert today), `apps/web/src/components/ui/popover.tsx`, `apps/web/src/components/ui/sonner.tsx`, and how
   `toast` from `sonner` is used in `components/list-page/ListPage.tsx` (action buttons, undo).

## Files you own (touch nothing else)
| File | What |
|---|---|
| `apps/web/src/app/shell/ReminderScheduler.tsx` (new) | Renders nothing. Mounted once in `AppShell`. |
| `apps/web/src/app/shell/BellInbox.tsx` (new) | Bell button + badge + popover inbox. |
| `apps/web/src/app/shell/reminder-toast.tsx` (new) | `showReminderToast(r, actions)` / `showSummaryToast(count, onShow)`. |
| `apps/web/src/app/shell/bell-store.ts` (new, optional) | Tiny zustand store `{ open, setOpen }` so the summary toast's *Show* and `Alt+B` can open the bell. Follow `app/stores/ui.ts` style. |
| `apps/web/src/app/shell/TopBar.tsx` | Replace the inert bell `<button>` with `<BellInbox />`. Nothing else. |
| `apps/web/src/app/shell/AppShell.tsx` | Mount `<ReminderScheduler />`. Nothing else. |
| `apps/web/src/domain/reminder-delivery.ts` (new) + `reminder-delivery.test.ts` | Pure helpers you need (below). |

Another run is building `components/reminders/*` (dialog, panel, `SnoozeMenu`) in parallel — **do not import from
or create files there**. Build the bell's snooze choices locally (a small dropdown of `settings.snoozePresets`
minus `'pick'`, labels from `SNOOZE_PRESET_LABELS`); the reviewer will swap it for the shared `SnoozeMenu`.

## Scheduler rules
- Read `useDueReminders()` and `useReminders('all')` (for timing of upcoming ones) for the actor; if the actor is
  undefined, do nothing.
- One `setTimeout` armed to `nextDueTimer(list, actor.id, toLocalStamp(new Date()))`; clamp to max 2^31-1 ms and
  to at least 0. Re-arm whenever the list changes, and on `visibilitychange` (visible) and window `focus`.
  Clear on unmount.
- When it fires (or on first data load):
  1. `fresh = dueToFire(list, actor.id, now)`. If empty, re-arm and stop.
  2. **Mark first:** `markFired(fresh.map(r => r.no))` (mutateAsync). Only after it resolves, toast.
  3. Leader: `BroadcastChannel('shelfree-reminders')`. Pure helper `electLeader(myId, peers)` in
     `domain/reminder-delivery.ts` (lowest id wins; ids = random per tab, peers announced with a heartbeat every
     5 s, peers older than 12 s dropped). Only the leader toasts; non-leaders just let the query refetch. If
     `BroadcastChannel` is undefined, every tab is leader.
  4. Toast decision via `batchForToast(fresh, actor.id, now)`: each `single` → `showReminderToast`; if
     `summaryCount > 0` → one `showSummaryToast(summaryCount)` whose *Show* opens the bell.
  5. Skip all toasts when `me.reminderToasts === false`. Never toast when `wantsToast(r)` is false (email-only).
- Never toast the same reminder twice in one tab (keep a `Set` of `no + effectiveDue` already shown).

## Toast (sonner)
- Title: `<record type label> · <entityNo>` (mono code) — e.g. *Purchase order · PO00001*; description: entity
  label + first 80 chars of notes (or *Private note* if `notesHidden`). Duration `Infinity` (stays until acted on
  or dismissed; dismiss keeps it in the bell).
- Buttons: **Open** (navigate to `recordPath`, disabled/omitted when `orphanedAt`), **Snooze** (1 hour — the
  first preset in settings that isn't `'pick'`, resolved with `resolveSnooze`), **Done** (`useCompleteReminder`;
  if the result has `next`, follow with a toast *"Next: <weekday d Mon HH:MM>"*).
- Use sonner's `toast.custom` or `toast(title, { description, action, cancel })` — follow what `sonner.tsx` and
  existing usage support; three buttons likely need `toast.custom` with token-styled buttons.

## Bell inbox
- Button keeps the current classes (hover-lift, size-8…). Badge = `useDueReminders().data.length` for me (overdue +
  due now), hidden at 0, `99+` cap, `tabular-nums`, `bg-primary text-primary-foreground` (tokens only), small
  scale pulse when the count goes up (CSS transition / `animate-` class; respect `motion-reduce`).
  `aria-label` = `Notifications, N due` (or `Notifications` at 0), `aria-expanded`.
- Popover (`components/ui/popover`, align end, collision-aware, max-height capped, scrolls inside, width ~360 px):
  header *Reminders* + count; rows overdue first then due (`sortReminders`), each: type label + mono code, entity
  label, notes preview (1 line, or *Private note*), due time (`Overdue` tone `text-bad-fg` or the token used for
  bad elsewhere — grep `text-bad`), and actions **Open record** / **Snooze ▾** / **Done** (icon buttons with
  tooltips + aria-labels). Empty state *Nothing due.* Footer link *View all* → `/reminders?view=overdue`.
- Keyboard inside the popover: ↑/↓ move the active row, Enter opens the record, `D` done, `Z` opens snooze, Esc
  closes and returns focus to the bell. `Alt+B` anywhere opens/closes it (window keydown; ignore while typing in
  an input/textarea/contenteditable or when a dialog is open — copy the guard used by existing global keys, grep
  `isTyping` / `typing` in `src/app` and `components/list-page`). Export a `ShortcutMeta`-style array
  `BELL_SHORTCUTS` from `apps/web/src/app/shell/bell-shortcuts.ts` (new; follow the shape in
  `components/list-page/shortcut-meta.ts`) — the reviewer adds it to the catalogue.
- Hide the bell's reminder behaviour (render the plain bell, no badge) when the `reminders` module is off — read it
  the way the sidebar does (grep `isModuleOn`).

## Pure helpers (`domain/reminder-delivery.ts`, with Vitest tests)
- `electLeader(myId, peers: { id: string; seenAt: number }[], nowMs): boolean`
- `prunePeers(peers, nowMs, ttlMs = 12000)`
- `clampTimer(ms: number | null): number | null`
- `toastKey(r)` → `no + '@' + effectiveDue(r)`
- `bellBadge(count): string` (`''`, `'7'`, `'99+'`)

## Styling
Tailwind theme tokens only (see `apps/web/src/styles/tokens.css`); no hard-coded colours; hover feedback on every
button; icons from `lucide-react` like the rest of the shell.

## Out of scope
Email, the Reminders page, the dialog, panels, settings sections, `src/app/shortcuts.ts` catalogue, docs.

## Acceptance (reviewer checks)
- Seed reminder REM00003 (overdue, unfired) toasts once on first load; reload → no second toast; bell shows it.
- Snooze from the bell → it leaves the inbox; when the snooze time passes it toasts again.
- Done on a repeating reminder → *Next: …* toast.
- Two tabs open → only one toasts.
- `reminderToasts` off → badge still counts, no toasts.
- typecheck / lint / tests clean.
