import { describe, expect, it } from 'vitest'
import { loadBundledContent } from '@/engines/ContentEngine/bundled'
import { buildRegistry, computedDurationMinutes, countWords, meetingLineDurations, mergeCourses } from '@/engines/ContentEngine/registry'
import { parseCourseText, validateCourse } from '@/engines/ContentEngine/validate'
import { SearchIndex } from '@/engines/ContentEngine/search'
import type { Course } from '@/types/schema'

const bundled = loadBundledContent()
const reg = buildRegistry(bundled.courses, bundled.characters)

const minimal = (over: Record<string, unknown> = {}) => ({
  schemaVersion: '1.0.0',
  id: 'test-course',
  version: 1,
  title: { en: 'Test course', zh: '测试课程' },
  category: 'workplace',
  courseType: 'integrated',
  difficulty: 2,
  sentences: [{ id: 'tc-s1', en: 'Could you take another look?', zh: '能再看一下吗？' }],
  ...over,
})

describe('bundled content', () => {
  it('loads every course without validation problems', () => {
    expect(bundled.problems).toEqual([])
    expect(bundled.courses.length).toBeGreaterThanOrEqual(45)
  })

  it('meets the initial content minimums', () => {
    const byCat = (c: string) => bundled.courses.filter((x) => x.category === c)
    expect(byCat('self-introduction')[0].selfIntro?.lengths.length).toBeGreaterThanOrEqual(6)
    expect(reg.questions.length).toBeGreaterThanOrEqual(50)
    expect(byCat('workplace').length).toBeGreaterThanOrEqual(10)
    expect(byCat('technical').length).toBeGreaterThanOrEqual(10)
    expect(byCat('meeting').length).toBeGreaterThanOrEqual(5)
    expect(byCat('shadowing').length).toBeGreaterThanOrEqual(10)
    expect(reg.collocations.size).toBeGreaterThanOrEqual(200)
    expect(reg.sentences.size).toBeGreaterThanOrEqual(300)
    expect(bundled.courses.filter((c) => (c.scene3D?.nodes.length ?? 0) >= 5 && c.scene3D!.animations.length > 0).length).toBeGreaterThanOrEqual(5)
    expect(bundled.office.buildings.length).toBe(15)
  })

  it('computes meeting durations from word count (not hard-coded)', () => {
    for (const m of bundled.courses.filter((c) => c.category === 'meeting')) {
      const ms = meetingLineDurations(m.meetingScript)
      expect(ms.every((x) => x > 0)).toBe(true)
      expect(computedDurationMinutes(m)).toBeGreaterThan(0)
    }
    expect(countWords("We'll roll back — now.")).toBe(4)
  })

  it('has no duplicate ids across courses', () => {
    const ids = bundled.courses.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('validateCourse (untrusted import)', () => {
  it('accepts a minimal valid course', () => {
    const r = validateCourse(minimal())
    expect(r.errors).toEqual([])
    expect(r.ok).toBe(true)
  })

  it('rejects script-like content', () => {
    const r = validateCourse(minimal({ sentences: [{ id: 'x-s1', en: '<script>alert(1)</script>', zh: 'x' }] }))
    expect(r.ok).toBe(false)
  })

  it('rejects javascript: urls and event handlers', () => {
    expect(validateCourse(minimal({ summary: { en: 'click javascript:alert(1)', zh: 'x' } })).ok).toBe(false)
    expect(validateCourse(minimal({ summary: { en: '<img src=x onerror=alert(1)>', zh: 'x' } })).ok).toBe(false)
  })

  it('rejects placeholder text and duplicate ids', () => {
    expect(validateCourse(minimal({ summary: { en: 'Lorem ipsum dolor', zh: 'x' } })).ok).toBe(false)
    expect(
      validateCourse(minimal({ sentences: [{ id: 'dup', en: 'a b', zh: 'x' }, { id: 'dup', en: 'c d', zh: 'y' }] })).ok,
    ).toBe(false)
  })

  it('rejects broken references and bad listening answers', () => {
    const r = validateCourse(minimal({ listeningTests: [{ id: 'q1', question: { en: 'Q?', zh: '问？' }, options: ['a', 'b'], answer: 5 }] }))
    expect(r.ok).toBe(false)
    const r2 = validateCourse(minimal({ shadowingExercises: [{ id: 'sh1', title: { en: 't', zh: 't' }, sentenceIds: ['nope'] }] }))
    expect(r2.ok).toBe(false)
  })

  it('reports schema errors with a path', () => {
    const r = validateCourse({ id: 'X Bad' })
    expect(r.ok).toBe(false)
    expect(r.errors.join(' ')).toMatch(/id|schemaVersion/)
  })

  it('parses ChatGPT output with code fences or wrappers', () => {
    expect(parseCourseText('```json\n' + JSON.stringify(minimal()) + '\n```')).toHaveLength(1)
    expect(parseCourseText(JSON.stringify({ courses: [minimal(), minimal({ id: 'b-course' })] }))).toHaveLength(2)
    expect(() => parseCourseText('not json')).toThrow()
  })
})

describe('registry & search', () => {
  it('an imported course with a higher version replaces the bundled one', () => {
    const base = bundled.courses[0]
    const upgraded = { ...base, version: base.version + 1, title: { en: 'Upgraded', zh: '升级' } } as Course
    const merged = mergeCourses(bundled.courses, [upgraded])
    expect(merged.find((c) => c.id === base.id)?.title.en).toBe('Upgraded')
    expect(merged.length).toBe(bundled.courses.length)
  })

  it('finds English and Chinese text', () => {
    const idx = new SearchIndex(bundled.courses)
    expect(idx.search('rollback').length + idx.search('roll back').length).toBeGreaterThan(0)
    expect(idx.search('回滚').length).toBeGreaterThan(0)
  })
})
