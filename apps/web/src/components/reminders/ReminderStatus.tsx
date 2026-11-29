import { Bell, BellOff, CircleAlert, CircleCheck } from 'lucide-react'
import { StatusPill } from '@/components/StatusPill'
import type { Reminder } from '@/data/schemas'
import { type ReminderStatusKind, reminderStatusView } from './format'

const ICONS: Record<ReminderStatusKind, typeof Bell> = {
  overdue: CircleAlert,
  open: Bell,
  snoozed: BellOff,
  done: CircleCheck,
}

/** Reminder status as colour + icon + text: Open / Snoozed until … / Done / Overdue. */
export function ReminderStatus({
  reminder,
  now,
  className,
}: {
  reminder: Pick<Reminder, 'status' | 'dueAt' | 'snoozedUntil'>
  /** Wall-clock stamp (`workspaceNow()`, workspace time zone). */
  now: string
  className?: string
}) {
  const view = reminderStatusView(reminder, now)
  const Icon = ICONS[view.kind]
  return (
    <StatusPill
      label={view.label}
      tone={view.tone}
      icon={<Icon className="size-[11px] flex-none" strokeWidth={2.4} aria-hidden />}
      className={className}
    />
  )
}
