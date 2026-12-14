import type { ImageManifest, ImageRequest } from '@/types/schema'
import type { ImageProvider } from './types'

/**
 * Resolves stable image ids through content/manifests/image-manifest.json
 * (maintained by Codex). Unknown/missing ids resolve to null so the UI can show
 * a deliberate placeholder instead of a broken image.
 */
export class ManifestImageProvider implements ImageProvider {
  readonly id = 'manifest'
  private ready = new Map<string, ImageManifest['images'][number]>()
  private requests = new Map<string, ImageRequest>()

  constructor(
    manifest: ImageManifest,
    requests: ImageRequest[],
    private baseUrl: string,
  ) {
    this.update(manifest, requests)
  }

  update(manifest: ImageManifest, requests: ImageRequest[]) {
    this.ready.clear()
    for (const img of manifest.images) if (img.status === 'ready') this.ready.set(img.id, img)
    this.requests = new Map(requests.map((r) => [r.id, r]))
  }

  resolve(imageId: string): string | null {
    const img = this.ready.get(imageId)
    return img ? `${this.baseUrl}${img.path}` : null
  }

  alt(imageId: string, lang: 'en' | 'zh'): string {
    const img = this.ready.get(imageId) ?? this.requests.get(imageId)
    if (!img) return imageId
    return lang === 'en' ? img.altEn : img.altZh
  }

  request(imageId: string) {
    return this.requests.get(imageId)
  }

  coverage() {
    const total = this.requests.size
    const done = [...this.requests.keys()].filter((id) => this.ready.has(id)).length
    return { total, ready: done, missing: total - done }
  }
}
