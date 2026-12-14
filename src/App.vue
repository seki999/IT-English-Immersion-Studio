<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { routes } from '@/router'
import { useContentStore } from '@/stores/content'
import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'
import { useI18n } from '@/composables/useI18n'
import { audioFiles, player, speechFor, voiceOptions } from '@/services'
import { bindMediaSession } from '@/engines/PlaybackEngine/mediaSession'
import PlayerBar from '@/components/PlayerBar.vue'

const content = useContentStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const { L } = useI18n()
const route = useRoute()
const router = useRouter()
const ready = ref(false)
const initError = ref('')
const menuOpen = ref(false)
const query = ref('')

const nav = computed(() => routes.filter((r) => r.meta && !r.meta.hidden && r.name))
const hits = computed(() => (query.value.trim().length >= 2 ? content.search.search(query.value, 12) : []))

function openHit(courseId: string, itemId: string) {
  query.value = ''
  void router.push({ path: `/course/${courseId}`, query: { focus: itemId } })
}

onMounted(async () => {
  try {
    await Promise.all([settings.init(), progress.init(), content.init()])
  } catch (e) {
    initError.value = e instanceof Error ? e.message : String(e)
  }
  player.setSpeech(speechFor(settings.s))
  player.state.settings = settings.s.playback
  player.setHooks({
    voiceFor: (speakerId, lang) => voiceOptions(content.character(speakerId), lang),
    playAudio: (url, rate) => audioFiles.play(url, rate),
    stopAudio: () => audioFiles.stop(),
  })
  bindMediaSession(player, () => ({ title: player.item?.display.en ?? 'IT English TV', artist: player.segment?.title ?? 'IT English Immersion Studio' }))
  ready.value = true
})

watch(
  () => settings.s.speech,
  () => player.setSpeech(speechFor(settings.s)),
)
watch(
  () => route.fullPath,
  () => (menuOpen.value = false),
)
</script>

<template>
  <div class="layout" :class="{ 'big-text': settings.s.playback.bigText }">
    <aside class="sidebar" :class="{ open: menuOpen }" aria-label="Main navigation">
      <div class="brand">
        IT English Immersion Studio
        <small>Master English for Your IT Career</small>
      </div>
      <nav>
        <RouterLink v-for="r in nav" :key="String(r.name)" :to="r.path" :data-testid="`nav-${String(r.name)}`">
          <span aria-hidden="true">{{ r.meta?.icon }}</span>
          <span>{{ L(String(r.meta?.en), String(r.meta?.zh)) }}</span>
        </RouterLink>
      </nav>
    </aside>
    <main class="main">
      <div class="topbar">
        <button class="menu-btn ghost" aria-label="Menu" @click="menuOpen = !menuOpen">☰</button>
        <input v-model="query" type="search" data-testid="global-search" :placeholder="L('Search courses, words, sentences, questions…', '搜索课程、单词、句子、面试题…')" />
        <select v-model="settings.s.explainLang" aria-label="Explanation language" data-testid="lang-select">
          <option value="zh">中文讲解</option>
          <option value="en">English</option>
          <option value="mixed">中英混合</option>
        </select>
        <button class="ghost" :aria-label="L('Toggle theme', '切换主题')" @click="settings.s.theme = settings.s.theme === 'dark' ? 'light' : 'dark'; settings.applyTheme()">
          {{ settings.s.theme === 'dark' ? '🌙' : '☀️' }}
        </button>
      </div>
      <div v-if="hits.length" class="card" data-testid="search-results" style="margin-bottom: 1rem">
        <div v-for="h in hits" :key="h.key" class="row" style="padding: 0.2rem 0">
          <span class="tag">{{ h.type }}</span>
          <a href="#" @click.prevent="openHit(h.courseId, h.itemId)">{{ h.text.slice(0, 140) }}</a>
        </div>
      </div>
      <div v-if="initError" class="notice bad">Storage error: {{ initError }} — {{ L('learning records may not be saved in this browser mode.', '此浏览器模式下学习记录可能无法保存。') }}</div>
      <RouterView v-if="ready" />
      <p v-else class="muted">Loading…</p>
    </main>
    <PlayerBar v-if="ready" />
  </div>
</template>
