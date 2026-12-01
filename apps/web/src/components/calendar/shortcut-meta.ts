import type { ShortcutEntry } from '@/lib/shortcuts'

/**
 * Keyboard & mouse shortcuts owned by the Calendar template (`CalendarView`),
 * for Settings ▸ Keyboard shortcuts (`app/shortcuts.ts`). Keep in step with `use-calendar-keys.ts` and `use-calendar-drag.ts`.
 */
export const CALENDAR_SHORTCUTS: readonly ShortcutEntry[] = [
  { combo: '← / → / ↑ / ↓', desc: 'Move the focused day (month) or day and slot (week).' },
  { combo: 'PageUp / PageDown', desc: 'Previous / next month or week.' },
  { combo: 'T', desc: 'Jump to today.' },
  { combo: 'M / W', desc: 'Switch to Month / Week scale.' },
  { combo: 'Enter', desc: 'On a day or slot: new item there. On a chip: open its popover.' },
  { combo: 'Alt + ← / Alt + →', desc: 'Move the focused chip back or forward one day.' },
  { combo: 'Alt + ↑ / Alt + ↓', desc: 'Move the focused chip 15 minutes earlier or later (week view).' },
  { combo: 'Drag a chip', desc: 'Reschedule to another day or 15-minute slot (Esc cancels).' },
  { combo: 'Right-click a chip / a day', desc: 'Chip actions or create a new item on that day.' },
]
