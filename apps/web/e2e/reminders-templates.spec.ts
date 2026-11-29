import { type Page, expect, test } from '@playwright/test'

/**
 * Reminders on the page templates (ListPage, RecordPage, DocumentPage, EditableDrawer) and the
 * delete-with-open-reminders flow. Seed: PO00001 has REM00001 (mine) and REM00008 (someone else's, private note);
 * V00003 has REM00007; PO00008 is a draft with no reminder; the signed-in person is Kavitha.
 */

const dialog = (page: Page) => page.getByRole('dialog')

/** The Reminders page (all views), read in a second tab of the same profile so the first tab keeps its Undo toast. */
async function remindersPageText(page: Page): Promise<string> {
  const other = await page.context().newPage()
  await other.goto('/reminders?view=all')
  const grid = other.getByRole('grid')
  await expect(grid).toBeVisible()
  await expect(grid.getByRole('row').nth(1)).toBeVisible() // past the header row: the data has loaded
  const text = (await grid.innerText()).replace(/\s+/g, ' ')
  await other.close()
  return text
}

/** Adds a reminder on the open dialog (record fixed) with a short note. */
async function saveReminder(page: Page, note: string) {
  const form = dialog(page)
  await expect(form.getByRole('heading', { name: 'New reminder' })).toBeVisible()
  await form.getByRole('textbox', { name: 'Notes' }).fill(note)
  await form.getByRole('button', { name: /^(Add|Create|Save)/ }).click()
  await expect(form).toBeHidden()
}

test.describe('Reminders card on a document', () => {
  test('PO00001 shows its reminders; someone else’s note reads Private note', async ({ page }) => {
    await page.goto('/purchasing/purchase-orders/PO00001')
    const panel = page.locator('[data-reminders-panel="PO00001"]')
    await expect(panel).toBeVisible()
    await expect(panel.locator('[data-reminder="REM00001"]')).toContainText('Delayed lids')
    await expect(panel.locator('[data-reminder="REM00008"]')).toContainText('Private note')
    await expect(panel).not.toContainText('kiln dispatch slot')
  })

  test('the card is the last one on the page and Shift + R opens the dialog with the record fixed', async ({ page }) => {
    await page.goto('/purchasing/purchase-orders/PO00001')
    await expect(page.locator('[data-reminders-panel="PO00001"]')).toBeVisible()
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('Shift+R')
    const form = dialog(page)
    await expect(form.getByRole('heading', { name: 'New reminder' })).toBeVisible()
    await expect(form.locator('[data-record-locked]')).toContainText('PO00001')
    await page.keyboard.press('Escape')
    await expect(form).toBeHidden()
  })

  test('a new, unsaved document has no Reminders card', async ({ page }) => {
    await page.goto('/purchasing/purchase-orders/new')
    await expect(page.getByRole('heading', { name: 'New purchase order' })).toBeVisible()
    await expect(page.locator('[data-reminders-panel]')).toHaveCount(0)
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('Shift+R')
    await expect(dialog(page)).toHaveCount(0)
  })

  for (const [name, path, no] of [
    ['purchase receipt', '/purchasing/purchase-receipts/GRN00005', 'GRN00005'],
    ['bill of materials', '/production/bills-of-materials/BOM00001', 'BOM00001'],
  ] as const) {
    test(`a ${name} shows its Reminders card`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator(`[data-reminders-panel="${no}"] [data-reminder]`)).toHaveCount(1)
    })
  }
})

test.describe('Reminders tab on a record page', () => {
  test('vendor V00003 has a Reminders tab with a badge, and ?tab=reminders opens it', async ({ page }) => {
    await page.goto('/purchasing/vendors/V00003')
    // 11 tabs don't fit a 1440 px screen: Reminders sits under More, with its badge there.
    await page.getByRole('button', { name: /^More sections/ }).click()
    const item = page.getByRole('menuitem', { name: /^Reminders/ })
    await expect(item).toContainText('1')
    await item.click()
    await expect(page).toHaveURL(/tab=reminders/)
    // The open tab always takes a place in the strip.
    await expect(page.getByRole('tab', { name: /^Reminders/ })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('[data-reminders-panel="V00003"] [data-reminder="REM00007"]')).toBeVisible()

    await page.goto('/purchasing/vendors/V00003?tab=reminders')
    await expect(page.locator('[data-reminders-panel="V00003"] [data-reminder="REM00007"]')).toBeVisible()
  })

  test('Shift + R works from any tab, but not while editing', async ({ page }) => {
    await page.goto('/purchasing/vendors/V00003')
    await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible()
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('Shift+R')
    await expect(dialog(page).locator('[data-record-locked]')).toContainText('V00003')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)

    await page.keyboard.press('e')
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
    await page.locator('#rp-panel').click({ position: { x: 4, y: 4 } })
    await page.keyboard.press('Shift+R')
    await expect(dialog(page)).toHaveCount(0)
  })

  test('a reminder added from the tab raises the badge', async ({ page }) => {
    await page.goto('/purchasing/vendors/V00003?tab=reminders')
    const panel = page.locator('[data-reminders-panel="V00003"]')
    await panel.getByRole('button', { name: 'Add reminder' }).click()
    await saveReminder(page, 'Ask about the carton lead time')
    await expect(page.getByRole('tab', { name: /^Reminders/ }).locator('[data-tab-badge]')).toHaveText('2')
    await expect(panel).toContainText('Ask about the carton lead time')
  })
})

test.describe('Add reminder on a list', () => {
  test('right-click a row on Purchase orders → Add reminder… opens the dialog locked to that order', async ({ page }) => {
    await page.goto('/purchasing/purchase-orders')
    await expect(page.getByRole('grid')).toBeVisible()
    await page.getByRole('row', { name: /PO00003/ }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Add reminder…' }).click()
    const form = dialog(page)
    await expect(form.locator('[data-record-locked]')).toContainText('PO00003')
    await saveReminder(page, 'Check the dispatch')
    await page.goto('/purchasing/purchase-orders/PO00003')
    await expect(page.locator('[data-reminders-panel="PO00003"]')).toContainText('Check the dispatch')
  })

  test('Shift + R on the selected row opens the dialog for that row', async ({ page }) => {
    await page.goto('/purchasing/vendors')
    await expect(page.getByRole('grid')).toBeVisible()
    await page.getByRole('row', { name: /V00002/ }).click()
    await page.keyboard.press('Shift+R')
    await expect(dialog(page).locator('[data-record-locked]')).toContainText('V00002')
  })

  test('a list that does not opt in has no Add reminder… entry', async ({ page }) => {
    await page.goto('/purchasing/carriers')
    await expect(page.getByRole('grid')).toBeVisible()
    await page.getByRole('row').nth(1).click({ button: 'right' })
    await expect(page.getByRole('menuitem', { name: 'Copy number' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Add reminder…' })).toHaveCount(0)
  })

  test('the Contacts drawer shows a Reminders card in view mode only', async ({ page }) => {
    await page.goto('/people/contacts')
    await expect(page.getByRole('grid')).toBeVisible()
    await page.getByRole('row').nth(1).click()
    const drawer = page.getByRole('complementary', { name: /^Contact / })
    await expect(drawer.locator('[data-reminders-panel]')).toBeVisible()
    await page.keyboard.press('e')
    await expect(drawer.locator('[data-reminders-panel]')).toHaveCount(0)
  })
})

test.describe('Deleting a record that has open reminders', () => {
  /** A draft purchase order (PO00008) with one open reminder. */
  async function draftWithReminder(page: Page) {
    await page.goto('/purchasing/purchase-orders')
    await expect(page.getByRole('grid')).toBeVisible()
    await page.getByRole('row', { name: /PO00008/ }).click()
    await page.keyboard.press('Shift+R')
    await saveReminder(page, 'Chase the draft')
  }

  const ask = (page: Page) => page.locator('[data-reminder-delete]')

  test('a record with no open reminders gets only the usual confirm', async ({ page }) => {
    await page.goto('/purchasing/purchase-orders')
    await page.getByRole('row', { name: /PO00008/ }).click()
    await page.getByRole('button', { name: 'Delete purchase order' }).click()
    await expect(dialog(page).getByRole('heading', { name: 'Delete this purchase order?' })).toBeVisible()
    await expect(ask(page)).toHaveCount(0)
  })

  test('Keep reminder: the order goes and the reminder stays, marked “· deleted”', async ({ page }) => {
    await draftWithReminder(page)
    await page.getByRole('button', { name: 'Delete purchase order' }).click()
    await expect(ask(page).getByRole('heading', { name: 'PO00008 has 1 open reminder. What should happen to it?' })).toBeVisible()
    await ask(page).getByRole('button', { name: 'Keep reminder' }).click()
    await dialog(page).getByRole('button', { name: 'Delete purchase order' }).click()
    await expect(page.getByText('Showing 1–9 of 9 purchase orders')).toBeVisible()
    expect(await remindersPageText(page)).toContain('PO00008 · deleted')
  })

  test('Keep reminder, then Undo: the order is back and its reminder is no longer marked deleted', async ({ page }) => {
    await draftWithReminder(page)
    await page.getByRole('button', { name: 'Delete purchase order' }).click()
    await ask(page).getByRole('button', { name: 'Keep reminder' }).click()
    await dialog(page).getByRole('button', { name: 'Delete purchase order' }).click()
    await expect(page.getByText('Showing 1–9 of 9 purchase orders')).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByText('Showing 1–10 of 10 purchase orders')).toBeVisible()
    const text = await remindersPageText(page)
    expect(text).toContain('Chase the draft')
    expect(text).not.toContain('PO00008 · deleted')
    await page.goto('/purchasing/purchase-orders/PO00008')
    await expect(page.locator('[data-reminders-panel="PO00008"]')).toContainText('Chase the draft')
  })

  test('Delete with purchase order: the reminder goes with it', async ({ page }) => {
    await draftWithReminder(page)
    await page.getByRole('button', { name: 'Delete purchase order' }).click()
    await ask(page).getByRole('button', { name: 'Delete with purchase order' }).click()
    await dialog(page).getByRole('button', { name: 'Delete purchase order' }).click()
    await expect(page.getByText('Showing 1–9 of 9 purchase orders')).toBeVisible()
    expect(await remindersPageText(page)).not.toContain('Chase the draft')
  })

  test('Delete with purchase order, then Undo: the order and its reminder come back', async ({ page }) => {
    await draftWithReminder(page)
    await page.getByRole('button', { name: 'Delete purchase order' }).click()
    await ask(page).getByRole('button', { name: 'Delete with purchase order' }).click()
    await dialog(page).getByRole('button', { name: 'Delete purchase order' }).click()
    await expect(page.getByText('Showing 1–9 of 9 purchase orders')).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByText('Showing 1–10 of 10 purchase orders')).toBeVisible()
    expect(await remindersPageText(page)).toContain('Chase the draft')
    await page.goto('/purchasing/purchase-orders/PO00008')
    await expect(page.locator('[data-reminders-panel="PO00008"]')).toContainText('Chase the draft')
  })

  test('Cancel in the reminders question deletes nothing', async ({ page }) => {
    await draftWithReminder(page)
    await page.getByRole('button', { name: 'Delete purchase order' }).click()
    await ask(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.getByText('Showing 1–10 of 10 purchase orders')).toBeVisible()
  })

  test('Cancel at the usual confirm leaves the order and its reminder alone', async ({ page }) => {
    await draftWithReminder(page)
    await page.getByRole('button', { name: 'Delete purchase order' }).click()
    await ask(page).getByRole('button', { name: 'Delete with purchase order' }).click()
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByText('Showing 1–10 of 10 purchase orders')).toBeVisible()
    await page.goto('/purchasing/purchase-orders/PO00008')
    await expect(page.locator('[data-reminders-panel="PO00008"]')).toContainText('Chase the draft')
  })

  test('a bulk delete asks once for the whole selection', async ({ page }) => {
    await page.goto('/purchasing/purchase-orders')
    await expect(page.getByRole('grid')).toBeVisible()
    // Two drafts, one with a reminder each.
    for (const no of ['PO00008', 'PO00006']) {
      await page.getByRole('row', { name: new RegExp(no) }).click()
      await page.keyboard.press('Shift+R')
      await saveReminder(page, `Chase ${no}`)
    }
    await page.getByRole('row', { name: /PO00008/ }).getByRole('checkbox').check()
    await page.getByRole('row', { name: /PO00006/ }).getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(ask(page).getByRole('heading', { name: '2 purchase orders have 2 open reminders. What should happen to them?' })).toBeVisible()
    await ask(page).getByRole('button', { name: 'Keep reminders' }).click()
    await dialog(page).getByRole('button', { name: /^Delete 2 purchase orders/ }).click()
    await expect(page.getByText('Showing 1–8 of 8 purchase orders')).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByText('Showing 1–10 of 10 purchase orders')).toBeVisible()
  })
})

test.describe('Bell inbox snooze (shared Snooze menu)', () => {
  const bellRow = (page: Page, no: string) => page.locator(`[data-bell-inbox] [data-reminder-row="${no}"]`)

  test('Z opens the shared snooze menu — presets and Pick date & time — and a preset clears the row', async ({ page }) => {
    await page.goto('/purchasing/purchase-orders')
    await expect(page.getByRole('grid')).toBeVisible()
    await page.keyboard.press('Alt+B')
    await expect(bellRow(page, 'REM00003')).toBeVisible()
    await page.keyboard.press('z')
    const menu = page.getByRole('menu')
    await expect(menu.getByRole('menuitem', { name: /^15 minutes/ })).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: /^1 hour/ })).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: /^Pick date & time/ })).toBeVisible()
    // Esc closes the menu only; the inbox stays open.
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(bellRow(page, 'REM00003')).toBeVisible()
    await page.keyboard.press('z')
    await page.getByRole('menuitem', { name: /^1 hour/ }).click()
    await expect(bellRow(page, 'REM00003')).toBeHidden()
  })

  test('Pick date & time snoozes to the chosen moment', async ({ page }) => {
    await page.goto('/purchasing/purchase-orders')
    await expect(page.getByRole('grid')).toBeVisible()
    await page.keyboard.press('Alt+B')
    await expect(bellRow(page, 'REM00003')).toBeVisible()
    await page.keyboard.press('z')
    await page.getByRole('menuitem', { name: /^Pick date & time/ }).click()
    const pop = page.getByRole('dialog').filter({ has: page.getByLabel('Snooze until date') })
    await expect(pop.getByLabel('Snooze until date')).toBeVisible()
    // The inbox stays open while the form is up; Snooze uses the pre-filled tomorrow time.
    await pop.getByRole('button', { name: 'Snooze', exact: true }).click()
    await expect(bellRow(page, 'REM00003')).toBeHidden()
  })
})
