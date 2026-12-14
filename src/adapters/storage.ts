import { db } from '@/db'
import { Course, type Course as CourseT, type ProgressItem, type StudyEvent } from '@/types/schema'
import type { ContentProvider, StorageProvider } from './types'

export class IndexedDBStorageProvider implements StorageProvider {
  readonly id = 'indexeddb'
  getProgress(itemId: string) {
    return db.progress.get(itemId)
  }
  async putProgress(item: ProgressItem) {
    await db.progress.put(item)
  }
  listProgress() {
    return db.progress.toArray()
  }
  async addEvent(e: StudyEvent) {
    await db.events.add({ ...e })
  }
  listEvents(since = 0) {
    return db.events.where('at').aboveOrEqual(since).toArray()
  }
}

/** Courses the learner imported (ChatGPT JSON, ZIP packs). Re-validated on every load. */
export class ImportedContentProvider implements ContentProvider {
  readonly id = 'imported'
  async listCourses(): Promise<CourseT[]> {
    const rows = await db.courses.toArray()
    const out: CourseT[] = []
    for (const r of rows) {
      const p = Course.safeParse(r.course)
      if (p.success) out.push(p.data)
    }
    return out
  }
}
