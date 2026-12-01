/**
 * TanStack Query hooks for reminders. Screens use these — never `api`, the store or the seed. Every read is
 * for the signed-in person (`useReminderActor`); the visibility filter and the notes redaction happen in
 * `data/api/reminders`. Every mutation invalidates all reminder queries (`['reminders']`) and the number series.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useUi } from '@/app/stores/ui'
import { type ReminderInput, remindersApi } from '@/data/api/reminders'
import type { Reminder } from '@/data/schemas'
import { isHeld, quietHoursOf } from '@/domain/quiet-hours'
import type { ReminderActor, ReminderViewId, Stamp } from '@/domain/reminders'
import { appLoadedAt, workspaceNow } from '@/lib/workspace-clock'
import { useList } from './index'
import { useMe } from './session'

const ROOT = ['reminders'] as const

export const reminderKeys = {
  all: ROOT,
  view: (view: ReminderViewId, userId: string) => [...ROOT, 'view', view, userId] as const,
  record: (entityType: string, entityNo: string, userId: string) => [...ROOT, 'record', entityType, entityNo, userId] as const,
  due: (userId: string) => [...ROOT, 'due', userId] as const,
}

/**
 * Who is acting: the People ▸ Users record that matches the signed-in person (by email), with the role the
 * demo "view as" switch gives — Owner and Admin act as `Admin`, a Member acts with their own role.
 * `undefined` until the user records have loaded.
 */
export function useReminderActor(): ReminderActor | undefined {
  const demoRole = useUi((s) => s.demoRole)
  const me = useMe()
  const users = useList('users')
  const email = me.data?.email?.trim().toLowerCase()
  const user = useMemo(
    () => (email ? (users.data ?? []).find((u) => u.email.trim().toLowerCase() === email) : undefined),
    [email, users.data],
  )
  return useMemo(() => {
    if (!user) return undefined
    return { id: user.id, role: demoRole === 'member' ? user.role : 'Admin' }
  }, [user, demoRole])
}

/** My reminders in one of the page's views (default `all`: everything I own or am assigned). Notes are intact. */
export function useReminders(view: ReminderViewId = 'all') {
  const actor = useReminderActor()
  return useQuery({
    queryKey: reminderKeys.view(view, actor?.id ?? ''),
    queryFn: () => remindersApi.list(actor as ReminderActor, view),
    enabled: !!actor,
  })
}

/**
 * Every reminder on one record, open first, for its Reminders panel. Rows the person neither owns nor is
 * assigned have `notesHidden: true` and no notes.
 */
export function useRecordReminders(entityType: string, entityNo: string | null | undefined) {
  const actor = useReminderActor()
  return useQuery({
    queryKey: reminderKeys.record(entityType, entityNo ?? '', actor?.id ?? ''),
    queryFn: () => remindersApi.forRecord(actor as ReminderActor, entityType, entityNo as string),
    enabled: !!actor && !!entityNo,
  })
}

/**
 * My reminders that are due now or overdue, earliest first — the bell inbox and its badge. Computed at fetch
 * time: the scheduler stamps `firedAt` (and so invalidates this) at every due time, and any change refetches.
 */
export function useDueReminders() {
  const actor = useReminderActor()
  const me = useMe().data
  const quiet = quietHoursOf(me)
  return useQuery({
    queryKey: reminderKeys.due(actor?.id ?? ''),
    queryFn: () => remindersApi.due(actor as ReminderActor),
    enabled: !!actor,
    // Quiet hours (the signed-in assignee's): a reminder held inside the window isn't in the bell until it ends.
    select: (rows) => (quiet ? rows.filter((r) => !isHeld(r, workspaceNow(), quiet, appLoadedAt())) : rows),
  })
}

function useInvalidate() {
  const client = useQueryClient()
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ROOT }),
      client.invalidateQueries({ queryKey: ['numberSequences'] }),
    ])
}

function needActor(actor: ReminderActor | undefined): ReminderActor {
  if (!actor) throw new Error('Reminders are not ready yet: the signed-in user has not loaded.')
  return actor
}

/** Create a reminder (the person becomes its owner). Rejects with a `ReminderError` carrying field `errors`. */
export function useCreateReminder() {
  const actor = useReminderActor()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: ReminderInput) => remindersApi.create(needActor(actor), input),
    onSuccess: invalidate,
  })
}

/** Edit a reminder (owner, assignee or admin). */
export function useUpdateReminder() {
  const actor = useReminderActor()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ no, input }: { no: string; input: ReminderInput }) => remindersApi.update(needActor(actor), no, input),
    onSuccess: invalidate,
  })
}

/** Snooze until a future time (`YYYY-MM-DDTHH:mm`). */
export function useSnoozeReminder() {
  const actor = useReminderActor()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ no, until }: { no: string; until: Stamp }) => remindersApi.snooze(needActor(actor), no, until),
    onSuccess: invalidate,
  })
}

/** Reschedule a reminder to a new due time (`YYYY-MM-DDTHH:mm`), clearing any snooze and `firedAt`. */
export function useRescheduleReminder() {
  const actor = useReminderActor()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ no, dueAt }: { no: string; dueAt: Stamp }) => remindersApi.reschedule(needActor(actor), no, dueAt),
    onSuccess: invalidate,
  })
}

/** Mark done; a repeating reminder also yields `next`, the new occurrence. */
export function useCompleteReminder() {
  const actor = useReminderActor()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (no: string) => remindersApi.complete(needActor(actor), no),
    onSuccess: invalidate,
  })
}

export function useReopenReminder() {
  const actor = useReminderActor()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (no: string) => remindersApi.reopen(needActor(actor), no),
    onSuccess: invalidate,
  })
}

export function useDeleteReminder() {
  const actor = useReminderActor()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (no: string) => remindersApi.remove(needActor(actor), no),
    onSuccess: invalidate,
  })
}

/** Stamp `firedAt` on reminders that were just delivered (the scheduler does this before it toasts). */
export function useMarkRemindersFired() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (nos: readonly string[]) => remindersApi.markFired(nos),
    onSuccess: invalidate,
  })
}

/** Record delete, *Keep reminder*: orphan every reminder on the record. Resolves with the rows as they were (for Undo). */
export function useOrphanReminders() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ entityType, entityNo }: { entityType: string; entityNo: string }) =>
      remindersApi.orphanFor(entityType, entityNo),
    onSuccess: invalidate,
  })
}

/**
 * Record delete, *Delete with <record>*: remove the open reminders the signed-in person may change; other people's
 * and done ones stay, orphaned. Resolves with what Undo needs.
 */
export function useRemoveRemindersFor() {
  const invalidate = useInvalidate()
  const actor = useReminderActor()
  return useMutation({
    mutationFn: ({ entityType, entityNo }: { entityType: string; entityNo: string }) =>
      remindersApi.removeFor(needActor(actor), entityType, entityNo),
    onSuccess: invalidate,
  })
}

/** Undo of a record delete: put reminders back exactly as given. */
export function useRestoreReminders() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (rows: readonly Reminder[]) => remindersApi.restore(rows),
    onSuccess: invalidate,
  })
}

/**
 * Which of these records still have open (or snoozed) reminders — the delete dialog's count. A plain async
 * function, not a query: it must be fresh at the moment of deleting. Returns `{ no, entityNo, yours }` rows, no notes
 * (`yours` = the signed-in person may change it, so the delete question decides for it).
 */
export function useOpenRemindersOn() {
  const actor = useReminderActor()
  return (entityType: string, entityNos: readonly string[]) => remindersApi.openOn(needActor(actor), entityType, entityNos)
}
