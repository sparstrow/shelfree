import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export interface ReminderDeleteDialogProps {
  open: boolean
  /** The question, from `deleteDialogText` / `bulkDeleteDialogText`. */
  title: string
  /** 1 or more open reminders: `Keep reminder` / `Keep reminders`. */
  plural: boolean
  /** Lower-case name of what is being deleted: `purchase order`, `purchase orders`. */
  term: string
  /** Other people's open reminders, which stay whatever is chosen (`othersKeptText`); omitted when none. */
  othersNote?: string | null
  onKeep: () => void
  onDelete: () => void
  onCancel: () => void
}

const buttonClass =
  'hover-lift inline-flex h-[34px] items-center rounded-lg border px-[14px] text-[13px] font-semibold'

/**
 * Asked before the usual delete confirm when the record still has open reminders: keep them (the record goes,
 * they stay, marked deleted, and still fire), delete them with it, or cancel. Esc cancels; focus starts on the
 * safe choice (Keep).
 */
export function ReminderDeleteDialog({ open, title, plural, term, othersNote, onKeep, onDelete, onCancel }: ReminderDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="max-w-[540px]" data-reminder-delete="">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            A kept reminder still rings and reads “· deleted” on the Reminders page. Reminders already done always stay as history.
            {othersNote && <span className="mt-2 block text-foreground">{othersNote}</span>}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-wrap gap-y-2">
          <button
            type="button"
            onClick={onCancel}
            className={`${buttonClass} border-border bg-card font-medium text-foreground hover:bg-tint-12`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onDelete}
            className={`${buttonClass} border-border bg-card text-bad-fg hover:border-bad-fg hover:bg-bad-bg`}
          >
            Delete with {term}
          </button>
          <button
            type="button"
            onClick={onKeep}
            autoFocus
            className={`${buttonClass} border-0 bg-primary text-primary-foreground hover:bg-primary-hover`}
          >
            {plural ? 'Keep reminders' : 'Keep reminder'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
