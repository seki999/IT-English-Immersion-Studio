import { describe, expect, it } from 'vitest'
import { alignWords, compareTranscript, fluencyStats, keywordCoverage, parseFeedbackJSON, buildFeedbackPrompt } from '@/engines/SpeakingAnalysis'

describe('SpeakingAnalysis (transcript-based only)', () => {
  it('finds missing, extra and substituted words', () => {
    const r = compareTranscript('We rolled back the release within five minutes.', 'we rolled back release within ten minutes yeah')
    expect(r.missing).toContain('the')
    expect(r.substituted).toContainEqual({ ref: 'five', hyp: 'ten' })
    expect(r.extra).toContain('yeah')
    expect(r.similarity).toBeGreaterThan(50)
    expect(r.similarity).toBeLessThan(100)
  })

  it('gives 100% for an exact match, ignoring case and punctuation', () => {
    expect(compareTranscript('Good catch. I will fix it!', 'good catch i will fix it').similarity).toBe(100)
    expect(alignWords('a b', 'a b').every((o) => o.type === 'match')).toBe(true)
  })

  it('detects order issues', () => {
    const r = compareTranscript('first second third fourth', 'third first second fourth')
    expect(r.outOfOrder.length).toBeGreaterThan(0)
  })

  it('computes fluency stats and fillers', () => {
    const f = fluencyStats('um so I think uh we should um roll back', 6000, [400, 1600])
    expect(f.fillerCount).toBeGreaterThanOrEqual(3)
    expect(f.wordsPerMinute).toBeGreaterThan(0)
    expect(f.longPauses).toBe(1)
  })

  it('checks keyword coverage', () => {
    const k = keywordCoverage('The root cause was a missing route rule.', ['root cause', 'route', 'BGP'])
    expect(k.hit).toEqual(['root cause', 'route'])
    expect(k.missed).toEqual(['BGP'])
  })

  it('round-trips ChatGPT feedback JSON and rejects bad scores', () => {
    const prompt = buildFeedbackPrompt({ task: 't', transcript: 'hello', level: 3 })
    expect(prompt).toContain('iteis-feedback/1')
    const ok = parseFeedbackJSON('```json\n{"schema":"iteis-feedback/1","scores":{"grammar":4},"original":"a","corrected":"b","natural":"c","professional":"d","keyErrors":[],"recommendedVocabulary":[],"recommendedCollocations":[],"nextPractice":[]}\n```')
    expect(ok.corrected).toBe('b')
    expect(() => parseFeedbackJSON('{"schema":"iteis-feedback/1","scores":{"grammar":9},"corrected":"x"}')).toThrow()
    expect(() => parseFeedbackJSON('{"schema":"other"}')).toThrow()
  })
})
