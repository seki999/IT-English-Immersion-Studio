/**
 * Adapter contracts. Every speech / AI / storage / sync capability goes through
 * one of these interfaces so that a missing capability degrades one feature,
 * never the whole app.
 */
import type { Course, ProgressItem, StudyEvent } from '@/types/schema'

export interface Capability {
  available: boolean
  /** Human-readable reason when unavailable, shown in the UI. */
  reason?: string
}

export interface SpeakOptions {
  lang: 'en' | 'zh'
  rate?: number
  pitch?: number
  /** BCP-47 accent preference such as en-GB */
  accent?: string
  gender?: 'female' | 'male' | 'neutral'
  voiceHints?: string[]
  /** fired with 0..1 "loudness" while speaking; used for simple mouth animation */
  onLevel?: (level: number) => void
  onBoundary?: (charIndex: number) => void
}

export interface SpeechProvider {
  readonly id: string
  capability(): Capability
  speak(text: string, opts: SpeakOptions): Promise<void>
  cancel(): void
  pause(): void
  resume(): void
  /** Name of the voice that will be used for these options, for transparency in the UI. */
  describeVoice(opts: SpeakOptions): string
}

export interface RecognitionResult {
  transcript: string
  confidence?: number
  isFinal: boolean
}

export interface RecognitionProvider {
  readonly id: string
  readonly label: string
  capability(): Capability
  /** Live recognition from the microphone. */
  start?(lang: string, onResult: (r: RecognitionResult) => void): Promise<void>
  stop?(): void
  /** Offline transcription of a recorded blob. */
  transcribe?(blob: Blob, lang: string): Promise<RecognitionResult>
}

export interface PronunciationScore {
  overall: number
  phonemes?: Array<{ phoneme: string; score: number }>
}
export interface PronunciationAssessmentProvider {
  readonly id: string
  capability(): Capability
  assess(blob: Blob, referenceText: string): Promise<PronunciationScore>
}

export interface AIMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}
export interface AIProvider {
  readonly id: string
  capability(): Capability
  chat(messages: AIMessage[], opts?: { json?: boolean; signal?: AbortSignal }): Promise<string>
}

export interface StorageProvider {
  readonly id: string
  getProgress(itemId: string): Promise<ProgressItem | undefined>
  putProgress(item: ProgressItem): Promise<void>
  listProgress(): Promise<ProgressItem[]>
  addEvent(e: StudyEvent): Promise<void>
  listEvents(since?: number): Promise<StudyEvent[]>
}

export interface SyncProvider {
  readonly id: string
  readonly label: string
  capability(): Capability
  push(items: ProgressItem[]): Promise<{ pushed: number }>
  pull(): Promise<ProgressItem[]>
}

export interface ContentProvider {
  readonly id: string
  listCourses(): Promise<Course[]>
}

export interface ImageProvider {
  readonly id: string
  /** Resolved URL for a stable image id, or null if not available yet. */
  resolve(imageId: string): string | null
  alt(imageId: string, lang: 'en' | 'zh'): string
}
