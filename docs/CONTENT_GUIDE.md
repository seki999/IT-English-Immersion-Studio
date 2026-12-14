# Content guide

All learning content is JSON in `content/`. Adding a course never needs a code change.

| Folder | What goes there | courseType |
|---|---|---|
| `self-introduction/` | Modules, role variants, lengths, placeholders | `self-introduction` |
| `interview/` | Question banks by category | `interview-set` |
| `workplace/` | Scenes, dialogues (with easier and harder variants), roleplay | `integrated` / `dialogue` |
| `technical/` | Interactive 3D architecture models with narration | `technical-model` |
| `meetings/` | Meeting meta (agenda, decisions, action items) plus script | `meeting` |
| `vocabulary/` | Word sets with IPA, collocations, examples, common errors | `vocabulary-set` |
| `shadowing/` | Sentences plus shadowing exercises | `shadowing` |
| `characters/` | Fictional cast (voices, accents, avatar colours) | — |
| `office/` | 15 buildings of the 3D company, with relations and tour | — |
| `manifests/` | `image-manifest.json` (Codex), `image-requests.json` (generated) | — |

## Workflow

1. Write or generate a course. See `prompts/chatgpt-course-generation.md`, or use **Content Manager → ChatGPT prompt**.
2. Validate it:
   - In the app: **Content Manager → Import JSON → Validate**. The course stays in this browser only.
   - For the repo: save the file under `content/<folder>/<id>.json` and run `npm run content:check`.
3. Run `npm run images:requests` if the course has `imageRequests`.
4. Commit. Playlists, search, the office, the dashboard counts and the review queue pick it up automatically.

## Rules the validator enforces

- `id`: lowercase letters, digits, `.`, `_`, `-`; 2–96 characters. Ids are unique within a course, and course ids are unique across the repo.
- No `<script>`, `<iframe>`, `javascript:` or inline event handlers anywhere.
- No placeholder text (`lorem ipsum`, `todo`, `tbd`, `fixme`, `xxx`), except in `experienceTemplate`, which uses `[bracketed]` slots on purpose.
- References must resolve: dialogue speakers are known characters or `you`; shadowing `sentenceIds` exist; listening `answer` is a valid index; scene edges and animations point to existing nodes; meeting `agendaId`s exist.
- Each course type has a completeness check (for example, a meeting needs meta and at least 10 lines; a technical model needs a scene3D with at least 3 nodes). With `"status": "draft"` these become warnings instead of errors.

## Durations

Never hard-code durations. The UI computes them from the word count (about 150 words per minute × playback rate, plus pauses).
`durationMinutes` in a course is only the author's target.

## Privacy rules for content

Fictional companies and people only. Never commit real customer names, internal system names, IP addresses, cloud account IDs, keys, resumes or recordings. Personal details belong in the learner's local profile; content uses `{{placeholder}}` (self-introduction) or `[bracketed]` slots (interview templates).

## Versioning

Increase `version` when you change a course. When a learner imports a course with a higher version than the bundled one, the import wins. The Content Manager keeps the previous imported versions for rollback. Learning records are keyed by item id, so keep ids stable when you edit.
