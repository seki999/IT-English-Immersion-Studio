import { useContentStore } from '@/stores/content'

/** Resolve any progress itemId to front (cue) / back (answer) text for review cards. */
export function useItemText() {
  const content = useContentStore()
  return (itemId: string): { front: string; back: string; courseId?: string } => {
    const reg = content.registry
    const s = reg.sentences.get(itemId)
    if (s) return { front: s.sentence.zh, back: s.sentence.en, courseId: s.course.id }
    const v = reg.vocabulary.get(itemId)
    if (v) return { front: v.entry.zh, back: v.entry.word, courseId: v.course.id }
    const c = reg.collocations.get(itemId)
    if (c) return { front: c.collocation.zh, back: c.collocation.phrase, courseId: c.course.id }
    const q = reg.questions.find((x) => x.question.id === itemId)
    if (q) return { front: q.question.question, back: q.question.answers.basic, courseId: q.course.id }
    for (const course of reg.courses) {
      const l = course.meetingScript.find((x) => x.id === itemId) ?? course.dialogues.flatMap((d) => d.lines).find((x) => x.id === itemId)
      if (l) return { front: l.zh, back: l.en, courseId: course.id }
      const t = course.listeningTests.find((x) => x.id === itemId)
      if (t) return { front: t.question.en, back: t.options[t.answer], courseId: course.id }
      const m = course.selfIntro?.modules.find((x) => x.id === itemId)
      if (m) return { front: m.title.zh, back: m.variants[0].en, courseId: course.id }
    }
    return { front: itemId, back: '' }
  }
}
