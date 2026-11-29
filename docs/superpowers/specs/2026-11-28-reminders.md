# Spec — Reminders

**Date:** 2026-11-28
**Status:** Shipped 2026-11-29 — plan: `docs/superpowers/plans/2026-11-28-reminders.md`; page doc: `docs/reminders/README.md`
**Related:** `docs/notes/README.md` (the precedent: one global collection keyed by record type + number),
`docs/personal-settings/README.md`, `docs/modules-capabilities/README.md`, `docs/security/README.md`,
`docs/gaps.md` (G-040), CLAUDE.md "Page templates", "Quiet pages", "Keyboard shortcuts", "Security & compliance".

## Problem

Follow-ups at Kanalora live in people's heads or phones: "chase Kailash Ceramics Works on PO-0042 on 3 Dec at
10:00 about the delayed lids", "call Arunachala Pooja Stores every Monday before the Pournami rush". Nothing in
Shelfree ties a dated follow-up to the record it is about, tells the right person when it is due, or shows on the
PO that someone is already chasing it. The top-bar bell exists but does nothing, and Personal ▸ Notifications
stores a delivery channel nothing reads (G-040).

## Decisions (agreed 2026-11-28)

1. **Approach A** — one global `reminders` collection keyed by `entityType` + `entityNo` (like Notes), a registry
   of linkable record types, and one opt-in prop on `ListPage`, `RecordPage`, `DocumentPage` and `EditableDrawer`.
   Rejected: reminders embedded on each record (B — the page and bell would scan every dataset; deletes get
   messy); a combined Notes + Reminders "Activity" panel (C — would move all 12 `NotesBlock` mounts; can come
   later on top of A).
2. **Ownership: assignee model.** The creator (owner) picks an assignee — default *me*. The reminder fires for the
   assignee only. A record's Reminders panel lists every reminder on that record (so Kavitha sees someone is
   already chasing PO-0042), but **notes text is visible only to owner and assignee**; others see *Private note*.
   The Reminders page defaults to *Mine*.
3. **Statuses: Open / Snoozed / Done.** Snooze presets: 15 min, 1 hour, Tomorrow (default time), Next Monday
   (default time), Pick date & time. Done is reversible (*Reopen*).
4. **Simple repeat:** Never / Daily / Weekly / Monthly / Yearly, optional end date. Completing an occurrence
   creates the next. Lunar (Pournami) repeat is out of scope.
5. **In-app: toast + bell inbox.** A due reminder shows a toast (Open / Snooze / Done) and raises the bell badge;
   the bell opens an inbox of overdue + due reminders. Reminders missed while the app was closed show one
   summary toast on load, never one per reminder. Overdue stays in the bell until done or snoozed.
6. **Deleting a linked record — ask, then delete.** If the record has open (open or snoozed) reminders, delete
   first opens a dialog *"PO-0051 has 1 open reminder. What should happen to it?"* — **Keep reminder** (record is
   deleted, reminder stays as orphaned: still fires, shows *PO-0051 · deleted*, not clickable) / **Delete with
   PO** (reminder is deleted with the record; undoing the record delete restores it) / **Cancel** (nothing is
   deleted). After Keep or Delete, the usual delete confirm appears and, on confirm, the record is deleted. A
   record with no open reminders gets only the normal confirm. Done reminders always stay, as orphaned history.
7. **Shortcuts are template-wide** — right-click *Add reminder…* and `Shift+R` on every linkable list, `Shift+R`
   on record / document pages, page keys on Reminders, global `G` `R` and `Alt+B`.
8. **Workspace settings:** allow reminder emails, default time, snooze presets shown, who can assign to others.
   No workspace quiet-hours switch.
10. **Quiet hours are personal, off by default** (correction, 2026-11-29). Settings ▸ Personal ▸ Notifications has
   a *Quiet hours* switch; turning it on shows a window (start, end) pre-filled 20:00–08:00. Each user opts in for
   themselves. A reminder that falls due inside the window — or is snoozed into it — is **held** and delivered
   when the window ends (in-app, and by email if chosen), labelled with its original time (*Due 22:00
   yesterday*). The window is the **assignee's**, never the creator's. Reminders already overdue when the app
   loads are not held: they go straight to the bell as Overdue. Example: Bhuvaneswari turns quiet hours on
   (20:00–08:00) and sets *Call Kailash Ceramics Works, PO-0042* for 22:00 Monday → nothing at 22:00 → delivered
   08:00 Tuesday as *Due 22:00 yesterday*. Kavitha leaves quiet hours off, so her 21:00 *Check Karthigai Deepam
   stall delivery* fires at 21:00. Rule: `deliveryTime(dueAt, quietHours | null)` in `domain/quiet-hours.ts`.
9. **Email is backend-only.** The prototype stores the choice and validates it; nothing is sent. In-app reminders
   really fire in the prototype.

Tier note (parked per CLAUDE.md): Starter base, on by default. Likely future split: assigning to others and repeat
→ Growth; email delivery stays in every plan.

## Data model

`src/data/schemas/reminder.ts` (zod; types via `z.infer`). Seed in `src/data/seed/reminders.ts`, Kanalora-shaped
(PO-0042 lid chase, a weekly customer call, an overdue receipt check, one done, one snoozed, one orphaned).

```ts
reminder = {
  no: 'REM00001',                     // number series `reminder` (Number sequences, People/Workspace module)
  entityType: 'purchaseOrder',        // key of the linkable-types registry
  entityNo: 'PO-0042',                // the record's own primary code
  entityLabel: 'Kailash Ceramics Works', // snapshot at create/edit, so an orphan still reads well
  notes: 'Delayed lids — confirm new dispatch date', // ≤ 1000 chars, may contain PII
  dueAt: '2026-12-03T10:00',          // local date-time, minute precision (workspace time zone)
  ownerId: 'USR00003',                // creator; immutable
  assigneeId: 'USR00003',             // who it fires for
  delivery: 'in-app' | 'email' | 'both',
  repeat: 'never' | 'daily' | 'weekly' | 'monthly' | 'yearly',
  repeatUntil: null | '2027-03-31',
  seriesId: null | 'REM00007',        // first reminder of a repeating chain
  status: 'open' | 'snoozed' | 'done',
  snoozedUntil: null | '2026-12-03T11:00',
  firedAt: null | '…',                // in-app delivery happened for the current due time
  completedAt: null | '…', completedBy: null | 'USR00003',
  orphanedAt: null | '…',             // linked record deleted, reminder kept
  createdAt: '…', updatedAt: '…',
}
```

**Workspace block** `settings.reminders`: `{ emailEnabled: true, defaultTime: '09:00', snoozePresets: ['15m','1h',
'tomorrow','nextMonday','pick'], assignOthers: 'everyone' | 'managers' }`.
**User (`Me`) fields:** `reminderDelivery: 'in-app' | 'email' | 'both'` (default derived from `notifyChannel`),
`reminderToasts: boolean` (true), `reminderDefaultTime: null | 'HH:MM'` (null = workspace).
**Module switch:** `modules.reminders` in Modules & capabilities (on). **Term:** `object.reminder` (Terminology).

## Business rules — `src/domain/reminders.ts` (pure, Vitest)

- `effectiveDue(r)` = `snoozedUntil` when snoozed, else `dueAt`.
- `isOverdue(r, now)` — status open/snoozed and `effectiveDue < now`.
- `dueToFire(list, userId, now)` — assignee = user, not done, `effectiveDue ≤ now`, `firedAt` unset or older than
  the current effective due.
- `nextDueTimer(list, userId, now)` — ms until the next effective due (for the scheduler's single timer).
- `resolveSnooze(preset, now, defaultTime)` — exact time for each preset; *Next Monday* from a Monday = +7 days.
- `snooze(r, until)` → status snoozed, `snoozedUntil`, clears `firedAt`. Until must be in the future.
- `complete(r, by, now)` → done + stamps; when repeating, also returns the next occurrence (same series, next
  `dueAt` from the *original* due, month-end clamps — 31 Jan monthly → 28/29 Feb → 31 Mar), or none past
  `repeatUntil`.
- `reopen(r)` → open, clears completion; an already created next occurrence is not removed.
- `canSeeNotes(r, userId)` — owner or assignee. `canEdit(r, user)` — owner, assignee, or Admin.
- `canAssignTo(user, assigneeId, settings)` — self always; others per `assignOthers`.
- `validateReminder(draft, ctx)` — linked record required and must exist (unless orphaned), `dueAt` required (a
  past time is allowed and fires at once), notes ≤ 1000, `repeatUntil ≥ dueAt`, delivery `email`/`both` refused
  when `emailEnabled` is off, assignee allowed.
- `openRemindersFor(list, type, no)` / `orphanOnDelete(list, type, no, now)` / `cascadeOnDelete(...)` — the delete
  dialog's inputs and outputs.

## Linkable record types — `src/domain/reminder-targets.ts`

Pure registry: `{ type, label, module, collection, code, title(row), search(row), path(no) }`. Live now: Purchase
order, Purchase receipt, BOM, Assembly order, Vendor, Customer, Item, Contact, Employee. Sales order and Invoice
are added (one line each) when the Sales stage gives them pages. The table picker lists only types whose module is
on. Adding a type = one registry entry + passing the `reminders` prop on its page.

## Screens & states

### Reminders page — `/reminders` (`features/reminders/`, `ListPage`)
Own sidebar module (like Notes), Title case "Reminders". Columns: Due (date · time, tabular, overdue in bad
tone), Record (type + mono code, linked; *· deleted* plain text when orphaned), Notes (or *Private note*),
Assignee, Delivery, Repeat, Status (colour + icon + text: Open / Snoozed until … / Done / Overdue as a derived
badge). Views: **Mine** (default), Overdue, Upcoming, Snoozed, Done, Assigned by me, All I can see. Search: code,
record title, notes (own only), assignee. Drawer editor (`editor`): **Record** (two-step: table select, then the
shared lookup picker searching that table by primary code — extend the Contacts picker into a generic
`RecordLookup` rather than building a new dropdown), Date, Time, Notes, Assignee, Delivery, Repeat, Repeat until.
Extra actions: Done, Snooze ▾, Reopen, Open record. Loading / empty (*No reminders. Press N to add one.*) /
error states from the template.

### Reminders on a linked record — `components/reminders/RemindersPanel.tsx`
One component, mounted by the templates when a page passes `reminders={{ entityType, entityNo }}`:
- `RecordPage` → a **Reminders** tab with an open-count badge (Vendor, Customer, Item).
- `DocumentPage` → a Reminders card beside Notes (PO, Receipt, BOM, Assembly order).
- `EditableDrawer` → a Reminders card in the drawer (Contact, Employee).
Panel: open first (due ascending), then *Show N done*. Add / edit inline in a small dialog with the record locked;
row actions Done / Snooze ▾ / Edit / Delete; right-click on a row gives the same menu.

### Bell inbox — `app/shell/TopBar.tsx`
Badge = overdue + due count for me (caps at 99+). Popover (stays on-screen, scrolls inside): overdue then due,
each row record code + title, notes preview, due time, actions Open record / Snooze ▾ / Done; footer *View all*
→ `/reminders?view=overdue`. Empty: *Nothing due.* Keyboard: arrow keys move, Enter opens, D done, Z snooze.

### Toasts
On fire: sonner toast with record code, title, notes preview, buttons Open / Snooze / Done; stays until acted on
or dismissed (dismiss keeps it in the bell). On load with several missed: one toast *"3 reminders overdue"* with
*Show* (opens the bell). Off when `me.reminderToasts` is false (bell still counts).

### Delete-with-reminders dialog
In the shared delete path (`useCollectionDelete` / `ListPage` delete, also used by record / document pages), per
decision 6. Plural copy for many; button reads *Delete with <record term>*.

Quiet pages: no inline descriptions; `HelpTarget` on the page title, editor labels and settings rows with help
maps `REMINDER_HELP` and `REMINDER_SETTINGS_HELP`. Motion: toast slide-in, badge count pulse, panel row fade on
done. Hover states from the shared classes.

## Firing in the prototype — `app/shell/ReminderScheduler.tsx`
Mounted once in `AppShell`. Reads `useList('reminders')`, sets one `setTimeout` to `nextDueTimer`, re-arms on data
change and on `visibilitychange` / focus (timers sleep in background tabs). On fire: write `firedAt` through
`data/api` first, then toast — so a reload never re-toasts. A `BroadcastChannel('shelfree-reminders')` elects one
tab to toast; others only update the badge. Delivery `email` alone never toasts (badge still counts). No email is
sent.

## Settings
- **Workspace ▸ Reminders** (`SettingsSection`, new section id `ws-reminders`): Allow reminder emails (on);
  Default time (09:00); Snooze presets (multi-select); Who can assign to others (Everyone / Managers & admins).
- **Personal ▸ Notifications**: new group *Reminders* — Default delivery (In-app / Email / Both; forced to
  In-app and shown as text when workspace email is off), Reminder toasts (switch), Default time (Workspace
  default / custom), **Quiet hours** (switch, off) with **Start** / **End** rows (20:00 / 08:00) shown only while
  it is on. New user fields `quietHoursOn` (false), `quietStart` ('20:00'), `quietEnd` ('08:00').
- **Modules & capabilities**: *Reminders* module switch — off hides the page, panels, bell inbox and menu items;
  data stays.
- **Terminology**: `object.reminder` row.

## Keyboard & mouse (all in `src/app/shortcuts.ts` + Settings ▸ Keyboard shortcuts, same turn)
| Where | Key / gesture | Does |
|---|---|---|
| Any linkable list (ListPage `reminders` option) | Right-click row ▸ *Add reminder…* / `Shift+R` | New reminder pre-linked to the row |
| Record / document page | `Shift+R` | New reminder for this record |
| Reminders page | `N` new · `E` edit · `D` done · `Z` snooze · `O` open record | (+ template keys) |
| Anywhere | `G` then `R` | Open Reminders |
| Anywhere | `Alt+B` | Open the bell inbox |
| Bell / toast | `Enter` open · `D` done · `Z` snooze · `Esc` close | |
All guarded by the existing typing / modal checks.

## Security & compliance (per `docs/security/README.md`)
- **Per user:** list / read return reminders the user owns or is assigned; a record's panel shows others'
  reminders with notes redacted *server-side* (prototype: `canSeeNotes` in the query select). Admins do not get
  others' notes by default.
- **PII:** notes may hold names / phones; never in URLs, toasts on a locked screen are a user choice
  (`reminderToasts`). Add a *Reminders notes* item to the security checklist (PII field, retention, export).
- **Audit events:** `reminder.created`, `.updated`, `.snoozed`, `.completed`, `.reopened`, `.deleted`,
  `.orphaned`, `.fired` (delivery log), with actor and record link.
- **Permissions:** creating a reminder on a record needs read access to its module; picking a table you can't read
  is not offered; assigning to others per workspace setting.
- No secrets in client; storage only through the existing `data/api` seam.

## Backend handoff (goes into `docs/reminders/README.md`)
- **Table** `reminders` (fields above, `tenant_id`, FK owner/assignee → users, polymorphic `entity_type` +
  `entity_no` with an index on both and on `(assignee_id, status, effective_due)`).
- **API:** `GET /reminders?view=&entity_type=&entity_no=`, `POST /reminders`, `PATCH /reminders/:no`,
  `POST /reminders/:no/snooze|complete|reopen`, `DELETE /reminders/:no`; record delete endpoints take
  `reminders: 'keep' | 'delete'`.
- **Delivery job:** every minute, select due & unfired; in-app via push (SSE / websocket) to the assignee's
  sessions; email via the notifier (template: record, due, notes, deep link; unsubscribe link; retry with backoff;
  `reminder_deliveries` log). Respect workspace `emailEnabled` and the user's delivery at send time. Apply the
  **assignee's** quiet hours in their time zone (`deliveryTime`): a reminder due inside the window is delivered —
  push and email — at the window's end, so email is never sent inside it.
- **Repeat** generated server-side on complete; month-end clamp as in `domain/reminders.ts`.
- Server enforces: visibility, notes redaction, assign permission, validation, orphaning in the record delete
  transaction.

## Docs & gaps (same turn as the build)
- New `docs/reminders/README.md` (Overview / Screens & states / Data model / Interactions & business rules /
  Persistence / Backend-build notes incl. *Decisions & deferred-to-backend*), entry in `docs/README.md`.
- Update `docs/personal-settings/README.md`, `docs/modules-capabilities/README.md`, `docs/terminology/README.md`,
  `docs/security/README.md`, `docs/number-sequences/README.md` (series `reminder`), and the shortcuts catalogue.
- `docs/gaps.md`: G-040 stays open (no notifier); note there that in-app reminders now fire. Add gaps for
  anything left (e.g. email not sent; Sales order / Invoice types pending Sales stage).

## Testing
- Vitest: every function in `domain/reminders.ts` and `reminder-targets.ts` (snooze presets across days / Monday,
  repeat month-end and `repeatUntil`, overdue, fire-once, visibility, validation incl. email off).
- Playwright: create from the page (two-step picker), from PO-0042's card, from a vendor tab, from grid right-click;
  a reminder due in the past fires a toast and appears in the bell; snooze → leaves bell; done → repeat creates next;
  delete a PO with an open reminder → Keep path and Delete path + undo; Member sees *Private note* on others'.

## Out of scope
Quiet hours; Pournami / lunar repeat; reminders on lines; mentions; a combined Activity panel (approach C);
real email.
