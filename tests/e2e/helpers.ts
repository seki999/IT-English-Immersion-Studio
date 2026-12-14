import { expect, type Page } from '@playwright/test'

/** Navigate with hash routing in silent speech mode and collect page errors. */
export async function open(page: Page, route = '/') {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`./?silent=1#${route}`)
  await expect(page.locator('.sidebar .brand')).toBeVisible()
  return errors
}
