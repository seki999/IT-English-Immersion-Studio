# IT English Immersion Studio — Master English for Your IT Career

[中文说明](README.zh-CN.md) · **Live:** https://seki999.github.io/IT-English-Immersion-Studio/

A free, open-source, offline-capable PWA for experienced IT engineers who want to work in English. It targets interviews, stand-ups, design reviews, incidents, customer calls and explaining architecture. Everything runs in the browser at ¥0 running cost. No account and no API key are required.

## What's inside

| Module | Highlights |
|---|---|
| **Dashboard** | Today's minutes, streak, due reviews, mastery counts, a 60-minute daily plan and one-click start |
| **Self-introduction** | 6 lengths (30 s – 10 min), 9 job roles, 14 modules, filled from *your* local profile, 4-stage script removal, record and compare |
| **Interview Center** | 50 questions in 9 categories; basic / standard / advanced answers, experience templates, follow-ups; mock interviews (15/30/45/60 min); local JD matching and a JD-to-ChatGPT prompt |
| **Workplace scenarios** | 10 scenarios (stand-up, code review, Terraform plan review, pipeline failure, IAM, DNS, production incident, customer report …), each with easier/harder dialogue variants |
| **Technical English · 3D** | 10 interactive Three.js architecture models (AWS VPC, AWS↔OCI interconnect, Kubernetes, CI/CD, Terraform, OSI, HTTP, observability, event-driven, RAG) with flow and failure animations, narration and a 2D fallback |
| **Meeting simulator** | “Project Skyline” series of 5 episodes; durations computed from word count; 5 passes: blind listening → subtitles → key lines → role-play your part → summary |
| **Active vocabulary** | 50 core words with IPA (UK/US), 212 collocations; browse / recall / use-it modes; mastery 0–5 earned only by evidence |
| **Seven-layer sentence engine** | Listen → chunks → words → grammar → variations → scenario → output, for 325 sentences |
| **IT English TV** | 12 playback modes, auto-built playlists, sentence/paragraph/lesson/playlist loop, A-B loop, sleep timer, session length, big subtitles, Media Session controls, guaranteed no overlapping audio |
| **Speaking Studio** | Record locally, live or typed transcript, word-level diff, fluency stats (WPM, pauses, fillers), keyword coverage, ChatGPT feedback round-trip (`iteis-feedback/1`) |
| **Roleplay** | Offline dialogue trees with keyword feedback, plus a ready-made ChatGPT role-play prompt |
| **Review** | Spaced repetition 0/1/3/7/14/30/60 days, favourites, mistakes, hidden items |
| **Analytics** | Skill radar where untested skills show “未测评” (not assessed), never a made-up number; daily minutes; mastery distribution |
| **Content Manager** | ChatGPT prompt builder, JSON import with validation and preview, versioning and rollback, export, image coverage |
| **3D virtual company** | 15 buildings, each linked to a module (optional; the 2D dashboard is the main entry) |

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173/IT-English-Immersion-Studio/
```

| Command | What it does |
|---|---|
| `npm run build` | Validates content, then builds to `dist/` (PWA) |
| `npm run typecheck` / `npm run lint` | vue-tsc / ESLint |
| `npm run test` | Vitest unit tests (engines, validator, player, stores) |
| `npm run test:e2e` | Playwright against the production build (`npm run build` first) |
| `npm run content:check` | Validate every JSON file in `content/` |
| `npm run schemas:generate` | Export `schemas/*.schema.json` from the Zod source |
| `npm run images:requests` / `npm run images:check` | Build the Codex image work list / write a coverage report |

Use `BASE_PATH=/ npm run build` to host at a domain root.

## Adding content (no code changes)

1. **Content Manager → ChatGPT prompt**: choose type, topic, level and role, then copy.
2. Paste ChatGPT's JSON into **Import JSON → Validate → Import**. It is available immediately, in this browser.
3. To ship it for everyone, save it as `content/<folder>/<id>.json`, run `npm run content:check` and open a PR.

See [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md) and [prompts/](prompts/).

## Privacy and security

- Learning records, recordings, your profile, resume text and job descriptions stay in **this browser** (IndexedDB). Export or import backups in Settings.
- No API keys in the code or the repository. The optional OpenAI-compatible key is entered at runtime, stored only on the device, and excluded from backups.
- Browser speech recognition is **off until you consent** (Chrome sends audio to its vendor). Typing your transcript always works.
- Imported JSON is treated as untrusted: it is schema-validated, scripts are rejected, and it is rendered as text only.
- Content uses fictional companies and people only. Never commit real customer names, internal system names, IPs, account IDs, keys, resumes or recordings.

## Docs

[Architecture](docs/ARCHITECTURE.md) · [Content guide](docs/CONTENT_GUIDE.md) · [Image generation](docs/IMAGE_GENERATION_GUIDE.md) · [PWA / Android](docs/PWA_ANDROID.md) · [Test report](docs/TEST_REPORT.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Roadmap](docs/ROADMAP.md)

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml` (typecheck, lint, unit, build, e2e, then deploy to GitHub Pages).
One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## License

MIT. All characters, companies and scenarios are fictional.
