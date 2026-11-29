import { REGIONAL_DEFAULTS } from '@/domain/regional'
import { type Stamp, toZoneStamp } from '@/domain/reminders'

/**
 * The workspace clock: "now" as a wall-clock stamp in the workspace time zone (Settings ▸ Regional & format).
 * Reminder due, snooze and fired times are wall-clock in that zone, so every "now" they are compared with comes
 * from here — never from the browser's own zone. `AppShell` keeps the zone in step with the saved setting.
 * Backend: store instants in UTC and render them in the workspace zone; this is the frontend's stand-in.
 */
let zone: string = REGIONAL_DEFAULTS.timezone

/** Called when the workspace time zone loads or changes. */
export function setWorkspaceZone(next: string | null | undefined): void {
  if (next) zone = next
}

export const workspaceZone = (): string => zone

/** Now, in the workspace zone: `YYYY-MM-DDTHH:mm:ss`. */
export const workspaceNow = (d: Date = new Date()): Stamp => toZoneStamp(d, zone)
