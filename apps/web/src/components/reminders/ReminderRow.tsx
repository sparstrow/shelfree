import { Check, Pencil, Repeat, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  REMINDER_DELIVERY_LABELS,
  REMINDER_REPEAT_LABELS,
  type ReminderActor,
  type ReminderRow as ReminderRowData,
  canEdit,
} from '@/domain/reminders'
import { cn } from '@/lib/utils'
import { formatDay, formatDue } from './format'
import { ReminderStatus } from './ReminderStatus'
import { SnoozeMenu } from './SnoozeMenu'
import { useSnoozeOptions } from './use-snooze'
import type { useReminderActions } from './use-reminder-actions'

export interface ReminderRowProps {
  reminder: ReminderRowData
  /** Wall-clock stamp for "Overdue" (see `useNowStamp`). */
  now: string
  /** The signed-in person; without one the row has no actions. */
  actor: ReminderActor | undefined
  /** A person's name from their user id. */
  userName: (id: string) => string
  actions: ReturnType<typeof useReminderActions>
  onEdit: (reminder: ReminderRowData) => void
}

const iconButton =
  'hover-lift inline-flex size-[26px] items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground hover:bg-tint-16 hover:text-foreground disabled:pointer-events-none disabled:opacity-45'

const textButton =
  'hover-lift inline-flex h-[26px] items-center gap-1 rounded-md border border-border bg-card px-2 text-[12px] font-medium text-foreground hover:bg-tint-12 disabled:pointer-events-none disabled:opacity-45'

function SnoozeSubItems({ onSnooze, onPick }: { onSnooze: (until: string) => void; onPick: () => void }) {
  const options = useSnoozeOptions()
  return (
    <>
      {options.map((o) => (
        <ContextMenuItem
          key={o.preset}
          className="justify-between gap-4 text-[12.5px]"
          onSelect={() => (o.until ? onSnooze(o.until) : onPick())}
        >
          <span>{o.label}</span>
          {o.hint && <span className="tnum text-[11.5px] text-muted-foreground">{o.hint}</span>}
        </ContextMenuItem>
      ))}
    </>
  )
}

/**
 * One reminder on a record's panel: due time and status, the notes (or a muted *Private note*), who it is for,
 * and the actions Done / Snooze ▾ / Edit / Delete (Reopen on a done one). Right-clicking the row opens the same
 * actions as a menu. A person who neither owns the reminder nor is assigned sees it without actions; one who
 * cannot see its notes cannot edit or delete it (they could not tell what they were changing).
 */
export function ReminderRow({ reminder: r, now, actor, userName, actions, onEdit }: ReminderRowProps) {
  const [pickOpen, setPickOpen] = useState(false)
  const mayAct = !!actor && canEdit(r, actor)
  const mayChange = mayAct && !r.notesHidden
  const isDone = r.status === 'done'
  const mine = !!actor && r.assigneeId === actor.id
  const meta = [
    mine ? 'For you' : `For ${userName(r.assigneeId)}`,
    r.ownerId !== r.assigneeId ? `Set by ${actor && r.ownerId === actor.id ? 'you' : userName(r.ownerId)}` : null,
    r.delivery !== 'in-app' ? REMINDER_DELIVERY_LABELS[r.delivery] : null,
  ].filter(Boolean)

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <li
          data-reminder={r.no}
          className={cn(
            'group/rem grid animate-sf-fade grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 rounded-lg border border-transparent px-2.5 py-2 transition-[background-color,border-color,opacity] duration-[160ms] hover:border-border hover:bg-tint-7',
            isDone && 'opacity-70',
          )}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={cn('tnum text-[13px] font-semibold', isDone && 'line-through decoration-muted-foreground/60')}>
                {formatDue(r.dueAt, now)}
              </span>
              <ReminderStatus reminder={r} now={now} />
              {r.repeat !== 'never' && (
                <span className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground">
                  <Repeat className="size-3" strokeWidth={2} aria-hidden />
                  {REMINDER_REPEAT_LABELS[r.repeat]}
                  {r.repeatUntil ? ` until ${formatDay(r.repeatUntil, now)}` : ''}
                </span>
              )}
            </div>
            {r.notesHidden ? (
              <p className="mt-1 mb-0 text-[12.5px] text-muted-foreground italic">Private note</p>
            ) : r.notes ? (
              <p className="mt-1 mb-0 line-clamp-4 text-[12.5px] leading-[1.45] break-words whitespace-pre-wrap text-foreground">{r.notes}</p>
            ) : null}
            <p className="mt-1 mb-0 truncate text-[11.5px] text-muted-foreground">{meta.join(' · ')}</p>
          </div>

          {mayAct && (
            <div className="flex flex-none items-center gap-1 pt-px">
              {isDone ? (
                <button type="button" onClick={() => void actions.reopen(r)} className={textButton} title="Reopen">
                  <RotateCcw className="size-3" strokeWidth={2.2} />
                  Reopen
                </button>
              ) : (
                <>
                  <button type="button" onClick={() => void actions.done(r)} className={textButton} title="Mark done">
                    <Check className="size-3" strokeWidth={2.4} />
                    Done
                  </button>
                  <SnoozeMenu
                    onSnooze={(until) => actions.snooze(r, until)}
                    pickOpen={pickOpen}
                    onPickOpenChange={setPickOpen}
                  />
                </>
              )}
              {mayChange && (
                <>
                  <button type="button" onClick={() => onEdit(r)} className={iconButton} aria-label={`Edit reminder ${r.no}`} title="Edit">
                    <Pencil className="size-[13px]" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void actions.remove(r)}
                    className={cn(iconButton, 'hover:bg-bad-bg hover:text-bad-fg')}
                    aria-label={`Delete reminder ${r.no}`}
                    title="Delete"
                  >
                    <Trash2 className="size-[13px]" strokeWidth={2} />
                  </button>
                </>
              )}
            </div>
          )}
        </li>
      </ContextMenuTrigger>

      {mayAct && (
        <ContextMenuContent className="w-[212px] rounded-[10px] p-1.5">
          {isDone ? (
            <ContextMenuItem className="gap-[9px] text-[12.5px]" onSelect={() => void actions.reopen(r)}>
              <RotateCcw className="size-[14px]" strokeWidth={2} />
              Reopen
            </ContextMenuItem>
          ) : (
            <>
              <ContextMenuItem className="gap-[9px] text-[12.5px]" onSelect={() => void actions.done(r)}>
                <Check className="size-[14px]" strokeWidth={2} />
                Done
              </ContextMenuItem>
              <ContextMenuSub>
                <ContextMenuSubTrigger className="gap-[9px] text-[12.5px]">Snooze</ContextMenuSubTrigger>
                <ContextMenuSubContent className="min-w-[210px]">
                  <SnoozeSubItems onSnooze={(until) => void actions.snooze(r, until)} onPick={() => setPickOpen(true)} />
                </ContextMenuSubContent>
              </ContextMenuSub>
            </>
          )}
          {mayChange && (
            <>
              <ContextMenuItem className="gap-[9px] text-[12.5px]" onSelect={() => onEdit(r)}>
                <Pencil className="size-[14px]" strokeWidth={2} />
                Edit
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" className="gap-[9px] text-[12.5px]" onSelect={() => void actions.remove(r)}>
                <Trash2 className="size-[14px]" strokeWidth={2} />
                Delete
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      )}
    </ContextMenu>
  )
}
