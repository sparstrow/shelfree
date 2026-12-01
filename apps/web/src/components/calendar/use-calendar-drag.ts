import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type CalendarScale, slotOf, snapMinutes, stampAt } from '@/domain/calendar'
import type { CalendarEvent } from './CalendarView'

const DRAG_THRESHOLD_PX = 6

export interface CalendarDragState {
  event: CalendarEvent
  /** Fixed viewport top-left coordinates for the drag ghost. */
  x: number
  y: number
  width: number
  targetDate: string | null
  targetMinutes: number | null
  targetStamp: string | null
}

interface PendingDrag {
  event: CalendarEvent
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  width: number
  active: boolean
}

export interface UseCalendarDragOptions {
  scale: CalendarScale
  disabled?: boolean
  onMove?: (id: string, stamp: string) => void
}

function resolveDropTarget(
  event: CalendarEvent,
  scale: CalendarScale,
  clientX: number,
  clientY: number,
): { targetDate: string | null; targetMinutes: number | null; targetStamp: string | null } {
  if (typeof document.elementsFromPoint !== 'function') {
    return { targetDate: null, targetMinutes: null, targetStamp: null }
  }
  const elements = document.elementsFromPoint(clientX, clientY)
  if (scale === 'month') {
    const cell = elements.find((el) => el.hasAttribute('data-cal-date'))
    const date = cell?.getAttribute('data-cal-date') ?? null
    if (!date) return { targetDate: null, targetMinutes: null, targetStamp: null }
    const { minutes } = slotOf(event.start)
    return { targetDate: date, targetMinutes: minutes, targetStamp: stampAt(date, minutes) }
  }
  const col = elements.find((el) => el.hasAttribute('data-cal-week-date'))
  const date = col?.getAttribute('data-cal-week-date') ?? null
  if (!col || !date) return { targetDate: null, targetMinutes: null, targetStamp: null }
  const rect = col.getBoundingClientRect()
  if (rect.height <= 0) return { targetDate: null, targetMinutes: null, targetStamp: null }
  const relY = Math.max(0, Math.min(rect.height - 1, clientY - rect.top))
  const rawMinutes = (relY / rect.height) * 1440
  const snapped = Math.max(0, Math.min(23 * 60 + 45, snapMinutes(rawMinutes, 15)))
  return { targetDate: date, targetMinutes: snapped, targetStamp: stampAt(date, snapped) }
}

/**
 * Pointer drag-to-reschedule for calendar chips: 6 px threshold before lifting, live ghost following the pointer,
 * target day/slot hit-testing (month keeps time; week snaps to 15 minutes), Esc to cancel. Disabled on phone width.
 */
export function useCalendarDrag({ scale, disabled = false, onMove }: UseCalendarDragOptions) {
  const [dragState, setDragState] = useState<CalendarDragState | null>(null)
  const pendingRef = useRef<PendingDrag | null>(null)
  const dragStateRef = useRef<CalendarDragState | null>(null)
  const suppressClickRef = useRef(false)
  const onMoveRef = useRef(onMove)
  const scaleRef = useRef(scale)
  useLayoutEffect(() => {
    onMoveRef.current = onMove
    scaleRef.current = scale
  })

  const clearListenersRef = useRef<(() => void) | null>(null)

  const cleanup = useCallback(() => {
    clearListenersRef.current?.()
    clearListenersRef.current = null
    pendingRef.current = null
    dragStateRef.current = null
    setDragState(null)
  }, [])

  useEffect(() => cleanup, [cleanup])

  // Cancel any in-progress drag if drag becomes disabled (e.g. viewport shrinks to phone).
  useEffect(() => {
    if (disabled && (pendingRef.current || dragStateRef.current)) cleanup()
  }, [disabled, cleanup])

  const consumeSuppressedClick = useCallback(() => {
    if (!suppressClickRef.current) return false
    suppressClickRef.current = false
    return true
  }, [])

  const startPointerDrag = useCallback(
    (event: CalendarEvent, e: ReactPointerEvent<HTMLElement>) => {
      if (disabled || !onMoveRef.current || event.projected || event.draggable === false) return
      if (e.button !== 0) return
      cleanup()
      const rect = e.currentTarget.getBoundingClientRect()
      pendingRef.current = {
        event,
        startX: e.clientX,
        startY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        width: rect.width,
        active: false,
      }

      const onPointerMove = (ev: PointerEvent) => {
        const cur = pendingRef.current
        if (!cur) return
        if (!cur.active) {
          if (Math.hypot(ev.clientX - cur.startX, ev.clientY - cur.startY) < DRAG_THRESHOLD_PX) return
          cur.active = true
          suppressClickRef.current = true
        }
        const target = resolveDropTarget(cur.event, scaleRef.current, ev.clientX, ev.clientY)
        const next: CalendarDragState = {
          event: cur.event,
          x: ev.clientX - cur.offsetX,
          y: ev.clientY - cur.offsetY,
          width: cur.width,
          ...target,
        }
        dragStateRef.current = next
        setDragState(next)
      }

      const onPointerUp = () => {
        const cur = pendingRef.current
        const finalState = dragStateRef.current
        const moved = Boolean(cur?.active)
        cleanup()
        if (moved) {
          // Clear any leftover click suppression even if browser doesn't emit click on release over another cell.
          window.setTimeout(() => {
            suppressClickRef.current = false
          }, 0)
          if (finalState?.targetStamp && finalState.targetStamp !== finalState.event.start) {
            onMoveRef.current?.(finalState.event.id, finalState.targetStamp)
          }
        }
      }

      const onKeyDown = (ev: KeyboardEvent) => {
        if (ev.key !== 'Escape') return
        if (!pendingRef.current?.active) return
        ev.preventDefault()
        ev.stopPropagation()
        cleanup()
        window.setTimeout(() => {
          suppressClickRef.current = false
        }, 0)
      }

      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerup', onPointerUp)
      window.addEventListener('pointercancel', onPointerUp)
      window.addEventListener('keydown', onKeyDown, true)
      clearListenersRef.current = () => {
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerup', onPointerUp)
        window.removeEventListener('pointercancel', onPointerUp)
        window.removeEventListener('keydown', onKeyDown, true)
      }
    },
    [disabled, cleanup],
  )

  return { dragState, startPointerDrag, consumeSuppressedClick }
}
