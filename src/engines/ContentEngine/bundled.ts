import {
  Character,
  Course,
  ImageManifest,
  OfficeConfig,
  type Character as CharacterT,
  type Course as CourseT,
  type ImageManifest as ImageManifestT,
  type ImageRequest,
  type OfficeConfig as OfficeConfigT,
} from '@/types/schema'

/**
 * Every JSON file under /content is discovered automatically at build time.
 * Adding a new course = dropping a JSON file into the right folder. No code changes.
 */
const files = import.meta.glob<unknown>('/content/**/*.json', { eager: true, import: 'default' })

const SPECIAL = ['/content/manifests/', '/content/characters/', '/content/office/']

export interface BundledContent {
  courses: CourseT[]
  characters: CharacterT[]
  office: OfficeConfigT
  imageManifest: ImageManifestT
  imageRequests: ImageRequest[]
  problems: Array<{ file: string; message: string }>
}

export function loadBundledContent(): BundledContent {
  const courses: CourseT[] = []
  const problems: BundledContent['problems'] = []
  let characters: CharacterT[] = []
  let office: OfficeConfigT | undefined
  let imageManifest: ImageManifestT = { schemaVersion: '1.0.0', updatedAt: '', images: [] }
  let imageRequests: ImageRequest[] = []

  for (const [file, data] of Object.entries(files)) {
    try {
      if (file.startsWith('/content/characters/')) {
        characters = characters.concat(Character.array().parse((data as { characters: unknown }).characters))
      } else if (file.startsWith('/content/office/')) {
        office = OfficeConfig.parse(data)
      } else if (file.endsWith('image-manifest.json')) {
        imageManifest = ImageManifest.parse(data)
      } else if (file.endsWith('image-requests.json')) {
        imageRequests = (data as { requests: ImageRequest[] }).requests ?? []
      } else if (!SPECIAL.some((p) => file.startsWith(p))) {
        courses.push(Course.parse(data))
      }
    } catch (e) {
      problems.push({ file, message: e instanceof Error ? e.message.slice(0, 400) : String(e) })
    }
  }
  if (!office) throw new Error('content/office/office.json is missing')
  return { courses, characters, office, imageManifest, imageRequests, problems }
}
