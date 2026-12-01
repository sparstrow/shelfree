/**
 * THE CALENDAR TEMPLATE.
 *
 * Shared month / week calendar surface (Reminders is its first consumer; production schedules, deliveries and
 * sales follow-ups can reuse it).
 *
 * - **What a page gives:** `events` (adapted to `CalendarEvent`), `scale` (`'month' | 'week'`), `anchor` (`YYYY-MM-DD`),
 *   workspace `weekStart`, `now` stamp, optional `scrollToMinutes`, loading / error / empty copy, and the callbacks
 *   `onScaleChange`, `onAnchorChange`, `onCreate(stamp)`, `renderPopover` / `onOpen`, `renderMenu`, `onMove`, and
 *   `focusedId` / `onFocusChange` (so page shortcuts like `E D Z O` can act on the focused chip).
 * - **What the template owns:** header (`‹ Today ›`, formatted period title, `Month | Week` switch), period-change
 *   slide motion (12 px, 150 ms, reduced-motion safe), desktop Month and Week grids, `< 768 px` phone layout
 *   (month status dots + selected-day agenda; 7-day week agenda), roving focus & keyboard navigation, pointer
 *   drag-to-reschedule (off on phone), chip / overflow popovers & context menus, empty line, loading skeleton, and
 *   error + Retry.
 */
import { ChevronLeft, ChevronRight, CircleAlert, RefreshCw } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { type CalendarScale, periodRange, shiftPeriod, slotOf, stampAt, weekDays } from '@/domain/calendar'
import type { CalendarTone } from '@/domain/reminders'
import { fmtDate } from '@/lib/format'
import { useMedia } from '@/lib/use-media'
import { cn } from '@/lib/utils'
import { CalendarDragGhost } from './CalendarChip'
import { MonthGrid } from './MonthGrid'
import { WeekGrid } from './WeekGrid'
import { formatMonthTitle, stampDateSafe } from './calendar-utils'
import { useCalendarDrag } from './use-calendar-drag'
import { useCalendarKeys } from './use-calendar-keys'

export interface CalendarEvent {
  id: string
  start: string
  title: string
  code?: string
  tone: CalendarTone
  muted?: boolean
  projected?: boolean
  draggable?: boolean
  ariaLabel: string
}

export interface CalendarViewProps {
  events: readonly CalendarEvent[]
  scale: CalendarScale
  anchor: string
  weekStart: string
  now: string
  scrollToMinutes?: number
  isLoading?: boolean
  error?: unknown
  onRetry?: () => void
  emptyText?: string
  /** Singular noun used in context menus & empty copy (default `'item'`). */
  noun?: string
  onScaleChange: (scale: CalendarScale) => void
  onAnchorChange: (anchor: string) => void
  onCreate: (stamp: string) => void
  onOpen?: (id: string) => void
  renderPopover?: (id: string, close: () => void) => ReactNode
  renderMenu?: (id: string) => ReactNode
  onMove?: (id: string, stamp: string) => void
  focusedId?: string | null
  onFocusChange?: (id: string | null) => void
  /** Called whenever the focused day/slot changes so page-level `N` can pre-fill `initialDue`. */
  onFocusedStampChange?: (stamp: string) => void
}

const navButtonClass =
  'hover-lift inline-flex h-7 items-center justify-center rounded-md border border-border bg-card px-2 text-[12px] font-medium text-foreground hover:bg-tint-12 focus-visible:outline-2 focus-visible:outline-ring'

const switchTabClass = (on: boolean) =>
  cn(
    'inline-flex h-[26px] flex-none items-center rounded-[7px] border-0 px-3 text-xs font-semibold whitespace-nowrap transition-[background-color,color,box-shadow] duration-[140ms]',
    on
      ? 'bg-card text-foreground shadow-base'
      : 'bg-transparent text-muted-foreground hover:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] hover:text-foreground',
  )

function CalendarSkeleton({ scale, isPhone }: { scale: CalendarScale; isPhone: boolean }) {
  if (isPhone) {
    return (
      <div role="status" aria-label="Loading calendar" className="flex flex-1 flex-col gap-3 p-3">
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 35 }, (_, i) => (
            <Skeleton key={i} className="h-9 rounded-md" />
          ))}
        </div>
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    )
  }

  if (scale === 'week') {
    return (
      <div role="status" aria-label="Loading calendar" className="flex flex-1 flex-col gap-2 p-4">
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] gap-2">
          <div />
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={i} className="h-6 rounded-md" />
          ))}
        </div>
        <div className="grid flex-1 grid-cols-[56px_repeat(7,minmax(0,1fr))] gap-2 pt-2">
          {Array.from({ length: 8 }, (_, col) => (
            <div key={col} className="flex flex-col gap-3">
              {Array.from({ length: 8 }, (_, row) => (
                <Skeleton key={row} className={col === 0 ? 'h-4 w-10' : 'h-8 w-full'} />
              ))}
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div role="status" aria-label="Loading calendar" className="grid flex-1 grid-cols-7 grid-rows-6 gap-px bg-border">
      {Array.from({ length: 42 }, (_, i) => (
        <div key={i} className="flex flex-col gap-1.5 bg-card p-2">
          <Skeleton className="h-3.5 w-5" />
          {i % 3 === 0 && <Skeleton className="h-4 w-4/5" />}
          {i % 5 === 0 && <Skeleton className="h-4 w-3/5" />}
        </div>
      ))}
    </div>
  )
}

export function CalendarView({
  events,
  scale,
  anchor,
  weekStart,
  now,
  scrollToMinutes = 9 * 60,
  isLoading = false,
  error,
  onRetry,
  emptyText,
  noun = 'item',
  onScaleChange,
  onAnchorChange,
  onCreate,
  onOpen,
  renderPopover,
  renderMenu,
  onMove,
  focusedId: controlledFocusedId,
  onFocusChange,
  onFocusedStampChange,
}: CalendarViewProps) {
  const isPhone = useMedia('(max-width: 767px)')
  const today = stampDateSafe(now)
  const nowMinutes = slotOf(now.slice(0, 16)).minutes

  const [innerFocusedId, setInnerFocusedId] = useState<string | null>(null)
  const focusedId = controlledFocusedId !== undefined ? controlledFocusedId : innerFocusedId
  const setFocusedId = (id: string | null) => {
    if (controlledFocusedId === undefined) setInnerFocusedId(id)
    onFocusChange?.(id)
  }

  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null)
  const [pickedDate, setFocusedDate] = useState(anchor)
  const [pickedSlot, setFocusedSlot] = useState(() => stampAt(anchor, Math.floor(scrollToMinutes / 30) * 30))

  // Navigating to another period closes an open popover (adjusted during render, not in an effect).
  const range = useMemo(() => periodRange(anchor, scale, weekStart), [anchor, scale, weekStart])
  const periodKey = `${scale}|${anchor}`
  const [shownPeriod, setShownPeriod] = useState(periodKey)
  if (shownPeriod !== periodKey) {
    setShownPeriod(periodKey)
    setOpenPopoverId(null)
  }

  // The focused day / slot stays inside the visible period: one outside it falls back to the anchor.
  const inRange = (date: string) => date >= range.from && date <= range.to
  const focusedDate = inRange(pickedDate) ? pickedDate : anchor
  const focusedSlot = inRange(stampDateSafe(pickedSlot)) ? pickedSlot : stampAt(anchor, Math.floor(scrollToMinutes / 30) * 30)

  // Report the effective focused stamp up so page `N` creates on the focused day/slot.
  useEffect(() => {
    if (!onFocusedStampChange) return
    if (scale === 'week') {
      onFocusedStampChange(focusedSlot)
    } else {
      onFocusedStampChange(stampAt(focusedDate, scrollToMinutes))
    }
  }, [scale, focusedDate, focusedSlot, scrollToMinutes, onFocusedStampChange])

  // Period-change 12 px slide animation (150 ms, disabled under prefers-reduced-motion).
  const bodyRef = useRef<HTMLDivElement>(null)
  const prevPeriodRef = useRef<{ anchor: string; scale: CalendarScale }>({ anchor, scale })
  useEffect(() => {
    const prev = prevPeriodRef.current
    prevPeriodRef.current = { anchor, scale }
    if (prev.anchor === anchor || prev.scale !== scale) return
    const el = bodyRef.current
    if (!el || typeof el.animate !== 'function') return
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const dir = anchor > prev.anchor ? 1 : -1
    el.animate(
      [
        { opacity: 0.65, transform: `translateX(${dir * 12}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      { duration: 150, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
    )
  }, [anchor, scale])

  const visibleEvents = useMemo(
    () =>
      events.filter((e) => {
        const d = stampDateSafe(e.start)
        return d >= range.from && d <= range.to
      }),
    [events, range.from, range.to],
  )

  const focusedEvent = useMemo(
    () => (focusedId ? events.find((e) => e.id === focusedId) : undefined),
    [events, focusedId],
  )

  const dragEnabled = Boolean(onMove) && !isPhone
  const { dragState, startPointerDrag, consumeSuppressedClick } = useCalendarDrag({
    scale,
    disabled: !dragEnabled,
    onMove,
  })

  // Starting a drag closes an open popover.
  if (dragState && openPopoverId !== null) setOpenPopoverId(null)

  useCalendarKeys({
    scale,
    anchor,
    today,
    focusedEvent,
    onScaleChange,
    onAnchorChange,
    onMove,
  })

  const handleActivateChip = (event: CalendarEvent) => {
    setFocusedId(event.id)
    if (renderPopover) {
      setOpenPopoverId((cur) => (cur === event.id ? null : event.id))
    } else {
      onOpen?.(event.id)
    }
  }

  const periodTitle = useMemo(() => {
    if (scale === 'month') return formatMonthTitle(anchor)
    const days = weekDays(anchor, weekStart)
    return `${fmtDate(days[0])} – ${fmtDate(days[6])}`
  }, [scale, anchor, weekStart])

  const prevLabel = scale === 'month' ? 'Previous month' : 'Previous week'
  const nextLabel = scale === 'month' ? 'Next month' : 'Next week'

  return (
    <section
      aria-label="Calendar"
      className={cn('flex min-h-0 flex-1 flex-col bg-background', dragState && 'select-none')}
    >
      {/* Calendar Header: ‹ Today › + period title + Month | Week switch */}
      <div className="flex flex-none flex-wrap items-center justify-between gap-2 border-b border-border bg-panel/60 px-5 py-2.5 max-md:px-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={prevLabel}
              title={`${prevLabel} (PageUp)`}
              onClick={() => onAnchorChange(shiftPeriod(anchor, scale, -1))}
              className={cn(navButtonClass, 'w-7 px-0')}
            >
              <ChevronLeft className="size-3.5" strokeWidth={2.2} />
            </button>
            <button
              type="button"
              title="Today (T)"
              onClick={() => onAnchorChange(today)}
              className={navButtonClass}
            >
              Today
            </button>
            <button
              type="button"
              aria-label={nextLabel}
              title={`${nextLabel} (PageDown)`}
              onClick={() => onAnchorChange(shiftPeriod(anchor, scale, 1))}
              className={cn(navButtonClass, 'w-7 px-0')}
            >
              <ChevronRight className="size-3.5" strokeWidth={2.2} />
            </button>
          </div>

          <h2 className="m-0 text-[15px] font-semibold tracking-[-0.01em] text-foreground">{periodTitle}</h2>
        </div>

        <div role="group" aria-label="Calendar scale" className="flex flex-none gap-[3px] rounded-[10px] bg-muted p-[3px]">
          <button
            type="button"
            aria-pressed={scale === 'month'}
            title="Month view (M)"
            onClick={() => onScaleChange('month')}
            className={switchTabClass(scale === 'month')}
          >
            Month
          </button>
          <button
            type="button"
            aria-pressed={scale === 'week'}
            title="Week view (W)"
            onClick={() => onScaleChange('week')}
            className={switchTabClass(scale === 'week')}
          >
            Week
          </button>
        </div>
      </div>

      {/* Quiet empty-period notice — the grid still renders below so clicking a day creates one. */}
      {!isLoading && !error && visibleEvents.length === 0 && (
        <div className="flex-none border-b border-border bg-panel/40 px-5 py-1.5 text-[12.5px] text-muted-foreground max-md:px-3">
          {emptyText ?? `No ${noun}s in this period. Click a day to add one.`}
        </div>
      )}

      {/* Body: loading / error / MonthGrid / WeekGrid */}
      <div className="flex min-h-0 flex-1 flex-col p-4 max-md:p-2">
        <div
          ref={bodyRef}
          className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[10px] border border-border bg-card"
        >
          {isLoading ? (
            <CalendarSkeleton scale={scale} isPhone={isPhone} />
          ) : error ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 py-14 text-center">
              <CircleAlert className="size-6 text-bad-fg" strokeWidth={1.8} />
              <div className="text-[13px] text-muted-foreground">
                Could not load calendar. Check your connection and try again.
              </div>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="hover-lift inline-flex h-8 items-center gap-[7px] rounded-lg border border-input bg-transparent px-[11px] text-[13px] font-medium text-foreground hover:bg-tint-10"
                >
                  <RefreshCw className="size-[13px]" strokeWidth={2} />
                  Retry
                </button>
              )}
            </div>
          ) : scale === 'month' ? (
            <MonthGrid
              events={visibleEvents}
              anchor={anchor}
              weekStart={weekStart}
              today={today}
              defaultMinutes={scrollToMinutes}
              isPhone={isPhone}
              noun={noun}
              focusedDate={focusedDate}
              focusedId={focusedId}
              openPopoverId={openPopoverId}
              dragEnabled={dragEnabled}
              draggingId={dragState?.event.id ?? null}
              dragTargetDate={dragState?.targetDate ?? null}
              onFocusedDateChange={setFocusedDate}
              onFocusChip={setFocusedId}
              onOpenPopoverChange={setOpenPopoverId}
              onAnchorChange={onAnchorChange}
              onCreate={onCreate}
              onActivateChip={handleActivateChip}
              renderPopover={renderPopover}
              renderMenu={renderMenu}
              onStartDrag={startPointerDrag}
              consumeSuppressedClick={consumeSuppressedClick}
            />
          ) : (
            <WeekGrid
              events={visibleEvents}
              anchor={anchor}
              weekStart={weekStart}
              today={today}
              nowMinutes={nowMinutes}
              scrollToMinutes={scrollToMinutes}
              isPhone={isPhone}
              noun={noun}
              focusedSlot={focusedSlot}
              focusedId={focusedId}
              openPopoverId={openPopoverId}
              dragEnabled={dragEnabled}
              draggingId={dragState?.event.id ?? null}
              dragTargetDate={dragState?.targetDate ?? null}
              dragTargetMinutes={dragState?.targetMinutes ?? null}
              onFocusedSlotChange={setFocusedSlot}
              onFocusChip={setFocusedId}
              onOpenPopoverChange={setOpenPopoverId}
              onAnchorChange={onAnchorChange}
              onCreate={onCreate}
              onActivateChip={handleActivateChip}
              renderPopover={renderPopover}
              renderMenu={renderMenu}
              onStartDrag={startPointerDrag}
              consumeSuppressedClick={consumeSuppressedClick}
            />
          )}
        </div>
      </div>

      {dragState && (
        <CalendarDragGhost
          event={dragState.event}
          x={dragState.x}
          y={dragState.y}
          width={dragState.width}
          displayTime={scale === 'week' && dragState.targetStamp ? dragState.targetStamp.slice(11, 16) : undefined}
        />
      )}
    </section>
  )
}
