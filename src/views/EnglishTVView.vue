<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'
import { useI18n } from '@/composables/useI18n'
import { usePlay } from '@/composables/usePlay'
import { derivePlaylists } from '@/engines/PlaybackEngine/sequences'
import { PLAYBACK_MODES, type LoopMode, type PlaybackMode } from '@/engines/PlaybackEngine/types'
import SmartImage from '@/components/SmartImage.vue'
import Avatar from '@/components/Avatar.vue'

const content = useContentStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const { t, L } = useI18n()
const { play, player } = usePlay()
const st = player.state
const pb = settings.s.playback

const playlists = computed(() =>
  derivePlaylists(content.registry, { favorites: progress.favorites.map((p) => p.itemId), weak: progress.mistakes.map((p) => p.itemId) }).filter((p) => p.courseIds.length),
)
const listId = ref('daily')
const mode = ref<PlaybackMode>('en-zh-sub')
const sleep = ref(0)
const session = ref(0)
const now = ref(Date.now())
let tick = 0
onMounted(() => (tick = window.setInterval(() => (now.value = Date.now()), 1000)))
onBeforeUnmount(() => clearInterval(tick))

const list = computed(() => playlists.value.find((p) => p.id === listId.value))
const item = computed(() => st.segments[st.seg]?.items[st.idx])
const d = computed(() => item.value?.display ?? {})
const subs = computed(() => pb.subtitles)
const progressPct = computed(() => {
  const n = st.segments[st.seg]?.items.length ?? 0
  return n ? Math.round((st.idx / n) * 100) : 0
})
const loops: Array<{ id: LoopMode; en: string; zh: string }> = [
  { id: 'off', en: 'No loop', zh: '不循环' },
  { id: 'one', en: 'Sentence', zh: '单句' },
  { id: 'group', en: 'Paragraph', zh: '段落' },
  { id: 'lesson', en: 'Lesson', zh: '课程' },
  { id: 'all', en: 'Playlist', zh: '列表' },
]

function start() {
  const l = list.value
  if (!l) return
  play(l.courseIds, mode.value, { onlyIds: l.onlyIds })
  player.setSleepTimer(sleep.value || null)
  player.setSessionLength(session.value || null)
}
function pickList(id: string) {
  listId.value = id
  const l = playlists.value.find((p) => p.id === id)
  if (l) mode.value = l.mode
}
const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
</script>

<template>
  <section>
    <h1>{{ L('IT English TV', 'IT 英语电视台') }}</h1>
    <div class="row" data-testid="playlists">
      <button v-for="p in playlists" :key="p.id" class="small" :class="{ active: listId === p.id }" @click="pickList(p.id)">{{ t(p.title) }} <span class="muted">({{ p.courseIds.length }})</span></button>
    </div>
    <div class="row" style="margin: 0.6rem 0">
      <select v-model="mode" data-testid="tv-mode"><option v-for="m in PLAYBACK_MODES" :key="m.id" :value="m.id">{{ L(m.en, m.zh) }}</option></select>
      <button class="primary" data-testid="tv-play" @click="start">▶ {{ L('Play playlist', '播放列表') }}</button>
    </div>

    <div class="card tv" :class="{ big: pb.bigText }" data-testid="tv-screen">
      <div class="row spread small muted"><span>{{ st.segments[st.seg]?.title ?? L('Choose a playlist and press play', '选择列表后点播放') }}</span><span>{{ st.seg + 1 }}/{{ st.segments.length || 0 }} · {{ st.status }}</span></div>
      <div class="progress" style="margin: 0.4rem 0"><i :style="{ width: progressPct + '%' }" /></div>
      <div class="grid wide" style="align-items: center">
        <SmartImage v-if="d.imageId" :image-id="d.imageId" />
        <div class="col">
          <div v-if="d.speakerId" class="row"><Avatar :character="content.character(d.speakerId)" :speaking="st.status === 'playing' && item?.kind === 'speak'" :level="st.level" :size="60" /><strong>{{ content.character(d.speakerId)?.name ?? (d.speakerId === 'you' ? L('You', '你') : d.speakerId) }}</strong></div>
          <span v-if="d.label" class="tag">{{ d.label }}</span>
          <p v-if="d.en && (subs === 'en' || subs === 'both')" class="big-en" data-testid="tv-en">{{ d.en }}</p>
          <p v-if="d.zh && (subs === 'zh' || subs === 'both')" class="big-zh">{{ d.zh }}</p>
          <p v-if="d.note" class="notice info">{{ d.note }} <span v-if="st.status === 'waiting'">· {{ mmss(st.waitRemainingMs) }}</span></p>
          <p v-if="d.words?.length" class="small">{{ d.words.map((w) => `${w.term} = ${w.zh}`).join(' · ') }}</p>
        </div>
      </div>
    </div>

    <div class="card col" style="margin-top: 0.8rem">
      <div class="row">
        <button class="small" @click="player.prevLesson()">⏮⏮</button>
        <button class="small" @click="player.skipSentences(-3)">-3</button>
        <button class="small" @click="player.prevSentence()">⏮</button>
        <button class="primary" data-testid="tv-toggle" @click="player.toggle()">{{ st.status === 'playing' || st.status === 'waiting' ? '⏸' : '▶' }}</button>
        <button class="small" @click="player.nextSentence()">⏭</button>
        <button class="small" @click="player.skipSentences(3)">+3</button>
        <button class="small" @click="player.nextLesson()">⏭⏭</button>
        <button class="small" @click="player.stop()">⏹</button>
        <label class="small"><input v-model="st.shuffle" type="checkbox" /> {{ L('Shuffle', '随机') }}</label>
      </div>
      <div class="row small">
        {{ L('Loop', '循环') }}: <button v-for="lp in loops" :key="lp.id" class="small" :class="{ active: st.loop === lp.id }" @click="player.setLoop(lp.id)">{{ L(lp.en, lp.zh) }}</button>
        · A-B: <button class="small" @click="player.setAB('a')">A{{ st.ab.a !== null ? '✓' : '' }}</button><button class="small" @click="player.setAB('b')">B{{ st.ab.b !== null ? '✓' : '' }}</button><button class="small" @click="player.setAB('clear')">✕</button>
      </div>
      <div class="row small">
        <label>{{ L('Sleep timer', '睡眠定时') }} <select v-model.number="sleep" @change="player.setSleepTimer(sleep || null)"><option :value="0">off</option><option v-for="m in [15, 30, 45, 60, 90]" :key="m" :value="m">{{ m }} min</option></select></label>
        <span v-if="st.sleepAt" class="tag">💤 {{ mmss(st.sleepAt - now) }}</span>
        <label>{{ L('Session', '学习时长') }} <select v-model.number="session" @change="player.setSessionLength(session || null)"><option :value="0">∞</option><option v-for="m in [10, 20, 30, 60]" :key="m" :value="m">{{ m }} min</option></select></label>
        <label>EN {{ L('rate', '语速') }} <input v-model.number="pb.enRate" type="range" min="0.6" max="1.4" step="0.05" /> {{ pb.enRate }}</label>
        <label>{{ L('Pause', '停顿') }} <input v-model.number="pb.pauseMs" type="range" min="0" max="4000" step="100" /> {{ pb.pauseMs }}ms</label>
        <label>{{ L('Repeat', '重复') }} <input v-model.number="pb.repeat" type="number" min="1" max="10" style="width: 60px" /></label>
        <label>{{ L('Subtitles', '字幕') }} <select v-model="pb.subtitles"><option value="both">EN+中</option><option value="en">EN</option><option value="zh">中</option><option value="none">—</option></select></label>
        <label><input v-model="pb.bigText" type="checkbox" /> {{ L('Big text', '大字幕') }}</label>
      </div>
      <p class="small muted" data-testid="tv-diagnostics">
        {{ L('Engine', '引擎') }}: {{ L('one global player · max concurrent utterances', '单一全局播放器 · 最大并发朗读数') }} = <span data-testid="max-concurrent">{{ st.maxConcurrentUtterances }}</span> · {{ L('items played', '已播放') }} {{ st.playedItems }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.tv { min-height: 280px; }
.tv.big .big-en { font-size: clamp(1.6rem, 3.6vw, 2.8rem); }
</style>
