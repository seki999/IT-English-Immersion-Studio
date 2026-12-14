# Test report

Run on 2026-12-14 on Windows 11, Node 24.20.0, npm 11.19.0, Playwright Chromium (headless).
All of these commands were actually executed for this release.

| Check | Command | Result |
|---|---|---|
| Content validation | `npm run content:check` | 47 courses, 0 errors, 0 warnings |
| Type check | `npm run typecheck` | pass |
| Lint | `npm run lint` | pass (0 errors, 0 warnings) |
| Unit tests | `npm run test` | **43 / 43 passed** (6 files) |
| Production build | `npm run build` | pass; PWA service worker generated (55 precache entries) |
| E2E | `npm run test:e2e` | **32 / 32 passed** (30 desktop Chromium + 2 tablet-viewport) |
| Schema export | `npm run schemas:generate` | 11 schema files |
| Image coverage | `npm run images:check` | 50 requested, 0 generated (placeholders shown) |

Content totals: 325 sentences, 212 collocations, 50 vocabulary entries, 50 interview questions, 85 meeting lines (5 episodes), 10 interactive 3D models, 10 shadowing courses, 6 self-intro lengths, 15 office buildings.

## Unit tests (Vitest)
- Review engine: interval ladder, “again” resets, evidence-based mastery (never jumps to 5), daily plan.
- Speaking analysis: word diff, order issues, fluency/fillers, keyword coverage, feedback JSON round trip and score validation.
- Content: all bundled files valid, content minimums met, durations computed, cross-course id uniqueness; validator rejects `<script>`, `javascript:`, inline event handlers, placeholders, duplicate ids, broken references; ChatGPT output parsing.
- Player: ordered playback, **no overlapping utterances under rapid skipping**, sentence loop, A-B loop, sleep timer; every course builds a segment in all 12 modes; playlists derived automatically.
- Adapters: voice picking, text splitting, image manifest resolve and coverage, pronunciation reported unavailable, prompt-only AI.
- Progress store on fake IndexedDB: persistence, backup merge never overwrites newer records, no duplicate events, foreign backups rejected.

## E2E (Playwright, production build under `/IT-English-Immersion-Studio/`)
Dashboard and one-click start · all 17 routes render with no page errors · deep-link reload · search (EN/中文) · language and theme switch · PWA manifest and service worker · self-intro lengths, roles and script removal (unfilled details stay as [brackets]) · interview filter/detail/answer levels · mock interview · workplace seven layers and listening quiz · typed transcript analysis (states that pronunciation is not scored) · vocabulary recall · review of due items restored from a backup · favourites · roleplay keyword feedback · analytics shows “未测评” · TV playback with transport hammering (max concurrent utterances ≤ 1) · 12 modes · course playback and pause · meeting episodes, computed duration and passes · technical model in 3D or 2D, node detail, animation · 3D office enter building · no broken images · import valid course · script content rejected without executing · malformed JSON error · image coverage · backup export without API key · tablet menu · no horizontal overflow on a phone.

## Manual checks
- 3D rendering (WebGL) checked visually in Chromium: the AWS↔OCI model renders with labels on a white background.

## Not tested
- Real TTS voices and real microphone/speech recognition (e2e uses `?silent=1` and typed transcripts).
- Local Whisper, OpenAI-compatible API calls and UniversalCloudBackend sync against live services.
- Safari/iOS, Firefox and real Android devices.
- Offline behaviour after install (the service worker is generated and served; offline navigation was not automated).
