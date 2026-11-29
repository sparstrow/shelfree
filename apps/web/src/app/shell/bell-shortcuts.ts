import type { ShortcutEntry } from '@/lib/shortcuts'

/**
 * Keyboard shortcuts owned by the top-bar bell inbox and reminder toasts,
 * for the Keyboard shortcuts page. Keep in step with `BellInbox.tsx` and
 * `reminder-toast.tsx`.
 */
export const BELL_SHORTCUTS: readonly ShortcutEntry[] = [
  { combo: 'Alt + B', desc: 'Open or close the reminders bell inbox from anywhere.' },
  { combo: '↑ / ↓ (in bell)', desc: 'Move the active reminder row.' },
  { combo: 'Enter (in bell)', desc: 'Open the linked record of the active reminder.' },
  { combo: 'D (in bell)', desc: 'Mark the active reminder done.' },
  { combo: 'Z (in bell)', desc: 'Open the snooze menu for the active reminder.' },
  { combo: 'Esc (in bell)', desc: 'Close the snooze menu first, then close the bell and return focus to the bell button.' },
]
