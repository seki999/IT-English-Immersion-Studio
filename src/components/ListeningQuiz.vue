<script setup lang="ts">
import { ref } from 'vue'
import type { ListeningTest } from '@/types/schema'
import { useProgressStore } from '@/stores/progress'
import { useI18n } from '@/composables/useI18n'

const props = defineProps<{ tests: ListeningTest[]; courseId: string; category: string }>()
const progress = useProgressStore()
const { t, L } = useI18n()
const chosen = ref<Record<string, number>>({})

async function answer(test: ListeningTest, i: number) {
  if (chosen.value[test.id] !== undefined) return
  chosen.value = { ...chosen.value, [test.id]: i }
  const correct = i === test.answer
  await progress.log({ type: 'listening-answer', refId: test.id, courseId: props.courseId, correct, seconds: 15, meta: { category: props.category } })
  if (correct) await progress.evidence(test.id, 'listening', 'understood', props.courseId)
  else await progress.toggle(test.id, 'listening', 'mistake', props.courseId, true)
}
</script>

<template>
  <div class="col" data-testid="listening-quiz">
    <div v-for="(q, n) in tests" :key="q.id" class="card">
      <p><strong>Q{{ n + 1 }}.</strong> {{ t(q.question) }}</p>
      <div class="col">
        <button
          v-for="(o, i) in q.options" :key="i" class="small" style="justify-content: flex-start"
          :class="{ active: chosen[q.id] === i }"
          :style="chosen[q.id] !== undefined && i === q.answer ? { borderColor: 'var(--ok)' } : chosen[q.id] === i ? { borderColor: 'var(--bad)' } : {}"
          @click="answer(q, i)"
        >{{ String.fromCharCode(65 + i) }}. {{ o }}</button>
      </div>
      <p v-if="chosen[q.id] !== undefined" class="small" :style="{ color: chosen[q.id] === q.answer ? 'var(--ok)' : 'var(--bad)' }">
        {{ chosen[q.id] === q.answer ? L('Correct', '正确') : L('Not quite', '不对') }} <span v-if="q.explanation">— {{ t(q.explanation) }}</span>
      </p>
    </div>
  </div>
</template>
