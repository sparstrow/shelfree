/**
 * Sonner toasts for fired reminders: individual due reminders (Open / Snooze / Done),
 * the first-load missed-reminders summary (Show), and the repeating follow-up toast.
 */
import { Bell, Check, Clock, ExternalLink, X } from 'lucide-react'
import { toast } from 'sonner'
import type { Reminder } from '@/data/schemas'
import { formatNextOccurrence, notePreview, toastKey } from '@/domain/reminder-delivery'
import { targetLabel } from '@/domain/reminder-targets'
import type { Stamp } from '@/domain/reminders'

export type ToastReminder = Reminder & { notesHidden?: boolean }

export interface ReminderToastActions {
  /** Navigate to the linked record (omitted when orphaned). */
  onOpen?: () => void
  /** Quick-snooze the reminder. */
  onSnooze: () => void | Promise<unknown>
  /** Mark the reminder done (and show the Next toast if repeating). */
  onDone: () => void | Promise<unknown>
  /** Human label for the snooze preset (e.g. "1 hour"), used for the button tooltip. */
  snoozeLabel?: string
  /** Original time of a reminder held by quiet hours (`heldLabel`, e.g. "Due 22:00 yesterday"); omitted when on time. */
  heldLabel?: string | null
}

const cardClass =
  'flex w-[360px] max-w-[calc(100vw-32px)] flex-col gap-2.5 rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-pop'
const primaryBtnClass =
  'hover-lift inline-flex h-7 items-center gap-1.5 rounded-md border-0 bg-primary px-2.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const secondaryBtnClass =
  'hover-lift inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] font-medium text-foreground hover:bg-tint-12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const dismissBtnClass =
  'hover-lift flex size-6 flex-none items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground hover:bg-tint-14 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Show a persistent toast for one due reminder (stays until acted on or dismissed). */
export function showReminderToast(r: ToastReminder, actions: ReminderToastActions): string | number {
  const typeLabel = targetLabel(r.entityType)
  const orphaned = Boolean(r.orphanedAt)
  const preview = notePreview(r, 80)
  const canOpen = !orphaned && Boolean(actions.onOpen)

  return toast.custom(
    (id) => {
      const handleOpen = () => {
        if (!canOpen || !actions.onOpen) return
        toast.dismiss(id)
        actions.onOpen()
      }
      const handleSnooze = () => {
        toast.dismiss(id)
        void actions.onSnooze()
      }
      const handleDone = () => {
        toast.dismiss(id)
        void actions.onDone()
      }

      return (
        <div
          role="status"
          data-reminder-toast={r.no}
          onKeyDown={(e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return
            if (e.key === 'Escape') {
              e.preventDefault()
              toast.dismiss(id)
              return
            }
            const key = e.key.toLowerCase()
            if (key === 'd') {
              e.preventDefault()
              handleDone()
            } else if (key === 'z') {
              e.preventDefault()
              handleSnooze()
            } else if (e.key === 'Enter' && canOpen && !(e.target instanceof HTMLElement && e.target.closest('button, a'))) {
              e.preventDefault()
              handleOpen()
            }
          }}
          className={cardClass}
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex size-7 flex-none items-center justify-center rounded-lg bg-primary-tint text-primary">
              <Bell className="size-3.5" strokeWidth={2} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-1.5 text-[13px] leading-snug font-semibold text-foreground">
                <span>{typeLabel}</span>
                <span aria-hidden="true" className="text-muted-foreground">
                  ·
                </span>
                <span className="font-mono text-[12.5px]">{r.entityNo}</span>
                {orphaned && <span className="text-[12px] font-normal text-muted-foreground">· deleted</span>}
              </div>
              {r.entityLabel && (
                <div className="mt-0.5 truncate text-[12.5px] font-medium text-foreground/90">{r.entityLabel}</div>
              )}
              {preview && (
                <div
                  className={
                    r.notesHidden
                      ? 'mt-0.5 text-[12px] italic text-muted-foreground'
                      : 'mt-0.5 text-[12px] leading-snug text-muted-foreground'
                  }
                >
                  {preview}
                </div>
              )}
              {actions.heldLabel && (
                <div data-held-label className="tnum mt-1 flex items-center gap-1 text-[11.5px] font-medium text-warn-fg">
                  <Clock className="size-3" strokeWidth={2} aria-hidden="true" />
                  {actions.heldLabel}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => toast.dismiss(id)}
              aria-label="Dismiss reminder"
              title="Dismiss (stays in bell)"
              className={dismissBtnClass}
            >
              <X className="size-3.5" strokeWidth={2} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pl-[38px]">
            {canOpen && (
              <button type="button" onClick={handleOpen} className={primaryBtnClass}>
                <ExternalLink className="size-3" strokeWidth={2} aria-hidden="true" />
                Open
              </button>
            )}
            <button
              type="button"
              onClick={handleSnooze}
              title={actions.snoozeLabel ? `Snooze ${actions.snoozeLabel}` : 'Snooze'}
              className={secondaryBtnClass}
            >
              <Clock className="size-3" strokeWidth={2} aria-hidden="true" />
              Snooze
            </button>
            <button type="button" onClick={handleDone} className={canOpen ? secondaryBtnClass : primaryBtnClass}>
              <Check className="size-3" strokeWidth={2.2} aria-hidden="true" />
              Done
            </button>
          </div>
        </div>
      )
    },
    {
      id: `reminder:${toastKey(r)}`,
      duration: Infinity,
    },
  )
}

/** Show a single summary toast when two or more reminders were missed while the app was closed. */
export function showSummaryToast(count: number, onShow: () => void): string | number {
  const heading = `${count} ${count === 1 ? 'reminder' : 'reminders'} overdue`
  return toast.custom(
    (id) => (
      <div
        role="status"
        data-reminder-summary-toast=""
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            toast.dismiss(id)
          }
        }}
        className={cardClass}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 flex-none items-center justify-center rounded-lg bg-bad-bg text-bad-fg">
            <Bell className="size-3.5" strokeWidth={2} aria-hidden="true" />
          </span>
          <div className="tnum min-w-0 flex-1 text-[13px] font-semibold text-foreground">{heading}</div>
          <button
            type="button"
            onClick={() => {
              toast.dismiss(id)
              onShow()
            }}
            className={primaryBtnClass}
          >
            Show
          </button>
          <button
            type="button"
            onClick={() => toast.dismiss(id)}
            aria-label="Dismiss summary"
            title="Dismiss (stays in bell)"
            className={dismissBtnClass}
          >
            <X className="size-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>
    ),
    {
      id: 'reminder:summary',
      duration: Infinity,
    },
  )
}

/** Follow-up toast shown after completing a repeating reminder. */
export function showNextReminderToast(nextDueAt: Stamp): string | number {
  return toast(`Next: ${formatNextOccurrence(nextDueAt)}`)
}
