import type { Dataset, GridColumn, RawValue } from '@/components/data-grid/model'
import { REMINDER_STATUS_NAMES, PRIVATE_NOTE, formatDue, reminderStatusView } from '@/components/reminders/format'
import { REMINDER_TARGETS, targetLabel } from '@/domain/reminder-targets'
import {
  REMINDER_DELIVERY_LABELS,
  REMINDER_REPEAT_LABELS,
  type ReminderRow,
  type ReminderViewId,
  stampDate,
} from '@/domain/reminders'
import { EM_DASH } from '@/lib/format'
import { createElement } from 'react'
import { DueCell, RecordCell, StatusCell } from './cells'

export interface RemindersDatasetContext {
  /** Wall-clock stamp (`workspaceNow()`, workspace time zone): what "Overdue" is measured against. */
  now: string
  /** A person's name from their user id. */
  userName: (id: string) => string
  /** Names for the Assignee filter (the people reminders can be assigned to). */
  assignees: readonly string[]
  /** The view being shown: Done reads newest-completed first, the rest soonest-due first. */
  view: ReminderViewId
}

const col = (key: string, label: string, width: number, extra: Partial<GridColumn> = {}): GridColumn => ({
  key,
  label,
  width,
  min: Math.min(width, 80),
  visible: true,
  align: 'left',
  type: 'text',
  sortable: true,
  ...extra,
})

const recordText = (r: ReminderRow) =>
  `${targetLabel(r.entityType)} · ${r.entityNo}${r.orphanedAt ? ' · deleted' : r.entityLabel ? ` · ${r.entityLabel}` : ''}`

/** The notes as the grid shows them: one line, or *Private note* when they are not yours to read. */
const notesText = (r: ReminderRow) => (r.notesHidden ? PRIVATE_NOTE : r.notes.replace(/\s+/g, ' ').trim())

/** Reminders ▸ Reminders — the signed-in person's reminders in the view the page chose. */
export function remindersDataset({ now, userName, assignees, view }: RemindersDatasetContext): Dataset<ReminderRow> {
  const raw = (r: ReminderRow, key: string): RawValue => {
    switch (key) {
      case 'due':
        return r.dueAt
      case 'dueDate':
        return stampDate(r.dueAt)
      case 'record':
        return recordText(r)
      case 'recordType':
        return targetLabel(r.entityType)
      case 'notes':
        return notesText(r)
      case 'assignee':
        return userName(r.assigneeId)
      case 'owner':
        return userName(r.ownerId)
      case 'delivery':
        return REMINDER_DELIVERY_LABELS[r.delivery]
      case 'repeat':
        return REMINDER_REPEAT_LABELS[r.repeat]
      case 'status':
        return reminderStatusView(r, now).name
      case 'completedAt':
        return r.completedAt ?? ''
      default: {
        const v = r[key as keyof ReminderRow]
        return v == null ? '' : String(v)
      }
    }
  }

  return {
    id: 'reminders',
    noun: 'reminder',
    nounPlural: 'reminders',
    idOf: (r) => r.no,
    labelOf: (r) => `${r.no} · ${r.entityNo}`,
    columns: [
      col('due', 'Due', 168, { frozen: 'left', render: (r: ReminderRow) => createElement(DueCell, { row: r, now }) }),
      col('record', 'Record', 310, { min: 160, render: (r: ReminderRow) => createElement(RecordCell, { row: r }) }),
      col('notes', 'Notes', 300, { min: 140 }),
      col('assignee', 'Assignee', 160),
      col('delivery', 'Delivery', 118, { muted: true }),
      col('repeat', 'Repeat', 100, { muted: true }),
      col('status', 'Status', 210, { type: 'pill', render: (r: ReminderRow) => createElement(StatusCell, { row: r, now }) }),
      col('no', 'Reminder', 110, { type: 'mono', visible: false }),
      col('owner', 'Set by', 160, { visible: false }),
      col('completedAt', 'Completed', 160, { visible: false, muted: true }),
    ],
    raw,
    text: (r, key) => {
      switch (key) {
        case 'due':
          return formatDue(r.dueAt, now)
        case 'record':
          return recordText(r)
        case 'status':
          return reminderStatusView(r, now).label
        case 'completedAt':
          return r.completedAt ? formatDue(r.completedAt.slice(0, 16), now) : EM_DASH
        case 'repeat':
          return r.repeat === 'never' ? EM_DASH : REMINDER_REPEAT_LABELS[r.repeat]
        default: {
          const v = raw(r, key)
          return v === '' ? EM_DASH : String(v)
        }
      }
    },
    searchBlob: (r) =>
      [
        r.no,
        r.entityNo,
        r.entityLabel,
        targetLabel(r.entityType),
        notesText(r),
        userName(r.assigneeId),
        userName(r.ownerId),
        reminderStatusView(r, now).label,
      ]
        .join(' \u0001 ')
        .toLowerCase(),
    // The page's own view switch (Mine / Overdue …) chooses the rows; the grid's built-in view is just "everything shown".
    views: [{ id: 'all', name: 'All shown', system: true, filters: [] }],
    filterColumns: [
      { key: 'status', label: 'Status', type: 'enum', options: [...REMINDER_STATUS_NAMES] },
      { key: 'recordType', label: 'Record type', type: 'enum', options: REMINDER_TARGETS.map((t) => t.label) },
      { key: 'record', label: 'Record', type: 'text' },
      { key: 'assignee', label: 'Assignee', type: 'enum', options: [...assignees] },
      { key: 'repeat', label: 'Repeat', type: 'enum', options: Object.values(REMINDER_REPEAT_LABELS) },
      { key: 'delivery', label: 'Delivery', type: 'enum', options: Object.values(REMINDER_DELIVERY_LABELS) },
      { key: 'dueDate', label: 'Due date', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'text' },
    ],
    defaultSort: view === 'done' ? { key: 'completedAt', dir: 'desc' } : { key: 'due', dir: 'asc' },
  }
}
