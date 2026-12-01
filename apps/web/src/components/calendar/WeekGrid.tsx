import { Plus } from 'lucide-react'
import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useMemo, useRef } from 'react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { addDays, layoutDay, slotOf, stampAt, weekDays } from '@/domain/calendar'
import { cn } from '@/lib/utils'
import { CalendarChip, CalendarOverflowPopover } from './CalendarChip'
import type { CalendarEvent } from './CalendarView'
import { formatDayAriaLabel, formatMinutes, formatShortDay, formatWeekdayDay, formatWeekdayShort, stampDateSafe } from './calendar-utils'

const HOUR_PX = 48
const SLOT_PX = 24
const MAX_SLOT_CHIPS = 3
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const HALF_HOUR_SLOTS = Array.from({ length: 48 }, (_, i) => i * 30)

export interface WeekGridProps {
  events: readonly CalendarEvent[]
  anchor: string
  weekStart: string
  today: string
  nowMinutes: number
  scrollToMinutes: number
  isPhone: boolean
  noun: string
  focusedSlot: string
  focusedId: string | null
  openPopoverId: string | null
  dragEnabled: boolean
  draggingId: string | null
  dragTargetDate: string | null
  dragTargetMinutes: number | null
  onFocusedSlotChange: (stamp: string) => void
  onFocusChip: (id: string | null) => void
  onOpenPopoverChange: (id: string | null) => void
  onAnchorChange: (anchor: string) => void
  onCreate: (stamp: string) => void
  onActivateChip: (event: CalendarEvent) => void
  renderPopover?: (id: string, close: () => void) => ReactNode
  renderMenu?: (id: string) => ReactNode
  onStartDrag: (event: CalendarEvent, e: ReactPointerEvent<HTMLButtonElement>) => void
  consumeSuppressedClick: () => boolean
}

/**
 * 7-day × 24-hour (48 px/hr) Week calendar grid on desktop with side-by-side overlapping slots (`layoutDay`),
 * live "now" line, 15-min drag snapping and initial scroll to `scrollToMinutes`; 7-day agenda list on phone.
 */
export function WeekGrid({
  events,
  anchor,
  weekStart,
  today,
  nowMinutes,
  scrollToMinutes,
  isPhone,
  noun,
  focusedSlot,
  focusedId,
  openPopoverId,
  dragEnabled,
  draggingId,
  dragTargetDate,
  dragTargetMinutes,
  onFocusedSlotChange,
  onFocusChip,
  onOpenPopoverChange,
  onAnchorChange,
  onCreate,
  onActivateChip,
  renderPopover,
  renderMenu,
  onStartDrag,
  consumeSuppressedClick,
}: WeekGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const days = useMemo(() => weekDays(anchor, weekStart), [anchor, weekStart])

  useEffect(() => {
    const el = scrollRef.current
    if (!el || isPhone) return
    el.scrollTop = Math.max(0, (scrollToMinutes / 60) * HOUR_PX - SLOT_PX)
  }, [scrollToMinutes, isPhone])

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const ev of events) {
      const date = stampDateSafe(ev.start)
      const list = map.get(date)
      if (list) list.push(ev)
      else map.set(date, [ev])
    }
    return map
  }, [events])

  const visibleChips = useMemo(() => {
    const list: CalendarEvent[] = []
    for (const date of days) {
      const dayEvents = eventsByDate.get(date) ?? []
      list.push(...dayEvents)
    }
    return list
  }, [days, eventsByDate])

  const tabbableChipId = useMemo(() => {
    if (focusedId && visibleChips.some((c) => c.id === focusedId)) return focusedId
    const focusedDay = stampDateSafe(focusedSlot)
    const onFocusedDay = (eventsByDate.get(focusedDay) ?? [])[0]
    if (onFocusedDay) return onFocusedDay.id
    return visibleChips[0]?.id ?? null
  }, [focusedId, focusedSlot, eventsByDate, visibleChips])

  const focusSlotCell = (stamp: string) => {
    const { date } = slotOf(stamp)
    onFocusedSlotChange(stamp)
    onFocusChip(null)
    if (date < days[0] || date > days[6]) {
      onAnchorChange(date)
      window.requestAnimationFrame(() => {
        scrollRef.current?.querySelector<HTMLElement>(`[data-cal-slot="${stamp}"]`)?.focus()
      })
    } else {
      scrollRef.current?.querySelector<HTMLElement>(`[data-cal-slot="${stamp}"]`)?.focus()
    }
  }

  const onSlotKeyDown = (date: string, minutes: number, e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key === 'Enter') {
      e.preventDefault()
      onCreate(stampAt(date, minutes))
      return
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      focusSlotCell(stampAt(addDays(date, -1), minutes))
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      focusSlotCell(stampAt(addDays(date, 1), minutes))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      focusSlotCell(stampAt(date, Math.max(0, minutes - 30)))
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusSlotCell(stampAt(date, Math.min(23 * 60 + 30, minutes + 30)))
    }
  }

  const onChipKeyDown = (event: CalendarEvent, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key === 'Escape') {
      e.preventDefault()
      const { date, minutes } = slotOf(event.start)
      const slotMin = Math.floor(minutes / 30) * 30
      focusSlotCell(stampAt(date, slotMin))
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      const idx = visibleChips.findIndex((c) => c.id === event.id)
      if (idx < 0) return
      e.preventDefault()
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1
      const next = visibleChips[(idx + step + visibleChips.length) % visibleChips.length]
      if (next) {
        onFocusChip(next.id)
        const { date, minutes } = slotOf(next.start)
        onFocusedSlotChange(stampAt(date, Math.floor(minutes / 30) * 30))
        scrollRef.current?.querySelector<HTMLElement>(`[data-event-id="${CSS.escape(next.id)}"]`)?.focus()
      }
    }
  }

  if (isPhone) {
    return (
      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col divide-y divide-border overflow-auto">
        {days.map((date) => {
          const dayEvents = eventsByDate.get(date) ?? []
          const isToday = date === today
          return (
            <section
              key={date}
              data-cal-date={date}
              aria-label={formatDayAriaLabel(date)}
              className={cn('flex flex-col gap-2 px-3 py-2.5', isToday && 'bg-primary-tint/30')}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={cn('text-[13px] font-semibold', isToday ? 'text-primary' : 'text-foreground')}>
                    {formatWeekdayDay(date, today)}
                  </span>
                  {isToday && (
                    <span className="rounded-full bg-primary px-1.5 py-px text-[10px] font-semibold text-primary-foreground">
                      Today
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Add ${noun} on ${formatDayAriaLabel(date)}`}
                  onClick={() => onCreate(stampAt(date, scrollToMinutes))}
                  className="hover-lift inline-flex h-6 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11.5px] font-medium text-foreground hover:bg-tint-12"
                >
                  <Plus className="size-3" strokeWidth={2.2} />
                  Add
                </button>
              </div>
              {dayEvents.length === 0 ? (
                <div className="text-[12px] text-muted-foreground">No {noun}s.</div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {dayEvents.map((ev) => (
                    <CalendarChip
                      key={ev.id}
                      event={ev}
                      focused={focusedId === ev.id}
                      tabIndex={0}
                      popoverOpen={openPopoverId === ev.id}
                      onPopoverOpenChange={(open) => onOpenPopoverChange(open ? ev.id : null)}
                      renderPopover={renderPopover}
                      renderMenu={renderMenu}
                      onFocus={() => onFocusChip(ev.id)}
                      onActivate={onActivateChip}
                    />
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </div>
    )
  }

  return (
    <div ref={scrollRef} role="grid" aria-label="Week calendar" className="min-h-0 flex-1 overflow-auto">
      {/* Sticky 7-day header */}
      <div role="row" className="sticky top-0 z-20 grid min-w-[720px] grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border bg-panel">
        <div className="border-r border-border" />
        {days.map((date) => {
          const isToday = date === today
          const dayNum = Number(date.slice(8, 10))
          return (
            <div
              key={date}
              role="columnheader"
              aria-label={formatDayAriaLabel(date)}
              className={cn(
                'flex items-center justify-center gap-1.5 border-r border-border px-2 py-2 text-[12px] font-semibold last:border-r-0',
                isToday ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <span>{formatWeekdayShort(date)}</span>
              <span
                className={cn(
                  'tnum inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11.5px]',
                  isToday ? 'bg-primary font-bold text-primary-foreground' : 'text-foreground',
                )}
              >
                {dayNum === 1 ? formatShortDay(date, today) : dayNum}
              </span>
            </div>
          )
        })}
      </div>

      {/* 24h grid body */}
      <div className="grid min-w-[720px] grid-cols-[56px_repeat(7,minmax(0,1fr))]">
        {/* Time gutter */}
        <div className="border-r border-border bg-panel/40 select-none" style={{ height: `${HOURS.length * HOUR_PX}px` }}>
          {HOURS.map((h) => (
            <div key={h} className="relative h-12 pr-2 text-right">
              <span className="tnum relative -top-2 font-mono text-[10.5px] text-muted-foreground">
                {h === 0 ? '' : formatMinutes(h * 60)}
              </span>
            </div>
          ))}
        </div>

        {/* 7 day columns */}
        {days.map((date) => {
          const dayEvents = eventsByDate.get(date) ?? []
          const dayLayout = layoutDay(
            dayEvents.map((ev) => ({ id: ev.id, minutes: slotOf(ev.start).minutes })),
            30,
          )

          // Group by 30-min slot index so we can cap side-by-side chips at MAX_SLOT_CHIPS + "+N".
          const slotGroups = new Map<number, CalendarEvent[]>()
          for (const ev of dayEvents) {
            const slotIdx = Math.floor(slotOf(ev.start).minutes / 30)
            const arr = slotGroups.get(slotIdx)
            if (arr) arr.push(ev)
            else slotGroups.set(slotIdx, [ev])
          }

          const isToday = date === today
          const showDropSlot = dragTargetDate === date && dragTargetMinutes !== null

          return (
            <div
              key={date}
              data-cal-week-date={date}
              className={cn(
                'relative border-r border-border bg-card last:border-r-0',
                isToday && 'bg-primary-tint/10',
                dragTargetDate === date && 'bg-primary-tint/25',
              )}
              style={{ height: `${HOURS.length * HOUR_PX}px` }}
            >
              {/* Layer 1: 48 half-hour interactive slots */}
              {HALF_HOUR_SLOTS.map((slotMin) => {
                const stamp = stampAt(date, slotMin)
                const isHourEnd = slotMin % 60 === 30
                const isFocused = focusedSlot === stamp && !focusedId
                return (
                  <ContextMenu key={slotMin}>
                    <ContextMenuTrigger asChild>
                      <div
                        role="gridcell"
                        aria-label={`${formatDayAriaLabel(date)} ${formatMinutes(slotMin)}`}
                        data-cal-slot={stamp}
                        tabIndex={focusedSlot === stamp ? 0 : -1}
                        onFocus={(e) => {
                          if (e.target === e.currentTarget) onFocusedSlotChange(stamp)
                        }}
                        onClick={() => {
                          onFocusedSlotChange(stamp)
                          onFocusChip(null)
                          onCreate(stamp)
                        }}
                        onKeyDown={(e) => onSlotKeyDown(date, slotMin, e)}
                        className={cn(
                          'h-6 cursor-pointer border-b transition-colors duration-100 outline-none hover:bg-tint-7/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                          isHourEnd ? 'border-border' : 'border-dashed border-border/45',
                          isFocused && 'bg-tint-7/35',
                        )}
                      />
                    </ContextMenuTrigger>
                    <ContextMenuContent className="w-[228px] rounded-[10px] p-1.5">
                      <ContextMenuItem className="gap-2 text-[12.5px]" onSelect={() => onCreate(stamp)}>
                        <Plus className="size-3.5" strokeWidth={2} />
                        New {noun} on {formatShortDay(date, today)}, {formatMinutes(slotMin)}
                      </ContextMenuItem>
                    </ContextMenuContent>
                  </ContextMenu>
                )
              })}

              {/* Drag snap indicator (15-min snap) */}
              {showDropSlot && dragTargetMinutes !== null && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0.5 z-[6] flex h-6 items-center rounded border border-primary bg-primary-tint/85 px-1.5 font-mono text-[10.5px] font-semibold text-primary"
                  style={{ top: `${(dragTargetMinutes / 60) * HOUR_PX}px` }}
                >
                  {formatMinutes(dragTargetMinutes)}
                </div>
              )}

              {/* Current-time line in today's column */}
              {isToday && (
                <div
                  aria-hidden="true"
                  data-now-line=""
                  className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                  style={{ top: `${(nowMinutes / 60) * HOUR_PX}px` }}
                >
                  <span className="-ml-1 size-2 flex-none rounded-full bg-primary" />
                  <span className="h-[2px] flex-1 bg-primary" />
                </div>
              )}

              {/* Layer 2: Positioned event chips */}
              <div className="pointer-events-none absolute inset-0">
                {[...slotGroups.entries()].map(([slotIdx, slotEvents]) => {
                  const topPx = slotIdx * SLOT_PX + 1
                  const hasOverflow = slotEvents.length > MAX_SLOT_CHIPS
                  const visible = slotEvents.slice(0, MAX_SLOT_CHIPS)
                  return (
                    <div key={slotIdx}>
                      {visible.map((ev, index) => {
                        const pos = dayLayout.get(ev.id)
                        const col = pos ? Math.min(pos.col, MAX_SLOT_CHIPS - 1) : index
                        const cols = hasOverflow ? MAX_SLOT_CHIPS : Math.min(pos?.cols ?? slotEvents.length, MAX_SLOT_CHIPS)
                        const left = hasOverflow
                          ? `calc(${col} * (100% - 34px) / ${cols})`
                          : `${(col / cols) * 100}%`
                        const width = hasOverflow ? `calc((100% - 34px) / ${cols})` : `${100 / cols}%`

                        return (
                          <div
                            key={ev.id}
                            className="pointer-events-auto absolute px-[1px]"
                            style={{
                              top: `${topPx}px`,
                              height: `${SLOT_PX - 2}px`,
                              left,
                              width,
                            }}
                          >
                            <CalendarChip
                              event={ev}
                              compact
                              focused={focusedId === ev.id}
                              isDragging={draggingId === ev.id}
                              dragEnabled={dragEnabled}
                              tabIndex={tabbableChipId === ev.id ? 0 : -1}
                              popoverOpen={openPopoverId === ev.id}
                              onPopoverOpenChange={(open) => onOpenPopoverChange(open ? ev.id : null)}
                              renderPopover={renderPopover}
                              renderMenu={renderMenu}
                              onFocus={() => {
                                onFocusChip(ev.id)
                                onFocusedSlotChange(stampAt(date, slotIdx * 30))
                              }}
                              onKeyDown={(e) => onChipKeyDown(ev, e)}
                              onActivate={onActivateChip}
                              onPointerDown={onStartDrag}
                              consumeSuppressedClick={consumeSuppressedClick}
                              wrapperClassName="h-full w-full"
                              className="h-full"
                            />
                          </div>
                        )
                      })}

                      {hasOverflow && (
                        <CalendarOverflowPopover
                          triggerLabel={`+${slotEvents.length - MAX_SLOT_CHIPS}`}
                          triggerAriaLabel={`Show ${slotEvents.length - MAX_SLOT_CHIPS} more at ${formatMinutes(slotIdx * 30)}`}
                          triggerClassName="tnum pointer-events-auto absolute z-[5] inline-flex items-center justify-center rounded-[5px] border border-border bg-card px-1 text-[10.5px] font-semibold text-primary shadow-base transition-colors hover:bg-primary-tint focus-visible:outline-2 focus-visible:outline-ring"
                          triggerStyle={{
                            top: `${topPx}px`,
                            height: `${SLOT_PX - 2}px`,
                            right: '2px',
                            width: '30px',
                          }}
                          heading={`${formatWeekdayDay(date, today)} · ${formatMinutes(slotIdx * 30)}`}
                          backLabel={`All ${slotEvents.length} at ${formatMinutes(slotIdx * 30)}`}
                          events={slotEvents}
                          noun={noun}
                          focusedId={focusedId}
                          renderPopover={renderPopover}
                          renderMenu={renderMenu}
                          onActivateChip={onActivateChip}
                          onFocusChip={onFocusChip}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
