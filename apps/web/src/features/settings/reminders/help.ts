import type { HelpMap } from '@/components/help/types'
import { ASSIGN_OTHERS_LABELS, SNOOZE_PRESET_LABELS } from '@/domain/reminders'

/**
 * Settings ▸ Workspace ▸ Reminders — quiet-help map.
 * Keys: `page`, group ids (`delivery`, `defaults`, `snooze`, `assigning`), and each row key.
 */
export const REMINDER_SETTINGS_HELP: HelpMap = {
  page: {
    title: 'Reminders',
    body: 'Workspace-wide defaults and rules for record follow-up reminders. Each person can choose their own delivery preference, pop-ups and default time in Personal ▸ Notifications.',
  },
  delivery: {
    title: 'Delivery',
    body: 'Controls whether reminders across the workspace may send email in addition to in-app notifications.',
  },
  emailEnabled: {
    title: 'Allow reminder emails',
    body: 'When off, people can only get in-app reminders; existing email reminders are delivered in-app.',
  },
  defaults: {
    title: 'Defaults',
    body: 'Starting values used when creating new reminders and calculating day-based snoozes.',
  },
  defaultTime: {
    title: 'Default time',
    body: 'The 24-hour time (HH:MM) pre-filled on new reminders and used by Tomorrow and Next Monday snoozes unless a person sets their own default time.',
  },
  snooze: {
    title: 'Snooze options',
    body: 'Which choices appear in the snooze menu across the app. Keep at least one option switched on.',
  },
  'snooze.15m': {
    title: SNOOZE_PRESET_LABELS['15m'],
    body: 'Snooze a reminder for 15 minutes from now.',
  },
  'snooze.1h': {
    title: SNOOZE_PRESET_LABELS['1h'],
    body: 'Snooze a reminder for 1 hour from now.',
  },
  'snooze.tomorrow': {
    title: SNOOZE_PRESET_LABELS.tomorrow,
    body: 'Snooze a reminder until tomorrow at the default reminder time.',
  },
  'snooze.nextMonday': {
    title: SNOOZE_PRESET_LABELS.nextMonday,
    body: 'Snooze a reminder until the coming Monday at the default reminder time (from a Monday, the following week).',
  },
  'snooze.pick': {
    title: SNOOZE_PRESET_LABELS.pick,
    body: 'Let people pick any future date and time when snoozing a reminder.',
  },
  assigning: {
    title: 'Assigning',
    body: 'Who can assign reminders to teammates. Everyone can always set reminders for themselves.',
  },
  assignOthers: {
    title: 'Who can assign reminders to others',
    body: 'Decides who can pick another team member as the assignee on a reminder.',
    options: [
      {
        value: 'everyone',
        label: ASSIGN_OTHERS_LABELS.everyone,
        desc: 'Any team member can assign a reminder to someone else.',
      },
      {
        value: 'managers',
        label: ASSIGN_OTHERS_LABELS.managers,
        desc: 'Only managers and admins can assign reminders to other people.',
      },
    ],
  },
}
