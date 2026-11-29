import { type ReactNode, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useOpenRemindersOn, useOrphanReminders, useRemoveRemindersFor, useRestoreReminders } from '@/data/queries/reminders'
import type { Reminder } from '@/data/schemas'
import { targetLabel } from '@/domain/reminder-targets'
import { bulkDeleteDialogText, othersKeptText } from '@/domain/reminders'
import { ReminderDeleteDialog } from './ReminderDeleteDialog'

/** What to do with a record's open reminders when the record is deleted. */
export type ReminderDeleteChoice = 'keep' | 'delete'

/** The records about to be deleted. */
export interface ReminderDeleteRequest {
  /** Registry key of the record type (`purchaseOrder` …). */
  entityType: string
  /** The records' own numbers. */
  nos: readonly string[]
  /** Plural name for several records (`purchase orders`); the singular comes from the registry label. */
  nounPlural?: string
}

/** The answer to `ask`: `proceed` false = the person cancelled, nothing may be deleted. `choice` is null when no reminder is open. */
export interface ReminderDeleteAnswer {
  proceed: boolean
  choice: ReminderDeleteChoice | null
}

interface Asking {
  title: string
  plural: boolean
  term: string
  /** Other people's open reminders on the records, which always stay (orphaned): `null` when there are none. */
  othersNote: string | null
}

/**
 * The delete-with-reminders flow, for any page that passes `reminders` to a template.
 *
 * Only the open reminders the person deleting may change (their own, assigned to them, or any for an admin) are
 * counted and decided; other people's always stay, orphaned, and the dialog says how many.
 *
 * 1. `ask(request)` — if any of the records has open reminders, shows *“PO00001 has 2 open reminders. What
 *    should happen to them?”* (Keep / Delete with <record> / Cancel) and resolves with the answer; with none, it
 *    resolves at once with `choice: null`. The page then shows its usual confirm.
 * 2. After the records are deleted, `apply(request, choice)` orphans or removes the reminders and resolves with
 *    an `undo` for them. Reminders already done always stay, as orphaned history (so `apply` runs for `null` too).
 *
 * Render `dialog` once in the page. Cancel at either step changes nothing.
 */
export function useReminderDeleteGuard() {
  const openOn = useOpenRemindersOn()
  const orphan = useOrphanReminders()
  const removeFor = useRemoveRemindersFor()
  const restore = useRestoreReminders()
  const [asking, setAsking] = useState<Asking | null>(null)
  const [open, setOpen] = useState(false)
  const settle = useRef<((answer: ReminderDeleteAnswer) => void) | null>(null)

  const finish = (answer: ReminderDeleteAnswer) => {
    setOpen(false)
    const resolve = settle.current
    settle.current = null
    resolve?.(answer)
  }

  const ask = async (request: ReminderDeleteRequest): Promise<ReminderDeleteAnswer> => {
    let all: { no: string; entityNo: string; yours: boolean }[] = []
    try {
      all = await openOn(request.entityType, request.nos)
    } catch {
      // The reminders could not be read: carry on with the usual confirm; `apply` still keeps them as orphans.
      return { proceed: true, choice: null }
    }
    // Only the person's own reminders are theirs to decide; nothing of theirs open → no question, the rest stay.
    const found = all.filter((r) => r.yours)
    if (found.length === 0) return { proceed: true, choice: null }
    const withOpen = [...new Set(found.map((r) => r.entityNo))]
    const label = targetLabel(request.entityType).toLowerCase()
    const many = request.nos.length > 1
    setAsking({
      title: bulkDeleteDialogText(withOpen, found.length, request.nounPlural ?? `${label}s`),
      plural: found.length > 1,
      term: many ? (request.nounPlural ?? `${label}s`) : label,
      othersNote: othersKeptText(all.length - found.length),
    })
    setOpen(true)
    return new Promise((resolve) => {
      settle.current = resolve
    })
  }

  const apply = async (request: ReminderDeleteRequest, choice: ReminderDeleteChoice | null): Promise<() => void> => {
    const back: Reminder[] = []
    try {
      for (const entityNo of request.nos) {
        const key = { entityType: request.entityType, entityNo }
        if (choice === 'delete') {
          const { removed, orphanedBefore } = await removeFor.mutateAsync(key)
          back.push(...removed, ...orphanedBefore)
        } else {
          back.push(...(await orphan.mutateAsync(key)))
        }
      }
    } catch {
      toast.error('Could not update the reminders', { description: 'The record was deleted; check Reminders.' })
    }
    return () => {
      if (back.length) restore.mutate(back)
    }
  }

  const dialog: ReactNode = (
    <ReminderDeleteDialog
      open={open}
      title={asking?.title ?? ''}
      plural={asking?.plural ?? false}
      term={asking?.term ?? ''}
      othersNote={asking?.othersNote ?? null}
      onKeep={() => finish({ proceed: true, choice: 'keep' })}
      onDelete={() => finish({ proceed: true, choice: 'delete' })}
      onCancel={() => finish({ proceed: false, choice: null })}
    />
  )

  return { ask, apply, dialog }
}
