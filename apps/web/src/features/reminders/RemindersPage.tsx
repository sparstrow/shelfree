import { useRouter } from '@tanstack/react-router'
import { BellOff, Check, ExternalLink, Pencil, RotateCcw } from 'lucide-react'
import { type KeyboardEvent, useEffect, useMemo, useState } from 'react'
import { useActivePage } from '@/app/shell/use-active-page'
import { type ListAction, type ListPreview, type ListShortcut, ListPage } from '@/components/list-page/ListPage'
import { ReminderDialog } from '@/components/reminders/ReminderDialog'
import { SnoozeDialog } from '@/components/reminders/SnoozeMenu'
import { formatDue, formatWhen, reminderStatusView, PRIVATE_NOTE } from '@/components/reminders/format'
import { useNowStamp } from '@/components/reminders/use-now'
import { useReminderActions } from '@/components/reminders/use-reminder-actions'
import { useList } from '@/data/queries'
import { useDeleteReminder, useReminderActor, useReminders, useRestoreReminders } from '@/data/queries/reminders'
import { recordPath, targetLabel } from '@/domain/reminder-targets'
import {
  REMINDER_DELIVERY_LABELS,
  REMINDER_REPEAT_LABELS,
  REMINDER_VIEWS,
  REMINDER_VIEW_LABELS,
  type ReminderRow,
  type ReminderViewId,
  canEdit,
} from '@/domain/reminders'
import { EM_DASH } from '@/lib/format'
import { isTypingTarget } from '@/lib/keyboard'
import { cn } from '@/lib/utils'
import { remindersDataset } from './dataset'
import {
  REMINDER_DONE_SHORTCUT,
  REMINDER_EDIT_SHORTCUT,
  REMINDER_NEW_SHORTCUT,
  REMINDER_OPEN_SHORTCUT,
  REMINDER_SNOOZE_SHORTCUT,
} from './shortcuts'

/** Layers that own the keyboard while open (same list `ListPage` uses): the page keys stay quiet under them. */
const OPEN_LAYER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="popover-content"]'

const tabClass = (on: boolean) =>
  cn(
    'inline-flex h-[26px] flex-none items-center rounded-[7px] border-0 px-3 text-xs font-semibold whitespace-nowrap transition-[background-color,color,box-shadow] duration-[140ms]',
    on
      ? 'bg-card text-foreground shadow-base'
      : 'bg-transparent text-muted-foreground hover:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] hover:text-foreground',
  )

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
      className="mr-1 flex min-w-0 gap-[3px] overflow-x-auto rounded-[10px] bg-muted p-[3px]"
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

export interface RemindersPageProps {
  view: ReminderViewId
  onViewChange: (view: ReminderViewId) => void
}

/**
 * Reminders ▸ Reminders — my reminders (or those I assigned, or everything I can see) in one of seven views.
 *
 * Exceptions to the list template, each an option rather than a copy:
 * - **No `editor`.** One editing UI serves the page and every record panel, so New / Edit open the shared
 *   `ReminderDialog` (record picker, date, time, notes, assignee, delivery, repeat) instead of the drawer
 *   form. The drawer is a read-only `preview`; `N` is handled here because the template only binds it with `editor`.
 * - **No `recordPath`.** An orphaned reminder has no page to open, so *Open record* (key `O`) is a page action
 *   that is disabled for it; Enter / double-click open the drawer.
 * - The grid's `render` option draws Due, Record (a real link) and Status (colour + icon + text).
 */
export function RemindersPage({ view, onViewChange }: RemindersPageProps) {
  const active = useActivePage()
  const router = useRouter()
  const reminders = useReminders(view)
  const actor = useReminderActor()
  const users = useList('users')
  const actions = useReminderActions()
  const deleteReminder = useDeleteReminder()
  const restoreReminders = useRestoreReminders()
  const now = useNowStamp()

  const [dialog, setDialog] = useState<{ open: boolean; reminder?: ReminderRow }>({ open: false })
  const [snoozing, setSnoozing] = useState<ReminderRow | null>(null)

  const userName = useMemo(() => {
    const byId = new Map((users.data ?? []).map((u) => [u.id, u.name]))
    return (id: string) => byId.get(id) ?? id
  }, [users.data])
  const assignees = useMemo(
    () => (users.data ?? []).filter((u) => u.status === 'Active').map((u) => u.name).sort((a, b) => a.localeCompare(b)),
    [users.data],
  )
  const dataset = useMemo(() => remindersDataset({ now, userName, assignees, view }), [now, userName, assignees, view])

  const may = (r: ReminderRow) => !!actor && canEdit(r, actor)
  /** Notes the person cannot read cannot be edited (the dialog would blank them). */
  const mayEdit = (r: ReminderRow) => may(r) && !r.notesHidden
  const openNew = () => setDialog({ open: true, reminder: undefined })
  const openEdit = (r: ReminderRow) => setDialog({ open: true, reminder: r })
  const openRecord = (r: ReminderRow) => {
    if (!r.orphanedAt) router.history.push(recordPath(r.entityType, r.entityNo))
  }

  // N — a new reminder, from anywhere on the page (the other keys act on the active row, below).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== REMINDER_NEW_SHORTCUT.key || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target) || document.querySelector(OPEN_LAYER)) return
      e.preventDefault()
      setDialog({ open: true, reminder: undefined })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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

  return (
    <>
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
        topBarExtra={<ViewTabs view={view} onChange={onViewChange} />}
        gridKey={view}
        emptyText={view === 'mine' ? 'No reminders. Press N to add one.' : `No ${REMINDER_VIEW_LABELS[view].toLowerCase()} reminders.`}
      />
      <ReminderDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((cur) => ({ ...cur, open }))}
        reminder={dialog.reminder}
      />
      <SnoozeDialog
        open={!!snoozing}
        onOpenChange={(open) => !open && setSnoozing(null)}
        heading={snoozing ? `${snoozing.no} · ${snoozing.entityNo}` : undefined}
        onSnooze={(until) => (snoozing ? actions.snooze(snoozing, until) : undefined)}
      />
    </>
  )
}
