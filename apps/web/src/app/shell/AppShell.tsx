import { Outlet, useRouterState } from '@tanstack/react-router'
import { Fragment, useEffect } from 'react'
import { useUi } from '@/app/stores/ui'
import { applyTheme, useShownTheme } from '@/app/use-theme'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useMe } from '@/data/queries/session'
import { useSettings } from '@/data/queries/settings'
import { displayFormat } from '@/lib/format'
import { ReminderScheduler } from './ReminderScheduler'
import { Sidebar } from './Sidebar'
import { TabStrip } from './TabStrip'
import { describePath } from './use-active-page'
import { useGoKeys } from './use-go-keys'

/** App frame: sidebar · workspace tabs · the routed page. */
export function AppShell() {
  const theme = useShownTheme()
  const syncActiveTab = useUi((s) => s.syncActiveTab)
  const pushRecent = useUi((s) => s.pushRecent)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  useGoKeys()
  // Display formats (lib/format.ts) are set by the data layer — from storage before the first paint, then on every
  // save. Reading the two queries re-renders the shell after a save; the key is only what the screen prints, so the
  // page is drawn again when (and only when) that changes — never on first load.
  useSettings()
  useMe()
  const shown = displayFormat()
  const formatKey = `${shown.currency}|${shown.dateFmt}|${shown.numFmt}`

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  // The active workspace tab follows the URL; list pages feed "recent pages".
  useEffect(() => {
    if (pathname === '/') return
    syncActiveTab(pathname)
    const at = describePath(pathname)
    if (at.kind === 'page' && at.rest.length === 0) pushRecent(pathname)
  }, [pathname, syncActiveTab, pushRecent])

  return (
    <TooltipProvider delayDuration={400}>
      <div className="flex h-screen w-full overflow-clip bg-background text-foreground">
        <Sidebar />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TabStrip />
          <Fragment key={formatKey}>
            <Outlet />
          </Fragment>
        </main>
        <ReminderScheduler />
        {/* Bottom-centre: toasts must never cover the drawer's action buttons (right side). */}
        <Toaster position="bottom-center" />
      </div>
    </TooltipProvider>
  )
}
