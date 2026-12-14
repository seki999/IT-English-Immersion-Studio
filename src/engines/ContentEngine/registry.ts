import type {
  Character,
  Collocation,
  Course,
  CourseCategory,
  Dialogue,
  InterviewQuestion,
  MeetingLine,
  Sentence,
  VocabularyEntry,
} from '@/types/schema'

export interface ContentRegistry {
  courses: Course[]
  byId: Map<string, Course>
  byCategory: Map<CourseCategory, Course[]>
  sentences: Map<string, { sentence: Sentence; course: Course }>
  vocabulary: Map<string, { entry: VocabularyEntry; course: Course }>
  collocations: Map<string, { collocation: Collocation; course: Course; wordId?: string }>
  questions: Array<{ question: InterviewQuestion; course: Course }>
  dialogues: Map<string, { dialogue: Dialogue; course: Course }>
  characters: Map<string, Character>
  tags: Map<string, number>
}

const WORDS_RE = /[A-Za-z0-9'’-]+/g

export function countWords(text: string): number {
  return text.match(WORDS_RE)?.length ?? 0
}

/** Estimate spoken duration (seconds) from words, rate and pauses — never trust a label alone. */
export function estimateSpeechSeconds(texts: string[], opts: { wpm?: number; rate?: number; pauseMs?: number } = {}): number {
  const wpm = (opts.wpm ?? 150) * (opts.rate ?? 1)
  const words = texts.reduce((n, t) => n + countWords(t), 0)
  const pauses = (texts.length * (opts.pauseMs ?? 600)) / 1000
  return Math.round((words / wpm) * 60 + pauses)
}

export function courseSpokenTexts(c: Course): string[] {
  if (c.meetingScript.length) return c.meetingScript.map((l) => l.en)
  const out: string[] = []
  c.sentences.forEach((s) => out.push(s.en))
  c.dialogues.forEach((d) => d.lines.forEach((l) => out.push(l.en)))
  c.interviewQuestions.forEach((q) => out.push(q.question, q.answers.standard))
  c.selfIntro?.modules.forEach((m) => out.push(m.variants[0].en))
  c.scene3D?.nodes.forEach((n) => n.narration && out.push(n.narration))
  c.vocabulary.forEach((v) => v.examples.slice(0, 1).forEach((e) => out.push(e.en)))
  return out
}

export function computedDurationMinutes(c: Course): number {
  const pauseMs = c.meetingScript.length ? 900 : 1200
  const sec = estimateSpeechSeconds(courseSpokenTexts(c), { pauseMs, rate: c.audioSettings.rate ?? 1 })
  return Math.max(1, Math.round(sec / 60))
}

export function meetingLineDurations(lines: MeetingLine[], rate = 1): number[] {
  return lines.map((l) => estimateSpeechSeconds([l.en], { rate, pauseMs: l.pauseAfterMs ?? 900 }))
}

export function buildRegistry(courses: Course[], characters: Character[]): ContentRegistry {
  const sorted = [...courses].sort(
    (a, b) => a.category.localeCompare(b.category) || a.difficulty - b.difficulty || a.id.localeCompare(b.id),
  )
  const reg: ContentRegistry = {
    courses: sorted,
    byId: new Map(),
    byCategory: new Map(),
    sentences: new Map(),
    vocabulary: new Map(),
    collocations: new Map(),
    questions: [],
    dialogues: new Map(),
    characters: new Map(characters.map((c) => [c.id, c])),
    tags: new Map(),
  }
  for (const c of sorted) {
    reg.byId.set(c.id, c)
    const list = reg.byCategory.get(c.category) ?? []
    list.push(c)
    reg.byCategory.set(c.category, list)
    c.tags.forEach((t) => reg.tags.set(t, (reg.tags.get(t) ?? 0) + 1))
    c.sentences.forEach((s) => reg.sentences.set(s.id, { sentence: s, course: c }))
    c.dialogues.forEach((d) => reg.dialogues.set(d.id, { dialogue: d, course: c }))
    c.interviewQuestions.forEach((q) => reg.questions.push({ question: q, course: c }))
    c.collocations.forEach((col) => reg.collocations.set(col.id, { collocation: col, course: c }))
    c.vocabulary.forEach((v) => {
      reg.vocabulary.set(v.id, { entry: v, course: c })
      v.collocations.forEach((col) => reg.collocations.set(col.id, { collocation: col, course: c, wordId: v.id }))
    })
  }
  return reg
}

/** Merge bundled + imported courses. Imported versions with higher `version` replace bundled ones. */
export function mergeCourses(bundled: Course[], imported: Course[]): Course[] {
  const map = new Map<string, Course>()
  for (const c of bundled) map.set(c.id, c)
  for (const c of imported) {
    const prev = map.get(c.id)
    if (!prev || c.version >= prev.version) map.set(c.id, c)
  }
  return [...map.values()]
}
