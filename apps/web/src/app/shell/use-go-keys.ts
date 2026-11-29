import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useSettings } from '@/data/queries/settings'
import { isModuleOn } from '@/domain/modules-capabilities'
import { isTypingTarget } from '@/lib/keyboard'

/** How long after `G` the second key still counts. */
const GO_WINDOW_MS = 1200
const OPEN_LAYER = '[role="dialog"], [role="alertdialog"], [role="menu"]'

/**
 * Global two-key navigation: `G` then `R` opens Reminders (when the module is on). Ignored while typing, with a
 * modifier held, or with a dialog / menu open. Catalogued in `app/shortcuts.ts` (Global).
 */
export function useGoKeys() {
  const router = useRouter()
  const modules = useSettings().data?.modules
  const remindersOn = isModuleOn(modules, 'reminders')

  useEffect(() => {
    let armedAt = 0
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      if (isTypingTarget(e.target) || document.querySelector(OPEN_LAYER)) return
      const key = e.key.toLowerCase()
      if (key === 'g') {
        armedAt = Date.now()
        return
      }
      const armed = armedAt > 0 && Date.now() - armedAt <= GO_WINDOW_MS
      armedAt = 0
      if (armed && key === 'r' && remindersOn) {
        // Capture phase + stop: a page's own plain `R` (e.g. Receive on Purchase orders) must not also fire.
        e.preventDefault()
        e.stopPropagation()
        void router.navigate({ to: '/reminders' })
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [router, remindersOn])
}
