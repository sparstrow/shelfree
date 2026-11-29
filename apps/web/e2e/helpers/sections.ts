import { type Page, expect } from '@playwright/test'

/**
 * Record page sections. The tab strip shows what fits; the rest sit under **More** (`RecordTabStrip`), so a test
 * reads and opens sections through these helpers instead of assuming every tab is in the strip.
 */

/** Every section label in order: the strip's tabs, then the More menu's. Closes the menu again. */
export async function sectionLabels(page: Page, tablist: string): Promise<string[]> {
  const strip = page.getByRole('tablist', { name: tablist })
  await expect(strip.getByRole('tab').first()).toBeVisible()
  const shown = (await strip.getByRole('tab').locator('[data-tab-label]').allInnerTexts()).map((t) => t.trim())
  const more = page.getByRole('button', { name: /^More sections/ })
  if ((await more.count()) === 0) return shown
  await more.click()
  const hidden = await page.getByRole('menu').locator('[data-tab-label]').allInnerTexts()
  await page.keyboard.press('Escape')
  return [...shown, ...hidden.map((t) => t.trim())]
}

/** Open a section by label, from the strip or from More. */
export async function openSection(page: Page, label: string | RegExp): Promise<void> {
  const tab = page.getByRole('tab', { name: label })
  if (await tab.isVisible()) {
    await tab.click()
    return
  }
  await page.getByRole('button', { name: /^More sections/ }).click()
  await page.getByRole('menuitem', { name: label }).click()
}
