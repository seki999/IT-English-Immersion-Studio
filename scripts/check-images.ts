/** Check the course queue and installed image assets, then write the coverage report. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Course, ImageManifest, ImageRequest } from '../src/types/schema'
import { CONTENT, ROOT, courseFiles, readJson } from './lib'

const manifest = ImageManifest.parse(readJson(join(CONTENT, 'manifests/image-manifest.json')))
const queue = readJson(join(CONTENT, 'manifests/image-requests.json')) as { requests: unknown }
const requests = ImageRequest.array().parse(queue.requests)
const courses = courseFiles().map((file) => Course.parse(readJson(file)))
const registered = new Map<string, (typeof manifest.images)[number]>()
const hashes = new Map<string, string>()
const paths = new Set<string>()
const valid = new Set<string>()
const problems: string[] = []
const notes: string[] = []
let bytes = 0
let thumbnailBytes = 0
let thumbnails = 0

function webpSize(file: Buffer): [number, number] | undefined {
  if (file.length < 30 || file.toString('ascii', 0, 4) !== 'RIFF' ||
      file.readUInt32LE(4) + 8 !== file.length || file.toString('ascii', 8, 12) !== 'WEBP') return
  const chunk = file.toString('ascii', 12, 16)
  if (chunk === 'VP8X') return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1]
  if (chunk === 'VP8L' && file[20] === 0x2f) {
    const bits = file.readUInt32LE(21)
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]
  }
  if (chunk === 'VP8 ' && file.readUIntLE(23, 3) === 0x2a019d) {
    return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]
  }
}

for (const image of manifest.images) {
  if (registered.has(image.id)) problems.push(`Duplicate manifest ID: ${image.id}`)
  registered.set(image.id, image)
  if (image.status !== 'ready') continue
  const file = join(ROOT, 'public', image.path)
  if (!existsSync(file)) {
    problems.push(`Missing registered file: ${image.path}`)
    continue
  }
  const previousCount = problems.length
  if (paths.has(image.path)) problems.push(`Multiple ready IDs use ${image.path}`)
  paths.add(image.path)
  const data = readFileSync(file)
  const digest = createHash('sha256').update(data).digest('hex')
  const previousImage = hashes.get(digest)
  if (previousImage) problems.push(`Identical files for ${previousImage} and ${image.id}`)
  hashes.set(digest, image.id)
  bytes += data.length
  if (image.path.endsWith('.webp')) {
    const size = webpSize(data)
    if (!size || size[0] !== image.width || size[1] !== image.height) {
      problems.push(`Invalid WebP or manifest dimensions: ${image.path}`)
    }
    const thumbPath = image.path.replace(/\.webp$/, '-thumb.webp')
    const thumbFile = join(ROOT, 'public', thumbPath)
    if (!existsSync(thumbFile)) {
      notes.push(`Thumbnail pending: ${thumbPath}`)
    } else {
      const thumb = readFileSync(thumbFile)
      const thumbnailSize = webpSize(thumb)
      if (thumbnailSize?.[0] !== 320 || thumbnailSize[1] === 0) {
        problems.push(`Invalid 320px WebP thumbnail: ${thumbPath}`)
      } else {
        thumbnails += 1
        thumbnailBytes += thumb.length
      }
    }
  } else {
    notes.push(`Non-WebP dimensions require a separate check: ${image.path}`)
  }
  if (data.length > 300 * 1024) notes.push(`Over 300 KiB: ${image.path}`)
  if (problems.length === previousCount) valid.add(image.id)
}

const queued = new Set<string>()
for (const request of requests) {
  if (queued.has(request.id)) problems.push(`Duplicate request ID: ${request.id}`)
  queued.add(request.id)
  const asset = registered.get(request.id)
  if (asset?.status === 'ready' && asset.path !== request.path) {
    problems.push(`Queue/manifest path mismatch: ${request.id}`)
    valid.delete(request.id)
  } else if (!asset && existsSync(join(ROOT, 'public', request.path))) {
    problems.push(`Unregistered file: ${request.path}`)
  }
}

const owners = new Map<string, Set<string>>()
for (const course of courses) {
  const ids = new Set([
    ...course.imageRequests.map((item) => item.id),
    ...course.sentences.map((item) => item.imageId),
    ...course.scenes.map((item) => item.imageId),
    ...course.vocabulary.map((item) => item.imageId),
    ...course.interviewQuestions.flatMap((item) => item.imageIds),
  ])
  for (const id of ids) {
    if (!id) continue
    if (!queued.has(id) && !registered.has(id)) problems.push(`Unknown image ${id} in ${course.id}`)
    const refs = owners.get(id) ?? new Set<string>()
    refs.add(course.id)
    owners.set(id, refs)
  }
}
const missing = requests.filter((request) => !valid.has(request.id))
const ready = requests.length - missing.length
const covered = new Set([...owners].filter(([id]) => valid.has(id)).flatMap(([, ids]) => [...ids]))
const categories = [...new Set(requests.map((request) => request.category))]
const lines = [
  '# Image coverage report',
  '',
  `| Requested | Ready | Pending | Ready file size | Courses with an image |`,
  '|---:|---:|---:|---:|---:|',
  `| ${requests.length} | ${ready} | ${missing.length} | ${(bytes / 1024).toFixed(1)} KiB | ${covered.size}/${courses.length} |`,
  '',
  `${thumbnails} thumbnails total ${(thumbnailBytes / 1024).toFixed(1)} KiB. Main images and thumbnails total ${((bytes + thumbnailBytes) / 1024).toFixed(1)} KiB.`,
  '',
  '| Category | Ready | Requested |',
  '|---|---:|---:|',
  ...categories.map((category) => {
    const items = requests.filter((request) => request.category === category)
    return `| ${category} | ${items.filter((item) => valid.has(item.id)).length} | ${items.length} |`
  }),
  '',
  '## Pending images',
  '',
  ...(missing.length ? missing.map((request) => `- ${request.id} — ${request.altEn}`) : ['None.']),
  '',
  '## Validation findings',
  '',
  ...(problems.length || notes.length ? [...problems, ...notes].map((item) => `- ${item}`) : ['None.']),
  '',
]
writeFileSync(join(ROOT, 'docs/IMAGE_COVERAGE.md'), lines.join('\n'), 'utf8')
console.log(lines.slice(2, 5).join('\n'))
if (problems.length) {
  console.error(problems.join('\n'))
  process.exitCode = 1
}
