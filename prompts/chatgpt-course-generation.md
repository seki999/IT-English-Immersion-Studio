# ChatGPT prompt — generate a new course (JSON)

Use this when you want new learning content without touching code.
The app's **Content Manager → ChatGPT prompt** tab builds a filled-in version of this prompt for you.

1. Copy the prompt below into ChatGPT (any model; free tier works).
2. Attach or paste `schemas/course.schema.json` if the model supports files (recommended).
3. Paste the JSON answer into **Content Manager → Import JSON → Validate → Import**.
4. If validation fails, paste the error list back to ChatGPT: "Fix these validation errors and return the full JSON".

```text
Create ONE English-learning course as JSON for "IT English Immersion Studio".
Follow the JSON Schema in schemas/course.schema.json exactly (schemaVersion "1.0.0").

Course requirements:
- id: "<lowercase-id>" (lowercase letters, digits, "-", "." or "_"), version: 1
- courseType: "<integrated | dialogue | meeting | technical-model | interview-set | vocabulary-set | shadowing | roleplay>"
- category: "<workplace | technical | meeting | interview | vocabulary | shadowing | roleplay | custom>"
- topic: <describe the situation, e.g. "Explaining a failed Kubernetes rollout to the team lead">
- learner: senior IT engineer in Japan (20+ years), level <1-5>/5, target role "<cloud-engineer | sre | ...>"
- title / summary / explanations are bilingual objects: {"en": "...", "zh": "..."}
- at least 10 sentences, each with: chunks, words [{text, zh}], grammar {zh}, pattern, alternatives, scenario {en, zh}, outputPrompt {en, zh}
- dialogues: speakers are the fictional characters emma, sarah, david, alex, priya, michael, james, olivia, interviewer, kenji, grace — or "you"
- 3 listeningTests (options + 0-based answer index) and 1 speakingExercise
- imageRequests: 1–3 items with path "assets/images/<category>/<image-id>.webp" plus altEn/altZh

Rules:
- Natural, current English used in international IT teams.
- No placeholder text ("Lorem ipsum", "TODO", "TBD").
- Fictional companies only. No real customer names, internal system names, IP addresses, cloud account IDs or keys.
- Never invent the learner's personal achievements; use [bracketed] slots for personal details.
- Output ONLY the JSON object.
```

## Upgrading an existing course

Export the course from Content Manager (⬇), give it to ChatGPT with
"Improve this course: add 5 more sentences and a harder dialogue variant. Keep every existing id. Increase `version` by 1."
Import the result: a higher version replaces the bundled course; the previous version is kept for rollback.
