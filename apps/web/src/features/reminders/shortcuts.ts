import type { ShortcutMeta } from '@/lib/shortcuts'

/**
 * Reminders page keys — read by the page's key handlers and, later, by the Keyboard shortcuts page
 * (`app/shortcuts.ts`). N works anywhere on the page; the others act on the active row.
 */
export const REMINDER_NEW_SHORTCUT: ShortcutMeta = {
  key: 'n',
  shift: false,
  description: 'New reminder',
}

export const REMINDER_EDIT_SHORTCUT: ShortcutMeta = {
  key: 'e',
  shift: false,
  description: 'Edit the active reminder',
}

export const REMINDER_DONE_SHORTCUT: ShortcutMeta = {
  key: 'd',
  shift: false,
  description: 'Mark the active reminder done (a repeating one creates the next)',
}

export const REMINDER_SNOOZE_SHORTCUT: ShortcutMeta = {
  key: 'z',
  shift: false,
  description: 'Snooze the active reminder (presets or a date and time)',
}

export const REMINDER_OPEN_SHORTCUT: ShortcutMeta = {
  key: 'o',
  shift: false,
  description: 'Open the record the active reminder is about',
}

export const REMINDER_LAYOUT_SHORTCUT: ShortcutMeta = {
  key: 'l',
  shift: false,
  description: 'Switch between list and calendar',
}
