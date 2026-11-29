import { useEffect } from 'react'
import { isAddReminderKey, isLayerOpen, isTypingTarget } from '@/lib/keyboard'
import { useLatest } from '@/lib/use-latest-callback'

/**
 * `Shift + R` → `run()`, for a page whose record is known (a record page, a document). Quiet while typing in a
 * field or while any dialog / menu / popover is open. `enabled` switches it off (editing, module off, unsaved).
 * A list uses its own handler, because it acts on whichever row is active.
 */
export function useAddReminderKey(run: () => void, enabled: boolean) {
  const latest = useLatest(run)
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (!isAddReminderKey(e) || isTypingTarget(e.target) || isLayerOpen()) return
      e.preventDefault()
      latest.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled, latest])
}
