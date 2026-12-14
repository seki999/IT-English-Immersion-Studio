/**
 * Canonical content & data schemas (Zod).
 *
 * This file is the single source of truth. `npm run schemas:generate` exports
 * JSON Schema files into /schemas so that ChatGPT, Codex and other tools can
 * validate content without running TypeScript.
 *
 * Imported JSON is untrusted: every course is parsed through these schemas and
 * rendered only as text (never as HTML, never executed).
 */
import { z } from 'zod'

export const SCHEMA_VERSION = '1.0.0'

const ID_RE = /^[a-z0-9][a-z0-9._-]{1,95}$/
export const Id = z.string().regex(ID_RE, 'id must be lowercase letters, digits, ".", "_" or "-" (2-96 chars)')
const Text = (max = 4000) => z.string().min(1).max(max)
const OptText = (max = 4000) => z.string().max(max).optional()

export const Bilingual = z.object({
  en: Text(2000),
  zh: Text(2000),
})
export const OptBilingual = z.object({ en: OptText(2000), zh: OptText(2000) })

export const Difficulty = z.number().int().min(1).max(5)

export const JobRole = z.enum([
  'cloud-engineer',
  'infrastructure-engineer',
  'devops-engineer',
  'sre',
  'full-stack-engineer',
  'backend-engineer',
  'solution-architect',
  'technical-lead',
  'project-manager',
])
export type JobRole = z.infer<typeof JobRole>

export const CourseCategory = z.enum([
  'self-introduction',
  'interview',
  'workplace',
  'technical',
  'meeting',
  'vocabulary',
  'shadowing',
  'roleplay',
  'custom',
])
export type CourseCategory = z.infer<typeof CourseCategory>

export const CourseType = z.enum([
  'integrated',
  'self-introduction',
  'interview-set',
  'dialogue',
  'technical-model',
  'meeting',
  'vocabulary-set',
  'shadowing',
  'roleplay',
])

export const InterviewCategory = z.enum([
  'hr',
  'cloud',
  'kubernetes',
  'iac-cicd',
  'network-security',
  'programming',
  'system-design',
  'sre-troubleshooting',
  'behavioral-pm',
])
export type InterviewCategory = z.infer<typeof InterviewCategory>

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

export const Collocation = z.object({
  id: Id,
  phrase: Text(160),
  zh: Text(200),
  example: OptText(400),
  exampleZh: OptText(400),
  context: z.enum(['workplace', 'technical', 'interview', 'meeting', 'general']).optional(),
  wordIds: z.array(Id).optional(),
})
export type Collocation = z.infer<typeof Collocation>

export const UsageExample = z.object({
  en: Text(500),
  zh: Text(500),
  context: z.enum(['workplace', 'interview', 'technical', 'meeting', 'dialogue', 'general']).default('general'),
})

export const CommonError = z.object({
  wrong: Text(300),
  right: Text(300),
  note: OptText(400),
})

export const VocabularyEntry = z.object({
  id: Id,
  word: Text(80),
  pos: z.enum(['noun', 'verb', 'adjective', 'adverb', 'phrase', 'phrasal-verb', 'preposition', 'conjunction']),
  ipaUk: OptText(80),
  ipaUs: OptText(80),
  zh: Text(200),
  itMeaning: OptBilingual.optional(),
  collocations: z.array(Collocation).default([]),
  phrases: z.array(z.string().max(200)).default([]),
  synonyms: z.array(z.string().max(80)).default([]),
  antonyms: z.array(z.string().max(80)).default([]),
  similar: z.array(z.object({ expression: Text(120), difference: Text(400) })).default([]),
  formality: z.enum(['neutral', 'formal', 'informal']).default('neutral'),
  examples: z.array(UsageExample).default([]),
  imageId: Id.optional(),
  related: z.array(z.string().max(80)).default([]),
  relatedCourseIds: z.array(Id).default([]),
  relatedQuestionIds: z.array(Id).default([]),
  commonErrors: z.array(CommonError).default([]),
  tags: z.array(z.string().max(40)).default([]),
})
export type VocabularyEntry = z.infer<typeof VocabularyEntry>

/* ------------------------------------------------------------------ */
/* Sentences (seven-layer engine input)                                */
/* ------------------------------------------------------------------ */

export const WordNote = z.object({
  text: Text(80),
  ipa: OptText(80),
  zh: Text(200),
  note: OptText(400),
})

export const Sentence = z.object({
  id: Id,
  en: Text(600),
  zh: Text(600),
  /** Layer 2: sense groups, joined with spaces must equal the sentence (punctuation aside). */
  chunks: z.array(Text(200)).optional(),
  /** Layer 2: linking / reduction hints, e.g. "We've‿identified". */
  linking: z.array(Text(120)).optional(),
  /** Layer 3: key words */
  words: z.array(WordNote).optional(),
  /** Layer 4: grammar & pattern */
  grammar: OptBilingual.optional(),
  pattern: OptText(200),
  /** Layer 5: alternatives & substitutions */
  alternatives: z.array(Text(600)).optional(),
  substitutions: z.array(z.object({ slot: Text(80), options: z.array(Text(120)).min(1) })).optional(),
  /** Layer 6: scenario */
  scenario: OptBilingual.optional(),
  dialogueId: Id.optional(),
  /** Layer 7: output prompts */
  outputPrompt: OptBilingual.optional(),
  imageId: Id.optional(),
  sceneNodeId: Id.optional(),
  difficulty: Difficulty.optional(),
  tags: z.array(z.string().max(40)).optional(),
})
export type Sentence = z.infer<typeof Sentence>

/* ------------------------------------------------------------------ */
/* Dialogues & meetings                                                */
/* ------------------------------------------------------------------ */

export const DialogueLine = z.object({
  id: Id,
  speaker: Id, // character id, or "you" for the learner
  en: Text(1200),
  zh: Text(1200),
  note: OptText(400),
  emotion: z.enum(['neutral', 'happy', 'concerned', 'thinking', 'serious']).optional(),
})
export type DialogueLine = z.infer<typeof DialogueLine>

export const Dialogue = z.object({
  id: Id,
  title: Bilingual,
  difficulty: Difficulty,
  sceneId: Id.optional(),
  lines: z.array(DialogueLine).min(2),
})
export type Dialogue = z.infer<typeof Dialogue>

export const MeetingLine = DialogueLine.extend({
  agendaId: Id.optional(),
  key: z.boolean().optional(),
  diagramNodeId: Id.optional(),
  pauseAfterMs: z.number().int().min(0).max(10000).optional(),
})
export type MeetingLine = z.infer<typeof MeetingLine>

export const MeetingMeta = z.object({
  series: Text(120),
  episode: z.number().int().min(1),
  format: z.enum(['short', 'regular', 'professional', 'complex', 'deep-dive']),
  agenda: z.array(z.object({ id: Id, en: Text(300), zh: Text(300) })).min(1),
  decisions: z.array(Bilingual).default([]),
  actionItems: z.array(z.object({ owner: Id, en: Text(300), zh: Text(300), due: OptText(60) })).default([]),
  summary: Bilingual,
  keywords: z.array(z.string().max(80)).default([]),
})

/* ------------------------------------------------------------------ */
/* Interview                                                           */
/* ------------------------------------------------------------------ */

export const InterviewQuestion = z.object({
  id: Id,
  question: Text(600),
  zh: Text(600),
  difficulty: Difficulty,
  roles: z.array(JobRole).min(1),
  category: InterviewCategory,
  method: z.enum(['STAR', 'CAR', 'technical', 'opinion']).default('technical'),
  answers: z.object({
    basic: Text(1500),
    standard: Text(3000),
    advanced: Text(4000),
  }),
  /** Template with [bracketed] slots the learner fills from real experience. Never pre-filled with fake facts. */
  experienceTemplate: Text(3000),
  explanation: z.object({ en: OptText(2000), zh: Text(2000) }),
  vocabulary: z.array(z.object({ term: Text(80), zh: Text(200) })).min(1),
  collocations: z.array(Text(120)).default([]),
  alternatives: z.array(Text(600)).default([]),
  mistakes: z.array(CommonError).default([]),
  followUps: z.array(z.object({ id: Id, q: Text(400), zh: OptText(400), a: Text(1500) })).default([]),
  imageIds: z.array(Id).default([]),
  /** Optional reference to a technical course whose scene3D works as the architecture diagram. */
  diagramCourseId: Id.optional(),
  review: z.object({ priority: z.number().int().min(1).max(3).default(2) }).default({ priority: 2 }),
})
export type InterviewQuestion = z.infer<typeof InterviewQuestion>

/* ------------------------------------------------------------------ */
/* Exercises                                                           */
/* ------------------------------------------------------------------ */

export const ListeningTest = z.object({
  id: Id,
  question: Bilingual,
  options: z.array(Text(300)).min(2).max(6),
  answer: z.number().int().min(0),
  explanation: OptBilingual.optional(),
  lineIds: z.array(Id).optional(),
})
export type ListeningTest = z.infer<typeof ListeningTest>

export const SpeakingExercise = z.object({
  id: Id,
  type: z.enum(['retell', 'describe-image', 'explain-diagram', 'free-answer', 'role-read', 'summary', 'report']),
  prompt: Bilingual,
  hints: z.array(Text(200)).default([]),
  modelAnswer: OptText(3000),
  timeLimitSec: z.number().int().min(10).max(1800).optional(),
})
export type SpeakingExercise = z.infer<typeof SpeakingExercise>

export const ShadowingExercise = z.object({
  id: Id,
  title: Bilingual,
  sentenceIds: z.array(Id).min(1),
  mode: z.enum(['shadowing', 'repeat-after', 'role-read']).default('repeat-after'),
  repeat: z.number().int().min(1).max(10).default(2),
})

export const RoleplayTask = z.object({
  id: Id,
  title: Bilingual,
  partner: Id,
  learnerRole: Text(120),
  goal: Bilingual,
  turns: z
    .array(
      z.object({
        id: Id,
        partnerSays: Text(800),
        zh: OptText(800),
        expectedKeywords: z.array(Text(60)).default([]),
        sampleAnswer: Text(1500),
        branches: z
          .array(z.object({ ifKeyword: Text(60), partnerFollowUp: Text(800) }))
          .optional(),
      }),
    )
    .min(1),
})
export type RoleplayTask = z.infer<typeof RoleplayTask>

/* ------------------------------------------------------------------ */
/* 3D scene                                                            */
/* ------------------------------------------------------------------ */

const Vec3 = z.tuple([z.number(), z.number(), z.number()])

export const SceneNode = z.object({
  id: Id,
  label: Bilingual,
  shape: z.enum(['box', 'sphere', 'cylinder', 'cone', 'torus', 'octahedron', 'capsule', 'plane']).default('box'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  position: Vec3,
  size: Vec3.optional(),
  layer: z.string().max(40).optional(),
  description: Bilingual,
  narration: OptText(1500),
  courseId: Id.optional(),
})
export type SceneNode = z.infer<typeof SceneNode>

export const SceneEdge = z.object({
  id: Id,
  from: Id,
  to: Id,
  label: OptText(80),
  style: z.enum(['solid', 'dashed', 'flow']).default('solid'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
})

export const SceneAnimation = z.object({
  id: Id,
  type: z.enum(['flow', 'pulse', 'failure']),
  title: Bilingual,
  path: z.array(Id).min(1),
  narration: z.array(Text(800)).default([]),
})

export const Scene3D = z.object({
  nodes: z.array(SceneNode).default([]),
  edges: z.array(SceneEdge).default([]),
  animations: z.array(SceneAnimation).default([]),
  cameraPath: z
    .array(z.object({ position: Vec3, target: Vec3, nodeId: Id.optional(), durationMs: z.number().int().min(200).max(20000).optional() }))
    .default([]),
})
export type Scene3D = z.infer<typeof Scene3D>

/* ------------------------------------------------------------------ */
/* Images / audio                                                      */
/* ------------------------------------------------------------------ */

export const ImageCategory = z.enum([
  'characters',
  'interview',
  'workplace',
  'cloud',
  'kubernetes',
  'networking',
  'devops',
  'security',
  'development',
  'meetings',
  'vocabulary',
  'ui',
  'icons',
])

export const ImageRequest = z.object({
  id: Id,
  courseId: Id.optional(),
  sentenceIds: z.array(Id).default([]),
  category: ImageCategory,
  prompt: Text(1200),
  style: z.enum(['professional-realistic', 'flat-illustration', 'isometric-diagram', 'character-portrait', 'icon']).default(
    'professional-realistic',
  ),
  aspectRatio: z.enum(['16:9', '4:3', '1:1', '3:4', '9:16']).default('16:9'),
  path: z.string().regex(/^assets\/images\/[a-z-]+\/[a-z0-9._-]+\.(webp|png|jpg|svg)$/),
  characterIds: z.array(Id).default([]),
  altEn: Text(300),
  altZh: Text(300),
  status: z.enum(['pending', 'in-progress', 'ready', 'rejected']).default('pending'),
})
export type ImageRequest = z.infer<typeof ImageRequest>

export const ImageManifest = z.object({
  schemaVersion: z.string(),
  updatedAt: z.string(),
  images: z.array(
    z.object({
      id: Id,
      path: z.string().regex(/^assets\/images\/[a-z-]+\/[a-z0-9._-]+\.(webp|png|jpg|svg)$/),
      altEn: Text(300),
      altZh: Text(300),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      status: z.enum(['ready', 'missing', 'deprecated']).default('ready'),
      source: Text(200),
      license: Text(200),
      generator: OptText(120),
      createdAt: OptText(40),
    }),
  ),
})
export type ImageManifest = z.infer<typeof ImageManifest>

export const AudioManifest = z.object({
  schemaVersion: z.string(),
  updatedAt: z.string(),
  items: z.array(
    z.object({
      id: Id,
      refId: Id,
      text: Text(2000),
      voice: Text(120),
      path: z.string().regex(/^assets\/audio\/[a-z0-9/._-]+\.(mp3|m4a|ogg|webm)$/),
      durationMs: z.number().int().positive(),
      source: Text(200),
      license: Text(200),
    }),
  ),
})
export type AudioManifest = z.infer<typeof AudioManifest>

/* ------------------------------------------------------------------ */
/* Self-introduction                                                   */
/* ------------------------------------------------------------------ */

export const IntroModuleKey = z.enum([
  'greeting',
  'background',
  'years',
  'skills',
  'responsibilities',
  'cloud',
  'development',
  'achievements',
  'collaboration',
  'problem-solving',
  'strengths',
  'motivation',
  'goals',
  'closing',
])
export type IntroModuleKey = z.infer<typeof IntroModuleKey>

export const SelfIntro = z.object({
  placeholders: z.array(z.object({ key: z.string().regex(/^[a-zA-Z]+$/), label: Bilingual, example: OptText(200) })),
  modules: z.array(
    z.object({
      id: Id,
      key: IntroModuleKey,
      title: Bilingual,
      variants: z
        .array(
          z.object({
            id: Id,
            roles: z.array(z.union([JobRole, z.literal('all')])).min(1),
            en: Text(1500),
            zh: Text(1500),
            keywordsEn: z.array(Text(60)).default([]),
            keywordsZh: z.array(Text(60)).default([]),
          }),
        )
        .min(1),
      chunks: z.array(Text(200)).default([]),
      vocabulary: z.array(z.object({ term: Text(80), zh: Text(200) })).default([]),
      collocations: z.array(Text(120)).default([]),
      grammar: OptBilingual.optional(),
      usage: OptBilingual.optional(),
      alternatives: z.array(Text(600)).default([]),
      followUps: z.array(Text(300)).default([]),
      imageId: Id.optional(),
    }),
  ),
  lengths: z.array(
    z.object({ id: Id, label: Text(80), seconds: z.number().int().positive(), modules: z.array(IntroModuleKey).min(1) }),
  ),
})
export type SelfIntro = z.infer<typeof SelfIntro>

/* ------------------------------------------------------------------ */
/* Course                                                              */
/* ------------------------------------------------------------------ */

export const Course = z.object({
  schemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  id: Id,
  version: z.number().int().min(1),
  title: Bilingual,
  summary: OptBilingual.optional(),
  category: CourseCategory,
  courseType: CourseType,
  difficulty: Difficulty,
  tags: z.array(z.string().max(40)).default([]),
  /** Author's target. The UI always shows the duration computed from word count. */
  durationMinutes: z.number().min(0).max(600).optional(),
  targetRoles: z.array(JobRole).default([]),
  prerequisites: z.array(Id).default([]),
  learningObjectives: z.array(Bilingual).default([]),
  sourceNotes: z.array(z.string().max(500)).default([]),
  /** Building id in the 3D virtual office this course belongs to. */
  location: Id.optional(),
  characters: z.array(Id).default([]),
  scenes: z
    .array(
      z.object({
        id: Id,
        title: Bilingual,
        description: Bilingual,
        imageId: Id.optional(),
        roles: z.array(z.object({ characterId: Id, responsibility: Text(300) })).default([]),
      }),
    )
    .default([]),
  vocabulary: z.array(VocabularyEntry).default([]),
  collocations: z.array(Collocation).default([]),
  sentences: z.array(Sentence).default([]),
  dialogues: z.array(Dialogue).default([]),
  meeting: MeetingMeta.optional(),
  meetingScript: z.array(MeetingLine).default([]),
  interviewQuestions: z.array(InterviewQuestion).default([]),
  followUpQuestions: z.array(z.object({ id: Id, q: Text(400), a: Text(1500) })).default([]),
  shadowingExercises: z.array(ShadowingExercise).default([]),
  commonMistakes: z.array(CommonError).default([]),
  /** Useful sentence patterns for the scenario ("I'm blocked by ___"). */
  patterns: z.array(z.object({ pattern: Text(200), zh: Text(200), example: Text(400) })).default([]),
  listeningTests: z.array(ListeningTest).default([]),
  speakingExercises: z.array(SpeakingExercise).default([]),
  roleplayTasks: z.array(RoleplayTask).default([]),
  selfIntro: SelfIntro.optional(),
  scene3D: Scene3D.optional(),
  imageRequests: z.array(ImageRequest).default([]),
  audioSettings: z
    .object({ rate: z.number().min(0.5).max(2).optional(), pauseMs: z.number().int().min(0).max(10000).optional() })
    .default({}),
  playbackSequence: z
    .array(z.object({ type: z.enum(['sentence', 'dialogue', 'meeting', 'interview', 'node', 'intro']), ref: Id }))
    .default([]),
  reviewSettings: z
    .object({ enabled: z.boolean().default(true), intervals: z.array(z.number().int().min(0)).optional() })
    .default({ enabled: true }),
  relatedCourseIds: z.array(Id).default([]),
  status: z.enum(['complete', 'draft', 'incomplete']).default('complete'),
  createdAt: z.string().default(''),
  updatedAt: z.string().default(''),
})
export type Course = z.infer<typeof Course>
export type CourseInput = z.input<typeof Course>

/* ------------------------------------------------------------------ */
/* Characters & office                                                 */
/* ------------------------------------------------------------------ */

export const Character = z.object({
  id: Id,
  name: Text(60),
  role: Text(80),
  roleZh: Text(80),
  responsibilities: Text(400),
  domains: z.array(Text(60)),
  speakingStyle: Text(300),
  accent: z.enum(['en-US', 'en-GB', 'en-AU', 'en-IN', 'en-CA', 'en-IE']),
  rate: z.number().min(0.5).max(1.5),
  pitch: z.number().min(0).max(2),
  gender: z.enum(['female', 'male', 'neutral']),
  voiceHints: z.array(z.string().max(60)).default([]),
  avatar: z.object({
    skin: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    hair: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    shirt: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    hairStyle: z.enum(['short', 'long', 'bun', 'curly', 'bald']),
    glasses: z.boolean().default(false),
  }),
  imageId: Id.optional(),
})
export type Character = z.infer<typeof Character>

export const OfficeBuilding = z.object({
  id: Id,
  name: Bilingual,
  description: Bilingual,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  position: z.tuple([z.number(), z.number()]),
  size: Vec3,
  floor: z.number().int().min(0).max(5).default(0),
  layer: z.enum(['career', 'engineering', 'operations', 'communication', 'learning']),
  route: z.string().max(200),
  categories: z.array(CourseCategory).default([]),
  tags: z.array(z.string().max(40)).default([]),
  objects: z
    .array(z.object({ id: Id, label: Bilingual, explanation: Bilingual, offset: Vec3, shape: z.enum(['box', 'sphere', 'cylinder']) }))
    .default([]),
})
export const OfficeConfig = z.object({
  schemaVersion: z.string(),
  buildings: z.array(OfficeBuilding).min(1),
  relations: z.array(z.object({ from: Id, to: Id, label: Bilingual })).default([]),
  tour: z.array(Id).default([]),
})
export type OfficeBuilding = z.infer<typeof OfficeBuilding>
export type OfficeConfig = z.infer<typeof OfficeConfig>

/* ------------------------------------------------------------------ */
/* Learner data                                                        */
/* ------------------------------------------------------------------ */

export const MasteryLevel = z.number().int().min(0).max(5)

export const ItemKind = z.enum([
  'word',
  'collocation',
  'sentence',
  'intro-module',
  'interview',
  'dialogue',
  'meeting',
  'technical',
  'speaking-error',
  'listening',
])
export type ItemKind = z.infer<typeof ItemKind>

export const ProgressItem = z.object({
  itemId: z.string().max(200),
  kind: ItemKind,
  courseId: z.string().max(100).optional(),
  mastery: MasteryLevel,
  stage: z.number().int().min(0).max(20),
  dueAt: z.number(),
  lastReviewedAt: z.number().optional(),
  reviews: z.number().int().min(0),
  lapses: z.number().int().min(0),
  correct: z.number().int().min(0),
  attempts: z.number().int().min(0),
  favorite: z.boolean().default(false),
  hidden: z.boolean().default(false),
  mistake: z.boolean().default(false),
  note: z.string().max(2000).optional(),
})
export type ProgressItem = z.infer<typeof ProgressItem>

export const StudyEvent = z.object({
  id: z.string().max(80).optional(),
  at: z.number(),
  type: z.enum([
    'study',
    'listening-answer',
    'speaking',
    'interview-answer',
    'review',
    'playback',
    'translation-assist',
    'difficulty-feedback',
    'course-complete',
  ]),
  refId: z.string().max(200).optional(),
  courseId: z.string().max(100).optional(),
  seconds: z.number().min(0).default(0),
  score: z.number().min(0).max(100).optional(),
  correct: z.boolean().optional(),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
})
export type StudyEvent = z.infer<typeof StudyEvent>

export const UserProfile = z.object({
  schemaVersion: z.string(),
  displayName: z.string().max(80).default(''),
  yearsExperience: z.number().int().min(0).max(60).optional(),
  currentRole: z.string().max(120).default(''),
  targetRoles: z.array(JobRole).default([]),
  skills: z.array(z.string().max(60)).default([]),
  placeholders: z.record(z.string(), z.string().max(600)).default({}),
  resumeText: z.string().max(60000).default(''),
  jobDescriptions: z.array(z.object({ id: z.string(), title: z.string().max(200), text: z.string().max(30000) })).default([]),
  preferredLevel: Difficulty.optional(),
  dailyMinutes: z.number().int().min(10).max(300).default(60),
  planSplit: z.record(z.string(), z.number().int().min(0).max(300)).optional(),
})
export type UserProfile = z.infer<typeof UserProfile>

export const LearningBackup = z.object({
  schemaVersion: z.string(),
  app: z.literal('it-english-immersion-studio'),
  exportedAt: z.string(),
  progress: z.array(ProgressItem),
  events: z.array(StudyEvent),
  profile: UserProfile.optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
  importedCourses: z.array(z.unknown()).optional(),
})
export type LearningBackup = z.infer<typeof LearningBackup>
