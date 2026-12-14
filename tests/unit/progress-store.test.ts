import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useProgressStore } from '@/stores/progress'
import { db } from '@/db'

describe('progress store (IndexedDB)', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.progress.clear()
    await db.events.clear()
  })

  it('persists evidence and events', async () => {
    const s = useProgressStore()
    await s.init()
    await s.evidence('w-deploy', 'word', 'recalled', 'vocab')
    await s.log({ type: 'study', refId: 'w-deploy', seconds: 30 })
    expect(s.get('w-deploy')?.mastery).toBe(3)
    expect(await db.progress.count()).toBe(1)
    expect(await db.events.count()).toBe(1)
  })

  it('merging a backup never overwrites newer local records', async () => {
    const s = useProgressStore()
    await s.init()
    await s.grade('s1', 'sentence', 'good')
    const local = s.get('s1')!
    const older = { ...local, mastery: 1, lastReviewedAt: (local.lastReviewedAt ?? 0) - 10_000 }
    const backup = { schemaVersion: '1.0.0', app: 'it-english-immersion-studio', exportedAt: '', progress: [older], events: [{ at: 1, type: 'study', seconds: 5 }] }
    const r = await s.importBackup(backup, 'merge')
    expect(r.events).toBe(1)
    expect(s.get('s1')?.lastReviewedAt).toBe(local.lastReviewedAt)
    // importing the same backup twice does not duplicate events
    const r2 = await s.importBackup(backup, 'merge')
    expect(r2.events).toBe(0)
  })

  it('rejects a backup from another app', async () => {
    const s = useProgressStore()
    await s.init()
    await expect(s.importBackup({ app: 'other', progress: [], events: [] })).rejects.toThrow()
  })
})
