import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { HelpTarget } from '@/components/help/HelpTarget'
import { RecordLookup, type RecordRef } from '@/components/lookup/RecordLookup'
import { fieldBoxClass } from '@/components/record-fields/model'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useList } from '@/data/queries'
import { useCreateReminder, useReminderActor, useUpdateReminder } from '@/data/queries/reminders'
import { useMe } from '@/data/queries/session'
import { useReminderSettings } from '@/data/queries/settings'
import type { Reminder, ReminderDelivery, ReminderRepeat, User } from '@/data/schemas'
import { REMINDER_NOTES_MAX } from '@/data/schemas'
import { targetFor } from '@/domain/reminder-targets'
import {
  REMINDER_DELIVERY_LABELS,
  REMINDER_REPEAT_LABELS,
  type ReminderRow,
  canAssignTo,
  effectiveDelivery,
  resolveDefaultTime,
  stampDate,
  stampMs,
  validateReminder,
} from '@/domain/reminders'
import { todayLocal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { formatWhen } from './format'
import { REMINDER_HELP } from './help'
import { useNowStamp } from './use-now'

/** A record a reminder is about: its type key and its own number (`label` = what to call it when it cannot be read). */
export interface ReminderDialogTarget {
  entityType: string
  entityNo: string
  label?: string
}

export interface ReminderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Fix the record (a record's own Reminders panel, the Add reminder… menu): shown as text, nothing to pick. */
  target?: ReminderDialogTarget
  /** Edit this reminder. Omit to create one. */
  reminder?: Reminder | ReminderRow
  /** Initial due stamp (`YYYY-MM-DDTHH:mm`) used only when creating (e.g. from a calendar day or slot). */
  initialDue?: string
  /** Called with the saved reminder, after the dialog has closed. */
  onSaved?: (reminder: Reminder) => void
}

const REPEATS = Object.keys(REMINDER_REPEAT_LABELS) as ReminderRepeat[]

const selectClass = (invalid: boolean) =>
  cn(fieldBoxClass, 'h-8 bg-transparent text-foreground outline-none focus:border-ring', invalid ? 'border-bad-fg' : 'border-input')

const inputClass = (invalid: boolean, extra?: string) =>
  cn(
    fieldBoxClass,
    'h-8 bg-transparent text-foreground outline-none placeholder:text-muted-foreground focus:border-ring',
    invalid ? 'border-bad-fg' : 'border-input',
    extra,
  )

/** The field errors a failed save carries (`ReminderError.errors`), or null for any other failure. */
function fieldErrorsOf(e: unknown): Record<string, string> | null {
  const errors = (e as { errors?: unknown } | null)?.errors
  if (!errors || typeof errors !== 'object') return null
  const out = Object.fromEntries(Object.entries(errors).filter(([, v]) => typeof v === 'string' && v)) as Record<string, string>
  return Object.keys(out).length ? out : null
}

/**
 * Create or edit a reminder. One dialog for every place a reminder starts: the Reminders page, a record's
 * Reminders panel, the *Add reminder…* menu on any list and the bell. Pass `target` to fix the record,
 * `reminder` to edit, or `initialDue` to pre-fill the date and time when creating. Ctrl/Cmd+Enter saves,
 * Esc closes and focus returns to where it was.
 */
export function ReminderDialog({ open, onOpenChange, target, reminder, initialDue, onSaved }: ReminderDialogProps) {
  const editing = !!reminder
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]"
        // The form puts focus on the first thing to fill once it has mounted (see `ReminderForm`).
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader className="border-b border-border px-[18px] pt-4 pb-[14px]">
          <DialogTitle className="text-[15px] font-bold">{editing ? 'Edit reminder' : 'New reminder'}</DialogTitle>
          <DialogDescription className="sr-only">
            {editing ? `Change reminder ${reminder?.no}.` : 'Choose the record, when it is due and who it is for.'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <ReminderFormLoader
            onClose={() => onOpenChange(false)}
            target={target}
            reminder={reminder}
            initialDue={initialDue}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type BodyProps = Pick<ReminderDialogProps, 'target' | 'reminder' | 'initialDue' | 'onSaved'> & { onClose: () => void }

/** Waits for the signed-in user, the workspace rules and the people list, so the form starts with real defaults. */
function ReminderFormLoader(props: BodyProps) {
  const actor = useReminderActor()
  const me = useMe().data
  const users = useList('users')
  if (!actor || !me || !users.data) {
    return (
      <div className="px-[18px] py-10 text-center text-[12.5px] text-muted-foreground" role="status">
        Loading…
      </div>
    )
  }
  return <ReminderForm {...props} actor={actor} me={me} users={users.data} />
}

function Row({
  field,
  label,
  htmlFor,
  error,
  children,
  alignTop,
}: {
  field: keyof typeof REMINDER_HELP
  label: string
  htmlFor?: string
  error?: string
  children: ReactNode
  alignTop?: boolean
}) {
  return (
    <div data-field={field} className="group/row grid grid-cols-[104px_minmax(0,1fr)] items-start gap-x-3 border-b border-dashed border-border py-1.5 last:border-b-0">
      <span className={cn('flex min-h-8 items-center text-[12.5px] text-muted-foreground', alignTop && 'pt-0')}>
        <HelpTarget help={REMINDER_HELP[field]} label={label} noInline>
          <label htmlFor={htmlFor}>{label}</label>
        </HelpTarget>
      </span>
      <div className="min-w-0">
        {children}
        {error && (
          <div role="alert" className="mt-1 animate-sf-slide text-[11.5px] font-medium text-bad-fg">
            {error}
          </div>
        )}
      </div>
    </div>
  )
}

function ReminderForm({
  actor,
  me,
  users,
  target,
  reminder,
  initialDue,
  onSaved,
  onClose,
}: BodyProps & {
  actor: NonNullable<ReturnType<typeof useReminderActor>>
  me: NonNullable<ReturnType<typeof useMe>['data']>
  users: User[]
}) {
  const settings = useReminderSettings()
  const create = useCreateReminder()
  const update = useUpdateReminder()
  const editing = reminder

  const [record, setRecord] = useState<RecordRef | null>(
    target ? { entityType: target.entityType, entityNo: target.entityNo } : editing ? { entityType: editing.entityType, entityNo: editing.entityNo } : null,
  )
  const initialStamp = !editing && initialDue && !Number.isNaN(stampMs(initialDue)) ? initialDue : undefined
  const [date, setDate] = useState(() =>
    editing ? stampDate(editing.dueAt) : initialStamp ? stampDate(initialStamp) : todayLocal(),
  )
  const [time, setTime] = useState(() =>
    editing
      ? editing.dueAt.slice(11, 16)
      : initialStamp && initialStamp.length >= 16 && initialStamp[10] === 'T'
        ? initialStamp.slice(11, 16)
        : resolveDefaultTime(me.reminderDefaultTime, settings.defaultTime),
  )
  const [notes, setNotes] = useState(editing?.notes ?? '')
  const [assigneeId, setAssigneeId] = useState(editing?.assigneeId ?? actor.id)
  const [delivery, setDelivery] = useState<ReminderDelivery>(() =>
    effectiveDelivery(editing?.delivery ?? me.reminderDelivery, settings.emailEnabled),
  )
  const [repeat, setRepeat] = useState<ReminderRepeat>(editing?.repeat ?? 'never')
  const [repeatUntil, setRepeatUntil] = useState(editing?.repeatUntil ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  // Straight to the first thing to fill: the record when it is open, otherwise the notes.
  const focusRecord = useRef(!target && !editing)
  useEffect(() => {
    const root = formRef.current
    const first =
      focusRecord.current
        ? root?.querySelector<HTMLElement>('[data-record-trigger]')
        : root?.querySelector<HTMLElement>('textarea')
    ;(first ?? root?.querySelector<HTMLElement>('input, select, textarea'))?.focus()
    // Once, when the form opens.
  }, [])

  const clear = (...keys: string[]) =>
    setErrors((cur) => (keys.some((k) => cur[k]) ? Object.fromEntries(Object.entries(cur).filter(([k]) => !keys.includes(k))) : cur))

  const assignees = useMemo(
    () =>
      users.filter(
        (u) => u.id === assigneeId || (u.status === 'Active' && canAssignTo(actor, u.id, settings)),
      ),
    [users, assigneeId, actor, settings],
  )
  const assigneeName = (id: string) => users.find((u) => u.id === id)?.name ?? id

  const dueAt = `${date}T${time}`
  const now = useNowStamp()
  const inPast = !!date && !!time && stampMs(dueAt) < stampMs(now)
  const orphaned = !!editing?.orphanedAt
  const locked: ReminderDialogTarget | undefined = target ?? (orphaned && editing ? { entityType: editing.entityType, entityNo: editing.entityNo, label: editing.entityLabel } : undefined)

  const submit = async () => {
    if (saving) return
    const input = {
      entityType: record?.entityType ?? '',
      entityNo: record?.entityNo ?? '',
      notes,
      dueAt,
      assigneeId,
      delivery,
      repeat,
      repeatUntil: repeat === 'never' ? null : repeatUntil || null,
    }
    const found = validateReminder(
      { ...input, orphanedAt: editing?.orphanedAt ?? null },
      { settings, actor, recordExists: () => true, knownType: (t) => !!targetFor(t) },
    )
    if (Object.keys(found).length) {
      setErrors(found)
      setFormError('')
      const first = Object.keys(found)[0]
      window.setTimeout(() => {
        const row = formRef.current?.querySelector<HTMLElement>(`[data-field="${first === 'dueAt' ? 'date' : first === 'entityNo' ? 'record' : first === 'assigneeId' ? 'assignee' : first}"]`)
        row?.querySelector<HTMLElement>('input, select, textarea, button[data-record-trigger]')?.focus()
      }, 0)
      return
    }
    setSaving(true)
    setErrors({})
    setFormError('')
    try {
      const saved = editing
        ? await update.mutateAsync({ no: editing.no, input })
        : await create.mutateAsync(input)
      toast(editing ? 'Reminder saved' : 'Reminder created', {
        description: `${saved.no} · ${saved.entityNo} · ${formatWhen(saved.dueAt)}`,
      })
      onClose()
      onSaved?.(saved)
    } catch (e) {
      const fields = fieldErrorsOf(e)
      if (fields) setErrors(fields)
      else setFormError(e instanceof Error && e.message ? e.message : 'Could not save the reminder. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submit()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      void submit()
    }
  }

  const emailOn = settings.emailEnabled
  const deliveries: ReminderDelivery[] = emailOn ? ['in-app', 'email', 'both'] : ['in-app']
  const onlySelf = assignees.length <= 1

  return (
    <form ref={formRef} onSubmit={onSubmit} onKeyDown={onKeyDown} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-[18px] py-2">
        <Row field="record" label="Record" htmlFor="rem-record" error={errors.entityNo}>
          <RecordLookup
            id="rem-record"
            value={record}
            onChange={(next) => {
              setRecord(next)
              clear('entityNo')
            }}
            lockedTarget={locked ? { entityType: locked.entityType, entityNo: locked.entityNo } : undefined}
            label={locked?.label ?? editing?.entityLabel}
            orphaned={orphaned}
            aria-invalid={!!errors.entityNo}
          />
        </Row>

        <Row field="date" label="Date" htmlFor="rem-date" error={errors.dueAt}>
          <input
            id="rem-date"
            type="date"
            value={date}
            aria-invalid={!!errors.dueAt}
            onChange={(e) => {
              setDate(e.target.value)
              clear('dueAt', 'repeatUntil')
            }}
            className={inputClass(!!errors.dueAt)}
          />
        </Row>

        <Row field="time" label="Time" htmlFor="rem-time">
          <input
            id="rem-time"
            type="time"
            value={time}
            aria-invalid={!!errors.dueAt}
            onChange={(e) => {
              setTime(e.target.value)
              clear('dueAt')
            }}
            className={inputClass(!!errors.dueAt)}
          />
          {inPast && !errors.dueAt && (
            <div role="status" className="mt-1 animate-sf-slide text-[11.5px] font-medium text-warn-fg">
              This time has passed. The reminder fires as soon as you save it.
            </div>
          )}
        </Row>

        <Row field="notes" label="Notes" htmlFor="rem-notes" error={errors.notes}>
          <textarea
            id="rem-notes"
            value={notes}
            aria-invalid={!!errors.notes}
            onChange={(e) => {
              setNotes(e.target.value)
              clear('notes')
            }}
            placeholder="What to do or ask"
            className={cn(inputClass(!!errors.notes), 'min-h-[68px] resize-y py-[7px] leading-[1.45]')}
          />
          <div className={cn('tnum mt-0.5 text-right text-[11px]', notes.length > REMINDER_NOTES_MAX ? 'font-medium text-bad-fg' : 'text-muted-foreground')}>
            {notes.length}/{REMINDER_NOTES_MAX}
          </div>
        </Row>

        <Row field="assignee" label="Assignee" htmlFor="rem-assignee" error={errors.assigneeId}>
          {onlySelf ? (
            <div id="rem-assignee" className={cn(fieldBoxClass, 'border-transparent font-medium')}>
              {assigneeName(assigneeId)}
              {assigneeId === actor.id ? <span className="ml-1.5 font-normal text-muted-foreground">(you)</span> : null}
            </div>
          ) : (
            <select
              id="rem-assignee"
              value={assigneeId}
              aria-invalid={!!errors.assigneeId}
              onChange={(e) => {
                setAssigneeId(e.target.value)
                clear('assigneeId')
              }}
              className={selectClass(!!errors.assigneeId)}
            >
              {assignees.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                  {u.id === actor.id ? ' (you)' : ''}
                </option>
              ))}
            </select>
          )}
        </Row>

        <Row field="delivery" label="Delivery" htmlFor="rem-delivery" error={errors.delivery}>
          {deliveries.length === 1 ? (
            <div id="rem-delivery" className={cn(fieldBoxClass, 'border-transparent font-medium')}>
              {REMINDER_DELIVERY_LABELS['in-app']}
            </div>
          ) : (
            <select
              id="rem-delivery"
              value={delivery}
              aria-invalid={!!errors.delivery}
              onChange={(e) => {
                setDelivery(e.target.value as ReminderDelivery)
                clear('delivery')
              }}
              className={selectClass(!!errors.delivery)}
            >
              {deliveries.map((d) => (
                <option key={d} value={d}>
                  {REMINDER_DELIVERY_LABELS[d]}
                </option>
              ))}
            </select>
          )}
        </Row>

        <Row field="repeat" label="Repeat" htmlFor="rem-repeat" error={errors.repeat}>
          <select
            id="rem-repeat"
            value={repeat}
            onChange={(e) => {
              const next = e.target.value as ReminderRepeat
              setRepeat(next)
              if (next === 'never') setRepeatUntil('')
              clear('repeat', 'repeatUntil')
            }}
            className={selectClass(!!errors.repeat)}
          >
            {REPEATS.map((r) => (
              <option key={r} value={r}>
                {REMINDER_REPEAT_LABELS[r]}
              </option>
            ))}
          </select>
        </Row>

        <Row field="repeatUntil" label="Repeat until" htmlFor="rem-until" error={errors.repeatUntil}>
          {repeat === 'never' ? (
            // The row stays where it is; with no repeat there is nothing to end.
            <div id="rem-until" aria-disabled className={cn(fieldBoxClass, 'border-transparent text-muted-foreground')}>
              —
            </div>
          ) : (
            <input
              id="rem-until"
              type="date"
              value={repeatUntil}
              aria-invalid={!!errors.repeatUntil}
              onChange={(e) => {
                setRepeatUntil(e.target.value)
                clear('repeatUntil')
              }}
              className={inputClass(!!errors.repeatUntil)}
            />
          )}
        </Row>
      </div>

      {formError && (
        <div role="alert" className="mx-[18px] mb-2 animate-sf-slide rounded-lg bg-bad-bg px-3 py-2 text-[12.5px] font-medium text-bad-fg">
          {formError}
        </div>
      )}

      <DialogFooter className="mx-0 mb-0 flex-row items-center justify-end gap-2 rounded-none border-t border-border bg-transparent px-[18px] py-3">
        <button
          type="button"
          onClick={onClose}
          title="Cancel (Esc)"
          className="hover-lift inline-flex h-[34px] items-center rounded-lg border border-border bg-card px-[14px] text-[13px] font-medium text-foreground hover:bg-tint-12"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          title="Save (Ctrl/Cmd + Enter)"
          className="hover-lift inline-flex h-[34px] items-center rounded-lg border-0 bg-primary px-[14px] text-[13px] font-semibold text-primary-foreground hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-60"
        >
          {editing ? 'Save changes' : 'Create reminder'}
        </button>
      </DialogFooter>
    </form>
  )
}
