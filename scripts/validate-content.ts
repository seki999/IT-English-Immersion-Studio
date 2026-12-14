/**
 * Validates every bundled content file. Fails the build on any error.
 * Usage: npm run content:check
 */
import { validateCourse } from '../src/engines/ContentEngine/validate'
import { Character, ImageManifest, OfficeConfig, ImageRequest } from '../src/types/schema'
import { CONTENT, courseFiles, readJson, rel } from './lib'
import { join } from 'node:path'

let errors = 0
let warnings = 0
const chars = Character.array().parse((readJson(join(CONTENT, 'characters/characters.json')) as { characters: unknown }).characters)
const office = OfficeConfig.parse(readJson(join(CONTENT, 'office/office.json')))
const manifest = ImageManifest.parse(readJson(join(CONTENT, 'manifests/image-manifest.json')))
const reqs = ImageRequest.array().parse((readJson(join(CONTENT, 'manifests/image-requests.json')) as { requests: unknown }).requests)
const knownImages = new Set([...manifest.images.map((i) => i.id), ...reqs.map((r) => r.id)])
const knownChars = new Set(chars.map((c) => c.id))
const seen = new Set<string>()
const globalIds = new Map<string, string>()
const totals: Record<string, number> = {}

for (const file of courseFiles()) {
  const r = validateCourse(readJson(file), { existingCourseIds: seen, knownCharacterIds: knownChars, knownImageIds: knownImages })
  if (r.course) {
    seen.add(r.course.id)
    // cross-course id uniqueness for learnable items
    const items = [
      ...r.course.sentences.map((s) => s.id),
      ...r.course.interviewQuestions.map((q) => q.id),
      ...r.course.dialogues.flatMap((d) => d.lines.map((l) => l.id)),
      ...r.course.meetingScript.map((l) => l.id),
      ...r.course.vocabulary.map((v) => v.id),
    ]
    for (const id of items) {
      const prev = globalIds.get(id)
      if (prev && prev !== r.course.id) r.errors.push(`id "${id}" also used in course ${prev}`)
      globalIds.set(id, r.course.id)
    }
    if (r.course.location && !office.buildings.some((b) => b.id === r.course!.location))
      r.warnings.push(`location "${r.course.location}" is not an office building`)
  }
  for (const [k, v] of Object.entries(r.stats)) totals[k] = (totals[k] ?? 0) + v
  if (r.errors.length) {
    errors += r.errors.length
    console.error(`✖ ${rel(file)}`)
    r.errors.forEach((e) => console.error(`    error: ${e}`))
  }
  if (r.warnings.length) {
    warnings += r.warnings.length
    if (process.env.VERBOSE) r.warnings.forEach((w) => console.warn(`    warn (${rel(file)}): ${w}`))
  }
}
console.log(`\nCourses: ${seen.size}`)
console.log(Object.entries(totals).map(([k, v]) => `  ${k}: ${v}`).join('\n'))
console.log(`\n${errors} error(s), ${warnings} warning(s)${warnings && !process.env.VERBOSE ? ' (VERBOSE=1 to list)' : ''}`)
if (errors) process.exit(1)
