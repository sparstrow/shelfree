import { useRouter } from '@tanstack/react-router'
import { BellOff, CalendarDays, Check, ExternalLink, List, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { TopBar } from '@/app/shell/TopBar'
import { useActivePage } from '@/app/shell/use-active-page'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { type CalendarEvent, CalendarView } from '@/components/calendar/CalendarView'
import { HelpTarget } from '@/components/help/HelpTarget'
import type { HelpEntry } from '@/components/help/types'
import { type ListAction, type ListPreview, type ListShortcut, ListPage } from '@/components/list-page/ListPage'
import { ReminderDialog } from '@/components/reminders/ReminderDialog'
import { ReminderStatus } from '@/components/reminders/ReminderStatus'
import { SnoozeDialog } from '@/components/reminders/SnoozeMenu'
import { PRIVATE_NOTE, formatDue, formatWhen, reminderStatusView } from '@/components/reminders/format'
import { useNowStamp } from '@/components/reminders/use-now'
import { useReminderActions } from '@/components/reminders/use-reminder-actions'
import { ContextMenuItem, ContextMenuSeparator } from '@/components/ui/context-menu'
import { useList } from '@/data/queries'
import {
  useDeleteReminder,
  useReminderActor,
  useReminders,
  useRescheduleReminder,
  useRestoreReminders,
} from '@/data/queries/reminders'
import { useMe } from '@/data/queries/session'
import { useReminderSettings, useSettings } from '@/data/queries/settings'
import { type CalendarScale, periodRange, slotOf } from '@/domain/calendar'
import { REGIONAL_DEFAULTS } from '@/domain/regional'
import { recordPath, targetLabel } from '@/domain/reminder-targets'
import {
  type CalendarTone,
  REMINDER_DELIVERY_LABELS,
  REMINDER_REPEAT_LABELS,
  REMINDER_VIEWS,
  REMINDER_VIEW_LABELS,
  type ReminderRow,
  type ReminderViewId,
  calendarTone,
  canEdit,
  effectiveDue,
  occurrencesInRange,
  resolveDefaultTime,
  stampDate,
} from '@/domain/reminders'
import { EM_DASH } from '@/lib/format'
import { OPEN_LAYER_SELECTOR, isTypingTarget } from '@/lib/keyboard'
import { cn } from '@/lib/utils'
import { remindersDataset } from './dataset'
import {
  REMINDER_DONE_SHORTCUT,
  REMINDER_EDIT_SHORTCUT,
  REMINDER_LAYOUT_SHORTCUT,
  REMINDER_NEW_SHORTCUT,
  REMINDER_OPEN_SHORTCUT,
  REMINDER_SNOOZE_SHORTCUT,
} from './shortcuts'

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

const LAYOUT_HELP: HelpEntry = {
  title: 'Layout',
  body: 'Switch between the sortable table and the month or week calendar. Shortcut: L.',
  options: [
    { value: 'list', label: 'List', desc: 'Sortable, filterable table with search, column filters and preview drawer.' },
    { value: 'calendar', label: 'Calendar', desc: 'Month or week schedule with drag rescheduling and repeating projections.' },
  ],
}

const TONE_LABEL: Record<CalendarTone, string> = {
  overdue: 'Overdue',
  open: 'Open',
  snoozed: 'Snoozed',
  done: 'Done',
}

function shortDayLabel(isoDate: string, nowStamp?: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  const base = `${d} ${SHORT_MONTHS[m - 1]}`
  const nowYear = nowStamp ? Number(stampDate(nowStamp).slice(0, 4)) : y
  return y === nowYear ? base : `${base} ${y}`
}

function monthNameOf(isoDate: string): string {
  const m = Number(isoDate.slice(5, 7))
  return FULL_MONTHS[m - 1] ?? ''
}

function parseEventId(id: string): { no: string; projectedStamp: string | null } {
  const idx = id.indexOf('@')
  return idx >= 0 ? { no: id.slice(0, idx), projectedStamp: id.slice(idx + 1) } : { no: id, projectedStamp: null }
}

const tabClass = (on: boolean) =>
  cn(
    'inline-flex h-[26px] flex-none items-center gap-1 rounded-[7px] border-0 px-3 text-xs font-semibold whitespace-nowrap transition-[background-color,color,box-shadow] duration-[140ms]',
    on
      ? 'bg-card text-foreground shadow-base'
      : 'bg-transparent text-muted-foreground hover:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] hover:text-foreground',
  )

const popActionClass =
  'hover-lift inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[12px] font-medium text-foreground hover:bg-tint-12 disabled:pointer-events-none disabled:opacity-45'

/** Mine · Overdue · Upcoming · Snoozed · Done · Assigned by me · All I can see — one `?view=` each. */
function ViewTabs({ view, onChange }: { view: ReminderViewId; onChange: (view: ReminderViewId) => void }) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = REMINDER_VIEWS[(REMINDER_VIEWS.indexOf(view) + step + REMINDER_VIEWS.length) % REMINDER_VIEWS.length]
    onChange(next)
    window.setTimeout(() => e.currentTarget.querySelector<HTMLElement>('[aria-selected="true"]')?.focus(), 0)
  }
  return (
    <div
      role="tablist"
      aria-label="Reminder views"
      onKeyDown={onKeyDown}
      className="flex min-w-0 gap-[3px] overflow-x-auto rounded-[10px] bg-muted p-[3px]"
    >
      {REMINDER_VIEWS.map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === view}
          tabIndex={id === view ? 0 : -1}
          onClick={() => onChange(id)}
          className={tabClass(id === view)}
        >
          {REMINDER_VIEW_LABELS[id]}
        </button>
      ))}
    </div>
  )
}

/** List | Calendar layout switch in the top bar (quiet help via `HelpTarget`). */
function LayoutSwitch({
  layout,
  onChange,
}: {
  layout: 'list' | 'calendar'
  onChange: (next: 'list' | 'calendar') => void
}) {
  return (
    <HelpTarget help={LAYOUT_HELP} label="Layout" current={layout} noInline className="flex-none">
      <div role="group" aria-label="Layout" className="flex flex-none gap-[3px] rounded-[10px] bg-muted p-[3px]">
        <button
          type="button"
          aria-pressed={layout === 'list'}
          title="List layout (L)"
          onClick={() => onChange('list')}
          className={tabClass(layout === 'list')}
        >
          <List className="size-3.5" strokeWidth={2} aria-hidden="true" />
          List
        </button>
        <button
          type="button"
          aria-pressed={layout === 'calendar'}
          title="Calendar layout (L)"
          onClick={() => onChange('calendar')}
          className={tabClass(layout === 'calendar')}
        >
          <CalendarDays className="size-3.5" strokeWidth={2} aria-hidden="true" />
          Calendar
        </button>
      </div>
    </HelpTarget>
  )
}

export interface RemindersPageProps {
  view: ReminderViewId
  onViewChange: (view: ReminderViewId) => void
  layout: 'list' | 'calendar'
  onLayoutChange: (layout: 'list' | 'calendar') => void
  scale: CalendarScale
  anchor: string
  onCalendarChange: (patch: { scale?: CalendarScale; anchor?: string }) => void
}

/**
 * Reminders ▸ Reminders — my reminders (or those I assigned, or everything I can see) in one of seven views,
 * shown either as a sortable table (`ListPage`) or a Month / Week schedule (`CalendarView`).
 */
export function RemindersPage({
  view,
  onViewChange,
  layout,
  onLayoutChange,
  scale,
  anchor,
  onCalendarChange,
}: RemindersPageProps) {
  const active = useActivePage()
  const router = useRouter()
  const reminders = useReminders(view)
  const actor = useReminderActor()
  const users = useList('users')
  const me = useMe().data
  const settings = useSettings().data
  const reminderSettings = useReminderSettings()
  const actions = useReminderActions()
  const deleteReminder = useDeleteReminder()
  const restoreReminders = useRestoreReminders()
  const rescheduleReminder = useRescheduleReminder()
  const now = useNowStamp()

  const [dialog, setDialog] = useState<{ open: boolean; reminder?: ReminderRow; initialDue?: string }>({ open: false })
  const [snoozing, setSnoozing] = useState<ReminderRow | null>(null)
  const [deleting, setDeleting] = useState<ReminderRow | null>(null)
  const [focusedChipId, setFocusedChipId] = useState<string | null>(null)

  const defaultTime = resolveDefaultTime(me?.reminderDefaultTime, reminderSettings.defaultTime)
  const scrollToMinutes = slotOf(`2000-01-01T${defaultTime}`).minutes
  const weekStart = settings?.regional.weekStart ?? REGIONAL_DEFAULTS.weekStart
  const focusedStampRef = useRef<string>(`${anchor}T${defaultTime}`)

  const userName = useMemo(() => {
    const byId = new Map((users.data ?? []).map((u) => [u.id, u.name]))
    return (id: string) => byId.get(id) ?? id
  }, [users.data])
  const assignees = useMemo(
    () => (users.data ?? []).filter((u) => u.status === 'Active').map((u) => u.name).sort((a, b) => a.localeCompare(b)),
    [users.data],
  )
  const dataset = useMemo(() => remindersDataset({ now, userName, assignees, view }), [now, userName, assignees, view])

  const may = useCallback((r: ReminderRow) => !!actor && canEdit(r, actor), [actor])
  /** Notes the person cannot read cannot be edited (the dialog would blank them). */
  const mayEdit = useCallback((r: ReminderRow) => may(r) && !r.notesHidden, [may])

  const openNew = useCallback(
    () =>
      setDialog({
        open: true,
        reminder: undefined,
        initialDue: layout === 'calendar' ? focusedStampRef.current : undefined,
      }),
    [layout],
  )
  const openCreateAt = useCallback((stamp: string) => setDialog({ open: true, reminder: undefined, initialDue: stamp }), [])
  const openEdit = useCallback((r: ReminderRow) => setDialog({ open: true, reminder: r, initialDue: undefined }), [])
  const openRecord = useCallback(
    (r: ReminderRow) => {
      if (!r.orphanedAt) router.history.push(recordPath(r.entityType, r.entityNo))
    },
    [router],
  )

  const rowsByNo = useMemo(() => new Map((reminders.data ?? []).map((r) => [r.no, r])), [reminders.data])

  const calendarEvents = useMemo<CalendarEvent[]>(() => {
    if (layout !== 'calendar' || !reminders.data) return []
    const { from, to } = periodRange(anchor, scale, weekStart)
    const out: CalendarEvent[] = []
    for (const r of reminders.data) {
      const title = r.orphanedAt ? '· deleted' : r.entityLabel || targetLabel(r.entityType)
      const due = effectiveDue(r)
      const dueDate = stampDate(due)
      if (dueDate >= from && dueDate <= to) {
        const tone = calendarTone(r, now)
        const time = due.slice(11, 16)
        out.push({
          id: r.no,
          start: due,
          title,
          code: r.entityNo,
          tone,
          muted: r.status === 'done',
          projected: false,
          draggable: may(r) && r.status !== 'done',
          ariaLabel: `${r.no} · ${r.entityNo}${r.orphanedAt ? ' · deleted' : ''} · ${shortDayLabel(dueDate, now)} ${time} · ${TONE_LABEL[tone]}`,
        })
      }
      const projected = occurrencesInRange(r, from, to)
      for (const stamp of projected) {
        const date = stampDate(stamp)
        const time = stamp.slice(11, 16)
        out.push({
          id: `${r.no}@${stamp}`,
          start: stamp,
          title,
          code: r.entityNo,
          tone: 'open',
          muted: false,
          projected: true,
          draggable: false,
          ariaLabel: `${r.no} · ${r.entityNo}${r.orphanedAt ? ' · deleted' : ''} · ${shortDayLabel(date, now)} ${time} · Projected`,
        })
      }
    }
    return out.sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
  }, [layout, reminders.data, anchor, scale, weekStart, now, may])

  const handleMove = useCallback(
    async (id: string, stamp: string) => {
      const { no, projectedStamp } = parseEventId(id)
      if (projectedStamp) return
      const r = rowsByNo.get(no)
      if (!r) return
      if (!may(r)) {
        toast.error('You can only change reminders you own or that are assigned to you.')
        return
      }
      if (r.status === 'done') {
        toast.error('A done reminder can’t be moved.')
        return
      }
      const { notesHidden: _hidden, ...previous } = r
      try {
        await rescheduleReminder.mutateAsync({ no: r.no, dueAt: stamp })
        const dateLabel = shortDayLabel(stampDate(stamp), now)
        const timeLabel = stamp.slice(11, 16)
        toast(`${r.no} moved to ${dateLabel}, ${timeLabel}`, {
          action: {
            label: 'Undo',
            onClick: () => restoreReminders.mutate([previous]),
          },
        })
      } catch (e) {
        toast.error('Could not move reminder', { description: e instanceof Error && e.message ? e.message : 'Try again.' })
      }
    },
    [rowsByNo, may, rescheduleReminder, now, restoreReminders],
  )

  const handleConfirmDelete = () => {
    const row = deleting
    if (!row) return
    setDeleting(null)
    if (focusedChipId === row.no) setFocusedChipId(null)
    void deleteReminder
      .mutateAsync(row.no)
      .then(() => {
        toast('Reminder deleted', {
          description: `${row.no} · ${row.entityNo}`,
          action: {
            label: 'Undo',
            onClick: () => {
              const { notesHidden: _hidden, ...stored } = row
              restoreReminders.mutate([stored])
            },
          },
        })
      })
      .catch(() => {
        toast('Could not delete the reminder', { description: 'Check your connection and try again.' })
      })
  }

  // N (new reminder, using focused day in calendar), L (toggle layout), and E/D/Z/O on focused chip in calendar mode.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target) || document.querySelector(OPEN_LAYER_SELECTOR)) return
      const key = e.key.toLowerCase()
      if (key === REMINDER_NEW_SHORTCUT.key) {
        e.preventDefault()
        openNew()
        return
      }
      if (key === REMINDER_LAYOUT_SHORTCUT.key) {
        e.preventDefault()
        onLayoutChange(layout === 'list' ? 'calendar' : 'list')
        return
      }
      if (layout !== 'calendar' || !focusedChipId) return
      const { no, projectedStamp } = parseEventId(focusedChipId)
      const r = rowsByNo.get(no)
      if (!r) return
      if (key === REMINDER_EDIT_SHORTCUT.key && mayEdit(r)) {
        e.preventDefault()
        openEdit(r)
      } else if (key === REMINDER_DONE_SHORTCUT.key && !projectedStamp && may(r) && r.status !== 'done') {
        e.preventDefault()
        void actions.done(r)
      } else if (key === REMINDER_SNOOZE_SHORTCUT.key && !projectedStamp && may(r) && r.status !== 'done') {
        e.preventDefault()
        setSnoozing(r)
      } else if (key === REMINDER_OPEN_SHORTCUT.key && !r.orphanedAt) {
        e.preventDefault()
        openRecord(r)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [layout, focusedChipId, rowsByNo, may, mayEdit, actions, openNew, openEdit, openRecord, onLayoutChange])

  const pageActions: ListAction<ReminderRow>[] = [
    { label: 'Edit', icon: Pencil, when: mayEdit, run: openEdit, inDrawer: true, title: 'Edit (E)' },
    { label: 'Done', icon: Check, when: (r) => may(r) && r.status !== 'done', run: (r) => void actions.done(r), inDrawer: true, title: 'Mark done (D)' },
    { label: 'Snooze…', icon: BellOff, when: (r) => may(r) && r.status !== 'done', run: setSnoozing, inDrawer: true, title: 'Snooze (Z)' },
    { label: 'Reopen', icon: RotateCcw, when: (r) => may(r) && r.status === 'done', run: (r) => void actions.reopen(r), inDrawer: true },
    { label: 'Open record', icon: ExternalLink, when: (r) => !r.orphanedAt, run: openRecord, title: 'Open record (O)' },
  ]

  const shortcuts: ListShortcut<ReminderRow>[] = [
    { ...REMINDER_EDIT_SHORTCUT, when: mayEdit, run: openEdit },
    { ...REMINDER_DONE_SHORTCUT, when: (r) => may(r) && r.status !== 'done', run: (r) => void actions.done(r) },
    { ...REMINDER_SNOOZE_SHORTCUT, when: (r) => may(r) && r.status !== 'done', run: setSnoozing },
    { ...REMINDER_OPEN_SHORTCUT, when: (r) => !r.orphanedAt, run: openRecord },
  ]

  const preview = (r: ReminderRow): ListPreview => {
    const status = reminderStatusView(r, now)
    const typeLabel = targetLabel(r.entityType)
    return {
      ariaLabel: `Reminder ${r.no}`,
      no: r.no,
      status: status.name,
      title: r.entityLabel || r.entityNo,
      subtitle: `${typeLabel} · ${r.entityNo}${r.orphanedAt ? ' · deleted' : ''}`,
      notice: r.orphanedAt ? `${r.entityNo} was deleted. This reminder was kept and still fires.` : undefined,
      beforeFacts: (
        <div className="px-[14px] pt-3 pb-1">
          {r.notesHidden ? (
            <p className="m-0 text-[12.5px] text-muted-foreground italic">{PRIVATE_NOTE}</p>
          ) : r.notes ? (
            <p className="m-0 text-[12.5px] leading-[1.55] break-words whitespace-pre-wrap text-foreground">{r.notes}</p>
          ) : (
            <p className="m-0 text-[12.5px] text-muted-foreground">No notes.</p>
          )}
          {!r.orphanedAt && (
            <button
              type="button"
              onClick={() => openRecord(r)}
              className="hover-lift mt-2.5 inline-flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] font-medium text-foreground hover:bg-tint-12"
            >
              <ExternalLink className="size-3" strokeWidth={2} />
              Open {typeLabel.toLowerCase()} {r.entityNo}
            </button>
          )}
        </div>
      ),
      facts: [
        { k: 'Record', v: `${typeLabel} · ${r.entityNo}${r.orphanedAt ? ' · deleted' : ''}` },
        { k: 'Due', v: formatDue(r.dueAt, now) },
        ...(r.status === 'snoozed' && r.snoozedUntil ? [{ k: 'Snoozed until', v: formatWhen(r.snoozedUntil, now) }] : []),
        { k: 'For', v: userName(r.assigneeId) },
        { k: 'Set by', v: userName(r.ownerId) },
        { k: 'Delivery', v: REMINDER_DELIVERY_LABELS[r.delivery] },
        { k: 'Repeat', v: r.repeat === 'never' ? 'Never' : `${REMINDER_REPEAT_LABELS[r.repeat]}${r.repeatUntil ? ` until ${r.repeatUntil}` : ''}` },
        ...(r.completedAt ? [{ k: 'Completed', v: formatDue(r.completedAt.slice(0, 16), now) }] : []),
        { k: 'Reminder', v: r.no },
      ].map((f) => ({ ...f, v: f.v || EM_DASH })),
    }
  }

  const renderChipPopover = (id: string, close: () => void) => {
    const { no, projectedStamp } = parseEventId(id)
    const r = rowsByNo.get(no)
    if (!r) return null
    const typeLabel = targetLabel(r.entityType)
    const path = recordPath(r.entityType, r.entityNo)
    const canDelete = may(r)

    return (
      <div className="flex flex-col gap-2.5 text-[12.5px]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[12px] font-semibold text-foreground">{r.no}</span>
          <ReminderStatus reminder={r} now={now} />
        </div>

        {projectedStamp && (
          <div className="rounded-md bg-muted px-2 py-1 text-[11.5px] text-muted-foreground">
            Projected for {formatDue(projectedStamp, now)} — showing current reminder
          </div>
        )}

        <div className="flex flex-col gap-0.5">
          <div className="text-[11px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">{typeLabel}</div>
          {r.orphanedAt ? (
            <div className="font-medium text-foreground">
              <span className="font-mono text-[12px]">{r.entityNo}</span>
              <span className="text-muted-foreground"> · deleted</span>
              {r.entityLabel ? <div className="text-[12px] text-muted-foreground">{r.entityLabel}</div> : null}
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              <a
                href={path}
                onClick={(e) => {
                  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  close()
                  openRecord(r)
                }}
                className="w-fit font-mono text-[12.5px] font-semibold text-primary underline-offset-2 hover:underline"
              >
                {r.entityNo}
              </a>
              {r.entityLabel && <div className="font-medium text-foreground">{r.entityLabel}</div>}
            </div>
          )}
        </div>

        <div className="border-t border-border pt-2">
          {r.notesHidden ? (
            <p className="m-0 text-muted-foreground italic">{PRIVATE_NOTE}</p>
          ) : r.notes ? (
            <p className="m-0 leading-[1.45] break-words whitespace-pre-wrap text-foreground">{r.notes}</p>
          ) : (
            <p className="m-0 text-muted-foreground">No notes.</p>
          )}
        </div>

        <dl className="m-0 flex flex-col gap-1 border-t border-border pt-2 text-[12px]">
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Due</dt>
            <dd className="tnum m-0 font-medium text-foreground">{formatDue(r.dueAt, now)}</dd>
          </div>
          {r.status === 'snoozed' && r.snoozedUntil && (
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Snoozed until</dt>
              <dd className="tnum m-0 font-medium text-foreground">{formatWhen(r.snoozedUntil, now)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Assignee</dt>
            <dd className="m-0 font-medium text-foreground">{userName(r.assigneeId)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Repeat</dt>
            <dd className="m-0 font-medium text-foreground">
              {r.repeat === 'never' ? 'Never' : `${REMINDER_REPEAT_LABELS[r.repeat]}${r.repeatUntil ? ` until ${r.repeatUntil}` : ''}`}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
          {!r.orphanedAt && (
            <button
              type="button"
              onClick={() => {
                close()
                openRecord(r)
              }}
              className={popActionClass}
              title="Open record (O)"
            >
              <ExternalLink className="size-3" strokeWidth={2} />
              Open record
            </button>
          )}
          {mayEdit(r) && (
            <button
              type="button"
              onClick={() => {
                close()
                openEdit(r)
              }}
              className={popActionClass}
              title="Edit (E)"
            >
              <Pencil className="size-3" strokeWidth={2} />
              Edit
            </button>
          )}
          {!projectedStamp && may(r) && r.status !== 'done' && (
            <>
              <button
                type="button"
                onClick={() => {
                  close()
                  void actions.done(r)
                }}
                className={popActionClass}
                title="Mark done (D)"
              >
                <Check className="size-3" strokeWidth={2.2} />
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  close()
                  setSnoozing(r)
                }}
                className={popActionClass}
                title="Snooze (Z)"
              >
                <BellOff className="size-3" strokeWidth={2} />
                Snooze…
              </button>
            </>
          )}
          {!projectedStamp && may(r) && r.status === 'done' && (
            <button
              type="button"
              onClick={() => {
                close()
                void actions.reopen(r)
              }}
              className={popActionClass}
            >
              <RotateCcw className="size-3" strokeWidth={2} />
              Reopen
            </button>
          )}
          {!projectedStamp && canDelete && (
            <button
              type="button"
              onClick={() => {
                close()
                setDeleting(r)
              }}
              className={cn(popActionClass, 'ml-auto hover:border-bad-fg hover:bg-bad-bg hover:text-bad-fg')}
              aria-label={`Delete reminder ${r.no}`}
              title="Delete"
            >
              <Trash2 className="size-3" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>
    )
  }

  const renderChipMenu = (id: string) => {
    const { no, projectedStamp } = parseEventId(id)
    const r = rowsByNo.get(no)
    if (!r) return null
    return (
      <>
        {!r.orphanedAt && (
          <ContextMenuItem className="gap-2 text-[12.5px]" onSelect={() => openRecord(r)}>
            <ExternalLink className="size-3.5" strokeWidth={2} />
            Open record
          </ContextMenuItem>
        )}
        {mayEdit(r) && (
          <ContextMenuItem className="gap-2 text-[12.5px]" onSelect={() => openEdit(r)}>
            <Pencil className="size-3.5" strokeWidth={2} />
            Edit
          </ContextMenuItem>
        )}
        {!projectedStamp && may(r) && r.status !== 'done' && (
          <>
            <ContextMenuItem className="gap-2 text-[12.5px]" onSelect={() => void actions.done(r)}>
              <Check className="size-3.5" strokeWidth={2} />
              Done
            </ContextMenuItem>
            <ContextMenuItem className="gap-2 text-[12.5px]" onSelect={() => setSnoozing(r)}>
              <BellOff className="size-3.5" strokeWidth={2} />
              Snooze…
            </ContextMenuItem>
          </>
        )}
        {!projectedStamp && may(r) && r.status === 'done' && (
          <ContextMenuItem className="gap-2 text-[12.5px]" onSelect={() => void actions.reopen(r)}>
            <RotateCcw className="size-3.5" strokeWidth={2} />
            Reopen
          </ContextMenuItem>
        )}
        {!projectedStamp && may(r) && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" className="gap-2 text-[12.5px]" onSelect={() => setDeleting(r)}>
              <Trash2 className="size-3.5" strokeWidth={2} />
              Delete
            </ContextMenuItem>
          </>
        )}
      </>
    )
  }

  const topBarExtra = (
    <div className="flex min-w-0 items-center gap-2">
      <ViewTabs view={view} onChange={onViewChange} />
      <LayoutSwitch layout={layout} onChange={onLayoutChange} />
    </div>
  )

  const calendarEmptyText =
    scale === 'month'
      ? `No ${view === 'mine' ? '' : `${REMINDER_VIEW_LABELS[view].toLowerCase()} `}reminders in ${monthNameOf(anchor)}. Click a day to add one.`
      : `No ${view === 'mine' ? '' : `${REMINDER_VIEW_LABELS[view].toLowerCase()} `}reminders this week. Click a slot to add one.`

  return (
    <>
      {layout === 'list' ? (
        <ListPage
          pageLabel={active.kind === 'other' ? 'Reminders' : undefined}
          dataset={dataset}
          rows={reminders.data}
          isLoading={reminders.isPending}
          error={reminders.error}
          onRefresh={() => reminders.refetch()}
          create={{ label: 'New reminder', run: openNew }}
          actions={pageActions}
          shortcuts={shortcuts}
          preview={preview}
          remove={{
            blockedReason: (r) => (may(r) ? null : 'Only the owner, the assignee or an admin can delete a reminder.'),
            describe: (r) => `${r.no} · ${r.entityNo}`,
            run: (r) => deleteReminder.mutateAsync(r.no),
            undo: (r) => {
              const { notesHidden: _hidden, ...stored } = r
              restoreReminders.mutate([stored])
            },
          }}
          topBarExtra={topBarExtra}
          gridKey={view}
          emptyText={view === 'mine' ? 'No reminders. Press N to add one.' : `No ${REMINDER_VIEW_LABELS[view].toLowerCase()} reminders.`}
        />
      ) : (
        <>
          <TopBar
            pageLabel={active.kind === 'other' ? 'Reminders' : undefined}
            count={reminders.data?.length}
            countTitle={
              reminders.data
                ? `${reminders.data.length} ${reminders.data.length === 1 ? 'reminder' : 'reminders'}`
                : undefined
            }
            newLabel="New reminder"
            onNew={openNew}
          >
            {topBarExtra}
          </TopBar>
          <CalendarView
            events={calendarEvents}
            scale={scale}
            anchor={anchor}
            weekStart={weekStart}
            now={now}
            scrollToMinutes={scrollToMinutes}
            isLoading={reminders.isPending || (reminders.data === undefined && !reminders.error)}
            error={reminders.error}
            onRetry={() => void reminders.refetch()}
            emptyText={calendarEmptyText}
            noun="reminder"
            onScaleChange={(nextScale) => onCalendarChange({ scale: nextScale })}
            onAnchorChange={(nextAnchor) => onCalendarChange({ anchor: nextAnchor })}
            onCreate={openCreateAt}
            renderPopover={renderChipPopover}
            renderMenu={renderChipMenu}
            onMove={(id, stamp) => void handleMove(id, stamp)}
            focusedId={focusedChipId}
            onFocusChange={setFocusedChipId}
            onFocusedStampChange={(stamp) => {
              focusedStampRef.current = stamp
            }}
          />
        </>
      )}

      <ReminderDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((cur) => ({ ...cur, open }))}
        reminder={dialog.reminder}
        initialDue={dialog.initialDue}
      />
      <SnoozeDialog
        open={!!snoozing}
        onOpenChange={(open) => !open && setSnoozing(null)}
        heading={snoozing ? `${snoozing.no} · ${snoozing.entityNo}` : undefined}
        onSnooze={(until) => (snoozing ? actions.snooze(snoozing, until) : undefined)}
      />
      <ConfirmDialog
        open={!!deleting}
        danger
        title="Delete this reminder?"
        description={
          <>
            {deleting ? `${deleting.no} · ${deleting.entityNo}` : ''} will be removed. You can undo this right after deleting.
          </>
        }
        confirmLabel="Delete reminder"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}
