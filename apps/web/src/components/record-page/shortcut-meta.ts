import type { ShortcutEntry } from '@/lib/shortcuts'

/** What every `RecordPage` (Vendor, Customer…) does with the keyboard. Keep in step with `RecordPage.tsx`. */
export const RECORD_PAGE_SHORTCUTS: readonly ShortcutEntry[] = [
  { combo: '[ / ]', desc: 'Move to the previous / next tab on the profile.' },
  { combo: '1…9, 0', desc: 'Jump straight to a tab — 1 is the first tab, 0 the tenth.' },
  { combo: 'E', desc: 'Edit the record inline on this page — the same rows, their controls swapped in place.' },
  { combo: 'Ctrl/Cmd + S', desc: 'Save the edit in progress.' },
  { combo: 'Esc', desc: 'Cancel an in-progress edit; otherwise go back to the list with the row still selected.' },
]

/** Record pages that pass the `reminders` option (Vendor, Customer, Item): the extra tab and its key. */
export const RECORD_REMINDER_SHORTCUTS: readonly ShortcutEntry[] = [
  { combo: 'Shift + R', desc: 'Add a reminder for this record (not while editing). Reminders also has its own tab, with the open count.' },
]
