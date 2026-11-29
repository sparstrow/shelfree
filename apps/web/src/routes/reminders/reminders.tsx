import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { REMINDER_VIEWS } from '@/domain/reminders'
import { RemindersPage } from '@/features/reminders/RemindersPage'

/** `?view=` picks the page's view; an unknown value falls back to Mine. */
const remindersSearch = z.object({
  view: z.enum(REMINDER_VIEWS).optional().catch(undefined),
})

export const Route = createFileRoute('/reminders/reminders')({
  validateSearch: remindersSearch,
  component: RemindersRoute,
})

function RemindersRoute() {
  const { view } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <RemindersPage
      view={view ?? 'mine'}
      onViewChange={(next) => void navigate({ search: { view: next }, replace: true })}
    />
  )
}
