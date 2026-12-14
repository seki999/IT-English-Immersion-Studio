import type { Capability } from '@/adapters/types'

export interface RecordingOutput {
  blob: Blob
  mimeType: string
  durationMs: number
  silenceGapsMs: number[]
  peaks: number[]
}

export function recorderCapability(): Capability {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia)
    return { available: false, reason: 'Microphone access is not available (needs HTTPS and a supported browser).' }
  if (typeof MediaRecorder === 'undefined') return { available: false, reason: 'MediaRecorder is not supported in this browser.' }
  return { available: true }
}

function pickMime() {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  return types.find((t) => MediaRecorder.isTypeSupported?.(t)) ?? ''
}

/**
 * Microphone recorder with level metering and silence detection (Web Audio).
 * Silence detection is volume-based — good for pause statistics and auto-stop,
 * not for pronunciation judgement.
 */
export class Recorder {
  private stream: MediaStream | null = null
  private rec: MediaRecorder | null = null
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private chunks: Blob[] = []
  private raf = 0
  private startedAt = 0
  private silenceStart = 0
  private gaps: number[] = []
  private peaks: number[] = []
  onLevel?: (level: number) => void
  /** auto-stop after this much trailing silence (ms); 0 = off */
  autoStopSilenceMs = 0
  silenceThreshold = 0.02

  get recording() {
    return this.rec?.state === 'recording'
  }

  async start(): Promise<void> {
    const cap = recorderCapability()
    if (!cap.available) throw new Error(cap.reason)
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    const mime = pickMime()
    this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined)
    this.chunks = []
    this.gaps = []
    this.peaks = []
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data)
    this.ctx = new AudioContext()
    const src = this.ctx.createMediaStreamSource(this.stream)
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 1024
    src.connect(this.analyser)
    this.startedAt = performance.now()
    this.silenceStart = 0
    this.rec.start(250)
    this.meter()
  }

  private meter = () => {
    if (!this.analyser) return
    const buf = new Float32Array(this.analyser.fftSize)
    this.analyser.getFloatTimeDomainData(buf)
    let sum = 0
    for (const v of buf) sum += v * v
    const rms = Math.sqrt(sum / buf.length)
    const level = Math.min(1, rms * 6)
    this.peaks.push(level)
    this.onLevel?.(level)
    const now = performance.now()
    if (rms < this.silenceThreshold) {
      if (!this.silenceStart) this.silenceStart = now
      if (this.autoStopSilenceMs && now - this.silenceStart > this.autoStopSilenceMs && now - this.startedAt > 1500) {
        this.stopRequested?.()
      }
    } else if (this.silenceStart) {
      const gap = now - this.silenceStart
      if (gap > 250 && this.silenceStart - this.startedAt > 300) this.gaps.push(Math.round(gap))
      this.silenceStart = 0
    }
    this.raf = requestAnimationFrame(this.meter)
  }

  stopRequested?: () => void

  async stop(): Promise<RecordingOutput> {
    const rec = this.rec
    if (!rec) throw new Error('not recording')
    cancelAnimationFrame(this.raf)
    const done = new Promise<void>((r) => (rec.onstop = () => r()))
    if (rec.state !== 'inactive') rec.stop()
    await done
    const durationMs = Math.round(performance.now() - this.startedAt)
    this.stream?.getTracks().forEach((t) => t.stop())
    await this.ctx?.close().catch(() => {})
    this.rec = null
    this.stream = null
    this.ctx = null
    this.analyser = null
    const mimeType = rec.mimeType || 'audio/webm'
    // downsample peaks for waveform display
    const step = Math.max(1, Math.floor(this.peaks.length / 160))
    const peaks = this.peaks.filter((_, i) => i % step === 0)
    return { blob: new Blob(this.chunks, { type: mimeType }), mimeType, durationMs, silenceGapsMs: this.gaps, peaks }
  }

  cancel() {
    cancelAnimationFrame(this.raf)
    try {
      this.rec?.stop()
    } catch {
      /* noop */
    }
    this.stream?.getTracks().forEach((t) => t.stop())
    this.ctx?.close().catch(() => {})
    this.rec = null
    this.stream = null
  }
}
