import { expect, test } from '@playwright/test'
import { open } from './helpers'

test('self-introduction: lengths, roles and script removal stages', async ({ page }) => {
  await open(page, '/self-introduction')
  await expect(page.getByTestId('intro-lengths').locator('button')).toHaveCount(6)
  await page.getByTestId('intro-role').selectOption('sre')
  const full = await page.getByTestId('intro-script').innerText()
  // unfilled personal details stay as [brackets] — nothing is invented
  expect(full).toContain('[')
  await page.getByTestId('intro-stage-1').click()
  const keywords = await page.getByTestId('intro-script').innerText()
  expect(keywords).not.toBe(full)
  await page.getByTestId('intro-stage-3').click()
  await expect(page.getByTestId('intro-script')).toContainText(/without looking|不看稿/)
})

test('interview: filter, open a question, switch answer level', async ({ page }) => {
  await open(page, '/interview')
  await page.getByTestId('filter-category').selectOption('kubernetes')
  const count = Number(await page.getByTestId('question-count').innerText())
  expect(count).toBeGreaterThan(0)
  await page.locator('[data-question]').first().click()
  await expect(page.getByTestId('question-detail')).toBeVisible()
  const std = await page.getByTestId('answer').innerText()
  await page.getByRole('button', { name: 'advanced' }).click()
  expect(await page.getByTestId('answer').innerText()).not.toBe(std)
})

test('interview: mock interview runs question by question', async ({ page }) => {
  await open(page, '/interview')
  await page.getByTestId('tab-mock').click()
  await page.getByTestId('mock-start').click()
  await expect(page.getByTestId('mock-running')).toBeVisible()
  const q1 = await page.getByTestId('mock-running').locator('.big-en').innerText()
  await page.getByTestId('mock-next').click()
  expect(await page.getByTestId('mock-running').locator('.big-en').innerText()).not.toBe(q1)
})

test('workplace course: seven layers, dialogue and listening quiz', async ({ page }) => {
  await open(page, '/workplace')
  await expect(page.getByTestId('course-list').locator('a')).toHaveCount(10)
  await page.locator('[data-course="wp-production-incident"]').click()
  await page.getByTestId('tab-sentences').click()
  const first = page.locator('[data-sentence]').first()
  for (const n of [2, 3, 4, 5, 6, 7]) await first.getByRole('button', { name: new RegExp(`^${n}\\.`) }).click()
  await expect(first.getByTestId('recorder-panel')).toBeVisible()
  await page.getByTestId('tab-listening').click()
  const quiz = page.getByTestId('listening-quiz')
  await quiz.locator('.card').first().locator('button').first().click()
  await expect(quiz.locator('.card').first()).toContainText(/Correct|Not quite|正确|不对/)
})

test('transcript analysis works without a microphone (typed transcript)', async ({ page }) => {
  await open(page, '/speaking')
  await page.getByTestId('transcript').fill('This week I finished the Terraform module and next week I will test it, but I am blocked by the firewall request.')
  await page.getByTestId('analyse').click()
  await expect(page.getByTestId('analysis')).toContainText(/words/)
  await expect(page.getByTestId('analysis')).toContainText(/not scored|不对发音/)
})

test('vocabulary: browse words and recall collocations', async ({ page }) => {
  await open(page, '/vocabulary')
  await expect(page.locator('[data-word]').first()).toBeVisible()
  await page.getByTestId('vocab-recall').click()
  await expect(page.getByTestId('recall-card')).toBeVisible()
  await page.getByTestId('recall-card').getByRole('button').filter({ hasText: /Show|显示/ }).click()
  await page.getByTestId('recall-card').getByRole('button').filter({ hasText: /Good|良好/ }).click()
  await expect(page.getByTestId('recall-card')).toContainText('2 /')
})

test('review: due items (restored from a backup) come back with grading buttons', async ({ page }) => {
  await open(page, '/settings')
  const backup = {
    schemaVersion: '1.0.0',
    app: 'it-english-immersion-studio',
    exportedAt: new Date().toISOString(),
    progress: [{ itemId: 'sh-standup-s1', kind: 'sentence', courseId: 'shadow-standup', mastery: 2, stage: 1, dueAt: 0, lastReviewedAt: 1, reviews: 1, lapses: 0, correct: 1, attempts: 1, favorite: false, hidden: false, mistake: false }],
    events: [],
  }
  await page.locator('input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
  await expect(page.locator('.notice.info')).toBeVisible()
  await page.goto('./?silent=1#/review')
  await expect(page.getByTestId('review-card')).toBeVisible()
  await expect(page.getByTestId('review-card')).toContainText('昨天我完成了新 VPC 的 Terraform 模块。')
  await page.getByTestId('review-show').click()
  await expect(page.getByTestId('review-card')).toContainText('Yesterday I finished the Terraform module')
  await page.getByTestId('grade-good').click()
  await expect(page.getByTestId('review-card')).toHaveCount(0)
})

test('favourites: star a sentence and see it in the list', async ({ page }) => {
  await open(page, '/course/shadow-standup')
  await page.getByTestId('tab-sentences').click()
  await page.locator('[data-sentence]').first().getByTestId('fav-btn').click()
  await page.goto('./?silent=1#/favorites')
  await expect(page.locator('main .card').first()).toContainText('Terraform')
})

test('roleplay: dialogue tree with keyword feedback', async ({ page }) => {
  await open(page, '/roleplay')
  await page.getByTestId('roleplay-start').click()
  await page.getByTestId('roleplay-answer').fill('I think the root cause is the configuration change, and we should roll back first.')
  await page.getByRole('button', { name: /^Reply|^回复/ }).click()
  await expect(page.locator('main')).toContainText(/Expected ideas|期望要点/)
})

test('analytics never shows fake scores', async ({ page }) => {
  await open(page, '/analytics')
  await expect(page.getByTestId('radar')).toContainText('未测评')
})
