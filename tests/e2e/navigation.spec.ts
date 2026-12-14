import { expect, test } from '@playwright/test'
import { open } from './helpers'

const routes = ['/', '/office', '/self-introduction', '/interview', '/workplace', '/technical', '/meetings', '/vocabulary', '/shadowing', '/speaking', '/tv', '/roleplay', '/review', '/favorites', '/analytics', '/content', '/settings']

test('dashboard shows stats, plan and the one-click training button', async ({ page }) => {
  const errors = await open(page)
  await expect(page.getByTestId('dashboard-stats')).toBeVisible()
  await expect(page.getByTestId('daily-plan').locator('a').first()).toBeVisible()
  await page.getByTestId('start-daily').click()
  await expect(page).not.toHaveURL(/#\/$/)
  expect(errors).toEqual([])
})

test('every module route renders without runtime errors', async ({ page }) => {
  const errors = await open(page)
  for (const r of routes) {
    await page.goto(`./?silent=1#${r}`)
    await expect(page.locator('main h1').first()).toBeVisible()
  }
  expect(errors).toEqual([])
})

test('deep links survive a reload (hash routing for GitHub Pages)', async ({ page }) => {
  await open(page, '/course/wp-daily-standup')
  await page.reload()
  await expect(page.getByTestId('course-title')).toBeVisible()
})

test('global search finds English and Chinese text', async ({ page }) => {
  await open(page)
  await page.getByTestId('global-search').fill('rollback')
  await expect(page.getByTestId('search-results')).toBeVisible()
  await page.getByTestId('global-search').fill('回滚')
  await expect(page.getByTestId('search-results').locator('a').first()).toBeVisible()
  await page.getByTestId('search-results').locator('a').first().click()
  await expect(page.getByTestId('course-title')).toBeVisible()
})

test('language and theme switches apply', async ({ page }) => {
  await open(page)
  await page.getByTestId('lang-select').selectOption('en')
  await expect(page.getByTestId('nav-interview')).toContainText('Interview')
  await page.getByTestId('lang-select').selectOption('zh')
  await expect(page.getByTestId('nav-interview')).toContainText('面试')
  const before = await page.locator('html').getAttribute('data-theme')
  await page.getByRole('button', { name: /theme|主题/i }).click()
  expect(await page.locator('html').getAttribute('data-theme')).not.toBe(before)
})

test('PWA manifest and service worker are present', async ({ page }) => {
  await open(page)
  const manifest = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(manifest).toBeTruthy()
  const res = await page.request.get(new URL(manifest!, page.url()).toString())
  expect(res.ok()).toBe(true)
  const json = await res.json()
  expect(json.icons.length).toBeGreaterThanOrEqual(2)
  const sw = await page.request.get('sw.js')
  expect(sw.ok()).toBe(true)
})
