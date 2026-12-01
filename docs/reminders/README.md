# Reminders — app-wide follow-ups

## Overview

Reminders are dated, actionable follow-ups tied to any linkable record in Shelfree — purchase orders, purchase receipts, bills of materials, assembly orders, vendors, customers, items, contacts and employees. They are the dated counterpart to [Notes](../notes/README.md): both use one global collection keyed by record type and primary number (`entityType` + `entityNo`), rather than arrays embedded on each record.

Every reminder has an **owner** (creator, immutable) and an **assignee** (default: the creator). It fires for the assignee only. Anyone who can read a record sees that reminders exist on its **Reminders** panel so teammates know a follow-up is already scheduled, while the reminder's **notes** remain visible only to its owner and assignee (others see *Private note*).

Built directly in `apps/web` (no legacy prototype counterpart). Spec: [`../superpowers/specs/2026-11-28-reminders.md`](../superpowers/specs/2026-11-28-reminders.md).

**Surfaces:**

| Surface | Where |
|---|---|
| **Reminders page** | Top-level sidebar module **Reminders** (`/reminders`, `/reminders/reminders`) — seven views, search, filters, preview drawer |
| **Record panel / tab** | Mounted by shared templates on opted-in pages: **Reminders** tab on Vendor, Customer, Item (`RecordPage`); **Reminders** card beside Notes on Purchase Order, Purchase Receipt, BOM, Assembly Order (`DocumentPage`); **Reminders** card in the drawer on Contact, Employee (`EditableDrawer`) |
| **Bell inbox & toasts** | Top-bar bell popover (`Alt+B`) with live overdue + due badge (`99+` cap), persistent due toasts and a single missed-reminders summary toast |
| **Delete-with-reminders dialog** | Shared delete flow when deleting a linked record that has open or snoozed reminders |
| **Workspace settings** | Settings ▸ Workspace ▸ **Reminders** (`/settings/ws-reminders`, id `ws-reminders`) |
| **Personal settings** | Settings ▸ Personal ▸ **Notifications** (`/settings/me-notifications`, *Reminders* group) |
| **Workspace configuration** | Modules & capabilities (`modules.reminders`, on by default), Terminology (`object.reminder`), Shared lists ▸ Number sequences (`reminder` series `REM`) |

**Tier hint** (tiers are parked in the current Kanalora proof-of-concept mode; nothing is gated): **Starter base, on by default**. Likely future split when subscriptions start: assigning reminders to other users and repeating reminders → **Growth**; personal reminders and email delivery stay in every plan.

## Screens & states

### Reminders page (`/reminders`, `/reminders/reminders`)

Code: `apps/web/src/features/reminders/` (`RemindersPage.tsx`, `dataset.ts`, `cells.tsx`, `shortcuts.ts`), routes `apps/web/src/routes/reminders/index.tsx` and `reminders.tsx`. Accepts `?view=mine|overdue|upcoming|snoozed|done|assignedByMe|all` (defaults to `mine`; unknown values fall back to `mine`). Hidden from the sidebar when `modules.reminders` is off.

Built on `ListPage` with two deliberate template-option choices:
- Uses a read-only `preview` drawer plus the shared `ReminderDialog` (instead of an inline drawer `editor`) so create and edit use one identical form on the page, record panels and context menus.
- Omits `recordPath` because orphaned reminders have no record page to open; **Open record** (`O`) is a page action disabled for orphaned rows, and `Enter` / double-click open the preview drawer.

- **View tabs** (`topBarExtra`, `ViewTabs`, `←` / `→` navigable): **Mine** (default), **Overdue**, **Upcoming**, **Snoozed**, **Done**, **Assigned by me**, **All I can see**.
- **Columns:**
  - Visible: **Due** (frozen left, tabular numbers, bad tone when overdue, muted when done), **Record** (type label + clickable mono code + title snapshot; plain text `<Type> <NO> · deleted` when orphaned), **Notes** (single line, or *Private note* when redacted), **Assignee**, **Delivery** (muted), **Repeat** (muted, `—` for Never), **Status** (colour + icon + text pill: `Open` / `Snoozed until …` / `Overdue` / `Done`).
  - Hidden by default: **Reminder** (`no`, mono), **Set by** (`owner`), **Completed** (`completedAt`, muted).
- **Search & filters:** quick search matches reminder number, record number, record label, record type, notes, assignee, owner and status label. Filters: Status (`Open`, `Snoozed`, `Overdue`, `Done`), Record type, Record, Assignee (active users), Repeat, Delivery, Due date, Notes. Default sort: `completedAt` descending on **Done**, `due` ascending on all other views.
- **Preview drawer:** header with reminder number, status pill, record title and subtitle (`<Type> · <NO>` plus `· deleted` when orphaned), orphan notice (*"<NO> was deleted. This reminder was kept and still fires."*), full notes (or italic *Private note* / *No notes.*), *Open <type> <no>* button (hidden when orphaned), and facts (Record, Due, Snoozed until when snoozed, For, Set by, Delivery, Repeat, Completed when done, Reminder).
- **Row / drawer actions:** **New reminder** (`N`), **Edit** (`E`, shown only when `canEdit && !notesHidden`), **Done** (`D`, when not done), **Snooze…** (`Z`, opens `SnoozeDialog` when not done), **Reopen** (when done), **Open record** (`O`, when not orphaned), and template **Delete** with Undo (blocked if `!canEdit`).
- **States:** loading skeleton, error with refresh, empty (*"No reminders. Press N to add one."* on **Mine**; *"No <view> reminders."* on other views).

### Calendar layout (2026-11-30)

Spec: `docs/superpowers/specs/2026-11-30-reminders-calendar.md`. The Reminders page has a **List | Calendar** switch (*Layout*) in its top bar next to the view tabs, in both layouts, so switching moves nothing. The view tabs filter the calendar too (*Calendar + Mine* = my reminders on a calendar). URL: `?layout=calendar` (absent = the person's *Reminders opens in*, default list), `?scale=month|week` (absent = *Calendar shows*, default month), `?date=YYYY-MM-DD` (the period shown, absent = today). Key `L` switches layout.

The calendar is a shared template, `components/calendar/CalendarView.tsx` (generic `CalendarEvent`s; Reminders adapts its rows). Date maths is pure in `domain/calendar.ts`.
- **Month:** 6×7 grid starting on the workspace's **Week starts on** (Regional & format; the first screen that reads it). Up to 3 chips per day, then *+N more* (popover with the whole day). Days outside the month dimmed, today ringed.
- **Week:** 7 day columns × 24 hours (48 px each), opened scrolled to the person's default reminder time; chips in their 30-minute slot, same-slot chips side by side (up to 3, then *+N*); a now-line in today's column.
- **Header:** *‹ Today ›*, period title (*December 2026* / *30 Nov – 6 Dec 2026*), Month | Week switch.
- **Chips:** one per reminder at its effective due (snoozed until, else due): time, record code, title. Colour + icon + text as the grid's Status — Open, Overdue (bad tone), Snoozed (bell-off), Done (muted, struck through, check). Orphaned reads *<NO> · deleted*. Notes are never on a chip.
- **Projected repeats:** a repeating, not-done reminder also shows its later occurrences in the visible range (dashed, no status icon), from `occurrencesInRange` (stops at `repeatUntil`, 62 per series per range). View-only, never stored: clicking one opens the real reminder; they cannot be dragged or completed.
- **Chip popover** (click / Enter): record (linked), due, notes or *Private note*, assignee, repeat; actions Open record, Edit, Done / Reopen, Snooze…, Delete (with Undo). Right-click a chip = the same actions.
- **Create from a day:** click empty space in a day (month: default time) or a slot (week: that time), Enter on a focused day, right-click ▸ *New reminder on …*, or `N` → `ReminderDialog` with `initialDue`; the record is still picked.
- **Drag to reschedule:** chips the person may edit (`canEdit`, not done, not projected). Month keeps the time; week takes the slot's time (15-minute snap). A drop writes `dueAt`, clears a snooze (back to Open) and `firedAt` (`reschedule` in `domain/reminders.ts`), then toasts *"REM00004 moved to 03/12/2026, 10:00"* with **Undo**. A past drop is allowed (fires at once, as in the editor). Esc cancels a drag; `Alt+←/→` moves the focused chip a day, `Alt+↑/↓` 15 minutes (week).
- **Phone (< 768 px):** month shows a dot per day in the worst tone (overdue > open > snoozed > done, `worstTone`) and the selected day's agenda below; week is a 7-day agenda. No drag.
- **States:** loading skeleton, error with Retry, empty period line *No reminders in <month>. Click a day to add one.*

### Reminders panel on a linked record (`RemindersPanel`)

Code: `apps/web/src/components/reminders/RemindersPanel.tsx`, `ReminderRow.tsx`, `ReminderStatus.tsx`. Mounted automatically by the page templates when an opted-in page passes `reminders`:
- `RecordPage` → appends a **Reminders** tab (`?tab=reminders`) with an open-count badge on **Vendor**, **Customer** and **Item**. On a profile whose tabs don't fit the width (Vendor and Customer have 11 at 1440 px), the tabs that don't fit sit under a **More ▾** menu at the end of the strip (`RecordTabStrip`); the menu shows each tab's badge and number key, More shows a dot when a hidden tab has a badge, and the open tab always takes a place in the strip (closed G-045).
- `DocumentPage` → renders a **Reminders** card beside the notes area on **Purchase order**, **Purchase receipt**, **Bill of materials** and **Assembly order**.
- `EditableDrawer` → renders a **Reminders** card in view mode on **Contact** and **Employee**.
- `RecordDrawer` (the read-only list preview) → renders the same card after the facts on every opted-in list: **Purchase orders**, **Purchase receipts**, **Vendors**, **Customers**, **Items**, **Bills of materials**, **Assembly orders** (closed G-047).

- **Header:** `REMINDERS` label (quiet help ⓘ), `<N> open` count pill, *Show N done* / *Hide N done* pill (shown only when done reminders exist), and **+ Add reminder** button (opens `ReminderDialog` with the record locked).
- **List:** open and snoozed reminders first (due ascending), then done reminders when revealed (completed descending, 70% opacity, due time struck through). Each row shows due date · time, status pill, repeat schedule (`until <date>` when bounded), notes (or italic *Private note*), and metadata (`For you` / `For <name>`, `Set by …` when owner differs from assignee, delivery label when not `In-app`).
- **Row actions** (rendered only when `canEdit`): **Done** and **Snooze ▾** (or **Reopen** when done); **Edit** and **Delete** icon buttons require `canEdit && !notesHidden` so someone who cannot read private notes cannot edit or delete blindly. Right-clicking a row opens a context menu with the same actions (including a *Snooze* submenu).
- **States:** loading (two skeleton rows), error (*"Could not load the reminders."* with **Try again**), empty (*"No reminders on this record."* when none exist; *"No open reminders on this record."* when only hidden done reminders exist).

### Reminder dialog & two-step record picker (`ReminderDialog`, `RecordLookup`, `SnoozeMenu`)

Code: `apps/web/src/components/reminders/ReminderDialog.tsx`, `SnoozeMenu.tsx`, `apps/web/src/components/lookup/RecordLookup.tsx`.

- **Dialog:** title *New reminder* or *Edit reminder*; shows *Loading…* while actor, `me` and `users` load. Focus opens on the record picker trigger when unlocked on create, otherwise on **Notes**. Footer: **Cancel** and **Create reminder** / **Save changes**.
- **Two-step record picker (`RecordLookup`):**
  1. **Record type select** — lists linkable types from `targetsForModules` (only types whose module is on; an existing reminder linked to a disabled module keeps its type visible). Changing type clears the picked record.
  2. **Record search popover (`PickerPopover`, shared with `ContactPicker`)** — searches the selected table's rows by primary code, title and extra search words (prefix matches ranked first, capped at 60 results). Empty copy: *No <type> matches "…".* or *There are no <type>s yet.*
  - When opened from a record panel, list right-click / `Shift+R`, or editing an orphaned reminder, `lockedTarget` renders the record as read-only text (`<Type> <NO> · <Title>` or `· deleted`).
- **Fields:**
  - **Date** (`YYYY-MM-DD`, defaults to today) and **Time** (`HH:MM`, defaults to personal or workspace default time). Choosing a past date/time shows a live warning: *"This time has passed. The reminder fires as soon as you save it."*
  - **Notes** (textarea, placeholder *"What to do or ask"*, live `{n}/1000` counter).
  - **Assignee** (active users the actor may assign to, plus the current assignee when editing; renders as read-only text when only self is assignable).
  - **Delivery** (`In-app`, `Email`, `In-app + email`; renders as plain text `In-app` when workspace `emailEnabled` is off).
  - **Repeat** (`Never`, `Daily`, `Weekly`, `Monthly`, `Yearly`) and **Repeat until** (date input; renders `—` in place while Repeat is `Never`).
- **Snooze UI (`SnoozeMenu` / `SnoozeDialog`):** lists the workspace's enabled presets in canonical order with resolved date/time hints. *Pick date & time* opens `SnoozePickForm` (date + time inputs pre-filled with tomorrow at the default time; validates that the chosen time is in the future).

### Bell inbox (`BellInbox`)

Code: `apps/web/src/app/shell/BellInbox.tsx`, `bell-store.ts`.

- Mounted in the top bar. When `modules.reminders` is off, renders a plain inert bell button (`PlainBell`).
- **Trigger & badge:** displays the signed-in user's overdue + due count (`bellBadge`: hidden at 0, exact 1–99, `99+` above 99). Pulses (`scale-125`, 320 ms, disabled under `prefers-reduced-motion`) whenever the count increases. `aria-label="Notifications, N due"` (or `"Notifications"` when 0).
- **Popover** (360 px wide, max height `min(460px, available)`): header *Reminders* with live count; scrollable list of overdue and due reminders (earliest effective due first); footer link **View all** → `/reminders?view=overdue`.
- **Each row:** record type · mono code (`· deleted` if orphaned), `entityLabel`, single-line notes (or italic *Private note*), status line (`Overdue · <stamp>` in bad tone with alert icon, or `Due · <stamp>` in warn tone with clock icon), and actions **Open record** (disabled when orphaned), **Snooze ▾** (timed presets from settings, falling back to `1h` if only `pick` is enabled) and **Done**.
- **States:** loading (*Loading…*), error (*Could not load reminders.* + **Retry**), empty (*Nothing due.*).

### Toasts (`reminder-toast.tsx`, `use-reminder-actions.ts`)

Code: `apps/web/src/app/shell/reminder-toast.tsx`, `apps/web/src/components/reminders/use-reminder-actions.ts`.

- **Due reminder toast** (sonner, `duration: Infinity`, id `reminder:<no>@<effectiveDue>`): record type · mono code (`· deleted` if orphaned), `entityLabel`, 80-character `notePreview`, Dismiss (`×`, leaves the reminder in the bell), and action buttons **Open** (omitted when orphaned), **Snooze** (one-click using `quickSnoozePreset`: prefers `1h` when enabled, otherwise the first enabled timed preset, falling back to `1h`) and **Done**. Automatically dismissed if the reminder leaves the due list (completed, snoozed or deleted from any surface or tab).
- **Missed-reminders summary toast** (id `reminder:summary`, `duration: Infinity`): when two or more reminders are more than `MISSED_GRACE_MS` (2 minutes) past their effective due time on load or wake, collapses them into one toast *"<N> reminders overdue"* with **Show** (opens the bell inbox) and Dismiss. A single missed reminder toasts normally.
- **Follow-up & action toasts:** completing a repeating reminder shows *"Next: <Weekday d Mon HH:MM>"* (from bell/toast) or *"Marked done"* with description *"Next: …"* (from page/panel); completing a non-repeating reminder from the page/panel offers **Undo** (reopen); deleting offers **Undo** (restore); saving from the dialog toasts *"Reminder created"* or *"Reminder saved"*.
- Suppressed when `me.reminderToasts` is false (the bell badge and inbox still update).

### Delete-with-reminders dialog

Part of the shared record-delete path (`useCollectionDelete` / `ListPage`, plus record and document page deletes) for pages opting into `reminders` (spec decision 6):
- When the record being deleted has one or more open or snoozed (non-orphaned) reminders **that the person deleting may change** (`canEdit`: their own, assigned to them, or any for an admin / owner), a dialog opens before the standard delete confirmation: *"<NO> has 1 open reminder. What should happen to it?"* (plural: *"<NO> has N open reminders. What should happen to them?"*, from `deleteDialogText`). The count covers only those reminders.
- **Other people's open reminders are never decided for them** (closed G-048): whatever is chosen, they stay, orphaned, and still fire for their assignee. When there are some, the dialog adds *"1 reminder of other people's stays, marked deleted."* (`othersKeptText`). When the person has none of their own open on the record, there is no question at all — the normal confirm, and everyone else's reminders are kept.
- Actions:
  - **Keep reminder** / **Keep reminders** — proceeds to the normal delete confirm; on confirm, deletes the record and marks all reminders on it orphaned (`orphanedAt` stamped; open reminders continue to fire and show `<NO> · deleted`, non-clickable).
  - **Delete with <record term>** — proceeds to the normal delete confirm; on confirm, deletes the record and removes the person's own open/snoozed reminders on it, while other people's open reminders and all done reminders stay as orphaned history.
  - **Cancel** — aborts without deleting anything.
- Records with no open reminders skip straight to the normal delete confirm (any done reminders on the record still become orphaned on delete).
- Undoing the record delete restores the record and reverses the reminder change (`remindersApi.restore`: recreates cascaded reminders or clears `orphanedAt` on kept reminders). Every delete that asks the question has Undo — list rows, list bulk delete, document pages and the **Item profile**'s own Delete (toast *Item deleted* · Undo; closed G-046).
- **Employees** bulk delete is the List template's (`bulkDelete`): employees other records reference are skipped with the reason, and the question covers the selection (closed G-044).

### Settings sections

- **Settings ▸ Workspace ▸ Reminders** (`/settings/ws-reminders`, `features/settings/reminders/RemindersSettingsSection.tsx`, `SettingsSection`, owner/admin only):
  - **Delivery:** *Allow reminder emails* (switch, default on).
  - **Defaults:** *Default time* (24-hour `HH:MM`, default `09:00`).
  - **Snooze options:** five switches (*15 minutes*, *1 hour*, *Tomorrow*, *Next Monday*, *Pick date & time*, all on by default; at least one must remain on).
  - **Assigning:** *Who can assign reminders to others* (`Everyone` / `Managers & admins`, default `Everyone`).
- **Settings ▸ Personal ▸ Notifications** (`/settings/me-notifications`, *Reminders* group — see [`../personal-settings/README.md`](../personal-settings/README.md)): *Reminder delivery* (`In-app` / `Email` / `In-app + email`, read-only `In-app` while workspace email is off), *Reminder pop-ups* (switch, default on), *Default reminder time* (optional `HH:MM`, blank = workspace default), *Quiet hours* (personal switch, **off by default**; on shows *Quiet hours start* / *Quiet hours end*, pre-filled `20:00` / `08:00`). There is no workspace quiet-hours switch.
- **Settings ▸ Workspace ▸ Modules & capabilities** (`/settings/ws-modules`): *Reminders* module switch (on by default; off hides the page, panels, bell inbox and *Add reminder…* menus while preserving stored reminders).
- **Settings ▸ Workspace ▸ Terminology** (`/settings/terminology`): `object.reminder` singular/plural pair (*Reminder* / *Reminders*).
- **Settings ▸ Shared lists ▸ Number sequences** (`/settings/shared/sequences`): `reminder` series (`REM`, 5 digits, module `workspace`).

## Data model

### Reminder entity

Schema: `reminderSchema` in `apps/web/src/data/schemas/reminder.ts` (`Reminder = z.infer<typeof reminderSchema>`). Collection name: `reminders`. Number series: `reminder` (`REM`, 5 digits, e.g. `REM00001`).

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `no` | `string` | no | Primary key, issued from number series `reminder` (`REM00001`+) |
| `entityType` | `string` | no | Registry key from `domain/reminder-targets.ts` (e.g. `purchaseOrder`) |
| `entityNo` | `string` | no | Linked record's own primary code (e.g. `PO00001`, `EMP00003`) |
| `entityLabel` | `string` | no | Snapshot of the linked record's title at create/edit so orphaned rows stay readable |
| `notes` | `string` | no | Up to `REMINDER_NOTES_MAX` (1000) chars; may contain PII; visible to owner and assignee only |
| `dueAt` | `string` | no | Local wall-clock date-time, minute precision `YYYY-MM-DDTHH:mm` |
| `ownerId` | `string` | no | Creator's `User.id`; immutable after creation |
| `assigneeId` | `string` | no | `User.id` the reminder fires for |
| `delivery` | `'in-app' \| 'email' \| 'both'` | no | Delivery channel |
| `repeat` | `'never' \| 'daily' \| 'weekly' \| 'monthly' \| 'yearly'` | no | Recurrence interval |
| `repeatUntil` | `string` (`YYYY-MM-DD`) | yes | Inclusive last date for generated occurrences; always `null` when `repeat === 'never'` |
| `seriesId` | `string` | yes | `no` of the first reminder in a repeating chain; `null` for one-offs and the chain's first row |
| `status` | `'open' \| 'snoozed' \| 'done'` | no | Stored lifecycle status (`Overdue` is derived, never stored) |
| `snoozedUntil` | `string` (`YYYY-MM-DDTHH:mm`) | yes | Set while `status === 'snoozed'`; cleared on complete or reschedule |
| `firedAt` | `string` (`YYYY-MM-DDTHH:mm[:ss]`) | yes | In-app delivery timestamp for the current effective due time; cleared on snooze, reopen or reschedule |
| `completedAt` | `string` (`YYYY-MM-DDTHH:mm[:ss]`) | yes | Completion timestamp; cleared on reopen |
| `completedBy` | `string` | yes | `User.id` who completed it; cleared on reopen |
| `orphanedAt` | `string` (`YYYY-MM-DDTHH:mm[:ss]`) | yes | Set when the linked record is deleted and the reminder is kept |
| `createdAt` | `string` (`YYYY-MM-DDTHH:mm[:ss]`) | no | Creation timestamp |
| `updatedAt` | `string` (`YYYY-MM-DDTHH:mm[:ss]`) | no | Last modification timestamp |

Query results return `ReminderRow = Reminder & { notesHidden: boolean }`, where `notesHidden: true` indicates `notes` has been cleared to `''` because the caller is neither owner nor assignee.

### Linkable record types (`domain/reminder-targets.ts`)

| `entityType` | Label | Module | Collection | Code field | Route path |
|---|---|---|---|---|---|
| `purchaseOrder` | Purchase order | `purchasing` | `purchaseOrders` | `no` | `/purchasing/purchase-orders/<no>` |
| `purchaseReceipt` | Purchase receipt | `purchasing` | `purchaseReceipts` | `no` | `/purchasing/purchase-receipts/<no>` |
| `bom` | Bill of materials | `production` | `boms` | `no` | `/production/bills-of-materials/<no>` |
| `assemblyOrder` | Assembly order | `production` | `assemblyOrders` | `no` | `/production/assembly-orders/<no>` |
| `vendor` | Vendor | `purchasing` | `vendors` | `no` | `/purchasing/vendors/<no>` |
| `customer` | Customer | `sales` | `customers` | `no` | `/sales/customers/<no>` |
| `item` | Item | `warehouse` | `items` | `no` | `/warehouse/items/<no>` |
| `contact` | Contact | `people` | `contacts` | `no` | `/people/contacts?sel=<no>` |
| `employee` | Employee | `people` | `employees` | `id` | `/people/employees?sel=<id>` |

Sales orders and sales invoices will each be added as one registry entry plus template opt-in when the Sales stage builds those pages.

### Workspace & user settings

- **Workspace block** `settings.reminders` (`remindersSchema` in `apps/web/src/data/api/settings.ts`):
  - `emailEnabled: boolean` (default `true`)
  - `defaultTime: string` (`HH:MM`, default `'09:00'`)
  - `snoozePresets: SnoozePreset[]` (non-empty subset of `['15m', '1h', 'tomorrow', 'nextMonday', 'pick']`, default all five)
  - `assignOthers: 'everyone' | 'managers'` (default `'everyone'`)
- **User (`Me`) fields** (`meSchema` in `apps/web/src/data/api/session.ts`):
  - `reminderDelivery: 'in-app' | 'email' | 'both'` (schema default `'in-app'`; derived from `notifyChannel` on read until explicitly saved, Kanalora demo `'both'`)
  - `reminderToasts: boolean` (default `true`)
  - `reminderDefaultTime: string | null` (`HH:MM` or `null` = workspace default; default `null`)

### Seed data

`apps/web/src/data/seed/reminders.ts` (`seedReminders(now)`) seeds 10 Kanalora reminders (`REM00001`–`REM00010`) with dates relative to load time for signed-in demo user Kavitha Elumalai (`USR00007`), covering: upcoming PO chase (`PO00001`), weekly repeating customer call (`CUS00001`), overdue unfired goods receipt check (`GRN00005` — fires on first load), snoozed BOM check (`BOM00001`), done vendor reminder (`V00002`), orphaned draft PO reminder (`PO00011`), colleague-created reminder assigned to Kavitha (`V00003`), colleague-to-colleague reminder on `PO00001` (renders as *Private note* to Kavitha), Kavitha-assigned reminder to Deepa (`CUS00004`, delivery `both`), and monthly repeating item stock check with an end date (`ASH-PWH-18`).

## Interactions & business rules

Pure business rules live in `apps/web/src/domain/reminders.ts`, `domain/reminder-delivery.ts`, `domain/reminder-settings.ts` and `domain/reminder-targets.ts` (all Vitest-tested, no React or browser APIs).

- **Effective due (`effectiveDue`):** `snoozedUntil` when `status === 'snoozed'` and `snoozedUntil` is set, otherwise `dueAt`.
- **Due vs overdue (`isDue`, `isOverdue`):**
  - `isDue(r, now)`: `status !== 'done'` and `effectiveDue <= now` (exact match counts as due).
  - `isOverdue(r, now)`: `status !== 'done'` and `effectiveDue < now` (strictly in the past; a reminder due at the current minute is due, not yet overdue).
- **Fire-once (`dueToFire`, `nextDueTimer`, `batchForToast`):**
  - A reminder has already fired for its current due time when `firedAt !== null && firedAt >= effectiveDue`.
  - `dueToFire(list, userId, now)` returns the assignee's due, unfired reminders earliest first.
  - `nextDueTimer(list, userId, now)` returns `0` if anything is ready to fire now, otherwise milliseconds until the assignee's soonest future effective due time (or `null`); `clampTimer` clamps to `MAX_TIMER_MS` (`2_147_483_647` ms, ~24.8 days).
  - `wantsToast(r)` is false for `delivery === 'email'` (email-only reminders still stamp `firedAt` and count in the bell, never toast).
  - `batchForToast(list, userId, now)`: reminders more than `MISSED_GRACE_MS` (2 minutes) late are "missed". Two or more missed reminders collapse into `summaryCount` (one summary toast); 0 or 1 missed reminders toast individually.
- **Quiet hours (`domain/quiet-hours.ts`: `deliveryTime`, `deliverAt`, `isHeld`, `heldLabel`; added 2026-11-29):**
  - The window is the **assignee's** (`quietHoursOf(me)`: `quietHoursOn`, `quietStart`, `quietEnd`), never the creator's: if Bhuvaneswari assigns a reminder to Kavitha, Kavitha's quiet hours decide when it is delivered.
  - `deliveryTime(dueAt, quietHours | null)`: `dueAt` when off (`null`) or outside the window; inside it, the window's end — the same day, or the next morning for a window that crosses midnight. Start is inside, end is outside (`20:00` is held, `08:00` is delivered on time).
  - A reminder snoozed into the window is held the same way (the rule takes `effectiveDue`).
  - `deliverAt(r, quiet, loadedAt)`: reminders already overdue when the app loaded (`effectiveDue < loadedAt`) are **not held** — they go straight to the bell as Overdue, like before.
  - While held (`isHeld`): no toast, not in the bell, no email. At `deliverAt` the scheduler fires it (`dueToFire` / `nextDueTimer` / `batchForToast` take the hold, and lateness for the missed summary is measured from `deliverAt`), and the toast carries `heldLabel(effectiveDue, deliveredAt)`: *Due 22:00 yesterday*, *Due 13:45*, or *Due 5 Dec 22:00*.
  - Example: Bhuvaneswari (quiet 20:00–08:00) sets *Call Kailash Ceramics Works, PO-0042* for 22:00 Monday → nothing at 22:00 → delivered 08:00 Tuesday as *Due 22:00 yesterday*. Kavitha (quiet hours off) gets her 21:00 *Check Karthigai Deepam stall delivery* at 21:00.
- **Snooze (`resolveSnooze`, `snooze`, `snoozeError`):**
  - `15m` and `1h` add 15 or 60 minutes to `now` (dropping seconds).
  - `tomorrow` lands on `+1 day` at `resolveDefaultTime(me.reminderDefaultTime, settings.defaultTime)`.
  - `nextMonday` lands on the upcoming Monday at the default time; from a Monday it advances `+7 days`.
  - `snooze(r, until, now)` refuses done reminders and any `until <= now`; sets `status = 'snoozed'`, `snoozedUntil = toMinute(until)`, clears `firedAt` so it fires again at the snooze time.
- **Rescheduling on edit (`remindersApi.update`):** changing `dueAt` on an open or snoozed reminder resets `status` to `'open'` and clears `snoozedUntil` and `firedAt`. `ownerId` never changes. Editing an orphaned reminder keeps its `entityLabel` snapshot.
- **Complete & repeat (`complete`, `nextDueAt`, `remindersApi.complete`):**
  - Marks `status = 'done'`, clears `snoozedUntil`, stamps `completedAt` and `completedBy`. Completing an already-done reminder is a no-op.
  - When `repeat !== 'never'`, creates the next open, unfired occurrence in the same call with a fresh `REM` number and `seriesId = r.seriesId ?? r.no`.
  - Next due date steps from the reminder's `dueAt` (not from `completedAt` or `snoozedUntil`): `daily` +1 day, `weekly` +7 days, `monthly` +1 month, `yearly` +1 year. Monthly and yearly clamp to the last day of shorter months while anchoring on the first occurrence's day (`anchorDueAt` of `seriesId`): e.g. 31 Jan monthly → 28/29 Feb → 31 Mar; 29 Feb yearly → 28 Feb → 28 Feb → 29 Feb. If an occurrence's day was manually edited off the anchor pattern, it steps from its own day.
  - Stops when the next date exceeds `repeatUntil`.
  - Duplicate-occurrence guard: if a non-done reminder in the same series with the same `dueAt` already exists (for example after reopening and re-completing), no duplicate is created.
- **Reopen (`reopen`):** returns a `done` reminder to `open`, clears `completedAt`, `completedBy` and `firedAt`. Any next occurrence already created by completing it is left untouched.
- **Visibility & notes redaction (`canSeeNotes`, `visibleReminders`, `withNotesAccess`):**
  - `canSeeNotes(r, userId)` is true only when `r.ownerId === userId || r.assigneeId === userId`.
  - Personal lists (`remindersApi.list`, `remindersApi.get`, `remindersApi.due`) return only reminders where `canSeeNotes` is true.
  - Record panels (`remindersApi.forRecord`) return every reminder on the record, passing each through `withNotesAccess`: non-(owner/assignee) users — **including admins** — receive `notes: ''` and `notesHidden: true` (rendered as *Private note*).
  - The generic collection hooks (`useList`, `useRecord`, `useUpsert`, `useRemove`, `listOptions` in `data/queries/index.ts`) accept only `OpenCollection` = every collection **except `reminders`**, so `useList('reminders')` is a type error: every reminder read goes through `useReminders`, `useRecordReminders` or `useDueReminders` (closed G-043).
- **Who can edit & assign (`canEdit`, `canAssignTo`):**
  - `canEdit(r, actor)`: owner, assignee, or role `Admin` / `Owner`. In the UI, `Edit` (and panel `Delete`) also require `!notesHidden` so an admin without note access cannot overwrite or delete private notes blindly.
  - `canAssignTo(actor, assigneeId, settings)`: self is always allowed; assigning to another user is allowed for everyone when `settings.assignOthers === 'everyone'`, or for `Admin`, `Owner` and `Manager` when `'managers'`.
- **Views (`remindersForView`):**
  - `mine`: assigned to me, not done.
  - `overdue`: assigned to me, `isOverdue`.
  - `upcoming`: assigned to me, not done and not overdue.
  - `snoozed`: assigned to me, `status === 'snoozed'`.
  - `done`: visible to me (owner or assignee), `status === 'done'`.
  - `assignedByMe`: `ownerId === me && assigneeId !== me` (any status).
  - `all`: everything I own or am assigned (`visibleReminders`).
- **Delivery rules (`effectiveDelivery`, `reminderDeliveryFromChannel`):**
  - While workspace `emailEnabled` is false, `effectiveDelivery` forces `'in-app'` and `validateReminder` refuses `'email'` / `'both'`.
  - Until a user picks their own `reminderDelivery`, it derives from `me.notifyChannel` (`In-app only` → `in-app`, `Email only` → `email`, `In-app + email` → `both`) and stays synced when `notifyChannel` changes.
- **Validation (`validateReminder`, `validateReminderSettings`):**
  - Linked record (`entityType` + `entityNo`) required, type must be in `REMINDER_TARGETS`, and record must exist in its collection (unless `orphanedAt` is set).
  - `dueAt` required and valid `YYYY-MM-DDTHH:mm` (past times are allowed and fire immediately).
  - `notes` trimmed on save, length ≤ 1000.
  - `assigneeId` required and allowed by `canAssignTo`.
  - `delivery` must be `'in-app'` when workspace `emailEnabled` is false.
  - `repeatUntil` (when `repeat !== 'never'` and non-empty) must be a valid date ≥ `stampDate(dueAt)`.
  - Workspace settings require a valid 24-hour `HH:MM` `defaultTime` and at least one snooze preset enabled (*"Keep at least one snooze option."*).
  - Rejected saves throw `ReminderError` carrying per-field `errors`.
- **Record deletion (`openRemindersFor`, `orphanOnDelete`, `cascadeOnDelete`):**
  - `openRemindersFor` counts non-done, non-orphaned reminders on `(entityType, entityNo)`.
  - Keep (`orphanFor`): stamps `orphanedAt` on every non-orphaned reminder on the record; returns pre-change snapshots for Undo.
  - `openOn(actor, entityType, nos)` returns `{ no, entityNo, yours }` for each open reminder; `yours = canEdit(r, actor)`.
  - Cascade (`removeFor(actor, …)`, `cascadeOnDelete(…, actor)`): deletes the open and snoozed reminders the actor may change; stamps `orphanedAt` on everything else on the record (other people's open reminders and done ones); returns `{ removed, orphanedBefore }` for Undo (`restore`).

## Keyboard & mouse

All shortcuts are guarded by typing-target and open-layer checks and catalogued in `apps/web/src/app/shortcuts.ts` (Settings ▸ Keyboard shortcuts; source metas in `features/reminders/shortcuts.ts` and `app/shell/bell-shortcuts.ts`).

| Where | Key / gesture | Action |
|---|---|---|
| Anywhere | `G` then `R` | Open the Reminders page |
| Anywhere | `Alt + B` | Open or close the top-bar bell inbox |
| Reminders page | `N` | Open the New reminder dialog |
| Reminders page | `E` | Edit the active reminder (when editable and notes visible) |
| Reminders page | `D` | Mark the active reminder done |
| Reminders page | `Z` | Open the snooze dialog for the active reminder |
| Reminders page | `O` | Open the linked record (disabled when orphaned) |
| Reminders page | `←` / `→` (on view tabs) | Switch between the seven views |
| Reminders page | `L` | Switch between list and calendar |
| Calendar | `←` `→` `↑` `↓` · `PageUp` / `PageDown` · `T` · `M` / `W` | Move the focused day (week: day and hour) · previous / next period · today · month / week |
| Calendar | `Enter` | On a day or slot: new reminder there; on a chip: its popover |
| Calendar | `Alt + ←/→` · `Alt + ↑/↓` | Move the focused chip a day · 15 minutes (week) |
| Calendar | Drag a chip · right-click a chip / a day | Reschedule (Esc cancels) · chip actions / *New reminder on …* |
| Calendar (focused chip) | `E` `D` `Z` `O` | Same as on a list row |
| Bell inbox | `↑` / `↓` | Move the active reminder row |
| Bell inbox | `Enter` | Open the active reminder's linked record (unless orphaned) |
| Bell inbox | `D` | Mark the active reminder done |
| Bell inbox | `Z` | Open the snooze menu for the active reminder |
| Bell inbox | `Esc` | Close the snooze menu first, then close the bell and return focus |
| Due toast | `Enter` / `D` / `Z` / `Esc` | Open record / mark done / quick-snooze / dismiss toast (stays in bell) |
| Any linkable list (`ListPage` with `reminders`) | `Shift + R` / right-click row ▸ *Add reminder…* | Open New reminder pre-linked and locked to the active row |
| Record or document page (`RecordPage` / `DocumentPage` with `reminders`) | `Shift + R` | Open New reminder locked to this record |
| Reminders panel row | Right-click row | Context menu: Done, Snooze ▸ presets / pick, Reopen, Edit, Delete |
| Reminder dialog | `Ctrl/Cmd + Enter` · `Esc` | Save reminder · close and return focus |
| Record lookup (`RecordLookup`) | `↓`, `F4`, or type a character | Open the searchable record popover (`↑`/`↓`, `Enter`, `Esc`) |
| Settings ▸ Reminders / Notifications | `Ctrl/Cmd + S` · `Esc` · `Space` · `?` | Save · discard · toggle switch · toggle inline quiet help |

## Quiet help

All reminder surfaces follow the quiet-page rule (no descriptive copy inline; only live state, warnings and validation errors appear on screen). Hovering a label or ⓘ opens a popover via `HelpTarget`; `?` toggles inline help on Settings pages.

- **`REMINDER_HELP`** (`apps/web/src/components/reminders/help.ts`): keys `panel`, `record`, `date`, `time`, `notes`, `assignee`, `delivery`, `repeat`, `repeatUntil`.
- **`REMINDER_SETTINGS_HELP`** (`apps/web/src/features/settings/reminders/help.ts`, registered in `SETTINGS_HELP_MAPS` for Find a setting): keys `page`, `delivery`, `emailEnabled`, `defaults`, `defaultTime`, `snooze`, `snooze.15m`, `snooze.1h`, `snooze.tomorrow`, `snooze.nextMonday`, `snooze.pick`, `assigning`, `assignOthers`.
- **`NOTIFICATIONS_HELP`** reminder entries (`apps/web/src/features/settings/personal/help.ts`, registered in `SETTINGS_HELP_MAPS`): keys `reminders`, `reminderDelivery`, `reminderToasts`, `reminderDefaultTime`.

## Persistence

All reads and writes go through the data seam (`apps/web/src/data/queries/reminders.ts` → `apps/web/src/data/api/reminders.ts` → `apps/web/src/data/api/index.ts`).

| Data | Prototype storage | API / hooks |
|---|---|---|
| Reminders | `localStorage['shelfree.v2.reminders']` (collection `reminders`) | `remindersApi` (`data/api/reminders.ts`); `useReminders`, `useRecordReminders`, `useDueReminders`, `useCreateReminder`, `useUpdateReminder`, `useSnoozeReminder`, `useCompleteReminder`, `useReopenReminder`, `useDeleteReminder`, `useMarkRemindersFired`, `useOrphanReminders`, `useRemoveRemindersFor`, `useRestoreReminders` |
| Workspace reminder settings | `localStorage['shelfree.v2.settings']` → `reminders` | `settingsApi.updateReminders`; `useReminderSettings`, `useUpdateReminderSettings` |
| Personal reminder preferences | `localStorage['shelfree.v2.me']` → `reminderDelivery`, `reminderToasts`, `reminderDefaultTime` | `sessionApi.patchMe`; `useMe`, `useUpdateMe` |
| Reminder number sequence | `localStorage['shelfree.v2.numberSequences']` (`docType: 'reminder'`, `REM`) | `issueNumber('reminder')` (auto-creates default series if missing from an older store) |

**In-app scheduling & multi-tab coordination (`app/shell/ReminderScheduler.tsx`):**
- Mounted once in `AppShell`; inactive when `modules.reminders` is off.
- Reads `useReminders('all')` and `useDueReminders()` (never raw `useList('reminders')`), sets one `setTimeout` clamped to `MAX_TIMER_MS` from `nextDueTimer`, and re-arms on data/actor/settings changes, `visibilitychange` (tab visible), `focus` and `storage` events.
- **Write-before-toast:** calls `remindersApi.markFired` and awaits persistence **before** displaying any toast, so a reload never re-toasts. If persistence fails, no toast is shown and the scheduler retries after 5 seconds.
- **Leader election (`BroadcastChannel('shelfree-reminders')`):** each tab generates a `tabId`, announces `hello` on mount, waits `DISCOVERY_MS` (100 ms) for existing peers to respond, sends `heartbeat` every `LEADER_HEARTBEAT_MS` (5 s), prunes peers silent beyond `LEADER_PEER_TTL_MS` (12 s), and posts `bye` on unload/unmount. The tab with the lowest lexical `tabId` is the leader and the only tab that writes `firedAt` and displays toasts; after `markFired`, it broadcasts `{ type: 'fired' }` so follower tabs invalidate their queries and update the bell badge. If `BroadcastChannel` is unsupported or blocked, every tab acts as leader. Per-tab deduplication keys toasts by `${no}@${effectiveDue}` so re-snoozing can toast again.

## Backend-build notes

### Tables & indexes

- **`reminders`** — columns matching the entity table above plus `tenant_id` (NOT NULL, FK → tenants), `owner_id` (FK → users, immutable), `assignee_id` (FK → users), `completed_by` (nullable FK → users), `series_id` (nullable FK → `reminders.no`), and a generated/stored `effective_due` column (`CASE WHEN status = 'snoozed' AND snoozed_until IS NOT NULL THEN snoozed_until ELSE due_at END`). Store timestamps in UTC `timestamptz` (see Time zone below).
  - Unique index: `(tenant_id, no)`.
  - Index for record panels & record deletes: `(tenant_id, entity_type, entity_no, status)`.
  - Index for the delivery job & bell inbox: `(tenant_id, assignee_id, status, effective_due)`.
  - Index for personal lists / *Assigned by me*: `(tenant_id, owner_id, status, effective_due)`.
- **`reminder_deliveries`** — delivery log for both channels: `id`, `tenant_id`, `reminder_no`, `effective_due`, `channel` (`'in-app' | 'email'`), `recipient_user_id`, `status` (`'queued' | 'sent' | 'failed' | 'skipped'`), `attempts`, `last_error`, `sent_at`, `created_at`. Unique constraint on `(tenant_id, reminder_no, effective_due, channel)` guarantees at-most-once delivery per occurrence per channel.
- **Settings storage:** `workspace_settings.reminders` (`jsonb` or typed columns) and `user_settings` columns (`reminder_delivery`, `reminder_toasts`, `reminder_default_time`).

### Endpoints

The caller is always derived from the authenticated session, never from the request body. Every query is tenant-scoped.

| Endpoint | Behaviour |
|---|---|
| `GET /reminders?view=mine\|overdue\|upcoming\|snoozed\|done\|assignedByMe\|all\|due` | Returns only reminders the caller owns or is assigned (respecting the view predicate). Notes intact. |
| `GET /reminders?entity_type=&entity_no=` | Checks caller has read permission on the target's module (`403` otherwise). Returns all reminders on the record, open first, with `notes` stripped to `''` and `notesHidden: true` whenever `caller != owner_id AND caller != assignee_id` (admins included). |
| `GET /reminders/:no` | Owner or assignee only (`404` otherwise). |
| `POST /reminders` | Sets `owner_id = caller`. Validates module read access, record existence in caller's tenant, `canAssignTo`, workspace `emailEnabled`, `notes.length <= 1000`, valid dates. Issues `no` from the `reminder` series inside the same transaction. |
| `PATCH /reminders/:no` | Owner, assignee or Admin. `owner_id` immutable. If an Admin who is neither owner nor assignee edits a reminder, reject changes to `notes` (keep existing notes intact). Changing `dueAt` on a non-done reminder clears `snoozed_until` and `fired_at` and resets `status = 'open'`. |
| `POST /reminders/:no/snooze` | `{ until }`. Validates `until > now` and `status != 'done'`; sets `status = 'snoozed'`, `snoozed_until`, clears `fired_at`. |
| `POST /reminders/:no/complete` | Marks `status = 'done'` and, when repeating, generates and numbers the next occurrence in the same transaction (using `series_id` anchor day and duplicate-occurrence guard). Returns `{ done, next }`. |
| `GET /reminders?view=&from=&to=` | Calendar: the view's reminders whose effective due falls in the date range (inclusive, workspace zone). Projected repeat occurrences may be returned per series or left to the client (rule: `occurrencesInRange`). |
| `POST /reminders/:no/reschedule` | `{ dueAt }`. Owner, assignee or Admin; refused when done. Sets `due_at`, `status = 'open'`, clears `snoozed_until` and `fired_at` in one write; audit `reminder.updated` with old and new `dueAt`. |
| `POST /reminders/:no/reopen` | Sets `status = 'open'`, clears `completed_at`, `completed_by`, `fired_at`. Leaves any already-created next occurrence untouched. |
| `DELETE /reminders/:no` | Owner, assignee or Admin. |
| `PATCH /workspace/reminders` | Owner/admin only. Validates `defaultTime` (`HH:MM`) and `snoozePresets.length >= 1`. |
| `PATCH /me/settings` | Session user only (see [`../personal-settings/README.md`](../personal-settings/README.md)). |
| Record `DELETE` endpoints | `DELETE /purchase-orders/:no`, `/purchase-receipts/:no`, `/boms/:no`, `/assembly-orders/:no`, `/vendors/:no`, `/customers/:no`, `/items/:no`, `/contacts/:no`, `/employees/:id` accept `reminders: 'keep' \| 'delete'` (query or body). If open reminders **the caller may change** exist and `reminders` is omitted, return `409 Conflict` with `{ openRemindersCount, othersCount }`. `delete` removes only the caller's own open reminders (owner / assignee, or any for admin / owner role); everyone else's open reminders and all done ones are orphaned, never removed. Execute record delete + reminder orphan/cascade in **one transaction** and write one `reminder.deleted` / `reminder.orphaned` audit event per reminder. |

### Delivery job, push & email notifier

- **Minute scheduler:** runs every minute, selecting reminders with `status != 'done' AND effective_due <= now() AND (fired_at IS NULL OR fired_at < effective_due)` (`FOR UPDATE SKIP LOCKED` or idempotent insert into `reminder_deliveries`). Respects workspace `modules.reminders`, workspace `emailEnabled` and the assignee's effective delivery channel at send time. **Quiet hours:** the scheduler applies the **assignee's** window (`quiet_hours_on`, `quiet_start`, `quiet_end` on `user_settings`) in the assignee's time zone with the same rule as `deliveryTime`: a reminder whose effective due falls inside it is selected only once `now() >= window end`, so neither push nor **email** is ever sent inside the window; the delivery carries the original due time for the *Due 22:00 yesterday* label.
- **In-app push:** delivers due events over SSE or WebSocket to the assignee's active browser sessions and stamps `fired_at` server-side, replacing the prototype's client-side `setTimeout` and `BroadcastChannel` leader election. Missed reminders on reconnect still collapse into one summary toast client-side.
- **Email notifier:** sends email for `delivery IN ('email', 'both')` while workspace `emailEnabled` is true (see [G-040](../gaps.md) — no emails are sent by the prototype).
  - **Template:** record type + number + title, due date/time formatted in the workspace time zone, notes, deep link to the record (or `/reminders` if orphaned), and a signed one-click unsubscribe / notification-preferences link.
  - **Retries & logging:** retry transient SMTP/provider errors with exponential backoff; record every attempt and terminal outcome in `reminder_deliveries`.

### Server-side security, visibility & audit

- **Visibility & redaction:** enforced in SQL/serializers, never left to the client (the frontend's type guard on the generic hooks is only a stand-in). Notes are PII-capable free text: never place notes in URLs or query parameters, cover them in GDPR/CCPA data-subject export, and support retention / erasure redaction without breaking audit history (see [`../security/README.md`](../security/README.md)).
- **Module & role checks:** reject creating or listing record reminders when the caller lacks read access to the record's module or when `modules.reminders` is off (`403`/`404`). Enforce `assignOthers` and `canEdit` server-side.
- **Audit events:** emit immutable audit events with `tenant_id`, actor, timestamp, `reminder_no` and `(entity_type, entity_no)` for:
  - `reminder.created`, `reminder.updated`, `reminder.snoozed`, `reminder.completed`, `reminder.reopened`, `reminder.deleted`, `reminder.orphaned`
  - `reminder.fired` (recorded via `reminder_deliveries` log)
  - `workspace.reminders.updated` (before/after diff on Workspace ▸ Reminders save)
- **Time zone (closed G-042):** reminder times are wall-clock strings in the **workspace time zone** (Settings ▸ Regional & format, `settings.regional.timezone`). Every "now" they are compared with comes from `workspaceNow()` (`apps/web/src/lib/workspace-clock.ts`, built on the pure `toZoneStamp(date, zone)` in `domain/reminders.ts`), which `settingsApi` keeps in step with the saved zone — never the browser's own zone, so a laptop set to another zone fires Kanalora's 10:00 reminder at 10:00 IST. On the backend, store `due_at`, `snoozed_until`, `fired_at` and audit timestamps in UTC `timestamptz`, interpret incoming local date/time values in `workspace.regional.timezone`, and render them in the workspace time zone so users in different browser zones and the server job agree.

### Decisions & deferred-to-backend

- **Global collection + registry + template opt-in (Decision 1, 2026-11-28):** one `reminders` collection keyed by `entityType` + `entityNo` with `REMINDER_TARGETS` and one template prop. Rejected: embedded arrays per record (expensive scans for the page and bell, messy deletes) and a combined Notes + Reminders "Activity" panel (would touch all 12 `NotesBlock` mounts; can layer on top later).
- **Assignee ownership with private notes (Decision 2):** creator picks an assignee (default self); fires for assignee only; record panel shows everyone's reminders for team coordination, while notes are redacted server-side to *Private note* for anyone except owner and assignee (admins included).
- **Three stored statuses + reversible Done (Decision 3):** `open`, `snoozed`, `done` (`Overdue` derived); snooze presets `15m`, `1h`, `tomorrow`, `nextMonday`, `pick`; Done can be reversed via **Reopen** without deleting any already-created next occurrence.
- **Simple calendar repeat (Decision 4):** `never`, `daily`, `weekly`, `monthly`, `yearly` with optional `repeatUntil`; next occurrence generated on Complete with series-anchor month-end clamping. Lunar (Pournami) recurrence is out of scope.
- **Toast + bell inbox with missed summary (Decision 5):** due reminders show persistent toasts and increment the bell badge; 2+ missed reminders collapse into one summary toast; overdue reminders stay in the bell until snoozed or done.
- **Delete-with-reminders flow (Decision 6):** deleting a record with open reminders asks *Keep* vs *Delete with <record>* vs *Cancel* before the normal delete confirm; done reminders always remain as orphaned history; Undo reverses both the record and its reminders.
- **Template-wide shortcuts (Decision 7):** `Shift+R` and right-click *Add reminder…* come from the shared templates so every opted-in page behaves identically, alongside page keys and global `G` `R` / `Alt+B`.
- **Workspace settings without quiet hours (Decision 8):** email switch, default time, snooze preset list and assign-others policy; quiet hours were deliberately not chosen.
- **Email is backend-only (Decision 9):** the prototype stores and validates delivery choices (`in-app`, `email`, `both`), while only in-app delivery fires in the browser.
- **Shared dialog on the Reminders page (build note):** the Reminders page uses a read-only preview drawer and opens `ReminderDialog` for create/edit rather than duplicating a drawer `editor` form, keeping one form across every entry point.
- **Deferred to backend / later stages:** real email sending, retry queue and `reminder_deliveries` log ([G-040](../gaps.md)); server-side push (SSE/WebSocket) replacing client timers and `BroadcastChannel`; UTC storage with workspace time-zone conversion; server-side visibility/redaction replacing the client's type guard; atomic record-delete transactions; `salesOrder` and `salesInvoice` linkable types (land with the Sales stage pages).
- **Calendar layout (2026-11-30):** a second layout of the same page rather than a new route; built as the shared `CalendarView` template so production schedules, deliveries and sales follow-ups can reuse it. Drag-to-reschedule clears a snooze (a new due time replaces it). Repeats are projected in the view only. Out of scope: full-moon / Karthigai Deepam markers, day and year scales, a team calendar, ICS export / sync, other records' dates on the same calendar.
- **Out of scope:** quiet hours, Pournami/lunar repeat, reminders on individual document lines, @-mentions, combined Activity panel.
