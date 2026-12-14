/**
 * Transcript-based speaking analysis.
 *
 * IMPORTANT: everything here is computed from TEXT (the recognized transcript)
 * and timing. It is not acoustic pronunciation assessment. The UI labels it so.
 */

export const normalizeWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

export type DiffOp = { type: 'match' | 'missing' | 'extra' | 'substitute'; ref?: string; hyp?: string }

/** Word-level alignment (Levenshtein with backtrace). */
export function alignWords(reference: string, hypothesis: string): DiffOp[] {
  const r = normalizeWords(reference)
  const h = normalizeWords(hypothesis)
  const n = r.length
  const m = h.length
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1))
  const ops: DiffOp[] = []
  let i = n
  let j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1)) {
      ops.push(r[i - 1] === h[j - 1] ? { type: 'match', ref: r[i - 1], hyp: h[j - 1] } : { type: 'substitute', ref: r[i - 1], hyp: h[j - 1] })
      i--
      j--
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      ops.push({ type: 'missing', ref: r[i - 1] })
      i--
    } else {
      ops.push({ type: 'extra', hyp: h[j - 1] })
      j--
    }
  }
  return ops.reverse()
}

/** Longest-increasing-subsequence based order check on words that do appear in both. */
export function orderIssues(reference: string, hypothesis: string): string[] {
  const r = normalizeWords(reference)
  const h = normalizeWords(hypothesis)
  const pos = new Map<string, number[]>()
  r.forEach((w, i) => pos.set(w, [...(pos.get(w) ?? []), i]))
  const used = new Set<number>()
  const seq: Array<{ w: string; p: number }> = []
  for (const w of h) {
    const p = (pos.get(w) ?? []).find((x) => !used.has(x))
    if (p !== undefined) {
      used.add(p)
      seq.push({ w, p })
    }
  }
  // LIS
  const tails: number[] = []
  const prev: number[] = new Array(seq.length).fill(-1)
  const tailIdx: number[] = []
  seq.forEach((s, i) => {
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (tails[mid] < s.p) lo = mid + 1
      else hi = mid
    }
    tails[lo] = s.p
    tailIdx[lo] = i
    prev[i] = lo > 0 ? tailIdx[lo - 1] : -1
  })
  const keep = new Set<number>()
  let k = tailIdx[tails.length - 1]
  while (k !== undefined && k >= 0) {
    keep.add(k)
    k = prev[k]
  }
  return seq.filter((_, i) => !keep.has(i)).map((s) => s.w)
}

export interface ComparisonResult {
  ops: DiffOp[]
  missing: string[]
  extra: string[]
  substituted: Array<{ ref: string; hyp: string }>
  outOfOrder: string[]
  /** 0–100, word-level: 1 - WER, clipped */
  similarity: number
  wordErrorRate: number
}

export function compareTranscript(reference: string, transcript: string): ComparisonResult {
  const ops = alignWords(reference, transcript)
  const refLen = Math.max(1, normalizeWords(reference).length)
  const errors = ops.filter((o) => o.type !== 'match').length
  const wer = errors / refLen
  return {
    ops,
    missing: ops.filter((o) => o.type === 'missing').map((o) => o.ref!),
    extra: ops.filter((o) => o.type === 'extra').map((o) => o.hyp!),
    substituted: ops.filter((o) => o.type === 'substitute').map((o) => ({ ref: o.ref!, hyp: o.hyp! })),
    outOfOrder: orderIssues(reference, transcript),
    similarity: Math.round(Math.max(0, 1 - wer) * 100),
    wordErrorRate: Math.round(wer * 100) / 100,
  }
}

const FILLERS = ['um', 'uh', 'er', 'erm', 'like', 'you know', 'kind of', 'sort of', 'basically', 'actually']

export interface FluencyStats {
  words: number
  wordsPerMinute: number
  speakingSeconds: number
  pauses: number
  longPauses: number
  fillerCount: number
  fillers: Record<string, number>
  repeatedWords: string[]
  avgSentenceWords: number
}

/** pauses come from the recorder's silence detector (ms of each silent gap). */
export function fluencyStats(transcript: string, durationMs: number, silenceGapsMs: number[] = []): FluencyStats {
  const words = normalizeWords(transcript)
  const lower = ` ${words.join(' ')} `
  const fillers: Record<string, number> = {}
  for (const f of FILLERS) {
    const c = lower.split(` ${f} `).length - 1
    if (c) fillers[f] = c
  }
  const repeated: string[] = []
  for (let i = 1; i < words.length; i++) if (words[i] === words[i - 1] && words[i].length > 1) repeated.push(words[i])
  const sentences = transcript.split(/[.!?]+/).filter((s) => s.trim())
  const silentMs = silenceGapsMs.reduce((a, b) => a + b, 0)
  const speakingSeconds = Math.max(0.1, (durationMs - silentMs) / 1000)
  return {
    words: words.length,
    wordsPerMinute: durationMs > 0 ? Math.round((words.length / durationMs) * 60000) : 0,
    speakingSeconds: Math.round(speakingSeconds * 10) / 10,
    pauses: silenceGapsMs.filter((g) => g >= 400).length,
    longPauses: silenceGapsMs.filter((g) => g >= 1500).length,
    fillerCount: Object.values(fillers).reduce((a, b) => a + b, 0),
    fillers,
    repeatedWords: repeated,
    avgSentenceWords: sentences.length ? Math.round(words.length / sentences.length) : words.length,
  }
}

/** Keyword coverage for free answers (interview / roleplay). */
export function keywordCoverage(transcript: string, keywords: string[]) {
  const t = ` ${normalizeWords(transcript).join(' ')} `
  const hit = keywords.filter((k) => t.includes(` ${normalizeWords(k).join(' ')} `))
  return { hit, missed: keywords.filter((k) => !hit.includes(k)), ratio: keywords.length ? hit.length / keywords.length : 0 }
}

/* ---------------- ChatGPT feedback round-trip ---------------- */

export function buildFeedbackPrompt(params: { task: string; question?: string; reference?: string; transcript: string; level: number; role?: string }) {
  return `You are a senior English coach for international IT teams. Analyse the learner's SPOKEN answer (transcribed by speech recognition, so ignore obvious recognition glitches and say if something looks like one).

Task: ${params.task}
${params.question ? `Question: ${params.question}\n` : ''}${params.reference ? `Reference answer: ${params.reference}\n` : ''}Target job role: ${params.role ?? 'cloud / DevOps engineer'}
Target level: ${params.level} of 5 (Level 3 = B1–B2 professional)

Learner transcript:
"""${params.transcript}"""

Return ONLY JSON matching this TypeScript type, no markdown:
{
  "schema": "iteis-feedback/1",
  "scores": { "grammar": 0-5, "vocabulary": 0-5, "fluency": 0-5, "naturalness": 0-5, "technicalAccuracy": 0-5, "completeness": 0-5, "professionalTone": 0-5 },
  "original": string,
  "corrected": string,            // minimal grammar fixes
  "natural": string,              // natural workplace version
  "professional": string,         // stronger technical/professional version
  "keyErrors": [{ "wrong": string, "right": string, "why": string }],
  "recommendedVocabulary": string[],
  "recommendedCollocations": string[],
  "nextPractice": string[]
}
Do not invent facts about the learner's experience. Do not score pronunciation (you only see text).`
}

export interface FeedbackJSON {
  schema: 'iteis-feedback/1'
  scores: Record<string, number>
  original: string
  corrected: string
  natural: string
  professional: string
  keyErrors: Array<{ wrong: string; right: string; why: string }>
  recommendedVocabulary: string[]
  recommendedCollocations: string[]
  nextPractice: string[]
}

export function parseFeedbackJSON(text: string): FeedbackJSON {
  const clean = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '')
  const data = JSON.parse(clean) as FeedbackJSON
  if (data.schema !== 'iteis-feedback/1' || typeof data.corrected !== 'string' || typeof data.scores !== 'object')
    throw new Error('Not an iteis-feedback/1 JSON object')
  for (const [k, v] of Object.entries(data.scores)) {
    if (typeof v !== 'number' || v < 0 || v > 5) throw new Error(`score ${k} must be 0–5`)
  }
  return data
}
