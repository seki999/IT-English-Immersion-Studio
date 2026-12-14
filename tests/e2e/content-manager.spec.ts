import { expect, test } from '@playwright/test'
import { open } from './helpers'

const course = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    schemaVersion: '1.0.0',
    id: 'e2e-imported-course',
    version: 1,
    title: { en: 'E2E imported course', zh: 'E2E 导入课程' },
    category: 'workplace',
    courseType: 'integrated',
    difficulty: 2,
    sentences: [{ id: 'e2e-s1', en: 'Could you take another look at my pull request?', zh: '能再看一下我的 PR 吗？' }],
    ...over,
  })

test('import: valid course is imported and appears in the library', async ({ page }) => {
  await open(page, '/content')
  await page.getByTestId('tab-import').click()
  await page.getByTestId('import-text').fill('```json\n' + course() + '\n```')
  await page.getByTestId('import-validate').click()
  await expect(page.getByTestId('import-report')).toContainText('valid')
  await page.getByTestId('import-confirm').click()
  await expect(page.getByTestId('import-ok')).toBeVisible()
  await page.goto('./?silent=1#/workplace')
  await expect(page.locator('[data-course="e2e-imported-course"]')).toBeVisible()
})

test('import: script content is rejected and never executed', async ({ page }) => {
  let dialog = false
  page.on('dialog', async (d) => {
    dialog = true
    await d.dismiss()
  })
  await open(page, '/content')
  await page.getByTestId('tab-import').click()
  await page.getByTestId('import-text').fill(course({ id: 'e2e-evil', summary: { en: '<img src=x onerror=alert(1)>', zh: 'x' } }))
  await page.getByTestId('import-validate').click()
  await expect(page.getByTestId('import-report')).toContainText('invalid')
  await expect(page.getByTestId('import-confirm')).toBeDisabled()
  expect(dialog).toBe(false)
})

test('import: malformed JSON shows an error', async ({ page }) => {
  await open(page, '/content')
  await page.getByTestId('tab-import').click()
  await page.getByTestId('import-text').fill('{ not json')
  await page.getByTestId('import-validate').click()
  await expect(page.getByTestId('import-error')).toBeVisible()
})

test('image coverage lists requested images', async ({ page }) => {
  await open(page, '/content')
  await page.getByTestId('tab-images').click()
  await expect(page.getByTestId('image-requests').locator('tbody tr').first()).toBeVisible()
})

test('backup export downloads JSON without the API key', async ({ page }) => {
  await open(page, '/settings')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-backup').click()])
  const path = await dl.path()
  const fs = await import('node:fs')
  const data = JSON.parse(fs.readFileSync(path!, 'utf8'))
  expect(data.app).toBe('it-english-immersion-studio')
  expect(data.settings.ai.apiKey).toBe('')
})
