import { reactive } from 'vue'
import type { SpeakOptions, SpeechProvider } from '@/adapters/types'
import type { LoopMode, PlayItem, PlaySegment, PlaybackSettings } from './types'
import { DEFAULT_PLAYBACK_SETTINGS } from './types'

export interface PlayerState {
  segments: PlaySegment[]
  seg: number
  idx: number
  status: 'idle' | 'playing' | 'paused' | 'waiting' | 'ended'
  loop: LoopMode
  shuffle: boolean
  ab: { a: number | null; b: number | null }
  sleepAt: number | null
  sessionEndAt: number | null
  waitRemainingMs: number
  level: number
  settings: PlaybackSettings
  /** how many speak() calls are currently in flight; must never exceed 1 */
  activeUtterances: number
  maxConcurrentUtterances: number
  playedItems: number
  startedAt: number | null
  log: string[]
}

export interface PlayerHooks {
  voiceFor?: (speakerId: string | undefined, lang: 'en' | 'zh') => Partial<SpeakOptions>
  resolveAudio?: (item: PlayItem) => string | null
  playAudio?: (url: string, rate: number) => Promise<void>
  stopAudio?: () => void
  onItem?: (item: PlayItem, seg: PlaySegment) => void
  onSegmentEnd?: (seg: PlaySegment) => void
}

/**
 * Sequential playback state machine. A monotonically increasing `token`
 * guarantees that only one run-loop is alive: every stop/seek/pause bumps
 * the token and cancels speech, so audio can never overlap.
 */
export class Player {
  readonly state: PlayerState
  private token = 0
  private hooks: PlayerHooks

  constructor(
    private speech: SpeechProvider,
    hooks: PlayerHooks = {},
    settings: Partial<PlaybackSettings> = {},
  ) {
    this.hooks = hooks
    this.state = reactive<PlayerState>({
      segments: [],
      seg: 0,
      idx: 0,
      status: 'idle',
      loop: 'off',
      shuffle: false,
      ab: { a: null, b: null },
      sleepAt: null,
      sessionEndAt: null,
      waitRemainingMs: 0,
      level: 0,
      settings: { ...DEFAULT_PLAYBACK_SETTINGS, ...settings },
      activeUtterances: 0,
      maxConcurrentUtterances: 0,
      playedItems: 0,
      startedAt: null,
      log: [],
    }) as PlayerState
  }

  setSpeech(p: SpeechProvider) {
    this.stop()
    this.speech = p
  }

  setHooks(h: PlayerHooks) {
    this.hooks = { ...this.hooks, ...h }
  }

  get segment(): PlaySegment | undefined {
    return this.state.segments[this.state.seg]
  }
  get item(): PlayItem | undefined {
    return this.segment?.items[this.state.idx]
  }

  load(segments: PlaySegment[], startSeg = 0, startIdx = 0) {
    this.stop()
    this.state.segments = segments.filter((s) => s.items.length)
    this.state.seg = Math.min(startSeg, Math.max(0, this.state.segments.length - 1))
    this.state.idx = startIdx
    this.state.ab = { a: null, b: null }
    this.state.status = 'idle'
    this.state.playedItems = 0
  }

  /* ---------------- transport ---------------- */

  play() {
    if (!this.item) return
    const token = ++this.token
    this.speech.cancel()
    this.hooks.stopAudio?.()
    // cancel() stops the engine immediately, so nothing from older tokens is audible any more
    this.state.activeUtterances = 0
    this.state.status = 'playing'
    this.state.startedAt ??= Date.now()
    void this.run(token)
  }

  pause() {
    this.token++
    this.speech.cancel()
    this.hooks.stopAudio?.()
    // cancel() stops the engine immediately, so nothing from older tokens is audible any more
    this.state.activeUtterances = 0
    if (this.state.status !== 'idle') this.state.status = 'paused'
    this.state.level = 0
  }

  toggle() {
    if (this.state.status === 'playing' || this.state.status === 'waiting') this.pause()
    else this.play()
  }

  stop() {
    this.token++
    this.speech.cancel()
    this.hooks.stopAudio?.()
    // cancel() stops the engine immediately, so nothing from older tokens is audible any more
    this.state.activeUtterances = 0
    this.state.status = 'idle'
    this.state.level = 0
    this.state.waitRemainingMs = 0
  }

  private restartIfPlaying(fn: () => void) {
    const wasPlaying = this.state.status === 'playing' || this.state.status === 'waiting'
    this.token++
    this.speech.cancel()
    this.hooks.stopAudio?.()
    // cancel() stops the engine immediately, so nothing from older tokens is audible any more
    this.state.activeUtterances = 0
    fn()
    if (wasPlaying) this.play()
  }

  /** Jump to the start of the next / previous spoken sentence (refId boundary). */
  nextSentence() {
    this.restartIfPlaying(() => {
      const items = this.segment?.items ?? []
      const cur = items[this.state.idx]?.refId
      let i = this.state.idx
      while (i < items.length && items[i].refId === cur) i++
      if (i >= items.length) this.advanceSegment(1)
      else this.state.idx = i
    })
  }

  prevSentence() {
    this.restartIfPlaying(() => {
      const items = this.segment?.items ?? []
      // start of the current sentence
      let i = this.state.idx
      const cur = items[i]?.refId
      while (i > 0 && items[i - 1].refId === cur) i--
      if (i === 0) {
        if (this.state.seg > 0) {
          this.state.seg--
          this.state.idx = 0
        } else this.state.idx = 0
        return
      }
      // start of the previous sentence
      let j = i - 1
      const prev = items[j].refId
      while (j > 0 && items[j - 1].refId === prev) j--
      this.state.idx = j
    })
  }

  nextLesson() {
    this.restartIfPlaying(() => this.advanceSegment(1))
  }
  prevLesson() {
    this.restartIfPlaying(() => {
      this.state.seg = Math.max(0, this.state.seg - 1)
      this.state.idx = 0
    })
  }

  seek(idx: number) {
    this.restartIfPlaying(() => {
      this.state.idx = Math.max(0, Math.min(idx, (this.segment?.items.length ?? 1) - 1))
    })
  }

  /** fast-forward / rewind by n sentences */
  skipSentences(n: number) {
    for (let i = 0; i < Math.abs(n); i++) {
      if (n > 0) this.nextSentence()
      else this.prevSentence()
    }
  }

  jumpToSegment(seg: number) {
    this.restartIfPlaying(() => {
      this.state.seg = Math.max(0, Math.min(seg, this.state.segments.length - 1))
      this.state.idx = 0
    })
  }

  setLoop(mode: LoopMode) {
    this.state.loop = mode
  }
  setAB(point: 'a' | 'b' | 'clear') {
    if (point === 'clear') this.state.ab = { a: null, b: null }
    else this.state.ab[point] = this.state.idx
    const { a, b } = this.state.ab
    if (a !== null && b !== null && b < a) this.state.ab = { a: b, b: a }
  }
  setSleepTimer(minutes: number | null) {
    this.state.sleepAt = minutes ? Date.now() + minutes * 60000 : null
  }
  setSessionLength(minutes: number | null) {
    this.state.sessionEndAt = minutes ? Date.now() + minutes * 60000 : null
  }

  /* ---------------- run loop ---------------- */

  private advanceSegment(dir: 1 | -1) {
    const n = this.state.segments.length
    if (this.state.shuffle && n > 1) {
      let next = this.state.seg
      while (next === this.state.seg) next = Math.floor(Math.random() * n)
      this.state.seg = next
    } else this.state.seg = this.state.seg + dir
    this.state.idx = 0
    if (this.state.seg >= n) {
      if (this.state.loop === 'all') this.state.seg = 0
      else {
        this.state.seg = n - 1
        this.state.idx = Math.max(0, (this.segment?.items.length ?? 1) - 1)
        return false
      }
    }
    if (this.state.seg < 0) this.state.seg = 0
    return true
  }

  /** compute next position after the current item finished; returns false when playback should end */
  private nextPosition(): boolean {
    const items = this.segment!.items
    const cur = items[this.state.idx]
    const { a, b } = this.state.ab
    if (a !== null && b !== null && this.state.idx >= b) {
      this.state.idx = a
      return true
    }
    const nextIdx = this.state.idx + 1
    const leavingSentence = nextIdx >= items.length || items[nextIdx].refId !== cur.refId
    const leavingGroup = nextIdx >= items.length || items[nextIdx].group !== cur.group
    if (this.state.loop === 'one' && leavingSentence) {
      let i = this.state.idx
      while (i > 0 && items[i - 1].refId === cur.refId) i--
      this.state.idx = i
      return true
    }
    if (this.state.loop === 'group' && leavingGroup) {
      let i = this.state.idx
      while (i > 0 && items[i - 1].group === cur.group) i--
      this.state.idx = i
      return true
    }
    if (nextIdx < items.length) {
      this.state.idx = nextIdx
      return true
    }
    this.hooks.onSegmentEnd?.(this.segment!)
    if (this.state.loop === 'lesson') {
      this.state.idx = 0
      return true
    }
    return this.advanceSegment(1)
  }

  private async sleep(ms: number, token: number, countdown = false) {
    const end = Date.now() + ms
    while (Date.now() < end) {
      if (token !== this.token) return
      if (countdown) this.state.waitRemainingMs = end - Date.now()
      await new Promise((r) => setTimeout(r, Math.min(100, end - Date.now())))
    }
    this.state.waitRemainingMs = 0
  }

  private async execute(item: PlayItem, token: number) {
    const s = this.state.settings
    if (item.kind === 'pause') return this.sleep(item.ms ?? s.pauseMs, token)
    if (item.kind === 'wait') {
      this.state.status = 'waiting'
      await this.sleep(item.ms ?? 3000, token, true)
      if (token === this.token) this.state.status = 'playing'
      return
    }
    if (!item.text) return
    const lang = item.lang ?? 'en'
    const rate = lang === 'en' ? s.enRate : s.zhRate
    this.state.activeUtterances++
    this.state.maxConcurrentUtterances = Math.max(this.state.maxConcurrentUtterances, this.state.activeUtterances)
    try {
      const url = this.hooks.resolveAudio?.(item)
      if (url && this.hooks.playAudio) await this.hooks.playAudio(url, rate)
      else
        await this.speech.speak(item.text, {
          lang,
          rate,
          ...this.hooks.voiceFor?.(item.speakerId, lang),
          onLevel: (l) => {
            if (token === this.token) this.state.level = l
          },
        })
    } catch (e) {
      this.state.log.push(`speech error: ${(e as Error).message}`)
      await this.sleep(1200, token)
    } finally {
      if (token === this.token) {
        this.state.activeUtterances = Math.max(0, this.state.activeUtterances - 1)
        this.state.level = 0
      }
    }
  }

  private async run(token: number) {
    while (token === this.token) {
      const seg = this.segment
      const item = this.item
      if (!seg || !item) break
      this.hooks.onItem?.(item, seg)
      await this.execute(item, token)
      if (token !== this.token) return
      this.state.playedItems++
      const now = Date.now()
      if ((this.state.sleepAt && now >= this.state.sleepAt) || (this.state.sessionEndAt && now >= this.state.sessionEndAt)) {
        this.state.sleepAt = null
        this.state.sessionEndAt = null
        this.state.status = 'paused'
        this.token++
        return
      }
      if (!this.nextPosition()) {
        this.state.status = 'ended'
        this.token++
        return
      }
    }
  }
}
