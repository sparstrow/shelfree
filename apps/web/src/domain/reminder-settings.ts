/**
 * Workspace ▸ Reminders (Settings ▸ Workspace ▸ Reminders): pure draft mapping and validation.
 * No React, no storage; the backend enforces the same rules. Spec: docs/superpowers/specs/2026-11-28-reminders.md.
 */
import {
  type AssignOthers,
  type ReminderSettings,
  SNOOZE_PRESETS,
  type SnoozePreset,
} from './reminders'

export type SnoozeDraftKey = `snooze.${SnoozePreset}`

/** Flat form draft for Settings ▸ Workspace ▸ Reminders (`snooze.<preset>` switches). */
export type ReminderSettingsDraft = {
  emailEnabled: boolean
  defaultTime: string
  assignOthers: AssignOthers
} & { [K in SnoozeDraftKey]: boolean }

export const snoozeKey = (preset: SnoozePreset): SnoozeDraftKey => `snooze.${preset}`

export const TIME_ERROR = 'Use a 24-hour time, like 09:00.'
export const SNOOZE_MIN_ERROR = 'Keep at least one snooze option.'

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

/** Whether `s` is a valid 24-hour `HH:MM` time (`00:00`–`23:59`). */
export const isValidTime = (s: string): boolean => TIME_RE.test(s.trim())

/** Blocking error for a required 24-hour `HH:MM` time, or null when valid. */
export const defaultTimeError = (s: string): string | null => (isValidTime(s) ? null : TIME_ERROR)

/** Blocking error for an optional 24-hour `HH:MM` time (empty = workspace default), or null when valid. */
export const optionalTimeError = (s: string): string | null => (!s.trim() || isValidTime(s) ? null : TIME_ERROR)

/** Flatten stored `settings.reminders` into the form draft (`snooze.<preset>` booleans). */
export function toReminderDraft(cfg: ReminderSettings): ReminderSettingsDraft {
  const on = new Set<SnoozePreset>(cfg.snoozePresets)
  const snooze = Object.fromEntries(
    SNOOZE_PRESETS.map((preset) => [snoozeKey(preset), on.has(preset)]),
  ) as Record<SnoozeDraftKey, boolean>
  return {
    emailEnabled: cfg.emailEnabled,
    defaultTime: cfg.defaultTime,
    assignOthers: cfg.assignOthers,
    ...snooze,
  }
}

/** Rebuild `settings.reminders` from the form draft, preserving `SNOOZE_PRESETS` order. */
export function fromReminderDraft(draft: ReminderSettingsDraft): ReminderSettings {
  return {
    emailEnabled: draft.emailEnabled,
    defaultTime: draft.defaultTime.trim(),
    snoozePresets: SNOOZE_PRESETS.filter((preset) => draft[snoozeKey(preset)]),
    assignOthers: draft.assignOthers,
  }
}

/** How many snooze presets are switched on in the draft. */
export function enabledSnoozeCount(draft: ReminderSettingsDraft): number {
  return SNOOZE_PRESETS.filter((preset) => draft[snoozeKey(preset)]).length
}

/** Whether at least one snooze preset is switched on. */
export const hasEnabledSnooze = (draft: ReminderSettingsDraft): boolean => enabledSnoozeCount(draft) > 0

/** Blocking / live error when no snooze preset is on, or null. */
export const snoozePresetsError = (draft: ReminderSettingsDraft): string | null =>
  hasEnabledSnooze(draft) ? null : SNOOZE_MIN_ERROR

/**
 * Full validation for the Workspace ▸ Reminders draft. Attaches the snooze error to `lastOffPreset`
 * (defaults to the last preset in `SNOOZE_PRESETS`).
 */
export function validateReminderSettings(
  draft: ReminderSettingsDraft,
  lastOffPreset: SnoozePreset = SNOOZE_PRESETS[SNOOZE_PRESETS.length - 1],
): Record<string, string> {
  const errors: Record<string, string> = {}
  const timeErr = defaultTimeError(draft.defaultTime)
  if (timeErr) errors.defaultTime = timeErr
  if (!hasEnabledSnooze(draft)) errors[snoozeKey(lastOffPreset)] = SNOOZE_MIN_ERROR
  return errors
}
