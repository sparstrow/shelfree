/**
 * Notes are an append-only log attached to a record (type + number). They are
 * never edited or deleted, only marked invalid. See docs/notes/README.md.
 */
import type { Note } from '@/data/schemas'
import { fmtDate } from '@/lib/format'

/** Notes for one record, newest first. */
export function notesFor(notes: readonly Note[], entityType: string, entityNo: string): Note[] {
  if (!entityNo) return []
  return notes
    .filter((n) => n.entityType === entityType && n.entityNo === entityNo)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

/** Text of the newest note that is still valid, or ''. */
export function latestNoteText(notes: readonly Note[], entityType: string, entityNo: string): string {
  return notesFor(notes, entityType, entityNo).find((n) => n.status === 'valid')?.text ?? ''
}

/** Everything searchable about a record's notes. */
export function notesBlob(notes: readonly Note[], entityType: string, entityNo: string): string {
  return notesFor(notes, entityType, entityNo)
    .map((n) => n.text + ' ' + n.authorName)
    .join(' ')
}

/** Two-letter initials for the author avatar. */
export function noteInitials(name: string | null | undefined): string {
  const parts = String(name || '?').trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}

/** `12/07/2026 · 14:05` (the person's date format) from an ISO date-time. */
export function noteWhen(iso: string | null | undefined): string {
  const s = String(iso || '')
  if (!s) return ''
  const time = s.slice(11, 16)
  return fmtDate(s.slice(0, 10)) + (time ? ' · ' + time : '')
}
