import { Course, type Course as CourseT } from '@/types/schema'

export interface ValidationReport {
  ok: boolean
  course?: CourseT
  errors: string[]
  warnings: string[]
  stats: Record<string, number>
}

const PLACEHOLDER_RE = /\b(lorem ipsum|todo|tbd|fixme|xxx+)\b/i
const SCRIPT_RE = /<\s*(script|iframe|object|embed)\b|javascript:|<[^>]*\son[a-z]+\s*=|\bon[a-z]+\s*=\s*["']/i

/** Collect every `id` field (recursively) with its JSON path. */
function collectIds(value: unknown, path: string, out: Array<{ id: string; path: string }>) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => collectIds(v, `${path}[${i}]`, out))
  } else if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    if (typeof obj.id === 'string' && path !== '') out.push({ id: obj.id, path })
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'id') continue
      collectIds(v, path ? `${path}.${k}` : k, out)
    }
  }
}

function walkStrings(value: unknown, path: string, fn: (s: string, path: string) => void) {
  if (typeof value === 'string') fn(value, path)
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, `${path}[${i}]`, fn))
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) walkStrings(v, path ? `${path}.${k}` : k, fn)
}

export interface ValidateOptions {
  /** ids of courses already installed (for duplicate detection). */
  existingCourseIds?: Set<string>
  /** whether replacing an existing course with the same id is allowed (upgrade). */
  allowUpgrade?: boolean
  knownCharacterIds?: Set<string>
  knownImageIds?: Set<string>
}

/**
 * Validates untrusted course JSON. Never executes or evaluates content.
 */
export function validateCourse(raw: unknown, opts: ValidateOptions = {}): ValidationReport {
  const errors: string[] = []
  const warnings: string[] = []
  const parsed = Course.safeParse(raw)
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 40)) {
      errors.push(`${issue.path.join('.') || '(root)'}: ${issue.message}`)
    }
    return { ok: false, errors, warnings, stats: {} }
  }
  const c = parsed.data

  // 1. duplicate ids inside the course
  const ids: Array<{ id: string; path: string }> = []
  collectIds(c, '', ids)
  const seen = new Map<string, string>()
  for (const { id, path } of ids) {
    // vocabulary collocation ids may legitimately repeat the same id in course.collocations as a reference
    if (seen.has(id) && !path.includes('collocations')) errors.push(`duplicate id "${id}" at ${path} (first at ${seen.get(id)})`)
    else if (!seen.has(id)) seen.set(id, path)
  }

  // 2. course-level duplicate
  if (opts.existingCourseIds?.has(c.id)) {
    if (opts.allowUpgrade) warnings.push(`course "${c.id}" already exists — it will be upgraded to version ${c.version}`)
    else errors.push(`course id "${c.id}" already exists`)
  }

  // 3. unsafe / placeholder strings
  walkStrings(c, '', (s, path) => {
    if (SCRIPT_RE.test(s)) errors.push(`${path}: contains script-like markup, which is not allowed`)
    if (PLACEHOLDER_RE.test(s) && !path.includes('experienceTemplate'))
      errors.push(`${path}: contains placeholder text ("${s.match(PLACEHOLDER_RE)?.[0]}")`)
  })

  // 4. references
  const charIds = new Set([...(opts.knownCharacterIds ?? []), ...c.characters, 'you', 'narrator', 'interviewer'])
  const lines = [...c.dialogues.flatMap((d) => d.lines), ...c.meetingScript]
  for (const l of lines) if (!charIds.has(l.speaker)) warnings.push(`line ${l.id}: unknown speaker "${l.speaker}"`)

  const sentenceIds = new Set(c.sentences.map((s) => s.id))
  for (const sh of c.shadowingExercises)
    for (const sid of sh.sentenceIds) if (!sentenceIds.has(sid)) errors.push(`shadowing ${sh.id}: unknown sentence ${sid}`)

  for (const t of c.listeningTests)
    if (t.answer >= t.options.length) errors.push(`listening test ${t.id}: answer index ${t.answer} out of range`)

  const lineIds = new Set(lines.map((l) => l.id))
  for (const t of c.listeningTests)
    for (const lid of t.lineIds ?? []) if (!lineIds.has(lid)) warnings.push(`listening test ${t.id}: unknown line ${lid}`)

  if (c.scene3D) {
    const nodeIds = new Set(c.scene3D.nodes.map((n) => n.id))
    for (const e of c.scene3D.edges) {
      if (!nodeIds.has(e.from)) errors.push(`edge ${e.id}: unknown node ${e.from}`)
      if (!nodeIds.has(e.to)) errors.push(`edge ${e.id}: unknown node ${e.to}`)
    }
    for (const a of c.scene3D.animations)
      for (const n of a.path) if (!nodeIds.has(n)) errors.push(`animation ${a.id}: unknown node ${n}`)
    for (const s of c.sentences)
      if (s.sceneNodeId && !nodeIds.has(s.sceneNodeId)) warnings.push(`sentence ${s.id}: unknown scene node ${s.sceneNodeId}`)
  }

  const imageIds = new Set([...(opts.knownImageIds ?? []), ...c.imageRequests.map((r) => r.id)])
  const refImages = [
    ...c.sentences.map((s) => s.imageId),
    ...c.scenes.map((s) => s.imageId),
    ...c.vocabulary.map((v) => v.imageId),
    ...c.interviewQuestions.flatMap((q) => q.imageIds),
  ].filter((x): x is string => !!x)
  for (const img of refImages) if (!imageIds.has(img)) warnings.push(`image "${img}" has no image request or manifest entry`)

  if (c.meeting) {
    const agendaIds = new Set(c.meeting.agenda.map((a) => a.id))
    for (const l of c.meetingScript)
      if (l.agendaId && !agendaIds.has(l.agendaId)) errors.push(`meeting line ${l.id}: unknown agenda ${l.agendaId}`)
  }

  // 5. completeness by type
  const need = (cond: boolean, msg: string) => {
    if (!cond) (c.status === 'complete' ? errors : warnings).push(msg)
  }
  switch (c.courseType) {
    case 'interview-set':
      need(c.interviewQuestions.length > 0, 'interview-set course has no interviewQuestions')
      break
    case 'meeting':
      need(c.meetingScript.length >= 10 && !!c.meeting, 'meeting course needs meeting meta and at least 10 lines')
      break
    case 'dialogue':
      need(c.dialogues.length > 0, 'dialogue course has no dialogues')
      break
    case 'technical-model':
      need(!!c.scene3D && c.scene3D.nodes.length >= 3, 'technical-model course needs scene3D with at least 3 nodes')
      break
    case 'vocabulary-set':
      need(c.vocabulary.length > 0, 'vocabulary-set course has no vocabulary')
      break
    case 'self-introduction':
      need(!!c.selfIntro, 'self-introduction course needs selfIntro')
      break
    case 'shadowing':
      need(c.sentences.length > 0 && c.shadowingExercises.length > 0, 'shadowing course needs sentences and shadowingExercises')
      break
  }

  const stats = {
    sentences: c.sentences.length,
    dialogues: c.dialogues.length,
    dialogueLines: c.dialogues.reduce((n, d) => n + d.lines.length, 0),
    meetingLines: c.meetingScript.length,
    vocabulary: c.vocabulary.length,
    collocations: c.collocations.length + c.vocabulary.reduce((n, v) => n + v.collocations.length, 0),
    interviewQuestions: c.interviewQuestions.length,
    listeningTests: c.listeningTests.length,
    images: c.imageRequests.length,
    sceneNodes: c.scene3D?.nodes.length ?? 0,
  }
  return { ok: errors.length === 0, course: c, errors, warnings, stats }
}

/** Parse text that may be a single course, an array of courses, or a bundle {courses: []}. */
export function parseCourseText(text: string): unknown[] {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  const data: unknown = JSON.parse(trimmed)
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object' && Array.isArray((data as { courses?: unknown[] }).courses))
    return (data as { courses: unknown[] }).courses
  return [data]
}
