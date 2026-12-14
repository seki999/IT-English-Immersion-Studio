import { describe, expect, it } from 'vitest'
import { applyEvidence, BASE_INTERVALS, buildDailyPlan, DAY, grade, intervalDays, isDue, lowerMastery, newProgress } from '@/engines/ReviewEngine'

const T0 = new Date('2026-01-10T09:00:00').getTime()

describe('ReviewEngine', () => {
  it('uses the 0/1/3/7/14/30/60 day ladder', () => {
    expect(BASE_INTERVALS).toEqual([0, 1, 3, 7, 14, 30, 60])
    expect(intervalDays(3)).toBe(7)
    expect(intervalDays(7)).toBeGreaterThan(60)
  })

  it('schedules "good" answers further and further out', () => {
    let p = newProgress('s1', 'sentence', 'c1', T0)
    const dues: number[] = []
    for (let i = 0; i < 4; i++) {
      p = grade(p, 'good', T0)
      dues.push(Math.round((p.dueAt - T0) / DAY))
    }
    // due at 04:00 local time on the target day
    expect(dues).toEqual([1, 3, 7, 14])
    expect(p.correct).toBe(4)
  })

  it('"again" resets the stage, marks a mistake and is due the same day', () => {
    let p = newProgress('s1', 'sentence', 'c1', T0)
    p = grade(grade(grade(p, 'good', T0), 'good', T0), 'good', T0)
    const again = grade(p, 'again', T0)
    expect(again.stage).toBeLessThanOrEqual(1)
    expect(again.mistake).toBe(true)
    expect(again.lapses).toBe(1)
    expect(again.dueAt - T0).toBeLessThan(DAY)
  })

  it('never jumps to mastery 5 without free-use evidence', () => {
    let p = newProgress('w1', 'word')
    p = applyEvidence(p, 'recognized')
    expect(p.mastery).toBe(1)
    p = applyEvidence(p, 'used')
    expect(p.mastery).toBe(4)
    p = applyEvidence(p, 'recognized')
    expect(p.mastery).toBe(4) // evidence never lowers mastery
    expect(lowerMastery(p).mastery).toBe(3)
    expect(applyEvidence(p, 'free').mastery).toBe(5)
  })

  it('isDue respects dueAt', () => {
    const p = { ...newProgress('x', 'word', undefined, T0), attempts: 1 }
    expect(isDue(p, T0 + 1)).toBe(true)
    expect(isDue({ ...p, dueAt: T0 + DAY }, T0)).toBe(false)
  })

  it('builds a daily plan that adds a review block when items are due', () => {
    const plan = buildDailyPlan(60, undefined, 12)
    expect(plan[0].id).toBe('review')
    const noDue = buildDailyPlan(60)
    expect(noDue.reduce((n, b) => n + b.minutes, 0)).toBe(60)
  })
})
