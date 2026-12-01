import { AlertCircle, ArrowLeft, Bell, BellOff, Check } from 'lucide-react'
import { type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useRef, useState } from 'react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { CalendarTone } from '@/domain/reminders'
import { cn } from '@/lib/utils'
import type { CalendarEvent } from './CalendarView'
import { toneStatusWord } from './calendar-utils'

const CHIP_TONE: Record<CalendarTone, string> = {
  overdue: 'border-bad-fg/35 bg-bad-bg text-bad-fg',
  open: 'border-info-fg/30 bg-info-bg text-info-fg',
  snoozed: 'border-warn-fg/30 bg-warn-bg text-warn-fg',
  done: 'border-border bg-neutral-bg text-muted-foreground opacity-75',
}

const PROJECTED_TONE: Record<CalendarTone, string> = {
  overdue: 'border-dashed border-bad-fg/45 bg-bad-bg/40 text-bad-fg',
  open: 'border-dashed border-info-fg/45 bg-info-bg/40 text-info-fg',
  snoozed: 'border-dashed border-warn-fg/45 bg-warn-bg/40 text-warn-fg',
  done: 'border-dashed border-border bg-neutral-bg/40 text-muted-foreground opacity-75',
}

function StatusIcon({ tone }: { tone: CalendarTone }) {
  switch (tone) {
    case 'overdue':
      return <AlertCircle className="size-[11px] flex-none" strokeWidth={2.3} aria-hidden="true" />
    case 'snoozed':
      return <BellOff className="size-[11px] flex-none" strokeWidth={2.2} aria-hidden="true" />
    case 'done':
      return <Check className="size-[11px] flex-none text-ok-fg" strokeWidth={2.5} aria-hidden="true" />
    case 'open':
      return <Bell className="size-[11px] flex-none" strokeWidth={2.2} aria-hidden="true" />
  }
}

export interface CalendarChipProps {
  event: CalendarEvent
  compact?: boolean
  focused?: boolean
  isDragging?: boolean
  dragEnabled?: boolean
  tabIndex?: number
  popoverOpen?: boolean
  onPopoverOpenChange?: (open: boolean) => void
  renderPopover?: (id: string, close: () => void) => ReactNode
  renderMenu?: (id: string) => ReactNode
  onActivate: (event: CalendarEvent) => void
  onFocus?: () => void
  onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void
  onPointerDown?: (event: CalendarEvent, e: ReactPointerEvent<HTMLButtonElement>) => void
  consumeSuppressedClick?: () => boolean
  wrapperClassName?: string
  className?: string
}

/**
 * Single event chip inside Month, Week, overflow popovers or phone agenda.
 * Encodes status via colour + icon + hidden status text (`sr-only` + `aria-label`).
 */
export function CalendarChip({
  event,
  compact = false,
  focused = false,
  isDragging = false,
  dragEnabled = false,
  tabIndex = -1,
  popoverOpen = false,
  onPopoverOpenChange,
  renderPopover,
  renderMenu,
  onActivate,
  onFocus,
  onKeyDown,
  onPointerDown,
  consumeSuppressedClick,
  wrapperClassName,
  className,
}: CalendarChipProps) {
  const anchorRef = useRef<HTMLDivElement>(null)
  const time = event.start.slice(11, 16)
  const struck = Boolean(event.muted || event.tone === 'done')
  const canDrag = dragEnabled && !event.projected && event.draggable !== false
  const statusWord = toneStatusWord(event.tone, event.projected)

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (consumeSuppressedClick?.()) {
      e.preventDefault()
      return
    }
    onActivate(event)
  }

  const button = (
    <button
      type="button"
      data-event-id={event.id}
      data-projected={event.projected ? 'true' : undefined}
      data-draggable={canDrag ? 'true' : 'false'}
      tabIndex={tabIndex}
      aria-label={event.ariaLabel}
      aria-description={event.projected ? 'Projected occurrence — read-only, cannot be dragged' : undefined}
      aria-expanded={renderPopover ? popoverOpen : undefined}
      onFocus={onFocus}
      onClick={handleClick}
      onKeyDown={onKeyDown}
      onPointerDown={canDrag ? (e) => onPointerDown?.(event, e) : undefined}
      className={cn(
        'hover-lift group/chip flex w-full min-w-0 items-center gap-1 rounded-[6px] border px-1.5 text-left text-[11.5px] leading-tight transition-[transform,box-shadow,background-color,border-color,opacity] duration-150 outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring motion-reduce:transition-none motion-reduce:hover:transform-none',
        compact ? 'h-[22px] py-0' : 'min-h-[22px] py-[2px]',
        event.projected ? PROJECTED_TONE[event.tone] : CHIP_TONE[event.tone],
        canDrag ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-pointer',
        focused && 'ring-2 ring-ring',
        isDragging && 'opacity-35',
        className,
      )}
    >
      <span className="sr-only">{statusWord}</span>
      {!event.projected && <StatusIcon tone={event.tone} />}
      <span
        className={cn(
          'tnum flex-none font-mono text-[10.5px] opacity-85',
          struck && 'line-through decoration-muted-foreground/60',
        )}
      >
        {time}
      </span>
      {event.code && (
        <span
          className={cn(
            'flex-none font-mono text-[10.5px] font-semibold',
            struck && 'line-through decoration-muted-foreground/60',
          )}
        >
          {event.code}
        </span>
      )}
      <span
        className={cn(
          'min-w-0 flex-1 truncate font-medium',
          struck && 'line-through decoration-muted-foreground/60',
        )}
      >
        {event.title}
      </span>
    </button>
  )

  const triggerNode = renderMenu ? (
    <ContextMenu>
      <ContextMenuTrigger asChild>{button}</ContextMenuTrigger>
      <ContextMenuContent className="w-[212px] rounded-[10px] p-1.5">{renderMenu(event.id)}</ContextMenuContent>
    </ContextMenu>
  ) : (
    button
  )

  if (!renderPopover) {
    return (
      <div className={cn('min-w-0', wrapperClassName)} onContextMenu={(e) => e.stopPropagation()}>
        {triggerNode}
      </div>
    )
  }

  return (
    <Popover
      open={popoverOpen}
      onOpenChange={(next) => {
        if (!next) onPopoverOpenChange?.(false)
      }}
    >
      <PopoverAnchor asChild>
        <div ref={anchorRef} className={cn('min-w-0', wrapperClassName)} onContextMenu={(e) => e.stopPropagation()}>
          {triggerNode}
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={12}
        onInteractOutside={(e) => {
          // Clicking the chip itself toggles via its own onClick rather than closing-and-reopening.
          if (anchorRef.current?.contains(e.target as Node)) e.preventDefault()
        }}
        className="max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-24px)] overflow-y-auto rounded-[10px] border border-border bg-popover p-3 text-popover-foreground shadow-pop"
      >
        {popoverOpen && renderPopover(event.id, () => onPopoverOpenChange?.(false))}
      </PopoverContent>
    </Popover>
  )
}

/** Floating drag ghost rendered in viewport coordinates while pointer-dragging a chip. */
export function CalendarDragGhost({
  event,
  x,
  y,
  width,
  displayTime,
}: {
  event: CalendarEvent
  x: number
  y: number
  width: number
  displayTime?: string
}) {
  const time = displayTime ?? event.start.slice(11, 16)
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed top-0 left-0 z-50 flex h-[22px] items-center gap-1 rounded-[6px] border px-1.5 text-[11.5px] leading-tight shadow-pop ring-2 ring-primary/60',
        CHIP_TONE[event.tone],
      )}
      style={{
        width: `${Math.max(width, 110)}px`,
        transform: `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) scale(1.02)`,
      }}
    >
      <StatusIcon tone={event.tone} />
      <span className="tnum flex-none font-mono text-[10.5px] opacity-85">{time}</span>
      {event.code && <span className="flex-none font-mono text-[10.5px] font-semibold">{event.code}</span>}
      <span className="min-w-0 flex-1 truncate font-medium">{event.title}</span>
    </div>
  )
}

/** Shared "+N more" / "+N" overflow popover for Month days and Week 30-minute slots. */
export function CalendarOverflowPopover({
  triggerLabel,
  triggerAriaLabel,
  triggerClassName,
  triggerStyle,
  heading,
  backLabel,
  events,
  noun,
  focusedId,
  renderPopover,
  renderMenu,
  onActivateChip,
  onFocusChip,
}: {
  triggerLabel: string
  triggerAriaLabel?: string
  triggerClassName: string
  triggerStyle?: CSSProperties
  heading: string
  backLabel: string
  events: readonly CalendarEvent[]
  noun: string
  focusedId: string | null
  renderPopover?: (id: string, close: () => void) => ReactNode
  renderMenu?: (id: string) => ReactNode
  onActivateChip: (event: CalendarEvent) => void
  onFocusChip: (id: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)

  const closeAll = () => {
    setDetailId(null)
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setDetailId(null)
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={triggerAriaLabel}
          onClick={(e) => e.stopPropagation()}
          style={triggerStyle}
          className={triggerClassName}
        >
          {triggerLabel}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={4}
        collisionPadding={12}
        className="max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-24px)] overflow-y-auto rounded-[10px] border border-border bg-popover p-2.5 text-popover-foreground shadow-pop"
      >
        {detailId && renderPopover ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setDetailId(null)}
              className="inline-flex w-fit items-center gap-1 rounded px-1 py-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-tint-10 hover:text-foreground"
            >
              <ArrowLeft className="size-3" strokeWidth={2} />
              {backLabel}
            </button>
            {renderPopover(detailId, closeAll)}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-1.5">
              <span className="text-[12.5px] font-semibold text-foreground">{heading}</span>
              <span className="tnum rounded-full bg-muted px-2 py-px text-[11px] font-medium text-muted-foreground">
                {events.length} {events.length === 1 ? noun : `${noun}s`}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              {events.map((ev) => (
                <CalendarChip
                  key={ev.id}
                  event={ev}
                  focused={focusedId === ev.id}
                  tabIndex={0}
                  renderMenu={renderMenu}
                  onFocus={() => onFocusChip(ev.id)}
                  onActivate={(clicked) => {
                    onFocusChip(clicked.id)
                    if (renderPopover) {
                      setDetailId(clicked.id)
                    } else {
                      closeAll()
                      onActivateChip(clicked)
                    }
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
