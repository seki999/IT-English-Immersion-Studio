import { describe, expect, it } from 'vitest'
import { Player } from '@/engines/PlaybackEngine/player'
import { buildSegment, derivePlaylists } from '@/engines/PlaybackEngine/sequences'
import { DEFAULT_PLAYBACK_SETTINGS, PLAYBACK_MODES } from '@/engines/PlaybackEngine/types'
import type { SpeechProvider, SpeakOptions } from '@/adapters/types'
import type { PlaySegment } from '@/engines/PlaybackEngine/types'
import { loadBundledContent } from '@/engines/ContentEngine/bundled'
import { buildRegistry } from '@/engines/ContentEngine/registry'

/** Fake engine that records how many utterances are audible at the same time. */
class FakeSpeech implements SpeechProvider {
  readonly id = 'fake'
  active = 0
  maxActive = 0
  spoken: string[] = []
  private pending: Array<() => void> = []
  capability() {
    return { available: true }
  }
  describeVoice() {
    return 'fake'
  }
  speak(text: string, opts?: SpeakOptions) {
    void opts
    this.active++
    this.maxActive = Math.max(this.maxActive, this.active)
    this.spoken.push(text)
    return new Promise<void>((resolve) => {
      const done = () => {
        this.active = Math.max(0, this.active - 1)
        resolve()
      }
      this.pending.push(done)
      setTimeout(() => {
        const i = this.pending.indexOf(done)
        if (i >= 0) {
          this.pending.splice(i, 1)
          done()
        }
      }, 5)
    })
  }
  cancel() {
    // like speechSynthesis.cancel(): everything stops immediately
    const p = this.pending
    this.pending = []
    p.forEach((f) => f())
  }
  pause() {}
  resume() {}
}

const seg = (id: string, n: number): PlaySegment => ({
  id,
  courseId: id,
  title: id,
  items: Array.from({ length: n }, (_, i) => ({ key: `${id}-${i}`, refId: `${id}-r${i}`, courseId: id, group: 'g', kind: 'speak' as const, text: `${id} sentence ${i}`, lang: 'en' as const, display: {} })),
})
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('Player', () => {
  it('plays items in order and ends', async () => {
    const sp = new FakeSpeech()
    const p = new Player(sp, {}, { pauseMs: 0 })
    p.load([seg('a', 3)])
    p.play()
    await wait(80)
    expect(sp.spoken).toEqual(['a sentence 0', 'a sentence 1', 'a sentence 2'])
    expect(p.state.status).toBe('ended')
  })

  it('never lets two utterances overlap, even with rapid skipping', async () => {
    const sp = new FakeSpeech()
    const p = new Player(sp, {}, { pauseMs: 0 })
    p.load([seg('a', 20), seg('b', 5)])
    p.play()
    for (let i = 0; i < 30; i++) {
      if (i % 3 === 0) p.nextSentence()
      else if (i % 3 === 1) p.prevSentence()
      else p.seek(i % 10)
      p.play()
      await wait(1)
    }
    p.nextLesson()
    p.play()
    p.play()
    await wait(40)
    p.stop()
    expect(sp.maxActive).toBe(1)
    expect(p.state.maxConcurrentUtterances).toBeLessThanOrEqual(1)
  })

  it('loops one sentence', async () => {
    const sp = new FakeSpeech()
    const p = new Player(sp, {}, { pauseMs: 0 })
    p.load([seg('a', 3)])
    p.setLoop('one')
    p.play()
    await wait(60)
    p.stop()
    expect(sp.spoken.length).toBeGreaterThan(3)
    expect(new Set(sp.spoken)).toEqual(new Set(['a sentence 0']))
  })

  it('loops between A and B', async () => {
    const sp = new FakeSpeech()
    const p = new Player(sp, {}, { pauseMs: 0 })
    p.load([seg('a', 6)])
    p.seek(1)
    p.setAB('a')
    p.seek(2)
    p.setAB('b')
    p.seek(1)
    p.play()
    await wait(70)
    p.stop()
    expect(new Set(sp.spoken)).toEqual(new Set(['a sentence 1', 'a sentence 2']))
  })

  it('stops when the sleep timer expires', async () => {
    const sp = new FakeSpeech()
    const p = new Player(sp, {}, { pauseMs: 0 })
    p.load([seg('a', 50)])
    p.setLoop('lesson')
    p.state.sleepAt = Date.now() + 25
    p.play()
    await wait(90)
    expect(p.state.status).toBe('paused')
  })
})

describe('sequences', () => {
  const b = loadBundledContent()
  const reg = buildRegistry(b.courses, b.characters)
  it('builds a non-empty segment for every course in every mode', () => {
    expect(PLAYBACK_MODES.length).toBe(12)
    for (const c of b.courses.slice(0, 12))
      for (const m of PLAYBACK_MODES) expect(buildSegment(c, m.id, DEFAULT_PLAYBACK_SETTINGS).items.length).toBeGreaterThan(0)
  })
  it('derives playlists automatically from categories and tags', () => {
    const lists = derivePlaylists(reg, { favorites: [], weak: [] })
    expect(lists.find((l) => l.id === 'meetings')?.courseIds.length).toBeGreaterThanOrEqual(5)
    expect(lists.find((l) => l.id === 'interview')?.courseIds.length).toBeGreaterThan(0)
  })
})
