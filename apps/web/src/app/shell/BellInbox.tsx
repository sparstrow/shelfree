/**
 * Top-bar reminders bell: trigger with live due badge (99+ cap, scale pulse on increase)
 * and a keyboard-navigable popover inbox of overdue and due reminders.
 * Renders the plain inert bell when the `reminders` module is switched off.
 */
import { useRouter } from '@tanstack/react-router'
import { AlertCircle, ArrowRight, Bell, Check, ChevronDown, Clock, ExternalLink } from 'lucide-react'
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useCompleteReminder, useDueReminders, useSnoozeReminder } from '@/data/queries/reminders'
import { useMe } from '@/data/queries/session'
import { useReminderSettings, useSettings } from '@/data/queries/settings'
import { isModuleOn } from '@/domain/modules-capabilities'
import {
  bellBadge,
  formatDueStamp,
  timedSnoozePresets,
} from '@/domain/reminder-delivery'
import { recordPath, targetLabel } from '@/domain/reminder-targets'
import {
  type ReminderRow,
  SNOOZE_PRESET_LABELS,
  type TimedSnoozePreset,
  effectiveDue,
  isOverdue,
  resolveDefaultTime,
  resolveSnooze,
  sortReminders,
  toLocalStamp,
} from '@/domain/reminders'
import { isTypingTarget } from '@/lib/keyboard'
import { cn } from '@/lib/utils'
import { useBellStore } from './bell-store'
import { showNextReminderToast } from './reminder-toast'

const bellButtonClass =
  'hover-lift relative flex size-8 items-center justify-center rounded-lg border-0 bg-transparent text-muted-foreground hover:bg-tint-16 hover:text-foreground'

const rowActionClass =
  'hover-lift inline-flex h-7 items-center justify-center gap-0.5 rounded-md border border-transparent bg-transparent px-1.5 text-muted-foreground transition-colors duration-[120ms] hover:border-border hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-35'

const OTHER_DIALOG = '[role="dialog"]:not([data-bell-inbox]), [role="alertdialog"]'

/** The current local stamp, refreshed every `everyMs` (keeps render pure: no `new Date()` during render). */
function useNowStamp(everyMs: number) {
  const [now, setNow] = useState(() => toLocalStamp(new Date()))
  useEffect(() => {
    const id = window.setInterval(() => setNow(toLocalStamp(new Date())), everyMs)
    return () => window.clearInterval(id)
  }, [everyMs])
  return now
}

function PlainBell() {
  return (
    <button
      type="button"
      title="Notifications"
      aria-label="Notifications"
      className={bellButtonClass}
    >
      <Bell className="size-[17px]" strokeWidth={1.9} />
    </button>
  )
}

function RemindersBell() {
  const router = useRouter()
  const open = useBellStore((s) => s.open)
  const setOpen = useBellStore((s) => s.setOpen)
  const toggle = useBellStore((s) => s.toggle)

  const dueQuery = useDueReminders()
  const now = useNowStamp(30_000)
  const me = useMe().data
  const reminderSettings = useReminderSettings()
  const snoozeReminder = useSnoozeReminder()
  const completeReminder = useCompleteReminder()

  const rows = useMemo<ReminderRow[]>(
    () => sortReminders(dueQuery.data ?? []) as ReminderRow[],
    [dueQuery.data],
  )
  const count = rows.length
  const badge = bellBadge(count)

  const presets = useMemo<readonly TimedSnoozePreset[]>(() => {
    const timed = timedSnoozePresets(reminderSettings.snoozePresets)
    return timed.length > 0 ? timed : ['1h']
  }, [reminderSettings.snoozePresets])

  const [activeIndex, setActiveIndex] = useState(0)
  const [snoozeRowNo, setSnoozeRowNo] = useState<string | null>(null)
  const [pulsing, setPulsing] = useState(false)

  const prevCountRef = useRef<number | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<(HTMLDivElement | null)[]>([])
  const navigatingRef = useRef(false)

  const safeActiveIndex = rows.length === 0 ? -1 : Math.min(activeIndex, rows.length - 1)

  // Scale pulse on the badge whenever the due count increases.
  useEffect(() => {
    if (dueQuery.data === undefined) return
    const prev = prevCountRef.current
    prevCountRef.current = count
    if (prev !== null && count > prev) {
      setPulsing(true)
      const id = window.setTimeout(() => setPulsing(false), 320)
      return () => window.clearTimeout(id)
    }
  }, [count, dueQuery.data])

  // Reset selection whenever the inbox opens or closes (state adjusted during render, not in an effect).
  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    setSnoozeRowNo(null)
    if (open) setActiveIndex(0)
  }

  // Refresh due rows whenever the inbox opens.
  const refetchDue = dueQuery.refetch
  useEffect(() => {
    if (open) void refetchDue()
  }, [open, refetchDue])

  // Keep the keyboard-active row scrolled into view.
  useEffect(() => {
    if (!open || safeActiveIndex < 0) return
    rowRefs.current[safeActiveIndex]?.scrollIntoView({ block: 'nearest' })
  }, [open, safeActiveIndex])

  // Global Alt+B toggles the bell inbox (ignored while typing or with another dialog open).
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (e.key.toLowerCase() !== 'b' && e.code !== 'KeyB') return
      if (isTypingTarget(e.target)) return
      if (document.querySelector(OTHER_DIALOG)) return
      e.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggle])

  const openRecord = (r: ReminderRow) => {
    if (r.orphanedAt) return
    navigatingRef.current = true
    setSnoozeRowNo(null)
    setOpen(false)
    router.history.push(recordPath(r.entityType, r.entityNo))
  }

  const handleSnooze = async (r: ReminderRow, preset: TimedSnoozePreset) => {
    setSnoozeRowNo(null)
    const defaultTime = resolveDefaultTime(me?.reminderDefaultTime, reminderSettings.defaultTime)
    const until = resolveSnooze(preset, toLocalStamp(new Date()), defaultTime)
    try {
      await snoozeReminder.mutateAsync({ no: r.no, until })
    } catch (e) {
      toast.error('Could not snooze reminder', {
        description: e instanceof Error ? e.message : 'Try again.',
      })
    }
  }

  const handleDone = async (r: ReminderRow) => {
    setSnoozeRowNo(null)
    try {
      const result = await completeReminder.mutateAsync(r.no)
      if (result.next) showNextReminderToast(result.next.dueAt)
    } catch (e) {
      toast.error('Could not complete reminder', {
        description: e instanceof Error ? e.message : 'Try again.',
      })
    }
  }

  const onPopoverKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (snoozeRowNo !== null) return
    if (e.metaKey || e.ctrlKey || e.altKey) return

    if (e.key === 'ArrowDown') {
      if (rows.length === 0) return
      e.preventDefault()
      setActiveIndex((i) => Math.min(Math.max(i, 0) + 1, rows.length - 1))
    } else if (e.key === 'ArrowUp') {
      if (rows.length === 0) return
      e.preventDefault()
      setActiveIndex((i) => Math.max(Math.min(i, rows.length - 1) - 1, 0))
    } else if (e.key === 'Enter') {
      if (e.target instanceof HTMLElement && e.target.closest('button, a')) return
      const active = safeActiveIndex >= 0 ? rows[safeActiveIndex] : undefined
      if (active && !active.orphanedAt) {
        e.preventDefault()
        openRecord(active)
      }
    } else if (e.key.toLowerCase() === 'd' && !e.shiftKey) {
      const active = safeActiveIndex >= 0 ? rows[safeActiveIndex] : undefined
      if (active) {
        e.preventDefault()
        void handleDone(active)
      }
    } else if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
      const active = safeActiveIndex >= 0 ? rows[safeActiveIndex] : undefined
      if (active) {
        e.preventDefault()
        setSnoozeRowNo(active.no)
      }
    }
  }

  const ariaLabel = count > 0 ? `Notifications, ${count} due` : 'Notifications'

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={`${ariaLabel} (Alt+B)`}
          aria-label={ariaLabel}
          aria-expanded={open}
          className={bellButtonClass}
        >
          <Bell className="size-[17px]" strokeWidth={1.9} />
          {badge && (
            <span
              aria-hidden="true"
              data-bell-badge=""
              className={cn(
                'tnum tabular-nums pointer-events-none absolute -top-0.5 -right-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-bold text-primary-foreground shadow-base transition-transform duration-200 motion-reduce:transition-none',
                pulsing ? 'scale-125 motion-reduce:scale-100' : 'scale-100',
              )}
            >
              {badge}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="bottom"
        sideOffset={8}
        collisionPadding={12}
        data-bell-inbox=""
        aria-label="Reminders"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          listRef.current?.focus()
        }}
        onCloseAutoFocus={(e) => {
          if (navigatingRef.current) {
            e.preventDefault()
            navigatingRef.current = false
          }
        }}
        onEscapeKeyDown={(e) => {
          if (snoozeRowNo !== null) {
            e.preventDefault()
            setSnoozeRowNo(null)
          }
        }}
        onFocusOutside={(e) => {
          if (snoozeRowNo !== null) e.preventDefault()
        }}
        onInteractOutside={(e) => {
          if (snoozeRowNo !== null) e.preventDefault()
        }}
        onKeyDown={onPopoverKeyDown}
        className="flex max-h-[min(460px,var(--radix-popover-content-available-height))] w-[360px] max-w-[calc(100vw-24px)] flex-col gap-0 overflow-hidden rounded-[10px] border border-border bg-card p-0 shadow-pop"
      >
        <div className="flex flex-none items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-foreground">Reminders</span>
            <span className="tnum tabular-nums rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
              {count}
            </span>
          </div>
        </div>

        <div
          ref={listRef}
          tabIndex={-1}
          role="list"
          aria-label="Due reminders"
          className="min-h-0 flex-1 overflow-y-auto outline-none"
        >
          {dueQuery.isLoading && rows.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">Loading…</div>
          ) : dueQuery.isError ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <div className="text-[12.5px] text-muted-foreground">Could not load reminders.</div>
              <button
                type="button"
                onClick={() => void dueQuery.refetch()}
                className="hover-lift rounded-md border border-border bg-card px-2.5 py-1 text-[12px] font-medium text-foreground hover:bg-tint-12"
              >
                Retry
              </button>
            </div>
          ) : rows.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-muted-foreground">Nothing due.</div>
          ) : (
            <div className="divide-y divide-border/70">
              {rows.map((r, index) => {
                const active = index === safeActiveIndex
                const orphaned = Boolean(r.orphanedAt)
                const overdue = isOverdue(r, now)
                const dueLabel = formatDueStamp(effectiveDue(r), now)
                const typeLabel = targetLabel(r.entityType)
                const cleanNotes = r.notes.replace(/\s+/g, ' ').trim()
                const snoozeOpen = snoozeRowNo === r.no

                return (
                  <div
                    key={r.no}
                    ref={(el) => {
                      rowRefs.current[index] = el
                    }}
                    role="listitem"
                    data-reminder-row={r.no}
                    data-active={active ? 'true' : undefined}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => {
                      setActiveIndex(index)
                      if (!orphaned) openRecord(r)
                    }}
                    className={cn(
                      'group/bell-row flex items-start gap-2 px-3.5 py-2.5 transition-colors duration-[120ms]',
                      !orphaned && 'cursor-pointer',
                      active ? 'bg-tint-10' : 'hover:bg-tint-7',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-1.5 text-[12px] leading-snug">
                        <span className="font-medium text-muted-foreground">{typeLabel}</span>
                        <span aria-hidden="true" className="text-muted-foreground/60">
                          ·
                        </span>
                        <span className="font-mono text-[12px] font-semibold text-foreground">{r.entityNo}</span>
                        {orphaned && <span className="text-[11.5px] text-muted-foreground">· deleted</span>}
                      </div>
                      {r.entityLabel && (
                        <div className="mt-0.5 truncate text-[12.5px] font-medium text-foreground">{r.entityLabel}</div>
                      )}
                      {r.notesHidden ? (
                        <div className="mt-0.5 truncate text-[12px] italic text-muted-foreground">Private note</div>
                      ) : (
                        cleanNotes && (
                          <div className="mt-0.5 truncate text-[12px] text-muted-foreground">{cleanNotes}</div>
                        )
                      )}
                      <div className="mt-1">
                        {overdue ? (
                          <span className="tnum tabular-nums inline-flex items-center gap-1 text-[11.5px] font-medium text-bad-fg">
                            <AlertCircle className="size-3 flex-none" strokeWidth={2} aria-hidden="true" />
                            Overdue · {dueLabel}
                          </span>
                        ) : (
                          <span className="tnum tabular-nums inline-flex items-center gap-1 text-[11.5px] font-medium text-warn-fg">
                            <Clock className="size-3 flex-none" strokeWidth={2} aria-hidden="true" />
                            Due · {dueLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex flex-none items-center gap-0.5 pt-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            disabled={orphaned}
                            onClick={() => openRecord(r)}
                            aria-label="Open record"
                            className={rowActionClass}
                          >
                            <ExternalLink className="size-3.5" strokeWidth={2} />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                          {orphaned ? 'Linked record deleted' : 'Open record (Enter)'}
                        </TooltipContent>
                      </Tooltip>

                      <DropdownMenu
                        open={snoozeOpen}
                        onOpenChange={(next) => {
                          setSnoozeRowNo(next ? r.no : null)
                          if (!next && open) {
                            window.requestAnimationFrame(() => listRef.current?.focus())
                          }
                        }}
                      >
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label="Snooze"
                                className={rowActionClass}
                              >
                                <Clock className="size-3.5" strokeWidth={2} />
                                <ChevronDown className="size-3 opacity-70" strokeWidth={2} />
                              </button>
                            </DropdownMenuTrigger>
                          </TooltipTrigger>
                          <TooltipContent side="top">Snooze (Z)</TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align="end" className="w-auto min-w-[156px]">
                          {presets.map((preset) => (
                            <DropdownMenuItem
                              key={preset}
                              onSelect={() => void handleSnooze(r, preset)}
                              className="text-[12.5px]"
                            >
                              {SNOOZE_PRESET_LABELS[preset]}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => void handleDone(r)}
                            aria-label="Done"
                            className={cn(rowActionClass, 'hover:border-ok-fg/40 hover:bg-ok-bg hover:text-ok-fg')}
                          >
                            <Check className="size-3.5" strokeWidth={2.2} />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top">Done (D)</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex flex-none items-center justify-end border-t border-border px-3 py-2">
          <a
            href="/reminders?view=overdue"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
              e.preventDefault()
              navigatingRef.current = true
              setSnoozeRowNo(null)
              setOpen(false)
              router.history.push('/reminders?view=overdue')
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-primary transition-colors duration-[120ms] hover:bg-primary-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            View all
            <ArrowRight className="size-3" strokeWidth={2} aria-hidden="true" />
          </a>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function BellInbox() {
  const modules = useSettings().data?.modules
  if (!isModuleOn(modules, 'reminders')) return <PlainBell />
  return <RemindersBell />
}
