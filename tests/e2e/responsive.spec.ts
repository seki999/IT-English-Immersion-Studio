import { expect, test } from '@playwright/test'
import { open } from './helpers'

test('tablet layout: menu button opens navigation', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 })
  await open(page)
  await page.getByRole('button', { name: 'Menu' }).click()
  await expect(page.locator('.sidebar.open')).toBeVisible()
  await page.getByTestId('nav-tv').click()
  await expect(page).toHaveURL(/#\/tv/)
})

test('phone layout renders dashboard without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await open(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(2)
})
