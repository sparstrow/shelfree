import { useMemo } from 'react'
import { SettingsSection } from '@/components/settings/SettingsSection'
import type { SettingsGroup } from '@/components/settings/rows'
import type { Me } from '@/data/api/session'
import { useReminderSettings, useSettings } from '@/data/queries/settings'
import { REMINDER_DELIVERIES } from '@/data/schemas'
import { NOTIFY_CHANNEL_OPTIONS } from '@/domain/personal-preferences'
import { QUIET_HOURS_DEFAULTS, quietHoursError } from '@/domain/quiet-hours'
import { optionalTimeError } from '@/domain/reminder-settings'
import { REMINDER_DELIVERY_LABELS } from '@/domain/reminders'
import { NOTIFICATIONS_HELP } from './help'
import { useMeBlock } from './use-me-block'

const KEYS = [
  'notifyLowStock',
  'notifyPO',
  'notifyMentions',
  'notifyDigest',
  'notifyChannel',
  'reminderDelivery',
  'reminderToasts',
  'reminderDefaultTime',
  'quietHoursOn',
  'quietStart',
  'quietEnd',
  'remindersLayout',
  'remindersScale',
] as const

type Block = Pick<Me, (typeof KEYS)[number]>
type Draft = Omit<Block, 'reminderDefaultTime'> & { reminderDefaultTime: string }

const REMINDER_DELIVERY_OPTIONS = REMINDER_DELIVERIES.map((value) => ({
  value,
  label: REMINDER_DELIVERY_LABELS[value],
}))

/**
 * Settings ▸ Personal ▸ Notifications (`/settings/me-notifications`). Stored per user; alert flags await the
 * backend notifier, while the Reminders group drives in-app reminders immediately.
 */
export function NotificationsSection() {
  const block = useMeBlock(KEYS)
  const settings = useSettings()
  const reminderSettings = useReminderSettings()

  const saved = useMemo<Draft | undefined>(
    () => (block.saved ? { ...block.saved, reminderDefaultTime: block.saved.reminderDefaultTime ?? '' } : undefined),
    [block.saved],
  )

  const groups = useMemo<readonly SettingsGroup<Draft>[]>(
    () => [
      {
        id: 'alerts',
        title: 'Alerts',
        rows: [
          { key: 'notifyLowStock', label: 'Low-stock alerts', control: { type: 'switch' }, default: true },
          { key: 'notifyPO', label: 'Purchase order updates', control: { type: 'switch' }, default: true },
          { key: 'notifyMentions', label: 'Mentions', control: { type: 'switch' }, default: true },
          { key: 'notifyDigest', label: 'Weekly digest', control: { type: 'switch' }, default: false },
        ],
      },
      {
        id: 'delivery',
        title: 'Delivery',
        rows: [
          {
            key: 'notifyChannel',
            label: 'Delivery channel',
            control: { type: 'select', options: NOTIFY_CHANNEL_OPTIONS.map((value) => ({ value, label: value })) },
            default: 'In-app + email',
          },
        ],
      },
      {
        id: 'reminders',
        title: 'Reminders',
        rows: [
          {
            key: 'reminderDelivery',
            label: 'Reminder delivery',
            control: reminderSettings.emailEnabled
              ? { type: 'select', options: REMINDER_DELIVERY_OPTIONS }
              : { type: 'readonly', format: () => REMINDER_DELIVERY_LABELS['in-app'] },
            default: 'in-app',
            defaultText: REMINDER_DELIVERY_LABELS['in-app'],
          },
          {
            key: 'reminderToasts',
            label: 'Reminder pop-ups',
            control: { type: 'switch' },
            default: true,
          },
          {
            key: 'reminderDefaultTime',
            label: 'Default reminder time',
            control: {
              type: 'text',
              inputMode: 'numeric',
              mono: true,
              placeholder: reminderSettings.defaultTime,
            },
            default: '',
            defaultText: `Workspace default (${reminderSettings.defaultTime})`,
            validate: (v) => optionalTimeError(String(v)),
          },
          // Quiet hours: personal and off by default; the window rows appear only while it is on.
          { key: 'quietHoursOn', label: 'Quiet hours', help: 'quietHours', control: { type: 'switch' }, default: false },
          {
            key: 'quietStart',
            label: 'Quiet hours start',
            control: { type: 'text', inputMode: 'numeric', mono: true, placeholder: QUIET_HOURS_DEFAULTS.start },
            default: QUIET_HOURS_DEFAULTS.start,
            hidden: (d) => !d.quietHoursOn,
            // Format only here; "must be different" shows once, on the end row.
            validate: (v, d) =>
              d.quietHoursOn ? (String(v).trim() ? optionalTimeError(String(v)) : 'Enter a start and end time.') : null,
          },
          {
            key: 'quietEnd',
            label: 'Quiet hours end',
            control: { type: 'text', inputMode: 'numeric', mono: true, placeholder: QUIET_HOURS_DEFAULTS.end },
            default: QUIET_HOURS_DEFAULTS.end,
            hidden: (d) => !d.quietHoursOn,
            validate: (v, d) => {
              if (!d.quietHoursOn) return null
              const end = String(v).trim()
              if (!end) return 'Enter a start and end time.'
              return optionalTimeError(end) ?? (end === d.quietStart.trim() ? quietHoursError({ start: end, end }) : null)
            },
          },
          {
            key: 'remindersLayout',
            label: 'Reminders opens in',
            control: {
              type: 'select',
              options: [
                { value: 'list', label: 'List' },
                { value: 'calendar', label: 'Calendar' },
              ],
            },
            default: 'list',
          },
          {
            key: 'remindersScale',
            label: 'Calendar shows',
            control: {
              type: 'select',
              options: [
                { value: 'month', label: 'Month' },
                { value: 'week', label: 'Week' },
              ],
            },
            default: 'month',
          },
        ],
      },
    ],
    [reminderSettings.emailEnabled, reminderSettings.defaultTime],
  )

  return (
    <SettingsSection<Draft>
      id="me-notifications"
      title="Notifications"
      help={NOTIFICATIONS_HELP}
      saved={saved}
      isLoading={block.isLoading || settings.isLoading}
      error={block.error ?? settings.error}
      onRetry={() => {
        block.onRetry()
        void settings.refetch()
      }}
      onSave={(next) =>
        block.onSave({
          ...next,
          reminderDefaultTime: next.reminderDefaultTime.trim() || null,
        })
      }
      groups={groups}
    />
  )
}
