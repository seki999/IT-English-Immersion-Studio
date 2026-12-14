import { defineStore } from 'pinia'
import { computed, markRaw, ref, shallowRef } from 'vue'
import { loadBundledContent } from '@/engines/ContentEngine/bundled'
import { buildRegistry, mergeCourses, type ContentRegistry } from '@/engines/ContentEngine/registry'
import { SearchIndex } from '@/engines/ContentEngine/search'
import { validateCourse, type ValidationReport } from '@/engines/ContentEngine/validate'
import { ImportedContentProvider } from '@/adapters/storage'
import { ManifestImageProvider } from '@/adapters/images'
import { db } from '@/db'
import { ImageManifest, type Course, type ImageManifest as ImageManifestT } from '@/types/schema'

const bundled = loadBundledContent()

export const useContentStore = defineStore('content', () => {
  const imported = shallowRef<Course[]>([])
  const registry = shallowRef<ContentRegistry>(buildRegistry(bundled.courses, bundled.characters))
  const search = markRaw(new SearchIndex(bundled.courses))
  const images = markRaw(new ManifestImageProvider(bundled.imageManifest, bundled.imageRequests, import.meta.env.BASE_URL))
  const imageVersion = ref(0)
  const office = bundled.office
  const problems = bundled.problems
  const ready = ref(false)

  const bundledIds = new Set(bundled.courses.map((c) => c.id))

  function rebuild() {
    const all = mergeCourses(bundled.courses, imported.value)
    registry.value = markRaw(buildRegistry(all, bundled.characters))
    search.rebuild(all)
  }

  async function init() {
    if (ready.value) return
    try {
      imported.value = await new ImportedContentProvider().listCourses()
    } catch {
      imported.value = []
    }
    rebuild()
    ready.value = true
    void refreshImageManifest()
  }

  /** Re-fetch the image manifest so newly generated images appear without a rebuild. */
  async function refreshImageManifest() {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}content/manifests/image-manifest.json`, { cache: 'no-cache' })
      if (!res.ok) return
      const m = ImageManifest.safeParse(await res.json())
      if (m.success) {
        updateImageManifest(m.data)
      }
    } catch {
      /* offline: keep bundled manifest */
    }
  }

  function updateImageManifest(m: ImageManifestT) {
    const reqs = [...bundled.imageRequests, ...registry.value.courses.flatMap((c) => c.imageRequests)]
    images.update(m, reqs)
    imageVersion.value++
  }

  function validate(raw: unknown, allowUpgrade = true): ValidationReport {
    return validateCourse(raw, {
      existingCourseIds: new Set(registry.value.byId.keys()),
      allowUpgrade,
      knownCharacterIds: new Set(registry.value.characters.keys()),
      knownImageIds: new Set(bundled.imageManifest.images.map((i) => i.id)),
    })
  }

  async function importCourses(courses: Course[], source: string) {
    const now = Date.now()
    await db.transaction('rw', db.courses, async () => {
      for (const c of courses) {
        const prev = await db.courses.get(c.id)
        const history = prev ? [...prev.history, { version: prev.version, importedAt: prev.importedAt, course: prev.course }].slice(-10) : []
        await db.courses.put({ id: c.id, version: c.version, importedAt: now, source, course: JSON.parse(JSON.stringify(c)), history })
      }
    })
    imported.value = await new ImportedContentProvider().listCourses()
    rebuild()
  }

  async function deleteImported(id: string) {
    await db.courses.delete(id)
    imported.value = imported.value.filter((c) => c.id !== id)
    rebuild()
  }

  async function rollback(id: string) {
    const row = await db.courses.get(id)
    const last = row?.history.at(-1)
    if (!row || !last) return false
    await db.courses.put({ ...row, course: last.course, version: last.version, importedAt: Date.now(), history: row.history.slice(0, -1) })
    imported.value = await new ImportedContentProvider().listCourses()
    rebuild()
    return true
  }

  const courses = computed(() => registry.value.courses)
  const isBundled = (id: string) => bundledIds.has(id)
  const isImported = (id: string) => imported.value.some((c) => c.id === id)
  const course = (id: string) => registry.value.byId.get(id)
  const character = (id: string | undefined) => (id ? registry.value.characters.get(id) : undefined)
  const imageUrl = (id: string | undefined) => {
    void imageVersion.value
    return id ? images.resolve(id) : null
  }

  return {
    registry,
    courses,
    imported,
    office,
    problems,
    search,
    images,
    imageVersion,
    ready,
    init,
    validate,
    importCourses,
    deleteImported,
    rollback,
    refreshImageManifest,
    updateImageManifest,
    isBundled,
    isImported,
    course,
    character,
    imageUrl,
    bundledImageRequests: bundled.imageRequests,
  }
})
