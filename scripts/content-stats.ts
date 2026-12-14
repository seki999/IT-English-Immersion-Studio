/** Prints content totals per category. Run: npm run content:stats */
import { Course } from '../src/types/schema'
import { computedDurationMinutes } from '../src/engines/ContentEngine/registry'
import { courseFiles, readJson } from './lib'

const courses = courseFiles().map((f) => Course.parse(readJson(f)))
const rows = new Map<string, { courses: number; sentences: number; minutes: number }>()
for (const c of courses) {
  const r = rows.get(c.category) ?? { courses: 0, sentences: 0, minutes: 0 }
  r.courses++
  r.sentences += c.sentences.length
  r.minutes += computedDurationMinutes(c)
  rows.set(c.category, r)
}
console.table(Object.fromEntries(rows))
const coll = courses.reduce((n, c) => n + c.collocations.length + c.vocabulary.reduce((m, v) => m + v.collocations.length, 0), 0)
console.log({
  courses: courses.length,
  sentences: courses.reduce((n, c) => n + c.sentences.length, 0),
  interviewQuestions: courses.reduce((n, c) => n + c.interviewQuestions.length, 0),
  collocations: coll,
  meetingLines: courses.reduce((n, c) => n + c.meetingScript.length, 0),
  scene3DModels: courses.filter((c) => c.scene3D).length,
  imageRequests: courses.reduce((n, c) => n + c.imageRequests.length, 0),
})
