# Plan — Reminders

**Spec:** `docs/superpowers/specs/2026-11-28-reminders.md` (approved 2026-11-28)
**App:** `apps/web` · every task ends with `pnpm typecheck && pnpm lint && pnpm test`, `pnpm exec vite build`
(regenerates `routeTree.gen.ts`) and the browser tests named in the task, then a check in the browser
(`pnpm dev` → `http://localhost:5174`). Before starting any run: read `docs/gaps.md`; close gaps that touch the files
the run owns.

## Execution

| Run | Tasks | Files it owns (no overlap between parallel runs) |
|---|---|---|
| R1 | 1, 2, 3 | `data/schemas/reminder.ts`, `data/seed/reminders.ts`, `data/api/reminders.ts`, `data/queries/reminders.ts`, `domain/reminders.ts`, `domain/reminder-targets.ts` (+ tests), number-sequence seed entry, session `Me` fields, settings block |
| R2 (after R1) | 4, 5 | `components/lookup/RecordLookup.tsx` (+ `ContactPicker` refactor), `components/reminders/` (dialog, panel, menus), `features/reminders/`, `routes/reminders/`, `app/nav.ts` |
| R3 (after R1, parallel with R2) | 6 | `app/shell/ReminderScheduler.tsx`, `app/shell/BellInbox.tsx`, `app/shell/TopBar.tsx`, `app/shell/AppShell.tsx` |
| R4 (after R2) | 7, 8 | `components/list-page/` (ListPage option, delete path, `use-collection-delete.ts`), `components/record-page/RecordPage.tsx`, `components/document/DocumentPage.tsx`, `components/record-drawer/` (EditableDrawer), the pages that opt in |
| R5 (after R1, parallel with R2/R3) | 9 | `features/settings/reminders/`, `features/settings/personal/NotificationsSection.tsx` + help, `features/settings/sections.ts`, `components/settings/nav.ts`, modules & terminology seeds |
| R6 (last) | 10, 11, 12 | `src/app/shortcuts.ts` + shortcut metas, `e2e/reminders.spec.ts`, all `docs/`, PR |

Claude writes each delegated run's brief in `docs/superpowers/plans/tasks/`, reviews, fixes, runs every check and
opens the PR (auto-merge on). One PR per run, small commits.

---

### Task 1 — Schema, seed, numbering
- **New** `data/schemas/reminder.ts`: `reminderSchema` exactly as the spec's data model (`delivery`, `repeat`,
  `status` enums exported as consts; ISO local date-time strings, minute precision). Export from
  `data/schemas/index.ts`; `Reminder = z.infer<…>`.
- **New** `data/seed/reminders.ts` (Kanalora): PO-0042 / Kailash Ceramics Works lid chase 3 Dec 10:00 (open,
  in-app); weekly Monday call to a Tiruvannamalai pooja store customer (repeat weekly); an overdue receipt check on
  a GRN (open, `firedAt` null → fires on first load); one snoozed; one done; one orphaned (deleted draft PO);
  one owned by another user assigned to the demo user; one assigned to someone else (shows *Private note*).
  Due dates relative to the seed's "today" so the demo always has overdue + upcoming.
- Number series `reminder` (prefix `REM`, 5 digits) in `data/seed/number-sequences.ts`; issued via
  `issueNumber` on create.
- `seed.test.ts`: every seeded reminder parses, references an existing user, and (unless orphaned) an existing
  record via the targets registry.

### Task 2 — Domain rules (pure, Vitest)
- **New** `domain/reminders.ts` with every function listed in the spec's Business rules section; no React, no
  browser APIs; `now` and settings always passed in.
- **New** `domain/reminder-targets.ts`: the registry (`purchaseOrder`, `purchaseReceipt`, `bom`, `assemblyOrder`,
  `vendor`, `customer`, `item`, `contact`, `employee`) with `label`, `module`, `collection`, `code`, `title`,
  `search`, `path`; `targetsForModules(enabled)`; `targetFor(type)`; `recordTitle(type, row)`.
- **Tests** `reminders.test.ts`, `reminder-targets.test.ts`: snooze presets (late evening, Sunday, Monday →
  next Monday), fire-once across snooze, overdue edge (equal to now = due), repeat daily/weekly/monthly
  month-end clamp/yearly 29 Feb, `repeatUntil` stop, reopen keeps the next occurrence, visibility and
  `canSeeNotes`, `canAssignTo` both settings, validation (missing record, notes > 1000, email off,
  `repeatUntil < dueAt`), delete helpers (open vs done split, keep vs cascade outputs). Registry: unique types,
  every `path` matches a real route.

### Task 3 — Data seam
- **New** `data/api/reminders.ts`: `list`, `get`, `create` (issues number), `update`, `snooze`, `complete`
  (writes the next occurrence in the same call), `reopen`, `remove`, `markFired`, `orphanFor(type, no)`,
  `removeFor(type, no)`, `restore(rows)`. All through the existing collection store; the visibility filter
  (owner / assignee for lists, notes redacted for others on a record panel) lives here so the backend swap keeps it.
- **New** `data/queries/reminders.ts`: `useReminders(view)`, `useRecordReminders(type, no)`, `useDueReminders()`,
  mutations with invalidation of all three. Export from `data/queries/index.ts`.
- Session: `Me` gains `reminderDelivery`, `reminderToasts`, `reminderDefaultTime` (zod defaults; delivery default
  from `notifyChannel`). Settings: `settings.reminders` block with `useReminderSettings` / `useUpdateReminderSettings`.
- API tests beside the others (`reminders.test.ts`): create numbers, complete-with-repeat writes two rows,
  redaction for a non-owner.

### Task 4 — Record lookup + reminder dialog + panel
- **New** `components/lookup/RecordLookup.tsx`: the generic two-step picker — table select (from
  `targetsForModules`) then the existing picker popover (search, ↑ ↓, Enter, highlight) over that table's rows by
  code + title. Refactor `ContactPicker` to sit on the same popover core (behaviour unchanged; its e2e must pass).
  `lockedTarget` prop for record-scoped use.
- **New** `components/reminders/ReminderDialog.tsx` (create / edit; fields per spec; `Ctrl+Enter` saves, `Esc`
  closes, focus returns), `SnoozeMenu.tsx` (presets from settings; *Pick date & time*), `ReminderRow.tsx`,
  `RemindersPanel.tsx` (open first, *Show N done*, row menu + right-click, empty *No reminders on this record.*),
  `help.ts` (`REMINDER_HELP`). Quiet help via `HelpTarget`; status pills colour + icon + text.

### Task 5 — Reminders page
- **New** `features/reminders/dataset.ts` (columns, views Mine / Overdue / Upcoming / Snoozed / Done / Assigned by
  me / All I can see, filters, search), `RemindersPage.tsx` on `ListPage` with `editor` (Record field uses
  `RecordLookup`), extra actions Done / Snooze / Reopen / Open record, page `shortcuts.ts` (N E D Z O).
- **New** `routes/reminders/index.tsx` (`validateSearch` view) and the sidebar module entry in `app/nav.ts`
  (+ `nav.test.ts`); hidden when the Reminders module is off.
- Orphaned rows: Record cell plain text *PO-0051 · deleted*; Open record disabled.

### Task 6 — Firing: scheduler, bell, toasts
- **New** `app/shell/ReminderScheduler.tsx` (mounted in `AppShell`): single timer to `nextDueTimer`, re-arm on data
  change / `visibilitychange` / focus; `markFired` before toast; `BroadcastChannel('shelfree-reminders')` leader
  election (fallback: toast in every tab if unsupported — note as gap if so); first-load batch → one summary toast.
  Respects `me.reminderToasts` and delivery (`email` alone = no toast).
- **New** `app/shell/BellInbox.tsx`; `TopBar.tsx` bell becomes its trigger with the badge (99+ cap, pulse on
  increase, `aria-label="Notifications, N due"`). Popover keyboard per spec; *View all* → `/reminders?view=overdue`.
- Toast via sonner with Open / Snooze / Done; Done on a repeating reminder toasts *"Next: Mon 8 Dec 09:00"*.
- Unit-test the leader/summary logic as pure helpers (`domain/reminders.ts` `batchForToast`).

### Task 7 — Templates opt in
- `ListPage`: new opt-in `reminders?: { entityType; no(row) }` → row context menu *Add reminder…* and `Shift+R`
  (opens `ReminderDialog` with `lockedTarget`). Add `shortcut-meta.ts` entry.
- `RecordPage`: `reminders?: { entityType }` → appends a **Reminders** tab (badge = open count; URL `?tab=reminders`
  — each route's `validateSearch` accepts it) rendering `RemindersPanel`; `Shift+R`.
- `DocumentPage`: same prop → `RemindersPanel` card beside the notes area; `Shift+R`.
- `EditableDrawer`: same prop → panel card in view mode.
- Opt in: purchase orders, receipts, BOMs, assembly orders (list + document), vendors, customers, items (list +
  record), contacts, employees (list + drawer). One line each, no per-page components.

### Task 8 — Delete with open reminders
- In the shared delete path (`use-collection-delete.ts` + ListPage / record / document delete): before the usual
  confirm, if `openRemindersFor` is non-empty show the dialog *"<NO> has N open reminder(s). What should happen to
  it/them?"* — Keep reminder(s) / Delete with <record term> / Cancel; then the normal confirm; on confirm delete the
  record and apply `orphanFor` or `removeFor`. Undo restores the record and (for cascade) the removed reminders;
  for Keep, undo clears `orphanedAt`. Done reminders always orphan.
- Works only for pages passing `reminders`; others unchanged.

### Task 9 — Settings
- **New** `features/settings/reminders/RemindersSettingsSection.tsx` (`SettingsSection`, id `ws-reminders`, rows
  per spec, help map `REMINDER_SETTINGS_HELP`); register in `sections.ts` and `components/settings/nav.ts`
  (Workspace area).
- Personal ▸ Notifications: *Reminders* group (Default delivery — text-only "In-app" when email is off; Reminder
  toasts; Default time with *Workspace default*); help entries.
- Modules & capabilities: *Reminders* module switch (`modules.reminders`, on). Terminology: `object.reminder` row;
  the page title, nav label and panel tab read `useTerm`.
- Settings e2e: change default time → new reminder dialog pre-fills it; email off → Email / Both disappear.

### Task 10 — Shortcuts catalogue
- `src/app/shortcuts.ts`: groups *Reminders page*, *Bell & reminder toasts*, *Global* (`G` `R`, `Alt+B`), and the
  template entries (`Shift+R`, right-click) via the shortcut metas. Global keys wired in the app shell with the
  typing / modal guard. `shortcuts.test.ts` updated.

### Task 11 — Browser tests
- **New** `e2e/reminders.spec.ts`: create from the page (two-step picker → PO-0042); from PO-0042's card; from a
  vendor's Reminders tab; from grid right-click and `Shift+R`; a past-due reminder fires a toast + bell badge;
  snooze removes it from the bell; done on weekly creates next; delete a draft PO with an open reminder → Keep path
  (orphan text shown) and Delete path + undo restores both; Member sees *Private note* and no Edit on others';
  module off hides page, bell inbox and menu items. Use state-based waits (G-012).

### Task 12 — Docs, gaps, PR
- **New** `docs/reminders/README.md` (five sections + *Decisions & deferred-to-backend*: email job, delivery log,
  push, server visibility / redaction, repeat generation, delete transaction) and index entry in `docs/README.md`.
- Update `docs/personal-settings`, `docs/modules-capabilities`, `docs/terminology`, `docs/number-sequences`,
  `docs/security` (Reminders notes PII item + audit events), `docs/notes` (cross-link), and each opted-in page doc
  (one line: Reminders panel + delete dialog).
- `docs/gaps.md`: G-040 note (in-app reminders fire; email still backend); new gaps for reminder email not sent,
  Sales order / Invoice targets pending Sales stage, and anything found in review.
- Migration plan `docs/superpowers/plans/2026-11-15-react-frontend-migration.md`: add the Reminders page row.
- Spec status → Shipped. PR with auto-merge; after merge: `main`, `git pull --ff-only`, delete the branch.
