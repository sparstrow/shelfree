import { Outlet, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useUi } from '@/app/stores/ui'
import { applyTheme, useShownTheme } from '@/app/use-theme'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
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
          <Outlet />
        </main>
        <ReminderScheduler />
        {/* Bottom-centre: toasts must never cover the drawer's action buttons (right side). */}
        <Toaster position="bottom-center" />
      </div>
    </TooltipProvider>
  )
}
