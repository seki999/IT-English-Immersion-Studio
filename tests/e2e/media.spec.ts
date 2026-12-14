import { expect, test } from '@playwright/test'
import { open } from './helpers'

test('IT English TV plays a playlist and never overlaps audio', async ({ page }) => {
  await open(page, '/tv')
  await expect(page.getByTestId('playlists').locator('button').first()).toBeVisible()
  await page.getByTestId('tv-mode').selectOption('immersion')
  await page.getByTestId('tv-play').click()
  await expect(page.getByTestId('tv-en')).toBeVisible()
  // hammer the transport
  for (let i = 0; i < 8; i++) {
    await page.getByRole('button', { name: '⏭', exact: true }).first().click()
    await page.getByRole('button', { name: '⏮', exact: true }).first().click()
  }
  await page.getByTestId('tv-toggle').click()
  await page.getByTestId('tv-toggle').click()
  await page.waitForTimeout(500)
  expect(Number(await page.getByTestId('max-concurrent').innerText())).toBeLessThanOrEqual(1)
  await expect(page.getByTestId('player-bar')).toBeVisible()
})

test('playback modes list has all 12 modes', async ({ page }) => {
  await open(page, '/tv')
  await expect(page.getByTestId('tv-mode').locator('option')).toHaveCount(12)
})

test('course playback starts from a course page', async ({ page }) => {
  await open(page, '/course/meeting-ep01-kickoff')
  await page.getByTestId('play-course').click()
  await expect(page.getByTestId('player-status')).toHaveText(/playing|waiting/)
  await page.getByTestId('player-toggle').click()
  await expect(page.getByTestId('player-status')).toHaveText('paused')
})

test('meeting simulator: episodes, computed duration and passes', async ({ page }) => {
  await open(page, '/meetings')
  await expect(page.getByTestId('episode-list').locator('button')).toHaveCount(5)
  await expect(page.getByTestId('meeting-duration')).toContainText(/≈\d+:\d\d/)
  await page.getByTestId('pass-1').click()
  await expect(page.getByTestId('meeting-script').locator('.hidden-text').first()).toBeVisible()
  await page.getByTestId('pass-4').click()
  await page.getByTestId('meeting-play').click()
  await expect(page.getByTestId('player-bar')).toBeVisible()
  await page.getByTestId('pass-5').click()
  await expect(page.getByTestId('recorder-panel')).toBeVisible()
})

test('technical 3D model renders (or falls back to 2D) and animates', async ({ page }) => {
  await open(page, '/course/tech-aws-oci-interconnect')
  const canvas = page.getByTestId('scene-canvas')
  const fallback = page.getByTestId('scene-2d')
  await expect(canvas.or(fallback)).toBeVisible()
  await page.getByTestId('mode-2d').click()
  await expect(fallback).toBeVisible()
  await fallback.locator('[data-node]').first().click()
  await expect(page.getByTestId('node-detail')).toBeVisible()
  await page.locator('[data-testid^="anim-"]').first().click()
  await expect(page.locator('.notice.info').first()).toBeVisible()
})

test('3D office: select a building and enter it', async ({ page }) => {
  await open(page, '/office')
  await page.locator('[data-building="interview-center"]').click()
  await expect(page.getByTestId('building-detail')).toBeVisible()
  await page.getByTestId('enter-building').click()
  await expect(page).toHaveURL(/#\/interview/)
})

test('missing images show a placeholder, never a broken image', async ({ page }) => {
  await page.route('**/content/manifests/image-manifest.json', (route) =>
    route.fulfill({ json: { schemaVersion: '1.0.0', updatedAt: '2026-12-15', images: [] } }),
  )
  await open(page, '/workplace')
  await expect(page.getByTestId('image-placeholder').first()).toBeVisible()
  const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length)
  expect(broken).toBe(0)
})
