# Brief — Reminders R5: settings

Worktree: `D:\Sparstrow\shelfree-rem-r5` (branch `rem/r5`). **Do not run any shell commands** — read and search with
your built-in file tools only, write with your edit tools. The reviewer runs every check. Do not commit.

## Read first
1. `CLAUDE.md` — *Settings section* template rules, *Quiet pages*, *Scale-adaptive* (workspace / configuration /
   terminology / user-level settings).
2. `docs/superpowers/specs/2026-11-28-reminders.md` — section *Settings*; `docs/superpowers/plans/2026-11-28-reminders.md`
   — **Task 9 only**.
3. Foundation (read, use these names):
   - `apps/web/src/data/api/settings.ts` — `remindersSchema`, `RemindersConfig` (`emailEnabled`, `defaultTime`,
     `snoozePresets`, `assignOthers`); `apps/web/src/data/queries/settings.ts` — `useReminderSettings()`,
     `useUpdateReminderSettings()`.
   - `apps/web/src/domain/reminders.ts` — `SNOOZE_PRESETS`, `SNOOZE_PRESET_LABELS`, `ASSIGN_OTHERS_OPTIONS`,
     `ASSIGN_OTHERS_LABELS`, `REMINDER_DELIVERY_LABELS`, `REMINDER_SETTINGS_DEFAULTS`.
   - `apps/web/src/data/api/session.ts` — `Me.reminderDelivery`, `Me.reminderToasts`, `Me.reminderDefaultTime`.
4. Reference sections:
   - Form section with `groups` of `rows`: `apps/web/src/features/settings/regional/RegionalSection.tsx` + `help.ts`,
     `apps/web/src/features/settings/personal/NotificationsSection.tsx` + `help.ts` + `use-me-block.ts`.
   - Row control types: `apps/web/src/components/settings/rows.ts` (`text`, `select`, `switch`, `number`, `area`,
     `readonly`; rows support `validate`, `warn`, `hidden`, `default`).
   - A section whose stored shape differs from its rows (draft mapping in and out):
     `apps/web/src/features/settings/modules/ModulesCapabilitiesSection.tsx` with `domain/modules-capabilities.ts`
     (`mod.<id>` keys).
   - Registration: `apps/web/src/features/settings/sections.ts` (component map + help map) and
     `apps/web/src/components/settings/registry.ts` (`SETTINGS_AREAS`, the workspace area's `sections` list), and
     `components/settings/registry.test.ts` (it asserts every section is registered — update it).
   - Modules: `apps/web/src/domain/modules-capabilities.ts` (`WORKSPACE_MODULES`) + its test.
   - Terminology: `apps/web/src/domain/terminology.ts` (the *Records* group `pairs`) + its test.

## Files you own (touch nothing else)
| File | Change |
|---|---|
| `apps/web/src/features/settings/reminders/RemindersSettingsSection.tsx` (new) | Workspace ▸ Reminders (`id="ws-reminders"`). |
| `apps/web/src/features/settings/reminders/help.ts` (new) | `REMINDER_SETTINGS_HELP` (HelpMap). |
| `apps/web/src/domain/reminder-settings.ts` (new) + `.test.ts` | Pure draft mapping + validation (below). |
| `apps/web/src/features/settings/sections.ts` | Register component + help for `ws-reminders`. |
| `apps/web/src/components/settings/registry.ts` (+ `registry.test.ts`) | Add `{ id: 'ws-reminders', label: 'Reminders', type: 'form' }` to the workspace area, after `ws-regional`. |
| `apps/web/src/features/settings/personal/NotificationsSection.tsx`, `personal/help.ts` | New *Reminders* group. |
| `apps/web/src/domain/personal-preferences.ts` (+ test) | Only if you need option lists / a time validator there. |
| `apps/web/src/domain/modules-capabilities.ts` (+ test) | Add `{ id: 'reminders', name: 'Reminders', locked: false }` after `notes`. Update tests that count modules. Also grep `modules-capabilities` for any seed or settings test that enumerates module ids and update it. |
| `apps/web/src/domain/terminology.ts` (+ test) | Add `{ base: 'object.reminder', label: 'Reminder', plural: 'Reminders' }` to the Records pairs. |

## Workspace ▸ Reminders — rows
Section title *Reminders*. Quiet page: no subtitles or descriptions inline — every label gets its help entry.
- Group **Delivery**: *Allow reminder emails* — switch, default on. Help: when off, people can only get in-app
  reminders; existing email reminders are delivered in-app.
- Group **Defaults**: *Default time* — `text` control, `inputMode: 'numeric'`, placeholder `09:00`, `mono`,
  `validate` = 24-hour `HH:MM` (`00:00`–`23:59`) → error *Use a 24-hour time, like 09:00.*; default `09:00`.
- Group **Snooze options** — one switch per preset in `SNOOZE_PRESETS` (label from `SNOOZE_PRESET_LABELS`), all on by
  default; `validate`/`warn` so at least one stays on (error on the last one switched off: *Keep at least one
  snooze option.*).
- Group **Assigning**: *Who can assign reminders to others* — select from `ASSIGN_OTHERS_OPTIONS` / labels, default
  `everyone`.
- Mapping: `reminder-settings.ts` exports `toReminderDraft(cfg): ReminderSettingsDraft` (flat keys:
  `emailEnabled`, `defaultTime`, `assignOthers`, `snooze.<preset>` booleans) and `fromReminderDraft(draft):
  RemindersConfig` (keeps `SNOOZE_PRESETS` order), plus `isValidTime(s)`. Test round-trip, order, at-least-one.
- Saved via `useUpdateReminderSettings()`; follow exactly how `RegionalSection` wires `saved` / `onSave` / loading /
  error / retry, and the read-only behaviour for people without the right (that's in the template).

## Personal ▸ Notifications — new group *Reminders*
Add `reminderDelivery`, `reminderToasts`, `reminderDefaultTime` to the section's `KEYS` and a group after
*Delivery*:
- *Reminder delivery* — select: In-app / Email / Both (`REMINDER_DELIVERY_LABELS`), default `both`... use the value
  the schema defaults to. When workspace `emailEnabled` is false (`useReminderSettings()`), show this row as
  `readonly` text *In-app* instead (same row, same place — edit-in-place rule; switch the row's control, don't
  hide it).
- *Reminder pop-ups* — switch (`reminderToasts`), default on.
- *Default reminder time* — `text`, placeholder = the workspace default time; empty = use the workspace default;
  `validate` with `isValidTime` when not empty. The draft stores `''` for null — map `'' ↔ null` on load/save
  (look at how `use-me-block.ts` saves; add the mapping in the section, not in the hook, unless the hook already
  supports transforms).
- Help entries in `personal/help.ts` for each new row.

## Out of scope
Anything under `components/reminders`, `features/reminders`, `app/shell`, `app/nav.ts`, templates, docs, the
shortcuts catalogue. Do not read `useTerm` into screens (other runs do).

## Acceptance (reviewer checks)
- `/settings/ws-reminders` renders four groups, saves, Discard works, invalid time blocks Save.
- Turning *Allow reminder emails* off → Personal ▸ Notifications shows *In-app* as text.
- Modules & capabilities lists *Reminders*; Terminology lists *Reminder / Reminders*.
- typecheck / lint / unit tests clean (registry, modules, terminology tests updated).
