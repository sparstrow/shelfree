import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { type KeyboardEvent, useCallback, useMemo, useState } from 'react'
import { fieldBoxClass } from '@/components/record-fields/model'
import type { CollectionName } from '@/data/api'
import { listOptions, useList } from '@/data/queries'
import { useEnabledModules } from '@/data/queries/workspace-config'
import { type ReminderTarget, recordCode, targetFor, targetsForModules } from '@/domain/reminder-targets'
import { cn } from '@/lib/utils'
import { PickerPopover } from './PickerPopover'

/** A record, by the registry key of its type and its own primary code. */
export interface RecordRef {
  entityType: string
  entityNo: string
}

export interface RecordLookupProps {
  /** The picked record, or null. */
  value: RecordRef | null
  onChange: (next: RecordRef | null) => void
  /** The record is fixed (a record's own Reminders panel): shown as text, nothing to pick. */
  lockedTarget?: RecordRef
  /** What to call the record when it cannot be read (a snapshot of its title, e.g. an orphaned reminder's). */
  label?: string
  /** The record was deleted: shown as `PO00011 · deleted`. */
  orphaned?: boolean
  id?: string
  disabled?: boolean
  'aria-invalid'?: boolean
}

interface Option {
  code: string
  title: string
  /** Lower-case text that the search looks in. */
  blob: string
}

const MAX_RESULTS = 60

/** Rows of one table as picker options (code, one-line title, search text). */
function toOptions(target: ReminderTarget | undefined, rows: readonly unknown[], vendorName: (no: string) => string | undefined): Option[] {
  if (!target) return []
  const names = { vendor: vendorName }
  return rows.map((row) => ({
    code: recordCode(target.type, row),
    title: target.title(row, names),
    blob: target.search(row, names),
  }))
}

/**
 * The generic two-step record picker: choose the table (Purchase order, Vendor, Item …), then search that
 * table's records by number and name in the shared picker popover. The tables offered are the registry
 * entries (`domain/reminder-targets.ts`) whose module is on. With `lockedTarget` the record is fixed and
 * shown as text.
 */
export function RecordLookup({
  value,
  onChange,
  lockedTarget,
  label,
  orphaned = false,
  id,
  disabled = false,
  'aria-invalid': ariaInvalid,
}: RecordLookupProps) {
  const enabled = useEnabledModules()
  const enabledKey = [...enabled].sort().join(',')
  const targets = useMemo(() => {
    const list = targetsForModules(new Set(enabledKey ? enabledKey.split(',') : []))
    // A reminder already linked to a type whose module was switched off keeps showing it.
    const current = value ? targetFor(value.entityType) : undefined
    return current && !list.includes(current) ? [...list, current] : list
  }, [enabledKey, value])

  const [pickedType, setPickedType] = useState<string>(() => value?.entityType ?? targets[0]?.type ?? '')
  const type = lockedTarget?.entityType ?? (value?.entityType || pickedType)
  const target = targetFor(type)

  const vendors = useList('vendors')
  const rows = useQuery({ ...listOptions((target?.collection ?? 'vendors') as CollectionName), enabled: !!target })
  const vendorName = useCallback((no: string) => (vendors.data ?? []).find((v) => v.no === no)?.name, [vendors.data])
  const options = useMemo(() => toOptions(target, rows.data ?? [], vendorName), [target, rows.data, vendorName])

  const code = lockedTarget ? lockedTarget.entityNo : (value?.entityNo ?? '')
  const chosen = code ? options.find((o) => o.code === code) : undefined
  const title = chosen?.title || label || ''

  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')

  const search = useCallback(
    (query: string): readonly Option[] => {
      const q = query.trim().toLowerCase()
      const hits = q ? options.filter((o) => o.blob.includes(q)) : [...options]
      const rank = (o: Option) => (o.code.toLowerCase().startsWith(q) || o.title.toLowerCase().startsWith(q) ? 0 : 1)
      return hits
        .sort((a, b) => (q ? rank(a) - rank(b) : 0) || a.code.localeCompare(b.code, undefined, { numeric: true }))
        .slice(0, MAX_RESULTS)
    },
    [options],
  )

  if (lockedTarget) {
    return (
      <div
        id={id}
        data-record-locked=""
        className={cn(fieldBoxClass, 'gap-2 border-transparent font-medium')}
        title={`${target?.label ?? lockedTarget.entityType} ${code}${title ? ` · ${title}` : ''}${orphaned ? ' · deleted' : ''}`}
      >
        <span className="flex-none font-normal text-muted-foreground">{target?.label ?? lockedTarget.entityType}</span>
        <span className="flex-none font-mono text-xs">{code}</span>
        <span className="min-w-0 truncate">{orphaned ? '· deleted' : title ? `· ${title}` : ''}</span>
      </div>
    )
  }

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (open || disabled) return
    if (e.key === 'ArrowDown' || e.key === 'F4') {
      e.preventDefault()
      setTyped('')
      setOpen(true)
    } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      setTyped(e.key)
      setOpen(true)
    }
  }

  const noun = (target?.label ?? 'record').toLowerCase()

  return (
    <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-2">
      <select
        id={id}
        aria-label="Kind of record"
        value={type}
        disabled={disabled}
        onChange={(e) => {
          setPickedType(e.target.value)
          // A record of another table no longer applies.
          if (value && value.entityType !== e.target.value) onChange(null)
        }}
        className={cn(fieldBoxClass, 'h-8 border-input bg-transparent text-foreground outline-none focus:border-ring')}
      >
        {targets.map((t) => (
          <option key={t.type} value={t.type}>
            {t.label}
          </option>
        ))}
      </select>

      <PickerPopover<Option>
        open={open}
        onOpenChange={(next) => {
          if (next) setTyped('')
          setOpen(next)
        }}
        onTriggerKeyDown={onTriggerKeyDown}
        trigger={
          <button
            type="button"
            disabled={disabled || !target}
            aria-invalid={ariaInvalid || undefined}
            aria-haspopup="listbox"
            aria-label={`Pick a ${noun}`}
            data-record-trigger=""
            className={cn(
              fieldBoxClass,
              'h-8 justify-between gap-2 bg-transparent text-left font-normal outline-none focus-visible:border-ring',
              ariaInvalid ? 'border-bad-fg' : 'border-input',
            )}
          >
            <span className={cn('flex min-w-0 flex-1 items-baseline gap-2 truncate', !chosen && !code && 'text-muted-foreground')}>
              {code ? (
                <>
                  <span className="flex-none font-mono text-xs font-medium">{code}</span>
                  {title && <span className="min-w-0 truncate font-medium">{title}</span>}
                </>
              ) : (
                `Pick a ${noun}…`
              )}
            </span>
            <ChevronDown className="size-[13px] flex-none text-muted-foreground" strokeWidth={2} />
          </button>
        }
        title={target?.label}
        searchLabel={`Search ${noun}s`}
        placeholder={`Search by number or name…`}
        initialQuery={typed}
        search={search}
        keyOf={(o) => o.code}
        isCurrent={(o) => o.code === code}
        renderItem={(o) => (
          <span className="flex min-w-0 items-baseline gap-[7px]">
            <span className="flex-none font-mono text-xs font-medium">{o.code}</span>
            <span className="min-w-0 truncate text-[13px]">{o.title}</span>
          </span>
        )}
        onPick={(o) => onChange({ entityType: type, entityNo: o.code })}
        emptyText={(q) => (q ? `No ${noun} matches “${q}”.` : `There are no ${noun}s yet.`)}
      />
    </div>
  )
}
