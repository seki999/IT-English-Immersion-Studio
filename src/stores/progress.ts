import { defineStore } from 'pinia'
import { computed, ref, shallowRef, triggerRef } from 'vue'
import { db } from '@/db'
import { applyEvidence, grade as gradeItem, newProgress, lowerMastery, type Evidence, type Grade } from '@/engines/ReviewEngine'
import { LearningBackup, SCHEMA_VERSION, type ItemKind, type ProgressItem, type StudyEvent } from '@/types/schema'

export const useProgressStore = defineStore('progress', () => {
  const items = shallowRef(new Map<string, ProgressItem>())
  const events = ref<StudyEvent[]>([])
  const ready = ref(false)
  const sessionStart = Date.now()

  async function init() {
    if (ready.value) return
    const all = await db.progress.toArray()
    items.value = new Map(all.map((p) => [p.itemId, p]))
    events.value = await db.events.orderBy('at').toArray()
    ready.value = true
  }

  function get(itemId: string) {
    return items.value.get(itemId)
  }

  async function save(p: ProgressItem) {
    items.value.set(p.itemId, p)
    triggerRef(items)
    await db.progress.put({ ...p })
  }

  function ensure(itemId: string, kind: ItemKind, courseId?: string) {
    return items.value.get(itemId) ?? newProgress(itemId, kind, courseId)
  }

  async function evidence(itemId: string, kind: ItemKind, ev: Evidence, courseId?: string) {
    const p = applyEvidence(ensure(itemId, kind, courseId), ev)
    p.attempts = Math.max(p.attempts, 1)
    await save(p)
  }

  async function grade(itemId: string, kind: ItemKind, g: Grade, courseId?: string) {
    let p = gradeItem(ensure(itemId, kind, courseId), g)
    if (g === 'again') p = lowerMastery(p)
    await save(p)
  }

  async function toggle(itemId: string, kind: ItemKind, field: 'favorite' | 'hidden' | 'mistake', courseId?: string, value?: boolean) {
    const p = { ...ensure(itemId, kind, courseId) }
    p[field] = value ?? !p[field]
    await save(p)
  }

  async function setMany(ids: string[], field: 'hidden' | 'favorite' | 'mistake', value: boolean) {
    const updated = ids.map((id) => items.value.get(id)).filter((p): p is ProgressItem => !!p).map((p) => ({ ...p, [field]: value }))
    for (const p of updated) items.value.set(p.itemId, p)
    triggerRef(items)
    await db.progress.bulkPut(updated)
  }

  async function log(e: Omit<StudyEvent, 'at' | 'seconds'> & { at?: number; seconds?: number }) {
    const ev: StudyEvent = { at: Date.now(), seconds: 0, ...e }
    events.value.push(ev)
    await db.events.add({ ...ev, meta: ev.meta ? { ...ev.meta } : undefined })
  }

  const list = computed(() => [...items.value.values()])
  const favorites = computed(() => list.value.filter((p) => p.favorite))
  const hidden = computed(() => list.value.filter((p) => p.hidden))
  const mistakes = computed(() => list.value.filter((p) => p.mistake && !p.hidden))
  const due = computed(() => {
    const now = Date.now()
    return list.value.filter((p) => !p.hidden && p.attempts > 0 && p.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt)
  })

  async function exportBackup(extra: Partial<LearningBackup> = {}): Promise<LearningBackup> {
    return {
      schemaVersion: SCHEMA_VERSION,
      app: 'it-english-immersion-studio',
      exportedAt: new Date().toISOString(),
      progress: list.value,
      events: events.value.map((e) => ({ ...e })),
      ...extra,
    }
  }

  /** Merge a backup: never overwrite newer local records with older ones. */
  async function importBackup(raw: unknown, mode: 'merge' | 'replace' = 'merge') {
    const data = LearningBackup.parse(raw)
    if (mode === 'replace') {
      await db.progress.clear()
      await db.events.clear()
      items.value = new Map()
      events.value = []
    }
    for (const p of data.progress) {
      const cur = items.value.get(p.itemId)
      if (!cur || (p.lastReviewedAt ?? 0) >= (cur.lastReviewedAt ?? 0)) items.value.set(p.itemId, p)
    }
    triggerRef(items)
    await db.progress.bulkPut([...items.value.values()])
    const seen = new Set(events.value.map((e) => `${e.at}:${e.type}:${e.refId}`))
    const fresh = data.events.filter((e) => !seen.has(`${e.at}:${e.type}:${e.refId}`))
    await db.events.bulkAdd(fresh.map((e) => ({ ...e })))
    events.value.push(...fresh)
    events.value.sort((a, b) => a.at - b.at)
    return { progress: data.progress.length, events: fresh.length, profile: data.profile, settings: data.settings }
  }

  return { items, events, ready, sessionStart, init, get, save, evidence, grade, toggle, setMany, log, list, favorites, hidden, mistakes, due, exportBackup, importBackup }
})
