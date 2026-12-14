/**
 * Image coverage report: which requested images exist on disk, which are
 * registered in the manifest, and which manifest entries point to missing files.
 * Run: npm run images:check   (exit code 1 only for broken manifest entries)
 */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ImageManifest } from '../src/types/schema'
import { CONTENT, ROOT, readJson } from './lib'

const manifest = ImageManifest.parse(readJson(join(CONTENT, 'manifests/image-manifest.json')))
const requests = (readJson(join(CONTENT, 'manifests/image-requests.json')) as { requests: Array<{ id: string; path: string; category: string }> }).requests
const pub = (p: string) => join(ROOT, 'public', p)

const registered = new Map(manifest.images.map((i) => [i.id, i]))
const broken = manifest.images.filter((i) => i.status === 'ready' && !existsSync(pub(i.path)))
const onDiskNotRegistered = requests.filter((r) => existsSync(pub(r.path)) && !registered.has(r.id))
const missing = requests.filter((r) => !existsSync(pub(r.path)))
const ready = requests.length - missing.length

const lines = [
  '# Image coverage report',
  '',
  `Generated: ${new Date().toISOString()}`,
  '',
  `| | count |`,
  `|---|---|`,
  `| Requested | ${requests.length} |`,
  `| Present on disk | ${ready} |`,
  `| Missing (placeholder shown in app) | ${missing.length} |`,
  `| On disk but not in manifest | ${onDiskNotRegistered.length} |`,
  `| Manifest entries with missing file | ${broken.length} |`,
  '',
  '## Missing by category',
  '',
  ...Object.entries(missing.reduce<Record<string, number>>((m, r) => ((m[r.category] = (m[r.category] ?? 0) + 1), m), {})).map(([k, v]) => `- ${k}: ${v}`),
  '',
]
if (onDiskNotRegistered.length) lines.push('## Register these in image-manifest.json', '', ...onDiskNotRegistered.map((r) => `- ${r.id} → ${r.path}`), '')
if (broken.length) lines.push('## Broken manifest entries', '', ...broken.map((i) => `- ${i.id} → ${i.path}`), '')
writeFileSync(join(ROOT, 'docs/IMAGE_COVERAGE.md'), lines.join('\n'))
console.log(lines.slice(4, 11).join('\n'))
if (broken.length) process.exit(1)
