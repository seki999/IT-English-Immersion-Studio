import { computed } from 'vue'
import { useSettingsStore } from '@/stores/settings'

type Bi = { en?: string; zh?: string } | undefined

/** Explanation language helper: zh / en / mixed ("English · 中文"). Learning content itself stays English. */
export function useI18n() {
  const settings = useSettingsStore()
  const lang = computed(() => settings.s.explainLang)
  const t = (b: Bi, fallback = ''): string => {
    if (!b) return fallback
    if (lang.value === 'en') return b.en || b.zh || fallback
    if (lang.value === 'zh') return b.zh || b.en || fallback
    return [b.en, b.zh].filter(Boolean).join(' · ') || fallback
  }
  /** label in both languages for UI chrome */
  const L = (en: string, zh: string) => t({ en, zh })
  return { t, L, lang }
}
