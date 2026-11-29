import type { HelpMap } from '@/components/help/types'

/**
 * Quiet help for the reminder dialog, the record panel and the page: names only on screen, the explanation
 * on hover / ⓘ (see `components/help/HelpTarget`). Pure data.
 */
export const REMINDER_HELP: HelpMap = {
  panel: {
    title: 'Reminders',
    body: 'Dated follow-ups tied to this record. Everyone who can see the record sees that a reminder exists; only the person who set it and the person it is for see the notes.',
  },
  record: {
    title: 'Record',
    body: 'The order, receipt, vendor, item or other record this reminder is about. Pick the kind first, then search it by number or name.',
  },
  date: {
    title: 'Date',
    body: 'The day the reminder is due. A date in the past is allowed — the reminder then fires straight away.',
  },
  time: {
    title: 'Time',
    body: 'The time of day it is due. New reminders start at your default time (Settings ▸ Personal ▸ Notifications), or the workspace default.',
  },
  notes: {
    title: 'Notes',
    body: 'What to do or ask, up to 1000 characters. Only you and the person it is assigned to can read this; everyone else sees “Private note”.',
    note: 'Notes may hold names and phone numbers. They never appear in page addresses.',
  },
  assignee: {
    title: 'Assignee',
    body: 'Who the reminder fires for. It appears in their bell and toasts, not yours — unless it is assigned to you.',
  },
  delivery: {
    title: 'Delivery',
    body: 'How the reminder reaches the assignee when it is due.',
    options: [
      { value: 'in-app', label: 'In-app', desc: 'A toast and the bell inbox inside Shelfree.' },
      { value: 'email', label: 'Email', desc: 'An email only. Emails are sent by the backend; nothing is sent from this prototype yet.' },
      { value: 'both', label: 'In-app + email', desc: 'Both of the above.' },
    ],
    note: 'Email options appear only while reminder emails are allowed in Settings ▸ Workspace ▸ Reminders.',
  },
  repeat: {
    title: 'Repeat',
    body: 'When you mark a repeating reminder done, the next one is created automatically.',
    options: [
      { value: 'never', label: 'Never', desc: 'A one-off reminder.' },
      { value: 'daily', label: 'Daily', desc: 'The next day, same time.' },
      { value: 'weekly', label: 'Weekly', desc: 'The same weekday next week.' },
      { value: 'monthly', label: 'Monthly', desc: 'The same day next month (the last day of a shorter month).' },
      { value: 'yearly', label: 'Yearly', desc: 'The same date next year.' },
    ],
  },
  repeatUntil: {
    title: 'Repeat until',
    body: 'The last date a repeating reminder may fall on. Leave empty to repeat without an end. Only used while Repeat is not Never.',
  },
}
