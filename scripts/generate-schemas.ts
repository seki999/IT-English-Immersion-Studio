/**
 * Exports JSON Schema files from the Zod source of truth (src/types/schema.ts)
 * so ChatGPT, Codex and editors can validate content without TypeScript.
 * Run: npm run schemas:generate
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import {
  AudioManifest,
  Course,
  Dialogue,
  ImageManifest,
  InterviewQuestion,
  LearningBackup,
  MeetingLine,
  MeetingMeta,
  Scene3D,
  Sentence,
  UserProfile,
  VocabularyEntry,
  SCHEMA_VERSION,
} from '../src/types/schema'
import { ROOT } from './lib'

const out = join(ROOT, 'schemas')
mkdirSync(out, { recursive: true })

const defs: Array<[string, string, z.ZodType]> = [
  ['course', 'A complete learning course (any courseType)', Course],
  ['vocabulary', 'One vocabulary entry with IPA, collocations, examples and common errors', VocabularyEntry],
  ['sentence', 'A sentence with seven-layer annotations', Sentence],
  ['dialogue', 'A dialogue between fictional characters and "you"', Dialogue],
  ['meeting', 'Meeting metadata plus a meeting script', z.object({ meeting: MeetingMeta, meetingScript: z.array(MeetingLine).min(10) })],
  ['interview', 'One interview question with three answer levels and an experience template', InterviewQuestion],
  ['scene3d', 'Interactive 3D architecture model (nodes, edges, animations, camera path)', Scene3D],
  ['image-manifest', 'Registry of generated images (maintained by Codex)', ImageManifest],
  ['audio-manifest', 'Registry of pre-generated audio files', AudioManifest],
  ['learning-progress', 'Learning backup: progress items and study events', LearningBackup],
  ['user-profile', 'Local learner profile (never committed or uploaded)', UserProfile],
]

for (const [name, description, schema] of defs) {
  const generated = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>
  delete generated['$schema']
  const json = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `https://seki999.github.io/IT-English-Immersion-Studio/schemas/${name}.schema.json`,
    title: `IT English Immersion Studio — ${name}`,
    description: `${description}. Schema version ${SCHEMA_VERSION}. Generated from src/types/schema.ts — do not edit by hand.`,
    ...generated,
  }
  writeFileSync(join(out, `${name}.schema.json`), JSON.stringify(json, null, 2) + '\n')
}
console.log(`wrote ${defs.length} schemas to schemas/`)
