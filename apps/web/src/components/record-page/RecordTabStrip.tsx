import { ChevronDown } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { fitTabs } from './tab-overflow'

export type StripTab = { id: string; label: string; badge?: number | string }

const GAP = 20 // gap-5
const tabClass =
  'relative inline-flex h-[38px] flex-none items-center gap-1.5 border-0 bg-transparent px-1 text-[13px] whitespace-nowrap transition-[color,transform] duration-[140ms] hover:-translate-y-px hover:text-foreground'

function TabLabel({ tab }: { tab: StripTab }) {
  return (
    <>
      <span data-tab-label>{tab.label}</span>
      {tab.badge !== undefined && (
        <span data-tab-badge className="tnum rounded-full bg-muted px-[7px] py-px text-[11px] font-medium text-muted-foreground">{tab.badge}</span>
      )}
    </>
  )
}

/**
 * The record page's tab bar. Tabs that don't fit the width move into a **More** menu at the end (the open tab always
 * stays in the strip), so an 11-tab profile never runs past the screen edge. Widths are measured from an invisible
 * copy of the strip and re-fitted on resize.
 */
export function RecordTabStrip({
  tabs,
  activeIndex,
  label,
  onSelect,
}: {
  tabs: readonly StripTab[]
  activeIndex: number
  label: string
  onSelect: (id: string) => void
}) {
  const stripRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ visible: number[]; hidden: number[] } | null>(null)
  const tabsKey = tabs.map((t) => `${t.id}:${t.label}:${t.badge ?? ''}`).join('|')

  useLayoutEffect(() => {
    const strip = stripRef.current
    const measure = measureRef.current
    if (!strip || !measure) return
    const refit = () => {
      const buttons = Array.from(measure.querySelectorAll<HTMLElement>('[data-measure-tab]'))
      const more = measure.querySelector<HTMLElement>('[data-measure-more]')
      const style = getComputedStyle(strip)
      const available = strip.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      setFit(
        fitTabs({
          widths: buttons.map((b) => b.offsetWidth),
          available,
          gap: GAP,
          moreWidth: more?.offsetWidth ?? 0,
          active: activeIndex,
        }),
      )
    }
    const observer = new ResizeObserver(refit)
    observer.observe(strip)
    observer.observe(measure)
    return () => observer.disconnect()
  }, [activeIndex, tabsKey])

  const visible = fit?.visible ?? tabs.map((_, i) => i)
  const hidden = fit?.hidden ?? []
  const hiddenHasBadge = hidden.some((i) => tabs[i]?.badge !== undefined)

  return (
    <div ref={stripRef} className="relative flex flex-none border-b border-border px-6 pt-3">
      {/* Invisible copy used only to measure each tab's natural width. */}
      <div ref={measureRef} aria-hidden inert className="pointer-events-none invisible absolute top-0 left-0 flex gap-5 whitespace-nowrap">
        {tabs.map((t) => (
          <span key={t.id} data-measure-tab className={cn(tabClass, 'font-semibold')}>
            <TabLabel tab={t} />
          </span>
        ))}
        <span data-measure-more className={cn(tabClass, 'font-medium')}>
          More <ChevronDown className="size-3.5" />
        </span>
      </div>

      <div role="tablist" aria-label={`${label} sections`} className="flex min-w-0 items-center gap-5 overflow-hidden">
        {visible.map((i) => {
          const t = tabs[i]
          if (!t) return null
          const active = i === activeIndex
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`rp-tab-${t.id}`}
              aria-selected={active}
              aria-controls="rp-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => onSelect(t.id)}
              title={i < 10 ? `${t.label} (${(i + 1) % 10})` : t.label}
              className={cn(
                tabClass,
                active ? 'font-semibold text-foreground shadow-[inset_0_-2px_0_0_var(--primary)]' : 'font-medium text-muted-foreground',
              )}
            >
              <TabLabel tab={t} />
            </button>
          )
        })}
      </div>

      {hidden.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`More sections (${hidden.length})`}
              className={cn(tabClass, 'ml-5 font-medium text-muted-foreground data-[state=open]:text-foreground')}
            >
              More
              {hiddenHasBadge && <span aria-hidden className="size-1.5 rounded-full bg-primary" />}
              <ChevronDown className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[180px]">
            {hidden.map((i) => {
              const t = tabs[i]
              if (!t) return null
              return (
                <DropdownMenuItem key={t.id} onSelect={() => onSelect(t.id)} className="justify-between gap-3">
                  <span data-tab-label>{t.label}</span>
                  <span className="flex items-center gap-2">
                    {t.badge !== undefined && (
                      <span className="tnum rounded-full bg-muted px-[7px] py-px text-[11px] font-medium text-muted-foreground">{t.badge}</span>
                    )}
                    {i < 10 && <kbd className="font-mono text-[11px] text-muted-foreground">{(i + 1) % 10}</kbd>}
                  </span>
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
