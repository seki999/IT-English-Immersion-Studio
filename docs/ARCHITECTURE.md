# Architecture

IT English Immersion Studio is a static single-page PWA. There is no server and no running cost: everything runs in the browser, and learner data stays in IndexedDB unless the learner exports it or turns on sync.

```
content/**/*.json ──► ContentEngine (Zod validate → registry → search) ──► Pinia stores ──► Vue views
                                   ▲                                          │
Content Manager import (untrusted) ┘                                          ▼
                                             Engines: Playback · Review · SpeakingAnalysis · Adaptive · Scene
                                                                              │
                                             Adapters (swappable): Speech · Recognition · Pronunciation · AI
                                                                   Storage · Sync · Content · Image
```

## Principles

| Principle | How it is enforced |
|---|---|
| Content is data, not code | Courses live in `content/` as JSON and are discovered with `import.meta.glob`. A new file shows up in navigation, playlists, search and the 3D office automatically. |
| One source of truth for formats | `src/types/schema.ts` (Zod). `npm run schemas:generate` exports `schemas/*.schema.json` for ChatGPT, Codex and editors. |
| Imported JSON is untrusted | `validateCourse` runs a schema parse, rejects script-like strings, placeholders, duplicate ids and broken references, and checks completeness for each course type. Views render text only: ESLint forbids `v-html`. |
| Learning first, 3D optional | The dashboard is the entry point. Three.js is lazy-loaded only when a 3D view opens, and every 3D view has a 2D fallback. |
| No overlapping audio | A single global `Player` (`src/services.ts`). Each transport action bumps a token and cancels the speech engine. Unit and e2e tests assert `maxConcurrentUtterances ≤ 1`. |
| Honest metrics | Skills without enough data return `null`, shown as “未测评” (not assessed). Speaking analysis is transcript-based, and no pronunciation score is ever shown. |
| ¥0 by default | Web Speech for TTS and ASR, prompt-only AI (copy/paste to ChatGPT), local-only storage. Paid or remote services are opt-in adapters. |

## Directory map

| Path | Purpose |
|---|---|
| `src/types/schema.ts` | Zod schemas: course, sentence (seven layers), dialogue, meeting, interview, scene3D, images, audio, progress, profile |
| `src/engines/ContentEngine` | `bundled.ts` (glob loader), `validate.ts`, `registry.ts` (indexes, word-count durations, merge of imported courses), `search.ts` |
| `src/engines/PlaybackEngine` | `player.ts` (token state machine: loops, A-B, sleep, session length), `sequences.ts` (12 playback modes, derived playlists), `mediaSession.ts` |
| `src/engines/ReviewEngine` | Spaced intervals 0/1/3/7/14/30/60 days, evidence-based mastery 0–5, daily plan |
| `src/engines/SpeakingAnalysis` | Word alignment (Levenshtein), order issues (LIS), fluency stats, keyword coverage, ChatGPT feedback prompt and `iteis-feedback/1` parser |
| `src/engines/AdaptiveLearningEngine` | Skill scores with stated basis, level recommendation, dashboard stats |
| `src/engines/SceneEngine` | Three.js renderer: OrbitControls (touch), CSS2D labels, raycast selection, GSAP camera focus, tours, flow and failure animations |
| `src/engines/RecognitionEngine` | MediaRecorder with Web Audio metering and silence-gap detection |
| `src/adapters` | Speech (Web Speech / silent timer / audio files), Recognition (Web Speech / local Whisper / manual), Pronunciation (none), AI (prompt-only / OpenAI-compatible), Storage (IndexedDB), Sync (local / UniversalCloudBackend), Images (manifest) |
| `src/stores` | Pinia: `content`, `progress`, `settings` |
| `src/views`, `src/components` | UI. `CourseDetailView` renders any course type generically. |
| `scripts/` | Content validation, schema export, image request list and coverage, stats, icon rasteriser |

## Data flow for a course

1. `loadBundledContent()` parses every JSON file with `Course.parse` (defaults applied).
2. `mergeCourses(bundled, imported)`: an imported course with an equal or higher `version` replaces the bundled one. Imported versions keep a history of 10 for rollback.
3. `buildRegistry()` indexes sentences, words, collocations, questions, dialogues and tags. `SearchIndex` adds English tokens and Chinese substring search.
4. Views read the registry. `buildSegment(course, mode)` flattens any course into `PlayItem`s for the player.

## Mastery and review

Mastery levels need evidence and never jump to 5 automatically:

| Level | Evidence |
|---|---|
| 1 | Recognised (pressed “recognise it” or saw it in context) |
| 2 | Understood (correct listening answer) |
| 3 | Recalled (recall card graded Good or Easy) |
| 4 | Used (transcript similarity ≥ 80%, or the word used correctly in your own sentence) |
| 5 | Free use (free speaking with transcript evidence) |

“Again” lowers mastery by one level and marks the item as a mistake.

## Speech and recognition

- **TTS:** `WebSpeechProvider` picks a voice per character (accent, gender, voice hints), splits long text, and cancels the previous utterance (generation counter). Web Speech exposes no audio stream, so the avatar mouth follows a *simulated* loudness envelope. It is labelled as volume-driven, not phoneme-accurate.
- **ASR:** Web Speech recognition is off until the learner consents, because Chrome sends audio to its vendor. Local Whisper (transformers.js from jsDelivr) is opt-in and experimental. Typing the transcript always works.

## Optional services

- **AI:** `OpenAICompatibleProvider` needs a base URL, model and API key entered at runtime. The key is stored in IndexedDB on that device only. It is stripped from backups and is never in source code.
- **Sync:** `UcbSyncProvider` talks to a UniversalCloudBackend instance (`POST /apps/:appId/progress/batch`, `GET /apps/:appId/progress`, cookie session plus `X-UCB-CSRF`). It is disabled by default. Only progress records are sent.
