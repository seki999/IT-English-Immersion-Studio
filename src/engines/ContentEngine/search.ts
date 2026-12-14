import type { Course } from '@/types/schema'

export type SearchHitType = 'course' | 'sentence' | 'word' | 'collocation' | 'question' | 'line' | 'node'

export interface SearchDoc {
  key: string
  type: SearchHitType
  courseId: string
  itemId: string
  text: string
  zh?: string
}

export interface SearchHit extends SearchDoc {
  score: number
}

const tokenize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .split(/[^a-z0-9぀-ヿ一-鿿]+/)
    .filter((t) => t.length > 1)

/** Small inverted index; rebuilt whenever courses change. Chinese is matched by substring. */
export class SearchIndex {
  private docs: SearchDoc[] = []
  private inverted = new Map<string, Set<number>>()

  constructor(courses: Course[] = []) {
    this.rebuild(courses)
  }

  rebuild(courses: Course[]) {
    this.docs = []
    this.inverted.clear()
    const add = (d: Omit<SearchDoc, 'key'>) => {
      const idx = this.docs.length
      this.docs.push({ ...d, key: `${d.type}:${d.courseId}:${d.itemId}:${idx}` })
      for (const t of new Set(tokenize(d.text))) {
        let set = this.inverted.get(t)
        if (!set) this.inverted.set(t, (set = new Set()))
        set.add(idx)
      }
    }
    for (const c of courses) {
      add({ type: 'course', courseId: c.id, itemId: c.id, text: `${c.title.en} ${c.tags.join(' ')}`, zh: c.title.zh })
      c.sentences.forEach((s) => add({ type: 'sentence', courseId: c.id, itemId: s.id, text: s.en, zh: s.zh }))
      c.vocabulary.forEach((v) => {
        add({ type: 'word', courseId: c.id, itemId: v.id, text: `${v.word} ${v.synonyms.join(' ')}`, zh: v.zh })
        v.collocations.forEach((col) =>
          add({ type: 'collocation', courseId: c.id, itemId: col.id, text: col.phrase, zh: col.zh }),
        )
      })
      c.collocations.forEach((col) => add({ type: 'collocation', courseId: c.id, itemId: col.id, text: col.phrase, zh: col.zh }))
      c.interviewQuestions.forEach((q) => add({ type: 'question', courseId: c.id, itemId: q.id, text: q.question, zh: q.zh }))
      c.dialogues.forEach((d) => d.lines.forEach((l) => add({ type: 'line', courseId: c.id, itemId: l.id, text: l.en, zh: l.zh })))
      c.meetingScript.forEach((l) => add({ type: 'line', courseId: c.id, itemId: l.id, text: l.en, zh: l.zh }))
      c.scene3D?.nodes.forEach((n) =>
        add({ type: 'node', courseId: c.id, itemId: n.id, text: `${n.label.en} ${n.description.en}`, zh: n.label.zh }),
      )
    }
  }

  get size() {
    return this.docs.length
  }

  search(query: string, limit = 50): SearchHit[] {
    const q = query.trim()
    if (!q) return []
    const tokens = tokenize(q)
    const scores = new Map<number, number>()
    for (const t of tokens) {
      for (const [term, set] of this.inverted) {
        if (term === t || (t.length >= 3 && term.startsWith(t))) {
          const w = term === t ? 2 : 1
          set.forEach((i) => scores.set(i, (scores.get(i) ?? 0) + w))
        }
      }
    }
    // Chinese / phrase substring
    const lower = q.toLowerCase()
    this.docs.forEach((d, i) => {
      if (d.text.toLowerCase().includes(lower) || d.zh?.includes(q)) scores.set(i, (scores.get(i) ?? 0) + 3)
    })
    const typeBoost: Record<SearchHitType, number> = { course: 2, question: 1.5, word: 1.5, collocation: 1.3, sentence: 1, line: 0.8, node: 1.2 }
    return [...scores.entries()]
      .map(([i, s]) => ({ ...this.docs[i], score: s * typeBoost[this.docs[i].type] }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
  }
}
