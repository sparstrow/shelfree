import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { useMe } from '@/data/queries/session'
import { REMINDER_VIEWS } from '@/domain/reminders'
import { RemindersPage } from '@/features/reminders/RemindersPage'
import { workspaceNow } from '@/lib/workspace-clock'

function isIsoDate(value: string): boolean {
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/** URL search params for Reminders (`?view=`, `?layout=`, `?scale=`, `?date=`); unknown values fall back to defaults. */
const remindersSearch = z.object({
  view: z.enum(REMINDER_VIEWS).optional().catch(undefined),
  layout: z.enum(['list', 'calendar']).optional().catch(undefined),
  scale: z.enum(['month', 'week']).optional().catch(undefined),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isIsoDate)
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/reminders/reminders')({
  validateSearch: remindersSearch,
  component: RemindersRoute,
})

function RemindersRoute() {
  const { view, layout, scale, date } = Route.useSearch()
  const navigate = Route.useNavigate()
  const me = useMe().data
  const [today] = useState(() => workspaceNow().slice(0, 10))

  return (
    <RemindersPage
      view={view ?? 'mine'}
      onViewChange={(next) => void navigate({ search: (prev) => ({ ...prev, view: next }), replace: true })}
      layout={layout ?? me?.remindersLayout ?? 'list'}
      onLayoutChange={(next) => void navigate({ search: (prev) => ({ ...prev, layout: next }), replace: true })}
      scale={scale ?? me?.remindersScale ?? 'month'}
      anchor={date ?? today}
      onCalendarChange={({ scale: nextScale, anchor: nextAnchor }) =>
        void navigate({
          search: (prev) => ({
            ...prev,
            ...(nextScale !== undefined ? { scale: nextScale } : {}),
            ...(nextAnchor !== undefined ? { date: nextAnchor } : {}),
          }),
          replace: true,
        })
      }
    />
  )
}
