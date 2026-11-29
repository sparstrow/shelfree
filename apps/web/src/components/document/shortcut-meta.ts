import type { ShortcutEntry } from '@/lib/shortcuts'

/** What the line table inside a document does with the keyboard. Keep in step with `LineGrid.tsx`. */
export const LINE_GRID_SHORTCUTS: readonly ShortcutEntry[] = [
  { combo: '↑ / ↓', desc: 'In a line’s input: move to the same input on the line above or below.' },
  { combo: 'Esc', desc: 'Close the line menu first, then the add-line row.' },
  { combo: 'Right-click a line', desc: 'Line menu — duplicate, insert above or below, remove.' },
]

/** Documents that pass the `reminders` option (purchase orders, receipts, BOMs, assembly orders). */
export const DOCUMENT_REMINDER_SHORTCUTS: readonly ShortcutEntry[] = [
  { combo: 'Shift + R', desc: 'Add a reminder for this document — saved documents only. The Reminders card is the last card on the page.' },
]
