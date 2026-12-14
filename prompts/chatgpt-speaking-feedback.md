# ChatGPT prompt — speaking feedback (round trip)

Every recorder panel has **Copy ChatGPT feedback prompt**. The prompt contains only the task and your
*transcript* (text), never audio. ChatGPT answers with JSON in the `iteis-feedback/1` format, which you paste
back under **Import feedback**. The app validates it (scores must be 0–5) and stores it locally.

Expected reply shape:

```json
{
  "schema": "iteis-feedback/1",
  "scores": { "grammar": 4, "vocabulary": 3, "fluency": 3, "naturalness": 3, "technicalAccuracy": 4, "completeness": 4, "professionalTone": 4 },
  "original": "…",
  "corrected": "…",
  "natural": "…",
  "professional": "…",
  "keyErrors": [{ "wrong": "…", "right": "…", "why": "…" }],
  "recommendedVocabulary": ["…"],
  "recommendedCollocations": ["…"],
  "nextPractice": ["…"]
}
```

Notes
- Speech recognition errors are possible; the prompt asks ChatGPT to point out likely recognition glitches instead of blaming you.
- Pronunciation cannot be judged from text. The app never shows a pronunciation score.
