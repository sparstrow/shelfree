import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { HelpTarget } from '@/components/help/HelpTarget'
import { Skeleton } from '@/components/ui/skeleton'
import { useList } from '@/data/queries'
import { useReminderActor, useRecordReminders } from '@/data/queries/reminders'
import type { ReminderRow as ReminderRowData } from '@/domain/reminders'
import { cn } from '@/lib/utils'
import { REMINDER_HELP } from './help'
import { ReminderDialog } from './ReminderDialog'
import { ReminderRow } from './ReminderRow'
import { useReminderActions } from './use-reminder-actions'
import { useNowStamp } from './use-now'

export interface RemindersPanelProps {
  /** Registry key of the record's type (`purchaseOrder`, `vendor` …) — see `domain/reminder-targets.ts`. */
  entityType: string
  /** The record's own number, e.g. `PO00001`. */
  entityNo: string
  /** What to call the record when it cannot be read (e.g. its title). Optional. */
  entityLabel?: string
  className?: string
}

/**
 * Every reminder on one record: open and snoozed first (due soonest first), then *Show N done*. Add opens the
 * reminder dialog with the record fixed. Mounted by the templates when a page passes `reminders`; also usable
 * on its own. Notes of reminders that are neither yours nor assigned to you read *Private note*.
 */
export function RemindersPanel({ entityType, entityNo, entityLabel, className }: RemindersPanelProps) {
  const reminders = useRecordReminders(entityType, entityNo)
  const actor = useReminderActor()
  const users = useList('users')
  const actions = useReminderActions()
  const now = useNowStamp()
  const [showDone, setShowDone] = useState(false)
  // The reminder being edited stays set while the dialog fades out, so its title does not flip to "New".
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ReminderRowData | undefined>(undefined)

  const userName = useMemo(() => {
    const byId = new Map((users.data ?? []).map((u) => [u.id, u.name]))
    return (id: string) => byId.get(id) ?? id
  }, [users.data])

  const rows = reminders.data ?? []
  const live = rows.filter((r) => r.status !== 'done')
  const done = rows.filter((r) => r.status === 'done')
  const visible = showDone ? [...live, ...done] : live
  const loading = reminders.isPending || (!actor && !reminders.error)

  return (
    <section aria-label="Reminders" className={cn('flex min-h-0 flex-col gap-[11px]', className)} data-reminders-panel={entityNo}>
      <div className="flex flex-wrap items-center gap-[9px]">
        <HelpTarget help={REMINDER_HELP.panel} noInline>
          <span className="text-[11px] font-semibold tracking-[0.05em] text-muted-foreground">REMINDERS</span>
        </HelpTarget>
        {!loading && !reminders.error && (
          <span className="tnum rounded-full bg-neutral-bg px-2 py-px text-[11px] font-semibold whitespace-nowrap text-muted-foreground">
            {live.length === 1 ? '1 open' : `${live.length} open`}
          </span>
        )}
        <span className="flex-1" />
        {done.length > 0 && (
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            aria-pressed={showDone}
            className="h-6 rounded-full border border-border bg-transparent px-[10px] text-[11px] font-semibold text-muted-foreground transition-colors duration-[140ms] hover:bg-tint-10 hover:text-foreground"
          >
            {showDone ? 'Hide' : 'Show'} {done.length} done
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setEditing(undefined)
            setDialogOpen(true)
          }}
          disabled={!actor}
          title="Add a reminder for this record (Shift + R)"
          className="hover-lift inline-flex h-[26px] items-center gap-1 rounded-md border border-border bg-card px-2 text-[12px] font-medium text-foreground hover:bg-tint-12 disabled:pointer-events-none disabled:opacity-45"
        >
          <Plus className="size-3" strokeWidth={2.4} />
          Add reminder
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col gap-2" role="status" aria-label="Loading reminders">
          <Skeleton className="h-[52px] w-full rounded-lg" />
          <Skeleton className="h-[52px] w-full rounded-lg" />
        </div>
      ) : reminders.error ? (
        <div role="alert" className="flex items-center gap-3 rounded-lg bg-bad-bg px-3 py-2.5 text-[12.5px] text-bad-fg">
          <span className="flex-1 font-medium">Could not load the reminders.</span>
          <button
            type="button"
            onClick={() => void reminders.refetch()}
            className="hover-lift h-[26px] rounded-md border border-bad-fg bg-transparent px-2.5 text-[12px] font-semibold text-bad-fg hover:bg-bad-bg"
          >
            Try again
          </button>
        </div>
      ) : visible.length === 0 ? (
        <p className="m-0 py-2 text-[12.5px] text-muted-foreground">
          {rows.length === 0 ? 'No reminders on this record.' : 'No open reminders on this record.'}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
          {visible.map((r) => (
            <ReminderRow
              key={r.no}
              reminder={r}
              now={now}
              actor={actor}
              userName={userName}
              actions={actions}
              onEdit={(reminder) => {
                setEditing(reminder)
                setDialogOpen(true)
              }}
            />
          ))}
        </ul>
      )}

      <ReminderDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        target={{ entityType, entityNo, label: entityLabel }}
        reminder={editing}
      />
    </section>
  )
}
