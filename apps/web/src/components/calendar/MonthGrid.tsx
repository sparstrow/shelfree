import { Plus } from 'lucide-react'
import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useMemo, useRef } from 'react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { addDays, monthGrid, stampAt, weekStartIndex } from '@/domain/calendar'
import { cn } from '@/lib/utils'
import type { CalendarTone } from '@/domain/reminders'
import { CalendarChip, CalendarOverflowPopover } from './CalendarChip'
import type { CalendarEvent } from './CalendarView'
import {
  WEEKDAY_HEADERS_MON,
  WEEKDAY_HEADERS_SUN,
  formatDayAriaLabel,
  formatMonthTitle,
  formatShortDay,
  formatWeekdayDay,
  stampDateSafe,
  worstCalendarTone,
} from './calendar-utils'

const MAX_MONTH_CHIPS = 3

const DOT_TONE: Record<CalendarTone, string> = {
  overdue: 'bg-bad-fg',
  open: 'bg-info-fg',
  snoozed: 'bg-warn-fg',
  done: 'bg-muted-foreground',
}

export interface MonthGridProps {
  events: readonly CalendarEvent[]
  anchor: string
  weekStart: string
  today: string
  defaultMinutes: number
  isPhone: boolean
  noun: string
  focusedDate: string
  focusedId: string | null
  openPopoverId: string | null
  dragEnabled: boolean
  draggingId: string | null
  dragTargetDate: string | null
  onFocusedDateChange: (date: string) => void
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
 * 6×7 Month calendar grid on desktop (≤ 3 chips per day + `+N more` popover),
 * and dots + selected-day agenda on phone (`< 768 px`).
 */
export function MonthGrid({
  events,
  anchor,
  weekStart,
  today,
  defaultMinutes,
  isPhone,
  noun,
  focusedDate,
  focusedId,
  openPopoverId,
  dragEnabled,
  draggingId,
  dragTargetDate,
  onFocusedDateChange,
  onFocusChip,
  onOpenPopoverChange,
  onAnchorChange,
  onCreate,
  onActivateChip,
  renderPopover,
  renderMenu,
  onStartDrag,
  consumeSuppressedClick,
}: MonthGridProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const days = useMemo(() => monthGrid(anchor, weekStart), [anchor, weekStart])
  const headers = weekStartIndex(weekStart) === 0 ? WEEKDAY_HEADERS_SUN : WEEKDAY_HEADERS_MON
  const anchorMonth = anchor.slice(0, 7)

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
      list.push(...dayEvents.slice(0, MAX_MONTH_CHIPS))
    }
    return list
  }, [days, eventsByDate])

  // Decide which single chip carries `tabIndex={0}` for roving chip tabindex.
  const tabbableChipId = useMemo(() => {
    if (focusedId && visibleChips.some((c) => c.id === focusedId)) return focusedId
    const onFocusedDay = (eventsByDate.get(focusedDate) ?? [])[0]
    if (onFocusedDay) return onFocusedDay.id
    return visibleChips[0]?.id ?? null
  }, [focusedId, focusedDate, eventsByDate, visibleChips])

  const focusDayCell = (date: string) => {
    onFocusedDateChange(date)
    onFocusChip(null)
    if (date < days[0] || date > days[41]) {
      onAnchorChange(date)
      window.requestAnimationFrame(() => {
        gridRef.current?.querySelector<HTMLElement>(`[data-cal-date="${date}"]`)?.focus()
      })
    } else {
      gridRef.current?.querySelector<HTMLElement>(`[data-cal-date="${date}"]`)?.focus()
    }
  }

  const onDayKeyDown = (date: string, e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    let delta = 0
    if (e.key === 'ArrowLeft') delta = -1
    else if (e.key === 'ArrowRight') delta = 1
    else if (e.key === 'ArrowUp') delta = -7
    else if (e.key === 'ArrowDown') delta = 7
    else if (e.key === 'Enter') {
      e.preventDefault()
      onCreate(stampAt(date, defaultMinutes))
      return
    } else {
      return
    }
    e.preventDefault()
    focusDayCell(addDays(date, delta))
  }

  const onChipKeyDown = (event: CalendarEvent, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key === 'Escape') {
      e.preventDefault()
      focusDayCell(stampDateSafe(event.start))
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
        onFocusedDateChange(stampDateSafe(next.start))
        gridRef.current?.querySelector<HTMLElement>(`[data-event-id="${CSS.escape(next.id)}"]`)?.focus()
      }
    }
  }

  const weeks = useMemo(() => {
    const out: string[][] = []
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7))
    return out
  }, [days])

  if (isPhone) {
    const selectedEvents = eventsByDate.get(focusedDate) ?? []
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        <div ref={gridRef} role="grid" aria-label={formatMonthTitle(anchor)} className="flex-none border-b border-border bg-card p-2">
          <div role="row" className="grid grid-cols-7 pb-1">
            {headers.map((h) => (
              <div
                key={h}
                role="columnheader"
                className="py-1 text-center text-[11px] font-semibold text-muted-foreground"
              >
                {h}
              </div>
            ))}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} role="row" className="grid grid-cols-7 gap-0.5">
              {week.map((date) => {
                const dayEvents = eventsByDate.get(date) ?? []
                const outside = date.slice(0, 7) !== anchorMonth
                const isToday = date === today
                const isSelected = date === focusedDate
                const worst = worstCalendarTone(dayEvents)
                const dayNum = Number(date.slice(8, 10))
                return (
                  <div
                    key={date}
                    role="gridcell"
                    aria-label={formatDayAriaLabel(date)}
                    aria-selected={isSelected}
                    data-cal-date={date}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => {
                      onFocusedDateChange(date)
                      onFocusChip(null)
                    }}
                    onKeyDown={(e) => onDayKeyDown(date, e)}
                    className={cn(
                      'flex h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border text-[12px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected ? 'border-primary bg-primary-tint font-semibold text-foreground' : 'border-transparent hover:bg-tint-7',
                      outside && !isSelected && 'text-muted-foreground/50',
                      isToday && !isSelected && 'ring-1 ring-inset ring-primary/60',
                    )}
                  >
                    <span
                      className={cn(
                        'tnum inline-flex size-5 items-center justify-center rounded-full text-[11.5px]',
                        isToday && 'bg-primary font-bold text-primary-foreground',
                      )}
                    >
                      {dayNum}
                    </span>
                    <span className="flex h-1.5 items-center justify-center">
                      {worst && (
                        <span
                          aria-hidden="true"
                          data-event-dot=""
                          data-tone={worst}
                          className={cn('size-1.5 rounded-full', DOT_TONE[worst])}
                        />
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>

        <section
          aria-label={`Agenda for ${formatDayAriaLabel(focusedDate)}`}
          className="flex min-h-0 flex-1 flex-col gap-2 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-semibold text-foreground">{formatWeekdayDay(focusedDate, today)}</span>
              <span className="tnum rounded-full bg-muted px-2 py-px text-[11px] font-medium text-muted-foreground">
                {selectedEvents.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onCreate(stampAt(focusedDate, defaultMinutes))}
              className="hover-lift inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[12px] font-medium text-foreground hover:bg-tint-12"
            >
              <Plus className="size-3.5" strokeWidth={2.2} />
              Add
            </button>
          </div>

          {selectedEvents.length === 0 ? (
            <p className="m-0 py-6 text-center text-[12.5px] text-muted-foreground">
              No {noun}s on {formatShortDay(focusedDate, today)}.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {selectedEvents.map((ev) => (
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
      </div>
    )
  }

  return (
    <div ref={gridRef} role="grid" aria-label={formatMonthTitle(anchor)} className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div role="row" className="sticky top-0 z-10 grid flex-none grid-cols-7 border-b border-border bg-panel">
        {headers.map((h) => (
          <div
            key={h}
            role="columnheader"
            className="border-r border-border px-2.5 py-2 text-[11.5px] font-semibold tracking-[0.02em] text-muted-foreground last:border-r-0"
          >
            {h}
          </div>
        ))}
      </div>

      <div className="grid min-h-[540px] flex-1 grid-rows-6">
        {weeks.map((week, wi) => (
          <div key={wi} role="row" className="grid min-h-[90px] grid-cols-7 border-b border-border last:border-b-0">
            {week.map((date) => {
              const dayEvents = eventsByDate.get(date) ?? []
              const shown = dayEvents.slice(0, MAX_MONTH_CHIPS)
              const outside = date.slice(0, 7) !== anchorMonth
              const isToday = date === today
              const isDropTarget = dragTargetDate === date
              const isFocusedCell = focusedDate === date
              const dayNum = Number(date.slice(8, 10))
              const dayLabel = dayNum === 1 || date === days[0] ? formatShortDay(date, today) : String(dayNum)

              return (
                <ContextMenu key={date}>
                  <ContextMenuTrigger asChild>
                    <div
                      role="gridcell"
                      aria-label={formatDayAriaLabel(date)}
                      data-cal-date={date}
                      tabIndex={isFocusedCell ? 0 : -1}
                      onFocus={(e) => {
                        if (e.target === e.currentTarget) onFocusedDateChange(date)
                      }}
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest('button, a')) return
                        onFocusedDateChange(date)
                        onFocusChip(null)
                        onCreate(stampAt(date, defaultMinutes))
                      }}
                      onKeyDown={(e) => onDayKeyDown(date, e)}
                      className={cn(
                        'flex min-w-0 flex-col gap-1 border-r border-border p-1.5 transition-colors duration-150 outline-none last:border-r-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none',
                        outside ? 'bg-panel/45 text-muted-foreground/60' : 'bg-card text-foreground',
                        isToday && 'ring-1 ring-inset ring-primary/70',
                        isDropTarget && 'bg-primary-tint ring-2 ring-inset ring-primary/65',
                        !outside && !isDropTarget && 'hover:bg-tint-7/40',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            'tnum inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11.5px] font-medium',
                            isToday ? 'bg-primary font-bold text-primary-foreground' : outside ? 'text-muted-foreground/65' : 'text-muted-foreground',
                          )}
                        >
                          {dayLabel}
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-col gap-1">
                        {shown.map((ev) => (
                          <CalendarChip
                            key={ev.id}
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
                              onFocusedDateChange(date)
                            }}
                            onKeyDown={(e) => onChipKeyDown(ev, e)}
                            onActivate={onActivateChip}
                            onPointerDown={onStartDrag}
                            consumeSuppressedClick={consumeSuppressedClick}
                          />
                        ))}
                        {dayEvents.length > MAX_MONTH_CHIPS && (
                          <CalendarOverflowPopover
                            triggerLabel={`+${dayEvents.length - MAX_MONTH_CHIPS} more`}
                            triggerClassName="tnum inline-flex h-[19px] w-fit items-center rounded px-1.5 text-[11px] font-semibold text-primary transition-colors duration-[140ms] hover:bg-primary-tint focus-visible:outline-2 focus-visible:outline-ring"
                            heading={formatWeekdayDay(date, today)}
                            backLabel={`All ${dayEvents.length} on ${formatShortDay(date, today)}`}
                            events={dayEvents}
                            noun={noun}
                            focusedId={focusedId}
                            renderPopover={renderPopover}
                            renderMenu={renderMenu}
                            onActivateChip={onActivateChip}
                            onFocusChip={onFocusChip}
                          />
                        )}
                      </div>
                    </div>
                  </ContextMenuTrigger>
                  <ContextMenuContent className="w-[212px] rounded-[10px] p-1.5">
                    <ContextMenuItem
                      className="gap-2 text-[12.5px]"
                      onSelect={() => onCreate(stampAt(date, defaultMinutes))}
                    >
                      <Plus className="size-3.5" strokeWidth={2} />
                      New {noun} on {formatShortDay(date, today)}
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
