import { useEffect, useState } from 'react'
import { toLocalStamp } from '@/domain/reminders'

/**
 * The current wall-clock stamp, refreshed every `intervalMs` (default 30 s) and when the tab becomes visible
 * again — so "Overdue" appears on its own while a page stays open.
 */
export function useNowStamp(intervalMs = 30_000): string {
  const [now, setNow] = useState(() => toLocalStamp(new Date()))
  useEffect(() => {
    const tick = () => setNow(toLocalStamp(new Date()))
    const id = window.setInterval(tick, intervalMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [intervalMs])
  return now
}
