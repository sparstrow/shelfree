# Regional & format — Settings ▸ Workspace ▸ Regional & format

## Overview
Workspace-wide regional settings: the base currency, number and date format, time zone, the month the financial
year starts and the first day of the week. Prototype: `prototype/designs/erp/Shelfree App.dc.html` → the *Regional &
format* section (`ws-regional`, fields on `ws`: `currency, timezone, dateFmt, numFmt, fiscalStart, weekStart`).
Each person's own language and locale are personal (Settings ▸ My preferences, not ported yet). Tier: Starter base,
ungated.

## Screens & states
- **Page** `/settings/ws-regional` (area Workspace, owners and admins only; type form) — `SettingsSection` with three
  groups: *Currency & numbers* (Base currency, Number format), *Dates & time* (Time zone, Date format, Week starts on),
  *Financial year* (Fiscal year starts). **Week starts on** sets the first column of every calendar (`domain/calendar.ts`
  `monthGrid` / `weekDays`; first reader: the Reminders calendar, 2026-11-30). Quiet: no descriptions inline; ⓘ help on the page, each group and each row
  (`features/settings/regional/help.ts`). Save / Discard bar, Ctrl+S, Esc, unsaved-changes guard come from the template.
- Loading skeleton and error with *Try again* from the template. Read-only mode renders the values as text.

## Data model
`settings.regional` inside the workspace settings document (`shelfree.v2.settings`):
`{ currency, timezone, dateFmt, numFmt, fiscalStart, weekStart }`, all strings from the option lists in
`domain/regional.ts` (`CURRENCY_OPTIONS` INR USD EUR GBP AED SGD AUD CAD; `TIMEZONE_OPTIONS` 8 zones;
`DATE_FORMAT_OPTIONS` DD/MM/YYYY MM/DD/YYYY YYYY-MM-DD DD-MMM-YYYY; `NUMBER_FORMAT_OPTIONS` 12,34,567.89 1,234,567.89
1.234.567,89 1 234 567.89; `FISCAL_START_OPTIONS` January April July October; `WEEK_START_OPTIONS` Monday Sunday).
Defaults (Kanalora): INR, Asia/Kolkata (IST), DD/MM/YYYY, 12,34,567.89, April, Monday. Unknown stored values fall back to
the defaults on read (`normalizeRegional`).

## Interactions & business rules
- Saving writes **only the `regional` block** (`settingsApi.updateRegional`) on top of the latest stored document, never a
  cached copy of the whole document.
- `fiscalYearLabel(date, fiscalStart)` is the one place the financial year is named: `2026-27` when it starts in April
  (25 Nov 2026 and 12 Feb 2027 are both `2026-27`), the calendar year when it starts in January. It already drives the
  invoice-number preview and the invoice-prefix length check on GST registrations (`{FY}`).
- **Applied to every screen (2026-11-29, G-029 closed):** `money()`, `int()` and `fmtDate()` in `src/lib/format.ts` print
  through the pure formatters `formatMoneyAs`, `formatNumberAs` (lakh or thousands grouping, `.` / `,` / space
  separators) and `formatDateAs`, using the block resolved for the signed-in person (`resolveRegional`: their own date /
  number choice, else this block). Kanalora's default is `DD/MM/YYYY` — 5 Dec 2026 reads `05/12/2026` (was
  `Dec 05, 2026`). `settingsApi` hands the block to `lib/format.ts` on load and save; `AppShell` draws the page again
  when it changes, so a save shows at once without a reload.
- **Currency and time zone are never personal.** `todayLocal()` (default document dates, "today" checks) is today in
  the workspace zone (`lib/workspace-clock.ts`), not the browser's.
- **Documents keep the workspace format.** Anything sent to vendors or customers (PO / invoice PDFs, emails,
  e-invoices) must use `workspaceFormat()`, never a person's choice; grid CSV exports are "what you see" and follow the
  person.
- **Parity note:** the prototype's *Multi-currency* row (a locked upgrade prompt to Plan & billing) is not shown — tiers
  are parked and the capability belongs to Modules & capabilities.

## Persistence
`localStorage['shelfree.v2.settings'].regional` (see `data/api/settings.ts`). The Business profile's workspace record
also still carries `currency … weekStart` fields — duplicates nobody reads (G-033).

## Backend-build notes
- `GET /workspace/settings`, `PATCH /workspace/regional` (owner / admin). One row per workspace: `currency` (ISO 4217),
  `time_zone` (IANA name — store `Asia/Kolkata`, derive the "(IST)" label), `date_format`, `number_format`,
  `fiscal_year_start_month` (1–12), `week_start` (0/1). Validate each against the lists above.
- Changing the base currency after documents exist must be refused or require a conversion run — the frontend only warns
  in the help text. The fiscal year start affects numbering periods (GST invoice prefixes with `{FY}`) and the closing
  reports; changing it must not renumber issued documents.
- **Audit event:** `workspace.regional.updated` (field diff). **Permission:** workspace settings (owner / admin). No PII.

### Decisions & deferred-to-backend
- **Visible default decided (2026-11-29):** `DD/MM/YYYY` (option A) — the usual Indian business style, matching GST
  invoices and vendor bills. Applied app-wide (G-029 closed).
- The backend renders documents, emails and e-invoices with this block only; a person's own format never leaves their
  screens. Relative labels ("3d ago", then `Dec 5` in Activity) stay short and are not part of the date format.

## React app (2026-11-25)
Files: `features/settings/regional/{RegionalSection.tsx,help.ts}`, `domain/regional.ts` (+ `regional.test.ts`),
`data/api/settings.ts` (the `regional` block, `updateRegional`), `data/queries/regional-terminology.ts`
(`useUpdateRegionalSettings`), registered in `features/settings/sections.ts`. Keyboard: Ctrl/Cmd+S, Esc (Settings ›
Regional & format in the shortcut catalogue). Tests: Vitest `domain/regional.test.ts`, `data/api/settings-workspace.test.ts`;
Playwright `e2e/settings-workspace-a.spec.ts` (defaults, save / discard / reload, the invoice-number year, help).
