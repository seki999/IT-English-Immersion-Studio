import type { ItemKind, ProgressItem } from '@/types/schema'

export const DAY = 86_400_000
/** Base intervals in days: same day, 1, 3, 7, 14, 30, 60, then grows. */
export const BASE_INTERVALS = [0, 1, 3, 7, 14, 30, 60]

export type Grade = 'again' | 'hard' | 'good' | 'easy'

/**
 * Evidence that can raise active mastery. Viewing or clicking "done" is NOT evidence
 * of level 5 — each level requires its own kind of proof.
 *  1 recognized   – saw it and knew the meaning
 *  2 understood   – understood it by listening
 *  3 recalled     – produced it from a hint
 *  4 used         – used it correctly in a realistic task (scored answer / roleplay)
 *  5 free         – used it naturally in free speaking (transcript evidence)
 */
export type Evidence = 'recognized' | 'understood' | 'recalled' | 'used' | 'free'
const EVIDENCE_LEVEL: Record<Evidence, number> = { recognized: 1, understood: 2, recalled: 3, used: 4, free: 5 }

export function newProgress(itemId: string, kind: ItemKind, courseId?: string, now = Date.now()): ProgressItem {
  return {
    itemId,
    kind,
    courseId,
    mastery: 0,
    stage: 0,
    dueAt: now,
    reviews: 0,
    lapses: 0,
    correct: 0,
    attempts: 0,
    favorite: false,
    hidden: false,
    mistake: false,
  }
}

export function intervalDays(stage: number, intervals = BASE_INTERVALS): number {
  if (stage < intervals.length) return intervals[stage]
  // beyond the table: grow by 1.8x per stage
  return Math.round(intervals[intervals.length - 1] * Math.pow(1.8, stage - intervals.length + 1))
}

/** Start of the local day for `now` + n days. Reviews become due at local midnight. */
function dueAfterDays(days: number, now: number) {
  if (days === 0) return now + 10 * 60_000 // same-day: again in 10 minutes
  const d = new Date(now)
  d.setHours(4, 0, 0, 0)
  return d.getTime() + days * DAY
}

export function grade(p: ProgressItem, g: Grade, now = Date.now(), intervals = BASE_INTERVALS): ProgressItem {
  const next = { ...p, reviews: p.reviews + 1, attempts: p.attempts + 1, lastReviewedAt: now }
  if (g === 'again') {
    next.lapses += 1
    next.stage = p.stage > 2 ? 1 : 0
    next.mistake = true
    next.dueAt = dueAfterDays(0, now)
    return next
  }
  next.correct += 1
  const step = g === 'hard' ? 0 : g === 'good' ? 1 : 2
  next.stage = Math.min(p.stage + step, 20)
  if (g === 'hard' && p.stage === 0) next.stage = 1
  next.dueAt = dueAfterDays(intervalDays(next.stage, intervals), now)
  if (g !== 'hard' && next.correct >= 2 && next.lapses === 0) next.mistake = false
  return next
}

/** Raise mastery only with proper evidence; never jumps more than one level past the evidence. */
export function applyEvidence(p: ProgressItem, ev: Evidence): ProgressItem {
  const target = EVIDENCE_LEVEL[ev]
  return { ...p, mastery: Math.max(p.mastery, target) }
}

export function lowerMastery(p: ProgressItem): ProgressItem {
  return { ...p, mastery: Math.max(0, p.mastery - 1), mistake: true }
}

export function isDue(p: ProgressItem, now = Date.now()) {
  return !p.hidden && p.reviews + p.attempts > 0 && p.dueAt <= now
}

export interface DailyPlanBlock {
  id: string
  title: { en: string; zh: string }
  minutes: number
  route: string
  reason: string
}

export const DEFAULT_SPLIT: Record<string, number> = {
  vocabulary: 10,
  'self-intro': 10,
  interview: 15,
  meeting: 15,
  speaking: 10,
}

export function buildDailyPlan(
  totalMinutes: number,
  split: Record<string, number> = DEFAULT_SPLIT,
  dueCount = 0,
): DailyPlanBlock[] {
  const sum = Object.values(split).reduce((a, b) => a + b, 0) || 1
  const scale = totalMinutes / sum
  const meta: Record<string, Omit<DailyPlanBlock, 'minutes' | 'id'>> = {
    vocabulary: { title: { en: 'Active vocabulary', zh: '主动词汇' }, route: '/vocabulary?mode=recall', reason: 'Turn passive words into words you use.' },
    'self-intro': { title: { en: 'Self-introduction', zh: '自我介绍' }, route: '/self-introduction', reason: 'Rehearse until you need no script.' },
    interview: { title: { en: 'Technical interview', zh: '技术面试' }, route: '/interview?mode=practice', reason: 'Answer aloud, then compare.' },
    meeting: { title: { en: 'Meeting listening & shadowing', zh: '会议听力与跟读' }, route: '/meetings', reason: 'Build stamina for long meetings.' },
    speaking: { title: { en: 'Free speaking', zh: '自由口语' }, route: '/speaking', reason: 'Speak without a script.' },
  }
  const blocks: DailyPlanBlock[] = []
  if (dueCount > 0)
    blocks.push({
      id: 'review',
      title: { en: `Spaced review (${dueCount} due)`, zh: `间隔复习（${dueCount} 项到期）` },
      minutes: Math.min(15, Math.max(5, Math.ceil(dueCount / 4))),
      route: '/review',
      reason: 'Due items first — forgetting is cheapest to fix today.',
    })
  for (const [k, v] of Object.entries(split)) {
    if (!meta[k] || v <= 0) continue
    blocks.push({ id: k, minutes: Math.max(1, Math.round(v * scale)), ...meta[k] })
  }
  return blocks
}
