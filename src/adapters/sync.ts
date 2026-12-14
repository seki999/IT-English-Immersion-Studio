import type { ProgressItem } from '@/types/schema'
import type { Capability, SyncProvider } from './types'

export class LocalOnlySync implements SyncProvider {
  readonly id = 'local-only'
  readonly label = 'Local only (default)'
  capability(): Capability {
    return { available: true, reason: 'Data stays in this browser. Use JSON backup to move between devices.' }
  }
  async push() {
    return { pushed: 0 }
  }
  async pull() {
    return []
  }
}

export interface UcbConfig {
  apiBaseUrl: string // e.g. https://api.example.workers.dev/api/v1
  appId: string
}

/**
 * Adapter for seki999/UniversalCloudBackend (checked against its source:
 * POST /apps/:appId/progress/batch, GET /apps/:appId/progress; cookie session +
 * X-UCB-CSRF header after the backend's own two-step login).
 * The backend has no public production URL yet, so this stays disabled until the
 * learner enters one. Failures never affect local learning.
 */
export class UcbSyncProvider implements SyncProvider {
  readonly id = 'ucb'
  readonly label = 'UniversalCloudBackend'
  constructor(private cfg: UcbConfig) {}

  capability(): Capability {
    if (!this.cfg.apiBaseUrl || !this.cfg.appId) return { available: false, reason: 'Enter the API base URL and appId first.' }
    if (!/^https:\/\//.test(this.cfg.apiBaseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(this.cfg.apiBaseUrl))
      return { available: false, reason: 'HTTPS is required.' }
    return { available: true }
  }

  private csrf() {
    return document.cookie.match(/(?:^|; )ucb_csrf=([^;]+)/)?.[1] ?? ''
  }

  static toAction(p: ProgressItem) {
    return {
      itemId: `iteis:${p.kind}:${p.itemId}`.slice(0, 180),
      itemType: 'KNOWLEDGE',
      collectionId: 'learning',
      status: p.mastery >= 5 ? 'MASTERED' : p.reviews > 0 ? 'REVIEW' : p.attempts > 0 ? 'LEARNING' : 'NEW',
      hidden: p.hidden,
      favorite: p.favorite,
      progress: Math.round((p.mastery / 5) * 100),
      masteryLevel: p.mastery,
      correctRate: p.attempts ? Math.round((p.correct / p.attempts) * 100) : null,
      note: JSON.stringify({ stage: p.stage, dueAt: p.dueAt, lapses: p.lapses, courseId: p.courseId }),
      scope: 'LOCAL',
    }
  }

  async push(items: ProgressItem[]) {
    let pushed = 0
    for (let i = 0; i < items.length; i += 100) {
      const batch = items.slice(i, i + 100).map(UcbSyncProvider.toAction)
      const res = await fetch(`${this.cfg.apiBaseUrl}/apps/${encodeURIComponent(this.cfg.appId)}/progress/batch`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-UCB-CSRF': this.csrf(), 'X-UCB-App-Id': this.cfg.appId },
        body: JSON.stringify({ operations: batch }),
      })
      if (!res.ok) throw new Error(`sync push failed: ${res.status}`)
      pushed += batch.length
    }
    return { pushed }
  }

  async pull(): Promise<ProgressItem[]> {
    const res = await fetch(`${this.cfg.apiBaseUrl}/apps/${encodeURIComponent(this.cfg.appId)}/progress?limit=100`, {
      credentials: 'include',
      headers: { 'X-UCB-App-Id': this.cfg.appId },
    })
    if (!res.ok) throw new Error(`sync pull failed: ${res.status}`)
    const body = (await res.json()) as { data?: { items?: Array<{ itemId: string; masteryLevel?: number; favorite?: boolean; hidden?: boolean; note?: string }> } }
    const out: ProgressItem[] = []
    for (const r of body.data?.items ?? []) {
      const m = r.itemId.match(/^iteis:([a-z-]+):(.+)$/)
      if (!m) continue
      let extra: { stage?: number; dueAt?: number; lapses?: number; courseId?: string } = {}
      try {
        extra = JSON.parse(r.note ?? '{}')
      } catch {
        /* ignore */
      }
      out.push({
        itemId: m[2],
        kind: m[1] as ProgressItem['kind'],
        courseId: extra.courseId,
        mastery: r.masteryLevel ?? 0,
        stage: extra.stage ?? 0,
        dueAt: extra.dueAt ?? Date.now(),
        reviews: 0,
        lapses: extra.lapses ?? 0,
        correct: 0,
        attempts: 0,
        favorite: !!r.favorite,
        hidden: !!r.hidden,
        mistake: false,
      })
    }
    return out
  }
}
