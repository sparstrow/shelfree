import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type RemindersConfig, type Settings, settingsApi } from '@/data/api/settings'
import { REMINDER_SETTINGS_DEFAULTS, type ReminderSettings } from '@/domain/reminders'

const KEY = ['settings'] as const

/** Workspace configuration (Settings). */
export function useSettings() {
  return useQuery({ queryKey: KEY, queryFn: settingsApi.get, staleTime: Infinity })
}

export function useUpdateSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: settingsApi.update,
    onSuccess: (data) => client.setQueryData(KEY, data),
  })
}

/** Save the `tax` block only, on top of the latest stored settings (never a stale copy of the others). */
export function useUpdateTaxSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (next: Settings['tax']) => settingsApi.updateTax(next),
    onSuccess: (data) => client.setQueryData(KEY, data),
  })
}

/** Workspace ▸ Reminders in force (the defaults until the workspace settings load). */
export function useReminderSettings(): ReminderSettings {
  return useSettings().data?.reminders ?? REMINDER_SETTINGS_DEFAULTS
}

/** Save the `reminders` block only, on top of the latest stored settings. */
export function useUpdateReminderSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (next: RemindersConfig) => settingsApi.updateReminders(next),
    onSuccess: (data) => client.setQueryData(KEY, data),
  })
}

/** Query options for the workspace settings — usable in route `beforeLoad` (`context.queryClient`). */
export const settingsQueryOptions = { queryKey: KEY, queryFn: settingsApi.get, staleTime: Infinity } as const
