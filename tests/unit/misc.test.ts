import { describe, expect, it } from 'vitest'
import { splitForSpeech, pickVoice } from '@/adapters/speech'
import { skillScores, recommendLevel } from '@/engines/AdaptiveLearningEngine'
import { ManifestImageProvider } from '@/adapters/images'
import { NoPronunciationAssessment } from '@/adapters/recognition'
import { PromptOnlyAIProvider } from '@/adapters/ai'
import type { AIProvider, PronunciationAssessmentProvider } from '@/adapters/types'

describe('speech helpers', () => {
  it('splits long text at sentence boundaries', () => {
    const text = 'First sentence is here. '.repeat(20)
    const parts = splitForSpeech(text, 100)
    expect(parts.length).toBeGreaterThan(3)
    expect(parts.every((p) => p.length <= 110)).toBe(true)
  })
  it('prefers a voice matching the accent', () => {
    const v = (name: string, lang: string) => ({ name, lang, default: false, localService: true, voiceURI: name }) as SpeechSynthesisVoice
    const voices = [v('US', 'en-US'), v('UK', 'en-GB'), v('ZH', 'zh-CN')]
    expect(pickVoice(voices, { lang: 'en', accent: 'en-GB' })?.name).toBe('UK')
    expect(pickVoice(voices, { lang: 'zh' })?.name).toBe('ZH')
  })
})

describe('honest analytics', () => {
  it('returns null (not assessed) when there is no data', () => {
    const s = skillScores([], [])
    expect(s.length).toBeGreaterThanOrEqual(6)
    expect(s.every((x) => x.score === null)).toBe(true)
  })
  it('scores listening from real answers only', () => {
    const now = Date.now()
    const ev = Array.from({ length: 6 }, (_, i) => ({ at: now - i, type: 'listening-answer' as const, seconds: 10, correct: i % 2 === 0, meta: { category: 'meeting' } }))
    const s = skillScores(ev, [])
    const meeting = s.find((x) => x.key.includes('meeting'))
    expect(meeting?.score).toBe(50)
  })
  it('recommends a level with reasons', () => {
    const r = recommendLevel([], [], 3)
    expect(r.level).toBe(3)
  })
  it('pronunciation assessment is reported as unavailable, never faked', async () => {
    const p: PronunciationAssessmentProvider = new NoPronunciationAssessment()
    expect(p.capability().available).toBe(false)
    await expect(p.assess(new Blob(), 'x')).rejects.toThrow()
  })
  it('prompt-only AI needs no key and does not call a network', async () => {
    const ai: AIProvider = new PromptOnlyAIProvider()
    expect(ai.capability().available).toBe(false)
    await expect(ai.chat([{ role: 'user', content: 'hi' }])).rejects.toThrow()
  })
})

describe('images', () => {
  it('resolves only ready images and reports coverage', () => {
    const p = new ManifestImageProvider(
      { schemaVersion: '1.0.0', updatedAt: '', images: [{ id: 'img-a', path: 'assets/images/ui/img-a.webp', altEn: 'A', altZh: '甲', status: 'ready', source: 'codex', license: 'CC0' }] },
      [
        { id: 'img-a', category: 'ui', prompt: 'p', style: 'icon', aspectRatio: '1:1', path: 'assets/images/ui/img-a.webp', altEn: 'A', altZh: '甲', status: 'pending', sentenceIds: [], characterIds: [] },
        { id: 'img-b', category: 'ui', prompt: 'p', style: 'icon', aspectRatio: '1:1', path: 'assets/images/ui/img-b.webp', altEn: 'B', altZh: '乙', status: 'pending', sentenceIds: [], characterIds: [] },
      ],
      '/base/',
    )
    expect(p.resolve('img-a')).toBe('/base/assets/images/ui/img-a.webp')
    expect(p.resolve('img-b')).toBeNull()
    expect(p.alt('img-b', 'zh')).toBe('乙')
    expect(p.coverage()).toEqual({ total: 2, ready: 1, missing: 1 })
  })
})
