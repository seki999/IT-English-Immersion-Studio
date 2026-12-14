import type { Course, Sentence } from '@/types/schema'
import type { ContentRegistry } from '@/engines/ContentEngine/registry'
import { countWords } from '@/engines/ContentEngine/registry'
import type { PlayItem, PlaySegment, PlaybackMode, PlaybackSettings } from './types'

let seq = 0
const k = () => `i${++seq}`

const speak = (
  base: Omit<PlayItem, 'key' | 'kind' | 'display'> & { display?: PlayItem['display'] },
  text: string,
  lang: 'en' | 'zh',
  display: PlayItem['display'] = {},
): PlayItem => ({ ...base, key: k(), kind: 'speak', text, lang, display: { ...base.display, ...display } })

const pause = (base: Pick<PlayItem, 'refId' | 'courseId' | 'group'>, ms: number, display: PlayItem['display'] = {}): PlayItem => ({
  ...base,
  key: k(),
  kind: 'pause',
  ms,
  display,
})

const wait = (base: Pick<PlayItem, 'refId' | 'courseId' | 'group'>, ms: number, display: PlayItem['display']): PlayItem => ({
  ...base,
  key: k(),
  kind: 'wait',
  ms,
  display,
})

export const spokenMs = (text: string, rate = 1) => Math.round((countWords(text) / (150 * rate)) * 60000)

interface Line {
  id: string
  en: string
  zh: string
  speakerId?: string
  group: string
  imageId?: string
  sceneNodeId?: string
  words?: Array<{ term: string; zh: string }>
  sentence?: Sentence
}

/** Flatten any course into ordered "lines" — the common denominator of all modes. */
export function courseLines(c: Course): Line[] {
  const lines: Line[] = []
  if (c.meetingScript.length) {
    c.meetingScript.forEach((l) =>
      lines.push({ id: l.id, en: l.en, zh: l.zh, speakerId: l.speaker, group: l.agendaId ?? 'meeting', sceneNodeId: l.diagramNodeId }),
    )
    return lines
  }
  if (c.selfIntro) {
    c.selfIntro.modules.forEach((m) =>
      lines.push({ id: m.variants[0].id, en: m.variants[0].en, zh: m.variants[0].zh, group: m.id, imageId: m.imageId, words: m.vocabulary }),
    )
  }
  c.sentences.forEach((s) =>
    lines.push({
      id: s.id,
      en: s.en,
      zh: s.zh,
      group: s.dialogueId ?? 'sentences',
      imageId: s.imageId ?? c.scenes[0]?.imageId,
      sceneNodeId: s.sceneNodeId,
      words: s.words?.map((w) => ({ term: w.text, zh: w.zh })),
      sentence: s,
    }),
  )
  c.dialogues.forEach((d) =>
    d.lines.forEach((l) => lines.push({ id: l.id, en: l.en, zh: l.zh, speakerId: l.speaker, group: d.id, imageId: c.scenes[0]?.imageId })),
  )
  c.interviewQuestions.forEach((q) => {
    lines.push({ id: `${q.id}.q`, en: q.question, zh: q.zh, speakerId: 'interviewer', group: q.id, words: q.vocabulary })
    lines.push({ id: `${q.id}.a`, en: q.answers.standard, zh: q.explanation.zh, speakerId: 'you', group: q.id, words: q.vocabulary })
  })
  c.scene3D?.nodes.forEach((n) =>
    n.narration && lines.push({ id: n.id, en: n.narration, zh: n.description.zh, group: 'architecture', sceneNodeId: n.id }),
  )
  c.vocabulary.forEach((v) =>
    v.examples.slice(0, 2).forEach((e, i) =>
      lines.push({ id: `${v.id}.ex${i}`, en: e.en, zh: e.zh, group: v.id, words: [{ term: v.word, zh: v.zh }] }),
    ),
  )
  return lines
}

function sevenLayer(c: Course, s: Sentence, set: PlaybackSettings, title: string): PlayItem[] {
  const base = { refId: s.id, courseId: c.id, group: s.id, display: { title, imageId: s.imageId, sceneNodeId: s.sceneNodeId } }
  const items: PlayItem[] = []
  const words = s.words?.map((w) => ({ term: w.text, zh: w.zh }))
  items.push(speak(base, s.en, 'en', { en: s.en, layer: 1, label: 'Layer 1 · Full sentence' }))
  items.push(speak(base, s.zh, 'zh', { en: s.en, zh: s.zh, layer: 1, label: 'Layer 1 · Meaning' }))
  if (s.chunks?.length) {
    for (const ch of s.chunks) {
      items.push(speak(base, ch, 'en', { en: ch, zh: s.zh, layer: 2, label: 'Layer 2 · Sense groups', note: s.linking?.join('   ') }))
      items.push(pause(base, 400, { en: ch, layer: 2 }))
    }
  }
  for (const w of s.words ?? []) {
    items.push(speak(base, w.text, 'en', { en: w.text, zh: `${w.zh}${w.ipa ? `  ${w.ipa}` : ''}`, layer: 3, label: 'Layer 3 · Words', note: w.note, words }))
    if (w.note) items.push(speak(base, w.note, /[一-鿿]/.test(w.note) ? 'zh' : 'en', { en: w.text, zh: w.note, layer: 3, label: 'Layer 3 · Words' }))
  }
  if (s.grammar?.zh || s.grammar?.en)
    items.push(
      speak(base, s.grammar.zh ?? s.grammar.en ?? '', s.grammar.zh ? 'zh' : 'en', {
        en: s.pattern ?? s.en,
        zh: s.grammar.zh,
        note: s.grammar.en,
        layer: 4,
        label: 'Layer 4 · Grammar & pattern',
      }),
    )
  for (const alt of s.alternatives ?? []) items.push(speak(base, alt, 'en', { en: alt, layer: 5, label: 'Layer 5 · Alternatives' }))
  for (const sub of s.substitutions ?? [])
    items.push(speak(base, sub.options.join(', '), 'en', { en: `${sub.slot} → ${sub.options.join(' / ')}`, layer: 5, label: 'Layer 5 · Substitution' }))
  if (s.scenario?.en) items.push(speak(base, s.scenario.en, 'en', { en: s.scenario.en, zh: s.scenario.zh, layer: 6, label: 'Layer 6 · Workplace scene' }))
  items.push(speak(base, s.en, 'en', { en: s.en, zh: s.zh, layer: 6, label: 'Layer 6 · In context' }))
  items.push(wait(base, spokenMs(s.en, set.enRate) * set.waitFactor + 1500, { en: s.en, label: 'Layer 7 · Your turn: repeat', note: 'Say it aloud', layer: 7 }))
  items.push(
    wait(base, spokenMs(s.en, set.enRate) * set.waitFactor + 2500, {
      zh: s.zh,
      label: 'Layer 7 · Recall without the text',
      note: s.outputPrompt?.en ?? 'Say the English sentence from memory',
      layer: 7,
    }),
  )
  items.push(speak(base, s.en, 'en', { en: s.en, zh: s.zh, layer: 7, label: 'Layer 7 · Check' }))
  return items
}

export function buildSegment(c: Course, mode: PlaybackMode, set: PlaybackSettings, opts: { onlyIds?: Set<string>; layers?: number[] } = {}): PlaySegment {
  const title = c.title.en
  let lines = courseLines(c)
  if (opts.onlyIds) lines = lines.filter((l) => opts.onlyIds!.has(l.id) || opts.onlyIds!.has(l.group))
  const items: PlayItem[] = []

  for (const l of lines) {
    const base = {
      refId: l.id,
      courseId: c.id,
      group: l.group,
      speakerId: l.speakerId,
      display: { title, imageId: l.imageId, sceneNodeId: l.sceneNodeId, speakerId: l.speakerId, words: l.words },
    }
    const after = () => items.push(pause(base, set.pauseMs))
    switch (mode) {
      case 'immersion':
        items.push(speak(base, l.en, 'en', { en: l.en }))
        after()
        break
      case 'en-zh-sub':
      case 'meeting':
      case 'review-loop':
      case 'self-intro':
      case 'architecture':
        items.push(speak(base, l.en, 'en', { en: l.en, zh: l.zh }))
        after()
        break
      case 'bilingual':
        items.push(speak(base, l.en, 'en', { en: l.en, zh: l.zh }))
        items.push(speak(base, l.zh, 'zh', { en: l.en, zh: l.zh }))
        after()
        break
      case 'repeat3':
        for (let r = 0; r < set.repeat; r++) {
          items.push(speak(base, l.en, 'en', { en: l.en, zh: l.zh, label: `${r + 1} / ${set.repeat}` }))
          items.push(pause(base, 500))
        }
        after()
        break
      case 'shadow-pause':
        items.push(speak(base, l.en, 'en', { en: l.en, zh: l.zh }))
        items.push(wait(base, spokenMs(l.en, set.enRate) * set.waitFactor + 800, { en: l.en, zh: l.zh, label: 'Your turn — repeat', speakerId: 'you' }))
        break
      case 'zh-prompt':
        items.push(speak(base, l.zh, 'zh', { zh: l.zh, label: 'Say it in English' }))
        items.push(wait(base, spokenMs(l.en, set.enRate) * set.waitFactor + 2500, { zh: l.zh, label: 'Your turn', speakerId: 'you' }))
        items.push(speak(base, l.en, 'en', { en: l.en, zh: l.zh, label: 'Model answer' }))
        after()
        break
      case 'interviewer':
        if (l.speakerId === 'interviewer' || l.id.endsWith('.q')) {
          items.push(speak({ ...base, speakerId: 'interviewer' }, l.en, 'en', { en: l.en, zh: l.zh, label: 'Interviewer' }))
          items.push(wait(base, set.answerSeconds * 1000, { en: l.en, label: 'Answer aloud now', speakerId: 'you' }))
        } else {
          items.push(speak(base, l.en, 'en', { en: l.en, zh: l.zh, label: 'Reference answer' }))
          after()
        }
        break
      case 'seven-layer':
        if (l.sentence) items.push(...sevenLayer(c, l.sentence, set, title))
        else {
          items.push(speak(base, l.en, 'en', { en: l.en, zh: l.zh }))
          after()
        }
        break
    }
  }
  if (opts.layers && mode === 'seven-layer') {
    const allowed = new Set(opts.layers)
    return { id: `${c.id}:${mode}`, courseId: c.id, title, items: items.filter((i) => !i.display.layer || allowed.has(i.display.layer)) }
  }
  return { id: `${c.id}:${mode}`, courseId: c.id, title, items }
}

export interface PlaylistDef {
  id: string
  title: { en: string; zh: string }
  mode: PlaybackMode
  courseIds: string[]
  onlyIds?: string[]
}

/** Built-in playlists derived from tags/categories — new courses join automatically. */
export function derivePlaylists(reg: ContentRegistry, extra: { favorites: string[]; weak: string[] }): PlaylistDef[] {
  const byTag = (...tags: string[]) =>
    reg.courses.filter((c) => c.tags.some((t) => tags.map((x) => x.toLowerCase()).includes(t.toLowerCase()))).map((c) => c.id)
  const byCat = (cat: string) => reg.courses.filter((c) => c.category === cat).map((c) => c.id)
  const owners = (ids: string[]) => {
    const set = new Set<string>()
    for (const id of ids) {
      const course =
        reg.sentences.get(id)?.course ??
        reg.courses.find((c) => c.dialogues.some((d) => d.lines.some((l) => l.id === id)) || c.meetingScript.some((l) => l.id === id) || c.interviewQuestions.some((q) => `${q.id}.q` === id || q.id === id))
      if (course) set.add(course.id)
    }
    return [...set]
  }
  const lists: PlaylistDef[] = [
    {
      id: 'daily',
      title: { en: 'Daily mix', zh: '每日学习' },
      mode: 'en-zh-sub',
      courseIds: [...byCat('self-introduction').slice(0, 1), ...byCat('workplace').slice(0, 2), ...byCat('interview').slice(0, 1), ...byCat('shadowing').slice(0, 1)],
    },
    { id: 'self-intro', title: { en: 'Self-introduction', zh: '自我介绍' }, mode: 'self-intro', courseIds: byCat('self-introduction') },
    { id: 'interview', title: { en: 'Interview drills', zh: '面试专项' }, mode: 'interviewer', courseIds: byCat('interview') },
    { id: 'reporting', title: { en: 'Work reporting', zh: '工作报告' }, mode: 'shadow-pause', courseIds: byTag('reporting', 'status-update', 'standup') },
    { id: 'meetings', title: { en: 'Meeting English', zh: '会议英语' }, mode: 'meeting', courseIds: byCat('meeting') },
    { id: 'aws', title: { en: 'AWS English', zh: 'AWS英语' }, mode: 'en-zh-sub', courseIds: byTag('aws') },
    { id: 'kubernetes', title: { en: 'Kubernetes English', zh: 'Kubernetes英语' }, mode: 'en-zh-sub', courseIds: byTag('kubernetes') },
    { id: 'terraform', title: { en: 'Terraform English', zh: 'Terraform英语' }, mode: 'en-zh-sub', courseIds: byTag('terraform') },
    { id: 'weak', title: { en: 'Weak points', zh: '弱项复习' }, mode: 'review-loop', courseIds: owners(extra.weak), onlyIds: extra.weak },
    { id: 'favorites', title: { en: 'Favourites', zh: '收藏内容' }, mode: 'review-loop', courseIds: owners(extra.favorites), onlyIds: extra.favorites },
  ]
  return lists
}
