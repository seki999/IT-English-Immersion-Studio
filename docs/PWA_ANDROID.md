# PWA, tablet and Android usage

## Install

| Device | How |
|---|---|
| Android (Chrome) | Open the site → ⋮ menu → **Install app** (or **Add to Home screen**). |
| iPad / iPhone (Safari) | Share → **Add to Home Screen**. |
| Windows / macOS (Chrome, Edge) | Install icon in the address bar. |

After the first visit the app shell and all bundled courses are cached, so lessons work offline. Generated images and audio are cached the first time they are viewed.

## Hands-free “TV” use on a tablet

1. Open **IT English TV**, pick a playlist (Daily mix, Meetings, AWS …) and a mode (for example **Shadowing pauses**).
2. Turn on **Big text**, set a **Sleep timer** or a **Session length**, and choose a loop mode.
3. Lock-screen and headset controls work through the Media Session API (play, pause, next and previous sentence) where the browser supports it.

Tips
- Android: install an offline English voice (Settings → System → Languages → Text-to-speech → Google → install voice data) for the best TTS quality and offline use.
- Keep the screen on while playing: Android Chrome may pause speech synthesis when the screen locks. This is a browser limitation (see KNOWN_ISSUES.md).
- Speech recognition in Chrome needs a network connection. Offline, type the transcript or use local Whisper (experimental, needs about 4 GB RAM).

## Updates

The service worker uses `autoUpdate`: a new deploy is fetched in the background and activates on the next launch.
Learning data in IndexedDB is not touched by updates. Export a backup (Settings → Backup) before clearing browser data.
