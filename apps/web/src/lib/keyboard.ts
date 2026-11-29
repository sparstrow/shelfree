/** True when a key event comes from a text field, so single-key shortcuts must not fire. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  return /^(input|textarea|select)$/i.test(el.tagName) || el.isContentEditable
}

/** Anything layered over the page: a dialog, menu, listbox or popover. Page shortcuts stay quiet while one is open. */
export const OPEN_LAYER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="popover-content"]'

/** True while a dialog, menu, listbox or popover is open. */
export function isLayerOpen(): boolean {
  return typeof document !== 'undefined' && document.querySelector(OPEN_LAYER_SELECTOR) !== null
}

/** True for Shift + R and nothing else (no Ctrl / Cmd / Alt) — the template-wide *Add reminder* key. */
export function isAddReminderKey(e: KeyboardEvent): boolean {
  return e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'r'
}
