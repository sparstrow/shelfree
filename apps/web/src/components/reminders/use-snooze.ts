import { useState } from 'react'
import { useMe } from '@/data/queries/session'
import { useReminderSettings } from '@/data/queries/settings'
import { resolveDefaultTime } from '@/domain/reminders'
import { type SnoozeOption, snoozeOptions } from './format'
import { workspaceNow } from '@/lib/workspace-clock'

/** The snooze presets in force (workspace list) and the time Tomorrow / Next Monday land on (mine, else the workspace's). */
export function useSnoozeDefaults() {
  const settings = useReminderSettings()
  const me = useMe().data
  return {
    presets: settings.snoozePresets,
    defaultTime: resolveDefaultTime(me?.reminderDefaultTime, settings.defaultTime),
  }
}

/**
 * The snooze menu's rows as of the moment the component using this mounted (menus mount their rows when they
 * open), so each preset's hint is the exact time it will mean.
 */
export function useSnoozeOptions(): SnoozeOption[] {
  const { presets, defaultTime } = useSnoozeDefaults()
  const [now] = useState(() => workspaceNow())
  return snoozeOptions(presets, now, defaultTime)
}
