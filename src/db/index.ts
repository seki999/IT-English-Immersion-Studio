import Dexie, { type Table } from 'dexie'
import type { Course, ProgressItem, StudyEvent, UserProfile } from '@/types/schema'

export interface RecordingRow {
  id?: number
  refId: string
  courseId?: string
  createdAt: number
  durationMs: number
  mimeType: string
  blob: Blob
  transcript?: string
  referenceText?: string
}

export interface ImportedCourseRow {
  id: string
  version: number
  importedAt: number
  source: string
  course: Course
  history: Array<{ version: number; importedAt: number; course: Course }>
}

export interface KVRow {
  key: string
  value: unknown
}

export interface AnalysisRow {
  id?: number
  refId: string
  createdAt: number
  source: 'local' | 'ai-api' | 'chatgpt-import'
  data: unknown
}

/**
 * Local-first learner database. All personal data stays here unless the user
 * explicitly exports it or enables a SyncProvider.
 */
export class StudioDB extends Dexie {
  progress!: Table<ProgressItem, string>
  events!: Table<StudyEvent & { seq?: number }, number>
  recordings!: Table<RecordingRow, number>
  courses!: Table<ImportedCourseRow, string>
  kv!: Table<KVRow, string>
  analyses!: Table<AnalysisRow, number>

  constructor(name = 'it-english-immersion-studio') {
    super(name)
    this.version(1).stores({
      progress: 'itemId, kind, courseId, dueAt, mastery, favorite, hidden, mistake',
      events: '++seq, at, type, refId, courseId',
      recordings: '++id, refId, courseId, createdAt',
      courses: 'id, importedAt',
      kv: 'key',
      analyses: '++id, refId, createdAt',
    })
  }
}

export const db = new StudioDB()

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return row ? (row.value as T) : fallback
}
export async function kvSet(key: string, value: unknown) {
  await db.kv.put({ key, value: JSON.parse(JSON.stringify(value)) })
}

export const PROFILE_KEY = 'profile'
export type { UserProfile }
