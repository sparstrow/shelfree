import { useRouter } from '@tanstack/react-router'
import type { MouseEvent } from 'react'
import { ReminderStatus } from '@/components/reminders/ReminderStatus'
import { formatDue, reminderStatusView } from '@/components/reminders/format'
import { recordPath, targetLabel } from '@/domain/reminder-targets'
import type { ReminderRow } from '@/domain/reminders'
import { cn } from '@/lib/utils'

/** Due: date · time, in the bad tone once it is overdue (the status column says why in words). */
export function DueCell({ row, now }: { row: ReminderRow; now: string }) {
  const overdue = reminderStatusView(row, now).kind === 'overdue'
  return (
    <span className={cn('tnum truncate text-[12.5px]', overdue && 'font-semibold text-bad-fg', row.status === 'done' && 'text-muted-foreground')}>
      {formatDue(row.dueAt, now)}
    </span>
  )
}

/** Status: colour + icon + text (Open / Snoozed until … / Overdue / Done). */
export function StatusCell({ row, now }: { row: ReminderRow; now: string }) {
  return <ReminderStatus reminder={row} now={now} />
}

/** Record: type, the record's number as a link (plain `· deleted` text when its record is gone), its title. */
export function RecordCell({ row }: { row: ReminderRow }) {
  const router = useRouter()
  const type = targetLabel(row.entityType)
  if (row.orphanedAt) {
    // The record was deleted: plain text, nothing to open.
    return (
      <span className="flex min-w-0 items-baseline gap-2 text-[12.5px]" title={`${type} ${row.entityNo} was deleted`}>
        <span className="flex-none text-muted-foreground">{type}</span>
        <span className="flex-none font-mono text-xs">{row.entityNo}</span>
        <span className="truncate text-muted-foreground">· deleted</span>
      </span>
    )
  }
  const path = recordPath(row.entityType, row.entityNo)
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    // Keep the click from selecting the row; a plain click navigates in the app, modified clicks keep the browser's behaviour.
    e.stopPropagation()
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    router.history.push(path)
  }
  return (
    <span className="flex min-w-0 items-baseline gap-2 text-[12.5px]">
      <span className="flex-none text-muted-foreground">{type}</span>
      <a
        href={path}
        onClick={open}
        onDoubleClick={(e) => e.stopPropagation()}
        title={`Open ${type.toLowerCase()} ${row.entityNo}`}
        className="flex-none rounded-sm font-mono text-xs text-primary underline-offset-2 transition-colors duration-[120ms] hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {row.entityNo}
      </a>
      {row.entityLabel && <span className="truncate text-muted-foreground">{row.entityLabel}</span>}
    </span>
  )
}
