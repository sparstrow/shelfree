import { Check, Search } from 'lucide-react'
import { type KeyboardEvent, type ReactElement, type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface PickerPopoverProps<T> {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The element that opens the popover (rendered `asChild`, so it keeps its own look and ref). */
  trigger: ReactElement
  /** Key handler for the closed trigger (e.g. ↓ opens, typing a letter opens with it as the search text). */
  onTriggerKeyDown?: (e: KeyboardEvent<HTMLElement>) => void
  /** Small heading above the search box. */
  title?: string
  searchLabel: string
  placeholder: string
  /** Search text the popover opens with. */
  initialQuery?: string
  /** The matches for a query, best first. Keep it stable (`useCallback`) — it runs on every keystroke. */
  search: (query: string) => readonly T[]
  keyOf: (item: T) => string
  isCurrent?: (item: T) => boolean
  renderItem: (item: T) => ReactNode
  onPick: (item: T) => void
  emptyText: (query: string) => string
  align?: 'start' | 'center' | 'end'
}

/**
 * The shared searchable-list popover: a search box, a highlighted list, ↑ ↓ / PgUp / PgDn move, Enter picks,
 * Esc closes and focus returns to the trigger. `RecordLookup` is built on it. (`ContactPicker` keeps its own
 * copy for now: its quick-create form lives inside the same popover and its behaviour must not change.)
 */
export function PickerPopover<T>({
  open,
  onOpenChange,
  trigger,
  onTriggerKeyDown,
  title,
  searchLabel,
  placeholder,
  initialQuery = '',
  search,
  keyOf,
  isCurrent,
  renderItem,
  onPick,
  emptyText,
  align = 'start',
}: PickerPopoverProps<T>) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild onKeyDown={onTriggerKeyDown}>
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        align={align}
        data-lk-pop=""
        aria-label={title ?? searchLabel}
        // The search box takes focus itself (below); Radix returns focus to the trigger on close.
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="flex max-h-[392px] w-[360px] max-w-[calc(100vw-16px)] flex-col gap-0 overflow-hidden rounded-[10px] border border-border bg-card p-0 text-foreground shadow-pop"
      >
        <PickerBody
          title={title}
          searchLabel={searchLabel}
          placeholder={placeholder}
          initialQuery={initialQuery}
          search={search}
          keyOf={keyOf}
          isCurrent={isCurrent}
          renderItem={renderItem}
          onPick={(item) => {
            onOpenChange(false)
            onPick(item)
          }}
          emptyText={emptyText}
        />
      </PopoverContent>
    </Popover>
  )
}

type BodyProps<T> = Pick<
  PickerPopoverProps<T>,
  'title' | 'searchLabel' | 'placeholder' | 'initialQuery' | 'search' | 'keyOf' | 'isCurrent' | 'renderItem' | 'onPick' | 'emptyText'
>

/** Mounted each time the popover opens, so the query and highlight start fresh. */
function PickerBody<T>({
  title,
  searchLabel,
  placeholder,
  initialQuery = '',
  search,
  keyOf,
  isCurrent,
  renderItem,
  onPick,
  emptyText,
}: BodyProps<T>) {
  const listboxId = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const optionRefs = useRef(new Map<number, HTMLDivElement>())
  const [q, setQ] = useState(initialQuery)
  const results = useMemo(() => search(q), [search, q])
  const [hi, setHi] = useState(() => {
    if (initialQuery) return 0
    const at = isCurrent ? results.findIndex(isCurrent) : -1
    return at >= 0 ? at : 0
  })

  useEffect(() => {
    const el = searchRef.current
    if (!el) return
    el.focus()
    const len = el.value.length
    try {
      el.setSelectionRange(len, len)
    } catch {
      // Not selectable: ignore.
    }
  }, [])

  const move = (to: number) => {
    const next = Math.max(0, Math.min(results.length - 1, to))
    setHi(next)
    optionRefs.current.get(next)?.scrollIntoView?.({ block: 'nearest' })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      move(hi + 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      move(hi - 1)
    } else if (e.key === 'PageDown') {
      e.preventDefault()
      move(hi + 6)
    } else if (e.key === 'PageUp') {
      e.preventDefault()
      move(hi - 6)
    } else if (e.key === 'Enter') {
      // Enter picks and must not also submit a form or dialog behind the popover.
      e.preventDefault()
      e.stopPropagation()
      const item = results[hi]
      if (item !== undefined) onPick(item)
    }
    // Esc and Tab are left to Radix: Esc closes only this popover and focus returns to the trigger.
  }

  const qTrim = q.trim()
  const count = results.length

  return (
    <>
      {title && (
        <div className="px-3 pt-[9px] text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">{title}</div>
      )}
      <div className="mx-2 mt-1.5 flex h-9 items-center gap-2 rounded-lg border border-input px-2.5 focus-within:border-ring">
        <Search className="size-[14px] flex-none text-muted-foreground" strokeWidth={2} />
        <input
          ref={searchRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setHi(0)
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={searchLabel}
          role="combobox"
          aria-expanded
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-activedescendant={results[hi] !== undefined ? `${listboxId}-${hi}` : undefined}
          className="h-[34px] min-w-0 flex-1 border-0 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
        />
        {qTrim && (
          <span className="tnum flex-none text-[11px] text-muted-foreground">
            {count} {count === 1 ? 'match' : 'matches'}
          </span>
        )}
      </div>

      <div id={listboxId} data-lk-list="" role="listbox" aria-label={searchLabel} className="max-h-[268px] min-h-0 flex-1 overflow-auto p-1.5">
        {count === 0 && <div className="px-2.5 pt-3 pb-2 text-center text-[12.5px] text-muted-foreground">{emptyText(qTrim)}</div>}
        {results.map((item, idx) => {
          const active = idx === hi
          return (
            <div
              key={keyOf(item)}
              id={`${listboxId}-${idx}`}
              ref={(el) => {
                if (el) optionRefs.current.set(idx, el)
                else optionRefs.current.delete(idx)
              }}
              role="option"
              aria-selected={active}
              onMouseMove={() => {
                if (hi !== idx) setHi(idx)
              }}
              onClick={() => onPick(item)}
              className={cn(
                'flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-[7px] px-2 py-1.5 transition-colors duration-[120ms]',
                active ? 'bg-tint-10' : 'bg-transparent',
              )}
            >
              <div className="min-w-0 flex-1">{renderItem(item)}</div>
              {isCurrent?.(item) && <Check className="size-[14px] flex-none text-primary" strokeWidth={2.4} />}
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-3 border-t border-border px-3 py-[7px] text-[11px] text-muted-foreground">
        <span>↑↓ move</span>
        <span>Enter pick</span>
        <span>Esc close</span>
      </div>
    </>
  )
}
