import { useEffect, useLayoutEffect, useRef } from 'react'
import { type CalendarScale, addDays, shiftPeriod, slotOf, stampAt } from '@/domain/calendar'
import { OPEN_LAYER_SELECTOR, isTypingTarget } from '@/lib/keyboard'
import type { CalendarEvent } from './CalendarView'

export interface UseCalendarKeysOptions {
  scale: CalendarScale
  anchor: string
  today: string
  focusedEvent: CalendarEvent | undefined
  onScaleChange: (scale: CalendarScale) => void
  onAnchorChange: (anchor: string) => void
  onMove?: (id: string, stamp: string) => void
}

/**
 * Page-level calendar shortcuts (`PageUp` / `PageDown`, `T`, `M`, `W`, and `Alt + ←/→/↑/↓` on the focused chip).
 * Guarded by typing-target and open-layer checks so inputs, menus, popovers and dialogs keep the keyboard.
 */
export function useCalendarKeys(options: UseCalendarKeysOptions): void {
  const latest = useRef(options)
  useLayoutEffect(() => {
    latest.current = options
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || document.querySelector(OPEN_LAYER_SELECTOR)) return
      const { scale, anchor, today, focusedEvent, onScaleChange, onAnchorChange, onMove } = latest.current

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          if (!focusedEvent) return
          e.preventDefault()
          if (!onMove || focusedEvent.projected || focusedEvent.draggable === false) return
          const { date, minutes } = slotOf(focusedEvent.start)
          const nextDate = addDays(date, e.key === 'ArrowRight' ? 1 : -1)
          onMove(focusedEvent.id, stampAt(nextDate, minutes))
          return
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          if (scale !== 'week' || !focusedEvent) return
          e.preventDefault()
          if (!onMove || focusedEvent.projected || focusedEvent.draggable === false) return
          const { date, minutes } = slotOf(focusedEvent.start)
          const nextMin = minutes + (e.key === 'ArrowDown' ? 15 : -15)
          if (nextMin >= 0 && nextMin < 1440) {
            onMove(focusedEvent.id, stampAt(date, nextMin))
          }
          return
        }
        return
      }

      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return

      if (e.key === 'PageUp') {
        e.preventDefault()
        onAnchorChange(shiftPeriod(anchor, scale, -1))
      } else if (e.key === 'PageDown') {
        e.preventDefault()
        onAnchorChange(shiftPeriod(anchor, scale, 1))
      } else {
        const lower = e.key.toLowerCase()
        if (lower === 't') {
          e.preventDefault()
          onAnchorChange(today)
        } else if (lower === 'm') {
          e.preventDefault()
          onScaleChange('month')
        } else if (lower === 'w') {
          e.preventDefault()
          onScaleChange('week')
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
