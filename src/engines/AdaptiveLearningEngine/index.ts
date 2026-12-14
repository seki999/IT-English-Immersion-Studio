import type { ProgressItem, StudyEvent } from '@/types/schema'

export interface SkillScore {
  key: string
  en: string
  zh: string
  /** null = not assessed yet. Never invented. */
  score: number | null
  samples: number
  basis: string
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const recent = <T extends { at: number }>(xs: T[], n = 30) => [...xs].sort((a, b) => b.at - a.at).slice(0, n)

export function skillScores(events: StudyEvent[], progress: ProgressItem[]): SkillScore[] {
  const speaking = events.filter((e) => e.type === 'speaking' && typeof e.score === 'number')
  const byKind = (k: string) => recent(speaking.filter((e) => e.meta?.kind === k))
  const intro = byKind('intro')
  const interview = recent(events.filter((e) => e.type === 'interview-answer' && typeof e.score === 'number'))
  const listening = events.filter((e) => e.type === 'listening-answer')
  const meetingL = recent(listening.filter((e) => e.meta?.category === 'meeting'))
  const workL = recent(listening.filter((e) => e.meta?.category === 'workplace'))
  const roleplay = byKind('roleplay')
  const explain = byKind('explain-diagram')
  const fluency = recent(speaking.filter((e) => typeof e.meta?.wpm === 'number'))
  const shadow = speaking.filter((e) => e.meta?.kind === 'shadowing' || e.meta?.kind === 'sentence')
  const vocab = progress.filter((p) => (p.kind === 'word' || p.kind === 'collocation') && p.attempts > 0)

  const pct = (xs: StudyEvent[]) => avg(xs.map((e) => (e.correct ? 100 : 0)))
  const sc = (xs: StudyEvent[]) => avg(xs.map((e) => e.score!))
  const r = (x: number | null) => (x === null ? null : Math.round(x))

  const fluencyScore = (() => {
    if (!fluency.length) return null
    // 120–150 wpm with few fillers ≈ 100; scaled down outside the band.
    const vals = fluency.map((e) => {
      const wpm = Number(e.meta!.wpm)
      const fillers = Number(e.meta?.fillerRate ?? 0)
      const speed = wpm >= 110 && wpm <= 160 ? 100 : Math.max(0, 100 - Math.abs(wpm - 135) * 1.2)
      return Math.max(0, speed - fillers * 200)
    })
    return avg(vals)
  })()

  const workAll = [...workL.map((e) => (e.correct ? 100 : 0)), ...roleplay.map((e) => e.score!)]

  return [
    { key: 'intro', en: 'Self-introduction', zh: '自我介绍', score: r(sc(intro)), samples: intro.length, basis: 'Avg transcript match vs. your script in the last 30 intro recordings.' },
    { key: 'interview', en: 'Technical interview', zh: '技术面试', score: r(sc(interview)), samples: interview.length, basis: 'Avg of keyword coverage + your self-rating for the last 30 interview answers.' },
    { key: 'workplace', en: 'Workplace communication', zh: '职场沟通', score: r(avg(workAll)), samples: workAll.length, basis: 'Workplace listening accuracy and roleplay keyword coverage.' },
    { key: 'explain', en: 'Technical explanation', zh: '技术讲解', score: r(sc(explain)), samples: explain.length, basis: 'Keyword coverage when explaining 3D architecture diagrams aloud.' },
    { key: 'meeting', en: 'Meeting listening', zh: '会议听力', score: r(pct(meetingL)), samples: meetingL.length, basis: 'Correct rate of meeting listening questions (last 30).' },
    {
      key: 'vocab',
      en: 'Active vocabulary',
      zh: '主动词汇',
      score: vocab.length ? Math.round((vocab.filter((p) => p.mastery >= 3).length / vocab.length) * 100) : null,
      samples: vocab.length,
      basis: 'Share of practised words/collocations at mastery ≥ 3 (produced from a hint).',
    },
    { key: 'fluency', en: 'Speaking fluency', zh: '口语流利度', score: r(fluencyScore), samples: fluency.length, basis: 'Words per minute (target 110–160) minus filler-word rate. Transcript based.' },
    {
      key: 'pron',
      en: 'Pronunciation practice',
      zh: '发音练习量',
      score: shadow.length ? Math.min(100, shadow.length * 2) : null,
      samples: shadow.length,
      basis: 'Practice VOLUME only (2 pts per shadowing take, max 100). No acoustic accuracy engine is installed.',
    },
  ]
}

export interface LevelRecommendation {
  level: number
  reasons: string[]
}

/** Suggest a difficulty level (1–5). Learners can always override it. */
export function recommendLevel(events: StudyEvent[], progress: ProgressItem[], current = 3): LevelRecommendation {
  const last = recent(events, 80)
  const reasons: string[] = []
  let delta = 0
  const listening = last.filter((e) => e.type === 'listening-answer')
  if (listening.length >= 8) {
    const acc = listening.filter((e) => e.correct).length / listening.length
    if (acc > 0.85) {
      delta += 1
      reasons.push(`Listening accuracy ${Math.round(acc * 100)}% (>85%)`)
    } else if (acc < 0.55) {
      delta -= 1
      reasons.push(`Listening accuracy ${Math.round(acc * 100)}% (<55%)`)
    }
  }
  const speaking = last.filter((e) => (e.type === 'speaking' || e.type === 'interview-answer') && typeof e.score === 'number')
  if (speaking.length >= 6) {
    const s = avg(speaking.map((e) => e.score!))!
    if (s > 80) {
      delta += 1
      reasons.push(`Speaking/answer score avg ${Math.round(s)} (>80)`)
    } else if (s < 45) {
      delta -= 1
      reasons.push(`Speaking/answer score avg ${Math.round(s)} (<45)`)
    }
  }
  const assists = last.filter((e) => e.type === 'translation-assist').length
  if (assists > 15) {
    delta -= 1
    reasons.push(`${assists} translation look-ups recently`)
  }
  const fb = last.filter((e) => e.type === 'difficulty-feedback').slice(0, 5)
  const fbAvg = avg(fb.map((e) => Number(e.meta?.value ?? 0)))
  if (fbAvg !== null && fb.length >= 3) {
    if (fbAvg > 0.5) {
      delta -= 1
      reasons.push('You rated recent lessons "too hard"')
    } else if (fbAvg < -0.5) {
      delta += 1
      reasons.push('You rated recent lessons "too easy"')
    }
  }
  const words = progress.filter((p) => p.kind === 'word' || p.kind === 'collocation')
  if (words.length >= 30 && words.filter((p) => p.mastery >= 3).length / words.length > 0.7) {
    delta += 1
    reasons.push('70%+ of practised vocabulary is active')
  }
  const level = Math.max(1, Math.min(5, current + Math.sign(delta)))
  if (!reasons.length) reasons.push('Not enough data yet — keeping your current level.')
  return { level, reasons }
}

export interface DashboardStats {
  totalMinutes: number
  streakDays: number
  coursesStudied: number
  sentencesMastered: number
  wordsMastered: number
  activeWords: number
  interviewCompletion: number
  listeningAccuracy: number | null
  speakingSessions: number
  due: number
}

function dayKey(t: number) {
  const d = new Date(t)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function dashboardStats(events: StudyEvent[], progress: ProgressItem[], totalQuestions: number, now = Date.now()): DashboardStats {
  const days = new Set(events.map((e) => dayKey(e.at)))
  let streak = 0
  const d = new Date(now)
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1)
  while (days.has(dayKey(d.getTime()))) {
    streak++
    d.setDate(d.getDate() - 1)
  }
  const listening = events.filter((e) => e.type === 'listening-answer')
  const answeredQ = new Set(events.filter((e) => e.type === 'interview-answer').map((e) => e.refId))
  return {
    totalMinutes: Math.round(events.reduce((a, e) => a + (e.seconds ?? 0), 0) / 60),
    streakDays: streak,
    coursesStudied: new Set(events.map((e) => e.courseId).filter(Boolean)).size,
    sentencesMastered: progress.filter((p) => p.kind === 'sentence' && p.mastery >= 4).length,
    wordsMastered: progress.filter((p) => (p.kind === 'word' || p.kind === 'collocation') && p.mastery >= 4).length,
    activeWords: progress.filter((p) => (p.kind === 'word' || p.kind === 'collocation') && p.mastery >= 3).length,
    interviewCompletion: totalQuestions ? Math.round((answeredQ.size / totalQuestions) * 100) : 0,
    listeningAccuracy: listening.length ? Math.round((listening.filter((e) => e.correct).length / listening.length) * 100) : null,
    speakingSessions: events.filter((e) => e.type === 'speaking' || e.type === 'interview-answer').length,
    due: progress.filter((p) => !p.hidden && p.attempts > 0 && p.dueAt <= now).length,
  }
}
