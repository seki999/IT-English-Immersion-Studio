<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'
import { useItemText } from '@/composables/useItemText'
import { usePlay } from '@/composables/usePlay'
import MasteryBadge from '@/components/MasteryBadge.vue'

const progress = useProgressStore()
const router = useRouter()
const { L } = useI18n()
const text = useItemText()
const { play } = usePlay()
const tab = ref<'favorites' | 'mistakes' | 'hidden'>('favorites')
const items = computed(() => (tab.value === 'favorites' ? progress.favorites : tab.value === 'mistakes' ? progress.mistakes : progress.hidden))

function playAll() {
  const ids = items.value.map((p) => p.itemId)
  const courses = [...new Set(items.value.map((p) => p.courseId).filter((x): x is string => !!x))]
  if (courses.length) play(courses, 'review-loop', { onlyIds: ids })
}
</script>

<template>
  <section>
    <h1>{{ L('Favourites & Mistakes', '收藏与错题') }}</h1>
    <div class="tabs">
      <button :class="{ active: tab === 'favorites' }" @click="tab = 'favorites'">⭐ {{ L('Favourites', '收藏') }} ({{ progress.favorites.length }})</button>
      <button :class="{ active: tab === 'mistakes' }" @click="tab = 'mistakes'">⚑ {{ L('Mistakes', '错题') }} ({{ progress.mistakes.length }})</button>
      <button :class="{ active: tab === 'hidden' }" @click="tab = 'hidden'">🙈 {{ L('Hidden', '已隐藏') }} ({{ progress.hidden.length }})</button>
    </div>
    <div class="row" style="margin-bottom: 0.6rem">
      <button v-if="tab !== 'hidden'" class="small" :disabled="!items.length" @click="playAll">▶ {{ L('Play all', '全部播放') }}</button>
      <button v-if="tab === 'hidden'" class="small" :disabled="!items.length" @click="progress.setMany(items.map((p) => p.itemId), 'hidden', false)">{{ L('Unhide all', '全部恢复') }}</button>
      <button v-if="tab === 'mistakes'" class="small" :disabled="!items.length" @click="router.push('/review')">🧠 {{ L('Review', '去复习') }}</button>
    </div>
    <p v-if="!items.length" class="muted">{{ L('Nothing here yet.', '暂无内容。') }}</p>
    <div v-for="p in items" :key="p.itemId" class="card row spread">
      <div style="flex: 1">
        <div class="en">{{ text(p.itemId).back || p.itemId }}</div>
        <div class="zh small">{{ text(p.itemId).front }}</div>
      </div>
      <div class="row">
        <span class="tag">{{ p.kind }}</span>
        <MasteryBadge :item-id="p.itemId" />
        <RouterLink v-if="p.courseId" :to="`/course/${p.courseId}`" class="small">{{ L('Open', '打开') }}</RouterLink>
        <button v-if="tab === 'favorites'" class="small ghost" @click="progress.toggle(p.itemId, p.kind, 'favorite', p.courseId, false)">☆</button>
        <button v-if="tab === 'mistakes'" class="small ghost" @click="progress.toggle(p.itemId, p.kind, 'mistake', p.courseId, false)">✓</button>
        <button v-if="tab !== 'hidden'" class="small ghost" :title="L('Hide', '隐藏')" @click="progress.toggle(p.itemId, p.kind, 'hidden', p.courseId, true)">🙈</button>
        <button v-else class="small ghost" @click="progress.toggle(p.itemId, p.kind, 'hidden', p.courseId, false)">{{ L('Unhide', '恢复') }}</button>
      </div>
    </div>
  </section>
</template>
