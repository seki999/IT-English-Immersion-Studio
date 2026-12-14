import type { PlayItem, PlaySegment } from '@/engines/PlaybackEngine/types'
import { player, speechFor } from '@/services'
import { useSettingsStore } from '@/stores/settings'

let n = 0
/** Build an ad-hoc segment from plain lines (self-intro scripts, mock interviews…). */
export function useCustomPlay() {
  const settings = useSettingsStore()
  function playLines(title: string, courseId: string, lines: Array<{ id: string; en: string; zh?: string; speakerId?: string; waitMs?: number; silent?: boolean }>) {
    const items: PlayItem[] = []
    for (const l of lines) {
      if (!l.silent) items.push({ key: `c${++n}`, refId: l.id, courseId, group: courseId, kind: 'speak', text: l.en, lang: 'en', speakerId: l.speakerId, display: { title, en: l.en, zh: l.zh, speakerId: l.speakerId } })
      if (l.waitMs) items.push({ key: `c${++n}`, refId: l.id, courseId, group: courseId, kind: 'wait', ms: l.waitMs, display: { title, en: l.en, zh: l.zh, note: 'Your turn' } })
      else items.push({ key: `c${++n}`, refId: l.id, courseId, group: courseId, kind: 'pause', ms: settings.s.playback.pauseMs, display: { title, en: l.en, zh: l.zh } })
    }
    const seg: PlaySegment = { id: `${courseId}:custom:${n}`, courseId, title, items }
    player.setSpeech(speechFor(settings.s))
    player.state.settings = settings.s.playback
    player.load([seg])
    player.play()
  }
  return { playLines }
}
