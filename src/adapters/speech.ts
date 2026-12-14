import type { Capability, SpeakOptions, SpeechProvider } from './types'
import { countWords } from '@/engines/ContentEngine/registry'

const FEMALE_HINTS = ['female', 'woman', 'samantha', 'zira', 'aria', 'jenny', 'sonia', 'libby', 'natasha', 'karen', 'moira', 'tessa', 'serena', 'susan', 'hazel', 'google uk english female', 'xiaoxiao', 'heera', 'neerja', 'clara']
const MALE_HINTS = ['male', 'man', 'daniel', 'david', 'mark', 'guy', 'ryan', 'thomas', 'george', 'alex', 'fred', 'william', 'prabhat', 'liam', 'christopher', 'eric', 'google uk english male', 'yunxi']

/** Split long text — Chrome silently stops utterances longer than ~15 s. */
export function splitForSpeech(text: string, max = 220): string[] {
  const parts = text.match(/[^.!?。！？;；]+[.!?。！？;；]*\s*/g) ?? [text]
  const out: string[] = []
  let cur = ''
  for (const p of parts) {
    if ((cur + p).length > max && cur) {
      out.push(cur.trim())
      cur = ''
    }
    if (p.length > max) {
      // split on commas as last resort
      for (const q of p.split(/(?<=,)\s*/)) {
        if ((cur + q).length > max && cur) {
          out.push(cur.trim())
          cur = ''
        }
        cur += q + ' '
      }
    } else cur += p
  }
  if (cur.trim()) out.push(cur.trim())
  return out.filter(Boolean)
}

export function pickVoice(voices: SpeechSynthesisVoice[], opts: SpeakOptions): SpeechSynthesisVoice | undefined {
  const lang = opts.lang === 'zh' ? 'zh' : 'en'
  const pool = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lang))
  if (!pool.length) return undefined
  const accent = (opts.lang === 'zh' ? 'zh-CN' : opts.accent ?? 'en-US').toLowerCase()
  const score = (v: SpeechSynthesisVoice) => {
    const name = v.name.toLowerCase()
    const vlang = v.lang.toLowerCase().replace('_', '-')
    let s = 0
    if (vlang === accent) s += 50
    else if (opts.lang === 'en' && vlang === 'en-us') s += 10
    if (opts.voiceHints?.some((h) => name.includes(h.toLowerCase()))) s += 40
    if (opts.gender === 'female' && FEMALE_HINTS.some((h) => name.includes(h))) s += 20
    if (opts.gender === 'male' && MALE_HINTS.some((h) => name.includes(h))) s += 20
    if (opts.gender === 'female' && MALE_HINTS.some((h) => name.includes(h))) s -= 15
    if (opts.gender === 'male' && FEMALE_HINTS.some((h) => name.includes(h))) s -= 15
    if (/natural|neural|online|premium|enhanced/.test(name)) s += 8
    if (v.localService) s += 2
    return s
  }
  return [...pool].sort((a, b) => score(b) - score(a))[0]
}

/**
 * Browser SpeechSynthesis provider with a strict "one utterance at a time"
 * guarantee: every speak() cancels whatever was playing before.
 */
export class WebSpeechProvider implements SpeechProvider {
  readonly id = 'web-speech'
  private voices: SpeechSynthesisVoice[] = []
  private generation = 0
  private levelTimer: number | undefined

  constructor() {
    if (this.supported) {
      const load = () => (this.voices = window.speechSynthesis.getVoices())
      load()
      window.speechSynthesis.addEventListener?.('voiceschanged', load)
    }
  }

  get supported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  }

  capability(): Capability {
    if (!this.supported) return { available: false, reason: 'This browser has no SpeechSynthesis. Use pre-generated audio or read the subtitles.' }
    return { available: true }
  }

  listVoices() {
    return this.voices
  }

  describeVoice(opts: SpeakOptions) {
    const v = pickVoice(this.voices, opts)
    return v ? `${v.name} (${v.lang})` : 'system default'
  }

  async speak(text: string, opts: SpeakOptions): Promise<void> {
    if (!this.supported) throw new Error('speech-unavailable')
    this.cancel()
    const gen = ++this.generation
    const voice = pickVoice(this.voices, opts)
    for (const chunk of splitForSpeech(text)) {
      if (gen !== this.generation) return
      await new Promise<void>((resolve) => {
        const u = new SpeechSynthesisUtterance(chunk)
        if (voice) u.voice = voice
        u.lang = voice?.lang ?? (opts.lang === 'zh' ? 'zh-CN' : opts.accent ?? 'en-US')
        u.rate = opts.rate ?? 1
        u.pitch = opts.pitch ?? 1
        // Fallback: Chrome sometimes never fires onend.
        const words = opts.lang === 'zh' ? chunk.length / 3 : countWords(chunk)
        const expectedMs = (words / (150 * (opts.rate ?? 1))) * 60000
        const guard = window.setTimeout(done, expectedMs * 2.5 + 4000)
        let finished = false
        function done() {
          if (finished) return
          finished = true
          window.clearTimeout(guard)
          resolve()
        }
        u.onend = done
        u.onerror = done
        u.onboundary = (e) => opts.onBoundary?.(e.charIndex)
        if (opts.onLevel) {
          // No real audio stream is exposed by SpeechSynthesis: this is a simulated
          // envelope driven by word boundaries, NOT phoneme-accurate lip sync.
          let t = 0
          window.clearInterval(this.levelTimer)
          this.levelTimer = window.setInterval(() => {
            t += 1
            opts.onLevel?.(finished ? 0 : 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7)) * (Math.random() * 0.5 + 0.5))
          }, 90)
          u.onboundary = (e) => {
            opts.onBoundary?.(e.charIndex)
            opts.onLevel?.(1)
          }
        }
        window.speechSynthesis.speak(u)
      })
    }
    window.clearInterval(this.levelTimer)
    opts.onLevel?.(0)
  }

  cancel() {
    this.generation++
    window.clearInterval(this.levelTimer)
    if (this.supported) window.speechSynthesis.cancel()
  }
  pause() {
    if (this.supported) window.speechSynthesis.pause()
  }
  resume() {
    if (this.supported) window.speechSynthesis.resume()
  }
}

/**
 * Silent provider: waits for the estimated speaking time. Used when TTS is
 * unavailable (subtitles still advance) and in automated tests.
 */
export class SilentTimerProvider implements SpeechProvider {
  readonly id = 'silent-timer'
  private gen = 0
  constructor(private speedFactor = 1) {}
  capability(): Capability {
    return { available: true, reason: 'Silent mode: subtitles advance at estimated speaking speed.' }
  }
  describeVoice() {
    return 'silent (subtitle timing only)'
  }
  async speak(text: string, opts: SpeakOptions) {
    const gen = ++this.gen
    const words = opts.lang === 'zh' ? text.length / 3 : countWords(text)
    const ms = ((words / (150 * (opts.rate ?? 1))) * 60000) / this.speedFactor
    await new Promise<void>((r) => {
      const t = setTimeout(r, ms)
      const check = setInterval(() => {
        if (gen !== this.gen) {
          clearTimeout(t)
          clearInterval(check)
          r()
        }
      }, 50)
      setTimeout(() => clearInterval(check), ms + 100)
    })
  }
  cancel() {
    this.gen++
  }
  pause() {}
  resume() {}
}

/** Plays pre-generated audio files listed in content/manifests/audio-manifest.json. */
export class AudioFileProvider {
  readonly id = 'audio-file'
  private el: HTMLAudioElement | null = null
  async play(url: string, rate = 1): Promise<void> {
    this.stop()
    const el = new Audio(url)
    this.el = el
    el.playbackRate = rate
    await new Promise<void>((resolve) => {
      el.onended = () => resolve()
      el.onerror = () => resolve()
      el.onpause = () => {
        if (this.el !== el) resolve()
      }
      el.play().catch(() => resolve())
    })
  }
  stop() {
    if (this.el) {
      const el = this.el
      this.el = null
      el.pause()
    }
  }
}
