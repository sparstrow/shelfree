/**
 * Display formatting — the one place screens turn numbers, money and dates into text.
 *
 * What it prints follows Settings: the workspace's Regional & format block (currency, number and date format) and
 * the signed-in person's own date / number choice from Personal ▸ Language & region (workspace default, "Match my
 * device", or a format of their own), resolved by `resolveRegional`. The data layer keeps it in step
 * (`settingsApi` → `setWorkspaceRegional`, `sessionApi` → `setPersonalFormats`), and `AppShell` draws the page again
 * when the saved settings change. Currency and time zone are always the workspace's.
 *
 * Documents that leave the company (PO / invoice PDFs, emails) must use `workspaceFormat()` — never a person's choice.
 */
import {
  type DeviceFormats,
  type PersonalRegional,
  deviceFormatsFrom,
  resolveRegional,
} from '@/domain/personal-preferences'
import {
  REGIONAL_DEFAULTS,
  type RegionalSettings,
  formatDateAs,
  formatMoneyAs,
  formatNumberAs,
} from '@/domain/regional'
import { workspaceNow } from './workspace-clock'

const EM_DASH = '—'

let workspace: RegionalSettings = REGIONAL_DEFAULTS
let personal: Partial<PersonalRegional> = {}
let active: RegionalSettings = REGIONAL_DEFAULTS

let device: DeviceFormats | null = null
/** The device's own date and number format, read once from its locale. */
export function deviceFormats(): DeviceFormats {
  if (device) return device
  try {
    const sample = new Date(2026, 11, 5)
    const date = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(sample)
    const number = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(1234567.89)
    device = deviceFormatsFrom(date, number)
  } catch {
    device = {}
  }
  return device
}

function recompute(): void {
  active = resolveRegional(workspace, personal, deviceFormats())
}

/** Called by the data layer when the workspace's Regional & format block loads or changes. */
export function setWorkspaceRegional(next: RegionalSettings | null | undefined): void {
  if (!next) return
  workspace = next
  recompute()
}

/** Called by the data layer when the signed-in person's date / number choice loads or changes. */
export function setPersonalFormats(next: Partial<PersonalRegional> | null | undefined): void {
  personal = { dateFmt: next?.dateFmt ?? '', numFmt: next?.numFmt ?? '' }
  recompute()
}

/** What this person's screens print right now. */
export const displayFormat = (): RegionalSettings => active
/** The company's own format, for anything sent outside (documents, emails). */
export const workspaceFormat = (): RegionalSettings => workspace

/** `₹1,23,456.00` in the workspace currency and the person's number format. */
export function money(n: number | null | undefined): string {
  return formatMoneyAs(n || 0, active.currency, active.numFmt)
}

/** `1,23,456` in the person's number format; a fraction keeps up to 3 places (`2.5`), like `toLocaleString`. */
export function int(n: number | null | undefined): string {
  const r = Math.round((n || 0) * 1000) / 1000
  const places = Number.isInteger(r) ? 0 : (String(r).split('.')[1]?.length ?? 0)
  return formatNumberAs(r, active.numFmt, Math.min(places, 3))
}

export function pct(x: number): string {
  return Math.round(x * 100) + '%'
}

/** `05/12/2026` (or the person's date format); em dash for empty or invalid input. */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return EM_DASH
  return formatDateAs(String(iso), active.dateFmt) || EM_DASH
}

/** Today in the workspace time zone (Settings ▸ Regional & format), as YYYY-MM-DD. */
export function todayLocal(): string {
  return workspaceNow().slice(0, 10)
}

/** Today as YYYY-MM-DD (UTC, matching the prototype's comparisons). */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export { EM_DASH }
