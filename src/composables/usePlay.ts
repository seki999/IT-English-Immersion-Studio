import { buildSegment } from '@/engines/PlaybackEngine/sequences'
import type { PlaybackMode } from '@/engines/PlaybackEngine/types'
import { player, speechFor } from '@/services'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'

/** Load one or more courses into the single global player (never overlapping audio). */
export function usePlay() {
  const content = useContentStore()
  const settings = useSettingsStore()
  const progress = useProgressStore()
  function play(courseIds: string[], mode: PlaybackMode, opts: { onlyIds?: string[]; autoplay?: boolean } = {}) {
    const only = opts.onlyIds ? new Set(opts.onlyIds) : undefined
    const segs = courseIds
      .map((id) => content.course(id))
      .filter((c) => !!c)
      .map((c) => buildSegment(c!, mode, settings.s.playback, { onlyIds: only }))
    player.setSpeech(speechFor(settings.s))
    player.state.settings = settings.s.playback
    player.setHooks({
      onItem: (item) => {
        if (item.kind === 'speak' && item.lang === 'en') void progress.log({ type: 'playback', refId: item.refId, courseId: item.courseId, seconds: 4 })
      },
    })
    player.load(segs)
    if (opts.autoplay !== false) player.play()
    return segs.length
  }
  return { play, player }
}
