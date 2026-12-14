<script setup lang="ts">
import { computed, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import { useSettingsStore } from '@/stores/settings'
import { useI18n } from '@/composables/useI18n'
import { useCustomPlay } from '@/composables/useCustomPlay'
import { meetingLineDurations } from '@/engines/ContentEngine/registry'
import { player } from '@/services'
import Avatar from '@/components/Avatar.vue'
import SmartImage from '@/components/SmartImage.vue'
import ListeningQuiz from '@/components/ListeningQuiz.vue'
import RecorderPanel from '@/components/RecorderPanel.vue'

const content = useContentStore()
const settings = useSettingsStore()
const { t, L } = useI18n()
const { playLines } = useCustomPlay()

const episodes = computed(() => [...(content.registry.byCategory.get('meeting') ?? [])].sort((a, b) => (a.meeting?.episode ?? 0) - (b.meeting?.episode ?? 0)))
const selId = ref<string | null>(null)
const ep = computed(() => episodes.value.find((e) => e.id === selId.value) ?? episodes.value[0])
const pass = ref(1)
const passes = [
  { n: 1, en: 'Listen (no text)', zh: '盲听' },
  { n: 2, en: 'Listen + subtitles', zh: '带字幕听' },
  { n: 3, en: 'Key lines', zh: '关键句精听' },
  { n: 4, en: 'Role-play your part', zh: '扮演你的角色' },
  { n: 5, en: 'Summarise', zh: '复述总结' },
]
const durations = computed(() => (ep.value ? meetingLineDurations(ep.value.meetingScript, settings.s.playback.enRate) : []))
const totalSec = computed(() => Math.round(durations.value.reduce((a, b) => a + b, 0) / 1000))
const participants = computed(() => [...new Set(ep.value?.meetingScript.map((l) => l.speaker) ?? [])])
const st = player.state
const current = computed(() => st.segments[st.seg]?.items[st.idx])
const activeSpeaker = computed(() => (st.status === 'playing' && current.value?.courseId === ep.value?.id ? current.value?.speakerId : undefined))
const activeLine = computed(() => (current.value?.courseId === ep.value?.id ? current.value?.refId : undefined))
const showText = computed(() => pass.value !== 1)

function start() {
  const e = ep.value
  if (!e) return
  const lines = e.meetingScript
    .filter((l) => pass.value !== 3 || l.key)
    .map((l) => ({
      id: l.id,
      en: l.en,
      zh: l.zh,
      speakerId: l.speaker === 'you' ? undefined : l.speaker,
      // role-play: your own lines are not spoken — you say them during the wait
      silent: pass.value === 4 && l.speaker === 'you',
      waitMs: pass.value === 4 && l.speaker === 'you' ? Math.max(4000, (meetingLineDurations([l])[0] ?? 3000) * 1.6) : undefined,
    }))
  playLines(`${e.meeting?.series} Ep.${e.meeting?.episode}${pass.value === 4 ? ' · role-play' : ''}`, e.id, lines)
}
const name = (id: string) => (id === 'you' ? L('You', '你') : content.character(id)?.name ?? id)
</script>

<template>
  <section>
    <h1>{{ L('Meeting Simulator', '会议模拟') }}</h1>
    <div class="row" style="margin-bottom: 0.8rem" data-testid="episode-list">
      <button v-for="e in episodes" :key="e.id" class="small" :class="{ active: ep?.id === e.id }" @click="selId = e.id">Ep.{{ e.meeting?.episode }} {{ t(e.title).split('—').pop() }}</button>
    </div>
    <div v-if="ep && ep.meeting" class="col">
      <div class="row spread">
        <h2 style="margin: 0">{{ t(ep.title) }}</h2>
        <span class="tag" data-testid="meeting-duration" :title="L('Computed from word count and speech rate', '按词数和语速计算')">{{ ep.meetingScript.length }} {{ L('lines', '句') }} · ≈{{ Math.floor(totalSec / 60) }}:{{ String(totalSec % 60).padStart(2, '0') }}</span>
      </div>
      <div class="grid wide">
        <SmartImage :image-id="ep.scenes[0]?.imageId" />
        <div class="card">
          <strong>{{ L('Agenda', '议程') }}</strong>
          <ol><li v-for="a in ep.meeting.agenda" :key="a.id">{{ t(a) }}</li></ol>
          <div class="row">
            <div v-for="p in participants" :key="p" class="col" style="align-items: center; width: 74px">
              <Avatar :character="content.character(p)" :speaking="activeSpeaker === p" :level="activeSpeaker === p ? st.level : 0" :size="56" />
              <span class="small">{{ name(p) }}</span>
            </div>
          </div>
          <p class="small muted">{{ L('Mouth movement follows speech volume only — it is not phoneme-accurate lip sync.', '嘴型只跟随音量变化，不是精确的音素口型同步。') }}</p>
        </div>
      </div>
      <div class="row">
        <button v-for="p in passes" :key="p.n" class="small" :class="{ active: pass === p.n }" :data-testid="`pass-${p.n}`" @click="pass = p.n">{{ p.n }}. {{ L(p.en, p.zh) }}</button>
        <button v-if="pass !== 5" class="primary" data-testid="meeting-play" @click="start">▶ {{ L('Start', '开始') }}</button>
      </div>
      <div v-if="pass === 5" class="card col">
        <p>{{ L('Summarise the meeting: decisions, action items with owners, and next steps.', '总结会议：决定、行动项及负责人、下一步。') }}</p>
        <RecorderPanel :key="ep.id" :ref-id="`${ep.id}.summary`" :course-id="ep.id" kind="summary" task="Summarise the meeting in English" :keywords="ep.meeting.keywords" />
        <details><summary>{{ L('Reference summary', '参考总结') }}</summary>
          <p>{{ t(ep.meeting.summary) }}</p>
          <strong>{{ L('Decisions', '决定') }}</strong><ul><li v-for="(d, i) in ep.meeting.decisions" :key="i">{{ t(d) }}</li></ul>
          <strong>{{ L('Action items', '行动项') }}</strong><ul><li v-for="(a, i) in ep.meeting.actionItems" :key="i">{{ name(a.owner) }}: {{ t(a) }} <span v-if="a.due" class="tag">{{ a.due }}</span></li></ul>
        </details>
      </div>
      <div class="card" data-testid="meeting-script">
        <div v-for="(l, i) in ep.meetingScript" :key="l.id" class="row" style="align-items: flex-start; padding: 0.25rem 0" :style="activeLine === l.id ? { background: 'var(--card2)', borderRadius: '6px' } : {}">
          <span class="small muted" style="width: 70px; flex-shrink: 0">{{ name(l.speaker) }}</span>
          <div v-if="pass !== 3 || l.key" style="flex: 1">
            <span class="en" :class="{ 'hidden-text': !showText || (pass === 4 && l.speaker === 'you') }">{{ l.en }}</span>
            <span v-if="l.key" class="tag warn">key</span>
            <div v-if="showText && pass !== 4" class="zh small">{{ l.zh }}</div>
          </div>
          <span class="small muted">{{ Math.round((durations[i] ?? 0) / 1000) }}s</span>
        </div>
      </div>
      <h2>{{ L('Comprehension check', '理解测验') }}</h2>
      <ListeningQuiz :key="ep.id" :tests="ep.listeningTests" :course-id="ep.id" category="meeting" />
      <RouterLink :to="`/course/${ep.id}`" class="small">{{ L('Sentences & speaking tasks for this episode', '本集句子与口语任务') }} →</RouterLink>
    </div>
  </section>
</template>
