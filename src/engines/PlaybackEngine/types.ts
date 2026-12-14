export interface PlayDisplay {
  title?: string
  label?: string
  en?: string
  zh?: string
  /** small helper text, e.g. grammar note or "Your turn" */
  note?: string
  imageId?: string
  sceneNodeId?: string
  speakerId?: string
  words?: Array<{ term: string; zh: string }>
  layer?: number
}

export interface PlayItem {
  key: string
  refId: string
  courseId: string
  /** sentences in the same group loop together in "paragraph loop" mode */
  group: string
  kind: 'speak' | 'pause' | 'wait'
  text?: string
  lang?: 'en' | 'zh'
  speakerId?: string
  ms?: number
  display: PlayDisplay
}

export interface PlaySegment {
  id: string
  courseId: string
  title: string
  items: PlayItem[]
}

export type LoopMode = 'off' | 'one' | 'group' | 'lesson' | 'all'

export type PlaybackMode =
  | 'immersion'
  | 'en-zh-sub'
  | 'bilingual'
  | 'seven-layer'
  | 'repeat3'
  | 'shadow-pause'
  | 'zh-prompt'
  | 'interviewer'
  | 'review-loop'
  | 'meeting'
  | 'architecture'
  | 'self-intro'

export const PLAYBACK_MODES: Array<{ id: PlaybackMode; en: string; zh: string }> = [
  { id: 'immersion', en: 'English immersion', zh: '纯英语泛听' },
  { id: 'en-zh-sub', en: 'English + Chinese subtitles', zh: '英语加中文字幕' },
  { id: 'bilingual', en: 'Bilingual narration', zh: '中英双语朗读' },
  { id: 'seven-layer', en: 'Seven-layer explanation', zh: '七层自动讲解' },
  { id: 'repeat3', en: 'Repeat each sentence ×3', zh: '句子重复三遍' },
  { id: 'shadow-pause', en: 'Shadowing pauses', zh: '跟读停顿' },
  { id: 'zh-prompt', en: 'Chinese cue → English', zh: '中文提示后英语回答' },
  { id: 'interviewer', en: 'Interviewer asks, you answer', zh: '面试官提问后等待回答' },
  { id: 'review-loop', en: 'Mistakes & favourites loop', zh: '错题和收藏句子循环' },
  { id: 'meeting', en: 'Multi-speaker meeting', zh: '长时间多人会议播放' },
  { id: 'architecture', en: 'Architecture walkthrough', zh: '自动技术架构讲解' },
  { id: 'self-intro', en: 'Self-introduction loop', zh: '自我介绍循环播放' },
]

export interface PlaybackSettings {
  enRate: number
  zhRate: number
  pauseMs: number
  repeat: number
  /** shadowing wait = spoken duration × factor */
  waitFactor: number
  /** seconds to answer in interviewer mode */
  answerSeconds: number
  subtitles: 'en' | 'zh' | 'both' | 'none'
  bigText: boolean
}

export const DEFAULT_PLAYBACK_SETTINGS: PlaybackSettings = {
  enRate: 0.95,
  zhRate: 1.1,
  pauseMs: 700,
  repeat: 3,
  waitFactor: 1.3,
  answerSeconds: 45,
  subtitles: 'both',
  bigText: true,
}
