import { defineStore } from 'pinia'
import { reactive, ref, toRaw, watch } from 'vue'
import { kvGet, kvSet } from '@/db'
import { DEFAULT_PLAYBACK_SETTINGS, type PlaybackSettings } from '@/engines/PlaybackEngine/types'
import { DEFAULT_SPLIT } from '@/engines/ReviewEngine'
import { SCHEMA_VERSION, UserProfile, type UserProfile as UserProfileT } from '@/types/schema'

export interface AppSettings {
  explainLang: 'zh' | 'en' | 'mixed'
  level: number
  speech: 'web-speech' | 'silent'
  recognition: 'web-speech-recognition' | 'whisper-local' | 'manual'
  recognitionConsent: boolean
  playback: PlaybackSettings
  scene: { labels: boolean; animations: boolean; opacity: number; mode: '3d' | '2d' | 'auto'; autoNarrate: boolean }
  ai: { provider: 'prompt-only' | 'openai-compatible'; baseUrl: string; model: string; apiKey: string; consentToSend: boolean }
  sync: { provider: 'local-only' | 'ucb'; apiBaseUrl: string; appId: string }
  dailyMinutes: number
  planSplit: Record<string, number>
  theme: 'dark' | 'light'
}

const DEFAULTS: AppSettings = {
  explainLang: 'zh',
  level: 3,
  speech: 'web-speech',
  recognition: 'web-speech-recognition',
  recognitionConsent: false,
  playback: { ...DEFAULT_PLAYBACK_SETTINGS },
  scene: { labels: true, animations: true, opacity: 1, mode: 'auto', autoNarrate: false },
  ai: { provider: 'prompt-only', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: '', consentToSend: false },
  sync: { provider: 'local-only', apiBaseUrl: '', appId: '' },
  dailyMinutes: 60,
  planSplit: { ...DEFAULT_SPLIT },
  theme: 'light',
}

function merge<T extends object>(base: T, patch: Partial<T>): T {
  const out = { ...base } as Record<string, unknown>
  for (const [k, v] of Object.entries(patch ?? {})) {
    const b = (base as Record<string, unknown>)[k]
    out[k] = b && typeof b === 'object' && !Array.isArray(b) && v && typeof v === 'object' ? merge(b as object, v as object) : v
  }
  return out as T
}

export const useSettingsStore = defineStore('settings', () => {
  const s = reactive<AppSettings>(structuredClone(DEFAULTS))
  const profile = ref<UserProfileT>(UserProfile.parse({ schemaVersion: SCHEMA_VERSION }))
  const ready = ref(false)

  async function init() {
    if (ready.value) return
    Object.assign(s, merge(DEFAULTS, await kvGet<Partial<AppSettings>>('settings', {})))
    const p = UserProfile.safeParse(await kvGet('profile', { schemaVersion: SCHEMA_VERSION }))
    if (p.success) profile.value = p.data
    ready.value = true
    watch(s, () => void kvSet('settings', toRaw(s)), { deep: true })
    watch(profile, () => void kvSet('profile', toRaw(profile.value)), { deep: true })
    applyTheme()
  }

  function applyTheme() {
    document.documentElement.dataset.theme = s.theme
  }

  function reset() {
    Object.assign(s, structuredClone(DEFAULTS))
  }

  /** settings for backup — the API key is deliberately excluded */
  function exportable() {
    const copy = structuredClone(toRaw(s)) as AppSettings
    copy.ai.apiKey = ''
    return copy
  }

  return { s, profile, ready, init, reset, applyTheme, exportable, DEFAULTS }
})
