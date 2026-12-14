import type { Capability, PronunciationAssessmentProvider, RecognitionProvider, RecognitionResult } from './types'

type SpeechRecognitionCtor = new () => {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

function getCtor(): SpeechRecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/**
 * Browser speech recognition. NOTE: in Chrome/Edge this streams audio to the
 * browser vendor's cloud service. The UI tells the user before first use.
 */
export class WebSpeechRecognitionProvider implements RecognitionProvider {
  readonly id = 'web-speech-recognition'
  readonly label = 'Browser speech recognition (may use the browser vendor cloud)'
  private rec: InstanceType<SpeechRecognitionCtor> | null = null

  capability(): Capability {
    if (!getCtor()) return { available: false, reason: 'SpeechRecognition is not supported in this browser (try Chrome/Edge, or use local Whisper / type your answer).' }
    return { available: true }
  }

  async start(lang: string, onResult: (r: RecognitionResult) => void) {
    const Ctor = getCtor()
    if (!Ctor) throw new Error('recognition-unavailable')
    this.stop()
    const rec = new Ctor()
    rec.lang = lang
    rec.continuous = true
    rec.interimResults = true
    let finalText = ''
    rec.onresult = (e) => {
      let interim = ''
      finalText = ''
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) finalText += r[0].transcript + ' '
        else interim += r[0].transcript
      }
      onResult({ transcript: (finalText + interim).trim(), isFinal: !interim })
    }
    rec.onerror = () => {}
    rec.onend = () => {
      if (this.rec === rec) this.rec = null
    }
    this.rec = rec
    rec.start()
  }

  stop() {
    const r = this.rec
    this.rec = null
    try {
      r?.stop()
    } catch {
      /* already stopped */
    }
  }
}

/**
 * Local Whisper via transformers.js, loaded on demand from a CDN only after the
 * user enables it (≈40–150 MB model download, cached by the browser).
 * Audio never leaves the device.
 */
export class WhisperLocalProvider implements RecognitionProvider {
  readonly id = 'whisper-local'
  readonly label = 'Local Whisper (on-device, experimental)'
  private pipe: ((input: Float32Array, opts: object) => Promise<{ text: string }>) | null = null
  constructor(
    private model = 'Xenova/whisper-tiny.en',
    private cdn = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3',
  ) {}

  capability(): Capability {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return { available: false, reason: 'Web Audio is unavailable.' }
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    if (mem !== undefined && mem < 4) return { available: false, reason: `Device memory ${mem} GB is too low for local Whisper.` }
    return { available: true, reason: 'Downloads a speech model on first use.' }
  }

  private async load(onProgress?: (p: number) => void) {
    if (this.pipe) return this.pipe
    const mod = (await import(/* @vite-ignore */ this.cdn)) as {
      pipeline: (task: string, model: string, opts: object) => Promise<WhisperLocalProvider['pipe']>
    }
    this.pipe = await mod.pipeline('automatic-speech-recognition', this.model, {
      progress_callback: (p: { progress?: number }) => p.progress && onProgress?.(p.progress),
    })
    return this.pipe
  }

  async transcribe(blob: Blob): Promise<RecognitionResult> {
    const pipe = await this.load()
    if (!pipe) throw new Error('whisper-load-failed')
    const ctx = new AudioContext({ sampleRate: 16000 })
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
    const data = buf.getChannelData(0)
    await ctx.close()
    const out = await pipe(data, { chunk_length_s: 30 })
    return { transcript: out.text.trim(), isFinal: true }
  }
}

/** Fallback: learner types what they said. Always available. */
export class ManualTranscriptProvider implements RecognitionProvider {
  readonly id = 'manual'
  readonly label = 'Type your answer (no recognition)'
  capability(): Capability {
    return { available: true }
  }
}

/**
 * No pronunciation engine is bundled. We never fabricate phoneme, stress or
 * intonation scores; this provider simply reports that it is unavailable.
 */
export class NoPronunciationAssessment implements PronunciationAssessmentProvider {
  readonly id = 'none'
  capability(): Capability {
    return {
      available: false,
      reason: 'No acoustic pronunciation engine is configured. Feedback is based on the transcript only (words, order, speed, pauses).',
    }
  }
  async assess(): Promise<never> {
    throw new Error('pronunciation-assessment-unavailable')
  }
}
