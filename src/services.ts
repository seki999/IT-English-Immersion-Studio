/**
 * Runtime service registry: picks adapters according to settings and browser
 * capabilities. Views talk to these, never to browser APIs directly.
 */
import { markRaw } from 'vue'
import { AudioFileProvider, SilentTimerProvider, WebSpeechProvider } from '@/adapters/speech'
import { ManualTranscriptProvider, NoPronunciationAssessment, WebSpeechRecognitionProvider, WhisperLocalProvider } from '@/adapters/recognition'
import { OpenAICompatibleProvider, PromptOnlyAIProvider } from '@/adapters/ai'
import { LocalOnlySync, UcbSyncProvider } from '@/adapters/sync'
import type { AIProvider, RecognitionProvider, SpeakOptions, SpeechProvider, SyncProvider } from '@/adapters/types'
import { Player } from '@/engines/PlaybackEngine/player'
import type { AppSettings } from '@/stores/settings'
import type { Character } from '@/types/schema'

export const webSpeech = markRaw(new WebSpeechProvider())
export const silentSpeech = markRaw(new SilentTimerProvider())
export const audioFiles = markRaw(new AudioFileProvider())

export const recognizers: Record<AppSettings['recognition'], RecognitionProvider> = {
  'web-speech-recognition': markRaw(new WebSpeechRecognitionProvider()),
  'whisper-local': markRaw(new WhisperLocalProvider()),
  manual: markRaw(new ManualTranscriptProvider()),
}
export const pronunciation = markRaw(new NoPronunciationAssessment())

export function speechFor(settings: AppSettings): SpeechProvider {
  // ?silent=1 forces timer mode (automated tests, devices without voices)
  const forceSilent = typeof location !== 'undefined' && /[?&]silent=1/.test(location.href)
  if (forceSilent || settings.speech === 'silent' || !webSpeech.capability().available) return silentSpeech
  return webSpeech
}

export function aiFor(settings: AppSettings): AIProvider {
  if (settings.ai.provider === 'openai-compatible' && settings.ai.apiKey)
    return new OpenAICompatibleProvider({ baseUrl: settings.ai.baseUrl, apiKey: settings.ai.apiKey, model: settings.ai.model })
  return new PromptOnlyAIProvider()
}

export function syncFor(settings: AppSettings): SyncProvider {
  if (settings.sync.provider === 'ucb') return new UcbSyncProvider({ apiBaseUrl: settings.sync.apiBaseUrl, appId: settings.sync.appId })
  return new LocalOnlySync()
}

export function voiceOptions(ch: Character | undefined, lang: 'en' | 'zh'): Partial<SpeakOptions> {
  if (lang === 'zh') return { lang: 'zh' }
  if (!ch) return { accent: 'en-US' }
  return { accent: ch.accent, gender: ch.gender === 'neutral' ? undefined : ch.gender, voiceHints: ch.voiceHints, pitch: ch.pitch }
}

/** One player for the whole app → no two lessons can ever talk at once. */
export const player = markRaw(new Player(webSpeech))

/** Speak a single text immediately (stops the global player first). */
export async function sayOnce(text: string, settings: AppSettings, opts: Partial<SpeakOptions> = {}) {
  player.stop()
  const sp = speechFor(settings)
  const lang = opts.lang ?? (/[一-鿿]/.test(text) ? 'zh' : 'en')
  await sp.speak(text, { lang, rate: lang === 'en' ? settings.playback.enRate : settings.playback.zhRate, ...opts })
}

export function stopSpeaking() {
  player.stop()
  webSpeech.cancel()
  silentSpeech.cancel()
  audioFiles.stop()
}
