import type { Player } from './player'

/**
 * Lock-screen / headset controls via the Media Session API where supported.
 * NOTE: browser TTS (speechSynthesis) is not a media element, so most mobile
 * browsers will not keep it running with the screen locked. Pre-generated
 * audio files (audio-manifest) are the reliable option for background play.
 */
export function bindMediaSession(player: Player, getTitle: () => { title: string; artist: string }) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return () => {}
  const ms = navigator.mediaSession
  const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(a, h)
    } catch {
      /* unsupported action */
    }
  }
  set('play', () => player.play())
  set('pause', () => player.pause())
  set('nexttrack', () => player.nextSentence())
  set('previoustrack', () => player.prevSentence())
  set('seekforward', () => player.nextSentence())
  set('seekbackward', () => player.prevSentence())
  set('stop', () => player.stop())
  const update = () => {
    const { title, artist } = getTitle()
    ms.metadata = new MediaMetadata({ title, artist, album: 'IT English Immersion Studio' })
    ms.playbackState = player.state.status === 'playing' || player.state.status === 'waiting' ? 'playing' : 'paused'
  }
  update()
  return update
}
