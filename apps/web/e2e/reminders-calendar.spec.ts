import { type Page, expect, test } from '@playwright/test'

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** Date `days` from today in the browser/local clock (matches `seedReminders` `at(days, time)`). */
function seedOffsetDate(days: number): string {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Today in Kanalora's workspace zone (`Asia/Kolkata`), matching `workspaceNow().slice(0, 10)`. */
function workspaceToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}`
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`
}

function nextMondayFrom(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return addDaysIso(isoDate, ((1 - dow + 7) % 7) || 7)
}

function fullDateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return `${d} ${FULL_MONTHS[m - 1]} ${y}`
}

function monthTitleOf(isoDate: string): string {
  const [y, m] = isoDate.split('-').map(Number)
  return `${FULL_MONTHS[m - 1]} ${y}`
}

function shortDateLabel(isoDate: string): string {
  const [, m, d] = isoDate.split('-').map(Number)
  return `${d} ${SHORT_MONTHS[m - 1]}`
}

async function openCalendarAt(page: Page, isoDate: string) {
  await page.goto(`/reminders?layout=calendar&date=${isoDate}`)
  await expect(page.getByRole('button', { name: 'Month', exact: true })).toBeVisible()
}

test.describe('Reminders calendar view', () => {
  test('switches to Calendar (layout=calendar) and shows a seeded reminder on its day', async ({ page }) => {
    const rem1Date = seedOffsetDate(5)
    await page.goto('/reminders')
    await expect(page.getByRole('grid', { name: 'reminders' })).toBeVisible()

    await page.getByRole('button', { name: 'Calendar', exact: true }).click()
    await expect(page).toHaveURL(/layout=calendar/)
    await expect(page.getByRole('button', { name: 'Month', exact: true })).toBeVisible()

    const dayCell = page.getByRole('gridcell', { name: fullDateLabel(rem1Date), exact: true })
    await expect(dayCell.getByRole('button', { name: /REM00001 · PO00001/ })).toBeVisible()
  })

  test('navigates next, previous and Today', async ({ page }) => {
    const today = workspaceToday()
    const nextMonth = addDaysIso(`${today.slice(0, 7)}-15`, 25)
    await openCalendarAt(page, today)

    const heading = page.locator('section[aria-label="Calendar"] h2')
    await expect(heading).toHaveText(monthTitleOf(today))

    await page.getByRole('button', { name: 'Next month', exact: true }).click()
    await expect(heading).toHaveText(monthTitleOf(nextMonth))

    await page.getByRole('button', { name: 'Previous month', exact: true }).click()
    await expect(heading).toHaveText(monthTitleOf(today))

    await page.getByRole('button', { name: 'Next month', exact: true }).click()
    await expect(heading).toHaveText(monthTitleOf(nextMonth))

    await page.getByRole('button', { name: 'Today', exact: true }).click()
    await expect(heading).toHaveText(monthTitleOf(today))
  })

  test('Week scale shows a reminder in its hour', async ({ page }) => {
    const rem1Date = seedOffsetDate(5)
    await openCalendarAt(page, rem1Date)
    await page.getByRole('button', { name: 'Week', exact: true }).click()
    await expect(page).toHaveURL(/scale=week/)

    const chip = page.getByRole('button', { name: /REM00001 · PO00001.*10:00/ })
    await expect(chip).toBeVisible()
    await expect(page.getByText('10:00', { exact: true }).first()).toBeVisible()
  })

  test('clicking a day pre-fills New reminder with that date', async ({ page }) => {
    const rem1Date = seedOffsetDate(5)
    const targetDate = addDaysIso(rem1Date, 1)
    await openCalendarAt(page, rem1Date)

    const dayCell = page.getByRole('gridcell', { name: fullDateLabel(targetDate), exact: true })
    // Click near the top-left day number so the click lands on empty day space rather than any chip.
    await dayCell.click({ position: { x: 8, y: 8 } })

    const dialog = page.getByRole('dialog', { name: 'New reminder' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Date', { exact: true })).toHaveValue(targetDate)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('chip popover Done marks the reminder done and updates the chip', async ({ page }) => {
    const rem1Date = seedOffsetDate(5)
    await openCalendarAt(page, rem1Date)

    // Switch to All I can see so completed reminders stay visible on the calendar as Done.
    await page.getByRole('tab', { name: 'All I can see', exact: true }).click()
    await expect(page).toHaveURL(/view=all/)

    const chip = page.getByRole('button', { name: /REM00001 · PO00001.*Open/ })
    await chip.click()

    const popover = page.locator('[data-slot="popover-content"]')
    await expect(popover).toBeVisible()
    await expect(popover).toContainText('Kailash Ceramics Works')
    await popover.getByRole('button', { name: 'Done', exact: true }).click()

    await expect(page.getByRole('button', { name: /REM00001 · PO00001.*Done/ })).toBeVisible()
  })

  test('dragging a chip to another day shows a move toast and Undo restores it', async ({ page }) => {
    const rem1Date = seedOffsetDate(5)
    const targetDate = addDaysIso(rem1Date, 1)
    await openCalendarAt(page, rem1Date)

    const sourceCell = page.getByRole('gridcell', { name: fullDateLabel(rem1Date), exact: true })
    const targetCell = page.getByRole('gridcell', { name: fullDateLabel(targetDate), exact: true })
    const chip = sourceCell.getByRole('button', { name: /REM00001 · PO00001/ })

    const chipBox = await chip.boundingBox()
    const targetBox = await targetCell.boundingBox()
    expect(chipBox).not.toBeNull()
    expect(targetBox).not.toBeNull()
    if (!chipBox || !targetBox) return

    await page.mouse.move(chipBox.x + chipBox.width / 2, chipBox.y + chipBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 16, { steps: 10 })
    await page.mouse.up()

    await expect(page.getByText(`REM00001 moved to ${shortDateLabel(targetDate)}, 10:00`)).toBeVisible()
    await expect(targetCell.getByRole('button', { name: /REM00001 · PO00001/ })).toBeVisible()
    await expect(sourceCell.getByRole('button', { name: /REM00001 · PO00001/ })).toHaveCount(0)

    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(sourceCell.getByRole('button', { name: /REM00001 · PO00001/ })).toBeVisible()
    await expect(targetCell.getByRole('button', { name: /REM00001 · PO00001/ })).toHaveCount(0)
  })

  test('a weekly repeat shows projected chips', async ({ page }) => {
    const firstMonday = nextMondayFrom(workspaceToday())
    const secondMonday = addDaysIso(firstMonday, 7)
    await openCalendarAt(page, firstMonday)

    await expect(
      page.getByRole('gridcell', { name: fullDateLabel(firstMonday), exact: true }).getByRole('button', { name: /REM00002/ }),
    ).toBeVisible()

    // Navigate to the second Monday's month if it crossed a month boundary.
    if (secondMonday.slice(0, 7) !== firstMonday.slice(0, 7)) {
      await page.getByRole('button', { name: 'Next month', exact: true }).click()
    }
    const projectedChip = page
      .getByRole('gridcell', { name: fullDateLabel(secondMonday), exact: true })
      .getByRole('button', { name: /REM00002.*Projected/ })
    await expect(projectedChip).toBeVisible()
    await expect(projectedChip).toHaveAttribute('data-projected', 'true')
  })

  test('Week starts on = Sunday puts Sunday first on the calendar', async ({ page }) => {
    await page.goto('/settings/ws-regional')
    await expect(page.getByRole('heading', { name: 'Regional & format', level: 1 })).toBeVisible()
    await page.getByLabel('Week starts on', { exact: true }).selectOption('Sunday')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('No unsaved changes')).toBeVisible()

    await openCalendarAt(page, workspaceToday())
    await expect(page.getByRole('grid').getByRole('columnheader').first()).toHaveText('Sun')
  })

  test('L toggles between list and calendar', async ({ page }) => {
    await page.goto('/reminders')
    await expect(page.getByRole('grid', { name: 'reminders' })).toBeVisible()

    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('l')
    await expect(page).toHaveURL(/layout=calendar/)
    await expect(page.getByRole('button', { name: 'Month', exact: true })).toBeVisible()

    await page.keyboard.press('l')
    await expect(page).toHaveURL(/layout=list/)
    await expect(page.getByRole('grid', { name: 'reminders' })).toBeVisible()
  })

  test('personal Reminders opens in = Calendar opens /reminders in calendar layout', async ({ page }) => {
    await page.goto('/settings/me-notifications')
    await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible()
    await page.getByLabel('Reminders opens in', { exact: true }).selectOption('calendar')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()

    await page.goto('/reminders')
    await expect(page.getByRole('button', { name: 'Month', exact: true })).toBeVisible()
  })
})

test.describe('Reminders calendar on phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('shows status dots and a selected-day agenda on Month, and 7-day agenda on Week', async ({ page }) => {
    const rem1Date = seedOffsetDate(5)
    await openCalendarAt(page, rem1Date)

    const cell = page.getByRole('gridcell', { name: fullDateLabel(rem1Date), exact: true })
    await expect(cell.locator('[data-event-dot]')).toBeVisible()

    await cell.click()
    const agenda = page.getByRole('region', { name: `Agenda for ${fullDateLabel(rem1Date)}` })
    await expect(agenda).toBeVisible()
    await expect(agenda.getByRole('button', { name: /REM00001 · PO00001/ })).toBeVisible()

    await page.getByRole('button', { name: 'Week', exact: true }).click()
    await expect(page).toHaveURL(/scale=week/)
    await expect(page.getByRole('button', { name: /REM00001 · PO00001/ })).toBeVisible()
  })
})
