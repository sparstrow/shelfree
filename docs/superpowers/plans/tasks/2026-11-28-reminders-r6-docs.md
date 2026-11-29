# Brief — Reminders R6a: documentation (backend handoff)

Worktree: `D:\Sparstrow\shelfree-rem-docs` (branch `rem/docs`). **Do not run any shell commands** — read and search with
your built-in file tools only; write with your edit tools. Touch **only files under `docs/`**, and **not**
`docs/gaps.md` (another run owns it). Do not commit.

## Read first
1. `CLAUDE.md` — the *Keep `docs/` in sync* rule (five-section shape; Backend-build notes with a *Decisions &
   deferred-to-backend* subsection; real backend equivalents for anything client-side), *Security & compliance*,
   *Scale-adaptive* (record tier hint + default on/off), *Quiet pages* (note the help-text map).
2. `docs/superpowers/specs/2026-11-28-reminders.md` (approved spec — the source of truth for behaviour, data model,
   API and backend job) and `docs/superpowers/plans/2026-11-28-reminders.md`.
3. Two good existing docs to copy the shape and tone from: `docs/notes/README.md` and `docs/personal-settings/README.md`.
4. The code as built (read it to get names, keys and behaviour exactly right — the docs must match the code, not
   only the spec):
   - `apps/web/src/data/schemas/reminder.ts`, `apps/web/src/data/seed/reminders.ts`
   - `apps/web/src/domain/reminders.ts`, `apps/web/src/domain/reminder-targets.ts`,
     `apps/web/src/domain/reminder-delivery.ts`, `apps/web/src/domain/reminder-settings.ts`
   - `apps/web/src/data/api/reminders.ts` (visibility + notes redaction, `ReminderError`, orphan / cascade / restore),
     `apps/web/src/data/queries/reminders.ts`, `apps/web/src/data/api/settings.ts` (`remindersSchema`),
     `apps/web/src/data/api/session.ts` (`reminderDelivery`, `reminderToasts`, `reminderDefaultTime`)
   - `apps/web/src/features/reminders/*` (page, dataset, views, shortcuts), `apps/web/src/components/reminders/*`
     (dialog, panel, snooze menu, help map `REMINDER_HELP`), `apps/web/src/components/lookup/RecordLookup.tsx`
   - `apps/web/src/app/shell/ReminderScheduler.tsx`, `BellInbox.tsx`, `reminder-toast.tsx`, `bell-shortcuts.ts`
   - `apps/web/src/features/settings/reminders/*` (`REMINDER_SETTINGS_HELP`),
     `apps/web/src/features/settings/personal/NotificationsSection.tsx`
   - `docs/gaps.md` G-042 (browser clock, not workspace time zone) and G-043 (generic `useList('reminders')`
     bypasses visibility) — reference them, don't edit gaps.md.
   - Templates opt-in and the delete-with-reminders dialog are being built in parallel (plan Tasks 7–8): describe
     them from the spec (decision 6 and *Reminders on a linked record*) and say which pages opt in: purchase orders,
     purchase receipts, BOMs, assembly orders, vendors, customers, items, contacts, employees.

## Files to write / update
| File | What |
|---|---|
| `docs/reminders/README.md` (new) | Full page doc, sections: **Overview** (what, tier hint: Starter base, on by default; likely Growth later for assigning to others + repeat), **Screens & states** (Reminders page + views; record panel on record / document pages and drawers; dialog with two-step record picker; bell inbox; toasts incl. summary toast; delete dialog; settings sections; loading / empty / error copy), **Data model** (reminder entity field table; workspace `settings.reminders`; user fields; collection name `reminders`; number series `REM`), **Interactions & business rules** (every rule from `domain/reminders.ts`: effective due, overdue, fire-once, snooze presets, repeat + month-end clamp, reopen, visibility + redaction, who can edit / assign, validation, delete keep / cascade, done always orphan), **Keyboard & mouse** table (page N E D Z O; bell Alt+B, ↑↓ Enter D Z Esc; G then R; Shift+R + right-click on linkable lists and record / document pages), **Quiet help** (help maps `REMINDER_HELP`, `REMINDER_SETTINGS_HELP`, personal notifications entries), **Persistence** (prototype: the collection store / browser storage via `data/api`; `firedAt` written before toasting; BroadcastChannel `shelfree-reminders` leader election), **Backend-build notes** (tables + indexes, endpoints, delivery job every minute, in-app push, email notifier + template + unsubscribe + retry + `reminder_deliveries` log, repeat generation, record-delete endpoints taking `reminders: 'keep' \| 'delete'` in one transaction, server-side visibility + redaction, audit events list, time zone — G-042) and **Decisions & deferred-to-backend** (every decision from the spec's *Decisions* list with rationale + what the frontend does not do). |
| `docs/README.md` | Add a `reminders/` entry in *Pages* (same style as `notes/`), and set the *Latest approved spec* link to the reminders spec. |
| `docs/personal-settings/README.md` | Notifications section: the Reminders group (3 rows, defaults, email-off behaviour). |
| `docs/modules-capabilities/README.md` | New *Reminders* module switch (on by default; what off hides; data stays). |
| `docs/terminology/README.md` | `object.reminder` pair. |
| `docs/number-sequences/README.md` | `reminder` series `REM` (5 digits), module `workspace` (shared list only). |
| `docs/settings/README.md` | Workspace ▸ Reminders section (id `ws-reminders`) in the section list. |
| `docs/security/README.md` | Add a Reminders item: notes are PII-capable (owner + assignee only, redacted for others server-side, never in URLs), per-user visibility, audit events `reminder.created/.updated/.snoozed/.completed/.reopened/.deleted/.orphaned/.fired`, retention / export note. Follow the doc's checklist format. |
| `docs/notes/README.md` | One-line cross-link: reminders are the dated, actionable counterpart; both keyed by record type + number. |
| Each opted-in page doc (find under `docs/`: purchase-orders, purchase-receipts, production (BOM / assembly order), vendor-page, customer-page, item-page, contacts, people) | One or two lines: the Reminders panel / tab, Shift+R, right-click *Add reminder…*, and the delete-with-reminders dialog. |
| `docs/superpowers/plans/2026-11-15-react-frontend-migration.md` | Add a Reminders page row (built in React; no prototype counterpart). |

Write for a backend engineer who has never seen the UI. Sentence case, no emoji. Keep each update in the doc's
existing style.
