import { useMemo } from 'react'
import { SettingsSection } from '@/components/settings/SettingsSection'
import type { SettingsGroup } from '@/components/settings/rows'
import { useSettings, useUpdateReminderSettings } from '@/data/queries/settings'
import {
  ASSIGN_OTHERS_LABELS,
  ASSIGN_OTHERS_OPTIONS,
  REMINDER_SETTINGS_DEFAULTS as D,
  SNOOZE_PRESET_LABELS,
  SNOOZE_PRESETS,
} from '@/domain/reminders'
import {
  type ReminderSettingsDraft,
  defaultTimeError,
  fromReminderDraft,
  snoozeKey,
  snoozePresetsError,
  toReminderDraft,
} from '@/domain/reminder-settings'
import { REMINDER_SETTINGS_HELP } from './help'

/**
 * Settings ▸ Workspace ▸ Reminders (`/settings/ws-reminders`) — a form section.
 * Quiet page: every group and row label is described in `REMINDER_SETTINGS_HELP`.
 */
export function RemindersSettingsSection({ readOnly = false }: { readOnly?: boolean } = {}) {
  const settings = useSettings()
  const update = useUpdateReminderSettings()
  const data = settings.data
  const saved = useMemo(() => (data?.reminders ? toReminderDraft(data.reminders) : undefined), [data])

  return (
    <SettingsSection<ReminderSettingsDraft>
      id="ws-reminders"
      title="Reminders"
      help={REMINDER_SETTINGS_HELP}
      saved={saved}
      isLoading={settings.isLoading}
      error={settings.error}
      onRetry={() => void settings.refetch()}
      onSave={(next) => update.mutateAsync(fromReminderDraft(next))}
      groups={GROUPS}
      readOnly={readOnly}
    />
  )
}

/** The "keep at least one" error sits on the first snooze row, so it always shows in the same place. */
const GROUPS: readonly SettingsGroup<ReminderSettingsDraft>[] = [
  {
    id: 'delivery',
    title: 'Delivery',
    rows: [
      {
        key: 'emailEnabled',
        label: 'Allow reminder emails',
        control: { type: 'switch' },
        default: D.emailEnabled,
      },
    ],
  },
  {
    id: 'defaults',
    title: 'Defaults',
    rows: [
      {
        key: 'defaultTime',
        label: 'Default time',
        control: { type: 'text', inputMode: 'numeric', placeholder: D.defaultTime, mono: true },
        default: D.defaultTime,
        validate: (v) => defaultTimeError(String(v)),
      },
    ],
  },
  {
    id: 'snooze',
    title: 'Snooze options',
    rows: SNOOZE_PRESETS.map((preset) => ({
      key: snoozeKey(preset),
      label: SNOOZE_PRESET_LABELS[preset],
      control: { type: 'switch' as const },
      default: true,
      validate: (_v, d) => (preset === SNOOZE_PRESETS[0] ? snoozePresetsError(d) : null),
    })),
  },
  {
    id: 'assigning',
    title: 'Assigning',
    rows: [
      {
        key: 'assignOthers',
        label: 'Who can assign reminders to others',
        control: {
          type: 'select',
          options: ASSIGN_OTHERS_OPTIONS.map((value) => ({ value, label: ASSIGN_OTHERS_LABELS[value] })),
        },
        default: D.assignOthers,
      },
    ],
  },
]
