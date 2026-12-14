# Roadmap

## Content (largest gap)
- Interview bank: 50 → 500 questions (about 55 per category). Use `prompts/chatgpt-interview-questions.md` and the validator.
- Workplace scenarios: 10 → 50.
- Meetings: longer “regular” and “deep-dive” episodes (15–45 minutes) and a second series.
- Pre-generated neural TTS audio for the top 300 sentences (`audio-manifest.json`), so playback is consistent across devices.
- Images: generate the 50 requested images via Codex.

## Product
- Per-word timestamps for karaoke-style subtitles where the TTS engine supports boundary events.
- Pronunciation assessment adapter (an on-device model or the learner's own Azure key). Until then no pronunciation scores are shown.
- Spaced-review tuning from real data (per-item ease factor).
- Shareable “interview pack” export (PDF/Markdown) of the learner's own answers. Local only.

## Platform
- Live test of the UniversalCloudBackend sync once a production URL exists, and conflict resolution per field.
- Playwright run on a real Android device or emulator in CI.
- Optional Capacitor wrapper for background audio on Android.
