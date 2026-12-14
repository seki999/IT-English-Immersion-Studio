# AGENTS.md — guide for AI coding agents (Codex, Claude Code, others)

## Project in one paragraph
Vue 3 + TypeScript + Vite PWA for IT workplace English. It is static and deployed to GitHub Pages. Learning content is JSON in `content/`, validated by Zod schemas in `src/types/schema.ts`. Learner data is stored in IndexedDB (Dexie). Speech, recognition, AI, sync and images go through adapters in `src/adapters`.

## Commands (run before you finish)
```bash
npm run content:check   # every content JSON must validate
npm run typecheck
npm run lint
npm run test            # Vitest
npm run build && npm run test:e2e   # Playwright against vite preview
```

## Hard rules
1. **Never commit secrets or personal data.** No API keys, tokens, passwords, real customer names, internal system names, real IP addresses, cloud account IDs, resumes, contact details, recordings or private work logs. Content uses fictional companies and the fictional cast in `content/characters/characters.json`.
2. **Never invent the learner's experience.** Personal details are `{{placeholders}}` (self-intro) or `[bracketed]` slots (interview templates), filled only from the learner's local profile.
3. **Content is data.** Add courses as JSON. Do not hard-code lesson text in components. Do not hard-code durations: they are computed from word count.
4. **Imported JSON is untrusted.** Keep `vue/no-v-html` as an error. Never `eval` or execute content. Extend `validateCourse` when you add fields that reference other ids.
5. **One player.** All audio goes through the global `player` (or `sayOnce`, which stops it first). Never call `speechSynthesis.speak` directly from a view.
6. **Honest metrics.** Unknown means `null`, shown as “未测评” (not assessed). Never show a pronunciation score without a real assessment provider.
7. **Git:** commit directly to `main` (no feature branches), never force-push, and do not rewrite published history.

## Where things live
- Schemas: `src/types/schema.ts`. After changing it, run `npm run schemas:generate` and commit `schemas/`.
- New course type behaviour: `src/engines/PlaybackEngine/sequences.ts` (`courseLines`) and `src/views/CourseDetailView.vue` (tabs).
- New office building: `content/office/office.json` (a route must exist in `src/router/index.ts`).
- Images: `prompts/codex-image-generation.md` and `docs/IMAGE_GENERATION_GUIDE.md`.

## Image task (Codex)
Follow `prompts/codex-image-generation.md`: generate files for `content/manifests/image-requests.json`, register them in `content/manifests/image-manifest.json`, run `npm run images:check`, and change nothing else.
