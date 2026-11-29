import { ChevronDown } from 'lucide-react'
import { type ReactNode, useMemo, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { snoozeError } from '@/domain/reminders'
import { cn } from '@/lib/utils'
import { snoozeOptions } from './format'
import { useSnoozeDefaults, useSnoozeOptions } from './use-snooze'
import { workspaceNow } from '@/lib/workspace-clock'

const inputClass =
  'h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-[13px] text-foreground outline-none transition-colors focus:border-ring aria-invalid:border-bad-fg'

/** Date + time inputs for "Pick date & time". Enter snoozes, the error stays under the inputs. */
export function SnoozePickForm({
  onSubmit,
  onCancel,
  autoFocus = true,
}: {
  onSubmit: (until: string) => void | Promise<unknown>
  onCancel?: () => void
  autoFocus?: boolean
}) {
  const { defaultTime } = useSnoozeDefaults()
  const [initial] = useState(() => {
    const tomorrow = snoozeOptions(['tomorrow'], workspaceNow(), defaultTime)[0].until ?? ''
    return { date: tomorrow.slice(0, 10), time: tomorrow.slice(11, 16) }
  })
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time)
  const [error, setError] = useState('')

  const submit = () => {
    const until = `${date}T${time}`
    const problem = date && time ? snoozeError(until, workspaceNow()) : 'Pick a date and time.'
    if (problem) {
      setError(problem)
      return
    }
    void onSubmit(until)
  }

  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        submit()
      }}
    >
      <div className="grid grid-cols-[1fr_96px] gap-2">
        <input
          type="date"
          aria-label="Snooze until date"
          value={date}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          onChange={(e) => {
            setDate(e.target.value)
            setError('')
          }}
          className={inputClass}
        />
        <input
          type="time"
          aria-label="Snooze until time"
          value={time}
          aria-invalid={!!error}
          onChange={(e) => {
            setTime(e.target.value)
            setError('')
          }}
          className={inputClass}
        />
      </div>
      {error && (
        <div role="alert" className="animate-sf-slide text-[11.5px] font-medium text-bad-fg">
          {error}
        </div>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="hover-lift h-[30px] rounded-lg border border-input bg-transparent px-3 text-[12.5px] font-medium text-foreground hover:bg-tint-10"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="hover-lift h-[30px] rounded-lg border-0 bg-primary px-[14px] text-[12.5px] font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          Snooze
        </button>
      </div>
    </form>
  )
}

export interface SnoozeMenuProps {
  /** Called with the chosen time (`YYYY-MM-DDTHH:mm`, always in the future). */
  onSnooze: (until: string) => void | Promise<unknown>
  disabled?: boolean
  /** Replaces the default "Snooze ▾" button (rendered `asChild`, so pass one focusable element). */
  children?: ReactNode
  /** Open "Pick date & time" from outside (a row's right-click menu). Uncontrolled when omitted. */
  pickOpen?: boolean
  onPickOpenChange?: (open: boolean) => void
  /** Open or close the preset menu from outside (the bell's `Z`). Uncontrolled when omitted. */
  menuOpen?: boolean
  onMenuOpenChange?: (open: boolean) => void
  align?: 'start' | 'center' | 'end'
  className?: string
}

/**
 * Snooze ▾ — the workspace's presets (15 minutes, 1 hour, Tomorrow, Next Monday), each with the exact time it
 * means, and "Pick date & time", which opens a small date + time popover under the same button.
 */
export function SnoozeMenu({
  onSnooze,
  disabled,
  children,
  pickOpen,
  onPickOpenChange,
  menuOpen: menuOpenProp,
  onMenuOpenChange,
  align = 'end',
  className,
}: SnoozeMenuProps) {
  const [innerPick, setInnerPick] = useState(false)
  const picking = pickOpen ?? innerPick
  const setPicking = (open: boolean) => {
    setInnerPick(open)
    onPickOpenChange?.(open)
  }
  const [innerMenu, setInnerMenu] = useState(false)
  const menuOpen = menuOpenProp ?? innerMenu
  const setMenuOpen = (open: boolean) => {
    setInnerMenu(open)
    onMenuOpenChange?.(open)
  }
  const wantPick = useRef(false)

  return (
    <Popover open={picking} onOpenChange={setPicking}>
      <PopoverAnchor asChild>
        <span className="inline-flex">
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild disabled={disabled}>
              {children ?? (
                <button
                  type="button"
                  disabled={disabled}
                  aria-label="Snooze"
                  className={cn(
                    'hover-lift inline-flex h-[26px] items-center gap-1 rounded-md border border-border bg-card px-2 text-[12px] font-medium text-foreground hover:bg-tint-12 disabled:pointer-events-none disabled:opacity-45',
                    className,
                  )}
                >
                  Snooze
                  <ChevronDown className="size-3 text-muted-foreground" strokeWidth={2.2} />
                </button>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align={align}
              className="min-w-[210px]"
              onCloseAutoFocus={(e) => {
                // "Pick date & time" opens its popover once the menu has fully closed (focus goes into it).
                if (wantPick.current) {
                  e.preventDefault()
                  wantPick.current = false
                  setPicking(true)
                }
              }}
            >
              {menuOpen && <SnoozeItems onSnooze={onSnooze} onPick={() => (wantPick.current = true)} />}
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </PopoverAnchor>
      <PopoverContent align={align} className="w-[260px] p-3">
        <SnoozePickForm
          onCancel={() => setPicking(false)}
          onSubmit={async (until) => {
            setPicking(false)
            await onSnooze(until)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

function SnoozeItems({ onSnooze, onPick }: { onSnooze: (until: string) => void | Promise<unknown>; onPick: () => void }) {
  const options = useSnoozeOptions()
  return (
    <>
      {options.map((o) => (
        <DropdownMenuItem
          key={o.preset}
          onSelect={() => {
            if (o.until) void onSnooze(o.until)
            else onPick()
          }}
          className="justify-between gap-4"
        >
          <span>{o.label}</span>
          {o.hint && <span className="tnum text-[11.5px] text-muted-foreground">{o.hint}</span>}
        </DropdownMenuItem>
      ))}
    </>
  )
}

/**
 * The same choices in a dialog — for a keyboard shortcut (Reminders page `Z`) where there is no button to
 * hang a menu on. Presets are buttons (first one focused); "Pick date & time" is the form underneath.
 */
export function SnoozeDialog({
  open,
  onOpenChange,
  heading,
  onSnooze,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What is being snoozed, e.g. `REM00001 · PO00001`. */
  heading?: string
  onSnooze: (until: string) => void | Promise<unknown>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[360px] gap-3">
        <DialogHeader>
          <DialogTitle>Snooze reminder</DialogTitle>
          <DialogDescription className={heading ? undefined : 'sr-only'}>{heading ?? 'Choose when it should ring again.'}</DialogDescription>
        </DialogHeader>
        {open && <SnoozeDialogBody onSnooze={onSnooze} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function SnoozeDialogBody({ onSnooze, onDone }: { onSnooze: (until: string) => void | Promise<unknown>; onDone: () => void }) {
  const options = useSnoozeOptions()
  const timed = useMemo(() => options.filter((o) => o.until), [options])
  const hasPick = options.some((o) => !o.until)
  return (
    <div className="flex flex-col gap-1">
      {timed.map((o, i) => (
        <button
          key={o.preset}
          type="button"
          autoFocus={i === 0}
          onClick={() => {
            onDone()
            void onSnooze(o.until as string)
          }}
          className="hover-lift flex h-9 items-center justify-between gap-4 rounded-lg border border-border bg-card px-3 text-left text-[13px] font-medium hover:bg-tint-12"
        >
          <span>{o.label}</span>
          <span className="tnum text-[11.5px] font-normal text-muted-foreground">{o.hint}</span>
        </button>
      ))}
      {hasPick && (
        <div className="mt-2 border-t border-border pt-3">
          <div className="mb-2 text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">Pick date &amp; time</div>
          <SnoozePickForm
            autoFocus={false}
            onSubmit={async (until) => {
              onDone()
              await onSnooze(until)
            }}
          />
        </div>
      )}
    </div>
  )
}
