<script setup lang="ts">
import { computed, ref } from 'vue'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'
import { useItemText } from '@/composables/useItemText'
import { BASE_INTERVALS, intervalDays } from '@/engines/ReviewEngine'
import SpeakButton from '@/components/SpeakButton.vue'
import MasteryBadge from '@/components/MasteryBadge.vue'

const progress = useProgressStore()
const { L } = useI18n()
const text = useItemText()
const queue = computed(() => progress.due)
const shown = ref(false)
const done = ref(0)
const cur = computed(() => queue.value[0])
const ct = computed(() => (cur.value ? text(cur.value.itemId) : null))

async function grade(g: 'again' | 'hard' | 'good' | 'easy') {
  const p = cur.value
  if (!p) return
  await progress.grade(p.itemId, p.kind, g, p.courseId)
  await progress.log({ type: 'review', refId: p.itemId, courseId: p.courseId, correct: g !== 'again', seconds: 12, meta: { grade: g } })
  shown.value = false
  done.value++
}
const upcoming = computed(() => {
  const now = Date.now()
  const days = [1, 3, 7, 14, 30]
  return days.map((d) => ({ d, n: progress.list.filter((p) => !p.hidden && p.attempts > 0 && p.dueAt > now && p.dueAt <= now + d * 86_400_000).length }))
})
</script>

<template>
  <section>
    <h1>{{ L('Review Center', '复习中心') }}</h1>
    <p class="muted small">{{ L('Spaced intervals', '间隔') }}: {{ BASE_INTERVALS.join(' → ') }} {{ L('days. “Again” resets the interval and lowers mastery.', '天。“不会”会重置间隔并降低掌握度。') }}</p>
    <div class="row"><span class="tag">{{ L('Due now', '当前到期') }}: {{ queue.length }}</span><span class="tag ok">{{ L('Reviewed this session', '本次已复习') }}: {{ done }}</span><span v-for="u in upcoming" :key="u.d" class="tag">≤{{ u.d }}d: {{ u.n }}</span></div>
    <div v-if="cur && ct" class="card col" style="margin-top: 0.8rem" data-testid="review-card">
      <div class="row spread"><span class="tag">{{ cur.kind }}</span><MasteryBadge :item-id="cur.itemId" /></div>
      <p class="big-zh">{{ ct.front }}</p>
      <button v-if="!shown" class="primary" data-testid="review-show" @click="shown = true">{{ L('Say it, then show', '先说出来，再看答案') }}</button>
      <template v-else>
        <p class="big-en">{{ ct.back }} <SpeakButton v-if="ct.back" :text="ct.back" /></p>
        <div class="row">
          <button data-testid="grade-again" @click="grade('again')">{{ L('Again', '不会') }} <span class="muted small">0d</span></button>
          <button @click="grade('hard')">{{ L('Hard', '困难') }} <span class="muted small">{{ intervalDays(Math.max(0, cur.stage)) }}d</span></button>
          <button data-testid="grade-good" @click="grade('good')">{{ L('Good', '良好') }} <span class="muted small">{{ intervalDays(cur.stage + 1) }}d</span></button>
          <button @click="grade('easy')">{{ L('Easy', '简单') }} <span class="muted small">{{ intervalDays(cur.stage + 2) }}d</span></button>
        </div>
      </template>
    </div>
    <div v-else class="card" style="margin-top: 0.8rem">
      <p>{{ L('Nothing is due. Items you study (sentences, words, questions) appear here on their review day.', '没有到期项目。学过的句子、单词、题目会在复习日出现在这里。') }}</p>
      <RouterLink to="/vocabulary?mode=recall">{{ L('Practise vocabulary recall', '练习词汇回忆') }} →</RouterLink>
    </div>
  </section>
</template>
