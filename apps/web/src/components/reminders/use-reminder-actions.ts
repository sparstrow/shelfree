import { toast } from 'sonner'
import {
  useCompleteReminder,
  useDeleteReminder,
  useReopenReminder,
  useRestoreReminders,
  useSnoozeReminder,
} from '@/data/queries/reminders'
import type { Reminder } from '@/data/schemas'
import type { ReminderRow } from '@/domain/reminders'
import { formatWhen } from './format'

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback
}

/** The reminder as stored (without the display-only `notesHidden`), for Undo. */
function plain(r: Reminder | ReminderRow): Reminder {
  const { notesHidden: _hidden, ...rest } = r as ReminderRow
  return rest
}

/**
 * Done / Snooze / Reopen / Delete on a reminder, with the same toasts everywhere (page, record panel, and
 * later the bell and the due-toasts). Each action resolves to whether it worked; a refusal (permission,
 * a past snooze time) is toasted here.
 *
 * - Done on a repeating reminder toasts `Next: Mon 8 Dec 09:00`; otherwise the toast offers Undo (reopen).
 * - Delete offers Undo (the reminder is put back exactly as it was).
 */
export function useReminderActions() {
  const complete = useCompleteReminder()
  const snooze = useSnoozeReminder()
  const reopen = useReopenReminder()
  const del = useDeleteReminder()
  const restore = useRestoreReminders()

  const done = async (r: Pick<Reminder, 'no'>): Promise<boolean> => {
    try {
      const result = await complete.mutateAsync(r.no)
      if (result.next) {
        toast('Marked done', { description: `Next: ${formatWhen(result.next.dueAt)}` })
      } else {
        toast('Marked done', {
          description: r.no,
          action: { label: 'Undo', onClick: () => reopen.mutate(r.no) },
        })
      }
      return true
    } catch (e) {
      toast.error('Could not mark it done', { description: messageOf(e, 'Try again.') })
      return false
    }
  }

  const snoozeUntil = async (r: Pick<Reminder, 'no'>, until: string): Promise<boolean> => {
    try {
      await snooze.mutateAsync({ no: r.no, until })
      toast('Snoozed', { description: `Until ${formatWhen(until)}` })
      return true
    } catch (e) {
      toast.error('Could not snooze it', { description: messageOf(e, 'Try again.') })
      return false
    }
  }

  const reopenIt = async (r: Pick<Reminder, 'no'>): Promise<boolean> => {
    try {
      await reopen.mutateAsync(r.no)
      toast('Reopened', { description: r.no })
      return true
    } catch (e) {
      toast.error('Could not reopen it', { description: messageOf(e, 'Try again.') })
      return false
    }
  }

  const remove = async (r: Reminder | ReminderRow): Promise<boolean> => {
    const before = plain(r)
    try {
      await del.mutateAsync(r.no)
      toast('Reminder deleted', {
        description: r.no,
        action: { label: 'Undo', onClick: () => restore.mutate([before]) },
      })
      return true
    } catch (e) {
      toast.error('Could not delete it', { description: messageOf(e, 'Try again.') })
      return false
    }
  }

  return {
    done,
    snooze: snoozeUntil,
    reopen: reopenIt,
    remove,
    restore: (rows: readonly (Reminder | ReminderRow)[]) => restore.mutate(rows.map(plain)),
    busy: complete.isPending || snooze.isPending || reopen.isPending || del.isPending,
  }
}
